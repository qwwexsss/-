// Контроллер: очередь, перемешивание, повтор, «Моя волна», таймер сна, медиа-сессия (экран блокировки).
import { findTrack as findSCTrack } from './soundcloud.js';
const primaryArtist = (a) => String(a || '').split(/,|&| feat\.?| ft\.?/i)[0].trim();
import { bus, LS, lib, settings, slim } from './store.js';
import { engine } from './audio.js';
import { files } from './files.js';
import { buildBatch, MOODS } from './wave.js';
import { deezer, audius } from './sources.js';
import { yt, trackKeyYT } from './youtube.js';
import { toast, shuffled } from './util.js';

export const P = {
  queue: [], idx: -1, current: null,
  shuffle: false, repeat: 'off',
  wave: null,            // { mood } пока играет «волна»
  full: null,            // 'yt' — популярная песня играет целиком через YouTube
  loading: false, loaded: false,
  sleep: null,           // { until:number|0, end:boolean }
};

let token = 0, objUrl = null, refilling = false, errStreak = 0, backStack = [];

// ---- учёт прослушиваний (основа «Моей волны») ----
let listen = { track: null, secs: 0 };
setInterval(() => { if (engine.playing && listen.track) listen.secs += 1; }, 1000);
function commitListen() { if (listen.track) lib.recordPlay(listen.track, listen.secs); listen = { track: null, secs: 0 }; }
addEventListener('pagehide', () => { const t = listen.track; commitListen(); listen.track = t; });

async function srcFor(track) {
  if (track.src === 'deezer' && track.dzid) {
    try { const u = await deezer.fresh(track.dzid); if (u) return u; } catch { /* возьмём сохранённую ссылку */ }
  }
  if (track.local || files.has(track.id)) {
    try {
      const blob = await files.blob(track.id);
      if (blob) {
        if (objUrl) URL.revokeObjectURL(objUrl);
        objUrl = URL.createObjectURL(blob);
        return objUrl;
      }
    } catch { /* упадём на сетевой url */ }
  }
  return track.url;
}

function persist() {
  const from = Math.max(0, P.idx - 2);
  LS.set('last', { queue: P.queue.slice(from, from + 30).map(slim), idx: P.idx - from, wave: P.wave, time: Math.floor(engine.time || 0), shuffle: P.shuffle, repeat: P.repeat });
}
// позиция, перемешивание и повтор переживают перезапуск
setInterval(() => { if (engine.playing) persist(); }, 5000);
addEventListener('pagehide', () => persist());

