// The update check and the installer still find the latest version when GitHub's API limit
// (60 questions an hour per network) has run out.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { latestRelease } = require('../server.js');

function stand(handler) {
  return new Promise((ok) => { const s = http.createServer(handler).listen(0, '127.0.0.1', () => ok(s)); });
}

test('latest release: from the API when it answers', async () => {
  const s = await stand((req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ tag_name: 'v9.9.9', assets: [] })); });
  const u = `http://127.0.0.1:${s.address().port}`;
  const got = await latestRelease(u + '/api', u + '/page');
  s.close();
  assert.strictEqual(got.release.tag_name, 'v9.9.9');
  assert.ok(!got.viaPage);
});

test('latest release: API limit reached (403) -> version from the release page redirect, with download links', async () => {
  const s = await stand((req, res) => {
    if (req.url === '/api') { res.statusCode = 403; return res.end('{"message":"API rate limit exceeded"}'); }
    res.statusCode = 302; res.setHeader('location', 'https://github.com/andresgastelo/ai-roundtable/releases/tag/v9.9.9'); res.end();
  });
  const u = `http://127.0.0.1:${s.address().port}`;
  const got = await latestRelease(u + '/api', u + '/page');
  s.close();
  assert.ok(got.viaPage);
  assert.strictEqual(got.release.tag_name, 'v9.9.9');
  assert.match(got.release.zipball_url, /codeload\.github\.com\/andresgastelo\/ai-roundtable\/zip\/refs\/tags\/v9\.9\.9$/);
  const exe = got.release.assets.find((a) => a.name === 'omniAI-windows.exe');
  assert.strictEqual(exe.browser_download_url, 'https://github.com/andresgastelo/ai-roundtable/releases/download/v9.9.9/omniAI-windows.exe');
  assert.ok(got.release.assets.find((a) => a.name === 'omniAI-windows.zip'));
});

test('latest release: no release (404) and a page without a tag both report no release', async () => {
  const s = await stand((req, res) => { res.statusCode = req.url === '/none' ? 404 : req.url === '/api' ? 429 : 200; res.end(''); });
  const u = `http://127.0.0.1:${s.address().port}`;
  assert.deepStrictEqual(await latestRelease(u + '/none', u + '/page'), { status: 404, release: null });
  assert.deepStrictEqual(await latestRelease(u + '/api', u + '/page'), { status: 429, release: null });
  s.close();
});
