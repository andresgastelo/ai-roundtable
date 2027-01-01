// Lists every piece of text omniAI can show, as the keys used by public/lang/*.json. Needs only Node.js 22.
//   node --expose-internals scripts/i18n-extract.js            prints the keys as JSON
//   node --expose-internals scripts/i18n-extract.js --missing es   prints the ones a language doesn't have yet
// {0}, {1}… stand for the parts that change (a name, a number). <0>…</0> stand for bold, links and code inside a sentence.
'use strict';
const fs = require('fs');
const path = require('path');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const INLINE = new Set(['b', 'i', 'em', 'strong', 'code', 'a', 'br', 'span', 'small', 'kbd', 'u']);
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0', apos: "'", '#39': "'" };
const decode = (s) => s.replace(/&(#?\w+);/g, (x, e) => ENT[e] ?? (/^#\d+$/.test(e) ? String.fromCodePoint(+e.slice(1)) : x));
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const wordy = (s) => /[A-Za-z]{2,}/.test(s.replace(/\{\d+\}|<\/?\d+>/g, ''));

// A small HTML reader: enough for omniAI's own, well-formed markup.
function parse(html) {
  const root = { tag: '#', attrs: {}, kids: [] }; const stack = [root];
  const re = /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+))?)*)\s*\/?>/g;
  let at = 0, m;
  const text = (t) => { if (t) stack.at(-1).kids.push(decode(t)); };
  while ((m = re.exec(html))) {
    text(html.slice(at, m.index)); at = re.lastIndex;
    if (m[2]) { const i = stack.map((x) => x.tag).lastIndexOf(m[2].toLowerCase()); if (i > 0) stack.length = i; } else if (m[3]) {
      const attrs = {}; for (const a of (m[4] || '').matchAll(/([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g)) attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '');
      const el = { tag: m[3].toLowerCase(), attrs, kids: [] }; stack.at(-1).kids.push(el);
      if (!/^(br|img|input|hr|meta|link|source)$/.test(el.tag)) stack.push(el);
    }
  }
  text(html.slice(at)); return root;
}
// The same rule as the page's translator (public/lib.js › translatePage): a sentence with bold or links in it is one text.
const whole = (el) => el.kids.some((k) => typeof k === 'string' && k.trim()) && el.kids.some((k) => k.tag) && (function ok(e) { return e.kids.every((k) => typeof k === 'string' || (INLINE.has(k.tag) && !k.attrs.id && ok(k))); })(el);
function keysOfHtml(html, add) {
  const walk = (el) => {
    if (/^(script|style|code|pre|svg|textarea)$/.test(el.tag)) { attrs(el); return; }
    attrs(el);
    if (whole(el)) { let n = 0; add(el.kids.map(function s(k) { if (typeof k === 'string') return k; const i = n++; return k.tag === 'br' ? `<${i}/>` : `<${i}>${k.kids.map(s).join('')}</${i}>`; }).join('')); el.kids.forEach(function a(k) { if (k.tag) { attrs(k); k.kids.forEach(a); } }); return; }
    for (const k of el.kids) typeof k === 'string' ? add(k) : walk(k);
  };
  const attrs = (el) => { for (const a of ['title', 'placeholder', 'aria-label', 'alt']) if (el.attrs[a]) add(el.attrs[a]); if (el.tag === 'input' && / /.test(el.attrs.value || '')) add(el.attrs.value); };
  walk(parse(html));
}

