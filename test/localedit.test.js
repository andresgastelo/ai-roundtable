// Unit tests: how a local AI (Ollama) edits files through omniAI. Run with `npm test`.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const le = require('../worker/localedit.js');
const { parseFileBlocks, safePath, applyFileBlocks, workspaceContext } = le;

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

test('anchored edits change one exact place; missing or repeated anchors leave the file unchanged; READ shows numbered lines', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'le-anchor-'));
  fs.writeFileSync(path.join(dir, 'a.js'), 'let x = 1;\nlet y = 2;\nlet y = 2;\nend();');
  const blocks = le.parseFileBlocks('<<<EDIT a.js\n<<<<<<< SEARCH\nlet x = 1;\n=======\nlet x = 10;\n>>>>>>> REPLACE\n<<<<<<< SEARCH\nend();\n=======\nfinish();\n>>>>>>> REPLACE\n>>>');
  assert.strictEqual(blocks[0].op, 'edit'); assert.strictEqual(blocks[0].pairs.length, 2);
  assert.deepStrictEqual(le.applyFileBlocks(dir, blocks).written, ['a.js']);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'), 'let x = 10;\nlet y = 2;\nlet y = 2;\nfinish();', 'last line without newline still matches');
  const twice = le.applyFileBlocks(dir, le.parseFileBlocks('<<<EDIT a.js\n<<<<<<< SEARCH\nlet y = 2;\n=======\nlet y = 3;\n>>>>>>> REPLACE\n>>>'));
  assert.match(twice.refused[0], /appear 2 times/);
  const none = le.applyFileBlocks(dir, le.parseFileBlocks('<<<EDIT a.js\n<<<<<<< SEARCH\nnope\n=======\nx\n>>>>>>> REPLACE\n>>>\n<<<EDIT missing.js\n<<<<<<< SEARCH\na\n=======\nb\n>>>>>>> REPLACE\n>>>\n<<<EDIT ../out.js\n<<<<<<< SEARCH\na\n=======\nb\n>>>>>>> REPLACE\n>>>'));
  assert.match(none.refused[0], /not found/); assert.match(none.refused[1], /no such file to edit/); assert.match(none.refused[2], /not allowed/);
  assert.strictEqual(fs.readFileSync(path.join(dir, 'a.js'), 'utf8'), 'let x = 10;\nlet y = 2;\nlet y = 2;\nfinish();');
  assert.deepStrictEqual(le.parseReads('<<<READ a.js 2-3>>>\n<<<READ b.js>>>'), [{ path: 'a.js', from: 2, to: 3 }, { path: 'b.js', from: 1, to: 0 }]);
  assert.strictEqual(le.readNumbered(dir, { path: 'a.js', from: 2, to: 3 }), 'a.js (lines 2-3 of 4):\n2| let y = 2;\n3| let y = 2;');
  assert.match(le.readNumbered(dir, { path: '.env' }), /not allowed/);
  assert.strictEqual(le.stripBlocks('Hi\n<<<READ a.js>>>\n<<<EDIT a.js\n<<<<<<< SEARCH\nq\n=======\nr\n>>>>>>> REPLACE\n>>>\nBye'), 'Hi\n\nBye');
});
