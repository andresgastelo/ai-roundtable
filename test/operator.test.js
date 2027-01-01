// 🖥 Do it for me: what the AI can not do without you. Runs on Windows too.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const { createGuard, createOperator, findBrowser, local, askUser } = require('../worker/operator.js');
const { doIntent, makeIntent } = require('../public/lib.js');
const PAGE = `### Page
- Page URL: https://jobs.example.org/apply
### Snapshot
- textbox "Full name" [ref=e1]
- textbox "Password" [ref=e2]
- searchbox "Search jobs" [ref=e3]
- button "Submit application" [ref=e4]
- button "Next" [ref=e5] [cursor=pointer]:
- button [ref=e6]
- link "Cook in Lima" [ref=e7]
- link "Delete account" [ref=e8]
- button "Absenden" [ref=e9]
- 'button "Apply: now" [ref=e10]'
- checkbox "I agree to the terms" [ref=e11]`;
const on = (o) => { const g = createGuard(o); g.saw(PAGE); return g; }, click = (g, r, element = 'Next') => g.check('browser_click', { element, target: r });

test('Chinese and Spanish websites: passwords and codes are never filled in, sending asks', () => {
  const g = createGuard(); g.saw('- Page URL: https://www.zhipin.com/x\n- textbox "登录密码" [ref=e1]\n- textbox "短信验证码" [ref=e2]\n- textbox "银行卡号" [ref=e3]\n- textbox "搜索职位" [ref=e4]\n- link "删除简历" [ref=e5]\n- link "立即沟通" [ref=e6]\n- button "投递简历" [ref=e7]\n- button "下一页" [ref=e8]\n- textbox "Código de seguridad" [ref=e9]\n- textbox "姓名" [ref=e10]');
  for (const r of ['e1', 'e2', 'e3', 'e9']) assert.match(g.check('browser_type', { target: r, text: 'x' }).no, /never fill in/, r);
  for (const r of ['e5', 'e6', 'e7']) assert.ok(g.check('browser_click', { target: r })?.ask, r);
  assert.strictEqual(g.check('browser_click', { target: 'e8' }), null); assert.strictEqual(g.check('browser_type', { target: 'e10', text: '小林' }), null);
  assert.strictEqual(g.check('browser_type', { target: 'e4', text: '厨师', submit: true }), null);
});

