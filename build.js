// Builds single-file omniAI programs for Windows, macOS and Linux with Bun.
// Usage: bun build.js   (output in dist/)
const fs = require('fs');
const { execFileSync } = require('child_process');
fs.mkdirSync('dist', { recursive: true });
const html = fs.readFileSync('public/index.html', 'utf8');
const lib = fs.readFileSync('public/lib.js', 'utf8');
const files = Object.fromEntries(['i18n.js', 'lang/es.json', 'lang/zh.json'].map((f) => [f, fs.readFileSync('public/' + f, 'utf8')]));
// OMNI_BUILD_VERSION (tests only): build a program that reports another version, to test updating from it.
const ver = process.env.OMNI_BUILD_VERSION ? `globalThis.OMNI_VERSION = ${JSON.stringify(process.env.OMNI_BUILD_VERSION)};\n` : '';
// OMNI_BUILD_NOSTART (tests only): a program that answers --version but then never starts, to test the automatic rollback.
const nostart = process.env.OMNI_BUILD_NOSTART ? "if (!process.argv.includes('--version')) process.exit(3);\n" : '';
// OMNI_BUILD_OWN (📦 in a task, worker/ownbuild.js): one program for this computer that knows it is someone's own build.
const own = process.env.OMNI_BUILD_OWN ? `globalThis.OMNI_OWN_BUILD = ${JSON.stringify(process.env.OMNI_BUILD_OWN)};\n` : '';
fs.writeFileSync('dist/entry.js', `${ver}${own}${nostart}globalThis.OMNI_HTML = ${JSON.stringify(html)};\nglobalThis.OMNI_LIB = ${JSON.stringify(lib)};\nglobalThis.OMNI_FILES = ${JSON.stringify(files)};\nrequire('../server.js');\n`);
// Tested with Bun 1.5.0 (pinned in .github/workflows/build.yml).
const targets = [
  ['bun-windows-x64', 'omniAI-windows.exe'],
  ['bun-darwin-arm64', 'omniAI-mac-apple-silicon'],
  ['bun-darwin-x64', 'omniAI-mac-intel'],
  ['bun-linux-x64', 'omniAI-linux'],
];
// OMNI_BUILD_ONLY=omniAI-windows.exe builds just that one (comma-separated list).
const only = (process.env.OMNI_BUILD_ONLY || '').split(',').filter(Boolean);
const outDir = process.env.OMNI_BUILD_OUT || 'dist';
fs.mkdirSync(outDir, { recursive: true });
if (own) execFileSync(process.execPath, ['build', '--compile', 'dist/entry.js', '--outfile', `${outDir}/omniAI-my-build${process.platform === 'win32' ? '.exe' : ''}`], { stdio: 'inherit' });
else for (const [target, out] of targets.filter(([, o]) => !only.length || only.includes(o))) {
  console.log('Building', out);
  execFileSync(process.execPath, ['build', '--compile', `--target=${target}`, 'dist/entry.js', '--outfile', `${outDir}/${out}`], { stdio: 'inherit' });
}
