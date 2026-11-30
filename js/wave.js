// «Моя волна»: бесконечный поток под настроение + твои лайки/дизлайки.
import { audius } from './sources.js';
import { lib } from './store.js';
import { rand, shuffled } from './util.js';

export const MOODS = [
  { id: 'my', name: 'Моя', queries: [], genres: ['Electronic', 'Pop', 'Hip-Hop/Rap'] },
  { id: 'energy', name: 'Бодрое', queries: ['upbeat', 'dance', 'energy', 'party remix', 'club'], genres: ['Electronic', 'House', 'Pop'] },
  { id: 'calm', name: 'Спокойное', queries: ['chill', 'calm', 'acoustic', 'soft', 'dreamy'], genres: ['Ambient', 'Acoustic'] },
  { id: 'focus', name: 'Фокус', queries: ['lofi', 'study', 'instrumental', 'focus', 'piano'], genres: ['Lo-Fi', 'Classical'] },
  { id: 'night', name: 'Ночь', queries: ['night drive', 'synthwave', 'downtempo', 'late night', 'dark'], genres: ['Electronic', 'Ambient'] },
  { id: 'remix', name: 'Ремиксы', queries: ['remix', 'bootleg', 'flip', 'edit', 'mashup'], genres: [] },
  { id: 'under', name: 'Андеграунд', queries: ['underground', 'unreleased', 'raw', 'experimental', 'demo'], genres: ['Experimental', 'Hyperpop'], underground: true },
];

export function moodByTime() {
  const h = new Date().getHours();
  if (h >= 23 || h < 5) return 'night';
  if (h < 11) return 'calm';
  if (h < 18) return 'energy';
  return 'my';
}

function taste() {
  const artists = {}, genres = {};
  for (const t of lib.likes) {
    const a = (t.artist || '').toLowerCase();
    if (a) artists[a] = (artists[a] || 0) + 1;
    if (t.genre) genres[t.genre] = (genres[t.genre] || 0) + 1;
  }
  const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  return { artists, genres, topArtists: top(artists), topGenres: top(genres) };
}

const guard = (p) => p.then((r) => r, () => []);

// Собирает пачку кандидатов, оценивает и возвращает лучшие.
export async function buildBatch(moodId, { exclude = new Set(), recentArtists = [] } = {}) {
  const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
  const ts = taste();
  const jobs = [];
  const off = () => Math.floor(Math.random() * 30);

  for (const q of shuffled(mood.queries).slice(0, 2)) {
    jobs.push(guard(audius.search(q, { limit: 20, offset: off(), sort: mood.underground ? 'recent' : undefined })));
  }
  if (moodId === 'my' || Math.random() < 0.35) {
    for (const a of shuffled(ts.topArtists).slice(0, 2)) jobs.push(guard(audius.search(a, { limit: 15 })));
  }
  const genre = moodId === 'my' && ts.topGenres.length ? rand(ts.topGenres) : rand(mood.genres.length ? mood.genres : ['Electronic']);
  if (!mood.underground) jobs.push(guard(audius.trending({ genre, time: rand(['week', 'month', 'allTime']), limit: 20, offset: off() })));

  const pool = (await Promise.all(jobs)).flat();
  const seen = new Set();
  const scored = [];
  for (const t of pool) {
    if (!t || seen.has(t.id) || exclude.has(t.id) || lib.dislikedTracks.has(t.id)) continue;
    seen.add(t.id);
    if (t.duration < 45 || t.duration > 900) continue;
    if (/podcast|spoken|audiobook|comedy/i.test(t.genre || '')) continue;
    if (mood.underground && t.plays > 6000) continue;
    const a = (t.artist || '').toLowerCase();
    let s = Math.random();
    s += (ts.artists[a] || 0) * 1.2;
    s += t.genre && ts.genres[t.genre] ? 0.5 : 0;
    s -= (lib.dislikedArtists[a] || 0) * 2.5;
    if (recentArtists.includes(a)) s -= 1.5;
    if (moodId === 'remix' && t.remix) s += 1;
    if (s < -1) continue;
    scored.push([s, t]);
  }
  scored.sort((x, y) => y[0] - x[0]);
  // из верхушки берём с лёгкой случайностью, чтобы поток не повторялся
  return shuffled(scored.slice(0, 20)).slice(0, 12).map((x) => x[1]);
}
