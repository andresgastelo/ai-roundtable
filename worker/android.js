// 📱 Android apps: installs what is needed (Java, Google's Android tools, Gradle), makes a starting project and turns it into an APK.
// omniAI builds the APK itself, so every AI can make one, also those that may not use the internet or run programs.
// Everything goes in one folder (~/.omniAI/android): deleting it removes it all. Nothing in the system is changed.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { runSafe, scrubEnv } = require('./process.js');

const IS_WIN = process.platform === 'win32', IS_MAC = process.platform === 'darwin';
const TAR = IS_WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
// Versions tried together (test/android-build.js). Change them together.
const JAVA = 21, GRADLE = '9.9.4', PLUGIN = '9.5.3', API = 36, TOOLS = '36.0.0';
const TERMS = 'https://developer.android.com/studio/terms';
const SDK_URL = 'https://dl.google.com/android/repository/';
let kitDir = () => '', log = () => {};
const init = (o) => { kitDir = o.dir; log = o.log || log; };
class AndroidError extends Error {}

const at = (...p) => path.join(kitDir(), ...p);
const javaHome = () => at('java', ...(IS_MAC ? ['Contents', 'Home'] : []));
const PARTS = [
  { id: 'java', name: 'Java', there: () => path.join(javaHome(), 'bin', IS_WIN ? 'javac.exe' : 'javac') },
  { id: 'gradle', name: 'Gradle', there: () => at('gradle', 'bin', IS_WIN ? 'gradle.bat' : 'gradle') },
  { id: 'platform', name: 'Android', there: () => at('sdk', 'platforms', `android-${API}`, 'android.jar') },
  { id: 'build-tools', name: 'Android build tools', there: () => at('sdk', 'build-tools', TOOLS, IS_WIN ? 'aapt2.exe' : 'aapt2') },
  { id: 'platform-tools', name: 'Android phone tools', there: () => at('sdk', 'platform-tools', IS_WIN ? 'adb.exe' : 'adb') },
];
const missing = () => PARTS.filter((p) => !fs.existsSync(p.there()));
const ready = () => !missing().length;

