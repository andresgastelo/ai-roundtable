// Update safety check, run on a real Windows machine in the publish workflow (and on Linux by hand).
// It builds nothing itself: give it an OLD program and the NEW program, and the release asset name.
//   node test/update-check.js <old program> <new program> <asset name> [<new version that never starts>]
// Checks:
//   1. The new program starts and answers --version (a fresh install launches).
//   2. An update whose program cannot start (like one Smart App Control blocks) is refused:
//      the old version keeps running, its file is untouched, and the app explains why.
//   4. (optional) An update that passes the start check but then never comes up is rolled back by itself.
//   3. A good update replaces the old version, the new one answers on the same port, and a backup (.old) is kept.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');

const [oldExe, newExe, asset, deadExe] = process.argv.slice(2);
if (!oldExe || !newExe || !asset) { console.error('usage: node test/update-check.js <old> <new> <asset name>'); process.exit(2); }
// A port the system says is free (a random number can be reserved by Windows, or one that fetch refuses, like 5060).
const freePort = () => new Promise((ok, no) => { const s = require('node:net').createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (m) => { console.error('FAIL:', m); process.exitCode = 1; throw new Error(m); };
const version = (exe) => execFileSync(exe, ['--version'], { encoding: 'utf8', timeout: 60000 }).trim();
const json = async (port, url, opts) => (await fetch(`http://127.0.0.1:${port}${url}`, opts)).json();
const post = (port, url) => fetch(`http://127.0.0.1:${port}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: '{}' });

(async () => {
  const oldV = version(oldExe), newV = version(newExe);
  console.log(`old ${oldV}, new ${newV}`);
  if (oldV === newV) fail('old and new report the same version');
  console.log('✓ 1. the new program starts and answers --version');

  // A stand-in for GitHub's "latest release" answer, serving whichever program `serving` points to.
  let serving = null;
  const feed = http.createServer((req, res) => {
    if (req.url === '/latest') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ tag_name: 'v' + newV, html_url: 'http://example.invalid', body: '', assets: [{ name: asset, browser_download_url: `http://127.0.0.1:${feed.address().port}/file` }] })); }
    if (req.url === '/file') return res.end(fs.readFileSync(serving));
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => feed.listen(0, '127.0.0.1', r));

  async function runOld(label) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `omniai-upd-${label}-`));
    const exe = path.join(dir, asset);
    fs.copyFileSync(oldExe, exe); if (process.platform !== 'win32') fs.chmodSync(exe, 0o755);
    const port = await freePort(), seen = path.join(dir, 'output.txt'), out = fs.openSync(seen, 'w');
    const child = spawn(exe, [], { cwd: dir, stdio: ['ignore', out, out], env: { ...process.env, PORT: String(port), OPEN_BROWSER: '0', OMNI_STRICT_PORT: '1', OMNI_DATA_DIR: path.join(dir, 'data'), OMNI_UPDATE_FEED: `http://127.0.0.1:${feed.address().port}/latest` } });
    fs.closeSync(out); let why = '';
    for (let i = 0; i < 60; i++) { try { if ((await json(port, '/api/version')).version === oldV) return { dir, exe, port, child }; } catch (e) { why = `${e.message} ${e.cause?.message || ''}`; } await wait(500); }
    fail(`old program did not start (${label}) on port ${port}; exit code ${child.exitCode}; last answer: ${why}\nIt printed: ${fs.readFileSync(seen, 'utf8').slice(-1500)}`);
  }
  const stopAll = () => {
    try { if (process.platform === 'win32') execFileSync('taskkill', ['/F', '/IM', asset], { stdio: 'ignore' }); else execFileSync('pkill', ['-f', 'omniai-upd-'], { stdio: 'ignore' }); } catch {}
  };

  try {
    // 2. A "new version" that cannot start (random bytes, like a program Windows refuses to run).
    const broken = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-broken-')), asset);
    fs.writeFileSync(broken, crypto.randomBytes(6e6));
    serving = broken;
    const a = await runOld('blocked');
    const before = fs.statSync(a.exe).size;
    const r = await post(a.port, '/api/update/install');
    const j = await r.json();
    if (r.status !== 409 || !j.blocked) fail(`blocked update was not refused: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    if (!/Smart App Control/.test(j.error)) fail('the refusal does not explain Smart App Control');
    if ((await json(a.port, '/api/version')).version !== oldV) fail('old version stopped answering');
    if (fs.statSync(a.exe).size !== before || fs.existsSync(a.exe + '.old')) fail('the working program was changed');
    if (!(await json(a.port, '/api/update')).lastError) fail('the app does not show what happened');
    console.log('✓ 2. an update that cannot start is refused; the old version keeps running, untouched, and says why');
    stopAll(); await wait(1500);

    // 3. A good update.
    serving = newExe;
    const b = await runOld('good');
    const r2 = await post(b.port, '/api/update/install');
    if (r2.status !== 200) fail(`good update failed: ${r2.status} ${(await r2.text()).slice(0, 300)}`);
    let now = null;
    for (let i = 0; i < 90 && now !== newV; i++) { await wait(1000); try { now = (await json(b.port, '/api/version')).version; } catch {} }
    if (now !== newV) fail(`new version did not answer on the same port (last: ${now})`);
    if (!fs.existsSync(b.exe + '.old')) fail('no backup (.old) of the previous version');
    if (version(b.exe) !== newV) fail('the program file is not the new version');
    console.log('✓ 3. a good update switches to the new version on the same port and keeps a backup');
    stopAll(); await wait(1500);

    if (deadExe) {
      serving = deadExe;
      const c = await runOld('dead');
      const r3 = await post(c.port, '/api/update/install');
      if (r3.status !== 200) fail(`dead update was refused too early: ${r3.status}`);
      let back = null;
      for (let i = 0; i < 90 && !back; i++) { await wait(1000); try { const u = await json(c.port, '/api/update'); if (u.lastError) back = u; } catch {} }
      if (!back || !/went back to/.test(back.lastError)) fail('the old version did not come back by itself');
      if ((await json(c.port, '/api/version')).version !== oldV) fail('wrong version after rollback');
      if (version(c.exe) !== oldV) fail('the program file was not put back');
      console.log('✓ 4. an update that does not come up is rolled back by itself, with a message');
    }
  } finally { stopAll(); feed.close(); }
  console.log('Update safety check passed.');
})().catch((e) => { if (!process.exitCode) { console.error(e); process.exitCode = 1; } });
