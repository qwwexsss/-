// Настройки, избранное, история — всё хранится на устройстве (localStorage).
const PREFIX = 'mywave:';

export const LS = {
  get(k, d) { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* квота / приватный режим */ } },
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
  sources: { audius: true, itunes: true, jamendo: false, local: true },
  jamendoKey: '',
  motion: true,
  fx: true,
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
  clearAll() {
    this.likes = []; this.dislikedTracks = new Set(); this.dislikedArtists = {}; this.history = [];
    LS.set('likes', []); LS.set('dtracks', []); LS.set('dartists', {}); LS.set('history', []);
    bus.emit('likes');
  },
};
