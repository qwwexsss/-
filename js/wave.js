// «Моя волна»: бесконечный поток, который учится на том, что ты слушаешь.
// Сигналы вкуса: лайк (+3), дослушал (+1), послушал часть (+0.3), пропустил (−0.6), дизлайк (−2.5).
// Источники: Audius (полные треки) + Deezer (похожие исполнители, превью 30 с).
import { audius, deezer } from './sources.js';
import { searchSC } from './soundcloud.js';
import { lib, settings } from './store.js';
import { rand, shuffled } from './util.js';
import { kidsOK } from './features.js';

export const MOODS = [
  { id: 'my', name: 'Моя', queries: [], genres: ['Electronic', 'Pop', 'Hip-Hop/Rap'] },
  { id: 'calm', name: 'Спокойное', queries: ['chill', 'calm', 'soft', 'dreamy', 'acoustic'], genres: ['Ambient', 'Acoustic', 'Lo-Fi'] },
  { id: 'night', name: 'Ночь', queries: ['night drive', 'late night', 'downtempo', 'dark chill'], genres: ['Electronic', 'Ambient'] },
  { id: 'focus', name: 'Фокус', queries: ['lofi', 'study', 'instrumental', 'piano'], genres: ['Lo-Fi', 'Classical'] },
  { id: 'energy', name: 'Бодрое', queries: ['upbeat', 'dance', 'energy'], genres: ['Electronic', 'House', 'Pop'] },
];
// Стартовые любимые артисты (из опроса) — пока волна ещё не знает твой вкус
export const START_ARTISTS = ['Onda Andar', 'CUPSIZE'];
export const seedList = () => (settings.seedArtists?.length ? settings.seedArtists : START_ARTISTS);
export const tune = () => ({ char: 'balance', pop: 'all', lang: 'all', ...(settings.waveTune || {}) });
export const moodLabel = (id) => (String(id).startsWith('artist:') ? 'Волна: ' + String(id).slice(7) : (MOODS.find((m) => m.id === id)?.name || 'Моя')).replace(/^Моя$/, 'Моя волна');

export function moodByTime() {
  const h = new Date().getHours();
  if (h >= 23 || h < 5) return 'night';
  return 'my';
}

// «Daft Punk, Pharrell Williams» → «Daft Punk»
const primary = (a) => String(a || '').split(/,|&| feat\.?| ft\.?| x | и /i)[0].trim();

function auGenre(g) {
  g = String(g || '').toLowerCase();
  if (/rap|hip|рэп|хип/.test(g)) return 'Hip-Hop/Rap';
  if (/house/.test(g)) return 'House';
  if (/techno/.test(g)) return 'Techno';
  if (/electro|dance|edm|электрон|танц/.test(g)) return 'Electronic';
  if (/metal/.test(g)) return 'Metal';
  if (/rock|рок/.test(g)) return 'Rock';
  if (/altern|indie|инди/.test(g)) return 'Alternative';
  if (/lo-?fi/.test(g)) return 'Lo-Fi';
  if (/ambient/.test(g)) return 'Ambient';
  if (/r&b|soul/.test(g)) return 'R&B/Soul';
  if (/jazz/.test(g)) return 'Jazz';
  if (/classic|класс/.test(g)) return 'Classical';
  if (/pop|поп/.test(g)) return 'Pop';
  return null;
}

// не музыка с YouTube (игровые ролики, интервью) в «вкус» не попадает
const junk = (p) => p.src === 'youtube' && /cs:?go|counter|major|settings|reported|stream|стрим|interview|интервью|reaction|реакция|обзор|gameplay|highlights|vlog|влог|podcast/i.test(`${p.title} ${p.artist}`);
// язык вкуса: если любимые песни в основном на русском — волна держится русского
export function langPref() {
  const cyr = /[а-яё]/i;
  const pool = [...lib.likes, ...lib.plays.filter((p) => p.completed)].slice(0, 120).filter((p) => !junk(p));
  const ru = pool.filter((p) => cyr.test(`${p.title} ${p.artist}`)).length;
  if (pool.length >= 6) return ru / pool.length >= 0.35 ? 'ru' : 'any';
  return (navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'any';
}
export function taste() {
  const artists = {}, genres = {}, names = {};
  const add = (o, k, w) => { if (k) o[k] = (o[k] || 0) + w; };
  for (const t of lib.likes) {
    const n = primary(t.artist), a = n.toLowerCase();
    add(artists, a, 3); names[a] = names[a] || n; add(genres, auGenre(t.genre), 1.5);
  }
  lib.plays.forEach((p, i) => {
    if (junk(p)) return;
    const decay = Math.pow(0.995, i); // свежие прослушивания весят больше
    const w = p.completed ? 1 : p.skipped ? -0.6 : 0.3;
    const n = primary(p.artist), a = n.toLowerCase();
    add(artists, a, w * decay); names[a] = names[a] || n; add(genres, auGenre(p.genre), w * 0.5 * decay);
  });
  for (const [a, c] of Object.entries(lib.dislikedArtists)) add(artists, primary(a).toLowerCase(), -2.5 * c);
  const top = (o) => Object.entries(o).filter((e) => e[1] > 0.5).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  // любимые исполнители, которых ты выбрал сам, — главный сигнал
  for (const n of seedList()) { const a = n.toLowerCase(); artists[a] = Math.max(artists[a] || 0, 0) + 4; names[a] = names[a] || n; }
  const topArtists = top(artists);
  return { artists, genres, names, topArtists, topNames: topArtists.map((a) => names[a] || a), topGenres: top(genres), plays: lib.plays.length, likes: lib.likes.length };
}

const guard = (p) => p.then((r) => r, () => []);
const guard1 = (p) => p.then((r) => r, () => null);

// Похожие исполнители через Deezer → их популярные треки.
const nrm = (x) => String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
// исполнитель действительно тот (а не похожее слово: «Capsized» ≠ «CUPSIZE»)
function sameArtist(a, b) {
  const x = nrm(primary(a)), y = nrm(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) && y.length >= 4) return true;
  if (Math.abs(x.length - y.length) > 1) return false;
  let d = 0; for (let i = 0, j = 0; i < x.length || j < y.length; i++, j++) { if (x[i] !== y[j]) { d++; if (x.length > y.length) j--; else if (y.length > x.length) i--; } if (d > 1) return false; }
  return true;
}

