// 🧾 Long work (team builds, hands-off improvements, "keep going") writes down where it is, in a small file on this computer.
// When omniAI or the page goes away in the middle, the next start can say where it stopped. Nothing is sent anywhere.
// Only facts are kept (step, AI, files, tests, error), cleaned of folders, names and keys; never the messages themselves.
const { readJson, writeJson } = require('./store.js');

const KINDS = ['team', 'improve', 'go'], ENDS = ['done', 'stopped', 'failed'], ID = /^[\w-]{6,40}$/;
const SILENT = 90000; // the page reports at least every 15 s; older than this and nobody is working on it any more
function createRunLog({ file, version = '', clean = (t) => t, log = () => {}, now = Date.now, keep = 20, started = Date.now() }) {
  const all = () => readJson(file, [], { ok: Array.isArray, log });
  const text = (v, n) => clean(String(v ?? '')).replace(/\s+/g, ' ').trim().slice(0, n);
  const count = (v) => Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 1e6) : undefined;
  // One report from the page: where the work is now. `state` only when it ended.
  function report(b) {
    if (!ID.test(b?.id || '') || !KINDS.includes(b.kind)) return null;
    const list = all(), old = list.find((r) => r.id === b.id), r = old || { id: b.id, kind: b.kind, started: now(), version, steps: [] };
    if (ENDS.includes(r.state) && !b.again) return r; // it ended: a late report changes nothing
    Object.assign(r, { at: now(), title: text(b.title, 120), phase: text(b.phase, 60), step: text(b.step, 200), who: text(b.who, 60), files: count(b.files), tests: text(b.tests, 60), commit: /^[0-9a-f]{7,40}$/.test(b.commit || '') ? b.commit.slice(0, 10) : r.commit, taskId: ID.test(b.taskId || '') ? b.taskId : r.taskId, chatId: ID.test(b.chatId || '') ? b.chatId : r.chatId, state: ENDS.includes(b.state) ? b.state : 'running' });
    const line = [r.phase, r.step].filter(Boolean).join(' · ');
    if (line && r.steps.at(-1)?.what !== line) r.steps = [...r.steps, { at: now(), what: line }].slice(-40);
    if (b.error) r.error = text(b.error, 600);
    if (b.state) log('run-' + r.state, r.kind, JSON.stringify(`${line}${r.error ? ': ' + r.error : ''}`.slice(0, 300)));
    writeJson(file, [r, ...list.filter((x) => x !== old)].slice(0, keep));
    return r;
  }
  // interrupted: it was running, and nobody has reported for a while, or omniAI itself has started again since.
  const view = (r) => ({ ...r, state: r.state === 'running' && (r.at < started || now() - r.at > SILENT) ? 'interrupted' : r.state });
  const list = () => all().map(view);
  const seen = (id) => writeJson(file, all().map((r) => r.id === id ? { ...r, seen: true } : r));
  // What went on in omniAI's own log while it ran, for "View log" and "Copy details".
  function details(id, logText) {
    const r = list().find((x) => x.id === id); if (!r) return '';
    const t = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19), end = r.at + 120000;
    const lines = String(logText || '').split('\n').filter((l) => { const at = Date.parse(l.slice(0, 24)); return at >= r.started - 1000 && at <= end; }).slice(-60);
    return clean([`omniAI ${r.version} · ${r.title}`, `State: ${r.state}`, `Started: ${t(r.started)} · last sign of life: ${t(r.at)} (UTC)`, `Where: ${[r.phase, r.step].filter(Boolean).join(' · ') || '?'}`, r.who && `AI: ${r.who}`, r.files !== undefined && `Changed files: ${r.files}`, r.tests && `Tests: ${r.tests}`, r.commit && `Commit: ${r.commit}`, r.error && `Error: ${r.error}`, '', 'Steps (UTC):', ...r.steps.map((s) => `  ${t(s.at)}  ${s.what}`), '', 'omniAI’s own log in that time:', ...(lines.length ? lines.map((l) => '  ' + l.slice(0, 600)) : ['  (nothing)'])].filter((x) => x !== false && x !== undefined && x !== '' || x === '').join('\n'));
  }
  return { report, list, seen, details };
}
module.exports = { createRunLog };
