// 📦 Your own build: a task on omniAI's code becomes a program, and its report goes to GitHub only as the person read it. Stand-in build tool and GitHub.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path'), os = require('node:os'), fs = require('node:fs');
const { makeReport, redact, link } = require('../worker/ownbuild.js');
test('the report: prompts, files and code; personal words and keys are out; it fits GitHub and can not break out of its frame', () => {
  const r = makeReport({ title: 'Blue\nbutton', prompts: ['make it blue', '', 'x\n```\n@everyone <img>\n```'], stat: 'a | 1 +', diff: '+'.repeat(90000), version: '1.2.3', base: 'abcdef1234', system: 'linux x64' });
  assert.strictEqual(r.title, '🧪 Build report: Blue button'); assert.ok(r.body.length < 65000); assert.match(r.body, /\*\*1\.\*\*\n```\nmake it blue\n```/); assert.match(r.body, /````\nx\n```\n@everyone/); assert.match(r.body, /cut: the full change is in changes\.patch/); assert.match(r.body, /abcdef1\)/);
  assert.ok(link('o/r', r).length < 16000);
  const t = redact(`Sam Poe wrote ${os.homedir()}/x, sam@poe.org, SAM-PC, Samsung, key K9`, ['Sam', 'Sam Poe', 'SAM-PC', 'user'], (x) => x.replace('K9', '•')); assert.strictEqual(t, '[name] wrote ~/x, [email], [name], Samsung, key •');
});
let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')(), base = `http://localhost:${PORT}`; let server, browser, page, home, t; const errors = [];
const at = (...p) => path.join(home, ...p), read = (f) => { try { return fs.readFileSync(at(f), 'utf8'); } catch { return ''; } }, g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();
const post = async (u, b) => { const r = await fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(b) }); return r.json(); };
const script = (f, s) => fs.writeFileSync(at('bin', f), `#!/bin/sh\n${s}`, { mode: 0o755 });
test.before(async () => {
  if (skip) return; home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-own-')); fs.mkdirSync(at('bin')); fs.mkdirSync(at('self', 'public'), { recursive: true });
  script('bun', `cat build.js > /dev/null; [ -f "$HOME/nobuild" ] && { echo "syntax error in server.js" >&2; exit 1; }\nprintf '#!/bin/sh\\necho 9.9.9\\n' > "$OMNI_BUILD_OUT/omniAI-my-build"; chmod +x "$OMNI_BUILD_OUT/omniAI-my-build"; echo "$OMNI_BUILD_OWN" > "$HOME/own"`);
  script('gh', `echo "$*" >> "$HOME/gh.txt"; [ -f "$HOME/nogh" ] && exit 1; for a in "$@"; do [ -f "$a" ] && cp "$a" "$HOME/sent.md"; done; echo "https://github.com/o/r/issues/12"`);
  for (const [f, x] of [['server.js', '// server\n'], ['build.js', '// OMNI_BUILD_OWN\n'], ['public/index.html', '<h1>x</h1>'], ['package.json', '{"version":"9.9.9"}']]) fs.writeFileSync(at('self', f), x); g(at('self'), 'init', '-q', '-b', 'main'); g(at('self'), 'add', '-A'); g(at('self'), 'commit', '-qm', 'start'); g(home, 'config', '--file', at('.gitconfig'), 'user.name', 'Zelda Quux');
  const env = { ...process.env, PATH: [at('bin'), path.join(__dirname, 'fixtures', 'bin'), '/usr/bin', '/bin'].join(path.delimiter), HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: at('d'), OMNI_PROJECTS_DIR: at('p'), OMNI_SELF_DIR: at('self'), OMNI_BUN: at('bin', 'bun'), OMNI_BUILDS_DIR: at('builds'), OMNI_LOG_FILE: at('omni.log') };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND', 'GIT_CONFIG_GLOBAL']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { await fetch(`${base}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch(); page = await browser.newPage({ viewport: { width: 1360, height: 900 } }); page.setDefaultTimeout(12000); page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => d.accept()); await page.goto(base); await page.waitForSelector('.member .seg');
  await page.evaluate(() => { $('rounds').value = '0'; $('rounds').dispatchEvent(new Event('change')); return startImprove('Blue button for Zelda', ''); }); await page.waitForFunction(() => taskState?.task); t = await page.evaluate(() => taskState.task);
});
test.after(async () => { await browser?.close(); server?.kill(); if (home) fs.rmSync(home, { recursive: true, force: true }); });
const built = () => page.waitForFunction(() => !$('bdGo').disabled && /[✓✗⚠]/.test($('bdMsg').textContent)), open = async () => { await page.evaluate(() => openBuild(taskState.task)); await page.waitForFunction(() => !$('bdGo').disabled); };

test('the person reads and edits the report; exactly that is sent; the program starts', { skip }, async () => {
  await page.fill('#input', 'Zelda wants the button blue'); await page.press('#input', 'Enter'); await page.waitForFunction(() => !busy && current()?.history.length); fs.writeFileSync(path.join(t.worktree, 'public/index.html'), '<h1>blue</h1>'); fs.writeFileSync(path.join(t.worktree, 'new.js'), 'let blue;\n');
  const index = g(t.worktree, 'status', '--porcelain'); await page.evaluate(() => { tbMoreOpen = true; return refreshTask?.(); }).catch(() => {}); assert.ok(await page.isVisible('#tbBuild')); await page.click('#tbBuild'); await page.waitForFunction(() => !$('bdGo').disabled);
  const body = await page.inputValue('#bdBody'); assert.match(body, /\[name\] wants the button blue/); assert.match(body, /\+<h1>blue<\/h1>/); assert.match(body, /\+let blue;/, 'a new file is in it'); assert.ok(!/Zelda|Quux/i.test(body + await page.inputValue('#bdName'))); assert.ok(!read('gh.txt').includes('issue'), 'nothing is sent by looking');
  assert.strictEqual(g(t.worktree, 'status', '--porcelain'), index, 'the task is untouched'); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'ownbuild.png') });
  await page.fill('#bdBody', body + '\nMy own words, from Zelda.'); await page.click('#bdGo'); await built(); assert.match(await page.textContent('#bdMsg'), /program is ready, and it starts[\s\S]*The report was sent/); assert.match(read('sent.md'), /My own words, from \[name\]/); assert.match(read('gh.txt'), /issue create --repo \S+ --title 🧪 Build report: Blue button for \[name\]/); assert.match(read('own'), /Blue button/);
  const dir = at('builds', fs.readdirSync(at('builds'))[0]); assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['REPORT.md', 'changes.patch', 'omniAI-my-build']); if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'ownbuild-done.png') });
});
test('again: added to the same report. Switched off: nothing is sent. Not signed in: a link. A key: stopped. A failed build: said, nothing sent', { skip }, async () => {
  await open(); await page.click('#bdGo'); await built(); assert.match(read('gh.txt'), /issue comment https:\/\/github\.com\/o\/r\/issues\/12 /);
  let n = read('gh.txt'); const since = () => read('gh.txt').slice(n.length); await open(); await page.uncheck('#bdSend'); await page.click('#bdGo'); await built(); assert.ok(!/issue/.test(since())); assert.match(await page.textContent('#bdMsg'), /starts/); await open(); assert.ok(!(await page.isChecked('#bdSend')), 'remembered'); await page.check('#bdSend');
  n = read('gh.txt'); await page.fill('#bdBody', 'see const password = "hunter2hunter2hunter2"'); await page.click('#bdGo'); await built(); assert.match(await page.textContent('#bdMsg'), /password or key[\s\S]*Nothing was built or sent/); assert.ok(!/issue/.test(since()));
  fs.writeFileSync(at('nobuild'), ''); await open(); await page.click('#bdGo'); await built(); assert.match(await page.textContent('#bdMsg'), /could not be built[\s\S]*syntax error/); assert.ok(!/issue/.test(since())); fs.unlinkSync(at('nobuild'));
  fs.writeFileSync(at('nogh'), ''); await open(); await page.click('#bdGo'); await built(); assert.match(await page.getAttribute('#bdMsg a', 'href'), /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/new\?title=/); assert.deepStrictEqual(errors, []);
  assert.match((await post('/api/self/build/start', { id: 'nope' })).error, /./);
});
