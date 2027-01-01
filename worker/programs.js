// The programs omniAI works with, and the official command that installs each one.
// Used by the installer (install/install.js, right after omniAI itself), by Connect AIs › "Install everything missing",
// and by hand: node worker/programs.js [core|all|none]
// omniAI does not pack these programs inside itself: each comes from its own maker, so it is signed, current, and keeps
// its own licence. One that can't be installed never stops omniAI: it is named, and the rest goes on.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const IS_WIN = process.platform === 'win32';
const winget = (id) => `winget install -e --id ${id} --accept-source-agreements --accept-package-agreements`;
const ps = (url) => `powershell -NoProfile -ExecutionPolicy Bypass -Command "irm ${url} | iex"`;

// Some people keep npm's programs in a folder of their own (npm config set prefix …).
function npmFolder(env) {
  let dir = env.npm_config_prefix || env.NPM_CONFIG_PREFIX || '';
  if (!dir) { try { dir = (fs.readFileSync(path.join(os.homedir(), '.npmrc'), 'utf8').match(/^\s*prefix\s*=\s*"?(.+?)"?\s*$/m) || [])[1] || ''; } catch {} }
  dir = dir.replace(/^~(?=[\\/])/, os.homedir()).replace(/\$\{(\w+)\}/g, (x, k) => env[k] ?? x);
  return dir && path.isAbsolute(dir) ? (IS_WIN ? dir : path.join(dir, 'bin')) : '';
}
// Where these programs end up. A window that was already open keeps its old PATH, so look here too.
function folders(env = process.env) {
  const home = os.homedir(), npm = npmFolder(env);
  if (!IS_WIN) return [npm, path.join(home, '.local', 'bin'), path.join(home, '.omniAI', 'node', 'bin'), path.join(home, '.npm-global', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', path.join(home, '.bun', 'bin')].filter(Boolean);
  const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), files = env.ProgramFiles || 'C:\\Program Files';
  return [npm, path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm'), path.join(home, '.local', 'bin'), path.join(files, 'nodejs'),
    // Muse's Windows installer puts muse.cmd in %LOCALAPPDATA%\Programs\muse (read from dev.meta.ai/install.ps1, 2026-12-31).
    env.MUSE_INSTALL_DIR, path.join(local, 'Programs', 'muse'), path.join(local, 'Programs', 'Ollama'),
    path.join(files, 'GitHub CLI'), path.join(files, 'Git', 'cmd'),
    path.join(local, 'Microsoft', 'WinGet', 'Links')].filter(Boolean); // small programs from winget, like Antigravity's agy
}

function find(cmd, env = process.env) {
  const exts = IS_WIN ? ['.exe', '.cmd', '.bat'] : [''];
  for (const dir of [...(env.PATH || env.Path || '').split(path.delimiter), ...folders(env)]) {
    if (dir) for (const e of exts) { const f = path.join(dir, cmd + e); try { if (fs.statSync(f).isFile()) return f; } catch {} }
  }
  return null;
}

// npm of the Node.js that runs this. "call": npm is a .cmd on Windows, and without it a batch file ends right there.
// Mac/Linux: a Node.js in a system folder needs an administrator, so the second try installs for you only.
const npmOf = (npm) => (pkg) => (IS_WIN ? `call ${npm} install -g ${pkg}` : `${npm} install -g ${pkg} || ${npm} install -g --prefix "$HOME/.npm-global" ${pkg}`);

// `npm`: turns a package name into its install command. `has`: is this command on the computer?
function list({ win = IS_WIN, mac = process.platform === 'darwin', npm = npmOf('npm'), has = (c) => !!find(c), root = process.getuid?.() === 0 } = {}) {
  // Mac and Linux: the computer's own package manager, when there is one we know.
  const pack = (name) => (has('brew') ? `brew install ${name}` : !mac && has('apt-get') ? `${root ? '' : 'sudo '}apt-get install -y ${name}` : '');
  return [
    { id: 'git', label: 'Git', cmd: 'git', why: 'keeps every version of your projects', install: win ? winget('Git.Git') : pack('git'), page: 'https://git-scm.com/downloads' },
    { id: 'github', label: 'GitHub', cmd: 'gh', why: 'puts your projects online', install: win ? winget('GitHub.cli') : pack('gh'), page: 'https://cli.github.com' },
    // Windows: some company rules and Smart App Control limit PowerShell scripts, and some networks block that site; then the npm package, run by the signed Node.js.
    { id: 'claude', label: 'Claude', cmd: 'claude', why: 'AI', install: win ? `${ps('https://claude.ai/install.ps1')} || (${npm('@anthropic-ai/claude-code')})` : `{ f=$(curl -fsSL https://claude.ai/install.sh) && printf '%s\\n' "$f" | bash; } || { ${npm('@anthropic-ai/claude-code')}; }`, page: 'https://claude.com/claude-code' },
    { id: 'chatgpt', label: 'ChatGPT / Codex', cmd: 'codex', why: 'AI', install: npm('@openai/codex'), page: 'https://developers.openai.com/codex' },
    { id: 'antigravity', label: 'Antigravity (also runs Gemini)', cmd: 'agy', why: 'AI', install: win ? winget('Google.AntigravityCLI') : 'curl -fsSL https://antigravity.google/cli/install.sh | bash', page: 'https://antigravity.google/product/antigravity-cli' },
    { id: 'muse', label: 'Muse', cmd: 'muse', why: 'AI', install: win ? ps('https://dev.meta.ai/install.ps1') : 'curl -fsSL https://dev.meta.ai/install.sh | bash', page: 'https://dev.meta.ai' },
    // Big, so it is asked about instead of installed without a word.
    { id: 'ollama', label: 'Ollama', cmd: 'ollama', why: 'free AI that runs on this computer, no account', big: true, install: win ? winget('Ollama.Ollama') : mac ? '' : 'curl -fsSL https://ollama.com/install.sh | sh', page: 'https://ollama.com/download' },
  ].map((p) => ({ ...p, installed: has(p.cmd) }));
}

const WHICH = ['none', 'core', 'all'];
// Installs what is missing, one by one. `run` and `has` can be replaced in tests.
function installMissing(which = 'core', { say = console.log, run, has = (c) => !!find(c), ...opts } = {}) {
  if (!WHICH.includes(which)) throw new Error(`choose ${WHICH.join(', ')} (not "${String(which).slice(0, 20)}")`);
  const out = { had: [], added: [], failed: [] };
  if (which === 'none') return out;
  run ||= (command) => spawnSync(command, { shell: true, stdio: 'inherit', timeout: 15 * 60000, env: { ...process.env, PATH: [process.env.PATH || process.env.Path || '', ...folders()].join(path.delimiter) } });
  const todo = list({ has, ...opts }).filter((p) => which === 'all' || !p.big);
  for (const p of todo) {
    if (p.installed) { out.had.push(p); continue; }
    if (p.install) { say(`\n  Installing ${p.label} (${p.why})…`); try { run(p.install); } catch {} }
    // What counts is whether the program is there now, not what its installer said.
    if (has(p.cmd)) { out.added.push(p); say(`  ✓ ${p.label}`); } else { out.failed.push(p); say(`  – ${p.label} is not installed. You can get it here: ${p.page}`); }
  }
  return out;
}

module.exports = { list, installMissing, find, folders, npmOf, WHICH };

if (require.main === module && /programs\.js$/.test(process.argv[1] || '')) {
  const npm = IS_WIN ? `"${path.join(path.dirname(process.execPath), 'npm.cmd')}"` : 'npm';
  try {
    const r = installMissing(process.argv[2] || 'core', { npm: npmOf(npm) });
    const names = (l) => l.map((p) => p.label).join(', ') || 'none';
    console.log(`\n  Already here: ${names(r.had)}\n  Installed now: ${names(r.added)}\n  Missing: ${names(r.failed)}`);
    if (r.failed.length) process.exitCode = 2;
  } catch (e) { console.error('  ✗ ' + e.message); process.exitCode = 1; }
}
