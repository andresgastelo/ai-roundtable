// Projects mode: saved projects, tasks on their own branch and git worktree, checkpoints, tests, and the
// rules about who may write. Everything is decided here, on this computer, never by what an AI says.
//
// Files (in the omniAI data folder, ~/.omniAI by default):
//   projects.json         saved projects  { id, name, path, remote, base }
//   tasks.json            tasks           { id, projectId, title, base, baseSha, branch, worktree, phase, implementer, ... }
//   worktrees/<p>/<task>  one git worktree per task (your own checkout is never edited)
//   logs/<task>-<n>.log   full test logs
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { readJson, writeJson } = require('./store.js');
const { runSafe, runShell, resolveCommand, scrubEnv, NO_TOKEN } = require('./process.js');
const { SAFE_GIT } = require('./gitsafe.js');

let cfg = { dataDir: () => path.join(os.homedir(), '.omniAI'), projectsDir: () => path.join(os.homedir(), 'omniAI Projects'), log: () => {} };
function init(options) { cfg = { ...cfg, ...options }; cache = null; }

class TaskError extends Error { constructor(message, extra) { super(message); Object.assign(this, extra || {}); } }
const PHASES = ['plan', 'implement', 'review', 'ship'];
const ID = /^[a-z0-9][a-z0-9-]{2,63}$/;
const newId = (prefix) => `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
const slug = (t) => String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'task';

// ---------- storage ----------
let cache = null;
const file = (n) => path.join(cfg.dataDir(), n);
// Up to v0.8.26, Windows ran test commands that contain quotes wrongly, and a failing one could look passed.
// Results from then are not proof of anything: they count as "not run" (results since carry runner: 2).
function untrusted(result, cmd, win = process.platform === 'win32') { return win && result.runner !== 2 && String(cmd || '').includes('"'); }
function load() {
  if (cache) return cache;
  const read = (n) => readJson(file(n), [], { ok: Array.isArray, log: cfg.log });
  cache = { projects: read('projects.json'), tasks: read('tasks.json') };
  for (const t of cache.tasks) {
    if (t.tests && untrusted(t.tests, t.tests.cmd)) { t.tests = null; t.approval = null; t.retest = true; }
  }
  return cache;
}
function save() {
  writeJson(file('projects.json'), cache.projects);
  writeJson(file('tasks.json'), cache.tasks);
}

// ---------- git, without the person's credentials for AI turns ----------
// The env the AI apps get in a task: no GitHub token, no saved git sign-in, no password prompts, no SSH push.
// This stops casual pushing; an app running as you could still work around it (only Codex's sandbox is a wall).
let crlf = null;
function aiEnv() {
  const empty = path.join(cfg.dataDir(), 'no-credentials');
  fs.mkdirSync(path.join(empty, 'gh'), { recursive: true });
  const gitconfig = path.join(empty, 'gitconfig');
  // Keep your line-ending setting: without it, git on Windows would show every file as changed.
  if (crlf === null) { const r = spawnSync('git', ['config', '--get', 'core.autocrlf'], { encoding: 'utf8', windowsHide: true, cwd: empty }); crlf = /^(true|input|false)$/.test((r.stdout || '').trim()) ? r.stdout.trim() : ''; }
  const text = `[credential]\n\thelper =\n[core]\n\tsshCommand = false\n${crlf ? `\tautocrlf = ${crlf}\n` : ''}`;
  let now = ''; try { now = fs.readFileSync(gitconfig, 'utf8'); } catch {}
  if (now !== text) fs.writeFileSync(gitconfig, text);
  return {
    GH_CONFIG_DIR: path.join(empty, 'gh'), // A made-up token: an empty one would make gh fall back to the sign-in kept in the computer's password store.
    GH_TOKEN: NO_TOKEN, GITHUB_TOKEN: NO_TOKEN, GH_ENTERPRISE_TOKEN: NO_TOKEN,
    GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never',
    GIT_ASKPASS: '', SSH_ASKPASS: '', GIT_SSH_COMMAND: 'false',
  };
}
async function git(dir, args, { who, timeoutMs = 120000, input = '', env: more = {} } = {}) {
  const id = who ? ['-c', `user.name=${who.name}`, '-c', `user.email=${who.email}`] : [];
  const env = { ...process.env, ...more, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  try {
    const r = await runSafe('git', [...SAFE_GIT, ...id, ...args], { cwd: dir, env, timeoutMs, input, label: 'git' });
    return { code: r.code, out: r.out, err: r.err };
  } catch (e) { return { code: -1, out: '', err: e.message }; }
}
const gitOk = async (dir, args, opts) => {
  const r = await git(dir, args, opts);
  if (r.code !== 0) throw new TaskError(`git ${args[0]} failed: ${(r.err || r.out).trim().split('\n').slice(-3).join(' ').slice(0, 300)}`);
  return r.out.trim();
};
const OMNI = { name: 'omniAI', email: 'omniai@localhost' };

// ---------- projects ----------
function listProjects() { return load().projects; }
function getProject(id) {
  const p = load().projects.find((x) => x.id === id);
  if (!p) throw new TaskError('Project not found.');
  return p;
}
function setProject(id, what) { Object.assign(getProject(id), what); save(); }
const NO_GIT = 'Projects need Git, which is not installed on this computer. In 📁 Projects click "Sign in to GitHub": it installs Git (and the GitHub app) for you.';
const needGit = () => { if (!resolveCommand('git')) throw new TaskError(NO_GIT, { github: true }); };
async function addLocalProject(dir, name = '') {
  needGit();
  if (typeof dir !== 'string' || !path.isAbsolute(dir.trim())) throw new TaskError('Give the full path of a folder that has your project (a git checkout).');
  dir = path.resolve(dir.trim());
  if (!fs.existsSync(path.join(dir, '.git'))) throw new TaskError(`${dir} is not a git checkout. Use "Get from GitHub", or run "git init" there first.`);
  const top = await gitOk(dir, ['rev-parse', '--show-toplevel']);
  dir = path.resolve(top);
  const existing = load().projects.find((p) => path.resolve(p.path) === dir);
  if (existing) return existing;
  const remote = (await git(dir, ['remote', 'get-url', 'origin'])).out.trim();
  let base = (await git(dir, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])).out.trim().replace(/^origin\//, '');
  if (!base) base = (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim() || 'main';
  const p = { id: newId('p'), name: String(name || path.basename(dir)).slice(0, 80), path: dir, remote, base, added: Date.now() };
  load().projects.push(p); save();
  cfg.log('project-added', p.id);
  return p;
}
// "owner/name" or a URL. Uses the GitHub app (gh) when it's installed and signed in, otherwise git.
async function cloneProject(spec, { big = false } = {}) {
  needGit();
  spec = String(spec || '').trim();
  const short = spec.match(/^([\w.-]+)\/([\w.-]+)$/);
  const url = short ? `https://github.com/${short[1]}/${short[2]}` : spec;
  if (!/^(https:\/\/[\w.-]+\/[\w.-]+\/[\w.-]+?(\.git)?\/?|git@[\w.-]+:[\w.-]+\/[\w.-]+?(\.git)?)$/.test(url)) throw new TaskError('Give owner/name (like mrdoob/three.js) or the project address.');
  const name = slug(url.replace(/\/$/, '').split(/[/:]/).pop().replace(/\.git$/, ''));
  const base = cfg.projectsDir();
  fs.mkdirSync(base, { recursive: true });
  let dir = path.join(base, name);
  // Already downloaded: reuse it, but only if it is the same project (two people can both have an "app").
  const norm = (u) => String(u).trim().toLowerCase().replace(/^git@([^:]+):/, 'https://$1/').replace(/\/+$/, '').replace(/\.git$/, '');
  for (let n = 1; fs.existsSync(dir); n++, dir = path.join(base, `${name}-${n}`)) {
    if (fs.existsSync(path.join(dir, '.git')) && norm((await git(dir, ['remote', 'get-url', 'origin'])).out) === norm(url)) return addLocalProject(dir, path.basename(dir));
  }
  let r;
  if (resolveCommand('gh') && /github\.com/.test(url)) r = await runSafe('gh', ['repo', 'clone', url, dir, ...(big ? ['--', '--filter=blob:none'] : [])], { timeoutMs: 15 * 60000, label: 'gh' }).catch((e) => ({ code: -1, err: e.message, out: '' }));
  if (!r || r.code !== 0) r = await git(base, ['clone', ...(big ? ['--filter=blob:none'] : []), url, dir], { timeoutMs: 15 * 60000 });
  if (r.code !== 0) {
    const text = r.err + r.out;
    if (/github\.com/.test(url) && /not found|could not read (Username|from remote)|access rights|Authentication|403|denied|terminal prompts disabled|does not appear to be a git repository/i.test(text)) {
      throw new TaskError(await whyGithubRefused(url), { github: true });
    }
    throw new TaskError(`Download failed: ${text.trim().split('\n').pop().slice(0, 200)}`);
  }
  const p = await addLocalProject(dir, name), slugOf = url.match(/github\.com[/:]([\w.-]+)\//i);
  // Someone else's project: see foreignRules.
  if (!slugOf || slugOf[1].toLowerCase() !== (await githubStatus()).user.toLowerCase()) { p.foreign = true; p.from = slugOf ? `${slugOf[1]}/${url.replace(/\/$/, '').split(/[/:]/).pop().replace(/\.git$/, '')}` : ''; save(); }
  return p;
}
// Settings files of AI apps can start programs by themselves ("hooks", tool servers). In your own project you wrote them.
// In someone else's project nobody has checked them, so the AIs' copies leave them out (git keeps them in the history, unchanged).
const AI_SETTINGS = ['.claude/', '.mcp.json', '.gemini/', '.codex/', '.agents/', '.agent/', '.muse/', '.cursor/'];
const foreignRules = ['/*', ...AI_SETTINGS.map((x) => '!' + x)];

