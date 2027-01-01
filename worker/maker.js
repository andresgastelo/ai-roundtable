// 🎨 Make: 3D models made from the chat with your own Meshy account, and 🎬 videos and 🖼 pictures: free on this computer
// (comfy.js), or pictures with the image tool inside the person's own ChatGPT account (draw).
// - Nothing is paid for without your click: the page shows the estimate first and sends back the most it may cost.
// - Never paid twice: every job has its own id in Meshy's journal, and the task's id is saved before anything else.
//   A lost connection, a timeout or closing omniAI only means looking again at the same task.
// - Jobs run in the background (makes.json), so you can keep chatting, and they go on after a restart.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { runSafe } = require('./process.js');
const { readJson, writeJson } = require('./store.js');

const USES = {
  game: { label: 'a game or Blender', formats: ['glb', 'fbx', 'obj'] },
  print: { label: '3D printing', formats: ['glb', 'obj'] }, // (the STL is made here, in real millimetres)
  cad: { label: 'CAD (AutoCAD, Fusion, SketchUp…)', formats: ['glb', 'obj', 'stl', 'fbx'] },
};
const ID = /^mk-[a-f0-9]{16}$/;
const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
const slug = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || 'model';
class MakeError extends Error {}

// A 3D printing file in real millimetres, from the OBJ that Meshy's own tool scaled and put flat on the plate.
function objToStl(text) {
  const v = [], tri = [];
  for (const line of text.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') {
      const i = p.slice(1).map((x) => { const n = parseInt(x, 10); return n < 0 ? v.length + n : n - 1; });
      for (let k = 1; k + 1 < i.length; k++) tri.push([i[0], i[k], i[k + 1]]);
    }
  }
  if (!tri.length || tri.some((t) => t.some((i) => !v[i] || v[i].some((n) => !Number.isFinite(n))))) throw new Error('no usable triangles');
  const b = Buffer.alloc(84 + tri.length * 50);
  b.write('omniAI, millimetres'); b.writeUInt32LE(tri.length, 80);
  tri.forEach((t, n) => {
    const [a, c, d] = t.map((i) => v[i]), u = c.map((x, i) => x - a[i]), w = d.map((x, i) => x - a[i]);
    const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], len = Math.hypot(...nrm) || 1;
    [...nrm.map((x) => x / len), ...a, ...c, ...d].forEach((x, i) => b.writeFloatLE(x, 84 + n * 50 + i * 4));
  });
  return b;
}

