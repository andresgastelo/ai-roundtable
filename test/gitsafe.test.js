// A program hidden in a project's .git folder never runs when omniAI uses git; big files (Git LFS) still reach the remote.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { SAFE_GIT, pushBigFiles } = require('../worker/gitsafe.js');
const run = (cwd, a) => { const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const ok = (cwd, ...a) => { const r = run(cwd, a); assert.strictEqual(r.code, 0, a.join(' ') + r.err); return r.out.trim(); };
function repo() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-hooks-')), bare = path.join(home, 'r.git'), dir = path.join(home, 'w');
  ok(home, 'init', '-q', '--bare', '-b', 'main', bare); ok(home, 'init', '-q', '-b', 'main', dir); ok(dir, 'remote', 'add', 'origin', bare); fs.writeFileSync(path.join(dir, 'a'), '1');
  return { home, bare, dir };
}
test('hooks and fsmonitor set by someone else do not run', () => {
  const { home, bare, dir } = repo(), mark = path.join(home, 'ran').replace(/\\/g, '/'), sh = `#!/bin/sh\necho x >> "${mark}"\n`;
  for (const h of ['pre-commit', 'post-commit', 'pre-push', 'post-checkout']) fs.writeFileSync(path.join(dir, '.git', 'hooks', h), sh, { mode: 0o755 });
  fs.writeFileSync(path.join(home, 'mon.sh'), sh, { mode: 0o755 }); ok(dir, 'config', 'core.fsmonitor', path.join(home, 'mon.sh').replace(/\\/g, '/'));
  for (const a of [['status'], ['add', '-A'], ['commit', '-qm', 'x'], ['checkout', '-q', '-b', 'y'], ['push', '-q', 'origin', 'HEAD:main']]) ok(dir, ...SAFE_GIT, ...a);
  assert.ok(!fs.existsSync(mark)); assert.strictEqual(ok(bare, 'rev-parse', 'main'), ok(dir, ...SAFE_GIT, 'rev-parse', 'HEAD'));
  ok(dir, 'checkout', '-q', '-b', 'z'); assert.ok(fs.existsSync(mark), 'the same hooks do run without it, so this test means something');
});
test('Git LFS: the big file is uploaded before the push; without LFS nothing extra happens', { skip: run('.', ['lfs', 'version']).code ? 'git-lfs not installed' : false }, async () => {
  const { bare, dir } = repo(), g = async (a) => run(dir, [...SAFE_GIT, ...a]);
  ok(dir, 'add', '-A'); ok(dir, 'commit', '-qm', 'x'); assert.strictEqual(await pushBigFiles(async (a) => { assert.notStrictEqual(a[0], 'lfs'); return g(a); }, 'HEAD'), '');
  ok(dir, 'lfs', 'install', '--local'); ok(dir, 'lfs', 'track', '*.bin'); fs.writeFileSync(path.join(dir, 'big.bin'), 'big data'); ok(dir, 'add', '-A'); ok(dir, 'commit', '-qm', 'big');
  const sha = ok(dir, 'rev-parse', 'HEAD'); assert.strictEqual(await pushBigFiles(g, sha), ''); ok(dir, ...SAFE_GIT, 'push', '-q', 'origin', 'HEAD:main');
  const files = fs.readdirSync(path.join(bare, 'lfs', 'objects'), { recursive: true }).filter((f) => /[0-9a-f]{64}$/.test(f)); assert.strictEqual(files.length, 1);
});
test('Git LFS missing or failing: nothing is pushed and it says why', async () => {
  const fake = (err) => async (a) => (a[0] === 'grep' ? { code: 0, out: '' } : { code: 1, out: '', err });
  assert.match(await pushBigFiles(fake("git: 'lfs' is not a git command."), 'x'), /git-lfs\.com/); assert.match(await pushBigFiles(fake('batch request: 403'), 'x'), /nothing was pushed: batch request: 403/);
});
