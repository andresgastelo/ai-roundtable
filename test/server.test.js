// Integration tests: run the real server with stand-in AI apps (test/fixtures/bin).
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const skip = process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')();
const base = `http://localhost:${PORT}`;
let server;
let home;

test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-home-'));
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin${path.delimiter}/usr/local/bin`,
    HOME: home, USERPROFILE: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_PROJECTS_DIR: path.join(home, 'projects'), OMNI_DATA_DIR: path.join(home, 'omni-data') };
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

test('Connect AIs knows what is missing and installs all of it in one go, never the big one unasked', { skip }, async () => {
  const s = await (await fetch(`${base}/api/setup`)).json();
  assert.ok(s.missing.some((p) => p.label === 'Muse' && p.auto)); assert.ok(!s.missing.some((p) => /Claude|Ollama/.test(p.label)));
  const r = await (await post('/api/setup/all', {})).json();
  assert.strictEqual(r.opened, false); assert.ok(r.names.includes('Muse')); assert.match(r.command, /dev\.meta\.ai\/install/); assert.ok(!/ollama|claude\.ai/.test(r.command));
  assert.strictEqual((await post('/api/setup/all', {}, {})).status, 403);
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

test('Team project: creates a project folder with TEAM.md and saves git checkpoints', { skip }, async () => {
  const r = await (await post('/api/project/create', { name: 'Space Shooter!', goal: 'make a game' })).json();
  assert.match(r.workdir, /projects[\\/]space-shooter$/);
  assert.match(fs.readFileSync(path.join(r.workdir, 'TEAM.md'), 'utf8'), /make a game/);
  const again = await (await post('/api/project/create', { name: 'Space Shooter!' })).json();
  assert.match(again.workdir, /space-shooter-2$/, 'never reuses an existing folder');
  if (r.git) {
    fs.writeFileSync(path.join(r.workdir, 'index.html'), '<h1>game</h1>');
    const c = await (await post('/api/project/checkpoint', { workdir: r.workdir, message: 'Claude: game loop' })).json();
    assert.strictEqual(c.saved, true);
    const none = await (await post('/api/project/checkpoint', { workdir: r.workdir, message: 'nothing' })).json();
    assert.strictEqual(none.reason, 'no changes');
  }
  const o = await (await post('/api/project/open', { workdir: r.workdir, what: 'preview' })).json();
  assert.match(o.target, /index\.html$/);
  assert.strictEqual((await post('/api/project/checkpoint', { workdir: '' })).status, 400);
});

test('Run-commands access: each AI app gets its "may run commands" setting', { skip }, async () => {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-run-'));
  await post('/api/reply', { provider: 'claude', message: 'build it', workdir: project, access: 'run' });
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /--allowedTools Bash/);
  await post('/api/reply', { provider: 'claude', message: 'edit only', workdir: project, access: 'edit' });
  assert.doesNotMatch(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /--allowedTools/);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'x', workdir: project, access: 'root' })).status, 400);
});

test('model lists come from each AI app', { skip }, async () => {
  const m = await (await fetch(`${base}/api/models`)).json();
  assert.ok(m.claude.models.some((x) => x.id === 'opus'));
  assert.match(m.claude.models.find((x) => x.id === 'opus').name, /^Opus 5\.6/, 'names say the current version');
  assert.match(m.claude.models.find((x) => x.id === 'haiku').name, /uses the least/);
  assert.deepStrictEqual(m.claude.efforts, ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.deepStrictEqual(m.chatgpt.models.map((x) => x.id), ['gpt-6.3-astra'], 'hidden models are left out');
  assert.deepStrictEqual(m.chatgpt.models[0].efforts, ['low', 'high']);
  assert.deepStrictEqual(m.gemini.models.map((x) => x.id), ['auto', 'gemini-3.5-flash', 'agy:gemini-4-neon-xhigh', 'agy:gemini-4-neon-low'], 'Gemini Neon is offered under Gemini too, via Antigravity');
  assert.match(m.gemini.models[2].name, /^Gemini Neon \(XHigh\) · via Antigravity$/);
  assert.deepStrictEqual(m.antigravity.models.map((x) => x.id), ['gemini-4-neon-xhigh', 'gemini-4-neon-low', 'claude-sonnet-5-5-thinking'], 'read from agy models');
  assert.ok(!m.gemini.models.some((x) => /claude/.test(x.id)), 'Gemini is offered only Google models from Antigravity');
});

test('the chosen model and thinking level are passed to each AI app', { skip }, async () => {
  await post('/api/reply', { provider: 'claude', message: 'hi', model: 'opus', effort: 'high' });
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /--model opus --effort high/);
  await post('/api/reply', { provider: 'chatgpt', message: 'hi', model: 'gpt-6.3-astra', effort: 'low' });
  assert.match(fs.readFileSync(path.join(home, 'codex.args'), 'utf8'), /-m gpt-6.3-astra --effort low/);
  await post('/api/reply', { provider: 'gemini', message: 'hi', model: 'gemini-3.5-flash' });
  assert.match(fs.readFileSync(path.join(home, 'gemini.args'), 'utf8'), /-m gemini-3.5-flash/);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'hi', model: 'opus; rm -rf /' })).status, 400);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'hi', effort: 'HIGH!!' })).status, 400);
});

test('more than one account per AI: each has its own name and sign-in folder', { skip }, async () => {
  const add = async (provider, name) => post('/api/accounts/add', { provider, name });
  const a = await (await add('claude', 'Brother')).json();
  assert.strictEqual(a.id, 'claude:brother');
  assert.strictEqual((await (await add('claude', 'Brother')).json()).id, 'claude:brother-2', 'same name gets a new id');
  assert.strictEqual((await add('antigravity', 'X')).status, 400, 'only Claude, ChatGPT and Gemini for now');
  assert.strictEqual((await add('claude', '  ')).status, 400);
  assert.strictEqual((await add('claude', '<b>')).status, 400);

  const p = await (await fetch(`${base}/api/providers`)).json();
  assert.deepStrictEqual([p['claude:brother'].label, p['claude:brother'].base, p['claude:brother'].configured], ['Claude (Brother)', 'claude', true]);

  const s = await (await fetch(`${base}/api/setup`)).json();
  const acct = s.accounts.find((x) => x.id === 'claude:brother');
  assert.deepStrictEqual([acct.installed, acct.signedIn], [true, false], 'own sign-in, separate from the main account');
  const dir = path.join(home, 'omni-data', 'accounts', 'claude-brother');
  fs.writeFileSync(path.join(dir, 'signed-in'), '');
  assert.strictEqual((await (await fetch(`${base}/api/setup`)).json()).accounts.find((x) => x.id === 'claude:brother').signedIn, true);

  // The reply runs the same app with the account's own folder, and the others see its name.
  const r = await (await post('/api/reply', { provider: 'claude:brother', message: 'hi', sameRoundReplies: { claude: 'A' } })).json();
  assert.strictEqual(r.text, 'claude saw 1 other replies');
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), new RegExp(`cfg=${dir}$`, 'm'));
  await post('/api/reply', { provider: 'claude', message: 'hi', sameRoundReplies: { 'claude:brother': 'B' } });
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /cfg=$/m, 'main account uses the normal sign-in');

  assert.strictEqual((await post('/api/reply', { provider: 'claude:nobody', message: 'hi' })).status, 400);
  assert.strictEqual((await post('/api/accounts/remove', { id: 'claude:brother' })).status, 200);
  assert.ok(!fs.existsSync(dir), 'removing an account deletes its sign-in folder');
  assert.strictEqual((await post('/api/accounts/remove', { id: 'claude:brother' })).status, 400);
  assert.strictEqual((await post('/api/accounts/remove', { id: 'claude:brother-2' })).status, 200);
});

test('creative tools: finds Meshy (signed in) and Blender; tool instructions only with run access', { skip }, async () => {
  const t = await (await fetch(`${base}/api/tools`)).json();
  assert.deepStrictEqual([t.meshy.installed, t.meshy.signedIn], [true, true]);
  assert.strictEqual(t.blender.installed, true);
  assert.strictEqual(t.unreal.installed, false);
  assert.strictEqual((await post('/api/tools/action', { id: 'meshy', action: 'rm' })).status, 400);
  const project = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-tools-'));
  const prompt = async (access) => {
    await post('/api/reply', { provider: 'claude', message: 'make assets', workdir: project, access, tools: { meshy: true, blender: true, meshyCredits: 20 } });
    return fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8');
  };
  const run = await prompt('run');
  assert.match(run, /CREATIVE TOOLS/);
  assert.match(run, /meshy make .* --max-credits 20/);
  assert.match(run, /blender --background/);
  assert.doesNotMatch(run, /Unreal Engine 5/, 'not installed, so not offered');
  assert.doesNotMatch(await prompt('edit'), /CREATIVE TOOLS/, 'tools need run access');
});

test('a usage-limit error comes back as "paused, try again at" instead of a plain error', { skip }, async () => {
  fs.writeFileSync(path.join(home, 'limit'), "You've hit your usage limit. Try again in 2 hours.");
  const res = await post('/api/reply', { provider: 'chatgpt', message: 'hi' });
  fs.rmSync(path.join(home, 'limit'));
  assert.strictEqual(res.status, 429);
  const j = await res.json();
  assert.strictEqual(j.limit, true);
  assert.ok(Math.abs(j.retryAt - Date.now() - 121 * 60000) < 60000);
});

test('Gemini Neon chosen in the Gemini picker runs through Antigravity', { skip }, async () => {
  const r = await (await post('/api/reply', { provider: 'gemini', message: 'hi', model: 'agy:gemini-4-neon-xhigh', sameRoundReplies: { claude: 'A' } })).json();
  assert.strictEqual(r.text, 'agy saw 1 other replies');
  assert.strictEqual(fs.readFileSync(path.join(home, 'agy.args'), 'utf8').trim().split('|').pop(), 'model=gemini-4-neon-xhigh');
  await post('/api/reply', { provider: 'antigravity', message: 'hi', model: 'gemini-4-neon-low' });
  assert.strictEqual(fs.readFileSync(path.join(home, 'agy.args'), 'utf8').trim().split('|').pop(), 'model=gemini-4-neon-low');
});

test('git collaboration: each AI commits under its own name; history, link and push are reported', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-git-'));
  const g = (body) => post('/api/project/git', { workdir: dir, ...body }).then((r) => r.json());
  assert.strictEqual((await g({})).repo, false);
  assert.strictEqual((await g({ action: 'init' })).repo, true);
  // The AI's prompt explains the shared history when the folder is a repo.
  await post('/api/reply', { provider: 'claude', message: 'add a file', workdir: dir, access: 'run' });
  assert.match(fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8'), /GIT: this folder is a git repository the whole team shares[\s\S]*git log --oneline/);
  fs.writeFileSync(path.join(dir, 'game.js'), 'console.log(1)');
  const c = await (await post('/api/project/checkpoint', { workdir: dir, message: 'Claude: game loop', author: 'claude' })).json();
  assert.strictEqual(c.saved, true);
  fs.writeFileSync(path.join(dir, 'art.txt'), 'x');
  await post('/api/project/checkpoint', { workdir: dir, message: 'ChatGPT: art', author: 'chatgpt' });
  const info = await g({});
  assert.deepStrictEqual(info.commits.slice(0, 2).map((x) => [x.author, x.subject]), [['ChatGPT (omniAI)', 'ChatGPT: art'], ['Claude (omniAI)', 'Claude: game loop']]);
  assert.strictEqual((await post('/api/project/checkpoint', { workdir: dir, message: 'x', author: 'nobody' })).status, 400);
  assert.strictEqual((await post('/api/project/git', { workdir: dir, action: 'remote', url: 'file:///etc' })).status, 400, 'only GitHub-style addresses');
  assert.strictEqual((await g({ action: 'remote', url: 'https://github.com/someone/game.git' })).remote, 'https://github.com/someone/game.git');
  const noRemote = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-git2-'));
  await post('/api/project/git', { workdir: noRemote, action: 'init' });
  const p = await (await post('/api/project/git', { workdir: noRemote, action: 'push' })).json();
  assert.strictEqual(p.pushed, false);
  assert.match(p.pushError, /no GitHub link/);
});

test('Gemini app refused for a personal account: clear message, and Gemini answers through Antigravity', { skip }, async () => {
  fs.writeFileSync(path.join(home, 'gemini-retired'), '');
  const r = await (await post('/api/reply', { provider: 'gemini', message: 'hi', sameRoundReplies: { claude: 'A' } })).json();
  assert.strictEqual(r.text, 'agy saw 1 other replies', 'falls back to Antigravity automatically');
  const s = await (await fetch(`${base}/api/setup`)).json();
  assert.strictEqual(s.ais.gemini.retired, true);
  fs.rmSync(path.join(home, 'gemini-retired'));
});

test('Muse Code: sign-in state from `muse usage`, and replies through `muse exec --prompt-file`', { skip }, async () => {
  // A second omniAI with the Muse stand-in installed (the main test server has no Muse).
  const port = require('./fixtures/port.js')();
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, USERPROFILE: home,
    PORT: String(port), OPEN_BROWSER: '0', MUSE_CLI: 'muse-code', OMNI_DATA_DIR: path.join(home, 'omni-data-muse') };
  delete env.MUSE_CLI_COMMAND; delete env.META_API_KEY;
  const s2 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  try {
    const b = `http://localhost:${port}`;
    for (let i = 0; i < 50; i++) { try { await fetch(`${b}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    let st = (await (await fetch(`${b}/api/setup`)).json()).ais.muse;
    assert.deepStrictEqual([st.installed, st.signedIn, st.needsMuseCommand], [true, false, false]);
    fs.writeFileSync(path.join(home, 'muse-signed-in'), '');
    st = (await (await fetch(`${b}/api/setup`)).json()).ais.muse;
    assert.strictEqual(st.signedIn, true);
    const r = await (await fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' },
      body: JSON.stringify({ provider: 'muse', message: 'hi', sameRoundReplies: { claude: 'A', chatgpt: 'B' }, model: 'muse-spark-2', effort: 'high' }) })).json();
    assert.strictEqual(r.text, 'muse saw 2 other replies');
    assert.match(fs.readFileSync(path.join(home, 'muse.args'), 'utf8'), /^exec --prompt-file \S+prompt\.txt --model muse-spark-2 --reasoning-effort high/);
    const m = await (await fetch(`${b}/api/models`)).json();
    assert.deepStrictEqual(m.muse.models.map((x) => x.id), ['muse-spark-2']);
  } finally { s2.kill(); fs.rmSync(path.join(home, 'muse-signed-in'), { force: true }); }
});

test('attached files: text goes into the message, pictures go to Codex with -i and Claude may open them', { skip }, async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
  const files = [{ name: 'notes.txt', type: 'text/plain', data: Buffer.from('the secret word is pineapple').toString('base64') },
    { name: '../../evil photo.png', type: 'image/png', data: `data:image/png;base64,${png}` }];
  let r = await post('/api/reply', { provider: 'chatgpt', message: 'look', files });
  assert.strictEqual(r.status, 200);
  const args = fs.readFileSync(path.join(home, 'codex.args'), 'utf8');
  assert.match(args, /-i \S+attachments\/evil_photo\.png -\s*$/);
  r = await post('/api/reply', { provider: 'claude', message: 'look', files });
  assert.strictEqual(r.status, 200);
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /--tools Read/);
  const prompt = fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8');
  assert.match(prompt, /\[Attached file: notes\.txt\]\n```\nthe secret word is pineapple/);
  assert.match(prompt, /attachments\/evil_photo\.png/);
  assert.match(prompt, /open and read them/);
  // Too many files is refused.
  r = await post('/api/reply', { provider: 'claude', message: 'x', files: Array(9).fill(files[0]) });
  assert.strictEqual(r.status, 400);
});

