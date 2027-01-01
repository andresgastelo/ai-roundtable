// 🔎 What went wrong in omniAI on this computer, read from its own log (never messages or keys; nothing is sent anywhere).
// Repeated problems become one line, most frequent first, so the person's AIs can fix omniAI from what really happened.
const DAY = 864e5;
// Something the person or the internet has to fix, not a mistake in omniAI.
const NOT_OURS = /sign(?:ed)? ?in|log(?:ged)? ?in|unauthori[sz]ed|\b40[13]\b|\b429\b|limit|quota|credits|billing|not installed|stopped by you|ENOTFOUND|ECONNRE|ENETUNREACH|EAI_AGAIN|ETIMEDOUT|getaddrinfo|fetch failed|no longer lets personal|is not open|plus or higher|protocol is blocked|was closed|out of memory/i;
const KINDS = {
  'reply-error': (r, label) => { const m = r.match(/^(\S+) \S+ (.*)$/s); return m && [`${label(m[1])} could not answer`, m[2]]; },
  'task-error': (r, label) => { const m = r.match(/^(\S+) (.*)$/s); return m && [`${label(m[1])} failed in a project task`, m[2]]; },
  'server-error': (r) => ['omniAI itself had an error', r],
  uncaught: (r) => ['omniAI had an error that nothing handled', r],
  'page-error': (r) => ['An error on omniAI’s page', r],
  'make-failed': (r) => { const m = r.match(/^\S+ (.*)$/s); return m && ['🎨 Make did not finish', m[1]]; },
  'make-error': (r) => ['🎨 Make had an error', r.replace(/^\S+ /, '')],
  'update-failed': (r) => ['An update did not install', r],
  'update-rolled-back': (r) => ['An update was undone', r],
  'tool-error': (r, label) => { const m = r.match(/^(\S+) (\S+) (.*)$/s); return m && [`${label(m[1])} had trouble with the shared tool ${m[2]}`, m[3]]; },
  'no-change': (r, label) => [`${label(r.trim())} got a build step and changed no files`, 'The step ended without any changed file.'],
  'recover-failed': (r) => ['Recovery after a restart failed', r],
  'file-damaged': (r) => ['A saved file was damaged (omniAI used its backup if there was one)', r],
};
const plain = (s) => { try { const v = JSON.parse(s); if (typeof v === 'string') return v; } catch {} return s; };
// text: the log. Returns { problems: [{ key, title, detail, count, last, version, old }], yours }
function readProblems(text, { now = Date.now(), days = 14, version = '', label = (id) => id, clean = (s) => s } = {}) {
  const by = new Map(); let running = '', yours = 0;
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z) ([\w-]+) ?(.*)$/);
    if (!m) continue;
    if (m[2] === 'start') { running = (m[3].match(/^v([\d.]+)/) || [])[1] || running; continue; }
    const at = Date.parse(m[1]), what = Object.hasOwn(KINDS, m[2]) && at > now - days * DAY && KINDS[m[2]](m[3], label);
    if (!what) continue;
    const detail = clean(plain(what[1])).replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!/^(server|page)-error$/.test(m[2]) && NOT_OURS.test(detail)) { yours++; continue; }
    // The same problem with other numbers, ids, file names or times is still the same problem.
    const key = `${what[0]}|${detail.replace(/\b[0-9a-f]{8,}\b|\d+/gi, '#').replace(/[“"'`][^“”"'`]{0,80}[”"'`]/g, '…').slice(0, 140)}`;
    const p = by.get(key) || { key, title: what[0], count: 0 };
    Object.assign(p, { detail, count: p.count + 1, last: at, version: running, old: !!version && !!running && running !== version });
    by.set(key, p);
  }
  return { problems: [...by.values()].sort((a, b) => a.old - b.old || b.count - a.count || b.last - a.last).slice(0, 8), yours };
}
module.exports = { readProblems };
