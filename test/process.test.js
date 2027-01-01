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
  const q = runSafe('sh', ['-c', 'printf "mcp: %s/%s (completed)\\n" playwright browser_snapshot; sleep 1'], { timeoutMs: 5000, turnId: 'turn-echo02', label: 'x' });
  await new Promise((r) => setTimeout(r, 400)); assert.strictEqual(turnInfo('turn-echo02').last, 'using playwright: browser snapshot', 'in plain words'); await q;
});

// Also runs on Windows in CI, where starting and ending programs works differently.
test('after a crash: what the dead omniAI left running is ended; programs that only share a number, or belong to an omniAI that still runs, are not', { timeout: 90000 }, async () => {
  const { endLeftovers, startedAt } = require('../worker/process.js'), { spawn } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-crash-')), file = path.join(dir, 'running.json'), pidFile = path.join(dir, 'pid');
  const read = () => JSON.parse(fs.readFileSync(file, 'utf8')), until = async (f) => { for (let i = 0; i < 300; i++) { try { if (f()) return true; } catch {} await new Promise((r) => setTimeout(r, 50)); } return false; };
  const ai = `require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000)`;
  // On Windows the way npm's apps start: a .cmd file that starts node. The .cmd ends with omniAI, node does not.
  const win = process.platform === 'win32', js = path.join(dir, 'ai.js'), bat = path.join(dir, 'ai.cmd'); fs.writeFileSync(js, ai); fs.writeFileSync(bat, `@"${process.execPath}" "${js}" %*\r\n`);
  const app = spawn(process.execPath, ['-e', `const p = require(${JSON.stringify(path.join(__dirname, '..', 'worker', 'process.js'))}); p.endLeftovers(${JSON.stringify(file)}).then(() => p.runSafe(${JSON.stringify(win ? bat : process.execPath)}, [${JSON.stringify(js)}], { turnId: 'turn-crash1' }))`], { stdio: 'ignore' });
  const bystander = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  try {
    assert.ok(await until(() => fs.existsSync(pidFile) && fs.readFileSync(pidFile, 'utf8') && read().length === 1)); const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    if (!win) assert.strictEqual(read()[0].pid, pid); assert.ok(Math.abs(await startedAt(read()[0].pid) - read()[0].at) < 5000, 'the start time can be read back');
    const other = path.join(dir, 'copy.json'); fs.copyFileSync(file, other);
    assert.strictEqual(await endLeftovers(other), 0, 'its omniAI still runs'); assert.ok(alive(pid));
    app.kill('SIGKILL'); await new Promise((r) => app.once('exit', r)); await new Promise((r) => setTimeout(r, 300)); assert.ok(alive(pid), 'the AI outlives the crash');
    fs.writeFileSync(file, JSON.stringify([...read(), { ...read()[0], pid: bystander.pid, at: Date.now() - 3600000 }, { ...read()[0], pid: process.pid, at: Date.now() - 3600000 }, null, { pid: 'x' }]));
    assert.strictEqual(await endLeftovers(file), 1); assert.ok(await until(() => !alive(pid)), 'ended'); assert.ok(alive(bystander.pid), 'not ours: left alone'); assert.deepStrictEqual(read(), []);
    await runSafe(process.execPath, ['-e', '0'], { turnId: 'turn-crash2' }); assert.deepStrictEqual(read(), [], 'crossed off when it ends by itself');
  } finally { bystander.kill(); app.kill(); }
});

test('Windows leftovers: only what the ended program started while omniAI was alive', () => {
  const { orphansOf } = require('../worker/process.js'), e = { pid: 50, at: 100000 };
  const procs = new Map([[51, { parent: 50, at: 100300 }], [52, { parent: 50, at: 400000 }], [53, { parent: 50, at: 20000 }], [54, { parent: 9, at: 100300 }], [55, { parent: 50, at: 205000 }]]);
  assert.deepStrictEqual(orphansOf(e, procs, 200000), [51, 55], 'not 52: started long after the crash (the number was used again); not 53: older; not 54: another parent');
  procs.set(50, { parent: 1, at: 100200 }); assert.deepStrictEqual(orphansOf(e, procs, 200000), [], 'a living program has that number now, so these are its own');
});
