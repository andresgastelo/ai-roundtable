// omniAI in your language. The page is written in English; this puts every text it shows into the chosen language:
// labels, buttons, help, tooltips, questions and messages from the program. What people and AIs write is never touched.
// The texts are in public/lang/<language>.json: { "English text": "translation" }. {0} is a part that changes, <0>…</0> is
// bold, a link or code inside the sentence. scripts/i18n-extract.js lists every English text.
(function (root) {
  'use strict';
  const LANGS = { en: 'English', es: 'Español', zh: '简体中文' };
  // What to tell the AIs, so their answers, plans and reviews are in that language too.
  const FOR_AIS = { es: 'Spanish (español)', zh: 'Simplified Chinese (简体中文)' };
  const rule = (lang) => (FOR_AIS[lang] ? `LANGUAGE: the user reads ${FOR_AIS[lang]}. Write everything they read in it: answers, plans, summaries, reviews, questions, and the text inside what you make for them, unless they write in or ask for another language. Keep as they are: code, commands, file names, and words omniAI asks for exactly (PASS, LGTM, READY TO SHIP, NOT READY, headings and JSON keys it gives you).` : '');
  const pickLang = (saved, browserLangs) => (LANGS[saved] ? saved : (browserLangs || []).map((l) => String(l).toLowerCase().slice(0, 2)).find((l) => LANGS[l]) || 'en');

  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const words = (s) => /[A-Za-z]{2,}/.test(s);

  function createTranslator(dict) {
    const exact = new Map(), patterns = [], cache = new Map(), missed = new Set();
    const all = Object.entries(dict); // "… · 3 times": the parts between dots are looked up on their own
    for (const [k, v] of all) if (k.startsWith('· ') && v.startsWith('· ')) all.push([k.slice(2), v.slice(2)]);
    for (const [k, v] of all) {
      if (!/\{\d+\}/.test(k)) { exact.set(k, v); continue; }
      const parts = k.split(/(\{\d+\})/), ids = [];
      const re = parts.map((p) => { const m = p.match(/^\{(\d+)\}$/); if (!m) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'); ids.push(m[1]); return '([\\s\\S]*?)'; }).join('');
      const fixed = parts.filter((p) => !/^\{\d+\}$/.test(p)), weight = fixed.join('').replace(/[^A-Za-z]/g, '').length;
      if (weight < 4) continue; // "{0} in {1}" would fit nearly any sentence
      patterns.push({ re: new RegExp(`^${re}$`), ids, v, weight, need: fixed.sort((a, b) => b.length - a.length)[0].trim() });
    }
    patterns.sort((a, b) => b.weight - a.weight); // the most exact one first
    const look = (s, depth) => {
      if (exact.has(s)) return exact.get(s);
      for (const p of patterns) {
        if (!s.includes(p.need)) continue;
        const m = s.match(p.re); if (!m) continue;
        return p.v.replace(/\{(\d+)\}/g, (x, n) => { const i = p.ids.indexOf(n); return i < 0 ? x : inner(m[i + 1], depth + 1); });
      }
      return null;
    };
    const inner = (s, depth) => (!words(s) || depth > 3 ? s : t(s, depth) ?? s);
    // null: nothing to translate here.
    function t(text, depth = 0) {
      const s = clean(text); if (!s || !words(s) || s.length > 6000) return null;
      const key = depth + text.trim(); if (cache.has(key)) return around(text, cache.get(key));
      let out = /\S\s*\n\s*\S/.test(text) ? null : look(s, depth);
      // Several texts put together: by line, then by " · ", then by sentence.
      for (const cut of [/(\s*\n\s*)/, /( · )/, /((?<=[.!?…:)])\s+)/, /(\s+(?=\())/, /(, )/]) {
        if (out != null) break;
        const bits = text.trim().split(cut); if (bits.length < 3) continue;
        let any = false; const done = bits.map((b, i) => { if (i % 2) return b; const r = words(b) ? t(b, depth + 1) : null; if (r != null) any = true; return r ?? b; });
        if (any) { out = done.join(''); break; }
      }
      if (out == null) out = look(s, depth);
      // "🛠 Native Tools", "Claude:": the same text with a picture or a mark around it.
      if (out == null) { const m = s.match(/^([^\p{L}\p{N}<{(@]*)([\s\S]*?)([^\p{L}\p{N}>})\].!?…]*)$/u); if (m && (m[1] || m[3]) && m[2]) { const r = look(m[2], depth); if (r != null) out = m[1] + r + m[3]; } }
      if (out == null && !depth) missed.add(s);
      if (cache.size > 5000) cache.clear();
      cache.set(key, out); return around(text, out);
    }
    const around = (text, out) => (out == null ? null : text.match(/^\s*/)[0] + out + text.match(/\s*$/)[0]);
    return { t, missed, has: (k) => look(clean(k), 0) != null };
  }

  // --- The page ---
  const INLINE = /^(?:B|I|EM|STRONG|CODE|A|BR|SPAN|SMALL|KBD|U)$/, ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const SKIP = /^(?:SCRIPT|STYLE|CODE|PRE|TEXTAREA|SVG|svg|IFRAME)$/;
  const whole = (el) => { // a sentence with bold, links or code in it
    let txt = false, tag = false;
    for (const k of el.childNodes) { if (k.nodeType === 3) { if (k.data.trim()) txt = true; } else if (k.nodeType === 1) { tag = true; if (!plain(k)) return false; } }
    return txt && tag;
  };
  const plain = (k) => INLINE.test(k.tagName) && !k.id && !('raw' in k.dataset) && [...k.children].every(plain);
  const NOTE = /^(?:📝|🗑|⛔|👀|✓|✗|⏱|🔁|⚠|🧠|Fix round)/u; // omniAI's own notes inside an AI's answer

  function translatePage(doc, tr) {
    const done = new WeakMap(); // text already put in place: node → what it shows now
    const attrs = (el) => { for (const a of ATTRS) { const v = el.getAttribute(a); if (!v) continue; const d = done.get(el) || {}; if (d[a] === v) continue; const r = tr.t(v); if (r != null) { d[a] = r; done.set(el, d); el.setAttribute(a, r); } } };
    const text = (n) => { if (done.get(n) === n.data) return; const r = tr.t(n.data); if (r != null && r !== n.data) { done.set(n, r); n.data = r; } };
    const sentence = (el) => {
      if (done.get(el.firstChild || el) === el.textContent) return true;
      const kids = []; let blank = false;
      const say = (n) => [...n.childNodes].map((k) => { if (k.nodeType === 3) return k.data; if (k.nodeType !== 1) return ''; const i = kids.push(k) - 1; return k.tagName === 'BR' ? `<${i}/>` : `<${i}>${blank ? '' : say(k)}</${i}>`; }).join('');
      let key = clean(say(el)), r = tr.has(key) ? tr.t(key) : null;
      if (r == null) { kids.length = 0; blank = true; key = clean(say(el)); r = tr.has(key) ? tr.t(key) : null; } // the bold part is filled in by the page
      if (r == null) return false;
      const put = (into, s) => {
        const re = /<(\d+)\/>|<(\d+)>([\s\S]*?)<\/\2>/g; const out = []; let at = 0, m;
        while ((m = re.exec(s))) { if (m.index > at) out.push(doc.createTextNode(s.slice(at, m.index))); const k = kids[m[1] ?? m[2]]; if (k) { if (m[2] != null && !blank) put(k, m[3]); out.push(k); } at = re.lastIndex; }
        if (at < s.length) out.push(doc.createTextNode(s.slice(at)));
        into.replaceChildren(...out);
      };
      put(el, r); for (const k of kids) { attrs(k); if (blank) walk(k); }
      if (el.firstChild) done.set(el.firstChild, el.textContent);
      return true;
    };
    function walk(n) {
      if (n.nodeType === 3) return text(n);
      if (n.nodeType !== 1) return;
      if (SKIP.test(n.tagName)) return attrs(n);
      if ('raw' in n.dataset) { for (const p of n.querySelectorAll('p, li')) if (NOTE.test(p.textContent)) whole(p) ? sentence(p) : p.childNodes.forEach(text); for (const u of n.querySelectorAll('[data-app]')) kidsOf(u); return; }
      attrs(n);
      if (whole(n) && sentence(n)) return;
      kidsOf(n);
    }
    const kidsOf = (n) => { for (const k of [...n.childNodes]) walk(k); };
    const rawAbove = (n) => { const el = n.nodeType === 1 ? n : n.parentElement, r = el?.closest('[data-raw], [data-app]'); return !!r && 'raw' in r.dataset && r !== n; };
    // The biggest sentence this is a part of.
    const top = (n) => { let el = n.nodeType === 1 ? n : n.parentElement; while (el?.parentElement && INLINE.test(el.tagName) && whole(el.parentElement)) el = el.parentElement; return el; };
    const see = (list) => {
      const todo = new Set();
      for (const m of list) {
        if (m.type === 'attributes') { if (!rawAbove(m.target)) attrs(m.target); continue; }
        if (m.type === 'childList' && m.target.nodeType === 1 && !whole(m.target) && !INLINE.test(m.target.tagName)) { m.addedNodes.forEach((n) => todo.add(n)); continue; }
        const el = top(m.target); if (el) todo.add(el);
      }
      for (const n of todo) if (n.isConnected && !(n.nodeType === 1 && SKIP.test(n.tagName)) && !rawAbove(n) && !n.parentElement?.closest('code, pre, textarea')) walk(n);
      watch.takeRecords(); // our own changes
    };
    const watch = new MutationObserver(see);
    walk(doc.body);
    watch.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    return { stop: () => watch.disconnect() };
  }

  const api = { LANGS, rule, pickLang, createTranslator, translatePage };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.i18n = api;
})(typeof window !== 'undefined' ? window : globalThis);