// A new app: make a new (private) GitHub project with your own GitHub account, then add it like any other project.
async function createGithubProject(name, { isPublic = false } = {}) {
  name = String(name || '').trim();
  if (!/^[\w.-]{1,100}$/.test(name) || /^\.+$/.test(name)) throw new TaskError('Give the new app a name with letters, numbers, - or _ (like my-new-app).');
  const gh = await githubStatus();
  if (!gh.signedIn) throw new TaskError(gh.installed ? 'Sign in to GitHub first (the button above), then try again.' : 'Connect GitHub first: click "Sign in to GitHub" above.', { github: true });
  const r = await runSafe('gh', ['repo', 'create', `${gh.user}/${name}`, isPublic ? '--public' : '--private', '--add-readme', '--description', 'Made with omniAI'], { timeoutMs: 120000, label: 'gh' });
  if (r.code !== 0) throw new TaskError(/already exists/i.test(r.err + r.out) ? `You already have a GitHub project called ${name}. Use ⬇ Get from GitHub with ${gh.user}/${name}, or pick another name.` : `GitHub could not make it: ${(r.err || r.out).trim().split('\n').pop().slice(0, 200)}`);
  return cloneProject(`${gh.user}/${name}`);
}

// GitHub: is the GitHub app (gh) installed, and is it signed in? (Uses your own GitHub account; omniAI never sees a password.)
async function githubStatus() {
  if (!resolveCommand('gh')) return { installed: false, signedIn: false, user: '', git: !!resolveCommand('git') };
  const r = await runSafe('gh', ['api', 'user', '--jq', '.login'], { timeoutMs: 20000, label: 'gh' }).catch(() => ({ code: -1, out: '' }));
  return { installed: true, signedIn: r.code === 0 && !!r.out.trim(), user: r.code === 0 ? r.out.trim().slice(0, 60) : '', git: !!resolveCommand('git') };
}
// Say which of the three it is: no GitHub app, not signed in, or a project this account cannot see.
async function whyGithubRefused(url) {
  const gh = await githubStatus();
  if (!gh.installed) return 'This project is private (or does not exist). To get private projects, connect GitHub: click "Sign in to GitHub" above. It installs the GitHub app if needed and opens github.com in your browser.';
  if (!gh.signedIn) return 'You are not signed in to GitHub yet, so omniAI cannot download private projects. Click "Sign in to GitHub" above, finish in your browser, then try again.';
  const m = url.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(\.git)?\/?$/);
  return `GitHub says ${m ? m[1] + '/' + m[2] : 'this project'} does not exist or your account (${gh.user}) has no access to it. Check the spelling, or ask its owner to add ${gh.user} as a collaborator.`;
}
function removeProject(id) {
  const c = load();
  if (c.tasks.some((t) => t.projectId === id && !t.closed)) throw new TaskError('Close this project\'s tasks first.');
  c.projects = c.projects.filter((p) => p.id !== id); save();
}

