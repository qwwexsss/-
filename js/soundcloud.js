// SoundCloud: полные треки через официальный встраиваемый плеер (Widget API), без ключей.
// Находим страницу артиста по имени (oEmbed) и играем ссылки на треки/плейлисты целиком.
import { bus, LS } from './store.js';
import { isIOS } from './util.js';

const enc = encodeURIComponent;
const nrm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
const C2L = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const lat = (s) => String(s).toLowerCase().replace(/[а-яё]/g, (c) => C2L[c] ?? c);

export async function oembed(url) {
  const r = await fetch(`https://soundcloud.com/oembed?format=json&url=${enc(url)}`);
  if (!r.ok) return null;
  const d = await r.json();
  const m = String(d.html || '').match(/url=([^&"]+)/);
  return { title: d.title, author: d.author_name, cover: d.thumbnail_url, api: m ? decodeURIComponent(m[1]) : null, url };
}

// Страница артиста на SoundCloud: пробуем варианты адреса и проверяем, что имя совпадает
const userCache = LS.get('scusers', {});
// все подходящие страницы (официальная часто не первая: cupsize / cupsizemusic / cup-size …)
const allCache = {};
export async function findArtists(name) {
  const key = nrm(name);
  if (allCache[key]) return allCache[key];
  const b = lat(name).replace(/&/g, 'and'), j = b.replace(/[^a-z0-9]+/g, ''), d = b.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const slugs = [...new Set([j, d, b.replace(/[^a-z0-9]+/g, '_'), j + 'music', j + 'official', d + '-music', j + 'band', 'its' + j, 'the' + j])].filter((s) => s.length >= 2);
  const res = await Promise.all(slugs.map(async (s) => { try { const o = await oembed('https://soundcloud.com/' + s); return o && (nrm(o.title) === key || nrm(o.title) === nrm(lat(name)) || nrm(lat(o.title)) === nrm(lat(name))) ? { url: 'https://soundcloud.com/' + s, name: o.title, cover: o.cover } : null; } catch { return null; } }));
  return (allCache[key] = res.filter(Boolean));
}
export async function findArtist(name) {
  const key = nrm(name);
  if (key in userCache) return userCache[key];
  const base = lat(name).replace(/&/g, 'and');
  const slugs = [...new Set([base.replace(/[^a-z0-9]+/g, ''), base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), base.replace(/[^a-z0-9]+/g, '_'), base.replace(/[^a-z0-9]+/g, '') + 'music', base.replace(/[^a-z0-9]+/g, '') + 'official'])].filter((s) => s.length >= 2).slice(0, 5);
  let found = null;
  for (const s of slugs) {
    try {
      const o = await oembed('https://soundcloud.com/' + s);
      if (o && (nrm(o.title) === key || nrm(o.title) === nrm(lat(name)) || nrm(lat(o.title)) === nrm(lat(name)))) { found = { url: 'https://soundcloud.com/' + s, name: o.title, cover: o.cover }; break; }
    } catch { /* следующий вариант */ }
  }
  userCache[key] = found; LS.set('scusers', userCache);
  return found;
}

// Песня на SoundCloud: страница артиста + адрес трека по названию, проверяем через oEmbed
const trackCache = LS.get('sctracks2', {});
const cleanT = (t) => String(t || '').replace(/\((feat|ft|prod)[^)]*\)|\[[^\]]*\]/gi, ' ').replace(/\b(feat|ft)\.?\s.*$/i, ' ').replace(/\s+/g, ' ').trim();
export async function findTrack(artist, title) {
  const key = nrm(artist) + '|' + nrm(title);
  if (key in trackCache) return trackCache[key];
  let found = null;
  try {
    const a = await findArtist(String(artist).split(/,|&| feat\.?| ft\.?| x /i)[0].trim());
    if (a) {
      const base = lat(cleanT(title)).replace(/&/g, 'and');
      const slugs = [...new Set([base.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), lat(cleanT(title).replace(/\(.*?\)/g, '')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')])].filter((x) => x.length >= 2).slice(0, 2);
      for (const sl of slugs) {
        const url = a.url + '/' + sl;
        const o = await oembed(url).catch(() => null);
        const want = nrm(lat(cleanT(title))), got = nrm(lat(o?.title || ''));
        if (o && want && (got.includes(want.slice(0, 8)) || want.includes(got.slice(0, 8)))) { found = { url, title: o.title, cover: o.cover }; break; }
      }
    }
    // адрес не угадали — ищем название в списке треков исполнителя (страница, где их больше всего)
    if (!found) {
      const pages = (await findArtists(String(artist).split(/,|&| feat\.?| ft\.?| x /i)[0].trim()).catch(() => [])).slice(0, 2);
      const lists = await Promise.all(pages.map((pg) => pageTracks(pg.url + '/tracks', 50).catch(() => [])));
      const want = nrm(lat(cleanT(title).replace(/\(.*?\)/g, '')));
      const all = lists.flat();
      const hit = want.length >= 2 && (all.find((x) => nrm(lat(cleanT(x.title).replace(/\(.*?\)|\[.*?\]|#\S+/g, ''))) === want)
        || all.find((x) => { const xt = nrm(lat(x.title)); return xt.startsWith(want) || (want.length >= 4 && xt.includes(want)); }));
      if (hit) found = { url: hit.sc, title: hit.title, cover: hit.cover };
    }
  } catch { /* нет связи — не запоминаем */ return null; }
  trackCache[key] = found; LS.set('sctracks2', Object.fromEntries(Object.entries(trackCache).slice(-600)));
  return found;
}

// ---- проигрыватель ----
let apiP = null;
function loadApi() {
  if (apiP) return apiP;
  apiP = new Promise((res, rej) => {
    if (window.SC?.Widget) { res(window.SC); return; }
    const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
    s.onload = () => res(window.SC); s.onerror = () => { apiP = null; rej(new Error('SoundCloud не загрузился')); };
    document.head.appendChild(s);
  });
  return apiP;
}

// Все треки страницы на SoundCloud — через скрытый официальный виджет (getSounds)
const listCache = new Map();
export async function pageTracks(url, max = 40) {
  if (listCache.has(url) && Date.now() - listCache.get(url).at < 30 * 60000) return listCache.get(url).list;
  const SC = await loadApi();
  return new Promise((res) => {
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:300px;height:300px;opacity:0;pointer-events:none';
    f.src = `https://w.soundcloud.com/player/?url=${enc(url)}&auto_play=false&visual=false&show_comments=false&hide_related=true`;
    document.body.appendChild(f);
    const w = SC.Widget(f);
    let finished = false;
    const finish = (sounds) => {
      if (finished) return; finished = true; clearTimeout(to); f.remove();
      const list = (sounds || []).filter((x) => x && x.permalink_url && x.title && x.streamable !== false).slice(0, max).map((x) => ({
        id: 'sc:' + x.permalink_url, src: 'soundcloud', sc: x.permalink_url, title: x.title, artist: x.user?.username || '',
        cover: (x.artwork_url || x.user?.avatar_url || '').replace('-large', '-t500x500') || null, duration: Math.round((x.duration || x.full_duration || 0) / 1000), plays: x.playback_count || 0, preview: false,
      }));
      listCache.set(url, { at: Date.now(), list }); res(list);
    };
    const to = setTimeout(() => { try { w.getSounds(finish); } catch { finish([]); } setTimeout(() => finish([]), 1500); }, 9000);
    w.bind(SC.Widget.Events.READY, () => {
      // список догружается порциями — опрашиваем, пока число треков не перестанет расти
      let last = -1, same = 0, n = 0;
      const poll = () => { try { w.getSounds((a) => { const c = (a || []).filter((x) => x && x.title).length; n++; if (c === last && c > 0) same++; else same = 0; last = c; if (same >= 2 || c >= max || n > 12) finish(a); else setTimeout(poll, 700); }); } catch { finish([]); } };
      setTimeout(poll, 600);
    });
  });
}
// Поиск на SoundCloud: страница исполнителя по запросу → его треки
export async function searchSC(q, max = 30) {
  const words = String(q).trim().split(/\s+/);
  // сначала весь запрос как имя, потом первые 1–2 слова (запрос «Артист песня»)
  const tries = [...new Set([q, words.slice(0, 2).join(' '), words[0]])].filter((x) => x && x.length >= 2).slice(0, 3);
  for (const name of tries) {
    const pages = (await findArtists(name).catch(() => [])).slice(0, 3);
    if (!pages.length) continue;
    // берём страницу, где больше треков — обычно это официальная
    const lists = await Promise.all(pages.map((a) => pageTracks(a.url + '/tracks', max).catch(() => [])));
    const list = lists.sort((x, y) => y.length - x.length)[0] || [];
    if (!list.length) continue;
    const rest = words.slice(name.split(/\s+/).length).map((w) => nrm(lat(w))).filter(Boolean);
    if (!rest.length) return list;
    const hit = list.filter((t) => rest.every((w) => nrm(lat(t.title)).includes(w)));
    return hit.length ? [...hit, ...list.filter((t) => !hit.includes(t))] : list;
  }
  return [];
}

export class SCBackend {
  constructor(hostId) { this.host = document.getElementById(hostId); this.w = null; this.playing = false; this.state = -1; this._t = 0; this._d = 0; this.unlocked = false; this.vol = 100; }
  async load(url, autoplay = true, { radio = false } = {}) {
    const req = this.req = (this.req || 0) + 1;
    this.radio = radio; this.playing = false; this.state = -1; this._t = 0; this._d = 0;
    const SC = await loadApi();
    if (req !== this.req) return;
    this.host.innerHTML = '';
    const f = document.createElement('iframe');
    f.allow = 'autoplay; encrypted-media'; f.width = '100%'; f.height = '100%'; f.style.border = '0';
    const auto = autoplay && (this.unlocked || !isIOS);
    f.src = `https://w.soundcloud.com/player/?url=${enc(url)}&auto_play=${auto}&visual=true&show_comments=false&show_teaser=false&hide_related=true&show_reposts=false`;
    this.host.appendChild(f);
    const w = this.w = SC.Widget(f);
    w.bind(SC.Widget.Events.READY, () => {
      if (req !== this.req) return;
      w.setVolume(this.vol);
      if (autoplay) { if (auto) w.play(); clearTimeout(this.tapT); this.tapT = setTimeout(() => { if (!this.playing) bus.emit('yt:needtap'); }, auto ? 3500 : 300); }
    });
    w.bind(SC.Widget.Events.PLAY, () => { if (req !== this.req) return; this.unlocked = true; this.playing = true; this.state = 1; clearTimeout(this.tapT); bus.emit('yt:started'); bus.emit('audio:playing'); bus.emit('audio:state'); });
    w.bind(SC.Widget.Events.PAUSE, () => { if (req !== this.req) return; this.playing = false; this.state = 2; bus.emit('audio:state'); });
    w.bind(SC.Widget.Events.FINISH, () => {
      if (req !== this.req) return;
      if (this.radio) { w.getCurrentSoundIndex((i) => w.getSounds((s) => { if (i < s.length - 1) w.next(); else { this.playing = false; bus.emit('audio:ended'); } })); return; }
      this.playing = false; bus.emit('audio:state'); bus.emit('audio:ended');
    });
    w.bind(SC.Widget.Events.ERROR, () => { if (req !== this.req) return; this.playing = false; bus.emit('yt:error', 'sc'); });
    w.bind(SC.Widget.Events.PLAY_PROGRESS, (e) => { if (req === this.req) this._t = (e.currentPosition || 0) / 1000; });
    clearInterval(this.poll);
    this.poll = setInterval(() => { if (this.w && req === this.req) this.w.getDuration((d) => { this._d = (d || 0) / 1000; }); }, 1500);
  }
  play() { try { this.w?.play(); } catch { /* */ } }
  pause() { try { this.w?.pause(); } catch { /* */ } }
  stop() { this.req = (this.req || 0) + 1; clearTimeout(this.tapT); clearInterval(this.poll); try { this.w?.pause(); } catch { /* */ } this.playing = false; if (this.host) this.host.innerHTML = ''; this.w = null; }
  seek(t) { try { this.w?.seekTo(t * 1000); this._t = t; } catch { /* */ } }
  get time() { return this._t; }
  get duration() { return this._d; }
  get loaded() { return this._d; }
  get videoId() { return ''; }
  setVolume(v) { this.vol = Math.round(v * 100); try { this.w?.setVolume(this.vol); } catch { /* */ } }
  setRate() { /* у SoundCloud нет смены скорости */ }
}
