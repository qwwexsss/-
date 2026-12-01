import { $, $$, esc, fmt, clamp, debounce, toast, isIOS, isStandalone, uid } from './util.js';
import { bus, settings, saveSettings, lib, LS } from './store.js';
import { engine, PRESETS, BANDS, BAND_LABELS } from './audio.js';
import { previewInstead } from './player.js';
import { P, playList, next, prev, toggle, jump, addNext, addToQueue, removeFromQueue, setShuffle, cycleRepeat, startWave, like, dislike, setSleep, saveOffline } from './player.js';
import { files } from './files.js';
import { audius, SRC_LABEL, PLATFORMS } from './sources.js';
import { smartSearch, SCOPES } from './search.js';
import { yt, YTBackend } from './youtube.js';
import { MOODS, moodByTime, taste, moodLabel, langPref, buildBatch } from './wave.js';
import { initCustom, applyAppearance, look, effectiveTheme } from './custom.js';
import { PL, renderPlaylists, openAddToPlaylist } from './playlists.js';
import { openArtist } from './artist.js';
import { SOUND_MODES, applySound } from './sound.js';
import { initEditor, drawWidgets, tickWidgets } from './editor.js';
import { needOnboarding, openOnboarding } from './onboarding.js';
import { tune } from './wave.js';
import { exportBackup, importBackup, importPlaylist, renderStats, follows, releases, GENRES, genreChart } from './features.js';
import { openAlbum } from './artist.js';
import { SCBackend, oembed as scOembed, findArtist, pageTracks } from './soundcloud.js';
import { diag, resolveFull } from './player.js';
import { deezer } from './sources.js';
import { getLyrics, candidates, choose, getOffset, setOffset } from './lyrics.js';
import { readTags } from './id3.js';
import { PLATS, CLOSED, platOf, SRC_NAME, ready as platReady, chartOf, spotify, scApi, LOGO, SRC_LOGO } from './platforms.js';
import { THEMES, extractPalette, toCss, accentFrom } from './visuals.js';

const ic = (n) => `<svg class="ico"><use href="#i-${n}"/></svg>`;
let V = {};               // wallpaper, orb, wavebars
let tab = 'wave';
let playerOpen = false;
let localMap = new Map(); // id → трек (с обложкой) для своих файлов

// ───────────────────────── Вкладки ─────────────────────────
function showTab(t) {
  tab = t; document.body.dataset.tab = t;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.dataset.tab === t));
  $$('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  if (t === 'library') renderLibrary();
  if (t === 'search') searchHome();
  if (t === 'wave') { V.orb?.resize(); renderHome(); }
}

// ───────────────────────── Треки в списках ─────────────────────────
const hydrate = (t) => localMap.get(t.id) || t;
const coverIn = (t) => `${t.cover ? `<img src="${esc(t.cover)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<span class="ini">${esc(initial(t))}</span>`;
const initial = (t) => (String(t.artist || t.title || '♪').trim().charAt(0) || '♪').toUpperCase();
function rowHTML(t, i) {
  t = hydrate(t);
  const lbl = t.local ? 'Файл' : files.has(t.id) ? 'Офлайн' : t.preview ? '30 с' : t.reupload ? 'перезалив' : '';
  return `<div class="row" data-i="${i}" data-id="${esc(t.id)}"><div class="cv">${coverIn(t)}<span class="eqi"><i></i><i></i><i></i></span></div>
    <div class="meta"><div class="t">${esc(t.title)}</div><div class="a"><span style="overflow:hidden;text-overflow:ellipsis">${esc(t.artist)}</span>${lbl ? `<span class="badge ${t.preview ? 'pv' : ''}">${esc(lbl)}</span>` : ''}</div>${!t.local && (t.found || SRC_NAME[t.src]) ? `<div class="found ${t.preview ? '' : 'full'}">${LOGO[SRC_LOGO[t.found === 'Apple Music' ? 'itunes' : t.src]] || ''}<span>${esc(t.found || SRC_NAME[t.src])}${t.preview ? '' : ' · целиком'}</span></div>` : ''}</div>
    <span class="dur">${t.preview ? (t.fullDuration ? fmt(t.fullDuration) : '') : t.duration ? fmt(t.duration) : ''}</span><button class="ic sm" data-act="more" aria-label="Ещё">${ic('more')}</button></div>`;
}
function renderTracks(el, tracks, ctx = {}) {
  el._tracks = tracks; el._ctx = ctx;
  el.innerHTML = tracks.map(rowHTML).join('');
  markCurrent();
  if (!el._bound) {
    el._bound = true;
    // долгое нажатие на песню — меню (как на iPhone), «…» в Минимале скрыто
    let hold = null, held = false;
    const menuFor = (row) => { const i = +row.dataset.i; held = true; try { navigator.vibrate?.(8); } catch { /* */ } openTrackSheet(el._tracks[i], el._ctx, el); };
    el.addEventListener('pointerdown', (e) => { const row = e.target.closest('.row'); held = false; if (!row) return; clearTimeout(hold); hold = setTimeout(() => menuFor(row), 480); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => el.addEventListener(ev, () => clearTimeout(hold)));
    el.addEventListener('pointermove', (e) => { if (Math.abs(e.movementY) + Math.abs(e.movementX) > 4) clearTimeout(hold); });
    el.addEventListener('contextmenu', (e) => { const row = e.target.closest('.row'); if (!row) return; e.preventDefault(); if (!held) menuFor(row); });
    el.addEventListener('click', (e) => {
      const row = e.target.closest('.row'); if (!row) return;
      if (held) { held = false; return; }
      const list = el._tracks, i = +row.dataset.i;
      if (e.target.closest('[data-act="more"]')) { openTrackSheet(list[i], el._ctx, el); return; }
      playList(list.map(hydrate), i);
    });
  }
}
function markCurrent() {
  const cur = P.current?.id, air = engine.playing;
  $$('.row[data-id]').forEach((r) => { const is = r.dataset.id === cur; r.classList.toggle('cur', is); r.classList.toggle('on-air', is && air); });
}
const skeleton = (n = 6) => Array.from({ length: n }, () => '<div class="skel"></div>').join('');

// ───────────────────────── Шторки ─────────────────────────
function openSheet(html, bind) {
  const sh = $('#sheet'), card = $('#sheet-card');
  card.innerHTML = html; sh.hidden = false;
  const close = () => { sh.hidden = true; };
  $('.sheet-bg', sh).onclick = close;
  card.onclick = (e) => { const b = e.target.closest('[data-do]'); if (b) { close(); bind?.(b.dataset.do); } };
}
const origUrl = (t) => t.sc || (t.ytIds?.[0] ? 'https://www.youtube.com/watch?v=' + t.ytIds[0] : '') || (t.dzid ? 'https://www.deezer.com/track/' + t.dzid : '') || (t.spid ? 'https://open.spotify.com/track/' + t.spid : '') || '';
function openTrackSheet(t, ctx = {}, el = null) {
  t = hydrate(t);
  const liked = lib.isLiked(t.id), off = files.has(t.id);
  openSheet(`<div class="head with-cv"><div class="cv">${coverIn(t)}</div><div><b>${esc(t.title)}</b><span>${esc(t.artist)}${t.preview ? ' · отрывок 30 с' : ''}</span></div></div>
    <button class="act" data-do="next">${ic('next')}Играть следующим</button>
    <button class="act" data-do="queue">${ic('queue')}Добавить в очередь</button>
    <button class="act ${liked ? 'on' : ''}" data-do="like">${ic('heart')}${liked ? 'Убрать из избранного' : 'В избранное'}</button>
    <button class="act" data-do="pl">${ic('plus')}В плейлист</button>
    <button class="act" data-do="share">${ic('upload')}Поделиться</button>
    ${origUrl(t) ? `<a class="act" href="${esc(origUrl(t))}" target="_blank" rel="noopener">${ic('full')}Открыть оригинал · ${esc(SRC_NAME[t.src] || '')}</a>` : ''}
    ${t.artist && t.src !== 'local' ? `<button class="act" data-do="artist">${ic('lib')}Исполнитель: ${esc(String(t.artist).slice(0, 28))}</button>` : ''}
    <button class="act" data-do="awave">${ic('wave')}Волна по этому исполнителю</button>
    <button class="act" data-do="remix">${ic('shuffle')}Ремиксы и версии</button>
    ${ctx.playlist ? `<button class="act danger" data-do="plrm">${ic('x')}Убрать из плейлиста</button>` : ''}
    ${!t.local && !t.preview && !off ? `<button class="act" data-do="offline">${ic('dl')}Сохранить для офлайна</button>` : ''}
    ${off ? `<button class="act danger" data-do="del">${ic('trash')}Удалить с устройства</button>` : ''}`, async (a) => {
    if (a === 'next') addNext(t); else if (a === 'queue') addToQueue(t);
    else if (a === 'like') { lib.toggleLike(t); }
    else if (a === 'pl') openAddToPlaylist(t, API);
    else if (a === 'share') shareTrack(t);
    else if (a === 'artist') goArtist(t.artist);
    else if (a === 'remix') openRemixes(t);
    else if (a === 'awave') { startWave('artist:' + String(t.artist).split(/,|&| feat/i)[0].trim()); toast('Собираю волну по исполнителю…'); }
    else if (a === 'plrm') { PL.remove(ctx.playlist, t.id); if (el) { el._tracks = el._tracks.filter((x) => x.id !== t.id); renderTracks(el, el._tracks, ctx); } toast('Убрано из плейлиста'); }
    else if (a === 'offline') saveOffline(t);
    else if (a === 'del') { await files.del(t.id); await loadLocal(); bus.emit('files'); toast('Удалено'); }
  });
}
function openSleepSheet() {
  const opts = [[15, '15 минут'], [30, '30 минут'], [45, '45 минут'], [60, '1 час'], ['end', 'До конца трека']];
  openSheet(`<div class="head"><b>Таймер сна</b><span>музыка плавно затихнет</span></div>${opts.map(([v, l]) => `<button class="act" data-do="${v}">${ic('moon')}${l}</button>`).join('')}${P.sleep ? `<button class="act danger" data-do="off">${ic('x')}Выключить таймер</button>` : ''}`,
    (a) => { if (a === 'off') setSleep(null); else setSleep(a === 'end' ? 'end' : +a); toast(a === 'off' ? 'Таймер выключен' : 'Таймер сна включён'); });
}

// ───────────────────────── ВОЛНА ─────────────────────────
let selMood = MOODS.some((m) => m.id === settings.lastMood) ? settings.lastMood : moodByTime();
function initWave() {
  const h = new Date().getHours();
  $('#greet').textContent = h < 5 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
  const box = $('#moods');
  box.innerHTML = MOODS.map((m) => `<button class="mood" data-m="${m.id}">${m.name}</button>`).join('');
  const sync = () => $$('.mood', box).forEach((b) => b.classList.toggle('on', b.dataset.m === selMood));
  sync();
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.mood'); if (!b) return;
    selMood = b.dataset.m; sync();
    if (P.wave) startWave(selMood);   // уже играет волна — переключаем настроение сразу
  });
  $('#orb-btn').addEventListener('click', () => { if (P.wave && P.current) toggle(); else startWave(selMood); });

  if (isIOS && !isStandalone() && !LS.get('tipClosed', false)) $('#install-tip').hidden = false;
  $('#tip-close').addEventListener('click', () => { $('#install-tip').hidden = true; LS.set('tipClosed', true); });
}
function renderTaste() {
  const el = $('#taste'); if (!el) return;
  const ts = taste();
  el.hidden = !ts.plays && !ts.likes;
  if (el.hidden) return;
  const top = ts.topNames.slice(0, 4);
  el.innerHTML = `<b>Твой вкус</b><span>${top.length ? esc(top.join(' · ')) : 'пока собираю данные'}</span><small>${ts.plays} ${plural(ts.plays, 'прослушивание', 'прослушивания', 'прослушиваний')}${ts.likes ? ` · ${ts.likes} в избранном` : ''}</small>`;
}
function updateWaveState() {
  const btn = $('#orb-btn'), st = $('#wave-state');
  const on = !!P.wave && engine.playing;
  btn.classList.toggle('playing', on);
  btn.innerHTML = ic(on ? 'pause' : 'play');
  if (P.loading && P.wave) st.textContent = 'Собираю волну…';
  else if (P.wave && P.current) { st.textContent = `${moodLabel(P.wave.mood)} · ${P.current.title}`; }
  else st.textContent = '';
  selMood = P.wave?.mood || selMood;
  $$('#moods .mood').forEach((b) => b.classList.toggle('on', b.dataset.m === selMood));
  renderWaveCard();
}

