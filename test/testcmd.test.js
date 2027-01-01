// Test commands must never look passed when they failed. Runs on Linux AND on real Windows (see build.yml and publish.yml):
// up to v0.8.26, Windows turned `node -e "process.exit(1)"` into harmless text that ended with 0.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { runShell, shellPlan } = require('../worker/process.js');
const proj = require('../worker/projects.js');

const CASES = [
  ['node -e "process.exit(1)"', 1, 'quiet failure'],
  ['node -e "process.exit(0)"', 0, 'quiet pass'],
  ['node -e "process.exit(7)"', 7, 'another exit code'],
  ['node "check me.js" "two words"', 3, 'quoted file and argument'],
  ['node -e "process.exit(0)" && node -e "process.exit(4)"', 4, 'the second of two commands fails'],
  ['definitely-not-a-command-xyz', null, 'a command that does not exist'],
];
const CHECK = 'process.exit(process.argv[2] === "two words" ? 3 : 9);\n';

test('the exit code of a test command is the real one, quotes and all', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni tests-')); // a folder with a space, like "My Projects"
  fs.writeFileSync(path.join(dir, 'check me.js'), CHECK);
  for (const [cmd, code, what] of CASES) {
    const r = await runShell(cmd, { cwd: dir, timeoutMs: 30000 });
    if (code === null) assert.notStrictEqual(r.code, 0, what); else assert.strictEqual(r.code, code, `${what}: ${cmd}`);
  }
});

test('omniAI records the same result for a task, and says when there was no output', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-testcmd-'));
  const repo = path.join(root, 'repo');
  fs.mkdirSync(repo);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: repo, stdio: 'pipe' });
  g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'check me.js'), CHECK); g('add', '-A'); g('commit', '-qm', 'start');
  proj.init({ dataDir: () => path.join(root, 'data'), projectsDir: () => path.join(root, 'projects'), log: () => {} });
  const p = await proj.addLocalProject(repo);
  const t = await proj.createTask(p.id, { title: 'Exit codes' });
  for (const [cmd, code, what] of CASES) {
    proj.setTestCmd(t.id, cmd);
    const r = (await proj.runTests(t.id)).tests;
    assert.strictEqual(r.passed, code === 0, `${what}: ${cmd}`);
    if (code !== null) { assert.strictEqual(r.code, code); assert.strictEqual(r.quiet, true); }
  }
});

test('Windows: cmd.exe gets the command exactly as typed', () => {
  const [, args, opts] = shellPlan('node -e "process.exit(1)"', { ComSpec: 'cmd.exe' }, true);
  assert.deepStrictEqual(args, ['/d', '/s', '/c', '"node -e "process.exit(1)""']);
  assert.strictEqual(opts.windowsVerbatimArguments, true);
});

test('old Windows results for commands with quotes no longer count as proof', () => {
  assert.strictEqual(proj.untrusted({ passed: true }, 'node -e "process.exit(1)"', true), true);
  assert.strictEqual(proj.untrusted({ passed: true, runner: 2 }, 'node -e "process.exit(1)"', true), false);
  assert.strictEqual(proj.untrusted({ passed: true }, 'npm test', true), false);
  assert.strictEqual(proj.untrusted({ passed: true }, 'node -e "process.exit(1)"', false), false);
});
