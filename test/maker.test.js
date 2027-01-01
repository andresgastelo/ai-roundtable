// 🎨 Make: a 3D model is never paid for twice, never without your OK, and never lost once it is made.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMaker, objToStl } = require('../worker/maker.js');
const { makeIntent, readGrades } = require('../public/lib.js');

function setup(mode = '') {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-make-'));
  process.env.FAKE_MESHY = home;
  const set = (m) => fs.writeFileSync(path.join(home, 'mode'), m); set(mode);
  const file = path.join(home, 'makes.json');
  // On Windows the script is started through node, like npm's own .cmd does.
  let cmd = path.join(__dirname, 'fixtures', 'fake-meshy.js');
  if (process.platform === 'win32') { const bat = path.join(home, 'meshy.cmd'); fs.writeFileSync(bat, `@"${process.execPath}" "${cmd}" %*\r\n`); cmd = bat; }
  const fresh = () => createMaker({ meshy: () => cmd, file, pollMs: 20 });
  const calls = () => fs.readFileSync(path.join(home, 'calls'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const paid = () => calls().filter((c) => c[1] === 'create' && /-to-3d$/.test(c[0]));
  const end = async (m, id) => { for (let i = 0; i < 400; i++) { const j = m.get(id); if (['done', 'failed', 'unsure'].includes(j.status)) return j; await new Promise((r) => setTimeout(r, 25)); } throw new Error('never ended: ' + JSON.stringify(m.get(id))); };
  return { home, set, fresh, m: fresh(), calls, paid, end, base: path.join(home, 'chat') };
}
const ok = { prompt: 'a "fox" & co\n100% %PATH% ^x --help', use: 'game', maxCredits: 30 };

test('makes it once, saves the files and the picture, and the words arrive unchanged', async () => {
  const s = setup(), j = await s.end(s.m, (await s.m.start({ ...ok, baseDir: s.base })).id);
  assert.strictEqual(j.status, 'done', j.error); assert.strictEqual(j.credits, 30);
  assert.deepStrictEqual(j.files.map((f) => f.name).sort(), ['model.fbx', 'model.glb', 'model.obj', 'thumbnail.png']);
  assert.strictEqual(j.preview, 'thumbnail.png'); assert.strictEqual(j.facts.triangles, 12345);
  assert.strictEqual(s.paid().length, 1);
  assert.ok(s.paid()[0].includes('--prompt=a "fox" & co 100% %PATH% ^x --help'), JSON.stringify(s.paid()[0]));
  assert.ok(s.m.filePath(j.id, 'model.glb')); assert.strictEqual(s.m.filePath(j.id, '../makes.json'), null); assert.strictEqual(s.m.filePath('../x', 'a'), null);
});

test('no OK, no credits: nothing is sent', async () => {
  for (const [mode, max, why] of [['dear', 30, /now 60 credits, more than the 30/], ['', undefined, /more than the 0/], ['poor', 30, /has 4/]]) {
    const s = setup(mode);
    await assert.rejects(s.m.start({ ...ok, maxCredits: max, baseDir: s.base }), why);
    assert.strictEqual(s.paid().length, 0); assert.deepStrictEqual(fs.readdirSync(s.base), [], 'no empty folder is left');
  }
});

test('a lost connection: "Look again" finds the same model instead of paying for a second one', async () => {
  const s = setup('cut'), { id } = await s.m.start({ ...ok, baseDir: s.base });
  const j = await s.end(s.m, id); assert.strictEqual(j.status, 'unsure'); assert.match(j.error, /pay twice/);
  s.set(''); s.m.again(id);
  assert.strictEqual((await s.end(s.m, id)).status, 'done'); assert.strictEqual(s.paid().length, 1);
});

test('omniAI closes in the middle: the next start goes on with the same model', async () => {
  const s = setup('slow'), { id } = await s.m.start({ ...ok, baseDir: s.base });
  for (let i = 0; i < 200 && s.m.get(id).progress !== 40; i++) await new Promise((r) => setTimeout(r, 25));
  const file = path.join(s.home, 'makes.json'), saved = fs.readFileSync(file, 'utf8');
  s.set(''); await s.end(s.m, id); fs.writeFileSync(file, saved); // as it was when it closed
  const m2 = s.fresh(); m2.resume();
  assert.strictEqual((await s.end(m2, id)).status, 'done'); assert.strictEqual(s.paid().length, 1);
});

test('closed before it was sent: says nothing was spent, and sends nothing by itself', async () => {
  const s = setup(), id = 'mk-0123456789abcdef';
  fs.writeFileSync(path.join(s.home, 'makes.json'), JSON.stringify({ [id]: { id, kind: '3d', prompt: 'x', use: 'game', colour: true, dir: s.home, status: 'sending', sent: true, created: 1 } }));
  s.m.resume(); const j = await s.end(s.m, id);
  assert.strictEqual(j.status, 'failed'); assert.match(j.error, /nothing was spent/); assert.strictEqual(s.paid().length, 0);
});

test('a made model whose download failed is saved later, without new credits; refusals are clear', async () => {
  const s = setup('nodisk'), { id } = await s.m.start({ ...ok, baseDir: s.base });
  const j = await s.end(s.m, id); assert.strictEqual(j.status, 'unsure'); assert.match(j.error, /no new credits/);
  s.set(''); s.m.again(id); assert.strictEqual((await s.end(s.m, id)).status, 'done'); assert.strictEqual(s.paid().length, 1);
  const r = setup('refuse'), a = await r.end(r.m, (await r.m.start({ ...ok, baseDir: r.base })).id);
  assert.strictEqual(a.status, 'failed'); assert.match(a.error, /too few credits/);
  const b = setup('bad'), c = await b.end(b.m, (await b.m.start({ ...ok, baseDir: b.base })).id);
  assert.match(c.error, /too dark/);
});

test('3D printing: an STL in real millimetres, no colours unless you want them, and the printability check', async () => {
  const s = setup(), j = await s.end(s.m, (await s.m.start({ ...ok, use: 'print', heightMm: 120, baseDir: s.base })).id);
  const stl = fs.readFileSync(s.m.filePath(j.id, 'print-120mm.stl'));
  assert.strictEqual(stl.readUInt32LE(80), 4); assert.strictEqual(stl.length, 84 + 4 * 50);
  let top = 0; for (let t = 0; t < 4; t++) for (let v = 1; v < 4; v++) top = Math.max(top, stl.readFloatLE(84 + t * 50 + v * 12 + 4));
  assert.strictEqual(top, 120); assert.match(j.facts.printability, /true/); assert.ok(s.paid()[0].includes('--should-texture=false'));
  assert.throws(() => objToStl('v 0 0 0\nf 1 2 3\n')); assert.throws(() => objToStl(''));
});

test('a picture to start from goes to image-to-3d', async () => {
  const s = setup(), j = await s.end(s.m, (await s.m.start({ use: 'cad', maxCredits: 30, image: { ext: 'png', buf: Buffer.from('x') }, baseDir: s.base })).id);
  assert.strictEqual(s.paid()[0][0], 'image-to-3d'); assert.match(s.paid()[0][2], /^--image-url=.*reference\.png$/); assert.match(j.notes.join(), /not exact/);
});

test('🖼 a picture by your ChatGPT account: saved, or a plain reason; Stop stays stopped; closing omniAI is said', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-draw-')), file = path.join(home, 'makes.json'), src = path.join(home, 'x.PNG'); fs.writeFileSync(src, 'pic');
  let act, stopped = '', saw; const opts = { meshy: () => null, file, draw: (who, q) => { saw = [who, q]; return act(q); }, stopDraw: (t) => { stopped = t; } }, m = createMaker(opts);
  const end = async (id) => { for (let i = 0; i < 200 && m.get(id).status === 'making'; i++) await new Promise((r) => setTimeout(r, 10)); return m.get(id); };
  const go = (x) => m.startDraw({ prompt: 'a "logo"', recipe: 'ai:chatgpt:brother', by: 'ChatGPT (Brother)', size: 'tall', baseDir: home, ...x });
  act = async () => ({ file: src, said: '' }); let j = await end(go({ image: { ext: 'png', buf: Buffer.from('ref') } }).id);
  assert.strictEqual(j.status, 'done', j.error); assert.strictEqual(j.preview, 'result.png'); assert.strictEqual(saw[0], 'chatgpt:brother'); assert.match(saw[1].shape, /9:16/); assert.match(saw[1].image, /reference\.png$/); assert.strictEqual(saw[1].turnId, j.id);
  act = async () => ({ file: '', said: 'I do not have that tool.' }); j = await end(go().id); assert.strictEqual(j.status, 'failed'); assert.match(j.error, /free ChatGPT plan can't.*do not have that tool/);
  let kill; act = () => new Promise((_, no) => { kill = no; }); j = go(); await m.stop(j.id); kill(new Error('codex ended with code 143')); await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(m.get(j.id).error, 'Stopped by you.'); assert.strictEqual(stopped, j.id);
  j = go(); const m2 = createMaker(opts); m2.resume(); await new Promise((r) => setTimeout(r, 30)); assert.match(m2.get(j.id).error, /closed before the picture/);
  assert.throws(() => go({ prompt: ' ' }), /what should be in the picture/);
});

test('what you type: pictures are recognised, apps and questions about pictures are not', () => {
  const p = (t) => makeIntent(t);
  assert.deepStrictEqual([p('draw me a picture of a llama surfing').kind, p('draw me a picture of a llama surfing').prompt], ['picture', 'a llama surfing']);
  assert.match(p('create a logo for a coffee shop called Alpaca').prompt, /^logo for a coffee shop called Alpaca$/); assert.strictEqual(p('generate an image').prompt, '');
  assert.strictEqual(p('make a wide banner image of a beach').wide, true); assert.strictEqual(p('make a vertical photo of a cat').tall, true);
  for (const t of ['make the picture of a cat', 'I need a poster for my band', 'give me a picture: a red car', 'make a sticker that says hello', 'Create an image!']) assert.strictEqual(p(t)?.kind, 'picture', t);
  assert.strictEqual(p('make a 3D model from this picture').kind, '3d'); assert.strictEqual(p('generate a video of a painting').kind, 'video');
  for (const t of ['make an image viewer app', 'make a picture gallery website', 'build a photo editor', 'draw a conclusion from this', 'what is in this picture?', 'make a list of logos', 'write a description of the image', 'build an app with images', 'make a website with pictures of cats', 'create an image upload page', '@claude draw a picture of a cat', 'we need a plan for the logo', 'paint the button blue', 'make the logo bigger', 'make the picture smaller', 'I need the image to load faster', 'make the images responsive', 'make images smaller', 'make the video louder', 'make my video shorter', 'make the 3D model rotate faster', 'make the button image for the menu bigger'])
    assert.strictEqual(makeIntent(t), null, t);
});

test('what you type: requests to make a model are recognised, everything else goes to the AIs', () => {
  const yes = { 'I want to make an asset with Meshy': ['', 'game'], 'make me a 3D model of a llama for 3D printing, 12 cm tall': ['a llama, 12 cm tall', 'print', 120],
    'Can you create a low-poly tree asset for my game?': [/low-poly tree/, 'game'], 'Generate an STL of a phone stand 80mm': [/phone stand/, 'print', 80], 'Make a 3D asset for AutoCAD: an office chair': ['an office chair', 'cad'],
    'make a medieval sword with meshy': ['medieval sword', 'game'], 'I need a 3d printed dragon': ['dragon', 'print'], 'make a game asset: wooden barrel': ['wooden barrel', 'game'] };
  for (const [t, [p, use, mm = 0]] of Object.entries(yes)) { const m = makeIntent(t); assert.ok(m, t); if (p instanceof RegExp) assert.match(m.prompt, p); else assert.strictEqual(m.prompt, p, t); assert.strictEqual(m.use, use, t); assert.strictEqual(m.heightMm, mm, t); }
  for (const t of ['how do I make a 3D model?', 'make a 3D model viewer app', 'make a game asset pipeline', 'build a to-do app', '@claude make a 3d model of a cat', 'make a video game with a llama', 'Make a list of 3D models I need', 'make a website for my 3d printing business',
    'Make a browser game where a llama dodges falling rocks', 'is this 3D model good?', 'make a plan for 3D printing', 'make an app that sells 3D models', '']) assert.strictEqual(makeIntent(t), null, t);
});

test('grades: reads each score and better description, ignores the ones without a score', () => {
  const g = readGrades({ a: '**Score:** 7/10\n**Good:** x\n**Better prompt:** "a fox, sitting"', b: 'Score: 8 / 10\nBetter prompt: y\nz\n\nextra', c: 'I cannot open it. Score: none', d: 'Score: 70/10' });
  assert.strictEqual(g.average, 7.5); assert.deepStrictEqual(g.list.map((x) => x.better), ['a fox, sitting', 'y z', '', '']);
});
