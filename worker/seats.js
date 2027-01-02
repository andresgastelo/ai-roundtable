// Your own AIs in the team: models reached over an address and a key (OpenRouter or any compatible service), and extra Ollama seats.
// Kept in DATA_DIR/seats.json, readable only by this computer's user, the same way as the keys of 🧰 Shared tools.
// The key never leaves this file except to the address it was entered for: not to the page, a chat, an export, a log or an error.
const fs = require('fs');
const { readJson, writeJson } = require('./store.js');
const { cleanUrl, isLoopback, isHomeNetwork, hide } = require('./compat.js');
class SeatError extends Error {}
const OPENROUTER = process.env.OMNI_OPENROUTER_URL || 'https://openrouter.ai/api/v1'; // the other address is for the tests
const ID = /^(custom|ollama):[a-z0-9][a-z0-9-]{0,39}$/, MODEL = /^[~@]?[\w.:\-/@]{1,120}$/;
const clean = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function createSeats({ file, consents, log = () => {}, taken = () => [], slug }) {
  let cache = null;
  const all = () => cache ||= (readJson(file, { v: 1, seats: [] }, { ok: (v) => v && Array.isArray(v.seats), log }).seats).filter((s) => s && ID.test(s.id) && typeof s.name === 'string');
  const keep = (f, v) => { writeJson(f, v); for (const x of [f, f + '.bak']) try { fs.chmodSync(x, 0o600); } catch {} };
  const save = (seats) => { keep(file, { v: 1, seats }); cache = seats; };
  const get = (id) => all().find((s) => s.id === id) || null;
  const need = (id) => { const s = get(id); if (!s) throw new SeatError('That AI is not in the list any more.'); return s; };
  const host = (s) => s.kind === 'ollama' ? '' : new URL(s.url).host;
  // What the page may see: never the key, only whether there is one.
  const view = (s) => { const { key, ...rest } = s; return { ...rest, hasKey: !!key, host: host(s), okays: Object.keys(okays()).filter((k) => k.startsWith(s.id + '|')).length }; };

  // look: only to read a list of models or to test; its name is not final, and some lists need no key.
  function read(cfg, old = null, look = '') {
    const kind = old ? old.kind : cfg.kind === 'ollama' ? 'ollama' : 'custom', name = clean(cfg.name ?? old?.name, 40);
    if (look) {} else if (!name || /[<>[\]"]/.test(name)) throw new SeatError('Give it a short name, like “Skeptic” or “Free GLM”.');
    if (!look && [...taken(), ...all().filter((s) => s.id !== old?.id).map((s) => s.name)].some((n) => n.toLowerCase() === name.toLowerCase())) throw new SeatError(`There is already an AI called “${name}”. Choose another name, so everyone knows who is talking.`);
    const model = clean(cfg.model ?? old?.model, 130); if (model && !MODEL.test(model)) throw new SeatError('That model name has characters a model name can’t have. Check the spelling.');
    const s = { ...(old || {}), kind, name, model, instructions: String(cfg.instructions ?? old?.instructions ?? '').trim().slice(0, 2000) };
    if (kind === 'ollama') { delete s.key; return s; }
    if (!model && look !== 'list') throw new SeatError('Choose a model first, or type its name.');
    s.preset = (cfg.preset ?? old?.preset) === 'openrouter' ? 'openrouter' : 'custom';
    try { s.url = s.preset === 'openrouter' ? OPENROUTER : cleanUrl(cfg.url ?? old?.url); } catch (e) { throw new SeatError(e.message); }
    let key = typeof cfg.key === 'string' ? cfg.key.trim().replace(/^Bearer\s+/i, '') : '';
    if (key && (key.length > 500 || !/^[\x21-\x7e]+$/.test(key))) throw new SeatError('That key has spaces or letters a key can’t have. Copy it again.');
    const moved = old && new URL(old.url).origin !== new URL(s.url).origin;
    if (!key && old?.key && !moved && !cfg.forgetKey) key = old.key; // a key never goes along to another address
    if (!key && look !== 'list' && !isHomeNetwork(s.url)) throw new SeatError(moved && old.key ? 'The address changed, so the saved key does not go with it. Enter the key for the new address.' : 'This service needs a key. Make one on its website and put it in the key box.');
    s.key = key; s.freeOnly = !!(cfg.freeOnly ?? old?.freeOnly ?? s.preset === 'openrouter'); s.noTrain = !!(cfg.noTrain ?? old?.noTrain);
    return s;
  }
  function add(cfg) {
    const list = all(); if (list.length >= 30) throw new SeatError('That is the most AIs you can add (30).');
    const s = read(cfg), base = (slug(s.name) || 'ai').slice(0, 30); let id = `${s.kind}:${base}`; for (let n = 2; list.some((x) => x.id === id); n++) id = `${s.kind}:${base}-${n}`;
    const row = { id, ...s, at: Date.now() }; save([...list, row]); log('seat-add', id); return view(row);
  }
  function update(id, cfg) {
    const old = need(id), s = read(cfg, old); s.id = id;
    if (s.url !== old.url || s.key !== old.key || s.model !== old.model || s.freeOnly !== old.freeOnly) delete s.paused; // checked afresh
    if (s.url !== old.url) forget(id); // an OK was for that address only
    save(all().map((x) => x.id === id ? s : x)); log('seat-change', id); return view(s);
  }
  function remove(id) { need(id); save(all().filter((s) => s.id !== id)); try { fs.copyFileSync(file, file + '.bak'); } catch {} forget(id); log('seat-remove', id); } // its key goes from the backup too
  // Stays paused, also after a restart, until the person changes or re-checks it.
  function pause(id, why) { const s = get(id); if (!s) return; save(all().map((x) => x.id === id ? (why ? { ...x, paused: String(why).slice(0, 300) } : (({ paused, ...r }) => r)(x)) : x)); if (why) log('seat-paused', id); }
  const keys = () => { try { return all().map((s) => s.key).filter(Boolean); } catch { return []; } };

  // --- your OK before private text goes to a new place ---
  const okays = () => readJson(consents, {}, { ok: (v) => v && typeof v === 'object' && !Array.isArray(v), log });
  const mark = (id, dest, kind, scope) => [id, dest, kind, scope].map((x) => String(x).slice(0, 200)).join('|');
  const allowed = (id, dest, kind, scope) => !!okays()[mark(id, dest, kind, scope)];
  function allow(id, dest, kind, scope) { const o = okays(); o[mark(id, dest, kind, scope)] = Date.now(); keep(consents, o); log('consent', id, kind); }
  function forget(id) { const o = okays(), left = Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith(id + '|'))); if (Object.keys(left).length !== Object.keys(o).length) { keep(consents, left); try { fs.copyFileSync(consents, consents + '.bak'); } catch {} } }
  const okayCount = () => Object.keys(okays()).length;
  function forgetAll() { const n = okayCount(); keep(consents, {}); try { fs.copyFileSync(consents, consents + '.bak'); } catch {} log('consent-forget-all', n); return n; }
  return { okayCount, forgetAll, list: () => all().map(view), get, view, add, update, remove, pause, keys, hide: (t) => hide(t, keys()), host, allowed, allow, forget, draft: (cfg, look) => ({ ...read(cfg, cfg.id ? need(cfg.id) : null, look) }) };
}

