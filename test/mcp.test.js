// 🧰 Shared tools: keys stay with the tool, roles are enforced, and each AI app gets them in its own way. Runs on Windows too.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createMcp, readPaste, pickBrowser, usedTools, withSnapshot } = require('../worker/mcp.js');
const server = path.join(__dirname, '..', 'server.js'), fake = path.join(__dirname, 'fixtures', 'fake-mcp.js');
function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omni mcp-')), file = path.join(dir, 'shared-tools.json'), log = path.join(dir, 'log');
  const m = createMcp({ file, dir, self: [process.execPath, server] });
  const add = (x = {}) => m.add({ text: JSON.stringify({ mcpServers: { Words: { command: process.execPath, args: [fake, log], env: { MY_TOKEN: 's3cret' } } } }), ...x })[0];
  return { dir, file, log, m, add, seen: () => fs.readFileSync(log, 'utf8').trim().split('\n') };
}
// Talks to the gatekeeper the way an AI app does, with exactly the command forApp gives.
async function talk(start, calls, cwd) {
  const c = spawn(start.command, start.args, { stdio: ['pipe', 'pipe', 'pipe'], cwd, env: { ...process.env, OTHER_SECRET_TOKEN: 'mine' } }), got = {}; let b = '', err = '', code = null;
  c.stderr.on('data', (d) => { err += d; }); c.stdout.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const j = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); got[j.id] = j; } }); c.on('exit', (x) => { code = x; }); c.stdin.on('error', () => {});
  const until = async (f) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); };
  for (const [i, x] of [['initialize', { protocolVersion: '2025-06-18' }], ...calls].entries()) { if (code !== null) break; c.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i, method: x[0], params: x[1] || {} }) + '\n'); await until(() => got[i] || code !== null); }
  c.stdin.end(); await until(() => code !== null); c.kill(); return { got, err, code };
}
const startOf = (s, role) => { const r = s.m.forApp('claude', role, s.dir); return JSON.parse(fs.readFileSync(r.args[1], 'utf8')).mcpServers.words; };

