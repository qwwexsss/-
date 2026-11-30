// «Моя волна»: бесконечный поток, который учится на том, что ты слушаешь.
// Сигналы вкуса: лайк (+3), дослушал (+1), послушал часть (+0.3), пропустил (−0.6), дизлайк (−2.5).
// Источники: Audius (полные треки) + Deezer (похожие исполнители, превью 30 с).
import { audius, deezer } from './sources.js';
import { lib, settings } from './store.js';
import { rand, shuffled } from './util.js';

export const MOODS = [
  { id: 'my', name: 'Моя', queries: [], genres: ['Electronic', 'Pop', 'Hip-Hop/Rap'] },
  { id: 'calm', name: 'Спокойное', queries: ['chill', 'calm', 'soft', 'dreamy', 'acoustic'], genres: ['Ambient', 'Acoustic', 'Lo-Fi'] },
  { id: 'night', name: 'Ночь', queries: ['night drive', 'late night', 'downtempo', 'dark chill'], genres: ['Electronic', 'Ambient'] },
  { id: 'focus', name: 'Фокус', queries: ['lofi', 'study', 'instrumental', 'piano'], genres: ['Lo-Fi', 'Classical'] },
  { id: 'energy', name: 'Бодрое', queries: ['upbeat', 'dance', 'energy'], genres: ['Electronic', 'House', 'Pop'] },
];
// Стартовые любимые артисты (из опроса) — пока волна ещё не знает твой вкус
export const START_ARTISTS = ['Onda Andar', 'CUPSIZE'];
export const moodLabel = (id) => (String(id).startsWith('artist:') ? 'Волна: ' + String(id).slice(7) : (MOODS.find((m) => m.id === id)?.name || 'Моя'));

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

export function taste() {
  const artists = {}, genres = {}, names = {};
  const add = (o, k, w) => { if (k) o[k] = (o[k] || 0) + w; };
  for (const t of lib.likes) {
    const n = primary(t.artist), a = n.toLowerCase();
    add(artists, a, 3); names[a] = names[a] || n; add(genres, auGenre(t.genre), 1.5);
  }
  lib.plays.forEach((p, i) => {
    const decay = Math.pow(0.995, i); // свежие прослушивания весят больше
    const w = p.completed ? 1 : p.skipped ? -0.6 : 0.3;
    const n = primary(p.artist), a = n.toLowerCase();
    add(artists, a, w * decay); names[a] = names[a] || n; add(genres, auGenre(p.genre), w * 0.5 * decay);
  });
  for (const [a, c] of Object.entries(lib.dislikedArtists)) add(artists, primary(a).toLowerCase(), -2.5 * c);
  const top = (o) => Object.entries(o).filter((e) => e[1] > 0.5).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  for (const n of START_ARTISTS) { const a = n.toLowerCase(); if (!(a in artists)) { artists[a] = 1.2; names[a] = n; } }
  const topArtists = top(artists);
  return { artists, genres, names, topArtists, topNames: topArtists.map((a) => names[a] || a), topGenres: top(genres), plays: lib.plays.length, likes: lib.likes.length };
}

const guard = (p) => p.then((r) => r, () => []);
const guard1 = (p) => p.then((r) => r, () => null);

// Похожие исполнители через Deezer → их популярные треки.
async function deezerRecs(seedNames) {
  const picks = shuffled(seedNames.slice(0, 8)).slice(0, 3);
  const seeds = (await Promise.all(picks.map((s) => guard1(deezer.artistByName(s))))).filter(Boolean);
  if (!seeds.length) return [];
  const related = (await Promise.all(seeds.map((a) => guard(deezer.related(a.id, 15))))).flat();
  const chosen = [...shuffled(related).slice(0, 6), ...shuffled(seeds).slice(0, 1)];
  const tops = await Promise.all(chosen.map((a) => guard(deezer.top(a.id, 6))));
  const seedIds = new Set(seeds.map((a) => a.name.toLowerCase()));
  return tops.flat().map((t) => ({ ...t, _discovery: !seedIds.has(String(t.artist).toLowerCase()) }));
}

