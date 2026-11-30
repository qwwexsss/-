// Источники музыки. Каждый источник — объект с search(); поиск идёт по всем сразу и результаты смешиваются.
import { settings } from './store.js';
import { files } from './files.js';

const AU_HOSTS = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1'];
const AU = AU_HOSTS[0];
const APP = 'app_name=MyWave';

// Если основной адрес Audius не отвечает — пробуем запасной.
async function auGet(path) {
  let last;
  for (const h of AU_HOSTS) { try { return await getJSON(h + path); } catch (e) { last = e; } }
  throw last;
}

async function getJSON(url, ms = 12000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

const okAu = (t) => t && t.is_streamable !== false && !t.is_delete && !t.is_unlisted && t.duration > 0;
function mapAu(t) {
  return {
    id: 'audius:' + t.id, src: 'audius', title: t.title, artist: t.user?.name || t.user?.handle || '—',
    cover: t.artwork?.['480x480'] || t.artwork?.['150x150'] || null,
    duration: t.duration, genre: t.genre, mood: t.mood, plays: t.play_count || 0,
    remix: !!t.remix_of?.tracks?.length || /remix|bootleg|flip|edit|mashup/i.test(t.title),
    url: `${AU}/tracks/${t.id}/stream?${APP}`,
  };
}

export const audius = {
  id: 'audius', name: 'Audius',
  async search(q, { limit = 24, offset = 0, sort } = {}) {
    const j = await auGet(`/tracks/search?query=${encodeURIComponent(q)}&limit=${limit}&offset=${offset}${sort ? `&sort_method=${sort}` : ''}&${APP}`);
    return (j.data || []).filter(okAu).map(mapAu);
  },
  async trending({ genre, time = 'week', limit = 24, offset = 0 } = {}) {
    const j = await auGet(`/tracks/trending?limit=${limit}&offset=${offset}&time=${time}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}&${APP}`);
    return (j.data || []).filter(okAu).map(mapAu);
  },
};

export const jamendo = {
  id: 'jamendo', name: 'Jamendo',
  async search(q, { limit = 20 } = {}) {
    const key = settings.jamendoKey?.trim();
    if (!key) return [];
    const u = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(key)}&format=json&limit=${limit}&search=${encodeURIComponent(q)}&audioformat=mp32&imagesize=500&include=musicinfo`;
    const j = await getJSON(u);
    return (j.results || []).filter((t) => t.audio).map((t) => ({
      id: 'jamendo:' + t.id, src: 'jamendo', title: t.name, artist: t.artist_name, cover: t.image || t.album_image || null,
      duration: t.duration, genre: t.musicinfo?.tags?.genres?.[0], url: t.audio,
    }));
  },
};

// Apple Music / iTunes: обычный каталог (в т.ч. русский), но отдаёт только 30-секундные превью.
function storeCountry() {
  const parts = (navigator.language || 'en-US').toLowerCase().split('-');
  const c = parts[1] && /^[a-z]{2}$/.test(parts[1]) ? parts[1] : parts[0] === 'ru' ? 'ru' : 'us';
  return c;
}
export const itunes = {
  id: 'itunes', name: 'Apple',
  async search(q, { limit = 20 } = {}) {
    const u = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&country=${storeCountry()}&limit=${limit}`;
    let j;
    try { j = await getJSON(u); } catch { await new Promise((r) => setTimeout(r, 900)); j = await getJSON(u); } // Apple иногда отвечает 403 — один повтор
    return (j.results || []).filter((r) => r.previewUrl).map((r) => ({
      id: 'itunes:' + r.trackId, src: 'itunes', title: r.trackName, artist: r.artistName, album: r.collectionName,
      cover: (r.artworkUrl100 || '').replace('100x100bb', '600x600bb') || null,
      duration: 30, fullDuration: Math.round((r.trackTimeMillis || 0) / 1000), preview: true, genre: r.primaryGenreName, url: r.previewUrl,
    }));
  },
};

export const SRC_LABEL = { audius: 'Audius', jamendo: 'Jamendo', itunes: 'Apple · 30 с', local: 'Файл', offline: 'Офлайн' };

export async function searchAll(q, { limit = 24 } = {}) {
  const s = settings.sources;
  const jobs = [];
  if (s.local) jobs.push(['local', files.search(q)]);
  if (s.audius) jobs.push(['audius', audius.search(q, { limit })]);
  if (s.itunes) jobs.push(['itunes', itunes.search(q, { limit: 15 })]);
  if (s.jamendo && settings.jamendoKey) jobs.push(['jamendo', jamendo.search(q, { limit: 12 })]);
  const settled = await Promise.allSettled(jobs.map((j) => j[1]));
  const lists = [], errors = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') lists.push(r.value);
    else errors.push(jobs[i][0]);
  });
  // «по кругу»: не даём одному источнику забить всю выдачу; свои файлы идут первыми
  const out = [], seen = new Set();
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) {
    const t = l[i];
    if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); }
  }
  return { items: out, errors };
}