// ───────────────────────── ПОИСК ─────────────────────────
const QUICK = [['Ремиксы', 'remix'], ['Андеграунд', 'underground'], ['Lo-Fi', 'lofi'], ['Techno', 'techno'], ['Phonk', 'phonk'], ['Русский рэп', 'русский рэп'], ['Ambient', 'ambient'], ['House', 'house'], ['Drum & Bass', 'drum and bass'], ['Hyperpop', 'hyperpop']];
let trendCache = null, seq = 0, searchTyped = false, lastKeyAt = 0;
function initSearch() {
  const q = $('#q');
  $('#quick').hidden = true;
  const typing = () => $('#screen-search').classList.toggle('typing', document.activeElement === q || !!q.value.trim());
  q.addEventListener('focus', typing); q.addEventListener('input', typing); q.addEventListener('blur', () => setTimeout(typing, 200));
  renderSrcChips(); renderTypeChips(); renderPlatBtn();
  $('#search-out').insertAdjacentHTML('beforebegin', pasteHTML()); $('#paste-link').onclick = pasteLink;
  const syncPaste = () => { $('#paste-link').hidden = !!q.value.trim(); }; q.addEventListener('input', syncPaste);
  $('#plat-btn').addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); openPlatSheet(); });
  q.addEventListener('input', () => { lastKeyAt = Date.now(); });
  q.addEventListener('input', debounce(() => { searchTyped = true; runSearch(); }, 420));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { q.blur(); runSearch(); } });
}
// Что искать: всё, треки, ремиксы, исполнители, альбомы
export const REMIX = /\b(remix|ремикс|rmx|edit|bootleg|flip|rework|vip|mashup|sped ?up|speed ?up|slowed|nightcore|phonk|version|mix)\b/i;
const STYPES = [['all', 'Все'], ['tracks', 'Треки'], ['remix', 'Ремиксы'], ['artists', 'Исполнители'], ['albums', 'Альбомы']];
let sType = 'all';
function renderTypeChips() {
  const box = $('#type-chips');
  box.innerHTML = STYPES.map(([k, l]) => `<button class="chip ${k === sType ? 'on' : ''}" data-t="${k}">${l}</button>`).join('');
  box.onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; sType = b.dataset.t; renderTypeChips(); if ($('#q').value.trim()) runSearch(); };
}
async function remixSearch(text) {
  const [a, b, c] = await Promise.all([
    smartSearch(text + ' remix', settings.searchScope || 'all').then((r) => r.items).catch(() => []),
    audius.search(text + ' remix', { limit: 30 }).catch(() => []),
    audius.search(text + ' sped up', { limit: 15 }).catch(() => []),
  ]);
  const seen = new Set(), out = [];
  for (const t of [...b, ...c, ...a]) { if (!t || seen.has(t.id) || !REMIX.test(t.title)) continue; seen.add(t.id); out.push(t); }
  const score = (t) => (t.preview ? 0 : 1) + Math.log10((t.plays || 0) + (t.rank || 0) / 50 + 1);
  return out.sort((x, y) => score(y) - score(x)).slice(0, 40);
}
function openRemixes(t) {
  const title = String(t.title).replace(/\(.*?\)|\[.*?\]/g, '').split(/\s[-–—]\s/).pop().trim();
  showTab('search'); sType = 'remix'; renderTypeChips();
  $('#q').value = title; $('#screen-search').classList.add('typing'); runSearch();
}
// Заранее ищем полные версии верхних песен и подписываем «целиком» прямо в списке
async function prefetchFull(list, getEl) {
  const todo = list.filter((t) => t.preview);
  let i = 0;
  const worker = async () => {
    while (i < todo.length) {
      const t = todo[i++];
      const r = await resolveFull(t).catch(() => null);
      const el = getEl(); if (!el) return;
      const f = el.querySelector(`.row[data-id="${CSS.escape(t.id)}"] .found`);
      if (f) { f.innerHTML = (r ? LOGO[r.src === 'Audius' ? 'audius' : 'soundcloud'] : f.querySelector('svg')?.outerHTML || '') + `<span>${esc(r ? `${r.src} · целиком` : (t.found || SRC_NAME[t.src]) + ' · 30 с')}</span>`; f.classList.toggle('full', !!r); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
// Кружок площадки в поле поиска: выбрал площадку — ищешь и видишь чарт только там
function renderPlatBtn() {
  const p = platOf(settings.searchScope || 'all'), b = $('#plat-btn');
  b.innerHTML = `${LOGO[p.id] || LOGO.all}<span>${esc(p.id === 'all' ? 'Все' : p.name.replace(' Music', ''))}</span>`; b.setAttribute('aria-label', 'Площадка: ' + p.name);
}
function openPlatSheet() {
  const cur = settings.searchScope || 'all';
  openSheet(`<div class="head"><b>Где искать</b></div>${PLATS.map((p) => `<button class="act plat-act ${p.id === cur ? 'on' : ''}" data-do="${p.id}"><span class="plogo">${LOGO[p.id]}</span><span class="pname">${esc(p.name)}<small>${platReady(p) ? esc(p.note) : p.need === 'yt' ? 'нужен ключ YouTube в Настройках' : 'войдите в Spotify в Настройках'}</small></span></button>`).join('')}
    ${CLOSED.map(([n, why]) => `<div class="act plat-act off"><span class="plogo">${LOGO.closed}</span><span class="pname">${esc(n)}<small>${esc(why)}</small></span></div>`).join('')}`, (id) => {
    const p = platOf(id);
    if (!platReady(p)) { showTab('settings'); setTimeout(() => { const g = p.need === 'yt' ? $('#yt-section') : $('#plat-section'); if (g) { g.open = true; g.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 300); return; }
    settings.searchScope = id; saveSettings(); renderPlatBtn();
    const out = $('#search-out'); out.dataset.mode = '';
    if ($('#q').value.trim()) runSearch(); else searchHome();
  });
}
// «Где искать»: одна площадка или везде сразу
function renderSrcChips() {
  const cur = settings.searchScope || 'all';
  const box = $('#src-chips');
  box.innerHTML = SCOPES.filter(([k]) => k !== 'jamendo' || settings.jamendoKey).map(([k, l]) => `<button class="chip ${k === cur ? 'on' : ''}" data-s="${k}">${l}</button>`).join('');
  box.onclick = (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    settings.searchScope = b.dataset.s; saveSettings(); renderSrcChips();
    if ($('#q').value.trim()) runSearch();
  };
}
let linkHint = '';
// «Вставить ссылку»: нашёл песню в SoundCloud / YouTube / Spotify — вставил, и она играет здесь целиком
async function pasteLink() {
  let t = '';
  try { t = await navigator.clipboard.readText(); } catch { toast('Разреши вставку или вставь ссылку в поле поиска'); $('#q').focus(); return; }
  const m = String(t).match(/https?:\/\/\S+/);
  if (!m) { toast('В буфере нет ссылки'); return; }
  linkHint = String(t).replace(m[0], ' ').replace(/слушайте|трек|в яндекс[ .]?музыке|listen to|on spotify|[«»"]/gi, ' ').replace(/\s+/g, ' ').trim();
  $('#q').value = m[0]; $('#screen-search').classList.add('typing'); runSearch();
}
const pasteHTML = () => `<button class="paste-link" id="paste-link">${LOGO.soundcloud}<span><b>Вставить ссылку</b><small>Нашёл песню в SoundCloud, YouTube или Spotify — «Поделиться» → «Скопировать ссылку», вставь сюда, и она заиграет здесь</small></span></button>`;
async function searchHome() {
  if ($('#q').value.trim()) return;
  const out = $('#search-out');
  const scope = settings.searchScope || 'all';
  if (scope !== 'all' && scope !== 'local') {
    if (out.dataset.mode === 'plat:' + scope) return;
    out.dataset.mode = 'plat:' + scope;
    const p = platOf(scope);
    out.innerHTML = `<h3 class="cap sec-title">${esc(p.name)}</h3>${skeleton(6)}`;
    const ch = await chartOf(scope, taste().topNames.slice(0, 6));
    if (out.dataset.mode !== 'plat:' + scope) return;
    out.innerHTML = `<h3 class="cap sec-title">${esc(ch.title)}</h3><div id="chart-list"></div>`;
    if (ch.items.length) renderTracks($('#chart-list'), ch.items); else { $('#chart-list').innerHTML = '<div class="empty">Чарт не загрузился</div>'; out.dataset.mode = ''; }
    return;
  }
  if (out.dataset.mode === 'home' && trendCache) return;
  out.dataset.mode = 'home';
  out.innerHTML = `<h3 class="cap sec-title">Популярное сейчас</h3>${skeleton(5)}`;
  try {
    if (!trendCache || Date.now() - trendCache.t > 10 * 60000) trendCache = { t: Date.now(), items: await audius.trending({ limit: 20, time: 'week' }) };
    if ($('#q').value.trim()) return;
    const chart = trendCache.chart || (trendCache.chart = await deezer.chart(15).catch(() => []));
    const remixes = trendCache.remixes || (trendCache.remixes = (await audius.search('remix', { limit: 40 }).catch(() => [])).filter((t) => REMIX.test(t.title)).sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 8));
    if ($('#q').value.trim()) return;
    const ruTaste = langPref() === 'ru';
    out.innerHTML = (ruTaste ? `<h3 class="cap sec-title">Твои артисты</h3><div class="shelf" id="my-artists">${taste().topNames.slice(0, 10).map((n) => `<button class="acard" data-artist="${esc(n)}"><i style="background-image:url('${esc(picCache[n] || '')}')"></i><b>${esc(n)}</b></button>`).join('')}</div>` : '') + (chart.length ? `<h3 class="cap sec-title" id="chart-h">Популярное сейчас</h3><div class="chips" id="genres">${GENRES.map(([id, n]) => `<button class="chip ${id === 0 ? 'on' : ''}" data-g="${id}">${n}</button>`).join('')}${QUICK.map(([l, v]) => `<button class="chip" data-q="${esc(v)}">${l}</button>`).join('')}</div><div id="chart-list"></div>` : '') + (remixes.length ? '<h3 class="cap sec-title">Ремиксы <button class="text-link" id="rmx-more">Все</button></h3><div id="rmx-list"></div>' : '') + '<h3 class="cap sec-title">Полные треки</h3><div id="trend-list"></div>';
    if (remixes.length) { renderTracks($('#rmx-list'), remixes); $('#rmx-more').onclick = () => { sType = 'remix'; renderTypeChips(); $('#q').value = 'remix'; $('#screen-search').classList.add('typing'); runSearch(); }; }
    const gb = $('#genres');
    if (gb && gb.children.length > 8) { gb.insertAdjacentHTML('afterend', '<button class="text-link" id="genres-all">Все жанры</button>'); $('#genres-all').onclick = (e) => { gb.classList.add('all'); e.currentTarget.remove(); }; }
    $('#my-artists')?.addEventListener('click', (e) => { const b = e.target.closest('[data-artist]'); if (b) openArtist(b.dataset.artist, API); });
    if (ruTaste) taste().topNames.slice(0, 10).forEach((n) => { if (!(n in picCache)) artistPic(n).then((pic) => { const i = $(`#my-artists [data-artist="${CSS.escape(n)}"] i`); if (pic && i) i.style.backgroundImage = `url('${pic}')`; }); });
    if (ruTaste) { chartOf('itunes').then((c) => { if (c.items.length && $('#chart-list') && !$('#genres .chip.on:not([data-g="0"])')) { $('#chart-h').textContent = 'Чарт России'; renderTracks($('#chart-list'), c.items); } }); }
    if (chart.length) renderTracks($('#chart-list'), chart);
    $('#genres')?.addEventListener('click', async (e) => {
      const qb = e.target.closest('[data-q]'); if (qb) { $('#q').value = qb.dataset.q; runSearch(); return; }
      const b = e.target.closest('[data-g]'); if (!b) return;
      $$('#genres .chip').forEach((c) => c.classList.toggle('on', c === b));
      $('#chart-h').textContent = b.dataset.g === '0' ? 'Популярное сейчас' : 'Чарт: ' + b.textContent;
      $('#chart-list').innerHTML = skeleton(5);
      const list = await genreChart(+b.dataset.g).catch(() => []);
      renderTracks($('#chart-list'), list);
    });
    renderTracks($('#trend-list'), trendCache.items.slice(0, 6));
  } catch { out.innerHTML = '<div class="empty"><span class="pen">Нет подключения</span>Свои файлы и скачанное играют и без сети.</div>'; trendCache = null; }
}
async function runSearch() {
  const text = $('#q').value.trim(), out = $('#search-out');
  if (!text) { out.dataset.mode = ''; searchHome(); return; }
  const my = ++seq;
  out.dataset.mode = 'res';
  out.innerHTML = skeleton(7);
  if (/^https?:\/\//i.test(text)) { const ok = await linkSearch(text, my); if (ok) return; }
  const scope = settings.searchScope || 'all';
  if (sType === 'artists' || sType === 'albums') {
    const list = await (sType === 'artists' ? deezer.searchArtists(text, 25) : deezer.searchAlbums(text, 25)).catch(() => []);
    if (my !== seq) return;
    if (!list.length) { out.innerHTML = '<div class="empty"><span class="pen">Ничего не нашлось</span></div>'; return; }
    out.innerHTML = `<div class="ent-list">${list.map((x, i) => sType === 'artists'
      ? `<button class="ent" data-i="${i}"><i class="round" style="background-image:url('${esc(x.picture_medium || '')}')"></i><span><b>${esc(x.name)}</b><small>Исполнитель${x.nb_fan ? ' · ' + Number(x.nb_fan).toLocaleString('ru-RU') : ''}</small></span>${ic('chev')}</button>`
      : `<button class="ent" data-i="${i}"><i style="background-image:url('${esc(x.cover_medium || '')}')"></i><span><b>${esc(x.title)}</b><small>${({ album: 'Альбом', single: 'Сингл', ep: 'EP' }[x.record_type] || 'Альбом')} · ${esc(x.artist?.name || '')}</small></span>${ic('chev')}</button>`).join('')}</div>`;
    out.querySelector('.ent-list').onclick = (e) => { const b = e.target.closest('.ent'); if (!b) return; const x = list[+b.dataset.i]; if (sType === 'artists') openArtist(x, API); else { $('#artist-view').hidden = false; openAlbum(x, x.artist || { name: '' }, API); } };
    return;
  }
  if (sType === 'remix') {
    const items = await remixSearch(text);
    if (my !== seq) return;
    if (!items.length) { out.innerHTML = '<div class="empty"><span class="pen">Ремиксов не нашлось</span></div>'; return; }
    out.innerHTML = `<h3 class="cap sec-title">Ремиксы и версии</h3><div id="res-list"></div>`;
    renderTracks($('#res-list'), items); return;
  }
  const names = { audius: 'Audius', itunes: 'Apple Music', deezer: 'Deezer', jamendo: 'Jamendo', local: 'Мои файлы', youtube: 'YouTube', soundcloud: 'SoundCloud', spotify: 'Spotify' };
  const where = scope === 'all' ? '' : ' на ' + (names[scope] || scope);
  let shown = false;
  // быстрые результаты — сразу; SoundCloud / YouTube / Spotify дописываются, не сбивая прокрутку
  const show = ({ items, errors, relaxed }, final) => {
    if (my !== seq) return;
    const failed = errors.map((e) => names[e] || e).join(', ');
    if (!items.length) {
      if (!final) return;
      out.innerHTML = `<div class="empty"><span class="pen">${failed && errors.length && scope !== 'all' ? 'Нет связи с ' + failed : 'Ничего не нашлось' + where}</span>${scope !== 'all' ? 'Попробуйте искать везде.' : 'Попробуйте только название или только исполнителя.'}${failed ? '<br><br><button class="btn" id="retry">Повторить</button>' : ''}</div>${platformsHTML(text)}`;
      if ($('#retry')) $('#retry').onclick = runSearch;
      return;
    }
    if (!shown) {
      shown = true;
      bus.emit('searched', text);
      if (sType === 'all') bestArtist(text, my);
      sugSeq++; hideSuggest();
      out.innerHTML = `<div id="best"></div><h3 class="cap sec-title"><span id="res-h">${relaxed ? 'Похожее' : 'Песни'}${where}</span><small class="res-more" id="res-more">${final ? '' : 'ищу на SoundCloud и YouTube…'}</small></h3><div id="res-list"></div><p class="foot" id="res-fail"></p>${platformsHTML(text)}`;
    }
    if (final) { $('#res-more').textContent = ''; $('#res-fail').textContent = failed ? 'Не ответили: ' + failed : ''; }
    const full = items.filter((t) => !t.preview), prev = items.filter((t) => t.preview);
    if (full.length && prev.length && sType !== 'remix') {
      $('#res-list').innerHTML = `<div id="res-full"></div><h3 class="cap sec-title res-sub">Ещё — полная версия ищется при нажатии</h3><div id="res-prev"></div>`;
      renderTracks($('#res-full'), full); renderTracks($('#res-prev'), prev);
      $('#res-h').textContent = 'Целиком' + where;
      prefetchFull(prev.slice(0, 8), () => my === seq ? $('#res-prev') : null);
    } else { renderTracks($('#res-list'), items); prefetchFull(items.slice(0, 8), () => my === seq ? $('#res-list') : null); }
  };
  const typed = searchTyped; searchTyped = false;
  const res = await smartSearch(text, scope, { onPartial: (r) => show(r, false), slowDelay: typed ? 600 : 0, isStale: () => my !== seq, typing: () => typed && Date.now() - lastKeyAt < 1500 });
  show(res, true);
}

function platformsHTML(q) {
  if ((settings.look?.skin || 'minimal') === 'minimal') return `<button class="nav-row plat-open" data-q="${esc(q)}">${ic('upload')}<span>Открыть в другом приложении</span></button>`;
  return `<h3 class="cap sec-title">Нет нужного? Открыть запрос в приложении</h3><div class="plat">${PLATFORMS.map(([n, f]) => `<a class="chip" href="${esc(f(q))}" target="_blank" rel="noopener">${n} ↗</a>`).join('')}</div><p class="foot plat-note">Эти сервисы не дают слушать свою музыку в чужих плеерах, поэтому они открываются в своём приложении.</p>`;
}

// ───────────────────────── МОЁ ─────────────────────────
let libTab = null;
async function loadLocal() {
  try { const l = await files.list(); localMap = new Map(l.map((t) => [t.id, t])); } catch { /* нет IndexedDB */ }
}
// ═════════ Главная: полки под волной (миксы, недавнее, ремиксы, чарт, релизы, артисты) ═════════
let homeCache = null, homeData = {};
const shelf = (title, items, more) => items.length ? `<section class="shelf-sec"><h3 class="cap sec-title">${title}${more ? `<button class="text-link" data-more="${more}">Все</button>` : ''}</h3><div class="shelf">${items}</div></section>` : '';
const tcard = (t, i, key) => `<button class="tcard" data-sh="${key}" data-i="${i}"><i style="background-image:url('${esc(t.cover || '')}')">${t.cover ? '' : `<span>${esc(initial(t))}</span>`}</i><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></button>`;
async function renderHome(force) {
  const box = $('#home-feed'); if (!box) return;
  const ts = taste();
  const top = ts.topNames.slice(0, 3);
  const recent = []; const seen = new Set();
  for (const t of lib.history) { const k = t.id; if (seen.has(k)) continue; seen.add(k); recent.push(t); if (recent.length >= 12) break; }
  homeData.recent = recent;
  const mixesHTML = () => top.map((n, i) => `<button class="mix" data-mix="${esc(n)}"><i class="mx${i}${picCache[n] ? ' ph' : ''}"${picCache[n] ? ` style="background-image:linear-gradient(180deg,transparent 45%,rgba(0,0,0,.55)),url('${esc(picCache[n])}')"` : ''}><b>${esc(n)}</b></i><span>Микс ${i + 1}</span><small>${esc(n)} и похожие</small></button>`).join('');
  const sk = '<div class="shelf">' + '<div class="tcard sk"><i></i><b></b></div>'.repeat(4) + '</div>';
  const ru = langPref() === 'ru';
  const draw = () => {
    const d = homeData;
    box.innerHTML = shelf('Миксы для тебя', mixesHTML())
      + shelf('Недавно играли', recent.map((t, i) => tcard(t, i, 'recent')).join(''))
      + (d.remix ? shelf('Ремиксы недели', d.remix.map((t, i) => tcard(t, i, 'remix')).join(''), 'remix') : `<section class="shelf-sec"><h3 class="cap sec-title">Ремиксы недели</h3>${sk}</section>`)
      + (d.chart ? `<section class="shelf-sec"><h3 class="cap sec-title">${ru && top.length ? 'Подборка для тебя' : 'Чарт'}<button class="text-link" data-more="${ru && top.length ? 'wave' : 'chart'}">${ru && top.length ? 'Волна' : 'Все'}</button></h3><div class="chart5">${d.chart.slice(0, 5).map((t, i) => `<button class="c5" data-sh="chart" data-i="${i}"><em>${i + 1}</em><i style="background-image:url('${esc(t.cover || '')}')"></i><span><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></span></button>`).join('')}</div></section>` : '')
      + (d.rel ? shelf('Новые релизы', d.rel.map((a, i) => `<button class="tcard" data-al="${i}"><i style="background-image:url('${esc(a.cover_medium || a.cover_big || '')}')"></i><b>${esc(a.title)}</b><small>${esc(a.artist?.name || '')}</small></button>`).join('')) : '')
      + (d.artists?.length ? shelf('Тебе может понравиться', d.artists.map((a, i) => `<button class="acard" data-ar="${i}"><i style="background-image:url('${esc(a.picture_medium || '')}')"></i><b>${esc(a.name)}</b></button>`).join('')) : '')
      + (d.fresh ? shelf(ru && top.length ? 'Твои артисты на SoundCloud' : 'Полные треки', d.fresh.map((t, i) => tcard(t, i, 'fresh')).join('')) : '');
  };
  draw();
  if (top.some((n) => !(n in picCache))) Promise.all(top.map(artistPic)).then(() => draw());
  if (homeCache && !force && Date.now() - homeCache < 10 * 60000) return;
  homeCache = Date.now();
  const [remix, chart, rel, fresh, artists] = await Promise.all([
    (ru ? Promise.all([...top.map((n) => deezer.search(n + ' remix', { limit: 10 }).catch(() => [])), deezer.search('ремикс рэп', { limit: 15 }).catch(() => [])]).then((x) => { const seen = new Set(); return x.flat().filter((t) => { const k = (t.artist + '|' + t.title).toLowerCase(); return (REMIX.test(t.title) || /ремикс/i.test(t.title)) && !seen.has(k) && seen.add(k); }).slice(0, 14); })
      : audius.search('remix', { limit: 40 }).then((l) => l.filter((t) => REMIX.test(t.title)).sort((a, b) => (b.plays || 0) - (a.plays || 0)).slice(0, 12))).catch(() => []),
    (ru && top.length ? buildBatch('my', {}) : deezer.chart(20)).catch(() => []),
    deezer.releases(14).catch(() => []),
    (ru && top.length ? chartOf('soundcloud', top).then((c) => c.items.slice(0, 14)) : audius.trending({ time: 'week', limit: 12 })).catch(() => []),
    (async () => { if (!top[0]) return []; const a = await deezer.artistByName(top[0]); return a ? (await deezer.related(a.id, 12)).slice(0, 12) : []; })().catch(() => []),
  ]);
  homeData = { recent, remix, chart, rel, fresh, artists };
  draw();
}
function initHome() {
  const box = $('#home-feed');
  box.addEventListener('click', (e) => {
    const mx = e.target.closest('[data-mix]'); if (mx) { playMix(mx.dataset.mix); return; }
    const c = e.target.closest('[data-sh]'); if (c) { const list = homeData[c.dataset.sh] || []; playList(list.map(hydrate), +c.dataset.i); return; }
    const al = e.target.closest('[data-al]'); if (al) { const a = homeData.rel[+al.dataset.al]; showTab('search'); $('#artist-view').hidden = false; openAlbum(a, a.artist || { name: '' }, API); return; }
    const ar = e.target.closest('[data-ar]'); if (ar) { showTab('search'); openArtist(homeData.artists[+ar.dataset.ar], API); return; }
    const m = e.target.closest('[data-more]');
    if (m && m.dataset.more === 'wave') { startWave('my'); return; }
    if (m) { showTab('search'); if (m.dataset.more === 'remix') { sType = 'remix'; renderTypeChips(); $('#q').value = 'remix'; $('#screen-search').classList.add('typing'); runSearch(); } }
  });
  renderHome();
  bus.on('likes', () => { if (tab === 'wave') renderHome(); });
}
const picCache = LS.get('artpics', {});
async function artistPic(name) {
  if (name in picCache) return picCache[name];
  const a = await deezer.artistByName(name).catch(() => undefined);
  if (a === undefined) return null;
  picCache[name] = a?.picture_big || a?.picture_medium || null; LS.set('artpics', picCache);
  return picCache[name];
}
// «Микс»: песни исполнителя и похожих — как дейли-миксы
async function playMix(name) {
  toast('Собираю микс…');
  const viaWave = () => startWave('artist:' + name);
  try {
    const a = await deezer.artistByName(name); if (!a) throw 0;
    const rel = (await deezer.related(a.id, 8).catch(() => [])).slice(0, 6);
    const lists = await Promise.all([deezer.top(a.id, 8), ...rel.map((r) => deezer.top(r.id, 3).catch(() => []))]);
    const mix = []; const L = lists.map((l) => l.slice());
    while (L.some((l) => l.length)) for (const l of L) if (l.length) mix.push(l.shift());
    if (!mix.length) throw 0;
    playList(mix, 0);
  } catch { viaWave(); }
}
const LIB_CATS = [['playlists', 'Плейлисты', 'lib'], ['likes', 'Избранное', 'heart'], ['news', 'Новинки', 'wave'], ['files', 'Файлы', 'upload'], ['offline', 'Скачанное', 'dl'], ['history', 'История', 'queue'], ['stats', 'Итоги', 'gauge']];
async function renderLibrary() {
  const out = $('#lib-out'), act = $('#lib-actions');
  let list = [];
  act.innerHTML = '';
  out.onclick = null;
  $('#lib-title').hidden = !!libTab;
  if (!libTab) {
    await loadLocal();
    const n = { playlists: PL.list.length, likes: lib.likes.length, history: lib.history.length, files: [...localMap.values()].filter((t) => t.local).length, offline: [...localMap.values()].filter((t) => !t.local).length };
    const top = taste().topNames.slice(0, 3);
    const mixes = top.length ? `<h3 class="cap sec-title">Миксы для тебя</h3><div class="mixes">${top.map((n, i) => `<button class="mix" data-mix="${esc(n)}"><i class="mx${i}"><b>${esc(n)}</b></i><span>Микс ${i + 1}</span><small>${esc(n)} и похожие</small></button>`).join('')}</div>` : '';
    out.innerHTML = mixes + `<div class="lib-cats">${LIB_CATS.filter(([k]) => !(k === 'offline' || k === 'history') || n[k]).map(([k, l, i]) => `<button data-k="${k}">${ic(i)}<span>${l}</span>${n[k] ? `<em>${n[k]}</em>` : ''}${ic('chev')}</button>`).join('')}</div>`;
    out.onclick = (e) => { const mx = e.target.closest('[data-mix]'); if (mx) { playMix(mx.dataset.mix); return; } const b = e.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === 'stats') { renderStats($('#stats-view'), API); return; } libTab = b.dataset.k; renderLibrary(); $('#screen-library').scrollTop = 0; };
    return;
  }
  const name = LIB_CATS.find(([k]) => k === libTab)?.[1] || '';
  act.innerHTML = `<button class="back-link" id="lib-back">${ic('back')}Моё</button><h1 class="pen lib-h">${name}</h1>`;
  $('#lib-back').onclick = () => { libTab = null; renderLibrary(); };
  if (libTab === 'playlists') { renderPlaylists(out, act, API); return; }
  if (libTab === 'news') { renderReleases(out); return; }
  if (libTab === 'likes') list = lib.likes;
  else if (libTab === 'history') list = lib.history;
  else {
    await loadLocal();
    list = [...localMap.values()].filter((t) => (libTab === 'files' ? t.local : !t.local));
  }
  if (libTab === 'files') act.insertAdjacentHTML('beforeend', `<button class="text-link" id="add-files">${ic('plus')}Добавить из «Файлов»</button>`);
  if (list.length) {
    act.insertAdjacentHTML('beforeend', `<div class="lib-pp"><button class="btn" id="lib-play">${ic('play')}Играть</button><button class="btn" id="lib-shuf">${ic('shuffle')}Вперемешку</button></div>`);
    renderTracks(out, list);
  } else {
    const msg = { likes: 'Отмечайте песни сердечком', files: 'Добавьте музыку из «Файлов»', offline: 'Скачанных песен нет', history: 'Пока пусто' }[libTab];
    out.innerHTML = `<div class="empty">${msg}${libTab !== 'files' ? `<div class="empty-cta"><button class="text-link" data-go="search">Найти музыку</button></div>` : ''}</div>`;
    out.onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b) return; showTab('search'); setTimeout(() => $('#q').focus(), 300); };
  }
  $('#add-files')?.addEventListener('click', () => $('#file-in').click());
  $('#lib-play')?.addEventListener('click', () => playList(list.map(hydrate), 0));
  $('#lib-shuf')?.addEventListener('click', () => { setShuffle(true); playList(list.map(hydrate).sort(() => Math.random() - 0.5), 0); });
}
function initLibrary() {
  $('#file-in').addEventListener('change', async (e) => { const fl = [...e.target.files]; e.target.value = ''; if (fl.length) await importFiles(fl); });
  bus.on('likes', () => { if (tab === 'library') renderLibrary(); });
  bus.on('files', () => { if (tab === 'library') renderLibrary(); });
}
function audioDuration(file) {
  return new Promise((res) => {
    const a = new Audio(), u = URL.createObjectURL(file);
    const done = (d) => { URL.revokeObjectURL(u); res(isFinite(d) ? d : 0); };
    a.preload = 'metadata'; a.onloadedmetadata = () => done(a.duration); a.onerror = () => done(0);
    setTimeout(() => done(0), 5000); a.src = u;
  });
}
async function importFiles(list) {
  let ok = 0;
  for (const f of list) {
    try {
      const tags = await readTags(f);
      const base = f.name.replace(/\.[^.]+$/, '');
      let title = tags.title, artist = tags.artist;
      if (!title) { const m = base.split(/\s[-–—]\s/); if (m.length > 1) { artist = artist || m[0].trim(); title = m.slice(1).join(' - ').trim(); } else title = base; }
      const duration = await audioDuration(f);
      await files.put({ id: 'local:' + uid(), kind: 'local', src: 'local', title, artist: artist || 'Неизвестный исполнитель', album: tags.album, genre: tags.genre, duration, coverBlob: tags.cover || null, added: Date.now() + ok }, f);
      ok++; toast(`Добавлено ${ok} из ${list.length}`, 1500);
    } catch (err) { console.warn(err); toast('Не удалось добавить «' + f.name + '»'); }
  }
  await loadLocal(); bus.emit('files');
  if (ok) toast(`Готово: добавлено ${ok}`);
}

const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
// ───────────────────────── НАСТРОЙКИ ─────────────────────────
function applyTheme(name) {
  settings.theme = name; saveSettings();
  applyAppearance();
  $$('.theme').forEach((b) => b.classList.toggle('on', b.dataset.t === name));
  API.onThemeChange?.();
}
function paintTheme(name) {
  document.body.dataset.theme = name;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMES[name]?.meta || '#cfe4fa');
  V.wallpaper.setTheme(name);
  if (name === 'cover' && document.body.dataset.skin !== 'minimal') applyCoverAccent(V.wallpaper.coverPal); else if (document.body.dataset.skin !== 'minimal') clearCoverAccent();
  refreshColors();
  $$('.theme').forEach((b) => b.classList.toggle('on', b.dataset.t === name));
}
function applyCoverAccent(pal) {
  if (!pal) return;
  const b = document.body.style, a = accentFrom(pal[0]);
  b.setProperty('--accent', toCss(a));
  b.setProperty('--accent-2', toCss(pal[1] || pal[0]));
  b.setProperty('--accent-3', toCss((pal[2] || pal[0]).map((v) => Math.round(v + (255 - v) * 0.45))));
  refreshColors();
}
function clearCoverAccent() { ['--accent', '--accent-2', '--accent-3'].forEach((k) => document.body.style.removeProperty(k)); }
function refreshColors() {
  const cs = getComputedStyle(document.body);
  const a = cs.getPropertyValue('--accent').trim(), b = cs.getPropertyValue('--accent-2').trim(), c = cs.getPropertyValue('--accent-3').trim();
  // волна — лёгкая, «облачная»: светлое ядро, белое свечение (в «Ночи» — насыщеннее)
  const dark = document.body.dataset.theme === 'night';
  const flat = ['minimal', 'paper', 'retro', 'classic'].includes(document.body.dataset.skin);
  V.orb?.setColors(dark || flat ? [a, b, c] : [b, c, '#ffffff']); V.wavebars?.setColors(a, b);
}
function themePreview(k) {
  const t = THEMES[k], c = (x) => `rgb(${x.join(',')})`;
  if (k === 'cover') return `linear-gradient(135deg, #ff9a6b, #7ab8ff 55%, #b79cff)`;
  return `radial-gradient(circle at 25% 30%, ${c(t.blobs[0])}, transparent 60%), radial-gradient(circle at 75% 70%, ${c(t.blobs[1])}, transparent 60%), linear-gradient(180deg, ${c(t.bg[0])}, ${c(t.bg[1])})`;
}
function initSettings() {
  $('#themes').innerHTML = Object.entries(THEMES).map(([k, t]) => `<button class="theme" data-t="${k}"><div class="sw" style="background:${themePreview(k)}"></div><span>${t.name}</span></button>`).join('');
  $('#themes').addEventListener('click', (e) => { const b = e.target.closest('.theme'); if (b) applyTheme(b.dataset.t); });
  const mo = $('#set-motion'); mo.checked = settings.motion !== false;
  mo.addEventListener('change', () => { settings.motion = mo.checked; saveSettings(); V.wallpaper.motion = mo.checked; });

  const yk = $('#yt-key'); yk.value = settings.ytKey || '';
  const fy = $('#set-fullyt'); fy.checked = settings.fullYT !== false;
  fy.addEventListener('change', () => { settings.fullYT = fy.checked; saveSettings(); });
  const ytStatus = (ok, msg) => { const el = $('#yt-status'); el.textContent = msg; $('#yt-val').textContent = settings.ytKey ? 'Вкл' : '30 с'; el.classList.toggle('ok', ok === true); el.classList.toggle('bad', ok === false); };
  const ytSet = $('.yt-set'); ytSet.classList.toggle('has-key', !!settings.ytKey);
  $('#yt-change').addEventListener('click', () => ytSet.classList.remove('has-key'));
  if (settings.ytKey) ytStatus(true, '✓ Полные песни включены — популярное играет целиком.');
  $('#yt-save').addEventListener('click', async () => {
    const k = yk.value.trim();
    if (!k) { settings.ytKey = ''; saveSettings(); ytStatus(null, 'Ключ удалён. Популярные песни снова по 30 секунд.'); return; }
    ytStatus(null, 'Проверяю ключ…');
    try { await yt.check(k); settings.ytKey = k; saveSettings(); ytStatus(true, '✓ Полные песни включены — популярное играет целиком.'); ytSet.classList.add('has-key'); toast('Ключ YouTube работает'); }
    catch (e) { ytStatus(false, 'Не получилось: ' + e.message + '. Проверь, что ключ скопирован полностью.'); }
  });
  const wp = $('#set-wprev'); wp.checked = settings.wavePreviews !== false;
  wp.addEventListener('change', () => { settings.wavePreviews = wp.checked; saveSettings(); });
  const fx = $('#set-fx'); fx.checked = settings.fx === false;
  fx.addEventListener('change', () => {
    settings.fx = !fx.checked; saveSettings();
    openSheet(`<div class="head"><b>Нужен перезапуск</b><span>${fx.checked ? 'Музыка будет надёжно играть с выключенным экраном (режимы звука отключатся).' : 'Режимы звука снова включатся.'}</span></div><button class="act on" data-do="r">${ic('repeat')}Перезапустить сейчас</button><button class="act" data-do="l">Позже</button>`, (a) => { if (a === 'r') location.reload(); });
  });
  const srcs = [['audius', 'Audius', 'полные треки, ремиксы, андеграунд'], ['itunes', 'Apple', 'обычный каталог, но только 30-секундные превью'], ['deezer', 'Deezer', 'обычный каталог, превью 30 с; подсказывает похожих исполнителей'], ['local', 'Мои файлы', 'музыка, добавленная с телефона'], ['jamendo', 'Jamendo', 'свободная музыка (нужен ключ)']];
  $('#sources-set').innerHTML = srcs.map(([k, n, d]) => `<label class="row-set"><span>${n}<small>${d}</small></span><span class="switch"><input type="checkbox" data-s="${k}" ${settings.sources[k] ? 'checked' : ''}><i></i></span></label>`).join('');
  $('#sources-set').addEventListener('change', (e) => {
    const k = e.target.dataset.s; if (!k) return;
    if (k === 'jamendo' && e.target.checked && !settings.jamendoKey) { e.target.checked = false; toast('Сначала вставь ключ Jamendo ниже'); return; }
    settings.sources[k] = e.target.checked; saveSettings(); renderSrcChips();
  });
  const jk = $('#jam-key'); jk.value = settings.jamendoKey || '';
  jk.addEventListener('change', () => { settings.jamendoKey = jk.value.trim(); if (settings.jamendoKey) settings.sources.jamendo = true; saveSettings(); renderSrcChips(); $$('#sources-set input[data-s=jamendo]').forEach((i) => { i.checked = !!settings.sources.jamendo; }); toast(settings.jamendoKey ? 'Ключ Jamendo сохранён' : 'Ключ удалён'); });

  $('#set-eq').addEventListener('click', () => { openPlayer(); setTimeout(() => openPanel('eq'), 120); });
  $('#set-sleep').addEventListener('click', openSleepSheet);
  $('#set-clear').addEventListener('click', () => openSheet(`<div class="head"><b>Стереть лайки и историю?</b><span>«Моя волна» забудет твой вкус. Файлы останутся.</span></div><button class="act danger" data-do="y">${ic('trash')}Стереть</button><button class="act" data-do="n">${ic('x')}Отмена</button>`, (a) => { if (a === 'y') { lib.clearAll(); toast('Готово'); } }));
  bus.on('sleep', () => { $('#set-sleep-t').textContent = P.sleep ? (P.sleep.end ? 'Сон: до конца трека' : 'Сон: включён') : 'Таймер сна'; });
}

// ───────────────────────── ПЛЕЕР ─────────────────────────
const pl = () => $('#player');
function openPlayer() { playerOpen = true; document.body.classList.add('pl-open'); pl().classList.add('open'); pl().setAttribute('aria-hidden', 'false'); V.wavebars?.resize(); }
function closePlayer() { closePanels(); playerOpen = false; document.body.classList.remove('pl-open'); pl().classList.remove('open'); pl().setAttribute('aria-hidden', 'true'); pl().style.transform = ''; }
function openPanel(n) { closePanels(true); $('#panel-' + n).classList.add('open'); pl().classList.add('sub'); if (n === 'queue') renderQueue(); if (n === 'lyrics') { paintLyrics(); scrollLyrics(true); } if (n === 'eq') syncEq(); }
function closePanels(keepSub) { $$('.panel.open').forEach((p) => p.classList.remove('open')); if (!keepSub) pl().classList.remove('sub'); }

let lyr = { status: 'none', synced: [], plain: null, idx: -2 };
let lastTrackId = null;

async function onTrack(t) {
  if (!t) return;
  $('#mini').hidden = false;
  $('#pl-title').textContent = t.title; $('#pl-artist').textContent = t.artist;
  $('#mini-title').textContent = t.title; $('#mini-artist').textContent = t.artist;
  const th = hydrate(t);
  $('#mini-cover').innerHTML = coverIn(th);
  const img = $('#cover-img'); img.classList.remove('ready');
  $('#cover-ph').textContent = (t.title || '♪').trim().charAt(0).toUpperCase();
  if (th.cover) { img.onload = () => img.classList.add('ready'); img.src = th.cover; $('#cover-ph').style.display = 'none'; } else { img.removeAttribute('src'); $('#cover-ph').style.display = ''; }
  $('#pl-ctx').textContent = P.wave ? moodLabel(P.wave.mood) : (SRC_LABEL[t.src] || 'Плеер');
  $('#t-dur').textContent = fmt(t.duration);
  document.title = `${t.title} — ${t.artist}`;
  updateLikeBtn(); updateOfflineBtn(); markCurrent();
  loadLyrics(t);
  const pal = await extractPalette(th.cover, t.title + t.artist);
  if (P.current?.id !== t.id) return;
  V.wallpaper.setCoverPalette(pal, document.body.dataset.theme === 'cover');
  $('#player').style.setProperty('--glow', `rgba(${pal[0].join(',')},.5)`);
  const dk = (c, k) => c.map((v) => Math.round(v * k));
  $('#player').style.setProperty('--pc', `rgb(${dk(pal[0], 0.42).join(',')})`);
  $('#player').style.setProperty('--pc2', `rgb(${dk(pal[1] || pal[0], 0.22).join(',')})`);
  if (document.body.dataset.theme === 'cover' && document.body.dataset.skin !== 'minimal') applyCoverAccent(pal);
  lastTrackId = t.id;
}
function updateLikeBtn() { const on = P.current && lib.isLiked(P.current.id); $('#pl-like').classList.toggle('on', !!on); }
function updateOfflineBtn() {
  const t = P.current, b = $('#t-off');
  if (!t) return;
  b.hidden = !!t.local || !!t.preview;
  const has = files.has(t.id);
  b.classList.toggle('on', has); $('#t-off-l').textContent = has ? 'Сохранён' : 'Офлайн';
}
function updateState() {
  const playing = engine.playing, loading = P.loading;
  const icon = ic(playing ? 'pause' : 'play');
  $('#c-play').firstElementChild.outerHTML = ic(playing ? 'pause' : 'play');
  $('#mini-play').innerHTML = icon;
  $('#c-play').classList.toggle('loading', loading);
  $('#cover').classList.toggle('playing', playing); $('#cover').classList.toggle('paused', !playing);
  $('#c-shuffle').classList.toggle('on', P.shuffle);
  const r = $('#c-repeat'); r.classList.toggle('on', P.repeat !== 'off'); r.innerHTML = ic(P.repeat === 'one' ? 'repeat1' : 'repeat');
  $('#t-dis').hidden = !P.wave;
  $('#cover').classList.toggle('yt', P.full === 'yt');
  $('#cover').classList.toggle('sc', P.full === 'sc');
  if (P.full === 'sc' && P.current?.cover) $('#sc-wrap').style.setProperty('--sc-bg', `url('${P.current.cover}')`);
  document.body.classList.toggle('ytmode', P.full === 'yt' || P.full === 'sc');
  if (P.full !== 'yt' && P.full !== 'sc') { $('#yt-help').hidden = true; $('#yt-tap').hidden = true; }
  const tr = P.current;
  $('#t-off').hidden = !tr || !!tr.local || !!tr.preview;
  $('#pl-ctx').textContent = (P.wave ? moodLabel(P.wave.mood) : (P.full === 'yt' ? 'Целиком · YouTube' : P.full === 'sc' ? 'Целиком · SoundCloud' : P.full === 'audius' ? 'Целиком · Audius' : SRC_LABEL[P.current?.src] || 'Плеер')) + (P.wave && P.full === 'yt' ? ' · целиком' : '');
  const fb = $('#t-full'); fb.hidden = !tr?.preview; fb.classList.toggle('on', P.full === 'yt'); $('#t-full-l').textContent = P.full === 'yt' ? 'Целиком ✓' : 'Целиком';
  $('#mini').classList.toggle('hide', playerOpen);
  updateWaveState(); markCurrent();
  const s = P.sleep; $('#t-sleep').classList.toggle('on', !!s); $('#t-sleep-l').textContent = s ? (s.end ? 'До конца' : 'Сон ✓') : 'Сон';
}

// ---- тексты ----
async function loadLyrics(t, force = false) {
  lyr = { status: 'loading', synced: [], plain: null, idx: -2, id: t.id };
  renderLyrics();
  const r = await getLyrics(t, { force }).catch(() => ({ error: true }));
  if (P.current?.id !== t.id) return;
  const off = getOffset(t.id);
  if (r?.error) lyr = { status: 'error', synced: [], plain: null, idx: -2, id: t.id };
  else if (r?.instrumental) lyr = { status: 'instr', synced: [], plain: null, idx: -2, id: t.id };
  else if (r) lyr = { status: r.synced.length ? 'synced' : 'plain', synced: r.synced, plain: r.plain, idx: -2, id: t.id, name: r.name, off, dur: r.dur || 0, fixed: false };
  else lyr = { status: 'none', synced: [], plain: null, idx: -2, id: t.id };
  renderLyrics();
}
// «Другой вариант»: выбрать текст из найденных
function openLyricsChoice() {
  const t = P.current; if (!t) return;
  const list = candidates(t.id);
  if (!list.length) { toast('Других вариантов нет — нажми «Искать снова»'); return; }
  openSheet(`<div class="head"><b>Выбери текст</b><span>найденные варианты для этой песни</span></div>${list.map((c) => `<button class="act ${c.name === lyr.name ? 'on' : ''}" data-do="${c.id}">${ic('lyrics')}${esc(c.name)}${c.synced ? ' · синхр.' : ''}${c.dur ? ' · ' + fmt(c.dur) : ''}</button>`).join('')}`,
    (id) => { choose(t.id, +id); loadLyrics(t, true); });
}
function renderLyrics() {
  const body = $('#lyr-body'), peek = $('#lyric-now'), pk = $('#lyric-peek');
  body.classList.toggle('plain', lyr.status === 'plain');
  pk.classList.toggle('none', lyr.status !== 'synced' && lyr.status !== 'plain');
  pk.hidden = lyr.status === 'none' || lyr.status === 'instr';
  if (lyr.status === 'loading') { body.innerHTML = '<div class="lyr-msg"><span class="pen">Ищу текст…</span></div>'; peek.textContent = 'Ищу текст…'; }
  else if (lyr.status === 'none') { body.innerHTML = '<div class="lyr-msg"><span class="pen">Текста нет</span><button class="chip" data-lyr="retry">Искать снова</button> <button class="chip" data-lyr="alt">Другой вариант</button></div>'; peek.textContent = 'Текст не найден'; }
  else if (lyr.status === 'error') { body.innerHTML = '<div class="lyr-msg"><span class="pen">Нет связи</span><button class="chip" data-lyr="retry">Искать снова</button></div>'; peek.textContent = 'Текст не загрузился — нажми, чтобы повторить'; }
  else if (lyr.status === 'instr') { body.innerHTML = '<div class="lyr-msg"><span class="pen">Без слов</span>Это инструментальная песня.</div>'; peek.textContent = '♪ инструментал'; }
  else if (lyr.status === 'plain') { body.innerHTML = lyr.plain.split('\n').map((l) => `<p class="ln">${esc(l) || '&nbsp;'}</p>`).join(''); peek.textContent = (lyr.plain.split('\n').find((l) => l.trim()) || '').trim(); }
  else { body.innerHTML = lyr.synced.map((l, i) => `<p class="ln" data-i="${i}">${esc(l.text) || '♪'}</p>`).join(''); peek.textContent = lyr.synced[0]?.text || '♪'; }
  const tools = $('#lyr-tools'); if (tools) tools.hidden = lyr.status !== 'synced';
  const ov = $('#lyr-off-v'); if (ov) ov.textContent = ((lyr.off || 0) > 0 ? '+' : '') + (lyr.off || 0).toFixed(1) + ' с';
}
function scrollLyrics(instant) {
  const el = $(`#lyr-body .ln[data-i="${lyr.idx}"]`), body = $('#lyr-body');
  if (!el) return;
  body.scrollTo({ top: el.offsetTop - body.clientHeight * 0.3, behavior: instant ? 'auto' : 'smooth' });
}
let lyrSyncMode = false;
function autoFixLyrics() {
  if (lyr.status !== 'synced' || lyr.fixed || !P.current || lyr.id !== P.current.id) return;
  const d = engine.duration; if (!d || d < 45 || !engine.playing || engine.time < 3) return;
  lyr.fixed = true;
  if (!lyr.dur || Math.abs(d - lyr.dur) <= 5 || getOffset(P.current.id)) return;
  const best = candidates(P.current.id).filter((c) => c.synced && c.dur && Math.abs(c.dur - d) <= 3).sort((a, b) => Math.abs(a.dur - d) - Math.abs(b.dur - d))[0];
  if (best && best.name !== lyr.name) { choose(P.current.id, best.id); loadLyrics(P.current, true); toast('Подобрал версию текста под эту запись'); }
}
function syncLyrics() {
  autoFixLyrics();
  if (lyr.status !== 'synced') return;
  const t = engine.time + 0.2 + (lyr.off || 0), a = lyr.synced;
  let lo = 0, hi = a.length - 1, i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (a[m].t <= t) { i = m; lo = m + 1; } else hi = m - 1; }
  if (i === lyr.idx) return;
  lyr.idx = i;
  $('#lyric-now').textContent = (i >= 0 ? a[i].text : a[0]?.text) || '♪';
  if ($('#panel-lyrics').classList.contains('open')) { paintLyrics(); scrollLyrics(); }
}
function paintLyrics() {
  if (lyr.status !== 'synced') return;
  $$('#lyr-body .ln').forEach((el, k) => { el.classList.toggle('act', k === lyr.idx); el.classList.toggle('near', Math.abs(k - lyr.idx) === 1); });
}

// ---- эквалайзер ----
const EQ_MAX = 12;
function buildEq() {
  const box = $('#eq-bands');
  box.innerHTML = BANDS.map((f, i) => `<div class="band" data-i="${i}"><span class="db">0</span><div class="rail"><i class="th"></i></div><span class="hz">${BAND_LABELS[i]}</span></div>`).join('');
  const setFrom = (band, e) => {
    const r = $('.rail', band).getBoundingClientRect();
    const g = Math.round((1 - clamp((e.clientY - r.top) / r.height, 0, 1)) * 2 * EQ_MAX - EQ_MAX);
    setBand(+band.dataset.i, g);
  };
  let active = null;
  box.addEventListener('pointerdown', (e) => { const b = e.target.closest('.band'); if (!b) return; active = b; b.setPointerCapture(e.pointerId); setFrom(b, e); });
  box.addEventListener('pointermove', (e) => { if (active) setFrom(active, e); });
  const end = () => { active = null; };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);

  $('#eq-presets').innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button class="chip" data-p="${k}">${p.name}</button>`).join('');
  $('#eq-presets').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; settings.eqGains = PRESETS[b.dataset.p].g.slice(); settings.eqPreset = b.dataset.p; settings.eqGains.forEach((g, i) => engine.setGain(i, g)); saveSettings(); syncEq(); });
  $('#eq-reset').addEventListener('click', () => { settings.eqGains = PRESETS.flat.g.slice(); settings.eqPreset = 'flat'; settings.preamp = 0; engine.setPreamp(0); settings.eqGains.forEach((g, i) => engine.setGain(i, g)); saveSettings(); syncEq(); });

  const rng = (id, key, label, apply) => {
    const el = $(id);
    const paint = () => { el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min)) * 100 + '%'); };
    el.addEventListener('input', () => { const v = +el.value; settings[key] = v; apply(v); paint(); $(id + '-v').textContent = label(v); saveSettings(); });
    el._sync = () => { el.value = settings[key]; paint(); $(id + '-v').textContent = label(settings[key]); };
  };
  rng('#pre', 'preamp', (v) => `${v > 0 ? '+' : ''}${v} дБ`, (v) => engine.setPreamp(v));
  rng('#vol', 'volume', (v) => `${Math.round(v * 100)}%`, (v) => engine.setVolume(v));
  rng('#rate', 'rate', (v) => `${(+v).toFixed(2).replace(/0$/, '').replace(/\.$/, '')}×`, (v) => engine.setRate(v));
}
function setBand(i, g) {
  g = clamp(g, -EQ_MAX, EQ_MAX);
  if (settings.eqGains[i] === g) return;
  settings.eqGains[i] = g; settings.eqPreset = Object.keys(PRESETS).find((k) => PRESETS[k].g.every((v, j) => v === settings.eqGains[j])) || 'custom';
  engine.setGain(i, g); saveSettings(); syncEq(true);
}
function syncEq(light) {
  $$('#eq-bands .band').forEach((b, i) => {
    const g = settings.eqGains[i];
    $('.th', b).style.top = (1 - (g + EQ_MAX) / (2 * EQ_MAX)) * 100 + '%';
    $('.db', b).textContent = g > 0 ? '+' + g : g;
  });
  $$('#eq-presets .chip').forEach((c) => c.classList.toggle('on', c.dataset.p === settings.eqPreset));
  if (!light) ['#pre', '#vol', '#rate'].forEach((id) => $(id)._sync?.());
  $('#eq-note').textContent = P.full === 'yt' ? 'Эта песня играет через YouTube — эквалайзер на неё не действует.' : settings.fx === false ? 'Эквалайзер выключен в настройках («Ещё» → Звук).' : engine.graph ? 'Эквалайзер и анализатор звука активны.' : 'Эквалайзер включится, как только начнётся воспроизведение.';
}
// режим звука — на виду: плашка в плеере и большая карточка в панели «Звук»
function syncSoundUI() {
  const m = SOUND_MODES.find((x) => x.id === settings.soundMode) || SOUND_MODES[0];
  const n = $('#snd-now'); if (n) { n.textContent = m.name; $('#snd-now-h').textContent = m.hint; $('#snd-hero').style.setProperty('--s0', m.col[0]); $('#snd-hero').style.setProperty('--s1', m.col[1]); }
  const c = $('#snd-chip'); if (c) { c.querySelector('span').textContent = m.name; c.classList.toggle('on', m.id !== 'normal'); c.style.setProperty('--s0', m.col[0]); }
}
function drawEqSpec(sel = '#eq-spec') {
  const cv = $(sel); if (!cv) return; const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
  const n = 64, w = r.width / n, col = getComputedStyle(document.body).getPropertyValue('--accent-2').trim() || '#8cc4ff';
  c.fillStyle = col;
  for (let i = 0; i < n; i++) { const h = Math.max(2, engine.spectrum[i] * r.height * 0.95); c.globalAlpha = 0.35 + engine.spectrum[i] * 0.5; c.beginPath(); c.roundRect ? c.roundRect(i * w + 1.5, r.height - h, w - 3, h, 3) : c.rect(i * w + 1.5, r.height - h, w - 3, h); c.fill(); }
  c.globalAlpha = 1;
}

// ---- очередь ----
function renderQueue() {
  const body = $('#q-body');
  if (!P.queue.length) { body.innerHTML = '<div class="empty"><span class="pen">Очередь пуста</span></div>'; return; }
  const row = (t, i) => `<div class="row ${i === P.idx ? 'cur' : ''}" data-i="${i}"><div class="cv">${coverIn(hydrate(t))}</div><div class="meta"><div class="t">${esc(t.title)}</div><div class="a">${esc(t.artist)}</div></div>${i === P.idx ? '' : `<button class="ic sm rm" data-rm="${i}" aria-label="Убрать">${ic('x')}</button>`}</div>`;
  const cur = P.queue[P.idx];
  body.innerHTML = (cur ? row(cur, P.idx) : '') + `<h3 class="cap group">Дальше${P.wave ? '<small> · волна</small>' : ''}</h3>` + P.queue.slice(P.idx + 1).map((t, k) => row(t, P.idx + 1 + k)).join('') + `<button class="q-foot" id="q-save">Сохранить как плейлист</button>`;
}

// ---- жесты ----
function initGestures() {
  const el = pl();
  let g = null;
  el.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.pl-head, .pl-stage, .pl-info') || e.target.closest('button')) return;
    g = { x: e.clientX, y: e.clientY, axis: null, t: performance.now(), stage: !!e.target.closest('.pl-stage'), id: e.pointerId };
  });
  el.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.axis && Math.hypot(dx, dy) > 10) g.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    if (g.axis === 'y' && dy > 0) { el.classList.add('drag'); el.style.transform = `translateY(${dy * 0.9}px)`; g.dy = dy; }
    if (g.axis === 'x' && g.stage) { $('#cover').style.transform = `translateX(${dx * 0.4}px)`; g.dx = dx; }
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const v = (g.dy || 0) / Math.max(1, performance.now() - g.t);
    el.classList.remove('drag'); el.style.transform = '';
    $('#cover').style.transform = '';
    if (g.axis === 'y' && ((g.dy || 0) > 140 || v > 0.6)) closePlayer();
    if (g.axis === 'x' && g.stage && Math.abs(g.dx || 0) > 70) { const c = $('#cover'); const left = g.dx < 0; c.classList.remove('swipe-l', 'swipe-r'); void c.offsetWidth; c.classList.add(left ? 'swipe-l' : 'swipe-r'); left ? next() : prev(); }
    g = null;
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}

function initSeek() {
  const s = $('#seek'); let drag = false, pct = 0;
  const upd = (e) => { const r = s.getBoundingClientRect(); pct = clamp((e.clientX - r.left) / r.width, 0, 1); setProgress(pct); $('#t-cur').textContent = fmt(pct * engine.duration); };
  s.addEventListener('pointerdown', (e) => { drag = true; s.setPointerCapture(e.pointerId); s.classList.add('drag'); upd(e); });
  s.addEventListener('pointermove', (e) => { if (drag) upd(e); });
  const end = () => { if (!drag) return; drag = false; s.classList.remove('drag'); if (engine.duration) engine.seek(pct * engine.duration); };
  s.addEventListener('pointerup', end); s.addEventListener('pointercancel', () => { drag = false; s.classList.remove('drag'); });
  s._dragging = () => drag;
}
function setProgress(p) { $('#seek-fill').style.width = p * 100 + '%'; $('.knob', $('#seek')).style.left = p * 100 + '%'; $('#seek').style.setProperty('--p', p * 100 + '%'); }

function initPlayer() {
  $('#mini').addEventListener('click', (e) => { if (e.target.closest('#mini-play')) { toggle(); return; } if (e.target.closest('#mini-next')) { next(); return; } openPlayer(); });
  $('#pl-close').addEventListener('click', closePlayer);
  $('#c-play').addEventListener('click', () => { if (!P.current) { toast('Запусти волну или выбери трек'); return; } if (P.full === 'yt' && engine.ytb && engine.ytb.state !== 1 && engine.ytb.state !== 2) { $('#yt-tap').hidden = false; toast('Нажми прямо на видео — так iPhone разрешит звук'); } toggle(); });
  $('#c-next').addEventListener('click', () => next()); $('#c-prev').addEventListener('click', () => prev());
  $('#c-shuffle').addEventListener('click', () => setShuffle(!P.shuffle)); $('#c-repeat').addEventListener('click', cycleRepeat);
  $('#pl-like').addEventListener('click', () => { if (!P.current) return; const on = like(); const b = $('#pl-like'); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); updateLikeBtn(); if (on) toast('В избранном'); });
  $('#t-dis').addEventListener('click', dislike);
  $('#t-eq').addEventListener('click', () => openPanel('eq'));
  $('#t-lyr').addEventListener('click', () => openPanel('lyrics'));
  $('#lyric-peek').addEventListener('click', () => { if (lyr.status === 'error' && P.current) loadLyrics(P.current, true); else openPanel('lyrics'); });
  $('#lyr-retry').addEventListener('click', () => { if (P.current) loadLyrics(P.current, true); });
  $('#lyr-body').addEventListener('click', (e) => { const b = e.target.closest('[data-lyr]'); if (!b) return; e.stopPropagation(); $(b.dataset.lyr === 'alt' ? '#lyr-alt' : '#lyr-retry').click(); });
  $('#lyr-more').addEventListener('click', () => openSheet(`<button class="act" data-do="retry">${ic('search')}Искать снова</button><button class="act" data-do="alt">${ic('lyrics')}Другой вариант</button>${lyr.status === 'synced' ? `<button class="act" data-do="sync">${ic('gauge')}Подогнать время</button>` : ''}`, (a) => {
    if (a === 'retry') $('#lyr-retry').click(); else if (a === 'alt') $('#lyr-alt').click();
    else { $('#lyr-tools').classList.add('edit'); if (!lyrSyncMode) $('#lyr-sync').click(); }
  }));
  $('#lyr-done').addEventListener('click', () => { $('#lyr-tools').classList.remove('edit'); if (lyrSyncMode) $('#lyr-sync').click(); });
  $('#lyr-alt').addEventListener('click', openLyricsChoice);
  const shift = (d) => { if (!P.current || lyr.status !== 'synced') return; lyr.off = Math.round(((lyr.off || 0) + d) * 10) / 10; setOffset(P.current.id, lyr.off); lyr.idx = -2; $('#lyr-off-v').textContent = (lyr.off > 0 ? '+' : '') + lyr.off.toFixed(1) + ' с'; };
  $('#lyr-earlier').addEventListener('click', () => shift(0.5)); $('#lyr-later').addEventListener('click', () => shift(-0.5));
  $('#pl-queue-btn').addEventListener('click', () => openPanel('queue'));
  $('#t-sleep').addEventListener('click', openSleepSheet);
  $('#t-off').addEventListener('click', async () => { if (P.current) { await saveOffline(P.current); updateOfflineBtn(); } });
  $$('[data-close]').forEach((b) => b.addEventListener('click', () => closePanels()));
  $('#lyr-body').addEventListener('click', (e) => {
    const l = e.target.closest('.ln[data-i]'); if (!l) return;
    const line = lyr.synced[+l.dataset.i];
    if (lyrSyncMode) {
      lyr.off = Math.round((line.t - engine.time) * 10) / 10; setOffset(P.current.id, lyr.off); lyr.idx = -2;
      $('#lyr-off-v').textContent = (lyr.off > 0 ? '+' : '') + lyr.off.toFixed(1) + ' с';
      lyrSyncMode = false; $('#lyr-sync').classList.remove('on'); $('#lyr-body').classList.remove('syncing');
      toast('Текст подогнан под песню'); return;
    }
    engine.seek(Math.max(0, line.t - (lyr.off || 0))); engine.play();
  });
  $('#lyr-sync').addEventListener('click', () => {
    lyrSyncMode = !lyrSyncMode; $('#lyr-sync').classList.toggle('on', lyrSyncMode); $('#lyr-body').classList.toggle('syncing', lyrSyncMode);
    if (lyrSyncMode) toast('Нажми на строку в тот момент, когда её поют', 4000);
  });
  $('#q-body').addEventListener('click', (e) => { if (e.target.closest('#q-save')) { const p = PL.create('Очередь ' + new Date().toLocaleDateString('ru-RU'), null); P.queue.forEach((t) => PL.add(p.id, t)); toast('Плейлист «' + p.name + '» сохранён в «Моё»'); return; } const rm = e.target.closest('[data-rm]'); if (rm) { removeFromQueue(+rm.dataset.rm); renderQueue(); return; } const r = e.target.closest('.row'); if (r) { jump(+r.dataset.i); } });
  initSeek(); initGestures(); buildEq(); buildSound();
  $('#t-full').addEventListener('click', () => {
    if (!yt.hasKey()) { openFullSheet(); return; }
    settings.fullYT = settings.fullYT === false; saveSettings();
    toast(settings.fullYT ? 'Целиком через YouTube (на заблокированном экране остановится)' : 'Режим «фон»: превью, зато играет с выключенным экраном', 4200);
    if (P.current) jump(P.idx);
  });
  $('#pl-artist').addEventListener('click', () => { if (P.current?.artist && P.current.src !== 'local') { closePlayer(); goArtist(P.current.artist); } });
  addEventListener('keydown', (e) => {
    if (/input|textarea/i.test(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); } else if (e.code === 'ArrowRight') engine.seek(engine.time + 5); else if (e.code === 'ArrowLeft') engine.seek(engine.time - 5);
  });
}

// ───────────────────────── Кадр ─────────────────────────
let lastCur = -1, lastDur = -1, wAcc = 0, lastIdle = 0, orbAcc = 0;
export function frame(now, dt) {
  engine.analyse(now, dt);
  const L = engine.levels, W = V.wallpaper;
  W.step(dt, L.all, engine.beat);
  wAcc += dt;
  const gap = settings.motion === false ? 1000 : engine.playing ? 40 : (tab === 'wave' && !playerOpen ? 60 : 250);
  if (wAcc >= gap) { W.draw(wAcc * (V.speed || 1)); wAcc = 0; }

  orbAcc += dt;
  if (tab === 'wave' && !playerOpen && orbAcc >= 33) { V.orb.draw(orbAcc * (V.speed || 1), L, engine.beat, engine.playing, P.loading); orbAcc = 0; }
  const d = engine.duration, c = engine.time, p = d ? c / d : 0;
  fadeTick(c, d);
  tickWidgets(); drawWidgets(engine.spectrum, lookCache._accent || (lookCache._accent = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#3b82f6'));
  $('#mini-fill').style.width = p * 100 + '%';
  if (!playerOpen) return;
  const sub = pl().classList.contains('sub');
  if (!sub) {
    if (lookCache.viz !== 'ring' && lookCache.viz !== 'none') V.wavebars.draw(dt * (V.speed || 1), engine.spectrum, engine.beat, engine.playing);
    else $('#cover').style.setProperty('--beat', (engine.levels.bass * 0.6 + engine.beat * 0.6).toFixed(3));
    if (!$('#seek')._dragging()) {
      setProgress(p);
      const s = Math.floor(c); if (s !== lastCur) { lastCur = s; $('#t-cur').textContent = fmt(c); }
      $('#seek-buf').style.width = d ? clamp(engine.buffered / d, 0, 1) * 100 + '%' : '0';
    }
    const dd = Math.floor(d); if (dd !== lastDur && d) { lastDur = dd; $('#t-dur').textContent = fmt(d); }
    const bp = $('#t-bpm'); bp.style.setProperty('--bp', 1 + engine.beat * 0.9); bp.firstElementChild.style.opacity = 0.35 + engine.beat * 0.65;
    if (now - lastIdle > 400) { lastIdle = now; $('b', bp).textContent = engine.bpm ? Math.round(engine.bpm) : '—'; bp.classList.toggle('off', !engine.bpm); }
  }
  syncLyrics();
  if ($('#panel-eq').classList.contains('open')) {
    drawEqSpec(); drawEqSpec('#snd-viz');
    $('#eq-pulse').style.setProperty('--bp', 1 + engine.beat * 0.7);
    $('#eq-bpm').textContent = engine.bpm ? Math.round(engine.bpm) : '—';
  }
}

// ───────────────────────── Старт ─────────────────────────
export async function initUI(visuals) {
  V = visuals;
  document.body.dataset.tab = 'wave';
  V.wallpaper.motion = settings.motion !== false;
  $$('#tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  initWave(); initSearch(); initLibrary(); initSettings(); initPlayer();
  initCustom(API);
  V.wallpaper.pal = JSON.parse(JSON.stringify(V.wallpaper.target));
  lookCache = look(); bus.on('settings', () => { lookCache = look(); });
  initExtras();
  $$('.theme').forEach((b) => b.classList.toggle('on', b.dataset.t === settings.theme));
  ['#pre', '#vol', '#rate'].forEach((id) => $(id)._sync?.()); syncEq();

  engine.setYT(new YTBackend('yt-host'));
  bus.on('yt:needtap', () => {
    if (P.full !== 'yt') return;
    if (!playerOpen) openPlayer();
    $('#yt-tap').hidden = false;
    toast('Нажми на видео — iPhone просит одно касание', 4000);
  });
  bus.on('yt:started', () => { $('#yt-tap').hidden = true; $('#yt-help').hidden = true; });
  bus.on('track', () => { $('#yt-tap').hidden = true; $('#yt-help').hidden = true; });
  bus.on('yt:needtap', () => {
    if (P.full !== 'yt') return;
    $('#yt-help').hidden = false;
    $('#yt-open').href = 'https://www.youtube.com/watch?v=' + (engine.ytb?.videoId || '');
  });
  $('#yt-prev').addEventListener('click', () => { $('#yt-help').hidden = true; $('#yt-tap').hidden = true; previewInstead(); });
  bus.on('track', onTrack); bus.on('state', updateState); bus.on('audio:state', updateState); bus.on('audio:playing', updateState);
  bus.on('wave', updateState); bus.on('sleep', updateState);
  bus.on('queue', () => { if ($('#panel-queue').classList.contains('open')) renderQueue(); });
  bus.on('likes', () => { updateLikeBtn(); renderTaste(); });
  bus.on('taste', renderTaste);
  renderTaste();
  bus.on('files', () => { updateOfflineBtn(); });
  bus.on('audio:beat', () => { if (tab === 'wave' && !playerOpen) V.orb.pulse(); });
  ['pointerdown', 'touchend', 'click'].forEach((ev) => document.addEventListener(ev, () => engine.unlock(), { passive: true }));
  await loadLocal();
  if (P.current) onTrack(P.current);
  updateState();
}


// ═════════════════════════ Новое: волна-карточка, поиск+, звук, переходы ═════════════════════════
let lookCache = {};
const API = {
  ic, openSheet, deezer, taste, level: () => Math.min(1, (engine.levels?.bass || 0) * 1.4), renderTracks, playList, hydrate, startWave, toast, refreshColors, paintTheme, showTab,
  current: () => (P.current ? hydrate(P.current) : null),
  libHome: () => { libTab = null; renderLibrary(); },
  get V() { return V; },
};
window.__sonaApi = API;

function goArtist(name) {
  showTab('search');
  openArtist(String(name).split(/,|&| feat\.?| ft\.?/i)[0].trim(), API);
}

// ---- «Моя волна»: карточка трека, смахни вправо — нравится, влево — не то ----
function renderWaveCard() {
  const card = $('#wave-card'); if (!card) return;
  const t = P.wave && P.current;
  card.hidden = !t;
  if (!t) return;
  const th = hydrate(P.current);
  $('#wc-cover').innerHTML = coverIn(th);
  $('#wc-why2').textContent = P.current._why || '';
  $('#wc-title').textContent = P.current.title; $('#wc-artist').textContent = P.current.artist;
  card.classList.toggle('liked', lib.isLiked(P.current.id));
}
function initWaveCard() {
  const card = $('#wave-card'); let g = null;
  card.addEventListener('pointerdown', (e) => { g = { x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0 }; try { card.setPointerCapture(e.pointerId); } catch { /* */ } card.classList.add('drag'); });
  card.addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id) return;
    g.dx = e.clientX - g.x;
    card.style.transform = `translateX(${g.dx}px) rotate(${g.dx / 18}deg)`;
    card.style.setProperty('--like', Math.max(0, Math.min(1, g.dx / 90)));
    card.style.setProperty('--nope', Math.max(0, Math.min(1, -g.dx / 90)));
  });
  const end = () => {
    if (!g) return;
    const dx = g.dx; g = null; card.classList.remove('drag');
    card.style.setProperty('--like', 0); card.style.setProperty('--nope', 0);
    if (Math.abs(dx) < 8) { card.style.transform = ''; openPlayer(); return; }
    if (dx > 90) {
      card.style.transform = 'translateX(130%) rotate(18deg)';
      if (P.current && !lib.isLiked(P.current.id)) like();
      toast('Нравится — будет больше такого');
      setTimeout(() => { card.style.transition = 'none'; card.style.transform = ''; requestAnimationFrame(() => { card.style.transition = ''; }); renderWaveCard(); }, 380);
    } else if (dx < -90) {
      card.style.transform = 'translateX(-130%) rotate(-18deg)';
      setTimeout(() => { dislike(); card.style.transition = 'none'; card.style.transform = ''; requestAnimationFrame(() => { card.style.transition = ''; }); }, 300);
    } else card.style.transform = '';
  };
  card.addEventListener('pointerup', end); card.addEventListener('pointercancel', end);
}

// ---- поиск: история, подсказки, голос ----
const QH = () => LS.get('qhist', []);
function pushQuery(q) { q = q.trim(); if (q.length < 2) return; LS.set('qhist', [q, ...QH().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 12)); }
function renderHistory() {
  const box = $('#qhist'), h = QH();
  if ($('#q').value.trim() || !h.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="qh-head"><h3 class="cap">Недавние запросы</h3><button class="ic txt" id="qh-clear">Очистить</button></div><div class="chips wrap">${h.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
  box.onclick = (e) => {
    if (e.target.closest('#qh-clear')) { LS.set('qhist', []); renderHistory(); return; }
    const b = e.target.closest('.chip'); if (b) { $('#q').value = b.dataset.q; hideSuggest(); runSearch(); }
  };
}
let sugSeq = 0;
function hideSuggest() { $('#suggest').hidden = true; }
const suggest = debounce(async () => {
  const q = $('#q').value.trim(), box = $('#suggest');
  if (q.length < 2 || document.activeElement !== $('#q')) { hideSuggest(); return; }
  const my = ++sugSeq;
  const hist = QH().filter((x) => x.toLowerCase().includes(q.toLowerCase()) && x.toLowerCase() !== q.toLowerCase()).slice(0, 3);
  let artists = [];
  try { const d = await deezer.artistByName(q); const more = await import('./sources.js').then((m) => m.jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=4`)); artists = more.data || (d ? [d] : []); } catch { /* без подсказок */ }
  if (my !== sugSeq || $('#q').value.trim() !== q) return;
  if (!hist.length && !artists.length) { hideSuggest(); return; }
  box.innerHTML = hist.map((h) => `<button class="sg" data-q="${esc(h)}">${ic('search')}<span>${esc(h)}</span></button>`).join('')
    + artists.map((a, i) => `<button class="sg ar" data-a="${i}"><i style="background-image:url('${esc(a.picture_medium || '')}')"></i><span>${esc(a.name)}<small>исполнитель</small></span></button>`).join('');
  box.hidden = false;
  box.onpointerdown = (e) => e.preventDefault();
  box.onclick = (e) => {
    const b = e.target.closest('.sg'); if (!b) return;
    hideSuggest();
    if (b.dataset.a != null) { const a = artists[+b.dataset.a]; pushQuery(a.name); openArtist(a, API); }
    else { $('#q').value = b.dataset.q; runSearch(); }
  };
}, 260);
function initVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $('#q-mic'); if (!SR) return;
  mic.hidden = false;
  mic.addEventListener('click', (e) => {
    e.preventDefault();
    const r = new SR(); r.lang = 'ru-RU'; r.interimResults = false; r.maxAlternatives = 1;
    mic.classList.add('on'); toast('Говори название песни или исполнителя…', 3000);
    r.onresult = (ev) => { const t = ev.results[0][0].transcript; $('#q').value = t; runSearch(); };
    r.onerror = () => toast('Не расслышал — попробуй ещё раз');
    r.onend = () => mic.classList.remove('on');
    try { r.start(); } catch { mic.classList.remove('on'); }
  });
}

