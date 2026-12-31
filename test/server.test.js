// Integration tests: run the real server with stand-in AI apps (test/fixtures/bin).
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const skip = process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = 3900 + Math.floor(Math.random() * 90);
const base = `http://localhost:${PORT}`;
let server;
let home;

test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-home-'));
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`,
    HOME: home, USERPROFILE: home, PORT: String(PORT), OPEN_BROWSER: '0' };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${base}/api/version`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
});
test.after(() => server && server.kill());

const post = (url, body, headers = { 'x-omniai': '1' }) =>
  fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('reports the version from package.json', { skip }, async () => {
  const v = await (await fetch(`${base}/api/version`)).json();
  assert.strictEqual(v.version, require('../package.json').version);
});

test('finds installed AI apps and their sign-in state', { skip }, async () => {
  const s = await (await fetch(`${base}/api/setup`)).json();
  assert.deepStrictEqual([s.ais.claude.installed, s.ais.claude.signedIn], [true, true]);
  assert.deepStrictEqual([s.ais.chatgpt.installed, s.ais.chatgpt.signedIn], [true, false]);
  assert.deepStrictEqual([s.ais.gemini.installed, s.ais.gemini.signedIn], [true, false]);
  assert.strictEqual(s.ais.muse.installed, false);
  assert.strictEqual(s.ais.antigravity.installed, true);
});

test('each AI app gets the other AIs replies and its answer comes back clean', { skip }, async () => {
  const same = { claude: 'A', chatgpt: 'B' };
  const r = async (provider) => (await (await post('/api/reply', { provider, message: 'hi', sameRoundReplies: same })).json()).text;
  assert.strictEqual(await r('claude'), 'claude saw 1 other replies');
  assert.strictEqual(await r('chatgpt'), 'codex saw 1 other replies');
  assert.strictEqual(await r('gemini'), 'gemini saw 2 other replies');
});

test('an AI that is not connected gives a clear error', { skip }, async () => {
  const res = await post('/api/reply', { provider: 'muse', message: 'hi' });
  assert.strictEqual(res.status, 502);
  assert.match((await res.json()).error, /not connected/);
});

test('rejects requests from other websites and bad input', { skip }, async () => {
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'hi' }, {})).status, 403);
  // fetch() ignores a custom Host header, so use http.get for the DNS-rebinding check
  const status = await new Promise((resolve) => require('node:http').get({ port: PORT, path: '/api/version', headers: { host: 'evil.example' } }, (r) => { r.resume(); resolve(r.statusCode); }));
  assert.strictEqual(status, 403);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: '' })).status, 400);
  assert.strictEqual((await post('/api/reply', { provider: 'nope', message: 'hi' })).status, 400);
  const bad = await fetch(`${base}/api/reply`, { method: 'POST', headers: { 'x-omniai': '1' }, body: '{not json' });
  assert.strictEqual(bad.status, 400);
});

test('Antigravity gets the conversation as its -p argument', { skip }, async () => {
  const r = await (await post('/api/reply', { provider: 'antigravity', message: 'hi', sameRoundReplies: { claude: 'A', gemini: 'C' } })).json();
  assert.strictEqual(r.text, 'agy saw 2 other replies');
});

test('chat mode: AI apps run in an empty temporary folder with editing off', { skip }, async () => {
  await post('/api/reply', { provider: 'claude', message: 'hi' });
  const [dir, args] = fs.readFileSync(path.join(home, 'claude.args'), 'utf8').trim().split('|');
  assert.match(dir, /omniai-/);
  assert.match(args, /--tools/);
  assert.doesNotMatch(args, /acceptEdits/);
});

test('Work mode: AI apps run in the chosen project folder and may edit it', { skip }, async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-project-'));
  const real = fs.realpathSync(project);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'fix it', workdir: project })).status, 200);
  const [cdir, cargs] = fs.readFileSync(path.join(home, 'claude.args'), 'utf8').trim().split('|');
  assert.strictEqual(fs.realpathSync(cdir), real);
  assert.match(cargs, /--permission-mode acceptEdits/);
  assert.doesNotMatch(cargs, /--tools/);
  assert.strictEqual((await post('/api/reply', { provider: 'chatgpt', message: 'fix it', workdir: project })).status, 200);
  const [, xargs] = fs.readFileSync(path.join(home, 'codex.args'), 'utf8').trim().split('|');
  assert.match(xargs, /-s workspace-write/);
  assert.match(xargs, new RegExp('-C ' + project.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});

test('Work mode refuses unsafe or missing folders', { skip }, async () => {
  for (const workdir of ['/', home, 'relative/path', '/no/such/folder/omniai']) { // home = the server's home folder
    const r = await post('/api/reply', { provider: 'claude', message: 'x', workdir });
    assert.strictEqual(r.status, 400, `should refuse ${workdir}`);
  }
});
