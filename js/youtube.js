// Полные песни через официальный проигрыватель YouTube (IFrame API).
// Поиск видео — YouTube Data API v3 с бесплатным ключом пользователя. Найденное кэшируется,
// чтобы не тратить дневной лимит (≈100 поисков в сутки) на повторы.
import { LS, settings, bus } from './store.js';
import { isIOS } from './util.js';

const API = 'https://www.googleapis.com/youtube/v3/search';
const enc = encodeURIComponent;
let cache = LS.get('ytmap4', {});
const bad = new Set(LS.get('ytbad', []));   // видео, которые не запустились — больше не пробуем

const primary = (a) => String(a || '').split(/,|&| feat\.?| ft\.?| x /i)[0].trim();
const cleanTitle = (t) => String(t || '').replace(/\((feat|ft)[^)]*\)/gi, '').replace(/\s+/g, ' ').trim();
const low = (s) => String(s || '').toLowerCase();

async function apiSearch(q, key, max = 6, music = true) {
  // videoCategoryId=10 — только раздел «Музыка», без роликов про что угодно
  const r = await fetch(`${API}?part=snippet&type=video&videoEmbeddable=true&videoSyndicated=true${music ? '&videoCategoryId=10' : ''}&maxResults=${max}&q=${enc(q)}&key=${enc(key)}`);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const reason = j.error?.errors?.[0]?.reason || '';
    const msg = reason === 'quotaExceeded' ? 'на сегодня закончился лимит поиска YouTube (обновится завтра)'
      : reason === 'keyInvalid' || r.status === 400 ? 'ключ YouTube не подходит'
      : r.status === 403 ? 'ключ YouTube не разрешён: включи «YouTube Data API v3» в Google Cloud'
      : 'YouTube не ответил';
    const e = new Error(msg); e.reason = reason; throw e;
  }
  return j.items || [];
}

export function markBad(id) { if (!id) return; bad.add(id); LS.set('ytbad', [...bad].slice(-800)); }
// запомнить, какое видео реально заиграло, — в следующий раз сразу его
export function markGood(key, id) {
  if (!key || !id || !cache[key]) return;
  cache[key] = [id, ...cache[key].filter((x) => x !== id)];
  LS.set('ytmap4', cache);
}
export const trackKeyYT = (track) => low(primary(track.artist) + ' — ' + cleanTitle(track.title));

