// Checks that the options omniAI gives Claude Code and Codex still exist in their newest versions.
// Needs no sign-in: it reads each app's --help. Run in the publish workflow (with the newest apps from npm):
//   node test/cli-compat.js <path to claude> <path to codex>
// If a vendor renames or removes an option, the release stops here with the name of the option, instead of
// people finding out when their AI stops answering. Keep these lists in step with callCli() in server.js.
'use strict';
const { spawnSync } = require('node:child_process');

const NEEDS = {
  'Claude Code': { help: ['--help'], flags: ['-p', '--output-format', '--no-session-persistence', '--strict-mcp-config', '--permission-mode', '--tools', '--add-dir', '--allowedTools', '--model', '--effort'],
    sub: [[['auth', '--help'], ['login', 'logout', 'status']]] },
  Codex: { help: ['exec', '--help'], flags: ['--skip-git-repo-check', '--ephemeral', '--sandbox', '-s', '--output-last-message', '-o', '--config', '-c', '--cd', '-C', '--model', '-m', '--effort', '--image', '-i'],
    sub: [[['login', '--help'], ['status']]] },
};

function helpText(exe, args) {
  const r = spawnSync(exe, args, { encoding: 'utf8', timeout: 60000, shell: process.platform === 'win32' });
  return `${r.stdout || ''}\n${r.stderr || ''}`;
}
const has = (text, flag) => new RegExp(`(^|[\\s,\\[])${flag.replace(/[-]/g, '\\-')}([\\s,=<\\]]|$)`, 'm').test(text);

const [claude, codex] = process.argv.slice(2);
const exes = { 'Claude Code': claude || 'claude', Codex: codex || 'codex' };
let bad = 0;
for (const [app, need] of Object.entries(NEEDS)) {
  const exe = exes[app];
  const version = helpText(exe, ['--version']).trim().split('\n')[0];
  const text = helpText(exe, need.help);
  const missing = need.flags.filter((f) => !has(text, f));
  for (const [args, words] of need.sub) {
    const t = helpText(exe, args);
    for (const w of words) if (!new RegExp(`^\\s+${w}\\b`, 'm').test(t)) missing.push(`${args[0]} ${w}`);
  }
  if (missing.length) { bad++; console.error(`✗ ${app} ${version}: omniAI uses options this version no longer has: ${missing.join(', ')}`); }
  else console.log(`✓ ${app} ${version}: every option omniAI uses is there (${need.flags.length} options, sign-in commands)`);
  if (app === 'Codex' && /-c, --config[^\n]*\n\s*Deprecated/i.test(text)) console.log('  note: Codex marks -c/--config as deprecated (omniAI uses -c approval_policy="never" for reviewers); it still works.');
}
if (bad) { console.error('\nUpdate callCli() in server.js for the new options, then release.'); process.exit(1); }
console.log('Claude Code and Codex compatibility check passed.');
