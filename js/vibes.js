// Атмосферы: живой фон под всем приложением — туман, дождь, снег, звёзды, неон, северное сияние, закат.
// Каждая атмосфера — цвета + эффект + шрифт. Её можно открыть и подправить. Фон может плыть за наклоном телефона.
export const EFFECTS = [['fog', 'Туман'], ['rain', 'Дождь'], ['snow', 'Снег'], ['stars', 'Звёзды'], ['neon', 'Неон'], ['aurora', 'Сияние'], ['sunset', 'Закат'], ['dust', 'Пыль'], ['none', 'Без эффекта']];

// g: три цвета фона сверху вниз; a: акцент; dark: светлый текст; fx: эффект; c: цвет эффекта
export const VIBES = [
  { id: 'fog', name: 'Туман', sub: 'тихо, серо, далеко', g: ['#2b3138', '#4a525c', '#8a939c'], a: '#cfd8e3', dark: true, fx: 'fog', c: '#e6ecf2', font: 'pen' },
  { id: 'rain', name: 'Дождь', sub: 'окно, капли, ночь', g: ['#0d1621', '#1b2b3d', '#2f4a63'], a: '#7fb6e6', dark: true, fx: 'rain', c: '#a9cdf0', font: 'strict' },
  { id: 'silence', name: 'Тишина', sub: 'белый шум, утро', g: ['#e9e7e3', '#dcd8d1', '#c9c3ba'], a: '#6b6258', dark: false, fx: 'dust', c: '#8a8073', font: 'pen' },
  { id: 'night', name: 'Ночь города', sub: 'фонари, пусто', g: ['#07070c', '#151324', '#2a1d3f'], a: '#b79bff', dark: true, fx: 'stars', c: '#f3e9ff', font: 'strict' },
  { id: 'snow', name: 'Снег', sub: 'холодно и светло', g: ['#cfdbe8', '#e6edf5', '#f7f9fc'], a: '#4f7aa6', dark: false, fx: 'snow', c: '#ffffff', font: 'pen' },
  { id: 'aurora', name: 'Сияние', sub: 'север, мягкий свет', g: ['#04121a', '#0b2a33', '#123b3a'], a: '#5ef2c2', dark: true, fx: 'aurora', c: '#5ef2c2', font: 'strict' },
  { id: 'sunset', name: 'Закат', sub: 'тёплый, медленный', g: ['#2a1330', '#7a2f4a', '#e07a4f'], a: '#ffb38a', dark: true, fx: 'sunset', c: '#ffd2a8', font: 'pen' },
  { id: 'energy', name: 'Энергия', sub: 'неон, бас, скорость', g: ['#05040a', '#1a0630', '#3a0a4d'], a: '#ff3df2', dark: true, fx: 'neon', c: '#ff3df2', font: 'bold' },
];
// Большая палитра «переливов»: готовые градиенты фона для своей атмосферы
export const GRADIENTS = [
  ['#2b3138', '#4a525c', '#8a939c'], ['#0d1621', '#1b2b3d', '#2f4a63'], ['#07070c', '#151324', '#2a1d3f'], ['#04121a', '#0b2a33', '#123b3a'],
  ['#2a1330', '#7a2f4a', '#e07a4f'], ['#05040a', '#1a0630', '#3a0a4d'], ['#1a1033', '#3b2a78', '#7b5cd6'], ['#0b1d2e', '#13506b', '#41b3a3'],
  ['#1f0f12', '#5e1f2c', '#c2455e'], ['#14181f', '#2e3640', '#5c6b7a'], ['#0e1a12', '#1e3b28', '#4f7a5a'], ['#20160c', '#5a3a1a', '#c98a4b'],
  ['#e9e7e3', '#dcd8d1', '#c9c3ba'], ['#cfdbe8', '#e6edf5', '#f7f9fc'], ['#fde2e4', '#fad2e1', '#e2ece9'], ['#e0f2fe', '#dbeafe', '#ede9fe'],
  ['#fef3c7', '#fde68a', '#fca5a5'], ['#dcfce7', '#bbf7d0', '#a7f3d0'], ['#f5f3ff', '#ddd6fe', '#c4b5fd'], ['#fff7ed', '#fed7aa', '#fdba74'],
];
export const ACCENTS = ['#cfd8e3', '#7fb6e6', '#b79bff', '#5ef2c2', '#ffb38a', '#ff3df2', '#ff6b8b', '#ffd166', '#8ac926', '#4d96ff', '#6b6258', '#4f7aa6', '#ffffff', '#111111'];

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };

