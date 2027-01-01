// 🔁 "Continue development of X", "keep going", "build me an emulator", "reverse engineer this": the words, and the real page, server and git with stand-in AIs.
const test = require('node:test');
const assert = require('node:assert');
const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { openIntent, buildIntent, reverseIntent, goOnIntent } = require('../public/lib.js');

test('the words, in three languages; questions and small requests stay normal messages', () => {
  for (const [t, what, change] of [['continue development of anyps5', 'anyps5', ''], ['keep working on my snake game project', 'snake game', ''], ['continue the development of sharpemu, focus on the GPU part', 'sharpemu', 'focus on the GPU part'], ['sigue desarrollando anyps5', 'anyps5', ''], ['继续开发anyps5', 'anyps5', '']]) assert.deepStrictEqual(openIntent(t), { kind: 'open', what, change, go: true }, t);
  for (const t of ['keep working on it', 'continue', 'continue the story']) assert.strictEqual(openIntent(t), null, t);
  for (const t of ['build me an emulator', 'Build an NES emulator in Rust', 'haz un emulador de game boy', '开发一个NES模拟器']) assert.ok(buildIntent(t), t);
  for (const t of ['how do I build an emulator?', 'make a plan for an app', 'write a story about a game', 'make the game harder', '@claude make a game']) assert.ok(!buildIntent(t), t);
  for (const t of ['reverse engineer this file', 'haz ingeniería inversa de este archivo', '逆向这个文件']) assert.ok(reverseIntent(t), t);
  assert.ok(!reverseIntent('what is reverse engineering?'));
  for (const [t, steps, goal] of [['keep going', 5, ''], ['Continue for 10 steps', 10, ''], ['keep working on the sound', 5, 'the sound'], ["don't stop", 50, ''], ['继续开发', 5, ''], ['continue for 900 steps', 50, '']]) assert.deepStrictEqual(goOnIntent(t), { steps, goal }, t);
  for (const t of ['continue', 'keep the blue button', 'should I keep going?']) assert.strictEqual(goOnIntent(t), null, t);
});

