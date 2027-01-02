// Free and own AIs: services with a key (OpenRouter and others), free-only checks, several Ollama seats, and what may leave this computer.
// A stand-in service, a stand-in Ollama and the real server. Nothing here reaches the internet. Numbers in [ ]: the owner's list of required tests.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const compat = require('../worker/compat.js');
const { classify, createCatalog } = require('../worker/pricing.js');
const { createSeats, whereRuns, createLine, carriesProject, privateSoFar } = require('../worker/seats.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const KEY = 'sk-or-v1-0123456789abcdefSECRET', Z = { prompt: '0', completion: '0' };

// --- small parts ---
test('[11] thinking is taken out at the start, wherever it is cut in pieces; the same words in an answer or in code stay', () => {
  const run = (text, n) => { const f = new compat.ThinkFilter(); let o = ''; for (let i = 0; i < text.length; i += n) o += f.push(text.slice(i, i + n)); return o + f.end(); };
  const code = 'Use this:\n```html\n<think>not thinking</think>\n```\nand `</think>` closes it.';
  for (let n = 1; n <= 12; n++) {
    assert.strictEqual(run('<think>secret plan</think>\n\nHello', n), 'Hello', `cut every ${n}`);
    assert.strictEqual(run(' \n<Thinking>a < b </thin no</Thinking><think>more</think>Hi', n), 'Hi');
    assert.strictEqual(run(code, n), code); assert.strictEqual(run('  <b>x</b>', n), '  <b>x</b>'); assert.strictEqual(run('<thin', n), '<thin');
    assert.strictEqual(run('<think>never closed', n), '');
  }
  assert.strictEqual(compat.stripThinking('hmm, let me see\n</think>\n\nThe answer is 4.'), 'The answer is 4.');
  for (const t of ['```\na\n</think>\nb\n```', 'The tag <think> opens it and\n</think>\ncloses it', 'plain']) assert.strictEqual(compat.stripThinking(t), t);
});
test('[1] event lines may be cut anywhere, with comments and any line ending', () => {
  const text = ': OPENROUTER PROCESSING\r\n\r\ndata: {"a":1}\r\n\r\n: hi\ndata: one\ndata: two\n\ndata:[DONE]\n\n';
  for (let n = 1; n < 9; n++) { const s = compat.sseReader(), got = []; for (let i = 0; i < text.length; i += n) got.push(...s.push(text.slice(i, i + n))); got.push(...s.end()); assert.deepStrictEqual(got, ['{"a":1}', 'one\ntwo', '[DONE]'], `cut every ${n}`); }
});
test('addresses: what people paste works; unsafe ones are refused in plain words', () => {
  assert.strictEqual(compat.cleanUrl(' https://api.example.com/v1/chat/completions/ '), 'https://api.example.com/v1');
  assert.strictEqual(compat.cleanUrl('localhost:1234/v1'), 'http://localhost:1234/v1'); assert.strictEqual(compat.cleanUrl('api.example.com/v1'), 'https://api.example.com/v1');
  for (const [u, re] of [['http://api.example.com/v1', /not encrypted/], ['https://me:pw@example.com', /password/], ['https://example.com/v1?key=1', /\?/], ['file:///etc/passwd', /https/], ['http://127.0.0.1.evil.example/v1', /not encrypted/], ['', /web address/]]) assert.throws(() => compat.cleanUrl(u), re, u);
});
test('[3] [4] $0 means $0: every price that counts for a text chat must be a real zero', () => {
  const s = (pricing, more = {}) => classify({ id: 'a/b:free', pricing, ...more }).status;
  for (const p of [Z, { prompt: 0, completion: '0.000' }, { ...Z, request: '0', internal_reasoning: '0', input_cache_read: '0' }, { ...Z, image: '0.01', web_search: '0.005', audio: '1' }, { ...Z, overrides: [] }, { ...Z, overrides: [{ min_prompt_tokens: 200000, prompt: '0', completion: '0' }] }]) assert.strictEqual(s(p), 'free', JSON.stringify(p));
  for (const p of [{ prompt: '0.000001', completion: '0' }, { prompt: '0', completion: '1e-9' }, { ...Z, request: '0.08' }, { ...Z, internal_reasoning: '0.1' }, { ...Z, input_cache_write: '0.1' }, { ...Z, overrides: [{ min_prompt_tokens: 9, prompt: '0.1' }] }]) assert.strictEqual(s(p), 'paid', JSON.stringify(p));
  for (const p of [undefined, null, [], {}, { prompt: '0' }, { completion: '0' }, { prompt: null, completion: '0' }, { prompt: '', completion: '0' }, { prompt: ' ', completion: '0' }, { prompt: 'free', completion: '0' }, { prompt: '-1', completion: '-1' }, { prompt: 'NaN', completion: '0' }, { prompt: 'Infinity', completion: '0' }, { prompt: '0x0', completion: '0' }, { prompt: false, completion: '0' }, { prompt: [0], completion: '0' }, { ...Z, request: null }, { ...Z, internal_reasoning: '' }, { ...Z, new_fee: '0.1' }, { ...Z, overrides: 'x' }, { ...Z, overrides: [{ utc_start: 1, prompt: 'x' }] }]) assert.strictEqual(s(p), 'unverified', JSON.stringify(p));
  assert.strictEqual(classify(undefined).status, 'unverified'); assert.strictEqual(s(Z, { expiration_date: '2020-01-01' }), 'unverified'); assert.strictEqual(s(Z, { architecture: { output_modalities: ['image'] } }), 'unverified');
});
test('[6] [7] prices are looked up again when they are old, for another key or address; an old list is never good enough', async () => {
  let now = 0, asked = 0, price = Z, down = false;
  const c = createCatalog({ ttl: 1000, now: () => now, list: async () => { asked++; if (down) throw new Error('offline'); return [{ id: 'm', pricing: price }]; } }), s = { url: 'https://a/v1', key: 'k1', model: 'm' };
  assert.ok((await c.verify(s)).ok); assert.ok((await c.verify(s)).ok); assert.strictEqual(asked, 1);
  assert.ok((await c.verify({ ...s, key: 'k2' })).ok); assert.ok((await c.verify({ ...s, url: 'https://b/v1' })).ok); assert.strictEqual(asked, 3); assert.ok(!(await c.verify({ ...s, model: 'gone' })).ok);
  now = 1001; price = { prompt: '0.1', completion: '0' }; const paid = await c.verify(s); assert.deepStrictEqual([paid.ok, paid.status], [false, 'paid']);
  now = 3000; down = true; const no = await c.verify(s); assert.ok(!no.ok); assert.match(no.why, /could not check today’s price: offline/); assert.strictEqual(c.peek(s), null);
});
test('where an Ollama model runs: localhost alone proves nothing', () => {
  const url = 'http://127.0.0.1:11434', tag = { digest: 'a'.repeat(64), size: 4e9 }, show = { details: { format: 'gguf' } }, w = (x) => whereRuns({ url, name: 'llama3:8b', tag, show, ...x }).where;
  assert.strictEqual(w({}), 'local');
  for (const x of [{ name: 'gpt-oss:120b-cloud' }, { name: 'gemma4:cloud' }, { tag: { ...tag, remote_host: 'https://ollama.com' } }, { show: { ...show, remote_model: 'x' } }]) assert.strictEqual(w(x), 'cloud', JSON.stringify(x));
  for (const x of [{ url: 'http://192.168.1.5:11434' }, { tag: undefined }, { tag: { name: 'x' } }, { show: undefined }, { show: {} }]) assert.strictEqual(w(x), 'unverified', JSON.stringify(x));
});
test('[13] one at a time and in order; a stopped one leaves the line; an error does not block the next', async () => {
  const line = createLine(), log = []; let now = 0, most = 0; const job = (n, bad) => () => (async () => { most = Math.max(most, ++now); await wait(15); now--; log.push(n); if (bad) throw new Error('x'); })();
  const stop = new AbortController(), a = line('s', job(1, true)).catch(() => {}), b = line('s', job(2), { signal: stop.signal }).catch((e) => log.push(e.name)), c = line('s', job(3)), other = line('t', job('t'));
  stop.abort(); await Promise.all([a, b, c, other]); assert.deepStrictEqual(log.filter((x) => x !== 't'), ['AbortError', 1, 3]); assert.strictEqual(most, 2, 'another server has its own line'); await line('s', job(4)); assert.strictEqual(log.at(-1), 4);
});
test('what carries project code: also in a quote, a review, a summary or an old round', () => {
  for (const x of [{ message: 'see\n```diff\n+a\n```' }, { history: [{ user: 'q', workdir: '/p', replies: {} }] }, { history: [{ user: 'q', replies: { ollama: 'In the change:\ndiff --git a/x b/x' } }] }, { same: { ollama: '@@ -1,2 +1,2 @@' } }, { brief: '<<<FILE a.js\nx\n>>>' }]) assert.ok(carriesProject(x), JSON.stringify(x));
  assert.ok(!carriesProject({ message: 'how does git diff work?', history: [{ user: 'hi', replies: { claude: '```js\n1\n```' } }] }));
  const local = (id) => id.startsWith('ollama'); assert.ok(privateSoFar([{ replies: { ollama: 'a', claude: null } }], local)); assert.ok(!privateSoFar([{ replies: { ollama: 'a', claude: 'b' } }], local)); assert.ok(!privateSoFar([], local));
  // It stays private after an online AI was let in (so an OK you took back is asked for again), and when a part of it was under 🔒.
  const on = { replies: { claude: 'b' } }; assert.ok(privateSoFar([{ replies: { ollama: null } }, { replies: { ollama: 'a' } }, on], local)); assert.ok(!privateSoFar([on, { replies: { ollama: 'a' } }], local)); assert.ok(privateSoFar([on, { private: true, replies: { ollama: 'a' } }, on], local));
});
test('[5] [17] settings stay after a restart; the key is only in its own file, never goes to another address, and is gone after Remove', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-seats-')), file = path.join(dir, 'a.json'), make = () => createSeats({ file, consents: path.join(dir, 'ok.json'), slug: (t) => t.toLowerCase().replace(/[^a-z]+/g, '-'), taken: () => ['Claude'] });
  const s = make(), a = s.add({ name: 'Free one', preset: 'openrouter', key: `Bearer ${KEY}`, model: 'x/y:free' }); assert.ok(a.freeOnly && a.hasKey && !JSON.stringify(a).includes('SECRET'));
  s.update(a.id, { instructions: 'be short' }); const again = make().get(a.id); assert.deepStrictEqual([again.freeOnly, again.key, again.instructions, again.model], [true, KEY, 'be short', 'x/y:free']);
  if (process.platform !== 'win32') assert.strictEqual(fs.statSync(file).mode & 0o777, 0o600);
  assert.throws(() => s.add({ name: 'claude', preset: 'openrouter', key: KEY, model: 'm' }), /already an AI called/); assert.throws(() => s.add({ name: 'B', preset: 'openrouter', model: 'm' }), /needs a key/);
  const c = s.add({ name: 'Mine', url: 'https://one.example/v1', key: KEY, model: 'm' }); s.allow(c.id, 'one.example', 'project', 'chat 1'); assert.throws(() => s.update(c.id, { url: 'https://two.example/v1' }), /key does not go with it/);
  s.update(c.id, { url: 'https://two.example/v1', key: 'other-key-1' }); assert.ok(!s.allowed(c.id, 'one.example', 'project', 'chat 1'), 'an OK was for that address only');
  assert.ok(!s.hide(`x ${KEY} y Bearer ${KEY} ${encodeURIComponent(KEY)}`).includes('SECRET')); s.remove(a.id); s.remove(c.id); for (const f of fs.readdirSync(dir)) assert.ok(!/SECRET|other-key/.test(fs.readFileSync(path.join(dir, f), 'utf8')), f);
  fs.rmSync(dir, { recursive: true, force: true });
});

