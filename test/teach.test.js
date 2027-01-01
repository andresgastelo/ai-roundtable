// Courses on request: recognised without a button, one teacher, and the outline survives ⚡ Save tokens.
const test = require('node:test'), assert = require('node:assert');
const { course, guide } = require('../worker/teach.js'), { shorten } = require('../worker/saver.js'), { buildMessages } = require('../server.js');
test('asking to be taught is enough; building things and plain questions are not a course', () => {
  for (const t of ['teach me how to work with Python', 'Teach me about environmental science', 'build a networking course that will help me pass cisco exams or network+ exams', 'i want to learn how to play the guitar', 'help me study for the Network+ exam', 'enséñame a tocar guitarra', 'quiero aprender inglés', 'create a 4 week Spanish course']) assert.ok(course([], t), t);
  for (const t of ['what is Python?', 'build a course website', 'make a game', 'run the tests', 'of course', 'fix the failing exam page', 'plan a golf course trip', 'get the code to pass all the unit tests', 'make a game with lessons', 'build an app for the course']) assert.ok(!course([], t), t);
  assert.ok(course([{ kind: 'user', user: 'teach me chess', replies: {} }], 'continue'), 'the course goes on'); assert.ok(!course([{ kind: 'discuss', user: '(teach me)', replies: {} }], 'hi'));
});
test('one AI teaches and the others check; alone it just teaches', () => {
  assert.match(guide('Claude', 'Claude', true), /YOU are the teacher[\s\S]*📍/); const o = guide('Gemini', 'Claude', true); assert.match(o, /Claude is the teacher[\s\S]*PASS/); assert.ok(!/📍/.test(o)); assert.ok(!/other AIs/.test(guide('Claude', 'Claude', false)));
});
test('with Save tokens the course outline stays complete after many lessons', () => {
  const outline = 'Outline. ' + Array.from({ length: 12 }, (_, i) => `Lesson ${i + 1}: topic number ${i + 1} with some words about it.`).join('\n'), h = [{ kind: 'user', user: 'teach me chess', replies: { claude: 'Three questions. ' + 'x '.repeat(300) } }, { kind: 'user', user: 'beginner', replies: { claude: outline } }, ...Array.from({ length: 9 }, () => ({ kind: 'user', user: 'continue', replies: { claude: 'lesson '.repeat(300) } }))];
  const text = JSON.stringify(buildMessages('gemini', h, 'continue', {}, '', true)); assert.ok(text.includes('Lesson 12: topic number 12')); assert.ok(text.length < JSON.stringify(h).length / 2);
  assert.ok(!JSON.stringify(shorten(h)).includes('Lesson 12: topic number 12'), 'without it the outline would be cut');
});
