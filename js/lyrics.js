// Тексты песен: LRCLIB (открытая база, синхронные тексты, без рекламы и ключей).
// Ищем несколькими способами, выбираем лучший вариант по исполнителю, названию и длине.
// «Не найдено» запоминаем ненадолго, а сбой сети не запоминаем вовсе.
import { LS } from './store.js';

const API = 'https://lrclib.net/api';
const KEY = 'lyr3:';
const NEG_TTL = 6 * 3600 * 1000;

const low = (s) => String(s || '').toLowerCase();
const norm = (s) => low(s).replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
function cleanTitle(t) {
  return String(t || '')
    .replace(/\((feat|ft|prod|при уч)[^)]*\)|\[[^\]]*\]/gi, ' ')
    .replace(/\((official|lyric|lyrics|audio|video|клип|премьера)[^)]*\)/gi, ' ')
    .replace(/\b(feat|ft)\.?\s.*$/i, ' ')
    .replace(/#\S+/g, ' ')
    .replace(/[-–—]\s*(original|extended|radio|club|vip|edit|mix|bootleg|flip)\b.*$/i, ' ')
    .replace(/\s+/g, ' ').trim();
}
const primary = (a) => String(a || '').split(/,|&| feat\.?| ft\.?| x | и /i)[0].trim();

// «Артист - Песня» в названии (часто на Audius) → отдельные артист и название
function variants(track) {
  const out = [], title = cleanTitle(track.title), artist = primary(track.artist);
  out.push([artist, title]);
  const m = title.split(/\s[-–—]\s/);
  if (m.length >= 2) { out.push([m[0].trim(), m.slice(1).join(' - ').trim()]); out.push([m.slice(1).join(' - ').trim(), m[0].trim()]); }
  const noParens = title.replace(/\(.*?\)/g, '').trim();
  if (noParens && noParens !== title) out.push([artist, noParens]);
  return out.filter(([a, t]) => t);
}

export function parseLRC(text) {
  const lines = [];
  for (const raw of String(text).split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const line = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) lines.push({ t: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text: line });
  }
  return lines.sort((a, b) => a.t - b.t);
}

// null — «нет такого» (404), undefined — сбой сети
async function j(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 7000);
    try {
      const r = await fetch(url, { signal: c.signal });
      if (r.status === 404) return null;
      if (r.ok) return await r.json();
    } catch { /* повторим */ } finally { clearTimeout(t); }
    await new Promise((r) => setTimeout(r, 600));
  }
  return undefined;
}

function pack(r) {
  if (!r) return null;
  if (r.instrumental) return { synced: [], plain: null, instrumental: true, id: r.id };
  const synced = r.syncedLyrics ? parseLRC(r.syncedLyrics) : [];
  if (synced.length) return { synced, plain: r.plainLyrics || null, id: r.id, dur: r.duration || 0, name: `${r.artistName} — ${r.trackName}` };
  if (r.plainLyrics) return { synced: [], plain: r.plainLyrics, id: r.id, name: `${r.artistName} — ${r.trackName}` };
  return null;
}

const C2L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const lat = (s) => norm(s).replace(/[а-яё]/g, (c) => C2L[c] ?? c);
function score(x, artist, title, dur) {
  let s = 0;
  const xa = norm(x.artistName), xt = norm(x.trackName), a = norm(artist), t = norm(title);
  if (a && (xa === a || xa.includes(a) || a.includes(xa) || (lat(x.artistName) && lat(x.artistName) === lat(artist)))) s += 4;
  // залито как «Название - Исполнитель» от чужого аккаунта — исполнитель внутри названия
  else if (a && a.length >= 3 && xt.includes(a)) { s += 3.5; if (t && xt.replace(a, '').includes(t)) s += 1; }
  if (t && xt === t) s += 4; else if (t && (xt.includes(t) || t.includes(xt))) s += 2;
  if (x.syncedLyrics) s += 2; else if (x.plainLyrics) s += 0.5;
  if (dur && x.duration) { const d = Math.abs(x.duration - dur); s += d <= 3 ? 2 : d <= 10 ? 1 : d <= 25 ? 0 : -1.5; }
  if (x.instrumental) s -= 1;
  return s;
}

let lastCandidates = new Map(); // id трека → варианты, чтобы пользователь мог выбрать другой

export async function getLyrics(track, { force = false } = {}) {
  const key = KEY + track.id;
  const pick = LS.get('lyrpick:' + track.id, null);
  if (!force) {
    const c = LS.get(key, undefined);
    if (c && c.found) return c.found;
    if (c && !c.found && Date.now() - c.at < NEG_TTL && !pick) return null;
  }
  if (pick) {
    const r = await j(`${API}/get/${pick}`);
    const p = pack(r); if (p) { LS.set(key, { found: p, at: Date.now() }); return p; }
  }
  const dur = Math.round(track.fullDuration || (track.preview ? 0 : track.duration) || 0);
  let netFail = false, pool = [];
  // все способы поиска для варианта названия — параллельно (быстро даже в плохой сети)
  for (const [artist, title] of variants(track)) {
    const urls = [
      `${API}/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}${dur ? `&duration=${dur}` : ''}`,
      `${API}/search?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`,
      `${API}/search?q=${encodeURIComponent(`${artist} ${title}`)}`,
      `${API}/search?track_name=${encodeURIComponent(title)}`,
    ];
    const res = await Promise.all(urls.map(j));
    res.forEach((r) => {
      if (r === undefined) netFail = true;
      else if (Array.isArray(r)) pool.push(...r.slice(0, 15));
      else if (r && (r.syncedLyrics || r.plainLyrics || r.instrumental)) pool.push(r);
    });
    if (pool.some((x) => score(x, artist, title, dur) >= 10)) break;
  }
  const [a0, t0] = variants(track)[0] || ['', ''];
  const seen = new Set();
  const ranked = pool.filter((x) => x && !seen.has(x.id) && seen.add(x.id) && (x.syncedLyrics || x.plainLyrics || x.instrumental))
    .map((x) => [score(x, a0, t0, dur), x]).sort((p, q) => q[0] - p[0]);
  lastCandidates.set(track.id, ranked.slice(0, 12).map(([, x]) => ({ id: x.id, name: `${x.artistName} — ${x.trackName}`, synced: !!x.syncedLyrics, dur: x.duration })));
  const best = ranked.find(([s]) => s >= 4);
  const found = best ? pack(best[1]) : null;
  if (found) LS.set(key, { found, at: Date.now() });
  else if (!netFail) LS.set(key, { found: null, at: Date.now() });
  return found || (netFail ? { error: true } : null);
}

export const candidates = (id) => lastCandidates.get(id) || [];
export function choose(trackId, lyricsId) { LS.set('lyrpick:' + trackId, lyricsId); LS.set(KEY + trackId, undefined); }
export const getOffset = (id) => LS.get('lyroff:' + id, 0);
export const setOffset = (id, v) => LS.set('lyroff:' + id, Math.round(v * 10) / 10);
