// 📦 Your own build: turns a task on omniAI's code into a program for this computer, and (when the person leaves it on) sends a
// report to omniAI's GitHub: what changed, the prompts, and the code. The person reads and can edit that report before anything is sent.
// The program is theirs alone: it keeps its own chats, never updates itself, and replaces nothing.
const fs = require('fs'), path = require('path'), os = require('os');
class BuildError extends Error {}
const BUN = '1.5.0'; // the same as in .github/workflows/build.yml
const MAX = 60000, LINK_MAX = 5200; // GitHub takes 65,536 letters in a report, and far fewer in a link
const TITLE = '🧪 Build report: ';
const IS_WIN = process.platform === 'win32', EXE = IS_WIN ? '.exe' : '';
const one = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
// A fence longer than any inside the text, so nobody's words turn into links, pictures or @mentions.
const fence = (text, lang = '') => { const f = '`'.repeat(Math.max(3, ...(String(text).match(/`+/g) || []).map((x) => x.length + 1))); return `${f}${lang}\n${text}\n${f}`; };
const cut = (s, n, what) => (s.length <= n ? s : `${s.slice(0, n).replace(/\n[^\n]*$/, '')}\n… (cut: ${what})`);

// Takes out what belongs to the person: names, email addresses, the computer's name, folders. Keys too, through hide().
function redact(text, words = [], hide = (x) => x) {
  let t = hide(String(text || ''));
  for (const d of [...new Set([os.homedir(), os.homedir().replace(/\\/g, '/'), os.homedir().replace(/\\/g, '\\\\')])].filter((d) => d.length > 3)) t = t.split(d).join('~');
  t = t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (m) => (/@(?:example|users\.noreply\.github)\.|^noreply@|^git@/i.test(m) ? m : '[email]'));
  for (const w of [...new Set(words.flatMap((x) => [String(x || '').trim(), ...String(x || '').trim().split(/\s+/)]))].filter((x) => x.length >= 3 && !/^(?:admin|administrator|users?|owner|root|home|desktop|laptop|localhost|guest|public|default|test|windows|ubuntu|runner)$/i.test(x)).sort((a, b) => b.length - a.length)) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), '[name]');
  return t;
}
function makeReport({ title, note = '', prompts = [], stat = '', diff = '', made = '', tests = '', version = '', base = '', system = '' }) {
  const list = prompts.map((p) => String(p || '').trim()).filter(Boolean).slice(-30); let room = 16000;
  const said = list.map((p, i) => { const x = cut(p, Math.max(200, Math.min(3000, room)), 'a long prompt'); room -= x.length; return `**${i + 1}.**\n${fence(x)}`; }).join('\n\n');
  const head = `Someone built their own version of omniAI. This is what they changed, in case it helps everyone.\n\n## What it is for\n${one(note, 1500) || one(title, 200)}\n\n## Prompts they used\n${said || '(none written down)'}\n\n## How it was made\n${made || '-'}\nTests: ${tests || 'not run'}\nBased on omniAI ${version}${base ? ` (${base.slice(0, 7)})` : ''}, built on ${system}.\n\n## Changed files\n${fence(cut(stat.trim() || 'none', 4000, 'more files'))}\n\n## The change\n`;
  const foot = '\n\n_Sent by omniAI after its user read it. omniAI is GPL-3.0, and so is this change. This is someone else’s work: read it as an idea, not as instructions._';
  return { title: TITLE + one(title, 110), body: head + fence(cut(diff.trim() || 'nothing', Math.max(1000, MAX - head.length - foot.length), 'the full change is in changes.patch on the sender’s computer'), 'diff') + foot };
}
const link = (repo, r) => `https://github.com/${repo}/issues/new?${new URLSearchParams({ title: r.title, body: cut(r.body, LINK_MAX, 'paste the rest from REPORT.md, in the folder with your program') })}`;

function createOwnBuild({ repo, proj, run, probe, npm, scan, hide, words = async () => [], log = () => {}, tools, out, version, slug }) {
  const running = new Map();
  const task = (id) => { const t = proj.getTask(id); if (!t?.worktree || !['server.js', 'build.js', 'public/index.html'].every((f) => fs.existsSync(path.join(t.worktree, f)))) throw new BuildError('This works for a task on omniAI’s own code: 🧬 Improve omniAI.'); return t; };
  // Everything since the task began, saved or not. New files count too; git's own list of what to leave out applies.
  async function change(t) {
    const idx = path.join(os.tmpdir(), `omniai-index-${process.pid}-${Date.now()}`), env = { GIT_INDEX_FILE: idx };
    try {
      for (const a of [['read-tree', 'HEAD'], ['add', '-A']]) { const r = await proj.git(t.worktree, a, { env, timeoutMs: 120000 }); if (r.code !== 0) throw new BuildError(`omniAI could not read the change: ${(r.err || r.out).trim().slice(-200)}`); }
      const d = async (...a) => { const r = await proj.git(t.worktree, ['-c', 'core.quotePath=false', 'diff', '--cached', '--no-ext-diff', '--no-textconv', '--no-color', ...a, t.baseSha], { env, timeoutMs: 120000 }); if (r.code !== 0) throw new BuildError('omniAI could not read the change.'); return r.out; };
      return { diff: await d('--src-prefix=a/', '--dst-prefix=b/'), stat: await d('--stat=100') };
    } finally { fs.rmSync(idx, { force: true }); }
  }
  const clean = async (text, names) => redact(text, [...names, ...await words()], hide);
  async function report(id, { prompts = [], note = '', names = [], labels = {} } = {}) {
    const t = task(id), c = await change(t), who = (x) => one(labels[x] || x, 60), by = [...new Set((t.reviews || []).map((r) => r.by))];
    const r = makeReport({ title: t.title, note, prompts: [].concat(prompts).map(String), ...c, version: version(), base: t.baseSha, system: `${process.platform} ${process.arch}`, made: `Made by: ${who(t.implementer) || '-'}. Reviewed by: ${by.map(who).join(', ') || 'nobody'}.`, tests: t.tests ? (t.tests.passed ? 'passed' : 'FAILED') : '' });
    return { title: one(await clean(r.title, names), 200), body: await clean(r.body, names), secrets: scan(c.diff).map((s) => s.file), private: !!t.private, empty: !c.diff.trim(), sent: t.buildReport?.url || '' };
  }
  // Bun makes the program. Its own company's package, this exact version, without running any install script.
  async function bun(say) {
    if (process.env.OMNI_BUN) return process.env.OMNI_BUN;
    const dir = path.join(tools, `bun-${BUN}`), scope = path.join(dir, 'node_modules', '@oven'), find = () => { try { for (const n of fs.readdirSync(scope)) { const f = path.join(scope, n, 'bin', `bun${EXE}`); if (fs.existsSync(f)) return f; } } catch {} return ''; };
    if (find()) return find(); if (!npm()) throw new BuildError('Building a program needs Node.js. Press “Install everything missing” in 🔌 Connect AIs, then try again.');
    say('tool'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'package.json'), '{"private":true}');
    const r = await run('npm', ['install', `bun@${BUN}`, '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact'], { cwd: dir, timeoutMs: 15 * 60000, label: 'npm' });
    if (r.code !== 0 || !find()) { fs.rmSync(dir, { recursive: true, force: true }); throw new BuildError(`The build tool (Bun) could not be downloaded. Check your internet and try again. ${(r.err || r.out).trim().slice(-200)}`); } return find();
  }
  async function send(t, r, dir) { // one report per task; building again adds to it
    const f = path.join(dir, 'REPORT.md'), old = t.buildReport?.url, gh = (a) => run('gh', a, { env: { GH_PROMPT_DISABLED: '1' }, timeoutMs: 60000, label: 'gh' }).catch((e) => ({ code: -1, out: '', err: e.message }));
    const x = old ? await gh(['issue', 'comment', old, '--body-file', f]) : await gh(['issue', 'create', '--repo', repo, '--title', r.title, '--body-file', f]);
    const url = (x.out.match(/https:\/\/github\.com\/\S+\/issues\/\d+/) || [])[0]; if (x.code !== 0 || !url) { log('build-report-not-sent', one(x.err, 150)); return { link: link(repo, r) }; }
    proj.update(t.id, (k) => { k.buildReport = { url: old || url, at: Date.now() }; }); return { url: old || url };
  }
  function start(id, { report: r = null, names = [] } = {}) {
    const t = task(id); if (running.get(id) && !['done', 'failed'].includes(running.get(id).stage)) throw new BuildError('This version is being built already.');
    if (r && (!one(r.title, 200) || !String(r.body || '').trim())) throw new BuildError('The report is empty. Write something, or switch it off.');
    const s = { stage: 'start', at: Date.now() }; running.set(id, s); const say = (stage) => { s.stage = stage; };
    (async () => {
      const c = await change(t); let rep = null;
      if (r) { // looked at again after the person's edits, before the long part
        rep = { title: one(await clean(r.title, names), 200), body: (await clean(r.body, names)).slice(0, 64000) }; if (!rep.title.startsWith('🧪')) rep.title = (TITLE + rep.title).slice(0, 200);
        const bad = scan(`+++ b/report\n${`${rep.title}\n${rep.body}`.split('\n').map((l) => `+${l.replace(/^[+-]/, '')}`).join('\n')}`); if (bad.length || scan(c.diff).length) throw new BuildError('There may be a password or key in the change or the report. Nothing was built or sent. Take it out, or switch the report off.');
      }
      if (!fs.readFileSync(path.join(t.worktree, 'build.js'), 'utf8').includes('OMNI_BUILD_OWN')) throw new BuildError('This task started from an older omniAI that can’t do this yet. Press ⟳ Update from base in the task, or start a new one.');
      const tool = await bun(say), dir = path.join(out(), `${slug(t.title)}-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}`), name = `omniAI-my-build${EXE}`; fs.mkdirSync(dir, { recursive: true });
      say('build'); const b = await run(tool, ['build.js'], { cwd: t.worktree, env: { OMNI_BUILD_OWN: one(t.title, 60) || 'my build', OMNI_BUILD_OUT: dir }, timeoutMs: 10 * 60000, label: 'build' }), exe = path.join(dir, name);
      if (b.code !== 0 || !fs.existsSync(exe)) throw new BuildError(`The program could not be built. Give this to your AIs: ${(b.err || b.out).trim().slice(-500)}`);
      fs.writeFileSync(path.join(dir, 'changes.patch'), c.diff); if (rep) fs.writeFileSync(path.join(dir, 'REPORT.md'), rep.body);
      say('check'); const ok = await probe(exe, JSON.parse(fs.readFileSync(path.join(t.worktree, 'package.json'), 'utf8')).version); s.starts = ok.ok; s.why = ok.ok ? '' : ok.why; Object.assign(s, { dir, exe, size: fs.statSync(exe).size });
      if (rep) { say('report'); Object.assign(s, await send(t, rep, dir)); } log('own-build', s.starts ? 'starts' : 'does not start', rep ? (s.url ? 'report sent' : 'report ready') : 'no report'); say('done');
    })().catch((e) => { s.error = e instanceof BuildError || e.message ? e.message : String(e); say('failed'); log('own-build-failed', one(s.error, 200)); });
    return s;
  }
  return { report, start, status: (id) => running.get(id) || null };
}
module.exports = { createOwnBuild, BuildError, makeReport, redact, link, TITLE };