async function loadAndPlay(track, autoplay = true) {
  const my = ++token;
  commitListen();
  listen.track = track;
  P.current = track; P.loading = true; P.loaded = false; P.full = null;
  bus.emit('track', track);
  bus.emit('state');

  // песня из Spotify / чарта без своего отрывка — берём отрывок той же песни из Deezer (полную ищем ниже)
  if (track.preview && !track.url) {
    const r = await deezer.search(`${primaryArtist(track.artist)} ${track.title}`, { limit: 1 }).catch(() => []);
    if (my !== token) return;
    if (r[0]) Object.assign(track, { url: r[0].url, dzid: r[0].dzid, cover: track.cover || r[0].cover });
  }
  // SoundCloud по ссылке / артист целиком — официальный плеер SoundCloud
  if (track.sc) {
    P.full = 'sc'; bus.emit('track', track);
    try { await engine.loadSC(track.sc, autoplay, { radio: !!track.scRadio }); if (my !== token) return; P.loaded = true; if (autoplay) lib.pushHistory(track); else P.loading = false; diag(track, 'SoundCloud', true); bus.emit('yt:loaded', autoplay); }
    catch (e) { P.full = null; P.loading = false; diag(track, 'SoundCloud', false, e.message); toast('SoundCloud не загрузился'); }
    if (my === token) bus.emit('state'); persist(); return;
  }
  // ссылка на YouTube — играет без ключа
  if (track.ytIds) {
    P.full = 'yt'; bus.emit('track', track);
    try { await engine.loadYT(track.ytIds, autoplay); if (my !== token) return; P.loaded = true; if (autoplay) lib.pushHistory(track); else P.loading = false; diag(track, 'YouTube (ссылка)', true); bus.emit('yt:loaded', autoplay); }
    catch (e) { P.full = null; P.loading = false; diag(track, 'YouTube (ссылка)', false, e.message); }
    if (my === token) bus.emit('state'); persist(); return;
  }
  // отрывок → полная версия: Audius, SoundCloud и YouTube ищутся параллельно, берётся лучшая из найденных
  if (track.preview) {
    // ждём полную версию не дольше 1,5 с — дальше играет отрывок, а полная подхватится, когда найдётся
    const job = resolveTrack(track);
    let r = await within(job, 1500);
    if (my !== token) return;
    if (!r && track.url) { upgradeLater(track, job, my); r = null; track._waitFull = true; }
    if (r?.kind === 'audius') {
      P.full = 'audius'; listen.track = { ...track, duration: r.duration };
      diag(track, 'Audius (полная)', true, r.artist + ' — ' + r.title);
      engine.load(r.url); P.loaded = true;
      if (autoplay) { lib.pushHistory(track); await engine.play(); } else P.loading = false;
      if (my === token) bus.emit('state'); persist(); prefetchNext(); return;
    }
    if (r?.kind === 'sc') {
      P.full = 'sc'; bus.emit('track', track);
      try { await engine.loadSC(r.url, autoplay); if (my !== token) return; P.loaded = true; if (autoplay) lib.pushHistory(track); else P.loading = false; diag(track, 'SoundCloud (полная)', true, r.title); bus.emit('yt:loaded', autoplay); armExtWatch(track, my); if (my === token) bus.emit('state'); persist(); prefetchNext(); return; }
      catch (e) { P.full = null; diag(track, 'SoundCloud (полная)', false, e.message); }
    }
    if (r?.kind === 'yt') {
      P.full = 'yt'; listen.track = { ...track, duration: track.fullDuration || 0 }; bus.emit('track', track);
      try {
        await engine.loadYT(r.ids, autoplay, trackKeyYT(track));
        if (my !== token) return;
        P.loaded = true; if (autoplay) lib.pushHistory(track); else P.loading = false;
        bus.emit('yt:loaded', autoplay); diag(track, 'YouTube', true); armExtWatch(track, my);
      } catch (e) { P.full = null; diag(track, 'YouTube', false, 'плеер не загрузился'); }
      if (P.full) { if (my === token) bus.emit('state'); persist(); prefetchNext(); return; }
    }
    if (!r && !track._waitFull) diag(track, 'Полная версия', false, 'нет на Audius / SoundCloud' + (yt.hasKey() ? ' / YouTube' : ''));
    delete track._waitFull;
    if (!yt.hasKey() && !previewHint) { previewHint = true; setTimeout(() => bus.emit('preview:first'), 1200); }
  }

  const url = await srcFor(track);
  if (my !== token) return;
  if (!url) { toast('У трека нет ссылки на аудио'); P.loading = false; bus.emit('state'); return; }
  engine.load(url);
  P.loaded = true;
  if (P.resumeAt) { const at = P.resumeAt; P.resumeAt = 0; engine.el.addEventListener('loadedmetadata', () => engine.seek(at), { once: true }); }
  if (autoplay) {
    lib.pushHistory(track);
    await engine.play();
  } else P.loading = false;
  if (my === token) bus.emit('state');
  persist(); prefetchNext();
}
// сторож: если обычный звук «завис» на загрузке 12 с — перезагружаем, при повторе — следующий трек
let stallT = null, stallCount = 0;
bus.on('audio:waiting', () => {
  if (engine.mode !== 'audio') return;
  clearTimeout(stallT);
  stallT = setTimeout(() => {
    if (engine.mode !== 'audio' || engine.playing && !engine.el.paused && engine.el.readyState >= 3) return;
    stallCount++;
    if (stallCount >= 2) { stallCount = 0; toast('Трек не грузится — включаю следующий'); next(); return; }
    const t = engine.time; engine.el.load(); engine.el.addEventListener('loadedmetadata', () => engine.seek(t), { once: true }); engine.play();
  }, 12000);
});
bus.on('audio:playing', () => { clearTimeout(stallT); stallCount = 0; });
let previewHint = false, lastYtNotice = 0;
// ---- журнал «почему не играет» ----
export function diag(t, step, ok, msg = '') {
  if (!t) return;
  const list = LS.get('diag', []);
  list.unshift({ at: Date.now(), title: t.title, artist: t.artist, src: t.src, step, ok, msg: String(msg).slice(0, 120) });
  LS.set('diag', list.slice(0, 60));
}
// полная версия отрывка на Audius: тот же исполнитель и то же название
const nn = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const prim = (a) => String(a || '').split(/,|&| feat\.?| ft\.?| x /i)[0].trim();
const fullCache = LS.get('aufull', {});
async function findAudiusFull(t) {
  const key = nn(prim(t.artist)) + '|' + nn(t.title);
  if (key in fullCache) return fullCache[key];
  const list = await audius.search(`${prim(t.artist)} ${t.title}`, { limit: 12 });
  const A = nn(prim(t.artist)), T = nn(t.title);
  const hit = list.find((x) => { const xa = nn(prim(x.artist)), xt = nn(x.title); return xa && (xa === A || xa.includes(A) && A.length >= 4) && (xt === T || xt.includes(T) && T.length >= 4); }) || null;
  const val = hit ? { url: hit.url, duration: hit.duration, artist: hit.artist, title: hit.title } : null;
  fullCache[key] = val; const ks = Object.keys(fullCache); if (ks.length > 500) delete fullCache[ks[0]];
  LS.set('aufull', fullCache);
  return val;
}
// ── Выбор источника: всё ищется одновременно, ответ кэшируется (следующие песни готовятся заранее)
const resCache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => null)]);
export function resolveTrack(t) {
  if (!t?.preview || settings.fullYT === false) return Promise.resolve(null);
  if (resCache.has(t.id)) return resCache.get(t.id);
  const job = (async () => {
    let found = false;
    const au = findAudiusFull(t).then((x) => (x ? (found = true, { kind: 'audius', ...x }) : null)).catch(() => null);
    const sc = settings.scFull === false ? Promise.resolve(null) : findSCTrack(t.artist, t.title).then((x) => (x ? (found = true, { kind: 'sc', url: x.url, title: x.title }) : null)).catch(() => null);
    // YouTube стартует чуть позже и только если Audius / SoundCloud ещё ничего не нашли — бережём лимит ключа
    const ytP = yt.hasKey() && !settings.noYT ? sleep(600).then(() => (found ? null : yt.find(t))).then((ids) => (ids?.length ? { kind: 'yt', ids } : null)).catch((e) => { ytNotice(e.message); return null; }) : Promise.resolve(null);
    const a = await within(au, 3500); if (a) return a;
    const s1 = await within(sc, 4500); if (s1) return s1;
    return within(ytP, 7000);
  })();
  resCache.set(t.id, job);
  if (resCache.size > 300) resCache.delete(resCache.keys().next().value);
  job.then((r) => { if (!r) setTimeout(() => resCache.delete(t.id), 5 * 60000); });
  return job;
}
// играет отрывок, а полная нашлась позже — переключаемся с того же места
function upgradeLater(track, job, my) {
  job.then(async (r) => {
    if (!r || my !== token || P.current !== track || P.full) return;
    const at = engine.time || 0;
    if (at > 25) return; // отрывок почти доигран — полная включится в следующий раз сразу
    const unlocked = r.kind === 'audius' || (r.kind === 'sc' ? engine.scb?.unlocked : engine.ytbYT?.unlocked) || !/iPhone|iPad/.test(navigator.userAgent);
    if (!unlocked) { toast('Нашлась полная версия — в следующий раз включится сразу'); return; }
    diag(track, 'Полная версия (позже)', true, r.kind);
    if (r.kind === 'audius') {
      P.full = 'audius'; listen.track = { ...track, duration: r.duration };
      engine.load(r.url); engine.el.addEventListener('loadedmetadata', () => engine.seek(at), { once: true }); await engine.play();
    } else if (r.kind === 'sc') {
      P.full = 'sc'; bus.emit('track', track);
      try { const off = bus.on('audio:playing', () => { off(); if (at > 2) engine.seek(at); }); await engine.loadSC(r.url, true); armExtWatch(track, my); } catch { P.full = null; }
    } else if (r.kind === 'yt') {
      P.full = 'yt'; listen.track = { ...track, duration: track.fullDuration || 0 }; bus.emit('track', track);
      try { const off = bus.on('audio:playing', () => { off(); if (at > 2) engine.seek(at); }); await engine.loadYT(r.ids, true, trackKeyYT(track)); armExtWatch(track, my); } catch { P.full = null; }
    }
    bus.emit('state'); toast('Играет целиком');
  });
}
// следующие две песни очереди — заранее, пока играет текущая
function prefetchNext() {
  setTimeout(() => { for (const t of P.queue.slice(P.idx + 1, P.idx + 3)) if (t?.preview) resolveTrack(t).catch(() => {}); }, 2500);
}
// сторож для встроенных плееров: не заиграло за 8 с — сразу запасной вариант
let extT = null;
function armExtWatch(track, my) {
  clearTimeout(extT);
  extT = setTimeout(() => { if (my === token && P.current === track && (P.full === 'yt' || P.full === 'sc') && !engine.playing && !P.needTap) bus.emit('yt:error', 'slow'); }, 8000);
}
bus.on('audio:playing', () => clearTimeout(extT));
bus.on('yt:needtap', () => { P.needTap = true; clearTimeout(extT); });
bus.on('yt:started', () => { P.needTap = false; });
// Заранее найти полную версию (кэшируется — при нажатии песня сразу играет целиком)
export async function resolveFull(t) {
  // в списке результатов — только Audius и SoundCloud (без трат лимита YouTube)
  if (!t?.preview || settings.fullYT === false) return null;
  const a = await findAudiusFull(t).catch(() => null);
  if (a) return { src: 'Audius' };
  if (settings.scFull === false) return null;
  const sc = await findSCTrack(t.artist, t.title).catch(() => null);
  return sc ? { src: 'SoundCloud' } : null;
}
// «Не грузится» — переключиться с YouTube на 30-секундное превью этой же песни
export async function previewInstead() {
  const t = P.current; if (!t || P.full !== 'yt') return;
  P.full = null; engine.ytb?.stop();
  const url = await srcFor(t); if (P.current !== t || !url) return;
  engine.load(url); await engine.play(); bus.emit('state');
}
function ytNotice(msg) { if (Date.now() - lastYtNotice > 20000) { lastYtNotice = Date.now(); toast('Целиком не получилось: ' + msg + '. Играет превью 30 с', 4500); } }

