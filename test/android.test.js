// 📱 From "make an android app that…" to an APK. The Android tools are stand-ins here (real ones: OMNI_TEST_ANDROID=<their folder>).
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { androidIntent, androidName } = require('../public/lib.js');
const android = require('../worker/android.js');

test('asking for an Android app in three languages; questions and talk about Android stay in the chat', () => {
  for (const t of ['make an android app', 'Make me an android app that counts my glasses of water', 'build a simple offline todo app for android', 'i want an android game where a llama jumps', 'can you create an app for my phone that tracks runs?', 'haz una app para android que cuente vasos de agua', 'crea un juego para mi celular donde una llama salta', '做一个安卓应用，记录我喝了几杯水', '帮我开发一个手机游戏']) assert.ok(androidIntent(t), t);
  for (const t of ['how do I make an android app?', 'what is the best android phone?', 'make an app', 'my android app crashes', 'write a review of android apps', 'make a picture of an android robot', '怎么做安卓应用？', '@claude make an android app']) assert.ok(!androidIntent(t), t);
  assert.strictEqual(androidName('make an android app that tracks runs'), 'tracks-runs'); assert.strictEqual(androidName('做一个安卓应用'), 'my-android-app');
});

test('the stable part for this kind of computer is taken from Google’s list, with its checksum', () => {
  const arch = (os, n) => `<archive><complete><size>${n}</size><checksum type="sha1">ab${n}</checksum><url>t-${os}.zip</url></complete><host-os>${os}</host-os></archive>`;
  const xml = `<remotePackage path="platform-tools"><channelRef ref="channel-2"/><archives>${arch('linux', 9)}</archives></remotePackage><remotePackage path="platform-tools"><channelRef ref="channel-0"/><archives>${arch('linux', 1)}${arch('windows', 2)}</archives></remotePackage>`;
  assert.deepStrictEqual(android.sdkPart(xml, 'platform-tools', 'windows'), { url: 'https://dl.google.com/android/repository/t-windows.zip', sum: 'ab2', size: 2 });
  assert.strictEqual(android.sdkPart(xml, 'nope', 'linux'), null);
});

test('the starting project: a safe name and package, nothing of yours overwritten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-and-'));
  fs.writeFileSync(path.join(dir, '.gitignore'), 'mine');
  const s = android.starter(dir, 'Sam\'s "water" & co <1>');
  assert.match(s.id, /^com\.omniai\.[a-z][a-z0-9]*$/); assert.ok(android.isAndroid(dir)); assert.ok(fs.existsSync(path.join(dir, android.WEB, 'index.html')));
  assert.match(fs.readFileSync(path.join(dir, 'app/src/main/res/values/strings.xml'), 'utf8'), /Sam\\'s &quot;water&quot; &amp; co &lt;1&gt;/);
  assert.strictEqual(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), 'mine');
  assert.strictEqual(android.starter(fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-and-')), '喝水').id, 'com.omniai.app');
  assert.strictEqual(android.starter(fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-and-')), 'class').id, 'com.omniai.classapp');
  assert.match(android.problem('> Task :app:x\nA.java:3: error: bad\n\tat java.x\n* What went wrong:\nfailed\n* Try:\n> Run with --stacktrace'), /^A\.java:3: error: bad\n\* What went wrong:\nfailed$/);
});

let chromium; try { ({ chromium } = require('playwright')); } catch {}
const real = process.env.OMNI_TEST_ANDROID || '';
const skip = !chromium ? 'playwright not installed' : process.platform !== 'linux' ? 'stand-in programs are for Linux' : false;
const PORT = require('./fixtures/port.js')();
let server, browser, home;
test.before(async () => {
  if (skip) return;
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-and-')); const kit = real || path.join(home, 'kit'), bin = path.join(home, 'bin'); fs.mkdirSync(bin);
  const put = (f, text = '') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text, { mode: 0o755 }); };
  if (!real) {
    for (const f of ['java/bin/javac', 'sdk/platforms/android-36/android.jar', 'sdk/build-tools/36.0.0/aapt2']) put(path.join(kit, f));
    put(path.join(kit, 'sdk/platform-tools/adb'), '#!/bin/sh\n[ "$1" = devices ] && printf "List of devices attached\\nabc\\tunauthorized\\n"; exit 0\n');
    put(path.join(kit, 'gradle/bin/gradle'), '#!/bin/sh\nif grep -q nope app/src/main/AndroidManifest.xml; then echo "$PWD/app/src/main/AndroidManifest.xml:5: AAPT: error: resource drawable/nope not found."; exit 1; fi\nmkdir -p app/build/outputs/apk/debug; echo apk > app/build/outputs/apk/debug/app-debug.apk\n');
  }
  // A stand-in Claude that plans, builds (with a mistake in the manifest), and repairs it when it gets the error.
  put(path.join(bin, 'claude'), `#!/bin/sh
if [ "$1" = auth ]; then echo '{"loggedIn": true, "email": "me@example.com"}'; exit 0; fi
in=$(cat); M=app/src/main/AndroidManifest.xml; last=$(printf '%s' "$in" | grep -o 'TEAM PROJECT · [A-Z-]*' | tail -1)
case "$last" in
  *PLANNING) printf '%s' "$in" > "$HOME/plan.prompt"; echo 'Plan. \`\`\`json {"tasks":[{"who":"claude","task":"Build the app"}]} \`\`\`';;
  *BUILD) printf '%s' "$in" > "$HOME/build.prompt"; echo '<!doctype html><meta name=viewport content="width=device-width"><h1 id=n>0 glasses</h1><button onclick="localStorage.n=+(localStorage.n||0)+1;n.textContent=localStorage.n+String.fromCharCode(32)+String.fromCharCode(103)">Drink</button><script type=module>n.textContent=(localStorage.n||0)+" glasses, module ok"</script>' > app/src/main/assets/www/index.html; sed -i 's#@drawable/icon#@drawable/nope#' $M; echo 'Built it.';;
  *FIX) printf '%s' "$in" > "$HOME/fix.prompt"; sed -i 's#@drawable/nope#@drawable/icon#' $M; echo 'Fixed the icon.';;
  *) echo 'Summary of the work.'; printf '%s' "$in" > "$HOME/wrap.prompt";;
esac
`);
  const env = { ...process.env, PATH: [bin, '/usr/bin', '/bin'].join(path.delimiter), HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'd'), OMNI_PROJECTS_DIR: path.join(home, 'p'), OMNI_LOG_FILE: path.join(home, 'omniAI.log'), OMNI_ANDROID_DIR: kit };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  browser = await chromium.launch();
});
test.after(async () => { await browser?.close(); server?.kill(); });

