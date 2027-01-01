// Stand-in for ComfyUI: the same addresses and answers the real one (0.50) gave. state.mode makes it misbehave.
const http = require('http'), fs = require('fs'), path = require('path');
function startComfy(port = 0) {
  const state = { mode: '', prompts: [], stopped: [], uploads: 0, looks: 0, models: true };
  const files = { diffusion_models: ['sub\\wan2.2_ti2v_5B_fp16.safetensors', 'z_image_turbo_bf16.safetensors'], text_encoders: ['qwen_3_4b.safetensors', 'umt5_xxl_fp8_e4m3fn_scaled.safetensors'], vae: ['wan2.2_vae.safetensors', 'ae.safetensors'] };
  const server = http.createServer((q, r) => {
    const body = []; q.on('data', (d) => body.push(d)).on('end', () => {
      const u = new URL(q.url, 'http://x'), p = u.pathname.replace(/^\/api/, ''), json = (o, c = 200) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
      if (p === '/system_stats') return json({ system: { comfyui_version: '0.50.0' }, devices: [{ name: 'cuda:0 Test GPU', type: 'cuda', vram_total: (state.vram || 12) * 2 ** 30 }] });
      if (p.startsWith('/models/')) return json(state.models ? files[p.slice(8)] || [] : []);
      if (p === '/upload/image') { state.uploads++; return json({ name: 'up.png', subfolder: '', type: 'input' }); }
      if (p === '/prompt') { const b = JSON.parse(Buffer.concat(body)); if (state.mode === 'reject') return json({ error: { message: 'Prompt outputs failed validation' }, node_errors: { 3: { class_type: 'KSampler', errors: [{ message: 'Value not in list', details: 'steps' }] } } }, 400); state.prompts.push(b); state.looks = 0; return json({ prompt_id: b.prompt_id, number: 1, node_errors: {} }); }
      const id = state.prompts.at(-1)?.prompt_id;
      if (p.startsWith('/history/')) {
        const want = p.slice(9); state.looks++;
        if (want !== id || state.mode === 'forgot') return json({});
        if (state.stopped.includes(id)) return json({ [id]: { status: { status_str: 'error', messages: [['execution_interrupted', {}]] }, outputs: {} } });
        if (state.mode === 'oom') return json({ [id]: { status: { status_str: 'error', messages: [['execution_error', { exception_message: 'Allocation on device 0 would exceed allowed memory. (out of memory)' }]] }, outputs: {} } });
        if (state.mode === 'hold' || state.looks < 3) return json({});
        return json({ [id]: { status: { status_str: 'success', completed: true }, outputs: { 58: { images: [{ filename: state.picture ? 'picture_00001_.png' : 'video_00001_.webm', subfolder: 'omniAI', type: 'output' }], animated: [true] } } } });
      }
      if (p === '/queue' && q.method === 'GET') return json({ queue_running: id && state.mode !== 'forgot' ? [[1, id]] : [], queue_pending: [] });
      if (p === '/interrupt') { state.stopped.push(JSON.parse(Buffer.concat(body)).prompt_id); return json({}); }
      if (p === '/queue') return json({});
      if (p === '/view') { state.view = u.search; r.writeHead(200, { 'content-type': 'video/webm' }); return r.end(fs.readFileSync(path.join(__dirname, 'clip.webm'))); }
      json({}, 404);
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ state, url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
module.exports = { startComfy };
