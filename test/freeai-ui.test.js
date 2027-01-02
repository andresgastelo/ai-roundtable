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
// --- v0.8.46: what the outside tester found ---
const answer = async (yes) => { await page.waitForSelector('#okDlg[open]'); await page.click(yes ? '#okYes' : '#okNo'); };
test('"Take back" really takes an OK back; @name asks again after a No', { skip }, async () => {
  await fresh(); await say('@ollama a private idea'); await send('@Zed what do you think?'); await answer(true); await idle(); assert.ok(Object.values((await last()).replies)[0]);
  await say('@zed and more?'); assert.ok(Object.values((await last()).replies)[0], 'allowed: not asked again');
  await page.evaluate(() => { $('setup').showModal(); return loadSetup(); }); const n = asked.length; await page.click('#okBack'); for (let i = 0; i < 100 && asked.length === n; i++) await wait(50); assert.ok(!(await page.$('#okBack'))); assert.match(asked.at(-1), /asks you again/); assert.ok(asked.length > n); await page.evaluate(() => $('setup').close());
  const before = sent.length; await send('@Zed still there?'); await answer(false); await idle(); assert.match(JSON.stringify((await last()).errors), /to decide again/); assert.strictEqual(sent.length, before);
  await send('@Zed please'); await answer(true); await idle(); assert.strictEqual(sent.length, before + 1);
});
test('@ shows your AIs; Enter picks one, a second Enter sends', { skip }, async () => {
  await fresh(); await page.click('#input'); await page.keyboard.type('@dre'); await page.waitForSelector('#atMenu'); assert.match(await page.textContent('#atMenu'), /@dreamer · Dreamer/); await page.keyboard.press('Enter'); assert.strictEqual(await page.inputValue('#input'), '@dreamer '); assert.ok(!(await page.$('#atMenu')));
  await page.keyboard.type('hi'); await page.keyboard.press('Enter'); await page.waitForFunction(() => current()?.history.length); await idle(); assert.deepStrictEqual(Object.keys((await last()).replies), ['ollama:dreamer']);
});
test('■ Stop: the answer says you stopped it, without "Error", and keeps what had arrived as incomplete', { skip }, async () => {
  await fresh(); mode = 'hold'; await send('@Zed tell me'); await page.waitForFunction(() => /Streaming/.test(document.body.innerText)); await page.click('#stop'); await idle(); mode = ''; go?.(); const t = await page.locator('.msg.stopped .body').innerText(); assert.match(t, /You stopped this answer[\s\S]*Incomplete: this is how far it got[\s\S]*Streaming/); assert.ok(!/Error/.test(t));
});
test('one missed answer from omniAI shows no alarm; only several in a row do', { skip }, async () => {
  const r = await page.evaluate(async () => { const real = window.fetch, late = window.setTimeout, out = []; window.fetch = (u, o) => String(u).includes('/api/version') ? Promise.reject(new TypeError('x')) : real(u, o); window.setTimeout = () => 0; missed = 0; try { for (let i = 0; i < 3; i++) { await lookAlive(); out.push($('stale').classList.contains('show')); } window.fetch = real; await lookAlive(); out.push($('stale').classList.contains('show')); } finally { window.fetch = real; window.setTimeout = late; } return out; });
  assert.deepStrictEqual(r, [false, false, true, false]);
});
const team = (answers) => page.evaluate(async (answers) => { // the whole team build, with stand-in answers: { planner: text or null }
  const seen = [], real = sendTurn; stopRequested = false; $('newChat').click();
  window.sendTurn = async (u, b) => { const k = (b.message.match(/^TEAM PROJECT · (\w+)/) || [])[1], t = answers[`${k}:${b.provider}`] ?? answers[k]; seen.push(`${k}:${b.provider}`); return t ? new Response(JSON.stringify({ text: t })) : new Response(JSON.stringify({ error: '⏸ not allowed', paused: true }), { status: 424 }); };
  try { await runTurn(() => runTeam({ goal: 'snake', lead: teamBuilders()[0], access: 'edit', reviews: 0, existing: '', name: 'snake-' + Date.now() })); } finally { window.sendTurn = real; }
  return { seen, team: teamBuilders(), notes: current().history.flatMap((r) => r.notes || []), run: (await (await fetch('/api/runs')).json()).runs[0] };
}, answers);
test('🚀 a lead that sits out hands over; with no plan at all nothing is built and it says so', { skip }, async () => {
  const plan = '```json\n{"tasks":[{"who":"claude","task":"Make it"}]}\n```', first = (await page.evaluate(() => teamBuilders()))[0];
  const a = await team({ PLANNING: plan, [`PLANNING:${first}`]: '', BUILD: 'done', WRAP: 'bye' }); assert.deepStrictEqual(a.seen.slice(0, 2), [`PLANNING:${a.team[0]}`, `PLANNING:${a.team[1]}`]); assert.ok(a.seen.includes('BUILD:claude')); assert.strictEqual(a.run.state, 'done');
  const b = await team({}); assert.deepStrictEqual([...new Set(b.seen.map((x) => x.split(':')[0]))], ['PLANNING'], 'nothing after the plan'); assert.match(b.notes.join(), /None of your AIs could make a plan, so nothing was built/); assert.strictEqual(b.run.state, 'failed');
});
test('🧾 after a restart omniAI says what stopped in the middle, and shows the details; hidden stays hidden', { skip }, async () => {
  await page.evaluate(() => post('/api/run', { id: 'run-left-1', kind: 'team', chatId: current().id, title: 'My game', phase: 'Review', who: 'Gemini' })); await page.evaluate(() => { workNow = null; window.keep = Date.now; }); 
  const f = path.join(home, 'd', 'runs.json'), l = JSON.parse(fs.readFileSync(f, 'utf8')); l[0].at -= 200000; fs.writeFileSync(f, JSON.stringify(l)); await page.reload(); await page.waitForSelector('#runBanner.show'); assert.match(await page.textContent('#runSay'), /“My game” stopped in the middle, at: Review \(Gemini\)/);
  await page.click('#runMore'); await page.waitForSelector('#runDlg[open]'); assert.match(await page.textContent('#runText'), /My game[\s\S]*State: interrupted[\s\S]*Where: Review/); await page.click('#runClose'); await page.click('#runGo'); assert.match(await page.inputValue('#input'), /TEAM\.md/); await page.fill('#input', '');
  await page.reload(); await page.waitForSelector('.member .seg'); await wait(2200); assert.ok(!(await page.isVisible('#runBanner')));
});
test('long work shows signs of life: amber after a minute of silence, red after five', { skip }, async () => {
  const r = await page.evaluate(async () => { const w = startWork('go', 'x'), at = (s) => { w.heard = Date.now() - s * 1000; return new Promise((ok) => setTimeout(() => ok([$('autoLive').className, $('autoLive').textContent]), 1100)); }; const out = [await at(3), await at(70), await at(400)]; await w.end('done'); return [...out, $('autoLive').textContent]; });
  assert.match(r[0][1], /last sign of life/); assert.strictEqual(r[0][0], 'lastsign'); assert.match(r[1].join(), /slow,Quiet for/); assert.match(r[2].join(), /old,⚠ Nothing heard for 7 min/); assert.strictEqual(r[3], ''); assert.deepStrictEqual(errors, []);
});
