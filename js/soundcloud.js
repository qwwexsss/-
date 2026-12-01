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
const trackCache = LS.get('sctracks', {});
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
  } catch { /* нет связи — не запоминаем */ return null; }
  trackCache[key] = found; LS.set('sctracks', Object.fromEntries(Object.entries(trackCache).slice(-600)));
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