// ---------- tasks ----------
const pub = (t) => ({ ...t });
function getTask(id) {
  const t = load().tasks.find((x) => x.id === id);
  if (!t) throw new TaskError('Task not found.');
  return t;
}
function listTasks(projectId) { return load().tasks.filter((t) => !projectId || t.projectId === projectId).map(pub); }
const worktreeOf = (p, id) => path.join(cfg.dataDir(), 'worktrees', p.id, id);

// Fetch the base branch, then make a new branch + worktree for the task from it.
async function createTask(projectId, { title, base, baseSha: fromSha, replayOf } = {}) {
  const p = getProject(projectId);
  title = String(title || '').trim().slice(0, 120);
  if (!title) throw new TaskError('Give the task a short title.');
  base = String(base || p.base || 'main').trim();
  if (!/^[\w./-]{1,100}$/.test(base) || base.includes('..')) throw new TaskError('That base branch name is not valid.');
  let ref = base;
  if (p.remote) {
    const f = await git(p.path, ['fetch', '--quiet', 'origin', base], { timeoutMs: 300000 });
    if (f.code === 0) ref = `origin/${base}`;
    else if ((await git(p.path, ['rev-parse', '--verify', '--quiet', base])).code !== 0) throw new TaskError(`Could not get the base branch "${base}" from GitHub: ${(f.err || f.out).trim().split('\n').pop()}`);
  }
  // 🔁 Replay: start from exactly the commit another task started from, so two AIs can be compared fairly.
  if (fromSha && (!/^[0-9a-f]{40}$/.test(String(fromSha)) || (await git(p.path, ['cat-file', '-e', `${fromSha}^{commit}`])).code !== 0)) throw new TaskError('That starting commit is not in this project.');
  const baseSha = fromSha || await gitOk(p.path, ['rev-parse', `${ref}^{commit}`]);
  const id = newId('t');
  const branch = `omniai/${slug(title)}-${id.slice(2, 6)}`;
  const worktree = worktreeOf(p, id);
  fs.mkdirSync(path.dirname(worktree), { recursive: true });
  if (p.foreign) {
    await gitOk(p.path, ['worktree', 'add', '--no-checkout', '-b', branch, worktree, baseSha]);
    await gitOk(worktree, ['sparse-checkout', 'set', '--no-cone', ...foreignRules]);
    await gitOk(worktree, ['checkout', branch], { timeoutMs: 15 * 60000 });
  } else await gitOk(p.path, ['worktree', 'add', '-b', branch, worktree, baseSha]);
  const t = { id, projectId: p.id, title, base, baseSha, branch, worktree, phase: 'plan', implementer: '', reviewers: [],
    checkpoints: [], candidateSha: '', reviews: [], approval: null, tests: null, testCmd: detectTestCmd(worktree), pendingPatch: null, pr: null, created: Date.now(),
    ...(replayOf ? { replayOf: String(replayOf) } : {}) };
  load().tasks.push(t); save();
  cfg.log('task-created', id, p.id);
  return pub(t);
}
function detectTestCmd(dir) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    if (pkg.scripts?.test && !/no test specified/.test(pkg.scripts.test)) return 'npm test';
  } catch {}
  if (['pytest.ini', 'pyproject.toml', 'setup.cfg', 'tox.ini'].some((f) => fs.existsSync(path.join(dir, f)))) return 'python -m pytest -q';
  if (fs.existsSync(path.join(dir, 'Cargo.toml'))) return 'cargo test';
  if (fs.existsSync(path.join(dir, 'go.mod'))) return 'go test ./...';
  return '';
}
function update(id, fn) { const t = getTask(id); fn(t); t.updated = Date.now(); save(); return pub(t); }

