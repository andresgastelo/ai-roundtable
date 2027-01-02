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
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    // "@Free AI", "@free-ai" and "@freeai" all mean the AI called "free-ai". The longest name wins. A space counts only when the
    // first word is not an AI by itself: "@gemini work on it" is for Gemini, not for the account "Gemini (Work)".
    const long = Object.keys(extra).filter((k) => k.includes('-') || /[^a-z0-9]/.test(k)).sort((a, b) => b.length - a.length)
      .map((k) => { const first = k.split('-')[0], gap = has(ALIASES, first) || has(extra, first) ? '[-_]?' : '[-_ ]?'; return [new RegExp(`^${k.split('-').map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).join(gap)}${/\p{Script=Han}$/u.test(k) ? '' : '(?![\\p{L}\\p{N}_-])'}`, 'iu'), extra[k]]; });
    for (const m of String(text).matchAll(/(^|\s)@(?=([\p{L}\p{N}][^\n]{0,80}))/gu)) {
      const word = (m[2].match(/^[a-z0-9][\w-]*/i) || [''])[0].toLowerCase().replace(/[-_]+$/, '');
      const id = long.find(([re]) => re.test(m[2]))?.[1] || (has(extra, word) ? extra[word] : has(ALIASES, word) ? ALIASES[word] : undefined);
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
      if (/^\s*```/.test(line)) {
        flushPara(); closeList(); fence = line.match(/^\s*/)[0];
        // Text on the same line as the ``` is part of the code, unless it is only the language ("```js", "```js title=x").
        const rest = line.trim().slice(3), one = rest.match(/^(.*\S.*?)```$/);
        if (one) { out.push('<pre><code>' + one[1].trim() + '</code></pre>'); continue; }
        const lang = rest.match(/^`*[\w+#.-]*(?=\s|$)/); code = !rest.trim() || (lang && !/^\s*(?:[{[(]|&lt;)/.test(rest.slice(lang[0].length))) ? [] : [lang ? rest.slice(lang[0].length).trim() : rest]; continue;
      }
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

  // "Make me a 3D model of a llama for 3D printing, 12 cm tall" -> what to make. null = an ordinary message.
  // Only a request that starts with making one; questions ("how do I make…?") and apps about 3D go to the AIs.
  // 🖥 "go on LinkedIn and look for jobs", "take control of my computer and…", "book a table on the website": work in a browser.
  function doIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 3000 || /(^|\s)@[a-z]/i.test(t) || /^(?:how|what|why|when|who|which|is|are|does|do i|can i|should|c[oó]mo|qu[eé]|por qu[eé])\b/i.test(t)) return null;
    const control = /\b(?:take|get|have|use) (?:over |full )?(?:control (?:of|over) )?(?:my|the) (?:computer|pc|laptop|browser|screen|mouse)\b|\bcontrol my (?:computer|pc|laptop|browser|screen)\b|\b(?:toma(?:r)? el )?control(?:a|ar)? (?:de )?mi (?:computadora|ordenador|pc|navegador|laptop)\b/i.test(t);
    const jobs = /\b(?:apply (?:for|to) (?:(?:\w+|the|some|these|those|\d+) ){0,4}(?:jobs?|positions?|roles?|internships?)|(?:look|search|hunt) for (?:(?:\w+) ){0,4}(?:jobs?|internships?)|find me (?:(?:\w+) ){0,4}(?:jobs?|internships?)|b[uú]sca(?:me)? (?:(?:\w+) ){0,3}(?:trabajos?|empleos?)|postula(?:me)? a )/i.test(t);
    const go = /^(?:(?:please|now|ok|hey),? )*(?:(?:can|could|would) you )?(?:please )?(?:go (?:on|to|onto|into)|open|log ?in ?to|visit|navigate to|entra (?:a|en)|ve a|abre)\b.{0,60}?\b(?:linkedin|indeed|glassdoor|facebook|instagram|twitter|amazon|ebay|craigslist|gmail|outlook|youtube|airbnb|booking|(?:https?:\/\/\S+)|(?:[\w-]+\.(?:com|org|net|io|co|pe|es|gov|edu|app|dev))|web ?site|website)\b.*?(?:\band\b|,|\by\b|\bto\b.+\bto\b)/i.test(t);
    // 中文: 控制我的电脑… / 打开领英找工作 / 帮我投简历
    const zh = !/^(?:怎么|如何|什么|为什么|谁|哪)|吗[？?]?$/.test(t) && (/(?:控制|操作|接管|使用)(?:一下)?我的(?:电脑|浏览器|屏幕|鼠标)/.test(t) || /^(?:请|麻烦|你|帮我|给我|去|现在|[，, ])*(?:找|搜索?|申请|投)(?:一?[些个份])?.{0,16}(?:工作|职位|岗位|简历|招聘)(?!流程|经验|计划)/.test(t)
      || /^(?:请|麻烦|你|帮我|现在|[，, ])*(?:打开|去|登录|访问|进入|上).{0,30}?(?:linkedin|领英|boss ?直聘|智联|前程无忧|淘宝|京东|微博|知乎|网站|网页|https?:\/\/\S+|[\w-]+\.(?:com|cn|net|org|io)).*(?:然后|并|[，,]|帮我|找|搜|看|查|填|订|买)/i.test(t));
    return control || jobs || go || zh ? { kind: 'do', rules: /linkedin|领英/i.test(t) } : null;
  }
  // 🍴 "get the open-source project excalidraw and add a dark mode", "add sounds to https://github.com/owner/game": someone else's code, changed here.
  const LINK = /(?:https?:\/\/)?(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#][^\s，,]*)?(?=$|[\s，,。.;；)!?！？]|的|并|[\u4e00-\u9fff])/i;
  const CHANGE = '(?:add|change|modify|make|put|remove|delete|replace|fix|translate|turn|give|improve|rename|redesign|update|convert|customi[sz]e|agr[eé]ga(?:le|r|rle)?|a[ñn][aá]de(?:le)?|a[ñn]adir(?:le)?|p[oó]n(?:le)?|poner(?:le)?|c[aá]mbia(?:le|r|rle)?|modif[ií]ca(?:lo|la|r|rlo)?|haz(?:lo|la)?|qu[ií]ta(?:le|r)?|elimina(?:r)?|trad[uú]ce(?:lo|la)?|traducir(?:lo)?|arregla(?:lo|r)?|mejora(?:lo|r)?|incluye)';
  const CHANGE_ZH = '(?:添加|增加|加上|加入|加个|加一|加|改成|改为|改|修改|删除|去掉|移除|翻译|修复|优化|替换|换成|支持|做成|变成)';
  function openIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 3000 || /(^|\s)@[a-z]/i.test(t) || /^(?:how|what|why|when|who|which|is|are|does|do i|can i|should|explain|c[oó]mo|qu[eé]|por qu[eé]|cu[aá]l|怎么|如何|什么|为什么|谁|哪)/i.test(t) || /吗[？?]?$/.test(t)) return null;
    const polite = /^(?:(?:hey|hi|ok|okay|now|please|omni ?ai|hola|oye|ahora|por favor|请|麻烦|你|帮我|给我|现在|我想要?|我要)[,，! ]*|(?:can|could|would|will) you (?:please )?|i (?:want|need)(?: you)? to |¿? ?(?:me )?(?:puedes|podr[ií]as) |quiero (?:que )?)*/i;
    const s = t.replace(polite, ''), link = s.match(LINK);
    // "continue development of anyps5": a project of yours or an open-source one, worked on in steps.
    const on = s.match(/^(?:let(?:'|’)?s )?(?:continue|keep|resume|carry on|go on|push (?:on|through))(?: with)?(?: the)? (?:development|developing|work|working|building|coding|programming)(?: (?:of|on|for|with))? (.+)$/i)
      || s.match(/^(?:contin[uú]a(?:r)?|sigue|seguir|retoma(?:r)?)(?: con)?(?: el)? (?:desarrollo|desarrollando|trabajo|trabajando|programando)(?: (?:de|del|en|con))? (.+)$/i) || s.match(/^(?:继续|接着)(?:开发|做|编写|完善|研发)\s*(.+)$/);
    if (on) {
      const parts = on[1].match(new RegExp(`^(.*?)(?:\\s*[,，.;:：]\\s*(?:(?:and|then|y|luego)\\s+)?|\\s+(?:and|then|y)\\s+|然后|并)((?:${CHANGE}\\b|${CHANGE_ZH}|把|focus|start|first|until|hasta|empieza|先).*)$`, 'i')), l = on[1].match(LINK);
      const name = l ? `${l[1]}/${l[2]}` : (parts ? parts[1] : on[1]).replace(/^(?:the|my|our|el|la|mi|nuestro|我的)\s*/i, '').replace(/\s+(?:project|repo|proyecto)$|项目$/i, '').replace(/["“”.。!！]/g, '').trim();
      if (!name || name.split(' ').length > 5 || /^(?:it|this|that|these|them|app|game|code|project|website|esto|eso|ello|app|juego|proyecto|它|这个|项目)(?:\s+(?:app|game|project|code))?$/i.test(name)) return null;
      return { kind: 'open', what: name, change: parts ? parts[2].trim() : '', go: true };
    }
    const grab = s.match(/^(?:go )?(?:and )?(?:grab|get|take|download|clone|fork|import|fetch|use|find|open|pull|start (?:from|with)|agarra|toma|descarga(?:r)?|baja(?:r)?|clona(?:r)?|consigue|trae(?:r)?|usa(?:r)?|busca(?:r)?|abre|obt[eé]n)(?: me)?\b\s*(.*)$/i) || s.match(/^(?:[从在] ?github ?(?:上|里)?(?:面)?)?(?:拿|获取|下载|克隆|抓取|导入|使用|用|找到?|打开|取)(?:一下|一个|个)?\s*(.*)$/i);
    const about = /\bopen[- ]?source\b|\b(?:from|on|in|off) github\b|\bgithub (?:repo(?:sitory)?|project)\b|c[oó]digo abierto|\b(?:de|en) github\b|开源|[从在] ?github/i.test(s);
    const change = new RegExp(`^${CHANGE}\\b|^${CHANGE_ZH}|^把`, 'i');
    if (link) {
      const repo = `${link[1]}/${link[2].replace(/\.$/, '')}`, before = s.slice(0, link.index), after = s.slice(link.index + link[0].length);
      if (!grab && !change.test(s) && !/^(?:给|为|在|从|基于|to|in|with|a|en|con)\b|^(?:给|为|在|从|基于)/i.test(before) && before.trim()) return null;
      if (/^(?:go|open|abre)\b/i.test(s) && !new RegExp(`${CHANGE}\\b`, 'i').test(after)) return null; // "open <link>" is for the browser
      const rest = after.replace(/^[\s,，.。;；:]+/, '').replace(/^(?:(?:and|then|y|luego|e|to)\b|然后|并且?|项目|的?代码|里|中|上)[\s,，]*/i, '').replace(/^then\s+/i, '');
      const lead = grab ? '' : before.replace(/\s*(?:to|in|on|of|for|from|a|al|en|de|para|给|在|里)?\s*$/i, '').replace(/^(?:给|为|在|从|基于|把)\s*/, '');
      return { kind: 'open', what: repo, change: [lead, rest].filter(Boolean).join(' ').trim() };
    }
    if (!about || !grab) return null;
    const cut = grab[1].match(new RegExp(`^(.*?)(?:\\s*[,，.;；]\\s*(?:(?:and|then|y|luego)\\s+)*(?:然后|并且?|再)?|\\s+(?:(?:and|then|y|luego|e)\\s+)+|\\s*(?:然后|并且?|再)\\s*)((?:${CHANGE}\\b|${CHANGE_ZH}|把).*)$`, 'i'));
    const what = (cut ? cut[1] : grab[1]).replace(/\b(?:the|an?|some|one|el|la|los|un|una)\b(?= )/i, '').replace(/\b(?:free |good )?(?:open[- ]?source|c[oó]digo abierto)\b|\b(?:from|on|off|in|de|en) github\b|\bgithub\b|开源的?|[从在]? ?github ?(?:上的?)?/gi, ' ')
      .replace(/^\s*(?:(?:projects?|repo(?:sitory)?|code|proyectos?|repositorio)\b|项目|代码)\s*(?:called|named|llamado|叫)?\s*/i, '').replace(/\s+(?:projects?|repo(?:sitory)?|proyecto)\s*$|(?:的)?(?:项目|代码)\s*$/i, '').replace(/^(?:\s*(?:de|called|named|llamado|for|that|叫))\s+/i, '').replace(/\s+(?:de|from)\s*$/i, '').replace(/["“”'.。]/g, '').replace(/\s+/g, ' ').trim();
    return what ? { kind: 'open', what, change: cut ? cut[2].trim() : '' } : null;
  }
  // 📱 "make an android app that counts my glasses of water": a team project that ends in an APK.
  const ANDROID = /\bandroid\b|\bapks?\b|安卓/i;
  function androidIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 4000 || /(^|\s)@[a-z]/i.test(t) || !ANDROID.test(t) && !/\b(?:app|game) for my (?:phone|mobile)\b|\b(?:aplicaci[oó]n|app|juego) para (?:mi )?(?:celular|m[oó]vil|tel[eé]fono)\b|手机(?:应用|app|软件|游戏|程序)/i.test(t)) return false;
    return /^(?:(?:hey|hi|ok|okay|now|please|omni ?ai)[,!]? )*(?:(?:can|could|would|will) you (?:please )?|(?:i|we)(?: want| need|(?: would|'d|’d) like)(?: you)? to |let(?:'|’)?s )?(?:please )?(?:make|create|build|develop|code|program|design|generate|write|(?:i|we) (?:want|need))(?: me| us)?(?! (?:an? |the )?(?:review|article|list|essay|guide|post|plan|picture|logo|image|video|story)\b)(?: (?:an?|the|my|our|some|one|new|simple|small|little|fun|cool|free|full|good|nice|offline|native|mobile|android|[a-z]+ing|[a-z-]{2,20})){0,6} (?:app|apk|game|application)s?\b/i.test(t)
      || /^(?:(?:hola|oye|ok|ahora|por favor)[,!]? )*(?:¿? ?(?:me )?(?:puedes|podr[ií]as|quiero que|necesito que) (?:me )?)?(?:haz(?:me)?|hacer(?:me)?|hagas|crea(?:me|r|rme)?|cr[eé]ame|crees|desarrolla(?:r)?|programa(?:r)?|dise[ñn]a(?:r)?|quiero|necesito)(?: [a-záéíóúñ]+){0,4} (?:app|apk|aplicaci[oó]n|juego)\b/i.test(t)
      || /^(?:请|麻烦|你|能不能|可以|帮我|给我|我想要?|我要|我需要|现在|[，, ])*(?:做|制作|开发|创建|写|生成|设计|编写)[^。？?]{0,40}(?:应用|app|apk|软件|游戏|程序)/i.test(t) && !/吗[?？]?$/.test(t);
  }
  // "build me an NES emulator", "make a snake game": a whole program, so the team window opens (Cancel or "Just answer" stay possible).
  function buildIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 4000 || /(^|\s)@[a-z]/i.test(t) || /吗[?？]?$/.test(t)) return false;
    const more = '(?:app|application|game|emulator|website|web ?site|web ?app|program|software|simulator|compiler|interpreter|decompiler|disassembler|debugger|operating system|game engine|programming language|browser extension|discord bot)';
    return new RegExp(`^(?:(?:hey|hi|ok|okay|now|please|omni ?ai)[,!]? )*(?:(?:can|could|would|will) you (?:please )?|(?:i|we)(?: want| need|(?: would|'d|’d) like)(?: you)? to |let(?:'|’)?s )?(?:please )?(?:make|create|build|develop|code|program|write)(?: me| us)? (?:an?|our|my own|one|some)(?: (?!(?:review|article|list|essay|guide|post|plan|picture|logo|image|video|story|name|idea|for|about|of|to)\\b)[\\w.'+#-]{1,20}){0,5} ${more}\\b(?! (?:idea|name|review|plan|concept|description|design doc|pitch))`, 'i').test(t)
      || /^(?:(?:hola|oye|ok|ahora|por favor)[,!]? )*(?:¿? ?(?:me )?(?:puedes|podr[ií]as|quiero que|necesito que) (?:me )?)?(?:haz(?:me)?|hacer(?:me)?|hagas|crea(?:me|r|rme)?|cr[eé]ame|crees|desarrolla(?:r)?|programa(?:r)?|construye(?:me)?) (?:una?|mi|nuestr[oa])(?: (?!idea|nombre|plan|lista|historia|imagen|logo|video)[a-záéíóúñ]+){0,2} ?(?:app|aplicaci[oó]n|juego|emulador|sitio web|p[aá]gina web|programa|simulador|compilador|int[eé]rprete|sistema operativo|motor de juegos)\b/i.test(t)
      || /^(?:请|麻烦|你|能不能|可以|帮我|给我|我想要?|我要|我需要|现在|[，, ])*(?:做|制作|开发|创建|编写|写|搭建)(?:一?[个款套])[^。？?]{0,30}(?:应用|软件|游戏|程序|网站|模拟器|编译器|解释器|反编译器|操作系统|游戏引擎)(?!的?(?:点子|名字|计划|评测|介绍|方案))/.test(t);
  }
  // "reverse engineer this file": taking something apart needs tools, so it runs with Agents › Also run code.
  const reverseIntent = (t) => !/^(?:what|how|why|is|are|can i|qu[eé]|c[oó]mo|什么|怎么|如何)\b/i.test(String(t).trim()) && /\b(?:reverse[- ]?engineer(?:ing)?|decompil\w*|disassembl\w*|(?:hacer |haz |haga )?ingenier[ií]a inversa|descompil\w*|desensambl\w*)\b|逆向|反编译|反汇编/i.test(t);
  // In a task: "keep going", "continue for 10 steps", "don't stop". A plain "continue" stays a normal message.
  function goOnIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim(); if (!t || t.length > 600 || /[?？]$/.test(t)) return null;
    const m = t.match(/^(?:(?:ok|okay|now|please|great|good|ahora|bien|por favor|好|请)[,，!]? ?)*(?:keep (?:going|working|developing|building|improving|pushing)|(?:continue|carry on|go on)(?: (?:working|developing|building|the (?:work|development)|development))?(?= for \d| until|$)|push (?:on|through)|don(?:'|’)?t stop|sigue (?:trabajando|desarrollando|adelante|as[ií])|contin[uú]a(?: (?:trabajando|desarrollando|el (?:trabajo|desarrollo)))?(?= (?:durante|por|hasta) |$)|no pares|(?:继续|接着)(?:开发|做|干|努力|工作|改进)|别停|不要停)(.*)$/i);
    if (!m || /^(?:continue|go on|contin[uú]a)[.!]?$/i.test(t)) return null;
    const n = m[1].match(/(\d{1,3}) ?(?:steps?|rounds?|times?|pasos?|rondas?|veces|步|轮|次)/i), goal = m[1].replace(n ? n[0] : '', '').replace(/^(?:\s|[,，.:：;。!！]|(?:for|on|with|and|durante|por|en|con|y)\b)+/i, '').trim();
    return { steps: Math.min(Math.max(n ? Number(n[1]) : /until|hasta|stop|pares|停/i.test(t) ? 50 : 5, 1), 50), goal: /^(?:until (?:i (?:say|press|tell)|you(?:'|’)?re done|it(?:'|’)?s (?:done|finished))|hasta que|直到)/i.test(goal) ? '' : goal };
  }
  const androidName = (t) => slugify(String(t).replace(/^.*?\b(?:app|apk|application|game|aplicaci[oó]n|juego)\b(?: (?:for|para|de) (?:android|my phone|mi celular))?(?: (?:that|which|to|for|called|named|where|with|que|para|llamad[oa]|donde|con|de))?\s*/i, '').split(/[.,;:\n]/)[0]).split('-').slice(0, 4).join('-').replace(/^project$/, 'my-android-app');
  const heightOf = (t) => { const m = t.match(/(\d+(?:[.,]\d+)?) ?(mm|mil[ií]metros?|毫米|cm|cent[ií]metros?|厘米|公分|pulgadas?|英寸)/i); return m ? Math.round(parseFloat(m[1].replace(',', '.')) * (/^(?:mm|mil|毫)/i.test(m[2]) ? 1 : /^(?:cm|cent|厘|公)/i.test(m[2]) ? 10 : 25.4)) : 0; };
  const made = (t, kind, prompt, w) => {
    const p = prompt.replace(/\s+/g, ' ').replace(/^[\s,.:;，。：；-]+|[\s,，;；]+$/g, '').trim(), tall = /\b(?:tiktok|reels?|shorts|vertical|retrato|9:16)\b|竖|抖音|小红书/i.test(t);
    if (kind === 'video') { const s = t.match(/(\d+) ?(?:s\b|seg|秒)/i); return { kind, prompt: p, seconds: s ? Number(s[1]) : 0, tall }; }
    if (kind === 'picture') return { kind, prompt: w && p ? `${w} ${p}` : p, tall: tall || /p[oó]ster|afiche|海报/i.test(t), wide: /horizontal|panor[aá]mic|16:9|banner|横/i.test(t) };
    const use = /impr(?:im|es)|\bstl\b|打印/i.test(t) ? 'print' : /\b(?:auto ?cad|cad|fusion|solidworks|sketchup)\b/i.test(t) ? 'cad' : 'game';
    return { kind: '3d', prompt: p, use, heightMm: use === 'print' ? heightOf(t) : 0 };
  };
  // "Genera un video de una llama surfeando", "hazme un logo para…", "crea un modelo 3D de…"
  function makeIntentEs(t) {
    const m = t.match(/^(?:(?:hola|oye|ok|bueno|ahora|por favor)[,!]? )*(?:¿? ?(?:me )?(?:puedes|podr[ií]as|quiero que|necesito que) (?:me )?)?(?:haz(?:me)?|hacer(?:me)?|hagas|crea(?:me|r|rme)?|cr[eé]ame|crees|genera(?:me|r|rme)?|gen[eé]rame|generes|dibuja(?:me|r)?|dib[uú]jame|dibujes|dise[ñn]a(?:me|r)?|dis[eé][ñn]ame|modela(?:me|r)?|pinta(?:me|r)?|quiero|necesito|dame) (.*)$/i);
    if (!m) return null;
    const rest = m[1];
    const n = rest.match(/^((?:(?:un|una|unos|unas|el|la|mi|este|esta|otro|otra|nuevo|nueva|peque[ñn]o|corto|bonito|bonita) )*)(?:(v[ií]deos?|clips?)|(im[aá]gen(?:es)?|fotos?|dibujos?|ilustraci[oó]n(?:es)?|logos?|logotipos?|p[oó]sters?|afiches?|stickers?|fondo de pantalla|retratos?)|((?:modelos?|figuras?|objetos?|piezas?|personajes?|llaveros?)(?: en)? 3 ?d|(?:modelo|figura|pieza)(?= para (?:imprimir|impresi[oó]n) ?(?:en )?3 ?d)|stl))(?=$|[\s,.:!?])(.*)$/i);
    if (!n) return null;
    const after = n[5].replace(/[¿?!.]+$/, ''), same = /\b(?:el|la|mi|este|esta)\b/i.test(n[1]);
    if (same ? !/^ (?:de|del) /i.test(after) : !/^(?:$|[,.:]| (?:de|del|sobre|donde|con|que|en|para|como|mostrando|a|3d|corto|corta|vertical|horizontal|realista|animado)(?:\s|$|,))/i.test(after)) return null;
    const p = after.replace(/\b(?:para|con|en) (?:imprimir(?: en 3 ?d)?|impresi[oó]n(?: en)? 3 ?d|meshy|blender|unreal|comfy ?ui)\b/gi, '').replace(/^ (?:de|del|sobre|donde|que muestre|mostrando) /i, '');
    return n[2] ? made(t, 'video', p) : n[3] ? made(t, 'picture', p, /^(?:im[aá]|foto|dibujo)/i.test(n[3]) ? '' : n[3]) : made(t, '3d', p);
  }
  // "生成一个羊驼冲浪的视频", "画一只羊驼", "帮我做一个可以3D打印的羊驼模型"
  function makeIntentZh(t) {
    const m = t.match(/^(?:请|麻烦|你好|你|能不能|能|可以|帮我|帮忙|给我|我想要?|我要|我需要|现在|[，,！! ])*((?:给|为|替)[^，,。]{1,24}?)?(制作|生成|创建|创作|设计|绘制|做|画|弄|来)(?:一下|出)?(?:一?([个段张幅条部只匹座件位套])|一些|几[张个段])?\s*(.*)$/);
    if (!m) return null;
    const whom = m[1] || '', verb = m[2], rest = m[4].replace(/[。.!！?？]+$|吗[?？]?$/g, '');
    const find = (noun) => { const r = rest.match(new RegExp(`^(.*?)(?:的|\\s)?(?:${noun})(?:$|[，,：:；;。\\s]\\s*(.*)$)`, 'i')); return r && !/(?:网站|网页|应用|程序|游戏|软件|app|播放器|编辑器|计划|列表|教程|脚本|文章)/i.test(r[1]) ? [r[1], r[2]].filter(Boolean).join('，') : null; };
    let p = find('(?:可以?)?(?:用于?)?(?:3 ?[dD]|三维|立体)(?:打印)?(?:的)?(?:模型|手办|物体|角色|摆件|雕像)'); if (p == null && /3 ?[dD] ?打印/.test(rest)) { p = find('模型|手办|摆件|雕像|钥匙扣'); if (p != null) p = p.replace(/(?:可以?|能|用来|用于)?\s*3 ?[dD] ?打印的?/, ''); }
    if (p != null) return made(t, '3d', p);
    if ((p = find('视频|短片|短视频|动画片段')) != null) return made(t, 'video', p);
    if ((p = find('图片|图像|照片|图|插画|插图|画')) != null && !/(?:流程|架构|结构|思维导|甘特|示意|数据|统计|饼|柱状|折线)$/.test(p)) return made(t, 'picture', p);
    const w = rest.match(/(海报|壁纸|贴纸|标志|徽标|logo|头像)$/i); if (w) return made(t, 'picture', whom + rest);
    if (verb === '画' && rest && !/(?:流程图|架构图|结构图|图表|导图|表格|表|甘特图|示意图|重点|界面|原型)$/.test(rest)) return made(t, 'picture', rest);
    return null;
  }
  function makeIntent(text) {
    const t = String(text).replace(/\s+/g, ' ').trim();
    if (!t || t.length > 900 || /(^|\s)@[a-z]/i.test(t)) return null;
    const m = t.match(/^(?:(?:hey|hi|ok|okay|now|please|omni ?ai)[,!]? )*(?:(?:can|could|would|will) you (?:please )?|(?:i|we)(?: want| need|(?: would|'d|’d) like)(?: you)? to |let(?:'|’)?s )?(?:please )?(?:make|create|generate|build|design|model|sculpt|draw|paint|(?:i|we) (?:want|need)|give me)\b(.*)$/i);
    if (!m) return makeIntentEs(t) || makeIntentZh(t);
    const rest = m[1].trim();
    // "make the logo bigger", "make the video louder": a change to something that is already there, so that is for the AIs.
    const fresh = (m) => { const after = rest.slice(m[0].length).trim(); return /^(?:(?:me|us) )?(?:the|my|our|your|this|that|these|those)\b/i.test(rest) ? /^of\b/i.test(after) : /^(?:$|[^a-z]|(?:of|for|about|showing|where|that|which|with|using|in|on|from|as|like|called|named|saying|and|at)\b)/i.test(after); };
    // 🎬 "generate a video of a llama surfing"
    const v = rest.match(/^(?:(?:me|us) )?(?:(?:an?|the|some|one|my|another|new) )*((?:[\w'’-]+ ){0,5}?)(videos?(?: clips?)?|movie clip|film clip|short film|animated clip)\b(?! ?(?:game|games|player|app|application|web|site|page|editor|editing|script|call|chat|conference|platform|library|tutorial|plan|list|title|description|downloader|converter|generator|tool|idea|ideas|store|intro text))/i);
    if (v && fresh(v) && !/\b(?:of|for|about|list|plan|web ?site|site|app|application|page|script|guide|game|store|outline|storyboard)\b/i.test(v[1])) {
      const s = t.match(/\b(\d+) ?-?(?:s|sec|secs|seconds?)\b/i);
      const p = `${v[1]}${rest.slice(v[0].length)}`.replace(/\b(?:with|using|in) (?:comfy ?ui|wan(?: ?2\.2)?)\b/gi, '').replace(/\s+/g, ' ').replace(/^[ ,.:-]+|[ ,]+$/g, '').replace(/^(?:of|about|showing|where|that shows|with) /i, '').trim();
      return { kind: 'video', prompt: /^[.!?]*$/.test(p) ? '' : p, seconds: s ? Number(s[1]) : 0, tall: /\b(?:tiktok|reels?|shorts|vertical|portrait|9:16)\b/i.test(t) };
    }
    // 🖼 "draw me a logo of…", "create a picture of…"
    const g = rest.match(/^(?:(?:me|us) )?(?:(?:an?|the|some|one|my|another|new) )*((?:[\w'’-]+ ){0,5}?)(pictures?|images?|photos?|drawings?|illustrations?|paintings?|logos?|posters?|wallpapers?|stickers?|sprites?|textures?)\b(?! ?(?:viewer|app|application|web|site|page|gallery|editor|editing|script|uploader|upload|generator|library|plan|list|tool|folder|book|album|frame|carousel|slider|game|recognition|classifier|converter|description|prompt))/i);
    if (g && fresh(g) && !/\b(?:of|for|about|list|plan|web ?site|site|app|application|page|script|guide|game with|store|with|from)\b/i.test(g[1]) && !/\bmeshy\b/i.test(t)) {
      const keep = /^(?:picture|image|photo)/i.test(g[2]) ? '' : g[2] + ' ';
      const p = `${g[1]}${keep}${rest.slice(g[0].length).trim()}`.replace(/\s+/g, ' ').replace(/^[ ,.:-]+|[ ,]+$/g, '').replace(/^(?:of|showing|where|that shows|with) /i, '').trim();
      return { kind: 'picture', prompt: /^[.!?]*$/.test(p) ? '' : p, tall: /\b(?:tiktok|reels?|story|vertical|portrait|9:16|poster|phone wallpaper)\b/i.test(t), wide: /\b(?:wide|landscape|banner|16:9|thumbnail|desktop wallpaper)\b/i.test(t) };
    }
    const noun = /^(?:(?:me|us) )?(?:(?:an?|the|some|one|my|another|new) )*((?:[\w'’-]+ ){0,5}?)(3-?d[- ](?:printable )?(?:model|asset|object|character|print|figure|figurine|prop|mesh|sculpture)|(?:game|blender|unreal|unity|meshy) (?:asset|model|prop)|asset|stl|glb|fbx|(?:printable|low[- ]poly) (?:model|figure|figurine)|3-?d[- ]printed(?= \w))s?\b(?! ?(?:viewer|app|application|web|site|page|player|editor|script|plan|list|guide|tutorial|generator|library|store|shop|pipeline|manager|game|tool|folder|file format))/i;
    const n = rest.match(noun), meshy = /\b(?:with|using|in|on|from) meshy\b/i.test(t), printed = /\b(?:for|to) (?:my )?3-?d[- ]?print(?:ing|er)?\b/i.test(t);
    if (n && !/printed/i.test(n[2]) && /^(?:(?:me|us) )?(?:the|my|our|your|this|that)\b/i.test(rest) && !fresh(n)) return null;
    const other = /\b(?:of|for|about|list|plan|web ?site|site|app|application|page|script|guide|tutorial|video|game|store|shop|business|budget|logo|comparison)\b/i;
    if (n ? other.test(n[1].replace(/\bgame $/i, '')) : !(meshy || printed) || other.test(rest.replace(/\bfor (?:my )?3-?d[- ]?print(?:ing|er)?\b.*$/i, '').split(/\b(?:of|with)\b/i)[0])) return null;
    const size = t.match(/(\d+(?:[.,]\d+)?) ?(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|in|inch|inches)\b/i);
    const mm = size ? Math.round(parseFloat(size[1].replace(',', '.')) * (/^m/i.test(size[2]) ? 1 : /^c/i.test(size[2]) ? 10 : 25.4)) : 0;
    const use = /\bprint(?:able|ing|er|ed)?\b|\bstl\b/i.test(t) ? 'print' : /\b(?:auto ?cad|cad|fusion(?: 360)?|solidworks|sketchup|revit)\b/i.test(t) ? 'cad' : 'game';
    let p = n ? `${n[1]}${rest.slice(n[0].length)}` : rest.replace(/^(?:(?:me|us) )?(?:(?:an?|the|some|one) )*/i, '');
    p = p.replace(/^(?:from|of|out of) (?:this|the|my|that|the attached) (?:picture|image|photo|drawing)\b/i, '').replace(/\b(?:with|using|in|on|from) meshy\b/gi, '').replace(/\b(?:for|to) (?:my )?(?:3-?d[- ]?print(?:ing|er)?|print(?:ing)?|blender|unreal(?: engine)?|unity|auto ?cad|cad|fusion(?: 360)?|solidworks|sketchup|revit)\b/gi, '')
      .replace(/\s+/g, ' ').replace(/^[ ,.:-]+|[ ,]+$/g, '').replace(/^(?:of|for|that is|which is|showing|like) /i, '').replace(/ ([,.])/g, '$1').trim();
    return { kind: '3d', prompt: /^(?:or something(?: like that)?)?[.!?]*$/i.test(p) ? '' : p, use, heightMm: use === 'print' ? mm : 0 };
  }

  // What each AI answered when it graded something: its score out of 10 and its better prompt.
  function readGrades(replies) {
    const out = [];
    for (const [id, text] of Object.entries(replies || {})) {
      if (!text) continue;
      const s = String(text).replace(/\*\*|__/g, '').match(/^\W*score\s*:?\s*(\d+(?:[.,]\d+)?)\s*(?:\/|out of)\s*10\b/im);
      const score = s ? parseFloat(s[1].replace(',', '.')) : null;
      const b = String(text).replace(/\*\*|__/g, '').match(/^\W*better prompt\s*:?\s*([^\n]*(?:\n(?!\s*\n)[^\n]+)*)/im);
      out.push({ id, score: score !== null && score <= 10 ? score : null, better: b ? b[1].replace(/\s+/g, ' ').replace(/^["“`\s]+|["”`\s]+$/g, '').slice(0, 800) : '' });
    }
    const scored = out.filter((g) => g.score !== null);
    return { list: out, average: scored.length ? Math.round(scored.reduce((a, g) => a + g.score, 0) / scored.length * 10) / 10 : null };
  }

// What is read aloud: the words, without code, tables' lines, addresses and marks.
function spoken(text) {
  return String(text || '').replace(/```[\s\S]*?(?:```|$)/g, ' (code) ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' (link) ').replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, '').replace(/[*_`#>|~]+/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, 8000);
}
// Chats whose title or messages contain every word you typed, in any order; accents and capitals don't matter.
function findChats(chats, query) {
  const plain = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...chats];
  return chats.filter((c) => { const all = plain([c.title, ...(c.history || []).flatMap((r) => [r.user, ...Object.values(r.replies || {})])].join('\n')); return words.every((w) => all.includes(w)); });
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
      else if (round.kind === 'grade') lines.push('---', '', '_The AIs grade it_', '');
      else if (round.kind === 'brief') lines.push('---', '', '_Implementation brief_', '');
      else lines.push('---', '', '**You:**', '', splitPrompt(round.user).typed, '');
      for (const id of round.order || Object.keys(round.replies)) {
        const text = round.replies[id];
        if (text) lines.push(`**${labels[id] || id}:**`, '', text, '');
        else if (round.partial?.[id]) lines.push(`**${labels[id] || id} (incomplete answer):**`, '', round.partial[id], '');
      }
      if (round.make) for (const n of round.notes || []) lines.push(`_${n}_`, '');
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
    // Files an AI without its own tools hands to omniAI: show their names, not the raw blocks.
    return out.replace(/^<<<(FILE|EDIT) ([^\n>]+)\n[\s\S]*?(?:^>>>[ \t]*$|$(?![\s\S]))/gm, (_, k, f) => `📄 \`${f.trim()}\``).replace(/^<<<(DELETE|READ) ([^\n>]+)>>>[ \t]*$/gm, (_, k, f) => `${k === 'READ' ? '👀' : '🗑'} \`${f.trim()}\``);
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
  // eyes: false when the chosen Ollama model is known not to open pictures.
  function canRead(base, mode, kind, eyes) {
    if (kind === 'text' || kind === 'office') return true;
    if (mode === 'api') return kind === 'image' && base !== 'antigravity' && base !== 'ollama';
    if (base === 'ollama' && kind === 'image' && eyes === false) return false;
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
    if (a.notRunning) return { text: a.hung ? 'Open, but it does not answer' : 'Not running', cls: 'warn' };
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

  // A review's verdict, read from its words: "ready to ship" / "LGTM" / "approve", unless it says "not ready", "must fix" etc.
  function reviewSaysReady(text) {
    let s = String(text || '').toLowerCase().replace(/[*_`#]/g, '');
    // The line omniAI asks every reviewer to end with decides. The last one counts.
    const verdict = [...s.matchAll(/^[\s>-]*verdict\s*[:：]\s*(.+)$/gm)].at(-1); if (verdict) return /^ready\b/.test(verdict[1]) && !/\b(?:not|except|once|after|if|unless|but)\b/.test(verdict[1]);
    const none = /\bno (?:required|blocking|must-fix) (?:fix(?:es)?|issues?|changes?|problems?)\b|\b(?:required fix(?:es)?|blocking issues?) ?[:\-–—]? ?(?:\n\s*)?[-•]? ?none\b/g;
    if (/不能(?:发布|合并)|(?:还|尚)?(?:没有?|未)准备好|必须(?:先)?修(?:复|改)|不(?:可以|应该?)(?:发布|合并)|\bno est[aá] list[oa]|\bno (?:publicar|fusionar)\b|\bhay que corregir|\bbloqueante|\bdebe(?:n)? corregirse/.test(s)) return false;
    const clean = none.test(s); s = s.replace(none, ' ');
    if (/\bnot (yet )?(ready|safe) to (ship|merge)|\bnot ready\b|\bdo not (ship|merge)|\bdon['’]?t (ship|merge)|\brequired fix|\bmust fix|\bblocking\b|\brequest(ing)? changes/.test(s)) return false;
    return clean || /\bready to (ship|merge)|\blgtm\b|\blooks good to me\b|\bapproved?\b|\bship it\b/.test(s);
  }
  const api = { reviewSaysReady, withPrompt, splitPrompt, aiStatus, isPass, makeIntent, doIntent, openIntent, androidIntent, androidName, buildIntent, reverseIntent, goOnIntent, readGrades, parseMentions, renderMarkdown, chatTitle, findChats, spoken, chatToMarkdown, parsePlan, planForDisplay, slugify, fileKind, canRead, KIND_NAMES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.omni = api;
})(typeof window !== 'undefined' ? window : globalThis);
