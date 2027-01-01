// Unit tests: how a local AI (Ollama) edits files through omniAI. Run with `npm test`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { parseFileBlocks, safePath, applyFileBlocks, workspaceContext } = require('../worker/localedit.js');

test('file blocks are read, including ones wrapped in a Markdown fence, and deletes', () => {
  const b = parseFileBlocks('Intro\n<<<FILE a.js\nconst a = 1;\n>>>\n<<<FILE src/b.css\n```css\nbody{}\n```\n>>>\n<<<DELETE old.txt>>>\nDone');
  assert.deepStrictEqual(b, [
    { op: 'write', path: 'a.js', content: 'const a = 1;\n' },
    { op: 'write', path: 'src/b.css', content: 'body{}\n' },
    { op: 'delete', path: 'old.txt' },
  ]);
  assert.deepStrictEqual(parseFileBlocks('no blocks, just talk'), []);
});

test('a local AI can only write inside the project: not .git, not secrets, not through links, not outside', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-le-'));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-out-'));
  fs.mkdirSync(path.join(dir, '.git'));
  try { fs.symlinkSync(outside, path.join(dir, 'link'), 'dir'); } catch {}
  for (const bad of ['../x', '/etc/passwd', 'C:/Windows/x', '.git/config', 'a/../../x', '.env', 'config/.env.local', 'key.pem', '', 'a//b', './../x']) {
    assert.strictEqual(safePath(dir, bad), null, bad);
  }
  if (fs.existsSync(path.join(dir, 'link'))) assert.strictEqual(safePath(dir, 'link/evil.txt'), null, 'a link out of the folder');
  assert.strictEqual(safePath(dir, './src\\game.js').rel, 'src/game.js');
  const r = applyFileBlocks(dir, [{ op: 'write', path: 'src/game.js', content: 'x\n' }, { op: 'write', path: '../evil', content: 'x' }, { op: 'delete', path: 'missing.txt' }]);
  assert.deepStrictEqual(r.written, ['src/game.js']);
  assert.deepStrictEqual(r.refused, ['../evil (not allowed)']);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'src', 'game.js'), 'utf8'), 'x\n');
  assert.deepStrictEqual(fs.readdirSync(outside), []);
});

test('the local AI sees the file list and the files that matter, within a budget', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-lectx-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<h1>hi</h1>');
  fs.mkdirSync(path.join(dir, 'node_modules')); fs.writeFileSync(path.join(dir, 'node_modules', 'big.js'), 'x');
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'named one');
  const c = workspaceContext(dir, 'please change notes.txt');
  assert.match(c, /PROJECT FILES \(2\):\nindex\.html\nnotes\.txt/);
  assert.match(c, /<<<FILE notes\.txt\nnamed one\n>>>/);
  assert.match(c, /<<<FILE index\.html\n<h1>hi<\/h1>\n>>>/);
  assert.doesNotMatch(c, /node_modules/);
});