// Changing the work in any way makes a new candidate, so earlier reviews and approval no longer apply.
function invalidate(t, why) {
  if (t.approval) cfg.log('approval-cleared', t.id, why);
  t.approval = null;
}
function setImplementer(id, pid) {
  if (/^custom:/.test(String(pid || ''))) throw new TaskError('This AI can only talk and review. Choose another implementer.');
  if (pid && getTask(id).private && !isLocalAi(pid)) throw new TaskError('🔒 This task is local only: its code may only go to an AI on this computer (Ollama). Turn off "Local only" first.');
  return update(id, (t) => {
    if (t.implementer && t.implementer !== pid) {
      invalidate(t, 'implementer changed');
      // Cross-implementer handoff: the next implementer's first turn is told what the last one left behind.
      if (t.checkpoints.length || t.tests) t.handoff = { from: t.implementer, at: Date.now() };
    }
    t.implementer = String(pid || '');
    t.reviewers = t.reviewers.filter((r) => r !== t.implementer);
  });
}
function setReviewers(id, list) { return update(id, (t) => { t.reviewers = (Array.isArray(list) ? list : []).map(String).filter((r) => r && r !== t.implementer && (!t.private || isLocalAi(r))).slice(0, 8); }); }
function setTestCmd(id, cmd) {
  cmd = String(cmd || '').trim();
  if (cmd.length > 300 || /[\r\n]/.test(cmd)) throw new TaskError('Test command must be one line.');
  const bad = commandPolicy(cmd);
  if (bad) throw new TaskError(`omniAI won't use that as the test command: ${bad}`);
  return update(id, (t) => { t.testCmd = cmd; });
}
// Command policy for the test command (it runs after every implementer turn, on code the AIs wrote):
// it may build and test, but never publish, push, delete outside the project or run a script from the internet.
const POLICY = [
  [/\bgit\s+(push|remote\s+(add|set-url))\b|\bgh\s+(pr|release|repo|api|secret|auth)\b/i, 'it pushes or talks to GitHub. Only you push, from 🚀 Push / Open PR.'],
  [/\b(npm|pnpm|yarn|cargo|twine|gem|dotnet\s+nuget|poetry)\s+(publish|push|upload)\b|\bvsce\s+publish\b|\bdocker\s+push\b/i, 'it publishes a package or image.'],
  [/\b(curl|wget|iwr|invoke-webrequest|irm|invoke-restmethod)\b[^|]*\|\s*(ba|z)?sh\b|\|\s*(iex|invoke-expression)\b/i, 'it runs a script downloaded from the internet.'],
  [/\brm\s+(-\w*\s+)*[\/~](\s|$)|\bformat(\.com)?\s+[a-z]:|\b(rd|rmdir)\s+\/s\s+[a-z]:\\?(\s|$)|\bdel\s+\/[sfq]\b.*[a-z]:\\(\s|$)|\bmkfs\b|\bshutdown\b|\breg\s+delete\b/i, 'it could delete or change things outside the project.'],
  [/\b(sudo|runas)\b/i, 'it asks for administrator rights.'],
];
function commandPolicy(cmd) { for (const [re, why] of POLICY) if (re.test(cmd)) return why; return ''; }

