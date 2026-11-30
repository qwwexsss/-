import { clamp, lerp, hash } from './util.js';

// ───────────── Палитры тем / живых обоев ─────────────
export const THEMES = {
  sky: { name: 'Небо', bg: [[186, 218, 248], [238, 246, 254]], blobs: [[122, 186, 246], [172, 214, 255], [216, 235, 255]], cloud: [255, 255, 255], cloudA: 0.72, dark: false, meta: '#cfe4fa' },
  sun: { name: 'Апельсин', bg: [[255, 216, 184], [255, 244, 234]], blobs: [[255, 165, 100], [255, 202, 158], [255, 230, 204]], cloud: [255, 255, 255], cloudA: 0.66, dark: false, meta: '#ffe6d2' },
  night: { name: 'Ночь', bg: [[6, 12, 30], [16, 30, 68]], blobs: [[28, 78, 205], [66, 128, 238], [48, 96, 200]], cloud: [110, 145, 235], cloudA: 0.14, dark: true, stars: true, meta: '#0d1630' },
  cover: { name: 'Из обложки', bg: [[190, 214, 240], [240, 246, 252]], blobs: [[110, 175, 245], [165, 208, 255], [205, 226, 255]], cloud: [255, 255, 255], cloudA: 0.7, dark: false, meta: '#e6eefa' },
};
const mix = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ───────────── Живые обои ─────────────
export class Wallpaper {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.pal = JSON.parse(JSON.stringify(THEMES.sky)); this.target = JSON.parse(JSON.stringify(THEMES.sky));
    this.t = 0; this.acc = 0; this.motion = true; this.energy = 0;
    this.blobs = Array.from({ length: 6 }, (_, i) => ({ x: Math.random(), y: Math.random(), r: 0.35 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.015, vy: (Math.random() - 0.5) * 0.012, ci: i % 3, ph: Math.random() * 6 }));
    this.clouds = Array.from({ length: 10 }, () => ({
      x: Math.random() * 1.5 - 0.25, y: Math.random(), s: 0.5 + Math.random() * 1.0, v: 0.004 + Math.random() * 0.008,
      puffs: Array.from({ length: 6 }, () => ({ dx: (Math.random() - 0.5) * 0.34, dy: (Math.random() - 0.5) * 0.07, r: 0.07 + Math.random() * 0.09 })),
    }));
    this.stars = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random() * 0.6, p: Math.random() * 6, r: 0.6 + Math.random() * 0.5 }));
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    const k = 0.3;
    this.w = this.cv.width = Math.max(80, Math.round(innerWidth * k));
    this.h = this.cv.height = Math.max(120, Math.round(innerHeight * k));
  }
  setTheme(name) {
    const th = THEMES[name] || THEMES.sky;
    this.target = JSON.parse(JSON.stringify(th));
    if (name === 'cover' && this.coverPal) this.applyCover(this.coverPal);
  }
  setCoverPalette(colors, active) {
    this.coverPal = colors;
    if (active) this.applyCover(colors);
  }
  applyCover(c) {
    const white = [255, 255, 255];
    this.target.blobs = [c[0], c[1] || c[0], c[2] || c[0]].map((x) => mix(x, white, 0.12));
    this.target.bg = [mix(c[0], white, 0.62), mix(c[1] || c[0], white, 0.86)];
  }
  step(dt, energy, beat) {
    const a = 1 - Math.pow(0.0025, dt / 1000 / 1.6); // плавный переход цветов ≈1.6 с
    const p = this.pal, tg = this.target;
    for (let i = 0; i < 2; i++) p.bg[i] = p.bg[i].map((v, j) => v + (tg.bg[i][j] - v) * a);
    for (let i = 0; i < 3; i++) p.blobs[i] = p.blobs[i].map((v, j) => v + (tg.blobs[i][j] - v) * a);
    p.cloud = p.cloud.map((v, j) => v + (tg.cloud[j] - v) * a);
    p.cloudA += (tg.cloudA - p.cloudA) * a;
    p.dark = tg.dark; p.stars = tg.stars;
    this.energy += (energy - this.energy) * 0.1;
    this.beat = beat;
  }
  draw(dt) {
    const { ctx, w, h, pal } = this;
    const sp = this.motion ? dt / 1000 : 0;
    this.t += sp;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgb(pal.bg[0])); g.addColorStop(1, rgb(pal.bg[1]));
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    const boost = 1 + this.energy * 0.5 + this.beat * 0.08;
    for (const b of this.blobs) {
      b.x += b.vx * sp; b.y += b.vy * sp;
      if (b.x < -0.1 || b.x > 1.1) b.vx *= -1;
      if (b.y < -0.1 || b.y > 1.1) b.vy *= -1;
      const px = (b.x + Math.sin(this.t * 0.2 + b.ph) * 0.06) * w, py = (b.y + Math.cos(this.t * 0.17 + b.ph) * 0.05) * h;
      const r = b.r * Math.max(w, h) * boost;
      const rg = ctx.createRadialGradient(px, py, 0, px, py, r);
      rg.addColorStop(0, rgb(pal.blobs[b.ci], pal.dark ? 0.4 : 0.6));
      rg.addColorStop(1, rgb(pal.blobs[b.ci], 0));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    }

    if (pal.stars) {
      for (const s of this.stars) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(this.t * 0.8 + s.p));
        ctx.fillStyle = `rgba(220,232,255,${0.28 * tw})`;
        ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 6.3); ctx.fill();
      }
    }

    // облака
    const ca = pal.cloudA * (1 + this.beat * 0.12);
    for (const c of (this.noClouds ? [] : this.clouds)) {
      c.x += c.v * sp * (1 + this.energy);
      if (c.x > 1.35) { c.x = -0.35; c.y = Math.random(); }
      for (const p of c.puffs) {
        const px = (c.x + p.dx * c.s) * w, py = (c.y + p.dy * c.s) * h, r = p.r * c.s * Math.max(w, h) * 0.9;
        const rg = ctx.createRadialGradient(px, py, 0, px, py, r);
        rg.addColorStop(0, rgb(pal.cloud, ca * 0.55)); rg.addColorStop(1, rgb(pal.cloud, 0));
        ctx.fillStyle = rg; ctx.fillRect(px - r, py - r, r * 2, r * 2);
      }
    }
    // мягкий свет сверху
    const hl = ctx.createLinearGradient(0, 0, 0, h * 0.5);
    hl.addColorStop(0, rgb(pal.dark ? [90, 130, 230] : [255, 255, 255], pal.dark ? 0.12 : 0.35)); hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl; ctx.fillRect(0, 0, w, h * 0.5);
  }
}

