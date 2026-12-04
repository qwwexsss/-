// SKYFRONT — 3D-кабина. Компоновка по семействам реальных кабин:
//  F-16 (боковая ручка, широкий ИЛС, пульт UFC), F-15C/F-14/Tornado (стрелочные приборы),
//  F-15E/F/A-18/Typhoon/Rafale/Gripen (три цветных дисплея), F-22 (шесть дисплеев), F-35/KAAN/J-20 (панорамный экран),
//  МиГ-25/МиГ-27/Су-24 (бирюзовая доска, «круглые» приборы), Су-27СМ/МиГ-29СМТ (бирюзовая доска + два МФИ),
//  Су-35/Су-30/МиГ-35/Су-34/Су-57 (чёрная доска, два больших МФИ), Су-25 (бронированная «ванна», рамный фонарь),
//  тяжёлые машины (два места, штурвалы, центральный пульт РУД, второй пилот справа).
// Группа крепится к камере: камера смотрит в −Z, верх +Y, единицы — метры.
// Всё статичное слито в один меш с цветами вершин, доска — одна канва: мало вызовов отрисовки на телефоне.
var SF = window.SF || (window.SF = {});

(function () {
  var D2R = Math.PI / 180;
  // ---------- слияние статичной геометрии в один меш ----------
  var tmpO = new THREE.Object3D(), tmpC = new THREE.Color();
  function Mg() { this.p = []; this.n = []; this.c = []; }
  Mg.prototype.add = function (geo, col, x, y, z, rx, ry, rz, sx, sy, sz, base) {
    tmpO.position.set(x || 0, y || 0, z || 0); tmpO.rotation.set(rx || 0, ry || 0, rz || 0); tmpO.scale.set(sx || 1, sy || 1, sz || 1); tmpO.updateMatrix();
    var m = base ? base.clone().multiply(tmpO.matrix) : tmpO.matrix;
    var g = (geo.index ? geo.toNonIndexed() : geo.clone()); g.applyMatrix4(m);
    var P = g.attributes.position.array, N = g.attributes.normal.array;
    tmpC.set(col);
    for (var i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (var j = 0; j < P.length / 3; j++) this.c.push(tmpC.r, tmpC.g, tmpC.b);
    g.dispose(); if (geo !== g && !geo.userData.keep) geo.dispose();
  };
  Mg.prototype.box = function (col, w, h, d, x, y, z, rx, ry, rz, base) { this.add(new THREE.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz, 1, 1, 1, base); };
  Mg.prototype.cyl = function (col, r1, r2, h, seg, x, y, z, rx, ry, rz, base) { this.add(new THREE.CylinderGeometry(r1, r2, h, seg || 8), col, x, y, z, rx, ry, rz, 1, 1, 1, base); };
  Mg.prototype.ring = function (col, r, t, x, y, z, base) { this.add(new THREE.TorusGeometry(r, t, 4, 20), col, x, y, z, 0, 0, 0, 1, 1, 1, base); };
  // стойка между двумя точками
  Mg.prototype.strut = function (col, a, b, r, base) {
    var d = new THREE.Vector3().subVectors(b, a), L = d.length();
    var geo = new THREE.CylinderGeometry(r, r, L, 8);
    var q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    var e = new THREE.Euler().setFromQuaternion(q);
    this.add(geo, col, a.x + d.x / 2, a.y + d.y / 2, a.z + d.z / 2, e.x, e.y, e.z, 1, 1, 1, base);
  };
  Mg.prototype.mesh = function (mat) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  };
  SF.MergeGeo = Mg;

  var MAT = null;
  function mats() {
    if (MAT) return MAT;
    MAT = {
      vc: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x1c1c1c, fog: false }),
      glass: new THREE.MeshBasicMaterial({ color: 0x9dffc8, transparent: true, opacity: 0.08, depthWrite: false, fog: false, side: THREE.DoubleSide }),
      glassRu: new THREE.MeshBasicMaterial({ color: 0x7fd8c0, transparent: true, opacity: 0.13, depthWrite: false, fog: false, side: THREE.DoubleSide }),
      mirror: new THREE.MeshBasicMaterial({ color: 0x8fa3b5, fog: false }),
      warn: new THREE.MeshBasicMaterial({ color: 0xff5a3a, fog: false })
    };
    return MAT;
  }

  // ---------- семейства кабин ----------
  var FAM = {
    f16c: 'f16', f2: 'f16',
    f15c: 'wold', f14d: 'wold', tornado: 'wold', tornadoecr: 'wold', f111: 'wold', m2000: 'wold',
    f117: 'wmix', a10c: 'wmix', av8b: 'wmix',
    f15e: 'w3', f15ex: 'w3', f15i: 'w3', fa18e: 'w3', fa18f: 'w3', ea18g: 'w3', typhoon: 'w3', rafale: 'w3', rafalem: 'w3', gripen: 'w3', j10c: 'w3',
    f22: 'f22',
    f35a: 'pano', kaan: 'pano', j20: 'pano', j35a: 'pano', kf21: 'pano',
    mig25bm: 'rold', mig27: 'rold', su24m: 'rold', su33: 'rold', mig31bm: 'rold', mig31k: 'rold',
    su27sm: 'rmod', mig29smt: 'rmod',
    su35s: 'su35', su30sm2: 'rglass', mig35: 'rglass', su34: 'rglass', j16: 'rglass', su57: 'rglass',
    su25sm3: 'su25',
    // собственные компоновки отдельных машин
    f14d: 'f14', f15c: 'f15c', typhoon: 'typhoon', rafale: 'rafale', rafalem: 'rafale', gripen: 'gripen', su57: 'su57',
    mig31bm: 'mig31', mig31k: 'mig31', mig25bm: 'mig31', f117: 'f117', su24m: 'side', su34: 'side', f111: 'side', a10c: 'wmix', j10c: 'gripen', j16: 'rglass'
  };
  // индивидуальные цвета доски у отдельных машин
  var ACCOL = {
    su57: [0x2a2d30, 0x1b1d1f], j20: [0x2f3438, 0x202427], j10c: [0x3a4248, 0x262c30], j16: [0x34393d, 0x23272a], j35a: [0x2f3438, 0x202427],
    typhoon: [0x30353a, 0x202428], rafale: [0x2c3034, 0x1d2023], rafalem: [0x2c3034, 0x1d2023], gripen: [0x2e3236, 0x1f2225],
    mig31bm: [0x4b9894, 0x2f6c69], mig25bm: [0x52a19c, 0x336f6c], su24m: [0x4b9894, 0x2f6c69], su34: [0x3a5a5c, 0x263e40],
    f14d: [0x464a4e, 0x2e3134], f117: [0x2a2c2e, 0x1a1b1c], a10c: [0x40444a, 0x2a2d31], kaan: [0x2d3236, 0x1e2124], kf21: [0x2d3236, 0x1e2124]
  };
  // число двигателей у тяжёлых машин (столько указателей оборотов/температуры)
  var ENG = { b52h: 8, b36: 6, b47: 6, xb70: 6, tu95ms: 4, tu160m: 4, b1b: 4, b2: 4, pakda: 4, m50: 4, c130: 4, ac130j: 4, kc135: 4, il78: 4, tu22m3: 2, b21: 2 };
  // цвет доски, рамы, ИЛС, ручка, фонарь
  var STY = {
    f16: { pan: 0x3b4045, edge: 0x2a2e32, hud: 'wide', stick: 'side', frame: 'bubble', ru: 0 },
    wold: { pan: 0x3a3e42, edge: 0x272a2d, hud: 'std', stick: 'center', frame: 'bow', ru: 0 },
    wmix: { pan: 0x3a3e42, edge: 0x272a2d, hud: 'std', stick: 'center', frame: 'bow', ru: 0 },
    w3: { pan: 0x34383c, edge: 0x24272a, hud: 'std', stick: 'center', frame: 'bow', ru: 0 },
    f22: { pan: 0x2e3135, edge: 0x1f2124, hud: 'wide', stick: 'side', frame: 'bubble', ru: 0 },
    pano: { pan: 0x2b2e31, edge: 0x1d1f21, hud: 'none', stick: 'side', frame: 'bubble', ru: 0 },
    rold: { pan: 0x4b9894, edge: 0x2f6c69, hud: 'ru', stick: 'center', frame: 'bow', ru: 1 },
    rmod: { pan: 0x4a9692, edge: 0x2e6a67, hud: 'ru', stick: 'center', frame: 'bow', ru: 1 },
    rglass: { pan: 0x2d3133, edge: 0x1e2022, hud: 'ru', stick: 'center', frame: 'bow', ru: 1 },
    su25: { pan: 0x4b9894, edge: 0x2f6c69, hud: 'ru', stick: 'center', frame: 'framed', ru: 1 },
    f14: { pan: 0x464a4e, edge: 0x2e3134, hud: 'std', stick: 'center', frame: 'bow', ru: 0 },
    f15c: { pan: 0x3a3e42, edge: 0x272a2d, hud: 'std', stick: 'center', frame: 'bubble', ru: 0 },
    typhoon: { pan: 0x30353a, edge: 0x202428, hud: 'wide', stick: 'center', frame: 'bow', ru: 0 },
    rafale: { pan: 0x2c3034, edge: 0x1d2023, hud: 'wide', stick: 'side', frame: 'bow', ru: 0 },
    gripen: { pan: 0x2e3236, edge: 0x1f2225, hud: 'wide', stick: 'center', frame: 'bubble', ru: 0 },
    su57: { pan: 0x2a2d30, edge: 0x1b1d1f, hud: 'ru', stick: 'center', frame: 'bubble', ru: 1 },
    mig31: { pan: 0x4b9894, edge: 0x2f6c69, hud: 'ru', stick: 'center', frame: 'framed', ru: 1 },
    f117: { pan: 0x2a2c2e, edge: 0x1a1b1c, hud: 'std', stick: 'center', frame: 'framed', ru: 0 },
    su35: { pan: 0x7b94a1, edge: 0x5b717d, hud: 'ru', stick: 'center', frame: 'bow', ru: 1 },
    side: { pan: 0x4b9894, edge: 0x2f6c69, hud: 'ru', stick: 'center', frame: 'bow', ru: 1 },
    heavy: { pan: 0x3a3e42, edge: 0x272a2d, hud: 'none', stick: 'yoke', frame: 'heavy', ru: 0 }
  };
  var SUIT = { us: 0x6f7255, ru: 0x8c7b58, eu: 0x5d6450, cn: 0x5b6650, tr: 0x6a6b52, jp: 0x6a6f58, kr: 0x67704f, il: 0x7c7a5c };

  // ---------- компоновки доски (нормированные координаты: x,y от левого верхнего угла; r — доля высоты) ----------
  function lampsW() { return ['MASTER', 'FIRE', 'ENG', 'HYD', 'FUEL', 'GEAR', 'LAUNCH', 'LOCK']; }
  function lampsR() { return ['ОТКАЗ', 'ПОЖАР', 'ДВИГ', 'ГИДР', 'ТОПЛ', 'ШАССИ', 'ПУСК', 'ОБЛУЧ']; }
  var LAY = {
    f16: function () {
      return [
        { k: 'ufc', x: 0.37, y: 0.02, w: 0.26, h: 0.24 },
        { k: 'mfd', f: 'radar', x: 0.04, y: 0.34, w: 0.245, h: 0.62 },
        { k: 'mfd', f: 'stores', x: 0.715, y: 0.34, w: 0.245, h: 0.62 },
        { k: 'g', f: 'adi', x: 0.5, y: 0.5, r: 0.17 },
        { k: 'g', f: 'hsi', x: 0.5, y: 0.84, r: 0.14 },
        { k: 'g', f: 'spd', x: 0.37, y: 0.52, r: 0.1 },
        { k: 'g', f: 'alt', x: 0.63, y: 0.52, r: 0.1 },
        { k: 'g', f: 'aoa', x: 0.37, y: 0.8, r: 0.08 },
        { k: 'g', f: 'vvi', x: 0.63, y: 0.8, r: 0.08 },
        { k: 'g', f: 'rwr', x: 0.8, y: 0.15, r: 0.13 },
        { k: 'lamps', x: 0.05, y: 0.04, w: 0.24, h: 0.24 },
        { k: 'sw', x: 0.67, y: 0.06, w: 0.06, n: 2 }
      ];
    },
    wold: function () {
      return [
        { k: 'g', f: 'adi', x: 0.5, y: 0.36, r: 0.2 },
        { k: 'g', f: 'hsi', x: 0.5, y: 0.8, r: 0.16 },
        { k: 'g', f: 'spd', x: 0.33, y: 0.3, r: 0.12 },
        { k: 'g', f: 'aoa', x: 0.33, y: 0.62, r: 0.1 },
        { k: 'g', f: 'g', x: 0.33, y: 0.88, r: 0.09 },
        { k: 'g', f: 'alt', x: 0.67, y: 0.3, r: 0.12 },
        { k: 'g', f: 'vvi', x: 0.67, y: 0.62, r: 0.1 },
        { k: 'g', f: 'clock', x: 0.67, y: 0.88, r: 0.09 },
        { k: 'mfd', f: 'radar', x: 0.04, y: 0.12, w: 0.2, h: 0.5 },
        { k: 'g', f: 'rwr', x: 0.13, y: 0.82, r: 0.13 },
        { k: 'g', f: 'rpm', x: 0.8, y: 0.2, r: 0.085 }, { k: 'g', f: 'rpm', x: 0.92, y: 0.2, r: 0.085 },
        { k: 'g', f: 'egt', x: 0.8, y: 0.44, r: 0.085 }, { k: 'g', f: 'egt', x: 0.92, y: 0.44, r: 0.085 },
        { k: 'g', f: 'fuel', x: 0.86, y: 0.72, r: 0.12 },
        { k: 'lamps', x: 0.39, y: 0.02, w: 0.22, h: 0.12 }
      ];
    },
    wmix: function () {
      return [
        { k: 'mfd', f: 'map', x: 0.03, y: 0.3, w: 0.25, h: 0.65 },
        { k: 'mfd', f: 'stores', x: 0.72, y: 0.3, w: 0.25, h: 0.65 },
        { k: 'g', f: 'adi', x: 0.5, y: 0.42, r: 0.17 },
        { k: 'g', f: 'hsi', x: 0.5, y: 0.82, r: 0.14 },
        { k: 'g', f: 'spd', x: 0.36, y: 0.4, r: 0.09 }, { k: 'g', f: 'alt', x: 0.64, y: 0.4, r: 0.09 },
        { k: 'g', f: 'g', x: 0.36, y: 0.75, r: 0.08 }, { k: 'g', f: 'vvi', x: 0.64, y: 0.75, r: 0.08 },
        { k: 'ufc', x: 0.36, y: 0.02, w: 0.28, h: 0.17 },
        { k: 'lamps', x: 0.04, y: 0.03, w: 0.22, h: 0.2 },
        { k: 'g', f: 'rwr', x: 0.84, y: 0.13, r: 0.11 }
      ];
    },
    w3: function () {
      return [
        { k: 'mfd', f: 'radar', x: 0.03, y: 0.08, w: 0.27, h: 0.66 },
        { k: 'mfd', f: 'stores', x: 0.7, y: 0.08, w: 0.27, h: 0.66 },
        { k: 'mfd', f: 'map', x: 0.355, y: 0.36, w: 0.29, h: 0.62 },
        { k: 'ufc', x: 0.36, y: 0.02, w: 0.28, h: 0.3 },
        { k: 'g', f: 'adi', x: 0.1, y: 0.87, r: 0.1 }, { k: 'g', f: 'alt', x: 0.23, y: 0.87, r: 0.1 },
        { k: 'g', f: 'spd', x: 0.77, y: 0.87, r: 0.1 }, { k: 'g', f: 'rwr', x: 0.9, y: 0.87, r: 0.1 }
      ];
    },
    f22: function () {
      return [
        { k: 'scr', f: 'ufc', x: 0.2, y: 0.02, w: 0.18, h: 0.22 }, { k: 'scr', f: 'lampsx', x: 0.62, y: 0.02, w: 0.18, h: 0.22 },
        { k: 'scr', f: 'adi', x: 0.41, y: 0.02, w: 0.18, h: 0.22 },
        { k: 'mfd', f: 'map', x: 0.33, y: 0.29, w: 0.34, h: 0.69 },
        { k: 'mfd', f: 'radar', x: 0.05, y: 0.36, w: 0.26, h: 0.56 },
        { k: 'mfd', f: 'stores', x: 0.69, y: 0.36, w: 0.26, h: 0.56 }
      ];
    },
    pano: function () {
      return [
        { k: 'pano', x: 0.05, y: 0.28, w: 0.9, h: 0.68, f: ['map', 'radar', 'stores', 'engine'] },
        { k: 'scr', f: 'adi', x: 0.43, y: 0.03, w: 0.14, h: 0.21 },
        { k: 'lamps', x: 0.62, y: 0.04, w: 0.2, h: 0.18 }
      ];
    },
    rold: function () {
      return [
        { k: 'g', f: 'adi', x: 0.5, y: 0.4, r: 0.21 },
        { k: 'g', f: 'hsi', x: 0.5, y: 0.82, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.32, y: 0.3, r: 0.12 },
        { k: 'g', f: 'aoa', x: 0.32, y: 0.62, r: 0.1 },
        { k: 'g', f: 'g', x: 0.32, y: 0.88, r: 0.085 },
        { k: 'g', f: 'alt', x: 0.68, y: 0.3, r: 0.12 },
        { k: 'g', f: 'vvi', x: 0.68, y: 0.62, r: 0.1 },
        { k: 'g', f: 'clock', x: 0.68, y: 0.88, r: 0.085 },
        { k: 'mfd', f: 'tv', x: 0.81, y: 0.06, w: 0.17, h: 0.42 },
        { k: 'g', f: 'rpm', x: 0.85, y: 0.62, r: 0.09 }, { k: 'g', f: 'egt', x: 0.94, y: 0.62, r: 0.06 },
        { k: 'g', f: 'fuel', x: 0.89, y: 0.86, r: 0.09 },
        { k: 'g', f: 'rwr', x: 0.13, y: 0.24, r: 0.12 },
        { k: 'lamps', x: 0.03, y: 0.5, w: 0.2, h: 0.42 }
      ];
    },
    rmod: function () {
      return [
        { k: 'mfd', f: 'radar', x: 0.06, y: 0.24, w: 0.25, h: 0.62 },
        { k: 'mfd', f: 'stores', x: 0.69, y: 0.24, w: 0.25, h: 0.62 },
        { k: 'g', f: 'adi', x: 0.5, y: 0.38, r: 0.18 },
        { k: 'g', f: 'hsi', x: 0.5, y: 0.8, r: 0.14 },
        { k: 'g', f: 'spd', x: 0.37, y: 0.3, r: 0.085 }, { k: 'g', f: 'alt', x: 0.63, y: 0.3, r: 0.085 },
        { k: 'g', f: 'aoa', x: 0.37, y: 0.62, r: 0.08 }, { k: 'g', f: 'vvi', x: 0.63, y: 0.62, r: 0.08 },
        { k: 'g', f: 'g', x: 0.37, y: 0.88, r: 0.07 }, { k: 'g', f: 'rpm', x: 0.63, y: 0.88, r: 0.07 },
        { k: 'lamps', x: 0.06, y: 0.02, w: 0.2, h: 0.18 },
        { k: 'g', f: 'rwr', x: 0.83, y: 0.11, r: 0.1 }
      ];
    },
    rglass: function () {
      return [
        { k: 'mfd', f: 'radar', x: 0.08, y: 0.18, w: 0.36, h: 0.78 },
        { k: 'mfd', f: 'map', x: 0.56, y: 0.18, w: 0.36, h: 0.78 },
        { k: 'scr', f: 'adi', x: 0.45, y: 0.42, w: 0.1, h: 0.28 },
        { k: 'ufc', x: 0.38, y: 0.01, w: 0.24, h: 0.15 },
        { k: 'g', f: 'spd', x: 0.95, y: 0.4, r: 0.065 }, { k: 'g', f: 'alt', x: 0.95, y: 0.6, r: 0.065 },
        { k: 'lamps', x: 0.08, y: 0.02, w: 0.2, h: 0.14 }
      ];
    },
    su25: function () {
      return [
        { k: 'g', f: 'adi', x: 0.46, y: 0.4, r: 0.2 },
        { k: 'g', f: 'hsi', x: 0.46, y: 0.82, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.28, y: 0.28, r: 0.11 },
        { k: 'g', f: 'aoa', x: 0.28, y: 0.58, r: 0.09 },
        { k: 'g', f: 'g', x: 0.28, y: 0.84, r: 0.085 },
        { k: 'g', f: 'alt', x: 0.64, y: 0.28, r: 0.11 },
        { k: 'g', f: 'vvi', x: 0.64, y: 0.58, r: 0.09 },
        { k: 'g', f: 'clock', x: 0.64, y: 0.84, r: 0.085 },
        { k: 'mfd', f: 'stores', x: 0.75, y: 0.12, w: 0.2, h: 0.5 },
        { k: 'g', f: 'rpm', x: 0.79, y: 0.8, r: 0.08 }, { k: 'g', f: 'rpm', x: 0.91, y: 0.8, r: 0.08 },
        { k: 'g', f: 'rwr', x: 0.1, y: 0.22, r: 0.11 },
        { k: 'lamps', x: 0.03, y: 0.45, w: 0.16, h: 0.48 }
      ];
    },
    f14: function () {
      // F-14: аналоговая доска, крупный VDI в центре, под ним HSD, слева ряд «лент» скорости/угла атаки
      return [
        { k: 'mfd', f: 'adi', x: 0.37, y: 0.04, w: 0.26, h: 0.42 },
        { k: 'mfd', f: 'map', x: 0.39, y: 0.52, w: 0.22, h: 0.44 },
        { k: 'g', f: 'spd', x: 0.27, y: 0.2, r: 0.1 }, { k: 'g', f: 'aoa', x: 0.27, y: 0.48, r: 0.09 }, { k: 'g', f: 'g', x: 0.27, y: 0.74, r: 0.08 },
        { k: 'g', f: 'alt', x: 0.73, y: 0.2, r: 0.1 }, { k: 'g', f: 'vvi', x: 0.73, y: 0.48, r: 0.09 }, { k: 'g', f: 'clock', x: 0.73, y: 0.74, r: 0.08 },
        { k: 'g', f: 'rwr', x: 0.12, y: 0.2, r: 0.11 }, { k: 'lamps', x: 0.03, y: 0.42, w: 0.18, h: 0.3 },
        { k: 'g', f: 'rpm', x: 0.84, y: 0.18, r: 0.075 }, { k: 'g', f: 'rpm', x: 0.94, y: 0.18, r: 0.075 },
        { k: 'g', f: 'egt', x: 0.84, y: 0.42, r: 0.075 }, { k: 'g', f: 'egt', x: 0.94, y: 0.42, r: 0.075 },
        { k: 'g', f: 'fuel', x: 0.89, y: 0.74, r: 0.11 }, { k: 'sw', x: 0.08, y: 0.88, w: 0.12, n: 4 }
      ];
    },
    f15c: function () {
      // F-15C: экран РЛС слева вверху, «шестёрка» аналоговых приборов, справа — двигатели
      return [
        { k: 'mfd', f: 'radar', x: 0.03, y: 0.04, w: 0.24, h: 0.55 },
        { k: 'g', f: 'adi', x: 0.5, y: 0.38, r: 0.19 }, { k: 'g', f: 'hsi', x: 0.5, y: 0.82, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.34, y: 0.28, r: 0.11 }, { k: 'g', f: 'aoa', x: 0.34, y: 0.6, r: 0.09 },
        { k: 'g', f: 'alt', x: 0.66, y: 0.28, r: 0.11 }, { k: 'g', f: 'vvi', x: 0.66, y: 0.6, r: 0.09 },
        { k: 'mfd', f: 'stores', x: 0.76, y: 0.04, w: 0.2, h: 0.36 }, { k: 'g', f: 'rwr', x: 0.14, y: 0.8, r: 0.12 },
        { k: 'g', f: 'rpm', x: 0.8, y: 0.6, r: 0.075 }, { k: 'g', f: 'rpm', x: 0.92, y: 0.6, r: 0.075 }, { k: 'g', f: 'fuel', x: 0.86, y: 0.86, r: 0.09 },
        { k: 'g', f: 'g', x: 0.34, y: 0.86, r: 0.075 }, { k: 'g', f: 'clock', x: 0.66, y: 0.86, r: 0.075 }
      ];
    },
    typhoon: function () {
      // Typhoon: три одинаковых цветных МФИ в ряд, пульт ввода сверху
      return [
        { k: 'mfd', f: 'radar', x: 0.03, y: 0.3, w: 0.29, h: 0.66 }, { k: 'mfd', f: 'map', x: 0.355, y: 0.3, w: 0.29, h: 0.66 },
        { k: 'mfd', f: 'stores', x: 0.68, y: 0.3, w: 0.29, h: 0.66 },
        { k: 'ufc', x: 0.36, y: 0.01, w: 0.28, h: 0.25 }, { k: 'lamps', x: 0.05, y: 0.03, w: 0.25, h: 0.2 },
        { k: 'scr', f: 'adi', x: 0.72, y: 0.02, w: 0.14, h: 0.24 }, { k: 'g', f: 'alt', x: 0.93, y: 0.14, r: 0.08 }
      ];
    },
    rafale: function () {
      // Rafale: большой центральный «головной» дисплей и два боковых сенсорных экрана
      return [
        { k: 'mfd', f: 'map', x: 0.3, y: 0.05, w: 0.4, h: 0.48 },
        { k: 'mfd', f: 'radar', x: 0.03, y: 0.36, w: 0.25, h: 0.6 }, { k: 'mfd', f: 'stores', x: 0.72, y: 0.36, w: 0.25, h: 0.6 },
        { k: 'scr', f: 'adi', x: 0.38, y: 0.6, w: 0.24, h: 0.36 }, { k: 'lamps', x: 0.03, y: 0.03, w: 0.24, h: 0.26 },
        { k: 'g', f: 'spd', x: 0.8, y: 0.16, r: 0.09 }, { k: 'g', f: 'alt', x: 0.92, y: 0.16, r: 0.09 }
      ];
    },
    gripen: function () {
      // Gripen: три широких дисплея, резервные приборы — маленькие
      return [
        { k: 'mfd', f: 'adi', x: 0.03, y: 0.2, w: 0.3, h: 0.72 }, { k: 'mfd', f: 'map', x: 0.35, y: 0.2, w: 0.3, h: 0.72 },
        { k: 'mfd', f: 'radar', x: 0.67, y: 0.2, w: 0.3, h: 0.72 },
        { k: 'ufc', x: 0.38, y: 0.0, w: 0.24, h: 0.16 }, { k: 'g', f: 'spd', x: 0.08, y: 0.09, r: 0.07 }, { k: 'g', f: 'alt', x: 0.18, y: 0.09, r: 0.07 },
        { k: 'g', f: 'rwr', x: 0.88, y: 0.09, r: 0.07 }
      ];
    },
    su57: function () {
      // Су-57: два больших широкоформатных индикатора и маленький резервный между ними
      return [
        { k: 'mfd', f: 'radar', x: 0.05, y: 0.12, w: 0.41, h: 0.84 }, { k: 'mfd', f: 'map', x: 0.54, y: 0.12, w: 0.41, h: 0.84 },
        { k: 'scr', f: 'adi', x: 0.465, y: 0.3, w: 0.07, h: 0.3 }, { k: 'ufc', x: 0.4, y: 0.0, w: 0.2, h: 0.1 },
        { k: 'lamps', x: 0.455, y: 0.66, w: 0.09, h: 0.3 }
      ];
    },
    mig31: function () {
      // МиГ-31: «бирюзовая» аналоговая доска, большой индикатор тактической обстановки, много двигательных приборов
      return [
        { k: 'g', f: 'adi', x: 0.46, y: 0.38, r: 0.2 }, { k: 'g', f: 'hsi', x: 0.46, y: 0.82, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.28, y: 0.26, r: 0.11 }, { k: 'g', f: 'aoa', x: 0.28, y: 0.56, r: 0.09 }, { k: 'g', f: 'g', x: 0.28, y: 0.84, r: 0.08 },
        { k: 'g', f: 'alt', x: 0.64, y: 0.26, r: 0.11 }, { k: 'g', f: 'vvi', x: 0.64, y: 0.56, r: 0.09 }, { k: 'g', f: 'clock', x: 0.64, y: 0.84, r: 0.08 },
        { k: 'mfd', f: 'radar', x: 0.75, y: 0.05, w: 0.22, h: 0.48 },
        { k: 'g', f: 'rpm', x: 0.79, y: 0.66, r: 0.07 }, { k: 'g', f: 'rpm', x: 0.91, y: 0.66, r: 0.07 },
        { k: 'g', f: 'egt', x: 0.79, y: 0.88, r: 0.06 }, { k: 'g', f: 'egt', x: 0.91, y: 0.88, r: 0.06 },
        { k: 'g', f: 'rwr', x: 0.11, y: 0.22, r: 0.11 }, { k: 'lamps', x: 0.03, y: 0.45, w: 0.17, h: 0.48 }
      ];
    },
    f117: function () {
      // F-117: два больших монохромных экрана по бокам, аналоговые приборы в центре
      return [
        { k: 'mfd', f: 'tv', x: 0.03, y: 0.1, w: 0.29, h: 0.6 }, { k: 'mfd', f: 'map', x: 0.68, y: 0.1, w: 0.29, h: 0.6 },
        { k: 'g', f: 'adi', x: 0.5, y: 0.4, r: 0.18 }, { k: 'g', f: 'hsi', x: 0.5, y: 0.82, r: 0.14 },
        { k: 'g', f: 'spd', x: 0.37, y: 0.82, r: 0.08 }, { k: 'g', f: 'alt', x: 0.63, y: 0.82, r: 0.08 },
        { k: 'ufc', x: 0.38, y: 0.0, w: 0.24, h: 0.14 }, { k: 'lamps', x: 0.06, y: 0.76, w: 0.24, h: 0.2 }, { k: 'g', f: 'rwr', x: 0.84, y: 0.84, r: 0.1 }
      ];
    },
    su35: function () {
      // Су-35С: два больших МФИ-35 вплотную, пульт управления индикацией под ИЛС, маленький резервный индикатор справа
      return [
        { k: 'mfd', f: 'radar', x: 0.17, y: 0.33, w: 0.32, h: 0.62 }, { k: 'mfd', f: 'map', x: 0.51, y: 0.33, w: 0.32, h: 0.62 },
        { k: 'ufc', x: 0.375, y: 0.0, w: 0.25, h: 0.28 }, { k: 'scr', f: 'adi', x: 0.68, y: 0.06, w: 0.1, h: 0.2 },
        { k: 'lamps', x: 0.2, y: 0.08, w: 0.14, h: 0.17 }, { k: 'sw', x: 0.85, y: 0.12, w: 0.1, n: 3 }
      ];
    },
    side: function () {
      // экипаж «плечом к плечу» (Су-24, Су-34, F-111): приборы лётчика слева, штурмана — справа
      return [
        { k: 'g', f: 'adi', x: 0.2, y: 0.38, r: 0.17 }, { k: 'g', f: 'hsi', x: 0.2, y: 0.8, r: 0.13 },
        { k: 'g', f: 'spd', x: 0.07, y: 0.3, r: 0.09 }, { k: 'g', f: 'alt', x: 0.33, y: 0.3, r: 0.09 },
        { k: 'g', f: 'aoa', x: 0.07, y: 0.62, r: 0.08 }, { k: 'g', f: 'vvi', x: 0.33, y: 0.62, r: 0.08 },
        { k: 'mfd', f: 'radar', x: 0.42, y: 0.06, w: 0.16, h: 0.42 }, { k: 'lamps', x: 0.42, y: 0.56, w: 0.16, h: 0.4 },
        { k: 'mfd', f: 'tv', x: 0.62, y: 0.06, w: 0.17, h: 0.5 }, { k: 'mfd', f: 'stores', x: 0.81, y: 0.06, w: 0.16, h: 0.5 },
        { k: 'g', f: 'rpm', x: 0.68, y: 0.8, r: 0.08 }, { k: 'g', f: 'rpm', x: 0.79, y: 0.8, r: 0.08 }, { k: 'g', f: 'fuel', x: 0.91, y: 0.8, r: 0.09 }
      ];
    },
    heavy: function (ru, glass, nE) {
      if (glass) return [
        { k: 'mfd', f: 'adi', x: 0.03, y: 0.15, w: 0.14, h: 0.75 }, { k: 'mfd', f: 'map', x: 0.18, y: 0.15, w: 0.14, h: 0.75 },
        { k: 'mfd', f: 'engine', x: 0.36, y: 0.1, w: 0.13, h: 0.6 }, { k: 'mfd', f: 'fuel', x: 0.51, y: 0.1, w: 0.13, h: 0.6 },
        { k: 'mfd', f: 'radar', x: 0.68, y: 0.15, w: 0.14, h: 0.75 }, { k: 'mfd', f: 'stores', x: 0.83, y: 0.15, w: 0.14, h: 0.75 },
        { k: 'lamps', x: 0.37, y: 0.74, w: 0.26, h: 0.22 }
      ];
      var L = [
        { k: 'g', f: 'adi', x: 0.17, y: 0.4, r: 0.2 }, { k: 'g', f: 'hsi', x: 0.17, y: 0.8, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.06, y: 0.32, r: 0.11 }, { k: 'g', f: 'alt', x: 0.28, y: 0.32, r: 0.11 },
        { k: 'g', f: 'vvi', x: 0.28, y: 0.7, r: 0.09 }, { k: 'g', f: 'clock', x: 0.06, y: 0.7, r: 0.09 },
        { k: 'g', f: 'adi', x: 0.83, y: 0.4, r: 0.2 }, { k: 'g', f: 'hsi', x: 0.83, y: 0.8, r: 0.15 },
        { k: 'g', f: 'spd', x: 0.72, y: 0.32, r: 0.11 }, { k: 'g', f: 'alt', x: 0.94, y: 0.32, r: 0.11 },
        { k: 'mfd', f: ru ? 'tv' : 'radar', x: 0.62, y: 0.6, w: 0.12, h: 0.36 },
        { k: 'lamps', x: 0.38, y: 0.74, w: 0.24, h: 0.22 }
      ];
      nE = nE || 4; var sp = 0.28 / nE, er = Math.min(0.075, sp * 4.4 * 0.45);
      for (var i = 0; i < nE; i++) { L.push({ k: 'g', f: 'rpm', x: 0.36 + sp * (i + 0.5), y: 0.17, r: er }); L.push({ k: 'g', f: 'egt', x: 0.36 + sp * (i + 0.5), y: 0.43, r: er * 0.87 }); }
      L.push({ k: 'g', f: 'fuel', x: 0.43, y: 0.62, r: 0.08 }, { k: 'g', f: 'fuel', x: 0.57, y: 0.62, r: 0.08 });
      return L;
    }
  };
  var HEAVY_GLASS = { b1b: 1, b2: 1, b21: 1, pakda: 1, tu160m: 1, ac130j: 1 };
  var HEAVY_STICK = { b1b: 1, tu160m: 1, b2: 1, b21: 1, pakda: 1, xb70: 0 };

  function hexCss(h, k) { var c = new THREE.Color(h); if (k) c.multiplyScalar(k); return '#' + c.getHexString(); }

  SF.Cockpit = {
    famOf: function (spec, heavy) { return heavy ? 'heavy' : FAM[spec.id] || (spec.nation === 'ru' ? 'rmod' : 'w3'); },

    build: function (game) {
      var p = game.player, spec = p.spec, M = mats();
      if (this.group && this.group.parent) this.group.parent.remove(this.group);
      this.dispose();
      var g = new THREE.Group();
      var heavy = /strategic|medium|stealthb/.test(spec.cls) || (spec.cls === 'special' && (p.radius || 0) > 18);
      var fam = this.famOf(spec, heavy), S = STY[fam];
      var ru = S.ru || (heavy && spec.nation === 'ru');
      var glass = heavy && HEAVY_GLASS[spec.id];
      var items = fam === 'heavy' ? LAY.heavy(ru, glass, ENG[spec.id]) : LAY[fam]();
      var panCol = heavy && ru && !glass ? 0x4b9894 : S.pan, edgeCol = heavy && ru && !glass ? 0x2f6c69 : S.edge;
      if (ACCOL[spec.id]) { panCol = ACCOL[spec.id][0]; edgeCol = ACCOL[spec.id][1]; }
      this.acName = spec.name;
      var mg = new Mg();
      // приборная доска
      var PW = heavy ? 2.2 : fam === 'pano' || fam === 'rglass' || fam === 'su35' ? 1.1 : 1.04, PH = heavy ? 0.5 : 0.42;
      var panY = heavy ? -0.4 : -0.37, panZ = heavy ? -0.95 : -0.82, panX = heavy ? 0.55 : 0, tilt = heavy ? -0.3 : -0.38;
      var face = new THREE.Object3D(); face.position.set(panX, panY, panZ); face.rotation.x = tilt; face.updateMatrix();
      var FM = face.matrix;
      mg.box(edgeCol, PW + 0.06, PH + 0.06, 0.08, 0, 0, -0.045, 0, 0, 0, FM);
      // канва доски
      var mob = SF.isMobile;
      var q = SF.Save && SF.Save.data && SF.Save.data.settings ? SF.Save.data.settings.quality : 'medium', CW = q === 'low' ? 768 : mob && q !== 'high' ? 1024 : 1536, CH = Math.round(CW * PH / PW);
      var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
      var bg = document.createElement('canvas'); bg.width = CW; bg.height = CH;
      var tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = SF.renderer ? Math.min(8, SF.renderer.capabilities.getMaxAnisotropy()) : 4;
      var pm = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45, fog: false });
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), pm);
      plane.applyMatrix4(FM); g.add(plane);
      var U = function (u) { return (u - 0.5) * PW; }, V = function (v) { return (0.5 - v) * PH; };
      // объём приборов: рамки дисплеев, кнопки, ободки приборов
      var bez = 0x1d1f21, btn = 0x2b2e31;
      items.forEach(function (it) {
        if (it.k === 'mfd' || it.k === 'scr' || it.k === 'pano' || it.k === 'lamps' || it.k === 'ufc') {
          var w = it.w * PW, h = it.h * PH, x = U(it.x + it.w / 2), y = V(it.y + it.h / 2), t = it.k === 'lamps' ? 0.012 : 0.022, d = it.k === 'ufc' ? 0.06 : 0.025;
          var fr = it.k === 'mfd' ? 0.03 : 0.012;
          mg.box(bez, w + fr * 2, fr, d, x, y + h / 2 + fr / 2, d / 2 - 0.01, 0, 0, 0, FM);
          mg.box(bez, w + fr * 2, fr, d, x, y - h / 2 - fr / 2, d / 2 - 0.01, 0, 0, 0, FM);
          mg.box(bez, fr, h, d, x - w / 2 - fr / 2, y, d / 2 - 0.01, 0, 0, 0, FM);
          mg.box(bez, fr, h, d, x + w / 2 + fr / 2, y, d / 2 - 0.01, 0, 0, 0, FM);
          if (it.k === 'mfd') {
            // кнопки по периметру (OSB / кнопки МФИ)
            for (var i = 0; i < 5; i++) {
              var fx = x - w * 0.36 + i * w * 0.18, fy = y - h * 0.36 + i * h * 0.18;
              mg.box(btn, 0.016, 0.012, 0.012, fx, y + h / 2 + fr / 2, d, 0, 0, 0, FM);
              mg.box(btn, 0.016, 0.012, 0.012, fx, y - h / 2 - fr / 2, d, 0, 0, 0, FM);
              mg.box(btn, 0.012, 0.016, 0.012, x - w / 2 - fr / 2, fy, d, 0, 0, 0, FM);
              mg.box(btn, 0.012, 0.016, 0.012, x + w / 2 + fr / 2, fy, d, 0, 0, 0, FM);
            }
          }
          if (it.k === 'ufc') {
            // выносной пульт: корпус выступает к пилоту, клавиатура
            mg.box(bez, w, 0.03, 0.07, x, y + h / 2 - 0.005, 0.035, 0, 0, 0, FM);
          }
        } else if (it.k === 'g') {
          var r = it.r * PH;
          mg.ring(0x16181a, r * 1.04, Math.max(0.004, r * 0.09), U(it.x), V(it.y), 0.006, FM);
          mg.cyl(0x101112, r * 1.12, r * 1.12, 0.012, 16, U(it.x), V(it.y), -0.014, Math.PI / 2, 0, 0, FM);
          // винт настройки
          mg.cyl(0x26292c, r * 0.12, r * 0.12, 0.016, 8, U(it.x) - r * 0.85, V(it.y) - r * 0.85, 0.01, Math.PI / 2, 0, 0, FM);
        } else if (it.k === 'sw') {
          for (var s = 0; s < it.n; s++) mg.cyl(0xb8bcc0, 0.004, 0.004, 0.03, 6, U(it.x + s * it.w / it.n), V(it.y), 0.014, 1.2, 0, 0, FM);
        }
      });
      // козырёк над доской (антибликовый): толстый, с закруглением к пилоту
      var hoodW = heavy ? PW * 0.98 : PW * 0.92;
      var hoodY = panY + PH * 0.5 * Math.cos(tilt) + 0.02, hoodZ = panZ + PH * 0.5 * Math.sin(tilt);
      mg.box(0x1b1d1f, hoodW, 0.025, 0.14, panX, hoodY, hoodZ - 0.03, -0.12);
      mg.box(0x222527, hoodW * 0.98, 0.022, 0.022, panX, hoodY - 0.008, hoodZ + 0.04, 0);
      // боковые пульты с панелями переключателей (текстура) и ручками
      var consoleTex = this.consoleTex(S, ru, panCol, edgeCol);
      var cmat = new THREE.MeshLambertMaterial({ map: consoleTex, fog: false, emissive: 0x111111 });
      var cX = heavy ? 0.62 : 0.43, cY = heavy ? -0.6 : -0.58, cL = heavy ? 0.6 : 0.85;
      [-1, 1].forEach(function (sd) {
        var top = new THREE.Mesh(new THREE.PlaneGeometry(0.24, cL), cmat);
        top.rotation.order = 'ZXY'; top.rotation.set(-Math.PI / 2, 0, sd * 0.16); top.position.set(sd * cX, cY + 0.031, -0.3);
        if (!(heavy && sd > 0)) g.add(top);
        mg.box(edgeCol, 0.26, 0.06, cL + 0.02, sd * cX, cY, -0.3, 0, 0, sd * 0.16);
        mg.box(0x202325, 0.05, 0.4, cL + 0.4, sd * (cX + 0.16), cY + 0.05, -0.3, 0, 0, sd * 0.1);
        for (var k = 0; k < 7; k++) {
          var kz = -0.62 + k * 0.1, kx = sd * (cX + ((k * 37) % 5 - 2) * 0.03);
          if (heavy && sd > 0) continue;
          mg.cyl(k % 3 ? 0x1c1e20 : 0xb9bdc2, k % 3 ? 0.011 : 0.003, k % 3 ? 0.012 : 0.003, k % 3 ? 0.016 : 0.028, 8, kx, cY + 0.04 - sd * (kx - sd * cX) * 0.16, kz);
        }
      });
      // пол и чаша кабины
      mg.box(0x1a1c1e, heavy ? 2.4 : 0.9, 0.02, 1.4, panX * (heavy ? 0.5 : 0), -1.0, -0.4);
      if (fam === 'su25') {
        // бронированная «ванна» Су-25: толстые борта сварной кабины
        mg.box(0x3e807d, 0.06, 0.5, 1.3, -0.6, -0.42, -0.35, 0, 0, -0.1);
        mg.box(0x3e807d, 0.06, 0.5, 1.3, 0.6, -0.42, -0.35, 0, 0, 0.1);
        mg.box(0x346e6b, 0.12, 0.05, 1.3, -0.6, -0.17, -0.35);
        mg.box(0x346e6b, 0.12, 0.05, 1.3, 0.6, -0.17, -0.35);
      }
      // ---------- пилот: колени, руки ----------
      var suit = SUIT[spec.nation] || SUIT.us, glove = ru ? 0x5a4232 : 0x8a7c5a, gsuit = ru ? 0x6b6a4e : 0x58603f;
      var seatX = heavy ? 0 : 0;
      [-1, 1].forEach(function (sd) {
        mg.strut(gsuit, new THREE.Vector3(seatX + sd * 0.11, -0.86, 0.12), new THREE.Vector3(seatX + sd * 0.13, -0.66, -0.4), 0.075);
        mg.add(new THREE.SphereGeometry(0.075, 10, 8), gsuit, seatX + sd * 0.13, -0.66, -0.4);
        mg.strut(suit, new THREE.Vector3(seatX + sd * 0.13, -0.66, -0.42), new THREE.Vector3(seatX + sd * 0.15, -1.05, -0.62), 0.06);
        // карман на бедре / наколенный планшет
        if (sd < 0 && !heavy) mg.box(0xd8d4c0, 0.11, 0.008, 0.16, seatX - 0.12, -0.6, -0.28, -0.35, 0, 0);
        else mg.box(0x4b5238, 0.09, 0.03, 0.12, seatX + sd * 0.12, -0.735, -0.22, -0.35, 0, 0);
      });
      // ручка катапультирования между коленей (жёлто-чёрная)
      if (!heavy && ru) { // К-36Д: красная П-образная ручка катапультирования
        mg.box(0xc8262a, 0.16, 0.02, 0.022, seatX, -0.84, -0.1); mg.box(0xc8262a, 0.022, 0.07, 0.022, seatX - 0.07, -0.88, -0.1); mg.box(0xc8262a, 0.022, 0.07, 0.022, seatX + 0.07, -0.88, -0.1);
      } else if (!heavy) { mg.box(0xd8b020, 0.1, 0.022, 0.03, seatX, -0.86, -0.08); mg.box(0x111111, 0.03, 0.023, 0.031, seatX, -0.86, -0.08); }
      // каркас фонаря
      var F = S.frame, fc = fam === 'su35' ? 0x8aa3af : ru ? 0x2a4f4d : 0x26292c, A = new THREE.Vector3(), B = new THREE.Vector3();
      var topY = panY + PH * 0.5 * Math.cos(tilt) + 0.035;
      if (F === 'heavy') {
        for (var w = -2; w <= 2; w++) mg.strut(0x34383c, A.set(panX + w * 0.5, topY, panZ + 0.05), B.set(panX + w * 0.42, 0.6, -0.5), 0.022);
        mg.strut(0x34383c, A.set(panX - 1.1, 0.6, -0.5), B.set(panX + 1.1, 0.6, -0.5), 0.022);
        mg.box(0x3a3e42, 2.5, 0.05, 1.1, panX, 0.66, -0.0, 0.2);
        // верхний пульт
        mg.box(0x34383c, 0.6, 0.06, 0.7, panX, 0.6, -0.15, 0.25);
      } else {
        // бортовые рейки фонаря
        mg.strut(fc, A.set(-0.5, -0.24, -0.62), B.set(-0.58, -0.28, 0.5), 0.028);
        mg.strut(fc, A.set(0.5, -0.24, -0.62), B.set(0.58, -0.28, 0.5), 0.028);
        if (F === 'bow' || F === 'framed') {
          var th = F === 'framed' ? 0.03 : 0.014;
          var aZ = F === 'framed' ? -0.5 : -0.44, aR = F === 'framed' ? 0.32 : 0.37, aH = 0.88;
          mg.strut(fc, A.set(-0.47, topY - 0.02, hoodZ + 0.04), B.set(-aR, 0, aZ), th);
          mg.strut(fc, A.set(0.47, topY - 0.02, hoodZ + 0.04), B.set(aR, 0, aZ), th);
          // дуга над головой
          mg.add(new THREE.TorusGeometry(aR, th, 6, 20, Math.PI), fc, 0, 0, aZ, 0.25, 0, 0, 1, aH, 1);
          if (F === 'framed') {
            // плоское бронестекло и боковые рамки (Су-25)
            mg.strut(fc, A.set(-0.26, topY + 0.01, hoodZ + 0.02), B.set(-0.2, aR * aH * 0.75, aZ + 0.03), 0.026);
            mg.strut(fc, A.set(0.26, topY + 0.01, hoodZ + 0.02), B.set(0.2, aR * aH * 0.75, aZ + 0.03), 0.026);
            mg.strut(fc, A.set(-0.2, aR * aH * 0.75, aZ + 0.03), B.set(0.2, aR * aH * 0.75, aZ + 0.03), 0.026);
          }
          // зеркала заднего вида на дуге
          var mirrors = ru ? [-0.17, 0, 0.17] : [-0.2, 0.2];
          for (var mi = 0; mi < mirrors.length; mi++) {
            var mx = mirrors[mi], my = aR * aH * Math.sqrt(Math.max(0, 1 - (mx / aR) * (mx / aR))) - 0.035;
            mg.box(0x1c1e20, 0.065, 0.026, 0.015, mx, my, aZ + 0.03, -0.25, 0, 0);
            var mm = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.019), M.mirror); mm.position.set(mx, my - 0.002, aZ + 0.039); mm.rotation.x = -0.25; g.add(mm);
          }
        } else {
          // каплевидный фонарь: только кромка у козырька
          mg.strut(fc, A.set(-0.5, topY - 0.06, panZ + 0.2), B.set(-0.5, -0.22, -0.55), 0.016);
          mg.strut(fc, A.set(0.5, topY - 0.06, panZ + 0.2), B.set(0.5, -0.22, -0.55), 0.016);
        }
      }
      // ИЛС
      var hud = S.hud;
      this.hudGlass = null;
      if (hud !== 'none') {
        // стекло ИЛС по реальному полю зрения: широкий ИЛС F-16 ~28°, ИЛС-31 ~26°, обычный ~24°
        var hz = panZ + PH * 0.5 * Math.sin(tilt) + 0.05, hy = topY + 0.02, dist = -hz;
        var fw = hud === 'wide' ? 31 : hud === 'ru' ? 29 : 27, fh = hud === 'wide' ? 24 : hud === 'ru' ? 22 : 21;
        var gw = 2 * dist * Math.tan(fw / 2 * D2R), gh = 2 * dist * Math.tan(fh / 2 * D2R);
        var gy = Math.max(hy + gh / 2 + 0.035, -0.03), tg = hud === 'ru' ? 0.3 : 0.2;
        // корпус проектора и линза
        mg.box(0x1a1c1d, gw * 0.62, 0.07, 0.17, 0, hy, hz + 0.04);
        mg.box(0x0b0c0d, gw * 0.46, 0.008, 0.1, 0, hy + 0.036, hz + 0.04);
        if (hud === 'ru') { mg.box(0x1a1c1d, gw * 0.7, 0.045, 0.05, 0, hy + 0.05, hz + 0.12); mg.box(0x111213, gw * 0.3, 0.02, 0.02, 0, hy + 0.08, hz + 0.13); }
        else mg.box(0x222527, gw * 0.5, 0.03, 0.05, 0, hy + 0.045, hz + 0.11);
        var glm = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh), hud === 'ru' ? M.glassRu : M.glass);
        glm.position.set(0, gy, hz); glm.rotation.x = tg; g.add(glm);
        glm.userData.w = gw; glm.userData.h = gh; this.hudGlass = glm;
        var postH = gy + gh / 2 - hy;
        mg.box(0x1a1c1d, 0.012, postH, 0.014, -(gw / 2 + 0.007), hy + postH / 2, hz, tg * 0.6, 0, 0);
        mg.box(0x1a1c1d, 0.012, postH, 0.014, gw / 2 + 0.007, hy + postH / 2, hz, tg * 0.6, 0, 0);
        mg.box(0x1a1c1d, gw + 0.026, 0.012, 0.014, 0, gy + gh / 2 * Math.cos(tg), hz - gh / 2 * Math.sin(tg), tg, 0, 0);
      }
      // стекло фонаря: царапины, разводы и блик солнца (аддитивно поверх вида)
      var ccv = document.createElement('canvas'); ccv.width = 512; ccv.height = 256;
      var cc = ccv.getContext('2d'), seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      cc.lineCap = 'round';
      for (var sc = 0; sc < 70; sc++) {
        var sx0 = rnd() * 512, sy0 = rnd() * 256, ln = 10 + rnd() * 90, an = rnd() * Math.PI;
        cc.strokeStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.12) + ')'; cc.lineWidth = 0.6 + rnd() * 0.8;
        cc.beginPath(); cc.moveTo(sx0, sy0); cc.quadraticCurveTo(sx0 + Math.cos(an) * ln * 0.5 + (rnd() - 0.5) * 20, sy0 + Math.sin(an) * ln * 0.5, sx0 + Math.cos(an) * ln, sy0 + Math.sin(an) * ln); cc.stroke();
      }
      for (var sm = 0; sm < 7; sm++) {
        var mx2 = rnd() * 512, my2 = rnd() * 256, mr = 30 + rnd() * 70, rg = cc.createRadialGradient(mx2, my2, 0, mx2, my2, mr);
        rg.addColorStop(0, 'rgba(255,255,255,0.07)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); cc.fillStyle = rg; cc.fillRect(0, 0, 512, 256);
      }
      var eg = cc.createLinearGradient(0, 0, 0, 256); eg.addColorStop(0, 'rgba(160,190,220,0.12)'); eg.addColorStop(0.4, 'rgba(0,0,0,0)'); cc.fillStyle = eg; cc.fillRect(0, 0, 512, 256);
      var ctex = new THREE.CanvasTexture(ccv); ctex.colorSpace = THREE.SRGBColorSpace;
      this.canopyMat = new THREE.MeshBasicMaterial({ map: ctex, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      var cpl = new THREE.Mesh(new THREE.PlaneGeometry(heavy ? 3.2 : 2.2, 1.1), this.canopyMat);
      cpl.position.set(heavy ? 0.55 : 0, topY + 0.55, heavy ? -0.9 : -0.66); cpl.rotation.x = 0.35; g.add(cpl);
      // второй пилот справа (тяжёлые)
      if (heavy) {
        var cpx = 1.1, hc = ru ? 0x3d6fc0 : 0x6c7072;
        mg.add(new THREE.SphereGeometry(0.15, 14, 10), hc, cpx, 0.02, 0.05, 0, 0, 0, 0.95, 1.05, 1.1);
        mg.add(new THREE.SphereGeometry(0.155, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), 0x151617, cpx, 0.0, 0.03, -1.3, 0.3, 0);
        mg.add(new THREE.CapsuleGeometry(0.17, 0.3, 4, 10), suit, cpx, -0.42, 0.12, 0, 0, Math.PI / 2, 1, 1.6, 1);
        mg.box(0x2d3026, 0.55, 0.9, 0.15, cpx, -0.3, 0.3);
        mg.add(new THREE.CapsuleGeometry(0.06, 0.32, 4, 8), suit, cpx - 0.25, -0.5, -0.1, 0.9, 0, 0.2);
        mg.add(new THREE.CapsuleGeometry(0.06, 0.32, 4, 8), suit, cpx + 0.25, -0.5, -0.1, 0.9, 0, -0.2);
        // центральный пульт с РУД
        mg.box(0x2d3135, 0.34, 0.3, 0.8, 0.55, -0.72, -0.4);
      }
      var stat = mg.mesh(M.vc); g.add(stat);

      // ---------- подвижные части ----------
      var dyn = new THREE.Group(); g.add(dyn);
      var stickG = new THREE.Group(), thrG = new THREE.Group();
      var mgS = new Mg(), mgT = new Mg();
      var gripC = 0x161718;
      if (S.stick === 'side') {
        stickG.position.set(0.33, -0.38, -0.52);
        mgS.box(gripC, 0.045, 0.11, 0.055, 0, 0.06, 0, 0.25, 0, 0);
        mgS.box(0x2a2c2e, 0.03, 0.02, 0.03, 0, 0.12, -0.01);
        mgS.box(0x3a2a20, 0.02, 0.03, 0.02, 0, 0.07, -0.035);
        mgS.add(new THREE.SphereGeometry(0.05, 10, 8), glove, 0.005, 0.06, 0.02, 0, 0, 0, 0.9, 1.25, 1.1);
        mgS.add(new THREE.CapsuleGeometry(0.045, 0.3, 4, 8), suit, 0.03, 0.03, 0.22, 1.45, 0, 0);
      } else if (S.stick === 'yoke') {
        var hs = HEAVY_STICK[spec.id];
        stickG.position.set(0, -0.66, -0.55);
        if (hs) {
          mgS.cyl(0x26292c, 0.018, 0.022, 0.32, 8, 0, 0, 0);
          mgS.box(gripC, 0.05, 0.13, 0.06, 0, 0.2, 0.01, 0.25, 0, 0);
          mgS.add(new THREE.SphereGeometry(0.052, 10, 8), glove, 0, 0.2, 0.04, 0, 0, 0, 0.9, 1.2, 1.1);
        } else {
          mgS.cyl(0x2d3135, 0.03, 0.035, 0.36, 8, 0, 0, 0.0);
          mgS.box(0x1e2022, 0.36, 0.035, 0.035, 0, 0.19, 0.02);
          mgS.box(0x1e2022, 0.035, 0.14, 0.04, -0.17, 0.25, 0.02);
          mgS.box(0x1e2022, 0.035, 0.14, 0.04, 0.17, 0.25, 0.02);
          mgS.add(new THREE.SphereGeometry(0.05, 10, 8), glove, -0.17, 0.26, 0.04, 0, 0, 0, 0.9, 1.2, 1.1);
          mgS.add(new THREE.SphereGeometry(0.05, 10, 8), glove, 0.17, 0.26, 0.04, 0, 0, 0, 0.9, 1.2, 1.1);
        }
      } else {
        stickG.position.set(0, -0.74, -0.5);
        mgS.cyl(0x26292c, 0.014, 0.02, 0.34, 8, 0, 0.17, 0);
        mgS.cyl(0x101112, 0.06, 0.07, 0.05, 10, 0, 0.0, 0);
        mgS.box(gripC, 0.045, 0.13, 0.06, 0, 0.4, 0.01, 0.3, 0, 0);
        mgS.box(0x2a2c2e, 0.035, 0.02, 0.035, 0, 0.47, -0.005);
        mgS.box(ru ? 0x8a2a20 : 0x3a2a20, 0.012, 0.035, 0.02, 0, 0.4, -0.035);
        mgS.add(new THREE.SphereGeometry(0.052, 10, 8), glove, 0.004, 0.39, 0.03, 0, 0, 0, 0.92, 1.25, 1.15);
        mgS.add(new THREE.CapsuleGeometry(0.046, 0.3, 4, 8), suit, 0.08, 0.36, 0.25, 1.2, 0, -0.35);
      }
      stickG.add(mgS.mesh(M.vc)); dyn.add(stickG);
      if (heavy) {
        thrG.position.set(0.55, -0.56, -0.45);
        for (var ti = 0; ti < 4; ti++) mgT.box(0x9a9da0, 0.025, 0.12, 0.025, -0.09 + ti * 0.06, 0.04, 0, 0.3, 0, 0);
        mgT.box(0x26292c, 0.24, 0.03, 0.04, 0, 0.1, 0.02);
        mgT.add(new THREE.SphereGeometry(0.05, 10, 8), glove, -0.02, 0.1, 0.05, 0, 0, 0, 1.4, 0.9, 1.1);
      } else {
        thrG.position.set(-0.4, -0.4, -0.52);
        mgT.box(0x26292c, 0.03, 0.08, 0.03, 0, -0.03, 0);
        mgT.box(gripC, 0.06, 0.09, 0.1, 0, 0.04, 0, 0, 0, -0.15);
        mgT.add(new THREE.SphereGeometry(0.052, 10, 8), glove, -0.01, 0.06, 0.02, 0, 0, 0, 1.1, 1.0, 1.25);
        mgT.add(new THREE.CapsuleGeometry(0.046, 0.3, 4, 8), suit, -0.04, 0.03, 0.24, 1.4, 0, 0.1);
      }
      thrG.add(mgT.mesh(M.vc)); dyn.add(thrG);
      // лампы на козырьке (фонарь «ПУСК» / Master Caution)
      this.mc = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.022, 0.012), new THREE.MeshBasicMaterial({ color: 0x3a2010, fog: false }));
      this.mc.position.set(panX + (heavy ? -0.4 : -0.24), topY - 0.01, hoodZ + 0.05); g.add(this.mc);

      g.traverse(function (o) { if (o.isMesh) { o.renderOrder = 5; o.frustumCulled = false; } });
      // кабина закреплена в самолёте, а не на камере: голова поворачивается внутри неподвижной кабины
      game.scene.add(g);
      if (this.pose) { g.position.copy(this.pose.p); g.quaternion.copy(this.pose.q); }
      this.group = g; this.game = game; this.owner = p; this.scene = game.scene; this.heavy = heavy; this.t = 0;
      this.fam = fam; this.ru = ru; this.items = items; this.cv = cv; this.ctx = cv.getContext('2d'); this.bg = bg; this.tex = tex;
      this.stickG = stickG; this.thrG = thrG; this.stickBase = stickG.position.clone(); this.thrBase = thrG.position.clone(); this.stickType = S.stick;
      this.night = game.mission && game.mission.time === 'night'; this.panelMat = pm;
      pm.emissiveIntensity = this.night ? 0.95 : 0.4;
      this.drawBg(panCol, edgeCol);
      g.visible = false;
    },

    // базовое положение глаза пилота (без поворота головы и тряски) — сюда ставится кабина
    place: function (pos, q) {
      if (!this.pose) this.pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
      this.pose.p.copy(pos); this.pose.q.copy(q);
      if (this.group) { this.group.position.copy(pos); this.group.quaternion.copy(q); this.group.updateMatrixWorld(true); }
    },
    // прямоугольник стекла ИЛС на экране: символика рисуется только внутри него
    hudRect: function (cam, W, H) {
      var m = this.hudGlass; if (!m || !this.group || !this.group.visible) return null;
      var w = m.userData.w, h = m.userData.h, v = new THREE.Vector3(), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, bad = false;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) {
        v.set(c[0] * w / 2, c[1] * h / 2, 0).applyMatrix4(m.matrixWorld).project(cam);
        if (v.z > 1) bad = true;
        var x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      });
      return bad ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    dispose: function () {
      if (!this.group) return;
      this.group.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); if (o.material && o.material.map && o.material !== (MAT && MAT.vc)) o.material.map.dispose(); } });
      if (this.group.parent) this.group.parent.remove(this.group);
      this.group = null; this.hudGlass = null;
    },

    // текстура боковых пультов: блоки переключателей с надписями
    consoleTex: function (S, ru, pan, edge) {
      var cv = document.createElement('canvas'); cv.width = 128; cv.height = 448;
      var c = cv.getContext('2d');
      c.fillStyle = hexCss(pan, 0.9); c.fillRect(0, 0, 128, 448);
      var names = ru ? ['Р-862', 'АРК-22', 'СВЕТ', 'СКВ', 'А-737', 'ЗАПУСК', 'ПОДВЕСКА'] : ['UHF', 'IFF', 'EXT LT', 'ECS', 'AUDIO', 'ENG START', 'SNSR PWR'];
      var y = 6;
      for (var i = 0; i < 7; i++) {
        var h = 48 + (i * 13) % 22;
        c.fillStyle = hexCss(edge); c.fillRect(6, y, 116, h);
        c.strokeStyle = 'rgba(0,0,0,0.6)'; c.strokeRect(6.5, y + 0.5, 115, h - 1);
        c.fillStyle = 'rgba(225,228,225,0.75)'; c.font = '8px sans-serif'; c.textAlign = 'left'; c.fillText(names[i], 10, y + 11);
        for (var j = 0; j < 4; j++) {
          var cx = 20 + j * 28, cy = y + h * 0.62;
          if ((i + j) % 3 === 0) { c.fillStyle = '#111'; c.beginPath(); c.arc(cx, cy, 8, 0, 7); c.fill(); c.strokeStyle = '#ccc'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 6, cy - 4); c.stroke(); }
          else { c.fillStyle = '#9a9ea2'; c.beginPath(); c.arc(cx, cy, 3, 0, 7); c.fill(); c.fillStyle = '#ddd'; c.fillRect(cx - 1, cy - 10, 2, 7); }
        }
        // винты по углам
        c.fillStyle = 'rgba(0,0,0,0.5)'; [[10, y + 4], [118, y + 4], [10, y + h - 4], [118, y + h - 4]].forEach(function (s) { c.beginPath(); c.arc(s[0], s[1], 1.5, 0, 7); c.fill(); });
        y += h + 6; if (y > 440) break;
      }
      var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    },

    // статичный фон доски: краска, швы, подписи, места под приборы
    drawBg: function (pan, edge) {
      var c = this.bg.getContext('2d'), W = this.bg.width, H = this.bg.height, ru = this.ru;
      c.fillStyle = hexCss(pan); c.fillRect(0, 0, W, H);
      var gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0.18)');
      c.fillStyle = gr; c.fillRect(0, 0, W, H);
      // швы панелей и винты
      c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 2;
      [0.25, 0.75].forEach(function (u) { c.beginPath(); c.moveTo(u * W, 0); c.lineTo(u * W, H); c.stroke(); });
      c.fillStyle = 'rgba(0,0,0,0.45)';
      for (var sx = 0.02; sx < 1; sx += 0.08) { c.beginPath(); c.arc(sx * W, 5, 2, 0, 7); c.fill(); c.beginPath(); c.arc(sx * W, H - 5, 2, 0, 7); c.fill(); }
      var self = this;
      this.items.forEach(function (it) {
        if (it.k === 'g') {
          var r = it.r * H, x = it.x * W, y = it.y * H;
          c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 2, y + 3, r * 1.12, 0, 7); c.fill();
          c.fillStyle = '#ddd'; c.font = 'bold ' + Math.max(9, Math.round(H * 0.026)) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'top';
        } else if (it.k === 'sw') {
          for (var s = 0; s < it.n; s++) { var swx = (it.x + s * it.w / it.n) * W; c.fillStyle = '#222'; c.beginPath(); c.arc(swx, it.y * H, 6, 0, 7); c.fill(); c.fillStyle = '#ddd'; c.font = '9px monospace'; c.textAlign = 'center'; c.fillText(ru ? 'ВКЛ' : 'ON', swx, it.y * H - 16); }
        }
      });
      // таблички: название машины на доске
      if (this.acName) {
        var fs = Math.max(10, Math.round(H * 0.035)); c.font = 'bold ' + fs + 'px monospace';
        var tw = c.measureText(this.acName).width + fs, px = W - tw - 10, py = H - fs * 1.55;
        c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(px, py, tw, fs * 1.4);
        c.strokeStyle = 'rgba(200,200,200,0.35)'; c.lineWidth = 1; c.strokeRect(px + 1.5, py + 1.5, tw - 3, fs * 1.4 - 3);
        c.fillStyle = '#d9d9d0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(this.acName, px + tw / 2, py + fs * 0.72);
      }
      // потёртости краски у краёв и под руками
      for (var q = 0; q < 160; q++) { var wx = Math.random() * W, wy = Math.random() < 0.6 ? H - Math.random() * H * 0.2 : Math.random() * H; c.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255,0.05' : '0,0,0,0.12') + ')'; c.fillRect(wx, wy, 2 + Math.random() * 10, 1 + Math.random() * 2); }
    },

    update: function (game, dt, on) {
      if (on && (!this.group || this.owner !== game.player || this.scene !== game.scene)) this.build(game);
      if (!this.group) return;
      this.group.visible = !!on;
      if (!on) return;
      var p = game.player, ctl = game.ctl || {};
      // ручка и РУД двигаются вместе с органами управления
      var pi = ctl.pitch != null ? ctl.pitch : p.ctrlPitch || 0, ro = ctl.roll != null ? ctl.roll : p.ctrlRoll || 0;
      if (this.stickType === 'side') { this.stickG.rotation.set(pi * 0.16, 0, -ro * 0.16); }
      else if (this.stickType === 'yoke') { this.stickG.position.z = this.stickBase.z + pi * 0.06; this.stickG.rotation.set(0, 0, -ro * 0.5); }
      else { this.stickG.rotation.set(pi * 0.3, 0, -ro * 0.3); }
      this.thrG.position.z = this.thrBase.z + 0.07 - p.throttle * 0.15 - (p.ab ? 0.03 : 0);
      var inc = game.incomingFor ? game.incomingFor(p) : null;
      this.mc.material.color.setHex((inc || p.parts.engine < 50 || p.parts.fuel < 60) && (game.time * 3 % 1) < 0.6 ? 0xffaa20 : 0x3a2010);
      // блик солнца на остеклении: сильнее, когда смотришь в сторону солнца
      if (this.canopyMat && game.world && game.world.sunDir) {
        var cf = new THREE.Vector3(0, 0, -1).applyQuaternion(game.camera.quaternion), sd = Math.max(0, cf.dot(game.world.sunDir));
        this.canopyMat.opacity = this.night ? 0.12 : 0.22 + Math.pow(sd, 3) * 0.9;
      }
      this.t -= dt; if (this.t > 0) return; this.t = SF.isMobile ? 0.15 : 0.1;
      this.drawPanel(game, p, inc);
      this.tex.needsUpdate = true;
    },

    // ================= доска: все приборы на одной канве =================
    drawPanel: function (g, p, inc) {
      var c = this.ctx, W = this.cv.width, H = this.cv.height, self = this;
      c.drawImage(this.bg, 0, 0);
      if (this.night) { c.fillStyle = 'rgba(0,0,0,0.62)'; c.fillRect(0, 0, W, H); }
      var st = this.state(g, p, inc);
      this.items.forEach(function (it) {
        c.save();
        if (it.k === 'g') {
          var r = it.r * H; c.translate(it.x * W, it.y * H);
          c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
          self.gauge(c, r, it.f, st, p, g);
        } else {
          var x = it.x * W, y = it.y * H, w = it.w * W, h = it.h * H;
          c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
          if (it.k === 'mfd' || it.k === 'scr') self.display(c, w, h, it.f, st, p, g);
          else if (it.k === 'pano') {
            var n = it.f.length;
            for (var i = 0; i < n; i++) { c.save(); c.translate(i * w / n, 0); c.beginPath(); c.rect(0, 0, w / n - 3, h); c.clip(); self.display(c, w / n - 3, h, it.f[i], st, p, g); c.restore(); }
            c.fillStyle = '#000'; for (var k = 1; k < n; k++) c.fillRect(k * w / n - 3, 0, 3, h);
          }
          else if (it.k === 'lamps') self.lamps(c, w, h, st);
          else if (it.k === 'ufc') self.display(c, w, h, 'ufc', st, p, g);
        }
        c.restore();
      });
    },
    state: function (g, p, inc) {
      var r = new THREE.Vector3().crossVectors(p.fwd, p.up);
      var vs = p.vel ? p.vel.y * 2 : 0;
      var aoa = 0; if (p.vel && p.speed > 1) aoa = Math.asin(Math.max(-1, Math.min(1, -p.vel.dot(p.up) / p.speed))) / D2R;
      var lockedBy = g.entities.some(function (e) { return e.alive && e.side === 'red' && e.target === p && e.kind === 'air'; });
      return {
        roll: Math.asin(Math.max(-1, Math.min(1, r.y))), pitch: Math.asin(Math.max(-1, Math.min(1, p.fwd.y))),
        kmh: SF.kmh(p.speed), alt: p.pos.y, vs: vs, aoa: aoa, g: p.g || 1,
        hdg: ((-p.heading() / D2R) % 360 + 360) % 360, thr: p.throttle, ab: p.ab, fuel: p.fuel / p.fuelMax,
        inc: inc, lockedBy: lockedBy,
        ru: this.ru, t: g.time,
        lamps: {
          ctl: p.parts.controls < 60, fire: p.parts.engine < 30, eng: p.parts.engine < 60, hyd: p.parts.controls < 45, hyd2: p.parts.controls < 25,
          fuel: p.fuel / p.fuelMax < 0.15, leak: p.parts.fuel < 60, gen: p.parts.engine < 40, aoa: Math.abs(aoa) > 22, lock: lockedBy, msl: !!inc,
          gear: p.gearDown, low: p.pos.y - (g.world ? g.world.ground(p.pos.x, p.pos.z) : 0) < 60 && !p.gearDown && p.speed > 40
        }
      };
    },
    lamps: function (c, w, h, st) {
      // табло (caution panel): мелкие янтарные надписи, погашенные — почти не видны
      var L = st.lamps, ru = st.ru;
      var set = ru ? [['ОТКАЗ ЭДСУ', L.ctl], ['ПОЖАР', L.fire], ['ОТКАЗ ДВИГ', L.eng], ['ГИДРО 1', L.hyd], ['ОСТАТОК', L.fuel], ['ТОПЛ ТЕЧЬ', L.leak], ['ГЕНЕР', L.gen], ['ПРЕДЕЛ α', L.aoa], ['ОБЛУЧ', L.lock], ['РАКЕТА', L.msl], ['ШАССИ', L.gear], ['ОПАС ВЫС', L.low], ['РЭБ', false], ['ГИДРО 2', L.hyd2], ['ПВД ОБОГР', false], ['КИСЛОРОД', false]]
        : [['FLCS FAULT', L.ctl], ['ENG FIRE', L.fire], ['ENGINE', L.eng], ['HYD/OIL', L.hyd], ['FUEL LOW', L.fuel], ['FUEL LEAK', L.leak], ['ELEC SYS', L.gen], ['AOA LIMIT', L.aoa], ['TWS LOCK', L.lock], ['MISSILE', L.msl], ['GEAR', L.gear], ['ALT LOW', L.low], ['ECM', false], ['HYD B', L.hyd2], ['PROBE HT', false], ['OXY LOW', false]];
      var cols = 4, rows = Math.ceil(set.length / cols), cw = w / cols, ch = h / rows;
      c.fillStyle = '#08090a'; c.fillRect(0, 0, w, h);
      c.font = 'bold ' + Math.max(7, Math.round(Math.min(ch * 0.34, cw * 0.13))) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (var i = 0; i < set.length; i++) {
        var x = (i % cols) * cw, y = Math.floor(i / cols) * ch, on = !!set[i][1], red = i === 1 || i === 9;
        if (on && red && (st.t * 3 % 1) > 0.55) on = false;
        c.fillStyle = on ? (red ? '#7a1208' : i === 10 ? '#0c4a18' : '#6a4a08') : '#121314'; c.fillRect(x + 1.5, y + 1.5, cw - 3, ch - 3);
        c.fillStyle = on ? (red ? '#ff6a50' : i === 10 ? '#7dff98' : '#ffc040') : '#26282a'; c.fillText(set[i][0], x + cw / 2, y + ch / 2 + 1);
      }
    },
    // ---------- стрелочные приборы ----------
    dial: function (c, r, a0, a1, n, labels, minor) {
      c.strokeStyle = '#e8e8e8'; c.fillStyle = '#e8e8e8';
      for (var i = 0; i <= n * (minor || 1); i++) {
        var a = a0 + (a1 - a0) * i / (n * (minor || 1)), major = !minor || i % minor === 0;
        c.lineWidth = major ? Math.max(1.5, r * 0.04) : 1;
        c.beginPath(); c.moveTo(Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92); c.lineTo(Math.sin(a) * r * (major ? 0.76 : 0.84), -Math.cos(a) * r * (major ? 0.76 : 0.84)); c.stroke();
      }
      if (labels) {
        c.font = 'bold ' + Math.round(r * 0.2) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (var j = 0; j < labels.length; j++) { var b = a0 + (a1 - a0) * j / (labels.length - 1); c.fillText(labels[j], Math.sin(b) * r * 0.58, -Math.cos(b) * r * 0.58); }
      }
    },
    needle: function (c, r, a, col, len, wd) {
      c.save(); c.rotate(a); c.fillStyle = col || '#f2f2f2';
      c.beginPath(); c.moveTo(-r * (wd || 0.05), r * 0.15); c.lineTo(0, -r * (len || 0.85)); c.lineTo(r * (wd || 0.05), r * 0.15); c.fill();
      c.restore();
      c.fillStyle = '#333'; c.beginPath(); c.arc(0, 0, r * 0.08, 0, 7); c.fill();
    },
    gauge: function (c, r, f, st, p, g) {
      var ru = st.ru, PI = Math.PI;
      c.fillStyle = '#0d0e0f'; c.fillRect(-r, -r, r * 2, r * 2);
      var lbl = function (t, y) { c.fillStyle = '#cfcfcf'; c.font = 'bold ' + Math.round(r * 0.16) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, (y || 0.4) * r); };
      if (f === 'adi') {
        c.save(); c.rotate(st.roll);
        var off = st.pitch / (PI / 2) * r * 1.6;
        c.fillStyle = ru ? '#3f78c8' : '#8c8f92'; c.fillRect(-r * 2, -r * 4 + off, r * 4, r * 4);
        c.fillStyle = ru ? '#5a3a22' : '#1b1c1d'; c.fillRect(-r * 2, off, r * 4, r * 4);
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-r * 2, off); c.lineTo(r * 2, off); c.stroke();
        c.lineWidth = 1; c.fillStyle = '#fff'; c.font = Math.round(r * 0.13) + 'px monospace'; c.textAlign = 'left'; c.textBaseline = 'middle';
        for (var a = -60; a <= 60; a += 10) { if (!a) continue; var y = off - a / 90 * r * 1.6; var hw = a % 20 ? r * 0.12 : r * 0.25; c.beginPath(); c.moveTo(-hw, y); c.lineTo(hw, y); c.stroke(); if (!(a % 20)) c.fillText(Math.abs(a), hw + 3, y); }
        c.restore();
        // шкала крена
        c.strokeStyle = '#fff'; c.lineWidth = 1.5; [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60].forEach(function (b) { var q = b * D2R; c.beginPath(); c.moveTo(Math.sin(q) * r * 0.97, -Math.cos(q) * r * 0.97); c.lineTo(Math.sin(q) * r * 0.86, -Math.cos(q) * r * 0.86); c.stroke(); });
        c.save(); c.rotate(st.roll); c.fillStyle = '#ffd04a'; c.beginPath(); c.moveTo(0, -r * 0.84); c.lineTo(-r * 0.06, -r * 0.72); c.lineTo(r * 0.06, -r * 0.72); c.fill(); c.restore();
        c.strokeStyle = ru ? '#ffd04a' : '#ff9a20'; c.lineWidth = Math.max(2, r * 0.05);
        if (ru) { c.beginPath(); c.moveTo(-r * 0.6, 0); c.lineTo(-r * 0.15, 0); c.moveTo(r * 0.15, 0); c.lineTo(r * 0.6, 0); c.moveTo(0, -r * 0.1); c.lineTo(0, r * 0.1); c.stroke(); }
        else { c.beginPath(); c.moveTo(-r * 0.6, 0); c.lineTo(-r * 0.18, 0); c.lineTo(0, r * 0.12); c.lineTo(r * 0.18, 0); c.lineTo(r * 0.6, 0); c.stroke(); }
        return;
      }
      if (f === 'hsi') {
        c.save(); c.rotate(-st.hdg * D2R);
        c.strokeStyle = '#eee'; c.fillStyle = '#eee'; c.font = 'bold ' + Math.round(r * 0.17) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (var h = 0; h < 360; h += 10) { var q = h * D2R, L = h % 30 ? 0.86 : 0.78; c.lineWidth = h % 30 ? 1 : 2; c.beginPath(); c.moveTo(Math.sin(q) * r * 0.94, -Math.cos(q) * r * 0.94); c.lineTo(Math.sin(q) * r * L, -Math.cos(q) * r * L); c.stroke(); if (!(h % 30)) { c.save(); c.rotate(q); c.fillText(ru ? ({ 0: 'С', 90: 'В', 180: 'Ю', 270: 'З' }[h] || h / 10) : ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[h] || h / 10), 0, -r * 0.62); c.restore(); } }
        c.restore();
        // стрелка на цель задания
        var oa = SF.HUD && SF.HUD.objAreas ? SF.HUD.objAreas(g) : [];
        var tgt = oa.filter(function (o) { return o.primary; })[0] || oa[0];
        if (tgt) {
          var brg = Math.atan2(tgt.x - p.pos.x, tgt.z - p.pos.z) - p.heading();
          c.save(); c.rotate(-brg); c.strokeStyle = '#ffd04a'; c.lineWidth = Math.max(2, r * 0.05); c.beginPath(); c.moveTo(0, r * 0.6); c.lineTo(0, -r * 0.6); c.moveTo(-r * 0.1, -r * 0.45); c.lineTo(0, -r * 0.6); c.lineTo(r * 0.1, -r * 0.45); c.stroke(); c.restore();
        }
        c.fillStyle = '#ff9a20'; c.beginPath(); c.moveTo(0, -r * 0.2); c.lineTo(r * 0.12, r * 0.12); c.lineTo(-r * 0.12, r * 0.12); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r * 0.97); c.lineTo(-r * 0.06, -r * 0.87); c.lineTo(r * 0.06, -r * 0.87); c.fill();
        return;
      }
      if (f === 'rwr') {
        c.fillStyle = '#020604'; c.fillRect(-r, -r, r * 2, r * 2);
        c.strokeStyle = 'rgba(80,255,120,0.4)'; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, r * 0.5, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.9, 0, 7); c.stroke();
        c.beginPath(); c.moveTo(0, -r * 0.08); c.lineTo(0, r * 0.08); c.moveTo(-r * 0.08, 0); c.lineTo(r * 0.08, 0); c.stroke();
        c.font = 'bold ' + Math.round(r * 0.22) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
        var h0 = p.heading();
        var plot = function (pos, sym, col, d) {
          var b = Math.atan2(pos.x - p.pos.x, pos.z - p.pos.z) - h0, rr = r * (d < 15000 ? 0.38 : d < 40000 ? 0.62 : 0.8);
          var x = -Math.sin(b) * rr, y = -Math.cos(b) * rr;
          c.fillStyle = col; c.fillText(sym, x, y);
        };
        g.entities.forEach(function (e) {
          if (!e.alive || e.side !== 'red') return;
          var d = e.pos.distanceTo(p.pos);
          if (e.kind === 'air' && e.target === p && d < 80000) plot(e.pos, e.spec && e.spec.cls === 'interceptor' ? '31' : 'F', '#80ff90', d);
          else if (e.kind !== 'air' && e.lastFireT != null && g.time - e.lastFireT < 12 && d < 60000) plot(e.pos, (e.type || '').indexOf('sam') >= 0 || e.type === 'launcher' ? 'S' : 'A', '#80ff90', d);
        });
        if (st.inc && (st.t * 4 % 1) < 0.6) plot(st.inc.pos, 'M', '#ff4040', st.inc.pos.distanceTo(p.pos));
        return;
      }
      var v, n, labels, a0 = -PI * 0.75, a1 = PI * 0.75;
      if (f === 'spd') {
        if (ru) { v = Math.min(1, st.kmh / 1600); labels = ['0', '4', '8', '12', '16']; this.dial(c, r, a0, a1, 16, null); this.dial(c, r, a0, a1, 4, labels); lbl('КМ/Ч ×100'); }
        else { var kt = st.kmh / 1.852; v = Math.min(1, kt / 900); this.dial(c, r, a0, a1, 18, null); this.dial(c, r, a0, a1, 3, ['0', '300', '600', '900']); lbl('KNOTS'); }
        this.needle(c, r, a0 + (a1 - a0) * v);
      } else if (f === 'alt') {
        if (ru) { this.dial(c, r, 0, PI * 2 * 0.9, 9, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']); lbl('ВЫС КМ'); this.needle(c, r, (st.alt % 1000) / 1000 * PI * 2, '#f2f2f2', 0.85, 0.04); this.needle(c, r, (st.alt / 10000) * PI * 2, '#ffd04a', 0.55, 0.07); }
        else { var ft = st.alt * 3.28; this.dial(c, r, 0, PI * 2 * 0.9, 9, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']); lbl('ALT'); this.needle(c, r, (ft % 1000) / 1000 * PI * 2, '#f2f2f2', 0.85, 0.04); c.fillStyle = '#000'; c.fillRect(-r * 0.36, -r * 0.62, r * 0.72, r * 0.26); c.fillStyle = '#fff'; c.font = 'bold ' + Math.round(r * 0.2) + 'px monospace'; c.fillText(('0000' + Math.floor(ft / 100) * 100).slice(-5), 0, -r * 0.49); }
      } else if (f === 'vvi') {
        var lim = ru ? 150 : 30, vv = ru ? st.vs : st.vs * 196.85 / 1000;
        a0 = -PI * 0.5 - PI * 0.4; a1 = -PI * 0.5 + PI * 0.4;
        this.dial(c, r, -PI * 1.4, PI * 0.4, 8, null);
        lbl(ru ? 'ВАР М/С' : 'VVI ×1000', 0.42);
        this.needle(c, r, -PI / 2 + Math.max(-1, Math.min(1, vv / lim)) * PI * 0.9);
      } else if (f === 'aoa') {
        this.dial(c, r, a0, a1, 6, ['0', '10', '20', '30']); lbl(ru ? 'УУА' : 'AOA');
        c.strokeStyle = '#ff4040'; c.lineWidth = r * 0.08; c.beginPath(); c.arc(0, 0, r * 0.88, a0 - PI / 2 + (a1 - a0) * 0.7, a1 - PI / 2); c.stroke();
        this.needle(c, r, a0 + (a1 - a0) * Math.max(0, Math.min(1, st.aoa / 30)));
      } else if (f === 'g') {
        this.dial(c, r, a0, a1, 13, ['-3', '0', '3', '6', '9']); lbl(ru ? 'ПЕРЕГР' : 'G');
        this.needle(c, r, a0 + (a1 - a0) * Math.max(0, Math.min(1, (st.g + 3) / 13)));
        this.needle(c, r, a0 + (a1 - a0) * Math.max(0, Math.min(1, ((this.gMax = Math.max(this.gMax || 1, st.g)) + 3) / 13)), '#ffd04a', 0.7, 0.03);
      } else if (f === 'rpm') {
        var rp = 0.6 + st.thr * 0.4 + (st.ab ? 0.03 : 0);
        this.dial(c, r, a0, a1, 10, ['0', '50', '100']); lbl(ru ? 'ОБ %' : 'RPM %');
        this.needle(c, r, a0 + (a1 - a0) * Math.min(1, rp / 1.1));
      } else if (f === 'egt') {
        var tp = 420 + st.thr * 380 + (st.ab ? 60 : 0);
        this.dial(c, r, a0, a1, 5, ['0', '5', '10']); lbl(ru ? 'T°C' : 'EGT');
        this.needle(c, r, a0 + (a1 - a0) * tp / 1000);
      } else if (f === 'fuel') {
        this.dial(c, r, a0, a1, 4, ['0', '¼', '½', '¾', 'F']); lbl(ru ? 'ТОПЛИВО' : 'FUEL');
        this.needle(c, r, a0 + (a1 - a0) * st.fuel, st.fuel < 0.2 ? '#ff5050' : '#f2f2f2');
      } else if (f === 'clock') {
        this.dial(c, r, 0, PI * 2 * 11 / 12, 11, null, 1); lbl(ru ? 'АЧС' : 'CLOCK', 0.45);
        var tm = st.t + 9 * 3600; this.needle(c, r, (tm / 3600 % 12) / 12 * PI * 2, '#f2f2f2', 0.5, 0.07); this.needle(c, r, (tm / 60 % 60) / 60 * PI * 2, '#f2f2f2', 0.8, 0.04); this.needle(c, r, (tm % 60) / 60 * PI * 2, '#ff5050', 0.85, 0.015);
      }
      // блик на стекле прибора
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.beginPath(); c.ellipse(-r * 0.3, -r * 0.4, r * 0.5, r * 0.25, -0.5, 0, 7); c.fill();
    },
    // ---------- дисплеи ----------
    display: function (c, W, H, f, st, p, g) {
      var ru = st.ru, green = '#58e08a', fs = Math.max(9, Math.round(Math.min(W, H) * 0.075)), sm = Math.max(8, Math.round(Math.min(W, H) * 0.052));
      c.fillStyle = '#060a08'; c.fillRect(0, 0, W, H);
      // подписи кнопок по краям экрана (OSB) — как на реальных МФИ
      var osb = function (top, bot, left, right) {
        c.font = sm + 'px monospace'; c.fillStyle = 'rgba(160,240,180,0.85)'; c.textBaseline = 'middle';
        var put = function (arr, fn) { arr.forEach(function (t, i) { if (t) fn(t, i, arr.length); }); };
        c.textAlign = 'center';
        put(top, function (t, i, n) { c.fillText(t, W * (0.14 + 0.72 * i / (n - 1)), sm * 0.9); });
        put(bot, function (t, i, n) { c.fillText(t, W * (0.14 + 0.72 * i / (n - 1)), H - sm * 0.9); });
        c.textAlign = 'left'; put(left, function (t, i, n) { c.fillText(t, 3, H * (0.25 + 0.5 * i / Math.max(1, n - 1))); });
        c.textAlign = 'right'; put(right, function (t, i, n) { c.fillText(t, W - 3, H * (0.25 + 0.5 * i / Math.max(1, n - 1))); });
      };
      var title = function (t) { c.fillStyle = green; c.font = 'bold ' + fs + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(t, W / 2, 3); };
      var self = this;
      if (f === 'adi') {
        c.save(); c.translate(W / 2, H / 2); c.rotate(st.roll);
        var off = st.pitch * H * 1.2;
        c.fillStyle = '#3f8fd8'; c.fillRect(-W * 2, -H * 3 + off, W * 4, H * 3);
        c.fillStyle = '#8a5a2e'; c.fillRect(-W * 2, off, W * 4, H * 3);
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-W * 2, off); c.lineTo(W * 2, off); c.stroke();
        c.lineWidth = 1; for (var a = -30; a <= 30; a += 10) { if (!a) continue; var y = off - a * D2R * H * 1.2; c.beginPath(); c.moveTo(-W * 0.12, y); c.lineTo(W * 0.12, y); c.stroke(); }
        c.restore();
        c.strokeStyle = '#ffd04a'; c.lineWidth = 3; c.beginPath(); c.moveTo(W * 0.2, H / 2); c.lineTo(W * 0.42, H / 2); c.lineTo(W / 2, H / 2 + 6); c.lineTo(W * 0.58, H / 2); c.lineTo(W * 0.8, H / 2); c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, H - fs * 1.6, W, fs * 1.6);
        c.fillStyle = '#fff'; c.font = 'bold ' + fs + 'px monospace'; c.textBaseline = 'middle';
        c.textAlign = 'left'; c.fillText(Math.round(st.kmh), 4, H - fs * 0.8);
        c.textAlign = 'right'; c.fillText(Math.round(st.alt), W - 4, H - fs * 0.8);
        return;
      }
      if (f === 'radar' || f === 'tv') {
        // B-развёртка как на настоящем МФИ: шкала азимута, метки дальности, курсор, без «сетки из мультика»
        var col = f === 'tv' ? '#a6f0a6' : green, dim = 'rgba(88,224,138,0.55)';
        var rmax = Math.min(80000, Math.max(20000, p.radar || 20000)), range = [20000, 40000, 80000].filter(function (r) { return r >= rmax * 0.9; })[0] || 80000;
        if (f === 'tv') {
          // телевизионный канал (Су-25): серое зерно, перекрестие, дальность
          c.fillStyle = '#0e140e'; c.fillRect(0, 0, W, H);
          for (var nn = 0; nn < 220; nn++) { c.fillStyle = 'rgba(160,220,160,' + (Math.random() * 0.12) + ')'; c.fillRect(Math.random() * W, Math.random() * H, 2, 1); }
          c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath();
          c.moveTo(W / 2, H * 0.2); c.lineTo(W / 2, H * 0.44); c.moveTo(W / 2, H * 0.56); c.lineTo(W / 2, H * 0.8);
          c.moveTo(W * 0.2, H / 2); c.lineTo(W * 0.44, H / 2); c.moveTo(W * 0.56, H / 2); c.lineTo(W * 0.8, H / 2); c.stroke();
          c.strokeRect(W / 2 - W * 0.06, H / 2 - H * 0.06, W * 0.12, H * 0.12);
          osb(['ТВ', 'ШП', 'УП', '', ''], ['', 'СБР', '', 'ИЗМ', ''], ['×1', '', '×4'], ['ЗАХ', '', 'АВТ']);
          c.fillStyle = col; c.font = sm + 'px monospace'; c.textAlign = 'left'; c.textBaseline = 'bottom';
          c.fillText('Д ' + (g.lockTarget ? (g.lockTarget.pos.distanceTo(p.pos) / 1000).toFixed(1) : '---'), W * 0.14, H - sm * 1.7);
          return;
        }
        var x0 = W * 0.13, y0 = sm * 2.2, w = W * 0.74, h = H - y0 - sm * 2.4;
        c.strokeStyle = dim; c.lineWidth = 1;
        // метки дальности (1/4, 1/2, 3/4) слева, рамка зоны
        c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, y0 + h); c.moveTo(x0 + w, y0); c.lineTo(x0 + w, y0 + h); c.stroke();
        for (var k = 1; k < 4; k++) { var ry = y0 + h * k / 4; c.beginPath(); c.moveTo(x0, ry); c.lineTo(x0 + (k === 2 ? 10 : 6), ry); c.moveTo(x0 + w, ry); c.lineTo(x0 + w - (k === 2 ? 10 : 6), ry); c.stroke(); }
        // азимут: ±60°, отметки через 10°/30° внизу
        for (var az0 = -60; az0 <= 60; az0 += 10) { var ax = x0 + w * (0.5 + az0 / 120), L = az0 % 30 ? 4 : 8; c.beginPath(); c.moveTo(ax, y0 + h); c.lineTo(ax, y0 + h - L); c.stroke(); }
        // линия горизонта (крен)
        c.save(); c.translate(x0 + w / 2, y0 + h / 2); c.rotate(-st.roll); c.strokeStyle = dim; c.beginPath(); c.moveTo(-w * 0.3, 0); c.lineTo(-w * 0.08, 0); c.moveTo(w * 0.08, 0); c.lineTo(w * 0.3, 0); c.stroke(); c.restore();
        // положение антенны (каретка внизу) и курсор
        var sw = Math.sin(st.t * 1.6); c.fillStyle = col; c.fillRect(x0 + w * (0.5 + sw * 0.5) - 2, y0 + h + 2, 4, 6);
        c.fillRect(x0 - 8, y0 + h * (0.5 - 0.3 * Math.sin(st.pitch)) - 2, 6, 4);
        var h0 = p.heading();
        g.entities.forEach(function (e) {
          if (!e.alive || e === p || e.kind !== 'air' || e.hidden || (g.linked && !g.linked(e))) return;
          var dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
          var az = Math.atan2(dx, dz) - h0; az = Math.atan2(Math.sin(az), Math.cos(az));
          if (d > range || Math.abs(az) > 1.05) return;
          var x = x0 + w * (0.5 - az / 2.1), y = y0 + h * (1 - d / range);
          c.fillStyle = e.side === 'blue' ? '#58e08a' : '#e6f5e6';
          if (e === g.lockTarget) {
            // сопровождение: заполненный треугольник с вектором и высотой
            var eh = e.heading ? e.heading() - h0 : 0; c.fillStyle = '#ffffff';
            c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill();
            c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.sin(eh) * 12, y - Math.cos(eh) * 12); c.stroke();
            c.font = sm + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(Math.round(e.pos.y / 100), x, y + 6);
          } else if (e.side === 'blue') { c.beginPath(); c.arc(x, y, 3.5, Math.PI, 0); c.lineTo(x + 3.5, y + 2); c.lineTo(x - 3.5, y + 2); c.fill(); }
          else c.fillRect(x - 3, y - 2, 6, 4);
        });
        c.strokeStyle = col; c.lineWidth = 1.2; c.beginPath(); var cxr = x0 + w / 2, cyr = y0 + h * 0.62; c.moveTo(cxr - 5, cyr - 6); c.lineTo(cxr - 5, cyr + 6); c.moveTo(cxr + 5, cyr - 6); c.lineTo(cxr + 5, cyr + 6); c.stroke();
        var lk = g.lockTarget;
        if (ru) osb(['ОБЗ', 'ДПО', 'СНП', 'ВЗ', ''], ['', 'ВК', 'РЛС', 'ОРУЖ', ''], ['▲', String(range / 1000), '▼', 'А±60', '4Б'], ['', '', 'СБР', '', '']);
        else osb(['CRM', 'RWS', 'NORM', 'OVRD', 'CNTL'], ['SWAP', 'FCR', '', 'SMS', 'DCLT'], ['▲', String(Math.round(range / 1852)), '▼', 'A6', '4B'], ['', '', 'TGT', '', '']);
        if (lk) { c.fillStyle = col; c.font = sm + 'px monospace'; c.textAlign = 'right'; c.textBaseline = 'top'; var dl = lk.pos.distanceTo(p.pos), vc = p.vel && lk.vel ? -lk.vel.clone().sub(p.vel).dot(lk.pos.clone().sub(p.pos).normalize()) * 2 : 0; c.fillText((ru ? 'Д ' + (dl / 1000).toFixed(1) : (dl / 1852).toFixed(1) + 'NM') + '  ' + (ru ? 'Vсб ' + Math.round(vc * 3.6) : Math.round(vc * 1.944) + 'VC'), x0 + w, y0 + 2); }
        return;
      }
      if (f === 'map') {
        // навигационная страница: курс вверх, кольца дальности, роза, буллзай, зоны целей
        c.fillStyle = '#05080a'; c.fillRect(0, 0, W, H);
        var R = 40000, cx = W / 2, cy = H * 0.66, sc = H * 0.5 / R, hh = p.heading();
        var proj = function (x, z) { var dx = x - p.pos.x, dz = z - p.pos.z, ca = Math.cos(hh), sa = Math.sin(hh); var fx = dx * sa + dz * ca, lx = dx * ca - dz * sa; return [cx - lx * sc, cy - fx * sc]; };
        c.strokeStyle = 'rgba(200,220,255,0.35)'; c.lineWidth = 1;
        [0.5, 1].forEach(function (k) { c.beginPath(); c.arc(cx, cy, R * k * sc, 0, 7); c.stroke(); });
        // роза курсов на внешнем кольце
        c.save(); c.translate(cx, cy); c.rotate(-st.hdg * D2R); c.fillStyle = 'rgba(200,220,255,0.8)'; c.font = sm + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (var hd = 0; hd < 360; hd += 30) { var q = hd * D2R; c.beginPath(); c.moveTo(Math.sin(q) * R * sc, -Math.cos(q) * R * sc); c.lineTo(Math.sin(q) * (R * sc - 6), -Math.cos(q) * (R * sc - 6)); c.stroke(); c.save(); c.rotate(q); c.fillText(hd ? (hd / 10) : (ru ? 'С' : 'N'), 0, -R * sc + 12); c.restore(); }
        c.restore();
        // буллзай — центр карты
        var bq = proj(0, 0); c.strokeStyle = 'rgba(200,220,255,0.6)'; [4, 8].forEach(function (r) { c.beginPath(); c.arc(bq[0], bq[1], r, 0, 7); c.stroke(); });
        var oa = SF.HUD && SF.HUD.objAreas ? SF.HUD.objAreas(g) : [];
        oa.forEach(function (o) { var q2 = proj(o.x, o.z); c.strokeStyle = o.primary ? '#ffd04a' : 'rgba(255,208,74,0.5)'; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.beginPath(); c.arc(q2[0], q2[1], Math.max(5, 3000 * sc), 0, 7); c.stroke(); c.setLineDash([]); });
        // зоны ПВО (известные) — красные круги
        g.entities.forEach(function (e) {
          if (!e.alive || e === p || (g.linked && !g.linked(e))) return;
          var q3 = proj(e.pos.x, e.pos.z); if (q3[0] < 0 || q3[0] > W || q3[1] < 0 || q3[1] > H) return;
          if (e.side === 'red' && e.kind !== 'air' && /sam|launcher/.test(e.type || '')) { c.strokeStyle = 'rgba(255,80,80,0.6)'; c.lineWidth = 1; c.beginPath(); c.arc(q3[0], q3[1], 12000 * sc, 0, 7); c.stroke(); }
          c.fillStyle = e.side === 'blue' ? '#5ab4ff' : e.side === 'red' ? '#ff5050' : '#ddd';
          if (e.kind === 'air') { c.beginPath(); c.moveTo(q3[0], q3[1] - 4); c.lineTo(q3[0] + 4, q3[1] + 3); c.lineTo(q3[0] - 4, q3[1] + 3); c.fill(); } else c.fillRect(q3[0] - 2, q3[1] - 2, 4, 4);
        });
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, cy - 8); c.lineTo(cx, cy + 6); c.moveTo(cx - 7, cy - 1); c.lineTo(cx + 7, cy - 1); c.moveTo(cx - 3, cy + 5); c.lineTo(cx + 3, cy + 5); c.stroke();
        var tg = oa.filter(function (o) { return o.primary; })[0] || oa[0];
        if (ru) osb(['НАВ', 'ЦЕНТР', 'МРШ', '', ''], ['', 'ПНП', 'КАРТА', 'ДЛ', ''], ['▲', '40', '▼'], ['', '', '']);
        else osb(['HSD', 'DEP', 'CPL', 'MSG', ''], ['SWAP', 'HSD', '', 'FCR', 'DCLT'], ['▲', '20', '▼'], ['', '', '']);
        c.fillStyle = 'rgba(200,220,255,0.9)'; c.font = sm + 'px monospace'; c.textAlign = 'right'; c.textBaseline = 'top';
        if (tg) { var dT = Math.hypot(tg.x - p.pos.x, tg.z - p.pos.z), bT = ((Math.atan2(tg.x - p.pos.x, tg.z - p.pos.z) / -D2R) % 360 + 360) % 360; c.fillText(('00' + Math.round(bT)).slice(-3) + '° ' + (ru ? (dT / 1000).toFixed(0) + 'КМ' : (dT / 1852).toFixed(0) + 'NM'), W - sm * 2.2, sm * 2.2); }
        return;
      }
      if (f === 'stores') {
        // страница СУО: номера точек подвески, названия, готовность
        var nSt = Math.max(5, Math.min(11, p.slots.length * 2 + 1));
        var names = [], i2;
        p.slots.forEach(function (id) { var dd = SF.WEAPONS[id]; if (dd) names.push({ id: id, n: (dd.short || dd.name || id).toUpperCase().slice(0, 9), c: p.ammo[id] }); });
        var cw = (W * 0.84) / nSt, x00 = W * 0.08, yy = H * 0.34;
        c.font = sm + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'top';
        // станции слева направо, симметрично
        var sel = p.slots[p.sel];
        for (i2 = 0; i2 < nSt; i2++) {
          var mid = (nSt - 1) / 2, off = i2 - mid, wi = Math.round(Math.abs(off)) - 1, it2 = off === 0 ? null : names[Math.max(0, wi) % Math.max(1, names.length)];
          var x = x00 + cw * (i2 + 0.5);
          c.fillStyle = 'rgba(88,224,138,0.75)'; c.fillText(String(i2 + 1), x, yy);
          if (off === 0) { c.fillText(ru ? 'ПТБ' : 'TK', x, yy + sm * 1.3); continue; }
          if (!it2) continue;
          var on = it2.c > 0, isSel = it2.id === sel;
          c.fillStyle = isSel ? '#fff' : on ? green : 'rgba(88,224,138,0.35)';
          c.save(); c.translate(x, yy + sm * 1.3); c.rotate(-Math.PI / 2); c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillText(it2.n, 0, 0); c.restore();
          if (isSel) { c.strokeStyle = '#fff'; c.lineWidth = 1; c.strokeRect(x - cw * 0.45, yy - 2, cw * 0.9, sm * 1.2); }
        }
        var sw2 = SF.WEAPONS[sel];
        c.fillStyle = green; c.textAlign = 'left'; c.textBaseline = 'top';
        c.fillText((ru ? 'ПУШ ' : 'GUN ') + (p.gunAmmo || 0) + (ru ? ' СН' : ' RDS'), W * 0.1, H * 0.78);
        if (sw2) c.fillText((sw2.short || sw2.name).toUpperCase().slice(0, 10) + ' ' + p.ammo[sel] + (ru ? ' ГОТ' : ' RDY'), W * 0.1, H * 0.78 + sm * 1.2);
        if (ru) osb(['ВВ', 'ВП', 'ПУШ', 'ЗАЛП', ''], ['', 'СУО', 'РЛС', 'НАВ', ''], ['', '', ''], ['', '', '']);
        else osb(['AAM', 'A-G', 'INV', 'SLAV', ''], ['SWAP', 'SMS', '', 'FCR', 'DCLT'], ['', '', ''], ['', '', '']);
        return;
      }
      if (f === 'engine') {
        // страница двигателя: дуговые указатели с цифрами (как на МФД)
        var rpm = 62 + st.thr * 38 + (st.ab ? 2 : 0), egt = 420 + st.thr * 380 + (st.ab ? 60 : 0), ff = (st.thr * 5200 + 900 + (st.ab ? 14000 : 0)), noz = st.ab ? 85 : st.thr > 0.9 ? 12 : 30 + (1 - st.thr) * 40;
        var arc = function (cx3, cy3, r3, v, txt, lbl3, warn) {
          c.strokeStyle = 'rgba(88,224,138,0.35)'; c.lineWidth = 2; c.beginPath(); c.arc(cx3, cy3, r3, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
          c.strokeStyle = warn ? '#ffb030' : green; c.lineWidth = 3; c.beginPath(); c.arc(cx3, cy3, r3, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, v)); c.stroke();
          c.fillStyle = '#e6f5e6'; c.font = 'bold ' + sm + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, cx3, cy3);
          c.fillStyle = 'rgba(88,224,138,0.8)'; c.font = Math.round(sm * 0.9) + 'px monospace'; c.fillText(lbl3, cx3, cy3 + r3 * 0.9);
        };
        var r4 = Math.min(W * 0.18, H * 0.16);
        arc(W * 0.3, H * 0.3, r4, rpm / 110, Math.round(rpm), ru ? 'ОБ %' : 'RPM', rpm > 102);
        arc(W * 0.7, H * 0.3, r4, egt / 1000, Math.round(egt), ru ? 'T° ЗАТ' : 'FTIT', egt > 900);
        arc(W * 0.3, H * 0.66, r4, ff / 20000, Math.round(ff / 100) * 100, ru ? 'РАСХ КГ/Ч' : 'FF PPH', false);
        arc(W * 0.7, H * 0.66, r4, noz / 100, Math.round(noz), ru ? 'СОПЛО %' : 'NOZ POS', false);
        c.fillStyle = 'rgba(88,224,138,0.8)'; c.font = sm + 'px monospace'; c.textAlign = 'left'; c.textBaseline = 'bottom';
        c.fillText((ru ? 'МАСЛО ' : 'OIL ') + Math.round(38 + st.thr * 12) + (ru ? '  ГИДР 210' : '  HYD 3000'), W * 0.1, H - sm * 1.8);
        if (ru) osb(['ДВИГ', 'ТОПЛ', 'ГИДР', 'ЭЛ', ''], ['', '', '', '', ''], ['', '', ''], ['', '', '']);
        else osb(['ENG', 'FUEL', 'HYD', 'ELEC', 'ECS'], ['', '', '', '', ''], ['', '', ''], ['', '', '']);
        return;
      }
      if (f === 'fuel') {
        var kg = Math.round(st.fuel * (p.spec && p.spec.fuel ? p.spec.fuel * 8 : 3200));
        c.fillStyle = green; c.font = 'bold ' + fs + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText((ru ? 'ОСТ ' : 'TOT ') + kg, W / 2, H * 0.3);
        c.font = sm + 'px monospace'; c.fillStyle = 'rgba(88,224,138,0.8)';
        c.fillText((ru ? 'ВНУТР ' : 'INT ') + kg + (ru ? ' КГ' : ' LB'), W / 2, H * 0.48);
        c.fillText((ru ? 'ОСТАТОК АВАР ' : 'BINGO ') + Math.round(kg * 0 + (p.spec && p.spec.fuel ? p.spec.fuel * 1.6 : 700)), W / 2, H * 0.62);
        c.fillStyle = st.fuel < 0.2 ? '#ffb030' : 'rgba(88,224,138,0.8)'; c.fillText((ru ? 'ВРЕМЯ ' : 'TIME ') + Math.floor(p.fuel / Math.max(0.2, 0.18 + 0.5 * st.thr + (st.ab ? 1.6 : 0)) / 60) + ':' + ('0' + Math.floor(p.fuel / Math.max(0.2, 0.18 + 0.5 * st.thr + (st.ab ? 1.6 : 0)) % 60)).slice(-2), W / 2, H * 0.76);
        return;
      }
      if (f === 'lampsx') { this.lamps(c, W, H, st); return; }
      if (f === 'ufc') {
        c.fillStyle = '#0a0f0b'; c.fillRect(0, 0, W, H * 0.45);
        c.fillStyle = green; c.font = 'bold ' + Math.round(H * 0.15) + 'px monospace'; c.textAlign = 'left'; c.textBaseline = 'top';
        var w0 = g.objectives ? g.objectives.filter(function (o) { return o.state === 'active'; }).length : 0;
        c.fillText((ru ? 'КАН 3  ' : 'COM1 251.00  ') + (ru ? 'ЦЕЛИ ' : 'TGT ') + w0, 4, 4);
        c.fillText((ru ? 'КУРС ' : 'HDG ') + ('00' + Math.round(st.hdg)).slice(-3) + (ru ? ' Н ' : ' ALT ') + Math.round(ru ? st.alt : st.alt * 3.28), 4, H * 0.22);
        // клавиатура
        for (var i = 0; i < 12; i++) { var bx = W * 0.05 + (i % 6) * W * 0.155, by = H * 0.52 + Math.floor(i / 6) * H * 0.24; c.fillStyle = '#2a2d30'; c.fillRect(bx, by, W * 0.13, H * 0.19); c.fillStyle = '#ddd'; c.font = Math.round(H * 0.12) + 'px monospace'; c.textAlign = 'center'; c.fillText(i < 9 ? i + 1 : ['0', '↵', 'CLR'][i - 9], bx + W * 0.065, by + H * 0.03); }
        return;
      }
    }
  };
})();
