// Browser test: "make me a 3D model of…" in the chat → price → made once → shown → graded by the AIs → a better one only if you say so.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { startComfy } = require('./fixtures/fake-comfy.js');
let chromium, comfy;
try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = 4100 + Math.floor(Math.random() * 30), base = `http://localhost:${PORT}`;
let home, server, browser, page;
const asked = [], alerts = [];
const paid = () => fs.readFileSync(path.join(home, 'calls'), 'utf8').split('\n').filter((l) => /-to-3d","create/.test(l)).length;
const shot = (n) => (process.env.SHOTS ? page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }) : null);

test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-makeui-')); fs.writeFileSync(path.join(home, 'calls'), '');
  comfy = await startComfy();
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}${path.dirname(process.execPath)}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'data'), OMNI_UPDATES: 'off', OMNI_MAKE_POLL: '300',
    MESHY_CLI: path.join(__dirname, 'fixtures', 'fake-meshy.js'), FAKE_MESHY: home, COMFYUI_URL: comfy.url };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch(); page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await page.route('**/api/reply', (r) => { const b = r.request().postDataJSON(); asked.push(b); return r.fulfill({ json: { text: /grade the (3D model|video|picture)/.test(b.message) ? `**Score:** ${b.provider === 'claude' ? 6 : 8}/10\n**Good:** the shape\n**Problems:** the legs are thin\n**Better prompt:** a sturdy llama by ${b.provider}` : 'ok' } }); });
  page.on('dialog', (d) => { alerts.push(d.message()); d.accept(); });
  await page.goto(base); await page.waitForSelector('.member .seg'); await page.selectOption('#rounds', '0');
});
test.after(async () => { await browser?.close(); server?.kill(); comfy?.close(); });
const say = async (t) => { await page.fill('#input', t); await page.press('#input', 'Enter'); };

test('typing it opens the window with the price; Cancel gives the message back; asking the AIs instead works', { skip }, async () => {
  await say('make me a 3D model of a llama for 3D printing, 12 cm tall');
  await page.waitForSelector('#mkGo:not([disabled])');
  assert.match(await page.textContent('#mkGo'), /30 credits/); assert.match(await page.textContent('#mkCost'), /you have 120/);
  assert.strictEqual(await page.inputValue('#mkPrompt'), 'a llama, 12 cm tall'); assert.strictEqual(await page.inputValue('#mkUse'), 'print'); assert.strictEqual(await page.inputValue('#mkHeight'), '120');
  await shot('make-dialog');
  await page.click('#mkCancel');
  assert.strictEqual(await page.inputValue('#input'), 'make me a 3D model of a llama for 3D printing, 12 cm tall');
  await page.press('#input', 'Enter'); await page.click('#mkAsk'); await page.waitForFunction(() => !busy && current()?.history.length === 1);
  assert.ok(asked.length && asked.every((a) => /^make me a 3D model/.test(a.message)));
  assert.strictEqual(paid(), 0);
});

