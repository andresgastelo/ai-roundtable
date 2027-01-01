// "Free models only": is a model listed at $0 for a plain text chat? The model picker and every message use this same check.
// Written from OpenRouter's documentation (docs/guides/overview/models, …/routing/provider-selection, …/model-variants/free), 2027-01-01:
// - prompt and completion are always there; "-1" means the price changes per request (a router).
// - request left out = no fee per message. Cached input and thinking left out = billed at the prompt and completion price.
// - overrides = other prices at certain sizes or times.
// A name that ends in ":free" proves nothing by itself, and a list is not a promise: prices can change, so the list is read again after TTL.
const { listModels, keyId } = require('./compat.js');
const TTL = 10 * 60000;
const MUST = ['prompt', 'completion'], MAY = ['request', 'internal_reasoning', 'input_cache_read', 'input_cache_write', 'input_cache_write_1h'];
// Prices of things a text chat never uses: they don't count.
const UNUSED = new Set(['image', 'image_token', 'image_output', 'audio', 'audio_output', 'input_audio_cache', 'web_search', 'discount', 'video', 'video_output']);
const NAMES = { prompt: 'what you send', completion: 'its answer', request: 'each message', internal_reasoning: 'its thinking', input_cache_read: 'remembered text', input_cache_write: 'remembering text', input_cache_write_1h: 'remembering text' };
// → 'zero' | 'more' | 'changes' | 'bad'
function price(v) {
  if (typeof v === 'string') { if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v.trim())) return 'bad'; v = Number(v.trim()); }
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'bad';
  return v === 0 ? 'zero' : v < 0 ? 'changes' : 'more';
}
const paid = (why) => ({ status: 'paid', why }), unsure = (why) => ({ status: 'unverified', why });
function check(p, must) {
  for (const k of Object.keys(p)) {
    if (UNUSED.has(k) || k === 'overrides') continue;
    const v = price(p[k]), what = NAMES[k] || `“${String(k).slice(0, 30)}”`;
    if (v === 'more') return MUST.includes(k) || MAY.includes(k) ? paid(`It has a price for ${what}.`) : unsure(`It lists a price omniAI does not know: ${what}.`);
    if (v === 'changes') return unsure('Its price changes with every message, because it passes them on to other models.');
    if (v === 'bad') return unsure(`Its price for ${what} is missing or unreadable.`);
  }
  for (const k of must) if (!(k in p)) return unsure(`Its price for ${NAMES[k]} is missing.`);
  return null;
}
function classify(m, now = Date.now()) {
  if (!m) return unsure('It is not in the service’s list of models.');
  const out = m.architecture?.output_modalities; if (Array.isArray(out) && !out.includes('text')) return unsure('It does not answer in text.');
  if (m.expiration_date && Date.parse(m.expiration_date) < now) return unsure('The service has retired it.');
  const p = m.pricing; if (!p || typeof p !== 'object' || Array.isArray(p)) return unsure('The service does not say what it costs.');
  const bad = check(p, MUST); if (bad) return bad;
  if (p.overrides !== undefined) {
    if (!Array.isArray(p.overrides)) return unsure('It has extra prices omniAI can’t read.');
    for (const o of p.overrides) {
      if (!o || typeof o !== 'object') return unsure('It has extra prices omniAI can’t read.');
      const rates = Object.fromEntries(Object.entries(o).filter(([k]) => !/^(min_|max_|utc_)/.test(k))), x = check(rates, []);
      if (x) return x.status === 'paid' ? paid(`${x.why} (only for long chats or at certain hours)`) : x;
    }
  }
  return { status: 'free', why: '' };
}
// What kind of name it is: some names stand for other models.
const kindOf = (m) => /^openrouter\/free$/.test(m.id) ? 'router' : m.alias_target || String(m.id).startsWith('~') ? 'alias' : '';
const isText = (m) => { const a = m.architecture || {}; return (!Array.isArray(a.output_modalities) || a.output_modalities.includes('text')) && (!Array.isArray(a.input_modalities) || a.input_modalities.includes('text')); };
const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n * 1e6 : 0; };
const row = (m) => { const c = classify(m); return { id: m.id, name: String(m.name && m.name !== m.id ? m.name : m.id).slice(0, 120), context: Number(m.context_length || m.top_provider?.context_length) || 0, price: m.pricing ? c.status : 'unknown', why: c.why, in: num(m.pricing?.prompt), out: num(m.pricing?.completion), kind: kindOf(m), to: m.alias_target?.slug || '' }; };

function createCatalog({ ttl = TTL, now = Date.now, list = listModels } = {}) {
  const lists = new Map(); // address + key → { at, models }: a new address or key starts from nothing
  const slot = (s) => `${s.url}|${keyId(s.key)}`;
  async function read(s, { force = false, signal } = {}) {
    const k = slot(s), old = lists.get(k); if (!force && old && now() - old.at < ttl) return old;
    const fresh = { at: now(), models: await list(s, { signal }) }; if (lists.size > 50) lists.clear(); lists.set(k, fresh); return fresh;
  }
  // Before a message of a "free models only" AI. Never answers from an expired list.
  async function verify(s, o) {
    let l; try { l = await read(s, o); } catch (e) { if (e.kind === 'stopped') throw e; return { ok: false, status: 'unverified', why: `omniAI could not check today’s price: ${e.message}` }; }
    const m = l.models.find((x) => x.id === s.model), c = classify(m, now());
    return { ok: c.status === 'free', ...c, at: l.at, kind: m ? kindOf(m) : '', slugs: m ? [m.id, m.canonical_slug, m.alias_target?.slug].filter(Boolean) : [] };
  }
  const peek = (s) => { const l = lists.get(slot(s)); return l && now() - l.at < ttl ? classify(l.models.find((x) => x.id === s.model), now()) : null; };
  return { read, verify, peek, rows: async (s, o) => { const l = await read(s, o); return { at: l.at, models: l.models.filter(isText).map(row) }; } };
}
module.exports = { classify, price, createCatalog, row, TTL };
