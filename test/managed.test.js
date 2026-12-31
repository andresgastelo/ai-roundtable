// Companies: OMNI_UPDATES=off means omniAI never updates itself (IT deploys versions).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

test('OMNI_UPDATES=off: no update offered, Update now refused, the app says IT manages updates', async () => {
  const port = 3700 + Math.floor(Math.random() * 200);
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'omni-managed-'));
  const s = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { stdio: 'ignore',
    env: { ...process.env, PORT: String(port), OPEN_BROWSER: '0', OMNI_STRICT_PORT: '1', OMNI_DATA_DIR: data, OMNI_UPDATES: 'off', OMNI_UPDATE_FEED: 'http://127.0.0.1:9/never' } });
  try {
    const b = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 80; i++) { try { await fetch(`${b}/api/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
    const u = await (await fetch(`${b}/api/update`)).json();
    assert.strictEqual(u.available, false);
    assert.strictEqual(u.managed, true);
    assert.match(u.reason, /organization/);
    const r = await fetch(`${b}/api/update/install`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-omniai': '1' }, body: '{}' });
    assert.strictEqual(r.status, 403);
  } finally { s.kill(); fs.rmSync(data, { recursive: true, force: true }); }
});
