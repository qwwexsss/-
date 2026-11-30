// Первый запуск: выбери любимых исполнителей — «Моя волна» сразу знает твой вкус.
import { settings, saveSettings, LS } from './store.js';
import { jsonp } from './sources.js';
import { $, esc, debounce, isIOS, isStandalone } from './util.js';
import { START_ARTISTS } from './wave.js';

export function needOnboarding() { return !LS.get('onboarded', false); }

export async function openOnboarding(api, { again = false } = {}) {
  const el = $('#onboard');
  const picked = new Map((settings.seedArtists?.length ? settings.seedArtists : START_ARTISTS).map((n) => [n.toLowerCase(), { name: n, picture_medium: '' }]));
  el.hidden = false;
  el.innerHTML = `<div class="ob-in">
    <h1 class="pen">Кого ты любишь слушать?</h1>
    <p class="sub">Выбери хотя бы трёх исполнителей — «Моя волна» начнёт с них и будет подбирать похожих.</p>
    <label class="search"><svg class="ico"><use href="#i-search"/></svg><input id="ob-q" type="search" placeholder="Найти исполнителя…" autocomplete="off"></label>
    <div class="ob-picked" id="ob-picked"></div>
    <div class="ob-grid" id="ob-grid"><div class="skel"></div><div class="skel"></div></div>
    <div class="ob-foot"><button class="btn" id="ob-skip">${again ? 'Отмена' : 'Пропустить'}</button><button class="btn accent" id="ob-done">Готово</button></div>
  </div>`;
  const renderPicked = () => { $('#ob-picked').innerHTML = [...picked.values()].map((a) => `<button class="chip on" data-rm="${esc(a.name.toLowerCase())}">${esc(a.name)} ✕</button>`).join(''); };
  renderPicked();
  let list = [];
  const renderGrid = () => {
    $('#ob-grid').innerHTML = list.map((a, i) => `<button class="ob-a ${picked.has(a.name.toLowerCase()) ? 'on' : ''}" data-i="${i}"><i style="background-image:url('${esc(a.picture_medium || '')}')"></i><span>${esc(a.name)}</span></button>`).join('') || '<div class="empty">Никого не нашлось</div>';
  };
  const load = async (q) => {
    try { const d = await jsonp(q ? `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=24` : 'https://api.deezer.com/chart/0/artists?limit=36'); list = d.data || []; }
    catch { list = []; }
    renderGrid();
  };
  load('');
  $('#ob-q').addEventListener('input', debounce((e) => load(e.target.value.trim()), 350));
  $('#ob-grid').addEventListener('click', (e) => {
    const b = e.target.closest('.ob-a'); if (!b) return;
    const a = list[+b.dataset.i], k = a.name.toLowerCase();
    if (picked.has(k)) picked.delete(k); else picked.set(k, a);
    b.classList.toggle('on'); renderPicked();
  });
  $('#ob-picked').addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { picked.delete(b.dataset.rm); renderPicked(); renderGrid(); } });
  const close = () => { el.hidden = true; el.innerHTML = ''; LS.set('onboarded', true); };
  $('#ob-skip').onclick = close;
  $('#ob-done').onclick = () => {
    settings.seedArtists = [...picked.values()].map((a) => a.name).slice(0, 20); saveSettings();
    close();
    if (isIOS && !isStandalone()) api.toast('Совет: «Поделиться» → «На экран “Домой”» — и Sona станет приложением', 5000);
    else api.toast('Готово! Нажми на волну — музыка подберётся под тебя', 4000);
  };
}