// Похожие исполнители через Deezer → их популярные треки (с причиной «почему этот трек»)
async function deezerRecs(seedNames, wantNew) {
  const picks = shuffled(seedNames.slice(0, 8)).slice(0, 3);
  const seeds = (await Promise.all(picks.map((s) => guard1(deezer.artistByName(s))))).filter(Boolean);
  if (!seeds.length) return [];
  const rel = await Promise.all(seeds.map((a) => guard(deezer.related(a.id, 15)).then((list) => list.map((r) => ({ r, from: a.name })))));
  const related = rel.flat();
  const chosen = [...shuffled(related).slice(0, wantNew ? 7 : 5).map((x) => ({ a: x.r, why: 'похоже на ' + x.from, disc: true })),
    ...shuffled(seeds).slice(0, wantNew ? 1 : 2).map((a) => ({ a, why: 'ты слушаешь ' + a.name, disc: false }))];
  const tops = await Promise.all(chosen.map((c) => guard(deezer.top(c.a.id, 6)).then((list) => list.map((t) => ({ ...t, _why: c.why, _discovery: c.disc })))));
  return tops.flat();
}

// Собирает пачку кандидатов, оценивает и возвращает лучшие.
export async function buildBatch(moodId, { exclude = new Set(), recentArtists = [], relaxed = false } = {}) {
  const artistSeed = String(moodId).startsWith('artist:') ? String(moodId).slice(7) : null;
  const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
  const LP = langPref();
  const ts = taste(), T = relaxed ? { char: 'balance', pop: 'all', lang: 'all' } : tune();
  const seeds = artistSeed ? [artistSeed] : ts.topNames;
  const isMy = mood.id === 'my' || !!artistSeed;
  const off = () => Math.floor(Math.random() * 30);
  const auJobs = [], dzJobs = [];
  const tag = (p, why) => p.then((list) => list.map((t) => ({ ...t, _why: t._why || why })));

  let queries = mood.queries;
  if (isMy && !seeds.length) queries = ['chill', 'upbeat', 'indie', 'remix'];
  if (LP === 'ru') queries = mood.id === 'my' ? ['русский рэп', 'phonk', 'рэп', 'хип-хоп'] : queries;
  // полные треки твоих исполнителей прямо с SoundCloud
  const scJobs = [];
  if (seeds.length && (isMy || Math.random() < 0.5)) {
    for (const a of shuffled(seeds.slice(0, 8)).slice(0, artistSeed ? 1 : 3)) scJobs.push(guard(searchSC(a, 20)).then((l) => l.filter((t) => sameArtist(t.artist, a) || artistSeed).map((t) => ({ ...t, _why: 'ты слушаешь ' + a }))));
  }
  if (T.pop !== 'popular') {
    for (const q of shuffled(queries).slice(0, 2)) {
      auJobs.push(tag(guard(audius.search(q, { limit: 20, offset: off(), sort: T.pop === 'under' ? 'recent' : undefined })), `настроение «${mood.name}»`));
    }
    // твои исполнители на Audius — только если это действительно они
    if (seeds.length && (isMy || Math.random() < 0.4)) {
      for (const a of shuffled(seeds.slice(0, 8)).slice(0, isMy ? 3 : 1)) {
        auJobs.push(guard(audius.search(a, { limit: 20 })).then((list) => list.filter((t) => sameArtist(t.artist, a)).map((t) => ({ ...t, _why: 'ты слушаешь ' + a }))));
      }
    }
    const myGenres = ts.topGenres.filter(Boolean);
    const genre = isMy && myGenres.length ? rand(myGenres) : rand(mood.genres.length ? mood.genres : ['Electronic']);
    if (T.pop !== 'under') auJobs.push(tag(guard(audius.trending({ genre, time: rand(['week', 'month', 'allTime']), limit: 20, offset: off() })), 'в тренде: ' + genre));
  }
  const usePreviews = (relaxed || settings.wavePreviews !== false) && T.pop !== 'under' && seeds.length && (isMy || relaxed || Math.random() < 0.3 || T.pop === 'popular');
  if (usePreviews) dzJobs.push(deezerRecs(seeds, T.char === 'new').catch(() => []));
  if (relaxed) {
    dzJobs.push(guard(deezer.chart(30)).then((l) => l.map((t) => ({ ...t, _why: 'популярное сейчас' }))));
    auJobs.push(tag(guard(audius.trending({ time: 'week', limit: 30 })), 'в тренде'));
  }

  const [auPool0, dzPool, scPool] = await Promise.all([Promise.all(auJobs).then((x) => x.flat()), Promise.all(dzJobs).then((x) => x.flat()), Promise.all(scJobs).then((x) => x.flat())]);
  const auPool = [...scPool, ...auPool0]; // SoundCloud и Audius — целиком
  const discW = T.char === 'fav' ? 0 : T.char === 'new' ? 1.8 : 0.9;
  const favW = T.char === 'fav' ? 1.2 : T.char === 'new' ? 0.4 : 0.8;
  const cyr = /[а-яё]/i;

  const score = (t) => {
    if (!t || exclude.has(t.id) || lib.dislikedTracks.has(t.id) || !kidsOK(t)) return null;
    const len = t.preview ? t.fullDuration || 180 : t.duration;
    if (len < 45 || len > 900) return null;
    if (/podcast|spoken|audiobook|comedy/i.test(t.genre || '')) return null;
    if (T.pop === 'under' && t.plays > 6000) return null;
    if (T.lang === 'ru' && !cyr.test(t.title + t.artist)) return null;
    const known = (ts.artists[primary(t.artist).toLowerCase()] || 0) > 0.5;
    if (T.lang === 'foreign' && cyr.test(t.title + t.artist)) return null;
    const a = primary(t.artist).toLowerCase();
    let s = Math.random();
    // русский вкус: русские песни выше, зарубежные — только если исполнитель уже нравится
    if (LP === 'ru' && T.lang === 'all') s += cyr.test(t.title + t.artist) ? 1.1 : known ? 0 : -1.4;
    s += Math.max(-3, Math.min(2.5, ts.artists[a] || 0)) * favW;
    s += auGenre(t.genre) && ts.genres[auGenre(t.genre)] > 0 ? 0.5 : 0;
    s -= (lib.dislikedArtists[a] || 0) * 2.5;
    if (recentArtists.includes(a)) s -= 1.5;
    if (t._discovery) s += discW;
    if (T.pop === 'popular' && t.plays) s += Math.min(1.5, Math.log10(t.plays + 1) / 3);
    return s < -1 ? null : s;
  };
  // убрать повторы: тот же трек с другой площадки или перезалив
  const keyOf = (t) => nrm(primary(t.artist)) + '|' + nrm(String(t.title).replace(/\(.*?\)|\[.*?\]/g, ''));
  const seenKey = new Set(exclude);
  const rank = (pool) => {
    const seen = new Set(), out = [];
    for (const t of pool) { if (seen.has(t.id)) continue; seen.add(t.id); const s = score(t); if (s != null) out.push([s, t]); }
    return shuffled(out.sort((x, y) => y[0] - x[0]).slice(0, 18)).map((x) => x[1]);
  };
  const au = rank(auPool), dz = rank(dzPool);
  const ratio = T.pop === 'popular' ? 3 : 2;   // сколько превью на один полный трек
  const out = [], perArtist = {}, later = [];
  const take = (t) => {
    const a = primary(t.artist).toLowerCase(), k = keyOf(t);
    if (seenKey.has(k) || (perArtist[a] || 0) >= 2) return true;
    if (out.slice(-2).some((x) => primary(x.artist).toLowerCase() === a)) { later.push(t); return true; } // не подряд
    seenKey.add(k); perArtist[a] = (perArtist[a] || 0) + 1; out.push(t); return true;
  };
  let guardN = 0;
  while (out.length < 12 && (au.length || dz.length) && guardN++ < 200) {
    const from = dz.length && (!au.length || out.length % ratio !== ratio - 1) ? dz : au;
    take(from.shift());
  }
  for (const t of later) { if (out.length >= 12) break; const a = primary(t.artist).toLowerCase(), k = keyOf(t); if (!seenKey.has(k) && (perArtist[a] || 0) < 2) { seenKey.add(k); perArtist[a] = (perArtist[a] || 0) + 1; out.push(t); } }
  return out;
}
