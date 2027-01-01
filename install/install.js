// omniAI installer (runs with Node.js, which is signed, so Windows Smart App Control allows it).
// What it does: downloads the latest omniAI release, puts it in its own folder, installs the programs omniAI works
// with that are missing (worker/programs.js: Git, GitHub and the AIs' official apps), makes a desktop shortcut, and
// starts omniAI (your browser opens it). Run again any time to repair or to add what is missing.
//   Windows: %LOCALAPPDATA%\omniAI   Mac/Linux: ~/.local/share/omniAI   (override: OMNI_INSTALL_ROOT)
// Layout: versions/<version>/ (the app), current.txt (which version runs), launch.js (starts it).
// Your chats, settings and sign-ins are not here: they stay in your browser and in ~/.omniAI.
// Test-only settings: OMNI_INSTALL_ZIP (a local source zip instead of downloading), OMNI_DESKTOP (where
// the shortcut goes), OMNI_NO_START=1 (install without starting).
// For companies (see ENTERPRISE.md): OMNI_INSTALL_VERSION=0.8.9 installs that exact version; OMNI_NO_START=1 for silent deployment.
// OMNI_PROGRAMS=none|core|all: which programs to install too. Normally core, and it asks about Ollama (big). Silent: none.
'use strict';
// Windows' own tar.exe reads zip files; a GNU tar earlier on PATH (Git Bash) does not.
const WIN_TAR = (process.platform === 'win32' ? require('node:path').join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const REPO = 'andresgastelo/ai-roundtable';
const IS_WIN = process.platform === 'win32';
// This computer's language, when omniAI has it (OMNI_LANG=en|es|zh chooses). Until omniAI itself is unpacked only these few lines are known.
const LANG = (['en', 'es', 'zh'].find((l) => l === String(process.env.OMNI_LANG || '').slice(0, 2)) || (/^(es|zh)/.exec(Intl.DateTimeFormat().resolvedOptions().locale) || [])[1] || 'en');
const FIRST = {
  es: { 'omniAI installer': 'Instalador de omniAI', 'Finding the latest version…': 'Buscando la última versión…', 'Downloading omniAI': 'Descargando omniAI' },
  zh: { 'omniAI installer': 'omniAI 安装程序', 'Finding the latest version…': '正在查找最新版本…', 'Downloading omniAI': '正在下载 omniAI' },
}[LANG] || {};
let tr = null; // the translator that comes with omniAI (public/i18n.js)
const T = (m) => tr?.t(m) ?? Object.entries(FIRST).reduce((s, [a, b]) => s.replace(a, b), m);
function learnLanguage(version) {
  try { const at = path.join(ROOT, 'versions', version, 'public'); if (LANG !== 'en') tr = require(path.join(at, 'i18n.js')).createTranslator(JSON.parse(fs.readFileSync(path.join(at, 'lang', LANG + '.json'), 'utf8'))); } catch {} // a version from before there were languages
}
const say = (m) => console.log(T(m));
const stop = (m) => { console.error('\n  ✗ ' + T(m) + '\n'); process.exit(1); };

const major = Number(process.versions.node.split('.')[0]);
if (major < 18) stop(`omniAI needs Node.js 18 or newer (you have ${process.versions.node}). Install the LTS version from https://nodejs.org and run this again.`);

const ROOT = process.env.OMNI_INSTALL_ROOT || (IS_WIN ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'omniAI') : path.join(os.homedir(), '.local', 'share', 'omniAI'));

