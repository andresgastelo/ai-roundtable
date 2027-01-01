// Review-bound publishing: only the person's click pushes, and only the exact commit they approved.
// - Approval is tied to repository + base branch + task branch + candidate commit (SHA).
// - Just before pushing, all four are checked again; any later change makes a new SHA and cancels the approval.
// - The worktree must be clean, and the outgoing changes are scanned for likely secrets.
// - Only `<sha>:refs/heads/<task branch>` is pushed (never force), with the person's normal git sign-in.
// - The pull request is created only if the branch has none yet, so retrying never makes a duplicate.
const { runSafe, resolveCommand } = require('./process.js');
const { SAFE_GIT, pushBigFiles } = require('./gitsafe.js');
const proj = require('./projects.js');

class PublishError extends Error {}

// "https://github.com/owner/name(.git)" or "git@github.com:owner/name.git" -> "owner/name" (GitHub only).
function repoSlug(remote) {
  const m = String(remote || '').trim().match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i);
  return m ? `${m[1]}/${m[2]}` : '';
}

const SECRET_RULES = [
  ['AWS access key', /\bA(?:KIA|SIA)[0-9A-Z]{16}\b/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['OpenAI key', /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}\b/],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Slack token', /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/],
  ['Stripe key', /\b[rs]k_live_[A-Za-z0-9]{20,}\b/],
  ['Private key', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/],
  ['Password or key in code', /\b(?:api[_-]?key|secret|passw(?:or)?d|access[_-]?token|auth[_-]?token|client[_-]?secret)\b\s*[:=]\s*["'][^"'\s]{12,}["']/i],
];
const SECRET_FILES = /(^|\/)(\.env(\.[\w-]+)?|id_rsa|id_ed25519|.*\.pem|.*\.p12|.*\.pfx|credentials\.json|\.npmrc|\.pypirc)$/i;
// Looks only at lines being added.
function scanSecrets(diffText) {
  const hits = [];
  let file = '';
  for (const line of String(diffText).split('\n')) {
    const f = line.match(/^\+\+\+ b\/(.*)$/);
    if (f) {
      file = f[1];
      if (SECRET_FILES.test(file) && !/\.example$|\.sample$|\.template$/i.test(file)) hits.push({ file, kind: 'Secret file', line: '' });
      continue;
    }
    if (!line.startsWith('+') || line.startsWith('+++')) continue;
    for (const [kind, re] of SECRET_RULES) {
      if (re.test(line)) { hits.push({ file, kind, line: line.slice(1).trim().replace(/(["'=:]\s*["']?)([^"'\s]{4})[^"'\s]+/, '$1$2…').slice(0, 120) }); break; }
    }
  }
  return hits.slice(0, 50);
}

// The whole change, whatever the person's git settings or the project's .gitattributes say. An error is never "no secrets".
async function scanChange(dir, from, to) {
  const r = await proj.git(dir, ['-c', 'core.quotePath=false', 'diff', '--text', '--no-ext-diff', '--no-textconv', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', from, to], { timeoutMs: 300000 });
  if (r.code !== 0) throw new PublishError(`omniAI could not check the changes for secrets, so nothing can be pushed: ${(r.err || r.out).trim().slice(-200)}`);
  return scanSecrets(r.out);
}
// Someone else's project: you can only push to your own copy of it ("fork"). Made on your click, on your own GitHub account.
async function needsCopy(p) {
  if (!p.foreign || p.copyOf || !p.from) return false;
  if (p.canPush == null && resolveCommand('gh')) {
    const r = await runSafe('gh', ['api', `repos/${p.from}`, '--jq', '.permissions.push'], { timeoutMs: 20000, label: 'gh' }).catch(() => null);
    if (r?.code === 0) proj.setProject(p.id, { canPush: r.out.trim() === 'true' });
  }
  return !proj.getProject(p.id).canPush;
}
async function makeCopy(taskId) {
  const p = proj.getProject(proj.getTask(taskId).projectId), from = p.from;
  if (!(await needsCopy(p))) return { repo: from };
  const gh = await proj.githubStatus();
  if (!gh.signedIn) throw new PublishError('Sign in to GitHub first (📁 Projects › Sign in to GitHub), then try again.');
  const r = await runSafe('gh', ['api', '-X', 'POST', `repos/${from}/forks`, '--jq', '.full_name'], { timeoutMs: 60000, label: 'gh' });
  const mine = r.out.trim();
  if (r.code !== 0 || !/^[\w.-]+\/[\w.-]+$/.test(mine)) throw new PublishError(`GitHub could not make your copy: ${(r.err || r.out).trim().split('\n').pop().slice(0, 200)}`);
  const url = `https://github.com/${mine}`;
  let there = false; // GitHub needs a moment to fill it
  for (let i = 0; i < 20 && !there; i++) { there = (await proj.git(p.path, ['ls-remote', '--exit-code', '--heads', url, p.base], { timeoutMs: 30000 })).code === 0; if (!there) await new Promise((ok) => setTimeout(ok, 3000)); }
  if (!there) throw new PublishError(`GitHub is still making your copy (${mine}). Try again in a minute.`);
  if ((await proj.git(p.path, ['remote', 'get-url', 'upstream'])).code !== 0) await proj.gitOk(p.path, ['remote', 'add', 'upstream', p.remote]);
  await proj.gitOk(p.path, ['remote', 'set-url', 'origin', url]);
  proj.setProject(p.id, { remote: url, copyOf: from });
  return { repo: mine };
}
// What the Push / Open PR dialog shows. These exact values are what the person approves.
async function target(taskId) {
  const t = proj.getTask(taskId);
  const p = proj.getProject(t.projectId);
  const remote = (await proj.git(p.path, ['remote', 'get-url', 'origin'])).out.trim();
  const head = await proj.head(t).catch(() => '');
  const dirty = await proj.isDirty(t).catch(() => true);
  const pushTo = (await proj.git(p.path, ['remote', 'get-url', '--push', '--all', 'origin'])).out.trim().split('\n').map((x) => x.trim()).filter(Boolean);
  const secrets = await scanChange(t.worktree, t.baseSha, t.candidateSha || 'HEAD');
  return {
    needsCopy: await needsCopy(p),
    repo: repoSlug(remote) || remote, remote, base: t.base, branch: t.branch, sha: t.candidateSha, head, dirty,
    reviews: t.reviews.filter((r) => r.sha === t.candidateSha).map((r) => ({ by: r.by, at: r.at })),
    tests: t.tests && t.tests.sha === t.candidateSha ? { passed: t.tests.passed, code: t.tests.code } : null,
    testCmd: t.testCmd || '', gate: gateOf(t),
    pushProblem: pushTo.length && (pushTo.length > 1 || pushTo[0] !== remote) ? `This project's git settings send pushes to a different address (${pushTo.join(', ')}) than the one it downloads from (${remote}). omniAI only pushes to the address shown here. If you did not set this yourself, something else changed it. To remove it: git remote set-url --push origin ${remote}` : '',
    secrets, approval: t.approval, pr: t.pr,
    ready: !!t.candidateSha && head === t.candidateSha && !dirty,
  };
}
// The verification gate: with a test command, the tests must have PASSED on exactly the candidate commit
// (omniAI ran them itself). 'passed' | 'failed' | 'not-run' | 'no-tests' (no test command set).
function gateOf(t) {
  if (!t.testCmd) return 'no-tests';
  if (!t.tests || !t.candidateSha || t.tests.sha !== t.candidateSha || t.tests.cmd !== t.testCmd || t.tests.dirty) return 'not-run';
  return t.tests.passed ? 'passed' : 'failed';
}
const GATE_WHY = { failed: 'The tests FAILED on this exact commit.', 'not-run': 'The tests have not run on this exact commit yet (▶ Run tests).' };
const same = (a, b) => a && b && a.repo === b.repo && a.base === b.base && a.branch === b.branch && a.sha === b.sha;

// The person clicked Approve in the dialog: `shown` is exactly what the dialog showed.
async function approve(taskId, shown, { untested = false } = {}) {
  const now = await target(taskId);
  if (!now.ready) throw new PublishError(now.dirty ? 'The task folder has changes that are not part of the candidate. Hand off to Review again first.' : 'There is no candidate commit to approve (hand off from Implement first).');
  if (now.pushProblem) throw new PublishError(now.pushProblem);
  if (now.needsCopy) throw new PublishError('This project belongs to someone else. Make your own copy of it on GitHub first (🍴).');
  if (!same(now, shown)) throw new PublishError('Something changed since the dialog opened (repository, branch or commit). Look again and approve the new version.');
  const gate = now.gate;
  if (GATE_WHY[gate] && !untested) throw new PublishError(`${GATE_WHY[gate]} Run them and get them passing, or tick "Approve without passing tests" if you accept the risk.`);
  return proj.update(taskId, (t) => { t.approval = { repo: now.repo, base: now.base, branch: now.branch, sha: now.sha, at: Date.now(), gate, ...(GATE_WHY[gate] ? { untested: true } : {}) }; t.phase = 'ship'; });
}

async function findPr(repo, branch, env) {
  if (!resolveCommand('gh')) return null;
  const r = await runSafe('gh', ['pr', 'list', '--repo', repo, '--head', branch, '--state', 'open', '--json', 'url,number', '--limit', '1'], { env, timeoutMs: 60000, label: 'gh' }).catch(() => null);
  try { const list = JSON.parse(r.out); return list[0] || null; } catch { return null; }
}

// Push the approved commit and open (or reuse) its pull request. Safe to call again after a failure.
async function publish(taskId, { allowSecrets = false, body = '' } = {}) {
  const t = proj.getTask(taskId);
  const p = proj.getProject(t.projectId);
  const now = await target(taskId);
  if (!t.approval) throw new PublishError('Approve this exact version first (Push / Open PR dialog).');
  if (!same(now, t.approval)) {
    proj.update(taskId, (x) => proj.invalidate(x, 'changed after approval'));
    throw new PublishError('The work changed after you approved it, so the approval no longer applies. Review and approve the new version.');
  }
  if (now.pushProblem) throw new PublishError(now.pushProblem);
  if (now.needsCopy) throw new PublishError('This project belongs to someone else. Make your own copy of it on GitHub first (🍴).');
  if (now.head !== t.approval.sha) throw new PublishError('The task folder is not at the approved commit.');
  if (GATE_WHY[now.gate] && !t.approval.untested) throw new PublishError(`${GATE_WHY[now.gate]} Approve again (omniAI checks the tests when you approve).`);
  if (now.dirty) throw new PublishError('The task folder has changes that are not committed. Hand off to Review again so they become part of a new candidate.');
  if (now.secrets.length && !allowSecrets) {
    const e = new PublishError(`Possible secrets in the changes: ${now.secrets.map((s) => `${s.kind} in ${s.file}`).join('; ')}. Remove them, or confirm they are not secrets.`);
    e.secrets = now.secrets;
    throw e;
  }
  // Your normal git sign-in (not the AIs' credential-free settings). Never force.
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  const big = await pushBigFiles((a) => proj.git(p.path, a, { timeoutMs: 1800000 }), t.approval.sha);
  if (big) { proj.update(taskId, (x) => { x.lastPublishError = big; }); throw new PublishError(big); }
  const push = await runSafe('git', [...SAFE_GIT, 'push', 'origin', `${t.approval.sha}:refs/heads/${t.branch}`], { cwd: p.path, env, timeoutMs: 300000, label: 'git push' }).catch((e) => ({ code: -1, out: '', err: e.message }));
  const pushOut = (push.err + push.out).trim();
  if (push.code !== 0) {
    const why = /non-fast-forward|fetch first|rejected/i.test(pushOut) ? 'GitHub already has different commits on this branch. omniAI does not overwrite them.'
      : /protected branch|GH006|required status/i.test(pushOut) ? 'GitHub\'s branch protection refused the push.'
      : /could not read Username|Authentication|terminal prompts disabled|Permission denied|403/i.test(pushOut) ? 'GitHub needs you to sign in once on this computer: run "gh auth login" (or push once from GitHub Desktop).'
      : pushOut.split('\n').slice(-2).join(' ').slice(0, 300);
    proj.update(taskId, (x) => { x.lastPublishError = why; });
    throw new PublishError(`Push failed: ${why}`);
  }
  const repo = repoSlug(now.remote); // pull requests only for GitHub projects
  const result = { pushed: true, sha: t.approval.sha, branch: t.branch };
  if (!repo) result.prError = 'Pushed. This project is not on GitHub, so there is no pull request to open.';
  // PR: reuse the open one for this branch, so retries and follow-up pushes never make a second PR.
  let pr = repo ? await findPr(repo, t.branch, env) : null;
  if (!pr && repo && resolveCommand('gh')) {
    const text = body || `${t.title}\n\nMade in omniAI by ${t.implementer || 'the AI team'}; reviewed by ${[...new Set(t.reviews.filter((r) => r.sha === t.approval.sha).map((r) => r.by))].join(', ') || 'nobody yet'}.\nCandidate commit: ${t.approval.sha}`;
    const r = await runSafe('gh', ['pr', 'create', '--repo', repo, '--base', t.base, '--head', t.branch, '--title', t.title, '--body', text], { cwd: p.path, env, timeoutMs: 120000, label: 'gh' }).catch((e) => ({ code: -1, out: '', err: e.message }));
    const url = (r.out.match(/https:\/\/\S+\/pull\/\d+/) || [])[0];
    if (r.code === 0 && url) pr = { url, number: Number(url.split('/').pop()) };
    else {
      pr = await findPr(repo, t.branch, env); // it may have been made after all
      if (!pr) result.prError = `The branch was pushed, but the pull request could not be opened: ${(r.err + r.out).trim().split('\n').pop().slice(0, 200)}. Click Push / Open PR again to retry (it will not push twice).`;
    }
  }
  if (!pr && repo && !resolveCommand('gh')) result.compareUrl = `https://github.com/${repo}/compare/${encodeURIComponent(t.base)}...${encodeURIComponent(t.branch)}?expand=1`;
  if (pr) result.pr = pr;
  proj.update(taskId, (x) => { x.pr = pr || x.pr; x.pushed = { sha: t.approval.sha, at: Date.now() }; x.lastPublishError = result.prError || ''; });
  proj.recordOutcome({ type: 'push', taskId, projectId: t.projectId, by: t.implementer, sha: t.approval.sha, replayOf: t.replayOf || '' });
  return result;
}

module.exports = { PublishError, repoSlug, scanSecrets, target, approve, publish, makeCopy };
