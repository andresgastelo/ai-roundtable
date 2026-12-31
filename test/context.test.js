// Unit tests: what each AI is sent. Run with `npm test`.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
// A data folder with one extra account (Claude signed in as "Brother"), set before the server code loads.
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-data-'));
fs.writeFileSync(path.join(dataDir, 'accounts.json'), JSON.stringify([{ id: 'claude:brother', provider: 'claude', name: 'Brother' }]));
process.env.OMNI_DATA_DIR = dataDir;
const { buildMessages, newer, systemPrompt } = require('../server.js');

const round = { user: 'Hi', replies: { claude: 'C1', chatgpt: 'G1', gemini: 'M1' }, order: ['claude', 'chatgpt', 'gemini'] };

test('each AI sees every other AI reply exactly once', () => {
  for (const me of ['claude', 'chatgpt', 'gemini']) {
    const all = JSON.stringify(buildMessages(me, [round], 'Next?', {}));
    for (const [id, text] of Object.entries(round.replies)) {
      const count = all.split(text).length - 1;
      assert.strictEqual(count, 1, `${me} should see ${id}'s reply once, saw ${count}`);
    }
  }
});

test('messages alternate user/assistant and end with the user', () => {
  const msgs = buildMessages('gemini', [round, round], 'Q', { claude: 'x' });
  msgs.forEach((m, i) => assert.strictEqual(m.role, i % 2 === 0 ? 'user' : 'assistant'));
  assert.match(msgs.at(-1).content, /\[User\]:\nQ/);
  assert.match(msgs.at(-1).content, /\[Claude said\]:\nx/);
});

test('a listening AI still gets every round it sat out, and knows it was listening', () => {
  const r = { user: 'Hi', replies: { claude: 'C1' }, order: ['claude'] };
  const msgs = buildMessages('gemini', [r], 'Next?', {});
  assert.match(msgs[1].content, /listening and did not reply/);
  assert.match(msgs[2].content, /\[Claude said\]:\nC1/);
});

test('long chats are capped to the most recent rounds', () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ user: `u${i}`, replies: { claude: `c${i}` } }));
  const msgs = buildMessages('claude', many, 'last', {});
  assert.ok(msgs.length <= 2 * 30 + 1);
  assert.match(JSON.stringify(msgs), /u99/);
  assert.doesNotMatch(JSON.stringify(msgs), /"\[User\]:\\nu0"/);
});

test('version comparison', () => {
  assert.ok(newer('0.10.0', '0.9.9'));
  assert.ok(!newer('0.2.0', '0.2.0'));
  assert.ok(!newer('0.1.9', '0.2.0'));
});

// Regression: a quote typo in public/index.html once broke the whole page.
test('the page script is valid JavaScript', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length > 0);
  for (const s of scripts) new vm.Script(s);
});

test('other AIs and the system prompt name extra accounts, e.g. Claude (Brother)', () => {
  const msgs = buildMessages('claude', [], 'hi', { 'claude:brother': 'hello' });
  assert.match(msgs[0].content, /\[Claude \(Brother\) said\]:\nhello/);
  assert.match(systemPrompt('claude:brother', ['claude', 'claude:brother'], ''), /^You are Claude \(Brother\).*assistants: Claude\./);
});
