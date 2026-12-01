// Умный поиск: если площадки не находят запрос целиком (опечатка, название «на слух»),
// ищем по отдельным словам и в транслитерации, а потом ранжируем по похожести.
import { audius, itunes, deezer, jamendo, trackKey } from './sources.js';
import { files } from './files.js';
import { settings } from './store.js';
import { kidsOK } from './features.js';
import { yt } from './youtube.js';
import { findTrack as scFind } from './soundcloud.js';
import { scSearch, spotify } from './platforms.js';

let ytQ = {}; try { ytQ = JSON.parse(localStorage.getItem('mywave:ytq') || '{}'); } catch { /* */ }
const SOURCES = {
  audius: (q, n) => audius.search(q, { limit: n }),
  itunes: (q, n) => itunes.search(q, { limit: n }),
  deezer: (q, n) => deezer.search(q, { limit: n }),
  local: (q) => files.search(q),
  jamendo: (q, n) => (settings.jamendoKey ? jamendo.search(q, { limit: n }) : Promise.resolve([])),
  youtube: async (q, n) => {
    const k = q.trim().toLowerCase(), c = ytQ[k];
    if (c && Date.now() - c.at < 24 * 3600e3) return c.items;
    const items = await yt.search(q, Math.min(n, 12));
    ytQ[k] = { at: Date.now(), items }; const ks = Object.keys(ytQ); if (ks.length > 120) delete ytQ[ks[0]];
    try { localStorage.setItem('mywave:ytq', JSON.stringify(ytQ)); } catch { /* */ }
    return items;
  },
  spotify: (q, n) => (spotify.connected() ? spotify.search(q, n) : Promise.resolve([])),
  // SoundCloud: берём песни из каталога и проверяем, есть ли они на SoundCloud — такие играют целиком
  soundcloud: async (q, n, deep) => {
    const [own, dz] = await Promise.all([scSearch(q, 30).catch(() => []), deep ? deezer.search(q, { limit: 10 }).catch(() => []) : Promise.resolve([])]);
    const res = deep ? await Promise.all(dz.slice(0, 8).map(async (t) => { const sc = await scFind(t.artist, t.title).catch(() => null); return sc ? { ...t, id: 'sc:' + sc.url, src: 'soundcloud', sc: sc.url, preview: false, duration: t.fullDuration || 0, cover: t.cover || sc.cover } : null; })) : [];
    return [...own, ...res.filter(Boolean)];
  },
};
export const SCOPES = [['all', 'Везде'], ['youtube', 'YouTube'], ['soundcloud', 'SoundCloud'], ['deezer', 'Deezer'], ['itunes', 'Apple Music'], ['audius', 'Audius'], ['local', 'Мои файлы'], ['jamendo', 'Jamendo']];

