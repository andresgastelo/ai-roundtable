#!/usr/bin/env node
// Stand-in for Meshy's command line (@meshy-ai/cli 1.2): same answers as the real one gave against a local server.
// Its journal, tasks and a log of every call are in $FAKE_MESHY. A file named "mode" there makes it misbehave.
const fs = require('fs'), path = require('path');
const dir = process.env.FAKE_MESHY, a = process.argv.slice(2), f = (n) => path.join(dir, n);
const rd = (n, d) => { try { return JSON.parse(fs.readFileSync(f(n), 'utf8')); } catch { return d; } };
let mode = ''; try { mode = fs.readFileSync(f('mode'), 'utf8').trim(); } catch {}
const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : a.find((x) => x.startsWith(n + '='))?.slice(n.length + 1); };
fs.appendFileSync(f('calls'), JSON.stringify(a) + '\n');
const out = (result, error = null, code = 0) => { fs.writeSync(1, JSON.stringify({ schema_version: 'meshy.cli/v2', ok: !error, result, error }, null, 2)); process.exit(code); };
const cmd = a.slice(0, 2).join(' ');
if (cmd === 'auth status') out({ authenticated: true });
if (a[0] === 'make') out({ dry_run: true, estimated_credits: mode === 'dear' ? 60 : 30 });
if (cmd === 'balance get') out({ balance: mode === 'poor' ? 4 : 120 });
if (cmd === 'operations show') { const o = rd('ops', {})[a[2]]; if (o) out({ operation: o }); out(null, { code: 'not_found', message: 'no operation' }, 5); }
if (/^(text|image)-to-3d create$/.test(cmd)) {
  const id = opt('--operation-id'), ops = rd('ops', {});
  if (ops[id]) out({ task: null, submission: { state: 'accepted', task_id: ops[id].task_id, replayed: true } });
  if (mode === 'refuse') out({ task: null, submission: { state: 'rejected' } }, { code: 'credit', message: 'returned 402: Payment Required' }, 9);
  const task_id = `task-${Object.keys(ops).length + 1}`, tasks = rd('tasks', {});
  ops[id] = { state: 'accepted', task_id }; tasks[task_id] = { polls: 0, formats: opt('--target-formats').split(',') };
  fs.writeFileSync(f('ops'), JSON.stringify(ops)); fs.writeFileSync(f('tasks'), JSON.stringify(tasks));
  if (mode === 'cut') { fs.writeSync(2, 'connection lost'); process.exit(10); } // it started, but the answer never came back
  out({ task: { id: task_id, status: 'PENDING' }, submission: { state: 'accepted', task_id } });
}
if (cmd === 'tasks get') {
  const tasks = rd('tasks', {}), t = tasks[a[2]]; t.polls++; fs.writeFileSync(f('tasks'), JSON.stringify(tasks));
  if (mode === 'slow') out({ task: { id: a[2], status: 'IN_PROGRESS', progress: 40 } });
  if (mode === 'bad') out({ task: { id: a[2], status: 'FAILED', task_error: { message: 'the picture is too dark' } } });
  out({ task: t.polls > 1 ? { id: a[2], status: 'SUCCEEDED', progress: 100, consumed_credits: 30 } : { id: a[2], status: 'IN_PROGRESS', progress: 40 } });
}
if (a[0] === 'download') {
  if (mode === 'nodisk') out(null, { code: 'network', message: 'the download stopped' }, 7);
  const o = opt('-o'), t = rd('tasks', {})[a[1]];
  for (const x of t.formats) fs.writeFileSync(path.join(o, `model.${x}`), x === 'obj' ? 'v 0 0 0\nv 1 0 0\nv 0 2 0\nv 0 0 1\nf 1/1 3/1 2/1\nf 1 2 4\nf 1 4 3\nf -3 -2 -1\n' : 'x');
  fs.writeFileSync(path.join(o, 'thumbnail.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  fs.writeFileSync(path.join(o, 'meta.json'), '{}');
  out({ downloads: { state: 'complete' } });
}
if (cmd === 'inspect model') out({ geometry: { triangles: 12345 }, bounds: { size: { x: 1, y: 2, z: 1 } } });
if (cmd === 'print analyze') out({ task: { output: { printability: { is_printable: true } } } });
if (cmd === 'mesh prepare-print') { const h = Number(opt('--height-mm')) / 2; fs.writeFileSync(opt('-o'), fs.readFileSync(a[2], 'utf8').replace(/^v (.*)$/gm, (_, v) => 'v ' + v.split(' ').map((n) => n * h).join(' '))); out({}); }
if (a[0] === 'view') out({ url: 'http://127.0.0.1:1' });
out(null, { code: 'usage', message: 'unknown command ' + a.join(' ') }, 2);
