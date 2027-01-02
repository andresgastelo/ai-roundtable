// Talks to any AI service that speaks the "OpenAI-compatible" chat language (OpenRouter, a company's own server, LM Studio…).
// Text in, text out: no tools, no files, no commands. Rules:
// - The key goes only to the address the person typed. A redirect to another address is refused, never followed.
// - Nothing is sent a second time, and never to another model or address: a retry is the person's choice.
// - A reply that breaks off keeps what arrived, marked as incomplete. The model's private thinking is never part of it.
const { createHash } = require('crypto');

// kind: auth | model | limit | credits | policy | network | timeout | stream | redirect | stopped | server
class CompatError extends Error { constructor(kind, message, more = {}) { super(message); this.kind = kind; Object.assign(this, more); } }

const LOOPBACK = /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/i;
const isLoopback = (url) => { try { return LOOPBACK.test(new URL(url).hostname); } catch { return false; } };
const isHomeNetwork = (url) => { try { const h = new URL(url).hostname; return LOOPBACK.test(h) || /^(10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$|\.local$/i.test(h); } catch { return false; } };
// The base address as people paste it ("…/v1/chat/completions" too). Throws a plain sentence when it can't be used.
function cleanUrl(text) {
  let u; const t = String(text || '').trim();
  try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(t) ? t : (/^(localhost|127\.|\[::1\])/i.test(t) ? 'http://' : 'https://') + t); } catch { throw new CompatError('address', 'That is not a web address. It looks like https://example.com/v1'); }
  if (!/^https?:$/.test(u.protocol)) throw new CompatError('address', 'The address must start with https:// (or http:// for a program on this computer).');
  if (u.username || u.password) throw new CompatError('address', 'Leave the user name and password out of the address. The key has its own box.');
  if (u.search || u.hash) throw new CompatError('address', 'Leave out everything from the ? or # on.');
  if (u.protocol === 'http:' && !isHomeNetwork(u.href)) throw new CompatError('address', 'This address is not encrypted (http://), so others could read your messages and your key. Use its https:// address.');
  return (u.origin + u.pathname).replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/i, '');
}
const keyId = (key) => key ? createHash('sha256').update(key).digest('hex').slice(0, 16) : '';
// Text without the key, in every form a service may repeat it.
function hide(text, keys) {
  let t = String(text ?? '');
  for (const k of [].concat(keys || [])) if (k && k.length >= 6) for (const f of new Set([k, encodeURIComponent(k), Buffer.from(k).toString('base64')])) t = t.split(f).join('<hidden>');
  return t.replace(/\bBearer\s+[^\s"',;]{6,}/gi, 'Bearer <hidden>').replace(/\bsk-[A-Za-z0-9_-]{8,}/g, '<hidden>');
}

// --- thinking ---
// Some models write their private thinking into the answer as <think>…</think>. It is taken out only where models put it: at the very
// start of the answer (several in a row too). The same words later on, for example in code about HTML, are the answer and stay.
const TAGS = ['think', 'thinking', 'thought', 'reasoning'], OPENERS = TAGS.map((t) => `<${t}>`);
class ThinkFilter {
  constructor() { this.buf = ''; this.close = ''; this.at = 'start'; this.thought = false; }
  push(more) {
    if (this.at === 'text') return more;
    this.buf += more; let out = '';
    for (;;) {
      if (this.at === 'start') {
        const s = this.buf.trimStart(), low = s.toLowerCase(), open = OPENERS.find((o) => low.startsWith(o));
        if (open) { this.at = 'think'; this.thought = true; this.close = open.replace('<', '</'); this.buf = s.slice(open.length); continue; }
        if (!s || OPENERS.some((o) => o.startsWith(low))) return out; // not enough yet to know
        out = this.thought ? s : this.buf; this.buf = ''; this.at = 'text'; return out;
      }
      const i = this.buf.toLowerCase().indexOf(this.close);
      if (i < 0) { this.buf = this.buf.slice(-(this.close.length - 1)); return out; } // the closing word may be cut between two pieces
      this.buf = this.buf.slice(i + this.close.length); this.at = 'start';
    }
  }
  end() { const rest = this.at === 'start' ? this.buf : ''; this.open = this.at === 'think'; this.buf = ''; return this.thought ? rest.trimStart() : rest; }
}
// Some servers swallow the opening word, so the thinking ends with a lone </think> on its own line. Inside code it is code.
function dropOrphan(text) {
  const m = /(^|\n)[ \t]*<\/(think|thinking|thought|reasoning)>[ \t]*(\n|$)/i.exec(text); if (!m) return text;
  const before = text.slice(0, m.index); if ((before.match(/```/g) || []).length % 2 || new RegExp(`<${m[2]}>`, 'i').test(before)) return text;
  return text.slice(m.index + m[0].length).trimStart();
}
function stripThinking(text) { const f = new ThinkFilter(), t = f.push(String(text ?? '')) + f.end(); return f.thought ? t : dropOrphan(t); }

// --- server-sent events: lines can be cut anywhere, comments (": …") keep the line open ---
function sseReader() {
  let buf = '', data = [];
  const line = (l, out) => { if (l === '') { if (data.length) out.push(data.join('\n')); data = []; } else if (l.startsWith('data:')) data.push(l.slice(l[5] === ' ' ? 6 : 5)); };
  return {
    push(text) { buf += text; const out = []; for (let m; (m = /\r\n|\n|\r(?!$)/.exec(buf)); ) { line(buf.slice(0, m.index), out); buf = buf.slice(m.index + m[0].length); } if (buf.length > 4e6) throw new CompatError('stream', 'the service sent a line that is far too long'); return out; },
    end() { const out = []; if (buf) line(buf.replace(/\r$/, ''), out); buf = ''; line('', out); return out; },
  };
}

// --- requests ---
const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
function resetTime(headers, body, now = Date.now()) {
  const after = Number(headers.get('retry-after')); if (after > 0) return now + after * 1000;
  const r = Number(headers.get('x-ratelimit-reset') || body?.error?.metadata?.headers?.['X-RateLimit-Reset']); if (!(r > 0)) return 0;
  const at = r > 1e12 ? r : r > 1e9 ? r * 1000 : now + r * 1000; return at > now && at < now + 8 * 864e5 ? at : 0;
}
// One request. Follows a redirect only inside the same address (and only when the message is sent on unchanged).
async function send(url, { key, body, signal, accept = 'application/json', method = body ? 'POST' : 'GET' }) {
  for (let hop = 0; ; hop++) {
    const r = await fetch(url, { method, redirect: 'manual', signal, body: body && JSON.stringify(body), headers: { accept, ...(body ? { 'content-type': 'application/json' } : {}), ...(key ? { authorization: `Bearer ${key}` } : {}) } });
    if (![301, 302, 303, 307, 308].includes(r.status)) return r;
    let to; try { to = new URL(r.headers.get('location') || '', url); } catch {}
    await r.body?.cancel().catch(() => {});
    if (!to || to.origin !== new URL(url).origin) throw new CompatError('redirect', `The address sends visitors on to ${to ? to.host : 'another address'}. omniAI did not follow, so your key and messages did not go there. If that is the right place, enter it as the address.`);
    if (hop >= 3 || (body && ![307, 308].includes(r.status))) throw new CompatError('redirect', 'The address keeps sending omniAI elsewhere. Check that it is the API address, for example https://example.com/v1');
    url = to.href;
  }
}
function explain(status, j, headers, { host, model, key }) {
  const raw = typeof j?.error === 'string' ? j.error : j?.error?.message || j?.message || j?.detail || '', said = raw ? ` It said: “${hide(typeof raw === 'string' ? raw : JSON.stringify(raw), key).replace(/\s+/g, ' ').slice(0, 260)}”` : '';
  if (status === 401) return new CompatError('auth', `${host} did not accept the key. Check it, or make a new one on its website.${said}`);
  if (status === 402) return new CompatError('credits', `${host} wants credit on your account for this request. omniAI never buys any; choose a free model, or see your account there.${said}`);
  if (status === 429) { const retryAt = resetTime(headers, j); return new CompatError('limit', `${host} says you reached a limit for now${retryAt ? ` (it resets about ${clock(retryAt)})` : ''}. Free models allow only so many messages per minute and per day.${said}`, { retryAt }); }
  if (status === 403 || /data policy|privacy|guardrail|moderation|flagged|not available in your (country|region)/i.test(raw)) return new CompatError('policy', `${host} refused this because of its rules or your settings there.${said}`);
  if (!model && status === 404) return new CompatError('model', `${host} has no list of models at this address. Check the address, or type the model’s name yourself.${said}`);
  if (status === 404 || (status === 400 && /model/i.test(raw))) return new CompatError('model', `${host} does not offer the model “${model}” to you right now.${said}`);
  if (status === 408 || status === 504) return new CompatError('timeout', `${host} took too long to answer.${said}`);
  if (status === 503) return new CompatError('server', model ? `${host} has nobody free to run “${model}” with your settings right now.${said}` : `${host} is busy right now. Try again in a minute.${said}`);
  return new CompatError('server', `${host} answered with an error (${status}).${said}`);
}
function netError(e, host, signal) {
  if (e instanceof CompatError) return e;
  if (signal?.aborted) return new CompatError('stopped', 'Stopped by you.');
  const code = e?.cause?.code || e?.code || '';
  if (e?.name === 'TimeoutError' || /TIMEOUT/.test(code)) return new CompatError('timeout', `${host} did not answer in time.`);
  return new CompatError('network', `omniAI could not reach ${host}${/ECONNREFUSED/.test(code) ? ': nothing is listening there. Is the program running?' : /ENOTFOUND|EAI_AGAIN/.test(code) ? ': the address was not found, or this computer is offline.' : /CERT|SSL|TLS/i.test(code) ? ': its security certificate is not valid.' : '. Check your internet connection.'}`);
}
const readJson = async (r) => { const t = await r.text(); try { return JSON.parse(t); } catch { return t.trim().startsWith('<') ? {} : { message: t.slice(0, 300) }; } };

// The service's own list of models, as it gives it.
async function listModels({ url, key }, { signal, ms = 20000 } = {}) {
  const host = new URL(url).host, all = []; let next = `${url}/models`;
  try {
    for (let page = 0; next && page < 20; page++) {
      const r = await send(next, { key, signal: AbortSignal.any([AbortSignal.timeout(ms), ...(signal ? [signal] : [])]) }), j = await readJson(r);
      if (!r.ok) throw explain(r.status, j, r.headers, { host, model: '', key });
      const rows = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : Array.isArray(j.models) ? j.models : null;
      if (!rows) throw new CompatError('stream', `${host} did not send a list of models. You can still type the model's name yourself.`);
      all.push(...rows.filter((m) => m && typeof (m.id || m.name) === 'string'));
      const more = typeof j.links?.next === 'string' ? new URL(j.links.next, next) : null; next = more && more.origin === new URL(url).origin ? more.href : '';
    }
  } catch (e) { throw netError(e, host, signal); }
  return all.map((m) => ({ ...m, id: m.id || m.name }));
}

const textOf = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => typeof x === 'string' ? x : x?.type === 'text' || x?.text ? String(x.text || '') : '').join('') : '';
// One answer, as it is written. onText(text so far). Returns { text, model, finish, usage, streamed, thought }.
// Errors carry `partial`: the text that had arrived.
async function chat({ url, key, model, messages, more = {} }, { signal, onText = () => {}, firstMs = 180000, idleMs = 90000, totalMs = 15 * 60000, until } = {}) {
  const host = new URL(url).host, slow = new AbortController(), all = AbortSignal.any([slow.signal, AbortSignal.timeout(totalMs), ...(signal ? [signal] : [])]);
  let timer, text = '', finish = '', usage = null, served = '', thought = false, done = false, pieces = 0, reader;
  const wait = (ms) => { clearTimeout(timer); timer = setTimeout(() => slow.abort(new DOMException('slow', 'TimeoutError')), ms); };
  const filter = new ThinkFilter();
  const add = (t) => { const v = filter.push(t); if (v) { text += v; if (text.length > 2e6) throw new CompatError('stream', `${host} kept writing without an end`); onText(text); } };
  const broke = (j) => { const e = j.error || j.choices?.[0]?.error; if (!e) return; const x = explain(Number(e.code) || 500, { error: e }, new Headers(), { host, model, key }); throw x; };
  const take = (j) => {
    if (!j || typeof j !== 'object') throw new CompatError('stream', `${host} sent something omniAI can't read`);
    broke(j); if (typeof j.model === 'string') served = j.model; if (j.usage) usage = j.usage;
    const c = j.choices?.[0]; if (!c) return;
    const d = c.delta || c.message || {}; if (d.reasoning || d.reasoning_content || d.reasoning_details?.length) thought = true; // its private thinking: never shown or shared
    add(textOf(d.content)); if (c.finish_reason) finish = c.finish_reason;
    if (c.finish_reason === 'error') throw new CompatError('stream', `${host} stopped with an error in the middle of the answer`);
  };
  try {
    wait(firstMs);
    const r = await send(`${url}/chat/completions`, { key, signal: all, accept: 'text/event-stream, application/json', body: { model, messages, stream: true, ...more } });
    if (!r.ok) throw explain(r.status, await readJson(r), r.headers, { host, model, key });
    if (!/event-stream/i.test(r.headers.get('content-type') || '')) { // a server without streaming gives the whole answer at once
      const j = await readJson(r); if (!j.choices && !j.error) throw new CompatError('stream', `${host} answered, but not in the way an AI service does. Is this its API address? It often ends in /v1`);
      take(j); done = true;
    } else {
      const dec = new TextDecoder(), sse = sseReader(); reader = r.body.getReader();
      const each = (list) => { for (const d of list) { if (d.trim() === '[DONE]') { done = true; continue; } let j; try { j = JSON.parse(d); } catch { throw new CompatError('stream', `${host} sent something omniAI can't read`); } pieces++; take(j); } };
      while (!done) { wait(pieces ? idleMs : firstMs); const { value, done: end } = await reader.read(); if (end) { each(sse.push(dec.decode())); each(sse.end()); break; } each(sse.push(dec.decode(value, { stream: true }))); if (until?.({ text, thought, pieces })) { done = true; finish ||= 'enough'; } }
      if (!done && !finish) throw new CompatError('stream', `the connection to ${host} ended before the answer was complete`);
    }
    text += filter.end(); thought ||= filter.thought;
  } catch (e) { const x = netError(slow.signal.aborted && !signal?.aborted ? slow.signal.reason : e, host, signal); x.partial = text.trim(); x.pieces = pieces; x.message = hide(x.message, key); throw x; }
  finally { clearTimeout(timer); reader?.cancel().catch(() => {}); }
  if (!filter.thought) text = dropOrphan(text);
  return { text: text.trim(), model: served, finish, usage, streamed: pieces > 0, thought };
}
module.exports = { CompatError, cleanUrl, isLoopback, isHomeNetwork, keyId, hide, ThinkFilter, stripThinking, sseReader, listModels, chat, send };
