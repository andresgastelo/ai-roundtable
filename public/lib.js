// Pure helpers shared by the page (window.omni) and the tests (require). No DOM access here.
(function (root) {
  const ALIASES = {
    claude: 'claude', anthropic: 'claude',
    chatgpt: 'chatgpt', gpt: 'chatgpt', openai: 'chatgpt', codex: 'chatgpt:codex',
    gemini: 'gemini', google: 'gemini',
    antigravity: 'antigravity', agy: 'antigravity',
    muse: 'muse', meta: 'muse',
    ollama: 'ollama', local: 'ollama',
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
    let list = null, code = null, para = [], fence = '', num = 0; // num: the last number of the numbered list, so it goes on after a sub-list or a blank line
    const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join('<br>')) + '</p>'); para = []; } };
    const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      if (code !== null) {
        if (/^\s*```\s*$/.test(line)) { out.push('<pre><code>' + code.join('\n') + '</code></pre>'); code = null; }
        else code.push(fence && line.startsWith(fence) ? line.slice(fence.length) : line);
        continue;
      }
      if (/^\s*```/.test(line)) { flushPara(); closeList(); code = []; fence = line.match(/^\s*/)[0]; continue; }
      // A table: a row with |, then a line of dashes.
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|')));
      if (line.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[li + 1] || '') && (lines[li + 1] || '').includes('|')) {
        flushPara(); closeList();
        out.push('<table class="outtable"><thead><tr>' + cells(line).map((c) => `<th>${c}</th>`).join('') + '</tr></thead><tbody>');
        for (li += 2; li < lines.length && lines[li].includes('|') && lines[li].trim(); li++) out.push('<tr>' + cells(lines[li]).map((c) => `<td>${c}</td>`).join('') + '</tr>');
        li--; out.push('</tbody></table>'); continue;
      }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      const ul = line.match(/^\s*[-*•]\s+(.*)$/);
      const ol = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
      if (h) { flushPara(); closeList(); out.push(`<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`); }
      else if (ul || ol) {
        flushPara();
        const kind = ul ? 'ul' : 'ol';
        if (ol) num = Number(ol[1]);
        if (list !== kind) { closeList(); out.push(ol && num !== 1 ? `<ol start="${num}">` : `<${kind}>`); list = kind; }
        out.push('<li>' + inline(ul ? ul[1] : ol[2]) + '</li>');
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
      else if (round.kind === 'consolidate') lines.push('---', '', '_Sum-up by the last AI_', '');
      else if (/review/.test(round.kind || '')) lines.push('---', '', '_Review_', '');
      else if (round.team) lines.push('---', '', `_${round.team.label || 'Team project'}_`, '');
      else if (round.kind === 'brief') lines.push('---', '', '_Implementation brief_', '');
      else lines.push('---', '', '**You:**', '', splitPrompt(round.user).typed, '');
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

  // Show a team plan's {"tasks":[...]} JSON as a readable checklist (the AIs still get the original text).
  function planForDisplay(text, labelOf = (x) => x) {
    const s = String(text);
    const swap = (block) => {
      try {
        const obj = JSON.parse(block.trim());
        const tasks = Array.isArray(obj?.tasks) ? obj.tasks : null;
        if (!tasks || !tasks.length) return null;
        return '**Task list**\n' + tasks.map((t, i) => `${i + 1}. **${labelOf(String(t.who || '?'))}**: ${String(t.task || '').trim()}`).join('\n');
      } catch { return null; }
    };
    let out = s.replace(/```(?:json)?\s*(\{\s*"tasks"[\s\S]*?)```/g, (m, b) => swap(b) ?? m);
    if (out === s) { const i = s.lastIndexOf('{"tasks"'), j = s.lastIndexOf('}'); if (i >= 0 && j > i) { const r = swap(s.slice(i, j + 1)); if (r) out = s.slice(0, i) + r + s.slice(j + 1); } }
    return out;
  }

  // "Make a space shooter game!" -> "make-a-space-shooter-game"
  function slugify(text) {
    return String(text).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'project';
  }

  // ---------- attached files: which AI can read which kind of file ----------
  // text: plain text, code, CSV, and Word/Excel/PowerPoint (omniAI reads their text out itself) -> every AI.
  function fileKind(name, type) {
    const n = String(name || '').toLowerCase(), t = String(type || '').toLowerCase();
    if (/^image\/(png|jpe?g|gif|webp)$/.test(t) || /\.(png|jpe?g|gif|webp)$/.test(n)) return 'image';
    if (t === 'application/pdf' || n.endsWith('.pdf')) return 'pdf';
    if (/\.(docx|docm|xlsx|xlsm|pptx|odt|ods|odp)$/.test(n)) return 'office';
    if (/^audio\//.test(t) || /\.(mp3|wav|m4a|ogg|flac|aac)$/.test(n)) return 'audio';
    if (/^video\//.test(t) || /\.(mp4|mov|webm|mkv|avi)$/.test(n)) return 'video';
    if (/^text\/|json|xml|javascript|yaml|csv/.test(t) || /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|ya?ml|toml|ini|cfg|conf|log|html?|css|s[ac]ss|js|mjs|cjs|jsx|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|bash|ps1|bat|sql|lua|gd|glsl|hlsl|shader|vue|svelte|r|m|tex|srt)$/.test(n)) return 'text';
    return 'other';
  }
  // What each AI's app can open (account mode). API keys: pictures only, besides text.
  // Claude Code's Read opens pictures and PDFs; Gemini CLI's read_file opens pictures, PDFs, audio and video;
  // Codex takes pictures with -i; Muse with --image; Ollama takes pictures (with a vision model such as gemma3).
  const READS = {
    claude: ['image', 'pdf'], chatgpt: ['image'], gemini: ['image', 'pdf', 'audio', 'video'],
    antigravity: ['image', 'pdf', 'audio', 'video'], muse: ['image'], ollama: ['image'],
  };
  function canRead(base, mode, kind) {
    if (kind === 'text' || kind === 'office') return true;
    if (mode === 'api') return kind === 'image' && base !== 'antigravity' && base !== 'ollama';
    return (READS[base] || []).includes(kind);
  }
  const KIND_NAMES = { image: 'picture', pdf: 'PDF', audio: 'audio file', video: 'video', other: 'file', text: 'text file', office: 'document' };

  // A discussion reply that adds nothing ("PASS", "Nothing new to add."): when every AI passes, the discussion ends early.
  function isPass(text) {
    const t = String(text || '').replace(/[*_`>#]/g, '').trim();
    if (!t) return false;
    if (/^\(?pass\)?[.!]?$/i.test(t)) return true;
    if (/\b(but|however|except|correction|wrong|mistake)\b/i.test(t)) return false;
    return t.length <= 200 && /\b(nothing (new |more |else |further )?to add|no(thing)? (new|further|additional) (points?|input|comments?)|i have nothing (new|more|further))\b/i.test(t);
  }

  // The one wording for an AI's state, used by Connect AIs, the start-up window and diagnostics (so they never disagree).
  // a = one entry of /api/setup's ais. Returns { text, cls } (cls: 'ok' | 'warn' | '').
  function aiStatus(id, a) {
    if (!a) return { text: 'Not installed', cls: '' };
    if (a.retired && a.viaAntigravity) return { text: '✓ Runs through Antigravity', cls: 'ok' };
    if (a.retired) return { text: 'Moved to Antigravity', cls: 'warn' };
    if (!a.installed && !a.hasKey) return { text: 'Not installed', cls: '' };
    if (a.signedIn === true || (a.hasKey && !a.installed)) return { text: '✓ Connected', cls: 'ok' };
    if (a.signedIn === false) return { text: id === 'ollama' ? 'Needs a model' : 'Needs sign-in', cls: 'warn' };
    return { text: 'Installed (sign-in not checked yet)', cls: 'warn' };
  }

  // ✍ Project prompt: text the person saved once and omniAI puts before each message they type.
  // The AIs see it in the message itself; the chat shows the typed text with the prompt folded away.
  const PP_OPEN = '[Project prompt]\n', PP_CLOSE = '\n[/Project prompt]\n\n';
  function withPrompt(prompt, typed) {
    prompt = String(prompt || '').trim();
    return prompt ? `${PP_OPEN}${prompt}${PP_CLOSE}${typed}` : String(typed);
  }
  function splitPrompt(text) {
    const s = String(text || '');
    const end = s.indexOf(PP_CLOSE);
    if (!s.startsWith(PP_OPEN) || end < 0) return { prompt: '', typed: s };
    return { prompt: s.slice(PP_OPEN.length, end), typed: s.slice(end + PP_CLOSE.length) };
  }

  const api = { withPrompt, splitPrompt, aiStatus, isPass, parseMentions, renderMarkdown, chatTitle, chatToMarkdown, parsePlan, planForDisplay, slugify, fileKind, canRead, KIND_NAMES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.omni = api;
})(typeof window !== 'undefined' ? window : globalThis);
