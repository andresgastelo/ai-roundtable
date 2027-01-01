// "Get the open-source project X and add Y": finds the project on GitHub and says what its licence allows.
// Only reads public information. Downloading is done by worker/projects.js, changing by the AI you choose.
const API = () => process.env.OMNI_GITHUB_API || 'https://api.github.com';
const { runSafe, resolveCommand } = require('./process.js');
class OpenSourceError extends Error {}

// A link or owner/name → "owner/name"; anything else → ''.
function repoOf(text) {
  const t = String(text || '').trim();
  const m = t.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i) || t.match(/^([\w-]+)\/([\w.-]+)$/);
  return m && !/^\.+$/.test(m[2]) ? `${m[1]}/${m[2]}` : '';
}

const FREE = /^(?:MIT|MIT-0|BSD-.*|0BSD|APACHE-2\.0|ISC|UNLICENSE|CC0-1\.0|ZLIB|BSL-1\.0|WTFPL|POSTGRESQL|NCSA|ARTISTIC-2\.0|CC-BY-4\.0)$/i;
const SHARE = /^(?:A?GPL-.*|LGPL-.*|MPL-.*|EPL-.*|EUPL-.*|CC-BY-SA-.*|OSL-.*)$/i;
function licenceOf(l) {
  const id = l?.spdx_id && l.spdx_id !== 'NOASSERTION' ? l.spdx_id : '';
  if (!l) return { id: '', kind: 'none', text: 'No licence: its maker has not said that others may use or change it. Fine for looking and learning; ask them before you share your version.' };
  if (FREE.test(id)) return { id, kind: 'free', text: 'You may use, change and share it, also for a business. Keep its licence file and the names of its makers.' };
  if (SHARE.test(id)) return { id, kind: 'share', text: 'You may use and change it. If you give your version to others, you must give them its code under the same licence.' };
  return { id, kind: 'other', text: 'It has its own rules. Read its LICENSE file before you share or sell your version.' };
}
const card = (r) => ({ repo: r.full_name, url: r.html_url, about: String(r.description || '').slice(0, 300), stars: r.stargazers_count || 0, updated: r.pushed_at || '', archived: !!r.archived, language: r.language || '', big: (r.size || 0) > 200000, mb: Math.max(1, Math.round((r.size || 0) / 1024)), licence: licenceOf(r.license) });

async function ask(path) {
  let r;
  try { r = await fetch(API() + path, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'omniAI' }, signal: AbortSignal.timeout(20000) }); }
  catch { throw new OpenSourceError('GitHub did not answer. Check your internet connection and try again.'); }
  if (r.status === 404) return null;
  if ((r.status === 403 || r.status === 429) && resolveCommand('gh')) { // signed in, you may ask more often
    const g = await runSafe('gh', ['api', path.slice(1)], { timeoutMs: 20000, label: 'gh' }).catch(() => null);
    if (g?.code === 0) try { return JSON.parse(g.out); } catch {}
    if (g && /404/.test(g.err + g.out)) return null;
  }
  if (r.status === 403 || r.status === 429) throw Object.assign(new OpenSourceError('GitHub allows only a few searches per minute. Wait a minute and try again.'), { busy: true });
  if (!r.ok) throw new OpenSourceError(`GitHub answered with an error (${r.status}). Try again in a minute.`);
  return r.json();
}
// Most projects describe themselves in English, so the usual words are searched in English.
const ENGLISH = [[/juegos?(?: de(?: la| el| los)?)?(?=\s|$)/giu, 'game'], [/aplicaci[oó]n(?:es)?(?: de| para)?(?=\s|$)/giu, 'app'], [/tareas(?: pendientes)?/giu, 'todo'], [/(?:la )?serpiente|viborita|culebrita/giu, 'snake'], [/ajedrez/giu, 'chess'], [/calculadora/giu, 'calculator'], [/calendario/giu, 'calendar'], [/reproductor(?: de)? m[uú]sica/giu, 'music player'], [/editor de (?:im[aá]genes|fotos)/giu, 'image editor'], [/(?<!\p{L})notas(?!\p{L})/giu, 'notes'], [/tienda(?: en l[ií]nea)?/giu, 'shop'],
  [/贪吃蛇/g, ' snake '], [/俄罗斯方块/g, ' tetris '], [/象棋|国际象棋/g, ' chess '], [/待办(?:事项|清单)?/g, ' todo '], [/计算器/g, ' calculator '], [/日历/g, ' calendar '], [/音乐播放器/g, ' music player '], [/(?:图片|图像)编辑器/g, ' image editor '], [/笔记/g, ' notes '], [/白板/g, ' whiteboard '], [/商城|网店/g, ' shop '], [/游戏/g, ' game '], [/应用(?:程序)?|软件/g, ' app '], [/网站/g, ' website '], [/的/g, ' ']];
const inEnglish = (t) => ENGLISH.reduce((x, [from, to]) => x.replace(from, to), t).replace(/\s+/g, ' ').trim();
async function find(text) {
  const q = String(text || '').trim().slice(0, 200);
  if (!q) throw new OpenSourceError('Type the name of a project, what it should do, or paste its GitHub link.');
  const repo = repoOf(q);
  if (repo) {
    let r;
    try { r = await ask(`/repos/${repo}`); }
    catch (e) { // a link is enough to go on: only the details are missing
      if (!e.busy) throw e;
      return [{ repo, url: `https://github.com/${repo}`, about: '', stars: null, updated: '', archived: false, language: '', big: true, mb: 0, licence: { id: '', kind: 'unknown', text: 'GitHub is too busy to tell omniAI its licence. Look at the project’s page before you share your version.' } }];
    }
    if (!r) throw new OpenSourceError(`GitHub has no public project called ${repo}. Check the spelling, or search for its name.`);
    return [card(r)];
  }
  if (/^https?:/i.test(q)) throw new OpenSourceError('Only GitHub links work here. For another website, use 📁 Projects.');
  const words = inEnglish(q).replace(/[^\p{L}\p{N}\s.+#-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const r = await ask(`/search/repositories?per_page=30&q=${encodeURIComponent(words)}`);
  // Best first: the very name you typed, then well-known projects whose licence lets you change them.
  const name = words.toLowerCase().replace(/\s+/g, '-'), worth = (x) => (x.repo.split('/')[1].toLowerCase() === name ? 2 : 0) + Math.log10(x.stars + 1) + (x.licence.kind === 'none' ? -1.5 : 0) - (x.archived ? 0.5 : 0);
  return (r?.items || []).map(card).sort((a, b) => worth(b) - worth(a)).slice(0, 6);
}
module.exports = { find, inEnglish, repoOf, licenceOf, OpenSourceError };
