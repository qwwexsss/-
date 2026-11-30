// Решения суда: бэкап, импорт плейлистов, «Мои итоги», подписки на артистов, чарты по жанрам.
import { settings, saveSettings, lib, bus } from './store.js';
import { deezer, jsonp } from './sources.js';
import { PL } from './playlists.js';
import { $, esc, toast, fmt } from './util.js';

const PREFIX = 'mywave:';
const SKIP = /^(mywave:)(lyr2:|lyr:|lyroff:)/;

// ───────── Бэкап: все данные одним файлом ─────────
export async function exportBackup() {
  const data = { app: 'Sona', v: 1, at: new Date().toISOString(), keys: {} };
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && !SKIP.test(k)) data.keys[k] = localStorage.getItem(k);
  const name = `sona-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Бэкап Sona' }); return; } } catch { return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast('Файл бэкапа сохранён');
}
export async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'Sona' || !data.keys) throw new Error('bad');
    for (const [k, v] of Object.entries(data.keys)) if (k.startsWith(PREFIX)) localStorage.setItem(k, v);
    toast('Данные восстановлены — перезапускаю…'); setTimeout(() => location.reload(), 900);
  } catch { toast('Это не файл бэкапа Sona'); }
}

// ───────── Импорт плейлиста: текстом или по ссылке Deezer ─────────
export async function importPlaylist(input, name) {
  const text = String(input || '').trim();
  let tracks = [];
  const dz = text.match(/deezer\.com\/(?:\w+\/)?playlist\/(\d+)/);
  if (dz) {
    const d = await jsonp(`https://api.deezer.com/playlist/${dz[1]}`);
    name = name || d.title;
    tracks = (d.tracks?.data || []).filter((t) => t.preview).map((t) => ({ id: 'deezer:' + t.id, dzid: t.id, src: 'deezer', title: t.title, artist: t.artist?.name, album: t.album?.title, cover: t.album?.cover_big || t.album?.cover_medium, duration: 30, fullDuration: t.duration, preview: true, url: t.preview }));
  } else {
    const lines = text.split(/\n+/).map((l) => l.replace(/^\d+[.)]\s*/, '').trim()).filter((l) => l.length > 2).slice(0, 150);
    let done = 0;
    for (const line of lines) {
      try { const r = await deezer.search(line.replace(/\s[-–—]\s/, ' '), { limit: 1 }); if (r[0]) tracks.push(r[0]); } catch { /* пропускаем строку */ }
      done++; if (done % 5 === 0) toast(`Ищу песни: ${done} из ${lines.length}`, 1200);
    }
  }
  if (!tracks.length) { toast('Не нашёл ни одной песни'); return null; }
  const p = PL.create(name || 'Импорт ' + new Date().toLocaleDateString('ru-RU'), null);
  tracks.forEach((t) => PL.add(p.id, t));
  toast(`Плейлист «${p.name}»: ${tracks.length} песен`);
  return p;
}