// ---------- 🧠 Verified project memory ----------
// Facts every AI gets with each task of the project. Only VERIFIED facts are given to the AIs:
// ones omniAI checked itself (from the files and its own test runs), and ones you confirmed.
// AIs can propose facts (a line starting with "MEMORY:"); they wait for you to confirm them.
function projectOf(idOrTask) { return getProject(typeof idOrTask === 'string' ? idOrTask : idOrTask.projectId); }
function memoryList(projectId) { return (getProject(projectId).memory ||= []); }
function addMemory(projectId, text, { by = 'you', verified = by === 'you' } = {}) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!text) throw new TaskError('Write the fact to remember.');
  const list = memoryList(projectId);
  if (list.some((m) => m.text.toLowerCase() === text.toLowerCase())) return list;
  if (list.length >= 60) throw new TaskError('This project already remembers 60 facts. Remove some first.');
  list.push({ id: newId('m'), text, by, verified: !!verified, at: Date.now() });
  save(); return list;
}
function setMemory(projectId, memId, { verified, text, remove } = {}) {
  const list = memoryList(projectId);
  const i = list.findIndex((m) => m.id === memId);
  if (i < 0) throw new TaskError('That memory entry is gone.');
  if (remove) list.splice(i, 1);
  else { if (typeof verified === 'boolean') list[i].verified = verified; if (typeof text === 'string' && text.trim()) list[i].text = text.replace(/\s+/g, ' ').trim().slice(0, 300); }
  save(); return list;
}
// Facts omniAI can see for itself in the project files (always true for this commit).
function autoFacts(dir) {
  const has = (f) => fs.existsSync(path.join(dir, f));
  const facts = [];
  let files = [];
  try { files = fs.readdirSync(dir); } catch {}
  if (has('package.json')) {
    let pkg = {}; try { pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')); } catch {}
    const pm = has('pnpm-lock.yaml') ? 'pnpm' : has('yarn.lock') ? 'yarn' : has('bun.lockb') ? 'bun' : 'npm';
    facts.push(`Node.js project (${pm})${pkg.type === 'module' ? ', ES modules' : ''}${Object.keys(pkg.scripts || {}).length ? `; scripts: ${Object.keys(pkg.scripts).slice(0, 8).join(', ')}` : ''}.`);
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    const notable = deps.filter((d) => /^(react|vue|svelte|next|vite|three|express|typescript|jest|vitest|mocha|playwright|electron|phaser|pixi\.js)$/.test(d));
    if (notable.length) facts.push(`Uses ${notable.join(', ')}.`);
  }
  if (has('requirements.txt') || has('pyproject.toml')) facts.push(`Python project (${has('pyproject.toml') ? 'pyproject.toml' : 'requirements.txt'}).`);
  if (has('Cargo.toml')) facts.push('Rust project (Cargo).');
  if (has('go.mod')) facts.push('Go project (go.mod).');
  if (files.some((f) => /\.uproject$/i.test(f))) facts.push(`Unreal Engine project (${files.find((f) => /\.uproject$/i.test(f))}).`);
  if (files.some((f) => /\.(sln|csproj)$/i.test(f))) facts.push('.NET project.');
  if (has('index.html')) facts.push('Has index.html at the root (can be played in the browser with ▶ Play).');
  return facts;
}
const GENERAL_TEST = /^((npm|pnpm|yarn|bun) (run )?test|(python3? -m |py -m )?(pytest|unittest)|cargo test|go test( \.\/\.\.\.)?|dotnet test|mvn test|gradle test|(\.\/)?gradlew(\.bat)? test|make test|node --test)\s*$/;
// The memory block for an AI's message: omniAI's own facts, the last verified test command, your confirmed facts.
function memoryContext(t) {
  const p = projectOf(t);
  const lines = autoFacts(t.worktree).map((f) => `- ${f} (checked by omniAI)`);
  // This task's own command. Without one, only a general command from another task (npm test, pytest…): a one-off check
  // such as `node check-login.js` belongs to that other task, and made AIs go looking for its files.
  if (t.testCmd) lines.push(`- This task's tests: \`${t.testCmd}\` (omniAI runs them itself)`);
  else {
    const lastPass = load().tasks.filter((x) => x.projectId === p.id && x.tests?.passed && GENERAL_TEST.test(x.tests.cmd)).sort((a, b) => b.tests.at - a.tests.at)[0];
    if (lastPass) lines.push(`- This project's tests run with \`${lastPass.tests.cmd}\` (checked by omniAI)`);
  }
  for (const m of (p.memory || []).filter((x) => x.verified)) lines.push(`- ${m.text}`);
  return lines.length ? `PROJECT MEMORY (verified facts about this project):\n${lines.join('\n')}\nIf you learn something lasting about this project, add a line starting with "MEMORY:" at the end of your reply; the user confirms it before it is used.` : 'If you learn something lasting about this project, add a line starting with "MEMORY:" at the end of your reply; the user confirms it before it is used.';
}
// "MEMORY: …" lines an AI wrote become unconfirmed memory (the user confirms them).
function proposeMemory(t, by, text) {
  const found = [...String(text).matchAll(/^\s*(?:[-*]\s*)?\**MEMORY:\**\s*(.{3,300})$/gim)].map((m) => m[1].trim()).slice(0, 5);
  for (const f of found) { try { addMemory(t.projectId, f, { by, verified: false }); } catch {} }
  return found;
}

// The handoff note for a new implementer: who worked before, what they saved, how the tests stand.
function handoffNote(t, labelOf = (x) => x) {
  if (!t.handoff) return '';
  const cps = t.checkpoints.slice(-8).map((c) => `  - ${c.sha.slice(0, 10)} ${c.label} (${c.by})`).join('\n');
  return `HANDOFF: you take over this task from ${labelOf(t.handoff.from)}. Their work is already in this folder.` +
    (cps ? `\nTheir checkpoints (latest last):\n${cps}` : '') + `\n${testSummary(t)}\nStart by reading the changed files, then continue the task; don't redo what is done.`;
}
function clearHandoff(id) { return update(id, (t) => { delete t.handoff; }); }

// ⟳ Update from base: bring the latest base branch into the task branch (a merge commit in the task copy).
// Only in Plan/Implement with no unsaved changes; on a conflict nothing changes and the files are listed.
async function syncFromBase(id) {
  const t = getTask(id);
  const p = getProject(t.projectId);
  if (!['plan', 'implement'].includes(t.phase)) throw new TaskError('Update from base in Plan or Implement (go back to Implement first).');
  if (await isDirty(t)) await checkpoint(id, 'before update from base');
  let ref = t.base;
  if (p.remote) {
    const f = await git(p.path, ['fetch', '--quiet', 'origin', t.base], { timeoutMs: 300000 });
    if (f.code !== 0) throw new TaskError(`Could not get the latest "${t.base}" from GitHub: ${(f.err || f.out).trim().split('\n').pop()}`);
    ref = `origin/${t.base}`;
  }
  const latest = await gitOk(p.path, ['rev-parse', `${ref}^{commit}`]);
  if ((await git(t.worktree, ['merge-base', '--is-ancestor', latest, 'HEAD'])).code === 0) return { task: pub(t), changed: false, latest };
  const m = await git(t.worktree, ['merge', '--no-edit', '--no-ff', '-m', `Update from ${t.base}`, latest], { who: OMNI });
  if (m.code !== 0) {
    const conflicts = (await git(t.worktree, ['diff', '--name-only', '--diff-filter=U'])).out.trim().split('\n').filter(Boolean);
    await git(t.worktree, ['merge', '--abort']);
    const e = new TaskError(`The latest ${t.base} conflicts with this task in: ${conflicts.join(', ') || 'some files'}. Nothing was changed. Ask the implementer to update those files, or restart the task from the new base.`);
    e.conflicts = conflicts; throw e;
  }
  const sha = await head(t);
  return { task: update(id, (x) => { x.baseSha = latest; x.checkpoints.push({ sha, label: `updated from ${x.base}`, by: OMNI.name, at: Date.now() }); x.candidateSha = ''; invalidate(x, 'updated from base'); }), changed: true, latest };
}

// After omniAI was closed or crashed in the middle of a turn: nothing is lost. Unsaved work in a task becomes a
// checkpoint, and the turn that was running is noted so the page can say so.
function markRunning(id, pid, turnId) { return update(id, (t) => { t.running = { by: pid, turnId, at: Date.now() }; }); }
function clearRunning(id) { try { return update(id, (t) => { delete t.running; }); } catch { return null; } }
async function recoverAfterRestart() {
  const out = [];
  for (const t of load().tasks.filter((x) => !x.closed)) {
    try {
      if (!fs.existsSync(t.worktree)) continue;
      const was = t.running;
      const sha = await checkpoint(t.id, was ? 'recovered after omniAI closed during a turn' : 'recovered unsaved changes after omniAI restarted');
      if (was || sha) { update(t.id, (x) => { delete x.running; x.recovered = { by: was?.by || '', sha: sha || '', at: Date.now() }; }); out.push(t.id); }
    } catch (e) { cfg.log('recover-failed', t.id, e.message); }
  }
  return out;
}

// ---------- 📊 Outcomes (kept on this computer only) ----------
// One line per event: an implementer turn (tests, fix rounds, time), a review (ready or not), a push.
function outcomesFile() { return path.join(cfg.dataDir(), 'outcomes.jsonl'); }
function recordOutcome(ev) {
  try { fs.mkdirSync(cfg.dataDir(), { recursive: true }); fs.appendFileSync(outcomesFile(), JSON.stringify({ at: Date.now(), runner: 2, ...ev }) + '\n'); } catch (e) { cfg.log('outcome-failed', e.message); }
}
function readOutcomes() {
  try { return fs.readFileSync(outcomesFile(), 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
}
// Per AI: how its work turned out, plus plain-English hints drawn from the numbers ("rules").
function outcomeStats({ projectId = '' } = {}) {
  const cmdOf = Object.fromEntries(load().tasks.map((t) => [t.id, t.testCmd]));
  const evs = readOutcomes().filter((e) => !projectId || e.projectId === projectId)
    .map((e) => (e.type === 'implement' && e.tests && untrusted(e, cmdOf[e.taskId]) ? { ...e, tests: null } : e));
  const by = {};
  const row = (id) => (by[id] ||= { id, turns: 0, tested: 0, firstTry: 0, passed: 0, fixRounds: 0, ms: 0, reviews: 0, ready: 0, pushed: 0 });
  for (const e of evs) {
    if (e.type === 'implement') {
      const r = row(e.by); r.turns++; r.ms += e.ms || 0;
      if (e.tests !== null && e.tests !== undefined) { r.tested++; r.fixRounds += e.fixRounds || 0; if (e.tests && !e.fixRounds) r.firstTry++; if (e.tests) r.passed++; }
    } else if (e.type === 'review') { const r = row(e.by); r.reviews++; if (e.ready) r.ready++; }
    else if (e.type === 'push' && e.by) row(e.by).pushed++;
  }
  const list = Object.values(by).map((r) => ({ ...r, firstTryRate: r.tested ? Math.round((100 * r.firstTry) / r.tested) : null, avgSeconds: r.turns ? Math.round(r.ms / r.turns / 1000) : null }));
  const hints = [];
  const rated = list.filter((r) => r.tested >= 3).sort((a, b) => b.firstTryRate - a.firstTryRate);
  if (rated.length >= 2 && rated[0].firstTryRate > rated.at(-1).firstTryRate) hints.push({ kind: 'best', id: rated[0].id, text: `passes the tests first time most often (${rated[0].firstTryRate}% of ${rated[0].tested} tested turns).` });
  for (const r of rated) if (r.firstTryRate < 50) hints.push({ kind: 'fix', id: r.id, text: `often fails the tests at first (${r.firstTryRate}% first time): keep Fix rounds at 2 or more for it, or give it smaller tasks.` });
  const fast = list.filter((r) => r.turns >= 3).sort((a, b) => a.avgSeconds - b.avgSeconds);
  if (fast.length >= 2) hints.push({ kind: 'fast', id: fast[0].id, text: `is the fastest implementer here (about ${fast[0].avgSeconds} s a turn).` });
  return { ais: list, hints, events: evs.length };
}

// ⏱ Time budget per implementer turn (minutes, fix rounds included; 0 = no limit) and 🔒 local-only tasks.
function setBudget(id, minutes) {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n < 0 || n > 240) throw new TaskError('Time budget must be 0 to 240 minutes.');
  return update(id, (t) => { t.budgetMin = Math.round(n); });
}
// Private task: its code may only go to AIs that run on this computer (Ollama), never to an online service.
const LOCAL_AIS = /^ollama(:|$)/;
function isLocalAi(pid) { return LOCAL_AIS.test(String(pid || '')); }
function setPrivate(id, on) {
  return update(id, (t) => {
    t.private = !!on;
    if (t.private) {
      if (t.implementer && !isLocalAi(t.implementer)) { invalidate(t, 'made private'); t.implementer = ''; }
      t.reviewers = t.reviewers.filter(isLocalAi);
    }
  });
}

// How many times omniAI sends failing test output back to the implementer after its turn (0 = never).
function repairRoundsOf(t) { return Number.isInteger(t.repairRounds) ? t.repairRounds : 2; }
function setRepairRounds(id, n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 0 || n > 5) throw new TaskError('Fix rounds must be 0 to 5.');
  return update(id, (t) => { t.repairRounds = n; });
}
function closeTask(id) { return update(id, (t) => { t.closed = Date.now(); }); }

// What the AI with this id may do in this task, decided here (never by the page or the AI):
// 'write' = the implementer during Implement; 'read' = reviewers during Review; 'none' otherwise.
function permissionFor(t, pid) {
  if (t.closed) return 'none';
  if (t.phase === 'implement' && pid && pid === t.implementer) return 'write';
  if (t.phase === 'review' && pid !== t.implementer) return 'read';
  return 'none';
}

async function head(t) { return gitOk(t.worktree, ['rev-parse', 'HEAD']); }
async function isDirty(t) { return (await gitOk(t.worktree, ['status', '--porcelain'])).length > 0; }

// Save whatever is in the worktree as a checkpoint commit (no-op when nothing changed).
async function checkpoint(id, label, who = OMNI) {
  const t = getTask(id);
  if (!(await isDirty(t))) return null;
  await gitOk(t.worktree, ['add', '-A', ...(getProject(t.projectId).foreign ? ['--sparse'] : [])]);
  // "Changed" files that are the same once added (line endings on Windows, file modes): nothing to save.
  if ((await git(t.worktree, ['diff', '--cached', '--quiet'])).code === 0) return null;
  await gitOk(t.worktree, ['commit', '-q', '--no-verify', '-m', `checkpoint: ${String(label).replace(/\s+/g, ' ').slice(0, 150)}`], { who });
  const sha = await head(t);
  update(id, (x) => { x.checkpoints.push({ sha, label: String(label).slice(0, 150), by: who.name, at: Date.now() }); invalidate(x, 'new checkpoint'); x.candidateSha = ''; });
  return sha;
}
// Go back to a checkpoint (or the start of the task). Later changes are dropped from the worktree.
async function restore(id, sha) {
  const t = getTask(id);
  const known = sha === t.baseSha || t.checkpoints.some((c) => c.sha === sha) || sha === t.candidateSha;
  if (!/^[0-9a-f]{40}$/.test(String(sha)) || !known) throw new TaskError('That is not one of this task\'s checkpoints.');
  await gitOk(t.worktree, ['reset', '-q', '--hard', sha]);
  await gitOk(t.worktree, ['clean', '-qfd']);
  // A checkpoint from before "Update from base" starts at the older base again. Keeping the newer one would make the
  // candidate undo your teammates' changes.
  const from = (await git(t.worktree, ['merge-base', sha, t.baseSha])).out.trim();
  return update(id, (x) => {
    if (/^[0-9a-f]{40}$/.test(from)) x.baseSha = from;
    const i = x.checkpoints.findIndex((c) => c.sha === sha);
    x.checkpoints = i >= 0 ? x.checkpoints.slice(0, i + 1) : [];
    if (sha !== x.candidateSha) x.candidateSha = '';
    invalidate(x, 'restored');
  });
}
// Implement -> Review: all checkpoints become one clean commit by the implementer: the candidate.
async function squashForReview(id, who) {
  const t = getTask(id);
  if (await isDirty(t)) await checkpoint(id, 'end of implement', who);
  if ((await git(t.worktree, ['merge-base', '--is-ancestor', t.baseSha, 'HEAD'])).code !== 0) throw new TaskError('This task no longer builds on its base, so its change would undo other people\'s work. Click ⟳ Update from base first.');
  const diff = await git(t.worktree, ['diff', '--quiet', t.baseSha, 'HEAD']);
  if (diff.code === 0) throw new TaskError('There are no changes to review yet.');
  // Tests that ran on exactly these files still count for the candidate (same files, new clean commit).
  const treeOf = (rev) => gitOk(t.worktree, ['rev-parse', `${rev}^{tree}`]).catch(() => '');
  const testedTree = t.tests?.sha && !t.tests.dirty ? await treeOf(t.tests.sha) : '';
  await gitOk(t.worktree, ['reset', '-q', '--soft', t.baseSha]);
  await gitOk(t.worktree, ['commit', '-q', '--no-verify', '-m', t.title], { who });
  const sha = await head(t);
  const sameFiles = !!testedTree && testedTree === (await treeOf(sha));
  return update(id, (x) => { if (x.tests && sameFiles) x.tests = { ...x.tests, sha, testedSha: x.tests.sha }; x.candidateSha = sha; x.checkpoints = [{ sha, label: 'candidate for review', by: who.name, at: Date.now() }]; x.phase = 'review'; invalidate(x, 'new candidate'); });
}
async function setPhase(id, phase, who = OMNI) {
  if (!PHASES.includes(phase)) throw new TaskError('Unknown phase.');
  const t = getTask(id);
  if (phase === 'implement' && !t.implementer) throw new TaskError('Choose who implements first.');
  if (phase === 'review' && t.phase === 'implement') return squashForReview(id, who);
  if (phase === 'review' && !t.candidateSha) throw new TaskError('Hand off from Implement first, so there is a candidate to review.');
  if (phase === 'ship' && !t.candidateSha) throw new TaskError('There is nothing reviewed to ship yet.');
  return update(id, (x) => { x.phase = phase; if (phase === 'implement') invalidate(x, 'back to implement'); });
}

// Reviews count only for the exact commit they looked at.
function addReview(id, by, sha, text) {
  return update(id, (t) => { t.reviews.push({ by, sha, text: String(text).slice(0, 20000), at: Date.now() }); });
}

// What the thread shows: project, base, candidate, changed files, diff, tests.
async function status(id) {
  const t = getTask(id);
  const p = getProject(t.projectId);
  const [headSha, files, stat, dirty] = await Promise.all([
    head(t).catch(() => ''),
    git(t.worktree, ['diff', '--name-status', t.baseSha]).then((r) => r.out.trim().split('\n').filter(Boolean).map((l) => { const [s, ...f] = l.split('\t'); return { status: s, file: f.join(' → ') }; })),
    git(t.worktree, ['diff', '--shortstat', t.baseSha]).then((r) => r.out.trim()),
    isDirty(t).catch(() => false),
  ]);
  return { task: pub(t), project: { id: p.id, name: p.name, remote: p.remote, path: p.path }, head: headSha, dirty, files, stat,
    // Count reviewers, not messages: a reviewer who also speaks in the discussion still counts once.
    reviewsForCandidate: new Set(t.reviews.filter((r) => r.sha && r.sha === t.candidateSha).map((r) => r.by)).size };
}
// The change as a reviewer gets it: whole files, code first, then tests, then texts; what does not fit is named, never cut off silently.
async function reviewDiff(id, { max = 60000 } = {}) {
  const t = getTask(id), full = (await git(t.worktree, ['diff', '--no-color', '--find-renames', t.baseSha])).out, left = [];
  if (full.length <= max) return { text: full, full, left };
  const rank = (f) => /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|.*\.min\.\w+|.*\.lock)$/.test(f) ? 4 : /\.(md|txt|json|ya?ml|svg|csv)$/i.test(f) ? 3 : /(^|\/)(tests?|specs?|__tests__|fixtures)\//i.test(f) || /\.(test|spec)\.\w+$/.test(f) ? 2 : 1;
  const parts = full.split(/^(?=diff --git )/m).filter(Boolean).map((text) => ({ text, file: (text.match(/^\+\+\+ b\/(.+)$/m) || text.match(/^diff --git a\/.+ b\/(.+)$/m) || [])[1] || '?' })).sort((a, b) => rank(a.file) - rank(b.file) || a.text.length - b.text.length);
  let text = '', room = max;
  for (const p of parts) {
    if (p.text.length <= room) { text += p.text; room -= p.text.length; continue; }
    left.push(p.file);
    if (rank(p.file) < 3 && room > 4000) { const cut = p.text.slice(0, p.text.lastIndexOf('\n', room)); text += `${cut}\n… (the rest of ${p.file} is not shown)\n`; room = 0; }
  }
  return { text, full, left };
}
async function diff(id, { max = 200000, against } = {}) {
  const t = getTask(id);
  const r = await git(t.worktree, ['diff', '--no-color', '--find-renames', against || t.baseSha]);
  return r.out.length > max ? r.out.slice(0, max) + '\n… (diff cut here; it is longer)' : r.out;
}