let chromium; try { ({ chromium } = require('playwright')); } catch {}
const skip = !chromium ? 'playwright not installed' : process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')(), base = `http://localhost:${PORT}`;
let server, browser, page, home; const errors = [], asked = [];
const at = (...p) => path.join(home, ...p), read = (f) => { try { return fs.readFileSync(at(f), 'utf8'); } catch { return ''; } };
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }).trim();
const post = async (u, b) => { const r = await fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; };
// Builders: one step per call, counted in a file. "limit" makes Claude refuse once; "stopat" makes it say STOP; "lazy" changes nothing.
const builder = (name) => `#!/bin/sh
${name === 'codex' ? 'case "$1" in debug|login) exit 1;; esac\nf=/dev/stdout; p=""; for a in "$@"; do [ "$p" = "-o" ] && f=$a; p=$a; done; exec > "$f"' : ''}
if [ "$1" = "auth" ]; then echo '{"loggedIn": true, "email": "me@example.com"}'; exit 0; fi
[ "$1" = "--version" ] && { echo 1; exit 0; }
in="$* $(cat)"; printf '%s' "$in" > "$HOME/${name}.prompt"
case "$in" in *"You are the IMPLEMENTER"*) ;; *"You are a REVIEWER"*) echo "${name} review" >> "$HOME/reviews"; echo "ready to ship"; exit 0;; *) echo ok; exit 0;; esac
if [ "${name}" = claude ] && [ -f "$HOME/limit" ]; then rm "$HOME/limit"; echo "You have hit your usage limit. Try again in 2 hours." >&2; exit 1; fi
[ -f "$HOME/slow" ] && exec sleep 60
n=$(($(cat "$HOME/n" 2>/dev/null || echo 0) + 1)); echo $n > "$HOME/n"; [ -f "$HOME/lazy" ] || echo "${name} $n" >> PROGRESS.md
echo "DONE: step $n"; if [ "$(cat "$HOME/stopat" 2>/dev/null)" = "$n" ]; then echo "STOP: the goal is reached"; else echo "NEXT: more"; fi
`;
test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-go-')); fs.mkdirSync(at('bin'));
  for (const [f, n] of [['claude', 'claude'], ['agy', 'agy'], ['codex', 'codex']]) fs.writeFileSync(at('bin', f), builder(n), { mode: 0o755 });
  fs.mkdirSync(at('llama-game')); fs.writeFileSync(at('llama-game', 'index.html'), '<h1>Llama</h1>'); g(at('llama-game'), 'init', '-q', '-b', 'main'); g(at('llama-game'), 'add', '-A'); g(at('llama-game'), 'commit', '-qm', 'start');
  const env = { ...process.env, PATH: [at('bin'), path.join(__dirname, 'fixtures', 'bin'), '/usr/bin', '/bin'].join(path.delimiter), HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: at('d'), OMNI_PROJECTS_DIR: at('p'), OMNI_LOG_FILE: at('omniAI.log'), OMNI_GITHUB_API: 'http://127.0.0.1:9' };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`${base}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  await post('/api/projects/add', { path: at('llama-game') });
  browser = await chromium.launch(); page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => { asked.push(d.message()); d.accept(); });
  await page.goto(base); await page.waitForSelector('.member .seg');
});
test.after(async () => { await browser?.close(); server?.kill(); });
const over = () => page.waitForFunction(() => !parRunning, null, { timeout: 30000 });
const say = async (t) => { await page.fill('#input', t); await page.press('#input', 'Enter'); };
const note = () => page.evaluate(() => current().history.at(-1).notes.at(-1));
const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); };

test('"continue development of X" goes on with your own project, step after step, with reviews; nothing is pushed', { skip }, async () => {
  await say('continue development of llama-game'); await page.waitForSelector('#osDlg .oscard input:checked'); await page.waitForFunction(() => !document.querySelector('#osFind').disabled);
  assert.match(await page.textContent('#osList'), /llama-game.*Yours\. It starts a new task/); assert.strictEqual(await page.inputValue('#osSteps'), '5'); await page.selectOption('#osWho', 'claude'); await shot('go-dialog');
  await page.click('#osStart'); await page.waitForFunction(() => parRunning, null, { timeout: 8000 }).catch(async () => { throw new Error(await page.textContent('#osSay')); }); assert.ok(await page.isVisible('#autoBar')); await over();
  const { tasks } = await (await fetch(`${base}/api/projects`)).json(), t = tasks[0];
  assert.strictEqual(fs.readFileSync(path.join(t.worktree, 'PROGRESS.md'), 'utf8').trim().split('\n').length, 5); assert.deepStrictEqual(read('reviews').trim().split('\n').sort(), ['agy review', 'agy review', 'codex review', 'codex review'], 'after step 3 and at the end');
  assert.match(await note(), /✓ 5 steps done\. .*Reviewers: .* say it is ready.*Nothing was pushed/); assert.ok(!t.approval && !t.pr);
  assert.ok(!g(at('llama-game'), 'status', '--porcelain'), 'your own folder is untouched'); assert.strictEqual((await (await fetch(`${base}/api/task?id=${t.id}`)).json()).task.phase, 'implement', 'you can type the next change');
  assert.match(read('claude.prompt'), /Read PROGRESS\.md/); await shot('go-done');
});

test('"keep going" in the task: another AI takes over at a usage limit; STOP, idle steps and ■ Stop end it', { skip }, async () => {
  fs.writeFileSync(at('limit'), ''); fs.writeFileSync(at('stopat'), '7');
  await say('keep going for 4 steps'); await page.waitForFunction(() => parRunning); await over();
  assert.match(await note(), /✓ 2 steps done\. .*says: the goal is reached/); const t = (await (await fetch(`${base}/api/projects`)).json()).tasks[0];
  assert.match(fs.readFileSync(path.join(t.worktree, 'PROGRESS.md'), 'utf8'), /claude 5\ncodex 6\ncodex 7/); assert.strictEqual(t.implementer, 'chatgpt');
  fs.writeFileSync(at('lazy'), ''); await say('keep going'); await page.waitForFunction(() => parRunning); await over(); assert.match(await note(), /Two steps in a row changed no file/); fs.rmSync(at('lazy'));
  fs.writeFileSync(at('slow'), ''); await page.click('#tbGo'); await page.waitForSelector('#goDlg[open]'); await shot('go-again'); await page.click('#goStart'); await page.waitForFunction(() => parTurns.size); await page.waitForTimeout(400);
  await say('hello'); assert.match(asked.at(-1), /working on this one by themselves/); await page.fill('#input', '');
  await page.click('#autoStop'); await over(); assert.match(await note(), /Stopped by you after 0 steps/); fs.rmSync(at('slow'));
});

test('"build me an emulator" opens the team window, or just answers; "reverse engineer this" asks once and keeps the file', { skip }, async () => {
  const idle = () => page.waitForFunction(() => !busy, null, { timeout: 20000 });
  await page.click('#newChat'); await say('build me an emulator'); await page.waitForSelector('#teamDlg[open]'); assert.strictEqual(await page.inputValue('#teamGoal'), 'build me an emulator'); await page.click('#teamAskOnly'); await page.waitForSelector('#log .body'); await idle(); assert.strictEqual(await page.inputValue('#input'), '');
  await page.click('#newChat'); await page.setInputFiles('#fileInput', { name: 'save.dat', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3, 0, 255]) }).catch(async () => page.setInputFiles('input[type=file]', { name: 'save.dat', mimeType: 'application/octet-stream', buffer: Buffer.from([1, 2, 3, 0, 255]) }));
  const n = asked.length; await say('reverse engineer this file'); await page.waitForSelector('#log .body'); await idle();
  assert.match(asked[n], /May your AIs run code/); assert.strictEqual(await page.inputValue('#agentic'), 'run'); assert.match(read('claude.prompt'), /REVERSE ENGINEERING[^]*Never run the program itself/);
  const id = await page.evaluate(() => current().id), dir = at('d', 'chat-files', id, 'attachments'); assert.deepStrictEqual(fs.readdirSync(dir), ['save.dat'], 'once, for all AIs and later messages');
  await say('go on'); await page.waitForTimeout(200); await idle(); assert.strictEqual(asked.length, n + 1, 'asked once'); assert.match(read('claude.prompt'), /REVERSE ENGINEERING/);
  assert.deepStrictEqual(errors, []);
});
