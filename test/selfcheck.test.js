// 🔎 omniAI finds its own faults in its log: repeated ones together, the person's own sign-ins and limits left out.
const test = require('node:test');
const assert = require('node:assert');
const { readProblems } = require('../worker/selfcheck.js');
const { reviewSaysReady } = require('../public/lib.js');
const now = Date.parse('2027-01-10T00:00:00Z'), L = (day, rest) => `2027-01-${day}T10:00:00.000Z ${rest}`;

test('repeated problems are one line, newest version first; sign-ins, limits and old lines are left out', () => {
  const r = readProblems([
    L('01', 'start v0.8.1 linux port 3000'), L('02', 'server-error "TypeError: old one"'), 'not a log line', '',
    L('05', 'start v0.8.33 win32 port 3000'),
    L('06', 'reply-error claude account "claude failed: exit 3 in run 1234"'), L('07', 'reply-error claude account "claude failed: exit 4 in run 99"'), L('07', 'task-error chatgpt "cannot read \\"a.js\\""'),
    L('08', 'reply-error chatgpt account "codex is not signed in. Open Connect AIs"'), L('08', 'reply-error claude account "You have hit your usage limit"'), L('08', 'make-failed mk-1 "ComfyUI is not open."'),
    L('08', 'make-failed mk-0123456789abcdef "KSampler: Value not in list"'), L('09', 'page-error "x.login is not a function (line 5)"'), L('09', 'git-push-failed "x"'),
  ].join('\n'), { now, version: '0.8.33', label: (id) => ({ claude: 'Claude', chatgpt: 'ChatGPT' }[id]), clean: (s) => s.replace('a.js', '~') });
  assert.deepStrictEqual(r.problems.map((p) => [p.title, p.count, p.old]), [['Claude could not answer', 2, false], ['An error on omniAI’s page', 1, false], ['🎨 Make did not finish', 1, false], ['ChatGPT failed in a project task', 1, false], ['omniAI itself had an error', 1, true]]);
  assert.match(r.problems[0].detail, /run 99/); assert.strictEqual(r.problems[3].detail, 'cannot read "~"'); assert.strictEqual(r.problems[4].version, '0.8.1'); assert.strictEqual(r.yours, 3);
  assert.deepStrictEqual(readProblems('', { now }), { problems: [], yours: 0 }); assert.strictEqual(readProblems(L('01', 'server-error "x"'), { now: now + 30 * 864e5 }).problems.length, 0, 'older than two weeks');
  assert.deepStrictEqual(readProblems(L('09', 'constructor x') + '\n' + L('09', 'reply-error'), { now }).problems, []);
});

test('a review counts as "ready" only when it says so', () => {
  for (const t of ['Ready to ship.', 'LGTM', '**Approved**', 'No required fixes.', 'Required fixes: none', 'No blocking issues, ship it', '**Required fixes:** None. Small idea: rename x.']) assert.strictEqual(reviewSaysReady(t), true, t);
  for (const t of ['Not ready to ship', 'You must fix the name.', 'Required fixes: rename x', 'Ready to ship after this required fix: y', "Don't merge", 'No required fixes in a.js, but do not ship: b.js is broken', 'disapproved', '', null]) assert.strictEqual(reviewSaysReady(t), false, String(t));
});

test('tools that fail and build steps that change nothing are listed too (v0.8.37)', () => {
  const t = new Date().toISOString(), r = readProblems(`${t} start v0.8.37\n${t} tool-error chatgpt playwright browser_navigate: Error: msedge is not found\n${t} no-change ollama\n`, { version: '0.8.37' });
  assert.deepStrictEqual(r.problems.map((p) => p.title).sort(), ['chatgpt had trouble with the shared tool playwright', 'ollama got a build step and changed no files']);
});
