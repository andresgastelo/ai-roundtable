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

test('secret isolation: AI apps and tests never get cloud keys, database URLs or tokens; their own sign-in settings stay', () => {
  const { scrubEnv } = require('../worker/process.js');
  const { env, removed } = scrubEnv({
    PATH: '/bin', HOME: '/h', USERPROFILE: 'C:\\Users\\sam', SESSIONNAME: 'Console',
    AWS_SECRET_ACCESS_KEY: 'x', AWS_PROFILE: 'p', DATABASE_URL: 'postgres://u:p@h/db', STRIPE_KEY: 'sk', GITHUB_TOKEN: 't', NPM_TOKEN: 'n',
    MY_APP_PASSWORD: 'pw', SERVICE_API_KEY: 'k', SSH_AUTH_SOCK: '/tmp/s', AZURE_CLIENT_SECRET: 'a', GOOGLE_APPLICATION_CREDENTIALS: '/k.json',
    CLAUDE_CODE_OAUTH_TOKEN: 'keep', CODEX_HOME: '/c', CLAUDE_CONFIG_DIR: '/cc', GEMINI_CLI_HOME: '/g', OLLAMA_HOST: 'h', GH_CONFIG_DIR: '/gh', GIT_CONFIG_GLOBAL: '/gc',
    NODE_ENV: 'test', LANG: 'en', OMNI_PASS_ENV: 'MY_APP_PASSWORD',
  });
  for (const k of ['AWS_SECRET_ACCESS_KEY', 'AWS_PROFILE', 'DATABASE_URL', 'STRIPE_KEY', 'GITHUB_TOKEN', 'NPM_TOKEN', 'SERVICE_API_KEY', 'SSH_AUTH_SOCK', 'AZURE_CLIENT_SECRET', 'GOOGLE_APPLICATION_CREDENTIALS']) {
    assert.ok(!(k in env), k); assert.ok(removed.includes(k), k);
  }
  for (const k of ['PATH', 'HOME', 'USERPROFILE', 'SESSIONNAME', 'CLAUDE_CODE_OAUTH_TOKEN', 'CODEX_HOME', 'CLAUDE_CONFIG_DIR', 'GEMINI_CLI_HOME', 'OLLAMA_HOST', 'GH_CONFIG_DIR', 'GIT_CONFIG_GLOBAL', 'NODE_ENV', 'LANG']) assert.ok(k in env, k);
  assert.strictEqual(env.MY_APP_PASSWORD, 'pw', 'OMNI_PASS_ENV lets a named variable through');
});

test('small-model answers in other shapes still save files: a file name then a code block, or a block missing its end', () => {
  assert.deepStrictEqual(le.parseLooseBlocks('Sure!\n\n**qa-fix4.txt**\n```\nQA-OK\n```\nDone.'), [{ op: 'write', path: 'qa-fix4.txt', content: 'QA-OK\n' }]);
  assert.deepStrictEqual(le.parseLooseBlocks('File: src/a.js\n```js\nlet a = 1;\n```'), [{ op: 'write', path: 'src/a.js', content: 'let a = 1;\n' }]);
  assert.deepStrictEqual(le.parseLooseBlocks('### notes/x.md\n\n```markdown\n# X\n```'), [{ op: 'write', path: 'notes/x.md', content: '# X\n' }]);
  assert.deepStrictEqual(le.parseLooseBlocks('<<<FILE b.txt\nhello\nworld'), [{ op: 'write', path: 'b.txt', content: 'hello\nworld\n' }]);
  assert.deepStrictEqual(le.parseLooseBlocks('Run this:\n```sh\nnpm test\n```'), [], 'a code block without a file name is not a file');
  assert.deepStrictEqual(le.parseLooseBlocks('CREATE qa-fix4.txt containing QA-OK'), []);
});
