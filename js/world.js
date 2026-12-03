// SKYFRONT — игровой мир: рельеф, вода, небо, облака, погода, аэродромы.
var SF = window.SF || (window.SF = {});

(function () {
  // ---------- шум ----------
  function makeNoise(seed) {
    var perm = new Uint8Array(512);
    var p = [];
    for (var i = 0; i < 256; i++) p[i] = i;
    var s = seed * 9301 + 49297;
    for (var i = 255; i > 0; i--) { s = (s * 9301 + 49297) % 233280; var j = Math.floor(s / 233280 * (i + 1)); var t = p[i]; p[i] = p[j]; p[j] = t; }
    for (var i = 0; i < 512; i++) perm[i] = p[i & 255];
    function grad(h, x, y) { var u = (h & 1) ? x : -x, v = (h & 2) ? y : -y; return (h & 4) ? u + v * 0.5 : u * 0.5 + v; }
    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function n2(x, y) {
      var X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
      var u = fade(x), v = fade(y);
      var a = perm[X] + Y, b = perm[X + 1] + Y;
      var r = (1 - v) * ((1 - u) * grad(perm[a], x, y) + u * grad(perm[b], x - 1, y)) + v * ((1 - u) * grad(perm[a + 1], x, y - 1) + u * grad(perm[b + 1], x - 1, y - 1));
      return r * 0.9; // ~[-1,1]
    }
    function fbm(x, y, oct) { var a = 1, f = 1, t = 0, n = 0; for (var i = 0; i < (oct || 5); i++) { t += a * n2(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return t / n; }
    function ridge(x, y, oct) { var a = 1, f = 1, t = 0, n = 0; for (var i = 0; i < (oct || 4); i++) { t += a * (1 - Math.abs(n2(x * f, y * f))); n += a; a *= 0.5; f *= 2.1; } return t / n; }
    return { n2: n2, fbm: fbm, ridge: ridge };
  }
  SF.makeNoise = makeNoise;

  // ---------- карты ----------
  // bases: аэродромы {id,x,z,hdg(рад),side,len}; sites: районы {x,z,r,h}
  SF.MAPS = {
    ocean: { name: 'Океаническая база', desc: 'Тропические острова, авианосцы и аэродромы среди океана.', seed: 7, kind: 'islands', pal: 'tropic', size: 90000,
      bases: [{ id: 'blue', x: -26000, z: 22000, hdg: 0.3, side: 'blue', len: 3000 }, { id: 'red', x: 26000, z: -24000, hdg: 2.4, side: 'red', len: 3000 }],
      sites: { A: { x: 18000, z: -12000 }, B: { x: 8000, z: -26000 }, C: { x: 30000, z: 2000 }, D: { x: -8000, z: 6000 }, port: { x: 22000, z: -30000 } } },
    desert: { name: 'Пустынный регион', desc: 'Пустыни, горные хребты, военные базы и промышленность.', seed: 21, kind: 'continent', pal: 'desert', size: 90000,
      bases: [{ id: 'blue', x: -30000, z: 26000, hdg: 0.9, side: 'blue', len: 3200 }, { id: 'red', x: 28000, z: -26000, hdg: 0.2, side: 'red', len: 3200 }],
      sites: { A: { x: 16000, z: -14000 }, B: { x: 26000, z: 4000 }, C: { x: 2000, z: -28000 }, D: { x: -6000, z: 2000 }, city: { x: 10000, z: -2000 } } },
    med: { name: 'Средиземноморье', desc: 'Побережья, острова, порты и морские базы.', seed: 33, kind: 'coast', pal: 'med', size: 90000,
      bases: [{ id: 'blue', x: -28000, z: 20000, hdg: 1.2, side: 'blue', len: 2800 }, { id: 'red', x: 24000, z: -28000, hdg: 0.6, side: 'red', len: 2800 }],
      sites: { A: { x: 14000, z: -18000 }, B: { x: 30000, z: -6000 }, C: { x: 6000, z: -30000 }, port: { x: 9000, z: -9000 }, city: { x: 20000, z: -12000 } } },
    north: { name: 'Северный регион', desc: 'Холодные горы, фьорды, облачность и удалённые аэродромы.', seed: 45, kind: 'fjord', pal: 'arctic', size: 90000,
      bases: [{ id: 'blue', x: -28000, z: 24000, hdg: 0.1, side: 'blue', len: 3000 }, { id: 'red', x: 26000, z: -26000, hdg: 1.7, side: 'red', len: 3000 }],
      sites: { A: { x: 12000, z: -16000 }, B: { x: 24000, z: 0 }, C: { x: -2000, z: -24000 }, D: { x: -4000, z: 0 } } },
    pacific: { name: 'Тихий океан', desc: 'Огромная морская территория, атоллы и авианосные группы.', seed: 58, kind: 'atolls', pal: 'tropic', size: 100000,
      bases: [{ id: 'blue', x: -32000, z: 30000, hdg: 0.6, side: 'blue', len: 2600 }, { id: 'red', x: 32000, z: -30000, hdg: 2.0, side: 'red', len: 2600 }],
      sites: { A: { x: 20000, z: -18000 }, B: { x: 34000, z: -6000 }, C: { x: 6000, z: -34000 }, D: { x: 0, z: 0 } } }
  };

  var PAL = {
    tropic: { deep: 0x0b4f8f, mid: 0x1f86c8, shallow: 0x58d0e3, foam: 0xeaf7f5, sand: 0xeadcaa, grass: [0x5caf48, 0x4f9e3e, 0x67b84f], hill: 0x3f8a3a, rock: 0x8a8a6e, high: 0xa6a690, snow: 0xb9bdb0, tree: 0x2f6b2c, water: 0x1e95dc },
    desert: { deep: 0x0d4a80, mid: 0x1d7ab5, shallow: 0x5ec3d0, foam: 0xf1eedd, sand: 0xe2c78f, grass: [0xd8b77c, 0xcfa86b, 0xe0c28d], hill: 0xc0905a, rock: 0xa86d45, high: 0x8f5e3e, snow: 0xd9cdb8, tree: 0x6e7a3a, water: 0x2389c8 },
    med: { deep: 0x0a4a86, mid: 0x1a7fc0, shallow: 0x4fc6d8, foam: 0xf4f7f2, sand: 0xe9dcb2, grass: [0x9daa5a, 0x8c9c4c, 0xaab266], hill: 0x7c8a48, rock: 0xb3a68e, high: 0xcfc6b2, snow: 0xeae6dc, tree: 0x55703a, water: 0x1f8ad0 },
    arctic: { deep: 0x153a5c, mid: 0x26557c, shallow: 0x5e8ea8, foam: 0xe6eef2, sand: 0x9aa39a, grass: [0x7c8c78, 0x6f8070, 0x889884], hill: 0x6a7a6a, rock: 0x6e767c, high: 0xe9eef1, snow: 0xf4f7f9, tree: 0x2d4a3a, water: 0x2f5f86 }
  };
  SF.PAL = PAL;

  SF.TIMES = {
    day: { name: 'День', sunEl: 55, sunAz: 40, top: 0x2f7fd6, hor: 0xbfe2f6, fog: 0xbfdff2, light: 1.25, amb: 0.75, sunCol: 0xfff4e0, hemiG: 0x6b8a5a },
    sunset: { name: 'Закат', sunEl: 7, sunAz: 250, top: 0x2f4a8a, hor: 0xf3a060, fog: 0xe6a67a, light: 1.0, amb: 0.5, sunCol: 0xffad66, hemiG: 0x6a4a3a },
    night: { name: 'Ночь', sunEl: 35, sunAz: 120, top: 0x030714, hor: 0x142240, fog: 0x0e1830, light: 0.28, amb: 0.22, sunCol: 0x9fb6ff, hemiG: 0x10161f, moon: 1 },
    dawn: { name: 'Рассвет', sunEl: 9, sunAz: 80, top: 0x3d5e9e, hor: 0xf2c3a0, fog: 0xe8c2a6, light: 0.95, amb: 0.55, sunCol: 0xffc9a0, hemiG: 0x5a5060 }
  };
  SF.WEATHER = {
    clear: { name: 'Ясно', clouds: 0.5, fogK: 1, vis: 1, rain: 0, wind: 4, turb: 0 },
    cloudy: { name: 'Облачность', clouds: 1.6, fogK: 0.65, vis: 0.85, rain: 0, wind: 8, turb: 0.2, gray: 0.3 },
    rain: { name: 'Дождь', clouds: 2.0, fogK: 0.4, vis: 0.6, rain: 1, wind: 10, turb: 0.35, gray: 0.5 },
    storm: { name: 'Гроза', clouds: 2.4, fogK: 0.3, vis: 0.45, rain: 2, wind: 16, turb: 0.8, gray: 0.7, lightning: 1 },
    fog: { name: 'Туман', clouds: 0.8, fogK: 0.12, vis: 0.3, rain: 0, wind: 2, turb: 0, gray: 0.25 },
    wind: { name: 'Сильный ветер', clouds: 1.0, fogK: 0.8, vis: 0.9, rain: 0, wind: 28, turb: 0.6 }
  };

  // ---------- рельеф ----------
  function World(mapId, opts) {
    this.map = SF.MAPS[mapId];
    this.mapId = mapId;
    this.opts = opts || {};
    this.noise = makeNoise(this.map.seed);
    this.mods = [];
    var self = this;
    this.map.bases.forEach(function (b) {
      var len = b.len || 3000;
      self.mods.push({ t: 'rect', x: b.x, z: b.z, hdg: b.hdg, hw: 700, hl: len / 2 + 700, h: 18, blend: 1500 });
    });
    Object.keys(this.map.sites).forEach(function (k) {
      var s = self.map.sites[k];
      if (k === 'port') self.mods.push({ t: 'port', x: s.x, z: s.z, r: 1600, h: 6, blend: 1400 });
      else self.mods.push({ t: 'disc', x: s.x, z: s.z, r: 1400, h: null, blend: 1600, minH: 25 });
    });
  }
  SF.World = World;

  World.prototype.baseHeight = function (x, z) {
    var n = this.noise, m = this.map, k = m.kind, h;
    var size = m.size / 2;
    var edge = Math.max(Math.abs(x), Math.abs(z)) / size; // 0 центр .. 1 край
    if (k === 'islands') {
      var c = n.fbm(x / 16000 + 3, z / 16000 - 2, 5);
      var r = n.ridge(x / 7000, z / 7000, 4);
      h = (c - 0.02) * 900 + Math.max(0, c + 0.05) * r * 1200 - 120;
    } else if (k === 'atolls') {
      var c2 = n.fbm(x / 9000 + 9, z / 9000 + 1, 4);
      h = (c2 - 0.3) * 1400 - 60;
      h += Math.max(0, c2 - 0.35) * n.ridge(x / 3000, z / 3000, 3) * 900;
    } else if (k === 'continent') {
      var c3 = n.fbm(x / 22000, z / 22000, 4);
      var rg = n.ridge(x / 9000 + 5, z / 9000, 5);
      h = 120 + c3 * 300 + Math.pow(rg, 3) * 1700 * (0.4 + Math.max(0, c3 + 0.3));
      // солёные озёра / море на северо-востоке
      var sea = (x - z) / (m.size) - 0.55;
      if (sea > 0) h -= sea * 4000;
    } else if (k === 'coast') {
      var coast = x * 0.6 + z * 0.8 + n.fbm(x / 9000, z / 9000, 4) * 9000 + 4000;
      var c4 = n.fbm(x / 14000 + 1, z / 14000, 4);
      h = -coast * 0.06 + c4 * 400 + n.ridge(x / 6000, z / 6000, 4) * 500 * Math.max(0, -coast / 20000 + 0.2);
      var isl = n.fbm(x / 5000 + 20, z / 5000, 3);
      if (isl > 0.35) h = Math.max(h, (isl - 0.35) * 2500 - 40);
    } else { // fjord
      var c5 = n.fbm(x / 18000, z / 18000, 4);
      var rg2 = n.ridge(x / 7000, z / 7000 + 3, 5);
      h = 80 + c5 * 500 + Math.pow(rg2, 2.4) * 1900;
      var fj = Math.abs(n.fbm(x / 26000 + 4, z / 9000, 3));
      if (fj < 0.08) h -= (0.08 - fj) / 0.08 * (h + 220);
    }
    // край карты уходит в море
    if (edge > 0.82) h -= (edge - 0.82) / 0.18 * 1500;
    return h;
  };

  World.prototype.height = function (x, z) {
    var h = this.baseHeight(x, z);
    for (var i = 0; i < this.mods.length; i++) {
      var md = this.mods[i];
      var dx = x - md.x, dz = z - md.z, d, w;
      if (md.t === 'rect') {
        var c = Math.cos(md.hdg), s = Math.sin(md.hdg);
        var lx = dx * c - dz * s, lz = dx * s + dz * c;
        var ex = Math.max(0, Math.abs(lx) - md.hw), ez = Math.max(0, Math.abs(lz) - md.hl);
        d = Math.sqrt(ex * ex + ez * ez);
        if (d < md.blend) { w = 1 - d / md.blend; w = w * w * (3 - 2 * w); h = h * (1 - w) + md.h * w; }
      } else if (md.t === 'disc' || md.t === 'port') {
        d = Math.sqrt(dx * dx + dz * dz) - md.r;
        if (md.flatH == null) md.flatH = md.h != null ? md.h : Math.max(md.minH || 20, Math.min(400, this.baseHeight(md.x, md.z)));
        if (md.t === 'port') {
          // половина — гавань
          var side = dx * 0.7 + dz * 0.7;
          if (side > 200 && d < md.blend) { var ww = Math.min(1, (side - 200) / 600) * (1 - Math.max(0, d) / md.blend); h = h * (1 - ww) + (-30) * ww; }
          else if (d < md.blend) { w = d <= 0 ? 1 : 1 - d / md.blend; w = w * w * (3 - 2 * w); h = h * (1 - w) + md.flatH * w; }
        } else if (d < md.blend) { w = d <= 0 ? 1 : 1 - d / md.blend; w = w * w * (3 - 2 * w); h = h * (1 - w) + md.flatH * w; }
      }
    }
    return h;
  };
  // высота, совпадающая с отрисованной треугольной сеткой
  World.prototype.meshHeight = function (x, z) {
    var g = this.hgrid; if (!g) return this.height(x, z);
    var fx = (x + g.size / 2) / g.step, fz = (z + g.size / 2) / g.step;
    if (fx < 0 || fz < 0 || fx >= g.N || fz >= g.N) return -600;
    var i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, N1 = g.N + 1, H = g.H;
    var h00 = H[j * N1 + i], h10 = H[j * N1 + i + 1], h01 = H[(j + 1) * N1 + i], h11 = H[(j + 1) * N1 + i + 1];
    if (((i + j) & 1) === 0) {
      if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
      return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
    }
    if (v >= u) return h00 + (h11 - h01) * u + (h01 - h00) * v;
    return h00 + (h10 - h00) * u + (h11 - h10) * v;
  };
  // высота поверхности (вода = 0)
  World.prototype.ground = function (x, z) { return Math.max(0, this.meshHeight(x, z)); };

  function aniso() { return SF.renderer ? Math.min(8, SF.renderer.capabilities.getMaxAnisotropy()) : 4; }
  var DETAIL = {};
  SF.groundDetailTex = function (palId, quality) {
    var key = palId + quality; if (DETAIL[key]) return DETAIL[key];
    var S = quality === 'low' ? 512 : 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
    var c = cv.getContext('2d'), seed = 1234, r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var desert = palId === 'desert', snow = palId === 'arctic';
    c.fillStyle = 'rgb(200,200,200)'; c.fillRect(0, 0, S, S);
    // лоскуты полей / пятна грунта (с переносом через край — текстура бесшовная)
    var tint = function (k) {
      var v = Math.round(desert || snow ? 188 + r() * 28 : 160 + r() * 70);
      if (desert) return 'rgb(' + (v + 6) + ',' + (v + 4) + ',' + (v - 4) + ')';
      if (snow) return 'rgb(' + v + ',' + v + ',' + (v + 6) + ')';
      var t = r(); return t < 0.33 ? 'rgb(' + (v - 10) + ',' + (v + 8) + ',' + (v - 20) + ')' : t < 0.66 ? 'rgb(' + (v + 12) + ',' + (v + 6) + ',' + (v - 22) + ')' : 'rgb(' + v + ',' + v + ',' + (v - 8) + ')';
    };
    var draw = function (fn) { for (var ox = -S; ox <= S; ox += S) for (var oy = -S; oy <= S; oy += S) { c.save(); c.translate(ox, oy); fn(); c.restore(); } };
    var nF = desert || snow ? 40 : 110;
    for (var i = 0; i < nF; i++) {
      var x = r() * S, y = r() * S, w = S * (0.04 + r() * 0.12), h = S * (0.03 + r() * 0.1), a = (r() - 0.5) * 0.5, col = tint();
      draw(function () { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; if (desert || snow) { c.beginPath(); c.ellipse(0, 0, w, h * 0.6, 0, 0, 7); c.fill(); } else c.fillRect(-w / 2, -h / 2, w, h); if (!desert && !snow) { c.strokeStyle = 'rgba(70,80,50,0.35)'; c.lineWidth = 1.5; c.strokeRect(-w / 2, -h / 2, w, h); if (r() < 0.5) { c.strokeStyle = 'rgba(0,0,0,0.06)'; c.lineWidth = 1; for (var k = -w / 2; k < w / 2; k += 4) { c.beginPath(); c.moveTo(k, -h / 2); c.lineTo(k, h / 2); c.stroke(); } } } c.restore(); });
    }
    // кусты, камни, тени
    for (var j = 0; j < S * 2.5; j++) {
      var bx = r() * S, by = r() * S, br = 0.8 + r() * (desert ? 1.5 : 2.8), dk = r() < 0.75;
      c.fillStyle = dk ? 'rgba(30,45,20,' + (0.25 + r() * 0.3) + ')' : 'rgba(255,255,240,0.18)';
      if (desert) c.fillStyle = dk ? 'rgba(90,60,30,' + (0.15 + r() * 0.25) + ')' : 'rgba(255,250,230,0.2)';
      if (snow) c.fillStyle = dk ? 'rgba(60,70,80,' + (0.12 + r() * 0.2) + ')' : 'rgba(255,255,255,0.25)';
      c.beginPath(); c.arc(bx, by, br, 0, 7); c.fill();
    }
    // мелкий шум (зерно) — видно на малой высоте
    var img = c.getImageData(0, 0, S, S), d = img.data;
    for (var p = 0; p < d.length; p += 4) { var n = (r() - 0.5) * 26; d[p] += n; d[p + 1] += n; d[p + 2] += n; }
    c.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso();
    DETAIL[key] = t; return t;
  };
  SF.waterDetailTex = function (quality) {
    if (DETAIL.water) return DETAIL.water;
    var S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
    var c = cv.getContext('2d'), seed = 99, r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    c.fillStyle = 'rgb(205,210,215)'; c.fillRect(0, 0, S, S);
    for (var i = 0; i < 900; i++) {
      var x = r() * S, y = r() * S, w = 2 + r() * 9, lt = r() < 0.35;
      c.strokeStyle = lt ? 'rgba(255,255,255,0.55)' : 'rgba(60,80,100,0.22)'; c.lineWidth = 0.8 + r();
      for (var ox = -S; ox <= S; ox += S) for (var oy = -S; oy <= S; oy += S) { c.beginPath(); c.moveTo(x + ox - w, y + oy); c.quadraticCurveTo(x + ox, y + oy - 1.5, x + ox + w, y + oy); c.stroke(); }
    }
    var t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso();
    DETAIL.water = t; return t;
  };

  World.prototype.build = function (scene, quality) {
    this.scene = scene;
    var m = this.map, pal = PAL[m.pal], self = this;
    this.pal = pal;
    var N = quality === 'low' ? 140 : quality === 'high' ? 230 : 190;
    var size = m.size;
    var step = size / N;
    // сетка высот
    var H = new Float32Array((N + 1) * (N + 1));
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
      var x = -size / 2 + i * step, z = -size / 2 + j * step;
      H[j * (N + 1) + i] = this.height(x, z);
    }
    this.hgrid = { H: H, N: N, step: step, size: size };
    // гладкая индексированная сетка: цвета и нормали плавно смешиваются между вершинами
    var N1 = N + 1, pos = new Float32Array(N1 * N1 * 3), col = new Float32Array(N1 * N1 * 3);
    var c = new THREE.Color();
    var gcols = pal.grass.map(function (g) { return new THREE.Color(g); });
    var cDeep = new THREE.Color(pal.deep), cRock = new THREE.Color(pal.rock), cHigh = new THREE.Color(pal.high);
    function colorFor(hh, slope, rnd, out) {
      if (hh < -60) out.set(pal.deep);
      else if (hh < -12) out.set(pal.mid).lerp(cDeep, Math.min(1, (-hh - 12) / 48));
      else if (hh < -1.5) out.set(pal.shallow);
      else if (hh < 2) out.set(pal.foam);
      else if (hh < 14) out.set(pal.sand);
      else if (slope > 0.55 && hh > 40) out.set(pal.rock);
      else if (hh < 260) { var gi = rnd * 2.999, g0 = Math.floor(gi); out.copy(gcols[g0]).lerp(gcols[Math.min(2, g0 + 1)], gi - g0); }
      else if (hh < 600) out.set(pal.hill).lerp(cRock, slope);
      else if (hh < 1100) out.set(pal.rock).lerp(cHigh, (hh - 600) / 500);
      else out.set(pal.snow);
      return out;
    }
    function Hh(i, j) { i = Math.max(0, Math.min(N, i)); j = Math.max(0, Math.min(N, j)); return H[j * N1 + i]; }
    for (var j = 0; j <= N; j++) for (var i = 0; i <= N; i++) {
      var k = j * N1 + i, h = H[k];
      var slope = Math.min(1, Math.max(Math.abs(Hh(i + 1, j) - Hh(i - 1, j)), Math.abs(Hh(i, j + 1) - Hh(i, j - 1))) / (2 * step) * 1.4);
      // плавный шум для пятен разных оттенков травы
      var x = -size / 2 + i * step, z = -size / 2 + j * step;
      var rnd = 0.5 + 0.5 * Math.sin(x * 0.0011 + Math.sin(z * 0.0007) * 2.3) * Math.cos(z * 0.0013 - x * 0.0004);
      colorFor(h, slope, rnd, c);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    }
    var idx = new Uint32Array(N * N * 6), q = 0;
    for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
      var a = j * N1 + i, b = a + 1, d = a + N1, e = d + 1;
      if (((i + j) & 1) === 0) { idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e; }
      else { idx[q++] = a; idx[q++] = d; idx[q++] = e; idx[q++] = a; idx[q++] = e; idx[q++] = b; }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    // мелкая детализация земли (поля, межи, кусты, шум) — даёт ощущение скорости у земли
    var TILE = 1400, uv = new Float32Array(N1 * N1 * 2);
    for (var u = 0; u < N1 * N1; u++) { uv[u * 2] = pos[u * 3] / TILE; uv[u * 2 + 1] = pos[u * 3 + 2] / TILE; var lu = (col[u * 3] + col[u * 3 + 1] + col[u * 3 + 2]) / 3; for (var cc = 0; cc < 3; cc++) col[u * 3 + cc] = (col[u * 3 + cc] * 0.8 + lu * 0.2) * 1.22; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: SF.groundDetailTex(m.pal, quality) });
    // вторая, мелкая шкала той же текстуры (~80 м): вблизи земля чёткая, нет «мыла» и повторов
    mat.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
        'vec4 tA = texture2D(map, vMapUv); vec4 tB = texture2D(map, vMapUv * 17.37 + vec2(0.31, 0.17)); vec4 tC = texture2D(map, vMapUv * 0.173);' +
        ' diffuseColor.rgb *= tA.rgb * (0.35 + 0.85 * tB.rgb) * (0.6 + 0.55 * tC.rgb);');
    };
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = quality !== 'low';
    scene.add(this.terrain);

    // вода
    var wtex = SF.waterDetailTex(quality), wrep = size * 1.02 / 260; wtex.repeat.set(wrep, wrep);
    var wmat = new THREE.MeshPhongMaterial({ color: new THREE.Color(pal.water).multiplyScalar(1.25), map: wtex, transparent: true, opacity: 0.8, shininess: 70, specular: 0x6688aa, depthWrite: false });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.02, size * 1.02, 1, 1), wmat);
    this.water.rotation.x = -Math.PI / 2; this.water.position.y = 0.5; this.water.renderOrder = 1;
    scene.add(this.water);
    var farMat = new THREE.MeshLambertMaterial({ color: pal.mid });
    this.farWater = new THREE.Mesh(new THREE.RingGeometry(size * 0.5, size * 5, 4, 1), farMat);
    this.farWater.rotation.x = -Math.PI / 2; this.farWater.rotation.z = Math.PI / 4; this.farWater.position.y = -2;
    scene.add(this.farWater);

    this.buildTrees(scene, quality);
    this.buildBases(scene);
    return this;
  };

  World.prototype.buildTrees = function (scene, quality) {
    var cnt = quality === 'low' ? 1500 : quality === 'high' ? 6000 : SF.isMobile ? 2500 : 3500;
    var pal = this.pal;
    // ель: три яруса хвои и ствол; лиственное: крона из нескольких «шаров» и ствол. Цвета вершин + оттенок на экземпляр
    var tc = new THREE.Color(pal.tree), dk = tc.clone().multiplyScalar(0.7), lt = tc.clone().lerp(new THREE.Color(0x8fbf5a), 0.2), trunk = 0x4a3a2a;
    var Mg = SF.MergeGeo, low = SF.isMobile || quality === 'low';
    var mc = new Mg();
    mc.cyl(trunk, 0.09, 0.13, 0.7, 5, 0, 0.35, 0);
    mc.add(new THREE.ConeGeometry(1, 1.25, 8), dk.getHex(), 0, 1.05, 0);
    mc.add(new THREE.ConeGeometry(0.78, 1.05, 8), tc.getHex(), 0, 1.65, 0, 0, 0.4, 0);
    mc.add(new THREE.ConeGeometry(0.52, 0.9, 8), lt.getHex(), 0, 2.2, 0, 0, 0.8, 0);
    var geo = mc.mesh().geometry;
    var mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var im = new THREE.InstancedMesh(geo, mat, cnt);
    var rc = tc.clone().lerp(new THREE.Color(0x9ccf5a), 0.35), mr = new Mg();
    mr.cyl(trunk, 0.1, 0.15, 1.1, 5, 0, 0.55, 0);
    var ico = function () { return new THREE.IcosahedronGeometry(1, low ? 0 : 1); };
    mr.add(ico(), rc.clone().multiplyScalar(0.82).getHex(), 0, 1.45, 0, 0, 0, 0, 0.85, 0.75, 0.85);
    mr.add(ico(), rc.getHex(), 0.35, 1.75, 0.15, 0, 0, 0, 0.6, 0.55, 0.6);
    mr.add(ico(), rc.clone().lerp(new THREE.Color(0xc8e07a), 0.25).getHex(), -0.3, 1.85, -0.2, 0, 0, 0, 0.55, 0.5, 0.55);
    var rgeo = mr.mesh().geometry;
    var rmat = new THREE.MeshLambertMaterial({ vertexColors: true });
    var rim = new THREE.InstancedMesh(rgeo, rmat, cnt), rn = 0;
    var vcol = new THREE.Color();
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3();
    var n = 0, tries = 0, size = this.map.size * 0.9;
    var rnd = mulberry(this.map.seed * 77);
    while (n < cnt && tries < cnt * 12) {
      tries++;
      var cx = (rnd() - 0.5) * size, cz = (rnd() - 0.5) * size;
      var clump = 4 + Math.floor(rnd() * 10);
      for (var k = 0; k < clump && n < cnt; k++) {
        var x = cx + (rnd() - 0.5) * 900, z = cz + (rnd() - 0.5) * 900;
        var h = this.meshHeight(x, z);
        var lo = this.map.pal === 'desert' ? 160 : 18;
        if (h < lo || h > (this.map.pal === 'arctic' ? 500 : 700)) continue;
        if (this.nearBase(x, z, 900)) continue;
        var sc = 6 + rnd() * 7;
        s.set(sc, sc * (0.9 + rnd() * 0.6), sc);
        pp.set(x, h - 1, z);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6);
        m4.compose(pp, q, s);
        var vb = 0.85 + rnd() * 0.3; vcol.setRGB(vb * (0.95 + rnd() * 0.1), vb, vb * (0.9 + rnd() * 0.15));
        if (this.map.pal !== 'arctic' && rnd() < 0.5) { s.set(sc * 1.1, sc * (0.9 + rnd() * 0.4), sc * 1.1); m4.compose(pp, q, s); rim.setColorAt(rn, vcol); rim.setMatrixAt(rn++, m4); n++; }
        else { im.setColorAt(n - rn, vcol); im.setMatrixAt(n++ - rn, m4); }
      }
    }
    im.count = n - rn; rim.count = rn; scene.add(rim); this.rtrees = rim;
    im.castShadow = false;
    scene.add(im);
    this.trees = im;
  };
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  SF.rng = mulberry;

  World.prototype.nearBase = function (x, z, extra) {
    var bs = this.map.bases;
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i], dx = x - b.x, dz = z - b.z;
      if (dx * dx + dz * dz < Math.pow((b.len || 3000) / 2 + (extra || 0), 2)) return true;
    }
    return false;
  };

  // ---------- аэродромы ----------
  World.prototype.buildBases = function (scene) {
    var self = this;
    var asph = new THREE.MeshLambertMaterial({ color: 0x4a4d52 });
    var conc = new THREE.MeshLambertMaterial({ color: 0x8e9094 });
    var white = new THREE.MeshBasicMaterial({ color: 0xe8e8e8 });
    var yel = new THREE.MeshBasicMaterial({ color: 0xd8b545 });
    var hang = new THREE.MeshLambertMaterial({ color: 0x8b9298, flatShading: true });
    var hangR = new THREE.MeshLambertMaterial({ color: 0x9a8f7a, flatShading: true });
    var tw = new THREE.MeshLambertMaterial({ color: 0xd9d4c7, flatShading: true });
    this.runways = [];
    this.map.bases.forEach(function (b) {
      var g = new THREE.Group();
      var len = b.len || 3000, w = 60;
      var rw = new THREE.Mesh(new THREE.BoxGeometry(w, 1, len), asph); rw.position.y = 18.4; rw.receiveShadow = true; g.add(rw);
      for (var i = -len / 2 + 80; i < len / 2 - 80; i += 70) {
        var st = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 30), white); st.position.set(0, 19, i); g.add(st);
      }
      [-1, 1].forEach(function (s) {
        for (var k = 0; k < 6; k++) { var th = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 40), white); th.position.set(-20 + k * 8, 19, s * (len / 2 - 40)); g.add(th); }
        var e = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 2), yel); e.position.set(0, 19, s * (len / 2 - 2)); g.add(e);
      });
      var tx = new THREE.Mesh(new THREE.BoxGeometry(25, 0.8, len * 0.9), asph); tx.position.set(180, 18.4, 0); g.add(tx);
      for (var c = -2; c <= 2; c++) { var cn = new THREE.Mesh(new THREE.BoxGeometry(160, 0.8, 22), asph); cn.position.set(95, 18.4, c * len * 0.2); g.add(cn); }
      var apron = new THREE.Mesh(new THREE.BoxGeometry(260, 0.9, 900), conc); apron.position.set(330, 18.4, 0); apron.receiveShadow = true; g.add(apron);
      for (var hh = -3; hh <= 3; hh++) {
        var hg = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 60, 8, 1, false, 0, Math.PI), b.side === 'blue' ? hang : hangR);
        hg.rotation.z = Math.PI / 2; hg.rotation.y = Math.PI / 2; hg.position.set(500, 18, hh * 120); hg.castShadow = true; g.add(hg);
      }
      var tower = new THREE.Mesh(new THREE.BoxGeometry(14, 40, 14), tw); tower.position.set(300, 38, -520); g.add(tower);
      var cab = new THREE.Mesh(new THREE.CylinderGeometry(12, 10, 8, 8), MATglass()); cab.position.set(300, 62, -520); g.add(cab);
      g.position.set(b.x, 0, b.z);
      g.rotation.y = b.hdg;
      scene.add(g);
      self.runways.push({ base: b, x: b.x, z: b.z, hdg: b.hdg, len: len, w: w, y: 18.9, side: b.side });
    });
  };
  function MATglass() { return new THREE.MeshPhongMaterial({ color: 0x3a6a8a, shininess: 80, flatShading: true }); }

  // точка на ВПП: локальные (lx вбок, lz вдоль) -> мир
  World.prototype.runwayPoint = function (rw, lz, lx) {
    var c = Math.cos(rw.hdg), s = Math.sin(rw.hdg);
    return new THREE.Vector3(rw.x + (lx || 0) * c + lz * s, rw.y, rw.z - (lx || 0) * s + lz * c);
  };
  // проверка нахождения на ВПП
  World.prototype.onRunway = function (x, z) {
    for (var i = 0; i < this.runways.length; i++) {
      var r = this.runways[i];
      var dx = x - r.x, dz = z - r.z, c = Math.cos(r.hdg), s = Math.sin(r.hdg);
      var lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < r.w / 2 + 25 && Math.abs(lz) < r.len / 2 + 60) return r;
      // перрон и рулёжки — тоже твёрдая поверхность
      if (lx > 0 && lx < 470 && Math.abs(lz) < 470) return r;
    }
    return null;
  };

  // ---------- небо, свет, облака, погода ----------
  // небо: градиент + ореол солнца (рассеяние) + светлая дымка у горизонта
  var SKY_VS = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vP; void main(){ vP = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p;\n#include <logdepthbuf_vertex>\n}';
  var SKY_FS = '#include <logdepthbuf_pars_fragment>\nuniform vec3 top; uniform vec3 hor; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;\n' +
    'void main(){\n#include <logdepthbuf_fragment>\n vec3 d = normalize(vP); float h = d.y;' +
    ' vec3 c = h>0.0 ? mix(hor, top, smoothstep(0.0,1.0,pow(clamp(h*1.4,0.0,1.0),0.55))) : mix(hor, bot, smoothstep(0.0,1.0,clamp(-h*8.0,0.0,1.0)));' +
    ' float s = max(dot(d, sunDir), 0.0);' +
    ' c += sunCol * (pow(s, 5.0) * 0.22 + pow(s, 48.0) * 0.45 + pow(s, 900.0) * 2.0);' +
    ' c = mix(c, hor * 1.08, exp(-abs(h) * 22.0) * 0.5);' +
    ' gl_FragColor = vec4(c,1.0); }';
  World.prototype.setupSky = function (scene, timeId, weatherId, quality) {
    var T = SF.TIMES[timeId] || SF.TIMES.day, Wt = SF.WEATHER[weatherId] || SF.WEATHER.clear;
    this.time = T; this.weather = Wt;
    var gray = Wt.gray || 0;
    var top = new THREE.Color(T.top).lerp(new THREE.Color(0x6d757d).multiplyScalar(T.light * 0.8), gray);
    var hor = new THREE.Color(T.hor).lerp(new THREE.Color(0xa7adb3).multiplyScalar(Math.min(1, T.light)), gray);
    var fogC = new THREE.Color(T.fog).lerp(new THREE.Color(0x9aa1a8).multiplyScalar(Math.min(1, T.light)), gray);
    this.skyTop = top; this.skyHor = hor;
    var skyGeo = new THREE.SphereGeometry(180000, 24, 12);
    var skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: top }, hor: { value: hor }, bot: { value: fogC.clone() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(T.moon ? 0x6070a0 : T.sunCol).multiplyScalar(gray > 0.5 ? 0.25 : 1) } },
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      side: THREE.BackSide, depthWrite: false, fog: false
    });
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    scene.background = hor.clone();
    var far = 70000 * Wt.fogK;
    scene.fog = new THREE.Fog(fogC, Math.max(300, far * 0.12), far);
    this.fogFar = far;

    // солнце / луна
    var el = T.sunEl * Math.PI / 180, az = T.sunAz * Math.PI / 180;
    this.sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    skyMat.uniforms.sunDir.value.copy(this.sunDir);
    // окружение для отражений (металл, фонарь кабины): то же небо + земля снизу
    if (SF.renderer && quality !== 'low') {
      try {
        var envScene = new THREE.Scene(), em = skyMat.clone();
        em.uniforms.bot.value = new THREE.Color((this.pal.grass && this.pal.grass[0]) || 0x556b3a).multiplyScalar(0.45 * Math.min(1, T.light));
        em.uniforms.sunDir.value.copy(this.sunDir);
        envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), em));
        var pm = new THREE.PMREMGenerator(SF.renderer);
        if (SF._envRT) SF._envRT.dispose();
        this.envRT = SF._envRT = pm.fromScene(envScene, 0.02, 0.1, 200);
        scene.environment = this.envRT.texture;
        pm.dispose(); em.dispose();
      } catch (e) { console.warn(e); }
    }
    var sunTex = (function () {
      var cv = document.createElement('canvas'); cv.width = cv.height = 128; var c = cv.getContext('2d');
      var gr = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,250,230,1)'); gr.addColorStop(0.35, 'rgba(255,230,180,0.45)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv);
    })();
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, color: T.moon ? 0xcfd8ff : 0xffffff, fog: false, depthWrite: false, transparent: true }));
    this.sun.scale.set(T.moon ? 6000 : 16000, T.moon ? 6000 : 16000, 1);
    if (gray < 0.5) scene.add(this.sun);

    this.hemi = new THREE.HemisphereLight(top.clone().lerp(new THREE.Color(0xffffff), 0.4), T.hemiG, T.amb);
    scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(T.sunCol, T.light * (1 - gray * 0.45));
    this.dir.position.copy(this.sunDir).multiplyScalar(1000);
    if (quality !== 'low') {
      this.dir.castShadow = true;
      var sm = quality === 'high' ? 2048 : 1024;
      this.dir.shadow.mapSize.set(sm, sm);
      var sc = this.dir.shadow.camera; sc.left = -120; sc.right = 120; sc.top = 120; sc.bottom = -120; sc.near = 1; sc.far = 3000;
      this.dir.shadow.bias = -0.0005;
    }
    scene.add(this.dir); scene.add(this.dir.target);

    // звёзды ночью
    if (T.moon) {
      var sp = []; var r = mulberry(5);
      for (var i = 0; i < 1500; i++) { var th = r() * Math.PI * 2, ph = Math.acos(r() * 0.95); sp.push(Math.sin(ph) * Math.cos(th) * 150000, Math.cos(ph) * 150000, Math.sin(ph) * Math.sin(th) * 150000); }
      var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
      if (gray < 0.4) scene.add(this.stars);
    }

    // облака
    this.buildClouds(scene, Wt, T, quality);
    // дождь
    if (Wt.rain) this.buildRain(scene, Wt);
    var wa = mulberry(this.map.seed + 3)() * Math.PI * 2;
    this.wind = new THREE.Vector3(Math.sin(wa), 0, Math.cos(wa)).multiplyScalar(Wt.wind * 0.15);
    this.lightning = 0;
  };

  // мягкая «клякса» облака: шумная радиальная маска
  var PUFF = null;
  function puffTex() {
    if (PUFF) return PUFF;
    var S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; var c = cv.getContext('2d');
    var r = mulberry(77);
    for (var i = 0; i < 26; i++) {
      var x = S / 2 + (r() - 0.5) * S * 0.42, y = S / 2 + (r() - 0.5) * S * 0.36, rr = S * (0.14 + r() * 0.2);
      var g = c.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(255,255,255,0.33)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, S, S);
    }
    var im = c.getImageData(0, 0, S, S), d = im.data;
    for (var p = 0; p < d.length; p += 4) { var px = (p / 4) % S, py = Math.floor(p / 4 / S), q = Math.hypot(px - S / 2, py - S / 2) / (S / 2); d[p + 3] = Math.min(255, d[p + 3] * 1.6) * Math.max(0, 1 - Math.pow(q, 3)); }
    c.putImageData(im, 0, 0);
    PUFF = new THREE.CanvasTexture(cv); PUFF.colorSpace = THREE.NoColorSpace;
    return PUFF;
  }
  var CLOUD_VS = '#include <common>\n#include <logdepthbuf_pars_vertex>\n' +
    'attribute vec3 iPos; attribute vec2 iSz; attribute float iSh; uniform float fogNear; uniform float fogFar; uniform vec3 sunDir;\n' +
    'varying vec2 vUv; varying float vSh; varying float vFog; varying float vFade; varying float vSun;\n' +
    'void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(iPos, 1.0);' +
    ' float a = iSh * 37.0; mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a)); mv.xy += R * (position.xy * iSz);' +
    ' gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n' +
    ' float d = -mv.z; vFog = smoothstep(fogNear, fogFar * 1.15, d); vFade = smoothstep(iSz.x * 0.25, iSz.x * 1.3, d);' +
    ' vSh = fract(iSh); vec3 vd = normalize((modelMatrix * vec4(iPos, 1.0)).xyz - cameraPosition); vSun = max(dot(vd, sunDir), 0.0); }';
  var CLOUD_FS = '#include <logdepthbuf_pars_fragment>\n' +
    'uniform sampler2D map; uniform vec3 lit; uniform vec3 shade; uniform vec3 fogColor; uniform float opac; uniform vec3 sunCol;\n' +
    'varying vec2 vUv; varying float vSh; varying float vFog; varying float vFade; varying float vSun;\n' +
    'void main(){\n#include <logdepthbuf_fragment>\n float m = texture2D(map, vUv).a; if (m < 0.01) discard;' +
    ' float k = clamp(vSh + (0.5 - vUv.y) * 0.35, 0.0, 1.0); vec3 c = mix(shade, lit, k);' +
    ' c += sunCol * pow(vSun, 12.0) * (1.0 - m) * 0.9;' +
    ' c = mix(c, fogColor, vFog * 0.85); gl_FragColor = vec4(c, m * opac * vFade); }';

  World.prototype.buildClouds = function (scene, Wt, T, quality) {
    var k = Wt.clouds * (quality === 'low' ? 0.5 : quality === 'high' ? 1.2 : 0.85);
    var clusters = Math.floor(90 * k), per = quality === 'low' ? 10 : SF.isMobile ? 14 : 18;
    var night = !!T.moon;
    var lit = new THREE.Color(night ? 0x3a4560 : 0xffffff), sh = new THREE.Color(night ? 0x1a2030 : 0xa9b4c2);
    if (Wt.gray) { lit.lerp(new THREE.Color(night ? 0x1a2030 : 0xa4abb2), Wt.gray * 0.8); sh.lerp(new THREE.Color(night ? 0x10141c : 0x5d646c), Wt.gray * 0.8); }
    lit.multiplyScalar(Math.min(1.05, 0.35 + T.light * 0.75));
    var r = mulberry(this.map.seed + 11), size = this.map.size * 1.2;
    var P = [], SZ = [], SH = [];
    this.cloudList = [];
    for (var c = 0; c < clusters; c++) {
      var cx = (r() - 0.5) * size, cz = (r() - 0.5) * size;
      var cy = (Wt.gray > 0.4 ? 900 : 1500) + r() * 2200, big = 1 + r() * 1.5;
      for (var i = 0; i < per; i++) {
        var u = r(), ox = (r() - 0.5) * 1100 * big, oz = (r() - 0.5) * 650 * big;
        var dome = 1 - Math.min(1, Math.hypot(ox / (550 * big), oz / (325 * big)));
        var oy = (r() * 0.9 + dome * 1.2) * 170 * big - 60 * big;
        var sz = (260 + r() * 360) * big * (0.6 + dome * 0.6);
        P.push(cx + ox, cy + oy, cz + oz); SZ.push(sz, sz * (0.62 + r() * 0.2));
        SH.push(Math.floor(r() * 50) + Math.min(0.99, Math.max(0, 0.25 + (oy + 60 * big) / (380 * big) * 0.75)));
      }
      this.cloudList.push({ x: cx, y: cy, z: cz, r: 700 * big });
    }
    var n = P.length / 3, base = new THREE.PlaneGeometry(1, 1);
    var geo = new THREE.InstancedBufferGeometry(); geo.index = base.index; geo.attributes.position = base.attributes.position; geo.attributes.uv = base.attributes.uv;
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(P), 3));
    geo.setAttribute('iSz', new THREE.InstancedBufferAttribute(new Float32Array(SZ), 2));
    geo.setAttribute('iSh', new THREE.InstancedBufferAttribute(new Float32Array(SH), 1));
    geo.instanceCount = n;
    var fog = scene.fog;
    var mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTex() }, lit: { value: lit }, shade: { value: sh }, fogColor: { value: fog ? fog.color.clone() : new THREE.Color(0xffffff) }, fogNear: { value: fog ? fog.near : 1000 }, fogFar: { value: fog ? fog.far : 60000 }, opac: { value: 1.0 }, sunDir: { value: this.sunDir.clone() }, sunCol: { value: new THREE.Color(night ? 0x000000 : T.sunCol).multiplyScalar(Wt.gray > 0.5 ? 0.2 : 1) } },
      vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false, fog: false
    });
    var mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2;
    scene.add(mesh);
    this.clouds = mesh;
  };
  World.prototype.inCloud = function (p) {
    if (!this.cloudList) return false;
    for (var i = 0; i < this.cloudList.length; i++) {
      var c = this.cloudList[i];
      if (Math.abs(p.y - c.y) < 220 && Math.abs(p.x - c.x) < c.r && Math.abs(p.z - c.z) < c.r * 0.7) return true;
    }
    return false;
  };

  World.prototype.buildRain = function (scene, Wt) {
    var n = Wt.rain > 1 ? 3000 : 1800;
    var arr = new Float32Array(n * 6);
    var r = mulberry(99);
    for (var i = 0; i < n; i++) {
      var x = (r() - 0.5) * 400, y = (r() - 0.5) * 300, z = (r() - 0.5) * 400;
      arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z; arr[i * 6 + 3] = x; arr[i * 6 + 4] = y - 9; arr[i * 6 + 5] = z;
    }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab4c0, transparent: true, opacity: 0.45 }));
    this.rain.frustumCulled = false;
    scene.add(this.rain);
  };

  World.prototype.update = function (dt, camPos, focus) {
    if (this.sky) this.sky.position.copy(camPos);
    if (this.stars) this.stars.position.copy(camPos);
    if (this.sun) this.sun.position.copy(camPos).addScaledVector(this.sunDir, 150000);
    if (this.dir) {
      var f = focus || camPos;
      this.dir.target.position.copy(f);
      this.dir.position.copy(f).addScaledVector(this.sunDir, 1500);
    }
    if (this.rain) {
      this.rain.position.copy(camPos);
      var a = this.rain.geometry.attributes.position.array;
      var fall = dt * (this.weather.rain > 1 ? 260 : 200);
      for (var i = 0; i < a.length; i += 6) {
        a[i + 1] -= fall; a[i + 4] -= fall;
        if (a[i + 1] < -150) { a[i + 1] += 300; a[i + 4] += 300; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.clouds && this.weather.wind > 12) {
      this.clouds.position.x += this.wind.x * dt * 2; this.clouds.position.z += this.wind.z * dt * 2;
    }
    if (this.weather.lightning) {
      this.lightning -= dt;
      if (this.lightning < -6 - Math.random() * 10) { this.lightning = 0.25; if (SF.Audio) SF.Audio.thunder(); }
      var on = this.lightning > 0 && Math.random() > 0.3;
      this.hemi.intensity = this.time.amb * (on ? 4 : 1);
    }
  };
  World.prototype.dispose = function () {
    if (!this.scene) return;
  };
})();