test('usage on hover: replies today and usage limits are counted per AI', { skip }, async () => {
  const before = await (await fetch(`${base}/api/usage?id=claude`)).json();
  await post('/api/reply', { provider: 'claude', message: 'hi' });
  const after = await (await fetch(`${base}/api/usage?id=claude`)).json();
  assert.strictEqual(after.today.replies, before.today.replies + 1);
  assert.ok(after.last);
  assert.strictEqual((await fetch(`${base}/api/usage?id=nobody`)).status, 400);
});

test('Blender: "choose where it is" finds the program in the folder the person picks', { skip }, async () => {
  const dir = path.join(home, 'Blender 4.4');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'blender'), '#!/bin/sh\necho Blender 4.4\n', { mode: 0o755 });
  let r = await post('/api/tools/path', { id: 'blender', path: path.join(home, 'nothing-here') });
  assert.strictEqual(r.status, 400);
  r = await (await post('/api/tools/path', { id: 'blender', path: dir })).json();
  assert.strictEqual(r.path, path.join(dir, 'blender'));
  const t = await (await fetch(`${base}/api/tools`)).json();
  assert.deepStrictEqual([t.blender.installed, t.blender.path], [true, path.join(dir, 'blender')]);
  await post('/api/tools/path', { id: 'blender', path: '' });
});

