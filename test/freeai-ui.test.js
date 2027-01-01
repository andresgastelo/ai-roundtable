// 🆓 Free and own AIs on the real page: adding them, text while it is written, half answers, the question before text goes to a new place, and 🔒 This computer only.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')(), base = `http://localhost:${PORT}`, KEY = 'sk-or-v1-0123456789SECRET';
let server, browser, page, home, svc, oll; const errors = [], asked = [], sent = [], local = []; let mode = '', go = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), Z = { prompt: '0', completion: '0' };
const body = (q) => new Promise((r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => r(b ? JSON.parse(b) : {})); });
const out = () => { try { return fs.readFileSync(path.join(home, 'net.txt'), 'utf8').split('\n').filter(Boolean); } catch { return []; } };
test.before(async () => {
  if (skip) return; home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-freeui-'));
  svc = http.createServer(async (q, r) => {
    const j = await body(q); if (q.url.endsWith('/models')) return r.end(JSON.stringify({ data: [{ id: 'z/free:free', name: 'Z Free', pricing: mode === 'paid' ? { prompt: '1', completion: '1' } : Z }, { id: 'z/paid', name: 'Z Paid', pricing: { prompt: '0.000001', completion: '0.000002' } }] })); if (q.url.endsWith('/key')) return r.end('{"data":{}}');
    sent.push(j); r.writeHead(200, { 'content-type': 'text/event-stream' }); const part = (t, f) => r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: f || null }] })}\n\n`);
    part('Streaming '); if (mode === 'hold') await new Promise((d) => { go = d; }); if (mode === 'break') return setTimeout(() => r.destroy(), 30); part('done.', 'stop'); r.end('data: [DONE]\n\n');
  }); await new Promise((r) => svc.listen(0, '127.0.0.1', r));
  oll = http.createServer(async (q, r) => {
    const j = await body(q); if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'tiny:1b', digest: 'b'.repeat(64), size: 1e9 }] })); if (q.url === '/api/ps') return r.end('{"models":[]}'); if (q.url === '/api/show') return r.end('{"details":{"format":"gguf"}}');
    local.push(j); r.end(JSON.stringify({ message: { content: /You are Skeptic/.test(j.messages[0].content) ? 'Skeptic here' : /You are Dreamer/.test(j.messages[0].content) ? 'Dreamer here' : 'Ollama here' }, done: true }) + '\n');
  }); await new Promise((r) => oll.listen(0, '127.0.0.1', r));
  // writes down every connection the server itself opens to somewhere other than this computer
  fs.writeFileSync(path.join(home, 'spy.js'), `const n=require('net'),c=n.Socket.prototype.connect;n.Socket.prototype.connect=function(...a){const o=[].concat(a[0])[0]||{},h=o.host||o.hostname||(o.path?'':'localhost');if(h&&!/^(localhost|127\\.|::1)/.test(h))require('fs').appendFileSync(${JSON.stringify(path.join(home, 'net.txt'))},h+'\\n');return c.apply(this,a)};`);
  const env = { ...process.env, NODE_OPTIONS: `--require=${path.join(home, 'spy.js')}`, PATH: [path.join(__dirname, 'fixtures', 'bin'), '/usr/bin', '/bin'].join(path.delimiter), HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'd'), OLLAMA_HOST: `127.0.0.1:${oll.address().port}`, OMNI_OPENROUTER_URL: `http://127.0.0.1:${svc.address().port}/api/v1` };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { await fetch(`${base}/api/version`); break; } catch { await wait(100); } }
  browser = await chromium.launch(); page = await browser.newPage({ viewport: { width: 1360, height: 900 } }); page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => { asked.push(d.message()); d.accept(); }); await page.goto(base); await page.waitForSelector('.member .seg');
});
test.after(async () => { await browser?.close(); server?.kill(); svc?.closeAllConnections(); svc?.close(); oll?.closeAllConnections(); oll?.close(); if (home) fs.rmSync(home, { recursive: true, force: true }); });
const idle = () => page.waitForFunction(() => !busy), send = async (t) => { await page.fill('#input', t); await page.press('#input', 'Enter'); await page.waitForFunction(() => busy || document.querySelector('dialog[open]')); }, say = async (t) => { await send(t); await idle(); };
const last = () => page.evaluate(() => current().history.at(-1)), fresh = () => page.evaluate(() => { $('newChat').click(); $('rounds').value = '0'; $('rounds').dispatchEvent(new Event('change')); });

