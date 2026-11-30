// Оформление: всё настраивается — шрифт, вид волны и плеера, обложка, полоса, меню, текст,
// своё фото на фон, свои цвета, тёмная тема по телефону.
import { settings, saveSettings, LS } from './store.js';
import { $, esc, toast } from './util.js';

export const LOOK = [
  ['skin', 'Стиль', [['sona', 'Sona'], ['classic', 'Классика'], ['stage', 'Сцена'], ['vision', 'Стекло'], ['paper', 'Журнал'], ['mono', 'Моно'], ['brut', 'Брутализм'], ['clay', 'Пластилин'], ['retro', 'Ретро-пульт'], ['aurora', 'Аврора']]],
  ['font', 'Шрифт', [['pen', 'Перо'], ['hand', 'Рукописный'], ['strict', 'Строгий'], ['bold', 'Жирный']]],
  ['orb', '«Моя волна»', [['blob', 'Капля'], ['sphere', 'Шар'], ['lines', 'Линии'], ['particles', 'Частицы']]],
  ['layout', 'Плеер', [['big', 'Большая обложка'], ['side', 'Обложка + волна'], ['vinyl', 'Винил']]],
  ['shape', 'Обложка', [['rounded', 'Скруглённая'], ['square', 'Квадрат'], ['circle', 'Круг']]],
  ['viz', 'Волна у обложки', [['lines', 'Линии'], ['bars', 'Столбики'], ['ring', 'Свечение'], ['none', 'Без волны']]],
  ['seek', 'Полоса песни', [['line', 'Тонкая линия'], ['dashed', 'Пунктир'], ['wave', 'Волна'], ['thick', 'Толстая']]],
  ['tabs', 'Нижнее меню', [['labels', 'С подписями'], ['icons', 'Только иконки'], ['capsule', 'Капсула']]],
  ['lyr', 'Текст песни', [['peek', 'Строчка'], ['big', 'Крупно'], ['off', 'Скрыть']]],
  ['results', 'Результаты поиска', [['list', 'Список'], ['grid', 'Плитка']]],
  ['corners', 'Скругление', [['soft', 'Мягкое'], ['round', 'Круглое'], ['sharp', 'Строгое']]],
  ['glass', 'Стекло', [['glass', 'Стекло'], ['clear', 'Прозрачнее'], ['solid', 'Плотное']]],
  ['size', 'Размер интерфейса', [['m', 'Обычный'], ['s', 'Компактный'], ['l', 'Крупный']]],
  ['playbtn', 'Кнопка ▶', [['circle', 'Круг'], ['square', 'Мягкий квадрат'], ['ghost', 'Без фона']]],
  ['mini', 'Мини-плеер', [['capsule', 'Капсула'], ['bar', 'Полоса'], ['hidden', 'Скрыть']]],
  ['coversize', 'Размер обложки', [['m', 'Средняя'], ['l', 'Большая'], ['s', 'Маленькая']]],
  ['orbsize', 'Размер волны', [['m', 'Средняя'], ['l', 'Большая'], ['s', 'Маленькая']]],
  ['speed', 'Анимации', [['normal', 'Обычно'], ['calm', 'Спокойно'], ['lively', 'Живо']]],
  ['fade', 'Переход между песнями', [['0', 'Сразу'], ['3', 'Плавно'], ['6', 'Очень плавно']]],
  ['wp', 'Живые обои', [['clouds', 'Облака'], ['flow', 'Переливы'], ['still', 'Без движения']]],
];
const DEF = Object.fromEntries(LOOK.map(([k, , o]) => [k, o[0][0]]));
export const look = () => ({ ...DEF, ...(settings.look || {}) });