// Tests are run by omniAI itself, in the worktree. Full log saved; the AIs get only the end.
async function runTests(id, { timeoutMs = 20 * 60000, turnId = '' } = {}) {
  const t = getTask(id);
  if (!t.testCmd) throw new TaskError('No test command set for this task. Set one in the task header (for example: npm test).');
  const t0 = Date.now();
  const cmd = t.testCmd; // may be changed while the tests run
  const shaBefore = await head(t).catch(() => '');
  const dirty = await isDirty(t).catch(() => true);
  let r;
  try {
    // The test command is yours (set in the task), not an AI's, so it runs through the shell like in a terminal.
    r = await runShell(cmd, { cwd: t.worktree, env: scrubEnv({ ...process.env, ...aiEnv(), CI: '1' }).env, timeoutMs, turnId, label: 'tests' });
  } catch (e) { r = { code: -1, out: '', err: e.message }; }
  const logDir = path.join(cfg.dataDir(), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const n = (t.testRuns || 0) + 1;
  const logFile = path.join(logDir, `${t.id}-${n}.log`);
  const full = `$ ${cmd}\n${r.out}${r.err ? '\n' + r.err : ''}\n(exit code ${r.code}, ${Math.round((Date.now() - t0) / 1000)} s)\n`;
  fs.writeFileSync(logFile, full);
  const tail = (r.out + '\n' + r.err).trim().split('\n').slice(-40).join('\n').slice(-3000);
  // The result belongs to the commit the tests started on. If the commit changed meanwhile, it proves nothing.
  const sha = shaBefore === (await head(t).catch(() => '')) ? shaBefore : '';
  return update(id, (x) => { x.testRuns = n; delete x.retest; x.tests = { runner: 2, quiet: !tail, cmd, code: r.code, passed: r.code === 0, at: Date.now(), sha, dirty, log: path.basename(logFile), tail, seconds: Math.round((Date.now() - t0) / 1000) }; });
}
function readLog(id, name) {
  const t = getTask(id);
  if (!new RegExp(`^${t.id}-\\d+\\.log$`).test(String(name))) throw new TaskError('No such log.');
  return fs.readFileSync(path.join(cfg.dataDir(), 'logs', name), 'utf8');
}
const testSummary = (t) => (t.tests ? `Tests (run by omniAI): \`${t.tests.cmd}\` exited with code ${t.tests.code}${t.tests.passed ? ' (passed)' : ' (FAILED)'}.${t.tests.passed ? '' : !t.tests.tail ? ' It printed nothing.' : `\nLast lines of the output:\n\`\`\`\n${t.tests.tail}\n\`\`\``}` : 'Tests: not run yet.');

// ---------- Chat-Diff Fallback ----------
// An AI without file tools answers with a unified diff. omniAI checks it with `git apply --check` and keeps it
// for you to look at; only your Apply button changes the files.
function extractDiff(text) {
  const blocks = [...String(text).matchAll(/```(?:diff|patch)?[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => /^(diff --git|--- |\+\+\+ )/m.test(b));
  return blocks.join('\n');
}
async function proposePatch(id, by, text) {
  const t = getTask(id);
  if (permissionFor(t, by) !== 'write') throw new TaskError('Only the implementer can propose changes, during Implement.');
  let patch = extractDiff(text);
  if (!patch.trim()) return update(id, (x) => { x.pendingPatch = { by, ok: false, error: 'The reply has no diff in it.', at: Date.now() }; });
  if (!patch.endsWith('\n')) patch += '\n';
  const check = await git(t.worktree, ['apply', '--check', '--recount', '-'], { input: patch });
  return update(id, (x) => { x.pendingPatch = { by, diff: patch.slice(0, 400000), ok: check.code === 0, error: check.code === 0 ? '' : (check.err || check.out).trim().slice(0, 500), at: Date.now() }; });
}
async function applyPatch(id, who) {
  const t = getTask(id);
  if (!t.pendingPatch?.ok) throw new TaskError('There is no checked patch to apply.');
  if (permissionFor(t, t.pendingPatch.by) !== 'write') throw new TaskError('That patch is from an AI that is no longer the implementer.');
  await checkpoint(id, 'before applying a patch', OMNI);
  const r = await git(t.worktree, ['apply', '--recount', '-'], { input: t.pendingPatch.diff });
  if (r.code !== 0) throw new TaskError(`The patch no longer applies: ${(r.err || r.out).trim().slice(0, 300)}`);
  update(id, (x) => { x.pendingPatch = null; });
  return checkpoint(id, `patch from ${who.name}`, who);
}
// Files the fallback AI can see: the list of files, and the text of those named in the request (within a budget).
async function fileContext(id, request, budget = 60000) {
  const t = getTask(id);
  const files = (await git(t.worktree, ['ls-files'])).out.split('\n').filter(Boolean);
  const named = files.filter((f) => String(request).includes(path.basename(f)) || String(request).includes(f)).slice(0, 12);
  let used = 0;
  const parts = [];
  for (const f of named) {
    let text = '';
    try { text = fs.readFileSync(path.join(t.worktree, f), 'utf8'); } catch { continue; }
    if (text.includes('\u0000') || used + text.length > budget) continue;
    used += text.length;
    parts.push(`--- ${f} ---\n${text}`);
  }
  return `Files in the project (${files.length}):\n${files.slice(0, 400).join('\n')}${files.length > 400 ? '\n…' : ''}` +
    (parts.length ? `\n\nContents of the files named in the request:\n${parts.join('\n\n')}` : '\n\n(Name the files you need to see and omniAI will include them next time.)');
}

module.exports = {
  detectTestCmd,
  init, TaskError, PHASES, githubStatus, createGithubProject, listProjects, getProject, setProject, addLocalProject, cloneProject, removeProject,
  recordOutcome, readOutcomes, outcomeStats, setBudget, setPrivate, isLocalAi,
  untrusted, repairRoundsOf, setRepairRounds, commandPolicy, addMemory, setMemory, memoryList, autoFacts, memoryContext, proposeMemory, handoffNote, clearHandoff, syncFromBase, markRunning, clearRunning, recoverAfterRestart,
  createTask, listTasks, getTask, setImplementer, setReviewers, setTestCmd, setPhase, closeTask, permissionFor,
  checkpoint, restore, squashForReview, addReview, status, diff, reviewDiff, runTests, readLog, testSummary,
  extractDiff, proposePatch, applyPatch, fileContext, aiEnv, git, gitOk, head, isDirty, update, invalidate, OMNI, ID,
};