// Strings in code. keep(node, parents) decides whether a string is something people read.
function keysOfJs(src, add, keep) {
  const tree = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true, allowHashBang: true });
  const flat = (n, ctx) => { // text with {n} for what changes; null when it is not text
    if (n.type === 'Literal') return typeof n.value === 'string' ? n.value : null;
    if (n.type === 'TemplateLiteral') return n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? part(n.expressions[i], ctx) : '')).join('');
    if (n.type === 'BinaryExpression' && n.operator === '+') {
      if (!isText(n)) return null;
      return part(n.left, ctx, true) + part(n.right, ctx, true);
    }
    return null;
  };
  const isText = (n) => n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string') || (n.type === 'BinaryExpression' && n.operator === '+' && (isText(n.left) || isText(n.right)));
  const part = (n, ctx) => { const s = isText(n) ? flat(n, ctx) : null; if (s != null) return s; ctx.rest.push(n); return `{${ctx.n++}}`; };
  (function walk(n, parents) {
    if (!n || typeof n.type !== 'string') return;
    if (isText(n)) {
      const ctx = { n: 0, rest: [] }; const s = flat(n, ctx);
      if (keep(n, parents, s)) add(s, n, parents);
      for (const r of ctx.rest) walk(r, [...parents, n]);
      return;
    }
    for (const k of Object.keys(n)) { if (k === 'type' || k === 'start' || k === 'end') continue; const v = n[k]; if (Array.isArray(v)) v.forEach((x) => walk(x, [...parents, n])); else if (v && typeof v === 'object') walk(v, [...parents, n]); }
  })(tree, []);
}

module.exports = { parse, keysOfHtml, keysOfJs, clean, wordy, read, ROOT };