export async function playList(tracks, start = 0, { wave = null } = {}) {
  engine.unlock();
  P.queue = tracks.slice();
  P.wave = wave;
  backStack = [];
  P.idx = start;
  bus.emit('queue');
  bus.emit('wave');
  await loadAndPlay(P.queue[start]);
  maybeRefill();
}

export async function playOne(track) { return playList([track], 0); }

async function go(i) {
  if (i < 0 || i >= P.queue.length) return;
  P.idx = i;
  bus.emit('queue');
  await loadAndPlay(P.queue[i]);
  maybeRefill();
}

export async function next(auto = false) {
  if (P.sleep?.end && auto) { clearSleep(); engine.pause(); toast('Таймер сна: остановлено'); return; }
  if (!P.queue.length) return;
  if (auto && P.repeat === 'one') { engine.seek(0); engine.play(); return; }
  let i;
  if (P.shuffle && !P.wave && P.queue.length > 1) {
    do { i = Math.floor(Math.random() * P.queue.length); } while (i === P.idx);
  } else i = P.idx + 1;
  if (i >= P.queue.length) {
    if (P.wave) { await refill(); i = P.idx + 1; }
    else if (P.repeat === 'all') i = 0;
    else { engine.pause(); engine.seek(0); return; }
    if (i >= P.queue.length) return;
  }
  // экран выключен: отрывки и YouTube в фоне не играют — пропускаем к полному треку
  if (document.hidden && auto) {
    let j = i, guard = 0;
    while (j < P.queue.length && P.queue[j]?.preview && guard++ < 12) j++;
    if (j < P.queue.length) i = j;
    else if (P.wave) { const keep = settings.wavePreviews; settings.wavePreviews = false; await refill(); settings.wavePreviews = keep; j = P.queue.findIndex((t, k) => k > P.idx && !t.preview); if (j > 0) i = j; }
  }
  backStack.push(P.idx);
  await go(i);
}

