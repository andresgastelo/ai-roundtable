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
const PORT = require('./fixtures/port.js')();
let server, browser, page;
const calls = [];
let failNext = null;
let reviews = 0;
let passDiscuss = false; // discussion replies say PASS
let signInFail = null; // that AI answers "not signed in"
let limitNext = null; // { provider, ms }: that AI answers "usage limit" once

test.before(async () => {
  if (skip) return;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-e2e-'));
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_PROJECTS_DIR: path.join(home, 'projects'), OMNI_DATA_DIR: path.join(home, 'omni-data') };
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
    if (limitNext && limitNext.provider === body.provider) {
      const ms = limitNext.ms; limitNext = null;
      return route.fulfill({ status: 429, json: { error: 'You hit your usage limit.', limit: true, retryAt: Date.now() + ms } });
    }
    if (failNext === body.provider) { failNext = null; return route.fulfill({ status: 502, json: { error: 'temporary failure' } }); }
    if (signInFail === body.provider) return route.fulfill({ status: 502, json: { error: 'muse-code is not signed in. Open 🔌 Connect AIs and click Sign in.' } });
    if (passDiscuss && body.message.startsWith('(No new message')) return route.fulfill({ json: { text: 'PASS' } });
    let text = body.message.startsWith('(Combine') ? `**Final** from ${body.provider}` : `${body.provider} says <b>hi</b> **bold**`;
    if (body.message.startsWith('TEAM PROJECT · PLANNING')) text = 'Plan in TEAM.md.\n```json\n{"tasks":[{"who":"claude","task":"Game loop"},{"who":"gemini","task":"Graphics"}]}\n```';
    if (body.message.startsWith('TEAM PROJECT · REVIEW')) text = reviews++ === 0 ? '1. The score never resets' : 'LGTM';
    route.fulfill({ json: { text } });
  });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('.member .seg');
  // The default speaking order is tested on its own below; the older tests were written for this order.
  defaultOrder = await page.evaluate(() => [...document.querySelectorAll('.member')].map((m) => m.dataset.id));
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('omniai-settings') || '{}'); s.mode = 'roundrobin'; s.order = ['claude', 'chatgpt', 'gemini', 'antigravity', 'muse', 'ollama']; localStorage.setItem('omniai-settings', JSON.stringify(s)); });
  await page.reload();
  await page.waitForSelector('.member .seg');
});
let defaultOrder;
test.after(async () => { await browser?.close(); server?.kill(); });

const role = (id, r) => page.click(`.member[data-id=${id}] button[data-role=${r}]`);
const idle = () => page.waitForFunction(() => !document.querySelector('#send').disabled);
async function say(text) { calls.length = 0; await page.fill('#input', text); await page.press('#input', 'Enter'); await page.waitForTimeout(100); await idle(); }

test('Listens only: the AI stays quiet but is present', { skip }, async () => {
  await page.selectOption('#rounds', '0');
  await role('antigravity', 'off');
  await role('gemini', 'listen');
  await say('First question');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'chatgpt']);
  assert.ok(calls[0].present.includes('gemini'), 'gemini should be listed as present');
  assert.match(await page.locator('#log').innerText(), /listening: Gemini/i);
});

test('@mention asks only that AI, even one that is listening, and it sees the earlier round', { skip }, async () => {
  await say('@gemini your view?');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['gemini']);
  assert.strictEqual(calls[0].history.length, 1);
  assert.match(JSON.stringify(calls[0].history[0].replies), /claude says/);
});

test('Off: the AI is left out entirely', { skip }, async () => {
  await role('chatgpt', 'off');
  await say('Second');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude']);
  assert.ok(!calls[0].present.includes('chatgpt'));
  await role('chatgpt', 'reply');
  await role('gemini', 'reply');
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

test('a failed AI waits for you: Retry runs it again, Continue goes on without it', { skip }, async () => {
  // Retry: the round waits at ChatGPT, runs it again, then goes on in order.
  failNext = 'chatgpt';
  calls.length = 0;
  await page.fill('#input', 'Fourth'); await page.press('#input', 'Enter');
  const bub = page.locator('.msg.chatgpt').last();
  await bub.getByText('↻ Retry').waitFor();
  assert.match(await bub.innerText(), /temporary failure/);
  assert.match(await bub.innerText(), /Continue with/);
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'chatgpt']);
  await bub.getByText('↻ Retry').click();
  await idle();
  assert.deepStrictEqual(calls.map((c) => c.provider).slice(0, 3), ['claude', 'chatgpt', 'chatgpt']);
  assert.match(await page.locator('.msg.chatgpt').last().innerText(), /chatgpt says/);
  // Continue: the round goes on without it, and Retry stays on the failed answer for later.
  failNext = 'claude';
  calls.length = 0;
  await page.fill('#input', 'Fifth'); await page.press('#input', 'Enter');
  const c = page.locator('.msg.claude').last();
  await c.getByText('→ Continue with ChatGPT').click();
  await idle();
  assert.deepStrictEqual(calls.map((x) => x.provider).slice(0, 2), ['claude', 'chatgpt']);
  assert.strictEqual(calls.filter((x) => x.provider === 'claude').length, 1, 'Claude is not run again by itself');
  assert.match(await c.innerText(), /temporary failure/);
  calls.length = 0;
  await c.getByText('↻ Retry').click();
  await page.waitForTimeout(100); await idle();
  assert.deepStrictEqual(calls.map((x) => x.provider), ['claude']);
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
  assert.match(await page.locator('#log').innerText(), /work mode: may edit files in \/tmp/i);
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
  assert.strictEqual(await page.locator('.member[data-id=gemini] button[data-role=reply]').getAttribute('aria-checked'), 'true');
});