test('Ollama: free models on this computer, with pictures, and found by the Connect screen', { skip }, async () => {
  const http = require('node:http');
  let got = null, coder = false, asks = [];
  const stub = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c));
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'gemma3:4b' }, ...(coder ? [{ name: 'qwen2.5-coder:7b' }] : [])] }));
      if (req.url === '/api/ps') return res.end(JSON.stringify({ models: got ? [{ name: got.model, size: 5e9, size_vram: 0 }] : [] }));
      if (req.url === '/api/show') return res.end(JSON.stringify({ capabilities: /coder/.test(b) ? ['completion', 'tools'] : ['completion', 'vision'] }));
      got = JSON.parse(b);
      if (/EDITME/.test(JSON.stringify(got.messages))) return res.end(JSON.stringify({ message: { content: '<<<FILE hello.txt\nhi from ollama\n>>>\nMade hello.txt.' } }));
      const all = JSON.stringify(got.messages); asks.push(got.messages.at(-1).content);
      if (/ALWAYSLAZY/.test(all) || (/LAZY/.test(all) && asks.length < 2)) return res.end(JSON.stringify({ message: { content: 'No changes needed. The instructions were already provided in the previous message.' } }));
      if (/LAZY|WORDS/.test(all)) return res.end(JSON.stringify({ message: { content: /LAZY/.test(all) ? '8/10. It works.' : '7/10. Nice.' } }));
      if (/slow/.test(JSON.stringify(got.messages))) return setTimeout(() => res.end(JSON.stringify({ message: { content: `slow reply from ${got.model}` } })), 2500);
      res.end(JSON.stringify({ message: { role: 'assistant', content: `free reply from ${got.model}` } }));
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  const port = require('./fixtures/port.js')();
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, USERPROFILE: home,
    PORT: String(port), OPEN_BROWSER: '0', OLLAMA_HOST: `127.0.0.1:${stub.address().port}`, OMNI_DATA_DIR: path.join(home, 'omni-data-ollama') };
  const s3 = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  try {
    const b = `http://localhost:${port}`;
    for (let i = 0; i < 50; i++) { try { await fetch(`${b}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    const st = (await (await fetch(`${b}/api/setup`)).json()).ais.ollama;
    assert.deepStrictEqual([st.installed, st.signedIn, st.signInLabel], [true, true, 'Get a free model']);
    const p = await (await fetch(`${b}/api/providers`)).json();
    assert.deepStrictEqual([p.ollama.configured, p.ollama.mode], [true, 'local']);
    const png = Buffer.from('89504e47', 'hex').toString('base64');
    const r = await (await fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' },
      body: JSON.stringify({ provider: 'ollama', message: 'what is this?', files: [{ name: 'a.png', type: 'image/png', data: png }] }) })).json();
    assert.strictEqual(r.text, 'free reply from gemma3:4b');
    assert.strictEqual(got.messages[0].role, 'system');
    assert.deepStrictEqual(got.messages.at(-1).images, [png]);
    const m = await (await fetch(`${b}/api/models`)).json();
    assert.deepStrictEqual(m.ollama.models.map((x) => x.id), ['gemma3:4b']);
    // Work mode (v0.8.20): Ollama edits for real; omniAI saves the file it writes in the folder.
    const proj = path.join(home, 'ollama-work'); fs.mkdirSync(proj, { recursive: true });
    const w = await (await fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' },
      body: JSON.stringify({ provider: 'ollama', message: 'EDITME make hello.txt', workdir: proj }) })).json();
    assert.strictEqual(fs.readFileSync(path.join(proj, 'hello.txt'), 'utf8'), 'hi from ollama\n');
    assert.match(w.text, /Made hello\.txt\.[\s\S]*omniAI saved 1 file for Ollama: hello\.txt/);
    assert.match(got.messages.at(-1).content, /HOW YOU EDIT FILES HERE/);
    assert.deepStrictEqual(got.options, { num_ctx: 16384 }, 'a bigger context window for project work');
    // v0.8.37: asked for a grade it answers in words; "No changes needed" is questioned once, and never accepted silently.
    const ask = async (message) => { asks = []; return (await (await fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify({ provider: 'ollama', message, workdir: proj }) })).json()).text; };
    assert.match(await ask('LAZY Grade this game out of 10.'), /^8\/10/); assert.strictEqual(asks.length, 2); assert.match(asks[1], /answer that now, in words/);
    assert.match(await ask('WORDS. Can you grade this game out of 10.'), /^7\/10/); assert.strictEqual(asks.length, 1, 'a real answer is not questioned');
    assert.match(await ask('TEAM PROJECT · BUILD STEP 1 of 2. ALWAYSLAZY'), /No files changed this turn/); assert.strictEqual(asks.length, 2);
    // v0.8.15: a coder model is the default when installed; the page sees a live "loading" line and timer;
    // a reply that ran on the processor (no graphics-card memory) is reported on the Connect card.
    coder = true; got = null;
    const turnId = 'tollama1';
    const slow = fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' },
      body: JSON.stringify({ provider: 'ollama', message: 'slow please', turnId }) }).then((x) => x.json());
    await new Promise((r) => setTimeout(r, 1200));
    const live = await (await fetch(`${b}/api/turn?id=${turnId}`)).json();
    assert.ok(!live.done && live.seconds >= 0, JSON.stringify(live));
    assert.match(live.tail, /Loading qwen2\.5-coder:7b into memory/);
    assert.strictEqual((await slow).text, 'slow reply from qwen2.5-coder:7b');
    assert.strictEqual((await (await fetch(`${b}/api/turn?id=${turnId}`)).json()).done, true);
    // v0.8.38: a model that can't open pictures gets the file's name, not the picture (Ollama refused the whole message before).
    await (await fetch(`${b}/api/reply`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify({ provider: 'ollama', message: 'and this?', files: [{ name: 'a.png', type: 'image/png', data: png }] }) })).json();
    assert.strictEqual(got.messages.at(-1).images, undefined); assert.match(got.messages.at(-1).content, /a\.png, which this model cannot open/);
    const eyes = (await (await fetch(`${b}/api/providers`)).json()).ollama; assert.deepStrictEqual([eyes.uses, eyes.eyes['gemma3:4b'], eyes.eyes['qwen2.5-coder:7b']], ['qwen2.5-coder:7b', true, false]);
    const st2 = (await (await fetch(`${b}/api/setup`)).json()).ais.ollama;
    assert.deepStrictEqual([st2.lastRun.model, st2.lastRun.gpu], ['qwen2.5-coder:7b', 0]);
  } finally { s3.kill(); stub.close(); }
});

test('agentic chat: the AI works in the chat\'s own folder with its tools; Word/Excel/PowerPoint text is read out for every AI', { skip }, async () => {
  let r = await post('/api/reply', { provider: 'claude', message: 'research this', agentic: 'look', chatId: 'c123' });
  assert.strictEqual(r.status, 200);
  const dir = path.join(home, 'omni-data', 'chat-files', 'c123');
  let args = fs.readFileSync(path.join(home, 'claude.args'), 'utf8');
  assert.ok(args.startsWith(dir + '|'), 'runs in the chat folder');
  assert.match(args, /--permission-mode acceptEdits --tools Read,Grep,Glob,WebSearch,WebFetch,Write,Edit(?!,Bash)/);
  assert.match(fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8'), /AGENT MODE \(chat\)[\s\S]*Do not run commands/);
  await post('/api/reply', { provider: 'claude', message: 'compute', agentic: 'run', chatId: 'c123' });
  assert.match(fs.readFileSync(path.join(home, 'claude.args'), 'utf8'), /Edit,Bash/);
  await post('/api/reply', { provider: 'chatgpt', message: 'x', agentic: 'run', chatId: 'c123' });
  assert.match(fs.readFileSync(path.join(home, 'codex.args'), 'utf8'), new RegExp(`-s workspace-write .*-C ${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'x', agentic: 'look', chatId: '../etc' })).status, 400);
  assert.strictEqual((await post('/api/reply', { provider: 'claude', message: 'x', agentic: 'root' })).status, 400);
  const list = await (await post('/api/chatfiles', { chatId: 'c123' })).json();
  assert.strictEqual(list.dir, dir);
  // A tiny .docx (zip of XML) made here: its text goes into the message for every AI.
  const zlib = require('node:zlib');
  const xml = Buffer.from('<w:document><w:body><w:p><w:r><w:t>Quarterly revenue &amp; costs</w:t></w:r></w:p><w:p><w:r><w:t>Line two</w:t></w:r></w:p></w:body></w:document>');
  const data = zlib.deflateRawSync(xml), name = Buffer.from('word/document.xml');
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(xml.length, 22); local.writeUInt16LE(name.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(xml.length, 24); cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(0, 42);
  const cdOff = 30 + name.length + data.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(cdOff, 16);
  const docx = Buffer.concat([local, name, data, cen, name, end]);
  r = await post('/api/reply', { provider: 'claude', message: 'summarize', files: [{ name: 'report.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', data: docx.toString('base64') }] });
  assert.strictEqual(r.status, 200);
  assert.match(fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8'), /\[Attached file: report\.docx \(its text, read out by omniAI\)\]\n```\nQuarterly revenue & costs\nLine two/);
});

test('■ Stop during a reply ends the AI app at once (and its helpers); progress shows meanwhile', { skip }, async () => {
  const turnId = 'tstop' + Date.now();
  const t0 = Date.now();
  const pending = post('/api/reply', { provider: 'claude', message: 'SLOW please', turnId });
  await new Promise((r) => setTimeout(r, 600));
  const prog = await (await fetch(`${base}/api/turn?id=${turnId}`)).json();
  assert.match(prog.tail, /reading files/);
  const childPid = Number(fs.readFileSync(path.join(home, 'slow-child.pid'), 'utf8'));
  assert.deepStrictEqual(await (await post('/api/turn/stop', { turnId })).json(), { stopped: true });
  const res = await pending;
  assert.strictEqual(res.status, 409);
  assert.strictEqual((await res.json()).stopped, true);
  assert.ok(Date.now() - t0 < 5000);
  await new Promise((r) => setTimeout(r, 300));
  const ended = (() => { try { process.kill(childPid, 0); } catch { return true; } try { return /^State:\s+Z/m.test(fs.readFileSync(`/proc/${childPid}/status`, 'utf8')); } catch { return true; } })();
  assert.ok(ended, 'helper process ended');
  assert.deepStrictEqual(await (await fetch(`${base}/api/turn?id=${turnId}`)).json(), { id: turnId, done: true });
});

test('🧪 Test workspace access: implementer must create a file; reviewers get read-only flags; capability badges', { skip }, async () => {
  const setup = await (await fetch(`${base}/api/setup`)).json();
  assert.strictEqual(setup.ais.claude.caps.badge, 'Native Tools');
  assert.strictEqual(setup.ais.antigravity.caps.review, 'fallback');
  // The Claude stand-in doesn't create files, so the check must say it failed (not pretend).
  const r = await (await post('/api/workspace/test', { provider: 'claude' })).json();
  assert.strictEqual(r.implement, 'fail');
  assert.match(r.notes.join(' '), /did not create the file/);
  // A reviewer turn: Claude gets only Read, Grep and Glob in the folder.
  const dir = fs.mkdtempSync(path.join(home, 'proj-'));
  await post('/api/reply', { provider: 'claude', message: 'review', workdir: dir, access: 'read' });
  const args = fs.readFileSync(path.join(home, 'claude.args'), 'utf8');
  assert.ok(args.startsWith(dir + '|'));
  assert.match(args, /--tools Read,Grep,Glob/);
  assert.doesNotMatch(args, /acceptEdits/);
  assert.match(fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8'), /REVIEW MODE \(read only\)/);
  // Codex reviewer: read-only sandbox in the folder.
  await post('/api/reply', { provider: 'chatgpt', message: 'review', workdir: dir, access: 'read' });
  assert.match(fs.readFileSync(path.join(home, 'codex.args'), 'utf8'), /-s read-only .*-c approval_policy="never" .*-C /); // never waits for an approval nobody can give
  // Antigravity has no read-only mode: as a reviewer it does NOT get the folder.
  await post('/api/reply', { provider: 'antigravity', message: 'review', workdir: dir, access: 'read' });
  assert.ok(!fs.readFileSync(path.join(home, 'agy.args'), 'utf8').startsWith(dir + '|'));
});

test('GitHub: status says whether Git and the GitHub app are there; Sign in is a real route that opens a sign-in window', { skip }, async () => {
  const g = await (await fetch(`${base}/api/github`)).json();
  assert.strictEqual(typeof g.installed, 'boolean');
  assert.strictEqual(typeof g.git, 'boolean');
  const r = await post('/api/github/login', {});
  assert.notStrictEqual(r.status, 404);
  const j = await r.json();
  assert.ok(j.command || j.url, JSON.stringify(j));
  if (j.command) assert.match(j.command, /auth login --hostname github\.com --git-protocol https --web/);
});

test('▶ Play serves the project folder read-only on its own port: models load, hidden files and outside paths never do', { skip }, async () => {
  const dir = path.join(home, 'play-game');
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  let r = await post('/api/play', { workdir: dir });
  assert.strictEqual(r.status, 400);
  assert.match((await r.json()).error, /no index\.html/);
  fs.writeFileSync(path.join(dir, 'index.html'), '<h1>llama game</h1>');
  fs.writeFileSync(path.join(dir, 'assets', 'rock.glb'), Buffer.from('glTF'));
  fs.writeFileSync(path.join(dir, '.env'), 'SECRET=1');
  fs.mkdirSync(path.join(dir, '.git')); fs.writeFileSync(path.join(dir, '.git', 'config'), 'x');
  fs.writeFileSync(path.join(home, 'outside.txt'), 'private');
  try { fs.symlinkSync(path.join(home, 'outside.txt'), path.join(dir, 'link.txt')); } catch {}
  r = await post('/api/play', { workdir: dir });
  assert.strictEqual(r.status, 200);
  const { url, entry } = await r.json();
  assert.strictEqual(entry, 'index.html');
  const u = new URL(url);
  assert.strictEqual(u.hostname, '127.0.0.1');
  assert.notStrictEqual(u.port, String(PORT), 'a different origin from omniAI itself');
  const page = await fetch(url);
  assert.strictEqual(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  assert.match(await page.text(), /llama game/);
  const root = url.replace(/index\.html$/, '');
  const glb = await fetch(root + 'assets/rock.glb');
  assert.strictEqual(glb.headers.get('content-type'), 'model/gltf-binary');
  assert.strictEqual((await fetch(root)).status, 200, 'the folder address shows index.html');
  for (const bad of ['.env', '.git/config', '%2e%2e/outside.txt', '..%2foutside.txt', 'link.txt', 'nope.js']) {
    assert.strictEqual((await fetch(root + bad)).status, 404, bad);
  }
  assert.strictEqual((await fetch(`${u.origin}/0000/index.html`)).status, 404, 'unknown play link');
  assert.strictEqual((await fetch(url, { method: 'POST' })).status, 405, 'read only');
  // The same project keeps the same link (Reload works); omniAI's own API is not reachable through it.
  assert.strictEqual((await (await post('/api/play', { workdir: dir })).json()).url, url);
  assert.strictEqual((await fetch(`${u.origin}/api/version`)).status, 404);
});

test('Codex has its own seat (same ChatGPT sign-in): ChatGPT can review while Codex implements', { skip }, async () => {
  const p = await (await fetch(`${base}/api/providers`)).json();
  assert.deepStrictEqual([p['chatgpt:codex'].label, p['chatgpt:codex'].base, p['chatgpt:codex'].seat], ['Codex', 'chatgpt', 'codex']);
  assert.strictEqual(p['chatgpt:codex'].configured, p.chatgpt.configured);
  const r = await post('/api/reply', { provider: 'chatgpt:codex', message: 'who are you' });
  assert.strictEqual(r.status, 200);
  const prompt = fs.readFileSync(path.join(home, 'codex.prompt'), 'utf8');
  assert.match(prompt, /You are Codex/);
  // An extra account someone names "Codex" doesn't take the built-in seat.
  const a = await (await post('/api/accounts/add', { provider: 'chatgpt', name: 'Codex' })).json();
  assert.strictEqual(a.id, 'chatgpt:codex-2');
  await post('/api/accounts/remove', { id: a.id });
});

test('a program that is not there (no file manager) never ends omniAI', { skip }, async () => {
  for (let i = 0; i < 3; i++) await post('/api/chatfiles', { chatId: 'c-no-opener', open: true }).catch(() => {});
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(server.exitCode, null, 'still running'); assert.strictEqual((await fetch(base + '/api/version')).status, 200);
});