export async function prev() {
  if (engine.time > 3 || !backStack.length && P.idx <= 0) { engine.seek(0); return; }
  const i = backStack.length ? backStack.pop() : P.idx - 1;
  await go(i);
}

export async function toggle() {
  engine.unlock();
  if (!P.current) return;
  if (!P.loaded) { await loadAndPlay(P.current); return; }
  if (engine.el.paused) { await engine.play(); } else engine.pause();
}

export function jump(i) { backStack.push(P.idx); return go(i); }
export function addNext(t) { P.queue.splice(P.idx + 1, 0, t); bus.emit('queue'); toast('Сыграет следующим'); persist(); }
export function addToQueue(t) { P.queue.push(t); bus.emit('queue'); toast('Добавлено в очередь'); persist(); }
export function removeFromQueue(i) {
  if (i === P.idx) return;
  P.queue.splice(i, 1);
  if (i < P.idx) P.idx--;
  bus.emit('queue'); persist();
}
export function setShuffle(v) { P.shuffle = v; bus.emit('state'); }
export function cycleRepeat() { P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off'; bus.emit('state'); }

// ---- Моя волна ----
export async function startWave(moodId) {
  engine.unlock();
  const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
  const wid = String(moodId).startsWith('artist:') ? moodId : mood.id;
  if (wid === mood.id) settings.lastMood = mood.id;
  P.wave = { mood: wid }; P.queue = []; P.idx = -1; backStack = [];
  P.loading = true; bus.emit('wave'); bus.emit('state');
  const excl = new Set(lib.history.slice(0, 40).map((t) => t.id));
  let batch = await buildBatch(wid, { exclude: excl }).catch(() => []);
  // строгие настройки (только полные, язык, андеграунд) могли отсеять всё — тогда собираем без них
  if (!batch.length) { diag({ title: 'волна', artist: wid }, 'wave', false, 'пусто — собираю без ограничений'); batch = await buildBatch(wid, { exclude: excl, relaxed: true }).catch(() => []); }
  if (!batch.length) { await new Promise((r) => setTimeout(r, 1500)); batch = await buildBatch(wid, { exclude: new Set(), relaxed: true }).catch(() => []); }
  if (!batch.length) { P.loading = false; P.wave = null; bus.emit('wave'); bus.emit('state'); toast(navigator.onLine === false ? 'Нет интернета' : 'Сервисы музыки не ответили — попробуйте ещё раз'); diag({ title: 'волна', artist: wid }, 'wave', false, 'не собралась'); return false; }
  await playList(batch, 0, { wave: { mood: wid } });
  return true;
}
let refillTry = 0;
async function refill() {
  if (!P.wave || refilling) return;
  refilling = true;
  try {
    const exclude = new Set([...P.queue.map((t) => t.id), ...lib.history.slice(0, 40).map((t) => t.id)]);
    const recent = P.queue.slice(-4).map((t) => (t.artist || '').toLowerCase());
    let batch = await buildBatch(P.wave.mood, { exclude, recentArtists: recent });
    if (!batch.length) batch = await buildBatch(P.wave.mood, { exclude, recentArtists: recent, relaxed: true });
    if (!batch.length) throw new Error('empty');
    P.queue.push(...batch); refillTry = 0;
    bus.emit('queue'); persist();
  } catch {
    // нет сети — ждём и пробуем снова (2 → 5 → 15 с, и сразу при появлении интернета)
    refillTry++;
    if (refillTry === 1 && navigator.onLine === false) toast('Нет сети — волна продолжится, когда появится интернет');
    setTimeout(() => { if (P.wave && P.queue.length - P.idx <= 2) refill(); }, [2000, 5000, 15000][Math.min(refillTry - 1, 2)]);
  } finally { refilling = false; }
}
addEventListener('online', () => { if (P.wave && P.queue.length - P.idx <= 4) refill(); });
function maybeRefill() { if (P.wave && P.queue.length - P.idx <= 4) refill().catch(() => {}); }

export function like() {
  if (!P.current) return false;
  const on = lib.toggleLike(P.current);
  if (on && P.wave) refill();
  return on;
}
export function dislike() {
  if (!P.current) return;
  lib.dislike(P.current);
  toast('Таких треков станет меньше');
  next();
}

// ---- Таймер сна ----
let sleepT = null;
export function setSleep(minutes) {
  clearSleep();
  if (minutes === 'end') P.sleep = { end: true };
  else if (minutes) {
    P.sleep = { until: Date.now() + minutes * 60000 };
    sleepT = setTimeout(sleepNow, minutes * 60000);
  }
  bus.emit('sleep');
}
async function sleepNow() { if (!P.sleep?.until) return; P.sleep = null; clearTimeout(sleepT); bus.emit('sleep'); await engine.fadeOut(5000); toast('Таймер сна: спокойной ночи'); }
// в фоне iOS тормозит таймеры — дублируем проверку
setInterval(() => { if (P.sleep?.until && Date.now() >= P.sleep.until) sleepNow(); }, 5000);
export function clearSleep() { clearTimeout(sleepT); sleepT = null; P.sleep = null; bus.emit('sleep'); }

// ---- Офлайн ----
export async function saveOffline(track) {
  if (!track || track.local || files.has(track.id)) return;
  try {
    toast('Сохраняю для офлайна…');
    const r = await fetch(track.url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const blob = await r.blob();
    await files.put({ id: track.id, kind: 'offline', src: track.src, title: track.title, artist: track.artist, coverUrl: track.cover, duration: track.duration, genre: track.genre, url: track.url, added: Date.now() }, blob);
    toast('Сохранено — играет без интернета');
    bus.emit('files');
  } catch (e) { console.warn(e); toast('Не удалось сохранить трек'); }
}

// ---- Медиа-сессия (экран блокировки / наушники) ----
function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const h = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* не поддерживается */ } };
  h('play', () => { if (!P.loaded) toggle(); else engine.play(); }); h('pause', () => engine.pause());
  h('previoustrack', () => prev()); h('nexttrack', () => next());
  h('seekto', (d) => engine.seek(d.seekTime));
  h('seekbackward', () => engine.seek(engine.time - 10)); h('seekforward', () => engine.seek(engine.time + 10));
  bus.on('track', (t) => {
    if (!t) return;
    ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album || 'Моя волна', artwork: t.cover ? [{ src: t.cover, sizes: '512x512' }] : [] });
  });
  bus.on('audio:state', () => { ms.playbackState = engine.playing ? 'playing' : 'paused'; });
  let last = 0;
  setInterval(() => {
    if (!engine.playing || Date.now() - last < 900) return;
    last = Date.now();
    try { if (engine.duration) ms.setPositionState({ duration: engine.duration, position: Math.min(engine.time, engine.duration), playbackRate: engine.el.playbackRate }); } catch { /* ignore */ }
  }, 1000);
}

