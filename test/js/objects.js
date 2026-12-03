// SKYFRONT — наземная техника, сооружения и корабли (low-poly).
var SF = window.SF || (window.SF = {});

(function () {
  var cache = {};
  function M(c) { return cache[c] || (cache[c] = new THREE.MeshLambertMaterial({ color: c, flatShading: true })); }
  function box(g, w, h, l, x, y, z, c, ry) { var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), M(c)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; m.castShadow = true; g.add(m); return m; }
  function cyl(g, r1, r2, h, x, y, z, c, n, rx, rz) { var m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n || 8), M(c)); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (rz) m.rotation.z = rz; m.castShadow = true; g.add(m); return m; }

  // палитры сторон: свои — оливковые/синие, противник — песочные/красные
  function sideCol(side, a, b) { return side === 'blue' ? a : b; }

  // ---- описание типов ----
  // hp, r (радиус поражения), armor (множитель урона), sam/aaa/radar — оружие, label — подпись
  SF.UNIT_TYPES = {
    tank: { hp: 120, r: 6, armor: 0.6, label: 'Танк', score: 60 },
    apc: { hp: 80, r: 5, armor: 0.8, label: 'БТР', score: 40 },
    truck: { hp: 40, r: 5, armor: 1, label: 'Грузовик', score: 20 },
    artillery: { hp: 70, r: 6, armor: 0.9, label: 'Артиллерия', score: 50 },
    infantry: { hp: 30, r: 9, armor: 1.2, label: 'Пехота', score: 25 },
    sam: { hp: 90, r: 7, armor: 0.9, label: 'ЗРК', score: 120, sam: { range: 15000, ammo: 4, cd: 9, missile: { speed: 600, turn: 1.3, dmg: 75, life: 35 } }, emitter: 1 },
    samlr: { hp: 140, r: 9, armor: 0.9, label: 'ЗРК большой дальности', score: 180, sam: { range: 26000, ammo: 4, cd: 12, missile: { speed: 750, turn: 1.0, dmg: 90, life: 50 } }, emitter: 1 },
    samradar: { hp: 100, r: 8, armor: 0.9, label: 'РЛС ПВО', score: 140, emitter: 1, radar: 30000 },
    aaa: { hp: 70, r: 6, armor: 0.8, label: 'Зенитная установка', score: 60, aaa: { range: 2800, alt: 2600, dmg: 7 } },
    hangar: { hp: 300, r: 32, armor: 0.7, label: 'Ангар', score: 120, building: 1 },
    depot: { hp: 260, r: 28, armor: 0.8, label: 'Склад', score: 100, building: 1 },
    fuel: { hp: 150, r: 18, armor: 1.2, label: 'Топливохранилище', score: 90, building: 1 },
    radar: { hp: 160, r: 14, armor: 0.9, label: 'Радиолокационная станция', score: 130, building: 1, emitter: 1, radar: 34000 },
    cmd: { hp: 420, r: 24, armor: 0.6, label: 'Командный пункт', score: 200, building: 1 },
    bunker: { hp: 700, r: 22, armor: 0.25, label: 'Укреплённый бункер', score: 250, building: 1, hard: 1 },
    factory: { hp: 600, r: 45, armor: 0.7, label: 'Завод', score: 220, building: 1 },
    warehouse: { hp: 340, r: 35, armor: 0.8, label: 'Портовый склад', score: 120, building: 1 },
    crane: { hp: 160, r: 14, armor: 0.9, label: 'Портовый кран', score: 80, building: 1 },
    bridge: { hp: 500, r: 60, armor: 0.5, label: 'Мост', score: 200, building: 1 },
    launcher: { hp: 120, r: 8, armor: 0.8, label: 'Пусковая установка', score: 160 },
    parked: { hp: 60, r: 10, armor: 1, label: 'Самолёт на стоянке', score: 80 },
    dropzone: { hp: 1e9, r: 1, armor: 0, label: 'Зона сброса', score: 0, marker: 1 },
    // корабли
    carrier: { hp: 3000, r: 160, armor: 0.5, label: 'Авианосец', score: 1000, ship: 1, ciws: 1, sam: { range: 18000, ammo: 8, cd: 6, missile: { speed: 700, turn: 1.3, dmg: 75, life: 35 } } },
    cruiser: { hp: 1300, r: 90, armor: 0.6, label: 'Крейсер', score: 500, ship: 1, ciws: 1, sam: { range: 26000, ammo: 10, cd: 6, missile: { speed: 750, turn: 1.1, dmg: 85, life: 50 } } },
    destroyer: { hp: 900, r: 75, armor: 0.7, label: 'Эсминец', score: 350, ship: 1, ciws: 1, sam: { range: 20000, ammo: 8, cd: 7, missile: { speed: 700, turn: 1.2, dmg: 80, life: 40 } } },
    frigate: { hp: 600, r: 60, armor: 0.8, label: 'Фрегат', score: 250, ship: 1, ciws: 1, sam: { range: 14000, ammo: 6, cd: 8, missile: { speed: 650, turn: 1.3, dmg: 75, life: 30 } } },
    landing: { hp: 700, r: 80, armor: 0.8, label: 'Десантный корабль', score: 300, ship: 1, ciws: 1 },
    transport: { hp: 500, r: 70, armor: 1, label: 'Транспортное судно', score: 150, ship: 1 },
    sub: { hp: 350, r: 45, armor: 0.7, label: 'Подводная лодка', score: 400, ship: 1 },
    boat: { hp: 80, r: 14, armor: 1, label: 'Катер', score: 40, ship: 1, aaa: { range: 1800, alt: 1500, dmg: 4 } }
  };

  SF.buildUnit = function (type, side) {
    var g = new THREE.Group();
    var olive = sideCol(side, 0x5b6a45, 0xa08a5a), dark = sideCol(side, 0x3d4a30, 0x6f5e3e);
    switch (type) {
      case 'tank':
        box(g, 3.6, 1.2, 7, 0, 1, 0, olive); box(g, 4, 0.7, 7.4, 0, 0.45, 0, 0x2a2a2a);
        box(g, 2.4, 0.9, 3, 0, 2, -0.3, dark); cyl(g, 0.12, 0.12, 4.5, 0, 2.1, 2.8, 0x2a2a2a, 6, Math.PI / 2);
        break;
      case 'apc':
        box(g, 3, 1.8, 7, 0, 1.3, 0, olive); box(g, 3.2, 0.6, 6.6, 0, 0.4, 0, 0x2a2a2a); box(g, 1, 0.6, 1, 0, 2.5, 1, dark);
        break;
      case 'truck':
        box(g, 2.4, 2, 2.2, 0, 1.5, 2.6, dark); box(g, 2.5, 2.4, 5, 0, 1.7, -1.2, olive); box(g, 2.6, 0.6, 8, 0, 0.4, 0, 0x2a2a2a);
        break;
      case 'artillery':
        box(g, 3, 1.4, 6, 0, 1, 0, olive); box(g, 2.6, 1.6, 2.6, 0, 2.2, -1, dark); var b = cyl(g, 0.18, 0.18, 7, 0, 3.2, 2.5, 0x2a2a2a, 6, Math.PI / 2 - 0.4);
        break;
      case 'infantry':
        var hc = sideCol(side, 0x2e6fd0, 0xc23a2e);
        for (var i = 0; i < 7; i++) {
          var a = i * 0.9, rr = 3 + (i % 3) * 2;
          var p = new THREE.Group(); p.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
          box(p, 0.6, 1.2, 0.4, 0, 0.9, 0, olive); box(p, 0.45, 0.45, 0.45, 0, 1.75, 0, hc); g.add(p);
        }
        break;
      case 'sam': case 'launcher':
        box(g, 3, 1.4, 8, 0, 1, 0, olive); box(g, 3.2, 0.6, 7.6, 0, 0.4, 0, 0x2a2a2a);
        var rack = new THREE.Group(); rack.position.set(0, 2.2, -1); rack.rotation.x = -0.7;
        for (var k = 0; k < 4; k++) cyl(rack, 0.35, 0.35, 6, (k % 2 - 0.5) * 0.8, Math.floor(k / 2) * 0.8, 0, type === 'launcher' ? 0xc2c2b0 : 0xd0d0c4, 6, Math.PI / 2);
        g.add(rack);
        break;
      case 'samlr':
        box(g, 3.4, 1.6, 10, 0, 1.1, 0, olive);
        var r2 = new THREE.Group(); r2.position.set(0, 2.4, -2); r2.rotation.x = -1.2;
        for (var k2 = 0; k2 < 4; k2++) cyl(r2, 0.6, 0.6, 8, (k2 % 2 - 0.5) * 1.3, Math.floor(k2 / 2) * 1.3, 0, 0xc8c8bc, 8, Math.PI / 2);
        g.add(r2);
        break;
      case 'samradar': case 'radar':
        box(g, 3.2, 1.6, 7, 0, 1, 0, olive);
        var mast = cyl(g, 0.3, 0.3, 6, 0, 4.5, -1, 0x777777, 6);
        var dish = new THREE.Mesh(new THREE.BoxGeometry(7, 3.2, 0.4), M(0xbcc0b6)); dish.position.set(0, 7.5, -1); dish.castShadow = true; g.add(dish);
        g.userData.spin = dish;
        if (type === 'radar') { g.scale.set(2, 2, 2); }
        break;
      case 'aaa':
        box(g, 3, 1.1, 5.6, 0, 0.9, 0, olive); box(g, 2.2, 1.3, 2.2, 0, 2, 0, dark);
        cyl(g, 0.1, 0.1, 3.6, -0.4, 2.4, 1.6, 0x222222, 5, Math.PI / 2 - 0.6); cyl(g, 0.1, 0.1, 3.6, 0.4, 2.4, 1.6, 0x222222, 5, Math.PI / 2 - 0.6);
        break;
      case 'hangar':
        var hg = new THREE.Mesh(new THREE.CylinderGeometry(25, 25, 50, 8, 1, false, 0, Math.PI), M(sideCol(side, 0x7d8b6a, 0x9c8e6c)));
        hg.rotation.z = Math.PI / 2; hg.rotation.y = Math.PI / 2; hg.castShadow = true; g.add(hg);
        break;
      case 'depot':
        box(g, 40, 12, 24, 0, 6, 0, sideCol(side, 0x8f8a76, 0xa99a7c)); box(g, 42, 2, 26, 0, 13, 0, 0x6d5f4c);
        box(g, 5, 4, 5, 26, 2, 8, 0x6f6a4c); box(g, 5, 4, 5, 26, 2, 0, 0x6f6a4c); box(g, 5, 4, 5, 26, 2, -8, 0x6f6a4c);
        break;
      case 'fuel':
        for (var f = 0; f < 3; f++) cyl(g, 7, 7, 9, (f - 1) * 17, 4.5, 0, 0xd8d6cc, 10);
        break;
      case 'cmd':
        box(g, 30, 9, 22, 0, 4.5, 0, sideCol(side, 0x7a7f6a, 0xa49576)); box(g, 10, 6, 8, 6, 12, 3, 0x6f6f60);
        cyl(g, 0.3, 0.3, 18, -10, 18, -6, 0x555555, 5); cyl(g, 0.3, 0.3, 14, -6, 16, -8, 0x555555, 5);
        break;
      case 'bunker':
        var bk = new THREE.Mesh(new THREE.CylinderGeometry(14, 22, 9, 6), M(0x8b8670)); bk.position.y = 4; bk.castShadow = true; g.add(bk);
        box(g, 6, 4, 4, 0, 2, 18, 0x3a3a34);
        break;
      case 'factory':
        box(g, 60, 16, 40, 0, 8, 0, sideCol(side, 0x9b9282, 0xb19e86));
        for (var s = 0; s < 4; s++) { var roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 6, 10, 3), M(0x7a6e62)); roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.position.set(-22 + s * 15, 18, 0); roof.scale.set(1, 4, 1); g.add(roof); }
        cyl(g, 2.5, 3, 34, 24, 17, -14, 0x8c5a4a, 8); cyl(g, 2.5, 3, 30, 18, 15, -14, 0x8c5a4a, 8);
        break;
      case 'warehouse':
        box(g, 50, 14, 26, 0, 7, 0, 0x9a8e7d); box(g, 52, 1.5, 28, 0, 14.5, 0, 0x7d6f5f);
        for (var cc = 0; cc < 6; cc++) box(g, 12, 2.6, 2.6, -20 + cc * 8, 1.3, 20, [0xb84a3a, 0x3a6ab8, 0xd8a83a][cc % 3]);
        break;
      case 'crane':
        cyl(g, 1, 1, 28, 0, 14, 0, 0xd8a83a, 4); box(g, 2, 2, 34, 0, 29, 8, 0xd8a83a);
        break;
      case 'bridge':
        box(g, 14, 2, 160, 0, 22, 0, 0x8b8b86); for (var p2 = -2; p2 <= 2; p2++) box(g, 4, 24, 4, 0, 11, p2 * 35, 0x77766f);
        break;
      case 'parked':
        var sp = SF.AC.mig29smt || SF.AIRCRAFT[0];
        var pl = SF.buildAircraft(side === 'blue' ? SF.AC.f16c : sp, { noGear: false });
        pl.position.y = pl.userData.gearH; g.add(pl);
        break;
      case 'dropzone':
        var ring = new THREE.Mesh(new THREE.RingGeometry(160, 190, 24), new THREE.MeshBasicMaterial({ color: 0xffcc33, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 2; g.add(ring);
        var smk = cyl(g, 2, 2, 6, 0, 3, 0, 0xff7a1a, 6);
        break;
      // ---------- корабли ----------
      case 'carrier': buildCarrier(g, side); break;
      case 'cruiser': ship(g, 186, 20, side, [[30, 18, 30, 30], [-30, 14, 24, 22]], 3); break;
      case 'destroyer': ship(g, 155, 18, side, [[10, 14, 22, 26], [-28, 10, 18, 16]], 2); break;
      case 'frigate': ship(g, 120, 15, side, [[6, 11, 18, 20]], 1); break;
      case 'landing': ship(g, 200, 32, side, [[-50, 20, 26, 30]], 0, 1); break;
      case 'transport':
        ship(g, 160, 24, side, [[-55, 16, 22, 20]], 0);
        for (var t2 = 0; t2 < 8; t2++) box(g, 11, 6, 6, (t2 % 2 - 0.5) * 12, 11, 40 - Math.floor(t2 / 2) * 14, [0xb84a3a, 0x3a6ab8, 0xd8a83a, 0x4a9a4a][t2 % 4]);
        break;
      case 'sub':
        var hull = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 100, 10), M(0x25292d)); hull.rotation.x = Math.PI / 2; hull.position.y = 0.5; hull.scale.y = 1; g.add(hull);
        box(g, 4, 9, 14, 0, 6, 18, 0x25292d);
        break;
      case 'boat':
        box(g, 4, 2, 14, 0, 1.2, 0, 0xd8d8d0); box(g, 3, 2, 4, 0, 3, -1, 0xa0a0a0);
        break;
    }
    g.traverse(function (o) { if (o.isMesh) { o.castShadow = true; } });
    return g;
  };

  function ship(g, L, W, side, sup, guns, well) {
    var hullC = side === 'blue' ? 0x7c868f : 0x8a8f8a;
    var shape = new THREE.Shape();
    shape.moveTo(0, L / 2); shape.lineTo(W / 2, L * 0.25); shape.lineTo(W / 2, -L / 2); shape.lineTo(-W / 2, -L / 2); shape.lineTo(-W / 2, L * 0.25); shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, { depth: 10, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI); // глубина вверх по Y, нос в +Z
    var hull = new THREE.Mesh(geo, M(hullC)); hull.position.y = -3; hull.castShadow = true; g.add(hull);
    var deck = M(0x6b7278);
    sup.forEach(function (s) { box(g, s[2] * 0.8, s[1], s[3], 0, 7 + s[1] / 2, s[0], hullC + 0x080808); box(g, 2, s[1] * 0.9, 2, 0, 7 + s[1] * 1.3, s[0], 0x555a5f); });
    for (var i = 0; i < guns; i++) { box(g, 5, 3, 6, 0, 8.5, L * 0.34 - i * 12, 0x6f777e); cyl(g, 0.4, 0.4, 8, 0, 9, L * 0.34 - i * 12 + 5, 0x444444, 5, Math.PI / 2); }
    if (well) box(g, W * 0.8, 1, L * 0.5, 0, 7.6, L * 0.05, 0x5c636a);
  }

  function buildCarrier(g, side) {
    var L = 330, W = 76;
    var hullC = 0x6f787f;
    // корпус
    var hs = new THREE.Shape();
    hs.moveTo(0, 165); hs.lineTo(20, 110); hs.lineTo(20, -165); hs.lineTo(-20, -165); hs.lineTo(-20, 110); hs.closePath();
    var hg = new THREE.ExtrudeGeometry(hs, { depth: 18, bevelEnabled: false }); hg.rotateX(-Math.PI / 2); hg.rotateY(Math.PI);
    var hull = new THREE.Mesh(hg, M(hullC)); hull.position.y = -4; hull.castShadow = true; g.add(hull);
    // полётная палуба (угловая)
    var deckMat = new THREE.MeshLambertMaterial({ color: 0x55595e });
    var ds = new THREE.Shape();
    ds.moveTo(14, 160); ds.lineTo(-26, 160); ds.lineTo(-38, 40); ds.lineTo(-38, -60); ds.lineTo(-30, -165); ds.lineTo(38, -165); ds.lineTo(40, -40); ds.lineTo(22, 60); ds.closePath();
    var dg = new THREE.ExtrudeGeometry(ds, { depth: 3, bevelEnabled: false }); dg.rotateX(-Math.PI / 2); dg.rotateY(Math.PI);
    var deck = new THREE.Mesh(dg, deckMat); deck.position.y = 14; deck.receiveShadow = true; deck.castShadow = true; g.add(deck);
    var wM = new THREE.MeshBasicMaterial({ color: 0xe8e8e8 }), yM = new THREE.MeshBasicMaterial({ color: 0xe0c040 });
    // разметка: угловая посадочная полоса
    var ang = -0.16;
    var land = new THREE.Group(); land.position.set(-8, 17.15, -60); land.rotation.y = ang; g.add(land);
    var strip = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 210), wM); strip.position.x = -11; land.add(strip);
    var strip2 = strip.clone(); strip2.position.x = 11; land.add(strip2);
    for (var i = 0; i < 10; i++) { var c = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 9), wM); c.position.set(0, 0, -95 + i * 20); land.add(c); }
    // тормозные тросы
    for (var w = 0; w < 4; w++) { var wire = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 0.3), new THREE.MeshBasicMaterial({ color: 0x222222 })); wire.position.set(0, 0.1, -70 + w * 12); land.add(wire); }
    // катапульты
    [[-4, 1], [14, 1]].forEach(function (cp) { var ct = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 90), yM); ct.position.set(cp[0], 17.15, 110); g.add(ct); });
    // остров
    box(g, 12, 18, 36, 30, 26, 10, 0x7a838a); box(g, 10, 8, 20, 30, 39, 12, 0x6c757c);
    cyl(g, 0.6, 0.6, 16, 30, 51, 12, 0x444444, 5);
    var rd = box(g, 8, 3, 0.5, 30, 56, 12, 0xcccccc); g.userData.spin = rd;
    box(g, 2, 2, 4, 30, 44, 22, 0x2a3a4a);
    // палубные самолёты (простые силуэты)
    var parkM = M(0x9aa3ab);
    for (var p = 0; p < 6; p++) {
      var pl = new THREE.Group(); pl.position.set(28, 17.2, -60 - p * 16); pl.rotation.y = -Math.PI / 2;
      var b = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 14), parkM); b.position.y = 1.2; pl.add(b);
      var wg = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 4), parkM); wg.position.set(0, 1.2, -1); pl.add(wg);
      var tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.5, 3), parkM); tl.position.set(0, 2.6, -5.5); pl.add(tl);
      g.add(pl);
    }
    // огни посадки
    var lm = new THREE.MeshBasicMaterial({ color: 0x44ff88 });
    for (var l = 0; l < 8; l++) { var lt = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.6), lm); lt.position.set(-8 + Math.sin(ang) * (-160 + l * 12) - 13, 17.3, -60 + Math.cos(ang) * (-100 + l * 3)); g.add(lt); }
    g.userData.deck = { y: 17.1, x0: -40, x1: 38, z0: -165, z1: 160, landAng: ang, landX: -8, landZ: -60 };
  }

  // посадочная зона авианосца в локальных координатах
  SF.carrierDeck = { y: 17.1, catapult: [{ x: -4, z: 70 }, { x: 14, z: 70 }], wireZ: [-130, -88], landX: -8, landHdg: -0.16 };

  // застройка (неразрушаемые дома) — объединённая геометрия
  // лента по рельефу: дороги и реки. pts — ломаная [{x,z}], разрывается над водой
  SF.buildRibbon = function (world, pts, width, color, yOff, o) {
    o = o || {};
    var dense = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / (o.step || 35)));
      for (var k = 0; k < n; k++) dense.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n });
    }
    dense.push(pts[pts.length - 1]);
    var pos = [], idx = [], strip = 0, prevOk = false, hw = width / 2;
    for (var j = 0; j < dense.length; j++) {
      var p = dense[j], q = dense[Math.min(dense.length - 1, j + 1)], r = dense[Math.max(0, j - 1)];
      var dx = q.x - r.x, dz = q.z - r.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * hw, nz = dx / l * hw;
      if (o.wiggle) { var w = Math.sin(j * 0.21 + (o.seed || 0)) * o.wiggle; p = { x: p.x - dz / l * w, z: p.z + dx / l * w }; }
      var hL = world.ground(p.x + nx, p.z + nz), hR = world.ground(p.x - nx, p.z - nz), ok = Math.min(hL, hR) > (o.allowWater ? -999 : 1.5);
      var vi = pos.length / 3;
      pos.push(p.x + nx, hL + yOff, p.z + nz, p.x - nx, hR + yOff, p.z - nz);
      if (ok && prevOk) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
      prevOk = ok;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    var mat = new THREE.MeshLambertMaterial({ color: color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
    var mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
    return mesh;
  };
  // дорожная сеть карты: базы и районы соединены дорогами (минимальное остовное дерево)
  SF.buildRoadNet = function (world, scene) {
    var nodes = [];
    world.map.bases.forEach(function (b) { nodes.push({ x: b.x, z: b.z }); });
    Object.keys(world.map.sites).forEach(function (k) { var s = world.map.sites[k]; if (world.ground(s.x, s.z) > 3) nodes.push({ x: s.x, z: s.z }); });
    var inT = [0], col = world.map.pal === 'desert' || world.mapId === 'desert' ? 0x7c6a55 : 0x5d5a55;
    while (inT.length < nodes.length) {
      var best = null, bd = 1e18;
      for (var i = 0; i < inT.length; i++) for (var j = 0; j < nodes.length; j++) {
        if (inT.indexOf(j) >= 0) continue;
        var d = Math.hypot(nodes[inT[i]].x - nodes[j].x, nodes[inT[i]].z - nodes[j].z); if (d < bd) { bd = d; best = [inT[i], j]; }
      }
      inT.push(best[1]);
      var A = nodes[best[0]], B = nodes[best[1]], mx = (A.x + B.x) / 2 + (B.z - A.z) * 0.12, mz = (A.z + B.z) / 2 - (B.x - A.x) * 0.12;
      scene.add(SF.buildRibbon(world, [A, { x: mx, z: mz }, B], 10, col, 0.5, { step: 60 }));
    }
  };
  // река под мостом: поперёк дороги
  SF.buildRiver = function (world, scene, c, hdg) {
    var ax = Math.cos(hdg), az = -Math.sin(hdg), pts = [];
    for (var i = -6; i <= 6; i++) pts.push({ x: c.x + ax * i * 450, z: c.z + az * i * 450 });
    scene.add(SF.buildRibbon(world, pts, 70, 0x3f7393, 0.8, { wiggle: 60, seed: c.x, allowWater: true, step: 40 }));
  };
  SF.buildTown = function (world, cx, cz, radius, count, seed, style) {
    var r = SF.rng(seed || 1);
    var pos = [], col = [];
    var tmpG = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    var base = tmpG.attributes.position.array;
    var cols = style === 'desert' ? [0xd8c8a0, 0xc9b48a, 0xe6dcc0] : style === 'arctic' ? [0x9a4a3a, 0x3a5a8a, 0xd8d0b8] : [0xe8e2d4, 0xd8a07a, 0xc8c0b0, 0xb05a3a];
    var c = new THREE.Color();
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3();
    for (var i = 0; i < count; i++) {
      var a = r() * Math.PI * 2, d = Math.sqrt(r()) * radius;
      var x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      var h = world.height(x, z); if (h < 3) continue;
      var w = 12 + r() * 22, l = 12 + r() * 26, hh = 6 + r() * (d < radius * 0.3 ? 40 : 12);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.round(r() * 4) * Math.PI / 2 + 0.3);
      m4.compose(v.set(x, h + hh / 2 - 1, z), q, new THREE.Vector3(w, hh, l));
      c.set(cols[Math.floor(r() * cols.length)]);
      for (var k = 0; k < base.length; k += 3) {
        v.set(base[k], base[k + 1], base[k + 2]).applyMatrix4(m4);
        pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b);
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    var mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    mesh.castShadow = false; mesh.receiveShadow = true;
    return mesh;
  };
})();
