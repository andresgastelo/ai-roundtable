'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { releaseConfig } = require('../scripts/release-config.js');

const secrets = { SIGNPATH_API_TOKEN: 't', SIGNPATH_ORGANIZATION_ID: 'o' };

test('signing stays off until the switch is flipped, even with the secrets set', () => {
  assert.deepStrictEqual(releaseConfig({ signing: false }, {}).signing, false);
  const c = releaseConfig({ signing: false, signedExeIsPrimary: true }, secrets);
  assert.strictEqual(c.signing, false);
  assert.strictEqual(c.signedExeIsPrimary, false, 'an unsigned exe is never recommended first');
  assert.match(c.note, /ready/);
});

test('switch on + secrets = signed release; switch on without secrets stops the release', () => {
  assert.deepStrictEqual(releaseConfig({ signing: true }, secrets), { signing: true, signedExeIsPrimary: false, note: 'Code signing: ON' });
  assert.strictEqual(releaseConfig({ signing: true, signedExeIsPrimary: true }, secrets).signedExeIsPrimary, true);
  assert.match(releaseConfig({ signing: true }, { SIGNPATH_API_TOKEN: 't' }).error, /secrets/);
});

test('the committed switch file is valid (two true/false settings)', () => {
  const flags = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '.github', 'signing.json'), 'utf8'));
  assert.strictEqual(typeof flags.signing, 'boolean');
  assert.strictEqual(typeof flags.signedExeIsPrimary, 'boolean');
});

const { releaseNotes, INSTALL_LINE } = require('../scripts/release-notes.js');
const CL = '# Changelog\n\n## 9.9.9 — 2027-01-01\n- New thing.\n\n## 9.9.8 — 2026-12-31\n- Old thing.\n';

test('release notes: unsigned = Node.js install first, exe labelled "Smart App Control may block it"', () => {
  const n = releaseNotes('9.9.9', false, CL);
  assert.match(n, /New thing/); assert.doesNotMatch(n, /Old thing/);
  assert.ok(n.indexOf('the Node.js install') < n.indexOf('omniAI-windows.exe'));
  assert.match(n, /not recommended yet.*Smart App Control may block it/s);
  assert.ok(n.includes(INSTALL_LINE));
  assert.doesNotMatch(n, /omniAI-install\.cmd/, 'a downloaded .cmd is blocked by Smart App Control: never offer it');
});

test('release notes: signed and tested = .exe first, Node.js install second', () => {
  const n = releaseNotes('9.9.9', true, CL);
  assert.ok(n.indexOf('omniAI-windows.exe') < n.indexOf('Node.js install'));
  assert.doesNotMatch(n, /not recommended yet/);
  assert.throws(() => releaseNotes('1.2.3', false, CL), /no section/);
});

test('the real CHANGELOG has a section for the current version', () => {
  const v = require('../package.json').version;
  assert.match(releaseNotes(v, false, fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8')), /\S/);
});