// opts: meshy() -> command or null; file: makes.json; log; pollMs
// draw(who, { prompt, image, turnId }) -> { file, said }: a picture made by an AI account; stopDraw(turnId) ends it.
function createMaker({ meshy, comfy, draw, stopDraw = () => false, file, log = () => {}, pollMs = 6000 }) {
  const valid = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const all = () => readJson(file, {}, { ok: valid, log });
  const get = (id) => (ID.test(id) ? all()[id] || null : null);
  const save = (id, patch) => {
    const a = all(); a[id] = { ...a[id], ...patch };
    const ids = Object.keys(a); // keep the newest 300; files on disk are never touched
    for (const old of ids.filter((x) => a[x].finished).slice(0, Math.max(0, ids.length - 300))) delete a[old];
    writeJson(file, a); return a[id];
  };
  const active = new Set();

  async function cli(args, timeoutMs = 120000) {
    const cmd = meshy();
    if (!cmd) throw new MakeError('Meshy is not installed. Set it up in 🔌 Connect AIs.');
    const r = await runSafe(cmd, [...args, '--format', 'json', '--no-update-check'], { timeoutMs, label: 'Meshy' });
    let j = null;
    try { j = JSON.parse(r.out.slice(r.out.indexOf('{'))); } catch {}
    return { code: r.code, j, ok: r.code === 0 && j?.ok === true, result: j?.result || null, error: j?.error || null, text: (r.err || r.out).trim().slice(-400) };
  }
  function explain(r) {
    const c = r.error?.code, body = String(r.error?.details?.body || '').slice(0, 200);
    if (r.code === 3 || c === 'auth') return 'Meshy needs you to sign in again: 🔌 Connect AIs › Meshy › Sign in.';
    if (r.code === 9 || c === 'credit') return `Your Meshy account has too few credits for this, or the plan doesn't include it. Nothing was made. ${body}`.trim();
    return `Meshy said: ${r.error?.message || r.text || 'no answer'}${body ? ` ${body}` : ''}`;
  }

  // What it will cost and what you have. Sends nothing that is paid for.
  // (Meshy's own estimate for a textured model. A print without colour costs the same or less.)
  async function estimate({ image = '' } = {}) {
    const [e, b] = await Promise.all([cli(['make', '--dry-run', image || 'a model']), cli(['balance', 'get'])]);
    if (!b.ok) throw new MakeError(explain(b));
    const credits = Number(e.result?.estimated_credits), balance = Number(b.result?.balance);
    if (!e.ok || !(credits > 0)) throw new MakeError(`Meshy didn't give a price, so omniAI won't start. ${explain(e)}`);
    return { credits, balance: Number.isFinite(balance) ? balance : null };
  }

  function readOptions(o) {
    const prompt = clean(o.prompt, 800), use = USES[o.use] ? o.use : 'game';
    if (!prompt && !o.image) throw new MakeError('Say what to make.');
    return { prompt, use, colour: use !== 'print' || o.colour === true, heightMm: use === 'print' ? Math.min(Math.max(Math.round(Number(o.heightMm) || 100), 5), 2000) : 0 };
  }

  // o: { prompt, use, heightMm, colour, image: { ext, buf }, maxCredits, baseDir, chatId }
  async function start(o) {
    const opt = readOptions(o), id = 'mk-' + crypto.randomBytes(8).toString('hex');
    const dir = path.join(o.baseDir, `3d-${slug(opt.prompt || 'from-picture')}-${id.slice(3, 9)}`);
    fs.mkdirSync(dir, { recursive: true });
    let image = '';
    try {
      if (o.image) { image = path.join(dir, `reference.${o.image.ext}`); fs.writeFileSync(image, o.image.buf); }
      const est = await estimate({ image });
      if (!(est.credits <= Number(o.maxCredits))) throw new MakeError(`The price is now ${est.credits} credits, more than the ${Number(o.maxCredits) || 0} you agreed to. Nothing was made; open it again to see the new price.`);
      if (est.balance !== null && est.balance < est.credits) throw new MakeError(`This needs about ${est.credits} credits and your Meshy account has ${est.balance}. Nothing was made.`);
    } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; } // the folder was made just now, by this job
    save(id, { id, kind: '3d', chatId: o.chatId, ...opt, image, dir, status: 'sending', progress: 0, created: Date.now() });
    log('make-start', id, opt.use);
    run(id);
    return get(id);
  }

  // A picture by an AI's own image tool: { prompt, recipe: 'ai:chatgpt', by, size, image, baseDir, chatId }
  function startDraw(o) {
    const prompt = clean(o.prompt, 2000);
    if (!prompt) throw new MakeError('Say what should be in the picture.');
    const id = 'mk-' + crypto.randomBytes(8).toString('hex'), dir = path.join(o.baseDir, `picture-${slug(prompt)}-${id.slice(3, 9)}`);
    fs.mkdirSync(dir, { recursive: true });
    const image = o.image ? path.join(dir, `reference.${o.image.ext}`) : '';
    if (image) fs.writeFileSync(image, o.image.buf);
    save(id, { id, kind: 'picture', chatId: o.chatId, prompt, recipe: o.recipe, by: o.by, size: ['wide', 'tall'].includes(o.size) ? o.size : 'square', image, dir, status: 'making', progress: 0, created: Date.now() });
    log('make-start', id, 'picture');
    runDraw(id);
    return get(id);
  }
  async function runDraw(id) {
    active.add(id);
    try {
      const job = get(id), shape = { square: 'square', wide: 'wide (landscape, 16:9)', tall: 'tall (portrait, 9:16)' }[job.size];
      const r = await draw(job.recipe.slice(3), { prompt: job.prompt, shape, image: job.image, turnId: id });
      if (get(id).status === 'failed') return; // stopped by you
      if (!r.file) return fail(id, `${job.by} made no picture. A free ChatGPT plan can't make pictures this way (it needs Plus or higher), and a plan can run out for a while. ComfyUI can make it free on your own computer.${r.said ? ` It said: “${clean(r.said, 250)}”` : ''}`);
      fs.copyFileSync(r.file, path.join(job.dir, `result${path.extname(r.file).toLowerCase()}`));
      saved(id);
    } catch (e) { fail(id, e.message); } finally { active.delete(id); }
  }
  function saved(id) {
    const files = listFiles(get(id).dir);
    save(id, { status: 'done', files, preview: files.find((f) => /^result/.test(f.name))?.name || '', facts: {}, notes: [], error: '', finished: Date.now() });
    log('make-done', id);
  }
  // o: { kind, prompt, recipe, size, seconds, image, baseDir, chatId }. Free: it runs on this computer.
  async function startVideo(o) {
    const prompt = clean(o.prompt, 2000), recipe = String(o.recipe || '').slice(0, 60), kind = o.kind === 'picture' ? 'picture' : 'video';
    if (!prompt) throw new MakeError(kind === 'picture' ? 'Say what should be in the picture.' : 'Say what should happen in the video.');
    const st = await comfy.status();
    if (!st.running) throw new MakeError('ComfyUI is not open. Open it, then try again.');
    const r = st.recipes.find((x) => x.id === recipe);
    if (!r || ![kind, 'any'].includes(r.kind)) throw new MakeError('Pick what makes it.');
    if (o.image && r.id === 'z-image') throw new MakeError('Z-Image makes pictures from words only. Take the picture out, or pick ChatGPT.');
    if (!r.ready) throw new MakeError(`ComfyUI is missing: ${r.missing.join(', ')}.`);
    const id = 'mk-' + crypto.randomBytes(8).toString('hex'), dir = path.join(o.baseDir, `${kind}-${slug(prompt)}-${id.slice(3, 9)}`);
    const job = { id, kind, chatId: o.chatId, prompt, recipe, by: r.label, size: String(o.size || 'wide').slice(0, 20), seconds: [2, 3, 5].includes(Number(o.seconds)) ? Number(o.seconds) : 3, dir, comfyId: crypto.randomUUID(), status: 'sending', progress: 0, created: Date.now() };
    fs.mkdirSync(dir, { recursive: true });
    if (o.image) fs.writeFileSync(path.join(dir, `reference.${o.image.ext}`), o.image.buf);
    save(id, job);
    try { save(id, { comfyId: await comfy.queue(st.base, job.comfyId, { recipe, prompt, size: job.size, seconds: job.seconds, image: o.image }), status: 'making' }); } catch (e) { fail(id, e.message); return get(id); }
    log('make-start', id, kind);
    run(id);
    return get(id);
  }
  async function runVideo(id) {
    const job = get(id), until = Date.now() + 12 * 3600000;
    let off = null, steps = 0;
    try {
      for (let lost = 0; ;) {
        if (get(id).status === 'failed') return; // stopped by you
        const c = await comfy.find(), l = c && await comfy.look(c.base, job.comfyId).catch(() => null);
        if (!l || l.state === 'gone') { // closed, restarting, or its list was cleared
          if (++lost >= 10) return fail(id, 'ComfyUI was closed or forgot this before it was finished. It was free, so just make it again.');
        } else {
          lost = 0;
          if (l.state === 'error') return fail(id, /out of memory|allocat/i.test(l.error) ? `${l.error} — your graphics card ran out of memory: choose a shorter video or the small size.` : l.error);
          if (l.state === 'done') {
            save(id, { progress: 100, status: 'saving' });
            if (!l.files.length) return fail(id, 'ComfyUI finished but made no video or picture. Does the workflow end in a Save node?');
            for (const [i, f] of l.files.slice(0, 8).entries()) await comfy.save(c.base, f, path.join(job.dir, `result${i ? `-${i + 1}` : ''}${path.extname(f.filename).toLowerCase()}`));
            return saved(id);
          }
          off ||= comfy.follow(c.base, job.comfyId, (p) => { steps = p; });
          const waiting = l.state === 'waiting';
          if (steps !== get(id).progress || waiting !== !!get(id).waiting) save(id, { progress: steps, waiting, status: 'making' });
        }
        if (Date.now() > until) return fail(id, 'This took more than 12 hours, so omniAI stopped looking.');
        await new Promise((r) => setTimeout(r, Math.min(pollMs, 3000)));
      }
    } finally { off?.(); }
  }
  async function stop(id) {
    const job = get(id);
    if (job && !job.comfyId && job.kind === 'picture') { if (job.status === 'making') { fail(id, 'Stopped by you.'); stopDraw(id); } return get(id); }
    const c = job?.comfyId && await comfy.find();
    if (!c) throw new MakeError('ComfyUI is not open, so there is nothing to stop.');
    await comfy.stop(c.base, job.comfyId);
    if (['sending', 'making'].includes(get(id).status)) fail(id, 'Stopped by you.');
    return get(id);
  }

  function createArgs(job) {
    const a = job.image ? ['image-to-3d', 'create', `--image-url=${job.image}`] : ['text-to-3d', 'create', `--prompt=${job.prompt}`];
    a.push('--target-formats', USES[job.use].formats.join(','), '--thumbnail-resolution', '1024', '--operation-id', job.id);
    return a.concat(job.colour ? ['--texture-model', 'meshy-7', '--texture-resolution', '4k', '--enable-pbr'] : ['--should-texture=false']);
  }
  const fail = (id, error, status = 'failed') => { if (get(id)?.error === 'Stopped by you.') return get(id); log('make-' + status, id, JSON.stringify(clean(error, 300))); return save(id, { status, error: clean(error, 600), finished: Date.now() }); };
  const UNSURE = 'omniAI could not confirm whether Meshy started this. Look in your models on meshy.ai before you make it again, so you don’t pay twice. “Look again” checks for you.';

  async function run(id) {
    if (active.has(id)) return;
    active.add(id);
    try {
      let job = get(id);
      if (job.comfyId) return await runVideo(id);
      if (job.kind === 'picture') return fail(id, 'omniAI was closed before the picture was ready. Make it again.');
      if (!job.taskId) {
        // After a restart or "Look again": ask Meshy's journal. Only a job that was never tried may be sent.
        let taskId = '';
        if (job.sent) {
          const o = (await cli(['operations', 'show', id])), op = o.result?.operation;
          if (!op?.task_id) return fail(id, op?.state === 'rejected' ? 'Meshy refused this. Nothing was made.' : o.error?.code === 'not_found' ? 'omniAI closed before this was sent to Meshy. Nothing was made and nothing was spent.' : UNSURE, op?.state === 'rejected' || o.error?.code === 'not_found' ? 'failed' : 'unsure');
          taskId = op.task_id;
        } else {
          save(id, { sent: true });
          let r;
          try { r = await cli(createArgs(job), 300000); } catch (e) { return fail(id, `${UNSURE} (${e.message})`, 'unsure'); }
          const s = r.result?.submission;
          taskId = r.result?.task?.id || s?.task_id || '';
          if (!taskId) {
            const no = s?.state === 'rejected' || ['auth', 'usage', 'credit'].includes(r.error?.code);
            return fail(id, no ? explain(r) : UNSURE, no ? 'failed' : 'unsure');
          }
        }
        job = save(id, { taskId, status: 'making', error: '' });
      }
      const until = Date.now() + 2 * 3600000;
      for (let bad = 0; ;) {
        const r = await cli(['tasks', 'get', job.taskId]).catch((e) => ({ ok: false, text: e.message }));
        const t = r.result?.task;
        if (!r.ok || !t) {
          if (++bad >= 20 || r.code === 3) return fail(id, `${explain(r)} The model is still being made on your Meshy account: fix this, then press “Look again” (no new credits).`, 'unsure');
        } else {
          bad = 0;
          if (/^(FAILED|CANCELED|CANCELLED|EXPIRED)$/.test(t.status)) return fail(id, `Meshy could not make it: ${t.task_error?.message || t.error?.message || t.status.toLowerCase()}.`);
          if (t.status === 'SUCCEEDED') { job = save(id, { progress: 100, status: 'saving', credits: Number.isFinite(t.consumed_credits) ? t.consumed_credits : null }); break; }
          const p = Math.min(99, Math.max(0, Number(t.progress) || 0));
          if (p !== job.progress) job = save(id, { progress: p, status: 'making' });
        }
        if (Date.now() > until) return fail(id, 'Meshy is taking unusually long. Press “Look again” later (no new credits).', 'unsure');
        await new Promise((r2) => setTimeout(r2, pollMs));
      }
      const d = await cli(['download', job.taskId, '-o', job.dir], 900000);
      if (!d.ok) return fail(id, `The model is made, but saving it failed: ${explain(d)} Press “Look again” to save it (no new credits).`, 'unsure');
      await finish(job);
    } catch (e) { log('make-error', id, e.message); if (get(id).kind !== '3d') fail(id, e.message); else fail(id, `${e.message} Press “Look again” (no new credits).`, 'unsure'); } finally { active.delete(id); }
  }

  const listFiles = (dir) => fs.readdirSync(dir).filter((n) => !n.startsWith('.') && !/meta\.json$/.test(n) && fs.statSync(path.join(dir, n)).isFile()).map((name) => ({ name, size: fs.statSync(path.join(dir, name)).size }));

  // Free checks on the finished files. None of them may lose a model that is already saved.
  async function finish(job) {
    const notes = [], find = (re) => listFiles(job.dir).find((f) => re.test(f.name) && !/^(reference|print-)/.test(f.name))?.name;
    const facts = {}, glb = find(/\.glb$/i), obj = find(/\.obj$/i);
    if (glb) {
      const r = await cli(['inspect', 'model', path.join(job.dir, glb)]).catch(() => null);
      if (r?.ok) { facts.triangles = r.result.geometry?.triangles ?? null; facts.size = r.result.bounds?.size || null; }
    }
    if (job.use === 'print') {
      const a = await cli(['print', 'analyze', 'create', '--input-task-id', job.taskId, '--intended-print-height-mm', String(job.heightMm), '--wait'], 660000).catch(() => null);
      const p = a?.result?.task?.output?.printability;
      if (p) facts.printability = clean(JSON.stringify(p), 900); else notes.push('Meshy’s printability check did not answer, so check walls and holes in your slicer.');
      const out = path.join(job.dir, `print-${job.heightMm}mm.obj`), stl = out.replace(/obj$/, 'stl');
      if (obj && !fs.existsSync(stl)) {
        const s = await cli(['mesh', 'prepare-print', path.join(job.dir, obj), '--height-mm', String(job.heightMm), '--geometry-only', '-o', out]).catch(() => null);
        try { if (!s?.ok) throw new Error('not scaled'); fs.writeFileSync(stl, objToStl(fs.readFileSync(out, 'utf8'))); fs.rmSync(out); } catch { notes.push(`omniAI could not make the ${job.heightMm} mm file: set the height in your slicer (${obj} opens there too).`); }
      }
    }
    if (job.use === 'cad') notes.push('This is a mesh: good as a shape to look at or trace in CAD. Its measurements are not exact.');
    const files = listFiles(job.dir);
    save(job.id, { status: 'done', facts, notes, files, preview: files.find((f) => /\.(png|jpe?g|webp)$/i.test(f.name) && /thumb|preview/i.test(f.name) && !/^reference/.test(f.name))?.name || '', error: '', finished: Date.now() });
    log('make-done', job.id);
  }

  function again(id) {
    const job = get(id);
    if (!job) throw new MakeError('omniAI no longer knows this one.');
    if (job.status === 'unsure' && !active.has(id)) { save(id, { status: job.taskId ? 'making' : 'sending', error: '', finished: 0 }); run(id); }
    return get(id);
  }
  function resume() { for (const j of Object.values(all())) if (['sending', 'making', 'saving'].includes(j.status)) run(j.id); }
  // Only a file this job lists, by its plain name.
  function filePath(id, name) {
    const job = get(id);
    return job?.files?.some((f) => f.name === name) ? path.join(job.dir, name) : null;
  }
  // What the page may see.
  const view = (j) => j && { id: j.id, kind: j.kind, prompt: j.prompt, use: j.use, heightMm: j.heightMm, recipe: j.recipe, by: j.by, size: j.size, length: j.seconds, waiting: !!j.waiting, status: j.status, progress: j.progress, credits: j.credits ?? null, error: j.error || '', facts: j.facts || {}, notes: j.notes || [], files: j.files || [], preview: j.preview || '', dir: j.dir, seconds: Math.round(((j.finished || Date.now()) - j.created) / 1000) };
  return { estimate, start, startVideo, startDraw, stop, get: (id) => view(get(id)), dirOf: (id) => get(id)?.dir || null, again: (id) => view(again(id)), resume, filePath, view, cli };
}

module.exports = { createMaker, objToStl, MakeError, USES };
