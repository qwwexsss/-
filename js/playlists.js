// Свои плейлисты: название, своя обложка (или коллаж из обложек песен), песни.
import { LS, bus, slim } from './store.js';
import { $, esc, toast, uid } from './util.js';
import { resizeImage } from './custom.js';

export const PL = {
  list: LS.get('playlists', []),
  save() { LS.set('playlists', this.list); bus.emit('playlists'); },
  get(id) { return this.list.find((p) => p.id === id); },
  create(name, cover) { const p = { id: uid(), name: name || 'Новый плейлист', cover: cover || null, tracks: [], created: Date.now() }; this.list.unshift(p); this.save(); return p; },
  add(id, t) { const p = this.get(id); if (!p) return false; if (p.tracks.some((x) => x.id === t.id)) return false; p.tracks.push(slim(t)); this.save(); return true; },
  remove(id, trackId) { const p = this.get(id); if (!p) return; p.tracks = p.tracks.filter((x) => x.id !== trackId); this.save(); },
  del(id) { this.list = this.list.filter((p) => p.id !== id); this.save(); },
  update(id, patch) { Object.assign(this.get(id) || {}, patch); this.save(); },
};

export function coverHTML(p, big) {
  if (p.cover) return `<div class="pl-cover${big ? ' big' : ''}" style="background-image:url('${esc(p.cover)}')"></div>`;
  const cs = p.tracks.map((t) => t.cover).filter(Boolean).slice(0, 4);
  if (cs.length >= 4) return `<div class="pl-cover grid${big ? ' big' : ''}">${cs.map((c) => `<i style="background-image:url('${esc(c)}')"></i>`).join('')}</div>`;
  return `<div class="pl-cover${big ? ' big' : ''}" ${cs[0] ? `style="background-image:url('${esc(cs[0])}')"` : ''}><span class="pen">${esc((p.name || '♪').charAt(0))}</span></div>`;
}

export function renderPlaylists(out, act, api) {
  const libHead = () => { act.innerHTML = `<button class="back-link" id="lib-back2">${api.ic('back')}Моё</button><h1 class="pen lib-h">Плейлисты</h1>`; $('#lib-back2').onclick = () => api.libHome(); };
  libHead();
  out.innerHTML = `<div class="pl-grid"><button class="pl-card pl-new" id="pl-new"><div class="pl-cover add">${api.ic('plus')}</div><b>Новый плейлист</b></button>${PL.list.map((p) => `<button class="pl-card" data-id="${p.id}">${coverHTML(p)}<b>${esc(p.name)}</b><small>${p.tracks.length} ${plural(p.tracks.length)}</small></button>`).join('')}</div>`;
  out.onclick = (e) => {
    if (e.target.closest('#pl-new')) { openEditor(api, null, (p) => openPlaylist(p.id, out, act, api)); return; }
    const c = e.target.closest('.pl-card'); if (c) openPlaylist(c.dataset.id, out, act, api);
  };
}
const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'песня' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'песни' : 'песен');