test('🚀 Team project: plan, build by assigned AIs, review, fix, wrap-up, in one shared folder', { skip }, async () => {
  await page.click('#newChat');
  await page.fill('#input', 'Make a llama dodging game');
  calls.length = 0;
  await page.click('#teamBtn');
  assert.strictEqual(await page.inputValue('#teamName'), 'make-a-llama-dodging-game');
  const goal = await page.inputValue('#teamGoal'); await page.fill('#teamName', 'my-own-name'); await page.fill('#teamGoal', goal + ' please'); assert.strictEqual(await page.inputValue('#teamName'), 'my-own-name', 'a name you typed stays (v0.8.38)');
  await page.fill('#teamName', ''); await page.fill('#teamGoal', goal); assert.strictEqual(await page.inputValue('#teamName'), 'make-a-llama-dodging-game');
  await page.selectOption('#teamLead', 'claude');
  await page.selectOption('#teamReviews', '2');
  await page.click('#teamStart');
  await page.waitForSelector('.projcard', { timeout: 20000 });
  const steps = calls.map((c) => `${c.provider}:${c.message.split('.')[0].replace('TEAM PROJECT · ', '')}`);
  assert.deepStrictEqual(steps, [
    'claude:PLANNING', 'claude:BUILD STEP 1 of 2', 'gemini:BUILD STEP 2 of 2',
    'chatgpt:REVIEW', 'claude:FIX', 'chatgpt:REVIEW', 'claude:WRAP-UP',
  ]);
  const dir = calls[0].workdir;
  assert.match(dir, /projects[\\/]make-a-llama-dodging-game$/);
  assert.ok(calls.every((c) => c.workdir === dir && c.access === 'run'), 'every step works in the same folder with run access');
  assert.ok(fs.existsSync(path.join(dir, 'TEAM.md')));
  assert.ok(calls[2].history.some((r) => r.replies.claude), 'later builders see earlier steps');
  const log = await page.locator('#log').innerText();
  assert.match(log, /Team project: Make a llama dodging game/);
  assert.match(log, /Build 2\/2 · Gemini: Graphics/);
  assert.match(log, /Team project ready/);
  assert.match(await page.locator('#workLabel').innerText(), /ON/, 'follow-up messages keep working on the project');
});

test('model picker: choose a model and thinking level per AI; it is sent and shown', { skip }, async () => {
  await page.locator('.member[data-id=claude] .modelbtn').click();
  await page.waitForSelector('#modelDlg[open]');
  await page.selectOption('#modelSel', 'opus');
  await page.selectOption('#effortSel', 'high');
  await page.click('#modelSave');
  assert.match(await page.locator('.member[data-id=claude] .modelbtn').innerText(), /^Opus 5\.6 · high$/);
  await page.locator('.member[data-id=chatgpt] .modelbtn').click();
  await page.selectOption('#modelSel', '__other');
  await page.fill('#modelCustom', 'gpt-6.3-astra');
  await page.click('#modelSave');
  await page.click('#work'); // turn Work mode off again for a plain chat
  await say('@claude @chatgpt which model are you?');
  const c = calls.find((x) => x.provider === 'claude'), g = calls.find((x) => x.provider === 'chatgpt');
  assert.deepStrictEqual([c.model, c.effort, g.model], ['opus', 'high', 'gpt-6.3-astra']);
  assert.match(await page.locator('.msg.claude .meta').last().innerText(), /Opus 5\.6 · high/);
});

test('✍ Prompt: saved for the chat, put before every typed message; the chat shows it folded; Off stops it', { skip }, async () => {
  await page.click('#ppBtn');
  await page.waitForSelector('#ppDlg[open]');
  assert.strictEqual(await page.isVisible('#ppProjRow'), false, 'not a task chat: no project option');
  await page.fill('#ppText', 'Answer in one word.');
  await page.click('#ppSave');
  assert.match(await page.locator('#ppBtn').innerText(), /Prompt ✓/);
  await say('@claude what colour is the sky?');
  const c = calls.find((x) => x.provider === 'claude');
  assert.strictEqual(c.message, '[Project prompt]\nAnswer in one word.\n[/Project prompt]\n\n@claude what colour is the sky?');
  const bubble = page.locator('.msg.user').last();
  assert.strictEqual(await bubble.locator('.body').innerText(), '@claude what colour is the sky?');
  assert.match(await bubble.locator('details.pp summary').innerText(), /with your prompt/);
  await page.click('#ppBtn'); await page.uncheck('#ppOn'); await page.click('#ppSave');
  assert.doesNotMatch(await page.locator('#ppBtn').innerText(), /✓/);
  await say('@claude and now?');
  assert.strictEqual(calls.find((x) => x.provider === 'claude').message, '@claude and now?');
});

