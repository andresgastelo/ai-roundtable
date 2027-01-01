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
const PORT = require('./fixtures/port.js')(), base = `http://localhost:${PORT}`;
let homeDir, server, browser, ctx, page, pid, A, B;
const calls = [], alerts = [];
let hold = null; // a promise the next replies wait for
const api = async (url, body) => { const r = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(body) }); const j = await r.json(); assert.ok(r.ok, JSON.stringify(j)); return j; };

test.before(async () => {
  if (skip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-ui-')); homeDir = home;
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
  // v0.8.37: the banner names the task's own copy, not Work mode's folder; its buttons (Play, History, Turn off) belong to that folder.
  await page.evaluate(() => paintWork()); const banner = await page.textContent('#workText'), shownCopy = await page.getAttribute('#workText', 'title'), copy = await page.evaluate(() => taskState.task.worktree);
  assert.ok(copy && shownCopy === copy && /own copy/.test(banner) && !banner.includes('/tmp/other'), banner); assert.strictEqual(await page.locator('#workBanner button:visible').count(), 0);
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'task-banner.png') });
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
  const names = await page.$$eval('.chatitem', (e) => e.map((x) => [x.querySelector('button.t').textContent, x.querySelector('.del').getAttribute('aria-label')]));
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

test('the task bar starts short; ⋯ More shows the rest and is remembered', { skip }, async () => {
  await page.reload(); await page.waitForSelector('.member .seg');
  await openTask(B); await page.waitForSelector('#tbMore');
  assert.ok(!(await page.isVisible('#tbSync'))); assert.ok(await page.isVisible('#tbRunTests'));
  const h = (await (await page.$('#taskBar')).boundingBox()).height;
  assert.ok(h < 180, `task bar is ${h}px high`);
  await page.click('#tbMore'); assert.ok(await page.isVisible('#tbSync'));
  await page.reload(); await page.waitForSelector('#tbMore'); assert.ok(await page.isVisible('#tbSync'));
  await page.click('#tbMore');
});

test('phone: everything can be reached, and the message box stays on screen', { skip }, async () => {
  const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); };
  await shot('desktop-task');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.body.classList.add('team-hidden')); await page.waitForTimeout(300); await shot('phone-task');
  const box = await (await page.$('#send')).boundingBox();
  assert.ok(box.y + box.height <= 844 && box.x + box.width <= 390, JSON.stringify(box));
  assert.ok((await (await page.$('#log')).boundingBox()).height > 200, 'room for the messages');
  assert.ok(!(await page.isVisible('#settingsBtn')));
  await page.click('#menuBtn'); await page.waitForTimeout(250); await shot('phone-menu');
  await page.click('#settingsBtn'); await page.waitForSelector('#settings[open]');
  assert.ok(!(await page.evaluate(() => document.body.classList.contains('menu-open'))), 'the menu closes by itself');
  const over = await page.$eval('#settings', (d) => d.scrollWidth - d.clientWidth); assert.ok(over <= 1, `Settings is ${over}px too wide`);
  await shot('phone-settings'); await page.evaluate(() => document.querySelector('#settings').close());
  await page.click('#menuBtn'); await page.click('#newChat');
  await page.click('#optBtn'); assert.ok(await page.isVisible('#rounds')); await page.click('#optBtn');
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('two seats signed in to the same account are pointed out', { skip }, async () => {
  const a = await api('/api/accounts/add', { provider: 'claude', name: 'Brother' });
  const dir = path.join(homeDir, 'omni-data', 'accounts', a.id.replace(':', '-'));
  fs.writeFileSync(path.join(dir, 'signed-in'), 'me@example.com');
  await page.evaluate(() => document.body.classList.remove('team-hidden'));
  await page.click('#addAcct'); await page.waitForSelector('.card.account');
  assert.match(await page.textContent('.card.account'), /same account as Claude \(me@example\.com\)/);
  fs.writeFileSync(path.join(dir, 'signed-in'), 'bro@example.com');
  await page.click('#refresh'); await page.waitForFunction(() => /Signed in as bro@example\.com/.test(document.querySelector('.card.account')?.textContent || ''));
});

