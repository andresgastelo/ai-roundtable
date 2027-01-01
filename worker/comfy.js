// 🎬 Free video on your own computer, through ComfyUI (https://www.comfy.org): no account, no credits, no limits.
// omniAI talks to ComfyUI only on this computer. Two kinds of recipe:
// - Built in: Wan 2.2 5B (open, Apache 2.0), the same steps as ComfyUI's own template.
// - Your own: any workflow you export from ComfyUI with "Export (API)" (LTX, HunyuanVideo, Wan 14B…).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NEGATIVE = "色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走";
const WAN = {
  id: 'wan22-5b', label: 'Wan 2.2 5B (free, open)', kind: 'video', template: 'Templates › Video › “Wan 2.2 5B”',
  files: { unet: ['diffusion_models', 'wan2.2_ti2v_5B_fp16.safetensors'], clip: ['text_encoders', 'umt5_xxl_fp8_e4m3fn_scaled.safetensors'], vae: ['vae', 'wan2.2_vae.safetensors'] },
  build: ({ prompt, width, height, seconds, seed, image, names }) => ({
    37: { class_type: 'UNETLoader', inputs: { unet_name: names.unet, weight_dtype: 'default' } },
    38: { class_type: 'CLIPLoader', inputs: { clip_name: names.clip, type: 'wan', device: 'default' } },
    39: { class_type: 'VAELoader', inputs: { vae_name: names.vae } },
    48: { class_type: 'ModelSamplingSD3', inputs: { model: ['37', 0], shift: 8 } },
    6: { class_type: 'CLIPTextEncode', inputs: { clip: ['38', 0], text: prompt } },
    7: { class_type: 'CLIPTextEncode', inputs: { clip: ['38', 0], text: NEGATIVE } },
    ...(image ? { 56: { class_type: 'LoadImage', inputs: { image } } } : {}),
    55: { class_type: 'Wan22ImageToVideoLatent', inputs: { vae: ['39', 0], width, height, length: seconds * 24 + 1, batch_size: 1, ...(image ? { start_image: ['56', 0] } : {}) } },
    3: { class_type: 'KSampler', inputs: { model: ['48', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['55', 0], seed, steps: 20, cfg: 5, sampler_name: 'uni_pc', scheduler: 'simple', denoise: 1 } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['39', 0] } },
    57: { class_type: 'CreateVideo', inputs: { images: ['8', 0], fps: 24 } },
    58: { class_type: 'SaveVideo', inputs: { video: ['57', 0], filename_prefix: 'omniAI/video', format: 'auto', codec: 'auto' } },
  }),
};
// 🖼 Z-Image-Turbo (open): ComfyUI's own template, 8 quick steps.
const ZIMAGE = {
  id: 'z-image', label: 'Z-Image Turbo (free, on this computer)', kind: 'picture', template: 'Templates › Image › “Z-Image-Turbo”',
  files: { unet: ['diffusion_models', 'z_image_turbo_bf16.safetensors'], clip: ['text_encoders', 'qwen_3_4b.safetensors'], vae: ['vae', 'ae.safetensors'] },
  build: ({ prompt, width, height, seed, names }) => ({
    28: { class_type: 'UNETLoader', inputs: { unet_name: names.unet, weight_dtype: 'default' } },
    30: { class_type: 'CLIPLoader', inputs: { clip_name: names.clip, type: 'lumina2', device: 'default' } },
    29: { class_type: 'VAELoader', inputs: { vae_name: names.vae } },
    11: { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['28', 0], shift: 3 } },
    27: { class_type: 'CLIPTextEncode', inputs: { clip: ['30', 0], text: prompt } },
    33: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['27', 0] } },
    13: { class_type: 'EmptySD3LatentImage', inputs: { width, height, batch_size: 1 } },
    3: { class_type: 'KSampler', inputs: { model: ['11', 0], positive: ['27', 0], negative: ['33', 0], latent_image: ['13', 0], seed, steps: 8, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', denoise: 1 } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['29', 0] } },
    9: { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'omniAI/picture' } },
  }),
};
const RECIPES = [WAN, ZIMAGE];
const PICTURE_SIZES = { square: [1024, 1024], wide: [1280, 720], tall: [720, 1280] };
const SIZES = { wide: [1280, 704], tall: [704, 1280], 'wide-small': [832, 480], 'tall-small': [480, 832] };
const MEDIA = /\.(mp4|webm|mov|mkv|gif|webp|png|jpe?g)$/i;