test('📝 Make a brief: one AI turns the discussion into an implementation brief you can pin', { skip }, async () => {
  await page.click('#ppBtn'); await page.fill('#ppText', ''); await page.click('#ppSave');
  await say('@claude @chatgpt how should we build the login?');
  calls.length = 0;
  await page.locator('.roundtools button', { hasText: '📝 Make a brief' }).last().click();
  await page.waitForTimeout(100); await idle();
  assert.strictEqual(calls.length, 1, 'one AI writes the brief');
  assert.match(calls[0].message, /^\(Implementation brief, requested by the user:.*\*\*Goal\*\*.*\*\*Still open\*\*.*\*\*Done when\*\*/s);
  assert.match(await page.locator('#log').innerText(), /📝 Implementation brief from the discussion/);
  await page.locator('.roundtools button', { hasText: '📌 Pin as the chat brief' }).click();
  assert.match(await page.locator('#briefBtn').innerText(), /Brief ✓/);
  assert.ok((await page.evaluate(() => current().brief)).length > 0);
  // Also findable from 📌 Brief, and under a one-AI answer once two AIs have spoken in the chat.
  await say('@claude and the password reset?');
  assert.ok(await page.locator('.roundtools button[aria-label="Make a brief from the discussion"]').last().isVisible());
  assert.strictEqual(await page.locator('.roundtools button', { hasText: '★ Combine answers' }).count(), 0, 'Combine needs two answers in the round');
  await page.click('#briefBtn'); await page.waitForSelector('#briefDlg[open]');
  assert.ok(await page.isVisible('#briefMake'));
  await page.click('#briefCancel');
});

test('more accounts: add "Claude (Brother)", it joins the team and answers @brother', { skip }, async () => {
  await page.click('#connect');
  await page.waitForSelector('#acctAdd');
  await page.selectOption('#acctAi', 'claude');
  await page.fill('#acctName', 'Brother');
  await page.click('#acctAdd');
  await page.waitForSelector('.card.account');
  assert.match(await page.locator('.card.account').innerText(), /Claude \(Brother\)[\s\S]*Needs sign-in/);
  assert.match(await page.locator('.card.account .msgline').innerText(), /sign in with Brother’s account/);
  await page.click('#closeSetup');
  const member = page.locator('.member[data-id="claude:brother"]');
  await member.waitFor();
  assert.match(await member.innerText(), /Claude \(Brother\)/);
  await say('@brother hello');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude:brother']);
  assert.ok(calls[0].present.includes('claude:brother'));
  assert.match(await page.locator('#log').innerText(), /Claude \(Brother\)/);
  // Remove it again
  await page.click('#connect');
  await page.waitForSelector('.card.account');
  await page.locator('.card.account button', { hasText: 'Remove' }).click();
  await page.waitForFunction(() => !document.querySelector('.card.account'));
  await page.click('#closeSetup');
  await page.waitForFunction(() => !document.querySelector('.member[data-id="claude:brother"]'));
});

test('usage limit: pauses, shows when it resumes, continues by itself, and tells every AI', { skip }, async () => {
  limitNext = { provider: 'claude', ms: 2500 };
  calls.length = 0;
  await page.fill('#input', '@claude keep working');
  await page.press('#input', 'Enter');
  await page.waitForSelector('#limitBanner.show');
  assert.match(await page.locator('#limitText').innerText(), /Claude hit its usage limit.*continue by itself at/);
  assert.match(await page.locator('.msg.paused').innerText(), /Get more usage/);
  await idle();
  assert.ok(!(await page.locator('#limitBanner.show').count()), 'banner goes away');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'claude'], 'tried again by itself');
  assert.match(await page.locator('.msg.claude .body').last().innerText(), /claude says/);
  await say('and now?');
  const last = calls.find((c) => c.provider === 'gemini').history.at(-1);
  assert.match(last.notes[0], /Claude hit its usage limit at .* resumed at/);
});

test('usage limit: "hand its part to another AI" lets a free AI take over at once', { skip }, async () => {
  await page.click('#settingsBtn');
  await page.selectOption('#onLimit', 'handoff');
  await page.click('#closeSettings');
  limitNext = { provider: 'claude', ms: 60 * 60000 };
  await say('@claude write the intro');
  assert.strictEqual(calls[0].provider, 'claude');
  assert.notStrictEqual(calls[1].provider, 'claude');
  assert.match(await page.locator('#log').innerText(), /Claude hit its usage limit\. .* takes over/);
  await page.click('#settingsBtn');
  await page.selectOption('#onLimit', 'wait');
  await page.click('#closeSettings');
});

test('🔍 Reviews: a reviewer gives feedback after the others, without file access', { skip }, async () => {
  await role('claude', 'reply'); await role('chatgpt', 'review'); await role('gemini', 'off'); await role('antigravity', 'off');
  await page.selectOption('#rounds', '0');
  await say('Write a tagline for my app');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'chatgpt']);
  assert.match(calls[1].message, /^\(Review step, requested by the user: you are a reviewer this turn\. Give feedback on the latest work by Claude/);
  assert.strictEqual(calls[1].workdir, '', 'reviewers never edit files');
  assert.match(await page.locator('#log').innerText(), /Reviewers give feedback/);
  await role('chatgpt', 'reply'); await role('gemini', 'reply');
});