// --- what a message carries ---
const CODE = /^\s*(diff --git |@@ -\d)|```(diff|patch)\b|^CODE CHANGES \(git\)|^\[omniAI task\]|<<<(EDIT|FILE|DELETE)\b/m;
const words = (r) => [r?.user, ...Object.values(r?.replies || {})].filter((x) => typeof x === 'string');
// Project code or a review of it, also when it only comes along in an older round, a quote, a summary or another AI's reply.
function carriesProject({ history = [], message = '', same = {}, brief = '' }) {
  return history.some((r) => r && (r.workdir || r.taskId || r.project || words(r).some((t) => CODE.test(t)))) || [message, brief, ...Object.values(same || {})].some((t) => CODE.test(String(t || '')));
}
// The chat holds something that was said on this computer only: it began with local AIs, or a part was under 🔒.
// It stays that way after an online AI got your OK, so the next AI asks too, and an OK you take back counts again.
function privateSoFar(history, isLocalId) {
  const said = (r) => Object.entries(r?.replies || {}).filter(([, t]) => t).map(([id]) => id);
  const first = (history || []).map(said).find((ids) => ids.length);
  return !!first && (first.every(isLocalId) || history.some((r) => r?.private && said(r).length));
}

// --- where an Ollama model really runs ---
// "This computer's address" is no proof: Ollama also passes some models on to its own servers, and any program can listen there.
// local: the model file is on this computer, by Ollama's own description. cloud: Ollama says it runs elsewhere. Else: unverified.
function whereRuns({ url, name, tag, show }) {
  const away = show?.remote_host || tag?.remote_host;
  if (away || show?.remote_model || tag?.remote_model || /[:-]cloud$/i.test(name)) { let h = 'ollama.com'; try { if (away) h = new URL(away).host; } catch {} return { where: 'cloud', host: h, why: `${name} runs on ${/^(www\.)?ollama\.com/.test(h) ? "Ollama's servers" : h}, not on this computer.` }; }
  if (!isLoopback(url)) { let h = ''; try { h = new URL(url).host; } catch {} return { where: 'unverified', host: h, why: `Your Ollama is on another computer (${h}).` }; }
  const file = tag && /^(sha256:)?[a-f0-9]{12,64}$/i.test(tag.digest || '') && Number(tag.size) > 1000, about = show && (show.details?.format || Object.keys(show.model_info || {}).length);
  return file && about ? { where: 'local', host: '', why: `Ollama has the file of ${name} on this computer.` } : { where: 'unverified', host: new URL(url).host, why: `Ollama did not show that the file of ${name} is on this computer.` };
}

// One message at a time per local server, in order: two models at once can fill the memory. A stopped one leaves the line.
function createLine(width = 1) {
  const lines = new Map();
  return async function inLine(name, fn, { signal, onWait = () => {} } = {}) {
    const l = lines.get(name) || { busy: 0, waiting: [] }; lines.set(name, l);
    if (l.busy >= width) await new Promise((ok, no) => {
      const me = { ok: () => { signal?.removeEventListener('abort', quit); ok(); }, tell: () => onWait(l.waiting.indexOf(me) + 1) };
      const quit = () => { l.waiting = l.waiting.filter((x) => x !== me); l.waiting.forEach((x) => x.tell()); no(signal.reason); };
      if (signal?.aborted) return no(signal.reason);
      signal?.addEventListener('abort', quit, { once: true }); l.waiting.push(me); me.tell();
    }); else l.busy++;
    try { return await fn(); } finally { const next = l.waiting.shift(); if (next) { next.ok(); l.waiting.forEach((x) => x.tell()); } else if (!--l.busy) lines.delete(name); }
  };
}
module.exports = { createSeats, SeatError, OPENROUTER, ID, carriesProject, privateSoFar, whereRuns, createLine };
