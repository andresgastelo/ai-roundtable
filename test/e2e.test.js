// Browser tests of the real page against the real server. AI replies are stubbed in the browser.
// Needs Playwright (`npm i -D playwright`); skipped if it is not installed.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

let chromium;
try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = 3990 + Math.floor(Math.random() * 9);
let server, browser, page;
const calls = [];
let failNext = null;

test.before(async () => {
  if (skip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-e2e-'));
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0' };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch();
  page = await browser.newPage();
  page.on('pageerror', (e) => { throw e; });
  page.on('dialog', (d) => d.accept());
  await page.route('**/api/reply', async (route) => {
    const body = route.request().postDataJSON();
    calls.push(body);
    if (failNext === body.provider) { failNext = null; return route.fulfill({ status: 502, json: { error: 'temporary failure' } }); }
    const text = body.message.startsWith('(Combine') ? `**Final** from ${body.provider}` : `${body.provider} says <b>hi</b> **bold**`;
    route.fulfill({ json: { text } });
  });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('#chips select');
});
test.after(async () => { await browser?.close(); server?.kill(); });

const idle = () => page.waitForFunction(() => !document.querySelector('#send').disabled);
async function say(text) { calls.length = 0; await page.fill('#input', text); await page.press('#input', 'Enter'); await page.waitForTimeout(100); await idle(); }

test('Listens only: the AI stays quiet but is present', { skip }, async () => {
  await page.selectOption('#rounds', '0');
  await page.locator('.chip', { hasText: 'Antigravity' }).locator('select').selectOption('off');
  await page.locator('.chip', { hasText: 'Gemini' }).locator('select').selectOption('listen');
  await say('First question');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'chatgpt']);
  assert.ok(calls[0].present.includes('gemini'), 'gemini should be listed as present');
  assert.match(await page.locator('#log').innerText(), /listening: Gemini/);
});

test('@mention asks only that AI, even one that is listening, and it sees the earlier round', { skip }, async () => {
  await say('@gemini your view?');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['gemini']);
  assert.strictEqual(calls[0].history.length, 1);
  assert.match(JSON.stringify(calls[0].history[0].replies), /claude says/);
});

test('Off: the AI is left out entirely', { skip }, async () => {
  await page.locator('.chip', { hasText: 'ChatGPT' }).locator('select').selectOption('off');
  await say('Second');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude']);
  assert.ok(!calls[0].present.includes('chatgpt'));
  await page.locator('.chip', { hasText: 'ChatGPT' }).locator('select').selectOption('reply');
  await page.locator('.chip', { hasText: 'Gemini' }).locator('select').selectOption('reply');
});

test('replies are formatted safely', { skip }, async () => {
  await say('Third');
  const html = await page.locator('.msg.claude .body').last().innerHTML();
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /&lt;b&gt;hi&lt;\/b&gt;/);
});

test('Combine answers asks one AI to merge them', { skip }, async () => {
  calls.length = 0;
  await page.click('text=★ Combine answers');
  await page.waitForTimeout(100); await idle();
  assert.strictEqual(calls.length, 1);
  assert.match(calls[0].message, /^\(Combine step/);
  assert.match(await page.locator('.msg.combined').last().innerText(), /Final/);
});

test('a failed AI can be retried on its own', { skip }, async () => {
  failNext = 'chatgpt';
  await say('Fourth');
  assert.match(await page.locator('.msg.chatgpt').last().innerText(), /temporary failure/);
  calls.length = 0;
  await page.locator('.msg.chatgpt').last().getByText('Retry').click();
  await page.waitForTimeout(100); await idle();
  assert.deepStrictEqual(calls.map((c) => c.provider), ['chatgpt']);
  assert.match(await page.locator('.msg.chatgpt').last().innerText(), /chatgpt says/);
});

test('group instructions are sent to every AI', { skip }, async () => {
  await page.click('#settingsBtn');
  await page.fill('#instructions', 'Answer in Spanish');
  await page.click('#closeSettings');
  await say('Fifth');
  assert.ok(calls.every((c) => c.instructions === 'Answer in Spanish'));
});

test('Work mode: needs a folder, then sends it and forces taking turns', { skip }, async () => {
  await page.selectOption('#mode', 'parallel');
  await page.click('#work');                       // no folder yet: refused, Settings opens
  assert.strictEqual(await page.isChecked('#work'), false);
  await page.fill('#workdir', '/tmp');
  await page.click('#closeSettings');
  await page.click('#work');                        // confirm dialog is accepted
  assert.match(await page.locator('#workLabel').innerText(), /ON/);
  await say('Refactor it');
  assert.ok(calls.length >= 2 && calls.every((c) => c.workdir === '/tmp'));
  assert.deepStrictEqual(calls[1].sameRoundReplies, { claude: calls[1].sameRoundReplies.claude }, 'second AI waited for the first');
  assert.match(await page.locator('#log').innerText(), /work mode: may edit files in \/tmp/);
  await page.click('#work');
  await page.selectOption('#mode', 'roundrobin');
  await say('Back to chat');
  assert.ok(calls.every((c) => c.workdir === ''));
});

test('chats are saved, switchable and survive a reload', { skip }, async () => {
  await page.click('#newChat');
  await say('Another topic');
  assert.strictEqual(await page.locator('.chatitem').count(), 2);
  await page.reload(); await page.waitForSelector('.chatitem');
  assert.strictEqual(await page.locator('.chatitem').count(), 2);
  await page.locator('.chatitem .t', { hasText: 'First question' }).click();
  assert.match(await page.locator('#log').innerText(), /First question/);
  assert.strictEqual(await page.locator('.chip', { hasText: 'Gemini' }).locator('select').inputValue(), 'reply');
});
