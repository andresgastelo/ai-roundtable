// Node.js install check, run on a real Windows machine in the publish workflow (and on Linux/Mac by hand):
//   node test/install-check.js
// Uses this checkout's files. It checks:
//   1. A fresh install (install/install.js) makes versions/<v>, current.txt, launch.js and a desktop shortcut.
//   2. omniAI starts from that shortcut and answers.
//   3. An update whose new version cannot start is refused; nothing changes.
//   4. A good update switches to the new version on the SAME port (your chats are saved per address, so they
//      survive), keeps your data folder, and keeps the old version for going back.
//   5. An update that never comes up is rolled back by itself.
'use strict';
// Windows' own tar.exe reads zip files; a GNU tar earlier on PATH (Git Bash) does not.
const WIN_TAR = (process.platform === 'win32' ? require('node:path').join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync, spawnSync } = require('node:child_process');

const REPO = path.join(__dirname, '..');
const IS_WIN = process.platform === 'win32';
const newV = require('../package.json').version;
const oldV = '0.0.1';
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-inst-'));
// A port the system says is free (a random number can be reserved by Windows, or one that fetch refuses, like 5060).
const freePort = () => new Promise((ok, no) => { const s = require('node:net').createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; throw new Error(m); };
const json = async (port, url) => (await fetch(`http://127.0.0.1:${port}${url}`, { signal: AbortSignal.timeout(3000) })).json();
const post = (port, url) => fetch(`http://127.0.0.1:${port}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: '{}' });

// A source zip like GitHub's (one top folder), with the version and the start of server.js changed as needed.
function makeZip(name, version, serverPrefix = '') {
  const dir = path.join(work, 'src-' + name), top = path.join(dir, `ai-roundtable-${name}`);
  const files = execFileSync('git', ['ls-files'], { cwd: REPO, encoding: 'utf8' }).split('\n').filter((f) => f && /^(server\.js|package\.json|public\/|worker\/)/.test(f));
  for (const f of files) { const to = path.join(top, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(REPO, f), to); }
  const pkg = JSON.parse(fs.readFileSync(path.join(top, 'package.json'), 'utf8')); pkg.version = version;
  fs.writeFileSync(path.join(top, 'package.json'), JSON.stringify(pkg, null, 2));
  if (serverPrefix) fs.writeFileSync(path.join(top, 'server.js'), serverPrefix + '\n' + fs.readFileSync(path.join(top, 'server.js'), 'utf8'));
  const zip = path.join(work, name + '.zip');
  const r = IS_WIN || process.platform === 'darwin' ? spawnSync(WIN_TAR, ['-a', '-c', '-f', zip, '-C', dir, path.basename(top)]) : spawnSync('zip', ['-qr', zip, path.basename(top)], { cwd: dir });
  if (r.status !== 0) fail('could not make ' + name + '.zip: ' + String(r.stderr));
  return zip;
}

const procs = [];
function stopAll() {
  for (const p of procs) { try { process.kill(p.pid); } catch {} }
  try {
    if (IS_WIN) execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${path.basename(work)}*' -and $_.ProcessId -ne ${process.pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore' });
    else execFileSync('pkill', ['-f', path.basename(work) + '/root'], { stdio: 'ignore' });
  } catch {}
}

(async () => {
  const zips = {
    old: makeZip('old', oldV),
    new: makeZip('new', newV),
    broken: makeZip('broken', newV, "if (process.argv.includes('--version')) { console.log('not-a-version'); process.exit(0); }"),
    dead: makeZip('dead', newV, "if (!process.argv.includes('--version')) process.exit(3);"),
  };
  let serving = null;
  const feed = http.createServer((req, res) => {
    if (req.url === '/latest') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ tag_name: 'v' + newV, html_url: 'http://example.invalid', body: '', assets: [], zipball_url: `http://127.0.0.1:${feed.address().port}/zip` })); }
    if (req.url === '/zip') return res.end(fs.readFileSync(serving));
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => feed.listen(0, '127.0.0.1', r));

  async function freshInstall(label) {
    const root = path.join(work, 'root-' + label), desk = path.join(work, 'desk-' + label), data = path.join(work, 'data-' + label);
    fs.mkdirSync(desk, { recursive: true }); fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(path.join(data, 'projects.json'), '{"projects":[{"id":"keep-me"}],"tasks":[]}'); // stands for your saved data
    if (IS_WIN) fs.writeFileSync(path.join(desk, 'omniAI.lnk'), 'old shortcut'); // an older hand-made shortcut
    const r = spawnSync(process.execPath, [path.join(REPO, 'install', 'install.js')], { encoding: 'utf8', timeout: 120000, env: { ...process.env, OMNI_INSTALL_ROOT: root, OMNI_INSTALL_ZIP: zips.old, OMNI_DESKTOP: desk, OMNI_NO_START: '1' } });
    if (r.status !== 0) fail(`installer failed: ${r.stdout}\n${r.stderr}`);
    if (fs.readFileSync(path.join(root, 'current.txt'), 'utf8').trim() !== oldV) fail('current.txt is wrong');
    if (!fs.existsSync(path.join(root, 'versions', oldV, 'server.js')) || !fs.existsSync(path.join(root, 'launch.js'))) fail('install folder is incomplete');
    const shortcut = IS_WIN ? path.join(desk, 'omniAI.cmd') : path.join(root, 'omniAI.sh');
    if (!fs.existsSync(shortcut)) fail('no shortcut at ' + shortcut);
    if (IS_WIN && (fs.existsSync(path.join(desk, 'omniAI.lnk')) || !fs.readdirSync(path.join(root, 'old-shortcuts')).length)) fail('the older omniAI shortcut was not moved aside (two omniAI icons)');
    return { root, shortcut, data };
  }
  async function startFromShortcut(inst) {
    const port = await freePort();
    const env = { ...process.env, PORT: String(port), OPEN_BROWSER: '0', OMNI_DATA_DIR: inst.data, OMNI_UPDATE_FEED: `http://127.0.0.1:${feed.address().port}/latest` };
    const child = IS_WIN ? spawn('cmd.exe', ['/d', '/c', inst.shortcut], { env, stdio: 'ignore', windowsHide: true }) : spawn(inst.shortcut, [], { env, stdio: 'ignore' });
    procs.push(child);
    for (let i = 0; i < 60; i++) { try { if ((await json(port, '/api/version')).version === oldV) return port; } catch {} await wait(500); }
    fail('omniAI did not start from the shortcut');
  }
  const current = (inst) => fs.readFileSync(path.join(inst.root, 'current.txt'), 'utf8').trim();

  try {
    const a = await freshInstall('a');
    console.log('✓ 1. fresh install: versions/, current.txt, launch.js and a desktop shortcut' + (IS_WIN ? ' (older shortcut moved aside)' : ''));
    const port = await startFromShortcut(a);
    console.log('✓ 2. omniAI starts from the shortcut');

    serving = zips.broken;
    let r = await post(port, '/api/update/install'); let j = await r.json();
    if (r.status !== 409 || !j.blocked) fail(`broken update not refused: ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
    if (current(a) !== oldV || (await json(port, '/api/version')).version !== oldV) fail('something changed after a refused update');
    console.log('✓ 3. an update that cannot start is refused; nothing changes');

    serving = zips.new;
    r = await post(port, '/api/update/install');
    if (r.status !== 200) fail(`good update failed: ${r.status} ${(await r.text()).slice(0, 300)}`);
    let now = null;
    for (let i = 0; i < 90 && now !== newV; i++) { await wait(1000); try { now = (await json(port, '/api/version')).version; } catch {} }
    if (now !== newV) fail(`new version did not answer on the same port (last: ${now})`);
    if (current(a) !== newV || !fs.existsSync(path.join(a.root, 'versions', oldV, 'server.js'))) fail('current.txt or the old version folder is wrong');
    if (!fs.readFileSync(path.join(a.data, 'projects.json'), 'utf8').includes('keep-me')) fail('your data was changed');
    console.log('✓ 4. a good update runs on the same port (chats survive), data kept, old version kept');
    stopAll(); await wait(1500);

    const b = await freshInstall('b');
    const port2 = await startFromShortcut(b);
    serving = zips.dead;
    r = await post(port2, '/api/update/install');
    if (r.status !== 200) fail(`dead update refused too early: ${r.status}`);
    let back = null;
    for (let i = 0; i < 90 && !back; i++) { await wait(1000); try { const u = await json(port2, '/api/update'); if (u.lastError) back = u; } catch {} }
    if (!back || current(b) !== oldV || (await json(port2, '/api/version')).version !== oldV) fail('the old version did not come back by itself');
    console.log('✓ 5. an update that never comes up is rolled back by itself');
  } finally { stopAll(); feed.close(); }
  console.log('Node.js install check passed.');
})().catch((e) => { if (!process.exitCode) { console.error(e); process.exitCode = 1; } });