// ───────── живой фон ─────────
export class VibeFX {
  constructor() {
    this.cv = document.createElement('canvas'); this.cv.id = 'vibe-fx'; this.cv.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(this.cv, document.getElementById('app'));
    this.ctx = this.cv.getContext('2d'); this.on = false; this.fx = 'none'; this.c = '#fff'; this.amount = 1; this.level = () => 0;
    this.tx = 0; this.ty = 0; this.px = 0; this.py = 0; this.t = 0;
    this.resize(); addEventListener('resize', () => this.resize());
    this.loop = this.loop.bind(this);
    // параллакс: прокрутка (всегда) + наклон телефона (если разрешили)
    document.addEventListener('scroll', (e) => { const y = e.target?.scrollTop || 0; this.ty = -Math.min(60, y * 0.06); }, true);
  }
  resize() { const k = Math.min(1.5, devicePixelRatio || 1) * 0.6; this.w = this.cv.width = Math.round(innerWidth * k); this.h = this.cv.height = Math.round(innerHeight * k); this.k = k; this.seed(); }
  seed() {
    const W = this.w, H = this.h, R = Math.random;
    this.drops = Array.from({ length: 140 }, () => ({ x: R() * W, y: R() * H, l: 8 + R() * 18, v: 9 + R() * 9, o: 0.15 + R() * 0.35 }));
    this.flakes = Array.from({ length: 90 }, () => ({ x: R() * W, y: R() * H, r: 0.8 + R() * 2.4, v: 0.4 + R() * 1.1, p: R() * 6 }));
    this.stars = Array.from({ length: 120 }, () => ({ x: R() * W, y: R() * H * 0.8, r: 0.4 + R() * 1.3, p: R() * 6, s: 0.5 + R() * 1.5 }));
    this.mist = Array.from({ length: 7 }, (_, i) => ({ x: R() * W, y: H * (0.25 + R() * 0.7), r: W * (0.45 + R() * 0.5), v: (R() - 0.5) * 0.25, o: 0.07 + R() * 0.08 }));
    this.dust = Array.from({ length: 60 }, () => ({ x: R() * W, y: R() * H, r: 0.6 + R() * 1.6, vx: (R() - 0.5) * 0.15, vy: -0.05 - R() * 0.15, p: R() * 6 }));
  }
  set({ fx, c, amount = 1 }) { this.fx = fx; this.c = c; this.amount = amount; const want = fx && fx !== 'none'; if (want && !this.on) { this.on = true; requestAnimationFrame(this.loop); } this.on = want; this.cv.hidden = !want; }
  async enableTilt() {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return false; } } catch { return false; }
    addEventListener('deviceorientation', (e) => { this.tx = Math.max(-1, Math.min(1, (e.gamma || 0) / 30)) * 26; this.tyT = Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 30)) * 20; });
    return true;
  }
  loop() {
    if (!this.on) return;
    if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { setTimeout(() => requestAnimationFrame(this.loop), 400); if (this.t) return; }
    const { ctx, w: W, h: H } = this; const L = Math.min(1, this.level() || 0);
    this.t += 1;
    this.px += ((this.tx || 0) - this.px) * 0.06; this.py += (((this.tyT || 0) + this.ty) - this.py) * 0.06;
    ctx.clearRect(0, 0, W, H);
    ctx.save(); ctx.translate(this.px * this.k, this.py * this.k);
    const c = this.c, A = this.amount, t = this.t;
    if (this.fx === 'fog') {
      for (const m of this.mist) { m.x += m.v; if (m.x - m.r > W) m.x = -m.r; if (m.x + m.r < 0) m.x = W + m.r; const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r); g.addColorStop(0, rgba(c, m.o * A * (1 + L * 0.6))); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(m.x - m.r, m.y - m.r, m.r * 2, m.r * 2); }
    } else if (this.fx === 'rain') {
      ctx.strokeStyle = rgba(c, 0.5 * A); ctx.lineWidth = 1;
      ctx.beginPath();
      for (const d of this.drops) { d.y += d.v * (1 + L * 0.5); d.x -= d.v * 0.12; if (d.y > H) { d.y = -d.l; d.x = Math.random() * W * 1.1; } ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.12, d.y + d.l); }
      ctx.globalAlpha = 0.8; ctx.stroke(); ctx.globalAlpha = 1;
      for (const m of this.mist.slice(0, 3)) { const g = ctx.createRadialGradient(m.x, H, 0, m.x, H, m.r); g.addColorStop(0, rgba(c, 0.06 * A)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    } else if (this.fx === 'snow') {
      ctx.fillStyle = rgba(c, 0.85 * A);
      for (const f of this.flakes) { f.y += f.v; f.x += Math.sin((t + f.p * 50) / 60) * 0.4; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
    } else if (this.fx === 'stars' || this.fx === 'dust') {
      const list = this.fx === 'stars' ? this.stars : this.dust;
      for (const s of list) {
        if (this.fx === 'dust') { s.x += s.vx; s.y += s.vy; if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; } }
        const o = (0.35 + 0.65 * Math.abs(Math.sin(t / 50 * (s.s || 0.6) + s.p))) * A * (this.fx === 'dust' ? 0.5 : 0.9) * (1 + L * 0.5);
        ctx.fillStyle = rgba(c, Math.min(1, o)); ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
    } else if (this.fx === 'aurora' || this.fx === 'neon' || this.fx === 'sunset') {
      const bands = this.fx === 'sunset' ? 3 : 4;
      for (let i = 0; i < bands; i++) {
        ctx.beginPath();
        const base = this.fx === 'sunset' ? H * (0.55 + i * 0.1) : H * (0.22 + i * 0.12);
        for (let x = 0; x <= W; x += 8) { const y = base + Math.sin(x / W * 4 + t / (this.fx === 'neon' ? 22 : 70) + i * 1.3) * H * 0.05 * (1 + L * (this.fx === 'neon' ? 1.6 : 0.5)); x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
        const g = ctx.createLinearGradient(0, base - H * 0.1, 0, base + H * 0.35);
        g.addColorStop(0, rgba(c, (this.fx === 'neon' ? 0.22 : 0.14) * A)); g.addColorStop(1, rgba(c, 0));
        ctx.fillStyle = g; ctx.fill();
      }
      if (this.fx === 'neon') { ctx.fillStyle = rgba(c, 0.05 * A * (1 + L * 3)); ctx.fillRect(0, 0, W, H); }
    }
    ctx.restore();
    requestAnimationFrame(this.loop);
  }
}
