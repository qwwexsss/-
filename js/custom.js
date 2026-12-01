// Оформление: всё настраивается — шрифт, вид волны и плеера, обложка, полоса, меню, текст,
// своё фото на фон, свои цвета, тёмная тема по телефону.
import { settings, saveSettings, LS } from './store.js';
import { $, esc, toast } from './util.js';
import { VIBES, GRADIENTS, ACCENTS, EFFECTS, VibeFX } from './vibes.js';

export const LOOK = [
  ['skin', 'Стиль', [['minimal', 'Минимал'], ['sona', 'Облака'], ['classic', 'Классика'], ['stage', 'Сцена'], ['vision', 'Стекло'], ['paper', 'Журнал'], ['mono', 'Моно'], ['brut', 'Брутализм'], ['clay', 'Пластилин'], ['retro', 'Ретро-пульт'], ['aurora', 'Аврора']]],
  ['font', 'Шрифт', [['pen', 'Перо'], ['hand', 'Рукописный'], ['strict', 'Строгий'], ['bold', 'Жирный']]],
  ['orb', '«Моя волна»', [['blob', 'Капля'], ['sphere', 'Шар'], ['lines', 'Линии'], ['particles', 'Частицы']]],
  ['layout', 'Плеер', [['full', 'Во весь экран'], ['big', 'Большая обложка'], ['side', 'Обложка + волна'], ['vinyl', 'Винил']]],
  ['shape', 'Обложка', [['rounded', 'Скруглённая'], ['square', 'Квадрат'], ['circle', 'Круг']]],
  ['viz', 'Волна у обложки', [['lines', 'Линии'], ['bars', 'Столбики'], ['ring', 'Свечение'], ['none', 'Без волны']]],
  ['seek', 'Полоса песни', [['line', 'Тонкая линия'], ['dashed', 'Пунктир'], ['wave', 'Волна'], ['thick', 'Толстая']]],
  ['tabs', 'Нижнее меню', [['labels', 'С подписями'], ['icons', 'Только иконки']]],
  ['lyr', 'Текст песни', [['peek', 'Строчка'], ['big', 'Крупно'], ['off', 'Скрыть']]],
  ['results', 'Результаты поиска', [['list', 'Список'], ['grid', 'Плитка']]],
  ['corners', 'Скругление', [['soft', 'Мягкое'], ['round', 'Круглое'], ['sharp', 'Строгое']]],
  ['glass', 'Стекло', [['glass', 'Стекло'], ['clear', 'Прозрачнее'], ['solid', 'Плотное']]],
  ['size', 'Размер интерфейса', [['m', 'Обычный'], ['s', 'Компактный'], ['l', 'Крупный']]],
  ['playbtn', 'Кнопка ▶', [['circle', 'Круг'], ['square', 'Мягкий квадрат'], ['ghost', 'Без фона']]],
  ['mini', 'Мини-плеер', [['capsule', 'Показывать'], ['hidden', 'Скрыть']]],
  ['coversize', 'Размер обложки', [['m', 'Средняя'], ['l', 'Большая'], ['s', 'Маленькая']]],
  ['orbsize', 'Размер волны', [['m', 'Средняя'], ['l', 'Большая'], ['s', 'Маленькая']]],
  ['speed', 'Анимации', [['normal', 'Обычно'], ['calm', 'Спокойно'], ['lively', 'Живо']]],
  ['fade', 'Переход между песнями', [['0', 'Сразу'], ['3', 'Плавно'], ['6', 'Очень плавно']]],
  ['wp', 'Живые обои', [['clouds', 'Облака'], ['flow', 'Переливы'], ['still', 'Без движения']]],
];
// «Минимал» по умолчанию: чистые линии в волне и у обложки
const DEF = { ...Object.fromEntries(LOOK.map(([k, , o]) => [k, o[0][0]])), orb: 'lines', viz: 'none' };
// один раз: атмосфера «Туман» по умолчанию
import { VIBES as VB0 } from './vibes.js';
if (!settings.vibeMig) { settings.vibeMig = true; settings.dzLook = true; settings.mode = 'vibe'; settings.vibe = { ...VB0[0], amount: 1, tilt: false }; settings.look = { ...(settings.look || {}), skin: 'minimal', font: VB0[0].font, layout: 'full' }; saveSettings(); }
// один раз: тёмный вид в духе Deezer и LANE
if (!settings.dzLook) {
  settings.dzLook = true; settings.mode = 'dark'; settings.pal = 'violet'; settings.ownStyle = false; settings.laneLayout = true;
  settings.look = { ...(settings.look || {}), skin: 'minimal', font: 'strict', layout: 'full' };
  saveSettings();
}
export const look = () => {
  const L = { ...DEF, ...(settings.look || {}) };
  if (L.tabs === 'capsule') L.tabs = 'labels';
  if (L.mini === 'bar') L.mini = 'capsule';
  if (!settings.legacySkins && L.skin !== 'minimal') L.skin = 'minimal';
  if (!settings.laneLayout && L.layout === 'big') L.layout = 'full';
  return L;
};
// группы в «Оформлении»
const GROUPS = [['Плеер', ['layout', 'shape', 'coversize', 'viz', 'seek', 'playbtn', 'lyr']], ['Моя волна', ['orb', 'orbsize', 'wp']], ['Интерфейс', ['font', 'tabs', 'mini', 'results', 'size', 'corners', 'glass']], ['Движение', ['speed', 'fade']]];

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
// Мягкие палитры: одна светлота у всех акцентов (OKLCH L≈0.63), контраст проверен
export const PALETTES = {"violet": {"name_ru": "Фиалка","accent": "#8B5CF6","accent2": "#BBA3FA","accent3": "#EEE8FE","bg": "#FDFCFF","surface": "#F4F1FC","ink": "#1C1726","ink2": "#625C70","line": "#E4E0EE","tint": "#E2D9FC"},"sky": {"name_ru": "Небо","accent": "#468FCA","accent2": "#91BDE3","accent3": "#E1EFFC","bg": "#FBFDFF","surface": "#F0F5FA","ink": "#151F28","ink2": "#5A6672","line": "#DEE4E9","tint": "#CAE3FA"},"apricot": {"name_ru": "Абрикос","accent": "#C57036","accent2": "#E1A988","accent3": "#FCE8DD","bg": "#FFFCFB","surface": "#FAF3EF","ink": "#281B13","ink2": "#726157","line": "#E9E1DC","tint": "#FAD8C4"},"sage": {"name_ru": "Шалфей","accent": "#5B9A69","accent2": "#9CC3A3","accent3": "#E4F1E6","bg": "#FCFDFC","surface": "#F1F6F2","ink": "#182119","ink2": "#5D685F","line": "#DFE5E0","tint": "#D0E7D4"},"lavender": {"name_ru": "Лаванда","accent": "#8E7AC7","accent2": "#BAAFE1","accent3": "#EDEAFB","bg": "#FDFCFE","surface": "#F5F3F9","ink": "#1F1C28","ink2": "#656271","line": "#E3E2E9","tint": "#E1DBF9"},"rose": {"name_ru": "Пудра","accent": "#C16C7C","accent2": "#DEA6AF","accent3": "#FBE7EA","bg": "#FEFCFC","surface": "#F9F2F3","ink": "#271A1C","ink2": "#716062","line": "#E9E0E2","tint": "#F8D5DB"},"sand": {"name_ru": "Песок","accent": "#AA8052","accent2": "#CDB296","accent3": "#F4EBE2","bg": "#FEFCFB","surface": "#F7F4F0","ink": "#231D16","ink2": "#6B635B","line": "#E6E2DE","tint": "#EDDDCC"},"mist": {"name_ru": "Туман","accent": "#6F8EA4","accent2": "#A7BAC9","accent3": "#E7EEF3","bg": "#FCFDFE","surface": "#F2F5F7","ink": "#1A1F23","ink2": "#5F666B","line": "#E0E3E6","tint": "#D6E1EA"},"night": {"name_ru": "Ночь","accent": "#B79BFF","accent2": "#8B6CF0","accent3": "#2A2340","bg": "#0E0E12","surface": "#1A1A21","ink": "#F4F4F6","ink2": "#A3A3AE","line": "#2A2A33","tint": "#221C33"}};
export const isDark = () => settings.mode === 'dark' || settings.pal === 'night' || (settings.mode !== 'light-only' && settings.autoDark !== false && matchMedia('(prefers-color-scheme: dark)').matches);
export const curPal = () => (isDark() ? 'night' : (PALETTES[settings.pal] ? settings.pal : 'sky'));
// Пресеты: стиль + палитра + вид в один тап
// Стили: фон (светлый / тёмный / стекло) — цвет выбирается отдельно
export const PRESETS = [
  ['Светлый', { mode: 'light', look: { layout: 'full', font: 'pen' } }],
  ['Тёмный', { mode: 'dark', look: { layout: 'full', font: 'strict' } }],
  ['Стекло', { mode: 'glass', look: { layout: 'full', font: 'pen' } }],
];
export const PAL_SHOWN = ['violet', 'sky', 'apricot', 'sage', 'rose', 'mist'];
const PV = { classic: ['#ffffff', '#1c1c1e', '#fa2d48'], vision: ['#7d8fa8', '#ffffff', '#ffffff'], paper: ['#f5f1ea', '#16130f', '#c8321e'], retro: ['#d6d5d0', '#141414', '#ff5a1f'], sona: ['#e8f3fe', '#0f1c3d', '#4a9ff0'] };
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
export const SWATCHES = ['#468FCA', '#C57036', '#5B9A69', '#8E7AC7', '#C16C7C', '#AA8052', '#6F8EA4', '#3E9C9A'];

