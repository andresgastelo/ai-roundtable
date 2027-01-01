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

test('usage limits are recognised and the resume time is read from the message', () => {
  const { limitInfo } = require('../server.js');
  const now = new Date(2026, 11, 31, 13, 0, 0).getTime();
  const min = (r) => Math.round((r.retryAt - now) / 60000);
  assert.strictEqual(limitInfo('codex failed (exit 1): connection refused', now), null);
  assert.strictEqual(limitInfo('claude failed (exit 1): not logged in', now), null);
  assert.strictEqual(min(limitInfo("You've hit your usage limit. Try again in 2 hours 13 minutes.", now)), 134);
  assert.strictEqual(min(limitInfo('Quota exceeded for model. Please retry in 41.2s.', now)), 2);
  assert.strictEqual(min(limitInfo('Claude AI usage limit reached|' + Math.floor((now + 3600e3) / 1000), now)), 61);
  assert.strictEqual(min(limitInfo('5-hour limit reached ∙ resets 3pm', now)), 121);
  assert.strictEqual(min(limitInfo('You hit your limit · resets 9am', now)), 20 * 60 + 1, 'a time that already passed today means tomorrow');
  assert.strictEqual(min(limitInfo('429 Too Many Requests', now)), 16, 'no time given: try again in 15 minutes');
  assert.strictEqual(min(limitInfo('RESOURCE_EXHAUSTED', now)), 16);
});

test('omniAI notes (like a pause for a usage limit) reach every AI', () => {
  const h = [{ user: 'build it', replies: { gemini: 'done' }, order: ['claude', 'gemini'], notes: ['Claude hit its usage limit, so Gemini took over its part.'] }];
  const msgs = buildMessages('claude', h, 'next', {});
  assert.match(msgs[0].content, /\[omniAI note\]:\nClaude hit its usage limit, so Gemini took over/);
});

