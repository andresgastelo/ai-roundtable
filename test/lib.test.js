// Unit tests for public/lib.js (formatting, @mentions, export).
const test = require('node:test');
const assert = require('node:assert');
const { parseMentions, renderMarkdown, chatTitle, findChats, spoken, chatToMarkdown, parsePlan, slugify } = require('../public/lib.js');

test('@mentions pick who replies; aliases work; @all means everyone', () => {
  assert.deepStrictEqual(parseMentions('@claude what do you think?'), ['claude']);
  assert.deepStrictEqual(parseMentions('hey @GPT and @gemini, compare'), ['chatgpt', 'gemini']);
  assert.deepStrictEqual(parseMentions('@meta @muse'), ['muse']);
  assert.deepStrictEqual(parseMentions('@all please'), []);
  assert.deepStrictEqual(parseMentions('email me at a@claude.com'), []);
  assert.deepStrictEqual(parseMentions('no mentions here'), []);
});

test('AI text can never inject HTML', () => {
  const html = renderMarkdown('<img src=x onerror=alert(1)> **bold** <script>alert(2)</script>');
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(html, /&lt;img/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.doesNotMatch(renderMarkdown('[x](javascript:alert(1))'), /href="javascript/);
});

test('formats headings, lists, code and links', () => {
  const html = renderMarkdown('# Title\n\n- one\n- two\n\n1. first\n\n```\nconst a = 1 < 2;\n```\n\nSee [docs](https://example.com) and `code`.');
  assert.match(html, /<h3>Title<\/h3>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<ol><li>first<\/li><\/ol>/);
  assert.match(html, /<pre><code>const a = 1 &lt; 2;<\/code><\/pre>/);
  assert.match(html, /<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer">docs<\/a>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(renderMarkdown('_Note:_ fine, but snake_case_name stays'), /<em>Note:<\/em> fine, but snake_case_name stays/);
});

test('chat titles are short', () => {
  assert.strictEqual(chatTitle('  hello   world '), 'hello world');
  assert.ok(chatTitle('x'.repeat(100)).length <= 41);
});

test('export includes the user and every reply, and marks discussions', () => {
  const chat = { title: 'T', history: [
    { user: 'Q?', replies: { claude: 'A1', chatgpt: null }, order: ['claude', 'chatgpt'] },
    { user: 'DISC', replies: { gemini: 'G2' }, order: ['gemini'] },
  ] };
  const md = chatToMarkdown(chat, { claude: 'Claude', gemini: 'Gemini' }, { DISCUSS: 'DISC' });
  assert.match(md, /\*\*You:\*\*\n\nQ\?/);
  assert.match(md, /\*\*Claude:\*\*\n\nA1/);
  assert.match(md, /The AIs reply to each other/);
  assert.match(md, /\*\*Gemini:\*\*\n\nG2/);
});

test('team plan: reads the task list from the lead reply', () => {
  const reply = 'Plan: a canvas game.\n\n```json\n{"tasks":[{"who":"claude","task":"Game loop"},{"who":"Gemini","task":"Art"},{"who":"bob","task":"x"}]}\n```';
  assert.deepStrictEqual(parsePlan(reply, ['claude', 'gemini']), [{ who: 'claude', task: 'Game loop' }, { who: 'gemini', task: 'Art' }]);
  assert.deepStrictEqual(parsePlan('Sure! {"tasks":[{"who":"chatgpt","task":"Sound"}]}', ['chatgpt']), [{ who: 'chatgpt', task: 'Sound' }]);
  assert.strictEqual(parsePlan('no plan here', ['claude']), null);
  assert.strictEqual(parsePlan('```json\n{"tasks":[{"who":"x","task":"y"}]}\n```', ['claude']), null);
});

test('project folder names are safe', () => {
  assert.strictEqual(slugify('Make a Space Shooter game!'), 'make-a-space-shooter-game');
  assert.strictEqual(slugify('Juego de fútbol ⚽'), 'juego-de-futbol');
  assert.strictEqual(slugify('../../etc'), 'etc');
  assert.strictEqual(slugify('!!!'), 'project');
});

test('@mentions reach extra accounts by their name', () => {
  const extra = { brother: 'claude:brother', 'claude-brother': 'claude:brother' };
  assert.deepStrictEqual(parseMentions('@brother and @gemini, thoughts?', extra), ['claude:brother', 'gemini']);
  assert.deepStrictEqual(parseMentions('@claude-brother hi', extra), ['claude:brother']);
  assert.deepStrictEqual(parseMentions('@claude hi', extra), ['claude']);
  assert.deepStrictEqual(parseMentions('email me@brother.com'), [], 'not a mention without a space before @');
});

test('attached files: which AI can read which kind', () => {
  const { fileKind, canRead } = require('../public/lib.js');
  assert.strictEqual(fileKind('a.PNG', ''), 'image');
  assert.strictEqual(fileKind('r.pdf', 'application/pdf'), 'pdf');
  assert.strictEqual(fileKind('deck.pptx', ''), 'office');
  assert.strictEqual(fileKind('song.mp3', 'audio/mpeg'), 'audio');
  assert.strictEqual(fileKind('data.csv', 'text/csv'), 'text');
  assert.strictEqual(fileKind('x.zip', 'application/zip'), 'other');
  assert.ok(canRead('chatgpt', 'account', 'office'), 'documents are read out for everyone');
  assert.ok(canRead('claude', 'account', 'pdf'));
  assert.ok(!canRead('chatgpt', 'account', 'pdf'));
  assert.ok(canRead('gemini', 'account', 'video'));
  assert.ok(!canRead('claude', 'api', 'pdf'));
  assert.ok(canRead('claude', 'api', 'image'));
  assert.ok(!canRead('ollama', 'local', 'pdf'));
  assert.ok(canRead('ollama', 'local', 'image') && canRead('ollama', 'local', 'image', true) && !canRead('ollama', 'local', 'image', false), 'only a model known not to see pictures is left out');
  assert.match(require('../public/lib.js').aiStatus('ollama', { installed: true, signedIn: false, notRunning: true }).text, /Not running/);
});

test('a discussion reply that adds nothing counts as a pass (so the discussion can end early)', () => {
  const { isPass } = require('../public/lib.js');
  for (const t of ['PASS', 'pass.', '**PASS**', 'Nothing new to add.', 'I have nothing further to add.']) assert.ok(isPass(t), t);
  for (const t of ['', 'I agree with Gemini, but the SQL is wrong: use JOIN.', 'Nothing to add on style, but the loop never ends.', 'Use a Map here, it is faster than an object for frequent deletes.']) assert.ok(!isPass(t), t);
});

test('aiStatus: one wording for Connect AIs, the start-up window and diagnostics', () => {
  const { aiStatus } = require('../public/lib.js');
  assert.strictEqual(aiStatus('claude', { installed: true, signedIn: false }).text, 'Needs sign-in');
  assert.strictEqual(aiStatus('chatgpt', { installed: true, signedIn: true }).text, '✓ Connected');
  assert.strictEqual(aiStatus('ollama', { installed: false, hasKey: false }).text, 'Not installed');
  assert.strictEqual(aiStatus('ollama', { installed: true, signedIn: false }).text, 'Needs a model');
  assert.strictEqual(aiStatus('gemini', { installed: false, retired: true, viaAntigravity: true }).text, '✓ Runs through Antigravity');
  assert.strictEqual(aiStatus('antigravity', { installed: true, signedIn: null }).cls, 'warn', 'can\'t tell is never shown as connected');
  assert.strictEqual(aiStatus('muse', undefined).text, 'Not installed');
});

test('a team plan shows as a readable task list, not raw JSON (Muse, v0.8.18)', () => {
  const { planForDisplay } = require('../public/lib.js');
  const text = 'Plan: simple canvas game.\n```json\n{"tasks":[{"who":"antigravity","task":"Copy rock.png into assets/mine"},{"who":"chatgpt","task":"Write game.js"}]}\n```';
  const out = planForDisplay(text, (id) => ({ antigravity: 'Antigravity', chatgpt: 'ChatGPT' })[id]);
  assert.doesNotMatch(out, /"tasks"/);
  assert.match(out, /\*\*Task list\*\*\n1\. \*\*Antigravity\*\*: Copy rock\.png into assets\/mine\n2\. \*\*ChatGPT\*\*: Write game\.js/);
  assert.strictEqual(planForDisplay('no plan here'), 'no plan here');
  assert.match(planForDisplay('x {"tasks":[{"who":"a","task":"t"}]}'), /1\. \*\*a\*\*: t/);
  assert.strictEqual(planForDisplay('```json\n{"tasks": broken}\n```'), '```json\n{"tasks": broken}\n```');
});

test('✍ project prompt goes before the typed text and can be folded away again', () => {
  const omni = require('../public/lib.js');
  const m = omni.withPrompt('  Use TypeScript.\nKeep it short. ', 'Add a login page');
  assert.strictEqual(m, '[Project prompt]\nUse TypeScript.\nKeep it short.\n[/Project prompt]\n\nAdd a login page');
  assert.deepStrictEqual(omni.splitPrompt(m), { prompt: 'Use TypeScript.\nKeep it short.', typed: 'Add a login page' });
  assert.strictEqual(omni.withPrompt('', 'hi'), 'hi');
  assert.deepStrictEqual(omni.splitPrompt('[Project prompt] typed by hand'), { prompt: '', typed: '[Project prompt] typed by hand' });
});

test('numbered answers keep their numbers; tables and code inside lists are drawn', () => {
  assert.strictEqual(renderMarkdown('1. a\n   - x\n2. b\n\n3. c'), '<ol><li>a</li></ol><ul><li>x</li></ul><ol start="2"><li>b</li></ol><ol start="3"><li>c</li></ol>');
  assert.match(renderMarkdown('| A | B |\n|---|---|\n| 1 | <b> |\n\nafter'), /<th>A<\/th><th>B<\/th>.*<td>1<\/td><td>&lt;b&gt;<\/td>.*<\/table><p>after<\/p>/);
  assert.match(renderMarkdown('1. run\n   ```js\n   x()\n   ```\n2. ok'), /<pre><code>x\(\)<\/code><\/pre><ol start="2">/);
  assert.strictEqual(renderMarkdown('a | b'), '<p>a | b</p>');
});
test('@ollama and @codex ask only those AIs', () => {
  assert.deepStrictEqual(parseMentions('@ollama my secret'), ['ollama']);
  assert.deepStrictEqual(parseMentions('@codex build it'), ['chatgpt:codex']);
});

test('findChats: every word must be there, in the title or a message, whatever the accents and capitals', () => {
  const chats = [{ title: 'Viaje a Perú', history: [{ user: 'hotel?', replies: { claude: 'Cusco has many' } }] }, { title: 'Taxes', history: [] }];
  assert.deepStrictEqual(findChats(chats, 'peru CUSCO').map((c) => c.title), ['Viaje a Perú']);
  assert.strictEqual(findChats(chats, ' ').length, 2); assert.strictEqual(findChats(chats, 'peru taxes').length, 0);
});

test('spoken: reads the words, not the marks, code or addresses', () => { assert.strictEqual(spoken('## Hi\n**Bold** and [a link](https://x.dev)\n```js\nx()\n```'), 'Hi\n Bold and a link\n (code)'); });
const lib = require('../public/lib.js');

test('@names with a space, joined or in another alphabet; an AI by itself is never taken for an account (v0.8.46)', () => {
  const names = { 'free-ai': 'custom:free-ai', 'gemini-work': 'gemini:work', 小明: 'custom:x' }, p = (t) => lib.parseMentions(t, names);
  for (const t of ['@Free AI hi', '@freeai', '@free-ai, ok', 'hey @FREE AI: go']) assert.deepStrictEqual(p(t), ['custom:free-ai'], t);
  assert.deepStrictEqual(p('@gemini work on it'), ['gemini']); assert.deepStrictEqual(p('@gemini-work go'), ['gemini:work']); assert.deepStrictEqual(p('@小明你好'), ['custom:x']);
  assert.deepStrictEqual(p('@claude @Free AI @gemini x'), ['claude', 'custom:free-ai', 'gemini']); for (const t of ['@Free AIs', 'mail a@free ai', '@constructor']) assert.deepStrictEqual(p(t), [], t);
});
test('code on the same line as the ``` is shown, never an empty box (v0.8.46)', () => {
  const box = '<pre><code>&lt;think&gt;keep-me&lt;/think&gt;</code></pre>';
  for (const t of ['```<think>keep-me</think>```', '```\n<think>keep-me</think>\n```', '```<think>keep-me</think>\n```', '```html <think>keep-me</think>\n```']) assert.strictEqual(lib.renderMarkdown(t), box, t);
  for (const t of ['```js\na\n```', '```js title=x\na\n```', '```c++ \na\n```']) assert.strictEqual(lib.renderMarkdown(t), '<pre><code>a</code></pre>', t);
});
test('the chat shows the names of files, not the raw blocks (v0.8.46)', () => {
  assert.strictEqual(lib.planForDisplay('Here:\n<<<FILE a/b.js\ncode\n>>>\n<<<EDIT c.js\n<<<<<<< SEARCH\nx\n=======\ny\n>>>>>>> REPLACE\n>>>\n<<<DELETE d.js>>>\nbye'), 'Here:\n📄 `a/b.js`\n📄 `c.js`\n🗑 `d.js`\nbye');
  assert.strictEqual(lib.planForDisplay('<<<FILE cut.js\nhalf a fi'), '📄 `cut.js`');
});
test('a reviewer’s last VERDICT line decides; anything with a condition is not ready (v0.8.46)', () => {
  const r = lib.reviewSaysReady;
  for (const t of ['Nothing must fix here, blocking issues were fixed.\n**VERDICT: ready to ship**', 'VERDICT: not ready\nlater:\nVerdict: Ready to ship.']) assert.ok(r(t), t);
  for (const t of ['looks good to me\nVERDICT: not ready', 'VERDICT: ready to ship once the test is fixed', 'VERDICT: "ready to ship" or "not ready"', 'VERDICT: ready?\nVERDICT: no']) assert.ok(!r(t), t);
});
