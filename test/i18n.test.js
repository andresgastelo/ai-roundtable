// omniAI in Spanish and Chinese: nothing left in English, nothing broken by a translation, and what people and AIs write is left alone.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createTranslator, pickLang, rule } = require('../public/i18n.js');
const omni = require('../public/lib.js');
const teach = require('../worker/teach.js');
const ROOT = path.join(__dirname, '..');
const dict = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'lang', `${l}.json`), 'utf8'));
const LANGS = ['es', 'zh'];

test('every text omniAI can show is translated (new text? node --expose-internals scripts/i18n-extract.js --missing es)', { skip: Number(process.versions.node.split('.')[0]) < 22 }, () => {
  for (const l of LANGS) {
    const missing = JSON.parse(execFileSync(process.execPath, ['--expose-internals', path.join(ROOT, 'scripts', 'i18n-extract.js'), '--missing', l], { encoding: 'utf8', maxBuffer: 1e8 }));
    assert.deepStrictEqual(missing, [], `${l}: add these to public/lang/${l}.json`);
  }
});

test('translations keep their links, bold, code and filled-in parts', () => {
  const tags = (s) => (s.match(/<\/?\d+\/?>/g) || []).sort().join(' ');
  for (const l of LANGS) for (const [k, v] of Object.entries(dict(l))) {
    assert.ok(v.trim(), `${l}: empty: ${k}`);
    assert.strictEqual(tags(v), tags(k), `${l}: ${k}`);
    for (const p of v.match(/\{\d+\}/g) || []) assert.ok(k.includes(p), `${l}: ${p} is not in: ${k}`);
    for (const c of k.match(/`[^`{}]+`/g) || []) assert.ok(v.includes(c), `${l}: ${c} changed in: ${k}`);
  }
  for (const [k, v] of Object.entries(dict('zh'))) if (/[a-z]{3,} [a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(v.replace(/<(\d+)>.*?<\/\1>|`[^`]*`|“[^”]*”/g, ''))) assert.fail(`zh still has an English sentence: ${k}`);
});

test('finds the text with names and numbers filled in, in several parts, and leaves the rest alone', () => {
  const t = createTranslator({ 'Error: {0}': 'Error: {0}', 'Task not found.': 'No encuentro esa tarea.', '{0} file{1}': '{0} archivo{1}', 'by {0} and {1}': 'por {1} y {0}', 'nobody': 'nadie', 'Saved.': 'Guardado.', 'Native Tools': 'Herramientas propias', 'Use it?': '¿Usarlo?' });
  assert.strictEqual(t.t('Error: Task not found.'), 'Error: No encuentro esa tarea.');
  assert.strictEqual(t.t(' 3 files '), ' 3 archivos ');
  assert.strictEqual(t.t('by Sam and nobody'), 'por nadie y Sam');
  assert.strictEqual(t.t('Saved.\n\nUse it?'), 'Guardado.\n\n¿Usarlo?');
  assert.strictEqual(t.t('Saved. · 1 file'), 'Guardado. · 1 archivo');
  assert.strictEqual(t.t('🛠 Native Tools'), '🛠 Herramientas propias');
  assert.strictEqual(t.t('something else'), null);
  const t0 = process.hrtime.bigint(), z = createTranslator(dict('zh')); for (let i = 0; i < 400; i++) z.t(`a text nobody translated, number ${i}`);
  assert.ok(Number(process.hrtime.bigint() - t0) / 1e6 < 1500, 'fast enough');
});

test('picks your language when you are new; the AIs are told to answer in it, without touching the words omniAI looks for', () => {
  assert.strictEqual(pickLang('', ['zh-TW', 'en']), 'zh'); assert.strictEqual(pickLang('', ['fr-FR', 'es-PE']), 'es'); assert.strictEqual(pickLang('', ['fr']), 'en'); assert.strictEqual(pickLang('en', ['es']), 'en'); assert.strictEqual(pickLang('xx', []), 'en');
  assert.strictEqual(rule('en'), ''); assert.match(rule('zh'), /Simplified Chinese[\s\S]*PASS, LGTM/);
});

test('requests in Spanish and Chinese start the same things as in English', () => {
  const k = (s) => { const r = omni.makeIntent(s); return r && [r.kind, r.prompt]; };
  for (const [s, want] of [
    ['Genera un video de una llama surfeando', ['video', 'una llama surfeando']], ['Crea un videojuego de llamas', null], ['Haz el video más largo', null], ['hazme una imagen de un volcán', ['picture', 'un volcán']], ['Crea una app de fotos', null],
    ['Haz un modelo 3D de una llama con manta', ['3d', 'una llama con manta']], ['¿cómo hago un video?', null],
    ['生成一个羊驼冲浪的视频', ['video', '羊驼冲浪']], ['做一个视频网站', null], ['画一只羊驼', ['picture', '羊驼']], ['画一个流程图', null], ['制作一个羊驼3D模型', ['3d', '羊驼']], ['做一个羊驼躲石头的网页小游戏', null], ['把这个视频变长一点', null], ['怎么做视频？', null],
  ]) assert.deepStrictEqual(k(s), want, s);
  assert.strictEqual(omni.makeIntent('帮我做一个可以3D打印的羊驼模型，高12厘米').heightMm, 120);
  for (const s of ['打开领英，帮我找工作', '控制我的电脑，申请工作', '帮我找厨师的工作']) assert.strictEqual(omni.doIntent(s)?.kind, 'do', s);
  for (const s of ['怎么找工作？', '介绍一下找工作的经验']) assert.strictEqual(omni.doIntent(s), null, s);
  for (const s of ['教我弹吉他', '我想学Python', 'hazme un curso de redes', 'enséñame guitarra']) assert.ok(teach.course([], s), s);
  for (const s of ['做一个课程网站', '他教我的方法不行', '我想学校放假']) assert.ok(!teach.course([], s), s);
  for (const s of ['还没准备好，必须修复登录', 'No está listo: hay que corregir el inicio']) assert.strictEqual(omni.reviewSaysReady(s), false, s);
});