// ---- простой звук ----
function buildSound() {
  const box = $('#snd-modes');
  box.innerHTML = SOUND_MODES.map((m) => `<button class="snd ${settings.soundMode === m.id ? 'on' : ''}" data-m="${m.id}" style="--s0:${m.col[0]};--s1:${m.col[1]}"><b>${m.name}</b><small>${m.hint}</small><svg class="ico chk"><use href="#i-check"/></svg></button>`).join('');
  syncSoundUI();
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.snd'); if (!b) return;
    const m = applySound(b.dataset.m);
    $$('.snd', box).forEach((x) => x.classList.toggle('on', x === b));
    syncEq(); syncSoundUI(); if ((P.full === 'yt' || P.full === 'sc') && m.id !== 'normal') toast('На песни из YouTube и SoundCloud звук не меняется — их играют их плееры');
  });
  bus.on('audio:graph', () => applySound(settings.soundMode || 'normal', false));
}

// ---- плавные переходы ----
let fadingOut = false, lastFadeTrack = null;
function fadeTick(c, d) {
  const f = +(lookCache.fade || 0);
  if (!f || engine.mode !== 'audio' || !engine.graph) return;
  if (P.current?.id !== lastFadeTrack) { lastFadeTrack = P.current?.id; fadingOut = false; if (c < 1) { engine.rampVolume(0.001, 0.01); engine.rampVolume(settings.volume, Math.min(2.5, f * 0.6)); } }
  if (!fadingOut && engine.playing && d > 20 && d - c <= f && P.repeat !== 'one') { fadingOut = true; engine.rampVolume(0.001, Math.max(0.5, d - c)); }
}

