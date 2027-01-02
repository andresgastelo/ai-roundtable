// ⚡ Save tokens: what is shortened, and above all what is never lost.
const test = require('node:test'), assert = require('node:assert');
const { shorten, cut, wantsTools } = require('../worker/saver.js');
const long = 'This is one sentence about llamas. '.repeat(60);

test('the newest question and everything said about it stay word for word', () => {
  const last = [{ kind: 'user', user: long, replies: { a: long } }, { kind: 'discuss', replies: { a: long, b: 'PASS' } }];
  assert.deepStrictEqual(shorten([{ kind: 'user', user: 'old', replies: { a: 'x' } }, ...last]).slice(1), last);
  assert.deepStrictEqual(shorten(last), last); assert.deepStrictEqual(shorten([]), []);
});
test('an older question keeps its final answer, not the discussion that led to it', () => {
  const h = [{ kind: 'user', user: 'Which city?', replies: { a: 'Lima', b: 'Cusco' } }, { kind: 'discuss', replies: { a: 'maybe Cusco', b: 'PASS' } }, { kind: 'consolidate', replies: { b: 'Go to Cusco in May.' } }, { kind: 'user', user: 'now?', replies: {} }];
  const [old, now] = shorten(h); assert.strictEqual(old.user, 'Which city?'); assert.deepStrictEqual(Object.keys(old.replies), ['b']); assert.match(old.replies.b, /final answer.*Go to Cusco in May\.$/); assert.strictEqual(now.user, 'now?');
});
test('without a final answer each reply is kept in short, marked as shortened; the saved chat itself does not change', () => {
  const h = [{ kind: 'user', user: 'q', replies: { a: long, b: 'PASS', c: 'short' } }, { kind: 'user', user: 'n', replies: {} }], copy = JSON.stringify(h), [o] = shorten(h);
  assert.ok(o.replies.a.length < 460 && /shortened to save tokens/.test(o.replies.a)); assert.strictEqual(o.replies.c, 'short'); assert.ok(!('b' in o.replies)); assert.strictEqual(JSON.stringify(h), copy);
});
test('cut never leaves half a code block', () => { const c = cut('Use this. ' + '```js\n' + 'let x = 1;\n'.repeat(80) + '```', 300); assert.strictEqual((c.match(/```/g) || []).length % 2, 0); assert.match(c, /code left out/); });
test('shared tools are attached when a message may need them, in English or Spanish', () => {
  for (const m of ['open example.com in the browser', 'what does https://x.dev say', 'busca en la página', 'use words to look', 'latest price of gold']) assert.ok(wantsTools(m, ['words']), m);
  for (const m of ['write a haiku', 'what is 2+2?', 'mejora este poema']) assert.ok(!wantsTools(m, ['playwright']), m);
});

test('the words that ask for short answers cost less than they save (v0.8.46)', () => {
  const s = require('../worker/saver.js'); assert.ok(s.STYLE.length < 220, String(s.STYLE.length)); assert.ok(s.STYLE_SMALL.length < 30); assert.match(s.STYLE, /Never shorten code/);
});