test('one sentence → team window → app, build error fixed by the AI → APK; 📱 APK builds it again', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } }); const errors = [], says = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('dialog', (d) => { says.push(d.message()); d.accept(); });
  await page.goto(`http://localhost:${PORT}/`); await page.waitForSelector('.member .seg');
  await page.fill('#input', 'make an android app that counts glasses of water'); await page.press('#input', 'Enter'); await page.waitForSelector('#teamDlg[open]');
  assert.strictEqual(await page.inputValue('#teamEngine'), 'android'); assert.strictEqual(await page.inputValue('#teamName'), 'counts-glasses-of-water'); await page.getByText('The Android tools are ready.').waitFor();
  await page.selectOption('#teamReviews', '0'); await page.click('#teamStart');
  await page.getByText('Your Android app').waitFor({ timeout: 300000 });
  const dir = path.join(home, 'p', 'counts-glasses-of-water'), read = (f) => fs.readFileSync(path.join(home, f), 'utf8');
  assert.ok(fs.existsSync(path.join(dir, 'counts-glasses-of-water.apk'))); assert.match(read('plan.prompt'), /this is an Android app/); assert.match(read('build.prompt'), /THIS IS AN ANDROID APP/);
  assert.match(read('fix.prompt'), /FAILED[^]*drawable\/nope/); assert.ok(!read('fix.prompt').includes(dir + '/app/src'), 'the error names files inside the project only'); assert.match(read('wrap.prompt'), /omniAI built the APK/);
  await page.getByText('Put it on my phone').click(); for (let i = 0; i < 100 && !says.length; i++) await page.waitForTimeout(100); if (real) await page.waitForTimeout(4000); assert.match(says.at(-1), /Tap Allow on the phone|No phone found/);
  // ▶ Play shows the app in the browser too.
  await page.click('#playBtn'); const frame = page.frameLocator('#playFrame'); await frame.getByText('0 glasses, module ok').waitFor(); await page.click('#playClose');
  await page.click('#apkBtn'); await page.waitForFunction(() => document.querySelectorAll('.projcard').length >= 3, null, { timeout: 200000 });
  assert.deepStrictEqual(errors, []);
});