test('⬆ Update now: downloads, waits for the restart and reloads', { skip }, async () => {
  let installed = false;
  await page.route('**/api/update', (r) => r.fulfill({ json: { available: true, latest: '9.9.9', url: 'https://example.com', canInstall: true, packaged: true } }));
  await page.route('**/api/update/install', (r) => { installed = true; r.fulfill({ json: { installed: '9.9.9', restarting: true } }); });
  await page.route('**/api/version', (r) => r.fulfill({ json: { version: installed ? '9.9.9' : '0.4.0' } }));
  await page.click('#ver');
  await page.waitForSelector('#updNow');
  assert.match(await page.locator('#update').innerText(), /omniAI v9\.9\.9 is ready/);
  const reload = page.waitForEvent('load');
  await page.click('#updNow');
  await reload;
  assert.ok(installed);
  await page.unroute('**/api/update'); await page.unroute('**/api/update/install'); await page.unroute('**/api/version');
  await page.waitForSelector('.member .seg');
});

test('🔁 Keep improving: cycles of pick → build → feedback → fix, by themselves', { skip }, async () => {
  // Work mode is on from the team-project test; ChatGPT reviews.
  await role('chatgpt', 'review'); await role('gemini', 'off'); await role('antigravity', 'reply');
  if (!(await page.isChecked('#work'))) await page.click('#work');
  await page.evaluate(() => { window.prompt = () => '2'; });
  calls.length = 0;
  await page.click('#loopBtn');
  await page.waitForTimeout(200); await idle();
  const steps = calls.map((c) => `${c.provider}:${c.message.split('·')[1]?.trim().split('.')[0] || 'pick'}`);
  assert.deepStrictEqual(steps, ['claude:pick', 'claude:BUILD', 'chatgpt:FEEDBACK', 'claude:FIX', 'antigravity:pick', 'antigravity:BUILD', 'chatgpt:FEEDBACK', 'antigravity:FIX']);
  assert.ok(calls.filter((c) => /FEEDBACK/.test(c.message)).every((c) => c.workdir === ''), 'reviewers only give feedback');
  assert.match(await page.locator('#log').innerText(), /2 improvement cycles done/);
  await role('chatgpt', 'reply'); await role('gemini', 'reply');
});

test('Connect screen: signed-in AIs say Connected (not "Installed"), Ollama offers free models', { skip }, async () => {
  await page.click('#connect');
  await page.waitForSelector('#cards .card .badge');
  const badge = (name) => page.locator('#cards > .card', { hasText: name }).first().locator('.badge:not(.capbadge)').innerText();
  assert.strictEqual(await badge('Claude'), '✓ Connected');
  assert.strictEqual(await badge('ChatGPT'), 'Needs sign-in');
  assert.match(await page.locator('#cards').innerText(), /Ollama[\s\S]*Free: runs AI models on this computer/);
  await page.click('#closeSetup');
});

test('📎 attach a picture and a text file: they go to the AIs, and the chat shows them', { skip }, async () => {
  await page.setInputFiles('#fileInput', [
    { name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex') },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello notes') },
  ]);
  await page.waitForFunction(() => document.querySelectorAll('#attachments .chip').length === 2);
  await say('');
  assert.ok(calls.length >= 1);
  assert.deepStrictEqual(calls[0].files.map((f) => f.name), ['shot.png', 'notes.txt']);
  assert.match(calls[0].message, /attached/);
  assert.strictEqual(await page.locator('#attachments .chip').count(), 0);
  assert.match(await page.locator('.msg.user').last().innerText(), /notes\.txt/);
});

test('usage on hover: hovering an AI shows its replies today and limits', { skip }, async () => {
  await page.hover('.member[data-id=claude] .nm');
  await page.waitForFunction(() => /Today:/.test(document.querySelector('#usageTip').textContent));
  assert.match(await page.locator('#usageTip').innerText(), /Claude[\s\S]*Today: \d+/);
  await page.mouse.move(0, 0);
});

