// 🚀 omniAI releases its own updates: push → pull request → all checks on GitHub → merge → publish.
// For the owner only: it uses the GitHub sign-in on this computer, and GitHub refuses anyone who may not write to the repository.
// Either you click Release, or you switched on "release it by itself" and every check below passed. The AIs can not skip a check: they are here, not in a prompt.
// The publish workflow then tests again on real Windows, including going back to the old version, before anyone gets the update.
const fs = require('fs'), path = require('path');
class ReleaseError extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nums = (v) => String(v || '').replace(/^v/, '').split('.').map((x) => Number(x) || 0);
const newer = (a, b) => { const [x, y] = [nums(a), nums(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// The parts that keep updates, sign-ins and pushes safe. A change to them is never released without your own click.
const GUARDED = /^(?:\.github\/|install\/|scripts\/|build\.js$|package-lock\.json$|worker\/(?:release|publish|gitsafe|operator|mcp|process|programs)\.js$)/;

// omniAI's code is public. These words belong to the person at this computer and must not end up in it.
const PLAIN = new Set(['admin', 'administrator', 'user', 'users', 'owner', 'root', 'home', 'desktop', 'laptop', 'localhost', 'runner', 'guest', 'public', 'default', 'claude', 'codex', 'chatgpt', 'gemini', 'antigravity', 'muse', 'ollama', 'omniai', 'test', 'windows', 'ubuntu', 'github']);
function findPersonal(diff, words) {
  const list = [...new Set(words.map((w) => String(w || '').trim()).filter((w) => w.length >= 3 && !PLAIN.has(w.toLowerCase())))], hits = new Set(); let file = '';
  for (const l of String(diff).split('\n')) {
    const f = /^\+\+\+ b\/(.*)$/.exec(l); if (f) { file = f[1]; continue; } if (!l.startsWith('+')) continue;
    for (const w of list) if (new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(l)) hits.add(file);
  }
  return [...hits];
}
function createRelease({ repo, gh, proj, publisher, latest, personal = async () => [], log = () => {}, pollMs = 20000, limitMs = 90 * 60000 }) {
  const running = new Map();
  const isSelf = (t) => { try { return proj.getProject(t.projectId); } catch { return null; } };
  const version = (dir) => { try { return String(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version || ''); } catch { return ''; } };
  async function may() { // does this computer's GitHub sign-in have the right to release?
    const r = await gh(['api', `repos/${repo}`, '--jq', '.permissions.push']).catch((e) => ({ code: -1, out: '', err: e.message }));
    return r.code === 0 && r.out.trim() === 'true' ? { ok: true } : { ok: false, why: r.code === 0 ? 'The GitHub account on this computer may not change omniAI’s repository.' : 'GitHub is not signed in on this computer (📁 Projects › Sign in to GitHub).' };
  }
  // Gives the version in the task its next number before the AI starts building, so the number is part of what gets tested.
  async function bump(taskId) {
    const t = proj.getTask(taskId), last = (await latest()) || '0.0.0', now = version(t.worktree); if (!now) throw new ReleaseError('This project has no version number.');
    if (newer(now, last)) return now;
    const [a, b, c] = nums(last), next = `${a}.${b}.${c + 1}`, f = path.join(t.worktree, 'package.json'), s = fs.readFileSync(f, 'utf8');
    fs.writeFileSync(f, s.replace(/("version"\s*:\s*")[^"]*"/, `$1${next}"`)); return next;
  }
  // Why it can not be released (problems), and what makes it need your own click (care).
  async function check(taskId, names = []) {
    const t = proj.getTask(taskId), now = await publisher.target(taskId), v = version(t.worktree), problems = [], care = [];
    if (!isSelf(t) || now.repo.toLowerCase() !== repo.toLowerCase()) throw new ReleaseError('Only omniAI’s own code can be released from here.');
    if (!now.ready) problems.push('The change is not handed off to Review yet, or something changed after that.');
    if (now.gate !== 'passed') problems.push(now.gate === 'failed' ? 'The tests failed.' : 'The tests have not passed on exactly this version.');
    if (now.pushProblem) problems.push(now.pushProblem);
    if (now.secrets.length) problems.push(`Possible passwords or keys in the change: ${now.secrets.map((s) => s.file).join(', ')}.`);
    const text = await proj.git(t.worktree, ['-c', 'core.quotePath=false', 'diff', '--text', '--no-ext-diff', '--no-textconv', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', t.baseSha, now.sha || 'HEAD']); if (text.code !== 0) throw new ReleaseError('omniAI could not read the change.');
    const mine = findPersonal(`${text.out}\n+++ b/(the title)\n+${t.title || ''}`, [...names, ...await personal()]); if (mine.length) problems.push(`Something personal of the user (a name, email address, computer name or folder) is in: ${mine.slice(0, 5).join(', ')}. This code is public: take it out.`);
    const last = (await latest()) || '0.0.0'; if (!newer(v, last)) problems.push(`The version in package.json (${v || 'none'}) must be higher than the released one (${last}).`);
    let notes = ''; try { notes = fs.readFileSync(path.join(t.worktree, 'CHANGELOG.md'), 'utf8'); } catch {} if (v && !notes.includes(`## ${v}`)) problems.push(`CHANGELOG.md has no part "## ${v}" that says what changed.`);
    const d = await proj.git(t.worktree, ['-c', 'core.quotePath=false', 'diff', '--name-status', '--no-renames', t.baseSha, now.sha || 'HEAD']); if (d.code !== 0) throw new ReleaseError('omniAI could not list the changed files.');
    const files = d.out.split('\n').filter(Boolean).map((l) => { const [s, ...f] = l.split('\t'); return { s, f: f.join('\t') }; });
    if (!files.length) problems.push('Nothing was changed.');
    const g = files.filter((x) => GUARDED.test(x.f)); if (g.length) care.push(`It changes parts that keep updates and sign-ins safe (${g.map((x) => x.f).slice(0, 4).join(', ')}).`);
    const other = files.some((x) => x.f === 'package.json') ? (await proj.git(t.worktree, ['diff', '-U0', t.baseSha, now.sha || 'HEAD', '--', 'package.json'])).out.split('\n').filter((l) => /^[+-](?![+-])/.test(l) && !/^[+-]\s*"version"\s*:/.test(l)) : []; if (other.length) care.push('It changes package.json beyond the version number (for example how the tests run).');
    const gone = files.filter((x) => x.s === 'D' && /^test\//.test(x.f)); if (gone.length) care.push(`It removes tests (${gone.map((x) => x.f).slice(0, 4).join(', ')}).`);
    const by = [...new Set(t.reviews.filter((r) => r.sha === now.sha && r.by !== t.implementer).map((r) => r.by))], lastOf = (id) => t.reviews.filter((r) => r.sha === now.sha && r.by === id).at(-1);
    if (!by.length) care.push('No other AI reviewed exactly this version.'); else { const no = by.filter((id) => !publisher.saysReady(lastOf(id).text)); if (no.length) care.push(`Not every reviewer says it is ready (${no.join(', ')}).`); }
    return { version: v, sha: now.sha, files: files.length, problems, care, now };
  }
  const set = (id, x) => { proj.update(id, (t) => { t.release = { ...(t.release || {}), ...x, at: Date.now() }; }); };
  const must = async (args, what) => { const r = await gh(args); if (r.code !== 0) throw new ReleaseError(`${what}: ${(r.err || r.out).trim().split('\n').slice(-2).join(' ').slice(0, 300)}`); return r.out; };
  // Starts a workflow on a branch and waits for that very run.
  async function workflow(id, file, ref, sha, what) {
    const list = async () => JSON.parse(await must(['api', `repos/${repo}/actions/workflows/${file}/runs?event=workflow_dispatch&per_page=20`, '--jq', '[.workflow_runs[] | {id, status, conclusion, head_sha, html_url}]'], 'GitHub did not answer') || '[]');
    const before = new Set((await list()).map((r) => r.id)); await must(['workflow', 'run', file, '--repo', repo, '--ref', ref], `${what} could not start`);
    for (const end = Date.now() + limitMs; Date.now() < end;) {
      await sleep(pollMs); let run; try { run = (await list()).find((r) => !before.has(r.id) && (!sha || r.head_sha === sha)); } catch { continue; } // a short break in the connection is not a failure
      if (run) set(id, { link: run.html_url });
      if (run?.status === 'completed') { if (run.conclusion !== 'success') throw new ReleaseError(`${what} did not pass on GitHub (${run.conclusion}). Nobody got this update.`); return; }
    }
    throw new ReleaseError(`${what} took too long on GitHub.`);
  }
  async function go(id, auto, names) {
    let t = proj.getTask(id);
    const resume = t.release?.merged && t.release.sha === t.candidateSha; // it was merged already, only publishing is left
    if (!resume) {
      set(id, { stage: 'checking', auto, error: '', link: '', merged: '', url: '' });
      const c = await check(id, names); if (c.problems.length) throw new ReleaseError(c.problems.join(' ')); if (auto && c.care.length) throw new ReleaseError(`This one needs your own click: ${c.care.join(' ')}`);
      const m = await may(); if (!m.ok) throw new ReleaseError(m.why);
      set(id, { stage: 'push', version: c.version, sha: c.sha });
      await publisher.approve(id, c.now); const p = await publisher.publish(id); if (!p.pr) throw new ReleaseError(p.prError || 'The pull request could not be opened. Install the GitHub command (gh) and sign in.');
      set(id, { stage: 'tests', pr: p.pr.url }); t = proj.getTask(id);
      await workflow(id, 'build.yml', t.branch, c.sha, 'The tests');
      set(id, { stage: 'merge' }); await must(['pr', 'merge', String(p.pr.number), '--repo', repo, '--squash', '--match-head-commit', c.sha], 'The change could not be added to omniAI');
      const merged = (await must(['pr', 'view', String(p.pr.number), '--repo', repo, '--json', 'mergeCommit', '--jq', '.mergeCommit.oid'], 'GitHub did not answer')).trim(); set(id, { merged: merged || 'yes' });
    }
    const v = proj.getTask(id).release.version; set(id, { stage: 'publish', error: '' });
    if (!newer(v, (await latest()) || '0.0.0')) { const r = await gh(['api', `repos/${repo}/releases/tags/v${v}`]); if (r.code !== 0) throw new ReleaseError(`Version ${v} is no longer newer than the released one.`); }
    else await workflow(id, 'publish.yml', t.base, '', 'Publishing');
    const url = (await must(['api', `repos/${repo}/releases/tags/v${v}`, '--jq', '.html_url'], `Version ${v} is not on the release page`)).trim();
    set(id, { stage: 'done', url, link: '' }); log('self-release', v, auto ? 'auto' : 'click');
  }
  // One release at a time. It goes on when the page is closed; progress is kept in the task.
  function start(id, { auto = false, names = [] } = {}) {
    if (running.size) throw new ReleaseError(running.has(id) ? 'It is already being released.' : 'Another version is being released. Wait until that is done.');
    const p = go(id, auto, names).catch((e) => { set(id, { stage: 'failed', error: e.message }); log('self-release-failed', JSON.stringify(String(e.message).slice(0, 300))); }).finally(() => running.delete(id));
    running.set(id, p); return p;
  }
  const status = (id) => { const r = proj.getTask(id).release || null; return r && !running.has(id) && !['done', 'failed'].includes(r.stage) ? { ...r, stage: 'failed', error: 'omniAI was closed during the release. Press Release again: it goes on where it can.' } : r; };
  return { may, bump, check, start, status };
}
module.exports = { createRelease, ReleaseError, GUARDED, newer, findPersonal };
