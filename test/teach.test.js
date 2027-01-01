// Courses on request: recognised without a button, one teacher, and the outline survives ⚡ Save tokens.
const test = require('node:test'), assert = require('node:assert');
const { course, guide, offer } = require('../worker/teach.js'), { shorten } = require('../worker/saver.js'), { buildMessages } = require('../server.js');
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
test('a question about a job ends with the offer of a course, once; "yes" starts it', () => {
  for (const t of ['How do I become an electrician?', 'What skills do I need for a data analyst job?', 'I have a job interview at a bank tomorrow, any tips?', '¿Qué necesito para ser enfermera?', '怎么才能成为一名护士？', 'What does a software engineer do?', 'I want to be a pilot', 'How do I write a cover letter?', 'how do I get promoted?', '我想当厨师']) assert.ok(offer([], t), t);
  for (const t of ['My cron job fails, why?', 'good job!', 'Who was Steve Jobs?', 'How does the job queue work?', 'teach me to be a nurse', 'How do I become a better cook?', 'what does this compiler do?', 'How does a database work?', 'write a story about a pilot', 'act as a teacher']) assert.ok(!offer([], t), t);
  const h = [{ kind: 'user', user: 'How do I become an electrician?', replies: { claude: 'Like this. 📚 I can build a course.' } }, { kind: 'discuss', user: '(discuss)', replies: { gemini: 'PASS' } }];
  assert.ok(!offer(h, 'What is the salary of an electrician?'), 'offered once'); assert.ok(course(h, 'yes please')); assert.ok(course(h, 'sí')); assert.ok(course(h, '好的')); assert.ok(!course(h, 'no thanks')); assert.ok(!course([{ user: 'a', replies: { claude: 'b' } }], 'yes'));
  assert.ok(course([...h, { kind: 'user', user: 'yes', replies: { claude: 'Lesson 1' } }], 'my answer is 4'), 'the course goes on');
});