// A workflow exported with "Export (API)": { "3": { class_type, inputs }, … }. Returns what omniAI can set in it.
function readWorkflow(text) {
  let w;
  try { w = JSON.parse(text); } catch { throw new Error('That file is not a ComfyUI workflow (it is not JSON).'); }
  if (w && Array.isArray(w.nodes)) throw new Error('This is the normal ComfyUI file. In ComfyUI choose File › Export (API) and pick that file instead.');
  const nodes = w && typeof w === 'object' && !Array.isArray(w) ? Object.entries(w) : [];
  if (!nodes.length || !nodes.every(([, n]) => n && typeof n.class_type === 'string' && n.inputs && typeof n.inputs === 'object')) throw new Error('That file is not a ComfyUI workflow. In ComfyUI choose File › Export (API).');
  if (!promptSpots(w).length) throw new Error('omniAI can’t tell where your words go in this workflow. In ComfyUI, write {prompt} in the text box for the description, then export it again.');
  return w;
}
// Where the description goes: every text with {prompt} in it, or else the text that leads to "positive".
function promptSpots(w) {
  const marked = [];
  for (const [id, n] of Object.entries(w)) for (const [k, v] of Object.entries(n.inputs)) if (typeof v === 'string' && v.includes('{prompt}')) marked.push([id, k]);
  if (marked.length) return marked;
  const follow = (id, depth) => {
    const n = w[id]; if (!n || depth > 8) return null;
    for (const k of ['text', 'prompt', 'value', 'string']) { if (typeof n.inputs[k] === 'string') return [id, k]; if (Array.isArray(n.inputs[k])) { const r = follow(n.inputs[k][0], depth + 1); if (r) return r; } }
    for (const k of ['positive', 'conditioning']) if (Array.isArray(n.inputs[k])) { const r = follow(n.inputs[k][0], depth + 1); if (r) return r; }
    return null;
  };
  for (const n of Object.values(w)) if (Array.isArray(n.inputs.positive)) { const r = follow(n.inputs.positive[0], 0); if (r) return [r]; }
  return [];
}
function fillWorkflow(w, { prompt, seed, image }) {
  const out = JSON.parse(JSON.stringify(w));
  for (const [id, k] of promptSpots(w)) { const v = out[id].inputs[k]; out[id].inputs[k] = v.includes('{prompt}') ? v.split('{prompt}').join(prompt) : prompt; }
  for (const n of Object.values(out)) {
    for (const k of ['seed', 'noise_seed']) if (typeof n.inputs[k] === 'number') n.inputs[k] = seed;
    if (image && n.class_type === 'LoadImage') n.inputs.image = image;
  }
  return out;
}