// ───────────── «Моя волна» — живая органичная форма ─────────────
export class Orb {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.t = Math.random() * 10; this.rings = []; this.colors = ['#3f8cff', '#8cc4ff', '#c6e1ff'];
    this.state = 'idle'; // idle | loading | playing
    this.scale = 1;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(3.5, (devicePixelRatio || 1) * Math.min(2, this.extraScale || 1));
    this.W = Math.max(10, this.cv.offsetWidth || r.width); this.H = Math.max(10, this.cv.offsetHeight || r.height);
    this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr;
  }
  setColors(c) { this.colors = c; }
  pulse() { this.rings.push({ r: 0, a: 0.5 }); if (this.rings.length > 4) this.rings.shift(); }
  draw(dt, L, beat, playing, loading) {
    const st = this.style || 'blob';
    if (st === 'blob') return this.drawBlob(dt, L, beat, playing, loading);
    const { ctx, dpr, W, H } = this;
    this.t += dt / 1000 * (loading ? 2.4 : 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const lvl = playing ? L : { bass: 0, mid: 0, high: 0 };
    if (st === 'sphere') this.drawSphere(lvl, beat); else if (st === 'lines') this.drawLines(lvl, beat); else this.drawParticles(lvl, beat, dt);
  }
  // шар с кольцами-волнами (как в Яндекс Музыке)
  drawSphere(L, beat) {
    const { ctx, W, H, t } = this, cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * 0.24 * (1 + L.bass * 0.18 + beat * 0.08);
    for (let i = 5; i >= 1; i--) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.15 * (i % 2 ? 1 : -1) + i);
      ctx.beginPath();
      for (let k = 0; k <= 120; k++) {
        const a = (k / 120) * Math.PI * 2;
        const r = R0 * (1 + i * 0.16) * (1 + 0.04 * Math.sin(4 * a + t * (1 + i * 0.2)) + L.mid * 0.08 * Math.sin(6 * a - t * 2));
        const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.92;
        k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = this.colors[i % 3]; ctx.globalAlpha = 0.18 + (5 - i) * 0.1; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(cx - R0 * 0.3, cy - R0 * 0.4, R0 * 0.1, cx, cy, R0);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, this.colors[2]); g.addColorStop(0.75, this.colors[1]); g.addColorStop(1, this.colors[0]);
    ctx.shadowColor = this.colors[0]; ctx.shadowBlur = 30 + beat * 25;
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 6.3); ctx.fill(); ctx.shadowBlur = 0;
  }
  // плавные линии звука
  drawLines(L, beat) {
    const { ctx, W, H, t } = this;
    if (document.body.dataset.skin === 'minimal') {
      // три линии разной толщины — тише и точнее, чем пучок
      const SP = [[1.6, 1, 1], [1, 0.45, 0.7], [0.75, 0.22, 0.5]];
      SP.forEach(([lw, al, amp], i) => {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 3) {
          const u = x / W, env = Math.sin(Math.PI * u);
          const y = H / 2 + env * amp * (H * 0.11 * (1 + L.bass * 1.6 + beat * 0.5)) * Math.sin(u * 6.2 + t * (0.9 + i * 0.22) + i * 1.9);
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = this.colors[0]; ctx.globalAlpha = al; ctx.lineWidth = lw * 1.4; ctx.stroke();
      });
      ctx.globalAlpha = 1; return;
    }
    const n = 7;
    for (let i = 0; i < n; i++) {
      const y0 = H * (0.3 + 0.4 * (i / (n - 1)));
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const u = x / W, env = Math.sin(Math.PI * u);
        const y = y0 + env * (H * 0.08 * (1 + L.bass * 2 + beat * 0.6)) * Math.sin(u * 7 + t * (1 + i * 0.15) + i);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = this.colors[i % 3]; ctx.globalAlpha = 0.35 + 0.08 * (n - i); ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // облако частиц вокруг центра
  drawParticles(L, beat, dt) {
    const { ctx, W, H, t } = this, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.3;
    if (!this.pts) this.pts = Array.from({ length: 160 }, () => ({ a: Math.random() * 6.28, r: 0.4 + Math.random() * 0.7, s: 0.2 + Math.random() * 0.8, z: Math.random() }));
    for (const p of this.pts) {
      p.a += dt / 1000 * p.s * 0.35 * (1 + L.mid * 2);
      const rr = R * p.r * (1 + L.bass * 0.35 + beat * 0.15) * (1 + 0.06 * Math.sin(t * 2 + p.a * 3));
      const x = cx + Math.cos(p.a) * rr, y = cy + Math.sin(p.a) * rr * 0.9;
      ctx.fillStyle = this.colors[Math.floor(p.z * 3)]; ctx.globalAlpha = 0.35 + p.z * 0.6;
      ctx.beginPath(); ctx.arc(x, y, 1.2 + p.z * 2.4 + beat * 1.5, 0, 6.3); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  drawBlob(dt, L, beat, playing, loading) {
    const { ctx, dpr, W, H } = this;
    this.t += dt / 1000 * (loading ? 2.4 : 1);
    const t = this.t;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R0 = Math.min(W, H) * 0.3;
    const lvl = playing ? L : { bass: 0, mid: 0, high: 0 };
    const breathe = 1 + Math.sin(t * 1.3) * 0.025;

    // круги по биту
    for (const r of this.rings) {
      r.r += dt * 0.00022; r.a *= Math.pow(0.97, dt / 16);
      ctx.strokeStyle = this.colors[0]; ctx.globalAlpha = r.a;
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R0 * (1.15 + r.r * 2.2), 0, 6.3); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const layers = [
      { k: 1.28, col: this.colors[2], a: 0.55, ph: 0, sp: 0.55 },
      { k: 1.08, col: this.colors[1], a: 0.78, ph: 1.7, sp: -0.8 },
      { k: 0.9, col: this.colors[0], a: 0.95, ph: 3.1, sp: 1.0 },
    ];
    layers.forEach((L2, li) => {
      const R = R0 * L2.k * breathe * (1 + lvl.bass * 0.22 + beat * 0.09);
      const N = 90;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2;
        const w = 1
          + 0.07 * Math.sin(3 * a + t * L2.sp + L2.ph)
          + 0.05 * Math.sin(5 * a - t * L2.sp * 1.3 + L2.ph * 2)
          + 0.03 * Math.sin(2 * a + t * 0.6 + li)
          + (0.015 + lvl.mid * 0.09) * Math.sin(7 * a + t * 2 * L2.sp)
          + lvl.high * 0.06 * Math.sin(11 * a - t * 3);
        const r = R * w, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      const ang = t * 0.35 * (li % 2 ? -1 : 1);
      const gx = Math.cos(ang) * R, gy = Math.sin(ang) * R;
      const g = ctx.createLinearGradient(cx - gx, cy - gy, cx + gx, cy + gy);
      g.addColorStop(0, L2.col); g.addColorStop(1, this.colors[(li + 1) % 3]);
      ctx.fillStyle = g; ctx.globalAlpha = L2.a;
      ctx.shadowColor = L2.col; ctx.shadowBlur = (24 + beat * 22) * (li === 2 ? 1 : 0.6);
      ctx.fill();
    });
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    // блик
    const hg = ctx.createRadialGradient(cx - R0 * 0.35, cy - R0 * 0.45, 0, cx - R0 * 0.35, cy - R0 * 0.45, R0 * 0.9);
    hg.addColorStop(0, 'rgba(255,255,255,.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.02, 0, 6.3); ctx.fill();
  }
}

// ───────────── Живая волна рядом с обложкой ─────────────
export class WaveBars {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.t = 0; this.amp = 0; this.color = '#3f8cff'; this.color2 = '#8cc4ff';
    this.resize(); new ResizeObserver(() => this.resize()).observe(canvas);
  }
  resize() {
    const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(3.5, (devicePixelRatio || 1) * Math.min(2, this.extraScale || 1));
    this.W = Math.max(10, this.cv.offsetWidth || r.width); this.H = Math.max(10, this.cv.offsetHeight || r.height);
    this.cv.width = this.W * this.dpr; this.cv.height = this.H * this.dpr;
  }
  setColors(a, b) { this.color = a; this.color2 = b; }
  draw(dt, spectrum, beat, playing) {
    const { ctx, W, H, dpr } = this;
    this.t += dt / 1000;
    this.amp += ((playing ? 1 : 0.12) - this.amp) * 0.06;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const horiz = W > H * 1.5;
    if (this.style === 'bars') {
      const n = horiz ? 48 : 24;
      for (let i = 0; i < n; i++) {
        const v = spectrum[Math.floor((horiz ? i / n : 1 - (i + 1) / n) * 63)] * this.amp * (1 + beat * 0.3);
        ctx.fillStyle = i % 2 ? this.color2 : this.color; ctx.globalAlpha = 0.5 + v * 0.5;
        if (horiz) { const w = W / n, h = Math.max(2, v * H * 0.95); ctx.fillRect(i * w + 1, (H - h) / 2, w - 2, h); }
        else { const h = H / n, w = Math.max(2, v * W * 0.95); ctx.fillRect((W - w) / 2, i * h + 1, w, h - 2); }
      }
      ctx.globalAlpha = 1; return;
    }
    if (horiz) {
      const cy = H / 2, N = 64;
      [[1, 1.5, 0.05, 0.95, 1.6, this.color], [0.7, -1.1, 0.075, 0.55, 1.2, this.color2]].forEach(([k, sp, f, a, lw, col]) => {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 2) {
          const u = x / W, fi = u * (N - 1), i0 = Math.floor(fi), s2 = spectrum[i0] || 0, env = Math.pow(Math.sin(Math.PI * u), 0.7);
          const y = cy + Math.sin(x * f + this.t * sp) * (0.08 + s2 * 1.1 * (1 + beat * 0.35)) * this.amp * env * H * 0.46 * k;
          x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.stroke();
      });
      ctx.globalAlpha = 1; return;
    }
    const cx = W / 2, N = 64;
    const layers = [
      { k: 1, sp: 1.5, f: 0.05, a: 0.95, lw: 1.6, col: this.color },
      { k: 0.7, sp: -1.1, f: 0.075, a: 0.55, lw: 1.2, col: this.color2 },
      { k: 0.45, sp: 0.8, f: 0.11, a: 0.35, lw: 1, col: this.color },
    ];
    for (const L of layers) {
      ctx.beginPath();
      for (let y = 0; y <= H; y += 2) {
        const u = y / H;
        const fi = (1 - u) * (N - 1), i0 = Math.floor(fi), fr = fi - i0;
        const s = spectrum[i0] * (1 - fr) + spectrum[Math.min(N - 1, i0 + 1)] * fr;
        const env = Math.pow(Math.sin(Math.PI * u), 0.7);
        const amp = (0.06 + s * 1.15 * (1 + beat * 0.35)) * this.amp * env * (W * 0.46) * L.k;
        const idle = Math.sin(this.t * 1.2 + u * 6) * W * 0.03 * env * (1 - this.amp * 0.6);
        const x = cx + Math.sin(y * L.f + this.t * L.sp) * amp + idle;
        y ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = L.col; ctx.globalAlpha = L.a; ctx.lineWidth = L.lw; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

// ───────────── Цвета обложки ─────────────
const palCache = new Map();
export async function extractPalette(url, seed) {
  const key = url || seed;
  if (palCache.has(key)) return palCache.get(key);
  let res = null;
  if (url) {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
      const c = document.createElement('canvas'); c.width = c.height = 28;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 28, 28);
      const d = x.getImageData(0, 0, 28, 28).data;
      const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, v = mx / 255;
        if (v < 0.18 || sat < 0.12 && v > 0.9) continue;
        const key2 = `${r >> 5},${g >> 5},${b >> 5}`;
        const w = 0.25 + sat * 1.5 + v * 0.3;
        const e = buckets.get(key2) || { r: 0, g: 0, b: 0, w: 0 };
        e.r += r * w; e.g += g * w; e.b += b * w; e.w += w; buckets.set(key2, e);
      }
      const arr = [...buckets.values()].sort((a, b) => b.w - a.w).map((e) => [e.r / e.w, e.g / e.w, e.b / e.w]);
      const picked = [];
      for (const c2 of arr) {
        if (picked.every((p) => Math.hypot(p[0] - c2[0], p[1] - c2[1], p[2] - c2[2]) > 70)) picked.push(c2);
        if (picked.length === 3) break;
      }
      if (picked.length) { while (picked.length < 3) picked.push(picked[picked.length - 1]); res = picked.map((c2) => c2.map(Math.round)); }
    } catch { /* CORS / битая картинка → цвет по хэшу */ }
  }
  if (!res) {
    const h = hash(String(seed || 'x')) % 360;
    const hsl = (hh, s, l) => { const a = s * Math.min(l, 1 - l); const f = (n) => { const k = (n + hh / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0) * 255, f(8) * 255, f(4) * 255].map(Math.round); };
    res = [hsl(h, 0.75, 0.6), hsl((h + 28) % 360, 0.7, 0.7), hsl((h + 330) % 360, 0.65, 0.78)];
  }
  palCache.set(key, res);
  if (palCache.size > 60) palCache.delete(palCache.keys().next().value);
  return res;
}

export const toCss = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
export function accentFrom(c) {
  // делаем акцент достаточно тёмным для читаемости на светлом фоне
  let [r, g, b] = c, k = 0;
  const lum = () => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  while (lum() > 0.5 && k++ < 12) { r *= 0.92; g *= 0.92; b *= 0.92; }
  return [r, g, b].map(Math.round);
}