// Unpack a zip with what the computer already has: Windows 10+ and Mac have a tar that reads zip; Linux has unzip.
function unzip(file, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const r = IS_WIN || process.platform === 'darwin' ? spawnSync(WIN_TAR, ['-xf', file, '-C', dest], { stdio: 'inherit' }) : spawnSync('unzip', ['-q', '-o', file, '-d', dest], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('could not unpack the download');
}

// Put the app from a source zip into versions/<version>, check it starts, and return its version.
async function installZip(zipFile) {
  const tmp = fs.mkdtempSync(path.join(ROOT, '.unpack-'));
  try {
    unzip(zipFile, tmp);
    const top = fs.readdirSync(tmp).map((n) => path.join(tmp, n)).find((d) => fs.existsSync(path.join(d, 'server.js')));
    if (!top) throw new Error('the download does not contain omniAI');
    const version = JSON.parse(fs.readFileSync(path.join(top, 'package.json'), 'utf8')).version;
    const r = spawnSync(process.execPath, [path.join(top, 'server.js'), '--version'], { encoding: 'utf8', timeout: 60000, env: { ...process.env, OPEN_BROWSER: '0' } });
    if (r.status !== 0 || r.stdout.trim() !== version) throw new Error(`the new version did not start (${(r.stderr || r.error?.message || r.stdout || '').trim().slice(0, 200)})`);
    const dest = path.join(ROOT, 'versions', version);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.rmSync(dest, { recursive: true, force: true });
    fs.renameSync(top, dest);
    return version;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// The latest release's tag. GitHub's API allows 60 questions an hour per network without signing in; when that
// runs out (403/429) the release page's redirect (…/releases/latest → …/releases/tag/vX) still tells it.
async function latestTag(apiUrl = `https://api.github.com/repos/${REPO}/releases/latest`, pageUrl = `https://github.com/${REPO}/releases/latest`) {
  const r = await fetch(apiUrl, { headers: { 'user-agent': 'omniAI-installer', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(30000) });
  if (r.ok) return { tag_name: (await r.json()).tag_name };
  if (r.status !== 403 && r.status !== 429) throw new Error(`HTTP ${r.status}`);
  const p = await fetch(pageUrl, { redirect: 'manual', headers: { 'user-agent': 'omniAI-installer' }, signal: AbortSignal.timeout(30000) });
  const tag = (String(p.headers.get('location') || '').match(/\/releases\/tag\/([^/?#]+)$/) || [])[1];
  if (!tag) throw new Error(`HTTP ${r.status}`);
  return { tag_name: decodeURIComponent(tag) };
}

async function download(url, file) {
  const r = await fetch(url, { headers: { 'user-agent': 'omniAI-installer' }, signal: AbortSignal.timeout(10 * 60000) });
  if (!r.ok) throw new Error(`download failed (HTTP ${r.status}) from ${url}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

const LAUNCHER = `// Starts the omniAI version named in current.txt. Made by the omniAI installer.
'use strict';
const fs = require('fs'), path = require('path');
const v = fs.readFileSync(path.join(__dirname, 'current.txt'), 'utf8').trim();
const server = path.join(__dirname, 'versions', v, 'server.js');
process.env.OMNI_INSTALL_ROOT = __dirname;
globalThis.OMNI_START = true;
// Run server.js as the main program (works with every omniAI version, also ones from before the installer).
process.argv[1] = server;
require('module').runMain();
`;

function desktopDir() {
  if (process.env.OMNI_DESKTOP) return process.env.OMNI_DESKTOP;
  if (IS_WIN) {
    // The real Desktop (it may be in OneDrive).
    try {
      const out = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Desktop'], { encoding: 'utf8' });
      const m = out.match(/REG_(?:EXPAND_)?SZ\s+(.+)/);
      if (m) { const d = m[1].trim().replace(/%([^%]+)%/g, (x, k) => process.env[k] ?? x); if (fs.existsSync(d)) return d; }
    } catch {}
  }
  const d = path.join(os.homedir(), 'Desktop');
  return fs.existsSync(d) ? d : null;
}

// A shortcut that starts omniAI with this Node.js. On Windows: omniAI.cmd on the Desktop and in the Start menu
// (a .cmd only starts node.exe, which is signed, so Smart App Control allows it).
function makeShortcuts() {
  const made = [];
  const launch = path.join(ROOT, 'launch.js');
  if (IS_WIN) {
    const hello = T('Starting omniAI... Keep this window open while you use it; close it to quit.');
    const text = `@echo off\r\n${/[^\x00-\x7f]/.test(hello) ? 'chcp 65001 >nul\r\n' : ''}title omniAI\r\necho ${hello}\r\n"${process.execPath}" "${launch}"\r\nif errorlevel 1 pause\r\n`;
    const places = [desktopDir(), process.env.OMNI_DESKTOP ? null : path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs')].filter(Boolean);
    // An older "omniAI" shortcut (made by hand for the .exe or a git copy) would look the same as the new one
    // but start an old version: move it aside (kept, not deleted) so only one omniAI is on the desktop.
    for (const dir of places) {
      for (const old of ['omniAI.lnk', 'omniAI.url', 'omniAI.exe.lnk']) {
        const f = path.join(dir, old);
        if (!fs.existsSync(f)) continue;
        try {
          const keep = path.join(ROOT, 'old-shortcuts'); fs.mkdirSync(keep, { recursive: true });
          fs.renameSync(f, path.join(keep, `${path.basename(dir)}-${old}`));
          say(`  ✓ Moved your older "${old}" shortcut to ${keep} (it started an old omniAI)`);
        } catch {}
      }
    }
    for (const dir of places) { try { fs.writeFileSync(path.join(dir, 'omniAI.cmd'), text); made.push(path.join(dir, 'omniAI.cmd')); } catch {} }
  } else {
    const sh = path.join(ROOT, 'omniAI.sh');
    fs.writeFileSync(sh, `#!/bin/sh\nexec "${process.execPath}" "${launch}"\n`); fs.chmodSync(sh, 0o755); made.push(sh);
  }
  return made;
}

// The programs omniAI works with. Nothing here can fail the install of omniAI itself.
async function addPrograms(version) {
  let programs;
  try { programs = require(path.join(ROOT, 'versions', version, 'worker', 'programs.js')); } catch { return; } // a version from before this existed
  const set = String(process.env.OMNI_PROGRAMS || '').trim().toLowerCase();
  if (set && !programs.WHICH.includes(set)) say(`  OMNI_PROGRAMS should be ${programs.WHICH.join(', ')}; using none.`);
  let which = set ? (programs.WHICH.includes(set) ? set : 'none') : process.env.OMNI_NO_START ? 'none' : 'core';
  if (which === 'none') return;
  const npm = programs.npmOf(IS_WIN ? `"${path.join(path.dirname(process.execPath), 'npm.cmd')}"` : 'npm');
  const missing = programs.list({ npm }).filter((p) => !p.installed);
  if (!set && missing.some((p) => p.id === 'ollama' && p.install) && process.stdin.isTTY) {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout });
    const a = await new Promise((ok) => { rl.on('close', () => ok('')); rl.question('\n  ' + T('Also install Ollama? It is a free AI that runs on this computer, without an account (a big download, over 1 GB). [y/N]') + ' ', ok); });
    rl.close();
    if (/^\s*(?:y|s|是|好|要)/i.test(a)) which = 'all';
  }
  if (!missing.some((p) => which === 'all' || !p.big)) return say('  ✓ The programs omniAI works with are already here');
  say('\n  Now the programs omniAI works with, each from its own maker. Say Yes each time Windows asks.');
  const r = programs.installMissing(which, { say, npm });
  if (r.failed.length) say(`\n  Not installed: ${r.failed.map((p) => p.label).join(', ')}. omniAI works without them; try again any time with Connect AIs › Install everything missing.`);
}

(async () => {
  say('\n  omniAI installer\n  ───────────────');
  fs.mkdirSync(ROOT, { recursive: true });
  let zip = process.env.OMNI_INSTALL_ZIP;
  if (!zip) {
    // OMNI_INSTALL_VERSION (companies): install this exact version (e.g. 0.8.9) instead of the latest.
    const pin = String(process.env.OMNI_INSTALL_VERSION || '').trim().replace(/^v/, '');
    if (pin && !/^\d+\.\d+\.\d+$/.test(pin)) stop(`OMNI_INSTALL_VERSION must look like 0.8.9 (it is "${pin}").`);
    say(pin ? `  Installing the version set by your organization: ${pin}` : '  Finding the latest version…');
    const rel = pin ? { tag_name: 'v' + pin } : await latestTag().catch((e) => stop(`Could not reach GitHub (${e.message}). Check your internet connection and try again.`));
    say(`  Downloading omniAI ${rel.tag_name}…`);
    zip = path.join(os.tmpdir(), `omniAI-${rel.tag_name}-${Date.now()}.zip`);
    await download(`https://codeload.github.com/${REPO}/zip/refs/tags/${rel.tag_name}`, zip);
  }
  let version;
  try { version = await installZip(zip); } catch (e) { stop(`Install failed: ${e.message}. Your previous omniAI (if any) was not changed.`); }
  learnLanguage(version);
  const cur = path.join(ROOT, 'current.txt');
  const before = fs.existsSync(cur) ? fs.readFileSync(cur, 'utf8').trim() : '';
  if (before && before !== version) fs.writeFileSync(path.join(ROOT, 'previous.txt'), before);
  fs.writeFileSync(path.join(ROOT, 'launch.js'), LAUNCHER);
  fs.writeFileSync(cur, version);
  const shortcuts = makeShortcuts();
  say(`  ✓ omniAI ${version} installed in ${ROOT}`);
  for (const s of shortcuts) say(`  ✓ Shortcut: ${s}`);
  try { await addPrograms(version); } catch (e) { say(`  Could not install the other programs (${e.message}). omniAI works; use Connect AIs to add them.`); }
  say('\n  From now on: double-click "omniAI" on your Desktop. Updates: click the version number in the app → Update now.');
  if (process.env.OMNI_NO_START) return;
  say('  Starting omniAI… your browser opens it. Keep this window open while you use omniAI; close it to quit.\n');
  require(path.join(ROOT, 'launch.js'));
})().catch((e) => stop(e.message));
