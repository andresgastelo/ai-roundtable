// Local AI editing: lets an AI without file tools (Ollama) edit a project for real.
// The AI writes whole files in its reply, in blocks omniAI can read:
//
//   <<<FILE src/game.js
//   …the complete new content…
//   >>>
//   <<<DELETE old.js>>>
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
  'To delete a file: <<<DELETE path/of/the/file.ext>>>\n' +
  'omniAI saves the blocks into the project and runs the project\'s tests for you. Use paths relative to the project folder. ' +
  'Never write inside .git, never write .env files or secrets. Change only what the task needs. After the blocks, write a short summary of what you changed.';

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
  for (const m of s.matchAll(/^<<<DELETE[ \t]+([^\n>]+?)[ \t]*>>>[ \t]*$/gm)) blocks.push({ op: 'delete', path: m[1] });
  return blocks;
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

function applyFileBlocks(dir, blocks) {
  const written = [], deleted = [], refused = [];
  for (const b of blocks.slice(0, MAX_FILES)) {
    const p = safePath(dir, b.path);
    if (!p) { refused.push(`${b.path} (not allowed)`); continue; }
    try {
      if (b.op === 'delete') { if (fs.existsSync(p.full) && fs.statSync(p.full).isFile()) { fs.unlinkSync(p.full); deleted.push(p.rel); } continue; }
      if (Buffer.byteLength(b.content) > MAX_FILE) { refused.push(`${p.rel} (too big)`); continue; }
      fs.mkdirSync(path.dirname(p.full), { recursive: true });
      fs.writeFileSync(p.full, b.content);
      written.push(p.rel);
    } catch (e) { refused.push(`${p.rel} (${e.code || e.message})`); }
  }
  if (blocks.length > MAX_FILES) refused.push(`${blocks.length - MAX_FILES} more files (at most ${MAX_FILES} per turn)`);
  return { written, deleted, refused };
}

module.exports = { EDIT_RULES, listFiles, workspaceContext, parseFileBlocks, safePath, applyFileBlocks };
