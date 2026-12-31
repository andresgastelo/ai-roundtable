// Unit checks for the secret scan, repo names, and the Chat-Diff Fallback patch handling.
const test = require('node:test');
const assert = require('node:assert');
const { scanSecrets, repoSlug } = require('../worker/publish.js');
const { extractDiff } = require('../worker/projects.js');

test('secret scan looks at added lines and flags likely secrets', () => {
  const d = ['+++ b/app.js', '+const key = "sk-ant-abcdefghijklmnopqrstuvwxyz"', '-const old = "AKIAABCDEFGHIJKLMNOP"', '+++ b/.env', '+X=1', '+++ b/.env.example', '+X=', '+++ b/ok.js', '+const n = 5;'].join('\n');
  const hits = scanSecrets(d);
  assert.deepStrictEqual(hits.map((h) => [h.file, h.kind]), [['app.js', 'Anthropic key'], ['.env', 'Secret file']]);
  assert.ok(!hits[0].line.includes('abcdefghijklmnop'), 'the secret itself is not repeated in full');
});

test('repo names from GitHub remotes', () => {
  assert.strictEqual(repoSlug('https://github.com/andresgastelo/omniai-sandbox.git'), 'andresgastelo/omniai-sandbox');
  assert.strictEqual(repoSlug('git@github.com:a/b.git'), 'a/b');
  assert.strictEqual(repoSlug('/tmp/x.git'), '');
});

test('Chat-Diff Fallback: the diff is taken from the reply', () => {
  const reply = 'Here you go:\n```diff\n--- a/x.txt\n+++ b/x.txt\n@@ -1 +1 @@\n-a\n+b\n```\nDone.';
  assert.match(extractDiff(reply), /^--- a\/x\.txt\n\+\+\+ b\/x\.txt/);
  assert.strictEqual(extractDiff('no code here'), '');
});