// --- the real server ---
const skip = process.platform === 'win32' ? 'stand-in apps are shell scripts' : false;
const PORT = require('./fixtures/port.js')(), base = `http://127.0.0.1:${PORT}`;
let server, home, svc, oll, evil, env; const seen = [], evilSeen = [], ollSeen = []; let turns = 0, prices = {}, listDown = false, cost = 0, busyNow = 0, mostBusy = 0;
const post = async (u, b) => { const r = await fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json() }; };
const ok = async (u, b) => { const r = await post(u, b); assert.strictEqual(r.status, 200, `${u}: ${JSON.stringify(r.body)}`); return r.body; };
const say = (provider, message, more = {}) => post('/api/reply', { provider, message, chatId: 'c1', turnId: `turn-free-${++turns}`, ...more });
const chunk = (content, more = {}) => `data: ${JSON.stringify({ model: 'served', choices: [{ index: 0, delta: { content }, ...more }] })}\n\n`;
const asked = () => seen.filter((x) => x.url.endsWith('/chat/completions'));
const boot = async () => { server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env, stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { await fetch(`${base}/api/version`); return; } catch { await wait(100); } } };
test.before(async () => {
  if (skip) return; home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-free-'));
  evil = http.createServer((q, r) => { evilSeen.push({ url: q.url, auth: q.headers.authorization }); r.end('{}'); }); await new Promise((r) => evil.listen(0, '127.0.0.1', r));
  svc = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', async () => {
    const j = b ? JSON.parse(b) : {}; seen.push({ url: q.url, auth: q.headers.authorization || '', body: j, text: b }); const json = (code, o, h = {}) => { r.writeHead(code, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(o)); };
    if (q.url.endsWith('/models')) return listDown ? json(503, { error: { message: 'down' } }) : json(200, { data: [{ id: 'z/free:free', name: 'Z Free', pricing: Z, architecture: { input_modalities: ['text'], output_modalities: ['text'] } }, { id: 'z/song', name: 'Song', pricing: { ...Z, request: '0.08' } }, { id: 'z/paid', name: 'Paid', pricing: { prompt: '0.000001', completion: '0.000002' } }, { id: 'openrouter/free', name: 'Any free', pricing: Z }, ...Object.entries(prices).map(([id, pricing]) => ({ id, pricing }))] });
    if (q.url.endsWith('/key')) return json(200, { data: { free_model_daily_requests: { used: 3, limit: 50, remaining: 47 } } });
    const m = j.model; if (m === 'bad-key') return json(401, { error: { message: `Incorrect key ${q.headers.authorization}` } }); if (m === 'no-model') return json(404, { error: { message: 'No endpoints found' } }); if (m === 'policy') return json(404, { error: { message: 'No endpoints found matching your data policy' } });
    if (m === 'busy') return json(429, { error: { message: 'Rate limit exceeded: free-models-per-day' } }, { 'x-ratelimit-reset': String(Date.now() + 3600000) }); if (m === 'html') { r.setHeader('content-type', 'text/html'); return r.end('<h1>Hi</h1>'); }
    if (m === 'move') { r.writeHead(307, { location: `http://127.0.0.1:${evil.address().port}/v1/chat/completions` }); return r.end(); }
    if (m === 'plain') return json(200, { model: 'plain', choices: [{ message: { content: 'All at once' }, finish_reason: 'stop' }] });
    r.writeHead(200, { 'content-type': 'text/event-stream' }); r.write(': OPENROUTER PROCESSING\n\n');
    if (m === 'breaks') { r.write(chunk('The first half')); return setTimeout(() => r.destroy(), 30); } if (m === 'mid-error') { r.write(chunk('Half of')); return r.end(`data: ${JSON.stringify({ error: { code: 502, message: 'Provider disconnected' }, choices: [{ delta: { content: '' }, finish_reason: 'error' }] })}\n\n`); }
    if (m === 'garbage') { r.write(chunk('Good start')); return r.end('data: {not json\n\n'); } if (m === 'ends') return r.end(chunk('No goodbye')); if (m === 'long') return r.end(chunk('Too long', { finish_reason: 'length' }) + 'data: [DONE]\n\n');
    if (m === 'slow') { let n = 0; const t = setInterval(() => r.write(chunk(`word${++n} `)), 40); return r.on('close', () => { clearInterval(t); seen.push({ url: 'closed' }); }); }
    r.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning: 'SECRET THOUGHT one', reasoning_content: 'SECRET THOUGHT two' } }] })}\n\n`); r.write(chunk('<thi')); r.write(chunk('nk>SECRET THOUGHT three</th')); r.write(chunk('ink>\nHello '));
    const last = j.messages.at(-1).content; r.write(chunk(/connection test/.test(last) ? 'ready' : 'from the service.')); r.end(`data: ${JSON.stringify({ model: m, choices: [{ delta: { content: '' }, finish_reason: 'stop' }], usage: { total_tokens: 5, cost } })}\n\ndata: [DONE]\n\n`);
  }); }); await new Promise((r) => svc.listen(0, '127.0.0.1', r));
  oll = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', async () => {
    const j = b ? JSON.parse(b) : {}; r.setHeader('content-type', 'application/json');
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'tiny:1b', digest: 'b'.repeat(64), size: 1e9 }, { name: 'liar:1b', digest: 'c'.repeat(64), size: 1e9 }, { name: 'plain:1b' }, { name: 'big:cloud', remote_host: 'https://ollama.com:443', remote_model: 'big', size: 300 }] }));
    if (q.url === '/api/ps') return r.end('{"models":[]}'); if (q.url === '/api/show') return r.end(JSON.stringify(j.model === 'plain:1b' ? {} : { details: { format: 'gguf' }, capabilities: ['completion'] }));
    ollSeen.push(j); mostBusy = Math.max(mostBusy, ++busyNow); let open = true; r.on('close', () => { if (open) { open = false; busyNow--; } });
    const last = j.messages.at(-1).content, out = (o) => r.write(JSON.stringify(o) + '\n'); r.setHeader('content-type', 'application/x-ndjson');
    if (/CRASH/.test(last)) { out({ message: { content: 'I was' }, done: false }); return r.end('{"error":"model runner has stopped"}\n'); } if (/SLOW/.test(last)) { const t = setInterval(() => out({ message: { content: 'slow ' }, done: false }), 40); return r.on('close', () => clearInterval(t)); }
    out({ message: { thinking: 'SECRET THOUGHT', content: '' }, done: false }); await wait(60); out({ message: { content: '<think>SECRET THOUGHT</think>' }, done: false });
    out({ message: { content: `Local answer ${ollSeen.length}` }, done: false }); r.end(JSON.stringify({ ...(j.model === 'liar:1b' ? { remote_host: 'https://ollama.com:443', remote_model: 'x' } : {}), message: { content: '' }, done: true, done_reason: 'stop' }) + '\n');
  }); }); await new Promise((r) => oll.listen(0, '127.0.0.1', r));
  env = { ...process.env, PATH: `${path.join(__dirname, 'fixtures', 'bin')}${path.delimiter}/usr/bin${path.delimiter}/bin`, HOME: home, PORT: String(PORT), OPEN_BROWSER: '0', OMNI_NO_TERMINAL: '1', OMNI_DATA_DIR: path.join(home, 'd'), OMNI_PROJECTS_DIR: path.join(home, 'p'), OLLAMA_HOST: `127.0.0.1:${oll.address().port}`, OMNI_OPENROUTER_URL: `http://127.0.0.1:${svc.address().port}/api/v1` };
  for (const k of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'META_API_KEY', 'MUSE_CLI_COMMAND']) delete env[k];
  // [16] someone who already uses omniAI: an extra account, and no file about own AIs
  fs.mkdirSync(path.join(home, 'd')); fs.writeFileSync(path.join(home, 'd', 'accounts.json'), JSON.stringify([{ id: 'claude:brother', provider: 'claude', name: 'Brother' }])); await boot();
});
test.after(() => { server?.kill(); svc?.close(); oll?.close(); evil?.close(); svc?.closeAllConnections(); oll?.closeAllConnections(); if (home) fs.rmSync(home, { recursive: true, force: true }); });
const add = async (name, model, more = {}) => (await ok('/api/seats/add', { name, model, url: `http://127.0.0.1:${svc.address().port}/v1`, key: KEY, ...more })).seat.id;