test('creative tools: the AIs get instructions only for tools that are on and installed', () => {
  const bin = path.join(__dirname, 'fixtures', 'bin');
  process.env.PATH = bin + path.delimiter + process.env.PATH;
  // Point at the stand-ins directly, so a real Blender, Unreal or Meshy on this computer (or Windows, which
  // won't run extension-less files from PATH) can't change the result.
  process.env.UNREAL_EDITOR_PATH = path.join(bin, 'blender'); // any existing file stands in for the editor
  process.env.BLENDER_PATH = path.join(bin, 'blender');
  process.env.MESHY_CLI = path.join(bin, 'meshy');
  const { toolGuide } = require('../server.js');
  const all = toolGuide({ meshy: true, blender: true, unreal: true, meshyCredits: 25 });
  assert.match(all, /meshy"? make "[^"]+" -o assets\/models\/barrel\.glb --max-credits 25/);
  assert.match(all, /blender"? --background --factory-startup --python tools\/your_script\.py --python-exit-code 1/);
  // v0.8.17: existing Meshy models first, files kept in the project, spending as the user chose.
  assert.match(all, /tasks list --page-size 30 --format json/);
  assert.match(all, /download <task-id> -o assets\/models\/<name>\/ --workspace \./);
  assert.match(all, /as it sees fit, at most 25 credits per model/);
  assert.match(toolGuide({ meshy: true, meshyMode: 'ask' }), /wait for the user's OK/);
  assert.match(all, /-unattended -nosplash -nullrhi/);
  assert.match(all, /-run=pythonscript -script=/);
  assert.match(all, /PythonScriptPlugin/);
  assert.doesNotMatch(toolGuide({ meshy: true }), /Blender|Unreal/);
  assert.match(toolGuide({ meshy: true, meshyCredits: 99999 }), /--max-credits 500/, 'credit cap has a ceiling');
  assert.strictEqual(toolGuide({}), '');
  delete process.env.UNREAL_EDITOR_PATH; delete process.env.BLENDER_PATH; delete process.env.MESHY_CLI;
});

test('the AIs are told which command lines this computer has, and about the user\'s own assets folder', async () => {
  const { findCommandLines, commandLineGuide, assetsGuide, assetInventory } = require('../server.js');
  const cl = await findCommandLines();
  assert.ok(cl.list.some((c) => c.id === 'node' && c.version === process.version));
  if (process.platform !== 'win32') assert.ok(cl.list.some((c) => c.id === 'bash'), JSON.stringify(cl.list));
  const g = commandLineGuide();
  assert.match(g, /COMMAND LINES on the user's computer \((Windows|Linux|macOS)\): .*Node\.js/);
  assert.match(g, /prefer Python or Node\.js/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-assets-'));
  fs.mkdirSync(path.join(dir, 'models')); fs.mkdirSync(path.join(dir, '.secret'));
  fs.writeFileSync(path.join(dir, 'models', 'llama.glb'), 'x'); fs.writeFileSync(path.join(dir, 'grass.png'), 'x'); fs.writeFileSync(path.join(dir, '.secret', 'k'), 'x'); fs.writeFileSync(path.join(dir, 'desktop.ini'), 'x');
  const inv = assetInventory(dir);
  assert.deepStrictEqual([inv.total, inv.sample.sort()], [2, ['grass.png', 'models/llama.glb']], 'hidden folders are skipped');
  const a = assetsGuide({ assetsDir: dir });
  assert.match(a, /THE USER'S OWN ASSETS .* 2 files/);
  assert.match(a, /- models\/llama\.glb/);
  assert.match(a, /never change, move or delete/);
  assert.strictEqual(assetsGuide({ assetsDir: os.homedir() }), '', 'not the whole home folder');
  assert.strictEqual(assetsGuide({ assetsDir: 'relative/path' }), '');
});

test('AI app errors are cleaned up and explained', () => {
  const { explainFailure } = require('../server.js');
  const g = explainFailure('gemini', 'Terminal with at least 256-color support is recommended for a better visual experience. Ripgrep is not available. Falling back to GrepTool. An unexpected critical error occurred: This client is no longer supported for Gemini Code Assist for individuals. To continue...');
  assert.match(g, /^Google no longer lets personal Google accounts use the Gemini app[\s\S]*Antigravity[\s\S]*Gemini Neon/);
  const n = explainFailure('/usr/bin/codex', 'Ripgrep is not available. Falling back to GrepTool.\nError: connection refused');
  assert.strictEqual(n, 'codex failed: Error: connection refused');
  assert.match(explainFailure('claude', 'Error: Not logged in'), /^claude is not signed in\. Open 🔌 Connect AIs/);
});

test('every AI is told what omniAI is and what it may do this turn, plus the pinned brief', () => {
  const p = systemPrompt('gemini', ['gemini', 'chatgpt'], 'Be brief', { brief: 'Repo: andresgastelo/omniai-sandbox', turn: 'chat' });
  assert.match(p, new RegExp(`omniAI ${require('../package.json').version.replace(/\./g, '\\.')}`));
  assert.match(p, /📁 Projects/);
  assert.match(p, /plain chat: no files/);
  assert.match(p, /say which omniAI feature would let you do it/);
  assert.match(p, /PINNED BRIEF[^]*andresgastelo\/omniai-sandbox/);
  assert.match(systemPrompt('gemini', [], '', { turn: 'task' }), /Projects task/);
  assert.doesNotMatch(systemPrompt('gemini', [], ''), /PINNED BRIEF/);
});

test('messages carry the sender name; trimmed history says so', () => {
  const msgs = buildMessages('claude', [{ user: 'hi', by: 'Alfred', replies: { claude: 'hey' } }], 'next', {}, 'Sam');
  assert.match(msgs[0].content, /^\[User: Alfred\]:/);
  assert.match(msgs.at(-1).content, /\[User: Sam\]:\nnext/);
  assert.match(buildMessages('claude', [], 'x', {})[0].content, /^\[User\]:/);
  const many = Array.from({ length: 40 }, (_, i) => ({ user: `u${i}`, replies: {} }));
  assert.match(buildMessages('claude', many, 'last', {})[0].content, /10 oldest rounds of this chat are not shown/);
});

test('--version prints the version and quits (the updater uses it to prove a new version can start)', () => {
  const out = require('node:child_process').execFileSync(process.execPath, [require('node:path').join(__dirname, '..', 'server.js'), '--version'], { encoding: 'utf8', timeout: 20000, env: { ...process.env, OPEN_BROWSER: '0' } });
  assert.strictEqual(out.trim(), require('../package.json').version);
});

test('diagnostics are safe to paste in a public bug report', () => {
  const { shareable } = require('../server.js');
  const os = require('node:os');
  const t = shareable(`start ${os.homedir()}/projects/x token=abcdef123456 ghp_${'a'.repeat(36)} sk-ant-${'b'.repeat(20)}`);
  assert.ok(!t.includes(os.homedir()));
  assert.match(t, /~\/projects\/x/);
  assert.doesNotMatch(t, /abcdef123456|ghp_a|sk-ant-b/);
});

test('after other AIs\' replies, each AI is told it is now its own turn; copied replies are recognised', () => {
  const { copiedFrom } = require('../server.js');
  const last = buildMessages('ollama', [], 'Tabs or spaces?', { claude: 'Spaces.' }).at(-1).content;
  assert.match(last, /Spaces\.[\s\S]*Now it is your turn, Ollama/);
  assert.doesNotMatch(buildMessages('ollama', [], 'Hi', {}).at(-1).content, /your turn/);
  const long = 'I would use spaces here because every editor shows them the same way and the linter can check it for the whole team.';
  assert.strictEqual(copiedFrom(long + ' ', { claude: long }), 'claude');
  assert.strictEqual(copiedFrom('Tabs are better for people who need a wider indent, since each person can set the width they can read.', { claude: long }), '');
  assert.strictEqual(copiedFrom('Yes.', { claude: 'Yes.' }), '', 'short answers may be the same');
});
