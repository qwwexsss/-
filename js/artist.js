// Страница исполнителя: фото, популярные песни, похожие артисты, «Волна артиста».
import { deezer } from './sources.js';
import { $, esc, toast } from './util.js';

let stack = [];
export async function openArtist(who, api) {
  const view = $('#artist-view');
  view.hidden = false; view.scrollTop = 0;
  view.innerHTML = `<button class="btn" id="ar-back">${api.ic('prev')}Назад</button><div class="skel" style="height:160px;border-radius:24px"></div><div class="skel"></div><div class="skel"></div>`;
  $('#ar-back').onclick = () => closeArtist();
  let a = typeof who === 'object' ? who : null;
  try { if (!a) a = await deezer.artistByName(who); } catch { /* нет связи */ }
  if (!a) { view.innerHTML = `<button class="btn" id="ar-back">${api.ic('prev')}Назад</button><div class="empty"><span class="pen">Исполнитель не найден</span>Попробуй написать имя иначе.</div>`; $('#ar-back').onclick = () => closeArtist(); return; }
  stack.push(a);
  const [top, rel] = await Promise.all([deezer.top(a.id, 25).catch(() => []), deezer.related(a.id, 14).catch(() => [])]);
  const pic = a.picture_xl || a.picture_big || a.picture_medium || '';
  view.innerHTML = `<button class="btn" id="ar-back">${api.ic('prev')}Назад</button>
    <div class="ar-head"><div class="ar-pic" style="background-image:url('${esc(pic)}')"></div><h1 class="pen">${esc(a.name)}</h1>${a.nb_fan ? `<small>${Number(a.nb_fan).toLocaleString('ru-RU')} слушателей на Deezer</small>` : ''}
    <div class="pl-btns"><button class="btn accent" id="ar-play">${api.ic('play')}Слушать</button><button class="btn" id="ar-wave">${api.ic('wave')}Волна артиста</button></div></div>
    <h3 class="cap sec-title">Популярные песни</h3><div id="ar-top"></div>
    ${rel.length ? `<h3 class="cap sec-title">Похожие исполнители</h3><div class="ar-rel">${rel.map((r, i) => `<button class="ar-chip" data-i="${i}"><i style="background-image:url('${esc(r.picture_medium || '')}')"></i><span>${esc(r.name)}</span></button>`).join('')}</div>` : ''}`;
  $('#ar-back').onclick = () => closeArtist();
  if (top.length) api.renderTracks($('#ar-top'), top); else $('#ar-top').innerHTML = '<div class="empty">Песни не нашлись</div>';
  $('#ar-play').onclick = () => top.length && api.playList(top, 0);
  $('#ar-wave').onclick = () => { api.startWave('artist:' + a.name); toast('Волна по «' + a.name + '» собирается…'); };
  view.querySelector('.ar-rel')?.addEventListener('click', (e) => { const b = e.target.closest('.ar-chip'); if (b) openArtist(rel[+b.dataset.i], api); });
}
export function closeArtist() {
  stack.pop();
  const prevA = stack.pop();
  if (prevA && window.__sonaApi) { openArtist(prevA, window.__sonaApi); return; }
  stack = [];
  $('#artist-view').hidden = true;
}