test('adding them: a free online model from the live list, tested first, and two local seats', { skip }, async () => {
  await page.evaluate(() => { $('setup').showModal(); return loadSetup(); }); await page.click('#seatOr'); await page.waitForFunction(() => $('seatModels').options.length === 1); assert.match(await page.textContent('#seatCount'), /1 of 2 models, free ones only/);
  await page.fill('#seatName', 'Zed'); await page.fill('#seatKey', KEY); await page.waitForFunction(() => $('seatModels').options.length === 1); await page.selectOption('#seatModels', 'z/free:free'); assert.match(await page.textContent('#seatPrice'), /Listed at \$0 right now/);
  await page.uncheck('#seatFree'); assert.strictEqual(await page.locator('#seatModels option').count(), 2); await page.fill('#seatFind', 'paid'); assert.strictEqual(await page.locator('#seatModels option').count(), 1); await page.fill('#seatFind', ''); await page.check('#seatFree');
  await page.click('#seatTest'); await page.waitForFunction(() => /answers/.test($('seatTestOut').textContent)); assert.ok(!/✗/.test(await page.textContent('#seatTestOut'))); await page.click('#seatSave'); await page.waitForFunction(() => !$('seatDlg').open);
  for (const n of ['Skeptic', 'Dreamer']) { await page.click('#seatOl'); await page.fill('#seatName', n); await page.selectOption('#seatLocal', 'tiny:1b'); await page.click('#seatSave'); await page.waitForFunction(() => !$('seatDlg').open); }
  await page.waitForFunction(() => /Zed[\s\S]*Skeptic[\s\S]*Dreamer/.test($('ownAis')?.textContent || '')); assert.ok(!(await page.content()).includes('SECRET')); await page.evaluate(() => $('setup').close());
  assert.strictEqual(await page.evaluate(() => JSON.stringify(localStorage).includes('SECRET')), false);
});
test('text appears while it is written; an answer that breaks off is kept as incomplete, and the others go on', { skip }, async () => {
  await fresh(); mode = 'hold'; await send('@Zed hello'); await page.waitForFunction(() => /Streaming/.test(document.body.innerText)); mode = ''; go(); await idle(); assert.strictEqual(Object.values((await last()).replies).filter(Boolean)[0], 'Streaming done.');
  await fresh(); mode = 'break'; await say('hello all'); mode = ''; const h = await last(), zed = Object.keys(h.replies).find((k) => k.startsWith('custom:')); assert.ok(!h.replies[zed]); assert.strictEqual(h.replies['ollama:dreamer'], 'Dreamer here'); assert.strictEqual(h.replies['ollama:skeptic'], 'Skeptic here'); assert.ok(h.replies.claude);
  assert.match(await page.evaluate(() => document.body.innerText), /Incomplete answer: it broke off here/);
  const md = await page.evaluate(() => omni.chatToMarkdown(current(), (id) => providers[id]?.label || id)); assert.match(md, /incomplete answer[\s\S]*Streaming/); assert.ok(!md.includes('SECRET'));
});
test('a free model that starts to cost money pauses; its message is not sent and the others answer', { skip }, async () => {
  await fresh(); const id = await page.evaluate(() => Object.keys(providers).find((k) => k.startsWith('custom:'))); mode = 'paid'; await page.evaluate((i) => post('/api/seats/models', { id: i, refresh: true }), id); const before = sent.length;
  await say('hi'); const h = await last(); if (sent.length !== before) assert.fail('something was sent'); assert.match(h.errors[id], /is paused, and nothing was sent/); assert.strictEqual(h.replies['ollama:skeptic'], 'Skeptic here'); mode = ''; await page.evaluate((i) => post('/api/seats/models', { id: i, refresh: true }), id);
});
test('🔒 This computer only: online AIs stay out, nothing leaves; going online later asks, and No sends nothing', { skip }, async () => {
  await fresh(); await page.evaluate(() => { $('localOnly').click(); }); await page.waitForFunction(() => /Stays on this computer/.test($('whereGoes').textContent)); const before = sent.length, net = out().length;
  await say('my private plan'); const h = await last(); assert.deepStrictEqual(Object.keys(h.replies).sort(), ['ollama', 'ollama:dreamer', 'ollama:skeptic']); assert.strictEqual(sent.length, before); assert.deepStrictEqual(out().slice(net), [], 'the server opened no connection to anywhere else');
  await page.evaluate(() => { $('localOnly').click(); }); await send('and now?'); await page.waitForSelector('#okDlg[open]'); assert.match(await page.textContent('#okDlg'), /off this computer/); assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'okNo', 'the safe answer is the first one');
  while (await page.evaluate(() => busy)) { if (await page.isVisible('#okNo')) await page.click('#okNo', { timeout: 300 }).catch(() => {}); await wait(50); } assert.strictEqual(sent.length, before); assert.match(JSON.stringify((await last()).errors || {}), /you have not allowed this, so nothing was sent/);
  assert.ok((await last()).replies['ollama:skeptic'], 'the local ones still answer');
});
test('project code in a chat: a new service gets it only after your OK, which names the place', { skip }, async () => {
  await fresh(); const before = sent.length; await send('look at this\n```diff\n+const secretPlan = 1\n```'); await page.waitForSelector('#okDlg[open]'); assert.match(await page.textContent('#okWhere'), /127\.0\.0\.1:\d+/); assert.match(await page.textContent('#okYes'), /Send it to/); assert.strictEqual(sent.length, before);
  await page.click('#okYes'); await idle(); assert.strictEqual(sent.length, before + 1); assert.match(JSON.stringify(sent.at(-1)), /secretPlan/); await say('and now?'); assert.strictEqual(sent.length, before + 2, 'asked once for this chat'); assert.deepStrictEqual(errors, []);
});
