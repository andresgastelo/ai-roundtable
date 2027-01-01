// The real page in Spanish and Chinese: every window, the questions, and what the AIs are told.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

let chromium;
try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')();
let server, browser;
test.before(async () => {
  if (skip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-lang-'));
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'd'), OMNI_LOG_FILE: path.join(home, 'omniAI.log'), OMNI_PROJECTS_DIR: path.join(home, 'p') };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.kill(); });

// English sentences still on the screen (AI answers, code and what people typed don't count).
const english = (page) => page.evaluate(() => {
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode, el = n.parentElement;
    if (!el.offsetParent || el.closest('[data-raw],script,style,code,pre,textarea')) continue;
    if (/(?<!\p{L})(?:the|your|you|with|and|this|is|are|not|open|click|sign|when)(?!\p{L})/iu.test(n.data) && /[a-z]+ [a-z]+ [a-z]+/i.test(n.data)) out.push(n.data.trim());
  }
  return out;
});

for (const [code, locale, send, title, rule] of [['es', 'es-PE', 'Hola a todos', /Configuración/, /español|Spanish/], ['zh', 'zh-CN', '大家好', /设置/, /中文|Chinese/]]) {
  test(`${code}: a new user gets their language in every window; AI answers stay as written and AIs are told the language`, { skip }, async () => {
    const page = await (await browser.newContext({ locale, viewport: { width: 1366, height: 800 } })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const calls = []; const SAID = 'Start a new chat and press Stop when you are ready.'; // texts omniAI itself has too
    await page.route('**/api/reply', (r) => { calls.push(r.request().postDataJSON()); return r.fulfill({ json: { text: SAID } }); });
    await page.goto(`http://localhost:${PORT}/`); await page.waitForSelector('.member .seg'); await page.waitForTimeout(300);
    assert.strictEqual(await page.evaluate(() => document.documentElement.lang.slice(0, 2)), code);
    assert.deepStrictEqual(await english(page), []);
    for (const open of ['#connect', '#settingsBtn', '#projectsBtn', '#improve', '#opBtn', '#teamBtn']) {
      await page.evaluate((s) => document.querySelector(s).click(), open);
      await page.waitForSelector('dialog[open]'); await page.waitForTimeout(open === '#connect' ? 1200 : 300);
      if (open === '#settingsBtn') assert.match(await page.locator('dialog[open]').innerText(), title);
      assert.deepStrictEqual(await english(page), [], open);
      await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
    }
    await page.fill('#input', send); await page.press('#input', 'Enter');
    await page.waitForFunction(() => !document.querySelector('#send').disabled && document.querySelectorAll('#log .body').length > 1);
    assert.ok((await page.locator('#log').innerText()).includes(SAID), 'an AI answer is never changed');
    assert.ok(calls.length && calls.every((c) => rule.test(c.instructions)), 'the AIs know the language');
    await page.selectOption('#lang', 'en'); await page.waitForTimeout(300); await page.waitForSelector('.member .seg');
    assert.match(await page.locator('body').innerText(), /New chat/); assert.deepStrictEqual(errors, []);
    await page.context().close();
  });
}
