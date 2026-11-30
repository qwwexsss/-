// Тексты песен: LRCLIB (открытая база, синхронные тексты, без рекламы и ключей).
import { LS } from './store.js';

const API = 'https://lrclib.net/api';

function cleanTitle(t) {
  return t
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(feat|ft)\.?\s.*$/i, ' ')
    .replace(/[-–—]\s*(original|extended|radio|club|vip|remix|edit|mix|bootleg|flip).*$/i, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function parseLRC(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const line = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) lines.push({ t: parseInt(m[1], 10) * 60 + parseFloat(m[2]), text: line });
  }
  return lines.sort((a, b) => a.t - b.t);
}

async function j(url) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 9000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; } finally { clearTimeout(t); }
}

function pack(r) {
  if (!r) return null;
  const synced = r.syncedLyrics ? parseLRC(r.syncedLyrics) : [];
  if (synced.length) return { synced, plain: r.plainLyrics || null };
  if (r.plainLyrics) return { synced: [], plain: r.plainLyrics };
  return null;
}

export async function getLyrics(track) {
  const key = 'lyr:' + track.id;
  const cached = LS.get(key, undefined);
  if (cached !== undefined) return cached;

  const title = cleanTitle(track.title || '');
  const artist = (track.artist || '').replace(/\b(feat|ft)\.?\s.*$/i, '').trim();
  const dur = Math.round(track.fullDuration || track.duration || 0);
  let found = null;

  if (title && artist) {
    found = pack(await j(`${API}/get?track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}${dur ? `&duration=${dur}` : ''}`));
  }
  if (!found && title) {
    for (const q of [`track_name=${encodeURIComponent(title)}&artist_name=${encodeURIComponent(artist)}`, `q=${encodeURIComponent(`${artist} ${title}`.trim())}`, `q=${encodeURIComponent(title)}`]) {
      const list = await j(`${API}/search?${q}`);
      if (Array.isArray(list) && list.length) {
        const ok = list.filter((x) => !x.instrumental && (!dur || Math.abs((x.duration || 0) - dur) <= 10));
        const best = ok.find((x) => x.syncedLyrics) || ok[0];
        found = pack(best);
        if (found) break;
      }
    }
  }
  // кэшируем и «нет текста», чтобы не дёргать сеть повторно
  try { LS.set(key, found); } catch { /* ignore */ }
  return found;
}
