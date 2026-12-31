// Release notes for a version: its CHANGELOG section + how to download.
//   node scripts/release-notes.js <version> <exe-primary: true|false>  -> prints the notes
// exe-primary is true only once the .exe is code-signed AND passed a Smart App Control ON test (.github/signing.json).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const INSTALL_LINE = 'curl -fsSLo "%TEMP%\\omniai-install.cmd" https://raw.githubusercontent.com/andresgastelo/ai-roundtable/main/install/install.cmd && "%TEMP%\\omniai-install.cmd"';

function changelogSection(changelog, version) {
  const out = []; let on = false;
  for (const line of changelog.split('\n')) {
    if (line.startsWith('## ')) { if (on) break; on = line.startsWith(`## ${version} `) || line.trim() === `## ${version}`; continue; }
    if (on) out.push(line);
  }
  return out.join('\n').trim();
}

function releaseNotes(version, exePrimary, changelog) {
  const what = changelogSection(changelog, version);
  if (!what) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const node = `Open **Command Prompt** (Start, type cmd) and paste this line:\n\`${INSTALL_LINE}\`\nIt installs Node.js if missing (official, signed), downloads omniAI, makes a desktop shortcut, starts it and opens your browser. Works with Smart App Control on, because it only runs programs Windows trusts. (Paste the line; don't download installer files with your browser: Smart App Control also blocks downloaded .cmd files.) Companies: see ENTERPRISE.md.`;
  const mac = '**Mac / Linux:** download the zip for your computer, unzip it and read START-HERE.txt.';
  const update = 'Already have omniAI? Click **Update now** inside the app. File checksums: SHA256SUMS.txt.';
  const windows = exePrimary
    ? [`**Windows (recommended): omniAI-windows.exe**. The program is code-signed (free signing by SignPath Foundation), so Windows and Smart App Control allow it. Unzip it and read START-HERE.txt.`,
       `**Windows, other way: the Node.js install.** ${node}`, mac]
    : [`**Windows (recommended): the Node.js install.** ${node}`, mac,
       '**omniAI-windows-unsigned.zip / omniAI-windows.exe (not recommended yet):** the program is not code-signed yet, so **Windows Smart App Control may block it** ("Smart App Control blocked an app that may be unsafe"). If it does, use the Node.js install above instead; your chats carry over.'];
  return [what, '', ...windows.flatMap((p) => [p, '']), update].join('\n');
}

module.exports = { releaseNotes, changelogSection, INSTALL_LINE };

if (require.main === module) {
  const [version, primary] = process.argv.slice(2);
  process.stdout.write(releaseNotes(version, primary === 'true', fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8')) + '\n');
}
