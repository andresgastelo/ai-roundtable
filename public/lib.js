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
  function parseMentions(text) {
    const ids = [];
    for (const m of String(text).matchAll(/(^|\s)@([a-z]+)\b/gi)) {
      const id = ALIASES[m[2].toLowerCase()];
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

  const api = { parseMentions, renderMarkdown, chatTitle, chatToMarkdown };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.omni = api;
})(typeof window !== 'undefined' ? window : globalThis);
