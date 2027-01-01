// ⚡ Save tokens: what the AIs get of a long chat, without an extra AI call to summarise it.
// The newest question, with everything said about it, always stays complete. Older questions keep the question and the answer
// the team agreed on; without a final answer, the start of each reply. Team builds keep what each step reported.
const IS_PASS = (t) => /^\W*pass\W*$/i.test(String(t || ''));
const FOLLOW = new Set(['discuss', 'consolidate', 'combine', 'brief', 'review', 'grade']); // rounds that belong to the question before them
const FINAL = new Set(['consolidate', 'combine', 'brief']);
const MARK = ' … [shortened to save tokens]';
// Cut at the end of a sentence or line when there is one nearby, and never leave a code block open.
function cut(text, max) {
  const t = String(text || '').trim(); if (t.length <= max) return t;
  let s = t.slice(0, max); const end = Math.max(s.lastIndexOf('. '), s.lastIndexOf('\n'), s.lastIndexOf('? '), s.lastIndexOf('! '));
  if (end > max * 0.6) s = s.slice(0, end + 1);
  if ((s.match(/```/g) || []).length % 2) s = s.slice(0, s.lastIndexOf('```')) + '[code left out]';
  return s.trim() + MARK;
}
function shorten(history, { keep = () => false } = {}) {
  const turns = [];
  for (const r of history) { if (turns.length && FOLLOW.has(r.kind)) turns.at(-1).push(r); else turns.push([r]); }
  return turns.flatMap((turn, i) => {
    if (i === turns.length - 1 || (i < 3 && turns.slice(0, i + 1).some(([r]) => keep(r)) && JSON.stringify(turn).length < 12000)) return turn;
    const [first, ...rest] = turn, final = [...rest].reverse().find((r) => FINAL.has(r.kind) && Object.values(r.replies || {}).some(Boolean));
    const from = final || first, max = final ? 1400 : /^team/.test(first.kind || '') ? 700 : 400;
    const replies = Object.fromEntries(Object.entries(from.replies || {}).filter(([, t]) => t && !IS_PASS(t)).map(([id, t]) => [id, (final ? '(The final answer after the discussion) ' : '') + cut(t, max)]));
    return [{ ...first, user: cut(first.user, 700), replies, order: Object.keys(replies), notes: [], short: true }];
  });
}
// Is a shared tool (a web browser, a database…) likely to be needed for this message? When in doubt, yes.
const wantsTools = (text, ids = []) => /https?:|www\.|\b(browser?|browse|web|website|site|online|internet|screenshot|open|visit|go to|look ?up|search|find|check|tools?|mcp|database|latest|today|current|news|price|navegador|p[aá]gina|sitio|busca|abre|herramientas?|hoy|noticias|precios?|clima|revisa|visita|entra)\b|网页|网站|网址|搜索|搜一|查一?下|查找|打开|浏览|最新|今天|新闻|价格|天气|数据库|工具|截图/i.test(text) || ids.some((id) => text.toLowerCase().includes(id.toLowerCase()));
const STYLE = 'SAVE TOKENS is on. Answer in as few words as the question allows, usually under 120, unless the user asks for detail. Do not restate the question, repeat others or add closing remarks. Never shorten code, files, numbers, warnings or anything the user needs in order to act. Older parts of this chat are shortened; if you need an exact older detail, ask for it instead of guessing.';
module.exports = { shorten, cut, wantsTools, STYLE, IS_PASS };