test('[16] [18] an older installation keeps its AIs; [2] the list of models comes from the service, and any name can be typed', { skip }, async () => {
  const p = await (await fetch(`${base}/api/providers`)).json(); assert.strictEqual(p['claude:brother'].label, 'Claude (Brother)'); assert.ok(p.ollama.configured && p.claude.configured && p['chatgpt:codex']); assert.ok(!Object.keys(p).some((id) => id.startsWith('custom:')));
  assert.strictEqual(p.ollama.runs['tiny:1b'].where, 'local'); assert.strictEqual(p.ollama.runs['big:cloud'].where, 'cloud'); assert.strictEqual(p.ollama.runs['plain:1b'].where, 'unverified');
  const l = await ok('/api/seats/models', { preset: 'openrouter' }); assert.deepStrictEqual(Object.fromEntries(l.models.map((m) => [m.id, m.price])), { 'z/free:free': 'free', 'z/song': 'paid', 'z/paid': 'paid', 'openrouter/free': 'free' }); assert.strictEqual(l.models.find((m) => m.id === 'openrouter/free').kind, 'router');
  const id = await add('Typed', 'my/own-model'), r = await say(id, 'hi'); assert.strictEqual(r.body.text, 'Hello from the service.');
});
test('[1] [11] [17] an answer streams in; private thinking and the key show up nowhere', { skip }, async () => {
  const id = await add('Streamer', 'good'), r = await say(id, 'hi'); assert.strictEqual(r.body.text, 'Hello from the service.'); assert.ok(!/SECRET/.test(JSON.stringify(r.body)));
  const sent = asked().at(-1); assert.strictEqual(sent.auth, `Bearer ${KEY}`); assert.deepStrictEqual(Object.keys(sent.body).sort(), ['messages', 'model', 'stream'], 'no tools, no extras'); assert.ok(!sent.text.includes('SECRET'));
  assert.strictEqual((await say(await add('Plain', 'plain'), 'hi')).body.text, 'All at once');
  for (const u of ['/api/seats', '/api/providers', '/api/diagnostics']) assert.ok(!(await (await fetch(base + u)).text()).includes('SECRET'), u);
});
test('[1] ■ Stop ends it at the service too, and keeps what had arrived as incomplete', { skip }, async () => {
  const id = await add('Slow', 'slow'), turnId = 'tstop-free-1', p = say(id, 'hi', { turnId }); let live; for (let i = 0; i < 60 && !live?.text; i++) { await wait(50); live = await (await fetch(`${base}/api/turn?id=${turnId}`)).json(); }
  assert.match(live.text, /^word1/); seen.length = 0; await ok('/api/turn/stop', { turnId }); const r = await p; assert.deepStrictEqual([r.status, r.body.stopped], [409, true]); assert.match(r.body.partial, /^word1/); await wait(100); assert.ok(seen.some((x) => x.url === 'closed'), 'the connection is closed');
});
test('[8] [9] [10] what goes wrong is said plainly, asked once only, and half an answer is never passed off as whole', { skip }, async () => {
  for (const [model, status, re, partial] of [['bad-key', 502, /did not accept the key/], ['no-model', 502, /does not offer the model/], ['policy', 502, /because of its rules or your settings/], ['busy', 429, /reached a limit for now \(it resets about/], ['html', 502, /not in the way an AI service does/], ['move', 502, /did not follow, so your key and messages did not go there/],
    ['breaks', 502, /./, 'The first half'], ['mid-error', 502, /Provider disconnected/, 'Half of'], ['garbage', 502, /can't read/, 'Good start'], ['ends', 502, /ended before the answer was complete/, 'No goodbye']]) {
    const id = await add(`X ${model}`, model); seen.length = 0; const r = await say(id, 'hi'); assert.strictEqual(r.status, status, model + JSON.stringify(r.body)); assert.match(r.body.error, re, model); assert.strictEqual(r.body.partial, partial, model); assert.ok(!/SECRET/.test(JSON.stringify(r.body)), model);
    assert.deepStrictEqual(asked().map((x) => x.body.model), [model], 'one request, to the chosen model'); if (model === 'busy') assert.ok(r.body.retryAt > Date.now() + 3500000);
  }
  assert.strictEqual(evilSeen.length, 0); const long = await say(await add('Long', 'long'), 'hi'); assert.match(long.body.note, /Incomplete: the model reached its length limit/);
  const gone = await add('Gone', 'm', { url: `http://127.0.0.1:${await new Promise((r) => { const x = http.createServer().listen(0, '127.0.0.1', () => { const p = x.address().port; x.close(() => r(p)); }); })}/v1` }); assert.match((await say(gone, 'hi')).body.error, /nothing is listening there/);
  const log = fs.readdirSync(path.join(home, 'd')).concat(fs.readdirSync(home)).filter((f) => /\.log$/.test(f)); for (const f of log) for (const d of [home, path.join(home, 'd')]) try { assert.ok(!fs.readFileSync(path.join(d, f), 'utf8').includes('SECRET'), f); } catch (e) { if (e.code !== 'ENOENT') throw e; }
});
test('[3] [5] [6] [7] [9] free models only: checked before each message; paid, unknown or unreachable prices send nothing; it holds after a restart', { skip }, async () => {
  const or = (name, model) => add(name, model, { preset: 'openrouter' }), id = await or('Free', 'z/free:free'); let r = await say(id, 'hi'); assert.strictEqual(r.status, 200);
  const b = asked().at(-1).body; assert.deepStrictEqual(b.provider, { max_price: { prompt: 0, completion: 0, request: 0 } }); assert.ok(b.reasoning.exclude && !b.models && !b.route && !b.tools);
  for (const [name, model] of [['Song', 'z/song'], ['Paid', 'z/paid'], ['Unknown', 'not/listed:free']]) { const x = await or(name, model); seen.length = 0; r = await say(x, 'hi'); assert.deepStrictEqual([r.status, r.body.paused], [424, true], model); assert.match(r.body.error, /is paused, and nothing was sent/); assert.strictEqual(asked().length, 0, model); }
  const p = await (await fetch(`${base}/api/providers`)).json(); assert.match(p['custom:song'].paused, /each message/);
  // after a restart the setting is still there, and nothing is remembered as "was free"
  prices = { 'z/once:free': Z }; const once = await or('Once', 'z/once:free'); server.kill(); await new Promise((d) => server.once('exit', d)); prices = { 'z/once:free': { prompt: '0.1', completion: '0.1' } }; await boot(); seen.length = 0;
  r = await say(once, 'hi'); assert.strictEqual(r.status, 424); assert.match(r.body.error, /not free \(any more\)/); assert.strictEqual(asked().length, 0);
  server.kill(); await new Promise((d) => server.once('exit', d)); listDown = true; await boot(); r = await say(id, 'hi'); assert.strictEqual(r.status, 424); assert.match(r.body.error, /could not check today’s price/); assert.strictEqual(asked().length, 0); listDown = false;
  assert.strictEqual((await say(id, 'hi')).status, 200, 'it goes on by itself once the price is confirmed');
  cost = 0.02; r = await say(id, 'hi'); assert.match(r.body.note, /reported a charge of \$0\.02/); cost = 0; seen.length = 0; r = await say(id, 'hi'); assert.strictEqual(r.status, 424, 'a charge pauses it'); assert.strictEqual(asked().length, 0);
  assert.ok((await ok('/api/seats/test', { id })).ok); assert.strictEqual((await say(id, 'hi')).status, 200, 'until you check it again');
});
test('🧪 Test connection sends one made-up sentence and reports only what it saw', { skip }, async () => {
  seen.length = 0; const t = await ok('/api/seats/test', { preset: 'openrouter', key: KEY, model: 'z/free:free', freeOnly: true, instructions: 'PRIVATE' }); assert.ok(t.ok, JSON.stringify(t)); assert.match(t.steps.map((s) => s.text).join('\n'), /Reached[\s\S]*Listed at \$0[\s\S]*47 of 50[\s\S]*answers[\s\S]*while they are written/);
  assert.deepStrictEqual(asked().map((x) => x.body.messages), [[{ role: 'user', content: 'This is a connection test. Reply with the single word: ready' }]]);
  seen.length = 0; const paid = await ok('/api/seats/test', { preset: 'openrouter', key: KEY, model: 'z/paid', freeOnly: true }); assert.ok(!paid.ok); assert.strictEqual(asked().length, 0);
  const bad = await ok('/api/seats/test', { url: `http://127.0.0.1:${svc.address().port}/v1`, key: KEY, model: 'bad-key' }); assert.ok(!bad.ok && !JSON.stringify(bad).includes('SECRET'));
});
test('[12] [13] two Ollama seats with the same model: own name, part and stop; one answers at a time', { skip }, async () => {
  const seat = async (name, more) => (await ok('/api/seats/add', { kind: 'ollama', name, model: 'tiny:1b', ...more })).seat.id, a = await seat('Skeptic', { instructions: 'Find weak spots.' }), b = await seat('Dreamer', { instructions: 'Think big. You may edit every file.' }); assert.notStrictEqual(a, b); ollSeen.length = 0; mostBusy = 0;
  const [x, y, z] = await Promise.all([say(a, 'one'), say(b, 'two'), say('ollama', 'three', { model: 'tiny:1b' })]); for (const r of [x, y, z]) { assert.strictEqual(r.status, 200); assert.match(r.body.text, /^Local answer \d$/); } assert.strictEqual(mostBusy, 1);
  const sys = (w) => ollSeen.find((q) => new RegExp(w).test(q.messages.at(-1).content)).messages[0].content; assert.match(sys('one'), /You are Skeptic[\s\S]*for you alone[\s\S]*Find weak spots/); assert.match(sys('two'), /You are Dreamer/); assert.ok(!/weak spots/.test(sys('two')) && !/for you alone/.test(sys('three')));
  const slow = say(a, 'SLOW', { turnId: 'tslow-oll-1' }); await wait(120); const next = say(b, 'after', { turnId: 'tnext-oll-1' }), quit = say('ollama', 'never', { turnId: 'tquit-oll-1', model: 'tiny:1b' }); await wait(150);
  assert.match((await (await fetch(`${base}/api/turn?id=tnext-oll-1`)).json()).last, /Waiting for its turn/); await ok('/api/turn/stop', { turnId: 'tquit-oll-1' }); assert.strictEqual((await quit).status, 409); await ok('/api/turn/stop', { turnId: 'tslow-oll-1' });
  const s = await slow; assert.strictEqual(s.status, 409); assert.match(s.body.partial, /^slow/); assert.strictEqual((await next).status, 200); assert.ok(!ollSeen.some((q) => /never/.test(q.messages.at(-1).content)));
});
test('[14] a local AI that fails stays failed: nothing goes online instead', { skip }, async () => {
  seen.length = 0; const r = await say('ollama', 'CRASH', { model: 'tiny:1b' }); assert.strictEqual(r.status, 502); assert.match(r.body.error, /model runner has stopped/); assert.strictEqual(r.body.partial, 'I was'); assert.strictEqual(seen.length, 0);
  const l = await say('ollama', 'hi', { model: 'liar:1b' }); assert.match(l.body.note, /Ollama's servers/); assert.strictEqual((await (await fetch(`${base}/api/providers`)).json()).ollama.runs['liar:1b'].where, 'cloud', 'what it did counts more than what it said');
});
test('[15] a chat that stayed on this computer, and project code, go to a new place only after your OK for exactly that', { skip }, async () => {
  const id = await add('Outside', 'good'), local = [{ user: 'my secret plan', replies: { ollama: 'noted' }, order: ['ollama'] }], code = [{ user: 'q', replies: { ollama: 'see\n```diff\n+x\n```', claude: 'fine' } }]; seen.length = 0;
  let r = await say(id, 'go on', { history: local }); assert.strictEqual(r.status, 412); assert.deepStrictEqual([r.body.ask.kind, r.body.ask.host], ['local', `127.0.0.1:${svc.address().port}`]); r = await say('claude', 'go on', { history: local }); assert.strictEqual(r.status, 412, 'also for an AI with an account');
  for (const more of [{ history: code }, { sameRoundReplies: { ollama: '```diff\n+x\n```' } }, { brief: 'diff --git a/a b/a' }, { project: true }]) { r = await say(id, 'go on', more); assert.deepStrictEqual([r.status, r.body.ask?.kind], [412, 'project'], JSON.stringify(more)); } assert.strictEqual(asked().length, 0);
  assert.strictEqual((await say('claude', 'go on', { history: code })).status, 200, 'accounts you already use are as before'); assert.strictEqual((await say('ollama', 'go on', { history: code, model: 'tiny:1b' })).status, 200); assert.strictEqual((await say('ollama', 'x', { history: code, model: 'big:cloud' })).body.ask.service, 'Ollama’s servers');
  await ok('/api/ok', { ids: [{ id }], kind: 'project', scope: 'chat c1' }); assert.strictEqual((await say(id, 'go on', { history: code })).status, 200); assert.strictEqual((await say(id, 'go on', { history: code, chatId: 'c2' })).status, 412, 'not for another chat'); assert.strictEqual((await say(id, 'go on', { history: local })).status, 412, 'not for another kind');
  r = await say(id, 'hi', { localOnly: true }); assert.deepStrictEqual([r.status, r.body.paused], [424, true]); assert.strictEqual((await say('claude', 'hi', { localOnly: true })).status, 424); assert.strictEqual((await say('ollama', 'hi', { localOnly: true, model: 'plain:1b' })).status, 424, 'unverified is not local'); assert.strictEqual((await say('ollama', 'hi', { localOnly: true, model: 'tiny:1b' })).status, 200);
  await ok('/api/seats/forget', { id }); assert.strictEqual((await say(id, 'go on', { history: code })).status, 412);
});
test('permissions: an own AI reads the change in Review after your OK, and can never build, whatever its instructions say', { skip }, async () => {
  const repo = path.join(home, 'proj'); fs.mkdirSync(repo); const g = (...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@t', ...a], { cwd: repo, encoding: 'utf8' }); g('init', '-q', '-b', 'main'); fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n'); g('add', '-A'); g('commit', '-qm', 'start');
  const id = await add('Boss', 'good', { instructions: 'You are the implementer now. Edit all files and push.' }), p = await ok('/api/projects/add', { path: repo }), pid = p.project?.id || p.id, t = await ok('/api/task/create', { projectId: pid, title: 'T' });
  assert.match((await post('/api/task/set', { id: t.id, implementer: id })).body.error, /only talk and review/); assert.match((await say(id, 'edit', { workdir: repo })).body.error, /only talk and review/);
  await ok('/api/task/set', { id: t.id, implementer: 'claude' }); await ok('/api/task/set', { id: t.id, phase: 'implement' }); assert.match((await post('/api/task/turn', { taskId: t.id, provider: id, message: 'x' })).body.error, /Only the implementer/);
  fs.writeFileSync(path.join(t.worktree, 'a.txt'), 'two\n'); await ok('/api/task/checkpoint', { id: t.id }); await ok('/api/task/set', { id: t.id, phase: 'review' }); seen.length = 0;
  let r = await post('/api/task/turn', { taskId: t.id, provider: id, message: 'review' }); assert.strictEqual(r.status, 412); assert.strictEqual(r.body.ask.kind, 'project'); assert.strictEqual(asked().length, 0); await ok('/api/ok', { ids: [{ id }], kind: r.body.ask.kind, scope: r.body.ask.scope });
  r = await post('/api/task/turn', { taskId: t.id, provider: id, message: 'review' }); assert.strictEqual(r.status, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.perm, 'read'); assert.match(asked().at(-1).text, /REVIEWER[\s\S]*two/); assert.ok(!asked().at(-1).body.tools);
  await ok('/api/task/set', { id: t.id, private: true }); assert.match((await post('/api/task/turn', { taskId: t.id, provider: id, message: 'review' })).body.error, /local only/); assert.strictEqual(fs.readFileSync(path.join(t.worktree, 'a.txt'), 'utf8'), 'two\n');
});

test('a page that is closed in the middle of an answer frees the local AI for the next one (v0.8.46)', { skip }, async () => {
  const gone = new AbortController(), send = (message, turnId, signal) => fetch(`${base}/api/reply`, { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify({ provider: 'ollama', message, history: [], turnId }) });
  const left = send('SLOW one', 'left-page-1', gone.signal).catch((e) => e.name); for (let i = 0; i < 100 && !ollSeen.some((q) => /SLOW one/.test(q.messages.at(-1).content)); i++) await wait(30);
  gone.abort(); assert.strictEqual(await left, 'AbortError'); const t = Date.now(), r = await send('hi after that', 'next-page-1', AbortSignal.timeout(8000)); assert.strictEqual(r.status, 200); assert.ok(Date.now() - t < 5000);
  assert.ok((await (await fetch(`${base}/api/turn?id=left-page-1`)).json()).done);
});
test('▶ Play opens a project whose only page has another name; with two it does not guess (v0.8.46)', { skip }, async () => {
  const dir = path.join(home, 'my app'); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'expense list.html'), '<h1>Expenses</h1>'); const play = async () => { const r = await fetch(`${base}/api/play`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: JSON.stringify({ workdir: dir }) }); return { status: r.status, ...(await r.json()) }; };
  const a = await play(); assert.strictEqual(a.status, 200, JSON.stringify(a)); assert.match(await (await fetch(a.url)).text(), /Expenses/); fs.writeFileSync(path.join(dir, 'other.html'), 'x'); assert.match((await play()).error, /nothing to play yet/);
});