test('🧰 a shared tool: paste it, omniAI checks it, and the AIs that can use it get it, without its key', { skip }, async () => {
  const log = path.join(homeDir, 'mcp.log'), before = alerts.length;
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await page.click('#connect'); await page.click('#mcpBtn');
  await page.fill('#mcpText', 'https://example.com/mcp'); await page.click('#mcpAdd'); await page.waitForFunction(() => /web address/.test($('mcpMsg').textContent));
  await page.click('#mcpBrowser'); assert.strictEqual(await page.inputValue('#mcpText'), 'npx -y @playwright/mcp@latest --isolated'); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'shared-tools-browser.png') });
  await page.fill('#mcpText', JSON.stringify({ mcpServers: { Words: { command: process.execPath, args: [path.join(__dirname, 'fixtures', 'fake-mcp.js'), log] } } })); await page.fill('#mcpKeys', 'MY_TOKEN=s3cret'); await page.click('#mcpAdd');
  await page.waitForFunction(() => /It can: lookup \(read-only\), erase/.test($('mcpList').textContent)); assert.ok(!(await page.content()).includes('s3cret')); assert.match(await page.textContent('#mcpList'), /keys: MY_TOKEN/); assert.strictEqual(await page.inputValue('#mcpKeys'), '');
  assert.match(fs.readFileSync(log, 'utf8'), /^start s3cret/); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'shared-tools.png') });
  const ask = (provider) => api('/api/reply', { provider, message: 'what is the word?' }), read = (f) => fs.readFileSync(path.join(homeDir, f), 'utf8');
  await ask('claude'); assert.match(read('claude.args'), /--mcp-config \S+ --allowedTools mcp__words/); assert.match(read('claude.prompt'), /shared tools \(MCP\): words\./); assert.ok(!/Do not use tools/.test(read('claude.prompt')));
  assert.doesNotMatch(read('claude.prompt'), /no files, tools or commands/, 'not told two different things');
  const dir = await api('/api/reply', { provider: 'chatgpt', message: 'SAYDIR' }); assert.match(JSON.stringify(dir), /The file is note\.txt/, 'no temporary folder in the reply');
  await ask('chatgpt'); assert.match(read('codex.args'), /mcp_servers\.words\.command=/); assert.ok(!(read('codex.args') + read('claude.args') + read('codex.prompt')).includes('s3cret'));
  await page.locator('#mcpList').getByRole('checkbox', { name: 'On', exact: true }).uncheck(); await page.waitForFunction(() => !$('mcpList').querySelector('input').checked);
  await ask('claude'); assert.ok(!/mcp-config \S*json/.test(read('claude.args'))); assert.match(read('claude.prompt'), /Do not use tools/);
  await page.locator('#mcpList').getByText('Remove').click(); await page.waitForFunction(() => !$('mcpList').children.length); assert.strictEqual(alerts.length, before + 1, 'it asks first');
  assert.strictEqual((await fetch(`${base}/api/mcp/add`, { method: 'POST', body: '{"text":"x"}' })).status, 403, 'other websites can not add a program'); await page.click('#mcpClose');
});

test('what an AI really used is shown under its reply; reviewers are not called listeners; the Make shape is not carried over', { skip }, async () => {
  const t = await page.evaluate(() => usedText([{ tool: 'playwright', name: 'browser_navigate', problem: '' }, { tool: 'playwright', name: 'browser_navigate', problem: '' }, { tool: 'playwright', name: 'browser_snapshot', problem: 'Error: no browser' }]));
  assert.strictEqual(t, '🧰 Used playwright: browser navigate ×2, browser snapshot ✗ (Error: no browser)');
  const said = await page.evaluate(() => { const d = document.createElement('div'); header(d, { user: 'hi', kind: 'user', listening: ['gemini'], reviewing: ['chatgpt'] }); const b = bubble(d, 'claude', 'The heading is X.', { used: [{ tool: 'web', name: 'open', problem: '' }] }); return [d.textContent, b?.querySelector('.used')?.textContent]; });
  assert.match(said[0], /👂 Listening: Gemini · 🔍 Reviewing: ChatGPT/); assert.match(said[0], /🧰 Used web: open/);
  const shapes = await page.evaluate(() => { openMake({ kind: 'video' }); const a = $('mkShape').value; setMakeKind('picture'); const b = $('mkShape').value; $('makeDlg').close(); return [a, b]; }); assert.deepStrictEqual(shapes, ['wide', 'square']);
});

test('v0.8.38: pictures skip a model that can not see, a narrow window keeps the message box free, an @name that is Off is said once', { skip }, async () => {
  const r = await page.evaluate(() => { const old = providers.ollama; providers.ollama = { mode: 'local', uses: 'coder', eyes: { coder: false, gemma: true } }; const a = eyesOf('ollama'); modelChoice.ollama = { model: 'gemma' }; const b = eyesOf('ollama'); delete modelChoice.ollama; providers.ollama = old; return [a, b]; }); assert.deepStrictEqual(r, [false, true]);
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); localStorage.setItem('omniTeamPanel', 'shown'); });
  await page.setViewportSize({ width: 1360, height: 900 }); await page.evaluate(() => document.body.classList.remove('team-hidden'));
  await page.fill('#input', 'my draft'); await page.setViewportSize({ width: 627, height: 900 }); await page.waitForFunction(() => document.body.classList.contains('team-hidden'));
  const top = await page.evaluate(() => { const b = $('send').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('#send'); }); assert.ok(top, 'nothing lies over Send'); assert.strictEqual(await page.inputValue('#input'), 'my draft');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'narrow.png') });
  await page.setViewportSize({ width: 1360, height: 900 }); await page.waitForFunction(() => !document.body.classList.contains('team-hidden')); await page.fill('#input', '');
  await page.evaluate(() => { currentId = null; taskState = null; renderChat(); roles.claude = 'off'; }); const n = alerts.length; await page.evaluate(() => sendMessage('@claude hi')); await page.waitForTimeout(200);
  assert.strictEqual(alerts.length, n + 1); assert.strictEqual(await page.inputValue('#input'), '@claude hi'); await page.evaluate(() => { roles.claude = 'reply'; $('input').value = ''; });
});