const get = async (url) => {
  let r; try { r = await fetch(url, { signal: AbortSignal.timeout(60000) }); } catch { throw new AndroidError(`${new URL(url).host} did not answer. Check your internet connection and try again.`); }
  if (!r.ok) throw new AndroidError(`${new URL(url).host} answered with an error (${r.status}). Try again later.`);
  return r;
};
// One part of Google's list of Android tools: the file for this computer and its checksum.
function sdkPart(xml, id, os = IS_WIN ? 'windows' : IS_MAC ? 'macosx' : 'linux') {
  for (const m of xml.matchAll(/<remotePackage path="([^"]+)"[^>]*>([\s\S]*?)<\/remotePackage>/g)) {
    if (m[1] !== id || !/<channelRef ref="channel-0"\/>/.test(m[2])) continue;
    for (const a of m[2].matchAll(/<archive>([\s\S]*?)<\/archive>/g)) {
      const host = (a[1].match(/<host-os>(\w+)</) || [])[1]; if (host && host !== os) continue;
      const all = a[1].match(/<complete>([\s\S]*?)<\/complete>/)[1], one = (re) => (all.match(re) || [])[1];
      return { url: SDK_URL + one(/<url>([^<]+)</), sum: one(/<checksum[^>]*>([0-9a-f]+)</), size: Number(one(/<size>(\d+)</)) };
    }
  }
  return null;
}
async function source(id, lists) {
  if (id === 'java') {
    const os = IS_WIN ? 'windows' : IS_MAC ? 'mac' : 'linux', arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
    const look = async (a) => (await (await get(`https://api.adoptium.net/v3/assets/latest/${JAVA}/hotspot?architecture=${a}&image_type=jdk&os=${os}&vendor=eclipse`)).json())[0]?.binary?.package;
    const p = await look(arch) || (arch === 'aarch64' && await look('x64'));
    if (!p) throw new AndroidError('There is no Java download for this kind of computer.');
    return { url: p.link, sum: p.checksum, size: p.size };
  }
  if (id === 'gradle') { const url = `https://services.gradle.org/distributions/gradle-${GRADLE}-bin.zip`; return { url, sum: (await (await get(url + '.sha256')).text()).trim(), size: 0 }; }
  lists.sdk ||= await (await get(SDK_URL + 'repository2-3.xml')).text();
  const p = sdkPart(lists.sdk, { platform: `platforms;android-${API}`, 'build-tools': `build-tools;${TOOLS}`, 'platform-tools': 'platform-tools' }[id]);
  if (!p?.url || !p.sum) throw new AndroidError('Google’s list of Android tools has changed, so omniAI can not install them yet. Please report this.');
  return p;
}
// Downloads to a file, checks it, and unpacks it. Only a complete part gets its real name, so a broken download is never used.
async function fetchPart(part, lists, say) {
  const s = await source(part.id, lists), tmp = at('tmp-' + part.id);
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(path.join(tmp, 'out'), { recursive: true });
  try {
    const r = await fetch(s.url, { signal: AbortSignal.timeout(45 * 60000) }).catch(() => null);
    if (!r?.ok) throw new AndroidError(`${part.name} could not be downloaded from ${new URL(s.url).host}. Check your internet connection and try again: what is already here is kept.`);
    const file = path.join(tmp, /\.tar\.gz$/.test(s.url) ? 'x.tar.gz' : 'x.zip'), total = Number(r.headers.get('content-length')) || s.size, hash = crypto.createHash(s.sum.length === 40 ? 'sha1' : 'sha256');
    const out = fs.createWriteStream(file); let got = 0, last = 0, bad = null; out.on('error', (e) => { bad = e; });
    try {
      for await (const c of r.body) {
        if (bad) throw bad;
        hash.update(c); got += c.length; if (!out.write(c)) await new Promise((ok) => { const go = () => { out.off('drain', go).off('error', go); ok(); }; out.on('drain', go).on('error', go); });
        if (Date.now() - last > 400) { last = Date.now(); say(`Downloading ${part.name}: ${Math.round(got / 1e6)} of ${Math.round(total / 1e6)} MB`); }
      }
    } catch (e) { if (e.code === 'ENOSPC') throw new AndroidError('This disk is full. The Android tools need about 2 GB.'); throw new AndroidError(`The download of ${part.name} stopped. Try again: what is already here is kept.`); }
    await new Promise((ok, no) => { out.end(ok); out.on('error', no); });
    if (hash.digest('hex') !== s.sum.toLowerCase()) throw new AndroidError(`The download of ${part.name} was damaged, so omniAI did not use it. Try again.`);
    say(`Unpacking ${part.name}…`);
    const zip = file.endsWith('.zip'), to = path.join(tmp, 'out');
    const x = await (zip && !IS_WIN && !IS_MAC ? runSafe('unzip', ['-q', '-o', file, '-d', to], { timeoutMs: 600000 }) : runSafe(TAR, ['-xf', file, '-C', to], { timeoutMs: 600000 })).catch((e) => ({ code: -1, err: e.message }));
    if (x.code !== 0) throw new AndroidError(`${part.name} could not be unpacked${/ENOENT|not found|Could not start/i.test(x.err || '') ? ': the program "unzip" is missing. Install it and try again' : ''}.`);
    const dest = { java: at('java'), gradle: at('gradle'), platform: at('sdk', 'platforms', `android-${API}`), 'build-tools': at('sdk', 'build-tools', TOOLS), 'platform-tools': at('sdk', 'platform-tools') }[part.id];
    const inside = fs.readdirSync(to).filter((n) => !/^(?:__MACOSX|\.)/.test(n)); // each archive holds one folder
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.rmSync(dest, { recursive: true, force: true });
    const from = inside.length === 1 ? path.join(to, inside[0]) : to;
    for (let i = 0; ; i++) { try { fs.renameSync(from, dest); break; } catch (e) { if (i > 9) throw new AndroidError(`${part.name} could not be put in place (${e.code}). An antivirus may be checking it: try again in a minute.`); await new Promise((ok) => setTimeout(ok, 1000)); } }
    if (!fs.existsSync(part.there())) throw new AndroidError(`${part.name} is not complete after unpacking. Try again.`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}

const state = { busy: '', say: '', error: '' };
const status = () => ({ ready: ready(), missing: missing().map((p) => p.name), busy: !!state.busy, say: state.say, error: state.error, terms: TERMS });
// Called after the person clicked: that click accepts Google's SDK licence, which the page shows a link to.
function install() {
  if (state.busy) return status();
  Object.assign(state, { busy: 'install', say: 'Starting…', error: '' });
  (async () => {
    const lists = {}, t0 = Date.now();
    fs.mkdirSync(at('sdk', 'licenses'), { recursive: true });
    fs.writeFileSync(at('sdk', 'licenses', 'android-sdk-license'), '\n24333f8a63b6825ea9c5514f83c2829b004d1fee\n');
    for (const p of missing()) await fetchPart(p, lists, (x) => { state.say = x; });
    log('android-ready', Math.round((Date.now() - t0) / 1000) + 's');
  })().catch((e) => { state.error = e instanceof AndroidError ? e.message : `The Android tools could not be installed: ${e.message}`; log('android-install-failed', e.message); }).finally(() => { state.busy = ''; state.say = ''; });
  return status();
}

// --- The project ---
const isAndroid = (dir) => !!dir && fs.existsSync(path.join(dir, 'app', 'src', 'main', 'AndroidManifest.xml'));
const WEB = 'app/src/main/assets/www';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function starter(dir, name) {
  const title = String(name || 'My app').replace(/\s+/g, ' ').trim().slice(0, 40) || 'My app';
  const word = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').replace(/^\d+/, '').slice(0, 30) || 'app', id = `com.omniai.${['new', 'class', 'int', 'for', 'do', 'if', 'package', 'public', 'static', 'case', 'try', 'this'].includes(word) ? word + 'app' : word}`;
  const write = (f, text) => { const to = path.join(dir, f); if (fs.existsSync(to)) return; fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, text); };
  write('settings.gradle.kts', `pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositories { google(); mavenCentral() } }\nrootProject.name = "${word}"\ninclude(":app")\n`);
  write('build.gradle.kts', `plugins { id("com.android.application") version "${PLUGIN}" apply false }\n`);
  write('gradle.properties', 'android.useAndroidX=true\norg.gradle.jvmargs=-Xmx1536m -Dfile.encoding=UTF-8\n');
  write('.gitignore', 'build/\n.gradle/\nlocal.properties\n*.apk\n');
  write('app/build.gradle.kts', `plugins { id("com.android.application") }\n\nandroid {\n    namespace = "${id}"\n    compileSdk = ${API}\n    buildToolsVersion = "${TOOLS}"\n    defaultConfig {\n        applicationId = "${id}"\n        minSdk = 24\n        targetSdk = ${API}\n        versionCode = 1\n        versionName = "1.0"\n    }\n    compileOptions {\n        sourceCompatibility = JavaVersion.VERSION_17\n        targetCompatibility = JavaVersion.VERSION_17\n    }\n}\n`);
  write('app/src/main/AndroidManifest.xml', `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <!-- Ask only for what the app really needs, for example:\n    <uses-permission android:name="android.permission.INTERNET" /> -->\n    <application\n        android:label="@string/app_name"\n        android:icon="@drawable/icon"\n        android:theme="@style/App"\n        android:allowBackup="true"\n        android:enableOnBackInvokedCallback="false"\n        android:supportsRtl="true">\n        <activity\n            android:name=".MainActivity"\n            android:exported="true"\n            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboard|keyboardHidden|uiMode">\n            <intent-filter>\n                <action android:name="android.intent.action.MAIN" />\n                <category android:name="android.intent.category.LAUNCHER" />\n            </intent-filter>\n        </activity>\n    </application>\n</manifest>\n`);
  write('app/src/main/res/values/strings.xml', `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string name="app_name">${esc(title).replace(/&#39;/g, "\\'").replace(/^([@?])/, '\\$1')}</string>\n</resources>\n`);
  write('app/src/main/res/values/styles.xml', `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <style name="App" parent="android:Theme.Material.Light.NoActionBar" />\n</resources>\n`);
  write('app/src/main/res/drawable/icon.xml', `<?xml version="1.0" encoding="utf-8"?>\n<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">\n    <path android:fillColor="#7C6CFF" android:pathData="M0,0h108v108h-108z" />\n    <path android:fillColor="#FFFFFF" android:pathData="M54,30a24,24 0,1 0,0.1 0zM54,42a12,12 0,1 1,-0.1 0z" android:fillType="evenOdd" />\n</vector>\n`);
  write(`app/src/main/java/${id.replace(/\./g, '/')}/MainActivity.java`, `package ${id};

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Shows the app in assets/www (index.html). It works without internet; modules, fetch() and localStorage work too. */
public class MainActivity extends Activity {
    private static final String HOST = "app.local";
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] t = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json", "svg", "image/svg+xml", "png", "image/png", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif", "webp", "image/webp", "mp3", "audio/mpeg", "ogg", "audio/ogg", "wav", "audio/wav", "mp4", "video/mp4", "webm", "video/webm", "woff2", "font/woff2", "woff", "font/woff", "ttf", "font/ttf", "wasm", "application/wasm", "glb", "model/gltf-binary"};
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }
    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath() == null || u.getPath().endsWith("/") ? u.getPath() + "index.html" : u.getPath();
                String ext = p.substring(p.lastIndexOf('.') + 1).toLowerCase();
                String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
                try {
                    return new WebResourceResponse(type, type.startsWith("text/") || ext.equals("json") || ext.equals("svg") ? "utf-8" : null, getAssets().open("www" + p));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new java.io.ByteArrayInputStream(new byte[0]));
                }
            }

            /** Android may end the page's process (too little memory). Without this the whole app would crash; now it starts again. */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                ((android.view.ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                recreate();
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* no app for this link */ }
                return true;
            }
        });
        // Keep the app clear of the status bar, the camera and the keyboard.
        if (Build.VERSION.SDK_INT >= 30) {
            web.setOnApplyWindowInsetsListener((v, in) -> {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                ((android.view.View) v.getParent()).setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(web);
        if (saved == null || web.restoreState(saved) == null) web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
`);
  write(`${WEB}/index.html`, `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<title>${esc(title)}</title>\n</head>\n<body>\n<h1>${esc(title)}</h1>\n</body>\n</html>\n`);
  return { id, title };
}
const GUIDE = `THIS IS AN ANDROID APP. omniAI already made a working Android project here and builds the APK itself, so do NOT run gradle, install Android tools or change the version numbers in the Gradle files.
- Build the app as HTML, CSS and JavaScript in ${WEB}/ (start: index.html). MainActivity shows it full screen. It also runs in a normal browser, so test it there. Everything must work without internet: put libraries, fonts, pictures and sounds in that folder, never on a CDN.
- It is for a phone: touch (big buttons, no hover), both directions of the screen, small screens from 320 px wide. Save data with localStorage or IndexedDB. Stop sound and loops when document.hidden.
- App name: app/src/main/res/values/strings.xml. Icon: app/src/main/res/drawable/icon.xml (a vector drawing; keep the important part in the middle). Make a fitting one.
- Only for things a web page can't do (for example notifications or a sensor): change MainActivity.java with the normal Android classes, and ask for the permission in AndroidManifest.xml. Internet needs android.permission.INTERNET there. Don't add libraries unless it is really needed.
- If omniAI sends you a build error, fix its cause.`;

// --- Build, and put it on a phone ---
const env = () => ({ ...scrubEnv({ ...process.env }).env, JAVA_HOME: javaHome(), ANDROID_HOME: at('sdk'), ANDROID_SDK_ROOT: at('sdk'), GRADLE_USER_HOME: at('gradle-home'), ANDROID_USER_HOME: at('user') });
// The lines that say what is wrong, without the rest of Gradle's report.
function problem(text) {
  const lines = String(text).split(/\r?\n/).filter((l) => !/^(?:\s+at |Picked up |> Task .*(?:UP-TO-DATE|NO-SOURCE|FROM-CACHE)?$|\* (?:Try|Get more)|> Run with|> Get more)/.test(l));
  const i = lines.findIndex((l) => /^\* What went wrong/.test(l)), errors = lines.filter((l) => /(?:^|\s)(?:error|e|AAPT): /i.test(l)).slice(0, 30);
  return [...errors, ...(i >= 0 ? lines.slice(i, i + 25) : lines.slice(-25))].join('\n').trim().slice(0, 5000);
}
async function build(dir, turnId = '') {
  if (!isAndroid(dir)) throw new AndroidError('This folder is not an Android app.');
  if (!ready()) throw new AndroidError('The Android tools are not installed yet.');
  if (state.busy) throw new AndroidError('The Android tools are busy. Wait until that is done.');
  Object.assign(state, { busy: 'build', say: '' }); const t0 = Date.now();
  try {
    const g = PARTS[1].there(), r = await runSafe(g, ['assembleDebug', '--console=plain', '--no-daemon'], { cwd: dir, env: env(), timeoutMs: 30 * 60000, turnId, label: 'Gradle' });
    const seconds = Math.round((Date.now() - t0) / 1000), text = `${r.out}\n${r.err}`;
    log('android-build', r.code, seconds + 's');
    if (r.code !== 0) return { ok: false, seconds, problem: problem(text.split(dir + path.sep).join('').split(dir).join('.')), offline: /Could not (?:GET|HEAD|resolve)|UnknownHostException|Network is unreachable/i.test(text) };
    const folder = path.join(dir, 'app', 'build', 'outputs', 'apk', 'debug'), made = fs.readdirSync(folder).find((f) => f.endsWith('.apk'));
    const apk = path.join(dir, `${path.basename(dir)}.apk`); fs.copyFileSync(path.join(folder, made), apk);
    return { ok: true, seconds, apk, mb: Math.round(fs.statSync(apk).size / 1e5) / 10 };
  } finally { state.busy = ''; }
}
async function toPhone(dir) {
  const apk = path.join(dir, `${path.basename(dir)}.apk`), adb = PARTS[4].there();
  if (!fs.existsSync(apk)) throw new AndroidError('Build the app first.');
  const run = (...a) => runSafe(adb, a, { env: env(), timeoutMs: 180000, label: 'adb' }).catch((e) => ({ code: -1, out: '', err: e.message }));
  try {
    const list = (await run('devices')).out.split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((x) => x.length > 1);
    const phone = list.find((x) => x[1] === 'device');
    if (!phone) throw new AndroidError(list.length ? 'Your phone asks if it may trust this computer. Tap Allow on the phone, then click again.' : 'No phone found. Connect it with a USB cable and switch on “USB debugging” in its developer options. Or send the APK file to your phone (email, cloud, cable) and open it there.');
    const r = await run('-s', phone[0], 'install', '-r', apk);
    if (r.code !== 0 || /Failure/.test(r.out)) throw new AndroidError(/UPDATE_INCOMPATIBLE/.test(r.out + r.err) ? 'The phone has this app from another computer. Remove it from the phone first, then click again.' : `The phone did not accept it: ${(r.out + r.err).trim().split('\n').pop().slice(0, 200)}`);
    return { installed: true };
  } finally { await run('kill-server'); }
}
module.exports = { init, status, install, ready, isAndroid, starter, build, toPhone, problem, sdkPart, GUIDE, WEB, AndroidError };
