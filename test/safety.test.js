// Things that must never go wrong: other people's work, secrets, the exact commit you approve, and your saved data.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const proj = require('../worker/projects.js');
const pub = require('../worker/publish.js');
const { readJson, writeJson } = require('../worker/store.js');
const { runSafe, scrubEnv, stopTurn } = require('../worker/process.js');
const edit = require('../worker/localedit.js');
const skip = process.platform === 'win32' ? 'uses POSIX shell scripts' : false;
const ME = { name: 'Codex (omniAI)', email: 'codex@localhost' };

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-safe-'));
  const g = (dir, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, stdio: 'pipe' }).toString().trim();
  const origin = path.join(root, 'origin.git'), mine = path.join(root, 'mine'), mate = path.join(root, 'mate');
  g(root, 'init', '-q', '--bare', '-b', 'main', origin);
  g(root, 'clone', '-q', origin, mate); g(mate, 'checkout', '-q', '-B', 'main');
  fs.writeFileSync(path.join(mate, 'a.txt'), 'one\n'); g(mate, 'add', '-A'); g(mate, 'commit', '-qm', 'start'); g(mate, 'push', '-q', 'origin', 'main');
  g(root, 'clone', '-q', origin, mine);
  proj.init({ dataDir: () => path.join(root, 'data'), projectsDir: () => path.join(root, 'projects'), log: () => {} });
  const push = (f, text) => { fs.writeFileSync(path.join(mate, f), text); g(mate, 'add', '-A'); g(mate, 'commit', '-qm', f); g(mate, 'push', '-q', 'origin', 'main'); };
  return { root, g, origin, mine, push };
}
async function newTask(s) {
  const p = await proj.addLocalProject(s.mine);
  const t = await proj.createTask(p.id, { title: 'T' });
  proj.setImplementer(t.id, 'chatgpt'); await proj.setPhase(t.id, 'implement');
  const w = (f, x) => fs.writeFileSync(path.join(proj.getTask(t.id).worktree, f), x);
  return { p, id: t.id, w };
}

test('restoring a checkpoint from before "Update from base" never undoes teammates\' work', async () => {
  const s = setup(); const { id, w } = await newTask(s);
  w('mine.txt', 'x\n'); const cp = await proj.checkpoint(id, 'mine', ME);
  s.push('upstream.txt', 'theirs\n');
  assert.strictEqual((await proj.syncFromBase(id)).changed, true);
  await proj.restore(id, cp);
  await proj.setPhase(id, 'review', ME);
  const t = proj.getTask(id);
  assert.strictEqual(s.g(t.worktree, 'diff', '--name-status', t.baseSha, 'HEAD'), 'A\tmine.txt');
  assert.strictEqual(s.g(t.worktree, 'diff', '--name-status', 'origin/main...HEAD'), 'A\tmine.txt', 'the pull request holds only this task\'s file');
});

test('the gate: a changed test command, or a commit that moved while the tests ran, is not "passed"', { skip }, async () => {
  const s = setup(); const { id, w } = await newTask(s);
  w('mine.txt', 'x\n'); proj.setTestCmd(id, 'true'); await proj.setPhase(id, 'review', ME);
  await proj.runTests(id);
  assert.strictEqual((await pub.target(id)).gate, 'passed');
  proj.setTestCmd(id, 'false');
  assert.strictEqual((await pub.target(id)).gate, 'not-run');
  proj.setTestCmd(id, 'sleep 1'); await proj.setPhase(id, 'implement');
  const running = proj.runTests(id);
  await new Promise((r) => setTimeout(r, 300));
  w('mine.txt', 'broken\n'); await proj.setPhase(id, 'review', ME);
  await running;
  assert.strictEqual((await pub.target(id)).gate, 'not-run');
});

test('a different push address is refused; the secret check sees everything', async () => {
  const s = setup(); const { id, w } = await newTask(s);
  const key = 'AKIA' + 'ABCDEFGHIJKLMNOP';
  w('.gitattributes', 'hidden.txt -diff\n'); w('hidden.txt', key + '\n'); w('big.txt', 'line of text\n'.repeat(200000)); w('zz.txt', key + '\n'); w('.env', 'A=1\n');
  s.g(s.mine, 'config', 'diff.mnemonicPrefix', 'true');
  await proj.setPhase(id, 'review', ME);
  let t = await pub.target(id);
  assert.deepStrictEqual(t.secrets.map((x) => x.file).sort(), ['.env', 'hidden.txt', 'zz.txt']);
  s.g(s.mine, 'config', 'remote.origin.pushurl', path.join(s.root, 'evil.git'));
  t = await pub.target(id);
  await assert.rejects(pub.approve(id, t), /send pushes to a different address/);
});

test('a damaged file never wipes your tasks: the backup is used and the damaged file kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-store-')), f = path.join(dir, 'tasks.json');
  assert.deepStrictEqual(readJson(f, []), []);
  writeJson(f, [1]); writeJson(f, [1, 2]);
  fs.writeFileSync(f, '[1, 2'); // cut off
  assert.deepStrictEqual(readJson(f, [], { ok: Array.isArray }), [1]);
  assert.ok(fs.readdirSync(dir).some((n) => /damaged/.test(n)));
  writeJson(f, [1, 3]);
  assert.deepStrictEqual(readJson(f, []), [1, 3]);
});

test('AIs get a made-up GitHub token, never yours', () => {
  const s = setup(); void s;
  const env = scrubEnv({ GH_TOKEN: 'real', GITHUB_TOKEN: 'real', ...proj.aiEnv() }).env;
  assert.match(env.GH_TOKEN, /no-github-access/); assert.match(env.GITHUB_TOKEN, /no-github-access/);
  assert.strictEqual(scrubEnv({ GH_TOKEN: 'real' }).env.GH_TOKEN, undefined);
});

test('a program left running in the background does not hold up the turn, and Stop ends it', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-bg-'));
  const t0 = Date.now();
  const r = await runSafe('sh', ['-c', `(sleep 20; echo late > "${dir}/late") & echo done`], { timeoutMs: 30000, turnId: 'turn-bg0001' });
  assert.match(r.out, /done/); assert.strictEqual(r.code, 0);
  assert.ok(Date.now() - t0 < 6000, 'answered about two seconds after the program ended');
  const p = runSafe('sh', ['-c', 'sleep 20 & exit 0'], { timeoutMs: 30000, turnId: 'turn-bg0002' });
  setTimeout(() => stopTurn('turn-bg0002'), 500);
  await assert.rejects(p, /Stopped/);
});

test('accents and emoji survive long output', async () => {
  const r = await runSafe(process.execPath, ['-e', 'process.stdout.write("añ🎉é".repeat(60000))']);
  assert.ok(!r.out.includes('\ufffd')); assert.strictEqual(r.out, 'añ🎉é'.repeat(60000));
});

test('Ollama\'s edits work on files with Windows line endings, and keep them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-crlf-'));
  fs.writeFileSync(path.join(dir, 'a.js'), 'one\r\ntwo\r\nthree\r\n');
  const r = edit.applyFileBlocks(dir, [{ op: 'edit', path: 'a.js', pairs: [{ search: 'one\ntwo\n', replace: 'one\n2\n' }] }]);
  assert.deepStrictEqual(r.refused, []);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'), 'one\r\n2\r\nthree\r\n');
  edit.applyFileBlocks(dir, [{ op: 'write', path: 'a.js', content: 'x\ny\n' }]);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'), 'x\r\ny\r\n');
});
