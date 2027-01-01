// Small JSON files in omniAI's data folder (projects, tasks, accounts, usage). Rules:
// - Write to a temporary file, then rename: never a half-written file.
// - Keep the previous good version as .bak.
// - A file that can't be read is NEVER treated as empty and overwritten: use the .bak, and keep the damaged file aside.
const fs = require('fs');
const path = require('path');

const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// Windows: an antivirus or backup program can hold a file for a moment.
function retry(fn) {
  for (let i = 0; ; i++) {
    try { return fn(); } catch (e) { if (i >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; wait(20 * 2 ** i); }
  }
}
function parse(file, ok) { const v = JSON.parse(retry(() => fs.readFileSync(file, 'utf8'))); if (!ok(v)) throw new SyntaxError('unexpected content'); return v; }
// Returns the file's value, or `empty` when the file does not exist yet. ok(v) says whether the content makes sense.
function readJson(file, empty, { ok = () => true, log = () => {} } = {}) {
  let bad;
  try { return parse(file, ok); } catch (e) {
    if (e.code === 'ENOENT') { if (!fs.existsSync(file + '.bak')) return empty; }
    else if (!(e instanceof SyntaxError)) throw new Error(`omniAI can't read ${path.basename(file)} right now (${e.code || e.message}). Close programs that may be using it, then try again.`);
    bad = e;
  }
  if (fs.existsSync(file)) { try { fs.copyFileSync(file, `${file}.damaged-${Date.now()}`); } catch {} }
  log('file-damaged', path.basename(file), bad.code || 'content');
  try { return parse(file + '.bak', ok); } catch { return empty; }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const text = JSON.stringify(value, null, 2), tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text);
  try { JSON.parse(fs.readFileSync(file, 'utf8')); fs.copyFileSync(file, file + '.bak'); } catch {} // only a good version becomes the backup
  retry(() => fs.renameSync(tmp, file));
}
module.exports = { readJson, writeJson };
