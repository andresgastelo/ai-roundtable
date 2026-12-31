// Pure helpers shared by the page (window.omni) and the tests (require). No DOM access here.
(function (root) {
  const ALIASES = {
    claude: 'claude', anthropic: 'claude',
    chatgpt: 'chatgpt', gpt: 'chatgpt', openai: 'chatgpt', codex: 'chatgpt',
    gemini: 'gemini', google: 'gemini',
    antigravity: 'antigravity', agy: 'antigravity',
    muse: 'muse', meta: 'muse',
    all: '*', everyone: '*',
  };

  // "@claude @gemini what do you think?" -> ['claude', 'gemini']. Empty array = no mention (everyone).
  // extra: more names, e.g. { brother: 'claude:brother' } for a second account.
  function parseMentions(text, extra = {}) {
    const ids = [];
    for (const m of String(text).matchAll(/(^|\s)@([a-z0-9][\w-]*)/gi)) {
      const word = m[2].toLowerCase().replace(/[-_]+$/, '');
      const id = Object.prototype.hasOwnProperty.call(extra, word) ? extra[word] : ALIASES[word];
      if (id === '*') return [];
      if (id && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function inline(s) {
    // s is already HTML-escaped. Only add tags we create ourselves.
    return s
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  }

  // Small, safe Markdown renderer: everything is escaped first, so AI text can never inject HTML.
  function renderMarkdown(text) {
    const lines = esc(String(text)).split('\n');
    const out = [];
    let list = null, code = null, para = [];
    const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join('<br>')) + '</p>'); para = []; } };
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (const line of lines) {
      if (code !== null) {
        if (/^```/.test(line)) { out.push('<pre><code>' + code.join('\n') + '</code></pre>'); code = null; }
        else code.push(line);
        continue;
      }
      if (/^```/.test(line)) { flushPara(); closeList(); code = []; continue; }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      const ul = line.match(/^\s*[-*•]\s+(.*)$/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (h) { flushPara(); closeList(); out.push(`<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`); }
      else if (ul || ol) {
        flushPara();
        const kind = ul ? 'ul' : 'ol';
        if (list !== kind) { closeList(); out.push(`<${kind}>`); list = kind; }
        out.push('<li>' + inline((ul || ol)[1]) + '</li>');
      } else if (!line.trim()) { flushPara(); closeList(); }
      else { closeList(); para.push(line); }
    }
    if (code !== null) out.push('<pre><code>' + code.join('\n') + '</code></pre>');
    flushPara(); closeList();
    return out.join('');
  }

  function chatTitle(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    return t.length > 40 ? t.slice(0, 40) + '…' : t || 'New chat';
  }

  // Export one chat as Markdown. labels: { claude: 'Claude', ... }; specials: { DISCUSS, COMBINE_PREFIX }
  function chatToMarkdown(chat, labels, specials = {}) {
    const lines = [`# ${chat.title}`, '', `_Exported from omniAI · ${new Date().toISOString().slice(0, 10)}_`, ''];
    for (const round of chat.history) {
      if (round.user === specials.DISCUSS) lines.push('---', '', '_The AIs reply to each other_', '');
      else if (specials.COMBINE_PREFIX && round.user.startsWith(specials.COMBINE_PREFIX)) lines.push('---', '', '_Combined answer_', '');
      else lines.push('---', '', '**You:**', '', round.user, '');
      for (const id of round.order || Object.keys(round.replies)) {
        const text = round.replies[id];
        if (text) lines.push(`**${labels[id] || id}:**`, '', text, '');
      }
    }
    return lines.join('\n');
  }

  // Team project: read the lead's task list from its reply.
  // Accepts a ```json block or a bare {"tasks":[...]} object. Returns null if there is no usable plan.
  function parsePlan(text, allowed) {
    const s = String(text);
    const candidates = [];
    for (const m of s.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) candidates.push(m[1]);
    const i = s.lastIndexOf('{"tasks"'), j = s.lastIndexOf('}');
    if (i >= 0 && j > i) candidates.push(s.slice(i, j + 1));
    for (const c of candidates.reverse()) {
      try {
        const obj = JSON.parse(c.trim());
        const tasks = (Array.isArray(obj) ? obj : obj.tasks || [])
          .filter((t) => t && typeof t.task === 'string' && t.task.trim())
          .map((t) => ({ who: String(t.who || '').toLowerCase().trim(), task: t.task.trim().slice(0, 2000) }))
          .filter((t) => !allowed || allowed.includes(t.who))
          .slice(0, 8);
        if (tasks.length) return tasks;
      } catch {}
    }
    return null;
  }

  // "Make a space shooter game!" -> "make-a-space-shooter-game"
  function slugify(text) {
    return String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'project';
  }

  const api = { parseMentions, renderMarkdown, chatTitle, chatToMarkdown, parsePlan, slugify };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.omni = api;
})(typeof window !== 'undefined' ? window : globalThis);
