// Режим «Изменить»: как рабочий стол — двигай, увеличивай, крути, отражай, скрывай любые элементы,
// добавляй виджеты (часы, текст, фото, мини-волна). Всё вживую, всё сохраняется.
import { settings, saveSettings, bus } from './store.js';
import { $, $$, esc, toast, uid, clamp } from './util.js';
import { resizeImage } from './custom.js';

const ITEMS = {
  wave: [
    ['top', '#screen-wave .top-line', 'Верхняя строка'], ['title', '#screen-wave .hero h1', 'Заголовок'], ['sub', '#screen-wave .hero .sub', 'Подзаголовок'],
    ['orb', '#screen-wave .orb-stage', 'Волна'], ['card', '#wave-card', 'Карточка песни'], ['state', '#wave-state', 'Подпись'],
    ['moods', '#moods', 'Настроения'], ['taste', '#taste', 'Твой вкус'], ['foot', '#screen-wave .foot', 'Подсказка'], ['mini', '#mini', 'Мини-плеер'], ['tabbar', '#tabbar', 'Меню'],
  ],
  player: [
    ['phead', '.pl-head', 'Шапка'], ['cover', '#cover', 'Обложка'], ['viz', '#wavebars', 'Волна у обложки'], ['info', '.pl-info', 'Название'],
    ['lyr', '#lyric-peek', 'Текст песни'], ['seek', '#seek', 'Полоса'], ['times', '.times', 'Время'], ['ctrls', '.ctrls', 'Кнопки'], ['tools', '.tools', 'Инструменты'],
  ],
};
const WIDGETS = [['clock', 'Часы'], ['text', 'Свой текст'], ['photo', 'Фото-стикер'], ['viz', 'Мини-волна'], ['np', 'Что играет']];

let confirmReset = false;
let api = null, editing = null, sel = null, saveT = null;
const L = () => (settings.layout = settings.layout || {});
const WG = () => (settings.widgets = settings.widgets || { wave: [], player: [] });
const save = () => { clearTimeout(saveT); saveT = setTimeout(saveSettings, 250); };
const keyOf = (el) => el?.dataset.ed || (el?.dataset.wid ? 'w:' + el.dataset.wid : null);

// ---- применение ----
function styleOf(c) {
  const sx = (c.s ?? 1) * (c.fh ? -1 : 1), sy = (c.s ?? 1) * (c.fv ? -1 : 1);
  return { translate: `${c.x || 0}px ${c.y || 0}px`, rotate: `${c.r || 0}deg`, scale: `${sx} ${sy}`, opacity: c.o ?? '' };
}
function applyEl(el, c) {
  if (!el) return;
  const st = styleOf(c || {});
  el.style.translate = c ? st.translate : ''; el.style.rotate = c ? st.rotate : ''; el.style.scale = c ? st.scale : '';
  el.style.opacity = c && c.o != null ? c.o : '';
  el.classList.toggle('ed-hide', !!c?.hide);
}
export function applyLayout() {
  for (const scope of Object.keys(ITEMS)) for (const [k, sel2] of ITEMS[scope]) {
    const el = document.querySelector(sel2); if (!el) continue;
    el.dataset.ed = k; el.dataset.edScope = scope;
    applyEl(el, L()[k]);
  }
  renderWidgets();
  const oc = L().orb; api.V.orb.extraScale = oc?.s || 1; api.V.orb.resize();
  const vc = L().viz; api.V.wavebars.extraScale = vc?.s || 1; api.V.wavebars.resize();
}