test('speaking order: ChatGPT → Gemini → Antigravity by default; drag to reorder per chat; each round keeps its order; last one sums up', { skip }, async () => {
  assert.deepStrictEqual(defaultOrder.slice(0, 3), ['chatgpt', 'gemini', 'antigravity']);
  await page.click('#newChat');
  await page.selectOption('#rounds', '1');
  for (const id of ['claude', 'chatgpt', 'gemini']) await role(id, 'reply');
  await role('antigravity', 'off');
  // Drag Gemini in front of Claude.
  await page.dragAndDrop('.member[data-id=gemini]', '.member[data-id=claude]', { targetPosition: { x: 5, y: 10 } });
  let ids = await page.evaluate(() => [...document.querySelectorAll('.member')].map((m) => m.dataset.id));
  assert.deepStrictEqual(ids.slice(0, 3), ['gemini', 'claude', 'chatgpt']);
  assert.strictEqual(await page.locator('.member[data-id=gemini] .pos').innerText(), '1');
  // Keyboard: Alt+Right moves Gemini one place later.
  await page.focus('.member[data-id=gemini]');
  await page.keyboard.press('Alt+ArrowRight');
  ids = await page.evaluate(() => [...document.querySelectorAll('.member')].map((m) => m.dataset.id));
  assert.deepStrictEqual(ids.slice(0, 3), ['claude', 'gemini', 'chatgpt']);
  await page.check('#consolidate');
  await say('Order test');
  assert.deepStrictEqual(calls.map((c) => c.provider), ['claude', 'gemini', 'chatgpt', 'claude', 'gemini', 'chatgpt', 'chatgpt']);
  assert.match(calls.at(-1).message, /you speak last, so sum up/);
  assert.match(await page.locator('#log').innerText(), /The last speaker sums up/);
  // The order belongs to this chat: a new chat starts from it, and switching back restores it.
  const chatId = await page.evaluate(() => JSON.parse(localStorage.getItem('omniai-current')));
  const saved = await page.evaluate((id) => JSON.parse(localStorage.getItem('omniai-chats')).find((c) => c.id === id), chatId);
  assert.deepStrictEqual(saved.order.slice(0, 3), ['claude', 'gemini', 'chatgpt']);
  assert.strictEqual(saved.consolidate, true);
  await page.uncheck('#consolidate');
});

test('reordering during a round applies from the next round, without skipping or repeating anyone', { skip }, async () => {
  await page.click('#newChat');
  await page.selectOption('#rounds', '1');
  calls.length = 0;
  let moved = false;
  const mover = async (route) => {
    const body = route.request().postDataJSON();
    if (!moved && body.provider === 'claude') { moved = true; await page.evaluate(() => moveMember('chatgpt', 'claude', false)); }
    return route.fallback();
  };
  await page.route('**/api/reply', mover);
  await say('Mid-round');
  await page.unroute('**/api/reply', mover);
  const order = calls.map((c) => c.provider);
  // Round 1 kept its order (claude, gemini, chatgpt); round 2 used the new one (chatgpt first).
  assert.deepStrictEqual(order.slice(0, 3), ['claude', 'gemini', 'chatgpt']);
  assert.deepStrictEqual(order.slice(3), ['chatgpt', 'claude', 'gemini']);
});

test('a PDF goes to the AIs that can open it; the others listen. 🤖 Agents setting is sent with each chat turn', { skip }, async () => {
  if (await page.isChecked('#work')) await page.click('#work'); // a plain chat, not Work mode
  await page.click('#newChat');
  await page.selectOption('#rounds', '0');
  for (const id of ['claude', 'chatgpt', 'gemini']) await role(id, 'reply');
  await role('antigravity', 'off');
  await page.setInputFiles('#fileInput', [{ name: 'contract.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') }]);
  await page.waitForFunction(() => document.querySelectorAll('#attachments .chip').length === 1);
  await page.selectOption('#agentic', 'look');
  await say('What does this say?');
  assert.deepStrictEqual(calls.map((c) => c.provider).sort(), ['claude', 'gemini']);
  assert.ok(calls.every((c) => c.agentic === 'look' && c.chatId));
  assert.match(await page.locator('#log').innerText(), /PDF: .*Claude.*Gemini.* can read it; ChatGPT listens this turn/i);
  assert.ok(await page.locator('#chatFiles').isVisible());
  await page.selectOption('#agentic', 'off');
});

test('a new chat starts with Agents Off; reviewers are listed; Copy diagnostics says it copied (v0.8.15)', { skip }, async () => {
  await page.click('#newChat');
  await page.selectOption('#agentic', 'look');
  await page.click('#newChat');
  assert.strictEqual(await page.inputValue('#agentic'), 'off', 'new chat starts Off');
  for (const id of ['claude', 'chatgpt', 'gemini']) await role(id, 'review');
  let who = await page.locator('#whoReplies').innerText();
  assert.match(who, /Reviewing: .*Claude/);
  assert.match(who, /Nobody replies first/);
  assert.doesNotMatch(who, /Replying:/);
  for (const id of ['claude', 'chatgpt', 'gemini']) await role(id, 'reply');
  who = await page.locator('#whoReplies').innerText();
  assert.match(who, /Replying: /); assert.doesNotMatch(who, /Reviewing/);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.evaluate(() => document.getElementById('settings').showModal?.());
  await page.click('#diag');
  await page.waitForFunction(() => /Copied|did not answer/.test(document.getElementById('diag').textContent), null, { timeout: 20000 });
  assert.match(await page.locator('#diag').innerText(), /✓ Copied/);
  await page.evaluate(() => document.getElementById('settings').close());
});

test('▶ Play runs the game inside omniAI; Reload and Close work (v0.8.16)', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-play-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<canvas></canvas><script type="module">import { n } from "./score.js"; document.body.insertAdjacentHTML("beforeend", "<p id=s>score " + n + "</p>");</script>');
  fs.writeFileSync(path.join(dir, 'score.js'), 'export const n = 1;');
  assert.match(await page.locator('#teamBtn').innerText(), /Build a game or app/);
  await page.evaluate((d) => openPlay(d), dir);
  await page.waitForSelector('#playDlg[open]');
  const frame = page.frameLocator('#playFrame');
  assert.strictEqual(await frame.locator('#s').innerText(), 'score 1', 'JavaScript modules load (they do not from file://)');
  fs.writeFileSync(path.join(dir, 'score.js'), 'export const n = 2;');
  await page.click('#playReload');
  await frame.locator('#s', { hasText: 'score 2' }).waitFor();
  await page.click('#playClose');
  await page.waitForFunction(() => document.getElementById('playFrame').getAttribute('src') === 'about:blank'); // stops the game's sound
});