const G = 'https://fonts.googleapis.com/css2?family=';
const FONTS = {
  hand: G + 'Marck+Script&display=swap',
  bold: G + 'Unbounded:wght@400;600&display=swap',
  inter: G + 'Inter:wght@300;400;500;600;700;800&display=swap',
  manrope: G + 'Manrope:wght@400;500;600;700;800&display=swap',
  playfair: G + 'Playfair+Display:ital,wght@0,500;0,700;1,500&display=swap',
  jbmono: G + 'JetBrains+Mono:wght@300;400;500;700&display=swap',
  nunito: G + 'Nunito:wght@400;600;700;800;900&display=swap',
  plexmono: G + 'IBM+Plex+Mono:wght@400;500;600&display=swap',
};
// Стили целиком: своя тема под ними + шрифты. Цвета и формы — в css (body[data-skin])
export const SKINS = {
  classic: { theme: 'cover', fonts: ['inter'] },
  stage: { theme: 'night', fonts: ['manrope'] },
  vision: { theme: 'cover', fonts: ['inter'] },
  paper: { theme: 'sky', fonts: ['playfair', 'inter'] },
  mono: { theme: 'night', fonts: ['jbmono', 'inter'] },
  brut: { theme: 'sky', fonts: ['bold', 'manrope'] },
  clay: { theme: 'sky', fonts: ['nunito'] },
  retro: { theme: 'sky', fonts: ['plexmono'] },
  aurora: { theme: 'night', fonts: ['inter'] },
};
function loadFont(f) {
  if (!FONTS[f] || document.querySelector(`link[data-font="${f}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONTS[f]; l.dataset.font = f; document.head.appendChild(l);
}

// ---- цвета ----
const hex2rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (c, w, t) => c.map((v, i) => Math.round(v + (w[i] - v) * t));
const css = (c) => `rgb(${c.join(',')})`;
const WHITE = [255, 255, 255];
export const DEFAULT_COLORS = { sky: { accent: '#4a9ff0', bg: '#bad9f8' }, sun: { accent: '#ff8a3d', bg: '#ffd8b8' } };
export const SWATCHES = ['#4a9ff0', '#6c8cff', '#8b7cf6', '#3cc2c8', '#36b37e', '#ff8a3d', '#f2668b', '#f5b301'];

let api = null, mq = null;

export function effectiveTheme() {
  const dark = settings.autoDark !== false && matchMedia('(prefers-color-scheme: dark)').matches;
  return dark && settings.theme !== 'cover' ? 'night' : settings.theme;
}

export function applyAppearance() {
  const L = look(), b = document.body;
  for (const [k] of LOOK) b.dataset[k] = L[k];
  loadFont(L.font);
  const SK = SKINS[L.skin];
  SK?.fonts.forEach(loadFont);
  const theme = SK ? SK.theme : effectiveTheme();
  api.paintTheme(theme);
  // свои цвета для «Неба» и «Апельсина»
  const cc = settings.colors?.[theme];
  if (!SK && cc && (theme === 'sky' || theme === 'sun')) {
    const a = hex2rgb(cc.accent), g = hex2rgb(cc.bg);
    b.style.setProperty('--accent', css(a)); b.style.setProperty('--accent-2', css(mix(a, WHITE, 0.45))); b.style.setProperty('--accent-3', css(mix(a, WHITE, 0.75)));
    b.style.setProperty('--bg', css(mix(g, WHITE, 0.5)));
    const W = api.V.wallpaper;
    W.target.blobs = [mix(a, WHITE, 0.25), mix(a, WHITE, 0.5), mix(g, WHITE, 0.3)];
    W.target.bg = [g, mix(g, WHITE, 0.7)];
  } else if (theme !== 'cover') { ['--accent', '--accent-2', '--accent-3', '--bg'].forEach((k) => b.style.removeProperty(k)); }
  // обои и волны
  const W = api.V.wallpaper;
  W.motion = L.wp !== 'still' && settings.motion !== false;
  W.noClouds = L.wp === 'flow';
  api.V.orb.style = L.orb;
  api.V.speed = L.speed === 'calm' ? 0.55 : L.speed === 'lively' ? 1.6 : 1;
  setTimeout(() => api.V.orb.resize(), 80);
  api.V.wavebars.style = L.viz;
  applyPhoto();
  api.refreshColors();
  setTimeout(() => { api.V.wavebars.resize(); }, 60);
}

// ---- своё фото на фон ----
function applyPhoto() {
  let el = $('#photo-bg');
  const url = LS.get('photo', null);
  if (!url) { el?.remove(); document.body.classList.remove('has-photo'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'photo-bg'; document.body.insertBefore(el, document.getElementById('app')); }
  el.style.backgroundImage = `url("${url}")`;
  el.style.setProperty('--pb', (settings.photoBlur ?? 12) + 'px');
  document.body.classList.add('has-photo');
}
function resizeImage(file, max = 1100, q = 0.8) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); };
    img.src = u;
  });
}
export { resizeImage };

// ---- блок настроек ----
export function initCustom(a) {
  api = a;
  const box = $('#look-set');
  const L = look();
  box.innerHTML = LOOK.map(([k, label, opts]) => `<div class="look-row"><span class="cap">${esc(label)}</span><div class="chips wrap" data-k="${k}">${opts.map(([v, n]) => `<button class="chip ${L[k] === v ? 'on' : ''}" data-v="${v}">${esc(n)}</button>`).join('')}</div></div>`).join('');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const k = b.parentElement.dataset.k;
    settings.look = { ...look(), [k]: b.dataset.v }; saveSettings();
    b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    applyAppearance();
  });

  // фото
  const pin = $('#photo-in');
  $('#photo-pick').addEventListener('click', () => pin.click());
  pin.addEventListener('change', async () => {
    const f = pin.files[0]; pin.value = ''; if (!f) return;
    try { LS.set('photo', await resizeImage(f)); applyAppearance(); toast('Фото поставлено на фон'); syncPhotoUI(); }
    catch { toast('Не получилось открыть фото'); }
  });
  $('#photo-del').addEventListener('click', () => { LS.set('photo', null); applyAppearance(); syncPhotoUI(); toast('Фото убрано'); });
  const blur = $('#photo-blur');
  blur.value = settings.photoBlur ?? 12;
  blur.addEventListener('input', () => { settings.photoBlur = +blur.value; saveSettings(); applyPhoto(); });
  const syncPhotoUI = () => { const has = !!LS.get('photo', null); $('#photo-del').hidden = !has; $('#photo-blur-row').hidden = !has; };
  syncPhotoUI();

  // свои цвета
  const ca = $('#col-accent'), cb = $('#col-bg');
  // цвет в один тап
  const sw = document.createElement('div'); sw.className = 'swatches';
  sw.innerHTML = SWATCHES.map((c) => `<button class="sw-dot" data-c="${c}" style="background:${c}" aria-label="Цвет ${c}"></button>`).join('');
  ca.closest('.col-set').prepend(sw);
  sw.addEventListener('click', (e) => { const b = e.target.closest('.sw-dot'); if (!b) return; ca.value = b.dataset.c; setCol(); });
  const syncColors = () => {
    const t = settings.theme === 'sun' ? 'sun' : 'sky';
    const c = settings.colors?.[t] || DEFAULT_COLORS[t];
    ca.value = c.accent; cb.value = c.bg;
    $('#col-for').textContent = t === 'sun' ? '«Апельсин»' : '«Небо»';
  };
  const setCol = () => {
    const t = settings.theme === 'sun' ? 'sun' : 'sky';
    if (settings.theme !== t) { settings.theme = t; }
    settings.colors = { ...(settings.colors || {}), [t]: { accent: ca.value, bg: cb.value } }; saveSettings(); applyAppearance();
  };
  ca.addEventListener('input', setCol); cb.addEventListener('input', setCol);
  $('#col-reset').addEventListener('click', () => { const t = settings.theme === 'sun' ? 'sun' : 'sky'; const c = { ...(settings.colors || {}) }; delete c[t]; settings.colors = c; saveSettings(); syncColors(); applyAppearance(); });
  api.onThemeChange = syncColors;
  syncColors();

  // тёмная тема по телефону
  const ad = $('#set-autodark'); ad.checked = settings.autoDark !== false;
  ad.addEventListener('change', () => { settings.autoDark = ad.checked; saveSettings(); applyAppearance(); });
  mq = matchMedia('(prefers-color-scheme: dark)');
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(() => applyAppearance());

  applyAppearance();
}
