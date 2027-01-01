// The safe process runner: quoting for Windows cmd.exe, no shell, stopping whole process trees, timeouts.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { escapeArgument, escapeCommand, runSafe, turnInfo, stopTurn, StoppedError, resolveCommand } = require('../worker/process.js');

// A process that ended but was not collected yet (a "zombie") counts as ended.
const alive = (pid) => { try { process.kill(pid, 0); } catch { return false; } try { return !/^State:\s+Z/m.test(fs.readFileSync(`/proc/${pid}/status`, 'utf8')); } catch { return true; } };

test('cmd.exe quoting: quotes, carets and specials cannot break out', () => {
  assert.strictEqual(escapeArgument('a b'), '^"a^ b^"');
  assert.strictEqual(escapeArgument('x" & calc & "'), '^"x\\^"^ ^&^ calc^ ^&^ \\^"^"');
  assert.strictEqual(escapeArgument('100%'), '^"100^%^"');
  assert.strictEqual(escapeArgument('C:\\dir\\'), '^"C:\\dir\\\\^"');
  assert.strictEqual(escapeArgument(''), '^"^"');
  assert.strictEqual(escapeCommand('C:\\Program Files (x86)\\a.cmd'), 'C:\\Program^ Files^ ^(x86^)\\a.cmd');
});

const skip = process.platform === 'win32' ? 'uses POSIX shell scripts' : false;

test('no shell: text with ; | $() reaches the program unchanged', { skip }, async () => {
  const r = await runSafe('printf', ['%s', 'a; rm -rf / | $(whoami) `id`'], { timeoutMs: 5000 });
  assert.strictEqual(r.out, 'a; rm -rf / | $(whoami) `id`');
  assert.ok(resolveCommand('printf'));
  await assert.rejects(runSafe('definitely-not-a-program-xyz', []), /Could not start/);
});

test('Stop Turn ends the app and everything it started; progress is visible while it runs', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-proc-'));
  const script = path.join(dir, 'slow.sh');
  fs.writeFileSync(script, `#!/bin/sh\necho step one\nsleep 60 & echo $! > "${dir}/child"\nwait\n`, { mode: 0o755 });
  const p = runSafe(script, [], { timeoutMs: 60000, turnId: 'turn-abc123', label: 'slow' });
  await new Promise((r) => setTimeout(r, 400));
  const info = turnInfo('turn-abc123');
  assert.strictEqual(info.label, 'slow');
  assert.match(info.tail, /step one/);
  assert.strictEqual(info.last, 'step one', 'the newest line, for the progress line');
  const child = Number(fs.readFileSync(path.join(dir, 'child'), 'utf8'));
  assert.ok(alive(child));
  assert.ok(stopTurn('turn-abc123'));
  await assert.rejects(p, StoppedError);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!alive(child), 'the helper process was ended too');
  assert.strictEqual(turnInfo('turn-abc123'), null);
});

test('timeouts end the whole tree and say so', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-proc-'));
  const script = path.join(dir, 'hang.sh');
  fs.writeFileSync(script, `#!/bin/sh\nsleep 60 & echo $! > "${dir}/child"\nwait\n`, { mode: 0o755 });
  await assert.rejects(runSafe(script, [], { timeoutMs: 500, label: 'hang' }), /hang timed out/);
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(!alive(Number(fs.readFileSync(path.join(dir, 'child'), 'utf8'))));
});

test('the progress line never shows omniAI\'s own prompt that an app prints back', { skip }, async () => {
  const p = runSafe('sh', ['-c', 'printf "reading %s\\n" files; cat; sleep 1'], { input: 'You are the IMPLEMENTER of this task.\nDo it well.', timeoutMs: 5000, turnId: 'turn-echo01', label: 'x' });
  await new Promise((r) => setTimeout(r, 400));
  assert.strictEqual(turnInfo('turn-echo01').last, 'reading files');
  await p;
});
