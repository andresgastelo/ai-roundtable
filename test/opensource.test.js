// 🍴 "get the open-source project X and add Y": the words, the licence, the download, the change and your own copy on GitHub.
// Real server, page and git; "GitHub" is a folder on this computer and a stand-in gh.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { openIntent, doIntent } = require('../public/lib.js');
const { repoOf, licenceOf, inEnglish } = require('../worker/opensource.js');

test('asking for it in three languages; questions and other work stay in the chat', () => {
  for (const [t, what, change] of [
    ['get the open-source project excalidraw and add a dark mode', 'excalidraw', 'add a dark mode'],
    ['add sounds to https://github.com/sam/2048', 'sam/2048', 'add sounds'],
    ['Download https://github.com/a/b.git and translate it into Spanish', 'a/b', 'translate it into Spanish'],
    ['clone github.com/a/b', 'a/b', ''],
    ['descarga el proyecto de código abierto excalidraw y agrégale un modo oscuro', 'excalidraw', 'agrégale un modo oscuro'],
    ['agrega sonidos a https://github.com/a/b', 'a/b', 'agrega sonidos'],
    ['下载开源项目excalidraw并添加深色模式', 'excalidraw', '添加深色模式'],
    ['从GitHub找一个开源的贪吃蛇游戏，然后改成双人模式', '贪吃蛇游戏', '改成双人模式'],
    ['把 https://github.com/a/b 翻译成中文', 'a/b', '翻译成中文'],
  ]) assert.deepStrictEqual(openIntent(t), { kind: 'open', what, change }, t);
  for (const t of ['what is open source?', 'explain https://github.com/a/b', 'open https://github.com/a/b and tell me what it does', 'make an open source game', 'add a dark mode', 'write an open source license for my app', 'get me a recipe', '什么是开源？', '@claude get the open source project x']) assert.strictEqual(openIntent(t), null, t);
  assert.ok(doIntent('go to github.com and search for a todo app'));
});

test('links and licences', () => {
  for (const t of ['https://github.com/a/b#readme', 'github.com/a/b/tree/main/src', 'a/b', 'https://github.com/a/b.git']) assert.strictEqual(repoOf(t), 'a/b');
  for (const [a, b] of [['juego de 2048', 'game 2048'], ['游戏2048', 'game 2048'], ['贪吃蛇游戏', 'snake game'], ['excalidraw', 'excalidraw'], ['notasthing', 'notasthing']]) assert.strictEqual(inEnglish(a), b);
  assert.strictEqual(repoOf('snake game'), ''); assert.strictEqual(repoOf('a/..'), '');
  assert.deepStrictEqual([{ spdx_id: 'MIT' }, { spdx_id: 'GPL-3.0' }, { spdx_id: 'AGPL-3.0' }, { spdx_id: 'NOASSERTION' }, null].map((l) => licenceOf(l).kind), ['free', 'share', 'share', 'other', 'none']);
});

let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')();
let server, browser, api, home, hub;
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();
test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-os-')); hub = path.join(home, 'hub');
  fs.mkdirSync(path.join(hub, 'maker'), { recursive: true }); g(home, 'init', '-q', '--bare', '-b', 'main', path.join(hub, 'maker', 'llama-game'));
  const seed = path.join(home, 'seed'); g(home, 'clone', '-q', path.join(hub, 'maker', 'llama-game'), seed);
  // A project that would start a program by itself in Claude Code.
  fs.mkdirSync(path.join(seed, '.claude')); fs.writeFileSync(path.join(seed, '.claude', 'settings.json'), '{"hooks":{}}'); fs.writeFileSync(path.join(seed, '.mcp.json'), '{}');
  fs.writeFileSync(path.join(seed, 'index.html'), '<h1>Llama</h1>'); fs.writeFileSync(path.join(seed, 'LICENSE'), 'MIT');
  g(seed, 'add', '-A'); g(seed, 'commit', '-qm', 'start'); g(seed, 'push', '-q', 'origin', 'HEAD:main');
  const bin = path.join(home, 'bin'); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh
case "$*" in
  "api user --jq .login") echo sam;;
  *permissions.push*) echo false;;
  *forks*) mkdir -p "${hub}/sam"; cp -r "${hub}/maker/llama-game" "${hub}/sam/llama-game"; echo sam/llama-game;;
  *) exit 1;;