// Собирает пачку кандидатов, оценивает и возвращает лучшие.
export async function buildBatch(moodId, { exclude = new Set(), recentArtists = [] } = {}) {
  const artistSeed = String(moodId).startsWith('artist:') ? String(moodId).slice(7) : null;
  const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
  const ts = taste();
  const seeds = artistSeed ? [artistSeed] : ts.topNames;
  const isMy = mood.id === 'my' || !!artistSeed;
  const off = () => Math.floor(Math.random() * 30);
  const auJobs = [], dzJobs = [];

  let queries = mood.queries;
  if (isMy && !seeds.length) queries = ['chill', 'upbeat', 'indie', 'remix'];   // вкус ещё не известен
  for (const q of shuffled(queries).slice(0, 2)) {
    auJobs.push(guard(audius.search(q, { limit: 20, offset: off(), sort: mood.underground ? 'recent' : undefined })));
  }
  // твои исполнители: на Audius это их треки, ремиксы и каверы
  if (seeds.length && (isMy || Math.random() < 0.4)) {
    for (const a of shuffled(seeds.slice(0, 8)).slice(0, isMy ? 3 : 1)) auJobs.push(guard(audius.search(a, { limit: 15 })));
  }
  const myGenres = ts.topGenres.filter(Boolean);
  const genre = isMy && myGenres.length ? rand(myGenres) : rand(mood.genres.length ? mood.genres : ['Electronic']);
  if (!mood.underground) auJobs.push(guard(audius.trending({ genre, time: rand(['week', 'month', 'allTime']), limit: 20, offset: off() })));
  // популярная музыка похожих исполнителей — для «Моей» (и иногда для других настроений)
  const usePreviews = settings.wavePreviews !== false && seeds.length && (isMy || (!mood.underground && Math.random() < 0.3));
  if (usePreviews) dzJobs.push(deezerRecs(seeds).catch(() => []));

  const [auPool, dzPool] = await Promise.all([Promise.all(auJobs).then((x) => x.flat()), Promise.all(dzJobs).then((x) => x.flat())]);

  const score = (t) => {
    if (!t || exclude.has(t.id) || lib.dislikedTracks.has(t.id)) return null;
    const len = t.preview ? t.fullDuration || 180 : t.duration;
    if (len < 45 || len > 900) return null;
    if (/podcast|spoken|audiobook|comedy/i.test(t.genre || '')) return null;
    if (mood.underground && t.plays > 6000) return null;
    const a = primary(t.artist).toLowerCase();
    let s = Math.random();
    s += Math.max(-3, Math.min(2.5, ts.artists[a] || 0)) * 0.8;
    s += auGenre(t.genre) && ts.genres[auGenre(t.genre)] > 0 ? 0.5 : 0;
    s -= (lib.dislikedArtists[a] || 0) * 2.5;
    if (recentArtists.includes(a)) s -= 1.5;
    if (mood.id === 'remix' && t.remix) s += 1;
    if (t._discovery) s += 0.9;            // новые, но похожие исполнители (своё/новое ≈ пополам)
    return s < -1 ? null : s;
  };
  const rank = (pool) => {
    const seen = new Set(), out = [];
    for (const t of pool) { if (seen.has(t.id)) continue; seen.add(t.id); const s = score(t); if (s != null) out.push([s, t]); }
    return shuffled(out.sort((x, y) => y[0] - x[0]).slice(0, 16)).map((x) => x[1]);
  };
  const au = rank(auPool), dz = rank(dzPool);
  // смешиваем: полные треки и превью попеременно, не больше 3 подряд от одного исполнителя
  const out = [];
  while (out.length < 12 && (au.length || dz.length)) {
    const from = dz.length && (!au.length || out.length % 2 === 0) ? dz : au;
    const t = from.shift();
    const a = primary(t.artist).toLowerCase();
    if (out.slice(-3).filter((x) => primary(x.artist).toLowerCase() === a).length >= 2) continue;
    out.push(t);
  }
  return out;
}