export function openPlaylist(id, out, act, api) {
  const p = PL.get(id); if (!p) { renderPlaylists(out, act, api); return; }
  act.innerHTML = `<div class="pls-bar"><button class="back-link" id="pl-back">${api.ic('back')}Плейлисты</button><button class="ic" id="pl-edit" aria-label="Изменить">${api.ic('more')}</button></div>`;
  $('#pl-back').onclick = () => renderPlaylists(out, act, api);
  out.onclick = null;
  out.innerHTML = `<div class="pls-head">${coverHTML(p, true)}<div><h2 class="pen">${esc(p.name)}</h2><small>${p.tracks.length} ${plural(p.tracks.length)}</small>
    <div class="pl-btns"><button class="btn" id="pl-play" ${p.tracks.length ? '' : 'disabled'}>${api.ic('play')}Играть</button><button class="btn" id="pl-shuf" ${p.tracks.length ? '' : 'disabled'}>${api.ic('shuffle')}Вперемешку</button></div></div></div><div id="pl-tracks"></div>`;
  const list = $('#pl-tracks');
  if (p.tracks.length) api.renderTracks(list, p.tracks, { playlist: p.id });
  else list.innerHTML = '<div class="empty">Нет песен</div>';
  $('#pl-play').onclick = () => api.playList(p.tracks.map(api.hydrate), 0);
  $('#pl-shuf').onclick = () => api.playList(p.tracks.map(api.hydrate).sort(() => Math.random() - 0.5), 0);
  $('#pl-edit').onclick = () => openEditor(api, p, () => openPlaylist(id, out, act, api), () => renderPlaylists(out, act, api));
  out.insertAdjacentHTML('beforeend', `<div class="rec-box"><h3 class="cap sec-title">Рекомендуемые <button class="text-link" id="rec-more">Обновить</button></h3><p class="sub">на основе песен в этом плейлисте</p><div id="pl-rec"></div></div>`);
  const draw = async () => {
    const box = $('#pl-rec'); if (!box) return;
    box.innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
    const recs = await recommend(p, api).catch(() => []);
    if (!document.contains(box)) return;
    if (!recs.length) { box.innerHTML = '<div class="empty">Добавьте пару песен — появятся рекомендации</div>'; return; }
    box.innerHTML = recs.map((t, i) => `<div class="row rec" data-i="${i}"><div class="cv" style="background-image:url('${esc(t.cover || '')}')"></div><div class="meta"><div class="t">${esc(t.title)}</div><div class="a">${esc(t.artist)}</div></div><button class="ic add" data-add="${i}" aria-label="Добавить">${api.ic('plus')}</button></div>`).join('');
    box.onclick = (e) => {
      const ad = e.target.closest('[data-add]');
      if (ad) { const t = recs[+ad.dataset.add]; PL.add(p.id, t); ad.closest('.row').remove(); api.toast('Добавлено в «' + p.name + '»'); return; }
      const r = e.target.closest('.row'); if (r) api.playList(recs, +r.dataset.i);
    };
  };
  $('#rec-more').onclick = draw;
  draw();
}
// Рекомендации: исполнители плейлиста и похожие на них, без уже добавленных песен
async function recommend(p, api) {
  const counts = {};
  for (const t of p.tracks) { const a = String(t.artist || '').split(/,|&| feat\.?| ft\.?/i)[0].trim(); if (a) counts[a] = (counts[a] || 0) + 1; }
  let names = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([n]) => n).slice(0, 3);
  if (!names.length) names = api.taste().topNames.slice(0, 3);
  if (!names.length) return [];
  const have = new Set(p.tracks.map((t) => (t.artist + '|' + t.title).toLowerCase()));
  const pool = [];
  for (const n of names) {
    const a = await api.deezer.artistByName(n).catch(() => null); if (!a) continue;
    const rel = (await api.deezer.related(a.id, 6).catch(() => [])).sort(() => Math.random() - 0.5).slice(0, 3);
    const lists = await Promise.all([api.deezer.top(a.id, 6).catch(() => []), ...rel.map((r) => api.deezer.top(r.id, 3).catch(() => []))]);
    lists.forEach((l) => pool.push(...l));
  }
  const seen = new Set();
  return pool.filter((t) => { const k = (t.artist + '|' + t.title).toLowerCase(); if (have.has(k) || seen.has(k)) return false; seen.add(k); return true; }).sort(() => Math.random() - 0.5).slice(0, 10);
}

export function openEditor(api, p, done, deleted) {
  let cover = p?.cover || null;
  api.openSheet(`<div class="head"><b>${p ? 'Изменить плейлист' : 'Новый плейлист'}</b><span>название и обложка</span></div>
    <div class="pl-form"><div class="pl-cover-pick" id="pf-cover">${cover ? `<img src="${esc(cover)}" alt="">` : '<span>+ обложка</span>'}</div>
    <input id="pf-name" type="text" maxlength="60" placeholder="Название" value="${esc(p?.name || '')}" autocomplete="off"></div>
    <input type="file" id="pf-file" accept="image/*" hidden>
    <button class="act on" data-do="save">${api.ic('check')}Сохранить</button>
    ${p ? `<button class="act danger" data-do="del">${api.ic('trash')}Удалить плейлист</button>` : ''}`, (a) => {
    const name = ($('#pf-name').value || '').trim();
    if (a === 'save') {
      if (p) { PL.update(p.id, { name: name || p.name, cover }); toast('Сохранено'); done?.(p); }
      else { const np = PL.create(name, cover); toast('Плейлист создан'); done?.(np); }
    } else if (a === 'del' && p) { PL.del(p.id); toast('Плейлист удалён'); deleted?.(); }
  });
  const f = $('#pf-file');
  $('#pf-cover').onclick = (e) => { e.stopPropagation(); f.click(); };
  f.onchange = async () => { const file = f.files[0]; if (!file) return; try { cover = await resizeImage(file, 500, 0.82); $('#pf-cover').innerHTML = `<img src="${cover}" alt="">`; } catch { toast('Не получилось открыть фото'); } };
  setTimeout(() => $('#pf-name')?.focus(), 200);
}

export function openAddToPlaylist(t, api) {
  api.openSheet(`<div class="head"><b>В плейлист</b><span>${esc(t.title)} — ${esc(t.artist)}</span></div>
    <button class="act on" data-do="new">${api.ic('plus')}Новый плейлист</button>
    ${PL.list.map((p) => `<button class="act" data-do="${p.id}">${api.ic('queue')}${esc(p.name)}</button>`).join('')}`, (a) => {
    if (a === 'new') openEditor(api, null, (p) => { PL.add(p.id, t); toast('Добавлено в «' + p.name + '»'); });
    else { const p = PL.get(a); if (p) toast(PL.add(a, t) ? 'Добавлено в «' + p.name + '»' : 'Уже есть в «' + p.name + '»'); }
  });
}
