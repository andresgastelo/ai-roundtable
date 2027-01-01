// Browser tests for mistakes that would cost you something: a message sent to the wrong place, or lost.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
let chromium;
try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = 4020 + Math.floor(Math.random() * 30), base = `http://localhost:${PORT}`;
let server, browser, ctx, page, pid, A, B;
const calls = [], alerts = [];
let hold = null; // a promise the next replies wait for
const api = async (url, body) => { const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(body) }); const j = await r.json(); assert.ok(r.ok, JSON.stringify(j)); return j; };

test.before(async () => {
  if (skip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-ui-'));
  const repo = path.join(home, 'repo'); fs.mkdirSync(repo);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: repo, stdio: 'pipe' });
  g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'a.txt'), '1\n'); g('add', '-A'); g('commit', '-qm', 'start');
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_PROJECTS_DIR: path.join(home, 'projects'), OMNI_DATA_DIR: path.join(home, 'omni-data'), OLLAMA_HOST: '127.0.0.1:9' };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  pid = (await api('/api/projects/add', { path: repo })).id;
  A = await api('/api/task/create', { projectId: pid, title: 'Task A' });
  B = await api('/api/task/create', { projectId: pid, title: 'Task B' });
  browser = await chromium.launch(); ctx = await browser.newContext();
  const answer = async (route) => { const url = route.request().url(); calls.push({ url: url.replace(base, ''), ...route.request().postDataJSON() }); if (hold) await hold; await route.fulfill({ json: { text: 'ok' } }).catch(() => {}); };
  await ctx.route('**/api/reply', answer); await ctx.route('**/api/task/turn', answer);
  page = await ctx.newPage();
  page.on('dialog', (d) => { alerts.push(d.message()); d.accept(); });
  await page.goto(base); await page.waitForSelector('.member .seg');
  await page.selectOption('#rounds', '0');
});
test.after(async () => { await browser?.close(); server?.kill(); });
const idle = (p = page) => p.waitForFunction(() => !busy);
const gate = () => { let open; hold = new Promise((r) => { open = r; }); return () => { hold = null; open(); }; };
const openTask = (t) => page.evaluate((x) => openTask(x), t);

test('a task can not be opened in the middle of an answer: nothing private goes to that task', { skip }, async () => {
  const open = gate();
  await page.fill('#input', 'a private question'); await page.press('#input', 'Enter');
  await page.waitForFunction(() => busy);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('omniai-chats')).at(-1).history[0]?.user);
  assert.strictEqual(stored, 'a private question', 'the question is saved before the first answer');
  await openTask(A);
  assert.match(alerts.at(-1), /still answering/);
  open(); await idle();
  assert.ok(calls.length > 1 && calls.every((c) => c.url === '/api/reply'));
});

test('a message that can not be sent goes back in the box; an @name that is not connected asks nobody', { skip }, async () => {
  calls.length = 0;
  await page.fill('#input', '@ollama my secret'); await page.press('#input', 'Enter'); await idle();
  assert.strictEqual(calls.length, 0); assert.match(alerts.at(-1), /not connected, so nobody was asked/);
  assert.strictEqual(await page.inputValue('#input'), '@ollama my secret');
  await page.evaluate(() => { for (const id of connected()) roles[id] = 'listen'; });
  await page.fill('#input', 'long text'); await page.press('#input', 'Enter'); await idle();
  assert.strictEqual(await page.inputValue('#input'), 'long text');
  await page.evaluate(() => { for (const id of connected()) roles[id] = 'reply'; }); await page.fill('#input', '');
});

test('Work mode stays out of project tasks', { skip }, async () => {
  const commits = [];
  await page.route('**/api/project/checkpoint', (r) => { commits.push(1); return r.fulfill({ json: { saved: false } }); });
  await openTask(A); await page.waitForFunction(() => taskState?.task.title === 'Task A');
  await page.evaluate(() => { settings.workdir = '/tmp/other'; document.querySelector('#work').checked = true; });
  calls.length = 0;
  await page.fill('#input', 'plan it'); await page.press('#input', 'Enter'); await page.waitForTimeout(100); await idle();
  assert.ok(calls.length && calls.every((c) => c.url === '/api/task/turn' && !c.workdir)); assert.strictEqual(commits.length, 0);
  assert.doesNotMatch(await page.textContent('#log'), /Work mode: may edit/);
  await page.evaluate(() => { document.querySelector('#work').checked = false; });
});

test('typing a test command and clicking ▶ Run tests runs it; the result never lands on another task', { skip }, async () => {
  await page.fill('#tbCmd', 'true');
  await page.click('#tbRunTests', { delay: 90 });
  await page.waitForFunction(() => /✓ Tests passed/.test(document.querySelector('#tbTests').textContent), null, { timeout: 10000 });
  await page.fill('#tbCmd', 'sleep 1');
  await page.click('#tbRunTests', { delay: 90 });
  await page.waitForTimeout(200);
  await openTask(B); await page.waitForFunction(() => taskState?.task.title === 'Task B');
  await page.waitForTimeout(1500);
  assert.match(await page.textContent('#taskBar .title'), /Task B/);
  await page.click('#newChat'); await page.waitForTimeout(300);
  assert.ok(!(await page.isVisible('#taskBar')));
});

test('past chats are real buttons with their own names, and typed text is readable', { skip }, async () => {
  const names = await page.$$eval('.chatitem', (e) => e.map((x) => [x.querySelector('button.t').textContent, x.querySelector('.x').getAttribute('aria-label')]));
  assert.ok(names.length >= 3); for (const [t, d] of names) assert.strictEqual(d, 'Delete chat: ' + t);
  await page.focus('#newChat'); await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.activeElement.matches('.chatitem .t')));
  await openTask(B); await page.waitForSelector('#tbCmd');
  const [fg, bg] = await page.$eval('#tbCmd', (e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor].map((c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, b) => a + Number(b), 0)));
  assert.ok(fg - bg > 300, `light text on a dark box (${fg} on ${bg})`);
});

test('a second tab takes over: the old one can not overwrite its chats', { skip }, async () => {
  await page.click('#newChat');
  const open = gate();
  await page.fill('#input', 'old tab'); await page.press('#input', 'Enter'); await page.waitForFunction(() => busy);
  const two = await ctx.newPage(); two.on('dialog', (d) => d.accept());
  await two.goto(base); await two.waitForSelector('.member .seg');
  hold = null;
  await two.click('#newChat'); await two.fill('#input', 'new tab chat'); await two.press('#input', 'Enter'); await two.waitForTimeout(100); await idle(two);
  open(); await idle();
  const titles = await two.evaluate(() => JSON.parse(localStorage.getItem('omniai-chats')).map((c) => c.title));
  assert.ok(titles.includes('new tab chat'), titles.join());
  await two.close();
});
