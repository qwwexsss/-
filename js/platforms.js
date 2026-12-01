// Площадки: выбор «где искать», чарты каждой площадки, вход в Spotify и ключи SoundCloud.
// Музыка всегда играет внутри Sona: SoundCloud и YouTube — их официальными плеерами, остальное — полной версией,
// найденной на Audius / SoundCloud / YouTube, или отрывком.
import { settings, saveSettings, LS } from './store.js';
import { deezer, audius, itunes, jsonp } from './sources.js';
import { yt } from './youtube.js';
import { searchSC } from './soundcloud.js';

export const PLATS = [
  { id: 'all', name: 'Все площадки', short: 'Все', color: '#151f28', note: 'ищет везде сразу' },
  { id: 'soundcloud', name: 'SoundCloud', short: 'SC', color: '#ff5500', note: 'целиком' },
  { id: 'youtube', name: 'YouTube Music', short: 'YT', color: '#ff0033', note: 'целиком', need: 'yt' },
  { id: 'spotify', name: 'Spotify', short: 'Sp', color: '#1db954', note: 'поиск по каталогу Spotify', need: 'spotify' },
  { id: 'itunes', name: 'Apple Music', short: 'Am', color: '#fa2d48', note: 'каталог Apple' },
  { id: 'deezer', name: 'Deezer', short: 'Dz', color: '#a238ff', note: 'каталог Deezer' },
  { id: 'audius', name: 'Audius', short: 'Au', color: '#cc0fe0', note: 'целиком, независимые артисты' },
  { id: 'local', name: 'Мои файлы', short: 'Ф', color: '#6f8ea4', note: 'на этом iPhone' },
];
export const CLOSED = [
  ['Яндекс Музыка', 'не даёт другим приложениям искать и играть свою музыку — её песни находятся через SoundCloud и YouTube'],
  ['LANE', 'закрытое приложение без доступа для других плееров'],
];
export const platOf = (id) => PLATS.find((p) => p.id === id) || PLATS[0];
export const SRC_NAME = { soundcloud: 'SoundCloud', youtube: 'YouTube', deezer: 'Deezer', itunes: 'Apple Music', audius: 'Audius', spotify: 'Spotify', local: 'Мои файлы', jamendo: 'Jamendo', offline: 'Скачано' };
export const ready = (p) => !p.need || (p.need === 'yt' ? yt.hasKey() : p.need === 'spotify' ? spotify.connected() : true);

// ───────── Spotify: вход своим аккаунтом (PKCE, без секрета) ─────────
const SP_AUTH = 'https://accounts.spotify.com';
export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const spotify = {
  connected: () => !!LS.get('sptok', null)?.refresh || !!LS.get('sptok', null)?.access,
  async login() {
    const id = settings.spotifyId?.trim(); if (!id) throw new Error('Сначала вставьте Client ID');
    const ver = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const ch = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
    LS.set('spver', ver);
    const q = new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: redirectUri(), code_challenge_method: 'S256', code_challenge: ch, scope: 'user-top-read user-library-read playlist-read-private user-read-recently-played' });
    location.href = `${SP_AUTH}/authorize?${q}`;
  },
  // вызывается при запуске: если вернулись из Spotify с ?code=
  async finish() {
    const u = new URL(location.href), code = u.searchParams.get('code');
    if (!code || !LS.get('spver', null)) return false;
    history.replaceState(null, '', redirectUri());
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), client_id: settings.spotifyId.trim(), code_verifier: LS.get('spver', '') });
    const r = await fetch(`${SP_AUTH}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json(); LS.set('spver', null);
    if (!j.access_token) throw new Error(j.error_description || 'Spotify не пустил');
    LS.set('sptok', { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
    return true;
  },
  logout() { LS.set('sptok', null); },
  async token() {
    const t = LS.get('sptok', null); if (!t) return null;
    if (Date.now() < t.exp) return t.access;
    const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: settings.spotifyId.trim() });
    const r = await fetch(`${SP_AUTH}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    const j = await r.json(); if (!j.access_token) { LS.set('sptok', null); return null; }
    LS.set('sptok', { access: j.access_token, refresh: j.refresh_token || t.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 });
    return j.access_token;
  },
  async api(path) {
    const tk = await this.token(); if (!tk) throw new Error('Spotify: войдите заново');
    const r = await fetch('https://api.spotify.com/v1' + path, { headers: { Authorization: 'Bearer ' + tk } });
    if (!r.ok) throw new Error('Spotify ' + r.status);
    return r.json();
  },
  map: (t) => ({ id: 'spotify:' + t.id, src: 'spotify', spid: t.id, title: t.name, artist: (t.artists || []).map((a) => a.name).join(', '), album: t.album?.name, cover: t.album?.images?.[0]?.url || null,
    duration: 30, fullDuration: Math.round((t.duration_ms || 0) / 1000), preview: true, explicit: !!t.explicit, rank: (t.popularity || 0) * 10000, url: t.preview_url || null }),
  async search(q, n = 25) { const j = await this.api(`/search?type=track&limit=${Math.min(50, n)}&q=${encodeURIComponent(q)}`); return (j.tracks?.items || []).map(this.map); },
  async top() { const j = await this.api('/me/top/tracks?limit=30&time_range=short_term'); return (j.items || []).map(this.map); },
  async liked() { const j = await this.api('/me/tracks?limit=50'); return (j.items || []).map((x) => this.map(x.track)); },
  async topArtists() { const j = await this.api('/me/top/artists?limit=20&time_range=medium_term'); return (j.items || []).map((a) => a.name); },
};