// --- What people read, and what only code or the AIs read ---
const NOT_ARGS = /^(?:\$|getElementById|querySelector(?:All)?|closest|matches|add|remove|toggle|contains|createElement|addEventListener|removeEventListener|dispatchEvent|fetch|api|getItem|setItem|removeItem|load|store|setAttribute|getAttribute|removeAttribute|require|test|match|matchAll|includes|startsWith|endsWith|indexOf|lastIndexOf|split|getPropertyValue|setProperty|log|runSafe|runShell|resolveCommand|onPath|spawn|spawnSync|execFileSync|pick|has|avatar|run|git|gh|cmd|reduce|replace)$/;
const nameOf = (c) => (c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? c.property.name || '' : '');
const PROMPTS = /^(?:DISCUSS|COMBINE|CONSOLIDATE|BRIEF|REVIEW|PROMPT|STYLE|OPERATE|PLAIN_CHAT|ASKS|guide|appGuide|systemPrompt|toolGuide|buildMessages|[A-Z_]*PROMPT[A-Z_]*|[a-z]\w*Prompt|GUIDE|README)$/;
const AI_TEXT = /^(?:\((?:No new message|Final step|Implementation brief|Combine step|Review step|omniAI: grade|describe the part|max-width|code\)|link\))|TEAM PROJECT|TASK|PROJECT|You are |ABOUT |TEACHING|PINNED|The user's |The user asked|Improve omniAI|- )|Reply exactly|reply exactly|LGTM|TEAM\.md/;
const small = (t) => /\{\d+\}/.test(t) && t.replace(/\{\d+\}|[^A-Za-z]/g, '').length < 4; // the page doesn't look these up (public/i18n.js)
function readable(n, parents, s) {
  const t = clean(s), up = parents.at(-1), call = [...parents].reverse().find((p) => p.type !== 'ConditionalExpression' && p.type !== 'LogicalExpression');
  if (!wordy(t) || t.length < 2 || small(t)) return false;
  if (t.includes('(?:') || /^\/[a-z]+\/\S*$/.test(t)) return false; // a search pattern, an address
  if (up.type === 'Property' && up.key === n) return false;
  if (up.type === 'BinaryExpression' && /[=<>]/.test(up.operator)) return false;
  if (up.type === 'SwitchCase' || up.type === 'MemberExpression') return false;
  if (call.type === 'CallExpression' && nameOf(call.callee) === 'setAttribute' && /^(?:title|placeholder|alt|aria-label|aria-description)$/.test(call.arguments[0].value)) return t !== call.arguments[0].value;
  if (call.type === 'CallExpression' && NOT_ARGS.test(nameOf(call.callee))) return false;
  if (call.type === 'AssignmentExpression' && /^(?:className|id|type|href|src|value|display|name|dataset|cssText|width|height|target|rel|accept|role|color)$/.test(nameOf(call.left))) return false;
  if (call.type === 'Property' && /^(?:id|type|method|v|kind|headers|cls|url|cmd|stdio|encoding|install|login|env|content-type|mode|cache|code)$/.test(nameOf(call.key) || String(call.key.value))) return false;
  if (parents.some((p) => (p.type === 'VariableDeclarator' && PROMPTS.test(nameOf(p.id))) || (p.type === 'FunctionDeclaration' && PROMPTS.test(nameOf(p.id))) || (p.type === 'Property' && /prompt/i.test(nameOf(p.key))))) return false;
  if (AI_TEXT.test(t)) return false;
  if (/^[a-z]+$/.test(t) && parents.some((p) => p.type === 'VariableDeclarator' && /^(?:words|KIND_NAMES|LOCKED_ACTIONS)$/.test(nameOf(p.id)))) return true;
  if (/^[a-z][\w.-]*$/.test(t)) return /^[a-z]{2,}$/.test(t) && parents.some((p) => p.type === 'TemplateLiteral' || (p.type === 'BinaryExpression' && p.operator === '+')) && !/^(?:small|muted|primary|ghost|pill|show|on|off|ok|bad|px)$/.test(t);
  if (/^[\w./:@#-]+$/.test(t) && !/^[A-Z][a-z]+$/.test(t)) return false;
  return true;
}
// In the server only what it sends to the page counts.
const SENT = /^(?:error|why|hint|reason|note|label|loginLabel|loginHint|text|title|message|msg|badge|problem|detail|details|what|say|blocked|warn|warning|help|tip|summary|status|care|cautions?|lines|step|name)$/;
function sent(n, parents, s) {
  if (!readable(n, parents, s)) return false;
  if (parents.some((p) => p.type === 'VariableDeclarator' && /_KNOWN$|^KINDS$/.test(nameOf(p.id)))) return / /.test(clean(s)); // names of models, with what they are good for
  return parents.some((p) => p.type === 'ThrowStatement' || (p.type === 'NewExpression' && /Error|BadRequest/.test(nameOf(p.callee))) || (p.type === 'Property' && SENT.test(nameOf(p.key) || String(p.key.value)))
    || (p.type === 'CallExpression' && /^(?:push|say|stop|T|windowText|no|fail|reject|BadRequest|step|care|note|ask|askUser)$/.test(nameOf(p.callee))) || (p.type === 'AssignmentExpression' && SENT.test(nameOf(p.left))));
}
const SERVER_FILES = ['server.js', ...fs.readdirSync(path.join(ROOT, 'worker')).filter((f) => f.endsWith('.js')).map((f) => 'worker/' + f), 'install/install.js'];

function allKeys() {
  const out = new Map(); // key -> where
  // Each line is a text of its own, so questions keep their paragraphs.
  const add = (where) => (s) => { for (const l of /<\/?\d+>/.test(s) ? [s] : s.trim().split(/\s*\n\s*/)) { const k = clean(l); if (wordy(k) && !out.has(k)) out.set(k, where); } };
  const mixed = (where) => (s) => (/<\/?[a-z][^>]*>/i.test(s) && !/^<[\w-]+>$/.test(s.trim()) ? keysOfHtml(s, add(where)) : add(where)(s));
  const html = read('public/index.html');
  keysOfHtml(html.replace(/<script[\s\S]*?<\/script>/g, ''), add('page'));
  keysOfJs([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n'), mixed('page'), readable);
  keysOfJs(read('public/lib.js'), mixed('page'), readable);
  for (const f of SERVER_FILES) keysOfJs(read(f), add('server'), sent);
  // Texts the rules above don't find, listed by hand.
  for (const k of JSON.parse(read('scripts/i18n-also.json'))) add('server')(k);
  return out;
}
module.exports.allKeys = allKeys;

if (require.main === module) {
  const at = process.argv.indexOf('--missing'), keys = [...allKeys().keys()];
  // scripts/i18n-skip.json: texts no person reads (code words, text only for the AIs), so they need no translation.
  const have = at > 0 ? JSON.parse(read(`public/lang/${process.argv[at + 1]}.json`)) : {}, skip = new Set(JSON.parse(read('scripts/i18n-skip.json')));
  console.log(JSON.stringify(keys.filter((k) => !(k in have) && !skip.has(k)), null, 1));
}