function makeSeekWave() {
  let bars = '', x = 0, seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 70; i++) { const h = 6 + Math.round((0.35 + 0.65 * Math.abs(Math.sin(i * 0.45)) * (0.5 + rnd() * 0.5)) * 24); bars += `<rect x='${x}' y='${(30 - h) / 2}' width='2' height='${h}' rx='1'/>`; x += 4; }
  const svg = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 30' preserveAspectRatio='none'>${bars}</svg>")`;
  $('#seek').style.setProperty('--wavemask', svg);
}
function initExtras() {
  initWaveCard(); initVoice(); initJudgeFixes(); initPlanFeatures(); initHome();
  initEditor(API);
  const q = $('#q');
  q.addEventListener('input', () => { renderHistory(); suggest(); $('#quick').hidden = !!q.value.trim(); });
  q.addEventListener('focus', () => { renderHistory(); });
  q.addEventListener('blur', () => setTimeout(hideSuggest, 150));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { hideSuggest(); pushQuery(q.value); } });
  $('#search-out').addEventListener('click', (e) => { if (e.target.closest('.row')) pushQuery(q.value); }, true);
  makeSeekWave();
  renderHistory();
  bus.on('playlists', () => { if (tab === 'library' && libTab === 'playlists' && !$('.pls-head')) renderLibrary(); });
  bus.on('track', () => renderWaveCard());
  bus.on('likes', () => renderWaveCard());
}


