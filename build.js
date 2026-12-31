// Builds single-file omniAI programs for Windows, macOS and Linux with Bun.
// Usage: bun build.js   (output in dist/)
const fs = require('fs');
const { execFileSync } = require('child_process');
fs.mkdirSync('dist', { recursive: true });
const html = fs.readFileSync('public/index.html', 'utf8');
const lib = fs.readFileSync('public/lib.js', 'utf8');
fs.writeFileSync('dist/entry.js', `globalThis.OMNI_HTML = ${JSON.stringify(html)};\nglobalThis.OMNI_LIB = ${JSON.stringify(lib)};\nrequire('../server.js');\n`);
// Tested with Bun 1.5.0 (pinned in .github/workflows/build.yml).
const targets = [
  ['bun-windows-x64', 'omniAI-windows.exe'],
  ['bun-darwin-arm64', 'omniAI-mac-apple-silicon'],
  ['bun-darwin-x64', 'omniAI-mac-intel'],
  ['bun-linux-x64', 'omniAI-linux'],
];
for (const [target, out] of targets) {
  console.log('Building', out);
  execFileSync(process.execPath, ['build', '--compile', `--target=${target}`, 'dist/entry.js', '--outfile', `dist/${out}`], { stdio: 'inherit' });
}