// ---- виджеты ----
function layer(scope) { return scope === 'wave' ? $('#wl-wave') : $('#wl-player'); }
function renderWidgets() {
  for (const scope of ['wave', 'player']) {
    const box = layer(scope); if (!box) continue;
    box.innerHTML = (WG()[scope] || []).map((w) => {
      let inner = '';
      if (w.type === 'clock') inner = '<b class="pen w-clock"></b><small class="w-date"></small>';
      else if (w.type === 'text') inner = `<span class="pen w-text">${esc(w.text || 'Твой текст')}</span>`;
      else if (w.type === 'photo') inner = w.img ? `<img src="${esc(w.img)}" alt="">` : '<span class="w-empty">фото</span>';
      else if (w.type === 'viz') inner = '<canvas class="w-viz" width="240" height="80"></canvas>';
      else if (w.type === 'np') inner = '<i class="w-np-cover"></i><span class="w-np"><b></b><small></small></span>';
      return `<div class="widget w-${w.type}" data-wid="${w.id}" data-scope="${scope}">${inner}</div>`;
    }).join('');
    for (const w of WG()[scope] || []) {
      const el = box.querySelector(`[data-wid="${w.id}"]`);
      el.style.left = (w.px ?? 50) + '%'; el.style.top = (w.py ?? 30) + '%';
      applyEl(el, w);
    }
  }
  tickWidgets(true);
}
let lastTick = 0;
export function tickWidgets(force) {
  const now = Date.now(); if (!force && now - lastTick < 1000) return; lastTick = now;
  const d = new Date();
  $$('.w-clock').forEach((e) => { e.textContent = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); });
  $$('.w-date').forEach((e) => { e.textContent = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }); });
  const t = api.current?.();
  $$('.w-np b').forEach((e) => { e.textContent = t?.title || 'Ничего не играет'; });
  $$('.w-np small').forEach((e) => { e.textContent = t?.artist || ''; });
  $$('.w-np-cover').forEach((e) => { e.style.backgroundImage = t?.cover ? `url('${t.cover}')` : ''; });
}
export function drawWidgets(spectrum, color) {
  const cvs = $$('.w-viz'); if (!cvs.length) return;
  for (const c of cvs) {
    const x = c.getContext('2d'), W = c.width, H = c.height, n = 24; x.clearRect(0, 0, W, H); x.fillStyle = color;
    for (let i = 0; i < n; i++) { const v = spectrum[Math.floor(i / n * 63)] || 0, h = Math.max(3, v * H); x.globalAlpha = 0.45 + v * 0.55; x.beginPath(); (x.roundRect ? x.roundRect(i * W / n + 2, H - h, W / n - 4, h, 3) : x.rect(i * W / n + 2, H - h, W / n - 4, h)); x.fill(); }
  }
}
function confOf(el) {
  if (el.dataset.wid) return (WG()[el.dataset.scope] || []).find((w) => w.id === el.dataset.wid);
  const k = el.dataset.ed; return (L()[k] = L()[k] || {});
}

// ---- режим «Изменить» ----
export function enterEdit(scope) {
  if (editing) return;
  editing = scope; document.body.classList.add('editing'); document.body.dataset.editScope = scope;
  $('#ed-bar').hidden = false; select(null);
  toast('Двигай пальцем, тяни за уголок — размер, за кружок — поворот', 3800);
  requestAnimationFrame(frameLoop);
}
export function exitEdit() {
  editing = null; select(null);
  document.body.classList.remove('editing'); $('#ed-bar').hidden = true; save();
  applyLayout();
}
export const isEditing = () => !!editing;