// ═════════════════════════ Улучшения после «суда» ═════════════════════════
// «Это отрывок 30 с» — понятное объяснение и путь к полным песням
function openFullSheet() {
  openSheet(`<div class="head"><b>Это отрывок 30 секунд</b><span>Популярные песни бесплатно доступны только отрывками. Целиком они играют через YouTube — нужен бесплатный ключ, это 5 минут один раз.</span></div>
    <button class="act on" data-do="setup">${ic('play')}Слушать целиком — настроить</button>
    <button class="act" data-do="ok">${ic('check')}Слушать отрывками</button>`, (a) => {
    if (a === 'setup') { closePlayer(); showTab('settings'); setTimeout(() => { const el = $('#yt-section'); if (el) el.open = true; el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); const d = $('.yt-howto'); if (d) d.open = true; }, 350); }
  });
}
bus.on('preview:first', () => { if (!yt.hasKey() && !LS.get('previewSheetSeen', false)) { LS.set('previewSheetSeen', true); openFullSheet(); } });

// «Лучший результат» — исполнитель наверху выдачи
async function bestArtist(q, my) {
  try {
    const n = (x) => String(x).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
    const C = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
    const lat = (x) => String(x).toLowerCase().replace(/[а-яё]/g, (c) => C[c] ?? c);
    const qq = n(q), ql = n(lat(q));
    const { jsonp } = await import('./sources.js');
    const lists = await Promise.all([q, lat(q)].filter((v, i, a2) => a2.indexOf(v) === i).map((v) => jsonp(`https://api.deezer.com/search/artist?q=${encodeURIComponent(v)}&limit=5`).then((d) => d.data || []).catch(() => [])));
    const cands = lists.flat();
    const exact = cands.find((c) => n(c.name) === qq || n(lat(c.name)) === ql);
    const a = exact || cands.find((c) => { const an = n(c.name); return an.includes(qq) || qq.includes(an) && an.length >= 3; });
    if (!a || my !== seq) return;
    const box = $('#best'); if (!box) return;
    box.innerHTML = `<h3 class="cap sec-title">Лучший результат</h3><button class="best-card" id="best-open"><i style="background-image:url('${esc(a.picture_medium || '')}')"></i><span><b>${esc(a.name)}</b><small>исполнитель${a.nb_fan ? ' · ' + Number(a.nb_fan).toLocaleString('ru-RU') + ' слушателей' : ''}</small></span><em>${ic('wave')}<i>Волна</i></em></button>`;
    findArtist(a.name).then((sc) => {
      if (!sc || my !== seq || !$('#best')) return;
      $('#best').insertAdjacentHTML('beforeend', `<button class="best-sc" id="best-sc"><span>☁</span><b>SoundCloud · ${esc(sc.name)}</b><small>слушать целиком здесь</small></button>`);
      $('#best-sc').onclick = () => playList([{ id: 'sc:' + sc.url, src: 'soundcloud', sc: sc.url, scRadio: true, title: 'SoundCloud · ' + sc.name, artist: a.name, cover: a.picture_big || a.picture_medium || sc.cover }], 0);
    }).catch(() => {});
    $('#best-open').onclick = (e) => { if (e.target.closest('em')) { startWave('artist:' + a.name); toast('Волна по «' + a.name + '»'); } else openArtist(a, API); };
  } catch { /* без лучшего результата */ }
}

