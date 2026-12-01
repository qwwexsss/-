// Настройки, избранное, история — всё хранится на устройстве (localStorage).
const PREFIX = 'mywave:';

export const LS = {
  get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) {
    const val = JSON.stringify(v);
    try { localStorage.setItem(PREFIX + k, val); }
    catch {
      // место закончилось — чистим кэш текстов песен и пробуем снова
      try {
        Object.keys(localStorage).filter((x) => x.startsWith(PREFIX + 'lyr2:') || x.startsWith(PREFIX + 'lyr:')).forEach((x) => localStorage.removeItem(x));
        localStorage.setItem(PREFIX + k, val);
      } catch { /* приватный режим */ }
    }
  },
};

export const bus = (() => {
  const m = new Map();
  return {
    on(e, f) { if (!m.has(e)) m.set(e, new Set()); m.get(e).add(f); return () => m.get(e).delete(f); },
    emit(e, d) { m.get(e)?.forEach((f) => { try { f(d); } catch (err) { console.error(e, err); } }); },
  };
})();

const defaults = {
  theme: 'sky',
  eqPreset: 'flat',
  eqGains: [0, 0, 0, 0, 0, 0, 0, 0],
  preamp: 0,
  volume: 1,
  rate: 1,
  sources: { audius: true, itunes: true, deezer: true, jamendo: false, local: true, soundcloud: true },
  jamendoKey: '',
  motion: true,
  fx: true,
  wavePreviews: true,
  searchScope: 'all',
  ytKey: '',
  fullYT: true,
  lastMood: null,
};
const saved = LS.get('settings', {});
export const settings = { ...defaults, ...saved, sources: { ...defaults.sources, ...(saved.sources || {}) } };
if (!Array.isArray(settings.eqGains) || settings.eqGains.length !== 8) settings.eqGains = defaults.eqGains.slice();

let saveT;
export function saveSettings() {
  clearTimeout(saveT);
  saveT = setTimeout(() => LS.set('settings', settings), 150);
  bus.emit('settings');
}

// ---- Библиотека: лайки / дизлайки / история ----
const slim = (t) => {
  const o = { ...t };
  if (o.cover && String(o.cover).startsWith('blob:')) o.cover = null;
  return o;
};
export { slim };

export const lib = {
  likes: LS.get('likes', []),
  dislikedTracks: new Set(LS.get('dtracks', [])),
  dislikedArtists: LS.get('dartists', {}),
  history: LS.get('history', []),
  plays: LS.get('plays', []),   // что и сколько ты слушал — из этого строится «Моя волна»

  isLiked(id) { return this.likes.some((t) => t.id === id); },
  toggleLike(track) {
    const i = this.likes.findIndex((t) => t.id === track.id);
    if (i >= 0) this.likes.splice(i, 1);
    else { this.likes.unshift(slim(track)); this.dislikedTracks.delete(track.id); }
    LS.set('likes', this.likes);
    LS.set('dtracks', [...this.dislikedTracks]);
    bus.emit('likes', track);
    return i < 0;
  },
  dislike(track) {
    this.dislikedTracks.add(track.id);
    const a = (track.artist || '').toLowerCase();
    if (a) this.dislikedArtists[a] = (this.dislikedArtists[a] || 0) + 1;
    const i = this.likes.findIndex((t) => t.id === track.id);
    if (i >= 0) this.likes.splice(i, 1);
    LS.set('likes', this.likes);
    LS.set('dtracks', [...this.dislikedTracks]);
    LS.set('dartists', this.dislikedArtists);
    bus.emit('likes', track);
  },
  pushHistory(track) {
    this.history = [slim(track), ...this.history.filter((t) => t.id !== track.id)].slice(0, 80);
    LS.set('history', this.history);
  },
  recordPlay(t, secs) {
    if (!t || secs < 3) return;
    const dur = t.duration || 0;
    const completed = dur ? secs >= Math.min(dur * 0.8, dur - 5) : secs > 120;
    const skipped = !completed && secs < Math.min(30, dur ? dur * 0.35 : 30);
    this.plays.unshift({ id: t.id, title: t.title, artist: t.artist, genre: t.genre || null, src: t.src, secs: Math.round(secs), completed, skipped, at: Date.now() });
    this.plays = this.plays.slice(0, 400);
    LS.set('plays', this.plays);
    bus.emit('taste');
  },
  clearAll() {
    this.likes = []; this.dislikedTracks = new Set(); this.dislikedArtists = {}; this.history = []; this.plays = [];
    LS.set('likes', []); LS.set('dtracks', []); LS.set('dartists', {}); LS.set('history', []); LS.set('plays', []);
    bus.emit('likes');
  },
};