function inScope(el) {
  if (!el) return false;
  const sc = el.dataset.edScope || el.dataset.scope;
  return sc === editing;
}
function select(el) {
  sel = el;
  $$('.ed-sel').forEach((e) => e.classList.remove('ed-sel'));
  el?.classList.add('ed-sel');
  renderBar();
}
function frameLoop() {
  if (!editing) { $('#ed-frame').hidden = true; return; }
  const f = $('#ed-frame');
  if (sel && document.contains(sel)) {
    const r = sel.getBoundingClientRect();
    f.hidden = false; f.style.left = r.left + 'px'; f.style.top = r.top + 'px'; f.style.width = r.width + 'px'; f.style.height = r.height + 'px';
  } else f.hidden = true;
  requestAnimationFrame(frameLoop);
}
function nameOf(el) {
  if (!el) return '';
  if (el.dataset.wid) { const w = confOf(el); return (WIDGETS.find((x) => x[0] === w?.type) || [0, 'Виджет'])[1]; }
  return (ITEMS[editing].find((x) => x[0] === el.dataset.ed) || [0, 0, 'Элемент'])[2];
}
function renderBar() {
  const bar = $('#ed-bar'); if (!bar) return;
  const c = sel ? confOf(sel) : null, isW = !!sel?.dataset.wid;
  bar.innerHTML = `<div class="ed-title">${sel ? esc(nameOf(sel)) : 'Нажми на любой элемент'}</div>
    ${sel ? `<div class="ed-tools">
      <button data-a="minus">−</button><button data-a="plus">+</button><button data-a="fh">⇋</button><button data-a="fv">⇵</button><button data-a="rot">⟳ 90°</button>
      <button data-a="op">${Math.round((c?.o ?? 1) * 100)}%</button>
      ${isW && c?.type === 'text' ? '<button data-a="text">Текст</button>' : ''}${isW && c?.type === 'photo' ? '<button data-a="photo">Фото</button>' : ''}
      ${isW ? '<button data-a="del" class="danger">Удалить</button>' : `<button data-a="hide">${c?.hide ? 'Показать' : 'Скрыть'}</button>`}
      <button data-a="reset">Сброс</button></div>` : ''}
    <div class="ed-main"><button data-a="flipbar" aria-label="Переместить панель">⇅</button><button data-a="add">＋ Добавить</button><button data-a="resetall">Сброс всего</button><button data-a="done" class="accent">Готово</button></div>`;
}
function act(a) {
  const c = sel ? confOf(sel) : null;
  if (a === 'done') return exitEdit();
  if (a === 'flipbar') { $('#ed-bar').classList.toggle('top'); return; }
  if (a === 'add') return openAdd();
  if (a === 'resetall') {
    if (!confirmReset) { confirmReset = true; toast('Нажми «Сброс всего» ещё раз, чтобы вернуть экран как был'); setTimeout(() => { confirmReset = false; }, 4000); return; }
    confirmReset = false;
    for (const [k] of ITEMS[editing]) delete L()[k];
    WG()[editing] = []; save(); applyLayout(); select(null); toast('Вернул как было'); return;
  }
  if (!c) return;
  if (a === 'minus') c.s = clamp((c.s ?? 1) * 0.9, 0.2, 5);
  if (a === 'plus') c.s = clamp((c.s ?? 1) * 1.1, 0.2, 5);
  if (a === 'fh') c.fh = !c.fh;
  if (a === 'fv') c.fv = !c.fv;
  if (a === 'rot') c.r = ((c.r || 0) + 90) % 360;
  if (a === 'op') c.o = c.o == null || c.o === 1 ? 0.7 : c.o === 0.7 ? 0.4 : c.o === 0.4 ? 0.15 : 1;
  if (a === 'hide') c.hide = !c.hide;
  if (a === 'reset') { if (sel.dataset.wid) { Object.assign(c, { x: 0, y: 0, s: 1, r: 0, fh: false, fv: false, o: 1 }); } else { delete L()[sel.dataset.ed]; } }
  if (a === 'del') { WG()[sel.dataset.scope] = WG()[sel.dataset.scope].filter((w) => w.id !== sel.dataset.wid); save(); renderWidgets(); select(null); return; }
  if (a === 'text') { const t = prompt('Твой текст', c.text || ''); if (t != null) { c.text = t.slice(0, 80); save(); renderWidgets(); select(layer(editing).querySelector(`[data-wid="${c.id}"]`)); } return; }
  if (a === 'photo') { pickPhoto(c); return; }
  save();
  applyEl(sel, sel.dataset.wid ? c : L()[sel.dataset.ed]);
  renderBar();
}
function pickPhoto(w) {
  const inp = $('#ed-photo'); inp.onchange = async () => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    try { w.img = await resizeImage(f, 600, 0.82); save(); renderWidgets(); select(layer(editing).querySelector(`[data-wid="${w.id}"]`)); } catch { toast('Не получилось открыть фото'); }
  };
  inp.click();
}
function openAdd() {
  const hidden = ITEMS[editing].filter(([k]) => L()[k]?.hide);
  api.openSheet(`<div class="head"><b>Добавить на экран</b><span>виджеты и скрытые элементы</span></div>
    ${WIDGETS.map(([t, n]) => `<button class="act" data-do="w:${t}">＋ ${n}</button>`).join('')}
    ${hidden.map(([k, , n]) => `<button class="act on" data-do="h:${k}">↺ Вернуть: ${n}</button>`).join('')}`, (a) => {
    if (a.startsWith('h:')) { const k = a.slice(2); L()[k].hide = false; save(); applyLayout(); select(document.querySelector(`[data-ed="${k}"]`)); return; }
    const type = a.slice(2);
    const w = { id: uid(), type, px: 50, py: editing === 'wave' ? 18 : 12, s: 1, r: 0, text: type === 'text' ? 'Мой вайб' : undefined };
    (WG()[editing] = WG()[editing] || []).push(w); save(); renderWidgets();
    const el = layer(editing).querySelector(`[data-wid="${w.id}"]`); select(el);
    if (type === 'photo') pickPhoto(w);
  });
}