// Проверка роликов: категория «Музыка» (10) и длительность. Без проверки ролик не берём.
async function details(ids, key) {
  const out = {};
  if (!ids.length) return out;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet&id=${ids.join(',')}&key=${enc(key)}`);
  const j = await r.json();
  for (const v of j.items || []) {
    const m = String(v.contentDetails?.duration || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    out[v.id] = { dur: m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0, cat: v.snippet?.categoryId, live: v.snippet?.liveBroadcastContent !== 'none' };
  }
  return out;
}
// Музыка с YouTube. Андеграунд часто залит не в «Музыку», а в «Развлечения» / «Люди и блоги» —
// такие ролики берём, только если по названию это песня и совпадает с запросом. Игры, спорт, новости — никогда.
const OKCAT = new Set(['10', '22', '24', '1', '2']);
const nz = (x) => String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
const musicish = (t, ch) => / - topic$/i.test(ch) || /official|audio|lyric|клип|prod|feat|ft\.|remix|ремикс|slowed|sped ?up|speed ?up|music|музык|трек|track|song|песн|\s[-–—|]\s|«|"/i.test(t);
const isSong = (d, lo = 50, hi = 720, v = null, need = []) => {
  if (!d || d.live || d.dur < lo || d.dur > hi || !OKCAT.has(d.cat)) return false;
  if (d.cat === '10') return true;
  const t = v?.snippet?.title || '', ch = v?.snippet?.channelTitle || '';
  const hay = nz(t + ' ' + ch);
  return musicish(t, ch) && need.filter((w) => w.length >= 3).every((w) => hay.includes(w));
};
export const yt = {
  hasKey: () => !!(settings.ytKey && settings.ytKey.trim()),
  async check(key) { await apiSearch('test', key, 1); return true; },
  // Поиск песен на YouTube (там есть почти всё: ремиксы, андеграунд, то, что лежит на SoundCloud и в Яндексе)
  async search(q, n = 12) {
    if (!yt.hasKey()) return [];
    const key = settings.ytKey.trim();
    const items = await apiSearch(q, key, 25, false);
    const need = String(q).split(/\s+/).map(nz).filter((w) => w.length >= 3).slice(0, 2);
    let info = {};
    try { info = await details(items.map((v) => v.id?.videoId).filter(Boolean), key); } catch { return []; }
    const durs = Object.fromEntries(Object.entries(info).map(([k, d]) => [k, d.dur]));
    const bad = /interview|интервью|reaction|реакция|обзор|review|разбор|tutorial|урок|подкаст|podcast|трейлер|trailer|фильм|movie|серия|episode|news|новости|karaoke|караоке|stream|стрим/i;
    const dec = (x) => String(x || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return items.filter((v) => v.id?.videoId && !bad.test(v.snippet?.title || '') && isSong(info[v.id.videoId], 50, 720, v, need)).slice(0, n).map((v) => {
      const raw = dec(v.snippet.title), ch = dec(v.snippet.channelTitle).replace(/ - Topic$/, '');
      const m = raw.split(/\s[-–—]\s/);
      const artist = m.length >= 2 ? m[0].trim() : ch, title = (m.length >= 2 ? m.slice(1).join(' - ') : raw).replace(/\((official|lyric|lyrics|audio|video|клип|премьера)[^)]*\)|\[(official|lyric|lyrics|audio|video)[^\]]*\]/gi, '').trim();
      return { id: 'yt:' + v.id.videoId, src: 'youtube', ytIds: [v.id.videoId], title, artist, cover: v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.medium?.url, duration: durs[v.id.videoId] || 0, plays: 0, topic: / - Topic$/.test(v.snippet.channelTitle || '') };
    });
  },
  // Песня → список подходящих видео (лучшее первым; если первое не встраивается — пробуем следующее)
  async find(track) {
    const k = trackKeyYT(track);
    if (cache[k]) { const ok = cache[k].filter((id) => !bad.has(id)); if (ok.length) return ok; }
    const artist = primary(track.artist), title = cleanTitle(track.title);
    const key = settings.ytKey.trim();
    let items = await apiSearch(`${artist} ${title}`, key, 10, false);
    const need = [nz(title).slice(0, 24), nz(artist)].filter(Boolean);
    // только музыка подходящей длины (если длина песни известна — близкая к ней)
    let info = {};
    try { info = await details(items.map((v) => v.id?.videoId).filter(Boolean), key); } catch { return []; }
    const want = track.fullDuration || (track.preview ? 0 : track.duration) || 0;
    items = items.filter((v) => { const d = info[v.id?.videoId]; return isSong(d, 40, 900, v, need.length >= 2 && d?.cat !== '10' ? [need[0]] : []) && (d.cat === '10' || nz((v.snippet?.title || '') + (v.snippet?.channelTitle || '')).includes(need[1] || '')) && (!want || Math.abs(d.dur - want) <= Math.max(20, want * 0.2)); });
    const wantLive = /live|концерт/i.test(title), wantRemix = /remix|ремикс/i.test(title);
    const scored = items.map((v, i) => {
      const t = low(v.snippet?.title), ch = low(v.snippet?.channelTitle);
      let s = -i * 0.3;
      if (ch.endsWith(' - topic')) s += 3;                 // официальный звук от лейбла
      if (/official|vevo|официальн/.test(t + ' ' + ch)) s += 1;
      if (t.includes(low(title))) s += 2;
      if (t.includes(low(artist)) || ch.includes(low(artist))) s += 2;
      if (!wantLive && /live|концерт|выступлен/.test(t)) s -= 2;
      if (!wantRemix && /remix|ремикс|slowed|speed up|nightcore|8d/.test(t)) s -= 2;
      if (/cover|кавер|karaoke|караоке|reaction|реакция|tutorial|разбор/.test(t)) s -= 3;
      if (/demo|демо|subt[ií]tul|sub español|перевод|translation|slowed|reverb/.test(t)) s -= 1.5;
      const bare = t.replace(/[^\p{L}\p{N}]+/gu, ''), want = (low(artist) + low(title)).replace(/[^\p{L}\p{N}]+/gu, '');
      if (bare === want || bare.startsWith(want)) s += 2;           // «Исполнитель - Название» без лишнего
      return [s, v.id?.videoId];
    }).filter((x) => x[1]).sort((a, b) => b[0] - a[0]);
    const ids = scored.map((x) => x[1]).filter((id) => !bad.has(id)).slice(0, 6);
    if (ids.length) {
      cache[k] = ids;
      const keys = Object.keys(cache);
      if (keys.length > 600) for (const old of keys.slice(0, keys.length - 600)) delete cache[old];
      LS.set('ytmap4', cache);
    }
    return ids;
  },
};

// ---- проигрыватель ----
let apiP = null;
function loadApi() {
  if (apiP) return apiP;
  apiP = new Promise((res, rej) => {
    if (window.YT?.Player) { res(window.YT); return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiP = null; rej(new Error('YouTube не загрузился')); };
    document.head.appendChild(s);
  });
  return apiP;
}

export class YTBackend {
  constructor(hostId) { this.hostId = hostId; this.player = null; this.ready = null; this.playing = false; this.ids = []; this.i = 0; this.state = -1; this.vol = 100; this.rate = 1; }
  ensure() {
    if (this.ready) return this.ready;
    this.ready = loadApi().then((YT) => new Promise((res) => {
      this.player = new YT.Player(this.hostId, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, controls: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, fs: 0, disablekb: 1, origin: location.origin },
        events: {
          onReady: () => { try { this.player.setVolume(this.vol); } catch { /* */ } res(this.player); },
          onStateChange: (e) => this._state(e.data),
          onError: (e) => this._error(e.data),
        },
      });
    }));
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }
  async load(ids, autoplay = true, key = null) {
    this.tries = 0;
    const req = this.req = (this.req || 0) + 1;
    this.key = key;
    this.ids = ids; this.i = 0; this.playing = false; this.state = -1;
    await this.ensure();
    if (req !== this.req || this.cancelled) { this.cancelled = false; return; }
    clearTimeout(this.tapT);
    // iPhone не даёт видео со звуком стартовать само: пока пользователь ни разу не нажал ▶ внутри
    // видео, только ставим его (красная кнопка YouTube) — попытка автозапуска «вешает» загрузку.
    if (autoplay && (this.unlocked || !isIOS)) {
      this.player.loadVideoById(ids[0]);
      this._watch();
      if (!this.unlocked) this.tapT = setTimeout(() => { if (this.state !== 1) bus.emit('yt:needtap'); }, 3000);
    } else {
      this.player.cueVideoById(ids[0]);
      if (autoplay) bus.emit('yt:needtap');
    }
  }
  // «зависло на загрузке» → следующее видео (только когда звук уже разрешён касанием)
  _watch() {
    clearTimeout(this.stallT);
    if (!this.unlocked) return;
    this.stallT = setTimeout(() => { if (this.state !== 1 && this.state !== 2) this._error('stall'); }, 6000);
  }
  _state(s) {
    this.state = s;
    if (s === 1) { clearTimeout(this.stallT); this.stallT = null; markGood(this.key, this.ids[this.i]); }
    if ((s === 3 || s === -1) && this.unlocked && !this.stallT) this._watch();
    if (s === 1) { this.unlocked = true; clearTimeout(this.tapT); bus.emit('yt:started'); this.playing = true; try { this.player.setPlaybackRate(this.rate); } catch { /* */ } bus.emit('audio:playing'); bus.emit('audio:state'); }
    else if (s === 2 || s === 5 || s === -1) { this.playing = false; bus.emit('audio:state'); }
    else if (s === 0) { this.playing = false; bus.emit('audio:state'); bus.emit('audio:ended'); }
    else if (s === 3) bus.emit('audio:waiting');
  }
  get videoId() { return this.ids[this.i]; }
  _error(code) {
    // 101/150 — владелец запретил встраивание; пробуем следующее видео
    clearTimeout(this.stallT); this.stallT = null;
    markBad(this.ids[this.i]);
    // не больше двух запасных видео — дальше быстро переходим на другую площадку / отрывок
    this.tries = (this.tries || 0) + 1;
    if (this.i < this.ids.length - 1 && this.tries <= 2) { this.i++; this.player.loadVideoById(this.ids[this.i]); this._watch(); return; }
    this.playing = false;
    bus.emit('yt:error', code);
  }
  play() { try { this.player?.playVideo(); } catch { /* */ } }
  pause() { try { this.player?.pauseVideo(); } catch { /* */ } }
  stop() { this.req = (this.req || 0) + 1; clearTimeout(this.tapT); clearTimeout(this.stallT); try { this.player?.stopVideo(); } catch { /* */ } this.playing = false; }
  seek(t) { try { this.player?.seekTo(t, true); } catch { /* */ } }
  get time() { try { return this.player?.getCurrentTime?.() || 0; } catch { return 0; } }
  get duration() { try { return this.player?.getDuration?.() || 0; } catch { return 0; } }
  get loaded() { try { return (this.player?.getVideoLoadedFraction?.() || 0) * this.duration; } catch { return 0; } }
  setVolume(v) { this.vol = Math.round(v * 100); try { this.player?.setVolume(this.vol); } catch { /* */ } }
  setRate(r) { this.rate = r; try { this.player?.setPlaybackRate(r); } catch { /* */ } }
}
