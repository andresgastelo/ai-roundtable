// 🧾 Long work writes down where it is, so after a crash omniAI can say where it stopped. Runs on Windows too.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createRunLog } = require('../worker/runlog.js');
const make = (more = {}) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-run-')), file = path.join(dir, 'runs.json'); let at = Date.parse('2027-01-02T10:00:00Z'); const o = { file, version: '1.2.3', clean: (t) => t.replace(/SECRET/g, '<hidden>'), now: () => at, started: at - 1000, ...more }; return { file, log: createRunLog(o), again: (x) => createRunLog({ ...o, ...x }), go: (ms) => { at += ms; }, get at() { return at; } }; };
const step = (x) => ({ id: 'run-0001', kind: 'improve', title: 'Fix it', phase: 'Build', who: 'Gemini', ...x });

test('work that nobody reports on any more is "interrupted"; so is work from before a restart', () => {
  const m = make(); m.log.report(step()); assert.strictEqual(m.log.list()[0].state, 'running'); m.go(60000); m.log.report(step({ phase: 'Review', files: 3, tests: 'tests passed' })); assert.strictEqual(m.log.list()[0].state, 'running');
  assert.strictEqual(m.again({ started: m.at + 1 }).list()[0].state, 'interrupted', 'omniAI started again after the last report'); m.go(91000); const r = m.log.list()[0]; assert.deepStrictEqual([r.state, r.phase, r.files, r.steps.length], ['interrupted', 'Review', 3, 2]);
  m.log.seen(r.id); assert.ok(m.log.list()[0].seen);
});
test('what ended stays ended; only a few are kept; nonsense is refused', () => {
  const m = make(); m.log.report(step()); m.log.report(step({ state: 'failed', error: 'boom' })); m.log.report(step({ phase: 'Late' })); m.go(1e6); const r = m.log.list()[0]; assert.deepStrictEqual([r.state, r.phase, r.error], ['failed', 'Build', 'boom']);
  for (const bad of [null, {}, step({ id: '../x' }), step({ kind: 'other' })]) assert.strictEqual(m.log.report(bad), null); for (let i = 0; i < 30; i++) m.log.report(step({ id: `run-1${String(i).padStart(3, '0')}` })); assert.strictEqual(m.log.list().length, 20);
});
test('the details hold the steps and omniAI’s own log of that time, without secrets', () => {
  const m = make(); m.log.report(step({ step: 'key SECRET' })); m.go(1000); m.log.report(step({ state: 'failed', error: 'SECRET broke' }));
  const t = m.log.details('run-0001', ['2027-01-02T09:00:00.000Z start v1', '2027-01-02T10:00:00.500Z task-error gemini "SECRET gone"', '2027-01-02T11:00:00.000Z later'].join('\n'));
  assert.match(t, /omniAI 1\.2\.3 · Fix it[\s\S]*State: failed[\s\S]*AI: Gemini[\s\S]*task-error gemini/); assert.ok(!/SECRET|start v1|later/.test(t), t); assert.ok(!fs.readFileSync(m.file, 'utf8').includes('SECRET')); assert.strictEqual(m.log.details('nope-nope', ''), '');
});