// ---- касания: двигать, размер, поворот, два пальца ----
const ptrs = new Map(); let g = null;
function center(el) { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function onDown(e) {
  if (!editing) return;
  if (e.target.closest('#ed-bar, #sheet')) return;
  e.preventDefault(); e.stopPropagation();
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const h = e.target.closest('.ed-h');
  if (h && sel) {
    const c = confOf(sel), ce = center(sel);
    g = { mode: h.dataset.h, c, ce, s0: c.s ?? 1, r0: c.r || 0, d0: Math.hypot(e.clientX - ce.x, e.clientY - ce.y) || 1, a0: Math.atan2(e.clientY - ce.y, e.clientX - ce.x) };
    return;
  }
  if (ptrs.size === 2 && sel) { // два пальца — масштаб и поворот
    const [p1, p2] = [...ptrs.values()], c = confOf(sel);
    g = { mode: 'pinch', c, s0: c.s ?? 1, r0: c.r || 0, d0: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, a0: Math.atan2(p2.y - p1.y, p2.x - p1.x) };
    return;
  }
  let el = e.target.closest('[data-ed], .widget');
  while (el && !inScope(el)) el = el.parentElement?.closest('[data-ed], .widget');
  if (!el) { select(null); g = null; return; }
  if (el !== sel) select(el);
  const c = confOf(el);
  g = { mode: 'move', c, x0: e.clientX, y0: e.clientY, cx: c.x || 0, cy: c.y || 0 };
}
function onMove(e) {
  if (!editing || !g) return;
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  e.preventDefault();
  const c = g.c;
  if (g.mode === 'move') { c.x = Math.round(g.cx + e.clientX - g.x0); c.y = Math.round(g.cy + e.clientY - g.y0); }
  else if (g.mode === 'size') { c.s = clamp(g.s0 * Math.hypot(e.clientX - g.ce.x, e.clientY - g.ce.y) / g.d0, 0.2, 5); }
  else if (g.mode === 'rot') { let r = g.r0 + (Math.atan2(e.clientY - g.ce.y, e.clientX - g.ce.x) - g.a0) * 180 / Math.PI; const snap = Math.round(r / 90) * 90; if (Math.abs(r - snap) < 6) r = snap; c.r = Math.round(r); }
  else if (g.mode === 'pinch' && ptrs.size >= 2) {
    const [p1, p2] = [...ptrs.values()];
    c.s = clamp(g.s0 * Math.hypot(p2.x - p1.x, p2.y - p1.y) / g.d0, 0.2, 5);
    c.r = Math.round(g.r0 + (Math.atan2(p2.y - p1.y, p2.x - p1.x) - g.a0) * 180 / Math.PI);
  }
  applyEl(sel, c);
}
function onUp(e) {
  ptrs.delete(e.pointerId);
  if (!editing) return;
  if (g) { g = null; save(); renderBar(); }
}

export function initEditor(a) {
  api = a;
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointermove', onMove, { capture: true, passive: false });
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', onUp, true);
  // в режиме правки нажатия не запускают музыку и кнопки
  document.addEventListener('click', (e) => { if (editing && !e.target.closest('#ed-bar, #sheet')) { e.preventDefault(); e.stopPropagation(); } }, true);
  $('#ed-bar').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); });
  $('#ed-btn-wave').addEventListener('click', () => enterEdit('wave'));
  $('#ed-btn-player').addEventListener('click', () => enterEdit('player'));
  $('#ed-btn-set')?.addEventListener('click', () => { api.showTab('wave'); setTimeout(() => enterEdit('wave'), 300); });
  bus.on('track', () => tickWidgets(true));
  applyLayout();
}