test('⚙️ Settings: my own assets folder is checked and remembered; Meshy spending choice (v0.8.17)', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-myassets-'));
  fs.writeFileSync(path.join(dir, 'tree.glb'), 'x'); fs.writeFileSync(path.join(dir, 'bark.png'), 'x');
  await page.click('#settingsBtn');
  await page.fill('#assetsDir', dir);
  await page.dispatchEvent('#assetsDir', 'change');
  await page.waitForFunction(() => /✓ 2 files/.test(document.getElementById('assetsMsg').textContent));
  await page.selectOption('#meshyMode', 'ask');
  await page.click('#closeSettings');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('omniai-settings')).tools);
  assert.deepStrictEqual([saved.assetsDir, saved.meshyMode], [dir, 'ask']);
  await page.click('#settingsBtn');
  await page.fill('#assetsDir', '/');
  await page.dispatchEvent('#assetsDir', 'change');
  await page.waitForFunction(() => /✗ Pick a specific folder/.test(document.getElementById('assetsMsg').textContent));
  await page.fill('#assetsDir', '');
  await page.click('#closeSettings');
});

test('Codex has its own seat in Your AI team: a command-line icon, Off until you turn it on (v0.8.20)', { skip }, async () => {
  const m = page.locator('.member[data-id="chatgpt:codex"]');
  await m.waitFor();
  assert.match(await m.innerText(), /Codex/);
  assert.ok(await m.evaluate((el) => el.classList.contains('off')), 'starts Off');
  assert.match(await m.locator('.avatar svg').innerHTML(), /M12\.5 15\.5h4/, 'its own icon');
  const ids = await page.evaluate(() => ORDER);
  assert.strictEqual(ids.at(-1), 'chatgpt:codex', 'at the end of the speaking order until moved');
});

test('discussion ends early when every AI passes; your name and the pinned brief go to every AI; live status dots', { skip }, async () => {
  await page.click('#newChat');
  for (const id of ['claude', 'chatgpt', 'gemini']) await role(id, 'reply');
  await page.selectOption('#rounds', '3');
  await page.click('#briefBtn');
  await page.fill('#briefText', 'Repo: andresgastelo/omniai-sandbox');
  await page.click('#briefSave');
  assert.match(await page.locator('#briefBtn').innerText(), /✓/);
  await page.evaluate(() => { settings.userName = 'Sam'; });
  passDiscuss = true;
  await say('Plan the task');
  passDiscuss = false;
  const discuss = calls.filter((c) => c.message.startsWith('(No new message'));
  assert.strictEqual(discuss.length, 3, 'only one discussion round (3 AIs), not three');
  assert.match(await page.locator('#log').innerText(), /discussion ended early/);
  assert.ok(calls.every((c) => c.brief === 'Repo: andresgastelo/omniai-sandbox' && c.userName === 'Sam'));
  assert.strictEqual(await page.locator('.member[data-id=claude]').getAttribute('data-live'), 'done');
  assert.match(await page.locator('.msg.user .sender').last().innerText(), /Sam/);
  await page.evaluate(() => { settings.userName = ''; });
});

test('an AI that is not signed in sits out the rest of the turn instead of failing every round', { skip }, async () => {
  await page.click('#newChat');
  await page.selectOption('#rounds', '2');
  signInFail = 'gemini';
  const answer = setInterval(() => page.click('.waiting .tools button:has-text("Continue")', { timeout: 50 }).catch(() => {}), 100);
  await say('Hello team');
  clearInterval(answer); signInFail = null;
  const gem = calls.filter((c) => c.provider === 'gemini');
  assert.strictEqual(gem.length, 1, 'gemini asked once, not once per round');
  assert.strictEqual(await page.locator('.member[data-id=gemini]').getAttribute('data-live'), 'error');
  await page.selectOption('#rounds', '0');
});

test('Projects shows the GitHub connection and a Sign in to GitHub button', { skip }, async () => {
  await page.click('#projectsBtn');
  await page.waitForFunction(() => !/Checking/.test(document.querySelector('#ghState').textContent));
  assert.match(await page.locator('#ghState').innerText(), /GitHub/);
  // Clicking Sign in reaches the server (v0.8.0 answered "not found" here) and says what to do next.
  await page.evaluate(() => $('ghLogin').click());
  await page.waitForFunction(() => $('projMsg').textContent.length > 0);
  const msg = await page.locator('#projMsg').innerText();
  assert.doesNotMatch(msg, /not found/i);
  assert.match(msg, /window|terminal|gh auth login|page that opened/i);
  await page.click('#projClose');
});

