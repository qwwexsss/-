// SKYFRONT — процедурные low-poly модели самолётов.
// Нос модели смотрит в +Z, верх +Y. Длины в метрах.
var SF = window.SF || (window.SF = {});

(function () {
  var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  var DEG = Math.PI / 180;

  // ---------- накопитель треугольников с ролями (для покраски) ----------
  function Acc() { this.p = []; this.r = []; }
  Acc.prototype.tri = function (a, b, c, role) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); this.r.push(role || 'b');
  };
  Acc.prototype.quad = function (a, b, c, d, role) { this.tri(a, b, c, role); this.tri(a, c, d, role); };
  Acc.prototype.geo = function (g, m, role) {
    var gg = g.index ? g.toNonIndexed() : g;
    if (m) gg.applyMatrix4(m);
    var pa = gg.attributes.position.array;
    for (var i = 0; i < pa.length; i += 9) {
      this.p.push(pa[i], pa[i + 1], pa[i + 2], pa[i + 3], pa[i + 4], pa[i + 5], pa[i + 6], pa[i + 7], pa[i + 8]);
      this.r.push(role || 'b');
    }
  };
  Acc.prototype.build = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(this.p.length), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(creaseNormals(this.p, 38), 3));
    // второй и третий цвета камуфляжа и масштаб пятен (0 — без камуфляжа): пятна рисует шейдер попиксельно
    g.setAttribute('cA', new THREE.Float32BufferAttribute(new Float32Array(this.p.length), 3));
    g.setAttribute('cB', new THREE.Float32BufferAttribute(new Float32Array(this.p.length), 3));
    g.setAttribute('cf', new THREE.Float32BufferAttribute(new Float32Array(this.p.length / 3), 1));
    g.userData.roles = this.r.slice();
    return g;
  };

  // сглаженные нормали с сохранением острых рёбер (угол излома в градусах)
  function creaseNormals(P, deg) {
    var nf = P.length / 9, fn = new Float32Array(nf * 3), map = {}, cos = Math.cos(deg * Math.PI / 180);
    for (var f = 0; f < nf; f++) {
      var o = f * 9;
      var ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2];
      var vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      fn[f * 3] = nx / l; fn[f * 3 + 1] = ny / l; fn[f * 3 + 2] = nz / l;
      for (var v = 0; v < 3; v++) {
        var k = Math.round(P[o + v * 3] * 200) + ',' + Math.round(P[o + v * 3 + 1] * 200) + ',' + Math.round(P[o + v * 3 + 2] * 200);
        (map[k] || (map[k] = [])).push(f);
      }
    }
    var out = new Float32Array(P.length);
    for (var f2 = 0; f2 < nf; f2++) {
      var ax = fn[f2 * 3], ay = fn[f2 * 3 + 1], az = fn[f2 * 3 + 2];
      for (var w = 0; w < 3; w++) {
        var i = f2 * 9 + w * 3;
        var key = Math.round(P[i] * 200) + ',' + Math.round(P[i + 1] * 200) + ',' + Math.round(P[i + 2] * 200);
        var L = map[key], sx = 0, sy = 0, sz = 0;
        for (var t = 0; t < L.length; t++) {
          var g = L[t], gx = fn[g * 3], gy = fn[g * 3 + 1], gz = fn[g * 3 + 2];
          var d = ax * gx + ay * gy + az * gz;
          if (d > cos) { sx += gx; sy += gy; sz += gz; }
          else if (-d > cos) { sx -= gx; sy -= gy; sz -= gz; } // обратная ориентация той же поверхности
        }
        var ll = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
        out[i] = sx / ll; out[i + 1] = sy / ll; out[i + 2] = sz / ll;
      }
    }
    return out;
  }

  function mtx(pos, rot, scl) {
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    if (rot) q.setFromEuler(new THREE.Euler(rot[0] || 0, rot[1] || 0, rot[2] || 0));
    m.compose(pos || V(0, 0, 0), q, scl || V(1, 1, 1));
    return m;
  }

  // ---------- общие материалы ----------
  var MAT = {};
  function mats() {
    if (MAT.body) return MAT;
    // металл с отражением неба (окружение задаёт World.setupSky)
    // лак поверх краски: второй, более резкий блик и отражение неба, переливающееся по изгибам корпуса
    MAT.body = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, metalness: 0.12, roughness: 0.52, envMapIntensity: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.16 });
    // обшивка: попиксельный камуфляж, швы панелей, люки, подтёки и потёртости краски (в координатах модели)
    MAT.body.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 cA; attribute vec3 cB; attribute float cf;\nvarying vec3 vOP; varying vec3 vON; varying vec3 vCA; varying vec3 vCB; varying float vCF;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal; vCA = cA; vCB = cB; vCF = cf;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; varying vec3 vCA; varying vec3 vCB; varying float vCF;\n' +
          'float sfH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
          'float sfN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sfH(i), sfH(i + vec2(1.0, 0.0)), f.x), mix(sfH(i + vec2(0.0, 1.0)), sfH(i + vec2(1.0, 1.0)), f.x), f.y); }\n' +
          'float sfF(vec2 p){ return sfN(p) * 0.62 + sfN(p * 2.13 + 5.2) * 0.26 + sfN(p * 4.7 + 1.7) * 0.12; }\n' +
          'float sfLine(float u, float w0){ float w = max(fwidth(u) * 1.1, w0); float d = min(fract(u), 1.0 - fract(u)); return (1.0 - smoothstep(0.0, w, d)) * (1.0 - smoothstep(0.04, 0.16, fwidth(u))); }\n' +
          'float sfGrime = 0.5;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n{\n' +
          ' vec3 op = vOP; vec3 an = abs(normalize(vON));\n' +
          ' vec3 ng = cross(dFdx(vOP), dFdy(vOP)); vec3 nO = normalize(vON); if (dot(nO, ng) < 0.0) nO = -nO; // нормаль наружу, даже если у зеркальной части она развёрнута\n' +
          ' if (vCF > 0.0) { float n1 = sfF(op.xz * vCF * 0.9 + vec2(7.0, 0.0) + op.y * vCF * 0.35); float e = fwidth(n1) * 1.2 + 0.006;\n' +
          '   vec3 c = mix(diffuseColor.rgb, vCA, smoothstep(0.44 - e, 0.44 + e, n1)); diffuseColor.rgb = mix(c, vCB, smoothstep(0.62 - e, 0.62 + e, n1)); }\n' +
          ' else if (vCF <= -100.0) { // «Русские витязи»: шевроны вдоль передней кромки крыла\n' +
          '   float d = (-vCF - 150.0) - abs(op.x) * 0.9 - op.z, w = fwidth(d) * 0.7 + 0.01;\n' +
          '   vec3 kW = vec3(0.86), kR = vec3(0.62, 0.016, 0.024), kB = vec3(0.016, 0.08, 0.33), kL = vec3(0.045, 0.3, 0.64);\n' +
          '   vec3 c = kW; c = mix(c, kR, smoothstep(-1.15 - w, -1.15 + w, d)); c = mix(c, kB, smoothstep(-0.9 - w, -0.9 + w, d)); c = mix(c, kW, smoothstep(-0.18 - w, -0.18 + w, d));\n' +
          '   c = mix(c, kR, smoothstep(-w, w, d)); c = mix(c, kW, smoothstep(1.6 - w, 1.6 + w, d)); c = mix(c, kB, smoothstep(1.85 - w, 1.85 + w, d));\n' +
          '   float ny = nO.y; c = mix(c, kL, (1.0 - smoothstep(-0.5, -0.2, ny)) * step(-1.6, d));\n' +
          '   c = mix(c, kL, (1.0 - smoothstep(-0.55, -0.4, op.y)) * (1.0 - smoothstep(0.4, 0.6, an.y)) * step(-0.18, d));\n' +
          '   diffuseColor.rgb = c; }\n' +
          ' else if (vCF < 0.0) { // «сплиттер»: угловатые пятна с прямыми границами (ячейки Вороного)\n' +
          '   float sc = -vCF; float fb = step(50.0, sc); sc -= fb * 50.0; vec2 p = an.x > 0.93 ? vec2(op.z * sc + 11.0, op.y * sc * 1.3) : op.xz * sc + vec2(op.y * sc * 0.6, op.y * sc * 0.25); vec2 i0 = floor(p); float d1 = 9.0, d2 = 9.0, h1 = 0.0, h2 = 0.0;\n' +
          '   for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) { vec2 cc = i0 + vec2(float(xx), float(yy)); vec2 pt = cc + vec2(sfH(cc), sfH(cc + 17.3)) * 0.85;\n' +
          '     float d = dot(p - pt, p - pt); float h = sfH(cc + 3.1); if (d < d1) { d2 = d1; h2 = h1; d1 = d; h1 = h; } else if (d < d2) { d2 = d; h2 = h; } }\n' +
          '   vec3 b0 = diffuseColor.rgb; vec3 k1 = h1 < 0.4 ? b0 : (h1 < 0.72 ? vCA : vCB); vec3 k2 = h2 < 0.4 ? b0 : (h2 < 0.72 ? vCA : vCB);\n' +
          '   float g = sqrt(d2) - sqrt(d1); float e = fwidth(g) * 1.2 + 0.003; diffuseColor.rgb = mix(k2, k1, 0.5 + 0.5 * smoothstep(0.0, e, g));\n' +
          '   float bl = 1.0 - smoothstep(-0.5, -0.22, nO.y); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.565, 0.604, 0.637) * b0 / vec3(0.73, 0.716, 0.686), vec3(0.527, 0.604, 0.672), fb), bl); }\n' +
          ' float L = sfLine(op.z / 1.35 + 0.17, 0.006) + sfLine(op.z / 0.45, 0.004) * 0.25 * step(0.6, sfH(floor(vec2(op.z / 1.35, op.x / 1.7))));\n' +
          ' L += sfLine(op.x / 1.7 + 0.5, 0.006) * smoothstep(0.5, 0.7, an.y) + sfLine(op.y / 0.95 + 0.3, 0.006) * smoothstep(0.5, 0.7, an.x);\n' +
          ' float rv = sfLine(op.z / 0.11, 0.08) * sfLine(op.z / 1.35 + 0.17 + 0.03, 0.03) * 0.5;\n' +
          ' diffuseColor.rgb *= 1.0 - 0.14 * min(1.0, L) - rv * 0.12;\n' +
          ' sfGrime = sfF(vec2(op.x * 2.6, op.z * 0.22));\n' +
          ' float top = smoothstep(0.5, 0.9, an.y);\n' +
          ' diffuseColor.rgb *= (0.955 + 0.09 * sfN(op.xz * 1.7 + op.y)) * (1.0 - 0.09 * smoothstep(0.55, 0.85, sfGrime) * (0.4 + 0.6 * top));\n' +
          '}')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.82 + 0.4 * sfGrime), 0.3, 0.95);');
    };
    MAT.body.customProgramCacheKey = function () { return 'sfbody7'; };
    // остекление: прозрачное, с отражением неба и радужным отливом напыления (как на настоящих фонарях)
    MAT.glass = new THREE.MeshPhysicalMaterial({ color: 0x34495e, metalness: 0.0, roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 2.2, clearcoat: 1, clearcoatRoughness: 0.03,
      iridescence: 0.8, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 520], side: THREE.DoubleSide, depthWrite: false });
    MAT.glassDark = new THREE.MeshPhysicalMaterial({ color: 0x0c141c, metalness: 0.3, roughness: 0.05, envMapIntensity: 2, clearcoat: 1, iridescence: 0.7, iridescenceIOR: 1.5, side: THREE.DoubleSide });
    MAT.glassGold = new THREE.MeshPhysicalMaterial({ color: 0x8a7440, metalness: 0.35, roughness: 0.05, transparent: true, opacity: 0.62, envMapIntensity: 2.2, clearcoat: 1, iridescence: 0.9, iridescenceIOR: 1.8, iridescenceThicknessRange: [250, 600], side: THREE.DoubleSide, depthWrite: false });
    MAT.gearW = new THREE.MeshStandardMaterial({ color: 0xd8dcdf, metalness: 0.3, roughness: 0.5 });
    MAT.chrome = new THREE.MeshStandardMaterial({ color: 0xe8ecef, metalness: 1, roughness: 0.15 });
    MAT.hub = new THREE.MeshStandardMaterial({ color: 0xb9bec2, metalness: 0.6, roughness: 0.35 });
    MAT.pilot = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
    MAT.dark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.2, roughness: 0.7, side: THREE.DoubleSide });
    MAT.tire = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.9 });
    MAT.metal = new THREE.MeshLambertMaterial({ color: 0x8a8f94 });
    MAT.noz = new THREE.MeshStandardMaterial({ color: 0x5a5d62, metalness: 0.8, roughness: 0.42, side: THREE.DoubleSide });
    MAT.nozC = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.38, envMapIntensity: 1.1, side: THREE.DoubleSide });
    MAT.flame = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, depthWrite: false });
    MAT.flameCore = new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.95, depthWrite: false });
    MAT.prop = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
    MAT.navR = new THREE.MeshBasicMaterial({ color: 0xff3030 });
    MAT.navG = new THREE.MeshBasicMaterial({ color: 0x30ff60 });
    MAT.white = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
    MAT.missile = new THREE.MeshStandardMaterial({ color: 0xe9ecee, metalness: 0.25, roughness: 0.45 });
    MAT.bomb = new THREE.MeshLambertMaterial({ color: 0x5b6449 });
    MAT.bombGray = new THREE.MeshLambertMaterial({ color: 0x7c8186 });
    MAT.yellow = new THREE.MeshLambertMaterial({ color: 0xd9b23a });
    return MAT;
  }
  SF.mats = mats;

  // ---------- фюзеляж (лофт по сечениям) ----------
  // st: [{z, w, h, y}] от носа к хвосту; n — число граней сечения
  function loft(acc, st, n, role, capTail, ex) {
    n = n || 18;
    ex = ex || 0.85; // показатель суперэллипса: <1 — сечение «полнее», чем эллипс
    var rings = st.map(function (s) {
      var ring = [];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + Math.PI / n;
        var c = Math.cos(a), sn = Math.sin(a);
        var cx = (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), ex), cy = (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), ex);
        var yy = cy < 0 ? cy * (s.fb || 0.85) : cy; // приплюснутое днище
        ring.push(V(cx * s.w * 0.5, s.y + yy * s.h * 0.5, s.z));
      }
      return ring;
    });
    for (var k = 0; k < rings.length - 1; k++) {
      var A = rings[k], B = rings[k + 1];
      for (var i = 0; i < n; i++) {
        var j = (i + 1) % n;
        acc.quad(A[i], A[j], B[j], B[i], (k === 0 || (st[k + 1].t != null && st[k + 1].t <= 0.065)) ? (st[0].noseRole || role) : role);
      }
    }
    // носовой конус
    var tip = V(0, st[0].y, st[0].z + (st[0].tip || 0));
    for (var i = 0; i < n; i++) acc.tri(tip, rings[0][(i + 1) % n], rings[0][i], st[0].noseRole || role);
    if (capTail !== false) {
      var L = rings[rings.length - 1], c = V(0, st[st.length - 1].y, st[st.length - 1].z);
      for (var i = 0; i < n; i++) acc.tri(c, L[i], L[(i + 1) % n], 'd');
    }
  }

  function stations(L, W, H, o) {
    o = o || {};
    var n = o.n != null ? o.n : 0.25, tf = o.tf != null ? o.tf : 0.2, ts = o.ts != null ? o.ts : 0.5;
    var wf = o.wf != null ? o.wf : 0.75, wr = o.wr != null ? o.wr : 1, hf = o.hf != null ? o.hf : 0.85, hr = o.hr != null ? o.hr : 0.8;
    var T = o.T || [0.006, 0.018, 0.035, 0.06, 0.09, 0.13, 0.18, 0.24, 0.31, 0.39, 0.48, 0.57, 0.66, 0.74, 0.81, 0.87, 0.92, 0.96, 1];
    if (T.indexOf(n) < 0) { T = T.concat([n]).sort(function (a, b) { return a - b; }); }
    return T.map(function (t) {
      var s;
      if (t < n) { var u = t / n; s = Math.max(0.02, 1 - Math.pow(1 - u, 1.9)); } // касательная оживала: острый нос
      else if (t > 1 - tf) { var q = (t - (1 - tf)) / tf; s = 1 + (ts - 1) * q * q * (3 - 2 * q); }
      else s = 1;
      var fw = t < 0.5 ? wf + (1 - wf) * (t / 0.5) : 1 + (wr - 1) * ((t - 0.5) / 0.5);
      var fh = t < 0.5 ? hf + (1 - hf) * (t / 0.5) : 1 + (hr - 1) * ((t - 0.5) / 0.5);
      var y = 0;
      if (o.droop && t < n) y = -o.droop * H * (1 - t / n);
      if (o.rise && t > 0.6) y = o.rise * H * ((t - 0.6) / 0.4);
      return { t: t, z: L / 2 - t * L, w: W * s * fw, h: H * s * fh, y: y, fb: o.fb, noseRole: o.noseRole, tip: 0 };
    });
  }

  // симметричный профиль NACA 00xx, нормирован на макс. полутолщину 1; точки по косинусу (гуще у носка)
  var AF = {};
  function airfoil() {
    var key = LOD ? 'l' : 'h';
    if (AF[key]) return AF[key];
    var X = LOD ? [0, 0.03, 0.12, 0.3, 0.55, 0.8, 1] : [0, 0.008, 0.03, 0.07, 0.13, 0.21, 0.3, 0.41, 0.53, 0.65, 0.77, 0.88, 0.96, 1];
    var yt = function (x) { return 0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x * x * x - 0.1036 * x * x * x * x; };
    var mx = yt(0.3), P = [[0, 0]];
    for (var i = 1; i < X.length; i++) P.push([X[i], Math.max(0, yt(X[i]) / mx)]);
    for (var j = X.length - 2; j >= 1; j--) P.push([X[j], -Math.max(0, yt(X[j]) / mx)]);
    P[X.length - 1][1] = 0; // острая задняя кромка
    return (AF[key] = P);
  }

  // ---------- несущая поверхность (крыло / оперение) ----------
  // origin: корень передней кромки; span: вектор до законцовки; sw: смещение законцовки назад (по -Z)
  // r/t: хорды; th: толщина; up: направление толщины
  function panel(acc, origin, span, sw, r, t, th, up, role, mirror) {
    var m = mirror ? -1 : 1;
    var o = V(origin.x * m, origin.y, origin.z);
    var s = V(span.x * m, span.y, span.z);
    var u = V(up.x * m, up.y, up.z).normalize();
    var tipLE = o.clone().add(s).add(V(0, 0, -sw));
    var PF = airfoil(), N = PF.length;
    // толщина пропорциональна хорде (постоянная относительная толщина, к концу чуть тоньше)
    var tcR = Math.max(0.035, Math.min(0.16, th / Math.max(0.3, r)));
    function sec(le, c, thick, cam) {
      return PF.map(function (q) {
        var cm = cam ? cam * c * 4 * q[0] * (1 - q[0]) : 0; // лёгкая кривизна профиля
        return le.clone().add(V(0, 0, -c * q[0])).addScaledVector(u, thick * 0.5 * q[1] + cm);
      });
    }
    var segs = Math.max(4, Math.min(12, Math.round(s.length() / 0.9)));
    if (LOD) segs = Math.max(2, Math.round(segs / 2));
    var cam = role === 'w' && tcR > 0.05 ? 0.012 : 0;
    var sDir = s.clone().normalize();
    var rows = [], rf = [];
    for (var k = 0; k <= segs; k++) {
      var f = k / segs, c = r + (t - r) * f;
      rows.push(sec(o.clone().lerp(tipLE, f), c, c * tcR * (1 - 0.18 * f), cam)); rf.push(f);
    }
    // скруглённая законцовка: профиль плавно сходит на нет (полукруглая кромка, не «обрубок»)
    var tTh = t * tcR * 0.82, capN = LOD ? 2 : 4;
    for (var k2 = 1; k2 <= capN; k2++) {
      var an = k2 / capN * Math.PI / 2, cr = t * (1 - 0.1 * Math.sin(an) * Math.sin(an));
      var le2 = tipLE.clone().addScaledVector(sDir, tTh * 0.55 * Math.sin(an)).add(V(0, 0, -(t - cr) * 0.6));
      rows.push(sec(le2, cr, tTh * Math.max(0.0, Math.cos(an)), cam * Math.cos(an))); rf.push(1);
    }
    for (var k = 0; k < rows.length - 1; k++) {
      var A = rows[k], B = rows[k + 1], f0 = rf[k], cs = role === 'w' && f0 >= 0.12 && f0 < 0.92;
      for (var i = 0; i < N; i++) {
        var j = (i + 1) % N;
        // задняя треть хорды — закрылки/элероны, чуть темнее (читается как отдельная панель)
        acc.quad(A[i], A[j], B[j], B[i], cs && (PF[i][0] >= 0.7 && PF[j][0] >= 0.7) ? 'f' : role);
      }
    }
    // торец корня (утоплен в фюзеляж)
    var R = rows[0];
    for (var k = 1; k < N - 1; k++) acc.tri(R[0], R[k + 1], R[k], role);
    return { tipLE: tipLE, rootLE: o };
  }
  function panel2(acc, origin, span, sw, r, t, th, up, role) {
    panel(acc, origin, span, sw, r, t, th, up, role, false);
    panel(acc, origin, span, sw, r, t, th, up, role, true);
  }
  // скруглённый блок (мотогондолы, воздухозаборники, наплывы): сечение — прямоугольник со скруглёнными углами
  function rbox(acc, cx, cy, cz, w, h, l, role, taperF) {
    var tf = taperF || 1, n = 20, e = 0.42, z0 = cz - l / 2, z1 = cz + l / 2;
    function ring(z, sx, sy) {
      var r = [];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 + Math.PI / n, c = Math.cos(a), sn = Math.sin(a);
        r.push(V(cx + (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), e) * sx / 2, cy + (sn < 0 ? -1 : 1) * Math.pow(Math.abs(sn), e) * sy / 2, z));
      }
      return r;
    }
    var bev = Math.min(l * 0.06, Math.min(w, h) * 0.18);
    var R = [ring(z1, w * tf * 0.86, h * tf * 0.86), ring(z1 - bev, w * tf, h * tf), ring(z0 + bev, w, h), ring(z0, w * 0.88, h * 0.88)];
    for (var k = 0; k < R.length - 1; k++) for (var i = 0; i < n; i++) { var j = (i + 1) % n; acc.quad(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i], role); }
    var cf = V(cx, cy, z1), cb = V(cx, cy, z0);
    for (var i2 = 0; i2 < n; i2++) { var j2 = (i2 + 1) % n; acc.tri(cf, R[0][j2], R[0][i2], role); acc.tri(cb, R[3][i2], R[3][j2], role); }
  }
  function box(acc, cx, cy, cz, w, h, l, role, taperF) {
    var tf = taperF || 1;
    var x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - l / 2, z1 = cz + l / 2;
    var fw = w * tf / 2, fh = h * tf / 2;
    var a = [V(cx - fw, cy - fh, z1), V(cx + fw, cy - fh, z1), V(cx + fw, cy + fh, z1), V(cx - fw, cy + fh, z1)];
    var b = [V(x0, y0, z0), V(x1, y0, z0), V(x1, y1, z0), V(x0, y1, z0)];
    for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; acc.quad(a[i], b[i], b[j], a[j], role); }
    acc.quad(a[0], a[1], a[2], a[3], role);
    acc.quad(b[3], b[2], b[1], b[0], role);
  }
  function cyl(acc, x, y, z, r, len, role, n, r2) {
    var g = new THREE.CylinderGeometry(r2 != null ? r2 : r, r, len, Math.max(16, n || 16), 1, false);
    acc.geo(g, mtx(V(x, y, z), [Math.PI / 2, 0, 0]), role);
  }

  // ---------- «скульптурные» модели по реальным чертежам ----------
  // Корпус задаётся набором тел; у каждого — ключевые сечения [t (0 нос … 1 хвост), полуширина, центр по высоте, верх над центром, низ под центром]
  // в метрах для эталонной длины Lref (масштабируются под длину конкретной модификации).
  // Крылья и оперение — реальные размах, хорды, стреловидность по передней кромке.
  function sculpt(m, P, zf) {
    var a = m.a, L = P.L, S = m.span / 2, D = DEG;
    var dsub = a === 'delta' ? (m.chin ? (m.twin ? 'typhoon' : 'j10') : m.canard ? (m.twin ? 'rafale' : 'gripen') : 'mirage') : '';
    var refs = { su25: 15.5, a10: 16.3, eagle: 19.4, flanker: 21.9, raptor: 18.9, f16: 15, fulcrum: 17.3, hornet: 18.3, f35: 15.7, su57: 20.1, j20: 20.4,
      typhoon: 15.96, rafale: 15.27, gripen: 15.2, mirage: 14.36, j10: 16.9 };
    var rk = dsub || a;
    if (!refs[rk] || m.su34 || m.kf21 || m.kaan) return false;
    var k = L / refs[rk];
    var comp = function (x, p, q, K) { return { x: x * k, p: p, q: q, K: K.map(function (r) { return [r[0], r[1] * k, r[2] * k, r[3] * k, r[4] * k]; }) }; };
    var wing = function (x, y, t, rc, tc, sweep, d, thk) { var s = S - x * k; return { o: V(x * k, y * k, zf(t)), s: s, sw: s * Math.tan(sweep * D), r: rc * k, t: tc * k, th: (thk || 0.045) * rc * k, d: d }; };
    var tail = function (x, y, t, s, rc, tc, sweep, d) { return { o: V(x * k, y * k, zf(t)), s: s * k, sw: s * k * Math.tan(sweep * D), r: rc * k, t: tc * k, d: d || 0 }; };
    var fin = function (x, y, t, h, rc, tc, sweep, cant, pair) { return { o: V(x * k, y * k, zf(t)), h: h * k, sw: h * k * Math.tan(sweep * D), r: rc * k, t: tc * k, cant: cant || 0, pair: pair ? 1 : 0 }; };
    var canopy = function (t0, t1, w, h, gold) { var len = (t1 - t0) * L, l = len / 1.25; return { z: zf(t0) - l / 2, l: l, w: w * k, h: h * k, y: 0, dome: 1, gold: gold }; };
    var C = P.comps = [], W = 1, H = 1;
    P.kk = 0.32 * k; P.noseT = 0.1;
    switch (dsub || a) {
      case 'fulcrum':
        // МиГ-29: тонкий нос, несущий корпус с наплывами, разнесённые гондолы с клиновыми заборниками, кили на гондолах
        C.push(comp(0, 2.2, 0, [[0, 0.02, -0.05, 0.02, 0.02], [0.04, 0.2, -0.03, 0.2, 0.2], [0.1, 0.36, 0.03, 0.37, 0.36], [0.17, 0.46, 0.1, 0.5, 0.44], [0.24, 0.52, 0.16, 0.6, 0.46],
          [0.32, 0.56, 0.18, 0.62, 0.42], [0.42, 0.58, 0.14, 0.5, 0.34], [0.55, 0.52, 0.1, 0.38, 0.28], [0.7, 0.44, 0.05, 0.3, 0.24], [0.85, 0.36, 0, 0.22, 0.2], [0.98, 0.3, 0, 0.15, 0.15], [1.04, 0.1, 0, 0.08, 0.08]]));
        C.push(comp(0, 3, 0.55, [[0.15, 0.45, 0.1, 0.07, 0.07], [0.24, 0.95, 0.08, 0.11, 0.09], [0.34, 1.55, 0.04, 0.17, 0.12], [0.45, 2.05, 0, 0.23, 0.18], [0.6, 2.1, -0.03, 0.26, 0.22],
          [0.78, 1.85, -0.03, 0.24, 0.2], [0.9, 1.45, -0.03, 0.18, 0.18], [0.96, 0.85, -0.03, 0.12, 0.12]]));
        C.push(comp(1.0, 2.7, 0, [[0.3, 0.38, -0.62, 0.46, 0.46], [0.32, 0.45, -0.6, 0.54, 0.54], [0.5, 0.5, -0.5, 0.56, 0.54], [0.7, 0.5, -0.36, 0.54, 0.5], [0.88, 0.47, -0.27, 0.48, 0.47], [0.96, 0.44, -0.25, 0.44, 0.44]]));
        P.wing = wing(2.0, 0, 0.47, 3.4, 1.1, 42, -2, 0.05);
        P.ht = tail(1.75, -0.12, 0.86, 2.5, 2.5, 0.9, 50, 0);
        P.vt.push(fin(1.5, 0.25, 0.7, 2.5, 2.4, 0.95, 47, 6, 1));
        P.ventral = [{ x: 1.0 * k, y: -0.85 * k, t: 0.74, h: 0.6 * k, r: 1.2 * k, tc: 0.5 * k, sw: 0.5 * k, cant: 10 }];
        P.noz.push({ x: 1.0 * k, y: -0.25 * k, z: zf(0.96), r: 0.43 * k }, { x: -1.0 * k, y: -0.25 * k, z: zf(0.96), r: 0.43 * k });
        P.intakes.push({ x: 1.0 * k, y: -0.62 * k, z: zf(0.3) - 0.1, l: 0.2, w: 0.82 * k, h: 0.78 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.13, m.tandem ? 0.36 : 0.3, 0.82, 1.0);
        P.irst = { x: 0.16 * k, z: zf(0.14), r: 0.15 * k };
        P.gearX = 1.3 * k; W = 1.3 * k; H = 1.25 * k; P.noseT = 0.12; P.nac = { x: 1.0 * k, w: 1.0 * k, h: 1.0 * k, y: -0.5 * k };
        break;
      case 'hornet':
        // F/A-18: длинные наплывы до кабины, заборники под наплывами, кили посередине с развалом 20°
        C.push(comp(0, 2.1, 0, [[0, 0.02, 0, 0.02, 0.02], [0.04, 0.22, 0, 0.22, 0.22], [0.1, 0.4, 0.05, 0.42, 0.4], [0.17, 0.5, 0.12, 0.55, 0.48], [0.25, 0.56, 0.18, 0.66, 0.5],
          [0.34, 0.6, 0.16, 0.6, 0.5], [0.45, 0.62, 0.12, 0.5, 0.5], [0.6, 0.6, 0.1, 0.45, 0.45], [0.78, 0.55, 0.05, 0.4, 0.4], [0.92, 0.5, 0, 0.38, 0.38], [1, 0.45, 0, 0.35, 0.35]]));
        C.push(comp(0.55, 2.4, 0, [[0.6, 0.5, 0, 0.45, 0.45], [0.9, 0.56, 0, 0.45, 0.45], [1, 0.5, 0, 0.42, 0.42]]));
        C.push(comp(1.05, 3, 0, [[0.33, 0.38, -0.45, 0.5, 0.4], [0.35, 0.45, -0.45, 0.55, 0.45], [0.5, 0.5, -0.35, 0.55, 0.45], [0.65, 0.45, -0.2, 0.45, 0.4], [0.76, 0.1, -0.1, 0.1, 0.1]]));
        C.push(comp(0, 3, 0.55, [[0.12, 0.4, 0.15, 0.06, 0.06], [0.2, 0.75, 0.12, 0.08, 0.08], [0.3, 1.1, 0.08, 0.1, 0.1], [0.4, 1.5, 0.05, 0.14, 0.12], [0.48, 1.9, 0.02, 0.18, 0.15],
          [0.6, 1.75, 0, 0.2, 0.18], [0.75, 1.45, 0, 0.18, 0.18], [0.86, 0.9, 0, 0.12, 0.12]]));
        P.wing = wing(1.6, 0.05, 0.52, 4.0, 1.6, 26, -3, 0.05);
        P.ht = tail(1.2, 0, 0.88, 3.0, 2.6, 1.2, 42, -2);
        P.vt.push(fin(1.0, 0.35, 0.7, 2.9, 2.9, 1.3, 35, 20, 1));
        P.noz.push({ x: 0.55 * k, y: 0, z: zf(1), r: 0.42 * k }, { x: -0.55 * k, y: 0, z: zf(1), r: 0.42 * k });
        P.intakes.push({ x: 1.05 * k, y: -0.45 * k, z: zf(0.33) - 0.1, l: 0.2, w: 0.75 * k, h: 0.9 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.13, m.tandem ? 0.36 : 0.31, 0.9, 1.05);
        P.gearX = 1.6 * k; W = 1.5 * k; H = 1.3 * k; P.noseT = 0.12;
        break;
      case 'f35':
        // F-35: широкий гранёный корпус, «горбы» заборников без подвижных частей, кили с развалом 25°
        C.push(comp(0, 1.6, 0, [[0, 0.02, 0, 0.02, 0.02], [0.05, 0.3, 0, 0.22, 0.22], [0.12, 0.55, 0.03, 0.4, 0.35], [0.2, 0.72, 0.08, 0.6, 0.45], [0.3, 0.82, 0.1, 0.72, 0.5],
          [0.45, 0.85, 0.08, 0.68, 0.55], [0.6, 0.8, 0.05, 0.6, 0.55], [0.78, 0.68, 0.03, 0.5, 0.5], [0.92, 0.6, 0, 0.48, 0.48], [1, 0.55, 0, 0.45, 0.45]]));
        C.push(comp(1.0, 3, 0, [[0.29, 0.35, 0.05, 0.5, 0.45], [0.32, 0.45, 0.05, 0.6, 0.5], [0.5, 0.5, 0.05, 0.6, 0.55], [0.65, 0.4, 0.05, 0.5, 0.5], [0.76, 0.1, 0.05, 0.1, 0.1]]));
        C.push(comp(0, 1.6, 0.7, [[0.3, 1.0, 0, 0.3, 0.3], [0.45, 1.7, 0, 0.5, 0.4], [0.65, 1.85, 0, 0.5, 0.45], [0.85, 1.6, 0, 0.45, 0.42], [0.97, 1.0, 0, 0.35, 0.35]]));
        P.wing = wing(1.6, 0, 0.47, 4.6, 1.3, 33, -2, 0.05);
        P.ht = tail(1.2, 0, 0.88, 2.4, 2.4, 0.9, 33, 0);
        P.vt.push(fin(1.1, 0.5, 0.7, 2.2, 2.5, 1.0, 33, 25, 1));
        if (m.twinEng) P.noz.push({ x: 0.6 * k, y: 0, z: zf(1), r: 0.42 * k, sq: 0 }, { x: -0.6 * k, y: 0, z: zf(1), r: 0.42 * k });
        else P.noz.push({ x: 0, y: 0, z: zf(1), r: 0.55 * k });
        P.intakes.push({ x: 1.0 * k, y: 0.05 * k, z: zf(0.29) - 0.1, l: 0.2, w: 0.7 * k, h: 1.0 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.12, 0.3, 0.95, 1.1, 1);
        P.gearX = 1.6 * k; W = 1.9 * k; H = 1.25 * k; P.noseT = 0.02;
        break;
      case 'su57':
        // Су-57: гранёный нос, широко разнесённые гондолы, плоский несущий корпус, цельноповоротные кили
        C.push(comp(0, 1.7, 0, [[0, 0.02, 0, 0.02, 0.02], [0.05, 0.3, 0, 0.2, 0.2], [0.12, 0.55, 0.03, 0.38, 0.32], [0.2, 0.68, 0.08, 0.55, 0.38], [0.3, 0.72, 0.1, 0.62, 0.4],
          [0.42, 0.7, 0.08, 0.5, 0.35], [0.6, 0.58, 0.05, 0.38, 0.3], [0.8, 0.45, 0, 0.28, 0.28], [0.96, 0.35, 0, 0.2, 0.2], [1.02, 0.1, 0, 0.08, 0.08]]));
        C.push(comp(0, 2.2, 0.65, [[0.2, 0.6, 0.08, 0.08, 0.08], [0.3, 1.4, 0.05, 0.15, 0.12], [0.4, 2.2, 0, 0.22, 0.18], [0.6, 2.4, -0.05, 0.28, 0.25], [0.8, 2.2, -0.05, 0.26, 0.24],
          [0.92, 1.6, -0.05, 0.2, 0.2], [0.97, 0.9, -0.05, 0.14, 0.14]]));
        C.push(comp(1.35, 3, 0, [[0.33, 0.45, -0.55, 0.5, 0.5], [0.35, 0.5, -0.55, 0.55, 0.55], [0.55, 0.55, -0.45, 0.58, 0.55], [0.78, 0.52, -0.35, 0.52, 0.5], [0.93, 0.48, -0.3, 0.48, 0.48], [0.97, 0.46, -0.3, 0.46, 0.46]]));
        P.wing = wing(2.3, 0, 0.42, 4.8, 1.3, 48, -2, 0.045);
        P.ht = tail(2.1, -0.05, 0.85, 2.9, 2.8, 1.0, 48, 0);
        P.vt.push(fin(1.7, 0.25, 0.68, 2.6, 2.7, 1.0, 42, 18, 1));
        P.noz.push({ x: 1.35 * k, y: -0.3 * k, z: zf(0.98), r: 0.47 * k }, { x: -1.35 * k, y: -0.3 * k, z: zf(0.98), r: 0.47 * k });
        P.intakes.push({ x: 1.35 * k, y: -0.55 * k, z: zf(0.33) - 0.1, l: 0.2, w: 0.9 * k, h: 1.0 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.13, 0.32, 0.9, 1.1);
        P.irst = { x: 0.15 * k, z: zf(0.12), r: 0.15 * k };
        P.gearX = 1.9 * k; W = 1.6 * k; H = 1.2 * k; P.noseT = 0.02; P.nac = { x: 1.35 * k, w: 1.1 * k, h: 1.1 * k, y: -0.5 * k };
        break;
      case 'j20':
        // J-20: длинный гранёный корпус, переднее оперение, боковые заборники, большое треугольное крыло
        C.push(comp(0, 1.7, 0, [[0, 0.02, 0, 0.02, 0.02], [0.05, 0.28, 0, 0.2, 0.2], [0.12, 0.5, 0.03, 0.36, 0.3], [0.2, 0.64, 0.08, 0.54, 0.38], [0.3, 0.7, 0.1, 0.6, 0.42],
          [0.45, 0.72, 0.08, 0.55, 0.45], [0.65, 0.7, 0.05, 0.48, 0.45], [0.85, 0.65, 0, 0.42, 0.42], [1, 0.58, 0, 0.4, 0.4]]));
        C.push(comp(1.05, 3, 0, [[0.28, 0.38, 0.05, 0.6, 0.5], [0.3, 0.45, 0.05, 0.66, 0.55], [0.48, 0.5, 0, 0.6, 0.55], [0.65, 0.45, 0, 0.5, 0.5], [0.78, 0.1, 0, 0.1, 0.1]]));
        C.push(comp(0, 2, 0.6, [[0.27, 0.9, 0.02, 0.4, 0.32], [0.4, 1.5, 0, 0.5, 0.42], [0.55, 1.9, 0, 0.5, 0.44], [0.75, 1.9, 0, 0.46, 0.42], [0.9, 1.5, 0, 0.4, 0.38], [0.98, 1.0, 0, 0.32, 0.32]]));
        P.wing = wing(1.6, 0.05, 0.5, 6.4, 1.0, 46, -2, 0.04);
        P.cn = { o: V(1.0 * k, 0.2 * k, zf(0.3)), s: 1.9 * k, sw: 1.5 * k, r: 2.0 * k, t: 0.7 * k };
        P.vt.push(fin(1.0, 0.4, 0.76, 2.2, 2.6, 0.9, 45, 20, 1));
        P.ventral = [{ x: 1.0 * k, y: -0.6 * k, t: 0.8, h: 0.6 * k, r: 1.3 * k, tc: 0.5 * k, sw: 0.5 * k, cant: 20 }];
        P.noz.push({ x: 0.55 * k, y: 0, z: zf(1), r: 0.45 * k }, { x: -0.55 * k, y: 0, z: zf(1), r: 0.45 * k });
        P.intakes.push({ x: 1.05 * k, y: 0.05 * k, z: zf(0.28) - 0.1, l: 0.2, w: 0.75 * k, h: 1.15 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.11, 0.28, 0.9, 1.1, 1);
        P.gearX = 1.6 * k; W = 1.7 * k; H = 1.2 * k; P.noseT = 0.02;
        break;
      case 'typhoon': case 'rafale': case 'gripen': case 'mirage': case 'j10':
        // треугольное крыло: подфюзеляжный (Typhoon, J-10) или боковые (Rafale, Gripen, Mirage) заборники
        var chin = dsub === 'typhoon' || dsub === 'j10', twin = dsub === 'typhoon' || dsub === 'rafale';
        var bw = twin ? 0.82 : 0.7;
        C.push(comp(0, 2.1, 0, [[0, 0.02, 0, 0.02, 0.02], [0.04, 0.18, 0, 0.18, 0.18], [0.1, 0.34, 0.04, 0.35, 0.34], [0.17, 0.44, 0.1, 0.5, 0.42], [0.24, 0.5, 0.15, 0.6, 0.45],
          [0.33, bw - 0.08, 0.15, 0.6, 0.45], [0.45, bw, 0.1, 0.55, 0.48], [0.65, bw, 0.05, 0.5, 0.48], [0.85, bw - 0.05, 0.02, 0.46, 0.46], [1, bw - 0.12, 0, 0.42, 0.42]]));
        if (chin) C.push(comp(0, 2.6, 0, [[0.25, 0.05, -0.72, 0.05, 0.1], [0.27, 0.55, -0.62, 0.3, 0.32], [0.45, 0.6, -0.45, 0.35, 0.3], [0.62, 0.45, -0.25, 0.3, 0.25], [0.72, 0.05, -0.1, 0.05, 0.05]]));
        else C.push(comp(0.75, 2.6, 0, [[0.3, 0.3, 0.02, 0.5, 0.4], [0.32, 0.36, 0.02, 0.56, 0.45], [0.5, 0.38, 0, 0.52, 0.45], [0.65, 0.3, 0, 0.42, 0.4], [0.75, 0.05, 0, 0.05, 0.05]]));
        C.push(comp(0, 2.6, 0.6, [[0.3, 0.75, -0.03, 0.3, 0.28], [0.45, 1.3, -0.05, 0.32, 0.28], [0.65, 1.45, -0.06, 0.32, 0.28], [0.85, 1.2, -0.04, 0.3, 0.28], [0.98, 0.85, -0.02, 0.26, 0.26]]));
        var ws = { typhoon: 53, rafale: 48, gripen: 45, mirage: 58, j10: 54 }[dsub];
        var wt = { typhoon: 0.46, rafale: 0.47, gripen: 0.5, mirage: 0.42, j10: 0.47 }[dsub];
        P.wing = wing(0.9, chin ? -0.15 : -0.1, wt, 15.3 * (1 - wt) * 0.95, 0.8, ws, dsub === 'mirage' ? -1 : -2, 0.04);
        if (dsub === 'typhoon') P.cn = { o: V(0.45 * k, -0.05 * k, zf(0.17)), s: 1.4 * k, sw: 1.1 * k, r: 1.1 * k, t: 0.4 * k };
        else if (dsub === 'j10') P.cn = { o: V(0.55 * k, 0.15 * k, zf(0.27)), s: 1.6 * k, sw: 1.2 * k, r: 1.3 * k, t: 0.45 * k };
        else if (dsub !== 'mirage') P.cn = { o: V(0.75 * k, 0.3 * k, zf(0.31)), s: (dsub === 'rafale' ? 1.6 : 1.35) * k, sw: 1.0 * k, r: 1.2 * k, t: 0.45 * k };
        P.vt.push(fin(0, 0.45, dsub === 'mirage' ? 0.66 : 0.68, dsub === 'mirage' ? 2.6 : 2.4, 3.0, 1.0, 52));
        if (dsub === 'j10') P.ventral = [{ x: 0.6 * k, y: -0.5 * k, t: 0.82, h: 0.5 * k, r: 1.0 * k, tc: 0.4 * k, sw: 0.4 * k, cant: 25 }];
        if (twin) P.noz.push({ x: 0.36 * k, y: 0, z: zf(1), r: 0.36 * k }, { x: -0.36 * k, y: 0, z: zf(1), r: 0.36 * k });
        else P.noz.push({ x: 0, y: 0, z: zf(1), r: 0.46 * k });
        if (chin) P.intakes.push({ x: 0, y: -0.7 * k, z: zf(0.27) - 0.1, l: 0.2, w: 1.0 * k, h: 0.6 * k, rect: dsub === 'typhoon' ? 1 : 0, round: dsub === 'j10' ? 1 : 0 });
        else P.intakes.push({ x: 0.75 * k, y: 0.02 * k, z: zf(0.3) - 0.1, l: 0.2, w: 0.6 * k, h: 0.95 * k, pair: 1, round: 1 });
        P.canopy = canopy(0.12, m.tandem ? 0.34 : 0.29, 0.82, 1.0);
        P.gearX = 1.2 * k; W = 1.2 * k; H = 1.2 * k; P.noseT = 0.12;
        break;
      case 'su25':
        C.push(comp(0, 2.3, 0, [[0, 0.05, -0.02, 0.05, 0.05], [0.03, 0.2, 0, 0.2, 0.22], [0.08, 0.36, 0.05, 0.37, 0.4], [0.15, 0.5, 0.12, 0.55, 0.55], [0.22, 0.6, 0.18, 0.68, 0.64], [0.32, 0.62, 0.2, 0.7, 0.64],
          [0.5, 0.6, 0.22, 0.64, 0.6], [0.7, 0.48, 0.3, 0.5, 0.45], [0.85, 0.36, 0.4, 0.38, 0.35], [0.97, 0.3, 0.42, 0.3, 0.3], [1, 0.12, 0.42, 0.12, 0.12]]));
        C.push(comp(0.95, 2.4, 0, [[0.27, 0.44, 0.15, 0.54, 0.54], [0.285, 0.5, 0.15, 0.6, 0.6], [0.45, 0.55, 0.1, 0.62, 0.62], [0.65, 0.52, 0.05, 0.55, 0.55], [0.8, 0.45, 0.05, 0.45, 0.45], [0.84, 0.4, 0.05, 0.4, 0.4]]));
        C.push(comp(0, 3, 0.6, [[0.36, 0.6, 0.42, 0.12, 0.1], [0.42, 1.55, 0.44, 0.24, 0.14], [0.62, 1.55, 0.44, 0.22, 0.14], [0.7, 0.6, 0.42, 0.12, 0.1]]));
        P.wing = wing(1.35, 0.45, 0.40, 3.4, 1.35, 20, -2.5, 0.13);
        P.ht = tail(0.3, 0.45, 0.85, 2.45, 1.9, 0.95, 30, 5);
        P.vt.push(fin(0, 0.6, 0.68, 2.5, 3.0, 1.2, 35));
        P.noz.push({ x: 0.95 * k, y: 0.05 * k, z: zf(0.84), r: 0.38 * k }, { x: -0.95 * k, y: 0.05 * k, z: zf(0.84), r: 0.38 * k });
        P.intakes.push({ x: 0.95 * k, y: 0.15 * k, z: zf(0.27) - 0.1, l: 0.2, w: 0.85 * k, h: 1.0 * k, pair: 1, round: 1 });
        P.canopy = canopy(0.11, 0.25, 0.85, 0.85);
        P.tipPods = { l: L * 0.17, r: 0.24 * k };
        P.gearX = 1.25 * k; W = 1.3 * k; H = 1.4 * k; P.noseT = 0.03; P.laser = 1; P.nHard = 5; P.hardF0 = 0.1; P.hardSpan = 0.78;
        break;
      case 'a10':
        C.push(comp(0, 3, 0, [[0, 0.16, -0.12, 0.22, 0.24], [0.03, 0.45, 0, 0.5, 0.55], [0.08, 0.6, 0.1, 0.65, 0.75], [0.15, 0.66, 0.15, 0.75, 0.85], [0.3, 0.7, 0.1, 0.8, 0.85],
          [0.5, 0.64, 0.1, 0.75, 0.75], [0.7, 0.5, 0.15, 0.55, 0.55], [0.85, 0.35, 0.2, 0.38, 0.38], [0.98, 0.2, 0.25, 0.22, 0.22], [1, 0.08, 0.25, 0.08, 0.08]]));
        P.fairings = [{ x: 1.95 * k, y: -0.8 * k, z: zf(0.27), len: 0.24 * L, r: 0.36 * k }]; // обтекатели основных стоек под крылом
        P.wing = wing(0.65, -0.55, 0.33, 3.0, 1.75, 2, 3, 0.15);
        P.ht = tail(0.25, 0.25, 0.86, 2.6, 2.0, 1.7, 3, 0);
        P.a10fin = { h: 2.4 * k, r: 2.1 * k, t: 1.5 * k };
        P.pods.push({ x: 1.37 * k, y: 0.95 * k, z: zf(0.66), r: 0.66 * k, len: 3.3 * k, n: 1, fan: 1, pylonUp: 1 });
        P.canopy = canopy(0.055, 0.2, 0.95, 0.95);
        P.gunBarrel = { y: -0.4 * k, r: 0.18 * k };
        P.gearX = 1.95 * k; W = 1.4 * k; H = 1.7 * k; P.noseT = 0.02; P.nHard = 5; P.hardF0 = 0.1; P.hardSpan = 0.8;
        break;
      case 'eagle':
        C.push(comp(0, 2.2, 0, [[0, 0.02, 0.25, 0.02, 0.02], [0.04, 0.24, 0.25, 0.24, 0.24], [0.1, 0.45, 0.25, 0.45, 0.45], [0.17, 0.58, 0.27, 0.58, 0.55], [0.25, 0.66, 0.3, 0.68, 0.58],
          [0.35, 0.7, 0.3, 0.7, 0.6], [0.45, 0.68, 0.28, 0.62, 0.55], [0.6, 0.6, 0.2, 0.5, 0.4], [0.7, 0.4, 0.15, 0.35, 0.3], [0.78, 0.1, 0.15, 0.1, 0.1]]));
        C.push(comp(1.15, 4, 0, [[0.25, 0.42, 0.05, 0.62, 0.62], [0.27, 0.48, 0.05, 0.68, 0.68], [0.4, 0.5, 0, 0.64, 0.6], [0.55, 0.5, -0.05, 0.55, 0.5], [0.65, 0.4, -0.05, 0.45, 0.45], [0.72, 0.1, -0.05, 0.1, 0.1]]));
        C.push(comp(0.62, 2.2, 0, [[0.45, 0.4, 0, 0.45, 0.45], [0.6, 0.62, 0, 0.62, 0.62], [0.85, 0.62, 0, 0.6, 0.6], [0.97, 0.56, 0, 0.55, 0.55], [1, 0.53, 0, 0.52, 0.52]]));
        C.push(comp(0, 3, 0.6, [[0.35, 0.5, 0.05, 0.25, 0.2], [0.42, 1.6, 0.05, 0.35, 0.3], [0.62, 1.7, 0.05, 0.35, 0.3], [0.75, 1.4, 0.05, 0.3, 0.25], [0.85, 0.6, 0.05, 0.2, 0.15]]));
        C.push(comp(1.52, 2.4, 0, [[0.62, 0.08, 0.1, 0.08, 0.08], [0.7, 0.2, 0.1, 0.28, 0.25], [0.95, 0.2, 0.1, 0.25, 0.22], [1.03, 0.06, 0.1, 0.08, 0.08]]));
        if (m.cft) C.push(comp(1.55, 2.6, 0, [[0.36, 0.05, -0.2, 0.05, 0.05], [0.42, 0.36, -0.2, 0.42, 0.42], [0.66, 0.36, -0.2, 0.42, 0.42], [0.74, 0.05, -0.15, 0.05, 0.05]]));
        P.wing = wing(1.9, 0.05, 0.40, 5.2, 1.5, 45, -1, 0.05);
        P.ht = tail(1.6, 0.1, 0.86, 2.7, 2.9, 0.9, 50, 0);
        P.vt.push(fin(1.5, 0.35, 0.72, 3.0, 3.0, 1.1, 36, 0, 1));
        P.noz.push({ x: 0.62 * k, y: 0, z: zf(1), r: 0.5 * k }, { x: -0.62 * k, y: 0, z: zf(1), r: 0.5 * k });
        P.intakes.push({ x: 1.15 * k, y: 0.05 * k, z: zf(0.25) - 0.1, l: 0.2, w: 0.85 * k, h: 1.25 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.14, m.tandem ? 0.38 : 0.33, 1.0, 1.1);
        P.gearX = 1.4 * k; W = 2.4 * k; H = 1.3 * k; P.noseT = 0.13;
        break;
      case 'flanker':
        if (m.su35) {
          // Су-35С по проекциям: длина 21,9 м (балка — до самого конца), крыло большой хорды с корнем у мотогондол,
          // сопла на 92% длины, стабилизаторы на балках рядом с соплами — почти вплотную за крылом
          C.push(comp(0, 2.2, 0, [[0, 0.03, -0.3, 0.03, 0.03], [0.03, 0.24, -0.22, 0.24, 0.24], [0.07, 0.4, -0.12, 0.4, 0.4], [0.12, 0.52, -0.03, 0.53, 0.56], [0.17, 0.63, 0.03, 0.64, 0.68],
            [0.23, 0.66, 0.06, 0.8, 0.72], [0.3, 0.68, 0.08, 0.9, 0.7], [0.38, 0.7, 0.09, 0.88, 0.6], [0.48, 0.7, 0.1, 0.74, 0.48], [0.6, 0.66, 0.08, 0.6, 0.4], [0.72, 0.54, 0.06, 0.46, 0.36],
            [0.84, 0.42, 0.04, 0.33, 0.32], [0.93, 0.34, 0.03, 0.27, 0.27], [1.0, 0.13, 0.03, 0.13, 0.13]]));
          C.push(comp(0, 3, 0.55, [[0.21, 0.4, 0.12, 0.08, 0.08], [0.28, 0.66, 0.1, 0.12, 0.1], [0.36, 1.15, 0.08, 0.17, 0.13], [0.45, 2.0, 0.06, 0.22, 0.18], [0.58, 2.42, 0.04, 0.2, 0.2],
            [0.69, 2.3, 0.04, 0.12, 0.17], [0.75, 1.5, 0.04, 0.08, 0.12], [0.8, 0.6, 0.04, 0.05, 0.08]])); // за крылом — открытые «трубы» двигателей
          C.push(comp(1.2, 2.5, 0, [[0.39, 0.44, -0.55, 0.5, 0.5], [0.405, 0.5, -0.55, 0.56, 0.52], [0.55, 0.56, -0.5, 0.64, 0.52], [0.66, 0.56, -0.42, 0.66, 0.54], [0.72, 0.52, -0.38, 0.6, 0.54], [0.82, 0.52, -0.36, 0.54, 0.54], [0.855, 0.48, -0.36, 0.48, 0.48], [0.87, 0.36, -0.36, 0.36, 0.36]]));
          C.push(comp(1.98, 2.4, 0, [[0.57, 0.06, 0.04, 0.06, 0.06], [0.65, 0.22, 0.04, 0.22, 0.25], [0.84, 0.2, 0.04, 0.2, 0.2], [0.885, 0.05, 0.04, 0.06, 0.06]]));
          P.wing = wing(2.0, 0.05, 0.48, 5.3, 2.0, 42, -2.5, 0.05);
          P.ht = tail(1.95, 0, 0.725, 2.9, 3.9, 0.85, 42, -2);
          P.vt.push(fin(2.15, 0.3, 0.665, 3.2, 3.1, 1.2, 40, 0, 1));
          P.ventral = [{ x: 1.8 * k, y: -0.95 * k, t: 0.69, h: 0.9 * k, r: 1.6 * k, tc: 0.7 * k, sw: 0.7 * k, cant: 15 }];
          P.noz.push({ x: 1.2 * k, y: -0.36 * k, z: zf(0.862), r: 0.48 * k, len: 2.5 }, { x: -1.2 * k, y: -0.36 * k, z: zf(0.862), r: 0.48 * k, len: 2.5 });
          P.intakes.push({ x: 1.2 * k, y: -0.55 * k, z: zf(0.39) - 0.1, l: 0.2, w: 0.92 * k, h: 1.0 * k, pair: 1, rect: 1 });
          P.canopy = canopy(0.15, 0.33, 0.9, 0.88); P.canopy.dome = 1.0; P.canopy.flow = 1.6; // фонарь плавно переходит в гаргрот
          P.tipPods = { l: L * 0.16, r: 0.2 * k }; // контейнеры РЭБ «Хибины» на законцовках
          P.irst = { x: 0.18 * k, z: zf(0.16), r: 0.17 * k };
          P.gearX = 2.3 * k; W = 1.5 * k; H = 1.4 * k; P.noseT = 0.12; P.nac = { x: 1.2 * k, w: 0.95 * k, h: 1.0 * k, y: -0.55 * k };
          P.noPitot = 1; // у Су-35С нет носовой штанги ПВД — радар «Ирбис» под чистым обтекателем
          break;
        }
        if (m.su35) // Су-35: опущенный нос, высокий «горб» за кабиной, толстая хвостовая балка
          C.push(comp(0, 2.2, 0, [[0, 0.03, -0.3, 0.03, 0.03], [0.03, 0.24, -0.22, 0.24, 0.24], [0.07, 0.4, -0.12, 0.4, 0.4], [0.12, 0.52, -0.02, 0.52, 0.52], [0.17, 0.62, 0.06, 0.64, 0.6],
            [0.23, 0.7, 0.1, 0.82, 0.62], [0.3, 0.76, 0.12, 0.94, 0.6], [0.38, 0.77, 0.12, 0.9, 0.52], [0.48, 0.72, 0.12, 0.72, 0.46], [0.6, 0.62, 0.1, 0.54, 0.4], [0.72, 0.52, 0.08, 0.42, 0.36],
            [0.86, 0.45, 0.05, 0.34, 0.32], [0.98, 0.4, 0.03, 0.3, 0.3], [1.07, 0.16, 0.03, 0.16, 0.16]]));
        else C.push(comp(0, 2.2, 0, [[0, 0.02, -0.05, 0.02, 0.02], [0.04, 0.28, 0, 0.28, 0.28], [0.1, 0.5, 0.08, 0.5, 0.5], [0.17, 0.62, 0.15, 0.62, 0.6], [0.24, 0.7, 0.2, 0.74, 0.62],
          [0.32, 0.74, 0.2, 0.78, 0.6], [0.42, 0.72, 0.2, 0.68, 0.5], [0.55, 0.6, 0.2, 0.5, 0.4], [0.7, 0.5, 0.15, 0.36, 0.35], [0.85, 0.42, 0.1, 0.3, 0.3], [0.98, 0.34, 0.1, 0.25, 0.25], [1.06, 0.12, 0.1, 0.12, 0.12]]));
        C.push(comp(0, 3, 0.55, [[0.19, 0.55, 0.15, 0.1, 0.1], [0.27, 1.0, 0.12, 0.15, 0.12], [0.35, 1.6, 0.1, 0.2, 0.15], [0.44, 2.25, 0.08, 0.26, 0.2], [0.6, 2.3, 0.05, 0.3, 0.25], [0.78, 2.0, 0.05, 0.28, 0.25], [0.9, 1.5, 0.05, 0.2, 0.2], [0.97, 0.8, 0.05, 0.15, 0.15]]));
        var nx = m.su35 ? 1.38 : 1.1;
        if (m.su35) C.push(comp(nx, 2.8, 0, [[0.355, 0.5, -0.62, 0.58, 0.58], [0.37, 0.6, -0.62, 0.66, 0.64], [0.52, 0.64, -0.56, 0.66, 0.6], [0.72, 0.64, -0.46, 0.62, 0.58], [0.9, 0.62, -0.36, 0.58, 0.58], [0.97, 0.58, -0.34, 0.56, 0.56]]));
        else C.push(comp(1.1, 2.8, 0, [[0.38, 0.46, -0.6, 0.52, 0.52], [0.395, 0.55, -0.6, 0.6, 0.6], [0.55, 0.58, -0.55, 0.62, 0.58], [0.75, 0.58, -0.45, 0.58, 0.55], [0.92, 0.55, -0.35, 0.52, 0.52], [0.97, 0.5, -0.33, 0.48, 0.48]]));
        C.push(comp(1.95, 2.4, 0, [[0.6, 0.06, 0.05, 0.06, 0.06], [0.68, 0.22, 0.05, 0.22, 0.25], [0.95, 0.2, 0.05, 0.2, 0.2], [1.02, 0.05, 0.05, 0.06, 0.06]]));
        P.wing = wing(2.3, 0.05, 0.42, 4.6, 1.3, 42, -2.5, 0.05);
        var bo = m.su35 ? 0.3 : 0; // Су-35: двигатели разнесены шире, кили и стабилизаторы на балках снаружи гондол
        P.ht = tail(2.05 + bo, 0, 0.84, 3.0 - bo * 0.5, 3.0, 1.0, 45, -2);
        P.vt.push(fin(1.65 + bo, 0.3, 0.70, 3.1, 2.8, 1.2, 40, 0, 1));
        P.ventral = [{ x: (1.4 + bo) * k, y: -0.95 * k, t: 0.72, h: 0.9 * k, r: 1.6 * k, tc: 0.7 * k, sw: 0.7 * k, cant: 15 }];
        var nr = m.su35 ? 0.56 : 0.48;
        P.noz.push({ x: nx * k, y: -0.35 * k, z: zf(0.98), r: nr * k }, { x: -nx * k, y: -0.35 * k, z: zf(0.98), r: nr * k });
        P.intakes.push({ x: nx * k, y: -0.62 * k, z: zf(m.su35 ? 0.355 : 0.38) - 0.1, l: 0.2, w: (m.su35 ? 1.1 : 0.95) * k, h: (m.su35 ? 1.18 : 1.0) * k, pair: 1, rect: 1 });
        P.canopy = m.su35 ? canopy(0.165, 0.32, 1.0, 1.25) : canopy(0.17, m.tandem ? 0.38 : 0.33, 0.95, 1.15);
        if (m.su35) P.tipPods = { l: L * 0.16, r: 0.2 * k }; // контейнеры РЭБ «Хибины» на законцовках
        if (m.canard) P.cn = { o: V(0.75 * k, 0.15 * k, zf(0.3)), s: 1.65 * k, sw: 1.3 * k, r: 1.7 * k, t: 0.6 * k };
        P.irst = { x: 0.18 * k, z: zf(0.165), r: 0.17 * k };
        P.gearX = (2.0 + bo) * k; W = 1.5 * k; H = 1.4 * k; P.noseT = 0.12; P.nac = { x: nx * k, w: 1.1 * k, h: 1.1 * k, y: -0.6 * k };
        break;
      case 'raptor':
        C.push(comp(0, 1.5, 0, [[0, 0.02, 0, 0.02, 0.02], [0.05, 0.3, 0, 0.2, 0.2], [0.12, 0.55, 0.02, 0.38, 0.32], [0.2, 0.72, 0.05, 0.55, 0.4], [0.3, 0.8, 0.08, 0.66, 0.45],
          [0.42, 0.75, 0.08, 0.6, 0.45], [0.6, 0.6, 0.05, 0.45, 0.4], [0.8, 0.5, 0, 0.35, 0.35]]));
        C.push(comp(1.05, 4, 0, [[0.28, 0.4, -0.1, 0.58, 0.58], [0.3, 0.45, -0.1, 0.62, 0.62], [0.45, 0.5, -0.05, 0.58, 0.55], [0.6, 0.5, 0, 0.5, 0.45], [0.72, 0.3, 0, 0.3, 0.3]]));
        C.push(comp(0, 1.6, 0.7, [[0.3, 0.9, 0, 0.3, 0.25], [0.4, 1.9, 0, 0.5, 0.35], [0.6, 2.1, 0, 0.55, 0.4], [0.85, 1.9, 0, 0.5, 0.4], [0.95, 1.6, 0, 0.4, 0.35], [1, 1.3, 0, 0.3, 0.3]]));
        C.push(comp(0.6, 3, 0, [[0.7, 0.5, 0, 0.45, 0.45], [0.95, 0.5, 0, 0.42, 0.42], [1, 0.48, 0, 0.38, 0.38]]));
        P.wing = wing(1.9, 0, 0.40, 6.2, 1.2, 42, -3, 0.04);
        P.ht = tail(1.6, 0, 0.86, 2.9, 3.0, 0.9, 42, 0);
        P.vt.push(fin(1.35, 0.4, 0.67, 2.5, 2.9, 1.1, 23, 28, 1));
        P.noz.push({ x: 0.6 * k, y: 0, z: zf(1), r: 0.42 * k, sq: 1 }, { x: -0.6 * k, y: 0, z: zf(1), r: 0.42 * k, sq: 1 });
        P.intakes.push({ x: 1.05 * k, y: -0.1 * k, z: zf(0.28) - 0.1, l: 0.2, w: 0.8 * k, h: 1.1 * k, pair: 1, rect: 1 });
        P.canopy = canopy(0.12, 0.32, 1.0, 1.15, 1);
        P.gearX = 1.5 * k; W = 2.2 * k; H = 1.1 * k; P.noseT = 0.0;
        break;
      case 'f16':
        C.push(comp(0, 2.0, 0, [[0, 0.02, 0, 0.02, 0.02], [0.03, 0.17, 0, 0.17, 0.17], [0.08, 0.32, 0, 0.32, 0.32], [0.14, 0.44, 0.02, 0.44, 0.42], [0.2, 0.52, 0.05, 0.55, 0.48], [0.28, 0.58, 0.05, 0.62, 0.55],
          [0.4, 0.62, 0.05, 0.62, 0.6], [0.6, 0.62, 0.05, 0.6, 0.6], [0.8, 0.58, 0.05, 0.56, 0.56], [0.92, 0.52, 0.03, 0.5, 0.5], [1, 0.48, 0, 0.46, 0.46]]));
        C.push(comp(0, 2.5, 0, [[0.26, 0.05, 0.45, 0.05, 0.1], [0.32, 0.38, 0.45, 0.32, 0.2], [0.55, 0.36, 0.45, 0.25, 0.2], [0.75, 0.2, 0.4, 0.15, 0.2], [0.8, 0.05, 0.4, 0.03, 0.05]]));
        C.push(comp(0, 3, 0.6, [[0.18, 0.55, -0.05, 0.12, 0.1], [0.3, 0.9, -0.05, 0.18, 0.13], [0.42, 1.35, -0.05, 0.22, 0.15], [0.55, 1.45, -0.05, 0.22, 0.15], [0.7, 1.3, -0.05, 0.2, 0.15], [0.78, 0.9, -0.05, 0.16, 0.12], [0.85, 0.6, -0.05, 0.12, 0.1]]));
        C.push(comp(0, 2.6, 0, [[0.27, 0.48, -0.78, 0.34, 0.34], [0.29, 0.52, -0.74, 0.4, 0.4], [0.45, 0.48, -0.55, 0.45, 0.42], [0.58, 0.35, -0.3, 0.4, 0.35], [0.66, 0.05, -0.1, 0.1, 0.1]]));
        P.wing = wing(1.1, -0.05, 0.42, 4.4, 1.05, 40, 0, 0.045);
        P.ht = tail(0.5, -0.05, 0.83, 2.3 * (m.span / 9.4), 2.5, 0.85, 40, -10);
        P.vt.push(fin(0, 0.55, 0.62, 2.6, 3.3, 1.15, 47));
        P.ventral = [{ x: 0.45 * k, y: -0.4 * k, t: 0.78, h: 0.55 * k, r: 1.2 * k, tc: 0.6 * k, sw: 0.5 * k, cant: 15 }];
        P.noz.push({ x: 0, y: 0, z: zf(1), r: 0.46 * k });
        P.intakes.push({ x: 0, y: -0.78 * k, z: zf(0.27) - 0.1, l: 0.2, w: 0.92 * k, h: 0.62 * k, round: 1 });
        P.canopy = canopy(0.12, 0.35, 0.92, 1.15);
        P.gearX = 1.2 * k; W = 1.25 * k; H = 1.25 * k; P.noseT = 0.11;
        break;
    }
    if ({ raptor: 1, f35: 1, su57: 1, j20: 1 }[a]) P.stealth = 1;
    P.W = W; P.H = H; P.st = [{ y: C[0].K[0][2], t: 0 }];
    return true;
  }

  // ---------- архетипы ----------
  // Возвращают описание: stations, панели, гондолы и т.д. Всё в метрах.
  function arche(m) {
    var L = m.L, S = m.span / 2, a = m.a;
    var P = { L: L, parts: [], noz: [], intakes: [], pods: [], props: [], canopy: null, windows: null, gear: null, vt: [], hard: [], vg: null, bay: null, flame: [] };
    var zf = function (f) { return L / 2 - f * L; }; // позиция по доле длины от носа
    P.zf = zf;
    if (sculpt(m, P, zf)) return P;
    var W, H;
    switch (a) {
      case 'f16':
        W = L * 0.075; H = L * 0.085;
        P.st = stations(L, W, H, { n: 0.22, tf: 0.12, ts: 0.75, wf: 0.7, hf: 0.75, noseRole: 'n' });
        P.wing = { o: V(W * 0.4, -H * 0.05, zf(0.43)), s: S - W * 0.4, sw: (S - W * 0.4) * 0.8, r: L * 0.3, t: L * 0.07, th: 0.35, d: 0 };
        P.lerx = { o: V(W * 0.35, -H * 0.05, zf(0.24)), s: W * 0.4, sw: L * 0.19, r: L * 0.2, t: L * 0.02 };
        P.ht = { o: V(W * 0.35, -H * 0.05, zf(0.83)), s: S * 0.55, sw: S * 0.35, r: L * 0.13, t: L * 0.05, d: -8 };
        P.vt.push({ o: V(0, H * 0.4, zf(0.68)), h: L * 0.2, sw: L * 0.16, r: L * 0.2, t: L * 0.07, cant: 0 });
        P.noz.push({ x: 0, y: 0, z: zf(1), r: W * 0.42 });
        P.intakes.push({ x: 0, y: -H * 0.55, z: zf(0.37), w: W * 0.75, h: H * 0.5, l: L * 0.22, chin: 1 });
        P.canopy = { z: zf(0.2), l: L * 0.17, w: W * 0.62, h: H * 0.5, y: H * 0.35 };
        break;
      case 'eagle':
        W = L * 0.1; H = L * 0.075;
        P.st = stations(L, W * 0.55, H, { n: 0.22, tf: 0.1, ts: 0.8, wf: 0.8, wr: 1.6, hf: 0.9, noseRole: 'n' });
        P.body = { w: W * 1.3, h: H * 0.7, z1: zf(0.3), z2: zf(1), y: -H * 0.1 };
        P.wing = { o: V(W * 0.6, 0, zf(0.42)), s: S - W * 0.6, sw: (S - W * 0.6) * 0.62, r: L * 0.3, t: L * 0.09, th: 0.4, d: -1 };
        P.ht = { o: V(W * 0.6, -H * 0.05, zf(0.86)), s: S * 0.42, sw: S * 0.3, r: L * 0.13, t: L * 0.06, d: 0 };
        P.vt.push({ o: V(W * 0.45, H * 0.3, zf(0.76)), h: L * 0.16, sw: L * 0.1, r: L * 0.16, t: L * 0.07, cant: 0, pair: 1 });
        P.noz.push({ x: W * 0.32, y: -H * 0.05, z: zf(1), r: W * 0.26 }, { x: -W * 0.32, y: -H * 0.05, z: zf(1), r: W * 0.26 });
        P.intakes.push({ x: W * 0.62, y: -H * 0.05, z: zf(0.36), w: W * 0.5, h: H * 0.85, l: L * 0.18, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.18), l: L * (m.tandem ? 0.2 : 0.13), w: W * 0.4, h: H * 0.55, y: H * 0.35 };
        if (m.cft) P.cft = 1;
        break;
      case 'hornet':
        W = L * 0.08; H = L * 0.08;
        P.st = stations(L, W, H, { n: 0.22, tf: 0.12, ts: 0.85, wf: 0.75, wr: 1.25, noseRole: 'n' });
        P.wing = { o: V(W * 0.55, -H * 0.05, zf(0.45)), s: S - W * 0.55, sw: (S - W * 0.55) * 0.38, r: L * 0.24, t: L * 0.1, th: 0.35, d: -2 };
        P.lerx = { o: V(W * 0.4, 0, zf(0.2)), s: W * 0.5, sw: L * 0.24, r: L * 0.25, t: L * 0.02 };
        P.ht = { o: V(W * 0.6, -H * 0.05, zf(0.86)), s: S * 0.38, sw: S * 0.25, r: L * 0.12, t: L * 0.06, d: -2 };
        P.vt.push({ o: V(W * 0.5, H * 0.35, zf(0.66)), h: L * 0.17, sw: L * 0.1, r: L * 0.15, t: L * 0.07, cant: 20, pair: 1 });
        P.noz.push({ x: W * 0.3, y: 0, z: zf(1), r: W * 0.28 }, { x: -W * 0.3, y: 0, z: zf(1), r: W * 0.28 });
        P.intakes.push({ x: W * 0.55, y: -H * 0.3, z: zf(0.43), w: W * 0.4, h: H * 0.5, l: L * 0.15, pair: 1 });
        P.canopy = { z: zf(0.2), l: L * (m.tandem ? 0.2 : 0.14), w: W * 0.6, h: H * 0.5, y: H * 0.38 };
        break;
      case 'raptor':
        W = L * 0.1; H = L * 0.065;
        P.st = stations(L, W, H, { n: 0.26, tf: 0.1, ts: 0.8, wf: 0.6, wr: 1.25, fb: 0.6, noseRole: 'b' }); P.sides = 10;
        P.wing = { o: V(W * 0.45, 0, zf(0.38)), s: S - W * 0.45, sw: (S - W * 0.45) * 0.85, r: L * 0.42, t: L * 0.05, th: 0.35, d: 0 };
        P.ht = { o: V(W * 0.5, 0, zf(0.86)), s: S * 0.42, sw: S * 0.4, r: L * 0.16, t: L * 0.04, d: 0 };
        P.vt.push({ o: V(W * 0.55, H * 0.4, zf(0.68)), h: L * 0.15, sw: L * 0.12, r: L * 0.18, t: L * 0.06, cant: 27, pair: 1 });
        P.noz.push({ x: W * 0.28, y: 0, z: zf(1), r: W * 0.22, sq: 1 }, { x: -W * 0.28, y: 0, z: zf(1), r: W * 0.22, sq: 1 });
        P.intakes.push({ x: W * 0.55, y: -H * 0.05, z: zf(0.36), w: W * 0.45, h: H * 0.9, l: L * 0.2, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.2), l: L * 0.16, w: W * 0.4, h: H * 0.6, y: H * 0.4, gold: 1 };
        if (m.kf21) { P.vt[0].cant = 18; P.wing.sw *= 0.8; }
        break;
      case 'f35':
        W = L * 0.11; H = L * 0.09;
        P.st = stations(L, W, H, { n: 0.24, tf: 0.15, ts: 0.6, wf: 0.6, hf: 0.8, fb: 0.7 }); P.sides = 10;
        P.wing = { o: V(W * 0.45, 0, zf(0.45)), s: S - W * 0.45, sw: (S - W * 0.45) * 0.6, r: L * 0.32, t: L * 0.07, th: 0.4, d: 0 };
        P.ht = { o: V(W * 0.35, 0, zf(0.86)), s: S * 0.45, sw: S * 0.35, r: L * 0.14, t: L * 0.05, d: 0 };
        P.vt.push({ o: V(W * 0.4, H * 0.4, zf(0.72)), h: L * 0.15, sw: L * 0.1, r: L * 0.15, t: L * 0.07, cant: 25, pair: 1 });
        if (m.twinEng) P.noz.push({ x: W * 0.2, y: 0, z: zf(1), r: W * 0.18 }, { x: -W * 0.2, y: 0, z: zf(1), r: W * 0.18 });
        else P.noz.push({ x: 0, y: 0, z: zf(1), r: W * 0.3 });
        P.intakes.push({ x: W * 0.5, y: H * 0.05, z: zf(0.35), w: W * 0.35, h: H * 0.6, l: L * 0.15, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.22), l: L * 0.17, w: W * 0.36, h: H * 0.55, y: H * 0.42 };
        break;
      case 'su57':
        W = L * 0.12; H = L * 0.05;
        P.st = stations(L, W * 0.5, H * 1.2, { n: 0.24, tf: 0.1, ts: 0.6, wf: 1, hf: 0.9, noseRole: 'b' }); P.sides = 10;
        P.body = { w: W * 1.2, h: H * 0.8, z1: zf(0.34), z2: zf(0.92), y: -H * 0.1 };
        P.wing = { o: V(W * 0.6, 0, zf(0.38)), s: S - W * 0.6, sw: (S - W * 0.6) * 0.8, r: L * 0.36, t: L * 0.06, th: 0.35, d: 0 };
        P.lerx = { o: V(W * 0.4, 0, zf(0.24)), s: W * 0.55, sw: L * 0.12, r: L * 0.15, t: L * 0.03 };
        P.ht = { o: V(W * 0.7, 0, zf(0.86)), s: S * 0.4, sw: S * 0.35, r: L * 0.14, t: L * 0.05, d: 0 };
        P.vt.push({ o: V(W * 0.55, H * 0.3, zf(0.75)), h: L * 0.12, sw: L * 0.08, r: L * 0.13, t: L * 0.06, cant: 26, pair: 1 });
        P.noz.push({ x: W * 0.45, y: -H * 0.1, z: zf(0.96), r: W * 0.17 }, { x: -W * 0.45, y: -H * 0.1, z: zf(0.96), r: W * 0.17 });
        P.intakes.push({ x: W * 0.45, y: -H * 0.6, z: zf(0.38), w: W * 0.36, h: H * 0.8, l: L * 0.12, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.18), l: L * 0.16, w: W * 0.32, h: H * 0.9, y: H * 0.5 };
        break;
      case 'flanker':
      case 'fulcrum':
        var fl = a === 'flanker';
        W = L * (fl ? 0.07 : 0.075); H = L * 0.08;
        P.st = stations(L, W, H, { n: m.su34 ? 0.2 : 0.24, tf: 0.12, ts: 0.6, wf: m.su34 ? 1.15 : 0.8, hf: 0.8, droop: m.su34 ? 0.15 : 0.1, noseRole: 'n' });
        P.nac = { x: W * (fl ? 0.95 : 0.85), w: W * 0.8, h: H * 0.75, z1: zf(0.38), z2: zf(0.93), y: -H * 0.35 };
        P.wing = { o: V(W * 0.6, 0, zf(0.45)), s: S - W * 0.6, sw: (S - W * 0.6) * 0.75, r: L * 0.24, t: L * 0.06, th: 0.35, d: -2 };
        P.lerx = { o: V(W * 0.45, 0, zf(0.22)), s: W * 0.7, sw: L * 0.2, r: L * 0.24, t: L * 0.02 };
        P.ht = { o: V(W * 1.3, -H * 0.25, zf(0.86)), s: S * 0.42, sw: S * 0.3, r: L * 0.13, t: L * 0.05, d: 0 };
        P.vt.push({ o: V(W * (fl ? 1.05 : 0.95), H * 0.15, zf(0.72)), h: L * 0.16, sw: L * 0.12, r: L * 0.15, t: L * 0.06, cant: fl ? 0 : 9, pair: 1 });
        P.noz.push({ x: P.nac.x, y: P.nac.y, z: zf(0.97), r: P.nac.w * 0.42 }, { x: -P.nac.x, y: P.nac.y, z: zf(0.97), r: P.nac.w * 0.42 });
        P.intakes.push({ x: P.nac.x, y: P.nac.y - H * 0.05, z: zf(0.43), w: P.nac.w * 1.05, h: P.nac.h * 1.05, l: L * 0.1, pair: 1, rake: 1 });
        P.canopy = { z: zf(m.su34 ? 0.15 : 0.2), l: L * (m.tandem ? 0.17 : 0.12), w: W * (m.su34 ? 1.0 : 0.6), h: H * 0.55, y: H * 0.38 };
        if (m.canard) P.cn = { o: V(W * 0.5, 0, zf(0.27)), s: S * 0.25, sw: S * 0.18, r: L * 0.06, t: L * 0.025 };
        P.stinger = 1;
        break;
      case 'delta':
        W = L * 0.075; H = L * 0.09;
        P.st = stations(L, W, H, { n: 0.24, tf: 0.12, ts: 0.75, wf: 0.65, noseRole: 'n' });
        P.wing = { o: V(W * 0.4, -H * 0.1, zf(0.38)), s: S - W * 0.4, sw: (S - W * 0.4) * 1.15, r: L * 0.52, t: L * 0.05, th: 0.35, d: 0 };
        P.vt.push({ o: V(0, H * 0.4, zf(0.67)), h: L * 0.18, sw: L * 0.18, r: L * 0.24, t: L * 0.07, cant: 0 });
        if (m.twin) P.noz.push({ x: W * 0.27, y: 0, z: zf(1), r: W * 0.27 }, { x: -W * 0.27, y: 0, z: zf(1), r: W * 0.27 });
        else P.noz.push({ x: 0, y: 0, z: zf(1), r: W * 0.4 });
        if (m.chin) P.intakes.push({ x: 0, y: -H * 0.55, z: zf(0.36), w: W * 0.9, h: H * 0.5, l: L * 0.18, chin: 1 });
        else P.intakes.push({ x: W * 0.55, y: -H * 0.05, z: zf(0.34), w: W * 0.35, h: H * 0.6, l: L * 0.17, pair: 1, round: 1 });
        if (m.canard) P.cn = { o: V(W * 0.45, H * (m.chin ? 0 : 0.15), zf(0.3)), s: S * 0.35, sw: S * 0.25, r: L * 0.1, t: L * 0.035 };
        P.canopy = { z: zf(0.2), l: L * 0.16, w: W * 0.6, h: H * 0.5, y: H * 0.38 };
        break;
      case 'j20':
        W = L * 0.08; H = L * 0.075;
        P.st = stations(L, W, H, { n: 0.24, tf: 0.12, ts: 0.8, wf: 0.6, wr: 1.3, fb: 0.6 }); P.sides = 10;
        P.wing = { o: V(W * 0.5, 0, zf(0.5)), s: S - W * 0.5, sw: (S - W * 0.5) * 1.0, r: L * 0.42, t: L * 0.05, th: 0.3, d: 0 };
        P.cn = { o: V(W * 0.5, H * 0.1, zf(0.3)), s: S * 0.38, sw: S * 0.35, r: L * 0.1, t: L * 0.03 };
        P.vt.push({ o: V(W * 0.55, H * 0.35, zf(0.78)), h: L * 0.12, sw: L * 0.1, r: L * 0.13, t: L * 0.05, cant: 20, pair: 1 });
        P.noz.push({ x: W * 0.3, y: 0, z: zf(1), r: W * 0.26 }, { x: -W * 0.3, y: 0, z: zf(1), r: W * 0.26 });
        P.intakes.push({ x: W * 0.55, y: 0, z: zf(0.32), w: W * 0.4, h: H * 0.8, l: L * 0.16, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.18), l: L * 0.14, w: W * 0.5, h: H * 0.55, y: H * 0.4, gold: 1 };
        break;
      case 'mig25':
        W = L * 0.1; H = L * 0.075;
        P.st = stations(L, W * 0.55, H, { n: 0.2, tf: 0.1, ts: 0.9, wf: 0.8, wr: 1.8, noseRole: 'n' });
        P.body = { w: W * 1.4, h: H * 0.9, z1: zf(0.27), z2: zf(1), y: -H * 0.05 };
        P.wing = { o: V(W * 0.7, H * 0.25, zf(0.5)), s: S - W * 0.7, sw: (S - W * 0.7) * 0.6, r: L * 0.25, t: L * 0.07, th: 0.35, d: -4 };
        P.ht = { o: V(W * 0.7, 0, zf(0.88)), s: S * 0.45, sw: S * 0.3, r: L * 0.11, t: L * 0.05, d: 0 };
        P.vt.push({ o: V(W * 0.5, H * 0.4, zf(0.76)), h: L * 0.18, sw: L * 0.12, r: L * 0.15, t: L * 0.07, cant: 8, pair: 1 });
        P.noz.push({ x: W * 0.35, y: 0, z: zf(1), r: W * 0.33 }, { x: -W * 0.35, y: 0, z: zf(1), r: W * 0.33 });
        P.intakes.push({ x: W * 0.72, y: 0, z: zf(0.3), w: W * 0.45, h: H * 1.0, l: L * 0.08, pair: 1, rake: 1 });
        P.canopy = { z: zf(0.16), l: L * (m.m31 ? 0.18 : 0.1), w: W * 0.4, h: H * 0.5, y: H * 0.35 };
        break;
      case 'vg':
        var sub = m.vgSub;
        W = L * (sub === 'b1' ? 0.07 : sub === 'tu160' ? 0.065 : sub === 'tu22' ? 0.07 : 0.085); H = L * (sub === 'b1' || sub === 'tu160' ? 0.07 : 0.085);
        P.st = stations(L, W, H, { n: sub === 'tu22' ? 0.18 : 0.22, tf: 0.15, ts: sub === 'b1' || sub === 'tu160' || sub === 'tu22' ? 0.35 : 0.75, wf: 0.8, hf: 0.75, droop: sub === 'su24' || sub === 'mig27' ? 0.25 : 0.05, noseRole: 'n' });
        var gl = sub === 'b1' || sub === 'tu160' ? 0.22 : sub === 'tu22' ? 0.18 : 0.15;
        P.glove = { o: V(W * 0.45, H * 0.15, zf(0.3)), s: S * gl, sw: S * gl * 1.4, r: L * 0.36, t: L * 0.25 };
        var pivX = W * 0.45 + S * gl;
        P.vg = { pivot: V(pivX, H * 0.15, zf(0.3) - S * gl * 1.4 - L * 0.03), s: S - pivX, r: L * 0.15, t: L * 0.06, th: 0.4 };
        P.vt.push({ o: V(0, H * 0.4, zf(0.68)), h: L * (sub === 'tu22' || sub === 'tu160' ? 0.2 : sub === 'b1' ? 0.17 : 0.2), sw: L * 0.15, r: L * 0.24, t: L * 0.09, cant: 0 });
        P.ht = { o: V(W * 0.4, sub === 'b1' ? H * 0.3 : 0, zf(0.86)), s: S * (sub === 'b1' || sub === 'tu160' ? 0.32 : 0.45), sw: S * 0.3, r: L * 0.13, t: L * 0.06, d: 0 };
        if (sub === 'tu160') P.ht.o = V(0, H * 0.4 + L * 0.12, zf(0.86));
        if (sub === 'f14') { P.vt = [{ o: V(W * 0.55, H * 0.35, zf(0.72)), h: L * 0.17, sw: L * 0.12, r: L * 0.2, t: L * 0.08, cant: 8, pair: 1 }]; P.ht.o = V(W * 0.55, 0, zf(0.88)); }
        P.canopy = { z: zf(0.17), l: L * 0.12, w: W * (sub === 'su24' || sub === 'f111' ? 0.85 : 0.55), h: H * 0.5, y: H * 0.38 };
        if (sub === 'b1' || sub === 'tu160') {
          P.canopy = null; P.windows = { z: zf(0.1), y: H * 0.25 };
          P.pods.push({ x: W * 1.0, y: -H * 0.55, z: zf(0.68), r: L * 0.022, len: L * 0.28, n: 2, sep: L * 0.04, box: 1 });
          P.bay = { z: zf(0.45), l: L * 0.3, w: W * 0.7 };
        } else if (sub === 'tu22') {
          P.canopy = null; P.windows = { z: zf(0.1), y: H * 0.25 };
          P.intakes.push({ x: W * 0.6, y: H * 0.2, z: zf(0.35), w: W * 0.45, h: H * 0.9, l: L * 0.18, pair: 1, rake: 1 });
          P.noz.push({ x: W * 0.22, y: 0, z: zf(1), r: W * 0.2 }, { x: -W * 0.22, y: 0, z: zf(1), r: W * 0.2 });
          P.bay = { z: zf(0.5), l: L * 0.2, w: W * 0.7 };
        } else if (sub === 'mig27') {
          P.noz.push({ x: 0, y: 0, z: zf(1), r: W * 0.38 });
          P.intakes.push({ x: W * 0.55, y: 0, z: zf(0.36), w: W * 0.4, h: H * 0.8, l: L * 0.18, pair: 1, rake: 1 });
        } else {
          P.noz.push({ x: W * 0.25, y: 0, z: zf(1), r: W * 0.24 }, { x: -W * 0.25, y: 0, z: zf(1), r: W * 0.24 });
          P.intakes.push({ x: W * 0.58, y: 0, z: zf(0.36), w: W * 0.4, h: H * 0.8, l: L * 0.18, pair: 1, rake: 1 });
        }
        break;
      case 'a10':
        W = L * 0.085; H = L * 0.1;
        P.st = stations(L, W, H, { n: 0.12, tf: 0.3, ts: 0.3, wf: 0.8, hf: 0.9, noseRole: 'b' });
        P.wing = { o: V(W * 0.4, -H * 0.3, zf(0.4)), s: S - W * 0.4, sw: 0.4, r: L * 0.17, t: L * 0.11, th: 0.5, d: 5 };
        P.ht = { o: V(W * 0.1, 0, zf(0.88)), s: S * 0.38, sw: 0.1, r: L * 0.11, t: L * 0.1, d: 0 };
        P.a10tail = 1;
        P.pods.push({ x: W * 0.95, y: H * 0.55, z: zf(0.7), r: L * 0.038, len: L * 0.2, n: 1, fan: 1 });
        P.canopy = { z: zf(0.12), l: L * 0.1, w: W * 0.6, h: H * 0.45, y: H * 0.38 };
        P.gunBarrel = 1;
        break;
      case 'su25':
        W = L * 0.075; H = L * 0.09;
        P.st = stations(L, W, H, { n: 0.18, tf: 0.2, ts: 0.4, wf: 0.75, noseRole: 'b' });
        P.nac = { x: W * 0.9, w: W * 0.75, h: H * 0.75, z1: zf(0.33), z2: zf(0.82), y: 0 };
        P.wing = { o: V(W * 1.2, H * 0.2, zf(0.43)), s: S - W * 1.2, sw: (S - W * 1.2) * 0.35, r: L * 0.2, t: L * 0.09, th: 0.45, d: -2 };
        P.ht = { o: V(W * 0.3, H * 0.1, zf(0.88)), s: S * 0.33, sw: S * 0.15, r: L * 0.1, t: L * 0.06, d: 5 };
        P.vt.push({ o: V(0, H * 0.4, zf(0.75)), h: L * 0.18, sw: L * 0.1, r: L * 0.17, t: L * 0.07, cant: 0 });
        P.noz.push({ x: P.nac.x, y: 0, z: zf(0.84), r: P.nac.w * 0.38 }, { x: -P.nac.x, y: 0, z: zf(0.84), r: P.nac.w * 0.38 });
        P.intakes.push({ x: P.nac.x, y: 0, z: zf(0.36), w: P.nac.w * 1.05, h: P.nac.h * 1.05, l: L * 0.06, pair: 1 });
        P.canopy = { z: zf(0.15), l: L * 0.1, w: W * 0.6, h: H * 0.42, y: H * 0.36 };
        P.tipPods = { l: L * 0.17, r: 0.24 }; // гондолы расщепляющихся тормозных щитков на законцовках
        break;
      case 'harrier':
        W = L * 0.09; H = L * 0.1;
        P.st = stations(L, W, H, { n: 0.2, tf: 0.3, ts: 0.3, wf: 0.6, noseRole: 'n' });
        P.wing = { o: V(W * 0.4, H * 0.42, zf(0.42)), s: S - W * 0.4, sw: (S - W * 0.4) * 0.55, r: L * 0.24, t: L * 0.08, th: 0.4, d: -12 };
        P.ht = { o: V(W * 0.2, H * 0.1, zf(0.9)), s: S * 0.4, sw: S * 0.3, r: L * 0.1, t: L * 0.05, d: -12 };
        P.vt.push({ o: V(0, H * 0.4, zf(0.76)), h: L * 0.18, sw: L * 0.12, r: L * 0.15, t: L * 0.06, cant: 0 });
        P.intakes.push({ x: W * 0.6, y: H * 0.1, z: zf(0.28), w: W * 0.5, h: H * 0.8, l: L * 0.15, pair: 1, round: 1 });
        P.harrierNoz = 1;
        P.canopy = { z: zf(0.17), l: L * 0.12, w: W * 0.55, h: H * 0.5, y: H * 0.42 };
        break;
      case 'f117':
        W = L * 0.14; H = L * 0.07;
        P.st = stations(L, W, H, { n: 0.45, np: 1, tf: 0.2, ts: 0.5, wf: 0.8, fb: 0.4 }); P.sides = 4;
        P.wing = { o: V(W * 0.4, 0, zf(0.35)), s: S - W * 0.4, sw: (S - W * 0.4) * 1.45, r: L * 0.4, t: L * 0.1, th: 0.6, d: 0 };
        P.vt.push({ o: V(W * 0.25, H * 0.4, zf(0.82)), h: L * 0.14, sw: L * 0.1, r: L * 0.12, t: L * 0.07, cant: 42, pair: 1 });
        P.noz.push({ x: W * 0.25, y: 0, z: zf(0.98), r: W * 0.12, sq: 1 }, { x: -W * 0.25, y: 0, z: zf(0.98), r: W * 0.12, sq: 1 });
        P.canopy = { z: zf(0.3), l: L * 0.12, w: W * 0.4, h: H * 0.6, y: H * 0.3, facet: 1 };
        P.noFlame = 1;
        break;
      case 'b52': case 'b47': case 'b36': case 'tu95': case 'herc': case 'b707': case 'il76': case 'm50':
        var big = { b52: [0.06, 0.08], b47: [0.065, 0.07], b36: [0.08, 0.08], tu95: [0.065, 0.065], herc: [0.14, 0.14], b707: [0.09, 0.09], il76: [0.13, 0.13], m50: [0.06, 0.065] }[a];
        W = L * big[0]; H = L * big[1];
        var tailUp = a === 'herc' || a === 'il76';
        P.st = stations(L, W, H, { n: a === 'herc' || a === 'il76' ? 0.1 : a === 'm50' ? 0.2 : 0.12, np: 0.45, tf: 0.3, ts: tailUp ? 0.2 : 0.25, wf: 1, hf: 0.95, rise: tailUp ? 0.6 : 0.15, noseRole: 'b' });
        var hiW = a === 'b52' || a === 'b47' || a === 'herc' || a === 'il76' || a === 'm50';
        var swp = { b52: 0.55, b47: 0.6, b36: 0.12, tu95: 0.6, herc: 0.05, b707: 0.6, il76: 0.4, m50: 0.95 }[a];
        var root = { b52: 0.2, b47: 0.18, b36: 0.3, tu95: 0.18, herc: 0.14, b707: 0.2, il76: 0.17, m50: 0.32 }[a];
        var wz = { b52: 0.38, b47: 0.38, b36: 0.4, tu95: 0.4, herc: 0.35, b707: 0.4, il76: 0.38, m50: 0.48 }[a];
        P.wing = { o: V(W * 0.4, hiW ? H * 0.38 : -H * 0.3, zf(wz)), s: S - W * 0.4, sw: (S - W * 0.4) * swp, r: L * root, t: L * root * 0.35, th: a === 'herc' ? 0.9 : 0.8, d: a === 'b52' ? -4 : a === 'il76' ? -3 : 2 };
        var vtH = { b52: 0.22, b47: 0.16, b36: 0.18, tu95: 0.2, herc: 0.25, b707: 0.2, il76: 0.2, m50: 0.16 }[a];
        P.vt.push({ o: V(0, H * 0.35 + (tailUp ? H * 0.3 : 0), zf(0.78)), h: L * vtH, sw: L * 0.12, r: L * 0.18, t: L * 0.08, cant: 0 });
        if (a === 'il76') P.ht = { o: V(0, H * 0.65 + L * vtH, zf(0.92)), s: S * 0.35, sw: S * 0.2, r: L * 0.1, t: L * 0.05, d: -3 };
        else P.ht = { o: V(W * 0.3, H * (tailUp ? 0.6 : 0.2), zf(0.86)), s: S * (a === 'herc' ? 0.32 : 0.3), sw: S * 0.15, r: L * 0.11, t: L * 0.06, d: 0 };
        if (a === 'b47') P.canopy = { z: zf(0.12), l: L * 0.1, w: W * 0.55, h: H * 0.45, y: H * 0.4 };
        else P.windows = { z: zf(0.04), y: H * 0.18 };
        P.bay = { z: zf(0.5), l: L * 0.18, w: W * 0.7 };
        // двигатели
        var wingX = function (f) { return W * 0.4 + (S - W * 0.4) * f; };
        var wingZ = function (f) { return zf(wz) - (S - W * 0.4) * swp * f; };
        var wingY = function (f) { return P.wing.o.y + (S - W * 0.4) * f * Math.tan(P.wing.d * DEG); };
        var podY = hiW ? -1.4 : -1.2;
        if (a === 'b52') { [0.22, 0.45].forEach(function (f) { P.pods.push({ x: wingX(f), y: wingY(f) + podY * 1.5, z: wingZ(f) + L * 0.05, r: L * 0.016, len: L * 0.1, n: 2, sep: L * 0.035, pylon: 1 }); }); }
        else if (a === 'b47') { P.pods.push({ x: wingX(0.25), y: wingY(0.25) - 2.2, z: wingZ(0.25) + L * 0.04, r: L * 0.022, len: L * 0.12, n: 2, sep: L * 0.045, pylon: 1 }); P.pods.push({ x: wingX(0.72), y: wingY(0.72) - 1.6, z: wingZ(0.72) + L * 0.02, r: L * 0.022, len: L * 0.12, n: 1, pylon: 1 }); }
        else if (a === 'b36') { [0.15, 0.3, 0.45].forEach(function (f) { P.props.push({ x: wingX(f), y: wingY(f), z: wingZ(f) - L * root * (1 - f * 0.4) - 0.8, r: L * 0.05, back: 1 }); }); P.pods.push({ x: wingX(0.75), y: wingY(0.75) - 1.6, z: wingZ(0.75), r: L * 0.016, len: L * 0.08, n: 2, sep: L * 0.035, pylon: 1 }); }
        else if (a === 'tu95' || a === 'herc') { [0.22, 0.5].forEach(function (f) { var zz = wingZ(f) + (a === 'tu95' ? L * 0.06 : L * 0.04); P.pods.push({ x: wingX(f), y: wingY(f) - 0.6, z: zz - L * 0.03, r: L * (a === 'herc' ? 0.022 : 0.02), len: L * 0.14, n: 1, prop: 1 }); P.props.push({ x: wingX(f), y: wingY(f) - 0.6, z: zz + L * 0.045, r: L * (a === 'herc' ? 0.07 : 0.06), contra: a === 'tu95' }); }); P.noFlame = 1; }
        else if (a === 'b707' || a === 'il76') { [0.3, 0.55].forEach(function (f) { P.pods.push({ x: wingX(f), y: wingY(f) - (hiW ? 2 : 1.8), z: wingZ(f) + L * 0.04, r: L * 0.022, len: L * 0.1, n: 1, pylon: 1 }); }); P.noFlame = 1; }
        else if (a === 'm50') { P.pods.push({ x: wingX(0.35), y: wingY(0.35) - 1.8, z: wingZ(0.35) + L * 0.02, r: L * 0.018, len: L * 0.12, n: 1, pylon: 1 }); P.pods.push({ x: wingX(1.0), y: wingY(1.0), z: wingZ(1.0) - L * 0.02, r: L * 0.017, len: L * 0.12, n: 1 }); }
        if (a === 'herc') { P.herc = 1; if (m.gunship) P.gunship = 1; }
        if (a === 'b707') P.boom = 1;
        if (a === 'il76') P.windows = { z: zf(0.05), y: H * 0.15, nav: 1 };
        break;
      case 'xb70':
        W = L * 0.05; H = L * 0.05;
        P.st = stations(L, W, H, { n: 0.2, np: 0.5, tf: 0.05, ts: 0.9, wf: 1, noseRole: 'b' });
        P.body = { w: L * 0.09, h: L * 0.045, z1: zf(0.4), z2: zf(1), y: -H * 0.8, wedge: 1 };
        P.wing = { o: V(L * 0.04, -H * 0.4, zf(0.45)), s: S - L * 0.04, sw: (S - L * 0.04) * 1.35, r: L * 0.55, t: L * 0.06, th: 0.6, d: 0, droopTip: 1 };
        P.cn = { o: V(W * 0.45, 0, zf(0.15)), s: L * 0.06, sw: L * 0.04, r: L * 0.06, t: L * 0.03 };
        P.vt.push({ o: V(L * 0.025, 0, zf(0.84)), h: L * 0.1, sw: L * 0.08, r: L * 0.12, t: L * 0.05, cant: 0, pair: 1 });
        for (var i = 0; i < 6; i++) P.noz.push({ x: (i - 2.5) * L * 0.013, y: -H * 0.8, z: zf(1), r: L * 0.0065 });
        P.windows = { z: zf(0.17), y: H * 0.3, small: 1 };
        P.bay = { z: zf(0.6), l: L * 0.15, w: L * 0.05, y: -H * 1.2 };
        break;
      case 'b2': case 'b21':
        P.flying = a;
        W = L * 0.2; H = L * 0.08;
        P.st = null;
        P.canopy = null;
        P.windows = { z: L * 0.28, y: H * 0.75, fw: 1 };
        P.bay = { z: -L * 0.05, l: L * 0.3, w: L * 0.2, y: -H * 0.25 };
        P.noFlame = 1;
        break;
      case 'drone':
        W = L * 0.08; H = L * 0.08;
        P.st = stations(L, W, H, { n: 0.25, tf: 0.3, ts: 0.3 });
        P.wing = { o: V(W * 0.4, H * 0.2, zf(0.45)), s: S - W * 0.4, sw: 0.4, r: L * 0.12, t: L * 0.07, th: 0.2, d: 2 };
        P.vt.push({ o: V(0, H * 0.2, zf(0.9)), h: L * 0.15, sw: 0.6, r: L * 0.1, t: L * 0.06, cant: 45, pair: 1 });
        P.props.push({ x: 0, y: 0, z: zf(1.02), r: L * 0.12, back: 1 });
        P.noFlame = 1;
        break;
      case 'cruise':
        W = L * 0.09; H = L * 0.09;
        P.st = stations(L, W, H, { n: 0.15, tf: 0.1, ts: 0.6 });
        P.wing = { o: V(W * 0.4, 0, zf(0.45)), s: S - W * 0.4, sw: 0.3, r: L * 0.1, t: L * 0.07, th: 0.08, d: 0 };
        P.vt.push({ o: V(0, H * 0.3, zf(0.88)), h: L * 0.1, sw: 0.2, r: L * 0.1, t: L * 0.05, cant: 0 });
        P.noz.push({ x: 0, y: 0, z: zf(1), r: W * 0.3 });
        break;
      case 'balloon':
        P.balloon = 1; P.noFlame = 1;
        break;
    }
    // фюзеляж чуть полнее: силуэт мягче и выразительнее, кабина поднимается вместе с ним
    if (P.st && !P.flying) {
      var fat = L < 30 ? (P.nac ? 1.18 : 1.36) : 1.12;
      if (P.nac && L < 30) { P.nac.x *= 1.3; P.nac.w *= 1.15; P.nac.h *= 1.1; P.noz.forEach(function (n) { if (Math.abs(n.x) > 0.1) { n.x *= 1.3; n.r *= 1.05; } }); P.intakes.forEach(function (it) { it.x *= 1.3 / fat; it.w *= 1.15; it.h *= 1.1; }); if (P.vt) P.vt.forEach(function (v) { v.o.x *= 1.25; }); if (P.ht) P.ht.o.x *= 1.15; }
      P.st.forEach(function (st) { st.w *= fat; st.h *= fat; st.y *= fat; });
      if (L < 30) {
        // несущий фюзеляж: в районе крыла тело расширяется и становится площе, плавно перетекая в наплывы
        var ss = function (a, b, x) { var q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
        P.st.forEach(function (st) {
          if (st.t == null) return;
          st.fb = Math.min(st.fb || 0.85, 0.75);
          if (st.noseRole == null && !P.sides) st.noseRole = 'n';
        });
      }
      var nf = Math.sqrt(fat);
      if (!P.nac && !P.pods.length) P.noz.forEach(function (n) { n.r *= nf; n.x *= fat; n.y *= fat; });
      P.intakes.forEach(function (it) { it.x *= fat; it.y *= fat; it.w *= nf; it.h *= nf; });
      if (P.canopy && H) { P.canopy.y *= fat * 0.9; P.canopy.w *= 1 + (fat - 1) * 0.7; P.canopy.h *= (1 + (fat - 1) * 0.3) * (L < 30 ? 0.8 : 1); P.canopy.l *= (1 + (fat - 1) * 0.3) * (L < 30 ? 1.3 : 1); if (L < 30) P.canopy.z -= L * 0.035; }
    }
    P.W = W; P.H = H;
    return P;
  }

  // ---------- цельный корпус: гладкое объединение тел ----------
  // Фюзеляж, гондолы, воздухозаборники, наплывы и центроплан описываются как набор «тел»,
  // у каждого сечение — суперэллипс. В каждом сечении верхний и нижний контуры тел
  // объединяются мягким максимумом/минимумом, поэтому всё сливается в одну обшивку без швов.
  function smax(a, b, k) { var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; }
  function lerpKeys(K, t) { // K: [[t, v], ...] по возрастанию t
    if (t <= K[0][0]) return K[0][1];
    for (var i = 1; i < K.length; i++) if (t <= K[i][0]) { var a = K[i - 1], b = K[i], q = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * q; }
    return K[K.length - 1][1];
  }
  // гладкая интерполяция ключевых сечений (кубическая, без выбросов за соседние значения)
  function compAt(c, t) {
    var K = c.K, n = K.length;
    if (t < K[0][0] || t > K[n - 1][0]) return null;
    var i = 1; while (i < n - 1 && t > K[i][0]) i++;
    var a = K[i - 1], b = K[i], q = (t - a[0]) / Math.max(1e-6, b[0] - a[0]), pa = K[Math.max(0, i - 2)], pb = K[Math.min(n - 1, i + 1)];
    var h00 = 2 * q * q * q - 3 * q * q + 1, h10 = q * q * q - 2 * q * q + q, h01 = -2 * q * q * q + 3 * q * q, h11 = q * q * q - q * q, dt = b[0] - a[0];
    var v = [];
    for (var j = 1; j <= 4; j++) {
      var m0 = (b[j] - pa[j]) / Math.max(1e-6, b[0] - pa[0]) * dt, m1 = (pb[j] - a[j]) / Math.max(1e-6, pb[0] - a[0]) * dt;
      if (i - 2 < 0) m0 = b[j] - a[j]; if (i + 1 > n - 1) m1 = b[j] - a[j];
      var x = h00 * a[j] + h10 * m0 + h01 * b[j] + h11 * m1, lo = Math.min(a[j], b[j]), hi = Math.max(a[j], b[j]);
      v.push(Math.max(lo, Math.min(hi, x)));
    }
    return { w: v[0], yc: v[1], top: v[1] + v[2], bot: v[1] - v[3], p: c.p, q: c.q || 0 };
  }
  var LOD = 0; // упрощённая модель для чужих самолётов
  var GEO_CACHE = {};
  function blendBody(acc, P, m) {
    var L = P.L, st = P.st, M = LOD ? 11 : 18;
    var tOf = function (z) { return (L / 2 - z) / L; };
    var ss = function (a, b, x) { var q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
    var stAt = function (t) {
      if (t <= st[0].t) return st[0];
      for (var i = 1; i < st.length; i++) if (t <= st[i].t) {
        var a = st[i - 1], b = st[i], q = (t - a.t) / Math.max(1e-6, b.t - a.t);
        return { w: a.w + (b.w - a.w) * q, h: a.h + (b.h - a.h) * q, y: a.y + (b.y - a.y) * q, fb: a.fb || 0.85 };
      }
      return st[st.length - 1];
    };
    var C = [], keyT = [], tEnd = 1;
    if (P.comps) { // скульптурная модель: только заданные тела
      M = LOD ? 12 : 26;
      P.comps.forEach(function (c) {
        keyT.push(c.K[0][0], c.K[0][0] + 0.004);
        tEnd = Math.max(tEnd, c.K[c.K.length - 1][0]);
        (c.x ? [c.x, -c.x] : [0]).forEach(function (x) { C.push({ x: x, at: function (t) { return compAt(c, t); } }); });
      });
      var c0 = P.comps[0];
      stAt = function (t) { var s = compAt(c0, Math.max(c0.K[0][0], Math.min(c0.K[c0.K.length - 1][0], t))); return { w: s.w * 2, h: s.top - s.bot, y: s.yc }; };
    }
    var pe = P.sides ? 1.5 : 2.3; // стелс — гранёное сечение с острой кромкой
    if (!P.comps) {
    // 1) фюзеляж
    C.push({ x: 0, at: function (t) { var s = stAt(t); return { w: s.w / 2, yc: s.y, top: s.y + s.h / 2, bot: s.y - s.h / 2 * (s.fb || 0.85), p: pe }; } });
    // 2) широкий центральный корпус (F-15, МиГ-25, Су-57)
    if (P.body) {
      var b = P.body, b1 = tOf(b.z1), b2 = tOf(b.z2); keyT.push(b1);
      C.push({ x: 0, at: function (t) {
        if (t < b1 || t > b2 + 0.001) return null;
        var g = 0.35 + 0.65 * ss(b1, b1 + 0.1, t), r = 1 - 0.15 * ss(b2 - 0.1, b2, t);
        if (b.wedge) g = 0.6 + 0.4 * ss(b1, b2, t);
        return { w: b.w / 2 * g * r, yc: b.y, top: b.y + b.h / 2 * r, bot: b.y - b.h / 2 * r, p: 3 };
      } });
    }
    // 3) мотогондолы (Су-27, МиГ-29, Су-25)
    if (P.nac) {
      var n = P.nac, n1 = tOf(n.z1), nz = P.noz.filter(function (q) { return Math.abs(q.x - n.x) < 0.5; })[0];
      var n2 = nz ? Math.min(1, tOf(nz.z) - 0.01) : tOf(n.z2), nr = nz ? nz.r * 1.08 : n.w * 0.4;
      keyT.push(n1, n1 + 0.004);
      [1, -1].forEach(function (s) {
        C.push({ x: s * n.x, at: function (t) {
          if (t < n1 || t > n2) return null;
          var lip = t < n1 + 0.004 ? 0.88 : 1, q = ss(n2 - 0.2, n2, t);
          var w = (n.w / 2 * (1 - q) + nr * q) * lip, h = (n.h / 2 * (1 - q) + nr * q) * lip;
          return { w: w, yc: n.y, top: n.y + h, bot: n.y - h, p: 2.6 - q * 0.6 };
        } });
      });
    }
    // 4) воздухозаборники: лоб — чёткая кромка, назад плавно утопают в корпус
    P.intakes.forEach(function (it) {
      if (P.nac) return;
      var f = tOf(it.z + it.l / 2), e = tOf(it.z - it.l / 2); keyT.push(f, f + 0.005);
      (it.pair ? [it.x, -it.x] : [it.x]).forEach(function (x) {
        C.push({ x: x, at: function (t) {
          if (t < f || t > e + 0.18) return null;
          var lip = t < f + 0.005 ? 0.86 : 1, q = ss(e - 0.04, e + 0.18, t), g = (1 - q * 0.75) * lip;
          return { w: it.w / 2 * g, yc: it.y * (1 - q * 0.5), top: it.y * (1 - q * 0.5) + it.h / 2 * g, bot: it.y * (1 - q * 0.5) - it.h / 2 * g, p: it.round ? 2 : 2.8 };
        } });
      });
    });
    // 5) конформные баки F-15E
    if (P.cft) [1, -1].forEach(function (s) {
      var W = P.W * 1.6, H = P.H * 1.6;
      C.push({ x: s * W * 0.62, at: function (t) {
        if (t < 0.36 || t > 0.74) return null; var g = ss(0.36, 0.46, t) * (1 - ss(0.64, 0.74, t));
        return { w: W * 0.2 * g + 0.01, yc: H * 0.12, top: H * 0.12 + H * 0.22 * g, bot: H * 0.12 - H * 0.22 * g, p: 2.4 };
      } });
    });
    // 6) центроплан и наплывы: плоская «лепёшка», в которую врастают крыло и наплыв
    var w = P.wing, big = L >= 30 && !P.glove;
    if (!big && (w || P.glove)) {
      var K = [], yc0, rootX;
      if (P.glove) {
        var gl = P.glove, g0 = tOf(gl.o.z), gp = tOf(gl.o.z - gl.sw), gt = tOf(gl.o.z - gl.r);
        rootX = gl.o.x + gl.s; yc0 = gl.o.y;
        K = [[g0 - 0.04, 0], [g0, gl.o.x], [gp, rootX + 0.2], [Math.max(gp + 0.02, gt), gl.o.x + gl.s * 0.4], [Math.max(gp + 0.06, gt + 0.06), 0]];
        P.glove.blended = 1;
      } else {
        var tLE = tOf(w.o.z), tTE = tOf(w.o.z - w.r); rootX = w.o.x + Math.max(0.35, (P.W || 1) * 0.35); yc0 = w.o.y;
        if (P.lerx) {
          var tS = tOf(P.lerx.o.z), f0 = stAt(tS).w / 2;
          for (var i = 0; i <= 6; i++) { var u = i / 6; K.push([tS + (tLE - tS) * u, f0 * 0.8 + (rootX - f0 * 0.8) * Math.pow(u, 0.6)]); }
          P.lerx.blended = 1;
        } else {
          var tS2 = tLE - 0.07;
          P.intakes.forEach(function (it) { if (it.pair && !P.nac) tS2 = Math.min(tS2, tOf(it.z + it.l / 2) + 0.01); });
          K.push([tS2, stAt(tS2).w / 2 * 0.8], [tLE, rootX]);
        }
        K.push([tTE, rootX]);
        if (P.nac) { var ex = P.nac.x + P.nac.w * 0.62; K.push([tTE + 0.05, ex], [0.95, ex * 0.95], [0.99, 0]); }
        else K.push([tTE + 0.07, 0]);
      }
      var kt0 = K[0][0], kt1 = K[K.length - 1][0];
      K.forEach(function (k) { keyT.push(k[0]); });
      C.push({ x: 0, at: function (t) {
        if (t < kt0 || t > kt1) return null;
        var hw = lerpKeys(K, t); if (hw < 0.05) return null;
        var s = stAt(t), th = Math.max(0.45, s.h * 0.2);
        return { w: hw, yc: yc0, top: yc0 + th, bot: yc0 - th * 0.75, p: 2.2, q: 0.75 };
      } });
    }
    // 7) корни стабилизаторов
    if (P.ht && !big) {
      var ht = P.ht, h0 = tOf(ht.o.z) - 0.015, h1 = tOf(ht.o.z - ht.r);
      C.push({ x: 0, at: function (t) {
        if (t < h0 || t > h1) return null;
        var g = ss(h0, h0 + 0.03, t) * (1 - ss(h1 - 0.03, h1, t));
        return g < 0.05 ? null : { w: (ht.o.x + 0.15) * g, yc: ht.o.y, top: ht.o.y + 0.3, bot: ht.o.y - 0.22, p: 3, q: 0.5 };
      } });
    }

    } // !P.comps
    var kk = P.kk || Math.max(0.25, L * 0.028); // радиус «зализов» между фюзеляжем, гондолами и центропланом
    var CE = C.filter(function (c) { return c.x >= 0; }); // части корпуса (по одной на пару)
    function section(t) {
      var S = [], hw = 0;
      C.forEach(function (c) { var s = c.at(t); if (s && s.w > 0.005) { s.x = c.x; S.push(s); hw = Math.max(hw, Math.abs(c.x) + s.w); } });
      var top = [], bot = [];
      var lastY = S[0] ? S[0].yc : 0;
      // узлы сечения: равномерные + точно на кромках каждой части (иначе стык частей «пилит» зубцами)
      var xs = [];
      for (var i0 = 0; i0 <= M; i0++) xs.push(hw * Math.pow(i0 / M, 1.08));
      for (var ce = 0; ce < CE.length; ce++) {
        var cc = CE[ce], sc0 = cc.at(t), ax = Math.abs(cc.x);
        if (sc0 && sc0.w > 0.005) {
          xs.push(Math.min(hw, ax + sc0.w * 0.985), Math.min(hw, ax + sc0.w * 0.9995));
          if (ax > 0.01) xs.push(Math.max(0, ax - sc0.w * 0.985), Math.max(0, ax - sc0.w * 0.9995)); else xs.push(hw, hw);
        } else xs.push(hw, hw, hw, hw);
      }
      xs.sort(function (a, b) { return a - b; });
      var MX = xs.length - 1;
      for (var i = 0; i <= MX; i++) {
        var x = xs[i], T = null, B = null;
        for (var j = 0; j < S.length; j++) {
          var s = S[j], d = Math.abs(x - s.x) / s.w; if (d > 1) continue;
          var f = Math.pow(Math.max(0, 1 - Math.pow(d, s.p)), s.q || 1 / s.p);
          var yt = s.yc + (s.top - s.yc) * f, yb = s.yc - (s.yc - s.bot) * f;
          T = T == null ? yt : smax(T, yt, kk); B = B == null ? yb : -smax(-B, -yb, kk);
        }
        if (T == null) { T = B = lastY; } else lastY = (T + B) / 2;
        if (i === MX) { var mid = (T + B) / 2; T = B = mid; }
        top.push([x, T]); bot.push([x, B]);
      }
      return { top: top, bot: bot, hw: hw };
    }
    // сечения: равномерно + ключевые точки (кромки воздухозаборников и т.п.)
    var T = [];
    var NS = P.comps ? (LOD ? 34 : 96) : (LOD ? 26 : 46);
    for (var i2 = 0; i2 <= NS; i2++) { var u2 = i2 / NS; T.push(0.004 + (tEnd - 0.004) * (u2 * u2 * 0.25 + u2 * 0.75)); }
    keyT.forEach(function (k) { if (k > 0.004 && k < tEnd) T.push(k); });
    T.sort(function (a, b) { return a - b; });
    T = T.filter(function (t, i) { return i === 0 || t - T[i - 1] > 0.0015; });
    var rings = T.map(function (t) {
      var sc = section(t), z = L / 2 - t * L, r = [], MM = sc.top.length - 1;
      for (var i = MM; i >= 0; i--) r.push(V(sc.top[i][0], sc.top[i][1], z));
      for (var i = 1; i <= MM; i++) r.push(V(-sc.top[i][0], sc.top[i][1], z));
      for (var i = MM - 1; i >= 1; i--) r.push(V(-sc.bot[i][0], sc.bot[i][1], z));
      for (var i = 0; i < MM; i++) r.push(V(sc.bot[i][0], sc.bot[i][1], z));
      return r;
    });
    var nose = P.comps ? 'n' : (st[0].noseRole || 'b'), N = rings[0].length;
    for (var k = 0; k < rings.length - 1; k++) {
      var A = rings[k], B = rings[k + 1], role = T[k + 1] <= (P.noseT != null ? P.noseT : 0.065) ? nose : 'b';
      for (var i = 0; i < N; i++) { var j = (i + 1) % N; acc.quad(A[i], A[j], B[j], B[i], role); }
    }
    var tip = V(0, stAt(0).y, L / 2);
    for (var i = 0; i < N; i++) acc.tri(tip, rings[0][(i + 1) % N], rings[0][i], nose);
    var last = rings[rings.length - 1], cy = 0;
    last.forEach(function (p) { cy += p.y; }); cy /= N;
    var cc = V(0, cy, last[0].z);
    for (var i = 0; i < N; i++) acc.tri(cc, last[i], last[(i + 1) % N], 'd');
    return {
      topAt: function (z) { var sc = section(tOf(z)); return sc.top[0][1]; },
      widthAt: function (z) { var s = stAt(tOf(z)); return s.w; }
    };
  }

  // каплевидный фонарь: лобовое стекло, купол и обтекатель за ним
  function canopyMesh(g, c, body) {
    var DOME = c.noPilot ? 1 : (c.dome || 1.3); // каплевидный фонарь истребителя — заметно выше гаргрота
    var fr = new Acc(), n = LOD ? 16 : 40;
    // плотная сетка по длине: плавный купол без граней, сзади сходит на нет в гаргрот
    var U = [], NU = LOD ? 14 : 44; for (var ui = 0; ui <= NU; ui++) U.push(ui / NU);
    var len = c.l * (c.flow ? (c.flow > 1 ? c.flow : 1.45) : 1.25), z0 = c.z + c.l / 2, uP = c.flow > 1 ? 0.22 : c.flow ? 0.26 : 0.3;
    var ringAt = function (u) {
      var z = z0 - u * len;
      var hp = u < uP ? Math.pow(Math.sin(u / uP * Math.PI / 2), 0.7) : Math.pow(Math.cos((u - uP) / (1 - uP) * Math.PI / 2), c.flow ? 1.9 : 1.4);
      var wp = u < uP ? 0.35 + 0.65 * Math.sin(u / uP * Math.PI / 2) : 1 - (c.flow ? 0.55 : 0.35) * Math.pow((u - uP) / (1 - uP), 1.6);
      var base = body.topAt(z) - c.h * 0.18, hw = Math.min(c.w / 2 * 1.08, body.widthAt(z) * 0.4) * wp, h = c.h * 0.72 * DOME * hp + 0.02;
      var r = [];
      for (var i = 0; i <= n; i++) { var a = i / n * Math.PI, ca = Math.cos(a), sa = Math.sin(a); r.push(V(hw * Math.sign(ca) * Math.pow(Math.abs(ca), c.flow ? 0.9 : 0.8), base + h * Math.pow(sa, c.flow ? 0.75 : 0.85), z)); }
      return r;
    };
    var rings = U.map(ringAt);
    var gp = [], gi = [];
    rings.forEach(function (r) { r.forEach(function (v) { gp.push(v.x, v.y, v.z); }); });
    for (var k = 0; k < rings.length - 1; k++) for (var i = 0; i < n; i++) {
      var a0 = k * (n + 1) + i, b0 = a0 + n + 1;
      gi.push(a0, b0, b0 + 1, a0, b0 + 1, a0 + 1);
    }
    var ggeo = new THREE.BufferGeometry(); ggeo.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); ggeo.setIndex(gi); ggeo.computeVertexNormals();
    // дуга-переплёт (у фонаря-«капли» только одна, за лобовым стеклом)
    var fa = ringAt(uP), fb = ringAt(uP + 0.035);
    for (var i2 = 0; i2 < n; i2++) fr.quad(fa[i2], fb[i2], fb[i2 + 1], fa[i2 + 1]);
    var gl = { build: function () { return ggeo; } };
    var gm = new THREE.Mesh(gl.build(), c.gold ? MAT.glassGold : MAT.glass);
    gm.userData.canopy = 1; g.add(gm);
    var fm = new THREE.Mesh(fr.build(), MAT.dark); fm.scale.set(1.02, 1.01, 1); fm.userData.canopy = 1; g.add(fm);
    c.y = body.topAt(c.z) - c.h * 0.18;
    // лётчик под фонарём: шлем со светофильтром, плечи, заголовник кресла (виден снаружи сквозь стекло)
    if (!LOD && !c.noPilot && SF.MergeGeo) {
      var seats = c.tandem ? [0.4, 0.6] : [0.43];
      var mg = new SF.MergeGeo();
      seats.forEach(function (u, si) {
        var z = z0 - u * len, base = body.topAt(z) - c.h * 0.18, dome = c.h * 0.72 * DOME;
        var hr = 0.135, hy = base + Math.max(hr * 1.3, dome * 0.86 - hr);
        var hw = Math.min(c.w / 2, body.widthAt(z) * 0.36);
        mg.add(new THREE.SphereGeometry(hr, 14, 10), c.ru ? 0x3e6fc2 : 0x5d6266, 0, hy, z, 0, 0, 0, 1, 1.05, 1.12);
        mg.add(new THREE.SphereGeometry(hr * 1.01, 14, 8, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.3, Math.PI * 0.3), 0x1a1408, 0, hy, z, 0, 0, 0, 1, 1.05, 1.12);
        mg.box(0x2e3134, 0.04, hr * 0.8, 0.05, 0, hy - hr * 0.35, z + hr * 0.95);
        mg.add(new THREE.CapsuleGeometry(hr * 1.1, Math.min(hw * 1.1, 0.3), 4, 10), c.ru ? 0x8c7b58 : 0x6f7255, 0, hy - hr * 2.1, z - 0.02, 0, 0, Math.PI / 2, 1, 1, 0.8);
        mg.add(new THREE.CapsuleGeometry(0.1, 0.16, 4, 10), 0x2c2e2a, 0, hy - hr * 0.6, z - hr * 1.5, 0, 0, Math.PI / 2, 1, Math.min(1.6, hw * 3.5), 0.8);
      });
      var pm = mg.mesh(MAT.pilot); pm.userData.canopy = 1; g.add(pm);
    }
  }

  function flameMat(core) {
    return new THREE.ShaderMaterial({
      uniforms: { uI: { value: 1 }, uT: { value: 0 } },
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform float uI; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){\n#include <logdepthbuf_fragment>\n' +
        ' float a = vUv.y; float face = abs(dot(normalize(vN), normalize(vV))); face = pow(face, 1.6);' +
        ' float dia = 0.72 + 0.28 * cos(a * 6.2832 * 3.5 - uT * 2.0) * (1.0 - a);' +
        (core ? ' vec3 c = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.75, 0.45), a);' : ' vec3 c = mix(vec3(1.0, 0.82, 0.55), vec3(1.0, 0.38, 0.12), smoothstep(0.1, 0.8, a));') +
        ' float al = (1.0 - smoothstep(0.2, 1.0, a)) * face * dia * uI * ' + (core ? '0.9' : '0.6') + ';' +
        ' gl_FragColor = vec4(c * al * 1.9, 1.0); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false
    });
  }

  // сопло: «лепестки» створок, цвета побежалости от нагрева, тёмный канал с кольцом стабилизатора пламени
  function nozzleMesh(g, n, len) {
    var segs = n.sq ? 4 : 32, rIn = n.r * (n.sq ? 1 : 0.9), rOut = n.r * 1.05;
    var geo = new THREE.CylinderGeometry(rIn, rOut, len, segs, 6, true);
    var pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    var cold = new THREE.Color(0x6d7277), warm = new THREE.Color(0x8a6a4e), hot = new THREE.Color(0x4a4f6a), cc = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), f = 0.5 - y / len; // 0 — у фюзеляжа, 1 — срез
      if (!n.sq) {
        var a = Math.atan2(z, x), pet = 0.5 + 0.5 * Math.cos(a * 16); // 16 створок
        var k = 1 + pet * 0.03 * f; pos.setX(i, x * k); pos.setZ(i, z * k);
      }
      if (f < 0.5) cc.copy(cold).lerp(warm, f * 2); else cc.copy(warm).lerp(hot, (f - 0.5) * 2);
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, MAT.nozC);
    return m;
  }

  // ---------- сборка ----------
  // opts: {skin, loadout:[{id,count}], noGear, lod}
  SF.buildAircraft = function (spec, opts) {
    opts = opts || {};
    mats();
    var m = spec.m;
    var P = arche(m);
    LOD = opts.lod ? 1 : 0;
    var g = new THREE.Group();
    var acc = new Acc();
    var dark = new Acc();
    var L = P.L, W = P.W, H = P.H;

    if (P.balloon) {
      var sp = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 1), MAT.white); sp.scale.set(1, 1.1, 1); g.add(sp);
      var gon = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 2), MAT.metal); gon.position.y = -13; g.add(gon);
      g.userData = { P: P, gearH: 5, radius: 12, flames: [], spec: spec };
      return g;
    }

    var BB = null;
    if (P.flying) buildFlyingWing(acc, P, m);
    else if (P.sides === 4) loft(acc, P.st, 4, 'b', true, 1);
    else BB = blendBody(acc, P, m);

    if (P.body && !BB) {
      if (P.body.wedge) {
        rbox(acc, 0, P.body.y, (P.body.z1 + P.body.z2) / 2, P.body.w, P.body.h, P.body.z1 - P.body.z2, 'b', 0.6);
      } else rbox(acc, 0, P.body.y, (P.body.z1 + P.body.z2) / 2, P.body.w, P.body.h, P.body.z1 - P.body.z2, 'b', 0.85);
    }
    if (P.nac && !BB) {
      [1, -1].forEach(function (s) { rbox(acc, s * P.nac.x, P.nac.y, (P.nac.z1 + P.nac.z2) / 2, P.nac.w, P.nac.h, P.nac.z1 - P.nac.z2, 'b', 1); });
      rbox(acc, 0, P.nac.y + P.nac.h * 0.2, (P.nac.z1 + P.nac.z2) / 2, P.nac.x * 2, P.nac.h * 0.5, (P.nac.z1 - P.nac.z2) * 0.9, 'b', 1);
    }
    if (P.cft && !BB) [1, -1].forEach(function (s) { rbox(acc, s * W * 0.75, H * 0.05, P.zf(0.55), W * 0.35, H * 0.5, L * 0.32, 'b', 0.7); });
    if (P.stinger) cyl(acc, 0, 0, P.zf(1.02), W * 0.18, L * 0.12, 'b', 6, W * 0.25);

    // крыло
    var up = V(0, 1, 0);
    if (P.wing) {
      var w = P.wing, d = w.d * DEG;
      if (w.droopTip) {
        var f = 0.62;
        panel2(acc, w.o, V(w.s * f, 0, 0), w.sw * f, w.r, w.r - (w.r - w.t) * f, w.th, up, 'w');
        var o2 = V(w.o.x + w.s * f, w.o.y, w.o.z - w.sw * f);
        var s2 = w.s * (1 - f);
        panel2(acc, o2, V(s2 * Math.cos(35 * DEG), -s2 * Math.sin(35 * DEG), 0), w.sw * (1 - f), w.r - (w.r - w.t) * f, w.t, w.th * 0.5, V(Math.sin(35 * DEG), Math.cos(35 * DEG), 0), 'w');
      } else panel2(acc, w.o, V(w.s * Math.cos(d), w.s * Math.sin(d), 0), w.sw, w.r, w.t, w.th, V(-Math.sin(d), Math.cos(d), 0), 'w');
    }
    if (P.lerx && !P.lerx.blended) panel2(acc, P.lerx.o, V(P.lerx.s, 0, 0), P.lerx.sw, P.lerx.r, P.lerx.t, 0.15, up, 'w');
    if (P.glove && !P.glove.blended) panel2(acc, P.glove.o, V(P.glove.s, 0, 0), P.glove.sw, P.glove.r, P.glove.t, 0.6, up, 'w');
    if (P.ht) { var hd = (P.ht.d || 0) * DEG; panel2(acc, P.ht.o, V(P.ht.s * Math.cos(hd), P.ht.s * Math.sin(hd), 0), P.ht.sw, P.ht.r, P.ht.t, P.ht.r * 0.055, V(-Math.sin(hd), Math.cos(hd), 0), 'w'); }
    if (P.cn) panel2(acc, P.cn.o, V(P.cn.s, 0, 0), P.cn.sw, P.cn.r, P.cn.t, P.cn.r * 0.05, up, 'w');
    P.vt.forEach(function (v) {
      var c = v.cant * DEG;
      var spanV = V(Math.sin(c) * v.h, Math.cos(c) * v.h, 0);
      var upV = V(Math.cos(c), -Math.sin(c), 0);
      if (v.pair) panel2(acc, v.o, spanV, v.sw, v.r, v.t, v.r * 0.06, upV, 'b');
      else panel(acc, v.o, spanV, v.sw, v.r, v.t, v.r * 0.065, V(1, 0, 0), 'b', false);
    });
    if (P.a10fin) { // A-10: кили на концах стабилизатора, выше и ниже него
      var af = P.a10fin, fx = P.ht.o.x + P.ht.s, fz = P.ht.o.z + af.r * 0.08;
      [1, -1].forEach(function (s) { panel(acc, V(s * fx, P.ht.o.y - af.h * 0.42, fz), V(0, af.h, 0), af.r - af.t, af.r, af.t, af.r * 0.07, V(1, 0, 0), 'b', false); });
    }
    (P.ventral || []).forEach(function (vf) { // подфюзеляжные гребни
      [1, -1].forEach(function (s) { var c = vf.cant * DEG; panel(acc, V(s * vf.x, vf.y, P.zf(vf.t)), V(s * Math.sin(c) * vf.h, -Math.cos(c) * vf.h, 0), vf.sw, vf.r, vf.tc, vf.r * 0.06, V(Math.cos(c), s * Math.sin(c), 0), 'b', false); });
    });
    if (P.a10tail) {
      var hx = P.ht.o.x + P.ht.s, hz = P.ht.o.z - 0.1;
      [1, -1].forEach(function (s) {
        panel(acc, V(s * hx, -L * 0.04, hz + 0.3), V(0, L * 0.18, 0), 0.4, L * 0.12, L * 0.09, L * 0.12 * 0.08, V(1, 0, 0), 'b', false);
      });
    }
    (P.fairings || []).forEach(function (fa) {
      var pr = []; for (var q = 0; q <= 12; q++) { var u = q / 12, rr = u < 0.3 ? Math.sin(u / 0.3 * Math.PI / 2) : Math.cos((u - 0.3) / 0.7 * Math.PI / 2) * 0.8 + 0.2 * (1 - u); pr.push(new THREE.Vector2(Math.max(0.001, rr * fa.r), -u * fa.len)); }
      [1, -1].forEach(function (sd) { acc.geo(new THREE.LatheGeometry(pr, LOD ? 8 : 16), mtx(V(sd * fa.x, fa.y, fa.z), [Math.PI / 2, 0, 0], V(1, 1.15, 1)), 'b'); });
    });
    // гондолы на законцовках крыла (Су-25: тормозные щитки «крокодил»)
    if (P.tipPods && P.wing) {
      var tw = P.wing, tdd = (tw.d || 0) * DEG, tx = tw.o.x + tw.s * Math.cos(tdd), ty = tw.o.y + tw.s * Math.sin(tdd), tz = tw.o.z - tw.sw - tw.t * 0.45;
      var tpL = P.tipPods.l, tpR = P.tipPods.r, prof = [];
      for (var pi2 = 0; pi2 <= 14; pi2++) { var u = pi2 / 14, rr = u < 0.25 ? Math.sin(u / 0.25 * Math.PI / 2) : (u > 0.8 ? 0.35 + 0.65 * Math.cos((u - 0.8) / 0.2 * Math.PI / 2) : 1); prof.push(new THREE.Vector2(Math.max(0.001, rr * tpR), -u * tpL)); }
      [1, -1].forEach(function (sd) { acc.geo(new THREE.LatheGeometry(prof, LOD ? 8 : 16), mtx(V(sd * (tx + tpR * 0.4), ty, tz + tpL * 0.55), [Math.PI / 2, 0, 0]), 'b'); });
      P.tipX = tx + tpR * 0.4; P.tipZ = tz;
    }
    // воздухозаборники
    P.intakes.forEach(function (it) {
      var xs = it.pair ? [it.x, -it.x] : [it.x];
      xs.forEach(function (x) {
        if (!BB) rbox(acc, x, it.y, it.z, it.w, it.h, it.l, 'b', it.rake ? 1 : 0.95);
        var q = new THREE.Mesh(it.rect ? new THREE.PlaneGeometry(1, 1) : it.round || BB ? new THREE.CircleGeometry(0.5, 24) : new THREE.PlaneGeometry(1, 1), MAT.dark);
        if (P.comps) q.scale.set(it.w, it.h, 1); else if (BB) q.scale.set(it.w * 0.8 * (P.nac ? 1.1 : 0.86), it.h * 0.8 * (P.nac ? 1.1 : 0.86), 1); else q.scale.set(it.w * 0.8, it.h * 0.8, 1);
        q.position.set(x, it.y, it.z + it.l / 2 + (BB ? -0.05 : 0.02)); g.add(q);
      });
    });
    // гондолы двигателей
    P.pods.forEach(function (pd) {
      [1, -1].forEach(function (s) {
        var cnt = pd.n || 1;
        for (var k = 0; k < cnt; k++) {
          var x = s * (pd.x + (cnt > 1 ? (k - (cnt - 1) / 2) * pd.sep : 0));
          if (pd.box) rbox(acc, x, pd.y, pd.z, pd.r * 2.2, pd.r * 2, pd.len, 'b', 1);
          else cyl(acc, x, pd.y, pd.z, pd.r, pd.len, 'b', 20, pd.fan ? pd.r * 1.05 : pd.r * 0.9);
          if (!pd.prop) {
            var inl = new THREE.Mesh(new THREE.CircleGeometry(pd.r * 0.82, 20), MAT.dark);
            inl.position.set(x, pd.y, pd.z + pd.len / 2 + 0.02); g.add(inl);
            P.noz.push({ x: x, y: pd.y, z: pd.z - pd.len / 2, r: pd.r * 0.7, pod: 1, small: !pd.fan });
          }
        }
        if (pd.pylonUp) box(acc, s * pd.x * 0.8, pd.y - pd.r * 0.9, pd.z + pd.len * 0.05, 0.22 * (L / 16), pd.r * 1.1, pd.len * 0.55, 'b', 1);
        if (pd.pylon) box(acc, s * pd.x, pd.y + pd.r + 0.5, pd.z + 0.2, 0.25, 1.2, pd.len * 0.6, 'b', 1);
      });
    });
    // сопла
    var flames = [];
    var nozPiv = [];
    P.noz.forEach(function (n) {
      var len = n.r * (n.len || (BB ? 1.15 : 1.6));
      // всё сопло (с факелом) — в шарнире на срезе двигателя: так его можно отклонять (управляемый вектор тяги)
      var gw = g; g = new THREE.Group(); g.position.set(n.x, n.y, n.z); gw.add(g); nozPiv.push(g);
      n = { x: 0, y: 0, z: 0, r: n.r, sq: n.sq, small: n.small, w: n.w, h: n.h };
      var noz = nozzleMesh(g, n, len);
      noz.rotation.x = Math.PI / 2; if (n.sq) noz.rotation.y = Math.PI / 4;
      noz.position.set(n.x, n.y, n.z - len * 0.35); g.add(noz);
      var inner = new THREE.Mesh(new THREE.CircleGeometry(n.r * 0.85, 24), MAT.tire);
      inner.position.set(n.x, n.y, n.z - len * 0.2); inner.rotation.y = Math.PI; g.add(inner);
      if (!n.sq && !LOD) { // кольцо стабилизатора пламени и конус турбины в глубине
        var ring = new THREE.Mesh(new THREE.TorusGeometry(n.r * 0.55, n.r * 0.05, 6, 24), MAT.noz); ring.position.set(n.x, n.y, n.z - len * 0.22); g.add(ring);
        var tc = new THREE.Mesh(new THREE.ConeGeometry(n.r * 0.3, n.r * 0.5, 16), MAT.noz); tc.rotation.x = -Math.PI / 2; tc.position.set(n.x, n.y, n.z - len * 0.2 - n.r * 0.2); g.add(tc);
      }
      if (!P.noFlame && !n.small && spec.ab) {
        var fl = new THREE.Group();
        // факел форсажа: прозрачный светящийся конус с «ромбами» скачков уплотнения
        var c1 = new THREE.Mesh(new THREE.ConeGeometry(n.r * 0.9, n.r * 6, 20, 8, true), flameMat(0));
        c1.rotation.x = -Math.PI / 2; c1.position.z = -n.r * 3; fl.add(c1);
        var c2 = new THREE.Mesh(new THREE.ConeGeometry(n.r * 0.55, n.r * 3.6, 16, 6, true), flameMat(1));
        c2.rotation.x = -Math.PI / 2; c2.position.z = -n.r * 1.8; fl.add(c2);
        fl.position.set(n.x, n.y, n.z - len * 0.85);
        fl.visible = false; g.add(fl); flames.push(fl);
      }
      g = gw;
    });
    if (P.harrierNoz) {
      [1, -1].forEach(function (s) { [0.33, 0.5].forEach(function (f) { cyl(dark, s * W * 0.62, -H * 0.25, P.zf(f), W * 0.15, W * 0.4, 'd', 6); }); });
    }
    // винты
    var propsArr = [];
    P.props.forEach(function (pr) {
      [1, -1].forEach(function (s) {
        if (pr.x === 0 && s < 0) return;
        var hub = new THREE.Mesh(new THREE.ConeGeometry(pr.r * 0.15, pr.r * 0.45, 8), MAT.metal);
        hub.rotation.x = pr.back ? -Math.PI / 2 : Math.PI / 2; hub.position.set(s * pr.x, pr.y, pr.z); g.add(hub);
        var disc = new THREE.Mesh(new THREE.CircleGeometry(pr.r, 16), MAT.prop);
        disc.position.set(s * pr.x, pr.y, pr.z + (pr.back ? 0.2 : -0.2)); g.add(disc);
        var bl = new THREE.Group();
        for (var b = 0; b < 4; b++) {
          var blade = new THREE.Mesh(new THREE.BoxGeometry(pr.r * 0.12, pr.r, 0.08), MAT.dark);
          blade.position.y = pr.r * 0.5; var hold = new THREE.Group(); hold.rotation.z = b * Math.PI / 2; hold.add(blade); bl.add(hold);
        }
        bl.position.copy(disc.position); g.add(bl); propsArr.push(bl);
        if (pr.contra) { var bl2 = bl.clone(); bl2.position.z -= 0.6; g.add(bl2); bl2.userData.rev = 1; propsArr.push(bl2); }
      });
    });
    // кабина
    if (P.canopy) { P.canopy.tandem = !!m.tandem; P.canopy.ru = spec.nation === 'ru'; }
    if (P.canopy && BB && !P.canopy.facet) canopyMesh(g, P.canopy, BB);
    else if (P.canopy) {
      var c = P.canopy;
      var cg = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      var cm = new THREE.Mesh(cg, c.gold ? new THREE.MeshPhongMaterial({ color: 0x8a7a3a, specular: 0xffeeaa, shininess: 90 }) : MAT.glass);
      cm.scale.set(c.w / 2, c.h, c.l / 2); cm.position.set(0, c.y, c.z); cm.userData.canopy = 1; g.add(cm);
      if (c.facet) { cm.geometry = new THREE.SphereGeometry(1, 4, 2, Math.PI / 4, Math.PI * 2, 0, Math.PI / 2); }
    }
    if (P.windows && BB && !P.windows.fw) {
      var wn0 = P.windows, Hh = P.H || 3;
      canopyMesh(g, { noPilot: 1, z: wn0.z - L * 0.01, l: L * (wn0.small ? 0.05 : 0.07), w: (P.W || 3) * 1.4, h: Math.min(0.75, Hh * (wn0.small ? 0.16 : 0.22)) }, BB);
    } else if (P.windows) {
      var wn = P.windows;
      if (wn.fw) { // остекление летающего крыла: тёмный «козырёк» по форме горба
        var hu = P.fwHump, ww = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 6, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.3, Math.PI * 0.12), MAT.glassDark);
        ww.scale.copy(hu.s).multiplyScalar(1.012); ww.position.copy(hu.p); g.add(ww);
      } else {
        var ww = new THREE.Mesh(new THREE.BoxGeometry((P.W || 3) * (wn.small ? 0.6 : 0.85), 0.5, wn.small ? 1.2 : 1.6), MAT.glass);
        ww.position.set(0, wn.y, wn.z); ww.rotation.x = -0.35; g.add(ww);
      }
    }
    // приёмник воздушного давления (ПВД) на носу
    if (!P.flying && !P.stealth && !P.noPitot && L < 26 && BB && !LOD) {
      var pl = Math.max(0.8, L * 0.055), ny = P.st[0].y;
      var pv = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.045, pl, 8), MAT.noz); pv.rotation.x = Math.PI / 2; pv.position.set(0, ny, L / 2 + pl / 2 - 0.05); g.add(pv);
      var pv2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, pl * 0.25, 8), MAT.noz); pv2.rotation.x = Math.PI / 2; pv2.position.set(0, ny, L / 2 + pl * 0.9); g.add(pv2);
    }
    if (P.gunBarrel && P.gunBarrel.y != null) { // GAU-8: блок из семи стволов под носом
      var gbr = P.gunBarrel, gg = new THREE.Group();
      for (var bi = 0; bi < 7; bi++) { var ba = bi / 7 * Math.PI * 2, bb = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8), MAT.noz); bb.rotation.x = Math.PI / 2; bb.position.set(Math.cos(ba) * gbr.r * 0.62, Math.sin(ba) * gbr.r * 0.62, 0); gg.add(bb); }
      var gm2 = new THREE.Mesh(new THREE.CylinderGeometry(gbr.r, gbr.r, 0.25, 16), MAT.dark); gm2.rotation.x = Math.PI / 2; gm2.position.z = -0.3; gg.add(gm2);
      gg.position.set(0, gbr.y, L / 2 + 0.35); g.add(gg);
    } else if (P.gunBarrel) { var gb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2, 6), MAT.dark); gb.rotation.x = Math.PI / 2; gb.position.set(0, -H * 0.15, L / 2 + 0.6); g.add(gb); }
    if (P.irst && BB) { // оптико-локационная станция перед фонарём
      var ir = new THREE.Mesh(new THREE.SphereGeometry(P.irst.r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.glassDark); ir.position.set(P.irst.x, BB.topAt(P.irst.z) - P.irst.r * 0.3, P.irst.z); g.add(ir);
    }
    if (P.laser && BB) { // окно лазерного дальномера «Клён» в носу
      var lz = new THREE.Mesh(new THREE.CircleGeometry(0.16 * (L / 15.5), 16), MAT.glassDark); lz.position.set(0, P.st[0].y, L / 2 + 0.01); g.add(lz);
    }
    if (P.gunship) {
      [[0.3, 0.35], [0.45, 0.25]].forEach(function (gp) {
        var br = new THREE.Mesh(new THREE.CylinderGeometry(gp[1], gp[1], 3, 6), MAT.dark);
        br.rotation.z = Math.PI / 2; br.position.set(W * 0.55, -H * 0.15, P.zf(gp[0])); g.add(br);
      });
    }
    if (P.boom) { var bm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 12, 6), MAT.metal); bm.rotation.x = Math.PI / 2 + 0.5; bm.position.set(0, -H * 0.6, P.zf(1) - 4); g.add(bm); }

    // изменяемая стреловидность
    var vgPiv = [];
    if (P.vg) {
      [1, -1].forEach(function (s) {
        var a2 = new Acc();
        panel(a2, V(0, 0, 0), V(P.vg.s, 0, 0), P.vg.s * 0.15, P.vg.r, P.vg.t, P.vg.th, up, 'w', s < 0);
        var geo = a2.build();
        var piv = new THREE.Group(); piv.position.set(s * P.vg.pivot.x, P.vg.pivot.y, P.vg.pivot.z + P.vg.r * 0.5);
        var mesh = new THREE.Mesh(geo, MAT.body); mesh.position.z = -0; piv.add(mesh); g.add(piv);
        piv.userData.side = s; vgPiv.push(piv);
      });
    }

    // отсек вооружения
    var bayDoors = [];
    if (P.bay && (spec.bay || spec.bayInt)) {
      var by = P.bay.y != null ? P.bay.y : -(H || 2) * 0.48;
      [1, -1].forEach(function (s) {
        var piv = new THREE.Group(); piv.position.set(s * P.bay.w / 2, by, P.bay.z);
        var door = new THREE.Mesh(new THREE.BoxGeometry(P.bay.w / 2, 0.08, P.bay.l), MAT.dark);
        door.position.x = -s * P.bay.w / 4; piv.add(door); piv.userData.side = s; g.add(piv); bayDoors.push(piv);
      });
      var cavity = new THREE.Mesh(new THREE.BoxGeometry(P.bay.w * 0.95, 0.06, P.bay.l * 0.98), MAT.tire);
      cavity.position.set(0, by + 0.05, P.bay.z); g.add(cavity);
    } else if (spec.bayInt) {
      // внутренние отсеки истребителей
      var bz = L * 0.05, bw = (W || 2) * 0.6, bl = L * 0.25, byy = -(H || 1.5) * 0.45;
      P.bay = { z: bz, l: bl, w: bw, y: byy };
      [1, -1].forEach(function (s) {
        var piv = new THREE.Group(); piv.position.set(s * bw / 2, byy, bz);
        var door = new THREE.Mesh(new THREE.BoxGeometry(bw / 2, 0.06, bl), MAT.dark);
        door.position.x = -s * bw / 4; piv.add(door); piv.userData.side = s; g.add(piv); bayDoors.push(piv);
      });
    }

    // шасси
    var gear = new THREE.Group();
    var gearH = Math.max(1.4, (H || 2) * 0.55 + 1.2);
    if (P.flying) gearH = L * 0.12 + 1;
    if (L > 30) gearH = Math.max(gearH, 3.2);
    var mainX = P.flying ? m.span * 0.1 : (L > 30 ? (W || 3) * 1.4 : (P.nac ? P.nac.x : (W || 2) * 0.9));
    if (P.herc) mainX = W * 0.55;
    if (P.gearX) mainX = P.gearX;
    var mainZ = P.wing ? P.wing.o.z - P.wing.r * 0.6 : -L * 0.1;
    var noseZ = L / 2 - L * 0.15;
    // стойка шасси: шток-амортизатор с блестящим плунжером, шлиц-шарнир, колесо с шиной и ступицей, створка ниши
    var tireProf = null;
    function wheel(x, y, z, wr, ww) {
      if (!tireProf) { tireProf = []; for (var q = 0; q <= 10; q++) { var a = -Math.PI / 2 + q / 10 * Math.PI; tireProf.push(new THREE.Vector2(0.62 + 0.38 * Math.cos(a), 0.5 * Math.sin(a))); } }
      var tg = new THREE.LatheGeometry(tireProf, 20); var t = new THREE.Mesh(tg, MAT.tire); t.scale.set(wr, ww, wr); t.rotation.z = Math.PI / 2; t.position.set(x, y, z); gear.add(t);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, ww * 0.82, 16), MAT.hub); hub.rotation.z = Math.PI / 2; hub.position.set(x, y, z); gear.add(hub);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.22, wr * 0.22, ww * 0.95, 10), MAT.noz); cap.rotation.z = Math.PI / 2; cap.position.set(x, y, z); gear.add(cap);
    }
    function leg(x, z, h, big, nose) {
      var sr = big ? 0.13 : 0.075, wr = big ? 0.6 : (nose ? 0.3 : 0.4), ww = big ? 0.45 : (nose ? 0.18 : 0.26);
      var up = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr, h * 0.62, 12), MAT.gearW); up.position.set(x, -h * 0.31, z); gear.add(up);
      var pl = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.72, sr * 0.72, h * 0.35, 12), MAT.chrome); pl.position.set(x, -h * 0.75, z); gear.add(pl);
      var tl = new THREE.Mesh(new THREE.BoxGeometry(sr * 0.5, h * 0.2, sr * 1.6), MAT.gearW); tl.position.set(x, -h * 0.68, z + (nose ? -1 : 1) * sr * 1.3); tl.rotation.x = 0.35; gear.add(tl);
      // подкос
      var br = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.45, sr * 0.45, h * 0.6, 8), MAT.gearW); br.position.set(x, -h * 0.3, z + (nose ? 1 : -1) * h * 0.16); br.rotation.x = (nose ? -1 : 1) * 0.55; gear.add(br);
      var wy = -h + wr * 0.75;
      if (big || nose && L > 18) { wheel(x - ww * 0.6, wy, z, wr, ww); wheel(x + ww * 0.6, wy, z, wr, ww); var ax = new THREE.Mesh(new THREE.CylinderGeometry(sr * 0.5, sr * 0.5, ww * 2, 8), MAT.chrome); ax.rotation.z = Math.PI / 2; ax.position.set(x, wy, z); gear.add(ax); }
      else { var off = nose ? 0 : (x > 0 ? 1 : -1) * (ww * 0.5 + sr); wheel(x + off, wy, z, wr, ww); }
      // створка ниши
      if (L < 30) { var dr = new THREE.Mesh(new THREE.BoxGeometry(0.025, h * 0.4, Math.min(1.1, h * (nose ? 0.3 : 0.4))), MAT.gearW); dr.position.set(x + (nose ? 0.22 : (x > 0 ? -1 : 1) * 0.26), -h * 0.22, z); gear.add(dr); if (nose) { var dr2 = dr.clone(); dr2.position.x = x - 0.22; gear.add(dr2); } }
    }
    leg(0, noseZ, gearH, L > 30, true);
    leg(mainX, mainZ, gearH, L > 25); leg(-mainX, mainZ, gearH, L > 25);
    if (L > 40 && !P.flying) { leg(mainX, mainZ - 4, gearH, true); leg(-mainX, mainZ - 4, gearH, true); }
    gear.visible = !opts.noGear; g.add(gear);

    // навигационные огни
    if (P.wing) {
      var tipX = P.tipX || P.wing.o.x + P.wing.s, tipZ = P.tipZ || P.wing.o.z - P.wing.sw, tipY = P.wing.o.y + P.wing.s * Math.sin((P.wing.d || 0) * DEG);
      var nr = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), MAT.navR); nr.position.set(tipX, tipY, tipZ); g.add(nr);
      var ngn = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), MAT.navG); ngn.position.set(-tipX, tipY, tipZ); g.add(ngn);
    }

    // точки подвески
    var hard = [];
    if (P.wing && !P.flying) {
      var w2 = P.wing, nH = P.nHard || (L > 30 ? 3 : 4), tcw = Math.max(0.035, Math.min(0.16, w2.th / Math.max(0.3, w2.r)));
      for (var i = 0; i < nH; i++) {
        var f = (P.hardF0 || 0.18) + i * ((P.hardSpan || 0.6) / nH), ch = w2.r - (w2.r - w2.t) * f;
        var x = w2.o.x + w2.s * f, z = w2.o.z - w2.sw * f - ch * 0.35;
        var yw = w2.o.y + w2.s * f * Math.tan((w2.d || 0) * DEG) - ch * tcw * 0.5 * 0.9, y = yw - 0.38;
        hard.push(V(x, y, z), V(-x, y, z));
        // пилон: вертикальная профилированная пластина между крылом и подвеской
        if (L < 30 && !LOD && !P.stealth) {
          var pc = Math.min(ch * 0.75, 1.9 * (L / 16));
          [x, -x].forEach(function (px) { panel(acc, V(px, yw + 0.08, z + pc * 0.55), V(0, -0.42, 0), 0, pc, pc * 0.92, pc * 0.09, V(1, 0, 0), 'b', false); });
        }
      }
      hard.push(V(0, -(H || 1.5) * 0.55 - 0.35, P.zf(0.5)));
    } else if (P.vg) {
      hard.push(V(P.glove.o.x + P.glove.s * 0.5, P.glove.o.y - 0.8, P.zf(0.45)), V(-(P.glove.o.x + P.glove.s * 0.5), P.glove.o.y - 0.8, P.zf(0.45)));
      hard.push(V(W * 0.3, -H * 0.55, P.zf(0.4)), V(-W * 0.3, -H * 0.55, P.zf(0.4)), V(W * 0.3, -H * 0.55, P.zf(0.6)), V(-W * 0.3, -H * 0.55, P.zf(0.6)));
    }

    // сборка основного меша
    var ck = spec.id + (LOD ? ':l' : ':h'), geo;
    if (GEO_CACHE[ck]) { geo = GEO_CACHE[ck].clone(); geo.userData.roles = GEO_CACHE[ck].userData.roles; }
    else { geo = acc.build(); GEO_CACHE[ck] = geo.clone(); GEO_CACHE[ck].userData.roles = geo.userData.roles; }
    var body = new THREE.Mesh(geo, MAT.body);
    body.castShadow = true; body.receiveShadow = false;
    g.add(body);
    if (dark.p.length) g.add(new THREE.Mesh(dark.build(), MAT.dark));
    vgPiv.forEach(function (p) { p.children[0].castShadow = true; });

    // опознавательные знаки
    addInsignia(g, spec, P);

    g.userData = {
      P: P, body: body, flames: flames, nozPiv: nozPiv, gear: gear, gearH: gearH, props: propsArr, vg: vgPiv, bayDoors: bayDoors, bayOpen: 0,
      hard: hard, radius: Math.max(L, m.span) * 0.5, spec: spec, stores: []
    };
    SF.paint(g, opts.skin || null, spec);
    g.traverse(function (o) { if (o.isMesh && o !== body) o.castShadow = !!opts.shadow; });
    if (opts.loadout) SF.attachStores(g, opts.loadout);
    if (P.vg) SF.setSweep(g, 0.2);
    return g;
  };

  // ---------- летающее крыло ----------
  function buildFlyingWing(acc, P, m) {
    var L = P.L, S = m.span / 2, H = P.H;
    var pts;
    if (P.flying === 'b2' && !m.pakda) {
      pts = [[0, L * 0.5], [S, -L * 0.18], [S * 0.98, -L * 0.3], [S * 0.62, -L * 0.07], [S * 0.36, -L * 0.42], [S * 0.18, -L * 0.18], [0, -L * 0.5]];
    } else if (m.pakda) {
      pts = [[0, L * 0.5], [S, -L * 0.2], [S * 0.97, -L * 0.3], [S * 0.5, -L * 0.15], [S * 0.25, -L * 0.42], [0, -L * 0.3]];
    } else {
      pts = [[0, L * 0.5], [S, -L * 0.35], [S * 0.96, -L * 0.45], [S * 0.45, -L * 0.18], [S * 0.22, -L * 0.48], [0, -L * 0.32]];
    }
    // гладкое несущее тело: по размаху — сечения с аэродинамическим профилем, толстые в центре и тонкие к законцовкам
    var tipX = Math.min(pts[1][0], pts[2][0]), TE = pts.slice(2);
    var zLE = function (x) { return pts[0][1] + (pts[1][1] - pts[0][1]) * Math.min(1, x / pts[1][0]); };
    var zTE = function (x) {
      for (var k = 0; k < TE.length - 1; k++) { var a = TE[k], b = TE[k + 1]; if (x <= a[0] && x >= b[0]) { var q = (a[0] - x) / Math.max(1e-6, a[0] - b[0]); return a[1] + (b[1] - a[1]) * q; } }
      return TE[TE.length - 1][1];
    };
    var PF = airfoil(), NP = PF.length, NS = LOD ? 12 : 28, rows = [];
    for (var i = 0; i <= NS; i++) {
      var x = tipX * Math.pow(i / NS, 1.15), le = zLE(x), te = Math.min(le - 0.3, zTE(x)), c = le - te;
      var tc = 0.075 + 0.11 * Math.exp(-Math.pow(x / (L * 0.16), 2)), th = c * tc;
      if (i === NS) th *= 0.25;
      var yc = H * 0.1 * Math.exp(-Math.pow(x / (L * 0.2), 2)) - x * 0.012; // лёгкая отрицательная «чайка» к концам
      rows.push(PF.map(function (q) { return V(x, yc + th * (q[1] > 0 ? 0.62 : 0.38) * q[1], le - c * q[0]); }));
    }
    [1, -1].forEach(function (sg) {
      for (var k = 0; k < NS; k++) for (var n = 0; n < NP; n++) {
        var n2 = (n + 1) % NP, A = rows[k], B = rows[k + 1];
        var f = function (v) { return V(v.x * sg, v.y, v.z); };
        acc.quad(f(A[n]), f(A[n2]), f(B[n2]), f(B[n]), 'w');
      }
      var T = rows[NS], c0 = T[0];
      for (var n3 = 1; n3 < NP - 1; n3++) acc.tri(V(c0.x * sg, c0.y, c0.z), V(T[n3].x * sg, T[n3].y, T[n3].z), V(T[n3 + 1].x * sg, T[n3 + 1].y, T[n3 + 1].z), 'w');
    });
    // верх центроплана: где сидит экипаж и двигатели (плавные «горбы», утопленные в крыло)
    var topAt = function (x, z) { var le = zLE(x), te = zTE(x), c = le - te, u = Math.max(0.02, Math.min(0.98, (le - z) / c)); var tc = 0.075 + 0.11 * Math.exp(-Math.pow(x / (L * 0.16), 2)); var y0 = 0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u; return H * 0.1 * Math.exp(-Math.pow(x / (L * 0.2), 2)) + c * tc * 0.62 * y0 / 0.1; };
    var hz = L * 0.16, hrz = L * 0.3, hh = H * 0.5, hb = topAt(0, hz) - hh * 0.45;
    var hump = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    acc.geo(hump, mtx(V(0, hb, hz), null, V(L * 0.085, hh, hrz)), 'b');
    [1, -1].forEach(function (s) {
      acc.geo(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(V(s * L * 0.14, topAt(L * 0.14, -L * 0.06) - H * 0.12, -L * 0.06), null, V(L * 0.05, H * 0.24, L * 0.26)), 'b');
    });
    P.fwHump = { p: V(0, hb, hz), s: V(L * 0.085, hh, hrz) };
    if (P.windows) { var wz = P.windows.z; P.windows.y = hb + hh * Math.sqrt(Math.max(0, 1 - Math.pow((wz - hz) / hrz, 2))) - 0.12; }
    if (P.bay) { var uu = (L / 2 - P.bay.z) / L, y0 = 0.2969 * Math.sqrt(uu) - 0.126 * uu - 0.3516 * uu * uu + 0.2843 * uu * uu * uu - 0.1036 * uu * uu * uu * uu; P.bay.y = -L * 0.185 * 0.38 * y0 / 0.1 - 0.02; }
    P.fwTop = topAt;
  }

  // ---------- покраска / камуфляж ----------
  function hash3(x, y, z) {
    var s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return s - Math.floor(s);
  }
  function vnoise(x, z) {
    var xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
    var a = hash3(xi, 0, zi), b = hash3(xi + 1, 0, zi), c = hash3(xi, 0, zi + 1), d = hash3(xi + 1, 0, zi + 1);
    var u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  SF.SKINS = [
    { id: 'factory', name: 'Заводская', price: 0 },
    { id: 'woodland', name: 'Лесной камуфляж', price: 1500, cols: [0x4b5a3a, 0x6f7b4c, 0x2f3a28], pat: 'camo' },
    { id: 'desert', name: 'Пустынный камуфляж', price: 1500, cols: [0xc8a774, 0x9a7a4e, 0xdcc49a], pat: 'camo' },
    { id: 'arctic', name: 'Арктический камуфляж', price: 1500, cols: [0xe9eef0, 0xb7c0c6, 0x8b969e], pat: 'camo' },
    { id: 'ocean', name: 'Морской цифровой', price: 2000, cols: [0x3c6f9e, 0x5b8fbe, 0x2a4a6c], pat: 'digital' },
    { id: 'black', name: 'Полночь', price: 2500, cols: [0x1d2024, 0x2a2e33], pat: 'split' },
    { id: 'ghost', name: 'Серый призрак', price: 1200, cols: [0x9aa3ab, 0x6f7881], pat: 'split' },
    { id: 'splinter', name: 'Осколочный', price: 2200, cols: [0x7c8a6a, 0x9da38a, 0x55604b], pat: 'digital' },
    { id: 'redstar', name: 'Пилотажная группа', price: 3000, cols: [0xb52a2a, 0xeeeeee, 0x2a4aa6], pat: 'split' },
    { id: 'tiger', name: 'Тигр (учения)', price: 3500, cols: [0xe39a2b, 0x1c1c1c], pat: 'stripes' },
    { id: 'crimson', name: 'Багровый камуфляж', price: 2800, cols: [0xb0302c, 0x7e1d1d, 0xd2554a], pat: 'camo' },
    { id: 'snow', name: 'Белый', price: 1800, cols: [0xf1f3f5, 0xc9d1d8], pat: 'split' },
    { id: 'sand', name: 'Песчаный', price: 2000, cols: [0xd8bf8e, 0xb3935f, 0x8f7a55], pat: 'camo' },
    { id: 'flankerblue', name: 'Голубая волна', price: 2400, cols: [0xb3c6d8, 0x7f9cbb, 0xe2e9f0], pat: 'camo' },
    // окраски Су-35 по чертежам
    { id: 'su35desert', name: 'Су-35: пустынный «сплиттер»', price: 2600, cols: [0xcdb36a, 0x6d5a48, 0x6f9a52], pat: 'splinter', ac: ['su35s'] },
    { id: 'su35blue', name: 'Су-35: голубой «Красная 31»', price: 2600, cols: [0xc9d6e0, 0x8fb0cf, 0x6a8fb8], pat: 'splinter', ac: ['su35s'] },
    { id: 'knights', name: 'Русские витязи', price: 4000, cols: [0x1f4f9e, 0xd0202a, 0xf2f2f2], pat: 'knights', ac: ['su35s'] }
  ];
  SF.SKINS.forEach(function (s) { if (s.cols) s.swatch = '#' + ('00000' + s.cols[0].toString(16)).slice(-6); });
  SF.paint = function (g, skinId, spec) {
    var ud = g.userData; var body = ud.body; if (!body) return;
    spec = spec || ud.spec;
    var skin = null;
    if (skinId && skinId !== 'factory') skin = SF.SKINS.filter(function (s) { return s.id === skinId; })[0];
    var geo = body.geometry, pos = geo.attributes.position.array, col = geo.attributes.color.array, nrm = geo.attributes.normal.array;
    var ca = geo.attributes.cA ? geo.attributes.cA.array : null, cb = geo.attributes.cB ? geo.attributes.cB.array : null, cfa = geo.attributes.cf ? geo.attributes.cf.array : null;
    var tA = new THREE.Color(), tB = new THREE.Color(), belly = new THREE.Color(0x9cb9d4);
    var roles = geo.userData.roles;
    var m = spec.m;
    var c1 = new THREE.Color(m.col), c2 = new THREE.Color(m.col2 != null ? m.col2 : m.col).multiplyScalar(m.col2 != null ? 1 : 0.88);
    var cN = new THREE.Color(m.col).lerp(new THREE.Color(0x9a9fa4), 0.35).multiplyScalar(0.86), cD = new THREE.Color(0x2a2d31);
    var P = ud.P || {}, L = P.L || 15, cv = P.canopy, jet = L < 30 && !P.noFlame && P.noz && P.noz.length;
    var cGlare = new THREE.Color(0x30343a), cSoot = new THREE.Color(0x4a4d52), zSoot = L / 2 - L * 0.86;
    var camoF = 3.2 / Math.pow(L, 0.75);
    var tmp = new THREE.Color();
    var factoryCamo = !skin && m.camo;
    var camoCols = factoryCamo ? [c1, c2, new THREE.Color(m.col).multiplyScalar(0.7)] : null;
    if (factoryCamo === 1) camoCols = [new THREE.Color(0x66744a), new THREE.Color(0x7a5c3e), new THREE.Color(0xa69a6e)]; // зелёный, коричневый, песочный — схема штурмовиков
    if (factoryCamo === 2) camoCols = [new THREE.Color(0x3f6f9e), new THREE.Color(0x2c4f78), new THREE.Color(0x5e88b4)];
    if (factoryCamo === 3) camoCols = [new THREE.Color(0xb8a684), new THREE.Color(0x8e7a57), new THREE.Color(0x6f6648)];
    if (factoryCamo === 4) camoCols = [new THREE.Color(0xaabdd0), new THREE.Color(0x6c8aad), new THREE.Color(0xe0e8ef)]; // «голубой» камуфляж Су-27
    if (factoryCamo === 5) camoCols = [new THREE.Color(0xa9b3bc), new THREE.Color(0x6c7986), new THREE.Color(0x8b96a1)]; // двухтонный серый МиГ-29
    if (factoryCamo === 6) camoCols = [new THREE.Color(0xdedcd8), new THREE.Color(0x4d5156), new THREE.Color(0x989b9c)]; // угловатый «сплиттер» Су-35С: светло-серый, тёмно-сине-серый, средний
    if (factoryCamo === 6) { cN = new THREE.Color(0x8d9398); cSoot = new THREE.Color(0x7a5f44); } // светло-серый радиопрозрачный обтекатель, бронзовый титан у сопел // тёмный радиопрозрачный обтекатель
    var sc = skin ? skin.cols.map(function (c) { return new THREE.Color(c); }) : null;
    // низ/верх по геометрии (нормали разных частей ориентированы по-разному): грань ниже средней высоты своей ячейки — нижняя
    var cellY = {}, cellK = function (x, z) { return Math.floor(x / 0.7) + ',' + Math.floor(z / 0.7); };
    for (var t0 = 0; t0 < roles.length; t0++) { var j0 = t0 * 9, kk = cellK((pos[j0] + pos[j0 + 3] + pos[j0 + 6]) / 3, (pos[j0 + 2] + pos[j0 + 5] + pos[j0 + 8]) / 3), cyy = (pos[j0 + 1] + pos[j0 + 4] + pos[j0 + 7]) / 3; var ce = cellY[kk] || (cellY[kk] = [0, 0]); ce[0] += cyy; ce[1]++; }
    for (var t = 0; t < roles.length; t++) {
      var i = t * 9;
      var cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, cy = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
      var ny = nrm[i + 1], ce2 = cellY[cellK(cx, cz)], low = Math.abs(ny) > 0.45 && ce2 && cy < ce2[0] / ce2[1] - 0.02;
      var role = roles[t], camo = 0;
      if (role === 'd') tmp.copy(cD);
      else if (role === 'n' && (!skin || skin.pat === 'splinter')) tmp.copy(m.su35 ? new THREE.Color(0x8d9398) : cN); // радиопрозрачный обтекатель всегда серый
      else if (sc) {
        if (skin.pat === 'camo') { tmp.copy(sc[0]); tA.copy(sc[1 % sc.length]); tB.copy(sc[2 % sc.length]); camo = camoF; }
        else if (skin.pat === 'splinter') { tmp.copy(sc[0]); tA.copy(sc[1]); tB.copy(sc[2]); camo = -(50 + camoF * 2.7); }
        else if (skin.pat === 'knights') { tmp.copy(sc[2]); camo = -(150 + L / 2 - 0.48 * L + 1.8 * (P.kk || 0.32) / 0.32); }
        else if (skin.pat === 'digital') { var v2 = hash3(Math.floor(cx * 0.8), Math.floor(cy * 0.8), Math.floor(cz * 0.8)); tmp.copy(sc[Math.floor(v2 * sc.length) % sc.length]); }
        else if (skin.pat === 'stripes') { tmp.copy(sc[(Math.floor(cz * 0.6 + Math.abs(cx) * 0.3) % 2 + 2) % 2]); }
        else { tmp.copy(low ? sc[1] : sc[0]); if (skin.id === 'redstar' && role === 'w' && !low) tmp.copy(Math.abs(cx) > 3 ? sc[1] : sc[0]); }
      } else if (camoCols) {
        tmp.copy(camoCols[0]); tA.copy(camoCols[1]); tB.copy(camoCols[2]); camo = factoryCamo === 6 ? -camoF * 1.45 : camoF;
        // у Су-35С светлое брюхо рисует шейдер по плавной нормали — без «зубцов» по граням
        if (low && factoryCamo >= 4 && factoryCamo !== 6) { tmp.copy(camoCols[2]).lerp(c1, 0.3); camo = 0; }
        if (low && (factoryCamo === 1 || factoryCamo === 3)) { tmp.copy(belly); camo = 0; } // светло-голубое брюхо штурмовиков
      }
      else { tmp.copy(role === 'w' || role === 'f' ? c2 : c1); if (low) tmp.multiplyScalar(0.92); }
      if (role === 'f') { tmp.multiplyScalar(0.8); tA.multiplyScalar(0.8); tB.multiplyScalar(0.8); }
      // антибликовая панель перед фонарём
      if (cv && role === 'b' && ny > 0.45 && cz > cv.z + cv.l * 0.45 && cz < cv.z + cv.l * 0.5 + L * 0.075 && Math.abs(cx) < (cv.w || 1) * 0.42) { tmp.copy(cGlare); camo = 0; }
      // копоть и металл у сопел
      if (m.su35 && (factoryCamo === 6 || sc) && role === 'b' && cz < L / 2 - L * 0.69 && Math.abs(cx) > 0.62 && Math.abs(cx) < 1.8 && cy < 0.3) { if (sc) cSoot.set(0x7d8186); var sk6 = Math.min(0.95, (L / 2 - L * 0.69 - cz) / (L * 0.03)); tmp.lerp(cSoot, sk6); tA.lerp(cSoot, sk6); tB.lerp(cSoot, sk6); } // неокрашенный титан мотогондол Су-35
      else if (jet && role === 'b' && cz < zSoot) { var sk = Math.min(0.75, (zSoot - cz) / (L * 0.1) * 0.75); tmp.lerp(cSoot, sk); tA.lerp(cSoot, sk); tB.lerp(cSoot, sk); }
      for (var k = 0; k < 3; k++) {
        // мягкая светотень окраски: низ светлее, верх чуть темнее — форма читается лучше
        var sh = 1;
        col[i + k * 3] = Math.min(1, tmp.r * sh); col[i + k * 3 + 1] = Math.min(1, tmp.g * sh); col[i + k * 3 + 2] = Math.min(1, tmp.b * sh);
        if (ca) { ca[i + k * 3] = Math.min(1, tA.r * sh); ca[i + k * 3 + 1] = Math.min(1, tA.g * sh); ca[i + k * 3 + 2] = Math.min(1, tA.b * sh); cb[i + k * 3] = Math.min(1, tB.r * sh); cb[i + k * 3 + 1] = Math.min(1, tB.g * sh); cb[i + k * 3 + 2] = Math.min(1, tB.b * sh); cfa[t * 3 + k] = camo; }
      }
    }
    geo.attributes.color.needsUpdate = true;
    if (ca) { geo.attributes.cA.needsUpdate = true; geo.attributes.cB.needsUpdate = true; geo.attributes.cf.needsUpdate = true; }
    // перекраска стреловидных консолей
    (ud.vg || []).forEach(function (p) {
      var gg = p.children[0].geometry, cc = gg.attributes.color.array, pp = gg.attributes.position.array;
      for (var i = 0; i < cc.length; i += 9) {
        var px = pp[i], pz = pp[i + 2];
        if (sc && skin.pat === 'camo') { var v = vnoise(px * 0.18 + 3, pz * 0.18); tmp.copy(sc[v < 0.38 ? 0 : v < 0.66 ? 1 : 2]); }
        else if (sc) tmp.copy(sc[0]);
        else if (camoCols) { var v3 = vnoise(px * 0.2 + 7, pz * 0.2); tmp.copy(camoCols[v3 < 0.4 ? 0 : v3 < 0.68 ? 1 : 2]); }
        else tmp.copy(c2);
        for (var k = 0; k < 3; k++) { cc[i + k * 3] = tmp.r; cc[i + k * 3 + 1] = tmp.g; cc[i + k * 3 + 2] = tmp.b; }
      }
      gg.attributes.color.needsUpdate = true;
    });
  };

  // ---------- опознавательные знаки ----------
  function star(r, color, ring) {
    var s = new THREE.Shape();
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.4 : r;
      var x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
    }
    var grp = new THREE.Group();
    if (ring) { var bg = new THREE.Mesh(new THREE.CircleGeometry(r * 1.15, 12), new THREE.MeshBasicMaterial({ color: ring })); bg.position.z = -0.01; grp.add(bg); }
    grp.add(new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshLambertMaterial({ color: color })));
    return grp;
  }
  // звезда ВВС России: красная, белая кайма и тонкий красный кант
  function redStar(r) {
    var grp = new THREE.Group();
    [[1.24, 0xb81c22], [1.16, 0xf2f2f0], [1, 0xc8202a]].forEach(function (l, i) { var st = star(r * 0.9 * l[0], l[1]); st.position.z = i * 0.006; grp.add(st); });
    return grp;
  }
  function roundel(r, cols) {
    var grp = new THREE.Group();
    cols.forEach(function (c, i) {
      var d = new THREE.Mesh(new THREE.CircleGeometry(r * (1 - i / cols.length), 14), new THREE.MeshLambertMaterial({ color: c }));
      d.position.z = i * 0.005; grp.add(d);
    });
    return grp;
  }
  function insignia(nation, r) {
    switch (nation) {
      case 'us': var g = roundel(r, [0x1f2d5a]); var s = star(r * 0.85, 0xffffff); s.position.z = 0.01; g.add(s); return g;
      case 'ru': return redStar(r);
      case 'cn': return star(r, 0xc8202a, 0xe8c547);
      case 'eu': return roundel(r, [0x1e3a8a, 0xffffff, 0xd2232a]);
      case 'tr': return roundel(r, [0xd2232a, 0xffffff, 0xd2232a]);
      case 'jp': return roundel(r, [0xffffff, 0xd2232a, 0xd2232a]);
      case 'kr': return roundel(r, [0xffffff, 0x1e3a8a, 0xd2232a]);
      case 'il': var g2 = roundel(r, [0xffffff]); var s2 = star(r * 0.7, 0x1e4fa8); s2.position.z = 0.01; g2.add(s2); return g2;
    }
    return null;
  }
  function addInsignia(g, spec, P) {
    var nat = spec.nation; if (!SF.NATIONS[nat]) return;
    var r = Math.max(0.35, (P.L || 15) * 0.03);
    if (P.wing && !P.flying) {
      var w = P.wing, f = 0.65;
      var x = w.o.x + w.s * f, z = w.o.z - w.sw * f - (w.r - (w.r - w.t) * f) * 0.45;
      var y = w.o.y + w.s * f * Math.tan((w.d || 0) * DEG) + w.th * 0.3 + 0.03;
      [1, -1].forEach(function (s) {
        var i = insignia(nat, r); if (!i) return; i.rotation.x = -Math.PI / 2; i.position.set(s * x, y, z); g.add(i);
      });
    } else if (P.flying) {
      [1, -1].forEach(function (s) { var i = insignia(nat, r * 1.5); i.rotation.x = -Math.PI / 2; i.position.set(s * spec.m.span * 0.33, 0.5, -P.L * 0.1); g.add(i); });
    }
    if (P.vt.length) {
      var v = P.vt[0];
      var ty = v.o.y + v.h * 0.45, tz = v.o.z - v.sw * 0.45 - v.r * 0.4;
      var xs = v.pair ? [v.o.x + Math.sin(v.cant * DEG) * v.h * 0.45] : [0];
      xs.forEach(function (x0) {
        [1, -1].forEach(function (s) {
          var i = insignia(nat, r * 0.7); if (!i) return;
          i.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
          i.position.set((v.pair ? x0 : 0) * (v.pair ? 1 : 1) + s * 0.2, ty, tz); g.add(i);
          if (v.pair) { var i2 = insignia(nat, r * 0.7); i2.rotation.y = i.rotation.y; i2.position.set(-x0 + s * 0.2, ty, tz); g.add(i2); }
        });
      });
    }
  }

  // ---------- бортовой номер ----------
  SF.setTailNumber = function (g, num) {
    var ud = g.userData;
    if (ud.tailNum) { ud.tailNum.forEach(function (m) { g.remove(m); }); }
    ud.tailNum = [];
    if (!num || !ud.P || !ud.P.vt.length) return;
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
    var c = cv.getContext('2d'); c.clearRect(0, 0, 128, 64);
    var ru = ud.spec && ud.spec.nation === 'ru', c0 = ud.P.comps && ud.P.comps[0];
    // ВВС России: красные цифры с белой окантовкой
    c.font = 'bold 44px Arial'; c.fillStyle = ru ? '#c8202a' : '#f4f4f4'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = ru ? '#f2f2f2' : '#222'; c.lineWidth = ru ? 6 : 4; c.strokeText(num, 64, 34); c.fillText(num, 64, 34);
    var tex = new THREE.CanvasTexture(cv);
    if (ru && c0) { // у российских машин номер на носу, за обтекателем РЛС
      var L = ud.P.L, tn = 0.165, sn = compAt(c0, tn), zn = L / 2 - tn * L, szn = sn.w * 2.1;
      [1, -1].forEach(function (s) {
        var mm = new THREE.Mesh(new THREE.PlaneGeometry(szn, szn / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        mm.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        mm.position.set(s * (sn.w * 1.0 + 0.03), sn.yc - sn.w * 0.2, zn);
        g.add(mm); ud.tailNum.push(mm);
      });
      return;
    }
    var v = ud.P.vt[0];
    var sz = Math.max(1, v.r * 0.6);
    [1, -1].forEach(function (s) {
      var mm = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      mm.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      var x = v.pair ? v.o.x + Math.sin(v.cant * DEG) * v.h * 0.25 : 0;
      mm.position.set(x + s * 0.22, v.o.y + v.h * 0.2, v.o.z - v.r * 0.45);
      g.add(mm); ud.tailNum.push(mm);
    });
  };

  // ---------- подвесное вооружение (визуально) ----------
  // Детальные модели: огивальные обтекатели, стекло головок самонаведения, маркировочные полосы
  // (жёлтая — БЧ, коричневая — двигатель), трапециевидное оперение, рули, решётчатые рули Р-77, кольцевой стабилизатор ФАБ.
  // Каждая модель — один меш с цветами вершин (мало вызовов отрисовки), геометрия кэшируется по типу.
  var STORE_CACHE = {}, STORE_MAT = null;
  var RU_W = { r73: 1, r77: 1, r27er: 1, r37m: 1, r33: 1, r40: 1, kh31p: 1, kh29: 1, kh38: 1, kh35: 1, kh31a: 1, kh32: 1, kinzhal: 1, kh101: 1, kh555: 1, kh59: 1, fab250: 1, fab500: 1, fab3000: 1, kab500: 1, kab1500: 1, upab: 1, rbk500: 1, s8: 1, s13: 1 };
  function storeMat() {
    if (!STORE_MAT) STORE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.22, roughness: 0.48, envMapIntensity: 0.7 });
    return STORE_MAT;
  }
  // профиль вращения [r, z] → геометрия вдоль +Z
  function latheZ(pts, seg) {
    if (pts[0][1] > pts[pts.length - 1][1]) pts = pts.slice().reverse(); // нормали наружу: профиль снизу вверх
    var v = pts.map(function (q) { return new THREE.Vector2(Math.max(0.0001, q[0]), q[1]); });
    var g = new THREE.LatheGeometry(v, seg || 16); g.rotateX(Math.PI / 2); return g;
  }
  // трапециевидная плоскость: корневая хорда c, концевая t, размах sp, стреловидность передней кромки sw (смещение по z)
  function finGeo(c, t, sp, sw, th) {
    var sh = new THREE.Shape();
    sh.moveTo(0, c / 2); sh.lineTo(sp, c / 2 - sw); sh.lineTo(sp, c / 2 - sw - t); sh.lineTo(0, -c / 2); sh.closePath();
    var g = new THREE.ExtrudeGeometry(sh, { depth: th || 0.012, bevelEnabled: false });
    g.translate(0, 0, -(th || 0.012) / 2); // плоскость XY, толщина по Z → разворачиваем: размах по X, хорда по Z
    g.rotateX(Math.PI / 2); // y→z(хорда), z→-y(толщина)
    return g;
  }
  function fins(m, col, n, r, zc, c, t, sp, sw, roll, th) {
    for (var i = 0; i < n; i++) {
      var a = (roll || 0) + i * Math.PI * 2 / n;
      var g = finGeo(c, t, sp, sw, th); g.translate(r * 0.92, 0, 0);
      m.add(g, col, 0, 0, zc, 0, 0, a);
    }
  }
  function band(m, col, r, z, w) { m.add(new THREE.CylinderGeometry(r * 1.015, r * 1.015, w, 16, 1, true), col, 0, 0, z, Math.PI / 2, 0, 0); }
  function gridFins(m, col, r, z) {
    for (var i = 0; i < 4; i++) {
      var a = Math.PI / 4 + i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), w = r * 2.4, h = r * 1.5, d = r * 0.5, o = r + h * 0.55;
      var x = ca * o, y = sa * o;
      // рамка и решётка
      m.box(col, w, 0.01, d, x + sa * 0, y, z, 0, 0, a + Math.PI / 2);
      [-1, 1].forEach(function (sd) { m.box(col, 0.012, h, d, x - sa * sd * w / 2 * 0 + ca * 0, y, z, 0, 0, a); });
      for (var k = -1; k <= 1; k++) m.box(col, 0.008, h, d, x - sa * k * w * 0.3, y + ca * k * w * 0.3, z, 0, 0, a);
      m.box(col, w, 0.008, d, x + ca * h * 0.45, y + sa * h * 0.45, z, 0, 0, a + Math.PI / 2);
      m.box(col, w, 0.008, d, x - ca * h * 0.45, y - sa * h * 0.45, z, 0, 0, a + Math.PI / 2);
    }
  }
  function buildStore(wid, w) {
    var Mg = SF.MergeGeo, m = new Mg(), k = w.kind, ru = !!RU_W[wid], len = 3, glass = 0x1b2833, black = 0x1a1b1c;
    var white = ru ? 0xc6cbcf : 0xe6e8e8, gray = 0x8d9399, olive = ru ? 0x5f6a55 : 0x5a6249, yel = 0xd8b23a, brn = 0x7a5530;
    if (k === 'ir' || k === 'radar' || k === 'arm' || k === 'agm') {
      len = k === 'ir' ? 2.9 : k === 'radar' ? 3.7 : k === 'agm' ? 2.5 : 4.2;
      var r = k === 'ir' ? 0.065 : k === 'agm' ? 0.152 : k === 'arm' ? 0.127 : 0.09;
      if (wid === 'aim54' || wid === 'r37m' || wid === 'r33' || wid === 'r40') { len = 4.1; r = 0.19; }
      if (wid === 'r27er') { len = 4.7; r = 0.13; }
      if (wid === 'aim7') { len = 3.7; r = 0.1; }
      if (wid === 'kh29' || wid === 'kh38') { len = 3.9; r = 0.19; }
      if (wid === 'kh31p') { len = 4.7; r = 0.18; }
      if (wid === 'brim' || wid === 'aasm' || wid === 'jsm') { len = 1.9; r = 0.09; }
      if (wid === 'meteor') { len = 3.65; r = 0.09; }
      var L = len / 2, body = k === 'agm' && wid !== 'kh31p' ? olive : white, nl = k === 'ir' || k === 'agm' ? r * 1.6 : r * 4.2;
      // корпус + обтекатель
      var prof = [[0, -L], [r * 0.82, -L], [r, -L + r * 0.5], [r, L - nl]];
      if (k === 'ir' || k === 'agm') { prof.push([r * 0.97, L - nl * 0.55], [r * 0.82, L - nl * 0.2]); }
      else { for (var i = 1; i <= 6; i++) { var f = i / 6; prof.push([r * Math.cos(f * Math.PI / 2 * 0.98) * (1 - f * 0.06), L - nl + nl * Math.sin(f * Math.PI / 2)]); } }
      m.add(latheZ(prof, 16), body);
      if (k === 'ir' || k === 'agm') {
        // стеклянный купол ГСН
        var dome = new THREE.SphereGeometry(r * 0.83, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); dome.rotateX(Math.PI / 2);
        m.add(dome, glass, 0, 0, L - nl * 0.2);
      } else {
        m.add(latheZ([[0, L - r * 0.9], [r * 0.18, L - r * 0.6], [0.0001, L + 0.01]], 10), ru ? 0x8a8f86 : 0xd9d9d0);
      }
      // сопло
      m.add(latheZ([[r * 0.55, -L - 0.06], [r * 0.7, -L + 0.02], [0, -L + 0.02]], 12), 0x3a3c3e);
      // полосы: БЧ (жёлтая), двигатель (коричневая)
      band(m, yel, r, L - nl - r * 2.2, 0.05);
      band(m, brn, r, -L * 0.25, 0.05);
      if (!ru) band(m, brn, r, -L * 0.25 - 0.09, 0.03);
      // оперение по типу
      if (wid === 'r77') { gridFins(m, gray, r, -L + r * 0.6); fins(m, white, 4, r, 0, r * 4, r * 2.5, r * 0.9, r * 0.4, Math.PI / 4, 0.01); }
      else if (wid === 'r27er') { fins(m, white, 4, r, L * 0.45, r * 2.4, r * 0.4, r * 3.3, r * 0.8, Math.PI / 4); fins(m, white, 4, r, -L + r * 2, r * 4.5, r * 1.2, r * 2.4, r * 1.5, Math.PI / 4); }
      else if (wid === 'r73') { fins(m, white, 4, r, L - nl - r * 1.5, r * 2.2, r * 0.6, r * 1.6, r * 0.9, Math.PI / 4); fins(m, white, 4, r, L - nl - r * 5.5, r * 1.4, r * 0.8, r * 1.4, r * 0.3, 0); fins(m, white, 4, r, -L + r * 2.5, r * 4, r * 1.6, r * 2.2, r * 1.8, Math.PI / 4); }
      else if (k === 'ir') {
        if (wid === 'aim9x' || wid === 'iris' || wid === 'aam5') fins(m, white, 4, r, L - nl - r * 1.2, r * 1.2, r * 0.6, r * 0.8, r * 0.3, Math.PI / 4);
        else fins(m, white, 4, r, L - nl - r * 2, r * 2.4, r * 0.7, r * 1.9, r * 1.1, Math.PI / 4);
        fins(m, white, 4, r, -L + r * 3, r * 5, r * 2, r * (wid === 'aim9x' ? 1.6 : 2.6), r * 2.5, Math.PI / 4);
      } else if (k === 'radar') {
        var big = r > 0.15;
        fins(m, white, 4, r, L * 0.05, r * (big ? 6 : 5.5), r * 1.6, r * (big ? 1.9 : 1.4), r * 3, Math.PI / 4);
        fins(m, white, 4, r, -L + r * 2.5, r * 4, r * 1.6, r * (big ? 1.8 : 1.7), r * 1.8, Math.PI / 4);
        if (wid === 'meteor') m.add(new THREE.BoxGeometry(r * 1.4, r * 0.7, r * 5), gray, 0, -r * 1.05, -L * 0.2);
      } else if (k === 'arm') {
        fins(m, white, 4, r, L * 0.25, r * 4.5, r * 2, r * 1.6, r * 2, Math.PI / 4);
        fins(m, white, 4, r, -L + r * 2.2, r * 3.4, r * 2, r * 1.6, r * 1.2, Math.PI / 4);
      } else {
        // ракета «воздух-поверхность»: длинные крылья малого размаха
        fins(m, body, 4, r, -L * 0.1, len * 0.45, len * 0.25, r * 1.5, len * 0.2, Math.PI / 4);
        fins(m, body, 4, r, -L + r * 1.2, r * 2.2, r * 1.2, r * 1.3, r * 0.6, Math.PI / 4);
      }
      // проушины подвески
      m.box(gray, 0.03, 0.04, 0.05, 0, r + 0.015, L * 0.25); m.box(gray, 0.03, 0.04, 0.05, 0, r + 0.015, -L * 0.25);
    } else if (k === 'ship' || k === 'cruise') {
      len = k === 'cruise' ? 5.5 : 4.4; var rc = 0.22;
      if (wid === 'kh32' || wid === 'kinzhal') { len = 7; rc = 0.4; }
      if (wid === 'jassm' || wid === 'lrasm' || wid === 'storm') { len = 4.3; rc = 0.28; }
      var Lc = len / 2, cc = wid === 'jassm' || wid === 'lrasm' ? 0x3d4146 : (ru ? 0xb8bcbf : 0xd8dadb);
      if (wid === 'jassm' || wid === 'lrasm' || wid === 'storm') {
        // стелс-корпус: трапециевидное сечение
        var sh = new THREE.Shape(); sh.moveTo(-rc * 1.2, -rc * 0.6); sh.lineTo(rc * 1.2, -rc * 0.6); sh.lineTo(rc * 0.7, rc * 0.6); sh.lineTo(-rc * 0.7, rc * 0.6); sh.closePath();
        var eg = new THREE.ExtrudeGeometry(sh, { depth: len * 0.8, bevelEnabled: false }); eg.translate(0, 0, -len * 0.45);
        m.add(eg, cc);
        var nose = new THREE.ConeGeometry(rc * 1.1, len * 0.2, 4); nose.rotateX(Math.PI / 2); nose.rotateZ(Math.PI / 4);
        m.add(nose, cc, 0, 0, len * 0.35 + len * 0.1, 0, 0, 0, 1, 0.55, 1);
        m.add(new THREE.SphereGeometry(rc * 0.35, 10, 6), glass, 0, -rc * 0.2, len * 0.4);
      } else {
        m.add(latheZ([[0, -Lc], [rc * 0.7, -Lc], [rc, -Lc + rc], [rc, Lc - rc * 2.5], [rc * 0.85, Lc - rc * 1.2], [rc * 0.45, Lc - rc * 0.3], [0, Lc]], 16), cc);
        band(m, yel, rc, Lc - rc * 4, 0.06);
        if (k === 'ship') m.add(latheZ([[0, Lc - rc * 1.25], [rc * 0.86, Lc - rc * 1.2], [rc * 0.7, Lc - rc * 0.6], [0, Lc - rc * 0.2]], 12), 0x5c5a52);
      }
      // крылья и оперение
      fins(m, cc, 2, rc, -Lc * 0.05, len * 0.13, len * 0.08, len * (k === 'cruise' ? 0.32 : 0.14), len * 0.03, 0, 0.02);
      fins(m, cc, wid === 'jassm' || wid === 'storm' || wid === 'lrasm' ? 2 : 4, rc, -Lc + rc * 1.3, rc * 2.6, rc * 1.2, rc * 1.6, rc * 1.2, wid === 'jassm' || wid === 'storm' || wid === 'lrasm' ? Math.PI / 2 : Math.PI / 4);
      if (k === 'cruise' && wid !== 'jassm' && wid !== 'storm') m.add(latheZ([[rc * 0.35, -Lc * 0.75], [rc * 0.5, -Lc * 0.6], [rc * 0.5, -Lc * 0.35], [rc * 0.3, -Lc * 0.25]], 10), 0x606468, 0, -rc * 1.05, 0); // воздухозаборник/двигатель
    } else if (k === 'bomb' || k === 'gbomb' || k === 'cluster') {
      var r2 = Math.min(0.55, 0.12 + Math.cbrt(w.mass) * 0.025), len2 = r2 * 7; len = len2;
      var Lb = len2 / 2, ruB = ru, isFab = /^fab|^ofab/.test(wid), bc = k === 'gbomb' ? (ruB ? 0x7d8178 : 0x7c8186) : (ruB ? 0x6b7058 : 0x5b6449);
      if (wid === 'gbu57') bc = 0x6e7378;
      if (isFab) {
        // ФАБ М-62: тупой нос с баллистическим кольцом, цилиндр, конус хвоста, коробчатый стабилизатор
        m.add(latheZ([[0, Lb], [r2 * 0.5, Lb - 0.005], [r2 * 0.85, Lb - r2 * 0.3], [r2, Lb - r2 * 1.1], [r2, -Lb * 0.35], [r2 * 0.45, -Lb * 0.95], [0.0001, -Lb]], 18), bc);
        m.add(new THREE.TorusGeometry(r2 * 0.72, r2 * 0.045, 6, 18), bc, 0, 0, Lb - r2 * 0.3);
        for (var fi = 0; fi < 4; fi++) { var fa = Math.PI / 4 + fi * Math.PI / 2; m.box(bc, r2 * 0.95, 0.02, r2 * 1.5, Math.cos(fa) * r2 * 0.65, Math.sin(fa) * r2 * 0.65, -Lb + r2 * 0.55, 0, 0, fa); }
        for (var fj = 0; fj < 4; fj++) { var fb = fj * Math.PI / 2; m.box(bc, r2 * 0.95, 0.015, r2 * 1.5, Math.cos(fb) * r2 * 1.02, Math.sin(fb) * r2 * 1.02, -Lb + r2 * 0.55, 0, 0, fb + Math.PI / 2); }
        band(m, 0xb02a1e, r2, Lb - r2 * 1.6, 0.04); // красная полоса снаряжения
      } else {
        // Mk 80 / GBU: «низкое сопротивление» — огивальный нос, длинный конус хвоста
        var prof2 = [[0, Lb + r2 * 1.4]];
        for (var j = 1; j <= 6; j++) { var g2 = j / 6; prof2.push([r2 * Math.sin(g2 * Math.PI / 2), Lb + r2 * 1.4 - r2 * 2.4 * (1 - Math.cos(g2 * Math.PI / 2))]); }
        prof2.push([r2, Lb - r2 * 1.2], [r2, -Lb * 0.25], [r2 * 0.55, -Lb], [0.0001, -Lb]);
        m.add(latheZ(prof2, 18), bc);
        band(m, yel, r2, Lb + r2 * 0.3, 0.05); band(m, yel, r2, Lb - r2 * 0.4, 0.05);
        if (k === 'gbomb' && (wid === 'gbu12' || wid === 'kab500' || wid === 'kab1500')) {
          // лазерная ГСН с кольцом-флюгером и рулями
          m.add(latheZ([[r2 * 0.5, Lb + r2 * 1.2], [r2 * 0.42, Lb + r2 * 2.4], [r2 * 0.3, Lb + r2 * 2.8], [0, Lb + r2 * 2.85]], 12), 0x8a8e86);
          m.add(new THREE.TorusGeometry(r2 * 0.52, 0.02, 4, 16), 0x55585a, 0, 0, Lb + r2 * 2.5);
          fins(m, 0x8a8e86, 4, r2 * 0.45, Lb + r2 * 1.6, r2 * 1.1, r2 * 0.6, r2 * 0.6, r2 * 0.4, Math.PI / 4);
          fins(m, bc, 4, r2 * 0.6, -Lb + r2 * 0.6, r2 * 3.2, r2 * 1.8, r2 * 1.5, r2 * 1.0, Math.PI / 4);
        } else if (k === 'gbomb') {
          // JDAM-подобный хвостовой комплект: обтекатель, стрейки, рули
          m.add(latheZ([[r2, -Lb * 0.25], [r2 * 0.98, -Lb + r2 * 0.4], [r2 * 0.7, -Lb]], 14), 0x6b7074);
          fins(m, 0x6b7074, 4, r2 * 0.8, -Lb + r2 * 0.4, r2 * 1.3, r2 * 0.9, r2 * 0.7, r2 * 0.25, Math.PI / 4);
          fins(m, bc, 2, r2, Lb * 0.1, r2 * 3, r2 * 3, r2 * 0.18, 0, 0, 0.015);
          if (wid === 'gbu39') fins(m, 0x8a8e86, 2, r2, 0, len2 * 0.6, len2 * 0.3, len2 * 0.35, len2 * 0.1, 0, 0.02); // складные крылья
        } else {
          // конический стабилизатор Mk 82
          fins(m, bc, 4, r2 * 0.55, -Lb + r2 * 0.55, r2 * 2.2, r2 * 1.4, r2 * 0.85, r2 * 0.8, Math.PI / 4, 0.02);
        }
        if (k === 'cluster') { band(m, 0x2f2f2f, r2, 0, 0.03); band(m, 0x2f2f2f, r2, -Lb * 0.1, 0.03); }
      }
      m.box(0x4a4c4e, 0.04, 0.05, 0.08, 0, r2 + 0.02, Lb * 0.18); m.box(0x4a4c4e, 0.04, 0.05, 0.08, 0, r2 + 0.02, -Lb * 0.18);
      len = len2;
    } else if (k === 'rocket') {
      // блок НАР: Б-8 / LAU — торец с трубами
      var rp = wid === 's13' ? 0.21 : 0.26, lp = wid === 's13' ? 2.4 : 2.2, Lp = lp / 2, pc = ru ? 0x7d8070 : 0x9a9ea0;
      m.add(latheZ([[0.0001, -Lp - 0.25], [rp * 0.6, -Lp - 0.15], [rp, -Lp + 0.05], [rp, Lp - 0.05], [rp * 0.98, Lp]], 18), pc);
      m.add(new THREE.CircleGeometry(rp * 0.97, 18), 0x2a2b2c, 0, 0, Lp + 0.002);
      var n = wid === 's13' ? 5 : wid === 'hydra' ? 7 : 20, ring = n > 7 ? [1, 7, 12] : [1, n - 1];
      var tubes = [[0, 0]];
      if (n === 20) { for (var t1 = 0; t1 < 7; t1++) tubes.push([Math.cos(t1 / 7 * 6.283) * rp * 0.42, Math.sin(t1 / 7 * 6.283) * rp * 0.42]); for (var t2 = 0; t2 < 12; t2++) tubes.push([Math.cos(t2 / 12 * 6.283) * rp * 0.78, Math.sin(t2 / 12 * 6.283) * rp * 0.78]); }
      else for (var t3 = 0; t3 < n - 1; t3++) tubes.push([Math.cos(t3 / (n - 1) * 6.283) * rp * 0.6, Math.sin(t3 / (n - 1) * 6.283) * rp * 0.6]);
      var tr = n === 20 ? rp * 0.13 : rp * 0.24;
      tubes.forEach(function (tp) {
        m.add(new THREE.CylinderGeometry(tr, tr, 0.03, 10, 1, true), 0x4a4c4c, tp[0], tp[1], Lp, Math.PI / 2, 0, 0);
        m.add(new THREE.CircleGeometry(tr * 0.8, 10), 0x080808, tp[0], tp[1], Lp + 0.004);
        // головки ракет чуть видны в трубах
        m.add(new THREE.ConeGeometry(tr * 0.6, tr * 1.2, 8), 0xb8a06a, tp[0], tp[1], Lp - 0.05, Math.PI / 2, 0, 0);
      });
      band(m, 0x3a3c3e, rp, Lp - 0.15, 0.04); band(m, 0x3a3c3e, rp, -Lp + 0.2, 0.04);
      m.box(0x4a4c4e, 0.05, 0.05, 0.6, 0, rp + 0.02, 0);
      len = lp;
    } else if (k === 'tank') {
      var rt = 0.38, Lt = 2.0;
      var prof3 = [[0, Lt]];
      for (var q = 1; q <= 7; q++) { var h = q / 7; prof3.push([rt * Math.sin(h * Math.PI / 2), Lt - rt * 2.6 * (1 - Math.cos(h * Math.PI / 2))]); }
      prof3.push([rt, -Lt * 0.3]); for (var q2 = 1; q2 <= 6; q2++) { var h2 = q2 / 6; prof3.push([rt * Math.cos(h2 * Math.PI / 2 * 0.92), -Lt * 0.3 - (Lt * 0.7) * Math.sin(h2 * Math.PI / 2)]); }
      m.add(latheZ(prof3, 20), 0x9a9fa3);
      fins(m, 0x9a9fa3, 3, rt * 0.4, -Lt * 0.85, 0.35, 0.18, 0.18, 0.1, -Math.PI / 2, 0.01);
      band(m, 0x6a6e72, rt, 0.25, 0.02); band(m, 0x6a6e72, rt, -0.35, 0.02);
      m.box(0x6a6e72, 0.06, 0.06, 0.9, 0, rt + 0.02, 0);
      len = Lt * 2;
    } else if (k === 'pod') {
      var rq = 0.19, Lq = 1.25, pq = wid === 'tpod' ? 0x8a8f94 : 0x6e7378;
      m.add(latheZ([[0.0001, -Lq - 0.1], [rq * 0.7, -Lq], [rq, -Lq + 0.15], [rq, Lq - 0.3], [rq * 0.96, Lq - 0.15]], 16), pq);
      if (wid === 'tpod') {
        // поворотная головка с окнами оптики
        m.add(new THREE.SphereGeometry(rq * 0.98, 16, 10), pq, 0, 0, Lq - 0.15);
        m.add(new THREE.CircleGeometry(rq * 0.45, 14), glass, 0, -rq * 0.42, Lq - 0.06, 0.6, 0, 0);
        m.add(new THREE.CircleGeometry(rq * 0.22, 10), 0x30404a, rq * 0.42, -rq * 0.2, Lq - 0.1, 0.3, 0.9, 0);
      } else {
        m.add(latheZ([[rq * 0.96, Lq - 0.15], [rq * 0.6, Lq + 0.05], [0, Lq + 0.12]], 14), 0x2b2c2d);
        m.add(latheZ([[0, -Lq - 0.1], [rq * 0.55, -Lq - 0.08], [0, -Lq - 0.25]], 10), 0x2b2c2d);
        m.box(0x2b2c2d, 0.02, rq * 0.6, 0.4, 0, -rq * 1.15, -0.3);
      }
      m.box(0x4a4c4e, 0.05, 0.05, 0.8, 0, rq + 0.02, 0);
      len = Lq * 2;
    } else return null;
    var mesh = m.mesh(storeMat());
    mesh.geometry.userData.keep = true;
    return { geo: mesh.geometry, len: len };
  }
  SF.storeMesh = function (wid) {
    mats();
    var w = SF.WEAPONS[wid]; if (!w) return null;
    var c = STORE_CACHE[wid];
    if (c === undefined) { c = STORE_CACHE[wid] = buildStore(wid, w); }
    if (!c) return null;
    var g = new THREE.Group();
    var mesh = new THREE.Mesh(c.geo, storeMat()); g.add(mesh);
    g.userData.len = c.len;
    return g;
  };

  SF.attachStores = function (g, loadout) {
    var ud = g.userData;
    (ud.stores || []).forEach(function (s) { if (s.mesh.parent) s.mesh.parent.remove(s.mesh); });
    ud.stores = [];
    var spec = ud.spec;
    var internal = spec.bay || spec.bayInt;
    var hard = ud.hard.slice();
    var bay = ud.P.bay;
    var bayN = 0;
    loadout.forEach(function (it) {
      var w = SF.WEAPONS[it.id]; if (!w || it.count <= 0) return;
      if (w.kind === 'gunship' || w.kind === 'cargo') return;
      var internalThis = internal && w.kind !== 'tank' && w.kind !== 'pod' && !(spec.bayInt && (w.kind === 'tank'));
      if (spec.id === 'b52h' && (w.kind === 'cruise' || w.kind === 'ship' || it.id === 'gbu31')) internalThis = false; // внешние пилоны B-52
      if (spec.id === 'tu22m3' && w.kind === 'ship') internalThis = false;
      var vis = Math.min(it.count, internalThis ? 12 : (w.kind === 'rocket' ? 4 : 6));
      for (var i = 0; i < vis; i++) {
        var mesh = SF.storeMesh(it.id); if (!mesh) break;
        if (internalThis && bay) {
          var cols = Math.max(1, Math.floor(bay.w / 0.9)), row = Math.floor(bayN / cols), col = bayN % cols;
          var len = mesh.userData.len || 3;
          mesh.position.set((col - (cols - 1) / 2) * 0.9, (bay.y != null ? bay.y : -(ud.P.H || 2) * 0.48) + 0.6 + (row % 2) * 0.7, bay.z + bay.l / 2 - len / 2 - 0.3 - Math.floor(row / 2) * (len + 0.3));
          bayN++;
          if (Math.abs(mesh.position.z - bay.z) > bay.l / 2) { mesh.visible = false; }
          mesh.userData.internal = 1;
        } else {
          var h = hard.shift(); if (!h) { break; }
          mesh.position.copy(h);
          if (w.kind === 'bomb' || w.kind === 'gbomb' || w.kind === 'cluster') mesh.position.y -= 0.15;
        }
        g.add(mesh);
        ud.stores.push({ id: it.id, mesh: mesh, total: it.count });
      }
    });
  };
  // скрыть израсходованное
  SF.updateStores = function (g, ammo) {
    var ud = g.userData; var groups = {};
    ud.stores.forEach(function (s) { (groups[s.id] = groups[s.id] || []).push(s); });
    Object.keys(groups).forEach(function (id) {
      var arr = groups[id]; var left = ammo[id] || 0; var tot = arr[0].total;
      var showN = Math.ceil(arr.length * left / Math.max(1, tot));
      arr.forEach(function (s, i) { if (!s.mesh.userData.hiddenByBay) s.mesh.visible = i < showN && !s.lost; });
    });
  };
  SF.setSweep = function (g, t) {
    (g.userData.vg || []).forEach(function (p) { p.rotation.y = p.userData.side * (0.15 + t * 0.95) * 1; });
  };
  SF.setBay = function (g, t) {
    var ud = g.userData; ud.bayOpen = t;
    ud.bayDoors.forEach(function (p) { p.rotation.z = p.userData.side * t * 1.35; });
  };
  SF.setGear = function (g, t) {
    var ud = g.userData; if (!ud.gear) return;
    ud.gear.visible = t > 0.05; ud.gear.scale.y = Math.max(0.05, t);
  };
  SF.setFlame = function (g, thr, ab, t) {
    var fl = g.userData.flames; if (!fl) return;
    for (var i = 0; i < fl.length; i++) {
      var f = fl[i];
      // на максимале без форсажа днём факела почти не видно — лишь слабое свечение в сопле
      f.visible = ab > 0.01 || thr > 0.85;
      var s = ab > 0.01 ? (0.75 + ab * 0.6 + Math.sin(t * 60 + i) * 0.06) : 0.35;
      var it = ab > 0.01 ? 0.55 + ab * 0.5 + Math.sin(t * 47 + i * 2) * 0.08 : (thr - 0.85) * 1.2;
      f.scale.set(1, 1, Math.max(0.05, s));
      for (var c = 0; c < f.children.length; c++) { var u = f.children[c].material.uniforms; if (u) { u.uI.value = it; u.uT.value = t * 30; } }
    }
    var pr = g.userData.props;
    if (pr) for (var j = 0; j < pr.length; j++) pr[j].rotation.z += (pr[j].userData.rev ? -1 : 1) * (0.4 + thr * 0.8);
  };
})();
