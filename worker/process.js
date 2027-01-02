// Running the AI apps safely, on Windows, macOS and Linux.
// - Never through a shell with the text pasted in: arguments are passed as a list. On Windows, apps installed as
//   .cmd/.bat files (npm's codex.cmd, gemini.cmd, Muse's muse.cmd) can only start through cmd.exe, so every
//   argument is quoted and its special characters escaped first (the same rules as the cross-spawn package).
// - Stop and timeouts end the whole process tree (the app and everything it started), not just the outer process.
// - Each running AI turn is listed by id, so the page can show its progress and stop it.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { readJson, writeJson } = require('./store.js');

const IS_WIN = process.platform === 'win32';

// Find a command on PATH, as Windows or the shell would. Returns the full path, or null.
function resolveCommand(cmd, env = process.env) {
  if (!cmd) return null;
  const exts = IS_WIN ? (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : [''];
  const tryFile = (p) => {
    if (IS_WIN) {
      if (path.extname(p) && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
      for (const e of exts) { const f = p + e.toLowerCase(); if (fs.existsSync(f)) return f; const g = p + e; if (fs.existsSync(g)) return g; }
      return null;
    }
    try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile() ? p : null; } catch { return null; }
  };
  if (path.isAbsolute(cmd) || cmd.includes('/') || (IS_WIN && cmd.includes('\\'))) return tryFile(path.resolve(cmd));
  for (const dir of (env.PATH || env.Path || '').split(path.delimiter)) {
    if (!dir) continue;
    const hit = tryFile(path.join(dir.replace(/^"|"$/g, ''), cmd));
    if (hit) return hit;
  }
  return null;
}

// cmd.exe quoting (from cross-spawn, MIT): quote for the program's own argument parser, then ^-escape cmd's specials.
const META = /([()\][%!^"`<>&|;, *?])/g;
function escapeCommand(s) { return String(s).replace(META, '^$1'); }
function escapeArgument(arg, doubleEscape) {
  let a = String(arg);
  a = a.replace(/(?=(\\+?)?)\1"/g, '$1$1\\"');
  a = a.replace(/(?=(\\+?)?)\1$/, '$1$1');
  a = `"${a}"`;
  a = a.replace(META, '^$1');
  if (doubleEscape) a = a.replace(META, '^$1');
  return a;
}
// How to start `cmd args` without a shell interpreting them. Returns [file, args, options].
function plan(cmd, args, env) {
  const full = resolveCommand(cmd, env) || cmd;
  if (IS_WIN && /\.(cmd|bat)$/i.test(full)) {
    if (args.some((a) => /[\r\n]/.test(String(a)))) throw new Error(`${path.basename(full)} cannot take text with line breaks on its command line. omniAI sends long text through a file or stdin instead.`);
    // npm's shims in node_modules\.bin pass arguments through cmd twice.
    const dbl = /node_modules[\\/]\.bin[\\/][^\\/]+\.cmd$/i.test(full);
    const line = [escapeCommand(path.normalize(full)), ...args.map((a) => escapeArgument(a, dbl))].join(' ');
    return [env.ComSpec || process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { windowsVerbatimArguments: true }];
  }
  return [full, args, {}];
}

// End a process and everything it started.
let closing = false;
function killTree(child, signal = 'SIGTERM') {
  if (!child?.pid) return;
  const ended = child.exitCode !== null || child.signalCode !== null;
  if (ended && (IS_WIN || child.omniDone)) return; // (Windows can't find the children of a program that already ended)
  try {
    if (IS_WIN) {
      const args = ['/pid', String(child.pid), '/T', '/F'];
      if (closing) spawnSync('taskkill', args, { windowsHide: true, timeout: 10000 }); // nothing may be left behind
      else spawn('taskkill', args, { windowsHide: true, stdio: 'ignore' }).on('error', () => { try { child.kill(); } catch {} }); // never make the page wait for it
    }
    else {
      try { process.kill(-child.pid, signal); } catch { child.kill(signal); }
      setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, 3000).unref();
    }
  } catch {}
}

// Running turns: id -> { label, started, tail, child, stopped }
const turns = new Map();
const TURN_ID = /^[\w-]{6,64}$/;
function turnInfo(id) {
  const t = turns.get(id);
  return t ? { id, label: t.label, started: t.started, seconds: Math.round((Date.now() - t.started) / 1000), tail: t.tail, last: lastLine(t), quiet: Math.round((Date.now() - (t.heard || t.started)) / 1000), stopped: !!t.stopped } : null;
}
// The newest line the app printed that is its own: some apps (Codex) print omniAI's whole prompt back first.
function lastLine(t) {
  const lines = t.tail.split(/\r?\n/).map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l));
  const l = lines.reverse().find((x) => !t.sent.includes(x)) || '';
  const m = l.match(/^mcp: ([\w-]+)\/([\w-]+)/); // Codex: "mcp: playwright/browser_snapshot (completed)"
  return m ? `using ${m[1]}: ${m[2].replace(/_/g, ' ')}` : l;
}
function stopTurn(id) {
  const t = turns.get(id);
  if (!t) return false;
  t.stopped = true;
  for (const c of t.children) killTree(c);
  return true;
}
// omniAI is closing: end everything it started, now (nothing may keep editing files afterwards).
const running = new Set();
function stopAll() { closing = true; for (const id of turns.keys()) turns.get(id).stopped = true; for (const c of running) killTree(c, 'SIGKILL'); }

// --- After a crash ---
// Each AI program that starts is written down with its process number and start time, and crossed off when it ends.
// If omniAI itself was killed, the next start finds what is still on the list and ends it. The start time must match:
// the system gives old numbers to new programs, and those are not ours to end.
let listFile = '';
const entries = (file) => readJson(file, [], { ok: Array.isArray });
function note(change) { if (!listFile) return; try { writeJson(listFile, change(entries(listFile))); } catch {} }
// Windows: every process as pid -> { parent, at }. It remembers the parent's number even after the parent ended.
async function windowsProcesses() {
  const r = await runSafe('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-CimInstance Win32_Process | Where-Object { $_.CreationDate } | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $(([DateTimeOffset]$_.CreationDate).ToUnixTimeMilliseconds())" }'], { timeoutMs: 60000 });
  return new Map(r.out.split(/\r?\n/).map((l) => l.trim().split(' ').map(Number)).filter((x) => x.length === 3 && x.every(Number.isFinite)).map(([pid, parent, at]) => [pid, { parent, at }]));
}
// When a process started (ms), or 0 when it is gone or can't be read.
async function startedAt(pid, procs = null) {
  if (!Number.isInteger(pid) || pid < 2) return 0;
  if (IS_WIN) return (procs || await windowsProcesses().catch(() => new Map())).get(pid)?.at || 0;
  const r = await runSafe('ps', ['-o', 'etime=', '-p', String(pid)], { timeoutMs: 5000 }).catch(() => null);
  const m = r?.out.trim().match(/^(?:(?:(\d+)-)?(\d+):)?(\d+):(\d+)$/); // [[days-]hours:]minutes:seconds
  return m ? Date.now() - (((Number(m[1] || 0) * 24 + Number(m[2] || 0)) * 60 + Number(m[3])) * 60 + Number(m[4])) * 1000 : 0;
}
const sameStart = (a, b) => a > 0 && Math.abs(a - b) < 5000;
// Windows ends our direct child together with omniAI, but not what that child started (npm apps: cmd.exe -> node.exe,
// the real AI). Those still name the ended program as their parent. They must have started while omniAI was alive
// (lastSeen), so the children of a later program that got the same number are never taken for ours.
function orphansOf(e, procs, lastSeen) {
  const holder = procs.get(e.pid)?.at ?? Infinity; // another program has that number now: what started after it is its own
  return [...procs].filter(([, p]) => p.parent === e.pid && p.at < holder && p.at >= e.at - 5000 && p.at <= lastSeen + BEAT + 5000).map(([pid]) => pid);
}
const BEAT = 10000; // while an AI works, the list's file time is renewed this often: "omniAI was alive then"
// Ends what an omniAI that is gone left running. Returns how many AIs. From then on this omniAI keeps the list in `file`.
async function endLeftovers(file) {
  let ended = 0; const keep = [], list = entries(file).filter((e) => e && Number.isInteger(e.pid) && Number.isInteger(e.owner) && Number.isFinite(e.at));
  const lastSeen = list.length ? fs.statSync(file).mtimeMs : 0, procs = IS_WIN && list.length ? await windowsProcesses() : null;
  const end = (pid) => { killTree({ pid, exitCode: null, signalCode: null, kill: (s) => process.kill(pid, s) }); };
  for (const e of list) {
    if (sameStart(await startedAt(e.owner, procs), e.ownerAt)) { keep.push(e); continue; } // its omniAI is still using it
    if (sameStart(await startedAt(e.pid, procs), e.at)) { end(e.pid); ended++; }
    else if (procs) { const left = orphansOf(e, procs, lastSeen); left.forEach(end); if (left.length) ended++; } // one AI can be two programs (node and its console)
  }
  // Give them a moment to end, so nothing writes while the unsaved work is saved.
  if (ended && !IS_WIN) await new Promise((r) => setTimeout(r, 3200));
  listFile = file; note(() => [...keep, ...[...running].filter((c) => c.omniTurn).map(entryOf)]);
  setInterval(() => { if ([...running].some((c) => c.omniTurn)) try { fs.utimesSync(listFile, new Date(), new Date()); } catch {} }, BEAT).unref();
  return ended;
}
const MY_START = Math.round(Date.now() - process.uptime() * 1000);
const entryOf = (c) => ({ pid: c.pid, at: c.omniAt, owner: process.pid, ownerAt: MY_START });