// ---- транслитерация ----
const C2L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const toLat = (s) => s.toLowerCase().replace(/[а-яё]/g, (c) => C2L[c] ?? c);
const L2C = [['sch', 'щ'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['ya', 'я'], ['yu', 'ю'], ['ts', 'ц'], ['kh', 'х'], ['ph', 'ф'], ['th', 'т'], ['oo', 'у'], ['ee', 'и'],
  ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'], ['i', 'и'], ['j', 'дж'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['q', 'к'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'в'], ['x', 'кс'], ['y', 'й'], ['z', 'з']];
function toCyr(s) {
  let out = '', i = 0; s = s.toLowerCase();
  while (i < s.length) {
    const m = L2C.find(([l]) => s.startsWith(l, i));
    if (m) { out += m[1]; i += m[0].length; } else { out += s[i]; i++; }
  }
  return out;
}
const hasCyr = (s) => /[а-яё]/i.test(s);
const hasLat = (s) => /[a-z]/i.test(s);

// «по звучанию»: капсай → kaps, cupsize → kapsis (одно — начало другого)
function phon(w) {
  let s = toLat(w).replace(/[^a-z0-9]/g, '');
  s = s.replace(/ck|c|q/g, 'k').replace(/z/g, 's').replace(/[yj]/g, 'i').replace(/[ou]/g, 'a').replace(/e/g, 'i').replace(/ph/g, 'f').replace(/w/g, 'v');
  s = s.replace(/(.)\1+/g, '$1').replace(/[aei]+$/, '');
  return s;
}
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const words = (s) => String(s || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);

function wordMatch(qw, text) {
  const tw = words(text);
  if (tw.includes(qw)) return 3;
  const ql = toLat(qw);
  if (tw.some((w) => toLat(w) === ql)) return 2.5;
  if (qw.length >= 4 && tw.some((w) => w.startsWith(qw) || qw.startsWith(w) && w.length >= 4)) return 2;
  const qp = phon(qw);
  if (qp.length >= 3 && tw.some((w) => { const p = phon(w); return p.length >= 3 && (p.startsWith(qp) || qp.startsWith(p) || lev(p, qp) <= 1); })) return 1.5;
  return 0;
}
// «Скриптонит - Position» от чужого аккаунта на Audius — это перезалив, не оригинал
function isReupload(t) {
  if (t.src !== 'audius') return false;
  const m = String(t.title).split(/\s[-–—]\s/);
  if (m.length < 2) return false;
  const left = words(m[0]).join(''), up = words(t.artist).join('');
  return left.length >= 3 && up && !up.includes(left) && !left.includes(up);
}
function relevance(t, qws) {
  let s = 0;
  if (isReupload(t)) { t.reupload = true; s -= 1.5; }
  // совпадение по исполнителю важнее, чем «при участии» в названии
  for (const w of qws) s += Math.max(wordMatch(w, t.title) * 0.9, wordMatch(w, t.artist) * 1.3, wordMatch(w, t.album) * 0.5);
  if (t.src === 'audius' && !qws.some((w) => wordMatch(w, t.artist)) && qws.some((w) => wordMatch(w, t.title))) s -= 0.8;
  if (!t.preview) s += 0.3;
  // целиком играющие площадки выше — но только если песня действительно совпадает с запросом
  if (s >= qws.length * 1.8) { if (t.src === 'youtube') s += t.topic ? 0.5 : 0.2; if (t.src === 'soundcloud') s += 0.45; }
  return s;
}

const SLOW = new Set(['soundcloud', 'youtube', 'spotify']);
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function run(scope, q, n, part = 'all') {
  let ids = scope === 'all' ? Object.keys(SOURCES).filter((k) => settings.sources[k] || (k === 'youtube' && yt.hasKey()) || (k === 'spotify' && spotify.connected())) : [scope];
  if (part === 'fast') ids = ids.filter((k) => !SLOW.has(k));
  if (part === 'slow') ids = ids.filter((k) => SLOW.has(k));
  const res = await Promise.allSettled(ids.map((k) => withTimeout(SOURCES[k](q, n, scope === k), SLOW.has(k) ? 9000 : 8000)));
  const items = [], errors = [];
  res.forEach((r, i) => { if (r.status === 'fulfilled') items.push(...r.value); else errors.push(ids[i]); });
  return { items, errors, ids };
}

function finalize(pool, qws, relaxed, errors) {
  // убрать дубли (один трек с разных площадок) и отсортировать по похожести
  // полные версии вперёд — тогда 30-секундный дубль той же песни отбрасывается
  pool = pool.filter(Boolean).sort((a, b) => (a.preview ? 1 : 0) - (b.preview ? 1 : 0));
  const seen = new Set(), seenKey = new Set(), out = [];
  pool.forEach((t, i) => {
    if (!t || seen.has(t.id)) return;
    const k = trackKey(t);
    if (t.preview && seenKey.has(k)) return;
    seen.add(t.id); seenKey.add(k);
    out.push({ t, s: relevance(t, qws), i });
  });
  // при равной похожести выше — популярнее (Deezer rank, прослушивания Audius)
  const pop = (t) => (t.rank ? Math.log10(t.rank + 1) / 6 : t.plays ? Math.log10(t.plays + 1) / 7 : 0);
  out.forEach((x) => { x.s += pop(x.t) * 0.9; });
  out.sort((a, b) => b.s - a.s || a.i - b.i);
  let items = out.map((x) => x.t);
  if (relaxed) items = out.filter((x) => x.s > 0).map((x) => x.t).concat(out.filter((x) => x.s <= 0).map((x) => x.t)).slice(0, 40);
  const exact = out.some((x) => x.s >= qws.length * 2);
  items = items.filter(kidsOK).slice(0, 50);
  return { items, errors: [...errors].filter((e) => !out.some((x) => x.t.src === e)), relaxed: relaxed && !exact };
}

// Быстрые площадки (Deezer, Apple, Audius, файлы) показываются сразу через onPartial,
// медленные (SoundCloud, YouTube, Spotify) дописываются, когда ответят.
// slowDelay: пока человек печатает, медленные площадки (и лимит YouTube) не трогаем — только когда запрос «устоялся»
export async function smartSearch(q, scope = 'all', { onPartial, slowDelay = 0, isStale = () => false, typing = () => false } = {}) {
  const qws = words(q);
  const quiet = async () => { await new Promise((r) => setTimeout(r, slowDelay)); while (typing() && !isStale()) await new Promise((r) => setTimeout(r, 250)); };
  const slowP = SLOW.has(scope) || scope === 'all'
    ? quiet().then(() => (isStale() ? { items: [], errors: [] } : run(scope, q, 20, 'slow')))
    : Promise.resolve({ items: [], errors: [] });
  const first = await run(scope, q, 20, 'fast');
  let pool = first.items, errors = new Set(first.errors), relaxed = false;

  const strong = pool.filter((t) => relevance(t, qws) >= qws.length * 2).length;
  if (strong < 3 && !SLOW.has(scope)) {
    // ближайшее: варианты в транслите + каждое слово отдельно
    const variants = new Set();
    if (hasCyr(q)) variants.add(toLat(q));
    if (hasLat(q) && !hasCyr(q)) variants.add(toCyr(q));
    if (qws.length > 1) for (const w of qws.slice(0, 3)) { variants.add(w); if (hasCyr(w)) variants.add(toLat(w)); else variants.add(toCyr(w)); }
    variants.delete(q.toLowerCase());
    const more = await Promise.all([...variants].slice(0, 6).map((v) => run(scope, v, 15, 'fast')));
    for (const m of more) { pool.push(...m.items); m.errors.forEach((e) => errors.add(e)); }
    relaxed = true;
  }
  if (onPartial && pool.length) onPartial(finalize(pool.slice(), qws, relaxed, errors));
  const slow = await slowP;
  pool.push(...slow.items); slow.errors.forEach((e) => errors.add(e));
  return finalize(pool, qws, relaxed, errors);
}