test('one omniAI tab at a time: an older tab covers itself and can take over again', { skip }, async () => {
  const ctx = await browser.newContext();
  const p1 = await ctx.newPage(), p2 = await ctx.newPage();
  try {
    await p1.goto(`http://localhost:${PORT}/`);
    await p2.goto(`http://localhost:${PORT}/`);
    await p1.waitForSelector('#otherTab.show', { timeout: 5000 });
    assert.strictEqual(await p2.isVisible('#otherTab'), false);
    await p1.click('#otherTabUse'); // reloads and claims omniAI back
    await p2.waitForSelector('#otherTab.show', { timeout: 5000 });
    await p1.waitForSelector('#otherTab', { state: 'hidden', timeout: 5000 });
  } finally { await ctx.close(); }
});

test('🖥 Do it for me: typing it opens the dialog with a LinkedIn warning; only that AI gets it; Turn off goes back to normal', { skip }, async () => {
  let asks = []; const answers = []; await page.route('**/api/operator', (r) => r.fulfill({ json: { open: true, asks } })); await page.route('**/api/operator/*', (r) => { answers.push([r.request().url().split('/').pop(), r.request().postDataJSON()]); r.fulfill({ json: { ok: true } }); });
  await page.click('#newChat'); await page.fill('#input', 'go on linkedin, take control of my computer and look for jobs'); await page.press('#input', 'Enter'); await page.waitForSelector('#opDlg[open]');
  assert.match(await page.textContent('#opRules'), /LinkedIn.*rules/); assert.match(await page.textContent('#opFiles'), /CV/); await page.click('#opCancel'); assert.match(await page.inputValue('#input'), /go on linkedin/, 'the message comes back');
  calls.length = 0; await page.press('#input', 'Enter'); await page.waitForSelector('#opDlg[open]'); await page.selectOption('#opWho', 'claude'); await page.click('#opStart'); await page.waitForTimeout(200); await idle();
  assert.deepStrictEqual(calls.map((c) => [c.provider, c.operate]), [['claude', true]]); assert.match(await page.textContent('#opText'), /Claude works in the browser/); await say('continue'); assert.deepStrictEqual(calls.map((c) => [c.provider, c.operate]), [['claude', true]]);
  // A question from omniAI shows what was filled in, as text.
  asks = [{ id: 'abc123', title: 'Click button “Send”', site: 'jobs.example.org', filled: [{ name: 'Name', value: '<b>Sam</b>' }], key: '' }]; await page.evaluate(() => { window.stopAsks = watchAsks(); }); await page.waitForSelector('#opAsk:not([hidden])'); assert.match(await page.innerText('#opAsk'), /Send[\s\S]*jobs\.example\.org[\s\S]*<b>Sam<\/b>/);
  asks = []; await page.getByText('✓ Allow this step').click(); await page.waitForSelector('#opAsk', { state: 'hidden' }); assert.deepStrictEqual(answers.at(-1), ['answer', { id: 'abc123', allow: true, always: false }]); await page.evaluate(() => window.stopAsks());
  await page.click('#opOff'); await say('hello'); assert.ok(calls.length > 1 && calls.every((c) => c.operate === false)); await page.unroute('**/api/operator'); await page.unroute('**/api/operator/*');
});

test('🎤 talking fills the message box and sends nothing by itself; without a speech service it says what to press; 🔊 reads an answer', { skip }, async () => {
  await page.click('#newChat'); await page.evaluate(() => { window.alerts = []; window.alert = (m) => alerts.push(m); }); calls.length = 0;
  await page.evaluate(() => { class Fake { start() { window.mic = this; } stop() { this.onend(); } } settings.fake = Fake; window.said = (...t) => mic.onresult({ results: t.map((x) => [{ transcript: x }]) }); });
  if (await page.evaluate(() => !!Hear)) { await page.evaluate(() => { Hear.prototype.start = function () { window.mic = this; }; Hear.prototype.stop = function () { this.onend(); }; }); await page.fill('#input', 'Please'); await page.click('#micBtn'); assert.strictEqual(await page.getAttribute('#micBtn', 'aria-pressed'), 'true'); await page.evaluate(() => said('tell me', 'a joke')); assert.strictEqual(await page.inputValue('#input'), 'Please tell me a joke'); await page.click('#micBtn'); assert.strictEqual(await page.getAttribute('#micBtn', 'aria-pressed'), 'false'); assert.strictEqual(calls.length, 0);
    await page.click('#micBtn'); await page.evaluate(() => { mic.onerror({ error: 'network' }); mic.onend(); }); assert.match((await page.evaluate(() => alerts)).join(), /Windows key \+ H|microphone key/); }
  await say('hello'); await page.evaluate(() => { window.spokenText = ''; speechSynthesis.speak = (u) => { window.spokenText = u.text; }; }); await page.locator('.msg .tools button', { hasText: 'Read' }).first().click(); assert.match(await page.evaluate(() => spokenText), /says/); assert.match(await page.locator('.msg .tools').first().innerText(), /Stop reading/); await page.evaluate(() => { delete settings.fake; }); await page.reload(); await page.waitForSelector('.member .seg');
});

