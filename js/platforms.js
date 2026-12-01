// Площадки: выбор «где искать», чарты каждой площадки, вход в Spotify и ключи SoundCloud.
// Музыка всегда играет внутри Sona: SoundCloud и YouTube — их официальными плеерами, остальное — полной версией,
// найденной на Audius / SoundCloud / YouTube, или отрывком.
import { settings, saveSettings, LS } from './store.js';
import { deezer, audius, itunes, jsonp } from './sources.js';
import { yt } from './youtube.js';
import { searchSC } from './soundcloud.js';

// Логотипы площадок (упрощённые знаки, чтобы сразу было видно, откуда песня)
export const LOGO = {
  all: '<svg viewBox="0 0 24 24"><circle cx="7" cy="7" r="4.2" fill="#ff5500"/><circle cx="17" cy="7" r="4.2" fill="#1db954"/><circle cx="7" cy="17" r="4.2" fill="#fa2d48"/><circle cx="17" cy="17" r="4.2" fill="#a238ff"/></svg>',
  soundcloud: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#ff5500"/><path fill="#fff" d="M4.2 15.6v-3.1M5.7 15.6v-4M7.2 15.6v-4.6" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/><path fill="#fff" d="M8.6 15.8V9.6c.7-.6 1.7-1 2.8-1 2.3 0 4.1 1.7 4.4 3.9.3-.1.7-.2 1-.2 1.5 0 2.8 1.2 2.8 2.7S18.4 16 16.9 16H8.8a.2.2 0 0 1-.2-.2z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#ff0033"/><rect x="5" y="7.5" width="14" height="9" rx="2.6" fill="#fff"/><path d="m10.6 9.9 3.6 2.1-3.6 2.1z" fill="#ff0033"/></svg>',
  spotify: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1db954"/><path d="M6.4 9.2c3.8-1.1 8-.8 11.3 1M7 12.3c3.1-.9 6.6-.6 9.3.9M7.6 15.2c2.5-.7 5.2-.5 7.4.7" fill="none" stroke="#0b0b0b" stroke-width="1.7" stroke-linecap="round"/></svg>',
  itunes: '<svg viewBox="0 0 24 24"><defs><linearGradient id="amg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb5c74"/><stop offset="1" stop-color="#fa233b"/></linearGradient></defs><rect width="24" height="24" rx="6" fill="url(#amg)"/><path d="M15.8 5.6v9.1a2.2 2.2 0 1 1-1.4-2V8.1l-4.6 1v6.9a2.2 2.2 0 1 1-1.4-2V7.6z" fill="#fff"/></svg>',
  deezer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#a238ff"/><path d="M5.5 16.5h2.2M8.9 16.5h2.2M12.3 16.5h2.2M15.7 16.5h2.2M12.3 14h2.2M15.7 14h2.2M8.9 14h2.2M15.7 11.5h2.2M12.3 11.5h2.2M15.7 9h2.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
  audius: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#cc0fe0"/><path d="m12 6.3 5.6 9.9H6.4z" fill="none" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><circle cx="12" cy="13" r="1.4" fill="#fff"/></svg>',
  local: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#6f8ea4"/><path d="M14.5 7v7.4a2 2 0 1 1-1.3-1.9V7h3.2" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  closed: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="currentColor" opacity=".15"/><path d="M8 12h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
};
export const SRC_LOGO = { soundcloud: 'soundcloud', youtube: 'youtube', deezer: 'deezer', itunes: 'itunes', audius: 'audius', spotify: 'spotify', local: 'local' };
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
  ['Яндекс Музыка', 'искать снаружи нельзя; вставь ссылку на песню — заиграет плеер Яндекса, а Sona найдёт её целиком на других площадках'],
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