test('reads what people paste: full JSON, a part of it, or a command line; addresses and nonsense are refused', () => {
  assert.deepStrictEqual(readPaste('{"mcpServers":{"a":{"command":"npx","args":["-y","x"],"env":{"K":"1"}}}}'), [{ name: 'a', command: 'npx', args: ['-y', 'x'], env: { K: '1' } }]);
  assert.strictEqual(readPaste('"a": {"command": "uvx", "args": ["y"]},')[0].name, 'a'); assert.strictEqual(readPaste('{"command":"z"}')[0].command, 'z');
  assert.deepStrictEqual(readPaste('npx -y @x/files "C:\\My Docs\\a" D:\\b')[0], { name: 'files', command: 'npx', args: ['-y', '@x/files', 'C:\\My Docs\\a', 'D:\\b'], env: {} });
  for (const [t, n] of [['npx -y @playwright/mcp@latest --isolated', 'playwright'], ['npx -y @modelcontextprotocol/server-filesystem /x', 'filesystem'], ['uvx mcp-server-git', 'git'], ['C:\\me@home\\t.exe', 'C:\\me@home\\t.exe']]) assert.strictEqual(readPaste(t)[0].name, n);
  for (const [t, why] of [['', /Paste/], ['{"mcpServers":{', /complete JSON/], ['{"mcpServers":{"a":{"url":"https://x"}}}', /web address/], ['https://x.dev/mcp', /web address/], ['{"mcpServers":{}}', /no tool/], ['{"a":{"command":5}}', /no command/], ['{"a":{"command":"x","env":{"A B":"1"}}}', /not a valid/]]) assert.throws(() => readPaste(t), why, t);
});
test('keys stay with the tool: not on the page, not in what the AI apps get, gone when it is removed', () => {
  const s = setup(), t = s.add({ keys: 'export EXTRA="a b"\nX=1' }); assert.strictEqual(t.id, 'words'); assert.deepStrictEqual(t.keys, ['MY_TOKEN', 'EXTRA', 'X']);
  const given = ['claude', 'chatgpt', 'gemini'].map((a) => { const r = s.m.forApp(a, 'build', s.dir); return JSON.stringify(r) + [r.args[1], r.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH].filter((f) => f && fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')); });
  for (const x of [JSON.stringify(s.m.list()), ...given]) assert.ok(x.includes('words') && !x.includes('s3cret') && !x.includes('a b'), x);
  if (process.platform !== 'win32') assert.strictEqual(fs.statSync(s.file).mode & 0o77, 0, 'only you can read the file');
  assert.strictEqual(s.add().id, 'words-2'); s.m.remove('words'); s.m.remove('words-2'); for (const f of [s.file, s.file + '.bak']) assert.ok(!fs.readFileSync(f, 'utf8').includes('s3cret'), f);
});
test('each AI gets only what its role has; off means off; apps that can not use them get nothing', () => {
  const s = setup(); s.add(); const names = (a, r) => s.m.forApp(a, r, s.dir).names;
  assert.deepStrictEqual([names('claude', 'chat'), names('chatgpt', 'build'), names('gemini', 'build'), names('gemini', 'chat'), names('antigravity', 'chat'), names('muse', 'build')], [['words'], ['words'], ['words'], [], [], []]);
  s.m.set('words', { roles: { review: true, chat: false } }); assert.deepStrictEqual([names('claude', 'chat'), names('claude', 'review')], [[], ['words']]); s.m.set('words', { on: false }); assert.deepStrictEqual(names('claude', 'build'), []);
  assert.deepStrictEqual(s.m.forApp('claude', 'build', s.dir), { args: [], env: {}, names: [] });
});
test('Check starts the tool and says what it can do, or why it does not work', async () => {
  const s = setup(); s.add(); const t = await s.m.check('words'); assert.deepStrictEqual(t.tools.map((x) => [x.name, x.readOnly]), [['lookup', true], ['erase', false]]);
  s.m.add({ text: JSON.stringify({ broken: { command: process.execPath, args: [fake], env: { MCP_BREAK: '1' } } }) }); await assert.rejects(s.m.check('broken'), /stopped right away \(code 3\).*cannot find my database/);
  s.m.add({ text: 'not-a-program-xyz' }); await assert.rejects(s.m.check('not-a-program-xyz'), /not installed|stopped right away|could not start/);
});
test('the gatekeeper: the tool gets its key and none of your others; a builder can use all of it', async () => {
  const s = setup(); s.add(); const r = await talk(startOf(s, 'build'), [['tools/list'], ['tools/call', { name: 'erase' }]]);
  assert.strictEqual(r.got[1].result.tools.length, 2, r.err); assert.match(JSON.stringify(r.got[2]), /llama/); assert.strictEqual(s.seen()[0], 's3cret'.replace(/^/, 'start ') + ' -');
});
test('the gatekeeper: a reviewer sees and uses only read-only parts, and nothing once you turn it off', async () => {
  const s = setup(); s.add(); s.m.set('words', { roles: { review: true } }); const start = startOf(s, 'review');
  const r = await talk(start, [['tools/call', { name: 'erase' }], ['tools/list'], ['tools/call', { name: 'erase' }], ['tools/call', { name: 'lookup' }]]);
  assert.deepStrictEqual(r.got[2].result.tools.map((t) => t.name), ['lookup'], r.err); for (const i of [1, 3]) assert.match(r.got[i].error.message, /read-only/); assert.match(JSON.stringify(r.got[4]), /llama/); assert.ok(!s.seen().some((l) => /erase/.test(l)), 'it never reached the tool');
  s.m.set('words', { on: false }); const off = await talk(start, [['tools/list']]); assert.strictEqual(off.code, 1); assert.match(off.err, /turned off/);
});
test('a browser tool only counts as working when it really opens a page', async () => {
  const cwd = process.cwd(), s = setup(), web = (n, v) => s.m.add({ text: JSON.stringify({ [n]: { command: process.execPath, args: [fake], env: { FAKE_BROWSER: v } } }) });
  web('good', 'ok'); web('bad', 'missing'); process.chdir(s.dir);
  try { assert.strictEqual((await s.m.check('good')).tools.length, 2); await assert.rejects(s.m.check('bad'), /can not open a page: Error: msedge is not found at \(address\)/); assert.strictEqual(s.m.list()[1].tools, null, 'not marked as working'); } finally { process.chdir(cwd); }
  // An AI in a plain chat can not open files: the page's text is in the answer itself. And omniAI knows what was really used.
  assert.deepStrictEqual(s.m.list().map((t) => t.on), [true, false], 'a new tool that does not work is off, so no AI waits for it'); s.m.set('bad', { on: true });
  const start = JSON.parse(fs.readFileSync(s.m.forApp('claude', 'chat', s.dir).args[1], 'utf8')).mcpServers, nav = ['tools/call', { name: 'browser_navigate' }];
  const r = await talk(start.good, [nav, ['tools/call', { name: 'browser_snapshot' }]], s.dir); assert.match(r.got[1].result.content[0].text, /```yaml\n- heading "omniAI browser check"/, r.err);
  await talk(start.bad, [nav], s.dir); assert.deepStrictEqual(usedTools(s.dir), [{ tool: 'good', name: 'browser_navigate', problem: '' }, { tool: 'good', name: 'browser_snapshot', problem: '' }, { tool: 'bad', name: 'browser_navigate', problem: 'Error: msedge is not found at (address)' }]);
  const link = (f) => withSnapshot({ result: { content: [{ type: 'text', text: `- [Snapshot](${f})` }] } }, s.dir).result.content[0].text; for (const f of ['../shared-tools.json', '.playwright-mcp/../shared-tools.json', '.playwright-mcp/gone.yml']) assert.strictEqual(link(f), `- [Snapshot](${f})`, 'only its own page files');
});
test('the same tool is not added twice, and there is one browser tool (v0.8.38)', () => {
  const s = setup(); s.add(); assert.throws(() => s.add(), /already in the list, as “words”/); assert.strictEqual(s.add({ keys: 'OTHER=1' }).id, 'words-2', 'other keys: another account, so allowed');
  s.m.add({ text: 'npx -y @playwright/mcp@latest --isolated --browser msedge' }); assert.throws(() => s.m.add({ text: 'npx -y @playwright/mcp@latest --isolated' }), /already have a browser tool, “playwright”/); assert.strictEqual(s.m.list().length, 3);
});
test('the browser: your default one if the tool can drive it, else one that is installed', () => {
  const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' }, brave = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe', edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const pick = (have, id) => pickBrowser({ platform: 'win32', env, exists: (f) => have.includes(f), defaultId: () => id });
  const b = pick([brave, edge], 'BraveHTML.ABC'); assert.strictEqual(b.name, 'Brave'); assert.deepStrictEqual(readPaste(b.command)[0].args.slice(-2), ['--executable-path', brave]);
  assert.match(pick([brave, edge], 'FirefoxURL-1').command, /--isolated --browser msedge$/); assert.match(pick([brave, edge], 'MSEdgeHTM').command, /msedge$/); assert.strictEqual(pick([brave], '').name, 'Brave'); assert.match(pick([], '').command, /--isolated$/);
});

test('a checked tool starts only when an AI really uses it; its list of tools comes from the last Check', async () => {
  const s = setup(); s.add(); await s.m.check('words'); assert.ok(!('defs' in s.m.list()[0]), 'not sent to the page'); fs.writeFileSync(s.log, '');
  const idle = await talk(startOf(s, 'build'), [['tools/list']], s.dir);
  assert.deepStrictEqual(idle.got[1].result.tools.map((t) => t.name), ['lookup', 'erase']); assert.strictEqual(fs.readFileSync(s.log, 'utf8'), '', 'nothing was started');
  const used = await talk(startOf(s, 'build'), [['tools/list'], ['tools/call', { name: 'erase' }]], s.dir);
  assert.strictEqual(used.got[2].result.content[0].text, 'the word is llama'); const seen = s.seen(); assert.match(seen[0], /^start s3cret -$/); assert.deepStrictEqual(seen.slice(1), ['initialize', 'notifications/initialized', 'tools/call erase']);
});
test('a reviewer still gets only the read-only tools from a checked tool', async () => {
  const s = setup(); s.add(); await s.m.check('words'); s.m.set('words', { roles: { review: true } }); fs.writeFileSync(s.log, '');
  const r = await talk(startOf(s, 'review'), [['tools/list'], ['tools/call', { name: 'erase' }], ['tools/call', { name: 'lookup' }]], s.dir);
  assert.deepStrictEqual(r.got[1].result.tools.map((t) => t.name), ['lookup']); assert.match(r.got[2].error.message, /read-only/); assert.ok(r.got[3].result); assert.ok(!s.seen().some((x) => /erase/.test(x)));
});

test('a broken paste or a sentence is not added as a tool (v0.8.46)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-mcp-')), m = createMcp({ file: path.join(dir, 't.json'), dir, self: [process.execPath], found: (c) => c === 'npx' });
  for (const text of ['not json at all', '{ "mcpServers": { "a": ', 'mcpServers": {"a": {}}', '{"mcpServers": not json}', "'x"]) assert.throws(() => m.add({ text }), /nothing was added|complete JSON/, text);
  assert.strictEqual(m.list().length, 0); m.add({ text: 'npx -y some-tool' }); assert.strictEqual(m.list().length, 1);
});