test('a long chat opens with its last questions; older ones come with a click, in order, and the numbering stays right', { skip }, async () => {
  await page.evaluate(() => { window.keepChats = chats; window.keepId = currentId; chats = [{ id: 'cLong', title: 'Long', created: 1, rounds: 0, history: Array.from({ length: 95 }, (_, i) => ({ kind: 'user', user: 'Q' + i, order: ['claude'], replies: { claude: 'A' + i } })) }]; currentId = 'cLong'; renderChat(); });
  const shown = () => page.evaluate(() => [...document.querySelectorAll('#log .round')].filter((r) => !r.hidden).map((r) => r.querySelector('.msg.user')?.innerText.match(/Q\d+/)?.[0])); let s = await shown(); assert.strictEqual(s.length, 30); assert.strictEqual(s[0], 'Q65'); assert.strictEqual(await page.locator('#log .round').count(), 95);
  await page.click('.earlier'); assert.strictEqual((await shown())[0], 'Q25'); await page.click('.earlier'); s = await shown(); assert.strictEqual(s.length, 95); assert.deepStrictEqual(s.slice(0, 3), ['Q0', 'Q1', 'Q2']); assert.strictEqual(await page.locator('.earlier').count(), 0);
  await page.evaluate(() => { chats = keepChats; currentId = keepId; saveChats(); renderChats(); renderChat(); });
});

test('someone new starts with independent answers; whoever used omniAI before keeps their way', { skip }, async () => {
  for (const [stored, want] of [[null, 'parallel'], ['{}', 'roundrobin'], ['{"mode":"parallel"}', 'parallel']]) { const c = await browser.newContext(), p = await c.newPage(); if (stored) await p.addInitScript((s) => { localStorage['omniai-settings'] = s; }, stored); await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('.member .seg'); assert.strictEqual(await p.inputValue('#mode'), want, String(stored)); await c.close(); }
});

test('Connect AIs: names what is missing and installs it with one click', { skip }, async () => {
  const c = await browser.newContext(), p = await c.newPage(); await p.goto(`http://localhost:${PORT}/`); await p.waitForSelector('.member .seg');
  await p.route('**/api/setup/all', (r) => r.fulfill({ json: { opened: true, names: ['Muse'] } }));
  await p.route('**/api/setup', async (r) => { const j = await (await r.fetch()).json(); j.missing = [{ label: 'Muse', auto: true, page: 'https://dev.meta.ai' }, { label: 'Git', auto: false, page: 'https://git-scm.com/downloads' }]; await r.fulfill({ json: j }); });
  await p.click('#connect'); await p.waitForSelector('#getAll:not([hidden])');
  assert.strictEqual(await p.textContent('#getAllNames'), 'Muse, Git (get it from git-scm.com/downloads)');
  await p.click('#getAllBtn'); await p.waitForFunction(() => /Installing Muse in a new window/.test(document.getElementById('getAllMsg').textContent));
  await c.close();
});

test('⚡ Save tokens: sets and restores your own choices, is sent with each message; chats can be renamed and searched', { skip }, async () => {
  await page.click('#newChat'); await page.selectOption('#mode', 'roundrobin'); await page.selectOption('#rounds', '2');
  await page.check('#save'); assert.deepStrictEqual([await page.inputValue('#mode'), await page.inputValue('#rounds')], ['parallel', '1']);
  await say('about zebras'); assert.ok(calls.length && calls.every((c) => c.save === true)); assert.match(await page.textContent('#spent'), /≈ \d/);
  await page.uncheck('#save'); assert.deepStrictEqual([await page.inputValue('#mode'), await page.inputValue('#rounds')], ['roundrobin', '2']);
  await page.selectOption('#rounds', '0'); await say('again'); assert.ok(calls.every((c) => c.save === false));
  await page.hover('.chatitem.active'); await page.click('.chatitem.active .ren'); await page.fill('.rename', 'My stripes'); await page.press('.rename', 'Enter'); assert.strictEqual(await page.textContent('.chatitem.active .t'), 'My stripes');
  await page.fill('#chatSearch', 'ZEBRAS'); assert.deepStrictEqual(await page.$$eval('.chatitem .t', (x) => x.map((e) => e.textContent)), ['My stripes']);
  await page.fill('#chatSearch', 'nothinglikethis'); assert.match(await page.textContent('#chats'), /No chat/); await page.fill('#chatSearch', '');
});

test('Your AI team panel: on the right, can be put away and brought back, remembered', { skip }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const p = await ctx.newPage();
  try {
    await p.goto(`http://localhost:${PORT}/`);
    await p.waitForSelector('#teamPanel .member');
    const panel = await p.locator('#teamPanel').boundingBox();
    assert.ok(panel.x > 900, 'the team panel is on the right');
    assert.strictEqual(await p.isVisible('#teamShow'), false);
    await p.click('#teamHide');
    assert.strictEqual(await p.isVisible('#teamPanel'), false);
    assert.strictEqual(await p.isVisible('#teamShow'), true);
    await p.reload();
    assert.strictEqual(await p.isVisible('#teamPanel'), false, 'remembered after reload');
    await p.click('#teamShow');
    assert.strictEqual(await p.isVisible('#teamPanel'), true);
    assert.strictEqual(await p.isVisible('#teamShow'), false);
  } finally { await ctx.close(); }
});
