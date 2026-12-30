// AI Roundtable: one chat, three AIs (Claude, ChatGPT, Gemini) sharing one transcript.
// Zero dependencies. Requires Node 18+. Run: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

// --- tiny .env loader (no dependency) ---
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PORT = process.env.PORT || 3000;
const MAX_TOKENS = Number(process.env.MAX_TOKENS || 1024);

const PROVIDERS = {
  claude: {
    label: 'Claude',
    key: () => process.env.ANTHROPIC_API_KEY,
    model: () => process.env.CLAUDE_MODEL || 'claude-sonnet-5-6',
  },
  chatgpt: {
    label: 'ChatGPT',
    key: () => process.env.OPENAI_API_KEY,
    model: () => process.env.OPENAI_MODEL || 'gpt-5',
  },
  gemini: {
    label: 'Gemini',
    key: () => process.env.GEMINI_API_KEY,
    model: () => process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  },
  muse: {
    label: 'Muse',
    key: () => process.env.META_API_KEY,
    model: () => process.env.MUSE_MODEL || 'muse-spark-1.1',
  },
};

function systemPrompt(me) {
  const others = Object.entries(PROVIDERS)
    .filter(([id]) => id !== me)
    .map(([, p]) => p.label)
    .join(' and ');
  return (
    `You are ${PROVIDERS[me].label}, taking part in a group chat with one human user and other AI assistants: ${others}. ` +
    `Everyone sees the whole conversation. Messages from the other assistants are shown to you labelled with their names. ` +
    `Answer the user directly. You may agree with, build on, or politely correct the other assistants, but do not repeat what they already said. ` +
    `Do not prefix your reply with your own name.`
  );
}

const fmtOthers = (replies, me) =>
  Object.entries(replies || {})
    .filter(([id, text]) => id !== me && text)
    .map(([id, text]) => `[${PROVIDERS[id]?.label || id} said]:\n${text}`)
    .join('\n\n');

// Build a strictly alternating user/assistant message list for one provider.
// Other AIs' replies are folded into the next user turn so every model sees everything.
function buildMessages(me, history, message, sameRoundReplies) {
  const msgs = [];
  let carry = '';
  for (const round of history) {
    const prefix = carry ? carry + '\n\n' : '';
    const sameRound = round.order ? fmtOthers(pick(round.replies, round.order, me), me) : '';
    msgs.push({ role: 'user', content: `${prefix}[User]:\n${round.user}${sameRound ? '\n\n' + sameRound : ''}` });
    msgs.push({ role: 'assistant', content: round.replies?.[me] || '(no reply)' });
    // replies this model did NOT already see inside the round get carried forward
    const myIdx = round.order ? round.order.indexOf(me) : -1;
    const seen = myIdx > 0 ? round.order.slice(0, myIdx) : [];
    const unseen = Object.fromEntries(Object.entries(round.replies || {}).filter(([id]) => !seen.includes(id)));
    carry = fmtOthers(unseen, me);
  }
  const prefix = carry ? carry + '\n\n' : '';
  const current = fmtOthers(sameRoundReplies, me);
  msgs.push({ role: 'user', content: `${prefix}[User]:\n${message}${current ? '\n\n' + current : ''}` });
  return msgs;
}

// In round-robin rounds, the replies a model saw before answering are those earlier in `order`.
function pick(replies, order, me) {
  const idx = order.indexOf(me);
  if (idx < 0) return {};
  return Object.fromEntries(order.slice(0, idx).map((id) => [id, replies?.[id]]));
}

async function callProvider(id, system, messages) {
  const p = PROVIDERS[id];
  const key = p.key();
  if (!key) throw new Error(`No API key set for ${p.label}. Add it to .env`);

  if (id === 'claude') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: p.model(), max_tokens: MAX_TOKENS, system, messages }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || r.statusText);
    return j.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  }

  // ChatGPT and Muse (Meta Model API) both use the OpenAI chat format.
  if (id === 'chatgpt' || id === 'muse') {
    const base = id === 'muse' ? 'https://api.meta.ai/v1' : 'https://api.openai.com/v1';
    const r = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: p.model(), messages: [{ role: 'system', content: system }, ...messages] }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || r.statusText);
    return j.choices[0].message.content;
  }

  if (id === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model())}:generateContent`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || r.statusText);
    return (j.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join('') || '(empty reply)';
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { reject(e); } });
  });
}

const send = (res, code, obj) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
};

const server = http
  .createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/api/providers') {
        return send(res, 200, Object.fromEntries(
          Object.entries(PROVIDERS).map(([id, p]) => [id, { label: p.label, model: p.model(), configured: !!p.key() }])
        ));
      }
      if (req.method === 'POST' && req.url === '/api/reply') {
        const { provider, history = [], message, sameRoundReplies = {} } = await readBody(req);
        if (!PROVIDERS[provider]) return send(res, 400, { error: 'unknown provider' });
        if (!message) return send(res, 400, { error: 'empty message' });
        const messages = buildMessages(provider, history, message, sameRoundReplies);
        try {
          const text = await callProvider(provider, systemPrompt(provider), messages);
          return send(res, 200, { text });
        } catch (e) {
          return send(res, 502, { error: e.message });
        }
      }
      if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(res);
      }
      send(res, 404, { error: 'not found' });
    } catch (e) {
      send(res, 500, { error: e.message });
    }
  })
  ;
if (require.main === module) server.listen(PORT, () => console.log(`AI Roundtable running at http://localhost:${PORT}`));

module.exports = { buildMessages };
