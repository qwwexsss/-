// Страница исполнителя: фото, популярные песни, похожие артисты, «Волна артиста».
import { deezer } from './sources.js';
import { $, esc, toast } from './util.js';
import { isFollowing, toggleFollow } from './features.js';
import { findArtist } from './soundcloud.js';

let stack = [];
export async function openArtist(who, api) {
  const view = $('#artist-view');
  view.hidden = false; view.scrollTop = 0;
  view.innerHTML = `<button class="btn" id="ar-back">${api.ic('back')}Назад</button><div class="skel" style="height:160px;border-radius:24px"></div><div class="skel"></div><div class="skel"></div>`;
  $('#ar-back').onclick = () => closeArtist();
  let a = typeof who === 'object' ? who : null;
  try { if (!a) a = await deezer.artistByName(who); } catch { /* нет связи */ }
  if (!a) { view.innerHTML = `<button class="btn" id="ar-back">${api.ic('back')}Назад</button><div class="empty"><span class="pen">Исполнитель не найден</span>Попробуй написать имя иначе.</div>`; $('#ar-back').onclick = () => closeArtist(); return; }
  stack.push(a);
  const [top, rel, albums] = await Promise.all([deezer.top(a.id, 25).catch(() => []), deezer.related(a.id, 14).catch(() => []), deezer.albums(a.id).catch(() => [])]);
  const pic = a.picture_xl || a.picture_big || a.picture_medium || '';
  view.innerHTML = `<button class="btn" id="ar-back">${api.ic('back')}Назад</button>
    <div class="ar-head"><div class="ar-pic" style="background-image:url('${esc(pic)}')"></div><h1 class="pen">${esc(a.name)}</h1>${a.nb_fan ? `<small>${Number(a.nb_fan).toLocaleString('ru-RU')} слушателей на Deezer</small>` : ''}
    <div class="pl-btns"><button class="btn accent" id="ar-play">${api.ic('play')}Слушать</button><button class="btn" id="ar-wave">${api.ic('wave')}Волна артиста</button><button class="btn ${isFollowing(a.id) ? 'accent' : ''}" id="ar-follow">${isFollowing(a.id) ? '✓ Слежу' : '+ Следить'}</button></div></div>
    <h3 class="cap sec-title">Популярные песни</h3><div id="ar-top"></div>
    ${albums.length ? `<h3 class="cap sec-title">Альбомы и синглы</h3><div class="ar-albums">${albums.map((al, i) => `<button class="ar-al" data-al="${i}"><i style="background-image:url('${esc(al.cover_medium || '')}')"></i><b>${esc(al.title)}</b><small>${esc((al.release_date || '').slice(0, 4))}${al.record_type ? ' · ' + ({ album: 'альбом', single: 'сингл', ep: 'EP' }[al.record_type] || al.record_type) : ''}</small></button>`).join('')}</div>` : ''}
    ${rel.length ? `<h3 class="cap sec-title">Похожие исполнители</h3><div class="ar-rel">${rel.map((r, i) => `<button class="ar-chip" data-i="${i}"><i style="background-image:url('${esc(r.picture_medium || '')}')"></i><span>${esc(r.name)}</span></button>`).join('')}</div>` : ''}`;
  $('#ar-back').onclick = () => closeArtist();
  if (top.length) api.renderTracks($('#ar-top'), top); else $('#ar-top').innerHTML = '<div class="empty">Песни не нашлись</div>';
  $('#ar-play').onclick = () => top.length && api.playList(top, 0);
  findArtist(a.name).then((sc) => {
    if (!sc || !document.contains($('#ar-follow'))) return;
    $('#ar-follow').insertAdjacentHTML('afterend', `<button class="btn" id="ar-sc">☁ SoundCloud целиком</button>`);
    $('#ar-sc').onclick = () => { api.playList([{ id: 'sc:' + sc.url, src: 'soundcloud', sc: sc.url, scRadio: true, title: 'SoundCloud · ' + sc.name, artist: a.name, cover: pic || sc.cover }], 0); toast('Треки ' + a.name + ' с SoundCloud — целиком'); };
  }).catch(() => {});
  $('#ar-follow').onclick = (e) => { const on = toggleFollow(a); e.currentTarget.classList.toggle('accent', on); e.currentTarget.textContent = on ? '✓ Слежу' : '+ Следить'; toast(on ? 'Новинки «' + a.name + '» появятся в «Моё» → «Новинки»' : 'Больше не слежу'); };
  $('#ar-wave').onclick = () => { api.startWave('artist:' + a.name); toast('Волна по «' + a.name + '» собирается…'); };
  view.querySelector('.ar-albums')?.addEventListener('click', (e) => { const b = e.target.closest('.ar-al'); if (b) openAlbum(albums[+b.dataset.al], a, api); });
  view.querySelector('.ar-rel')?.addEventListener('click', (e) => { const b = e.target.closest('.ar-chip'); if (b) openArtist(rel[+b.dataset.i], api); });
}
export async function openAlbum(al, artist, api) {
  const view = $('#artist-view'); view.scrollTop = 0;
  view.innerHTML = `<button class="btn" id="al-back">${api.ic('back')}${esc(artist.name)}</button><div class="skel" style="height:200px;border-radius:24px"></div>`;
  $('#al-back').onclick = () => { stack.pop(); openArtist(artist, api); };
  let data = null; try { data = await deezer.album(al.id); } catch { /* нет связи */ }
  const tracks = data?.tracks || [];
  view.innerHTML = `<button class="btn" id="al-back">${api.ic('back')}${esc(artist.name)}</button>
    <div class="ar-head"><div class="al-pic" style="background-image:url('${esc(al.cover_xl || al.cover_big || al.cover_medium || '')}')"></div><h1 class="pen">${esc(al.title)}</h1><small>${esc(artist.name)}${al.release_date ? ' · ' + esc(al.release_date.slice(0, 4)) : ''}${tracks.length ? ' · ' + tracks.length + ' треков' : ''}</small>
    <div class="pl-btns"><button class="btn accent" id="al-play">${api.ic('play')}Слушать</button><button class="btn" id="al-shuf">${api.ic('shuffle')}Перемешать</button></div></div><div id="al-tracks"></div>`;
  $('#al-back').onclick = () => { stack.pop(); openArtist(artist, api); };
  if (tracks.length) api.renderTracks($('#al-tracks'), tracks); else $('#al-tracks').innerHTML = '<div class="empty">Треки не загрузились</div>';
  $('#al-play').onclick = () => tracks.length && api.playList(tracks, 0);
  $('#al-shuf').onclick = () => tracks.length && api.playList(tracks.slice().sort(() => Math.random() - 0.5), 0);
}
export function closeArtist() {
  stack.pop();
  const prevA = stack.pop();
  if (prevA && window.__sonaApi) { openArtist(prevA, window.__sonaApi); return; }
  stack = [];
  $('#artist-view').hidden = true;
}
