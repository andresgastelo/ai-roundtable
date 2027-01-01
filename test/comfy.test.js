// 🎬 Free video through ComfyUI: the right steps are sent, it only talks to this computer, and every problem is said in plain words.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createComfy, readWorkflow, fillWorkflow } = require('../worker/comfy.js');
const { createMaker } = require('../worker/maker.js');
const { makeIntent } = require('../public/lib.js');
const { startComfy } = require('./fixtures/fake-comfy.js');

let fake, home, comfy, m;
test.before(async () => {
  fake = await startComfy(); home = fs.mkdtempSync(path.join(os.tmpdir(), 'omniai-video-'));
  comfy = createComfy({ url: () => fake.url, dir: path.join(home, 'wf') }); m = createMaker({ meshy: () => null, comfy, file: path.join(home, 'makes.json'), pollMs: 20 });
});
test.after(() => fake.close());
const end = async (id, mk = m) => { for (let i = 0; i < 400; i++) { const j = mk.get(id); if (['done', 'failed', 'unsure'].includes(j.status)) return j; await new Promise((r) => setTimeout(r, 25)); } throw new Error('never ended'); };
const o = (x) => ({ prompt: 'a "llama" surfing', recipe: 'wan22-5b', size: 'tall', seconds: 5, baseDir: path.join(home, 'chat'), ...x });
const mode = (x) => { fake.state.mode = x; };