export function initPlayer() {
  setupMediaSession();
  bus.on('audio:ended', () => next(true));
  bus.on('audio:playing', () => { P.loading = false; errStreak = 0; bus.emit('state'); });
  bus.on('audio:waiting', () => { if (P.loaded) { P.loading = true; bus.emit('state'); } });
  bus.on('audio:canplay', () => { P.loading = false; bus.emit('state'); });
  bus.on('yt:needtap', () => { P.loading = false; bus.emit('state'); });
  bus.on('yt:error', async () => {
    const t = P.current; if (!t || (P.full !== 'yt' && P.full !== 'sc')) return;
    diag(t, P.full === 'sc' ? 'SoundCloud' : 'YouTube', false, 'запрет встраивания или ошибка плеера');
    clearTimeout(extT);
    resCache.delete(t.id);
    if (!t.url) { P.full = null; toast('Этот трек не играет — включаю следующий'); setTimeout(() => next(), 400); return; }
    if (P.full === 'sc' && yt.hasKey() && !settings.noYT) {
      engine.scb?.stop?.();
      const ids = await yt.find(t).catch(() => null);
      if (P.current !== t) return;
      if (ids?.length) { P.full = 'yt'; try { await engine.loadYT(ids, true, trackKeyYT(t)); armExtWatch(t, token); bus.emit('state'); return; } catch { /* ниже — отрывок */ } }
    }
    P.full = null; toast('Полная версия не грузится — играет отрывок');
    const url = await srcFor(t); if (P.current !== t || !url) return;
    engine.load(url); await engine.play(); bus.emit('state');
  });
  bus.on('audio:error', () => {
    if (!P.loaded || !engine.el.src) return;
    P.loading = false; bus.emit('state');
    errStreak++;
    diag(P.current, P.full === 'audius' ? 'Audius' : (P.current?.src || 'звук'), false, 'файл не загрузился');
    toast('Не удалось загрузить «' + (P.current?.title || 'трек') + '»');
    if (errStreak < 3 && P.queue.length > 1) setTimeout(() => next(), 700);
  });
  // восстановить последнюю сессию (без автозапуска)
  const last = LS.get('last', null);
  if (last?.queue?.length) {
    P.queue = last.queue; P.idx = Math.min(Math.max(last.idx, 0), last.queue.length - 1); P.wave = last.wave || null;
    P.current = P.queue[P.idx];
    P.loaded = false; P.resumeAt = last.time || 0;
    P.shuffle = !!last.shuffle; P.repeat = last.repeat || 'off';
    bus.emit('track', P.current); bus.emit('queue'); bus.emit('wave');
  }
}