// Поделиться песней
async function shareTrack(t) {
  const url = location.origin + location.pathname + '#q=' + encodeURIComponent(`${t.artist} ${t.title}`);
  const text = `${t.artist} — ${t.title}`;
  try { if (navigator.share) { await navigator.share({ title: text, text: 'Слушаю в Sona: ' + text, url }); return; } } catch { return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); toast('Ссылка скопирована'); } catch { toast(text); }
}
function openFromHash() {
  const m = location.hash.match(/^#q=(.+)$/); if (!m) return;
  const q = decodeURIComponent(m[1]); history.replaceState(null, '', location.pathname);
  showTab('search'); $('#q').value = q; runSearch();
}

// Настройка волны: характер, популярность, язык
function openTuneSheet() {
  const T = tune();
  const opt = (k, v, l) => `<button class="chip ${T[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${l}</button>`;
  openSheet(`<div class="head"><b>Настроить волну</b></div>
    <div class="tune"><span class="cap">Характер</span><div class="chips wrap">${opt('char', 'fav', 'Любимое')}${opt('char', 'balance', 'Баланс')}${opt('char', 'new', 'Новое')}</div>
    <span class="cap">Популярность</span><div class="chips wrap">${opt('pop', 'popular', 'Популярное')}${opt('pop', 'all', 'Всё')}${opt('pop', 'under', 'Андеграунд')}</div>
    <span class="cap">Язык</span><div class="chips wrap">${opt('lang', 'all', 'Любой')}${opt('lang', 'ru', 'Русское')}${opt('lang', 'foreign', 'Зарубежное')}</div></div>
    <button class="act" data-do="artists">${ic('lib')}Любимые исполнители</button>`, (a) => {
    if (a === 'artists') openOnboarding(API, { again: true });
    else if (P.wave) toast('Волна подстроится со следующих треков');
  });
  $('#sheet-card').querySelector('.tune').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return; e.stopPropagation();
    settings.waveTune = { ...tune(), [b.dataset.k]: b.dataset.v }; saveSettings();
    b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    if (P.wave) { const keep = P.queue.slice(0, P.idx + 2); P.queue.length = 0; P.queue.push(...keep); bus.emit('queue'); }
  });
}

