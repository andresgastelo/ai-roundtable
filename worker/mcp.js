// 🧰 Shared tools (MCP): you add a tool once, and every AI app that can use such tools gets it.
// Each AI app starts omniAI's own gatekeeper (`--mcp-run <id> <role> <file>`), and the gatekeeper starts the tool. So:
// - keys you give a tool stay in omniAI's data folder: not in the AI apps' settings, command lines or environment;
// - reviewers get only what the tool itself marks as read-only, the same for every AI;
// - Windows .cmd programs (npx) start the same way everywhere.
const { createGuard, askUser, ALLOWED, REFUSED } = require('./operator.js');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { readJson, writeJson } = require('./store.js');
const { plan, killTree, scrubEnv } = require('./process.js');
class McpError extends Error {}
const ROLES = ['chat', 'build', 'review'];
const ID = /^[a-z][a-z0-9-]{0,29}$/;

// "npx -y some-server C:\\docs" → parts. Quotes keep spaces together; a backslash is a normal character (Windows paths).
// "@playwright/mcp@latest" → "playwright"; "@modelcontextprotocol/server-filesystem" → "filesystem": a name people (and the AIs) recognise.
function shortName(n) {
  const [, scope = '', rest] = n.match(/^@([^/]+)\/(.+)$/) || [, '', n], bare = rest.replace(/(.)@[^@/\\]*$/, '$1').replace(/^(mcp-)?server-|^mcp-|-mcp(-server)?$|-server$/gi, '');
  return /^(mcp|server|mcp-server)$/i.test(bare) && scope ? scope : bare || n;
}
function splitLine(line) { return [...String(line).matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]); }
// What people paste: the { "mcpServers": … } text from a tool's own instructions, or one command line.
function readPaste(text, name = '') {
  text = String(text || '').trim();
  if (!text) throw new McpError('Paste the tool’s command, or the { "mcpServers": … } text from its instructions.');
  let list;
  if (/^[{"]/.test(text) && /[:{]/.test(text)) {
    let j; try { j = JSON.parse(text); } catch { try { j = JSON.parse(`{${text.replace(/,\s*$/, '')}}`); } catch { throw new McpError('That text is not complete JSON. Copy all of it, from the first { to the last }.'); } }
    j = j.mcpServers || j.servers || j; if (typeof j.command === 'string' || typeof j.url === 'string') j = { [name || 'tool']: j };
    list = Object.entries(j).map(([n, s]) => ({ name: n, ...s }));
  } else { const [command, ...args] = splitLine(text); if (/[{}[\]]|":/.test(command) || /^["'{[]/.test(text)) throw new McpError('That is neither a command nor complete JSON. Copy all of it, from the first { to the last }.');
    list = [{ name: name || shortName(args.find((a) => !a.startsWith('-')) || command), command, args }]; }
  if (!list.length) throw new McpError('There is no tool in that text.');
  return list.map((s) => {
    if (s.url || s.httpUrl || s.serverUrl || /^https?:/i.test(s.command || '')) throw new McpError('This tool is a web address. omniAI can only share tools that run on this computer for now.');
    if (typeof s.command !== 'string' || !s.command.trim() || (s.args !== undefined && !(Array.isArray(s.args) && s.args.every((a) => typeof a === 'string')))) throw new McpError('That text has no command omniAI understands.');
    const env = {}; for (const [k, v] of Object.entries(s.env || {})) { if (!/^[A-Za-z_]\w{0,80}$/.test(k)) throw new McpError(`“${String(k).slice(0, 40)}” is not a valid setting name.`); env[k] = String(v); }
    return { name: String(s.name), command: s.command.trim(), args: s.args || [], env };
  });
}

function createMcp({ file, self, dir, log = () => {}, refresh = false, found = () => true }) {
  const all = () => readJson(file, [], { ok: Array.isArray, log }), asking = new Map();
  const save = (list) => { writeJson(file, list); for (const f of [file, file + '.bak']) try { fs.chmodSync(f, 0o600); } catch {} };
  const get = (id) => { const t = all().find((x) => x.id === id); if (!t) throw new McpError('That tool is not in the list any more.'); return t; };
  // What the page may see: never the values of keys.
  const view = (t) => ({ id: t.id, name: t.name, line: [t.command, ...t.args].join(' '), keys: Object.keys(t.env), on: t.on, roles: t.roles, tools: t.tools || null });
  function add({ text, name, keys }) {
    const list = all(), made = readPaste(text, String(name || '').trim().slice(0, 40));
    const extra = {}; for (const l of String(keys || '').split('\n').map((x) => x.trim()).filter(Boolean)) { const m = l.match(/^(?:export |set )?([A-Za-z_]\w{0,80})\s*=\s*"?(.*?)"?$/); if (!m) throw new McpError('Write each key on its own line, like NAME=value.'); extra[m[1]] = m[2]; }
    for (const t of made) {
      const env = JSON.stringify({ ...t.env, ...extra }), web = (x) => x.args.some((a) => /^@playwright\/mcp(@|$)/.test(a));
      const same = list.find((x) => x.command === t.command && JSON.stringify(x.args) === JSON.stringify(t.args) && JSON.stringify(x.env) === env);
      if (same) throw new McpError(`This tool is already in the list, as “${same.id}”. Press ✓ Check there, or Remove it first.`);
      const other = web(t) && list.find(web); if (other) throw new McpError(`You already have a browser tool, “${other.id}”. Two of them confuse the AIs. To change its browser, Remove it first, then click Add again.`);
    }
    // A sentence or a broken paste is not a program: say so now instead of adding a tool that can never start.
    const lost = made.find((t) => !found(t.command)); if (lost) throw new McpError(`There is no program called “${lost.command.slice(0, 60)}” on this computer, so nothing was added. Paste the tool’s command, for example: npx -y @playwright/mcp@latest`);
    const out = made.map((t) => {
      const base = (t.name.toLowerCase().replace(/^@[^/]*\//, '').replace(/@[\d.]+$|@latest$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'tool').slice(0, 24).replace(/-+$/, '');
      let id = base; for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}-${n}`;
      const row = { id, name: t.name.slice(0, 60), command: t.command, args: t.args, env: { ...t.env, ...extra }, on: true, trial: true, roles: { chat: true, build: true, review: false } };
      list.push(row); log('mcp-add', id); return row;
    });
    save(list); return out.map(view);
  }
  function set(id, { on, roles }) { get(id); const list = all(), t = list.find((x) => x.id === id); if (typeof on === 'boolean') t.on = on; for (const r of ROLES) if (typeof roles?.[r] === 'boolean') t.roles[r] = roles[r]; save(list); return view(t); }
  function remove(id) { get(id); save(all().filter((t) => t.id !== id)); try { fs.copyFileSync(file, file + '.bak'); } catch {} log('mcp-remove', id); } // its keys go from the backup too
  // Starts it for real and asks what it can do.
  async function check(id, quick = false) {
    const t = get(id); let tools;
    try { tools = await ask(t, 90000, quick); } catch (e) { // new, and it never worked: off, so no AI waits for it. One that worked before keeps your choice.
      if (t.trial) { const list = all(), row = list.find((x) => x.id === id); if (row) { row.on = false; save(list); } }
      throw e;
    }
    const list = all(), row = list.find((x) => x.id === id);
    if (row) { if (row.trial) { row.on = true; delete row.trial; } row.defs = JSON.stringify(tools).length < 400000 ? tools : null; row.at = Date.now(); row.tools = tools.map((x) => ({ name: String(x.name).slice(0, 80), about: String(x.description || '').replace(/\s+/g, ' ').slice(0, 160), readOnly: x.annotations?.readOnlyHint === true })).slice(0, 100); save(list); }
    return view(row || t);
  }
  // How to give the tools to one run of an AI app. Returns { args, env, names }.
  // extra: omniAI's own browser for 🖥 Do it for me; then only that one is given. Its description is a file of its own.
  function forApp(app, role, temp, extra = null) {
    if (extra) return give(app, [extra.row], role, temp, extra.file);
    const list = ['claude', 'chatgpt', 'gemini'].includes(app) && (app !== 'gemini' || role === 'build') ? all().filter((t) => t.on && ID.test(t.id) && t.roles[role]) : [], names = list.map((t) => t.id);
    if (!list.length) return { args: [], env: {}, names };
    // Tools change with their updates: read the list again in the background now and then (the gatekeeper answers from it).
    if (refresh) for (const t of list) if (!t.defs || Date.now() - (t.at || 0) > 3 * 864e5) { if (Date.now() - (asking.get(t.id) || 0) > 36e5) { asking.set(t.id, Date.now()); check(t.id, true).catch((e) => log('mcp-refresh-failed', t.id, String(e.message).slice(0, 120))); } }
    return give(app, list, role, temp, file);
  }
  function give(app, list, role, temp, file) {
    const names = list.map((t) => t.id), browser = list.some((t) => (t.tools || []).some((x) => x.name === 'browser_navigate'));
    const usedFile = app === 'gemini' ? [] : [path.join(temp, 'tools-used.jsonl')]; // Gemini's settings file is shared between runs
    const start = (t) => ({ command: self[0], args: [...self.slice(1), '--mcp-run', t.id, role, file, ...usedFile] });
    if (app === 'claude') {
      const f = path.join(temp, 'mcp-config.json'); fs.writeFileSync(f, JSON.stringify({ mcpServers: Object.fromEntries(list.map((t) => [t.id, start(t)])) }), { mode: 0o600 });
      // Claude Code loads tools in the background and hides them behind a search; here they must be ready at the first word.
      return { names, browser, args: ['--mcp-config', f, '--allowedTools', names.map((n) => `mcp__${n}`).join(',')], env: { MCP_CONNECTION_NONBLOCKING: '0', ENABLE_TOOL_SEARCH: 'false', ...(list.some((t) => t.guard) ? { MCP_TOOL_TIMEOUT: '900000' } : {}) } };
    }
    if (app === 'chatgpt') return { names, browser, env: {}, args: list.flatMap((t) => { const s = start(t), k = `mcp_servers.${t.id}`; return ['-c', `${k}.command=${JSON.stringify(s.command)}`, '-c', `${k}.args=[${s.args.map((a) => JSON.stringify(a)).join(',')}]`, '-c', `${k}.default_tools_approval_mode="approve"`, '-c', `${k}.startup_timeout_sec=60`, ...(t.guard ? ['-c', `${k}.tool_timeout_sec=900`] : [])]; }) };
    // Gemini CLI offers shared tools only outside its plan mode, so only when it builds (seen with 0.74.1). It reads this file only from a folder nobody else can write to. A file set by your IT team stays in charge.
    if (process.env.GEMINI_CLI_SYSTEM_DEFAULTS_PATH) return { args: [], env: {}, names: [] };
    const f = path.join(dir, `gemini-tools-${role}.json`); fs.writeFileSync(f, JSON.stringify({ mcpServers: Object.fromEntries(list.map((t) => [t.id, { ...start(t), trust: true }])) }), { mode: 0o600 });
    return { names, browser, args: [], env: { GEMINI_CLI_SYSTEM_DEFAULTS_PATH: f } };
  }
  const probe = (t) => ask(t, 120000, true); // starts a tool that is not in the list, and returns what it can do
  return { probe, list: () => all().map(view), add, set, remove, check, forApp };
}

function launch(t, stdio) {
  const env = { ...scrubEnv(process.env).env, ...t.env }, [f, a, o] = plan(t.command, t.args, env);
  return spawn(f, a, { env, stdio, windowsHide: true, detached: process.platform !== 'win32', ...o });
}
const lines = (stream, fn) => { let b = ''; stream.setEncoding('utf8'); stream.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); if (l) fn(l); } }); };
const json = (l) => { try { return JSON.parse(l); } catch { return null; } };

// What went wrong in a tool's answer, in one line without web addresses; '' when it went well.
function problem(m) {
  if (!m.error && !m.result?.isError) return '';
  const t = m.error ? m.error.message : (m.result.content || []).map((c) => c.text || '').join(' ');
  return (String(t || 'it gave an error').replace(/^#+ *Error\s*/i, '').split('\n').map((x) => x.trim()).find(Boolean) || 'it gave an error').replace(/\b(?:https?|data|file):\S+/gi, '(address)').slice(0, 200);
}
// Playwright answers "opened the page" with a link to a file that holds the page's text. An AI in a plain chat can't open files, so put the text in the answer.
function withSnapshot(m, cwd = process.cwd()) {
  for (const c of m.result?.content || []) if (typeof c.text === 'string') c.text = c.text.replace(/^- \[Snapshot\]\((\.playwright-mcp[\\/][\w.-]+\.yml)\)$/m, (all, rel) => {
    try { const t = fs.readFileSync(path.join(cwd, rel), 'utf8').trim(); return '```yaml\n' + (t.length > 30000 ? t.slice(0, 30000) + '\n… (the page is longer; use browser_find for the rest)' : t) + '\n```'; } catch { return all; }
  });
  return m;
}
// The page's "Check": start it, say hello, ask for its tools.
function ask(t, timeoutMs = 90000, quick = false) { // the first time, npx downloads the tool
  return new Promise((ok, no) => {
    let child, err = ''; const end = (fn, v) => { clearTimeout(timer); if (child) killTree(child); fn(v); };
    const timer = setTimeout(() => end(no, new McpError('It started, but did not answer in time.')), timeoutMs);
    try { child = launch(t, ['pipe', 'pipe', 'pipe']); } catch (e) { return end(no, new McpError(`It could not start: ${e.message}`)); }
    const say = (m) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
    child.stdin.on('error', () => {}); child.stderr.on('data', (d) => { err = (err + d).slice(-600); });
    child.on('error', (e) => end(no, new McpError(e.code === 'ENOENT' ? `“${t.command}” is not installed on this computer.` : `It could not start: ${e.message}`)));
    const gone = (c) => end(no, new McpError(`It stopped right away (code ${c}). ${err.trim().split('\n').slice(-3).join(' ').slice(0, 300)}`));
    child.on('close', gone); child.on('exit', (c) => setTimeout(gone, 1000, c)); // its last words (why it stopped) can arrive after it ended
    const found = [];
    lines(child.stdout, (l) => {
      const m = json(l); if (!m) return;
      if (m.error && [1, 2].includes(m.id)) return end(no, new McpError(`It answered with an error: ${String(m.error.message).slice(0, 200)}`));
      if (m.id === 1) { say({ method: 'notifications/initialized' }); say({ id: 2, method: 'tools/list', params: {} }); }
      if (m.id === 2) { found.push(...(m.result?.tools || [])); if (m.result?.nextCursor && found.length < 500) say({ id: 2, method: 'tools/list', params: { cursor: m.result.nextCursor } });
        // A browser tool starts fine even when its browser is missing, so open a small page and read it back.
        else if (!quick && found.some((x) => x.name === 'browser_navigate') && found.some((x) => x.name === 'browser_snapshot')) say({ id: 3, method: 'tools/call', params: { name: 'browser_navigate', arguments: { url: 'data:text/html,<title>omniAI</title><h1>omniAI browser check</h1>' } } });
        else end(ok, found); }
      if (m.id === 3) { const bad = problem(m); if (bad) return end(no, new McpError(`The tool starts, but its browser can not open a page: ${bad}`)); say({ id: 4, method: 'tools/call', params: { name: 'browser_snapshot', arguments: {} } }); }
      if (m.id === 4) { if (/omniAI browser check/.test(JSON.stringify(m.result?.content || ''))) end(ok, found); else end(no, new McpError(`The tool opens its browser, but can not read the page: ${problem(m) || 'the page looked empty'}`)); }
    });
    say({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'omniAI', version: '1' } } });
  });
}

// The gatekeeper between an AI app and a tool. A tool with "guard" (🖥 Do it for me) also has every step checked, and asks you where needed.
function gate(id, role, file, usedFile = '', { stdin = process.stdin, stdout = process.stdout, exit = process.exit } = {}) {
  const t = readJson(file, [], { ok: Array.isArray }).find((x) => x.id === id);
  if (!t || !t.on || !ROLES.includes(role) || !t.roles[role]) { process.stderr.write('omniAI: this tool is turned off.\n'); return exit(1); }
  const asked = new Set(), safe = new Set(), calls = new Map(), waiting = [], readOnly = role === 'review', known = Array.isArray(t.defs) && t.defs.length ? t.defs : null;
  const back = (m) => stdout.write(JSON.stringify(m) + '\n'), only = (tools) => { if (t.guard) return tools.filter((x) => ALLOWED.has(x.name)); if (!readOnly) return tools; const ok = tools.filter((x) => x.annotations?.readOnlyHint === true); for (const x of ok) safe.add(x.name); return ok; };
  let child = null, hello = null, ready = false;
  const guard = t.guard ? createGuard({ allowLocal: t.allowLocal === true }) : null;
  const HELLO = 'omniai-hello', toTool = (l) => { if (ready) child.stdin.write(l + '\n'); else waiting.push(l); };
  // The list of tools is known from the last Check, so the tool itself starts only when the AI really uses it. Most replies never do, and starting one takes a second or more.
  lines(stdin, (l) => {
    const m = json(l), answer = (result) => back({ jsonrpc: '2.0', id: m.id, result });
    if (known && m && !Array.isArray(m)) {
      if (m.method === 'initialize') { hello = m; return answer({ protocolVersion: m.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: id, version: '1' } }); }
      if (m.method === 'tools/list') return answer({ tools: only(known) });
      if (!child && m.method === 'ping') return answer({});
      if (m.method === 'notifications/initialized') return; // said to the tool when it starts
    }
    if (readOnly) {
      if (!m || Array.isArray(m)) return; // only what the gatekeeper can read goes through
      if (m.method === 'tools/list') asked.add(m.id);
      if (m.method === 'tools/call' && !safe.has(m.params?.name)) return back({ jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'omniAI: reviewers can only use read-only tools.' } });
    }
    if (guard) {
      if (!m || Array.isArray(m)) return;
      if (m.method === 'tools/list') asked.add(m.id);
      if (m.method === 'tools/call') { queue = queue.then(() => guarded(m, l)).catch((e) => back({ jsonrpc: '2.0', id: m.id, error: { code: -32603, message: 'omniAI: ' + e.message } })); return; }
    }
    if (m?.method === 'tools/call' && m.id !== undefined) calls.set(m.id, String(m.params?.name || ''));
    if (!child && m && m.id === undefined) return; // news about something that has not started
    start(); toTool(l);
  });
  // One step at a time, so a decision is always about the page as it is now.
  let queue = Promise.resolve(); const done = new Map();
  async function guarded(m, l) {
    const name = String(m.params?.name || ''), no = (text) => { if (usedFile) try { fs.appendFileSync(usedFile, JSON.stringify({ tool: id, name, problem: 'held back by omniAI' }) + '\n'); } catch {} back({ jsonrpc: '2.0', id: m.id, result: { isError: true, content: [{ type: 'text', text: 'omniAI: ' + text }] } }); };
    const v = guard.check(name, m.params?.arguments || {});
    if (v?.no) return no(v.no);
    if (v?.ask) { const a = await askUser(t.guard, v.ask); if (REFUSED[a]) return no(REFUSED[a]); if (a === 'always') guard.allow(v.ask.key); }
    const over = new Promise((r) => done.set(m.id, r)); calls.set(m.id, name); start(); toTool(l); await over;
  }
  stdin.on('end', () => { if (!child) return exit(0); child.stdin.end(); setTimeout(() => { killTree(child); exit(0); }, 2000).unref?.(); });
  function start() {
    if (child) return;
    child = launch(t, ['pipe', 'pipe', 'inherit']);
    child.stdin.on('error', () => {});
    child.on('error', (e) => { process.stderr.write(`omniAI: ${e.message}\n`); exit(1); }); child.on('exit', (c) => exit(c ?? 1));
    if (known) child.stdin.write(JSON.stringify({ ...(hello || { jsonrpc: '2.0', method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'omniAI', version: '1' } } }), id: HELLO }) + '\n'); else ready = true;
    lines(child.stdout, (l) => {
      const m = json(l); if (!m) return readOnly ? undefined : stdout.write(l + '\n');
      if (known && m.id === HELLO) {
        if (m.error) { for (const w of waiting.splice(0)) { const q = json(w); if (q?.id !== undefined) back({ jsonrpc: '2.0', id: q.id, error: m.error }); } return; }
        ready = true; child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n'); for (const w of waiting.splice(0)) child.stdin.write(w + '\n'); return;
      }
      if (!m.method && calls.has(m.id)) {
        const name = calls.get(m.id), bad = problem(m); calls.delete(m.id);
        if (usedFile) try { fs.appendFileSync(usedFile, JSON.stringify({ tool: id, name, problem: bad }) + '\n'); } catch {}
        const out = withSnapshot(m); if (guard) guard.saw((out.result?.content || []).map((c) => c.text || '')); back(out); done.get(m.id)?.(); done.delete(m.id); return;
      }
      if (!readOnly && !guard) return stdout.write(l + '\n');
      if (asked.has(m.id) && m.result?.tools) { asked.delete(m.id); m.result.tools = only(m.result.tools); }
      back(m);
    });
  }
  if (!known) start();
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { if (child) killTree(child, 'SIGKILL'); exit(0); });
}
// What one run of an AI really did with the shared tools, written down by the gatekeeper (so it does not depend on what the AI says).
function usedTools(temp) {
  let t = ''; try { t = fs.readFileSync(path.join(temp, 'tools-used.jsonl'), 'utf8'); } catch {}
  return t.split('\n').map(json).filter(Boolean).slice(0, 60);
}
// The browser to use: your own default one when the tool can drive it (Brave, Chrome, Edge), else one that is installed.
function pickBrowser({ platform = process.platform, env = process.env, exists = fs.existsSync, defaultId = () => '' } = {}) {
  const win = (...p) => [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).map((d) => path.win32.join(d, ...p, 'Application'));
  const all = platform === 'win32' ? [
    { name: 'Brave', id: /^Brave/i, at: win('BraveSoftware', 'Brave-Browser').map((d) => path.win32.join(d, 'brave.exe')) },
    { name: 'Chrome', id: /^Chrome/i, flag: 'chrome', at: win('Google', 'Chrome').map((d) => path.win32.join(d, 'chrome.exe')) },
    { name: 'Edge', id: /^MSEdge/i, flag: 'msedge', at: win('Microsoft', 'Edge').map((d) => path.win32.join(d, 'msedge.exe')) },
  ] : platform === 'darwin' ? [
    { name: 'Chrome', flag: 'chrome', at: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'] },
    { name: 'Brave', at: ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'] },
    { name: 'Edge', flag: 'msedge', at: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'] },
  ] : [];
  const have = all.map((b) => ({ ...b, exe: b.at.find((f) => exists(f)) })).filter((b) => b.exe), mine = have.length ? String(defaultId() || '') : '';
  const b = have.find((x) => x.id && x.id.test(mine)) || have.find((x) => x.flag) || have[0];
  const how = !b ? '' : b.flag ? ` --browser ${b.flag}` : ` --executable-path "${b.exe}"`;
  return { name: b?.name || '', command: `npx -y @playwright/mcp@latest --isolated${how}` }; // --isolated: else only one AI at a time can use it
}
module.exports = { usedTools, pickBrowser, problem, withSnapshot, createMcp, readPaste, gate, McpError };