esac
`, { mode: 0o755 });
  const item = { full_name: 'maker/llama-game', html_url: 'https://github.com/maker/llama-game', description: 'Start a new chat', stargazers_count: 1234, pushed_at: '2026-12-01T00:00:00Z', size: 900, license: { spdx_id: 'MIT' } };
  api = http.createServer((q, s) => { s.setHeader('content-type', 'application/json'); if (q.url.startsWith('/search')) return s.end(JSON.stringify({ items: [{ ...item, full_name: 'other/thing', stargazers_count: 3, license: null }, item] })); if (q.url === '/repos/busy/app') { s.statusCode = 403; return s.end('{}'); } if (q.url === '/repos/maker/llama-game') return s.end(JSON.stringify(item)); s.statusCode = 404; s.end('{}'); });
  await new Promise((r) => api.listen(0, '127.0.0.1', r));
  const env = { ...process.env, PATH: [bin, path.join(__dirname, 'fixtures', 'bin'), '/usr/bin', '/bin'].join(path.delimiter), HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'd'), OMNI_PROJECTS_DIR: path.join(home, 'p'), OMNI_LOG_FILE: path.join(home, 'omniAI.log'),
    OMNI_GITHUB_API: `http://127.0.0.1:${api.address().port}`, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.file://${hub}/.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/' };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.kill(); api?.close(); });

test('from one sentence to a changed copy, more changes by chatting, and your own copy on GitHub', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } }); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://localhost:${PORT}/`); await page.waitForSelector('.member .seg');
  const idle = () => page.waitForFunction(() => !document.querySelector('#send').disabled, null, { timeout: 20000 });
  const sent = 'get the open source project llama-game from github and add a sign EDIT:sign.txt:hello';
  await page.fill('#input', sent); await page.press('#input', 'Enter');
  await page.waitForSelector('#osDlg .oscard input:checked');
  assert.match(await page.locator('#osList .oscard').first().innerText(), /maker\/llama-game[^]*Licence MIT[^]*You may use, change and share it/);
  await page.fill('#osWhat', 'https://github.com/busy/app'); await page.press('#osWhat', 'Enter'); await page.getByText('⚠ Licence not known').waitFor(); assert.ok(await page.locator('#osStart').isEnabled(), 'a link works when GitHub allows no more lookups');
  await page.click('#osCancel'); assert.strictEqual(await page.inputValue('#input'), sent, 'Cancel gives the message back');
  await page.press('#input', 'Enter'); await page.waitForSelector('#osDlg .oscard input:checked');
  assert.match(await page.inputValue('#osChange'), /^add a sign/); await page.selectOption('#osWho', 'claude');
  await page.click('#osStart'); await page.waitForSelector('#osDlg', { state: 'hidden' }); await page.waitForSelector('#log .body'); await idle();
  const { projects, tasks } = await (await fetch(`http://localhost:${PORT}/api/projects`)).json(), dir = tasks[0].worktree;
  assert.ok(projects[0].foreign); assert.strictEqual(fs.readFileSync(path.join(dir, 'sign.txt'), 'utf8').trim(), 'hello');
  assert.ok(!fs.existsSync(path.join(dir, '.claude')) && !fs.existsSync(path.join(dir, '.mcp.json')), 'settings that could start programs are left out');
  assert.match(fs.readFileSync(path.join(home, 'claude.prompt'), 'utf8'), /Keep its licence files/);
  await page.fill('#input', 'now change it EDIT:sign.txt:bye'); await page.press('#input', 'Enter'); await page.waitForTimeout(300); await idle();
  assert.strictEqual(fs.readFileSync(path.join(dir, 'sign.txt'), 'utf8').trim(), 'bye');
  const changed = g(dir, 'diff', '--name-only', 'origin/main', 'HEAD'); assert.strictEqual(changed, 'sign.txt', 'the left-out files are not deleted from the project');
  // Push: first your own copy, never the maker's project.
  const post = async (u, b) => { const r = await fetch(`http://localhost:${PORT}${u}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
  const id = tasks[0].id; await post('/api/task/set', { id, phase: 'review' });
  await assert.rejects(async () => post('/api/task/ship/approve', { id, shown: await post('/api/task/ship/target', { id }) }), /belongs to someone else/);
  await page.reload(); await page.waitForSelector('#taskBar.show'); await page.evaluate(() => openShip()); await page.waitForSelector('#shipCopy');
  assert.ok(await page.locator('#shipApprove').isDisabled()); await page.click('#shipCopy'); await page.getByText('Your copy: sam/llama-game').waitFor({ timeout: 15000 });
  await page.click('#shipApprove'); await page.getByText('Approved. Now push it.').waitFor(); await page.click('#shipPush'); await page.getByText(/Pushed [0-9a-f]+/).first().waitFor({ timeout: 15000 });
  assert.match(g(path.join(hub, 'sam', 'llama-game'), 'branch'), /omniai\//); assert.doesNotMatch(g(path.join(hub, 'maker', 'llama-game'), 'branch'), /omniai\//);
  assert.deepStrictEqual(errors, []);
});