// ───────── SoundCloud с вашими ключами разработчика: полный официальный поиск ─────────
export const scApi = {
  has: () => !!(settings.scId?.trim() && settings.scSecret?.trim()),
  async token() {
    const t = LS.get('sctok', null);
    if (t && Date.now() < t.exp) return t.access;
    // официально: client_id и client_secret через HTTP Basic, токен живёт ~1 час (лимит выдачи — бережём, кэшируем)
    const basic = btoa(`${settings.scId.trim()}:${settings.scSecret.trim()}`);
    const r = await fetch('https://secure.soundcloud.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json; charset=utf-8', Authorization: 'Basic ' + basic }, body: new URLSearchParams({ grant_type: 'client_credentials' }) });
    const j = await r.json(); if (!j.access_token) throw new Error('SoundCloud: ключи не подошли');
    LS.set('sctok', { access: j.access_token, exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000 });
    return j.access_token;
  },
  async search(q, n = 30) {
    const tk = await this.token();
    const r = await fetch(`https://api.soundcloud.com/tracks?q=${encodeURIComponent(q)}&limit=${n}&access=playable`, { headers: { Authorization: 'OAuth ' + tk, Accept: 'application/json; charset=utf-8' } });
    if (!r.ok) throw new Error('SoundCloud ' + r.status);
    const j = await r.json(); const list = Array.isArray(j) ? j : j.collection || [];
    return list.filter((x) => x.permalink_url && x.streamable !== false).map((x) => ({
      id: 'sc:' + x.permalink_url, src: 'soundcloud', sc: x.permalink_url, title: x.title, artist: x.user?.username || '', cover: (x.artwork_url || x.user?.avatar_url || '').replace('-large', '-t500x500') || null,
      duration: Math.round((x.duration || 0) / 1000), plays: x.playback_count || 0, preview: false,
    }));
  },
  async check() { await this.token(); return true; },
};

// Поиск на SoundCloud: с ключами — официальный, без ключей — по страницам исполнителей
export async function scSearch(q, n = 30) {
  if (scApi.has()) { try { return await scApi.search(q, n); } catch { /* ниже — без ключей */ } }
  return searchSC(q, n);
}

// ───────── Чарты площадок ─────────
const chartCache = new Map();
async function appleChart() {
  const r = await fetch('https://itunes.apple.com/ru/rss/topsongs/limit=40/json');
  const j = await r.json();
  return (j.feed?.entry || []).map((e) => ({ title: e['im:name']?.label, artist: e['im:artist']?.label })).filter((x) => x.title);
}
async function ytChart() {
  if (!yt.hasKey()) return [];
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&chart=mostPopular&videoCategoryId=10&regionCode=RU&maxResults=30&key=${encodeURIComponent(settings.ytKey.trim())}`);
  const j = await r.json();
  return (j.items || []).map((v) => {
    const raw = v.snippet.title, m = raw.split(/\s[-–—]\s/);
    return { id: 'yt:' + v.id, src: 'youtube', ytIds: [v.id], title: (m.length >= 2 ? m.slice(1).join(' - ') : raw).replace(/\((official|lyric|audio|video|клип|премьера)[^)]*\)/gi, '').trim(), artist: m.length >= 2 ? m[0].trim() : v.snippet.channelTitle, cover: v.snippet.thumbnails?.high?.url, duration: 0 };
  });
}
// названия → треки Deezer (чтобы были обложки и отрывки; целиком найдутся при нажатии)
async function resolveNames(list, n = 25) {
  const out = await Promise.all(list.slice(0, n).map(async (x) => { const r = await deezer.search(`${x.artist} ${x.title}`, { limit: 1 }).catch(() => []); return r[0] ? { ...r[0], found: 'Apple Music' } : null; }));
  return out.filter(Boolean);
}
export async function chartOf(id, tasteNames = []) {
  const k = id + '|' + tasteNames.join(',');
  const c = chartCache.get(k); if (c && Date.now() - c.at < 15 * 60000) return c;
  let title = 'Чарт', items = [];
  try {
    if (id === 'soundcloud') {
      title = 'Твои артисты на SoundCloud';
      const lists = await Promise.all(tasteNames.slice(0, 4).map((n) => scSearch(n, 15).catch(() => [])));
      const L = lists.map((l) => l.slice()); while (L.some((l) => l.length)) for (const l of L) if (l.length) items.push(l.shift());
      if (!items.length) { title = 'Популярное на SoundCloud'; items = await scSearch('remix', 30).catch(() => []); }
    } else if (id === 'youtube') { title = 'Чарт YouTube Music · Россия'; items = await ytChart(); }
    else if (id === 'spotify') { title = 'Твой топ в Spotify'; items = await spotify.top(); if (!items.length) { title = 'Любимые в Spotify'; items = await spotify.liked(); } }
    else if (id === 'itunes') { title = 'Чарт Apple Music · Россия'; items = await resolveNames(await appleChart()); }
    else if (id === 'audius') { title = 'В тренде на Audius'; items = await audius.trending({ time: 'week', limit: 30 }); }
    else { title = 'Чарт Deezer'; items = await deezer.chart(30); }
  } catch { items = []; }
  const res = { at: Date.now(), title, items };
  if (items.length) chartCache.set(k, res);
  return res;
}
export { jsonp, itunes };