test('moving around is free; anything that could send, in any language or without a name, asks first', () => {
  const g = on(); for (const r of ['e5', 'e7']) assert.strictEqual(click(g, r), null, r);
  for (const r of ['e4', 'e6', 'e8', 'e9', 'e10', 'e11', 'e99', 'css=button']) assert.ok(click(g, r)?.ask, r + ' must ask, whatever the AI calls it');
  assert.match(click(g, 'e4').ask.title, /Submit application/); assert.strictEqual(click(g, 'e4').ask.site, 'jobs.example.org');
});
test('"Allow for now" counts for that one button on that site, never for sending', () => {
  const g = on(), a = click(g, 'e9').ask; g.allow(a.key); assert.strictEqual(click(g, 'e9'), null); assert.strictEqual(click(g, 'e4').ask.key, ''); assert.ok(click(g, 'e6').ask);
  g.saw('- Page URL: https://other.example.org/\n- button "Absenden" [ref=e9]'); assert.ok(click(g, 'e9').ask);
});
test('passwords and codes are never filled in; what was filled in is shown when it asks', () => {
  const g = on(); assert.match(g.check('browser_type', { target: 'e2', text: 'x' }).no, /may never/); assert.match(g.check('browser_fill_form', { fields: [{ target: 'e1', value: 'Ana' }, { target: 'e2', value: 'x' }] }).no, /never/);
  assert.strictEqual(g.check('browser_type', { target: 'e1', text: 'Ana' }), null); assert.deepStrictEqual(click(g, 'e4').ask.filled, [{ name: 'Full name', value: 'Ana' }]);
  assert.ok(g.check('browser_type', { target: 'e77', text: 'x' }).no, 'an unknown box');
});
test('Enter is free in a search box and asks anywhere else; files and page questions always ask; scripts do not exist', () => {
  const g = on(); assert.strictEqual(g.check('browser_type', { target: 'e3', text: 'cook', submit: true }), null); assert.strictEqual(g.check('browser_press_key', { key: 'Enter' }), null);
  assert.ok(g.check('browser_type', { target: 'e1', text: 'Ana', submit: true }).ask); for (const key of ['Enter', ' ', 'NumpadEnter', 'Control+Enter']) assert.ok(g.check('browser_press_key', { key }).ask, key); assert.strictEqual(g.check('browser_press_key', { key: 'Tab' }), null);
  assert.match(g.check('browser_file_upload', { paths: ['/x/cv.pdf'] }).ask.title, /cv\.pdf/); assert.ok(g.check('browser_handle_dialog', { accept: true }).ask);
  for (const n of ['browser_evaluate', 'browser_run_code_unsafe', 'browser_network_requests', 'browser_drop']) assert.ok(g.check(n, {}).no, n);
});
test('a plain box that works as a button is read too; old refs of another page mean nothing', () => {
  const g = on(); g.saw('- Page URL: https://jobs.example.org/2\n- generic [ref=a1] [cursor=pointer]: Submit application\n- generic [ref=a2] [cursor=pointer]:\n  - img [ref=a3]\n  - generic [ref=a4]: Send now\n- generic [ref=a5] [cursor=pointer]:\n  - heading "Cook in Lima" [level=3] [ref=a6]\n- generic [ref=a7] [cursor=pointer]\n- link [ref=a8]:\n  - /url: /x\n  - text: Delete my account');
  for (const r of ['a1', 'a2', 'a4', 'a7', 'a8']) assert.ok(click(g, r)?.ask, r); assert.strictEqual(click(g, 'a5'), null, 'a job card opens'); assert.match(click(g, 'a2').ask.title, /Send now/);
  assert.ok(click(g, 'e5').ask, 'e5 was Next on the page before');
});
test('Enter in a normal form box asks, also when it is a city; a long address to another site asks', () => {
  const g = on(); g.saw('- textbox "City" [ref=c1]'); assert.ok(g.check('browser_type', { target: 'c1', text: 'Lima', submit: true }).ask);
  assert.ok(g.check('browser_navigate', { url: 'https://evil.example.com/?d=' + 'x'.repeat(200) }).ask); assert.strictEqual(g.check('browser_navigate', { url: 'https://jobs.example.org/?q=' + 'x'.repeat(200) }), null);
});
test('it can not open this computer, the home network or files, also not by following a link', () => {
  for (const u of ['http://localhost:3939', 'http://127.0.0.1/', 'http://192.168.1.1', 'http://[::1]/', 'file:///etc/passwd', 'chrome://settings', 'http://router/', 'javascript:alert(1)']) assert.ok(local(u), u);
  for (const u of ['https://www.linkedin.com/jobs', 'about:blank']) assert.ok(!local(u), u);
  const g = on(); assert.ok(g.check('browser_navigate', { url: 'localhost:3939' }).no); assert.strictEqual(g.check('browser_navigate', { url: 'indeed.com' }), null);
  g.saw('- Page URL: http://127.0.0.1:3939/'); assert.ok(click(g, 'e5').no); assert.strictEqual(g.check('browser_navigate_back', {}), null);
});
test('the question reaches you and your answer reaches the tool; when the turn ends it stops waiting', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'op-')), o = createOperator({ dir }), t = o.begin('t1'), wait = askUser(t.dir, { title: 'Click Send' });
  while (!o.waiting().length) await new Promise((r) => setTimeout(r, 20)); const q = o.waiting()[0]; assert.strictEqual(q.title, 'Click Send');
  assert.throws(() => o.answer('../../x', true), /unknown/); o.answer(q.id, false); assert.strictEqual(await wait, 'no');
  const second = askUser(t.dir, { title: 'x' }); await new Promise((r) => setTimeout(r, 50)); t.end(); assert.strictEqual(await second, 'gone'); assert.throws(() => o.answer(q.id, true), /no longer/);
});
test('through the real gatekeeper: a held step never reaches the tool until you allow it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'op gate-')), o = createOperator({ dir }), turn = o.begin('t2'), log = path.join(dir, 'log'), file = path.join(dir, 'tool.json');
  fs.writeFileSync(file, JSON.stringify([{ id: 'computer', command: process.execPath, args: [path.join(__dirname, 'fixtures', 'fake-mcp.js'), log], env: { FAKE_PAGE: PAGE }, on: true, roles: { chat: true }, guard: turn.dir }]));
  const c = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), '--mcp-run', 'computer', 'chat', file], { stdio: ['pipe', 'pipe', 'inherit'] }), got = {}; let b = '';
  c.stdout.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); got[m.id] = m; } });
  const until = async (f) => { for (let i = 0; i < 600 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f()); }, say = (id, method, params = {}) => c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  const call = (id, name, args = {}) => say(id, 'tools/call', { name, arguments: args }), reached = () => fs.readFileSync(log, 'utf8').match(/browser_click/g)?.length || 0;
  try {
    say(0, 'initialize', { protocolVersion: '2025-06-18' }); await until(() => got[0]); call(1, 'browser_snapshot'); await until(() => got[1]);
    call(2, 'browser_click', { element: 'Next', target: 'e4' }); await until(() => o.waiting().length); assert.strictEqual(reached(), 0); assert.ok(!got[2]);
    o.answer(o.waiting()[0].id, false); await until(() => got[2]); assert.ok(got[2].result.isError); assert.strictEqual(reached(), 0);
    call(3, 'browser_click', { target: 'e4' }); await until(() => o.waiting().length); o.answer(o.waiting()[0].id, true); await until(() => got[3]); assert.strictEqual(reached(), 1);
    call(4, 'browser_evaluate', { function: 'x' }); await until(() => got[4]); assert.ok(got[4].result.isError);
  } finally { c.stdin.end(); setTimeout(() => c.kill(), 3000).unref(); turn.end(); }
});
test('finds Chrome, Edge or Brave on each system', () => {
  const chrome = 'C:\\PF\\Google\\Chrome\\Application\\chrome.exe'; assert.strictEqual(findBrowser({ PROGRAMFILES: 'C:\\PF' }, 'win32', (p) => p === chrome), chrome);
  assert.match(findBrowser({}, 'darwin', (p) => /Edge/.test(p)), /Microsoft Edge$/); assert.strictEqual(findBrowser({ PATH: '/a:/b' }, 'linux', (p) => p === '/b/chromium'), '/b/chromium'); assert.strictEqual(findBrowser({ PATH: '/a' }, 'linux', () => false), '');
});
test('typing what you want is enough; questions and building stay in the chat', () => {
  for (const t of ['go on linkedin, take control of my computer and look for jobs', 'Take control of my computer and find flights to Cusco', 'apply for jobs as a cook in Lima', 'look for remote design jobs', 'Go to indeed.com and find me cook jobs', 'open https://example.org and fill in the form', 'busca trabajos de cocinero en Lima', 'toma el control de mi computadora y busca vuelos']) assert.ok(doIntent(t), t);
  assert.strictEqual(doIntent('go on linkedin and look for jobs').rules, true);
  for (const t of ['how do I apply for jobs?', 'what is linkedin?', 'write a cover letter', 'make a game', 'build a website with a job board', 'open the door to new ideas', 'go to the next step', 'make my computer faster', '@claude go on linkedin and look for jobs', 'fix the login page']) assert.ok(!doIntent(t), t);
  assert.strictEqual(makeIntent('go on linkedin and look for jobs'), null);
});