test('Wan 2.2: sends your words, the shape and the length, saves the video', async () => {
  mode(''); const j = await end((await m.startVideo(o())).id);
  assert.strictEqual(j.status, 'done', j.error); assert.strictEqual(j.preview, 'result.webm'); assert.ok(fs.statSync(m.filePath(j.id, 'result.webm')).size > 500);
  const g = fake.state.prompts.at(-1).prompt, latent = g[55].inputs;
  assert.deepStrictEqual([g[6].inputs.text, latent.width, latent.height, latent.length], ['a "llama" surfing', 704, 1280, 121]);
  assert.strictEqual(g[37].inputs.unet_name, 'sub\\wan2.2_ti2v_5B_fp16.safetensors', 'a model in a subfolder keeps ComfyUI’s own name for it'); assert.ok(!g[56]);
  assert.match(fake.state.view, /subfolder=omniAI/);
});
test('from a picture: it is uploaded and used as the first image', async () => {
  const j = await end((await m.startVideo(o({ image: { ext: 'png', buf: Buffer.from('x') } }))).id), g = fake.state.prompts.at(-1).prompt;
  assert.strictEqual(j.status, 'done'); assert.strictEqual(g[56].inputs.image, 'up.png'); assert.deepStrictEqual(g[55].inputs.start_image, ['56', 0]); assert.ok(j.files.some((f) => f.name === 'reference.png'));
});
test('problems are said plainly: missing files, refused, out of memory, closed, not open', async () => {
  fake.state.models = false; await assert.rejects(m.startVideo(o()), /missing: wan2\.2_ti2v/); fake.state.models = true;
  mode('reject'); assert.match((await end((await m.startVideo(o())).id)).error, /KSampler: Value not in list/);
  mode('oom'); assert.match((await end((await m.startVideo(o())).id)).error, /shorter video or the small size/);
  mode('forgot'); assert.match((await end((await m.startVideo(o())).id)).error, /closed or forgot/); mode('');
  const off = createMaker({ meshy: () => null, comfy: createComfy({ url: () => 'http://127.0.0.1:9', dir: home }), file: path.join(home, 'm2.json') });
  await assert.rejects(off.startVideo(o()), /ComfyUI is not open/);
  await assert.rejects(m.startVideo(o({ prompt: ' ' })), /what should happen/);
});
test('Stop ends it and it stays stopped; a restart picks up a video that was being made', async () => {
  mode('hold'); const a = await m.startVideo(o()); await m.stop(a.id); await new Promise((r) => setTimeout(r, 120));
  assert.strictEqual(m.get(a.id).error, 'Stopped by you.'); assert.strictEqual(fake.state.stopped.length, 1);
  const b = await m.startVideo(o()), file = path.join(home, 'makes.json'), saved = fs.readFileSync(file, 'utf8');
  mode(''); await end(b.id); fs.writeFileSync(file, saved);
  const again = createMaker({ meshy: () => null, comfy, file, pollMs: 20 }), n = fake.state.prompts.length; again.resume();
  assert.strictEqual((await end(b.id, again)).status, 'done'); assert.strictEqual(fake.state.prompts.length, n, 'not made a second time');
});
test('🖼 a free picture with Z-Image: your words and shape; not with a picture to start from; a video model can not be picked for it', async () => {
  fake.state.picture = true; const p = (x) => o({ kind: 'picture', recipe: 'z-image', size: 'wide', ...x });
  const j = await end((await m.startVideo(p())).id), g = fake.state.prompts.at(-1).prompt; fake.state.picture = false;
  assert.strictEqual(j.status, 'done', j.error); assert.strictEqual(j.kind, 'picture'); assert.strictEqual(j.preview, 'result.png');
  assert.deepStrictEqual([g[27].inputs.text, g[13].inputs.width, g[13].inputs.height], ['a "llama" surfing', 1280, 720]);
  await assert.rejects(m.startVideo(p({ image: { ext: 'png', buf: Buffer.from('x') } })), /from words only/);
  await assert.rejects(m.startVideo(p({ recipe: 'wan22-5b' })), /Pick what makes/); await assert.rejects(m.startVideo(o({ recipe: 'z-image' })), /Pick what makes/);
});
test('only ComfyUI on this computer is ever used', async () => {
  for (const u of ['http://example.com:8188', 'https://127.0.0.1:8188', 'http://127.0.0.1.evil.test:8188', 'file:///etc/passwd', 'x']) assert.strictEqual(await createComfy({ url: () => u, dir: home }).find(), null, u);
});
test('your own ComfyUI workflow: finds where the words go, new seed each time, clear errors', async () => {
  const w = { 1: { class_type: 'LTXVConditioning', inputs: { positive: ['2', 0], negative: ['3', 0] } }, 2: { class_type: 'CLIPTextEncode', inputs: { text: 'old words' } }, 3: { class_type: 'CLIPTextEncode', inputs: { text: 'bad' } }, 4: { class_type: 'KSampler', inputs: { positive: ['1', 0], seed: 5 } }, 5: { class_type: 'LoadImage', inputs: { image: 'a.png' } } };
  const f = fillWorkflow(w, { prompt: 'new', seed: 9, image: 'mine.png' });
  assert.deepStrictEqual([f[2].inputs.text, f[3].inputs.text, f[4].inputs.seed, f[5].inputs.image], ['new', 'bad', 9, 'mine.png']); assert.strictEqual(w[2].inputs.text, 'old words');
  const marked = { 1: { class_type: 'X', inputs: { a: 'cinematic, {prompt}, 4k' } } };
  assert.strictEqual(fillWorkflow(marked, { prompt: '$& x', seed: 1 })[1].inputs.a, 'cinematic, $& x, 4k');
  assert.throws(() => readWorkflow('{"nodes":[],"links":[]}'), /Export \(API\)/); assert.throws(() => readWorkflow('hi'), /not JSON/); assert.throws(() => readWorkflow('{"1":{"class_type":"A","inputs":{}}}'), /\{prompt\}/);
  const id = comfy.addWorkflow('../../My LTX!.json', JSON.stringify(w)); assert.strictEqual(id, 'own:My-LTX'); assert.deepStrictEqual(fs.readdirSync(path.join(home, 'wf')), ['My-LTX.json']);
  assert.strictEqual((await end((await m.startVideo(o({ recipe: id }))).id)).status, 'done'); assert.strictEqual(fake.state.prompts.at(-1).prompt[2].inputs.text, 'a "llama" surfing');
  await assert.rejects(m.startVideo(o({ recipe: 'own:../makes' })), /Pick what makes/);
});
test('what you type: video requests are recognised, games, apps and questions are not', () => {
  assert.deepStrictEqual(makeIntent('Generate a video of a llama surfing, 5 seconds'), { kind: 'video', prompt: 'a llama surfing, 5 seconds', seconds: 5, tall: false });
  assert.strictEqual(makeIntent('create a short cinematic video where a cat dances').tall, false); assert.strictEqual(makeIntent('make me a vertical video for TikTok about coffee').tall, true); assert.strictEqual(makeIntent('generate a video').prompt, '');
  for (const t of ['make a video game with a llama', 'make a video player app', 'how do I make a video?', 'make a script for a video', 'write a video script', 'make a website with a video', 'make a video plan', '@gemini make a video of a cat']) assert.strictEqual(makeIntent(t), null, t);
});
