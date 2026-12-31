// Projects mode in the real page: add a project, make a task, implement with ChatGPT, review, approve, push.
// Real server, real git (a local practice repository as "GitHub"), stand-in AI apps.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

let chromium;
try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = 4500 + Math.floor(Math.random() * 90);
let server, browser, page, home, bare, checkout;
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();

test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-pe2e-'));
  bare = path.join(home, 'remote.git');
  g(home, 'init', '-q', '--bare', '-b', 'main', bare);
  const seed = path.join(home, 'seed');
  g(home, 'clone', '-q', bare, seed);
  fs.writeFileSync(path.join(seed, 'README.md'), '# Sandbox\n');
  g(seed, 'add', '-A'); g(seed, 'commit', '-qm', 'start'); g(seed, 'push', '-q', 'origin', 'HEAD:main');
  checkout = path.join(home, 'my-project'); g(home, 'clone', '-q', bare, checkout);
  const env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_DATA_DIR: path.join(home, 'omni-data'), OMNI_PROJECTS_DIR: path.join(home, 'projects') };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  page.on('pageerror', (e) => { throw e; });
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForSelector('.member .seg');
});
test.after(async () => { await browser?.close(); server?.kill(); });
const idle = () => page.waitForFunction(() => !document.querySelector('#send').disabled, null, { timeout: 30000 });
async function say(text) { await page.fill('#input', text); await page.press('#input', 'Enter'); await page.waitForTimeout(150); await idle(); }

test('Plan → Implement (ChatGPT only) → Review (others, read-only) → approve → push, all from the chat', { skip }, async () => {
  await page.selectOption('#rounds', '0');
  await page.click('#projectsBtn');
  await page.fill('#projPath', checkout);
  await page.click('#projAdd');
  await page.waitForSelector('.projlist .proj');
  await page.fill('.projlist .proj input', 'Add a hello file');
  await page.click('.projlist .proj button.primary');
  await page.waitForSelector('#taskBar.show');
  assert.match(await page.locator('#taskBar').innerText(), /Add a hello file[\s\S]*main@[0-9a-f]{7}[\s\S]*omniai\/add-a-hello-file-/);
  // Implement with ChatGPT: only ChatGPT runs.
  await page.selectOption('#tbImpl', 'chatgpt');
  await page.waitForTimeout(300);
  await page.locator('#tbPhases button', { hasText: 'Implement' }).click();
  await page.waitForFunction(() => /Only the implementer works/.test(document.querySelector('#tbHelp').textContent));
  assert.match(await page.locator('#tbCand').innerText(), /made at 3 Review/);
  // Claude set to 🔍 Reviews (found live: reviewers then failed with "Only the implementer works during Implement").
  await page.click('.member[data-id=claude] .seg button[title^="Reviews"]');
  await say('Please EDIT:hello.txt:hello there');
  const names = await page.locator('.round').last().locator('.msg .name').allInnerTexts();
  assert.deepStrictEqual(names, ['ChatGPT']);
  const log = await page.locator('#log').innerText();
  assert.doesNotMatch(log, /Only the implementer \(/, 'reviewers do not fail during Implement');
  assert.match(log, /Claude will review when you move the task to 3 Review/);
  await page.waitForFunction(() => /1 changed file/.test(document.querySelector('#tbFiles').textContent));
  // Review: one clean candidate; the others review it.
  await page.locator('#tbPhases button', { hasText: 'Review' }).click();
  await page.waitForFunction(() => /[0-9a-f]{7}/.test(document.querySelector('#tbCand').textContent));
  // Push before any review: the button says so and asks first (v0.8.14).
  assert.match(await page.locator('#tbShip').innerText(), /no reviews yet/);
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); });
  await page.click('#tbShip');
  assert.match(asked, /No AI has reviewed this candidate yet/);
  await page.waitForSelector('#shipDlg[open]');
  await page.click('#shipCancel');
  // Gemini also reviews, so there are two: they review blind (at the same time, without seeing each other).
  await page.click('.member[data-id=gemini] .seg button[title^="Reviews"]');
  await say('Please review this change');
  assert.match(await page.locator('#log').innerText(), /🔒 Blind reviews: .* each reviewed alone/);
  // Each saw only the earlier ChatGPT reply; one-after-another they would have seen 1, 2, 3.
  const seen = (await page.locator('.round').last().locator('.msg .body').allInnerTexts()).map((x) => x.match(/saw (\d+) other/)?.[1]).filter(Boolean);
  assert.ok(seen.length >= 2 && new Set(seen).size === 1, 'no reviewer saw another review: ' + JSON.stringify(seen));
  const reviewers = await page.locator('.round').last().locator('.msg .name').allInnerTexts();
  assert.ok(!reviewers.includes('ChatGPT') && reviewers.includes('Claude'), JSON.stringify(reviewers));
  await page.waitForFunction(() => /Reviews of this candidate: [1-9]/.test(document.querySelector('#tbHelp').textContent));
  // Ship: approve exactly this version, then push.
  assert.match(await page.locator('#tbShip').innerText(), /\(\d reviews?\)/);
  await page.click('#tbShip');
  await page.waitForSelector('#shipDlg[open]');
  assert.match(await page.locator('#shipGrid').innerText(), /Task branch\s+omniai\/add-a-hello-file/);
  assert.ok(await page.isDisabled('#shipPush'), 'cannot push before approving');
  await page.click('#shipApprove');
  await page.waitForFunction(() => /Approved/.test(document.querySelector('#shipMsg').textContent));
  await page.click('#shipPush');
  await page.waitForFunction(() => /Pushed [0-9a-f]{7}/.test(document.querySelector('#shipMsg').textContent), null, { timeout: 30000 });
  const branch = (await page.locator('#tbBranch').innerText()).trim();
  const cand = (await page.locator('#tbCand').innerText()).trim();
  assert.ok(g(bare, 'rev-parse', `refs/heads/${branch}`).startsWith(cand));
  assert.strictEqual(g(checkout, 'status', '--porcelain'), '', 'your own checkout was never changed');
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'projects.png') });
});