function initJudgeFixes() {
  // карточка волны: видимые кнопки + «почему этот трек»
  const card = $('#wave-card');
  card.insertAdjacentHTML('beforeend', `<div class="wc-btns"><button class="wc-b" id="wc-no" aria-label="Не то">${ic('thumbdown')}</button><button class="wc-b" id="wc-yes" aria-label="Нравится">${ic('heart')}</button></div>`);
  $('#wc-no').addEventListener('click', (e) => { e.stopPropagation(); dislike(); });
  $('#wc-yes').addEventListener('click', (e) => { e.stopPropagation(); if (P.current && !lib.isLiked(P.current.id)) { like(); toast('Нравится — будет больше такого'); } renderWaveCard(); });
  ['pointerdown', 'pointerup'].forEach((ev) => $$('.wc-b').forEach((b) => b.addEventListener(ev, (e) => e.stopPropagation())));
  // ⚙ настройка волны рядом с настроениями
  $('#moods').insertAdjacentHTML('beforeend', `<button class="mood tune-btn" id="tune-btn" aria-label="Настроить волну">${ic('set')}</button>`);
  $('.pl-info .titles').appendChild($('#pl-why'));
  $('#wave-card .wc-meta').insertAdjacentHTML('beforeend', '<small class="wc-why2" id="wc-why2"></small>');
  const sm = SOUND_MODES.find((m) => m.id === (settings.soundMode || 'normal')); if (sm) $('#panel-eq .panel-head .cap').textContent = 'Звук · ' + sm.name;
  $('#tune-btn').addEventListener('click', (e) => { e.stopPropagation(); openTuneSheet(); });
  bus.on('track', updateWhy); bus.on('state', updateWhy);
  // «Поделиться» в меню трека
  const origSheet = openTrackSheet;
  window.__shareTrack = shareTrack;
  addEventListener('hashchange', openFromHash); openFromHash();
  $('#ob-again')?.addEventListener('click', () => openOnboarding(API, { again: true }));
  if (needOnboarding()) setTimeout(() => openOnboarding(API), 600);
}
function updateWhy() {
  const t = P.current, w = null, pw = $('#pl-why');
  const txt = P.wave && t?._why ? t._why : '';
  if (w) w.textContent = txt; if (pw) { pw.textContent = txt; pw.hidden = !txt; }
  document.body.classList.toggle('wave-on', !!(P.wave && P.current));
}


