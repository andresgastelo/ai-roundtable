// 🚀 omniAI releases its own updates: every check stands between a change and the people who use omniAI.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createRelease, GUARDED, newer, findPersonal } = require('../worker/release.js'), { reviewSaysReady } = require('../public/lib.js');
const SHA = 'a'.repeat(40);
function setup(x = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-')), said = [], state = { released: '1.0.0', runs: [], n: 0 };
  fs.writeFileSync(path.join(dir, 'package.json'), `{\n  "name": "x",\n  "version": "${x.version || '1.0.1'}"\n}\n`); fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), x.notes ?? '## 1.0.1 — today\n- fixed\n');
  const t = { id: 't', projectId: 'p', worktree: dir, baseSha: 'b', base: 'main', branch: 'omni/fix', candidateSha: SHA, implementer: 'claude', reviews: x.reviews || [{ by: 'chatgpt', sha: SHA, text: 'Looks good. Ready to ship.' }] };
  const proj = { getTask: () => t, getProject: () => ({ path: dir }), update: (id, f) => { f(t); return t; }, git: async (d, a) => a.includes('--text') ? { code: 0, out: x.diff || '', err: '' } : a.at(-1) === 'package.json' ? { code: 0, out: '--- a/package.json\n+++ b/package.json\n-  "version": "1.0.0",\n+  "version": "1.0.1",\n' + (x.pkg || ''), err: '' } : ({ code: 0, out: x.files ?? 'M\tserver.js\n', err: '' }) };
  const target = async () => ({ repo: x.repo || 'o/omni', sha: SHA, ready: x.ready ?? true, gate: x.gate || 'passed', pushProblem: '', secrets: x.secrets || [] });
  const publisher = { target, saysReady: reviewSaysReady, approve: async (id, now) => { said.push('approve ' + now.sha.slice(0, 3)); }, publish: async () => { said.push('push'); return { pr: { number: 7, url: 'https://pr/7' } }; } };
  const gh = async (a) => {
    const s = a.join(' '), ok = (out) => ({ code: 0, out, err: '' });
    if (/permissions/.test(s)) return ok(x.may ?? 'true');
    if (a[0] === 'workflow') { said.push(`run ${a[2]} on ${a[6]}`); state.runs.unshift({ id: ++state.n, status: 'completed', conclusion: x.fails === a[2] ? 'failure' : 'success', head_sha: a[6] === 'main' ? 'm' : SHA, html_url: 'https://run/' + state.n }); if (a[2] === 'publish.yml' && x.fails !== a[2]) state.released = '1.0.1'; return ok(''); }
    if (/\/runs\?/.test(s)) return ok(JSON.stringify(state.runs));
    if (a[1] === 'merge') { said.push('merge ' + a.at(-1).slice(0, 3)); return ok(''); }
    if (a[1] === 'view') return ok('mergedsha\n');
    if (/releases\/tags\/v1\.0\.1/.test(s)) return state.released === '1.0.1' ? ok('https://release/v1.0.1\n') : { code: 1, out: '', err: 'not found' };
    return { code: 1, out: '', err: 'unexpected ' + s };
  };
  return { t, said, x, dir, r: createRelease({ repo: 'o/omni', gh, proj, publisher, latest: async () => 'v' + state.released, personal: async () => ['SAMS-PC', 'user'], pollMs: 1 }) };
}
test('by itself: push, tests on GitHub, merge of exactly that commit, publish, done', async () => {
  const s = setup({ files: 'M\tpackage.json\nM\tserver.js\n' }); await s.r.start('t', { auto: true });
  assert.deepStrictEqual(s.said, ['approve aaa', 'push', 'run build.yml on omni/fix', 'merge aaa', 'run publish.yml on main']); assert.strictEqual(s.r.status('t').stage, 'done'); assert.strictEqual(s.r.status('t').url, 'https://release/v1.0.1');
});
test('nothing leaves the computer when a check fails', async () => {
  for (const [x, why] of [[{ gate: 'failed' }, /tests failed/], [{ gate: 'not-run' }, /not passed/], [{ gate: 'no-tests' }, /not passed/], [{ ready: false }, /handed off/], [{ secrets: [{ file: 'a.js' }] }, /a\.js/], [{ version: '1.0.0' }, /higher/], [{ notes: '' }, /CHANGELOG/], [{ files: '' }, /Nothing was changed/], [{ diff: '+++ b/WORKLOG.md\n+Tested on SAMS-PC by the owner' }, /personal[\s\S]*WORKLOG\.md/], [{ repo: 'someone/else' }, /own code/], [{ may: 'false' }, /may not change/]]) {
    const s = setup(x); await s.r.start('t'); assert.match(s.r.status('t').error, why, JSON.stringify(x)); assert.deepStrictEqual(s.said, [], JSON.stringify(x));
  }
});
test('by itself it stops for what needs a person; your own click may go on', async () => {
  for (const [x, why] of [[{ files: 'M\tworker/release.js\n' }, /safe/], [{ files: 'M\t.github/workflows/publish.yml\n' }, /safe/], [{ files: 'D\ttest/x.test.js\n' }, /removes tests/], [{ files: 'M\tpackage.json\n', pkg: '-    "test": "node --test"\n+    "test": "echo ok"\n' }, /beyond the version/], [{ reviews: [] }, /No other AI/], [{ reviews: [{ by: 'claude', sha: SHA, text: 'Ready to ship.' }] }, /No other AI/], [{ reviews: [{ by: 'gemini', sha: SHA, text: '1. Must fix: it crashes.' }] }, /Not every reviewer/], [{ reviews: [{ by: 'gemini', sha: 'old', text: 'Ready to ship.' }] }, /No other AI/]]) {
    const s = setup(x); await s.r.start('t', { auto: true }); assert.match(s.r.status('t').error, why); assert.deepStrictEqual(s.said, []);
    await s.r.start('t'); assert.strictEqual(s.r.status('t').stage, 'done', JSON.stringify(x));
  }
});
test('failed tests on GitHub: not merged. Failed publishing: nobody gets it, and Release goes on from there without pushing again', async () => {
  const a = setup({ fails: 'build.yml' }); await a.r.start('t'); assert.match(a.r.status('t').error, /did not pass/); assert.ok(!a.said.some((x) => /merge|publish/.test(x)));
  const b = setup({ fails: 'publish.yml' }); await b.r.start('t'); assert.match(b.r.status('t').error, /Nobody got this update/); b.x.fails = ''; b.said.length = 0; await b.r.start('t'); assert.deepStrictEqual(b.said, ['run publish.yml on main']); assert.strictEqual(b.r.status('t').stage, 'done');
});
test('one release at a time; the next version number is given before building; an unfinished one is not shown as running', async () => {
  const s = setup({ version: '1.0.0' }); assert.strictEqual(await s.r.bump('t'), '1.0.1'); assert.match(fs.readFileSync(path.join(s.dir, 'package.json'), 'utf8'), /"version": "1\.0\.1"\n/); assert.strictEqual(await s.r.bump('t'), '1.0.1');
  const p = s.r.start('t'); assert.throws(() => s.r.start('t'), /already/); await p;
  s.t.release = { stage: 'tests' }; assert.strictEqual(s.r.status('t').stage, 'failed');
  assert.ok(newer('0.10.0', '0.9.9') && !newer('1.0.0', '1.0.0')); for (const f of ['.github/workflows/x.yml', 'install/install.cmd', 'worker/publish.js', 'worker/gitsafe.js']) assert.ok(GUARDED.test(f), f); assert.ok(!GUARDED.test('public/index.html'));
});
test('personal words are found in what is added, as whole words; common names are not personal', () => {
  const d = '+++ b/a.md\n+Hello Sam Example!\n+++ b/b.md\n+Samantha and the user\n-Sam Example\n+++ b/c.js\n+// C:\\Users\\samx\\app'; assert.deepStrictEqual(findPersonal(d, ['sam example', 'user', '', 'samx', 'Al']), ['a.md', 'c.js']); assert.deepStrictEqual(findPersonal('+++ b/x\n+J. (Bob) Ñandú', ['ñandú']), ['x']);
});