let api = null, mq = null, fx = null;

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
  const MIN = L.skin === 'minimal';
  const sysDark = isDark();
  const chosen = PALETTES[settings.pal] || PALETTES.sky;
  b.dataset.mode = settings.mode === 'glass' ? 'glass' : sysDark ? 'dark' : 'light';
  const pal = sysDark && settings.pal !== 'night' ? { ...PALETTES.night, accent: css(mix(hex2rgb(chosen.accent), WHITE, 0.25)), accent2: chosen.accent, accent3: css(mix(hex2rgb(chosen.accent), [15, 23, 38], 0.75)) } : chosen;
  const theme = MIN ? (curPal() === 'night' ? 'night' : settings.mode === 'glass' ? 'sky' : 'cover') : SK ? SK.theme : effectiveTheme();
  api.paintTheme(theme);
  const PK = ['--accent', '--accent-2', '--accent-3', '--bg', '--surface', '--ink', '--ink-2', '--line', '--tint', '--on-accent'];
  PK.forEach((k) => b.style.removeProperty(k));
  if (MIN) {
    const own = settings.colors?.minimal;
    const v = { '--accent': own?.accent || pal.accent, '--accent-2': own ? css(mix(hex2rgb(own.accent), WHITE, 0.45)) : pal.accent2, '--accent-3': own ? css(mix(hex2rgb(own.accent), WHITE, 0.85)) : pal.accent3,
      '--bg': pal.bg, '--surface': pal.surface, '--ink': pal.ink, '--ink-2': pal.ink2, '--line': pal.line, '--tint': pal.tint, '--on-accent': curPal() === 'night' ? pal.bg : '#ffffff' };
    for (const k in v) b.style.setProperty(k, v[k], 'important');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', pal.bg);
    // «Стекло»: мягкие пятна в цвет выбранной палитры, а не случайные цвета обложки
    if (settings.mode === 'glass') {
      const ac = hex2rgb(v['--accent'].startsWith('#') ? v['--accent'] : (chosen.accent)), tn = hex2rgb(chosen.tint || '#CAE3FA');
      const W = api.V.wallpaper;
      W.target.blobs = sysDark ? [mix(ac, [15, 23, 38], 0.35), mix(ac, [15, 23, 38], 0.6), [40, 52, 80]] : [mix(ac, WHITE, 0.35), mix(tn, WHITE, 0.2), mix(ac, WHITE, 0.7)];
      W.target.bg = sysDark ? [[15, 23, 38], [24, 34, 56]] : [mix(tn, WHITE, 0.45), mix(tn, WHITE, 0.85)];
    }
  }
  // ── атмосфера: свой фон-градиент, стеклянные поверхности, живой эффект
  const V0 = MIN && settings.mode === 'vibe' && settings.vibe;
  b.dataset.vibe = V0 ? (V0.id || 'custom') : '';
  b.dataset.vdark = V0 && V0.dark ? '1' : '';
  if (V0) {
    b.dataset.mode = 'vibe';
    if (V0.dark) api.paintTheme('night'); else api.paintTheme('sky');
    const a = hex2rgb(V0.a), dk = V0.dark;
    const vv = {
      '--bg': V0.g[1], '--ink': dk ? '#f5f5f7' : '#1b1a1f', '--ink-2': dk ? 'rgba(245,245,247,.68)' : 'rgba(27,26,31,.64)',
      '--surface': dk ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.45)', '--line': dk ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)',
      '--accent': V0.a, '--accent-2': css(mix(a, dk ? [0, 0, 0] : WHITE, 0.3)), '--accent-3': `rgba(${a.join(',')},.22)`, '--tint': `rgba(${a.join(',')},.18)`,
      '--on-accent': (a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11) > 150 ? '#111' : '#fff',
      '--vbg': `linear-gradient(180deg, ${V0.g[0]} 0%, ${V0.g[1]} 55%, ${V0.g[2]} 100%)`,
    };
    for (const k in vv) b.style.setProperty(k, vv[k], 'important');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', V0.g[0]);
    fx?.set({ fx: V0.fx, c: V0.c || V0.a, amount: V0.amount ?? 1 });
  } else { b.style.removeProperty('--vbg'); fx?.set({ fx: 'none' }); }
  // свои цвета для «Неба» и «Апельсина»
  const cc = settings.colors?.[theme];
  if (!SK && cc && (theme === 'sky' || theme === 'sun')) {
    const a = hex2rgb(cc.accent), g = hex2rgb(cc.bg);
    b.style.setProperty('--accent', css(a)); b.style.setProperty('--accent-2', css(mix(a, WHITE, 0.45))); b.style.setProperty('--accent-3', css(mix(a, WHITE, 0.75)));
    b.style.setProperty('--bg', css(mix(g, WHITE, 0.5)));
    const W = api.V.wallpaper;
    W.target.blobs = [mix(a, WHITE, 0.25), mix(a, WHITE, 0.5), mix(g, WHITE, 0.3)];
    W.target.bg = [g, mix(g, WHITE, 0.7)];
  } else if (theme !== 'cover' && !MIN) { ['--accent', '--accent-2', '--accent-3', '--bg'].forEach((k) => b.style.removeProperty(k)); }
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
  fx = new VibeFX(); fx.level = () => api.level?.() || 0;
  if (settings.vibe?.tilt) document.addEventListener('pointerdown', function once() { fx.enableTilt(); document.removeEventListener('pointerdown', once); });
  const box = $('#look-set');
  const L = look();
  const rowOf = ([k, label, opts]) => `<div class="look-row"><span class="cap">${esc(label)}</span><div class="chips wrap" data-k="${k}">${opts.map(([v, n]) => `<button class="chip ${L[k] === v ? 'on' : ''}" data-v="${v}">${esc(n)}</button>`).join('')}</div></div>`;
  const byKey = Object.fromEntries(LOOK.map((r) => [r[0], r]));
  box.innerHTML = GROUPS.map(([g, keys]) => `<h3 class="cap">${g}</h3><div class="card look-group">${keys.map((k) => rowOf(byKey[k])).join('')}</div>`).join('')
    + `<h3 class="cap">Старые стили</h3><div class="card look-group">${settings.legacySkins ? rowOf(byKey.skin) : '<button class="btn" id="legacy-on">Показать старые стили</button>'}</div>`;
  box.addEventListener('click', (e) => { if (e.target.id === 'legacy-on') { settings.legacySkins = true; saveSettings(); location.reload(); } });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    const k = b.parentElement.dataset.k;
    settings.look = { ...look(), [k]: b.dataset.v }; if (k === 'layout') settings.laneLayout = true; saveSettings();
    b.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
    applyAppearance(); api.onLookChange?.();
  });

  // ── иконка приложения: выбор + ссылка, по которой Safari добавит Sona с этой иконкой
  const ICONS = [['mountains', 'Горы'], ['haze', 'Белая дымка'], ['fog', 'Туман'], ['night', 'Ночь'], ['moon', 'Луна'], ['lavender', 'Лаванда']];
  const qIcon = new URLSearchParams(location.search).get('icon');
  if (qIcon && ICONS.some(([k]) => k === qIcon)) { settings.appIcon = qIcon; saveSettings(); }
  const ip = $('#icons-pick'), help = $('#icon-help');
  const drawIcons = () => {
    const cur = settings.appIcon || 'mountains';
    ip.innerHTML = ICONS.map(([k, n]) => `<button class="ipick ${k === cur ? 'on' : ''}" data-icon="${k}"><img src="icons/alt/${k}.png" alt=""><span>${n}</span></button>`).join('');
  };
  ip.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-icon]'); if (!b) return;
    settings.appIcon = b.dataset.icon; saveSettings(); drawIcons();
    const link = document.querySelector('link[rel=apple-touch-icon]'); if (link) link.href = `icons/alt/${settings.appIcon}.png`;
    const url = location.origin + location.pathname.replace(/index\.html$/, '') + '?icon=' + settings.appIcon;
    help.hidden = false;
    help.innerHTML = `На iPhone иконку на экране «Домой» нельзя сменить на ходу. Чтобы поставить новую: удали Sona с экрана «Домой» (твои песни и настройки останутся только если сначала сохранишь бэкап в «Данные»), открой в Safari эту ссылку и снова нажми «Поделиться → На экран „Домой“»:<br><b class="icon-url">${esc(url)}</b> <button class="text-link" id="icon-copy">Скопировать</button>`;
    $('#icon-copy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Ссылка скопирована'); } catch { toast(url); } };
  });
  drawIcons();

  // ── атмосферы
  const vbox = $('#vibes');
  const vcard = (v, i) => `<button class="vibe ${settings.mode === 'vibe' && settings.vibe?.id === v.id ? 'on' : ''}" data-vi="${i}" style="--g0:${v.g[0]};--g1:${v.g[1]};--g2:${v.g[2]};--va:${v.a};--vc:${v.c};color:${v.dark ? '#fff' : '#1b1a1f'}"><i class="vfx vfx-${v.fx}"></i><b>${esc(v.name)}</b><small>${esc(v.sub)}</small></button>`;
  const drawVibes = () => {
    const own = settings.vibe && settings.vibe.id === 'custom' ? settings.vibe : null;
    vbox.innerHTML = VIBES.map(vcard).join('') + (own ? vcard({ ...own, name: 'Своя', sub: 'твоя атмосфера' }, -1).replace('data-vi="-1"', 'data-vi="own"').replace('class="vibe ', `class="vibe ${settings.mode === 'vibe' ? 'on' : ''} `) : '');
    $('#vibe-edit').textContent = settings.mode === 'vibe' ? 'Настроить атмосферу' : 'Создать свою атмосферу';
  };
  const applyVibe = (v) => {
    settings.vibe = { ...v, amount: settings.vibe?.amount ?? 1, tilt: !!settings.vibe?.tilt }; settings.mode = 'vibe'; settings.ownStyle = false;
    settings.look = { ...look(), skin: 'minimal', font: v.font || look().font };
    saveSettings(); applyAppearance(); drawVibes(); syncPresets();
  };
  vbox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vi]'); if (!b) return;
    if (b.dataset.vi === 'own') { settings.mode = 'vibe'; saveSettings(); applyAppearance(); drawVibes(); syncPresets(); return; }
    applyVibe(VIBES[+b.dataset.vi]);
  });
  // редактор: переливы фона, акцент, эффект, сила, шрифт, движение фона
  const openVibeEditor = () => {
    if (settings.mode !== 'vibe' || !settings.vibe) applyVibe(VIBES[0]);
    const V = settings.vibe;
    const seg = (k, opts, cur) => `<div class="own-row"><span>${k[1]}</span><div class="seg own-seg" data-k="${k[0]}">${opts.map(([v, n]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
    api.openSheet(`<div class="head"><b>Своя атмосфера</b></div><div class="own">
      <div class="own-row"><span>Фон · переливы</span><div class="grads">${GRADIENTS.map((g, i) => `<button class="grad" data-gi="${i}" style="background:linear-gradient(160deg,${g[0]},${g[1]},${g[2]})"></button>`).join('')}</div></div>
      <div class="own-row"><span>Акцент</span><div class="own-cols">${ACCENTS.map((c) => `<button class="sw-dot" data-ac="${c}" style="background:${c}"></button>`).join('')}<label class="sw-dot sw-pick"><input type="color" id="vb-col" value="${V.a}"></label></div></div>
      <div class="own-row"><span>Эффект</span><div class="chips wrap fx-chips">${EFFECTS.map(([k, n]) => `<button class="chip ${V.fx === k ? 'on' : ''}" data-fx="${k}">${n}</button>`).join('')}</div></div>
      <label class="rng"><span>Сила эффекта</span><input type="range" id="vb-amt" min="0.2" max="2" step="0.1" value="${V.amount ?? 1}"></label>
      ${seg(['dark', 'Текст'], [['1', 'Светлый'], ['0', 'Тёмный']], V.dark ? '1' : '0')}
      ${seg(['font', 'Заголовки'], [['pen', 'Перо'], ['strict', 'Строгие'], ['bold', 'Жирные']], look().font)}
      ${seg(['layout', 'Плеер'], [['full', 'Во весь экран'], ['big', 'Обложка'], ['vinyl', 'Винил']], look().layout)}
      <label class="row-set"><span>Фон двигается при наклоне<small>как обои на iPhone</small></span><span class="switch"><input type="checkbox" id="vb-tilt" ${V.tilt ? 'checked' : ''}><i></i></span></label></div>`);
    const card = document.getElementById('sheet-card');
    const upd = (patch) => { settings.vibe = { ...settings.vibe, ...patch, id: 'custom' }; settings.mode = 'vibe'; saveSettings(); applyAppearance(); drawVibes(); };
    card.addEventListener('click', (e) => {
      const g = e.target.closest('[data-gi]'); if (g) { const gr = GRADIENTS[+g.dataset.gi]; const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; }; upd({ g: gr, dark: lum(gr[1]) < 140 }); return; }
      const ac = e.target.closest('[data-ac]'); if (ac) { upd({ a: ac.dataset.ac, c: ac.dataset.ac }); return; }
      const f = e.target.closest('[data-fx]'); if (f) { card.querySelectorAll('[data-fx]').forEach((x) => x.classList.toggle('on', x === f)); upd({ fx: f.dataset.fx }); return; }
      const sb = e.target.closest('.own-seg button'); if (sb) {
        const k = sb.parentElement.dataset.k; sb.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === sb));
        if (k === 'dark') upd({ dark: sb.dataset.v === '1' }); else { settings.look = { ...look(), [k]: sb.dataset.v }; if (k === 'layout') settings.laneLayout = true; saveSettings(); applyAppearance(); }
      }
    });
    card.querySelector('#vb-col').addEventListener('input', (e) => upd({ a: e.target.value, c: e.target.value }));
    card.querySelector('#vb-amt').addEventListener('input', (e) => upd({ amount: +e.target.value }));
    card.querySelector('#vb-tilt').addEventListener('change', async (e) => {
      if (e.target.checked) { const ok = await fx.enableTilt(); if (!ok) { e.target.checked = false; toast('iPhone не разрешил датчик наклона'); return; } }
      upd({ tilt: e.target.checked });
    });
  };
  $('#vibe-edit').addEventListener('click', openVibeEditor);
  drawVibes();

  // пресеты и палитры
  const prBox = $('#presets'), palBox = $('#palettes');
  const mock = (mode) => `<span class="pv pv-${mode}"><i class="m-cv"></i><i class="m-l1"></i><i class="m-l2"></i><i class="m-btn"></i></span>`;
  prBox.innerHTML = PRESETS.map(([n, c], i) => `<button class="preset" data-i="${i}">${mock(c.mode)}${esc(n)}</button>`).join('') + `<button class="preset" data-own="1"><span class="pv pv-own"><i class="m-plus">+</i></span>Свой стиль</button>`;
  palBox.innerHTML = Object.entries(PALETTES).filter(([k]) => PAL_SHOWN.includes(k)).map(([k, P]) => `<button class="palette" data-k="${k}" style="background:${P.bg};--a:${P.accent}" aria-label="${esc(P.name_ru)}"></button>`).join('');
  const syncPresets = () => {
    const L2 = look();
    const m = settings.mode === 'vibe' ? 'vibe' : settings.mode === 'glass' ? 'glass' : isDark() ? 'dark' : 'light';
    prBox.querySelectorAll('.preset').forEach((b) => b.classList.toggle('on', b.dataset.own ? !!settings.ownStyle : !settings.ownStyle && PRESETS[b.dataset.i]?.[1].mode === m));
    prBox.style.setProperty('--pa', (PALETTES[settings.pal] || PALETTES.sky).accent);
    const cp = curPal();
    palBox.querySelectorAll('.palette').forEach((b) => b.classList.toggle('on', b.dataset.k === (settings.pal || 'sky')));
    $('#pal-cur').textContent = (PALETTES[settings.pal] || PALETTES.sky).name_ru; $('#pal-name').textContent = '';
    $('#pal-box').hidden = L2.skin !== 'minimal';
    $('#theme-box').hidden = L2.skin !== 'sona';
    box.querySelectorAll('.chips').forEach((c) => c.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', L2[c.dataset.k] === x.dataset.v)));
  };
  prBox.addEventListener('click', (e) => {
    const b = e.target.closest('.preset'); if (!b) return;
    if (b.dataset.own) { openOwnStyle(); return; }
    const [, c] = PRESETS[b.dataset.i];
    settings.mode = c.mode; settings.ownStyle = false; if (settings.pal === 'night') settings.pal = 'sky'; setTimeout(() => document.querySelectorAll('#vibes .vibe').forEach((x) => x.classList.remove('on')), 0);
    settings.look = { ...look(), ...c.look, skin: 'minimal' }; settings.laneLayout = true;
    saveSettings(); applyAppearance(); syncPresets();
  });
  // «Свой стиль»: всё главное на одной шторке, меняется сразу
  const openOwnStyle = () => {
    const L0 = look();
    const seg = (k, opts, cur) => `<div class="own-row"><span>${k[1]}</span><div class="seg own-seg" data-k="${k[0]}">${opts.map(([v, n]) => `<button data-v="${v}" class="${cur === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
    api.openSheet(`<div class="head"><b>Свой стиль</b></div><div class="own">
      ${seg(['mode', 'Фон'], [['light', 'Светлый'], ['dark', 'Тёмный'], ['glass', 'Стекло']], settings.mode || 'light')}
      <div class="own-row"><span>Цвет</span><div class="own-cols">${SWATCHES.map((c) => `<button class="sw-dot" data-c="${c}" style="background:${c}"></button>`).join('')}<label class="sw-dot sw-pick"><input type="color" id="own-col" value="${settings.colors?.minimal?.accent || (PALETTES[settings.pal] || PALETTES.sky).accent}"></label></div></div>
      ${seg(['font', 'Заголовки'], [['pen', 'Перо'], ['strict', 'Строгие'], ['bold', 'Жирные']], L0.font)}
      ${seg(['layout', 'Плеер'], [['full', 'Во весь экран'], ['big', 'Обложка'], ['vinyl', 'Винил']], L0.layout)}
      ${seg(['corners', 'Углы'], [['soft', 'Мягкие'], ['round', 'Круглые'], ['sharp', 'Строгие']], L0.corners)}
      <button class="btn wide" id="own-photo">Фото на фон</button></div>`);
    const card = document.getElementById('sheet-card');
    const setCol = (c) => { settings.colors = { ...(settings.colors || {}), minimal: { accent: c } }; };
    card.addEventListener('click', (e) => {
      const sb = e.target.closest('.own-seg button');
      if (sb) {
        const k = sb.parentElement.dataset.k, v = sb.dataset.v;
        sb.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === sb));
        if (k === 'mode') settings.mode = v; else { settings.look = { ...look(), [k]: v }; if (k === 'layout') settings.laneLayout = true; }
      }
      const dot = e.target.closest('.sw-dot[data-c]'); if (dot) setCol(dot.dataset.c);
      if (e.target.id === 'own-photo') { document.getElementById('photo-in').click(); return; }
      if (sb || dot) { settings.ownStyle = true; saveSettings(); applyAppearance(); syncPresets(); }
    });
    card.querySelector('#own-col').addEventListener('input', (e) => { setCol(e.target.value); settings.ownStyle = true; saveSettings(); applyAppearance(); syncPresets(); });
  };
  palBox.addEventListener('click', (e) => {
    const b = e.target.closest('.palette'); if (!b) return;
    settings.pal = b.dataset.k; if (settings.colors) delete settings.colors.minimal;
    saveSettings(); applyAppearance(); syncPresets(); syncColors();
  });
  api.onLookChange = syncPresets;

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
    if (look().skin === 'minimal') {
      ca.value = settings.colors?.minimal?.accent || PALETTES[curPal()].accent; cb.closest('label').hidden = true;
      $('#col-for').textContent = '«Минимала»'; return;
    }
    cb.closest('label').hidden = false;
    const t = settings.theme === 'sun' ? 'sun' : 'sky';
    const c = settings.colors?.[t] || DEFAULT_COLORS[t];
    ca.value = c.accent; cb.value = c.bg;
    $('#col-for').textContent = t === 'sun' ? '«Апельсин»' : '«Небо»';
  };
  const setCol = () => {
    if (look().skin === 'minimal') { settings.colors = { ...(settings.colors || {}), minimal: { accent: ca.value } }; saveSettings(); applyAppearance(); return; }
    const t = settings.theme === 'sun' ? 'sun' : 'sky';
    if (settings.theme !== t) { settings.theme = t; }
    settings.colors = { ...(settings.colors || {}), [t]: { accent: ca.value, bg: cb.value } }; saveSettings(); applyAppearance();
  };
  ca.addEventListener('input', setCol); cb.addEventListener('input', setCol);
  $('#col-reset').addEventListener('click', () => { if (look().skin === 'minimal') { const c = { ...(settings.colors || {}) }; delete c.minimal; settings.colors = c; saveSettings(); syncColors(); applyAppearance(); return; } const t = settings.theme === 'sun' ? 'sun' : 'sky'; const c = { ...(settings.colors || {}) }; delete c[t]; settings.colors = c; saveSettings(); syncColors(); applyAppearance(); });
  api.onThemeChange = syncColors;
  syncColors();

  // тёмная тема по телефону
  const ad = $('#set-autodark'); ad.checked = settings.autoDark !== false;
  ad.addEventListener('change', () => { settings.autoDark = ad.checked; saveSettings(); applyAppearance(); syncPresets(); });
  mq = matchMedia('(prefers-color-scheme: dark)');
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(() => applyAppearance());

  applyAppearance(); syncPresets();
}
