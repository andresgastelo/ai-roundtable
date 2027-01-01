// The programs omniAI works with: what is installed, with which official command, and what happens when one fails.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { list, installMissing, npmOf } = require('../worker/programs.js');
const none = () => false;

test('Windows: every program has an official one-command install', () => {
  const l = list({ win: true, mac: false, has: none });
  for (const p of l) { assert.ok(p.install, p.id); assert.ok(/^https:/.test(p.page)); }
  const by = Object.fromEntries(l.map((p) => [p.id, p.install]));
  assert.match(by.git, /^winget install -e --id Git\.Git /);
  assert.match(by.antigravity, /Google\.AntigravityCLI/);
  assert.match(by.claude, /claude\.ai\/install\.ps1.*\|\| \(.*@anthropic-ai\/claude-code/);
  assert.deepStrictEqual(l.filter((p) => p.big).map((p) => p.id), ['ollama']);
});

test('Mac and Linux: uses the package manager that is there, and says where to get it when there is none', () => {
  const git = (o) => list({ win: false, root: false, ...o }).find((p) => p.id === 'git').install;
  assert.strictEqual(git({ mac: true, has: (c) => c === 'brew' }), 'brew install git');
  assert.strictEqual(git({ mac: false, has: (c) => c === 'apt-get' }), 'sudo apt-get install -y git');
  assert.strictEqual(git({ mac: true, has: none }), '');
  if (process.platform !== 'win32') assert.match(npmOf('npm')('x'), /\|\| npm install -g --prefix "\$HOME\/\.npm-global" x$/);
  else assert.match(npmOf('npm')('x'), /^call npm /);
});

test('installs only what is missing, goes on after a failure, and believes the computer, not the installer', () => {
  const here = new Set(['git', 'gh', 'claude']), ran = [], said = [];
  const r = installMissing('core', { win: true, mac: false, has: (c) => here.has(c), say: (m) => said.push(m), run: (c) => { ran.push(c); if (/codex/.test(c)) throw new Error('no internet'); if (/Antigravity/.test(c)) here.add('agy'); } });
  assert.deepStrictEqual([r.had, r.added, r.failed].map((l) => l.map((p) => p.id)), [['git', 'github', 'claude'], ['antigravity'], ['chatgpt', 'muse']]);
  assert.strictEqual(ran.length, 3);
  assert.ok(!ran.some((c) => /Ollama/.test(c)), 'the big one only when asked');
  assert.match(said.join('\n'), /Muse is not installed\. You can get it here: https:/);
  assert.deepStrictEqual(installMissing('none', { run: () => assert.fail('ran') }), { had: [], added: [], failed: [] });
  assert.throws(() => installMissing('everything'), /choose none, core, all/);
});

test('finds programs in a folder the person chose for npm', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-npm-'));
  try { const at = process.platform === 'win32' ? dir : path.join(dir, 'bin'); assert.strictEqual(require('../worker/programs.js').folders({ npm_config_prefix: dir })[0], at); } finally { fs.rmSync(dir, { recursive: true }); }
});

test('the Windows installer keeps Windows line ends (cmd loses its labels without them)', () => {
  const t = fs.readFileSync(path.join(__dirname, '..', 'install', 'install.cmd'), 'latin1');
  assert.ok(!/[^\r]\n/.test(t)); assert.ok(!/[^\x00-\x7f]/.test(t));
  for (const [, l] of t.matchAll(/(?:goto|call :)\s*(\w+)/g)) assert.ok(new RegExp(`^:${l}\\r$`, 'm').test(t), l);
});

test('the installer adds the missing programs; a silent install does not, unless asked', { skip: process.platform === 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-prog-')), bin = path.join(dir, 'bin'), home = path.join(dir, 'home'), log = path.join(dir, 'log');
  try {
    fs.mkdirSync(bin); fs.mkdirSync(home);
    for (const c of ['curl', 'npm', 'apt-get', 'brew', 'sudo']) fs.writeFileSync(path.join(bin, c), `#!/bin/sh\necho "${c} $*" >> "${log}"\n${c === 'npm' ? `printf '#!/bin/sh\\n' > "${bin}/codex"; chmod +x "${bin}/codex"` : ''}\n`, { mode: 0o755 });
    const top = path.join(dir, 'src', 'omni'); fs.cpSync(path.join(__dirname, '..', 'worker'), path.join(top, 'worker'), { recursive: true }); fs.cpSync(path.join(__dirname, '..', 'public'), path.join(top, 'public'), { recursive: true });
    for (const f of ['server.js', 'package.json']) fs.copyFileSync(path.join(__dirname, '..', f), path.join(top, f));
    const zip = path.join(dir, 'o.zip'); assert.strictEqual(spawnSync(process.platform === 'darwin' ? 'tar' : 'zip', process.platform === 'darwin' ? ['-a', '-cf', zip, '-C', path.join(dir, 'src'), 'omni'] : ['-qr', zip, 'omni'], { cwd: path.join(dir, 'src') }).status, 0);
    const go = (extra) => spawnSync(process.execPath, [path.join(__dirname, '..', 'install', 'install.js')], { encoding: 'utf8', input: '', env: { PATH: `${bin}:/usr/bin:/bin`, HOME: home, OMNI_INSTALL_ROOT: path.join(dir, 'root'), OMNI_INSTALL_ZIP: zip, OMNI_NO_START: '1', ...extra } });
    let r = go({}); assert.strictEqual(r.status, 0, r.stderr); assert.ok(!fs.existsSync(log), 'silent: nothing extra');
    r = go({ OMNI_PROGRAMS: 'core' }); assert.strictEqual(r.status, 0, r.stderr);
    const did = fs.readFileSync(log, 'utf8');
    assert.match(did, /npm install -g @openai\/codex/); assert.match(did, /claude\.ai\/install\.sh/); assert.ok(!/ollama/.test(did));
    assert.match(r.stdout, /✓ ChatGPT \/ Codex/); assert.match(r.stdout, /Not installed: .*Claude.*omniAI works without them/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