const NO_TOKEN = 'omniai-gives-ais-no-github-access'; // stands in for the person's GitHub token in the AI apps
class StoppedError extends Error {}

// Secret isolation: the AI apps, and the tests they write code for, never get your other secrets from the environment
// (cloud keys, database URLs, tokens, passwords). Each AI app's own sign-in settings stay. An IT team can let
// named variables through with OMNI_PASS_ENV=NAME1,NAME2.
const SECRET_NAME = /(^|_)(TOKEN|SECRET|PASSWORD|PASSWD|PWD_?KEY|PRIVATE_?KEY|API_?KEY|ACCESS_?KEY|CREDENTIALS?|AUTH|SESSION|COOKIE|CONN(ECTION)?_?STRING|DSN)($|_)|^(AWS|AZURE|ARM|GOOGLE_APPLICATION|GCP|DATABASE_URL|DB_|MONGO|REDIS_URL|POSTGRES|PG(PASSWORD|USER)|MYSQL|STRIPE|TWILIO|SENDGRID|SLACK|DISCORD|NPM_TOKEN|NUGET|PYPI|TWINE|DOCKER_(AUTH|PASS)|HEROKU|VERCEL|NETLIFY|CLOUDFLARE|DIGITALOCEAN|SUPABASE|FIREBASE|OPENROUTER|HF_|HUGGING)/i;
const KEEP_NAME = /^(CLAUDE_CODE_|CLAUDE_CONFIG|CODEX_|GEMINI_CLI|GEMINI_HOME|ANTIGRAVITY|AGY_|MUSE_|OLLAMA_|OMNI_|GH_CONFIG_DIR$|GIT_(CONFIG|TERMINAL|ASKPASS|SSH)|SSH_ASKPASS$|GCM_INTERACTIVE$|PATH$|HOME$|USERPROFILE$|APPDATA$|LOCALAPPDATA$|SESSIONNAME$|XDG_)/i;
function scrubEnv(env) {
  const pass = new Set(String(env.OMNI_PASS_ENV || process.env.OMNI_PASS_ENV || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean));
  const out = {}, removed = [];
  for (const [k, v] of Object.entries(env)) {
    if (v !== NO_TOKEN && SECRET_NAME.test(k) && !KEEP_NAME.test(k) && !pass.has(k.toUpperCase())) { removed.push(k); continue; }
    out[k] = v;
  }
  return { env: out, removed };
}