// url(): an address set by the person, or ''. dir: where your own workflows are kept.
function createComfy({ url = () => '', dir }) {
  const local = (u) => { try { const h = new URL(u); return h.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(h.hostname) ? h.origin : ''; } catch { return ''; } };
  const call = async (base, p, opt = {}) => {
    const r = await fetch(`${base}/api${p}`, { ...opt, redirect: 'error', signal: AbortSignal.timeout(opt.timeout || 15000) });
    if (!r.ok && !opt.raw) throw new Error(`ComfyUI answered ${r.status} for ${p.split('?')[0]}`);
    return r;
  };
  // ComfyUI itself listens on 8188. 8000 is tried too, as some installs use it.
  async function find() {
    const own = url(), list = own ? [local(own)].filter(Boolean) : ['http://127.0.0.1:8188', 'http://127.0.0.1:8000'];
    for (const base of list) {
      try { const s = await (await call(base, '/system_stats', { timeout: 2500 })).json(); if (s?.system?.comfyui_version || s?.devices) { const d = s.devices?.[0] || {}; return { base, version: s.system?.comfyui_version || '', gpu: String(d.name || '').slice(0, 80), cpuOnly: d.type === 'cpu', vramGb: d.type === 'cpu' ? 0 : Math.round((d.vram_total || 0) / 2 ** 30) }; } } catch {}
    }
    return null;
  }
  const NAME = /^[\w-]{1,48}$/;
  const own = () => { try { return fs.readdirSync(dir).filter((f) => f.endsWith('.json') && NAME.test(f.slice(0, -5))).map((f) => f.slice(0, -5)).sort(); } catch { return []; } };
  function addWorkflow(name, text) {
    if (String(text).length > 2e6) throw new Error('That workflow file is too big.');
    const w = readWorkflow(text), id = String(name).replace(/\.json$/i, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'workflow';
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify(w, null, 2));
    return `own:${id}`;
  }
  async function modelNames(base, recipe) {
    const names = {}, missing = [];
    for (const [k, [folder, file]] of Object.entries(recipe.files)) {
      const have = await (await call(base, `/models/${folder}`, { raw: true })).json().catch(() => []);
      const hit = Array.isArray(have) && have.find((f) => String(f).split(/[\\/]/).pop() === file);
      if (hit) names[k] = hit; else missing.push(`${file} (in models/${folder})`);
    }
    return { names, missing };
  }
  async function status() {
    const c = await find();
    const recipes = own().map((n) => ({ id: `own:${n}`, label: `${n} (your workflow)`, kind: 'any', ready: true, missing: [] }));
    if (!c) return { running: false, recipes };
    const built = await Promise.all(RECIPES.map(async (r) => { const { missing } = await modelNames(c.base, r); return { id: r.id, label: r.label, kind: r.kind, template: r.template, ready: !missing.length, missing }; }));
    return { running: true, ...c, recipes: [...built, ...recipes] };
  }

  async function upload(base, image) {
    const f = new FormData(); f.append('image', new Blob([image.buf]), `omniai-${crypto.randomBytes(6).toString('hex')}.${image.ext}`);
    const j = await (await call(base, '/upload/image', { method: 'POST', body: f, timeout: 60000 })).json();
    return j.subfolder ? `${j.subfolder}/${j.name}` : j.name;
  }
  // Puts it in ComfyUI's queue under the id we chose and saved first. Returns the id ComfyUI uses.
  async function queue(base, id, o) {
    const image = o.image ? await upload(base, o.image) : '', seed = crypto.randomInt(2 ** 47);
    let graph;
    const built = RECIPES.find((r) => r.id === o.recipe);
    if (built) {
      const { names, missing } = await modelNames(base, built);
      if (missing.length) throw new Error(`ComfyUI is missing: ${missing.join(', ')}.`);
      const sizes = built.kind === 'picture' ? PICTURE_SIZES : SIZES, [width, height] = sizes[o.size] || Object.values(sizes)[0];
      graph = built.build({ prompt: o.prompt, width, height, seconds: o.seconds, seed, image, names });
    } else {
      const n = String(o.recipe).replace(/^own:/, '');
      if (!own().includes(n)) throw new Error('That workflow is not there any more.');
      graph = fillWorkflow(readWorkflow(fs.readFileSync(path.join(dir, n + '.json'), 'utf8')), { prompt: o.prompt, seed, image });
    }
    const r = await call(base, '/prompt', { method: 'POST', raw: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: graph, prompt_id: id, client_id: id }), timeout: 60000 });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.prompt_id) {
      const first = Object.values(j.node_errors || {})[0];
      throw new Error(`ComfyUI can't run this: ${[j.error?.message, first && `${first.class_type}: ${first.errors?.[0]?.message || ''} ${first.errors?.[0]?.details || ''}`].filter(Boolean).join(' · ') || `error ${r.status}`}`.slice(0, 500));
    }
    return j.prompt_id;
  }
  // { state: 'waiting' | 'running' | 'done' | 'error' | 'gone', files, error }
  async function look(base, id) {
    const h = (await (await call(base, `/history/${id}`)).json())[id];
    if (h) {
      const st = h.status || {};
      const files = Object.values(h.outputs || {}).flatMap((o) => Object.values(o).filter(Array.isArray).flat()).filter((f) => f && typeof f.filename === 'string' && MEDIA.test(f.filename));
      if (st.status_str === 'error') { const m = (st.messages || []).find((x) => /execution_(error|interrupted)/.test(x[0])); return { state: 'error', error: m?.[0] === 'execution_interrupted' ? 'Stopped.' : `ComfyUI stopped with an error: ${m?.[1]?.exception_message || 'unknown'}`.trim().slice(0, 400), stopped: m?.[0] === 'execution_interrupted' }; }
      return { state: 'done', files: files.filter((f) => f.type !== 'temp').length ? files.filter((f) => f.type !== 'temp') : files };
    }
    const q = await (await call(base, '/queue')).json(), has = (l) => (l || []).some((x) => x[1] === id);
    return { state: has(q.queue_running) ? 'running' : has(q.queue_pending) ? 'waiting' : 'gone' };
  }
  async function save(base, f, to) {
    const r = await call(base, `/view?${new URLSearchParams({ filename: f.filename, subfolder: f.subfolder || '', type: f.type || 'output' })}`, { timeout: 300000 });
    fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
  }
  async function stop(base, id) {
    const json = (b) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    await call(base, '/queue', json({ delete: [id] })); await call(base, '/interrupt', json({ prompt_id: id }));
  }
  // Live steps, when this Node.js has WebSocket (22 and newer). Only for the progress bar. Returns a function that closes it.
  function follow(base, id, onProgress) {
    if (typeof WebSocket !== 'function') return () => {};
    try {
      const ws = new WebSocket(`${base.replace('http', 'ws')}/api/ws?clientId=${id}`);
      ws.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m.type === 'progress' && m.data?.max > 1) onProgress(Math.round(100 * m.data.value / m.data.max)); } catch {} };
      ws.onerror = () => {};
      return () => { try { ws.close(); } catch {} };
    } catch { return () => {}; }
  }
  return { find, status, addWorkflow, queue, look, save, stop, follow };
}

module.exports = { createComfy, readWorkflow, fillWorkflow, WAN, SIZES };
