// Local AI editing: lets an AI without file tools (Ollama) edit a project for real.
// The AI writes whole files in its reply, in blocks omniAI can read:
//
//   <<<FILE src/game.js
//   …the complete new content…
//   >>>
//   <<<DELETE old.js>>>
//   <<<EDIT src/game.js            (a small change: the SEARCH text must appear exactly once in the file)
//   <<<<<<< SEARCH
//   …lines as they are now…
//   =======
//   …the new lines…
//   >>>>>>> REPLACE
//   >>>
//   <<<READ src/game.js 40-120>>>  (show me these lines, numbered, before I change them)
//
// omniAI checks every path (inside the folder, not .git, not .env, no links out) and writes the files itself.
// The AI never runs commands: omniAI runs the project's own test command for it and sends back the result.
const fs = require('fs');
const path = require('path');

const MAX_FILE = 300 * 1024;
const MAX_FILES = 30;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '__pycache__', 'vendor', 'Library', 'Binaries', 'Intermediate', 'Saved', 'DerivedDataCache']);
const TEXT = /\.(txt|md|json|js|mjs|cjs|jsx|ts|tsx|html?|css|scss|py|rb|go|rs|java|kt|cs|c|h|cpp|hpp|sh|ps1|bat|cmd|yml|yaml|toml|ini|cfg|xml|svg|sql|lua|gd|glsl|vue|svelte|php|swift|gitignore)$/i;

const EDIT_RULES =
  'HOW YOU EDIT FILES HERE: you cannot run tools, so write each file you create or change as a block, exactly like this:\n' +
  '<<<FILE path/relative/to/the/project.ext\n(the COMPLETE new content of the file, not a diff and not an excerpt)\n>>>\n' +
  'For a SMALL change to a big file, use an anchored edit instead of rewriting it (the SEARCH lines must appear exactly ONCE in the file, copied exactly, without line numbers):\n' +
  '<<<EDIT path/of/the/file.ext\n<<<<<<< SEARCH\n(the exact current lines)\n=======\n(the new lines)\n>>>>>>> REPLACE\n>>>\n' +
  'To delete a file: <<<DELETE path/of/the/file.ext>>>\n' +
  'To SEE a file (or some of its lines) before changing it, write only: <<<READ path/of/the/file.ext>>> or <<<READ path/of/the/file.ext 40-120>>> and omniAI shows it with line numbers.\n' +
  'omniAI saves the blocks into the project and runs the project\'s tests for you. Use paths relative to the project folder. ' +
  'Never write inside .git, never write .env files or secrets. Change only what the task needs. After the blocks, write a short summary of what you changed. ' +
  'If the message asks a question, or for your opinion, a grade or a review, just answer it in words: then no blocks are needed.';

function listFiles(dir, max = 400) {
  const out = [];
  const walk = (d, rel, depth) => {
    if (depth > 8 || out.length >= max) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of ents) {
      if (out.length >= max) return;
      if (e.name.startsWith('.') && e.name !== '.gitignore') continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(d, e.name), r, depth + 1); }
      else if (e.isFile()) out.push(r);
    }
  };
  walk(dir, '', 0);
  return out;
}

// What the local AI sees: the file list, then the files the request names, then the main files, within a budget.
function workspaceContext(dir, request = '', budget = 24000) {
  const files = listFiles(dir);
  const req = String(request);
  const named = files.filter((f) => req.includes(f) || req.includes(path.basename(f)));
  const main = files.filter((f) => /^(README\.md|package\.json|index\.html|main\.(js|py|ts)|app\.(js|py|ts)|game\.js|style\.css|src\/[^/]+)$/i.test(f));
  const pick = [...new Set([...named, ...main])].filter((f) => TEXT.test(f));
  let used = 0;
  const parts = [];
  for (const f of pick) {
    let text = '';
    try { const st = fs.statSync(path.join(dir, f)); if (st.size > MAX_FILE) continue; text = fs.readFileSync(path.join(dir, f), 'utf8'); } catch { continue; }
    if (text.includes('\u0000') || used + text.length > budget) continue;
    used += text.length;
    parts.push(`<<<FILE ${f}\n${text}\n>>>`);
  }
  return `PROJECT FILES (${files.length}${files.length >= 400 ? '+' : ''}):\n${files.join('\n') || '(empty folder)'}` +
    (parts.length ? `\n\nCURRENT CONTENT of the files that matter most (same block format you write in):\n${parts.join('\n\n')}` : '') +
    `\n\nIf you need to see another file before changing it, say which one and omniAI will show it next turn.`;
}