// Run a command; resolves { code, out, err }. Never throws for a non-zero exit; throws for "could not start",
// timeout and stop. opts: { cwd, env, input, timeoutMs, turnId, label }
function runSafe(cmd, args, opts = {}) {
  const { cwd, env = process.env, input = '', timeoutMs = 180000, turnId = '', label = path.basename(String(cmd)) } = opts;
  return new Promise((resolve, reject) => {
    let file, argv, extra;
    try { [file, argv, extra] = opts.raw || plan(cmd, args.map(String), env); } catch (e) { return reject(e); }
    let child;
    try {
      child = spawn(file, argv, { cwd, env, windowsHide: true, detached: !IS_WIN, stdio: ['pipe', 'pipe', 'pipe'], ...extra });
    } catch (e) { return reject(new Error(`Could not start ${label}: ${e.message}`)); }
    running.add(child); child.omniAt = Date.now(); child.omniTurn = !!turnId && !!child.pid;
    if (child.omniTurn) note((list) => [...list, entryOf(child)]);
    let t = null;
    if (turnId && TURN_ID.test(turnId)) {
      t = turns.get(turnId) || { label, started: Date.now(), tail: '', sent: '', children: new Set(), stopped: false };
      t.children.add(child); t.label = label; t.sent = `${input}\n${args.join('\n')}`;
      turns.set(turnId, t);
      if (t.stopped) killTree(child);
    }
    let out = '', err = '', done = false;
    const heard = (d) => { if (t) t.heard = Date.now(); if (t) t.tail = (t.tail + String(d)).replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').slice(-400); };
    const finish = (fn) => { if (done) return; done = true; child.omniDone = true; running.delete(child); if (child.omniTurn) note((list) => list.filter((e) => e.pid !== child.pid)); clearTimeout(timer); clearTimeout(grace); if (t) { t.children.delete(child); if (!t.children.size && !t.keep) turns.delete(turnId); } fn(); };
    const timer = setTimeout(() => { killTree(child); finish(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 60000) || 1} minutes and was stopped.`))); }, timeoutMs);
    let grace;
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8'); // letters like ñ can be split between two chunks
    child.stdout.on('data', (d) => { out += d; heard(d); });
    child.stderr.on('data', (d) => { err += d; heard(d); });
    child.on('error', (e) => finish(() => reject(new Error(`Could not start ${label}: ${e.message}`))));
    const ended = (code) => finish(() => (t?.stopped ? reject(new StoppedError(`Stopped. ${label} was ended.`)) : resolve({ code, out, err })));
    child.on('close', ended);
    // It ended but left something running that still holds its output (a dev server, for example): don't wait for that.
    child.on('exit', (code) => { grace = setTimeout(() => { if (done) return; killTree(child, 'SIGKILL'); child.stdout.destroy(); child.stderr.destroy(); ended(code); }, 2000); });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

// Run a whole command line the way a terminal would (the test command YOU set, never text from an AI).
// Windows: cmd.exe does its own quoting. Without windowsVerbatimArguments Node turns every " into \", so
// node -e "process.exit(1)" ran as a harmless piece of text, ended with 0, and a failing test looked passed.
function shellPlan(line, env = process.env, win = IS_WIN) {
  return win
    ? [env.ComSpec || process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], { windowsVerbatimArguments: true }]
    : ['/bin/sh', ['-c', line], {}];
}
function runShell(line, opts = {}) { return runSafe('shell', [], { ...opts, raw: shellPlan(String(line), opts.env) }); }

module.exports = { orphansOf, endLeftovers, startedAt, NO_TOKEN, runShell, shellPlan, scrubEnv, resolveCommand, escapeArgument, escapeCommand, plan, killTree, runSafe, turns, turnInfo, stopTurn, stopAll, StoppedError, TURN_ID };