// ═════════════════════════ План суда: новинки, итоги, импорт, бэкап, меню «Ещё» ═════════════════════════
async function renderReleases(out) {
  $('#lib-actions').innerHTML = '';
  if (!follows().length) {
    out.innerHTML = `<div class="empty"><span class="pen">Новинок пока нет</span>Открой страницу любимого исполнителя и нажми «+ Следить» — здесь появятся его новые релизы.<div class="empty-cta"><button class="btn accent" data-go="search">${ic('search')}Найти исполнителя</button></div></div>`;
    out.onclick = (e) => { if (e.target.closest('[data-go]')) { showTab('search'); setTimeout(() => $('#q').focus(), 300); } };
    return;
  }
  out.innerHTML = `<p class="sub">Слежу за: ${follows().map((a) => esc(a.name)).join(', ')}</p>${skeleton(4)}`;
  const list = await releases().catch(() => []);
  if (libTab !== 'news') return;
  if (!list.length) { out.innerHTML = `<p class="sub">Слежу за: ${follows().map((a) => esc(a.name)).join(', ')}</p><div class="empty"><span class="pen">Свежих релизов нет</span>За последние 4 месяца у твоих артистов ничего не выходило.</div>`; return; }
  out.innerHTML = `<div class="rel-list">${list.map((al, i) => `<button class="rel" data-i="${i}"><i style="background-image:url('${esc(al.cover_medium || '')}')"></i><span><b>${esc(al.title)}</b><small>${esc(al.artistName)} · ${new Date(al.release_date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}${al.record_type ? ' · ' + ({ album: 'альбом', single: 'сингл', ep: 'EP' }[al.record_type] || al.record_type) : ''}</small></span></button>`).join('')}</div>`;
  out.onclick = (e) => { const b = e.target.closest('.rel'); if (!b) return; const al = list[+b.dataset.i]; showTab('search'); $('#artist-view').hidden = false; openAlbum(al, { id: al.artistId, name: al.artistName }, API); };
}
function openImportSheet() {
  openSheet(`<div class="head"><b>Импорт плейлиста</b><span>вставь ссылку на плейлист Deezer или список песен — по одной в строке: «Исполнитель — Песня»</span></div>
    <div class="imp"><input id="imp-name" type="text" placeholder="Название плейлиста (необязательно)"><textarea id="imp-text" rows="7" placeholder="CUPSIZE — ЗППП&#10;ONDA ANDAR — cachalot&#10;…"></textarea></div>
    <button class="act on" data-do="go">${ic('check')}Импортировать</button><button class="act" data-do="no">Отмена</button>`, async (a) => {
    if (a !== 'go') return;
    const text = $('#imp-text').value, name = $('#imp-name').value.trim();
    if (!text.trim()) { toast('Вставь ссылку или список песен'); return; }
    toast('Импортирую…');
    const p = await importPlaylist(text, name).catch(() => null);
    if (p) { showTab('library'); libTab = 'playlists'; renderLibrary(); }
  });
  ['imp-text', 'imp-name'].forEach((id) => $('#' + id).addEventListener('click', (e) => e.stopPropagation()));
}
function seedMigrate() {
  if (settings.seedMig1) return;
  settings.seedMig1 = true;
  const s0 = settings.seedArtists || [];
  if (s0.some((n) => /onda andar|cupsize/i.test(n)) && !s0.some((n) => /т[её]мный принц/i.test(n))) settings.seedArtists = [...s0, 'Тёмный принц'];
  saveSettings();
}
function initPlatforms() {
  seedMigrate();
  const ny = $('#set-noyt'); ny.checked = !!settings.noYT; ny.addEventListener('change', () => { settings.noYT = ny.checked; saveSettings(); toast(ny.checked ? 'YouTube выключен: без видео и рекламы' : 'YouTube снова помогает играть целиком'); });
  const spid = $('#sp-id'), scid = $('#sc-id'), scs = $('#sc-secret');
  $('#sp-redirect').textContent = location.origin + location.pathname.replace(/index\.html$/, '');
  $('#sc-site').textContent = location.origin + location.pathname.replace(/index\.html$/, '');
  spid.value = settings.spotifyId || ''; scid.value = settings.scId || ''; scs.value = settings.scSecret || '';
  const sync = () => {
    $('#sp-login').textContent = spotify.connected() ? 'Выйти из Spotify' : 'Войти через Spotify';
    $('#plat-val').textContent = [spotify.connected() && 'Spotify', scApi.has() && 'SC'].filter(Boolean).join(' · ') || 'Выкл';
  };
  spid.addEventListener('change', () => { settings.spotifyId = spid.value.trim(); saveSettings(); });
  $('#sp-login').addEventListener('click', async () => {
    if (spotify.connected()) { spotify.logout(); sync(); toast('Spotify отключён'); return; }
    settings.spotifyId = spid.value.trim(); saveSettings();
    try { await spotify.login(); } catch (e) { toast(e.message); }
  });
  $('#sc-save').addEventListener('click', async () => {
    settings.scId = scid.value.trim(); settings.scSecret = scs.value.trim(); saveSettings(); LS.set('sctok', null);
    if (!scApi.has()) { sync(); toast('Ключи SoundCloud убраны'); return; }
    try { await scApi.check(); toast('SoundCloud подключён — полный поиск включён'); } catch (e) { toast(e.message); }
    sync();
  });
  // вернулись из Spotify после входа
  spotify.finish().then(async (ok) => {
    if (!ok) return;
    toast('Spotify подключён');
    sync();
    // любимые исполнители из Spotify → «Моя волна» сразу знает твой вкус
    try { const names = await spotify.topArtists(); if (names.length) { settings.seedArtists = [...new Set([...names, ...(settings.seedArtists || [])])].slice(0, 30); saveSettings(); } } catch { /* без вкуса */ }
  }).catch((e) => toast(e.message));
  sync();
}
function initPlanFeatures() {
  engine.setSC(new SCBackend('sc-host'));
  $('.pl-info .titles').insertAdjacentHTML('beforeend', `<button class="snd-chip" id="snd-chip">${ic('eq')}<span>Обычный</span></button>`);
  $('#snd-chip').addEventListener('click', (e) => { e.stopPropagation(); openPanel('eq'); });
  syncSoundUI();
  initPlatforms();
  const syncModes = () => $$('#pl-modes button').forEach((b) => b.classList.toggle('on', b.dataset.m === (['speedup', 'slowed'].includes(settings.soundMode) ? settings.soundMode : 'normal')));
  $('#pl-modes').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; applySound(b.dataset.m); syncModes(); $$('#snd-modes .snd').forEach((x) => x.classList.toggle('on', x.dataset.m === b.dataset.m)); syncEq(); });
  $('#snd-modes').addEventListener('click', () => setTimeout(syncModes, 0));
  syncModes();
  if ((settings.look?.skin || 'minimal') === 'minimal') {
    const qb = $('#pl-queue-btn'); qb.classList.add('tool'); qb.classList.remove('ic'); $('.tools').insertBefore(qb, $('#t-more'));
  }
  $('#search-out').addEventListener('click', (e) => {
    const b = e.target.closest('.plat-open'); if (!b) return;
    const q = b.dataset.q;
    openSheet(`<div class="head"><b>Открыть в приложении</b><span>эти сервисы не дают слушать свою музыку в других плеерах</span></div>${PLATFORMS.map(([n, f]) => `<a class="act" href="${esc(f(q))}" target="_blank" rel="noopener">${ic('upload')}${n}</a>`).join('')}`);
  });
  $('#diag-open').addEventListener('click', openDiag);
  $('#bk-export').addEventListener('click', () => exportBackup());
  $('#bk-import').addEventListener('click', () => $('#bk-file').click());
  $('#bk-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); });
  $('#pl-import').addEventListener('click', openImportSheet);
  const of = $('#set-onlyfull'); of.checked = settings.wavePreviews === false;
  of.addEventListener('change', () => { settings.wavePreviews = !of.checked; saveSettings(); const w = $('#set-wprev'); if (w) w.checked = !of.checked; toast(of.checked ? 'Волна: только полные треки' : 'Волна снова добавляет популярное'); });
  const kd = $('#set-kids'); kd.checked = !!settings.kids;
  kd.addEventListener('change', () => { settings.kids = kd.checked; saveSettings(); toast(kd.checked ? 'Детский режим включён' : 'Детский режим выключен'); });
  // плеер: редкие действия — в меню «Ещё»
  $('#t-more').addEventListener('click', () => {
    const t = P.current; if (!t) return;
    openSheet(`<div class="head"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div>
      ${P.wave ? `<button class="act" data-do="dis">${ic('thumbdown')}Не то — меньше такого</button>` : ''}
      <button class="act ${P.sleep ? 'on' : ''}" data-do="sleep">${ic('moon')}Таймер сна</button>
      ${t.preview ? `<button class="act" data-do="full">${ic('full')}Слушать целиком</button>` : ''}
      ${!t.local && !t.preview ? `<button class="act" data-do="off">${ic('dl')}${files.has(t.id) ? 'Скачано' : 'Скачать'}</button>` : ''}
      <button class="act" data-do="pl">${ic('plus')}В плейлист</button>
      <button class="act" data-do="share">${ic('upload')}Поделиться</button>
      ${t.src !== 'local' ? `<button class="act" data-do="artist">${ic('lib')}К исполнителю</button><button class="act" data-do="remix">${ic('shuffle')}Ремиксы и версии</button>` : ''}
      <button class="act" data-do="edit">${ic('edit')}Изменить экран плеера</button>`, (a) => {
      if (a === 'dis') dislike(); else if (a === 'sleep') $('#t-sleep').click(); else if (a === 'full') $('#t-full').click(); else if (a === 'off') $('#t-off').click();
      else if (a === 'pl') openAddToPlaylist(t, API); else if (a === 'share') shareTrack(t);
      else if (a === 'artist') { closePlayer(); goArtist(t.artist); } else if (a === 'remix') { closePlayer(); openRemixes(t); } else if (a === 'edit') $('#ed-btn-player').click();
    });
  });
}


// Яндекс Музыка: искать снаружи нельзя, но их официальный плеер играет песню по ссылке
function openYandex(album, track, url) {
  const src = album ? `https://music.yandex.ru/iframe/album/${album}/track/${track}` : `https://music.yandex.ru/iframe/track/${track}`;
  if (engine.playing) toggle();
  openSheet(`<div class="head"><b>Яндекс Музыка</b><span>играет официальный плеер Яндекса. Целиком — если в Safari ты вошёл в Яндекс с Плюсом, иначе отрывок</span></div>
    <div class="ya-frame"><iframe src="${esc(src)}" allow="autoplay; encrypted-media" loading="eager"></iframe></div>
    <a class="act" href="${esc(url)}" target="_blank" rel="noopener">${ic('upload')}Открыть в Яндекс Музыке</a>`);
}
// ═════════════════════════ Ссылки и SoundCloud ═════════════════════════
async function linkSearch(url, my) {
  const out = $('#search-out');
  let tracks = [], note = '';
  try {
    const ym = url.match(/music\.yandex\.[a-z]+\/album\/(\d+)\/track\/(\d+)/i) || url.match(/music\.yandex\.[a-z]+\/track\/(\d+)/i);
    if (ym) { openYandex(ym[2] ? ym[1] : null, ym[2] || ym[1], url); const hint = linkHint; linkHint = ''; if (hint && hint.length > 2) { $('#q').value = hint; setTimeout(runSearch, 50); } else { out.innerHTML = '<div class="empty"><span class="pen">Яндекс Музыка</span>Песня открыта в плеере Яндекса. Чтобы найти её целиком на других площадках, напиши название в поиск.</div>'; } return true; }
    if (/soundcloud\.com\//i.test(url)) {
      const o = await scOembed(url.split('?')[0]).catch(() => null);
      const isList = /\/sets\/|\/(tracks|popular-tracks)$/.test(url) || !/soundcloud\.com\/[^/]+\/[^/]+/.test(url);
      if (o && isList) {
        // страница исполнителя или плейлист — показываем все треки списком, каждый играет целиком
        const list = await pageTracks(url.split('?')[0], 60).catch(() => []);
        tracks = list.length ? list : [{ id: 'sc:' + url, src: 'soundcloud', sc: url.split('?')[0], scRadio: true, title: o.title, artist: o.author || 'SoundCloud', cover: o.cover }];
      } else if (o) tracks = [{ id: 'sc:' + url, src: 'soundcloud', sc: url.split('?')[0], title: o.title.replace(/ by [^]+$/, ''), artist: o.author || 'SoundCloud', cover: o.cover }];
      else if (/on\.soundcloud\.com|snd\.sc/i.test(url)) {
        // короткая ссылка из приложения SoundCloud: официальный плеер сам раскрывает её
        tracks = (await pageTracks(url.split('?')[0], 60).catch(() => []));
      }
      note = 'SoundCloud — играет целиком';
    } else if (/youtu\.?be/i.test(url)) {
      const id = (url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1];
      if (id) {
        let title = 'Видео YouTube', author = 'YouTube', cover = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
        try { const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`); if (r.ok) { const d = await r.json(); title = d.title; author = d.author_name; } } catch { /* без названия */ }
        tracks = [{ id: 'yt:' + id, src: 'youtube', ytIds: [id], title, artist: author, cover }];
        note = 'YouTube — играет целиком, ключ не нужен';
      }
    } else if (/spotify\.com\/(track|album|playlist)/i.test(url)) {
      const r = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url.split('?')[0])}`);
      const d = r.ok ? await r.json() : null;
      if (d?.title) { $('#q').value = d.title; toast('Spotify: «' + d.title + '» — ищу на других площадках'); runSearch(); return true; }
    } else if (/deezer\.com\/(?:\w+\/)?track\/(\d+)/i.test(url)) {
      const { jsonp } = await import('./sources.js');
      const id = url.match(/track\/(\d+)/)[1]; const t = await jsonp(`https://api.deezer.com/track/${id}`);
      if (t?.preview) tracks = [{ id: 'deezer:' + t.id, dzid: t.id, src: 'deezer', title: t.title, artist: t.artist?.name, cover: t.album?.cover_big, duration: 30, fullDuration: t.duration, preview: true, url: t.preview }];
      note = 'Deezer';
    } else if (/deezer\.com\/(?:\w+\/)?playlist\//i.test(url)) {
      const p = await importPlaylist(url); if (p) { showTab('library'); libTab = 'playlists'; renderLibrary(); } return true;
    }
  } catch { /* ниже — сообщение */ }
  if (my !== seq) return true;
  if (!tracks.length) { out.innerHTML = '<div class="empty"><span class="pen">Ссылка не открылась</span>Поддерживаются ссылки SoundCloud, YouTube, Spotify и Deezer.</div>'; return true; }
  out.innerHTML = `<h3 class="cap sec-title">По ссылке · ${note}</h3><div id="res-list"></div>`;
  renderTracks($('#res-list'), tracks);
  return true;
}
function openDiag() {
  const list = LS.get('diag', []);
  const when = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  openSheet(`<div class="head"><b>Почему не играет</b><span>последние попытки загрузить песни — сделай скриншот, если что-то не так</span></div>
    <div class="diag">${list.length ? list.slice(0, 30).map((d) => `<div class="dg ${d.ok ? 'ok' : 'bad'}"><b>${d.ok ? '✓' : '✕'} ${esc(d.step)}</b><span>${esc(d.artist || '')} — ${esc(d.title || '')}</span>${d.msg ? `<small>${esc(d.msg)}</small>` : ''}<em>${when(d.at)}</em></div>`).join('') : '<div class="empty">Пока пусто — включи несколько песен.</div>'}</div>
    <button class="act" data-do="clear">${ic('trash')}Очистить журнал</button>`, (a) => { if (a === 'clear') { LS.set('diag', []); toast('Журнал очищен'); } });
}