function parseFileBlocks(text) {
  const blocks = [];
  const s = String(text).replace(/\r\n/g, '\n');
  for (const m of s.matchAll(/^<<<FILE[ \t]+([^\n]+?)[ \t]*\n([\s\S]*?)\n>>>[ \t]*$/gm)) {
    let content = m[2];
    // Small models often wrap the content in a Markdown code fence as well: drop it.
    const fence = content.match(/^```[\w.+-]*\n([\s\S]*?)\n```\s*$/);
    if (fence) content = fence[1];
    blocks.push({ op: 'write', path: m[1], content: content.endsWith('\n') ? content : content + '\n' });
  }
  for (const m of s.matchAll(/^<<<EDIT[ \t]+([^\n]+?)[ \t]*\n([\s\S]*?)\n>>>[ \t]*$/gm)) {
    const pairs = [];
    for (const e of (m[2] + '\n').matchAll(/^<{7} ?SEARCH[ \t]*\n([\s\S]*?)^={7}[ \t]*\n([\s\S]*?)^>{7} ?REPLACE[ \t]*$/gm)) pairs.push({ search: e[1], replace: e[2] });
    blocks.push({ op: 'edit', path: m[1], pairs });
  }
  for (const m of s.matchAll(/^<<<DELETE[ \t]+([^\n>]+?)[ \t]*>>>[ \t]*$/gm)) blocks.push({ op: 'delete', path: m[1] });
  return blocks;
}
// Small models sometimes answer in another shape. Used only when no proper block was found:
//   a file name line (**hello.txt**, `hello.txt`, ### hello.txt, File: hello.txt) followed by a ``` code block, or
//   a <<<FILE block whose closing >>> is missing (to the end of the reply).
const NAME = /^[\w@.\-]+(\/[\w@.\-]+)*\.[A-Za-z0-9]{1,8}$/;
function parseLooseBlocks(text) {
  const s = String(text).replace(/\r\n/g, '\n');
  const out = [];
  const open = s.match(/^<<<FILE[ \t]+([^\n]+?)[ \t]*\n([\s\S]*)$/m);
  if (open && !/\n>>>[ \t]*$/m.test(open[2])) {
    let c = open[2].replace(/\n```\s*$/, '').replace(/^```[\w.+-]*\n/, '');
    out.push({ op: 'write', path: open[1], content: c.endsWith('\n') ? c : c + '\n' });
    return out;
  }
  for (const m of s.matchAll(/^[ \t]*(?:#{1,4}[ \t]*|(?:File|Filename|Path|Create|Save as)[ \t]*:[ \t]*)?[*_`"']*([^\s*_`"':]+)[*_`"':]*[ \t]*:?[ \t]*\n+```[\w.+-]*\n([\s\S]*?)\n```/gim)) {
    const name = m[1].replace(/^\.\//, '');
    if (!NAME.test(name)) continue;
    out.push({ op: 'write', path: name, content: m[2].endsWith('\n') ? m[2] : m[2] + '\n' });
  }
  return out;
}
// Files the AI asked to see: <<<READ path>>> or <<<READ path 10-80>>>.
function parseReads(text) {
  return [...String(text).replace(/\r\n/g, '\n').matchAll(/^<<<READ[ \t]+([^\n>]+?)(?:[ \t]+(\d+)\s*-\s*(\d+))?[ \t]*>>>[ \t]*$/gm)]
    .slice(0, 8).map((m) => ({ path: m[1], from: m[2] ? Number(m[2]) : 1, to: m[3] ? Number(m[3]) : 0 }));
}
// A file as numbered lines (at most 400). The numbers are for finding places only: they are not part of the file.
function readNumbered(dir, r) {
  const p = safePath(dir, r.path);
  if (!p) return `${r.path}: not allowed.`;
  let text;
  try { if (fs.statSync(p.full).size > MAX_FILE) return `${p.rel}: too big to show.`; text = fs.readFileSync(p.full, 'utf8'); } catch { return `${p.rel}: no such file.`; }
  const lines = text.split('\n'); if (lines.at(-1) === '') lines.pop();
  const from = Math.max(1, r.from || 1), to = Math.min(lines.length, r.to || lines.length, from + 399);
  const w = String(to).length;
  return `${p.rel} (lines ${from}-${to} of ${lines.length}):\n` + lines.slice(from - 1, to).map((l, i) => `${String(from + i).padStart(w)}| ${l}`).join('\n');
}
// Apply anchored replacements: each SEARCH must match exactly once, else the whole file is left unchanged.
function applyPairs(text, pairs) {
  let out = text;
  for (const [i, pr] of pairs.entries()) {
    let search = pr.search, replace = pr.replace;
    if (!search.trim()) return { error: `edit ${i + 1} has an empty SEARCH` };
    let n = out.split(search).length - 1;
    if (n === 0 && search.endsWith('\n')) { search = search.slice(0, -1); replace = replace.replace(/\n$/, ''); n = out.split(search).length - 1; }
    if (n === 0) return { error: `edit ${i + 1}: the SEARCH lines were not found (copy them exactly, without line numbers)` };
    if (n > 1) return { error: `edit ${i + 1}: the SEARCH lines appear ${n} times; add more surrounding lines so they appear once` };
    const at = out.indexOf(search);
    out = out.slice(0, at) + replace + out.slice(at + search.length);
  }
  return { text: out };
}

// A path the AI may write: relative, inside the folder (also after following links), not .git, not secrets.
function safePath(dir, rel) {
  rel = String(rel).trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!rel || rel.length > 300 || path.isAbsolute(rel) || /^[a-z]:/i.test(rel)) return null;
  const segs = rel.split('/');
  if (segs.some((x) => !x || x === '.' || x === '..' || x.toLowerCase() === '.git')) return null;
  if (/(^|\/)\.env(\.|$)|\.(pem|key|pfx|p12)$|(^|\/)id_(rsa|ed25519)/i.test(rel)) return null;
  const root = fs.realpathSync(dir);
  const full = path.resolve(root, ...segs);
  if (!full.startsWith(root + path.sep)) return null;
  let p = path.dirname(full);
  while (!fs.existsSync(p)) p = path.dirname(p);
  const real = fs.realpathSync(p);
  if (real !== root && !real.startsWith(root + path.sep)) return null;
  try { if (fs.lstatSync(full).isSymbolicLink()) return null; } catch {}
  return { full, rel: segs.join('/') };
}

const usesCrlf = (s) => { const n = s.split('\r\n').length - 1; return n > 0 && n * 2 > s.split('\n').length - 1; };
function applyFileBlocks(dir, blocks) {
  const written = [], deleted = [], refused = [];
  for (const b of blocks.slice(0, MAX_FILES)) {
    const p = safePath(dir, b.path);
    if (!p) { refused.push(`${b.path} (not allowed)`); continue; }
    try {
      if (b.op === 'edit') {
        if (!b.pairs.length) { refused.push(`${p.rel} (EDIT block without SEARCH/REPLACE)`); continue; }
        if (!fs.existsSync(p.full)) { refused.push(`${p.rel} (no such file to edit; write it with <<<FILE instead)`); continue; }
        // Git for Windows checks files out with CRLF line endings; the AI writes LF. Compare as LF, save as it was.
        const raw = fs.readFileSync(p.full, 'utf8'), crlf = usesCrlf(raw), lf = (x) => (crlf ? x.replace(/\r\n/g, '\n') : x);
        const r = applyPairs(lf(raw), b.pairs.map((x) => ({ ...x, search: lf(x.search), replace: lf(x.replace) })));
        if (r.error) { refused.push(`${p.rel} (${r.error})`); continue; }
        if (Buffer.byteLength(r.text) > MAX_FILE) { refused.push(`${p.rel} (too big)`); continue; }
        fs.writeFileSync(p.full, crlf ? r.text.replace(/\n/g, '\r\n') : r.text); written.push(p.rel); continue;
      }
      if (b.op === 'delete') { if (fs.existsSync(p.full) && fs.statSync(p.full).isFile()) { fs.unlinkSync(p.full); deleted.push(p.rel); } continue; }
      if (Buffer.byteLength(b.content) > MAX_FILE) { refused.push(`${p.rel} (too big)`); continue; }
      fs.mkdirSync(path.dirname(p.full), { recursive: true });
      let old = ''; try { old = fs.readFileSync(p.full, 'utf8'); } catch {}
      fs.writeFileSync(p.full, usesCrlf(old) ? b.content.replace(/\r?\n/g, '\r\n') : b.content);
      written.push(p.rel);
    } catch (e) { refused.push(`${p.rel} (${e.code || e.message})`); }
  }
  if (blocks.length > MAX_FILES) refused.push(`${blocks.length - MAX_FILES} more files (at most ${MAX_FILES} per turn)`);
  return { written, deleted, refused };
}

// The reply without the blocks: what the AI said to the people.
function stripBlocks(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/^<<<(FILE|EDIT)[ \t]+[^\n]+\n[\s\S]*?\n>>>[ \t]*$/gm, '').replace(/^<<<(DELETE|READ)[^\n]*>>>[ \t]*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

module.exports = { EDIT_RULES, listFiles, workspaceContext, parseFileBlocks, parseLooseBlocks, parseReads, readNumbered, applyPairs, safePath, applyFileBlocks, stripBlocks };