test('Make it: one paid request, the card shows it, and the AIs grade the picture by themselves', { skip }, async () => {
  asked.length = 0;
  await say('make me a 3D model of a llama for 3D printing, 12 cm tall'); await page.click('#mkGo');
  await page.waitForFunction(() => !busy && current().history.at(-1).kind === 'grade' && document.querySelectorAll('.roundtools button').length);
  assert.strictEqual(paid(), 1);
  assert.match(await page.textContent('.makecard'), /Ready · 30 Meshy credits[\s\S]*12,345 triangles · 120 mm tall[\s\S]*print-120mm\.stl ← print this one/);
  assert.ok(await page.evaluate(() => document.querySelector('.makecard .pic').naturalWidth > 0), 'the picture loads');
  assert.ok(asked.length >= 2); for (const a of asked) { assert.strictEqual(a.files[0].name, 'result.jpg'); assert.match(a.message, /3D printing/); assert.deepStrictEqual(a.sameRoundReplies, {}, 'each grades on its own'); }
  assert.match(await page.textContent('#log'), /⭐ Average [67](\.\d)?\/10 · .*Claude 6/);
  if (process.env.SHOTS) { await page.waitForTimeout(700); await shot('make-graded'); await page.evaluate(() => document.querySelector('.makecard').scrollIntoView()); await page.waitForTimeout(300); await shot('make-card'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await shot('make-phone'); await page.setViewportSize({ width: 1280, height: 800 }); }
  const n = asked.length; await page.reload(); await page.waitForSelector('.makecard .pic'); await page.waitForTimeout(600);
  assert.strictEqual(asked.length, n, 'a reload does not grade it again'); assert.strictEqual(paid(), 1);
});

test('a better description opens the window again and costs nothing until you click', { skip }, async () => {
  await page.click('.roundtools button');
  await page.waitForSelector('#mkGo:not([disabled])');
  assert.match(await page.inputValue('#mkPrompt'), /^a sturdy llama by/); assert.strictEqual(await page.inputValue('#mkUse'), 'print'); assert.strictEqual(await page.inputValue('#mkHeight'), '120');
  assert.strictEqual(paid(), 1); await page.click('#mkCancel');
});

test('the next message tells the AIs what was made; files open only through their job', { skip }, async () => {
  asked.length = 0; await say('what do you think?'); await page.waitForFunction(() => !busy);
  assert.match(JSON.stringify(asked[0].history), /omniAI made this with the user's Meshy account \(30 credits\)/);
  const id = await page.evaluate(() => current().history.find((h) => h.make).make.id);
  assert.strictEqual((await fetch(`${base}/api/make/file?id=${id}&name=model.glb`)).status, 200);
  for (const n of ['../makes.json', 'meta.json', '..%2F..%2Fdata%2Fmakes.json']) assert.strictEqual((await fetch(`${base}/api/make/file?id=${id}&name=${n}`)).status, 404);
  assert.strictEqual((await fetch(`${base}/api/make/start`, { method: 'POST', body: '{}' })).status, 403, 'other websites can not start one');
});

test('too few credits, a price above your limit, or no Meshy: it says so and can not be started', { skip }, async () => {
  for (const [mode, why] of [['poor', /don’t have enough/], ['dear', /more than the 30 per model/]]) {
    fs.writeFileSync(path.join(home, 'mode'), mode); await page.click('#makeBtn'); await page.click('#mk3d'); await page.fill('#mkPrompt', 'x');
    await page.waitForFunction(() => /credits/.test($('mkCost').textContent) && /have/.test($('mkCost').textContent));
    assert.match(await page.textContent('#mkCost'), why); assert.ok(await page.isDisabled('#mkGo')); await page.click('#mkCancel');
  }
  fs.writeFileSync(path.join(home, 'mode'), '');
  await page.route('**/api/tools', (r) => r.fulfill({ json: {} })); await page.click('#makeBtn'); await page.click('#mk3d');
  await page.waitForFunction(() => /not set up yet/.test($('mkCost').textContent)); await page.click('#mkCancel'); await page.unroute('**/api/tools');
  assert.strictEqual(paid(), 1); assert.deepStrictEqual(alerts, []);
});

test('🎬 "generate a video of…": free, made on this computer, plays in the chat, and the AIs grade pictures from it', { skip }, async () => {
  asked.length = 0;
  await say('generate a video of a llama surfing, 5 seconds'); await page.waitForSelector('#mkGo:not([disabled])');
  assert.match(await page.textContent('#mkGo'), /free/); assert.strictEqual(await page.inputValue('#mkPrompt'), 'a llama surfing, 5 seconds'); assert.strictEqual(await page.inputValue('#mkSecs'), '5');
  assert.ok(!(await page.isVisible('#mkUse')) && await page.isVisible('#mkShape')); await shot('video-dialog');
  await page.click('#mkGo');
  await page.waitForFunction(() => !busy && current().history.at(-1).kind === 'grade' && current().history.at(-1).notes?.length);
  assert.strictEqual(comfy.state.prompts.length, 1); assert.strictEqual(paid(), 1, 'no credits');
  assert.ok(asked.length); for (const a of asked) { assert.deepStrictEqual(a.files.map((f) => f.name), ['1-start.jpg', '2-middle.jpg', '3-end.jpg']); assert.strictEqual(new Set(a.files.map((f) => f.data)).size, 3, 'three different moments'); }
  const card = page.locator('.makecard').last(); assert.match(await card.textContent(), /Ready · Wan 2\.2 5B \(free[\s\S]*result\.webm/);
  await page.waitForFunction(() => [...document.querySelectorAll('.makecard video')].at(-1)?.videoWidth === 160); if (process.env.SHOTS) await page.waitForTimeout(900); await shot('video-card');
  const url = await card.locator('video').getAttribute('src'), part = await fetch(base + url, { headers: { range: 'bytes=10-19' } });
  assert.strictEqual(part.status, 206); assert.strictEqual((await part.arrayBuffer()).byteLength, 10); assert.strictEqual((await fetch(base + url, { headers: { range: 'bytes=99999999-' } })).status, 416);
});

test('🎬 without ComfyUI or its files: it explains the free setup, and Make it stays off', { skip }, async () => {
  comfy.state.models = false; await say('generate a video of rain'); await page.waitForFunction(() => /files are missing/.test($('mkCost').textContent)); assert.ok(await page.isDisabled('#mkGo'));
  await page.click('#mk3d'); await page.waitForSelector('#mkGo:not([disabled])'); assert.match(await page.textContent('#mkGo'), /30 credits/); await page.click('#mkCancel');
  await page.route('**/api/make/video', (r) => r.fulfill({ json: { running: false, recipes: [] } })); await page.press('#input', 'Enter');
  await page.waitForFunction(() => /ComfyUI is not open/.test($('mkCost').textContent)); await shot('video-setup'); assert.ok(await page.isDisabled('#mkGo')); await page.click('#mkCancel'); await page.fill('#input', '');
  assert.deepStrictEqual(alerts, []);
});

test('🖼 "draw a logo…": your ChatGPT account makes it, the AIs grade it, one click makes it 3D or a video', { skip }, async () => {
  asked.length = 0; comfy.state.models = true; await page.unroute('**/api/make/video'); const before = paid();
  await say('draw a logo for a coffee shop called Alpaca'); await page.waitForSelector('#mkGo:not([disabled])');
  assert.strictEqual(await page.inputValue('#mkRecipe'), 'ai:chatgpt'); assert.strictEqual(await page.inputValue('#mkShape'), 'square'); assert.ok(!(await page.isVisible('#mkSecs')) && !(await page.isVisible('#mkWeb')));
  assert.ok((await page.locator('#mkRecipe option').allTextContents()).some((t) => /Z-Image/.test(t))); await shot('picture-dialog'); await page.click('#mkGo');
  await page.waitForFunction(() => { const h = current().history; return !busy && h.at(-2)?.make?.kind === 'picture' && h.at(-1).kind === 'grade' && h.at(-1).notes?.length; });
  const card = page.locator('.makecard').last(); assert.match(await card.textContent(), /Ready · ChatGPT[\s\S]*result\.png/); assert.ok(asked.length && asked.every((a) => a.files[0].name === 'result.jpg' && /grade the picture/.test(a.message)));
  assert.match(fs.readFileSync(path.join(home, 'codex.args'), 'utf8'), /-s read-only/); assert.match(fs.readFileSync(path.join(home, 'codex.prompt'), 'utf8'), /coffee shop called Alpaca/); if (process.env.SHOTS) await page.waitForTimeout(700); await shot('picture-card');
  await card.getByText('🧊 Make it 3D').click(); await page.waitForSelector('#mkGo:not([disabled])'); assert.match(await page.textContent('#mkGo'), /30 credits/); assert.match(await page.textContent('#makeDlg'), /my-picture\.jpg/); await page.click('#mkCancel');
  await card.getByText('🎬 Bring it to life').click(); await page.waitForSelector('#mkGo:not([disabled])'); assert.strictEqual(await page.inputValue('#mkRecipe'), 'wan22-5b'); assert.strictEqual(await page.inputValue('#mkShape'), 'wide'); await page.click('#mkCancel');
  assert.strictEqual(paid(), before); assert.deepStrictEqual(alerts, []);
});

test('🖼 a plan without pictures says why; Stop ends the AI’s work; a second ChatGPT account uses its own sign-in', { skip }, async () => {
  const api = async (p, b) => (await fetch(`${base}/api/${p}`, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', origin: base, 'x-omniai': '1' }, body: b && JSON.stringify(b) })).json();
  const go = (recipe) => page.evaluate((r) => post('/api/make/start', { kind: 'picture', prompt: 'a cat', recipe: r, size: 'square', chatId: current().id, files: [] }), recipe);
  const end = async (id) => { for (let i = 0; i < 100; i++) { const j = await api(`make?id=${id}`); if (j.status !== 'making') return j; await new Promise((r) => setTimeout(r, 100)); } throw new Error('never ended'); };
  fs.writeFileSync(path.join(home, 'draw'), 'no'); assert.match((await end((await go('ai:chatgpt')).id)).error, /Plus or higher[\s\S]*do not have that tool/);
  fs.writeFileSync(path.join(home, 'draw'), 'slow'); const s = await go('ai:chatgpt'); await new Promise((r) => setTimeout(r, 400)); await page.evaluate((id) => post('/api/make/stop', { id }), s.id);
  await new Promise((r) => setTimeout(r, 500)); assert.strictEqual((await api(`make?id=${s.id}`)).error, 'Stopped by you.');
  fs.writeFileSync(path.join(home, 'draw'), ''); const a = await page.evaluate(() => post('/api/accounts/add', { provider: 'chatgpt', name: 'Brother' }).catch((e) => e.message));
  const r = await end((await go('ai:chatgpt:brother')).id); assert.strictEqual(r.status, 'done', JSON.stringify([r.error, a])); assert.match(r.by, /Brother/);
  assert.ok(fs.readdirSync(path.join(home, 'data', 'accounts', 'chatgpt-brother', 'generated_images')).some((d) => /^0199/.test(d)));
  assert.match(await page.evaluate(() => post('/api/make/start', { kind: 'picture', prompt: 'x', recipe: 'ai:claude', chatId: current().id }).catch((e) => e.message)), /Connect ChatGPT/);
});