// ───────── «Мои итоги» ─────────
export function computeStats(days = 30) {
  const since = Date.now() - days * 86400000;
  const plays = lib.plays.filter((p) => p.at >= since);
  const secs = plays.reduce((a, p) => a + (p.secs || 0), 0);
  const by = (key) => { const m = {}; for (const p of plays) { const k = p[key]; if (k) m[k] = (m[k] || 0) + (p.completed ? 1 : 0.4); } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const hours = new Array(24).fill(0); plays.forEach((p) => { hours[new Date(p.at).getHours()]++; });
  const topHour = hours.indexOf(Math.max(...hours));
  const skipped = plays.filter((p) => p.skipped).length;
  return { plays: plays.length, minutes: Math.round(secs / 60), artists: by('artist').slice(0, 5), tracks: by('title').slice(0, 5), topHour, skipRate: plays.length ? Math.round(skipped / plays.length * 100) : 0, likes: lib.likes.length };
}
const hourName = (h) => (h < 6 ? 'ночью' : h < 12 ? 'утром' : h < 18 ? 'днём' : 'вечером');
export function renderStats(el, api, days = 30) {
  const s = computeStats(days);
  el.hidden = false;
  el.innerHTML = `<div class="st-in"><button class="btn" id="st-close">${api.ic('back')}Назад</button>
    <h1 class="pen">Мои итоги</h1>
    <div class="chips wrap"><button class="chip ${days === 7 ? 'on' : ''}" data-d="7">Неделя</button><button class="chip ${days === 30 ? 'on' : ''}" data-d="30">Месяц</button><button class="chip ${days === 365 ? 'on' : ''}" data-d="365">Год</button></div>
    ${!s.plays ? '<div class="empty"><span class="pen">Пока мало данных</span>Послушай музыку — итоги соберутся сами.</div>' : `
    <div class="st-grid"><div class="st"><b>${s.minutes}</b><span>минут музыки</span></div><div class="st"><b>${s.plays}</b><span>прослушиваний</span></div><div class="st"><b>${s.likes}</b><span>в избранном</span></div><div class="st"><b>${100 - s.skipRate}%</b><span>дослушано</span></div></div>
    <h3 class="cap">Твои артисты</h3><ol class="st-list">${s.artists.map(([a]) => `<li>${esc(a)}</li>`).join('')}</ol>
    ${s.tracks.length ? `<h3 class="cap">Твои песни</h3><ol class="st-list">${s.tracks.map(([t]) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    <p class="st-note">Чаще всего ты слушаешь <b>${hourName(s.topHour)}</b>.</p>
    <button class="btn wide accent" id="st-share">${api.ic('upload')}Поделиться карточкой</button>`}</div>`;
  $('#st-close').onclick = () => { el.hidden = true; el.innerHTML = ''; };
  el.querySelector('.chips').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) renderStats(el, api, +b.dataset.d); };
  $('#st-share')?.addEventListener('click', () => shareCard(s, days));
}
async function shareCard(s, days) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
  const cs = getComputedStyle(document.body), acc = cs.getPropertyValue('--accent').trim() || '#3b82f6', acc2 = cs.getPropertyValue('--accent-3').trim() || '#cbe4ff';
  const g = x.createLinearGradient(0, 0, 0, 1920); g.addColorStop(0, acc2); g.addColorStop(1, '#ffffff'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  x.globalAlpha = 0.35; x.fillStyle = acc; x.beginPath(); x.arc(540, 620, 360, 0, 6.3); x.fill(); x.globalAlpha = 1;
  x.strokeStyle = 'rgba(15,28,61,.25)'; x.setLineDash([6, 18]); x.lineWidth = 3; x.beginPath(); x.arc(540, 620, 450, 0, 6.3); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#0f1c3d'; x.textAlign = 'center';
  x.font = 'italic 400 120px "Cormorant Garamond", Georgia, serif'; x.fillText('Мои итоги', 540, 210);
  x.font = '500 40px Montserrat, sans-serif'; x.fillText(days === 7 ? 'за неделю' : days === 30 ? 'за месяц' : 'за год', 540, 280);
  x.font = 'italic 500 200px "Cormorant Garamond", Georgia, serif'; x.fillText(String(s.minutes), 540, 680);
  x.font = '400 44px Montserrat, sans-serif'; x.fillText('минут музыки', 540, 750);
  x.textAlign = 'left'; x.font = '600 36px Montserrat, sans-serif'; x.fillStyle = 'rgba(15,28,61,.6)'; x.fillText('ТВОИ АРТИСТЫ', 140, 1190);
  x.fillStyle = '#0f1c3d'; x.font = '400 54px Montserrat, sans-serif';
  s.artists.slice(0, 5).forEach(([a], i) => x.fillText(`${i + 1}. ${a}`.slice(0, 30), 140, 1280 + i * 84));
  x.textAlign = 'center'; x.font = 'italic 400 64px "Cormorant Garamond", Georgia, serif'; x.fillText('Sona', 540, 1820);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'sona-itogi.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch { return; }
  const w = window.open(URL.createObjectURL(blob)); if (!w) toast('Не получилось открыть картинку');
}

// ───────── Подписки на артистов и новинки ─────────
export const follows = () => settings.follows || [];
export const isFollowing = (id) => follows().some((a) => a.id === id);
export function toggleFollow(a) {
  const on = isFollowing(a.id);
  settings.follows = on ? follows().filter((x) => x.id !== a.id) : [{ id: a.id, name: a.name, pic: a.picture_medium || '' }, ...follows()].slice(0, 60);
  saveSettings(); bus.emit('follows');
  return !on;
}
export async function releases(days = 120) {
  const since = Date.now() - days * 86400000;
  const lists = await Promise.all(follows().slice(0, 20).map((a) => deezer.albums(a.id, 8).then((l) => l.map((al) => ({ ...al, artistName: a.name, artistId: a.id }))).catch(() => [])));
  return lists.flat().filter((al) => al.release_date && Date.parse(al.release_date) >= since).sort((a, b) => b.release_date.localeCompare(a.release_date));
}

// ───────── Чарты по жанрам (Deezer) ─────────
export const GENRES = [[0, 'Все'], [116, 'Рэп'], [132, 'Поп'], [106, 'Электроника'], [152, 'Рок'], [85, 'Альтернатива'], [165, 'R&B'], [113, 'Танцевальная'], [129, 'Джаз'], [98, 'Классика']];
export async function genreChart(id, limit = 20) {
  const d = await jsonp(`https://api.deezer.com/chart/${id}/tracks?limit=${limit}`);
  return (d.data || []).filter((t) => t.preview).map((t) => ({ id: 'deezer:' + t.id, dzid: t.id, src: 'deezer', title: t.title, artist: t.artist?.name, album: t.album?.title, cover: t.album?.cover_big || t.album?.cover_medium, duration: 30, fullDuration: t.duration, preview: true, explicit: !!t.explicit_lyrics, url: t.preview }));
}

// ───────── Детский режим ─────────
const BAD = /\b(fuck|shit|bitch|nigga|sex)\b|бля|хуй|пизд|еба|ёба|сука|секс/i;
export const kidsOK = (t) => !settings.kids || (!t.explicit && !BAD.test(`${t.title} ${t.artist}`));

export { fmt };
