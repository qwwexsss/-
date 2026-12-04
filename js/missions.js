// SKYFRONT — система миссий: набор инструментов для сценариев, проверка целей, итоговая оценка.
var SF = window.SF || (window.SF = {});

(function () {
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  // ================= ИНСТРУМЕНТЫ СЦЕНАРИЕВ =================
  var K = SF.MissionKit = {
    P: function (g, name, dx, dz) { var s = g.world.map.sites[name] || { x: 0, z: 0 }; return { x: s.x + (dx || 0), z: s.z + (dz || 0) }; },
    B: function (g, side, dx, dz) { var b = g.base(side) || { x: 0, z: 0 }; return { x: b.x + (dx || 0), z: b.z + (dz || 0) }; },
    mid: function (a, b, t) { t = t == null ? 0.5 : t; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; },
    off: function (p, dx, dz) { return { x: p.x + dx, z: p.z + dz }; },
    toward: function (a, b, d) { var dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: a.x + dx / l * d, z: a.z + dz / l * d }; },
    hdg: function (a, b) { return Math.atan2(b.x - a.x, b.z - a.z); },
    // ближайшая точка открытой воды (глубина)
    water: function (g, p, depth) {
      depth = depth || -25;
      if (g.world.height(p.x, p.z) < depth) return { x: p.x, z: p.z };
      for (var r = 800; r < 40000; r += 800) for (var a = 0; a < 16; a++) {
        var x = p.x + Math.cos(a / 16 * Math.PI * 2) * r, z = p.z + Math.sin(a / 16 * Math.PI * 2) * r;
        if (g.world.height(x, z) < depth && g.world.height(x + 400, z) < depth && g.world.height(x, z + 400) < depth) return { x: x, z: z };
      }
      return { x: p.x, z: p.z };
    },
    land: function (g, p) {
      if (g.world.height(p.x, p.z) > 8) return { x: p.x, z: p.z };
      for (var r = 400; r < 30000; r += 400) for (var a = 0; a < 12; a++) {
        var x = p.x + Math.cos(a / 12 * Math.PI * 2) * r, z = p.z + Math.sin(a / 12 * Math.PI * 2) * r;
        if (g.world.height(x, z) > 8) return { x: x, z: z };
      }
      return p;
    },
    later: function (g, t, fn) { SF.setTimeoutGame(g, function () { if (!g.over) fn(); }, t); },
    flag: function (g, k, v) { g.flags = g.flags || {}; if (v === undefined) return g.flags[k]; g.flags[k] = v; },
    // самолёты: группа n машин; ведущий получает ai, остальные — строй
    air: function (g, id, side, o) {
      o = o || {};
      var n = o.n || 1, list = [], at = o.at || { x: 0, z: 0 }, alt = o.alt || 4000;
      // реализм: противник, появившийся по ходу боя, не возникает рядом — он подходит издалека
      if (side === 'red' && g.time > 2 && g.player && !o.near && !(SF.AC[id] && SF.AC[id].cls === 'special')) {
        var pp = g.player.pos, ddx = at.x - pp.x, ddz = at.z - pp.z, dd = Math.hypot(ddx, ddz) || 1, minD = o.minD || 9000;
        var rot = (Math.random() - 0.5) * 0.5, ca = Math.cos(rot), sa = Math.sin(rot), rx = ddx * ca - ddz * sa, rz = ddx * sa + ddz * ca;
        var nd = Math.max(Math.min(dd, 13000), minD + Math.random() * 3000);
        at = { x: pp.x + rx / dd * nd, z: pp.z + rz / dd * nd };
        if (o.ai && !o.hdg && !o.toward) o.toward = { x: pp.x, z: pp.z };
        if (o.ai && o.ai.mode === 'cap') o.ai = Object.assign({}, o.ai, { mode: 'intercept' });
      }
      var hdg = o.hdg != null ? o.hdg : (o.toward ? K.hdg(at, o.toward) : 0);
      var sp = o.spacing || (SF.AC[id] && (SF.AC[id].cls === 'strategic' || SF.AC[id].cls === 'medium') ? 160 : 90);
      var lead = null;
      for (var i = 0; i < n; i++) {
        var side2 = i % 2 ? 1 : -1, row = Math.ceil(i / 2);
        var lx = side2 * row * sp, lz = -row * sp * 0.8;
        var x = at.x + Math.cos(hdg) * lx + Math.sin(hdg) * lz, z = at.z - Math.sin(hdg) * lx + Math.cos(hdg) * lz;
        var ai;
        if (i === 0 || o.each) ai = Object.assign({}, o.ai || { mode: 'cap' });
        else ai = { mode: 'formation', leader: lead, offset: V3(lx, (i % 3) * 15, lz), engageNear: o.engageNear !== false && !(o.ai && o.ai.mode === 'route') };
        if (o.each && o.ai && o.ai.route && i > 0) {
          ai.route = o.ai.route.map(function (p) { return { x: p.x + Math.cos(hdg) * lx, y: p.y, z: p.z - Math.sin(hdg) * lx, cb: p.cb }; });
        }
        var ac = g.spawnAir(id, side, {
          pos: V3(x, alt + (i % 3) * 20, z), hdg: hdg, ai: ai, group: o.group, label: o.label, role: o.role, loadout: o.loadout,
          skill: o.skill, hpMul: o.hpMul, objective: o.objective, opfor: side === 'red' && !o.keepInsignia, home: o.home, speed: o.speed
        });
        if (o.afterRoute) ac.ai.afterRoute = o.afterRoute;
        if (i === 0) lead = ac;
        list.push(ac);
      }
      return list;
    },
    wing: function (g, id, n, o) {
      o = o || {};
      var p = g.player, out = [];
      var offs = [V3(-45, 0, -40), V3(45, 0, -40), V3(-90, 0, -80), V3(90, 0, -80), V3(-135, 0, -120)];
      for (var i = 0; i < n; i++) {
        var ac = g.spawnAir(id || p.spec.id, 'blue', { pos: p.pos.clone(), hdg: 0, group: 'wing', label: 'Ведомый-' + (i + 2), role: o.role, ai: { mode: 'formation', leader: p, offset: offs[i % offs.length].clone().multiplyScalar(Math.max(1, p.radius / 8)), engageNear: o.engage !== false }, skill: 1 });
        out.push(ac);
      }
      return out;
    },
    unit: function (g, type, side, p, o) {
      o = Object.assign({}, o || {}); o.x = p.x; o.z = p.z;
      if (type === 'bridge') SF.buildRiver(g.world, g.scene, p, o.hdg || 0);
      return g.spawnUnit(type, side, o);
    },
    scatter: function (g, type, side, c, r, n, o) {
      var out = [];
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2 + (o && o.rot || 0) + Math.random() * 0.3, d = r * (0.5 + Math.random() * 0.5);
        out.push(K.unit(g, type, side, { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }, Object.assign({ hdg: Math.random() * 6.28 }, o || {})));
      }
      return out;
    },
    // ПВО: РЛС + пусковые + зенитки
    sams: function (g, side, c, o) {
      o = o || {};
      var grp = o.group || 'ad';
      K.unit(g, 'samradar', side, c, { group: grp, label: o.radarLabel });
      K.scatter(g, o.long ? 'samlr' : 'sam', side, c, 380, o.n || 2, { group: grp });
      K.scatter(g, 'aaa', side, c, 520, o.aaa != null ? o.aaa : 2, { group: grp, rot: 0.7 });
    },
    // авиабаза противника
    airbase: function (g, side, c, o) {
      o = o || {};
      var grp = o.group || 'abase', hdg = o.hdg || 0.4, ca = Math.cos(hdg), sa = Math.sin(hdg);
      function L(lx, lz) { return { x: c.x + ca * lx + sa * lz, z: c.z - sa * lx + ca * lz }; }
      for (var i = 0; i < 3; i++) K.unit(g, 'hangar', side, L(-260, -200 + i * 200), { group: grp, hdg: hdg + Math.PI / 2 });
      for (var j = 0; j < (o.parked || 4); j++) K.unit(g, 'parked', side, L(-120, -260 + j * 140), { group: grp, hdg: hdg + Math.PI / 2 });
      K.unit(g, 'fuel', side, L(240, -180), { group: grp });
      K.unit(g, 'cmd', side, L(240, 140), { group: grp, label: 'Диспетчерский пункт' });
      if (o.radar !== false) K.unit(g, 'radar', side, L(320, 0), { group: o.adGroup || 'ad' });
      if (o.ad !== false) { K.scatter(g, 'aaa', side, c, 700, 3, { group: o.adGroup || 'ad' }); K.unit(g, 'sam', side, L(0, 750), { group: o.adGroup || 'ad' }); }
      if (o.town) g.scene.add(SF.buildTown(g.world, c.x + 1800, c.z + 1200, 900, 40, 11, g.world.map.pal));
    },
    factory: function (g, side, c, o) {
      o = o || {};
      var grp = o.group || 'factory';
      K.unit(g, 'factory', side, c, { group: grp, hdg: 0.3 });
      K.unit(g, 'factory', side, K.off(c, 160, 40), { group: grp, hdg: 0.3, label: 'Сборочный цех' });
      K.unit(g, 'warehouse', side, K.off(c, -60, 170), { group: grp, label: 'Склад продукции' });
      K.unit(g, 'fuel', side, K.off(c, -170, -90), { group: grp });
      K.unit(g, 'depot', side, K.off(c, 120, -160), { group: grp });
      if (o.ad !== false) K.scatter(g, 'aaa', side, c, 600, 3, { group: 'ad' });
    },
    depots: function (g, side, c, n, o) {
      o = o || {};
      for (var i = 0; i < n; i++) K.unit(g, i % 3 === 2 ? 'fuel' : 'depot', side, K.off(c, (i % 3) * 110 - 110, Math.floor(i / 3) * 120 - 60), { group: o.group || 'depot' });
    },
    port: function (g, side, c, o) {
      o = o || {};
      var grp = o.group || 'port';
      var w = K.water(g, c, -20);
      K.unit(g, 'crane', side, K.toward(c, w, 260), { group: grp });
      K.unit(g, 'crane', side, K.off(K.toward(c, w, 260), 120, 60), { group: grp });
      K.unit(g, 'warehouse', side, K.toward(c, w, 50), { group: grp });
      K.unit(g, 'warehouse', side, K.off(K.toward(c, w, 50), -120, 90), { group: grp });
      K.unit(g, 'fuel', side, K.off(c, -160, -120), { group: grp });
      var ships = o.ships || ['transport', 'transport', 'landing'];
      var ww = K.water(g, K.toward(c, w, 900), -20);
      ships.forEach(function (t, i) { K.unit(g, t, side, K.off(ww, i * 220 - 220, i * 80), { group: o.shipGroup || grp, hdg: Math.random() * 6 }); });
      if (o.ad !== false) { K.scatter(g, 'aaa', side, c, 600, 3, { group: 'ad' }); K.unit(g, 'sam', side, K.off(c, 500, -400), { group: 'ad' }); }
    },
    // корабельная группа; движется по курсу
    fleet: function (g, side, c, types, o) {
      o = o || {};
      var w = K.water(g, c, -30), hdg = o.hdg != null ? o.hdg : 0, out = [];
      var to = o.to ? K.water(g, o.to, -30) : null;
      if (to) hdg = K.hdg(w, to);
      var offs = [[0, 0], [-700, -500], [700, -500], [0, 900], [-900, 600], [900, 600], [0, -1200], [-1400, 0], [1400, 0]];
      types.forEach(function (t, i) {
        var of = offs[i % offs.length], ca = Math.cos(hdg), sa = Math.sin(hdg);
        var p = { x: w.x + ca * of[0] + sa * of[1], z: w.z - sa * of[0] + ca * of[1] };
        var route = to ? [{ x: to.x + (p.x - w.x), z: to.z + (p.z - w.z) }] : null;
        var u = K.unit(g, t, side, p, { group: o.group || 'fleet', hdg: hdg, speed: o.speed != null ? o.speed : (t === 'sub' ? 6 : 9), route: route, label: o.labels && o.labels[i], objective: o.objective });
        if (t === 'carrier') u.label = o.carrierName || u.label;
        out.push(u);
      });
      return out;
    },
    // наземный бой: союзники против противника
    battle: function (g, c, o) {
      o = o || {};
      var dir = o.dir || 0, ca = Math.cos(dir), sa = Math.sin(dir);
      function L(lx, lz) { return { x: c.x + ca * lx + sa * lz, z: c.z - sa * lx + ca * lz }; }
      var bt = o.blue || ['infantry', 'infantry', 'apc', 'tank', 'infantry', 'apc'];
      var rt = o.red || ['tank', 'tank', 'apc', 'artillery', 'aaa', 'infantry', 'tank', 'artillery'];
      bt.forEach(function (t, i) { K.unit(g, t, 'blue', L((i - bt.length / 2) * 90, -350 - (i % 2) * 60), { group: o.blueGroup || 'friends', hdg: dir, fight: o.blueFight || 0.6, hpMul: o.blueHp || 4, label: t === 'infantry' ? 'Союзная пехота' : undefined }); });
      rt.forEach(function (t, i) { K.unit(g, t, 'red', L((i - rt.length / 2) * 110, 420 + (i % 3) * 120), { group: o.redGroup || 'enemy', hdg: dir + Math.PI, fight: o.redFight || 0.8, hpMul: 1.5, advance: o.redAdvance !== false }); });
      if (o.road !== false) g.scene.add(SF.buildRibbon(g.world, [L(150, -2600), L(0, 0), L(-150, 2600)], 9, 0x5d5a55, 0.55));
      if (o.smoke !== false) g.fx.trail(V3(c.x, g.world.ground(c.x, c.z) + 5, c.z), 30, SF.COL.gray, 20);
    },
    convoy: function (g, side, from, to, types, o) {
      o = o || {};
      var h = K.hdg(from, to), out = [];
      if (!o.noRoad && g.world.ground(from.x, from.z) > 2) g.scene.add(SF.buildRibbon(g.world, [K.toward(from, to, -1500), from, to].concat(o.next || []), 9, 0x5d5a55, 0.55));
      types.forEach(function (t, i) {
        var p = { x: from.x - Math.sin(h) * i * 45, z: from.z - Math.cos(h) * i * 45 };
        out.push(K.unit(g, t, side, p, { group: o.group || 'convoy', hdg: h, speed: o.speed || 9, route: [to].concat(o.next || []), objective: o.objective, label: o.label, onArrive: o.onArrive, fight: o.fight, hpMul: o.hpMul, advance: side === 'red' && !!o.fight }));
      });
      return out;
    },
    town: function (g, c, r, n, seed) { g.scene.add(SF.buildTown(g.world, c.x, c.z, r, n, seed || 3, g.world.map.pal)); },
    // налёт: n бомбардировщиков по параллельным маршрутам
    raid: function (g, id, side, from, target, n, o) {
      o = o || {};
      var alt = o.alt || 6000, route = [];
      // короче ожидание: налёт противника начинается не дальше ~22 км от цели
      if (side === 'red' && !o.via && Math.hypot(from.x - target.x, from.z - target.z) > 14000) from = K.toward(target, from, 14000);
      (o.via || []).forEach(function (p) { route.push({ x: p.x, y: alt, z: p.z }); });
      route.push({ x: target.x, y: alt, z: target.z, cb: o.onTarget });
      if (o.back) route.push({ x: o.back.x, y: alt, z: o.back.z });
      var list = K.air(g, id, side, { at: from, alt: alt, n: n, each: true, toward: route[0], group: o.group || (side === 'red' ? 'raid' : 'bombers'), label: o.label, role: o.role || 'bomber', loadout: o.loadout, ai: { mode: 'route', route: route, bombTargets: o.bombTargets, cruise: o.cruise || 0.78 }, spacing: o.spacing || 200, hpMul: o.hpMul, home: o.home, afterRoute: o.afterRoute });
      list.forEach(function (a) { if (o.onArrive) a.ai.onArrive = o.onArrive; });
      return list;
    },
    // «стая»: группа перехватчиков с тревогой на экране и в эфире
    swarm: function (g, id, n, at, o) {
      o = o || {};
      if (!o._j && !o.now) { o._j = 1; var p0 = g.player, rel0 = { x: at.x - p0.pos.x, z: at.z - p0.pos.z }; K.later(g, Math.random() * 18, function () { var r = (Math.random() - 0.5) * 1.0, c = Math.cos(r), s = Math.sin(r); K.swarm(g, id, n + (Math.random() < 0.25 ? 1 : 0), { x: g.player.pos.x + rel0.x * c - rel0.z * s, z: g.player.pos.z + rel0.x * s + rel0.z * c }, o); }); return []; }
      var p = g.player, dx = at.x - p.pos.x, dz = at.z - p.pos.z;
      var rel = Math.atan2(dx, dz) - p.heading(); while (rel < 0) rel += Math.PI * 2;
      var clock = Math.round(rel / (Math.PI * 2) * 12) % 12; clock = 12 - clock; if (clock === 0) clock = 12; if (clock === 13) clock = 1;
      var hw = clock === 1 ? 'ЧАС' : clock < 5 ? 'ЧАСА' : 'ЧАСОВ';
      var alt = o.alt || 3000, low = alt < p.pos.y - 600 ? ', НИЗКО' : alt > p.pos.y + 600 ? ', ВЫШЕ НАС' : '';
      SF.HUD.flash('СТАЯ! ' + n + ' БОРТ' + (n < 5 ? 'А' : 'ОВ') + ' · НА ' + clock + ' ' + hw + low, '#ff5a4a');
      SF.Audio.beep(1250, 0.12, 0.2); K.later(g, 0.2, function () { SF.Audio.beep(1250, 0.12, 0.2); }); K.later(g, 0.4, function () { SF.Audio.beep(1250, 0.2, 0.2); });
      g.radioText(o.who || 'awacs', o.text || ('Бандиты, ' + n + ' бортов, на ' + clock + ' ' + hw.toLowerCase() + low.toLowerCase() + '! Идут на бомбардировщики!'));
      return K.air(g, id, 'red', { at: at, alt: alt, n: n, ai: o.ai || { mode: 'intercept', targetGroup: o.target || 'bombers' }, group: o.group || 'swarm', skill: o.skill, spacing: 140, engageNear: true });
    },
    cruiseSalvo: function (g, side, from, targetGroup, n, o) {
      o = o || {};
      var out = [];
      for (var i = 0; i < n; i++) {
        (function (i) {
          K.later(g, (o.delay || 0) + i * (o.gap || 1.5), function () {
            var tg = g.groupAlive(targetGroup)[0];
            var to = tg ? tg.pos : from;
            var at = K.off(from, (Math.random() - 0.5) * 2000, (Math.random() - 0.5) * 2000);
            var c = g.spawnAir('cruiseT', side, { pos: V3(at.x, o.alt || 60, at.z), hdg: K.hdg(at, to), group: o.group || 'cruise', label: o.label || 'Противокорабельная ракета', speed: SF.toU(850), ai: { mode: 'cruise', targetGroup: targetGroup, alt: o.alt || 40 }, dmg: o.dmg || 260, opfor: true });
            out.push(c);
          });
        })(i);
      }
      return out;
    },
    obj: function (g, o) {
      o.id = o.id || ('o' + g.objectives.length);
      o.state = o.hidden ? 'hidden' : 'active';
      o.primary = !o.secondary;
      if (o.group) o.total = (g.groups[o.group] || []).length;
      g.objectives.push(o);
      return o;
    },
    reveal: function (g, id) { g.objectives.forEach(function (o) { if (o.id === id && o.state === 'hidden') { o.state = 'active'; SF.HUD.objective('Новая задача: ' + o.text); if (o.group) o.total = (g.groups[o.group] || []).length; } }); },
    landObj: function (g, secondary, text) { return K.obj(g, { type: 'land', text: text || 'Вернуться на базу и совершить посадку', secondary: secondary !== false, id: 'land' }); },
    tanker: function (g, side, c, o) {
      o = o || {};
      var t = g.spawnAir(o.type || 'kc135', side, { pos: V3(c.x, o.alt || 5500, c.z), hdg: 0, ai: { mode: 'tanker', anchor: V3(c.x, 0, c.z), orbitR: 6000, alt: o.alt || 5500 }, group: 'tanker', label: o.label || 'Заправщик', hpMul: 2 });
      return t;
    }
  };

  // ================= КАТАЛОГ МИССИЙ =================
  var M = [];
  function add(m) { M.push(m); }
  var US_F = ['f16c', 'f15c', 'f15e', 'f15ex', 'fa18e', 'fa18f', 'f22', 'f35a', 'f14d'];
  var US_STRIKE = ['f15e', 'f15ex', 'f16c', 'fa18e', 'fa18f', 'f35a', 'f111', 'f117', 'av8b'];
  var US_NAVY = ['fa18e', 'fa18f', 'f14d', 'ea18g', 'av8b'];
  var US_BOMB = ['b52h', 'b1b', 'b2', 'b21', 'b47', 'b36', 'xb70'];
  var RU_F = ['su27sm', 'mig29smt', 'su30sm2', 'su35s', 'su57', 'mig35', 'su33'];
  var RU_INT = ['mig31bm', 'mig31k', 'mig25bm', 'su27sm', 'su35s', 'su30sm2'];
  var RU_STRIKE = ['su24m', 'su34', 'su30sm2', 'su35s', 'su57', 'mig35', 'mig27', 'su25sm3'];
  var RU_BOMB = ['tu95ms', 'tu22m3', 'tu160m', 'pakda', 'm50'];
  var EU_F = ['m2000', 'gripen', 'typhoon', 'rafale', 'rafalem'];
  var EU_STRIKE = ['tornado', 'tornadoecr', 'rafale', 'typhoon', 'gripen', 'm2000'];
  var CN = ['j10c', 'j20', 'j16', 'j35a'];
  var RED_F = ['su27sm', 'mig29smt', 'su30sm2', 'j10c']; // противник в вымышленных операциях — машины без опознавательных знаков
  var BLUE_F = ['f16c', 'f15c', 'fa18e', 'm2000'];
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ---------------- США ----------------
  add({ id: 'us0', camp: 'us', order: 0, name: 'Первый вылет', type: 'strike', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Ознакомительный вылет: уничтожить радиолокационный пост и зенитные позиции на острове, затем вернуться на аэродром.',
    ac: ['f16c', 'fa18e', 'f15c', 'f15e', 'a10c'], rec: 'f16c', map: 'ocean', time: 'day', weather: 'clear', start: 'runway', reward: 1500,
    win: 'Все наземные цели уничтожены', fail: 'Потеря самолёта',
    intro: [['tower', 'Борт 1, полоса свободна. Цель — РЛС на острове к северо-востоку, отметка A на карте.'], ['cmd', 'Наведение: R — захват, Enter — пуск, пробел — пушка.']],
    build: function (g) {
      var a = K.land(g, K.toward(K.B(g, 'blue'), K.P(g, 'A'), 8000));
      K.unit(g, 'radar', 'red', a, { group: 'tgt' });
      K.scatter(g, 'aaa', 'red', a, 500, 2, { group: 'tgt' });
      K.scatter(g, 'truck', 'red', K.off(a, 600, 300), 200, 3, { group: 'trucks' });
      K.obj(g, { type: 'destroy', group: 'tgt', text: 'Уничтожить РЛС и зенитки (A)' });
      K.obj(g, { type: 'destroy', group: 'trucks', text: 'Уничтожить грузовики снабжения', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'escort1', camp: 'us', order: 1, name: 'Последний строй', type: 'escort', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Сопроводить группу B-52H до промышленного района и обратно. По пути противник будет поднимать перехватчики, чтобы сломать строй и сбить бомбардировщики.',
    ac: ['f16c', 'f15c', 'fa18e', 'f22', 'f35a', 'f15ex'], rec: 'f16c', map: 'desert', time: 'day', weather: 'cloudy', start: 'air', reward: 2600,
    win: 'Цель поражена, уцелело не меньше 2 бомбардировщиков', fail: 'Сбито 2 и более бомбардировщика',
    escortGroup: 'bombers',
    intro: [['bomber', 'Здесь «Тяжёлый-1», три борта в строю. Рассчитываем на вас, прикрытие.'], ['awacs', 'Ожидаем активность перехватчиков на маршруте. Держитесь рядом с бомбардировщиками.']],
    playerStart: null,
    build: function (g) {
      var home = K.B(g, 'blue'), tgt = K.P(g, 'A');
      K.factory(g, 'red', tgt, { group: 'tgt' });
      K.sams(g, 'red', K.off(tgt, 2500, 1500), { group: 'ad' });
      var start = K.toward(home, tgt, 6000);
      var bmb = K.raid(g, 'b52h', 'blue', start, tgt, 3, { bombTargets: 'tgt', back: home, alt: 7000, label: 'B-52H «Тяжёлый»' });
      var ps = K.toward(start, home, 700); g.mission.playerStart = { x: ps.x, z: ps.z, alt: 7400, hdg: K.hdg(start, tgt) };
      K.wing(g, 'f16c', 1);
      var mid = K.mid(start, tgt, 0.45);
      bmb[0].ai.route[0].cb = null;
      K.later(g, 50, function () { g.radio('awacs', 'contact'); K.air(g, 'mig29smt', 'red', { at: K.toward(mid, K.P(g, 'C'), -14000), alt: 6000, n: 2, ai: { mode: 'intercept', targetGroup: 'bombers' }, group: 'int1' }); });
      K.later(g, 120, function () { g.radioText('awacs', 'Вторая группа заходит с востока, низко!'); K.air(g, 'su27sm', 'red', { at: K.off(tgt, 16000, 6000), alt: 2500, n: 2, ai: { mode: 'intercept', targetGroup: 'bombers' }, group: 'int2' }); });
      K.later(g, 200, function () { K.air(g, pick(RED_F), 'red', { at: K.off(tgt, -12000, -9000), alt: 8000, n: 2, ai: { mode: 'intercept', targetGroup: 'bombers' }, group: 'int3' }); });
      K.obj(g, { type: 'protect', group: 'bombers', min: 2, text: 'Не допустить потери более одного B-52H' });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 3, text: 'Бомбардировщики должны поразить завод (не менее 3 объектов)' });
      K.obj(g, { type: 'custom', text: 'Бомбардировщики вернулись в район базы', check: function (g) { var b = g.groupAlive('bombers'); return b.length && b.every(function (x) { return x.despawned || x.pos.distanceTo(V3(home.x, x.pos.y, home.z)) < 8000; }) || g.groupAll('bombers').some(function (x) { return x.despawned; }); }, after: ['o1'] });
      K.obj(g, { type: 'kills', n: 4, text: 'Сбить 4 перехватчика', secondary: true });
    } });

  add({ id: 'rain1', camp: 'us', order: 1.5, bonus: 1, name: 'Стальной дождь', type: 'escort', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Низкий проход над островами: три B-1B идут на военный порт, вы — их единственное прикрытие. Противник бросит в бой несколько стай перехватчиков. Держитесь рядом с «Молотами», а у цели подавите ЗРК — бомбардировщики должны дойти до сброса. Окно «камера бомбы» покажет, как ложатся их бомбы.',
    ac: ['f16c', 'f15c', 'f15e', 'fa18e', 'f22', 'f35a', 'f15ex', 'f14d'], rec: 'f15e', map: 'ocean', time: 'day', weather: 'clear', start: 'air', reward: 3200,
    win: 'Порт разрушен, уцелело не меньше 2 B-1B', fail: 'Сбито 2 и более бомбардировщика',
    escortGroup: 'bombers', allyBombCam: 'bombers',
    intro: [['bomber', 'Здесь «Молот-1», три B-1B, высота полторы тысячи. Прикрытие, держитесь рядом, без вас нас разорвут.'], ['awacs', 'Говорит «Око». Вижу активность на аэродромах противника. Ждите стаи.']],
    playerStart: null,
    build: function (g) {
      var home = K.B(g, 'blue'), tgt = K.land(g, K.P(g, 'port'));
      K.port(g, 'red', tgt, { group: 'tgt', ad: false });
      K.sams(g, 'red', K.off(tgt, -1800, 1200), { group: 'ad', n: 2, aaa: 3 });
      K.scatter(g, 'aaa', 'red', tgt, 900, 3, { group: 'ad' });
      var start = K.toward(tgt, home, 26000), alt = 1500;
      var bmb = K.raid(g, 'b1b', 'blue', start, tgt, 3, { bombTargets: 'tgt', back: home, alt: alt, label: 'B-1B «Молот»', hpMul: 1.6, cruise: 0.62,
        onTarget: function () { if (!K.flag(g, 'drop')) { K.flag(g, 'drop', 1); g.radioText('bomber', 'Сброс! Сброс! Смотрите, как ложатся!'); } } });
      var ps = K.toward(start, home, 500); g.mission.playerStart = { x: ps.x + 250, z: ps.z, alt: alt + 250, hdg: K.hdg(start, tgt) };
      K.wing(g, 'f16c', 1);
      var near = function (d, side) { var b = g.groupAlive('bombers')[0] || g.player; var h = b.heading(); return { x: b.pos.x + Math.sin(h) * d + Math.cos(h) * side, z: b.pos.z + Math.cos(h) * d - Math.sin(h) * side }; };
      K.later(g, 28, function () { K.swarm(g, 'mig29smt', 4, near(11000, -6000), { alt: 1800, group: 'sw1' }); });
      K.later(g, 75, function () { K.swarm(g, 'su27sm', 3, near(9000, 8000), { alt: 600, group: 'sw2', text: 'Вторая стая! Низко над водой, справа! Они прячутся за островами!' }); });
      K.later(g, 120, function () { g.radioText('bomber', 'Подходим к цели, ЗРК в районе порта! Прикрытие, подавите их!'); SF.HUD.flash('ПОДАВИТЬ ЗРК У ПОРТА!', '#ffd23a'); });
      K.later(g, 150, function () { K.swarm(g, pick(['su35s', 'su30sm2']), 4, near(-9000, -5000), { alt: 2600, group: 'sw3', text: 'Стая с хвоста! Четыре борта, догоняют бомбардировщиков!' }); });
      K.later(g, 230, function () { if (g.groupAlive('bombers').length) K.swarm(g, 'mig31bm', 2, near(14000, 3000), { alt: 5000, group: 'sw4', text: 'Перехватчики дальнего радиуса, идут на отход! Последняя волна!' }); });
      K.obj(g, { type: 'protect', group: 'bombers', min: 2, text: 'Не допустить потери более одного B-1B' });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 3, text: 'Разрушить порт (не менее 3 объектов, можно помочь своими бомбами)' });
      K.obj(g, { type: 'destroy', group: 'ad', n: 4, text: 'Подавить ПВО у порта', secondary: true });
      K.obj(g, { type: 'kills', n: 8, text: 'Сбить 8 перехватчиков', secondary: true });
    } });

  // ---------- «Молот»: вы сами на бомбардировщике, истребители прикрывают вас ----------
  function hammer(o) {
    return { id: o.id, camp: o.camp, order: o.order, bonus: 1, name: o.name, type: 'strike', era: 'mod', label: 'fic', side: o.side,
      desc: o.desc, ac: o.ac, rec: o.rec, map: o.map, time: o.time || 'day', weather: o.weather || 'clear', start: 'air', reward: 3600,
      win: 'Поражены обе цели, бомбардировщик вернулся', fail: 'Бомбардировщик сбит',
      intro: [['lead', o.escName + ' на связи. Двое прикрывают вас, держите курс и не маневрируйте резко — мы отгоним стаи.'], ['awacs', 'Цель «А» — аэродром, затем «Б» — завод. Откройте отсек заранее (B), сброс сериями (N).']],
      playerStart: null,
      build: function (g) {
        var home = K.B(g, 'blue'), A = K.land(g, K.P(g, 'A')), B = K.land(g, K.P(g, 'B'));
        K.airbase(g, 'red', A, { group: 'tA', ad: false, radar: false, parked: 5 });
        K.factory(g, 'red', B, { group: 'tB', ad: false });
        K.sams(g, 'red', K.off(A, 1600, -1400), { group: 'ad', n: 1, aaa: 3 });
        K.scatter(g, 'aaa', 'red', B, 800, 4, { group: 'ad' });
        var st = K.toward(A, home, 30000), alt = o.alt || 3200;
        g.mission.playerStart = { x: st.x, z: st.z, alt: alt, hdg: K.hdg(st, A) };
        g.groups.pbomb = [g.player]; g.player.group = 'pbomb';
        var h = K.hdg(st, A);
        K.air(g, o.esc, 'blue', { at: K.off(st, Math.cos(h) * 160 - Math.sin(h) * 120, -Math.sin(h) * 160 - Math.cos(h) * 120), alt: alt + 200, n: 2, each: true, ai: { mode: 'escort', escort: g.player }, group: 'esc', label: o.escName, skill: 0.9, hpMul: 3.2 }).forEach(function (e, i) { if (e.ai) e.ai.offset = new THREE.Vector3(i ? 115 : -95, i ? 35 : 20, i ? -15 : 35); });
        var near = function (d, side) { var p = g.player, hh = p.heading(); return { x: p.pos.x + Math.sin(hh) * d + Math.cos(hh) * side, z: p.pos.z + Math.cos(hh) * d - Math.sin(hh) * side }; };
        K.later(g, 30, function () { K.swarm(g, o.red[0], 3, near(12000, 5000), { alt: alt + 800, target: 'pbomb', group: 'sw1', text: 'Стая на перехват бомбардировщика, три борта! ' + o.escName + ', работайте!' }); });
        K.later(g, 34, function () { g.radioText('lead', 'Вижу их! Атакуем, держите курс!'); });
        K.later(g, 95, function () { K.swarm(g, o.red[1], 3, near(-8000, -6000), { alt: alt - 1500, target: 'pbomb', group: 'sw2', text: 'Стая снизу с хвоста, три борта! Идут прямо на вас, ловушки наготове!' }); });
        K.later(g, 160, function () {
          var p = g.player, hh = p.heading();
          K.air(g, o.esc, 'blue', { at: near(-3500, 900), alt: alt + 400, n: 2, each: true, ai: { mode: 'escort', escort: p }, group: 'esc', label: o.escName + '-2', skill: 0.9, hpMul: 3.2 }).forEach(function (e, i) { if (e.ai) e.ai.offset = new THREE.Vector3(i ? -220 : 230, i ? 90 : 120, i ? 40 : -20); });
          g.radioText('lead', 'Вторая пара ' + o.escName + ' догоняет вас с хвоста, мы рядом!');
        });
        K.later(g, 175, function () { K.swarm(g, o.red[0], 2, near(10000, -9000), { alt: alt + 2000, target: 'pbomb', group: 'sw3' }); });
        K.later(g, 250, function () { K.swarm(g, o.red[1], 4, near(9000, 7000), { alt: alt, target: 'pbomb', group: 'sw4', text: 'Последняя стая, четыре борта! Держитесь, прикрытие рядом!' }); });
        K.obj(g, { type: 'destroy', group: 'tA', n: 5, text: 'Цель «А»: разбомбить аэродром (5 объектов)' });
        K.obj(g, { type: 'destroy', group: 'tB', n: 3, text: 'Цель «Б»: разбомбить завод (3 объекта)' });
        K.obj(g, { type: 'protect', group: 'esc', min: 1, text: 'Сохранить хотя бы одного истребителя прикрытия', secondary: true });
        K.landObj(g, true);
      } };
  }
  add(hammer({ id: 'hammer_us', camp: 'us', order: 2.5, name: 'Молот', side: 'США (вымышленная операция)', map: 'desert',
    desc: 'Теперь вы за штурвалом бомбардировщика. Два F-15C прикрывают вас, а противник бросает стаи именно на вас. Держите курс, открывайте отсек и кладите серии на аэродром и завод — камера бомбы покажет каждое попадание.',
    ac: ['b52h', 'b1b', 'b2', 'f15e', 'f111'], rec: 'b1b', esc: 'f15c', escName: '«Сокол»', red: ['mig29smt', 'su27sm'] }));
  add(hammer({ id: 'hammer_ru', camp: 'ru', order: 2.5, name: 'Гроза', side: 'Россия (вымышленная операция)', map: 'med', time: 'sunset',
    desc: 'Вы на Ту-22М3 или Ту-160. Пара Су-35С идёт рядом и отгоняет перехватчики, которые охотятся за вами. Разбомбите аэродром и завод и вернитесь домой.',
    ac: ['tu22m3', 'tu160m', 'su34', 'su24m'], rec: 'tu22m3', esc: 'su35s', escName: '«Стриж»', red: ['f16c', 'f15c'] }));

  // ---------- «Штурмовка»: малая высота, свои на земле просят помощи ----------
  function assault(o) {
    return { id: o.id, camp: o.camp, order: o.order, bonus: 1, name: o.name, type: 'cas', era: 'mod', label: 'fic', side: o.side,
      desc: o.desc, ac: o.ac, rec: o.rec, map: o.map, time: 'day', weather: 'clear', start: 'air', reward: 3000,
      win: 'Атаки противника отбиты, свои удержали позицию', fail: 'Позиция союзников потеряна',
      intro: [['ground', 'Небо, здесь «Рубеж»! Нас давят танками с севера, нужна поддержка, срочно!'], ['awacs', 'Работайте на малой высоте: пушка, НАР и бомбы. ПЗРК и зенитки у противника есть — ловушки (Z) не жалейте.']],
      playerStart: null,
      build: function (g) {
        var home = K.B(g, 'blue'), c = K.land(g, K.P(g, 'D')), dir = K.hdg(home, c);
        K.battle(g, c, { dir: dir, blueGroup: 'friends', redGroup: 'wave1', blueHp: 6, red: ['tank', 'tank', 'apc', 'tank', 'aaa', 'infantry', 'apc', 'artillery'] });
        K.scatter(g, 'aaa', 'red', K.off(c, Math.sin(dir) * 1800, Math.cos(dir) * 1800), 600, 3, { group: 'ad' });
        var st = K.toward(c, home, 9000);
        g.mission.playerStart = { x: st.x, z: st.z, alt: 900, hdg: dir };
        K.wing(g, o.wing, 1, { role: 'strike' });
        var far = function (d, side) { return { x: c.x + Math.sin(dir) * d + Math.cos(dir) * side, z: c.z + Math.cos(dir) * d - Math.sin(dir) * side }; };
        K.later(g, 70, function () {
          g.radioText('ground', 'Вторая колонна! Идут по дороге с северо-востока, остановите их до моста!');
          SF.HUD.flash('КОЛОННА ПРОТИВНИКА!', '#ffd23a');
          K.convoy(g, 'red', far(5000, 2500), c, ['tank', 'tank', 'apc', 'truck', 'tank', 'aaa', 'truck'], { group: 'wave2', speed: 7, fight: 0.8, fightRange: 1300 });
        });
        K.later(g, 150, function () { K.swarm(g, o.red, 2, far(14000, -4000), { alt: 1500, ai: { mode: 'cap' }, group: 'cap', text: 'Два истребителя противника идут на район! Отбейтесь или уходите к своим ЗРК!' }); });
        K.later(g, 210, function () {
          g.radioText('ground', 'Третья волна, бронетехника с запада! Последний рывок, небо!');
          K.convoy(g, 'red', far(2500, -5000), c, ['tank', 'apc', 'tank', 'tank', 'artillery'], { group: 'wave3', speed: 8, fight: 0.8, fightRange: 1300 });
        });
        var thanks = 0;
        g.mission.onDestroyed = function (g2, e, killer) { if (killer && killer.isPlayer && e.side === 'red' && e.kind === 'ground' && g2.time - thanks > 20) { thanks = g2.time; g2.radio('ground', 'ground_thanks'); } };
        K.obj(g, { type: 'destroy', group: 'wave1', n: 6, text: 'Отбить первую атаку (6 машин)' });
        K.obj(g, { type: 'destroy', group: 'wave2', n: 5, text: 'Остановить вторую колонну' });
        K.obj(g, { type: 'destroy', group: 'wave3', n: 4, text: 'Разбить третью волну' });
        K.obj(g, { type: 'protect', group: 'friends', min: 3, text: 'Свои должны удержать позицию (не менее 3 подразделений)' });
        K.obj(g, { type: 'destroy', group: 'ad', n: 3, text: 'Подавить зенитки', secondary: true });
        K.obj(g, { type: 'nofriendly', text: 'Не открывать огонь по своим', secondary: true });
      } };
  }
  add(assault({ id: 'assault_us', camp: 'us', order: 10.5, name: 'Штурмовка', side: 'США (вымышленная операция)', map: 'desert',
    desc: 'Малая высота, пушка и НАР. Свои держат рубеж, а на них идут три волны бронетехники. Заходите на колонны, гасите зенитки и слушайте эфир — пехота подскажет, где жарче всего.',
    ac: ['a10c', 'av8b', 'f16c', 'f15e', 'fa18e'], rec: 'a10c', wing: 'a10c', red: 'mig29smt' }));
  add(assault({ id: 'assault_ru', camp: 'ru', order: 5.5, name: 'Грачи над рубежом', side: 'Россия (вымышленная операция)', map: 'north',
    desc: 'Су-25 на бреющем. Колонны противника рвутся к нашей позиции — три волны, зенитки и пара истребителей. Удержите рубеж.',
    ac: ['su25sm3', 'su34', 'mig27', 'su24m', 'su30sm2'], rec: 'su25sm3', wing: 'su25sm3', red: 'f16c' }));

  add({ id: 'sup1', camp: 'us', order: 2, name: 'Чистое небо', type: 'air', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Завоевание превосходства в воздухе над островной группой. Противник держит патрули истребителей и вызывает подкрепление.',
    ac: ['f15c', 'f16c', 'fa18e', 'f22', 'f15ex', 'f14d'], rec: 'f15c', map: 'ocean', time: 'sunset', weather: 'clear', start: 'air', reward: 2400,
    win: 'Уничтожены все патрули', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'D'), b = K.P(g, 'A');
      K.wing(g, null, 1);
      K.air(g, 'su27sm', 'red', { at: a, alt: 5000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'cap1' });
      K.air(g, 'mig29smt', 'red', { at: b, alt: 4000, n: 2, ai: { mode: 'cap', anchor: V3(b.x, 0, b.z) }, group: 'cap2' });
      K.obj(g, { type: 'destroy', group: 'cap1', text: 'Уничтожить патруль «Север»' });
      K.obj(g, { type: 'destroy', group: 'cap2', text: 'Уничтожить патруль «Юг»' });
      K.obj(g, { type: 'destroy', group: 'rein', text: 'Перехватить подкрепление', hidden: true, id: 'rein' });
      g.mission.onDestroyed = function (g, e) {
        if (!K.flag(g, 'rein') && g.groupAlive('cap1').length + g.groupAlive('cap2').length <= 2) {
          K.flag(g, 'rein', 1);
          g.radioText('awacs', 'С вражеского аэродрома взлетает подкрепление — две машины, курс на вас.');
          var rb = K.B(g, 'red');
          K.air(g, 'su30sm2', 'red', { at: K.toward(rb, g.player.pos, 4000), alt: 3000, n: 2, ai: { mode: 'intercept' }, group: 'rein' });
          K.reveal(g, 'rein');
        }
      };
    } });

  add({ id: 'strike1', camp: 'us', order: 3, name: 'Стальное небо', type: 'strike', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Уничтожить военную базу, прикрытую ЗРК. Целей несколько; после первого удара противник поднимает дежурные истребители и включает дополнительные РЛС.',
    ac: ['f15e', 'f15ex', 'f16c', 'fa18e', 'f35a', 'f111'], rec: 'f15e', map: 'desert', time: 'day', weather: 'clear', start: 'air', reward: 3000,
    win: 'Командный пункт, склады и ангары уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A');
      K.airbase(g, 'red', a, { group: 'base', adGroup: 'ad' });
      K.unit(g, 'bunker', 'red', K.off(a, 600, -500), { group: 'cmd', label: 'Командный бункер' });
      K.sams(g, 'red', K.off(a, -3000, 2500), { group: 'ad2', long: true });
      K.wing(g, 'f15e', 1, { role: 'strike' });
      K.obj(g, { type: 'destroy', group: 'base', n: 6, text: 'Разрушить объекты базы (6)' });
      K.obj(g, { type: 'destroy', group: 'cmd', text: 'Уничтожить командный бункер (нужны проникающие бомбы или много попаданий)' });
      K.obj(g, { type: 'destroy', group: 'ad2', text: 'Подавить ЗРК большой дальности', secondary: true });
      K.landObj(g);
      g.mission.onDestroyed = function (g, e, k) {
        if (!K.flag(g, 'alert') && (e.group === 'base' || e.group === 'cmd')) {
          K.flag(g, 'alert', 1);
          g.radioText('awacs', 'Противник объявил тревогу! Дежурное звено на взлёте, РЛС на холмах включились.');
          K.air(g, 'mig29smt', 'red', { at: K.off(a, 3000, -3000), alt: 1500, n: 2, ai: { mode: 'intercept' }, group: 'qra' });
          K.sams(g, 'red', K.off(a, 2500, 2800), { group: 'ad3', n: 1, aaa: 1 });
        }
      };
    } });

  add({ id: 'nav1', camp: 'us', order: 4, name: 'Над океаном', type: 'naval', era: 'mod', label: 'fic', side: 'ВМС США (вымышленная операция)',
    desc: 'Взлёт с авианосца. Защитить авианосную группу от волн самолётов и противокорабельных ракет.',
    ac: US_NAVY, rec: 'fa18e', map: 'pacific', time: 'day', weather: 'cloudy', start: 'carrier', reward: 2800,
    win: 'Отражены все волны, авианосец уцелел', fail: 'Авианосец потоплен',
    build: function (g) {
      var c = K.P(g, 'D', -12000, 14000);
      K.fleet(g, 'blue', c, ['carrier', 'cruiser', 'destroyer', 'destroyer', 'frigate'], { group: 'cvn', speed: 7, hdg: 0.8, carrierName: 'Авианосец «Стойкий»' });
      var from = K.P(g, 'B');
      K.air(g, 'fa18e', 'blue', { at: K.off(c, 2000, 3000), alt: 5000, n: 2, ai: { mode: 'cap', anchor: V3(c.x, 0, c.z) }, group: 'friendcap' });
      K.later(g, 40, function () { g.radio('awacs', 'contact'); K.air(g, 'su30sm2', 'red', { at: K.toward(c, from, 30000), alt: 800, n: 2, role: 'ship', ai: { mode: 'ship', targetGroup: 'cvn' }, group: 'w1' }); });
      K.later(g, 120, function () { g.radioText('awacs', 'Пуск ракет с подводной лодки! Курс на группу!'); K.cruiseSalvo(g, 'red', K.toward(c, from, 22000), 'cvn', 4, { group: 'w2' }); });
      K.later(g, 200, function () { g.radioText('awacs', 'Третья волна: бомбардировщики с ракетами, дальность 60.'); K.air(g, 'tu22m3', 'red', { at: K.toward(c, K.P(g, 'C'), 45000), alt: 6000, n: 2, role: 'ship', ai: { mode: 'ship', targetGroup: 'cvn' }, group: 'w3' }); K.air(g, 'su27sm', 'red', { at: K.toward(c, K.P(g, 'C'), 42000), alt: 6500, n: 2, ai: { mode: 'escort' }, group: 'w3e' }); });
      K.obj(g, { type: 'protect', group: 'cvn', min: 1, text: 'Авианосец должен уцелеть', unit: 'carrier' });
      K.obj(g, { type: 'waves', groups: ['w1', 'w2', 'w3'], t: 210, text: 'Отразить три волны атаки' });
      K.obj(g, { type: 'custom', text: 'Не потерять ни одного корабля', secondary: true, check: function (g) { return g.time > 215 && g.groupAlive('cvn').length === g.groupAll('cvn').length; }, failIf: function (g) { return g.groupAlive('cvn').length < g.groupAll('cvn').length; } });
      K.landObj(g, true, 'Посадка на авианосец');
    } });

  add({ id: 'nav2', camp: 'us', order: 5, name: 'Палубная тревога', type: 'carrier', era: 'mod', label: 'fic', side: 'ВМС США (вымышленная операция)',
    desc: 'Самолёт стоит на палубе. Внезапно с низких высот появляется воздушная угроза. Срочно взлетайте, найдите противника и защитите корабельную группу.',
    ac: US_NAVY, rec: 'fa18f', map: 'ocean', time: 'dawn', weather: 'wind', start: 'carrier', reward: 3000,
    win: 'Ударная группа противника уничтожена', fail: 'Авианосец потоплен или время истекло',
    build: function (g) {
      var c = K.water(g, K.P(g, 'D', 8000, 12000), -40);
      K.fleet(g, 'blue', c, ['carrier', 'destroyer', 'frigate', 'cruiser'], { group: 'cvn', speed: 5, hdg: -0.5, carrierName: 'Авианосец «Атлантика»' });
      g.radioText('carrier', 'ТРЕВОГА! Низколетящие цели в 15 километрах! Дежурный экипаж — немедленный взлёт!', 1);
      var from = K.toward(c, K.P(g, 'C'), 16000);
      K.air(g, 'su24m', 'red', { at: from, alt: 300, n: 4, role: 'ship', ai: { mode: 'ship', targetGroup: 'cvn', cruise: 0.7 }, group: 'strike', label: 'Ударный самолёт' });
      K.air(g, 'mig29smt', 'red', { at: K.off(from, 1500, -1500), alt: 1200, n: 2, ai: { mode: 'escort' }, group: 'esc' });
      K.obj(g, { type: 'destroy', group: 'strike', text: 'Уничтожить ударные самолёты до пуска ракет' });
      K.obj(g, { type: 'protect', group: 'cvn', min: 1, text: 'Авианосец должен уцелеть', unit: 'carrier' });
      K.obj(g, { type: 'destroy', group: 'esc', text: 'Сбить истребители сопровождения', secondary: true });
      K.obj(g, { type: 'custom', text: 'Взлететь в течение 60 секунд', secondary: true, check: function (g) { return !g.player.grounded && g.time < 60; }, failIf: function (g) { return g.time > 60 && g.player.grounded; } });
      K.landObj(g, true, 'Посадка на авианосец');
    } });

  add({ id: 'nav3', camp: 'us', order: 6, name: 'Стальной кулак', type: 'naval', era: 'mod', label: 'fic', side: 'ВМС США (вымышленная операция)',
    desc: 'Удар по корабельной группе противника противокорабельными ракетами. Корабли прикрыты ЗРК и зенитными комплексами ближнего действия.',
    ac: ['fa18e', 'fa18f', 'f35a', 'f15ex', 'f16c', 'ea18g'], rec: 'fa18f', map: 'pacific', time: 'day', weather: 'clear', start: 'carrier', reward: 3200,
    win: 'Крейсер и эсминцы потоплены', fail: 'Потеря самолёта',
    build: function (g) {
      var e = K.P(g, 'A', 4000, -2000);
      var c = K.water(g, K.toward(e, K.P(g, 'D', -15000, 18000), 17000), -40);
      K.fleet(g, 'blue', c, ['carrier', 'destroyer'], { group: 'cvn', speed: 6, hdg: 0.9 });
      K.fleet(g, 'red', e, ['cruiser', 'destroyer', 'destroyer', 'frigate'], { group: 'efleet', to: K.P(g, 'D'), speed: 8 });
      K.fleet(g, 'red', K.off(e, 3000, 4000), ['transport', 'transport'], { group: 'conv', speed: 7, to: K.P(g, 'B') });
      K.wing(g, 'fa18e', 1, { role: 'ship' });
      K.air(g, 'su33', 'red', { at: K.off(e, -3000, 2000), alt: 5000, n: 2, ai: { mode: 'cap', anchor: V3(e.x, 0, e.z) }, group: 'ecap' });
      K.obj(g, { type: 'destroy', group: 'efleet', n: 3, text: 'Потопить крейсер и эсминцы (3 корабля)' });
      K.obj(g, { type: 'destroy', group: 'conv', text: 'Потопить транспорты снабжения', secondary: true });
      K.landObj(g, true, 'Посадка на авианосец');
    } });

  add({ id: 'escort2', camp: 'us', order: 7, name: 'Щит для молота', type: 'escort', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Прикрыть звено ударных F-15E, идущих на склады горючего. Противник ведёт патрули на маршруте.',
    ac: ['f15c', 'f22', 'f16c', 'f15ex', 'fa18e', 'f35a'], rec: 'f15c', map: 'north', time: 'day', weather: 'cloudy', start: 'air', reward: 3000,
    win: 'Склады уничтожены, уцелело хотя бы одно звено', fail: 'Ударная группа уничтожена',
    escortGroup: 'strikers',
    build: function (g) {
      var home = K.B(g, 'blue'), tgt = K.P(g, 'A');
      K.depots(g, 'red', tgt, 6, { group: 'tgt' });
      K.scatter(g, 'aaa', 'red', tgt, 600, 2, { group: 'ad' });
      var start = K.toward(home, tgt, 7000);
      var ps = K.toward(start, home, 600); g.mission.playerStart = { x: ps.x, z: ps.z, alt: 4800, hdg: K.hdg(start, tgt) };
      K.air(g, 'f15e', 'blue', { at: start, alt: 4500, n: 4, each: true, group: 'strikers', label: 'F-15E «Молот»', role: 'strike', ai: { mode: 'strike', targetGroup: 'tgt' }, hpMul: 1.4 });
      K.air(g, 'su35s', 'red', { at: K.mid(start, tgt, 0.6), alt: 6000, n: 2, ai: { mode: 'intercept', targetGroup: 'strikers' }, group: 'p1' });
      K.later(g, 70, function () { g.radio('awacs', 'contact'); K.air(g, 'su27sm', 'red', { at: K.off(tgt, 12000, -8000), alt: 3000, n: 2, ai: { mode: 'intercept', targetGroup: 'strikers' }, group: 'p2' }); });
      K.obj(g, { type: 'protect', group: 'strikers', min: 2, text: 'Сохранить минимум 2 F-15E' });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 5, text: 'Ударная группа поражает склады (5 из 6)' });
      K.obj(g, { type: 'custom', text: 'Ни один F-15E не потерян', secondary: true, check: function (g) { return g.missionDoneFlag || g.groupAlive('tgt').length <= 1 && g.groupAlive('strikers').length === 4; }, failIf: function (g) { return g.groupAlive('strikers').length < 4; } });
    } });

  add({ id: 'sead1', camp: 'us', order: 8, name: 'Ослепить противника', type: 'sead', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Подавить эшелонированную ПВО: РЛС раннего обнаружения, ЗРК средней и большой дальности. После этого через коридор пройдут бомбардировщики.',
    ac: ['f16c', 'ea18g', 'f35a', 'fa18e', 'fa18f', 'f15e', 'tornadoecr'], rec: 'f16c', map: 'desert', time: 'day', weather: 'clear', start: 'air', reward: 3200,
    win: 'Все РЛС и пусковые уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'D'), b = K.P(g, 'city'), c = K.P(g, 'A');
      K.sams(g, 'red', a, { group: 'ad1' });
      K.sams(g, 'red', b, { group: 'ad2', long: true });
      K.unit(g, 'radar', 'red', K.off(c, 0, 0), { group: 'ewr', label: 'РЛС дальнего обнаружения' });
      K.wing(g, 'f16c', 1, { role: 'sead' });
      K.obj(g, { type: 'destroy', group: 'ewr', text: 'Уничтожить РЛС дальнего обнаружения' });
      K.obj(g, { type: 'destroy', group: 'ad1', n: 3, text: 'Подавить позицию ЗРК «Запад»' });
      K.obj(g, { type: 'destroy', group: 'ad2', n: 3, text: 'Подавить позицию ЗРК «Город»' });
      K.obj(g, { type: 'custom', text: 'Бомбардировщики прошли коридор', secondary: true, id: 'bmb', check: function (g) { return K.flag(g, 'bmbok'); } });
      g.mission.onComplete = function (g) {
        g.radioText('bomber', 'Коридор открыт, «Тяжёлые» идут. Спасибо, «Ласка».');
        K.raid(g, 'b1b', 'blue', K.B(g, 'blue', 4000, -4000), c, 2, { alt: 3000, onArrive: function () { K.flag(g, 'bmbok', 1); } });
      };
    } });

  add({ id: 'night1', camp: 'us', order: 9, name: 'Ночная операция', type: 'strike', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Ночью, при ограниченной видимости, уничтожить обозначенные цели: пусковые установки, бункер и склад. Противник почти ничего не видит, но и вы тоже.',
    ac: ['f35a', 'f117', 'f15e', 'f16c', 'b2'], rec: 'f35a', map: 'med', time: 'night', weather: 'fog', start: 'air', reward: 3400,
    win: 'Все обозначенные цели уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'B'), c = K.P(g, 'city');
      K.scatter(g, 'launcher', 'red', a, 300, 3, { group: 't1' });
      K.unit(g, 'bunker', 'red', b, { group: 't2', label: 'Бункер связи' });
      K.depots(g, 'red', c, 3, { group: 't3' });
      K.sams(g, 'red', K.mid(a, b), { group: 'ad', n: 2 });
      K.scatter(g, 'aaa', 'red', c, 500, 3, { group: 'ad' });
      K.obj(g, { type: 'destroy', group: 't1', text: 'Уничтожить пусковые установки (A)' });
      K.obj(g, { type: 'destroy', group: 't2', text: 'Уничтожить бункер связи (B)' });
      K.obj(g, { type: 'destroy', group: 't3', text: 'Уничтожить склады у города' });
      K.obj(g, { type: 'custom', text: 'Не попасть под огонь ЗРК', secondary: true, check: function (g) { return g.missionDoneFlag && !K.flag(g, 'samhit'); }, failIf: function (g) { return K.flag(g, 'samhit'); } });
      g.mission.onPlayerHit = function (g) { K.flag(g, 'samhit', 1); };
    } });

  add({ id: 'cas1', camp: 'us', order: 10, name: 'Огневая поддержка', type: 'cas', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Дружественная пехота попала в засаду в ущелье. Найдите вражеские позиции, уничтожьте обозначенную технику и обеспечьте отход союзников. Синие маркеры — свои!',
    ac: ['a10c', 'av8b', 'f16c', 'f15e', 'fa18e', 'ac130j'], rec: 'a10c', map: 'desert', time: 'day', weather: 'clear', start: 'air', reward: 2800,
    win: 'Засада уничтожена, колонна союзников отошла', fail: 'Союзники уничтожены',
    build: function (g) {
      var c = K.P(g, 'D');
      K.battle(g, c, { blue: ['infantry', 'infantry', 'apc', 'infantry', 'truck', 'apc'], red: ['tank', 'apc', 'infantry', 'artillery', 'tank', 'infantry', 'aaa', 'apc', 'artillery'], redFight: 0.7, blueFight: 0.4, dir: 0.6 });
      g.mission.playerStart = (function () { var p = K.toward(c, K.B(g, 'blue'), 14000); return { x: p.x, z: p.z, alt: 2200 }; })();
      K.obj(g, { type: 'destroy', group: 'enemy', n: 7, text: 'Уничтожить технику засады (7)' });
      K.obj(g, { type: 'protect', group: 'friends', min: 3, text: 'Сохранить минимум 3 союзных подразделения' });
      K.obj(g, { type: 'custom', text: 'Колонна союзников вышла из ущелья', hidden: true, id: 'out', check: function (g) { return K.flag(g, 'out') >= 1; } });
      K.obj(g, { type: 'nofriendly', text: 'Не открывать огонь по своим', secondary: true });
      g.mission.onObjective = function (g, o) {
        if (o.id === 'o0') {
          g.radioText('ground', 'Засада подавлена! Отходим к точке сбора, прикройте нас!');
          K.reveal(g, 'out');
          var dest = K.toward(c, K.B(g, 'blue'), 4500);
          g.groupAlive('friends').forEach(function (u) { if (u.type !== 'infantry') { u.route = [dest]; u.speed = 8; u.onArrive = function () { K.flag(g, 'out', (K.flag(g, 'out') || 0) + 1); }; } else { u.route = [dest]; u.speed = 3; } });
          if (!g.groupAlive('friends').some(function (u) { return u.type !== 'infantry'; })) K.flag(g, 'out', 1);
          K.later(g, 15, function () { g.radioText('ground', 'Техника противника с севера!'); K.convoy(g, 'red', K.toward(c, K.P(g, 'A'), 3500), c, ['tank', 'apc', 'tank'], { group: 'enemy2', fight: 0.8 }); });
        }
      };
      K.obj(g, { type: 'destroy', group: 'enemy2', text: 'Остановить подкрепление противника', secondary: true });
    } });

  add({ id: 'cas2', camp: 'us', order: 11, name: 'Дорога жизни', type: 'cas', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Защитить союзную колонну снабжения на горной дороге. Противник устроил несколько засад и подтягивает бронетехнику.',
    ac: ['a10c', 'av8b', 'f16c', 'fa18e', 'f15e'], rec: 'a10c', map: 'north', time: 'day', weather: 'cloudy', start: 'air', reward: 2800,
    win: 'Колонна дошла до пункта назначения', fail: 'Потеряно больше половины колонны',
    build: function (g) {
      var from = K.B(g, 'blue', 3000, -3000), to = K.land(g, K.toward(from, K.P(g, 'D'), 7000));
      var mid = K.mid(from, to, 0.5);
      K.convoy(g, 'blue', from, mid, ['apc', 'truck', 'truck', 'tank', 'truck', 'truck'], { group: 'convoy', speed: 7, next: [to], onArrive: function () { K.flag(g, 'arrived', 1); }, fight: 0.6, hpMul: 3.5 });
      g.mission.playerStart = { x: from.x - 1500, z: from.z + 1500, alt: 1800, hdg: K.hdg(from, to) };
      K.scatter(g, 'tank', 'red', K.off(K.mid(from, to, 0.35), 700, 0), 250, 3, { group: 'amb1', fight: 1, fightRange: 1600 });
      K.scatter(g, 'aaa', 'red', K.off(K.mid(from, to, 0.35), 900, 300), 200, 1, { group: 'amb1' });
      K.scatter(g, 'artillery', 'red', K.off(K.mid(from, to, 0.7), -900, 0), 300, 3, { group: 'amb2', fight: 0.8, fightRange: 2200 });
      K.scatter(g, 'tank', 'red', K.off(to, 1200, 800), 300, 3, { group: 'amb3', fight: 1, fightRange: 1600 });
      K.obj(g, { type: 'protect', group: 'convoy', min: 3, text: 'Сохранить не менее 3 машин колонны' });
      K.obj(g, { type: 'custom', text: 'Колонна дошла до пункта назначения (D)', check: function (g) { return g.groupAlive('convoy').some(function (u) { return Math.hypot(u.pos.x - to.x, u.pos.z - to.z) < 200; }); } });
      K.obj(g, { type: 'destroy', group: 'amb1', text: 'Уничтожить засаду №1', secondary: true });
      K.obj(g, { type: 'destroy', group: 'amb2', text: 'Уничтожить артиллерию', secondary: true });
      K.obj(g, { type: 'destroy', group: 'amb3', text: 'Уничтожить танки у пункта назначения', secondary: true });
      K.obj(g, { type: 'nofriendly', text: 'Не открывать огонь по своим', secondary: true });
    } });

  add({ id: 'escort3', camp: 'us', order: 12, name: 'Хрупкий груз', type: 'escort', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Защитить транспортный C-130 с гуманитарным и медицинским грузом на маршруте к отрезанному аэродрому. Противник отправит перехватчики и вертолётную засаду на ЗРК.',
    ac: ['f16c', 'f15c', 'fa18e', 'f22', 'f35a', 'm2000'], rec: 'f16c', map: 'north', time: 'sunset', weather: 'cloudy', start: 'air', reward: 2600,
    win: 'C-130 долетел до точки сброса', fail: 'C-130 сбит',
    escortGroup: 'herc',
    build: function (g) {
      var home = K.B(g, 'blue'), dz = K.land(g, K.toward(home, K.P(g, 'D'), 13000));
      var start = K.toward(home, dz, 5000);
      var h = K.air(g, 'c130', 'blue', { at: start, alt: 2500, group: 'herc', label: 'C-130 «Пеликан»', ai: { mode: 'route', route: [{ x: dz.x, y: 1500, z: dz.z }], cruise: 0.85 }, hpMul: 1.2, objective: true });
      h[0].ai.onArrive = function () { K.flag(g, 'delivered', 1); g.radioText('lead', 'Груз сброшен! Разворачиваемся домой.'); for (var i = 0; i < 4; i++) g.fx.parachute(h[0].pos.clone().addScaledVector(h[0].fwd, -20), h[0].vel.clone().multiplyScalar(0.5), true); };
      var ps = K.toward(start, home, 500); g.mission.playerStart = { x: ps.x, z: ps.z, alt: 2700, hdg: K.hdg(start, dz) };
      K.sams(g, 'red', K.off(K.mid(start, dz, 0.55), 2000, 1500), { group: 'ad', n: 1 });
      K.later(g, 40, function () { g.radio('awacs', 'contact'); K.air(g, 'mig29smt', 'red', { at: K.off(K.mid(start, dz, 0.5), 15000, -6000), alt: 3500, n: 2, ai: { mode: 'intercept', targetGroup: 'herc' }, group: 'int' }); });
      K.later(g, 110, function () { K.air(g, 'su27sm', 'red', { at: K.off(dz, 9000, 9000), alt: 2000, n: 2, ai: { mode: 'intercept', targetGroup: 'herc' }, group: 'int2' }); });
      K.obj(g, { type: 'protect', group: 'herc', min: 1, text: 'C-130 должен уцелеть' });
      K.obj(g, { type: 'custom', text: 'C-130 достиг точки сброса (D)', check: function (g) { return K.flag(g, 'delivered'); } });
      K.obj(g, { type: 'destroy', group: 'ad', text: 'Подавить ЗРК на маршруте', secondary: true });
    } });

  add({ id: 'drop1', camp: 'us', order: 13, name: 'Точка сброса', type: 'special', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'Пилотируя C-130, сбросить груз на парашютах в три зоны снабжения окружённого гарнизона. Сброс — Enter, низкая высота и малая скорость повышают точность.',
    ac: ['c130'], rec: 'c130', map: 'north', time: 'day', weather: 'wind', start: 'runway', reward: 2400,
    win: 'Не менее 4 грузов в зонах сброса', fail: 'Потеря самолёта',
    build: function (g) {
      var hb = K.B(g, 'blue'), a = K.land(g, K.toward(hb, K.P(g, 'D'), 7000)), b = K.land(g, K.off(a, 2500, -2000)), c = K.land(g, K.toward(hb, K.P(g, 'C'), 9000));
      [a, b, c].forEach(function (p) { K.unit(g, 'dropzone', 'blue', p, { group: 'dz' }); K.scatter(g, 'infantry', 'blue', p, 200, 2, { group: 'garrison' }); });
      K.scatter(g, 'aaa', 'red', K.mid(a, c, 0.5), 900, 2, { group: 'ad' });
      K.air(g, 'f16c', 'blue', { at: K.B(g, 'blue', 2000, -2000), alt: 3000, n: 2, ai: { mode: 'escort' }, group: 'esc' }).forEach(function (e) { e.ai.escort = g.player; });
      K.obj(g, { type: 'drop', n: 4, text: 'Сбросить не менее 4 грузов в зоны (зелёные маркеры)' });
      K.obj(g, { type: 'drop', n: 7, text: 'Точный сброс: 7 грузов в зонах', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'gun1', camp: 'us', order: 14, name: 'Ангел над деревней', type: 'cas', era: 'mod', label: 'fic', side: 'США (вымышленная операция)',
    desc: 'AC-130J кружит над деревней, где закрепился союзный отряд. Ночью противник атакует с нескольких направлений. Камера — тепловизор, огонь — пробел/Enter. Не задевайте своих!',
    ac: ['ac130j'], rec: 'ac130j', map: 'desert', time: 'night', weather: 'clear', start: 'air', reward: 3000,
    win: 'Отражены все атаки', fail: 'Гарнизон уничтожен',
    gunshipCenter: function (g) { return K.P(g, 'city'); },
    build: function (g) {
      var c = K.P(g, 'city');
      K.town(g, c, 500, 30, 5);
      K.scatter(g, 'infantry', 'blue', c, 160, 4, { group: 'friends', fight: 0.8, fightRange: 700, hpMul: 5 });
      K.unit(g, 'apc', 'blue', K.off(c, 40, 0), { group: 'friends', fight: 1, fightRange: 800, hpMul: 4 });
      function wave(n, dir, delay) {
        K.later(g, delay, function () {
          g.radioText('ground', ['Движение на севере, несколько машин!', 'Атака с востока!', 'Пехота заходит с юга, много!'][n]);
          var from = { x: c.x + Math.sin(dir) * 2400, z: c.z + Math.cos(dir) * 2400 };
          K.convoy(g, 'red', from, K.toward(from, c, 1900), [['truck', 'apc', 'infantry', 'truck'], ['tank', 'apc', 'tank', 'infantry'], ['infantry', 'infantry', 'apc', 'infantry', 'truck']][n], { group: 'w' + n, speed: 5, fight: 0.5 });
        });
      }
      wave(0, 0.2, 5); wave(1, 1.8, 80); wave(2, 3.6, 160);
      K.obj(g, { type: 'waves', groups: ['w0', 'w1', 'w2'], t: 165, text: 'Отразить три атаки на деревню' });
      K.obj(g, { type: 'protect', group: 'friends', min: 2, text: 'Сохранить гарнизон' });
      K.obj(g, { type: 'nofriendly', text: 'Не задеть своих', secondary: true });
    } });

  add({ id: 'b1', camp: 'us', order: 15, name: 'Операция: Тяжёлый груз', type: 'bomb', era: 'mod', label: 'fic', side: 'ВВС США (вымышленная операция)',
    desc: 'B-52H должен уничтожить несколько военных объектов на большой территории. По ходу полёта поступит информация о перехватчиках — продолжайте выполнение, союзные истребители попытаются вас прикрыть.',
    ac: ['b52h', 'b1b', 'b2', 'b21', 'b47', 'b36', 'xb70'], rec: 'b52h', map: 'desert', time: 'day', weather: 'clear', start: 'air', reward: 3200,
    win: 'Поражено 3 района целей из 4', fail: 'Потеря самолёта',
    build: function (g) {
      var A = K.P(g, 'A'), B = K.P(g, 'B'), C = K.P(g, 'C'), D = K.P(g, 'city');
      K.depots(g, 'red', A, 6, { group: 'tA' });
      K.airbase(g, 'red', B, { group: 'tB', ad: true });
      K.factory(g, 'red', C, { group: 'tC' });
      K.unit(g, 'bridge', 'red', D, { group: 'tD', hdg: 0.5 });
      K.unit(g, 'bridge', 'red', K.off(D, 300, 200), { group: 'tD', hdg: 0.5, label: 'Ж/д мост' });
      K.scatter(g, 'aaa', 'red', D, 500, 2, { group: 'ad' });
      K.air(g, 'f15c', 'blue', { at: K.B(g, 'blue', 3000, -3000), alt: 7800, n: 2, ai: { mode: 'escort' }, group: 'esc', label: 'F-15C «Страж»' }).forEach(function (e) { e.ai.escort = g.player; });
      g.mission.playerStart = (function () { var p = K.toward(K.B(g, 'blue'), A, 6000); return { x: p.x, z: p.z, alt: 7500 }; })();
      K.obj(g, { type: 'zones', groups: ['tA', 'tB', 'tC', 'tD'], frac: 0.6, n: 3, text: 'Поразить 3 района из 4 (не менее 60% объектов района)' });
      K.obj(g, { type: 'zones', groups: ['tA', 'tB', 'tC', 'tD'], frac: 0.6, n: 4, text: 'Поразить все 4 района', secondary: true });
      K.obj(g, { type: 'accuracy', v: 0.35, text: 'Точность бомбометания не ниже 35%', secondary: true });
      K.landObj(g);
      K.later(g, 90, function () {
        g.radioText('awacs', '«Тяжёлый», внимание: с вражеского аэродрома поднялись перехватчики, четыре борта. Продолжайте задание, «Стражи» вас прикроют.');
        K.air(g, 'mig29smt', 'red', { at: K.toward(K.B(g, 'red'), g.player.pos, 6000), alt: 6000, n: 2, ai: { mode: 'intercept' }, group: 'int1' });
        K.air(g, 'su27sm', 'red', { at: K.off(C, 8000, 6000), alt: 7000, n: 2, ai: { mode: 'intercept' }, group: 'int2' });
      });
      K.later(g, 240, function () { g.radioText('awacs', 'Ещё два перехватчика на большой скорости, с севера!'); K.air(g, 'mig31bm', 'red', { at: K.off(g.player.pos, 0, -30000), alt: 12000, n: 2, ai: { mode: 'intercept' }, group: 'int3' }); });
    } });

  add({ id: 'b2', camp: 'us', order: 16, name: 'Низкий профиль', type: 'bomb', era: '90s', label: 'fic', side: 'ВВС США (вымышленная операция)',
    desc: 'Прорыв ПВО на малой высоте и удар по порту: краны, склады и суда. На высоте выше 1500 м вас обнаружат ЗРК большой дальности.',
    ac: ['b1b', 'b52h', 'f111', 'tornado', 'b47', 'f15e'], rec: 'b1b', map: 'med', time: 'sunset', weather: 'clear', start: 'air', reward: 3400,
    win: 'Порт выведен из строя', fail: 'Потеря самолёта',
    build: function (g) {
      var p = K.P(g, 'port');
      K.port(g, 'red', p, { group: 'port', shipGroup: 'ships' });
      K.unit(g, 'samlr', 'red', K.off(p, -6000, 4000), { group: 'lr' }); K.unit(g, 'samradar', 'red', K.off(p, -6200, 4300), { group: 'lr' });
      K.unit(g, 'samlr', 'red', K.off(p, 5000, 6000), { group: 'lr' });
      g.mission.playerStart = (function () { var s = K.toward(K.B(g, 'blue'), p, 4000); return { x: s.x, z: s.z, alt: 600 }; })();
      g.lowAltRadar = 1500;
      K.obj(g, { type: 'destroy', group: 'port', n: 4, text: 'Разрушить портовые сооружения (4)' });
      K.obj(g, { type: 'destroy', group: 'ships', n: 2, text: 'Потопить суда у причалов (2)' });
      K.obj(g, { type: 'custom', text: 'Держаться ниже 1500 м до сброса', secondary: true, check: function (g) { return g.missionDoneFlag && !K.flag(g, 'high'); }, failIf: function (g) { return K.flag(g, 'high'); } });
      K.landObj(g);
    },
    update: function (g) { if (!K.flag(g, 'high') && !g.missionDoneFlag && g.player.alive && g.player.pos.y > 1500 && g.time > 5) { K.flag(g, 'high', 1); g.radioText('awacs', 'Вас засекли РЛС большой дальности! Снижайтесь!'); } } });

  add({ id: 'b3', camp: 'us', order: 17, name: 'Тень над горами', type: 'bomb', era: 'mod', label: 'fic', side: 'ВВС США (вымышленная операция)',
    desc: 'Малозаметный бомбардировщик должен поразить подземные бункеры управляемыми проникающими бомбами. ПВО плотная, но малая ЭПР позволяет пройти незамеченным, если держать створки закрытыми.',
    ac: ['b2', 'b21', 'f117', 'f35a', 'b1b', 'b52h'], rec: 'b2', map: 'north', time: 'night', weather: 'cloudy', start: 'air', reward: 3800,
    win: 'Три бункера уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'B'), c = K.P(g, 'C');
      K.unit(g, 'bunker', 'red', a, { group: 'bunk', label: 'Подземный КП' });
      K.unit(g, 'bunker', 'red', b, { group: 'bunk', label: 'Хранилище' });
      K.unit(g, 'bunker', 'red', c, { group: 'bunk', label: 'Узел связи' });
      [a, b, c].forEach(function (p, i) { K.sams(g, 'red', K.off(p, 1500, -1200), { group: 'ad' + i, long: i === 1 }); });
      K.air(g, 'su35s', 'red', { at: K.mid(a, b), alt: 9000, n: 2, ai: { mode: 'cap', anchor: V3(b.x, 0, b.z) }, group: 'cap' });
      K.obj(g, { type: 'destroy', group: 'bunk', text: 'Уничтожить три бункера' });
      K.obj(g, { type: 'custom', text: 'Остаться необнаруженным (не допустить пусков ЗРК)', secondary: true, check: function (g) { return g.missionDoneFlag && !K.flag(g, 'seen'); }, failIf: function (g) { return K.flag(g, 'seen'); } });
      K.landObj(g);
      g.mission.onMissileLaunched = function (g, m) { if (m.target === g.player) K.flag(g, 'seen', 1); };
    } });

  add({ id: 'cw1', camp: 'hist', order: 20, name: 'Медведи над Атлантикой', type: 'intercept', era: 'cw', label: 'alt', side: 'США (альтернативная история, 1985)',
    desc: 'Поздняя холодная война. В реальности встречи с дальними бомбардировщиками у границ заканчивались сопровождением; в этой альтернативной истории группа не отвечает на запросы и идёт к авианосцу.',
    ac: ['f14d', 'f15c', 'f16c', 'fa18e'], rec: 'f14d', map: 'ocean', time: 'day', weather: 'cloudy', start: 'carrier', reward: 2600,
    win: 'Бомбардировщики перехвачены до рубежа пуска', fail: 'Бомбардировщик достиг рубежа пуска или авианосец потоплен',
    build: function (g) {
      var c = K.water(g, K.P(g, 'D', -6000, 9000), -40);
      K.fleet(g, 'blue', c, ['carrier', 'cruiser', 'frigate'], { group: 'cvn', speed: 6, hdg: 1.2 });
      var from = K.toward(c, K.P(g, 'B'), 70000);
      K.raid(g, 'tu95ms', 'red', from, c, 3, { group: 'bears', alt: 8000, cruise: 0.8, role: 'cruise', label: 'Дальний бомбардировщик', onTarget: function () { K.flag(g, 'breach', 1); } });
      g.groupAll('bears').forEach(function (b) { b.ai.route[b.ai.route.length - 1] = { x: K.toward(c, from, 30000).x, y: 8000, z: K.toward(c, from, 30000).z, cb: function () { K.flag(g, 'breach', 1); } }; });
      g.radioText('carrier', 'Неопознанная группа, 15 километров, курс на соединение. На запросы не отвечают.', 2);
      K.obj(g, { type: 'destroy', group: 'bears', text: 'Перехватить бомбардировщики', failIf: function (g) { return K.flag(g, 'breach') && 'Бомбардировщик вышел на рубеж пуска'; } });
      K.obj(g, { type: 'protect', group: 'cvn', min: 1, text: 'Авианосец должен уцелеть', unit: 'carrier' });
      K.landObj(g, true, 'Посадка на авианосец');
    } });

  add({ id: 'cw2', camp: 'hist', order: 21, name: 'Прорыв на скорости', type: 'bomb', era: 'cw', label: 'alt', side: 'США (альтернативная история, 1983)',
    desc: 'Альтернативная история: учения превратились в реальный удар. Бомбардировщик должен на большой скорости пройти рубеж ПВО и поразить РЛС раннего предупреждения.',
    ac: ['b52h', 'b47', 'b36', 'b1b', 'f111'], rec: 'b52h', map: 'north', time: 'dawn', weather: 'clear', start: 'air', reward: 3000,
    win: 'РЛС раннего предупреждения уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'C');
      K.unit(g, 'radar', 'red', a, { group: 'ewr', label: 'РЛС раннего предупреждения' });
      K.unit(g, 'radar', 'red', K.off(a, 300, 200), { group: 'ewr', label: 'РЛС раннего предупреждения' });
      K.unit(g, 'radar', 'red', b, { group: 'ewr', label: 'РЛС раннего предупреждения' });
      K.scatter(g, 'aaa', 'red', a, 700, 3, { group: 'ad' });
      K.sams(g, 'red', K.mid(a, b), { group: 'ad2' });
      K.later(g, 60, function () { g.radio('awacs', 'contact'); K.air(g, 'mig25bm', 'red', { at: K.off(a, 15000, -15000), alt: 12000, n: 2, ai: { mode: 'intercept' }, group: 'int' }); });
      K.obj(g, { type: 'destroy', group: 'ewr', text: 'Уничтожить три РЛС' });
      K.obj(g, { type: 'destroy', group: 'int', text: 'Отбиться от перехватчиков (кормовая установка/манёвр)', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'h91a', camp: 'hist', order: 22, name: 'Буря в пустыне: первая ночь', type: 'strike', era: '90s', label: 'hist', side: 'Коалиция (США), январь 1991',
    desc: 'Основано на событиях операции «Буря в пустыне» (1991): удары коалиции по ПВО и узлам связи в первую ночь воздушной кампании. Расположение и состав целей упрощены.',
    ac: ['f15e', 'f16c', 'f117', 'f111', 'tornado', 'fa18e', 'f15c'], rec: 'f15e', map: 'desert', time: 'night', weather: 'clear', start: 'air', reward: 3000,
    win: 'Узел ПВО и связь подавлены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'city'), b = K.P(g, 'A');
      K.town(g, a, 1100, 70, 9);
      K.unit(g, 'cmd', 'red', K.off(a, 1400, 900), { group: 'c3', label: 'Узел управления ПВО' });
      K.unit(g, 'radar', 'red', K.off(a, 1700, 600), { group: 'c3' });
      K.sams(g, 'red', K.off(a, -1500, 1500), { group: 'ad', n: 3, aaa: 4 });
      K.airbase(g, 'red', b, { group: 'abase' });
      K.air(g, 'mig29smt', 'red', { at: b, alt: 3000, n: 2, ai: { mode: 'cap', anchor: V3(b.x, 0, b.z) }, group: 'cap' });
      K.air(g, 'f15c', 'blue', { at: K.toward(K.B(g, 'blue'), a, 9000), alt: 8000, n: 2, ai: { mode: 'cap', anchor: V3(K.mid(a, b).x, 0, K.mid(a, b).z) }, group: 'bcap' });
      K.obj(g, { type: 'destroy', group: 'c3', text: 'Уничтожить узел управления ПВО' });
      K.obj(g, { type: 'destroy', group: 'ad', n: 4, text: 'Подавить ЗРК у города (4)' });
      K.obj(g, { type: 'destroy', group: 'abase', n: 4, text: 'Удар по аэродрому', secondary: true });
      K.obj(g, { type: 'nocity', text: 'Не допускать попаданий по жилым кварталам', secondary: true, c: a, r: 1100 });
      g.mission._cityObj = { c: a, r: 1100 };
    } });

  add({ id: 'h99', camp: 'hist', order: 23, name: 'Балканы: подавление ПВО', type: 'sead', era: '90s', label: 'hist', side: 'НАТО, весна 1999',
    desc: 'Основано на операции НАТО «Союзная сила» (1999). Задача — найти и подавить мобильные ЗРК, которые часто выключают РЛС. Детали упрощены.',
    ac: ['tornadoecr', 'f16c', 'ea18g', 'fa18e', 'f15e', 'm2000'], rec: 'tornadoecr', map: 'north', time: 'day', weather: 'cloudy', start: 'air', reward: 2800,
    win: 'Мобильные ЗРК уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'D'), c = K.P(g, 'B');
      [a, b, c].forEach(function (p, i) { K.unit(g, 'samradar', 'red', p, { group: 'mob', active: i !== 1 }); K.unit(g, 'sam', 'red', K.off(p, 150, 120), { group: 'mob' }); });
      K.scatter(g, 'aaa', 'red', b, 500, 2, { group: 'aaa' });
      g.mission.update = function (g, dt) {
        // РЛС периодически включаются и выключаются
        g.groupAlive('mob').forEach(function (u) { if (u.type === 'samradar') { u.blink = (u.blink || Math.random() * 20) - dt; if (u.blink < 0) { u.active = !u.active; u.blink = u.active ? 25 : 12; } } });
      };
      K.obj(g, { type: 'destroy', group: 'mob', n: 5, text: 'Уничтожить мобильные ЗРК (РЛС мигают — используйте противорадиолокационные ракеты, когда они активны)' });
      K.obj(g, { type: 'destroy', group: 'aaa', text: 'Подавить зенитки', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'h03', camp: 'hist', order: 24, name: 'Ирак: поддержка наступления', type: 'cas', era: '00s', label: 'hist', side: 'Коалиция, март–апрель 2003',
    desc: 'Основано на операциях коалиции в Ираке (2003): непосредственная поддержка продвигающихся сухопутных войск. Сценарий упрощён.',
    ac: ['a10c', 'f16c', 'f15e', 'fa18e', 'av8b', 'b52h'], rec: 'a10c', map: 'desert', time: 'day', weather: 'wind', start: 'air', reward: 2600,
    win: 'Оборона противника прорвана', fail: 'Наступление остановлено',
    build: function (g) {
      var c = K.P(g, 'D');
      K.battle(g, c, { blue: ['tank', 'tank', 'apc', 'apc', 'tank', 'truck'], red: ['artillery', 'artillery', 'tank', 'aaa', 'apc', 'infantry', 'tank', 'artillery', 'bunker'], dir: -0.4, blueFight: 0.9, redFight: 0.8 });
      K.obj(g, { type: 'destroy', group: 'enemy', n: 7, text: 'Уничтожить оборонительные позиции (7)' });
      K.obj(g, { type: 'protect', group: 'friends', min: 3, text: 'Сохранить наступающие подразделения' });
      K.obj(g, { type: 'nofriendly', text: 'Ни одного выстрела по своим', secondary: true });
    } });

  add({ id: 'h15', camp: 'hist', order: 25, name: 'Охрана неба', type: 'intercept', era: '10s', label: 'fic', side: 'Вымышленная операция (2010-е)',
    desc: 'Патрулирование воздушного пространства. Неопознанные дроны и лёгкие самолёты пересекают границу — их нужно опознать и перехватить до охраняемого объекта.',
    ac: ['f16c', 'm2000', 'gripen', 'typhoon', 'mig29smt', 'su27sm', 'j10c', 'f15c'], rec: 'gripen', map: 'med', time: 'day', weather: 'clear', start: 'air', reward: 2200,
    win: 'Все дроны перехвачены', fail: 'Дрон достиг объекта',
    build: function (g) {
      var t = K.P(g, 'city');
      K.unit(g, 'factory', 'blue', t, { group: 'site', label: 'Электростанция' });
      for (var i = 0; i < 6; i++) (function (i) {
        K.later(g, 5 + i * 22, function () {
          var from = K.off(t, Math.sin(i * 1.3) * 30000, Math.cos(i * 1.3) * 30000);
          g.spawnAir('drone', 'red', { pos: V3(from.x, 900 + i * 200, from.z), hdg: K.hdg(from, t), group: 'drones', label: 'Беспилотник', ai: { mode: 'route', route: [{ x: t.x, y: 400, z: t.z, cb: function () { K.flag(g, 'hit', 1); } }] }, opfor: true });
          if (i === 0) g.radioText('awacs', 'Малоразмерная цель пересекла границу. Перехватить.'); else g.radio('awacs', 'contact');
        });
      })(i);
      K.obj(g, { type: 'custom', text: 'Перехватить 6 беспилотников', check: function (g) { return g.groupAll('drones').length >= 6 && !g.groupAlive('drones').length; }, failIf: function (g) { return K.flag(g, 'hit') && 'Беспилотник достиг электростанции'; } });
    } });

  // ---------------- РОССИЯ ----------------
  var RED_US = ['f16c', 'f15c', 'fa18e'];
  add({ id: 'r_int1', camp: 'ru', order: 0, name: 'Срочный перехват', type: 'intercept', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Дежурное звено: с аэродрома на перехват. Группа самолётов нарушает воздушное пространство и идёт к промышленному району.',
    ac: ['su27sm', 'mig29smt', 'su30sm2', 'su35s', 'mig31bm'], rec: 'su27sm', map: 'north', time: 'day', weather: 'cloudy', start: 'runway', reward: 2000,
    win: 'Нарушители уничтожены', fail: 'Цели прорвались к району',
    build: function (g) {
      var t = K.land(g, K.toward(K.B(g, 'blue'), K.P(g, 'D'), 7000));
      K.factory(g, 'blue', t, { group: 'site', ad: false });
      var from = K.toward(t, K.P(g, 'B'), 14000);
      K.raid(g, 'f15e', 'red', from, t, 2, { group: 'intr', alt: 5000, role: 'strike', bombTargets: 'site', label: 'Нарушитель' });
      K.air(g, 'f16c', 'red', { at: K.off(from, 800, 800), alt: 5600, n: 2, ai: { mode: 'escort' }, group: 'esc' }).forEach(function (e) { e.ai.escort = g.groupAll('intr')[0]; });
      K.wing(g, null, 1);
      g.radioText('cmd', 'Тревога! Групповая цель, высота пять тысяч, курс на завод. Перехватить!', 1);
      K.obj(g, { type: 'destroy', group: 'intr', text: 'Уничтожить ударные самолёты' });
      K.obj(g, { type: 'protect', group: 'site', min: 4, text: 'Не допустить разрушения завода' });
      K.obj(g, { type: 'destroy', group: 'esc', text: 'Сбить истребители сопровождения', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'r_int2', camp: 'ru', order: 1, name: 'Последний рубеж', type: 'intercept', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'МиГ-31БМ. На радаре — группа неизвестных самолётов. Поднимитесь на перехват, опознайте противника и не допустите его приближения к защищаемой территории. Помните: часть целей может оказаться гражданской.',
    ac: ['mig31bm', 'mig31k', 'mig25bm', 'su35s', 'su30sm2', 'su27sm'], rec: 'mig31bm', map: 'north', time: 'night', weather: 'clear', start: 'air', reward: 3000,
    win: 'Противник не пересёк рубеж', fail: 'Цель пересекла рубеж или сбит гражданский самолёт',
    build: function (g) {
      var line = K.B(g, 'blue', 18000, -18000);
      K.unit(g, 'radar', 'blue', line, { group: 'post', label: 'Пост ПВО «Рубеж»' });
      var from = K.toward(line, K.B(g, 'red'), 60000);
      g.radioText('awacs', 'Групповая цель, дальность шестьдесят, ответчик не отвечает. Выйти на сближение и опознать.', 1);
      K.raid(g, 'b1b', 'red', from, line, 2, { group: 'bmb', alt: 9000, role: 'cruise', label: 'Неопознанная цель', onTarget: function () { K.flag(g, 'breach', 1); } });
      g.groupAll('bmb').forEach(function (b) { var p = K.toward(line, from, 22000); b.ai.route = [{ x: p.x, y: 9000, z: p.z, cb: function () { K.flag(g, 'breach', 1); } }]; });
      K.air(g, 'f15c', 'red', { at: K.off(from, 2000, 3000), alt: 10000, n: 2, ai: { mode: 'escort' }, group: 'esc', label: 'Неопознанная цель' }).forEach(function (e) { e.ai.escort = g.groupAll('bmb')[0]; });
      var civ = g.spawnAir('kc135', 'neutral', { pos: V3(from.x + 15000, 10500, from.z - 8000), hdg: K.hdg(from, line) + 0.9, group: 'civ', label: 'Гражданский авиалайнер', ai: { mode: 'route', route: [{ x: line.x - 30000, y: 10500, z: line.z + 40000 }] } });
      civ.civilian = true;
      K.obj(g, { type: 'destroy', group: 'bmb', text: 'Уничтожить бомбардировщики до рубежа', failIf: function (g) { return K.flag(g, 'breach') && 'Цель пересекла рубеж'; } });
      K.obj(g, { type: 'custom', text: 'Не атаковать гражданский самолёт', check: function (g) { return g.groupAll('civ')[0].alive && g.missionDoneFlag; }, failIf: function (g) { return !g.groupAll('civ')[0].alive && !g.groupAll('civ')[0].despawned && 'Сбит гражданский самолёт'; }, keepActive: true });
      K.obj(g, { type: 'destroy', group: 'esc', text: 'Уничтожить сопровождение', secondary: true });
    } });

  add({ id: 'r_sup1', camp: 'ru', order: 2, name: 'Хозяева неба', type: 'air', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Расчистка неба перед наступлением: уничтожить два патруля противника и самолёт ДРЛО.',
    ac: ['su27sm', 'mig29smt', 'su30sm2', 'su35s', 'su57', 'mig35'], rec: 'su27sm', map: 'desert', time: 'day', weather: 'clear', start: 'air', reward: 2400,
    win: 'Патрули и самолёт ДРЛО уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'B');
      K.wing(g, null, 1);
      K.air(g, 'f16c', 'red', { at: a, alt: 5000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'p1' });
      K.air(g, 'm2000', 'red', { at: K.mid(a, b), alt: 6000, n: 2, ai: { mode: 'cap', anchor: V3(K.mid(a, b).x, 0, K.mid(a, b).z) }, group: 'p2' });
      g.spawnAir('kc135', 'red', { pos: V3(b.x, 8000, b.z), hdg: 0, group: 'awacs', label: 'Самолёт ДРЛО', ai: { mode: 'orbit', anchor: V3(b.x, 0, b.z), orbitR: 7000, alt: 8000 }, opfor: true, hpMul: 1.5 });
      K.obj(g, { type: 'destroy', group: 'p1', text: 'Уничтожить патруль №1' });
      K.obj(g, { type: 'destroy', group: 'p2', text: 'Уничтожить патруль №2' });
      K.obj(g, { type: 'destroy', group: 'awacs', text: 'Сбить самолёт ДРЛО' });
    } });

  add({ id: 'r_sup2', camp: 'ru', order: 3, name: 'Испытание Су-30СМ2', type: 'air', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Специальное задание на Су-30СМ2: многоцелевой вылет. Сначала сбить пару истребителей, затем уничтожить колонну ЗРК на марше.',
    ac: ['su30sm2'], rec: 'su30sm2', map: 'med', time: 'sunset', weather: 'cloudy', start: 'air', reward: 2800,
    win: 'Обе части задания выполнены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'C');
      K.air(g, 'fa18e', 'red', { at: a, alt: 5000, n: 2, ai: { mode: 'intercept' }, group: 'f' });
      K.convoy(g, 'red', b, K.P(g, 'city'), ['sam', 'truck', 'samradar', 'truck', 'sam'], { group: 'col', speed: 6 });
      K.obj(g, { type: 'destroy', group: 'f', text: 'Сбить пару истребителей' });
      K.obj(g, { type: 'destroy', group: 'col', n: 4, text: 'Уничтожить колонну ЗРК на марше', after: ['o0'] });
      K.landObj(g);
    } });

  add({ id: 'r_esc1', camp: 'ru', order: 4, name: 'Дальний конвой', type: 'escort', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Сопроводить пару Ту-95МС к рубежу пуска крылатых ракет и обратно над океаном.',
    ac: ['su35s', 'su30sm2', 'su27sm', 'mig31bm', 'su57', 'su33'], rec: 'su35s', map: 'pacific', time: 'day', weather: 'clear', start: 'air', reward: 3000,
    win: 'Пуск выполнен, бомбардировщики целы', fail: 'Оба бомбардировщика сбиты',
    escortGroup: 'bears',
    build: function (g) {
      var home = K.B(g, 'blue'), line = K.P(g, 'D'), tgt = K.P(g, 'A');
      K.airbase(g, 'red', tgt, { group: 'tgt' });
      var start = K.toward(line, home, 7000);
      var ps = K.toward(start, home, 700); g.mission.playerStart = { x: ps.x, z: ps.z, alt: 8300, hdg: K.hdg(start, line) };
      var b = K.raid(g, 'tu95ms', 'blue', start, line, 2, { group: 'bears', alt: 8000, role: 'cruise', back: home, label: 'Ту-95МС' });
      b.forEach(function (x) { x.ai.route[0].cb = function (ac) { if (K.flag(g, 'launch')) return; K.flag(g, 'launch', 1); g.radioText('bomber', 'Рубеж пуска. Пуск! Ракеты пошли.'); g.groupAlive('bears').forEach(function (bb) { for (var i = 0; i < 3; i++) { var c = g.spawnAir('cruiseT', 'blue', { pos: bb.pos.clone().add(V3(0, -40, 0)), hdg: K.hdg(bb.pos, tgt), group: 'cm', label: 'Крылатая ракета', ai: { mode: 'cruise', targetGroup: 'tgt', alt: 80 }, dmg: 400, speed: SF.toU(800) }); c.isMissileTarget = true; } }); }; });
      K.later(g, 60, function () { g.radio('awacs', 'contact'); K.air(g, 'fa18e', 'red', { at: K.off(line, 14000, -8000), alt: 7000, n: 2, ai: { mode: 'intercept', targetGroup: 'bears' }, group: 'i1' }); });
      K.later(g, 140, function () { K.air(g, 'f15c', 'red', { at: K.off(line, -10000, -14000), alt: 9000, n: 2, ai: { mode: 'intercept', targetGroup: 'bears' }, group: 'i2' }); });
      K.obj(g, { type: 'custom', text: 'Бомбардировщики выполнили пуск', check: function (g) { return K.flag(g, 'launch'); } });
      K.obj(g, { type: 'protect', group: 'bears', min: 1, text: 'Сохранить хотя бы один Ту-95МС' });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 4, text: 'Крылатые ракеты поразили аэродром', secondary: true });
    } });

  add({ id: 'r_nav0', camp: 'ru', order: 5, name: 'Удар по авианосной группе', type: 'naval', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Уничтожить вражескую авианосную группу. Корабли прикрыты истребителями и сильной ПВО — используйте противокорабельные ракеты с дальней дистанции.',
    ac: ['su24m', 'su30sm2', 'su34', 'su35s', 'tu22m3', 'mig31k', 'su57'], rec: 'su30sm2', map: 'ocean', time: 'day', weather: 'clear', start: 'air', reward: 3400,
    win: 'Авианосец потоплен', fail: 'Потеря самолёта',
    build: function (g) {
      var e = K.P(g, 'A', -6000, 6000);
      K.fleet(g, 'red', e, ['carrier', 'cruiser', 'destroyer', 'destroyer', 'frigate'], { group: 'cvbg', speed: 7, to: K.P(g, 'D') });
      K.air(g, 'fa18e', 'red', { at: K.off(e, 4000, 4000), alt: 6000, n: 2, ai: { mode: 'cap', anchor: V3(e.x, 0, e.z) }, group: 'ecap' });
      K.wing(g, null, 2, { role: 'ship' });
      g.radioText('cmd', 'Авианосная группа в квадрате А. Ведомые атакуют вместе с вами. Т+3 — «атаковать мою цель».', 2);
      K.obj(g, { type: 'custom', text: 'Потопить авианосец', check: function (g) { return g.groupAll('cvbg').filter(function (u) { return u.type === 'carrier'; }).every(function (u) { return !u.alive; }); } });
      K.obj(g, { type: 'destroy', group: 'cvbg', n: 3, text: 'Потопить корабли охранения (3)', secondary: true });
      K.obj(g, { type: 'destroy', group: 'ecap', text: 'Сбить палубный патруль', secondary: true });
    } });

  add({ id: 'r_nav1', camp: 'ru', order: 6, name: 'Северный конвой', type: 'carrier', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Палубный Су-33 охраняет авианосец и десантные корабли, следующие вдоль побережья. Угроза — противокорабельные ракеты и подводная лодка.',
    ac: ['su33', 'mig29smt', 'su27sm', 'su35s', 'su30sm2'], rec: 'su33', map: 'north', time: 'dawn', weather: 'fog', start: 'carrier', reward: 3000,
    win: 'Конвой и авианосец уцелели', fail: 'Авианосец потоплен',
    build: function (g) {
      var c = K.water(g, K.P(g, 'D', -12000, 10000), -40);
      K.fleet(g, 'blue', c, ['carrier', 'landing', 'landing', 'destroyer', 'frigate'], { group: 'conv', speed: 6, hdg: 0.3, carrierName: 'Тяжёлый авианесущий крейсер' });
      var sub = K.unit(g, 'sub', 'red', K.water(g, K.off(c, 4500, 6000), -50), { group: 'sub', hdg: 2, speed: 4 });
      sub.hidden = true;
      K.later(g, 30, function () { g.radioText('carrier', 'Акустики фиксируют подводную лодку к северу! Она всплывает на перископную глубину — атакуйте, пока видна!'); sub.hidden = false; sub.pos.y = 0; K.cruiseSalvo(g, 'red', sub.pos, 'conv', 2, { group: 'sm' }); });
      K.later(g, 75, function () { g.radio('awacs', 'contact'); K.air(g, 'fa18e', 'red', { at: K.toward(c, K.B(g, 'red'), 40000), alt: 600, n: 2, role: 'ship', ai: { mode: 'ship', targetGroup: 'conv' }, group: 'strike' }); });
      K.obj(g, { type: 'protect', group: 'conv', min: 3, text: 'Сохранить минимум 3 корабля конвоя' });
      K.obj(g, { type: 'destroy', group: 'sub', text: 'Уничтожить подводную лодку (бомбы/ракеты по всплывшей лодке)' });
      K.obj(g, { type: 'destroy', group: 'strike', text: 'Сбить ударную группу', hidden: false });
      K.landObj(g, true, 'Посадка на авианосец');
    } });

  add({ id: 'r_def1', camp: 'ru', order: 7, name: 'Оборона аэродрома', type: 'defense', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Противник наносит массированный удар по родному аэродрому. Взлетайте под ударом и отражайте волны.',
    ac: ['mig29smt', 'su27sm', 'mig35', 'su30sm2', 'su35s'], rec: 'mig29smt', map: 'desert', time: 'day', weather: 'clear', start: 'runway', reward: 2600,
    win: 'Аэродром выстоял', fail: 'Аэродром разрушен',
    build: function (g) {
      var b = K.B(g, 'blue');
      K.airbase(g, 'blue', K.off(b, 1500, 900), { group: 'home', ad: false, radar: false });
      K.scatter(g, 'aaa', 'blue', b, 900, 3, { group: 'homead' });
      var from = K.B(g, 'red');
      g.radioText('tower', 'Воздушная тревога! Групповые цели с юго-востока, пятнадцать километров! Взлёт немедленно!', 1);
      K.raid(g, 'f15e', 'red', K.toward(b, from, 42000), K.off(b, 1500, 900), 2, { group: 'w1', alt: 3000, role: 'strike', bombTargets: 'home' });
      K.later(g, 90, function () { K.raid(g, 'tornado', 'red', K.toward(b, K.P(g, 'C'), 40000), K.off(b, 1500, 900), 3, { group: 'w2', alt: 900, role: 'strike', bombTargets: 'home' }); g.radio('awacs', 'contact'); });
      K.later(g, 170, function () { K.air(g, 'f16c', 'red', { at: K.toward(b, from, 30000), alt: 5000, n: 2, ai: { mode: 'intercept' }, group: 'w3' }); g.radioText('awacs', 'Истребители противника идут на зачистку!'); });
      K.obj(g, { type: 'waves', groups: ['w1', 'w2', 'w3'], t: 175, text: 'Отразить три волны налёта' });
      K.obj(g, { type: 'protect', group: 'home', min: 5, text: 'Сохранить объекты аэродрома' });
      K.landObj(g);
    } });

  add({ id: 'hcw1', camp: 'hist', order: 26, name: 'Высотный нарушитель', type: 'intercept', era: 'cw', label: 'alt', side: 'СССР (альтернативная история, 1986)',
    desc: 'Поздняя холодная война. Высотный разведчик идёт на скорости свыше 3 Махов. Альтернативная история: реальные полёты таких разведчиков обходились без перехватов.',
    ac: ['mig25bm', 'mig31bm', 'su27sm', 'mig29smt'], rec: 'mig31bm', map: 'north', time: 'day', weather: 'clear', start: 'air', reward: 2800,
    win: 'Разведчик сбит или вытеснен', fail: 'Разведчик ушёл с данными',
    build: function (g) {
      var from = K.B(g, 'red'), to = K.B(g, 'blue', 4000, -6000), out = K.off(to, -40000, 30000);
      var r = g.spawnAir('recon', 'red', { pos: V3(from.x, 21000, from.z), hdg: K.hdg(from, to), group: 'recon', label: 'Высотный разведчик', ai: { mode: 'route', route: [{ x: to.x, y: 21000, z: to.z }, { x: out.x, y: 21000, z: out.z, cb: function () { K.flag(g, 'gone', 1); } }], cruise: 0.95 }, opfor: true });
      g.mission.playerStart = (function () { var p = K.toward(to, from, 30000); return { x: p.x, z: p.z, alt: 11000, hdg: K.hdg(p, from) }; })();
      g.radioText('awacs', 'Цель высотная, скоростная. Выход на рубеж — передняя полусфера, ракеты большой дальности.', 1);
      K.obj(g, { type: 'destroy', group: 'recon', text: 'Сбить высотный разведчик', failIf: function (g) { return K.flag(g, 'gone') && 'Разведчик ушёл'; } });
    } });

  add({ id: 'r_cas1', camp: 'ru', order: 8, name: 'Грачи над рекой', type: 'cas', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Поддержать переправу. Уничтожить артиллерию и бронетехнику на противоположном берегу, не задев своих.',
    ac: ['su25sm3', 'mig27', 'su24m', 'su34', 'su30sm2'], rec: 'su25sm3', map: 'med', time: 'day', weather: 'cloudy', start: 'air', reward: 2400,
    win: 'Переправа обеспечена', fail: 'Союзники уничтожены',
    build: function (g) {
      var c = K.P(g, 'A');
      K.battle(g, c, { red: ['artillery', 'artillery', 'tank', 'tank', 'apc', 'aaa', 'artillery', 'tank'], dir: 2.2, redFight: 0.9 });
      K.unit(g, 'bridge', 'blue', K.off(c, -200, -100), { group: 'bridge', label: 'Наведённый мост', hdg: 2.2 });
      K.obj(g, { type: 'destroy', group: 'enemy', n: 7, text: 'Уничтожить артиллерию и бронетехнику (7)' });
      K.obj(g, { type: 'protect', group: 'friends', min: 3, text: 'Сохранить подразделения на переправе' });
      K.obj(g, { type: 'protect', group: 'bridge', min: 1, text: 'Не повредить наведённый мост', secondary: true });
      K.obj(g, { type: 'nofriendly', text: 'Не открывать огонь по своим', secondary: true });
    } });

  add({ id: 'r_tac1', camp: 'ru', order: 9, name: 'Ночной склад', type: 'bomb', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Фронтовой бомбардировщик: удар по складам горючего и боеприпасов в предгорьях. Затем — уничтожение моста, по которому идёт снабжение.',
    ac: ['su24m', 'su34', 'tornado', 'su30sm2', 'tu22m3'], rec: 'su24m', map: 'north', time: 'sunset', weather: 'clear', start: 'air', reward: 2600,
    win: 'Склады и мост уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A'), b = K.P(g, 'C');
      K.depots(g, 'red', a, 6, { group: 'dep' });
      K.scatter(g, 'aaa', 'red', a, 600, 3, { group: 'ad' });
      K.unit(g, 'bridge', 'red', b, { group: 'br', hdg: 1 });
      K.sams(g, 'red', K.off(b, 1500, 1500), { group: 'ad2', n: 1 });
      K.obj(g, { type: 'destroy', group: 'dep', n: 5, text: 'Уничтожить склады (5 из 6)' });
      K.obj(g, { type: 'destroy', group: 'br', text: 'Разрушить мост' });
      K.landObj(g);
    } });

  add({ id: 'r_tac2', camp: 'ru', order: 10, name: 'Последний шанс', type: 'special', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Су-34 выполняет удар по командному пункту. После выполнения основной части задания самолёт получает тяжёлые повреждения. Нужно дотянуть до дружественного аэродрома и сесть.',
    ac: ['su34'], rec: 'su34', map: 'desert', time: 'sunset', weather: 'wind', start: 'air', reward: 3600,
    win: 'Цель поражена, самолёт посажен на аэродром', fail: 'Потеря самолёта или катапультирование',
    build: function (g) {
      var a = K.P(g, 'A');
      K.unit(g, 'cmd', 'red', a, { group: 'cp', label: 'Командный пункт' });
      K.unit(g, 'radar', 'red', K.off(a, 200, 180), { group: 'cp' });
      K.scatter(g, 'aaa', 'red', a, 500, 2, { group: 'ad' });
      K.obj(g, { type: 'destroy', group: 'cp', text: 'Уничтожить командный пункт' });
      K.obj(g, { type: 'land', text: 'Дотянуть до аэродрома и посадить самолёт', id: 'land', after: ['o0'] });
      K.obj(g, { type: 'custom', text: 'Посадка с выпущенным шасси (не на брюхо)', secondary: true, check: function (g) { return g.landedAt && g.landedAt.type !== 'belly'; } });
      g.mission.onObjective = function (g, o) {
        if (o.id !== 'o0') return;
        K.later(g, 4, function () {
          var p = g.player; if (!p.alive) return;
          var sam = K.off({ x: p.pos.x, z: p.pos.z }, 2500, 2500);
          g.radioText('self', 'Пуск ЗРК! Ракета на хвосте!');
          K.later(g, 2.5, function () {
            if (!p.alive) return;
            g.fx.explosion(p.pos.clone().addScaledVector(p.fwd, -p.radius), 8);
            p.parts.engine = 38; p.parts.fuel = 30; p.parts.wingL = 55; p.parts.controls = 60; p.parts.gear = 45;
            p.hp = Math.min(p.hp, p.maxHp * 0.35);
            p.fuel = Math.min(p.fuel, p.fuelMax * 0.45);
            g.radio('self', 'engine_hit', 1); g.radio('self', 'fuel_leak', 3);
            g.radioText('cmd', 'Борт 34, вы горите. Ближайший аэродром — ваш, курс на базу. Держите высоту, не форсируйте двигатель.', 6);
            SF.HUD.flash('ТЯЖЁЛЫЕ ПОВРЕЖДЕНИЯ', '#ff4040');
            K.later(g, 30, function () { g.radio('awacs', 'contact'); K.air(g, 'f16c', 'red', { at: K.toward(K.B(g, 'red'), p.pos, 9000), alt: 3000, n: 2, ai: { mode: 'intercept' }, group: 'chase' }); K.air(g, 'mig29smt', 'blue', { at: K.toward(K.B(g, 'blue'), p.pos, 6000), alt: 3500, n: 2, ai: { mode: 'escort' }, group: 'help', label: 'МиГ-29 «Помощь»' }).forEach(function (h) { h.ai.escort = p; }); g.radioText('wing', 'Видим вас! Прикроем от перехватчиков.', 3); });
          });
        });
      };
    } });

  add({ id: 'rb1', camp: 'ru', order: 11, name: 'Крылатый удар', type: 'bomb', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Ту-95МС выходит на рубеж и выпускает крылатые ракеты по аэродрому. Затем — уход от перехватчиков с прикрытием.',
    ac: ['tu95ms', 'tu160m', 'tu22m3', 'pakda'], rec: 'tu95ms', map: 'ocean', time: 'day', weather: 'clear', start: 'air', reward: 2800,
    win: 'Аэродром поражён ракетами', fail: 'Потеря самолёта',
    build: function (g) {
      var t = K.P(g, 'A');
      K.airbase(g, 'red', t, { group: 'tgt' });
      K.air(g, 'su35s', 'blue', { at: K.B(g, 'blue', 2000, -2000), alt: 8500, n: 2, ai: { mode: 'escort' }, group: 'esc' }).forEach(function (e) { e.ai.escort = g.player; });
      K.later(g, 100, function () { g.radio('awacs', 'contact'); K.air(g, 'f15c', 'red', { at: K.toward(t, g.player.pos, 12000), alt: 9000, n: 2, ai: { mode: 'intercept' }, group: 'int' }); });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 5, text: 'Поразить аэродром крылатыми ракетами (5 объектов)' });
      K.obj(g, { type: 'landOrSurvive', text: 'Вернуться к своей базе', secondary: true, id: 'land' });
      g.hint('Выберите крылатые ракеты, захватите объект (R) и пускайте (Enter) с дальности до 500+ км');
    } });

  add({ id: 'rb2', camp: 'ru', order: 12, name: 'Северный шторм', type: 'naval', era: 'mod', label: 'fic', side: 'Россия (вымышленная операция)',
    desc: 'Ту-22М3 атакует корабельную группу противокорабельными ракетами в сильный шторм. Видимость плохая, корабельные ЗРК опасны.',
    ac: ['tu22m3', 'tu160m', 'su34', 'su30sm2', 'mig31k'], rec: 'tu22m3', map: 'north', time: 'day', weather: 'storm', start: 'air', reward: 3200,
    win: 'Потоплено 3 корабля', fail: 'Потеря самолёта',
    build: function (g) {
      var e = K.water(g, K.P(g, 'B', 0, -10000), -40);
      K.fleet(g, 'red', e, ['cruiser', 'destroyer', 'landing', 'transport', 'frigate'], { group: 'fleet', speed: 8, to: K.P(g, 'D') });
      K.wing(g, null, 1, { role: 'ship' });
      K.obj(g, { type: 'destroy', group: 'fleet', n: 3, text: 'Потопить 3 корабля' });
      K.obj(g, { type: 'destroy', group: 'fleet', text: 'Уничтожить всю группу', secondary: true });
      K.landObj(g);
    } });

  add({ id: 'rb3', camp: 'ru', order: 13, name: 'Глубокий удар', type: 'bomb', era: 'mod', label: 'fic', side: 'ВКС России (вымышленная операция)',
    desc: 'Ту-160М выполняет дальнюю стратегическую операцию: дозаправка в воздухе по пути, удар по удалённой военной базе и возвращение на свой аэродром.',
    ac: ['tu160m', 'tu95ms', 'tu22m3', 'pakda', 'm50'], rec: 'tu160m', map: 'pacific', time: 'night', weather: 'clear', start: 'runway', reward: 4200,
    win: 'База поражена и самолёт вернулся', fail: 'Потеря самолёта',
    build: function (g) {
      var t = K.land(g, K.toward(K.B(g, 'blue'), K.B(g, 'red'), 10000));
      K.airbase(g, 'red', t, { group: 'tgt' });
      K.unit(g, 'cmd', 'red', K.off(t, 1200, -800), { group: 'tgt' });
      K.sams(g, 'red', K.off(t, -2500, 2500), { group: 'ad', long: true });
      K.tanker(g, 'blue', K.mid(K.B(g, 'blue'), t, 0.3), { type: 'il78', label: 'Ил-78М', alt: 6000 });
      g.player.fuel = g.player.fuelMax * 0.55;
      g.radioText('tanker', 'Ил-78 на кругу в квадрате дозаправки, высота шесть тысяч. Подходите сзади к конусу и уравнивайте скорость.', 6);
      K.obj(g, { type: 'refuel', text: 'Дозаправиться от Ил-78 (держите позицию у конуса)', t: 12 });
      K.obj(g, { type: 'destroy', group: 'tgt', n: 6, text: 'Поразить военную базу (6 объектов)' });
      K.obj(g, { type: 'land', text: 'Вернуться и сесть на свой аэродром', id: 'land' });
      K.later(g, 200, function () { g.radio('awacs', 'contact'); K.air(g, 'f15c', 'red', { at: K.toward(t, g.player.pos, 15000), alt: 9000, n: 2, ai: { mode: 'intercept' }, group: 'int' }); });
    } });

  // ---------------- ЕВРОПА ----------------
  add({ id: 'e_def1', camp: 'eu', order: 0, name: 'Шведский щит', type: 'defense', era: 'mod', label: 'fic', side: 'Европа (вымышленная операция)',
    desc: 'Защита военно-морской базы на побережье от налёта. Малый, быстрый, манёвренный — используйте высоту и ракеты ближнего боя.',
    ac: ['m2000', 'gripen', 'typhoon', 'rafale', 'f16c'], rec: 'm2000', map: 'north', time: 'day', weather: 'cloudy', start: 'runway', reward: 2200,
    win: 'База уцелела', fail: 'База разрушена',
    build: function (g) {
      var p = K.B(g, 'blue', 6000, -8000);
      K.port(g, 'blue', p, { group: 'nbase', ships: ['frigate', 'destroyer'], shipGroup: 'nbase', ad: false });
      var from = K.B(g, 'red');
      K.later(g, 20, function () { g.radio('awacs', 'contact'); K.raid(g, 'su24m', 'red', K.toward(p, from, 38000), p, 2, { group: 'w1', alt: 1200, role: 'strike', bombTargets: 'nbase' }); });
      K.later(g, 110, function () { K.air(g, 'su27sm', 'red', { at: K.toward(p, from, 30000), alt: 5000, n: 2, ai: { mode: 'intercept' }, group: 'w2' }); K.raid(g, 'su34', 'red', K.toward(p, K.P(g, 'C'), 36000), p, 2, { group: 'w2b', alt: 2500, role: 'strike', bombTargets: 'nbase' }); });
      K.obj(g, { type: 'waves', groups: ['w1', 'w2', 'w2b'], t: 115, text: 'Отразить налёт' });
      K.obj(g, { type: 'protect', group: 'nbase', min: 5, text: 'Сохранить базу' });
      K.landObj(g);
    } });

  add({ id: 'e_int1', camp: 'eu', order: 1, name: 'Дежурство QRA', type: 'intercept', era: '10s', label: 'fic', side: 'Европа (вымышленная операция)',
    desc: 'Дежурная пара: быстрый взлёт и перехват групповой цели над морем. Две цели — бомбардировщики, одна — гражданский борт с выключенным ответчиком.',
    ac: ['m2000', 'gripen', 'typhoon', 'rafale', 'tornado'], rec: 'm2000', map: 'med', time: 'dawn', weather: 'clear', start: 'runway', reward: 2400,
    win: 'Бомбардировщики сбиты, гражданский борт цел', fail: 'Сбит гражданский самолёт или прорыв',
    build: function (g) {
      var home = K.B(g, 'blue'), from = K.water(g, K.P(g, 'B'), -30);
      var tgt = K.land(g, K.toward(home, K.P(g, 'city'), 7000));
      from = K.toward(tgt, from, 14000);
      K.unit(g, 'factory', 'blue', tgt, { group: 'site', label: 'Порт и НПЗ' });
      K.raid(g, 'tu22m3', 'red', from, tgt, 2, { group: 'bmb', alt: 7000, role: 'bomber', bombTargets: 'site' });
      var civ = g.spawnAir('kc135', 'neutral', { pos: V3(from.x - 6000, 9000, from.z + 5000), hdg: K.hdg(from, home), group: 'civ', label: 'Гражданский борт', ai: { mode: 'route', route: [{ x: home.x, y: 9000, z: home.z }] } });
      civ.civilian = true;
      K.obj(g, { type: 'destroy', group: 'bmb', text: 'Перехватить бомбардировщики' });
      K.obj(g, { type: 'protect', group: 'site', min: 1, text: 'Сохранить НПЗ' });
      K.obj(g, { type: 'custom', text: 'Не сбивать гражданский борт', check: function (g) { return g.missionDoneFlag; }, failIf: function (g) { var c = g.groupAll('civ')[0]; return !c.alive && !c.despawned && 'Сбит гражданский самолёт'; }, keepActive: true });
      K.landObj(g);
    } });

  add({ id: 'e_sup1', camp: 'eu', order: 2, name: 'Европейский рассвет', type: 'air', era: 'mod', label: 'fic', side: 'Европа (вымышленная операция)',
    desc: 'Крупное воздушное сражение: две пары союзников против трёх групп противника. Обеспечьте превосходство в воздухе.',
    ac: ['typhoon', 'rafale', 'gripen', 'm2000', 'rafalem'], rec: 'typhoon', map: 'north', time: 'dawn', weather: 'clear', start: 'air', reward: 3000,
    win: 'Противник уничтожен', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'D'), b = K.P(g, 'A'), c = K.P(g, 'B');
      K.wing(g, null, 1);
      K.air(g, 'gripen', 'blue', { at: K.B(g, 'blue', 4000, -2000), alt: 6000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'allies' });
      K.air(g, 'su35s', 'red', { at: b, alt: 7000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'e1' });
      K.air(g, 'mig29smt', 'red', { at: c, alt: 4000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'e2' });
      K.later(g, 80, function () { K.air(g, 'su30sm2', 'red', { at: K.off(b, 6000, -6000), alt: 8000, n: 2, ai: { mode: 'intercept' }, group: 'e3' }); g.radio('awacs', 'contact'); });
      K.obj(g, { type: 'waves', groups: ['e1', 'e2', 'e3'], t: 85, text: 'Уничтожить три группы противника' });
      K.obj(g, { type: 'protect', group: 'allies', min: 2, text: 'Сохранить союзное звено', secondary: true });
    } });

  add({ id: 'e_nav1', camp: 'eu', order: 3, name: 'Средиземноморский щит', type: 'naval', era: 'mod', label: 'fic', side: 'Европа (вымышленная операция)',
    desc: 'Rafale с ракетами Exocet атакует десантное соединение, идущее к побережью. Перехватите десант до высадки.',
    ac: ['rafale', 'rafalem', 'typhoon', 'tornado', 'm2000', 'gripen'], rec: 'rafale', map: 'med', time: 'day', weather: 'clear', start: 'air', reward: 3000,
    win: 'Десантные корабли потоплены', fail: 'Десант высадился',
    build: function (g) {
      var e = K.water(g, K.P(g, 'C'), -40), beach = K.P(g, 'A');
      g.mission.playerStart = (function () { var q = K.toward(e, K.B(g, 'blue'), 9000); return { x: q.x, z: q.z, alt: 3000, hdg: K.hdg(q, e) }; })();
      var f = K.fleet(g, 'red', e, ['landing', 'landing', 'destroyer', 'frigate', 'landing'], { group: 'amph', speed: 9, to: beach });
      f.forEach(function (s) { if (s.type === 'landing') s.onArrive = function () { K.flag(g, 'landed', 1); }; });
      g.groupAll('amph').forEach(function (s) { if (s.type === 'landing') { s.group = 'amph'; } });
      K.wing(g, null, 1, { role: 'ship' });
      K.later(g, 60, function () { K.air(g, 'mig29smt', 'red', { at: K.off(e, 5000, 5000), alt: 5000, n: 2, ai: { mode: 'intercept' }, group: 'cap' }); g.radio('awacs', 'contact'); });
      K.obj(g, { type: 'custom', text: 'Потопить три десантных корабля', check: function (g) { return g.groupAll('amph').filter(function (s) { return s.type === 'landing'; }).every(function (s) { return !s.alive; }); }, failIf: function (g) { return K.flag(g, 'landed') && 'Десант высадился'; } });
      K.obj(g, { type: 'destroy', group: 'amph', text: 'Потопить корабли охранения', secondary: true });
    } });

  add({ id: 'e_str1', camp: 'eu', order: 4, name: 'Взлётная полоса', type: 'bomb', era: '90s', label: 'fic', side: 'Европа (вымышленная операция)',
    desc: 'Tornado IDS на сверхмалой высоте: вывести из строя аэродром противника — укрытия, стоянки и топливо. Плотная зенитная оборона.',
    ac: ['tornado', 'tornadoecr', 'rafale', 'typhoon', 'm2000', 'gripen'], rec: 'tornado', map: 'north', time: 'night', weather: 'rain', start: 'air', reward: 3000,
    win: 'Аэродром выведен из строя', fail: 'Потеря самолёта',
    build: function (g) {
      var b = K.B(g, 'red');
      K.airbase(g, 'red', K.off(b, 1200, 900), { group: 'abase', parked: 6 });
      K.scatter(g, 'aaa', 'red', b, 1400, 5, { group: 'flak' });
      K.later(g, 40, function () { K.air(g, 'mig29smt', 'red', { at: b, alt: 600, n: 2, ai: { mode: 'intercept' }, group: 'qra' }); });
      K.obj(g, { type: 'destroy', group: 'abase', n: 8, text: 'Уничтожить 8 объектов аэродрома' });
      K.obj(g, { type: 'destroy', group: 'flak', n: 3, text: 'Подавить зенитные установки', secondary: true });
      K.landObj(g);
    } });

  // ---------------- КИТАЙ ----------------
  add({ id: 'c_int1', camp: 'cn', order: 0, name: 'Перехват над морем', type: 'intercept', era: 'mod', label: 'fic', side: 'Китай (вымышленная операция)',
    desc: 'J-10C перехватывает группу разведчиков и истребителей над морем у островов.',
    ac: ['j10c', 'j16', 'j20', 'j35a'], rec: 'j10c', map: 'pacific', time: 'day', weather: 'cloudy', start: 'air', reward: 2400,
    win: 'Нарушители уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'D');
      g.spawnAir('kc135', 'red', { pos: V3(a.x + 20000, 9000, a.z - 10000), hdg: -1, group: 'recon', label: 'Самолёт-разведчик', ai: { mode: 'orbit', anchor: V3(a.x + 15000, 0, a.z - 8000), orbitR: 8000, alt: 9000 }, opfor: true });
      K.air(g, 'fa18e', 'red', { at: K.off(a, 18000, -6000), alt: 7000, n: 2, ai: { mode: 'escort' }, group: 'esc' }).forEach(function (e) { e.ai.escort = g.groupAll('recon')[0]; });
      K.wing(g, null, 1);
      K.obj(g, { type: 'destroy', group: 'recon', text: 'Сбить самолёт-разведчик' });
      K.obj(g, { type: 'destroy', group: 'esc', text: 'Сбить сопровождение' });
    } });

  add({ id: 'c_sup1', camp: 'cn', order: 1, name: 'Невидимый удар', type: 'air', era: 'mod', label: 'fic', side: 'Китай (вымышленная операция)',
    desc: 'J-20 — малозаметный перехватчик. Уничтожить самолёт ДРЛО и заправщик противника, глубоко в его зоне патрулирования.',
    ac: ['j20', 'j16', 'j10c', 'j35a'], rec: 'j20', map: 'pacific', time: 'night', weather: 'clear', start: 'air', reward: 3000,
    win: 'ДРЛО и заправщик сбиты', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'B');
      g.spawnAir('kc135', 'red', { pos: V3(a.x, 9000, a.z), hdg: 0, group: 'hv', label: 'Самолёт ДРЛО', ai: { mode: 'orbit', anchor: V3(a.x, 0, a.z), orbitR: 7000, alt: 9000 }, opfor: true });
      g.spawnAir('kc135', 'red', { pos: V3(a.x + 8000, 7000, a.z + 6000), hdg: 2, group: 'hv', label: 'Заправщик', ai: { mode: 'orbit', anchor: V3(a.x + 8000, 0, a.z + 6000), orbitR: 6000, alt: 7000 }, opfor: true });
      K.air(g, 'f15c', 'red', { at: K.off(a, -5000, 5000), alt: 9000, n: 2, ai: { mode: 'cap', anchor: V3(a.x, 0, a.z) }, group: 'cap' });
      K.obj(g, { type: 'destroy', group: 'hv', text: 'Сбить самолёт ДРЛО и заправщик' });
      K.obj(g, { type: 'destroy', group: 'cap', text: 'Уничтожить патруль', secondary: true });
    } });

  add({ id: 'c_nav1', camp: 'cn', order: 2, name: 'Атолл', type: 'naval', era: 'mod', label: 'fic', side: 'Китай (вымышленная операция)',
    desc: 'J-16 с противокорабельными ракетами: атаковать корабельную группу и пункт снабжения на атолле.',
    ac: ['j16', 'j10c', 'j20', 'j35a'], rec: 'j16', map: 'pacific', time: 'sunset', weather: 'clear', start: 'air', reward: 3000,
    win: 'Корабли и пункт снабжения уничтожены', fail: 'Потеря самолёта',
    build: function (g) {
      var a = K.P(g, 'A');
      K.depots(g, 'red', a, 3, { group: 'sup' });
      K.scatter(g, 'aaa', 'red', a, 500, 2, { group: 'ad' });
      K.fleet(g, 'red', K.off(a, 5000, 5000), ['destroyer', 'frigate', 'transport'], { group: 'ships', speed: 6, hdg: 1 });
      K.wing(g, null, 1, { role: 'ship' });
      K.obj(g, { type: 'destroy', group: 'ships', n: 2, text: 'Потопить 2 корабля' });
      K.obj(g, { type: 'destroy', group: 'sup', text: 'Уничтожить пункт снабжения' });
      K.landObj(g);
    } });

  // ---------------- ДРУГИЕ СТРАНЫ ----------------
  add({ id: 'x_tr', camp: 'other', order: 0, name: 'Анатолийский щит', type: 'defense', era: 'mod', label: 'fic', side: 'Турция (вымышленная операция)',
    desc: 'F-16C отражает налёт беспилотников и ударных самолётов на военную базу в горах.',
    ac: ['f16c', 'f15c', 'm2000'], rec: 'f16c', map: 'desert', time: 'day', weather: 'clear', start: 'runway', reward: 2600,
    win: 'Налёт отражён', fail: 'База разрушена',
    build: function (g) {
      var b = K.B(g, 'blue', 2000, -3000);
      K.depots(g, 'blue', b, 5, { group: 'base' });
      for (var i = 0; i < 5; i++) (function (i) { K.later(g, 15 + i * 12, function () { var f = K.off(b, 25000 * Math.sin(0.5 + i * 0.3), -25000 * Math.cos(0.5 + i * 0.3)); g.spawnAir('drone', 'red', { pos: V3(f.x, 1500, f.z), hdg: K.hdg(f, b), group: 'drones', label: 'Ударный БПЛА', ai: { mode: 'strike', targetGroup: 'base' }, role: 'strike', opfor: true }); }); })(i);
      K.later(g, 90, function () { K.raid(g, 'su24m', 'red', K.toward(b, K.B(g, 'red'), 35000), b, 2, { group: 'jets', alt: 1500, role: 'strike', bombTargets: 'base' }); g.radio('awacs', 'contact'); });
      K.obj(g, { type: 'custom', text: 'Уничтожить ударные БПЛА', check: function (g) { return g.groupAll('drones').length >= 5 && !g.groupAlive('drones').length; } });
      K.obj(g, { type: 'waves', groups: ['jets'], t: 95, text: 'Уничтожить ударные самолёты' });
      K.obj(g, { type: 'protect', group: 'base', min: 3, text: 'Сохранить склады базы' });
    } });

  add({ id: 'x_jp', camp: 'other', order: 1, name: 'Морской барьер', type: 'naval', era: 'mod', label: 'fic', side: 'Япония (вымышленная операция)',
    desc: 'Перехват групповой цели и удар по десантному отряду у побережья. Вылет на F-15/F-16 — по итогам откроется Mitsubishi F-2.',
    ac: ['f15c', 'f16c', 'fa18e', 'f35a'], rec: 'f16c', map: 'ocean', time: 'day', weather: 'rain', start: 'air', reward: 2800,
    win: 'Десант потоплен', fail: 'Потеря самолёта',
    build: function (g) {
      var e = K.water(g, K.P(g, 'C'), -40);
      K.fleet(g, 'red', e, ['landing', 'landing', 'frigate'], { group: 'amph', speed: 7, to: K.P(g, 'D') });
      K.air(g, 'su30sm2', 'red', { at: K.off(e, -3000, 3000), alt: 5000, n: 2, ai: { mode: 'cap', anchor: V3(e.x, 0, e.z) }, group: 'cap' });
      K.obj(g, { type: 'destroy', group: 'cap', text: 'Сбить прикрытие' });
      K.obj(g, { type: 'destroy', group: 'amph', n: 2, text: 'Потопить десантные корабли (2)' });
    } });

  add({ id: 'x_kr', camp: 'other', order: 2, name: 'Горный перевал', type: 'cas', era: 'mod', label: 'fic', side: 'Южная Корея (вымышленная операция)',
    desc: 'Уничтожить артиллерийские позиции в горах, обстреливающие союзные подразделения. Прикрытие — ЗРК малой дальности.',
    ac: ['f16c', 'f15e', 'fa18e', 'a10c'], rec: 'f15e', map: 'north', time: 'day', weather: 'cloudy', start: 'air', reward: 2800,
    win: 'Артиллерия уничтожена', fail: 'Союзники уничтожены',
    build: function (g) {
      var c = K.P(g, 'D');
      K.scatter(g, 'artillery', 'red', K.off(c, 1800, 1200), 400, 5, { group: 'arty', fight: 0.6, fightRange: 3000 });
      K.scatter(g, 'infantry', 'blue', c, 250, 4, { group: 'friends', hpMul: 4 });
      K.sams(g, 'red', K.off(c, 2600, 2000), { group: 'ad', n: 1 });
      K.obj(g, { type: 'destroy', group: 'arty', text: 'Уничтожить артиллерию (5)' });
      K.obj(g, { type: 'protect', group: 'friends', min: 2, text: 'Сохранить союзные подразделения' });
      K.obj(g, { type: 'nofriendly', text: 'Не задеть своих', secondary: true });
    } });

  add({ id: 'x_il', camp: 'other', order: 3, name: 'Дальний рейд', type: 'strike', era: 'mod', label: 'fic', side: 'Израиль (вымышленная операция)',
    desc: 'Дальний удар по объекту с бункерами. Маршрут длинный — топливо ограничено, по пути возможна дозаправка.',
    ac: ['f16c', 'f15e', 'f15c', 'f35a'], rec: 'f15e', map: 'desert', time: 'night', weather: 'clear', start: 'air', reward: 3200,
    win: 'Объект уничтожен', fail: 'Потеря самолёта',
    build: function (g) {
      var t = K.P(g, 'C');
      K.unit(g, 'bunker', 'red', t, { group: 'tgt', label: 'Подземный объект' });
      K.unit(g, 'bunker', 'red', K.off(t, 220, 140), { group: 'tgt', label: 'Подземный объект' });
      K.sams(g, 'red', K.off(t, 1800, -1500), { group: 'ad', long: true });
      K.tanker(g, 'blue', K.mid(K.B(g, 'blue'), t, 0.4), { alt: 6000 });
      g.player.fuel = g.player.fuelMax * 0.6;
      K.obj(g, { type: 'destroy', group: 'tgt', text: 'Уничтожить подземный объект' });
      K.obj(g, { type: 'refuel', text: 'Дозаправиться в воздухе', secondary: true, t: 8 });
      K.landObj(g);
    } });

  // ---------------- СПЕЦИАЛЬНЫЕ ----------------
  add({ id: 'exp1', camp: 'special', order: 0, name: 'Испытательный полёт', type: 'special', era: 'mod', label: 'fic', side: 'Испытания',
    desc: 'Испытание самолёта: пройти кольца маршрута за отведённое время. Проверка скорости, манёвренности и управления двигателем.',
    ac: null, rec: 'f16c', map: 'ocean', time: 'day', weather: 'clear', start: 'air', reward: 1500,
    win: 'Все контрольные точки пройдены за 6 минут', fail: 'Время истекло',
    build: function (g) {
      var p = g.player, b = K.B(g, 'blue');
      var pts = [];
      for (var i = 0; i < 6; i++) pts.push({ x: b.x + Math.sin(i * 1.05 + 0.3) * 9000 + 6000, z: b.z - Math.cos(i * 1.05 + 0.3) * 9000 - 6000, y: 900 + (i % 3) * 700 });
      g.checkpoints = pts; g.cpIdx = 0;
      g.mission.playerStart = { x: b.x, z: b.z, alt: 1500, hdg: K.hdg(b, pts[0]) };
      K.obj(g, { type: 'custom', text: 'Пройти 6 контрольных точек (ромбы)', check: function (g) { return g.cpIdx >= 6; }, failIf: function (g) { return g.time > 360 && g.cpIdx < 6 && 'Время истекло'; } });
      K.obj(g, { type: 'custom', text: 'Уложиться в 3 минуты', secondary: true, check: function (g) { return g.cpIdx >= 6 && g.time < 180; }, failIf: function (g) { return g.time >= 180 && g.cpIdx < 6; } });
    },
    update: function (g) {
      var cp = g.checkpoints[g.cpIdx]; if (!cp) return;
      if (g.player.pos.distanceTo(V3(cp.x, cp.y, cp.z)) < 350) { g.cpIdx++; SF.Audio.beep(1500, 0.1, 0.15); g.hint('Контрольная точка ' + g.cpIdx + '/6'); }
    } });

  add({ id: 'bb1', camp: 'special', order: 1, name: 'Большое сражение', type: 'battle', era: 'mod', label: 'fic', side: 'Вымышленная операция',
    desc: 'Масштабная комбинированная операция: бомбардировщики, истребители, штурмовики и флот с обеих сторон. Выберите роль сами.',
    ac: null, rec: 'f15c', map: 'med', time: 'day', weather: 'cloudy', start: 'air', reward: 4000,
    win: 'Ударные силы противника разбиты', fail: 'Потеря самолёта или поражение',
    build: function (g) {
      var a = K.P(g, 'A'), c = K.P(g, 'city'), port = K.P(g, 'port');
      K.battle(g, c, { dir: 0.8 });
      K.port(g, 'red', port, { group: 'eport' });
      K.fleet(g, 'blue', K.P(g, 'C'), ['carrier', 'cruiser', 'destroyer'], { group: 'bfleet', speed: 6, hdg: 2 });
      K.raid(g, 'b52h', 'blue', K.B(g, 'blue', 3000, -3000), port, 3, { group: 'bmb', bombTargets: 'eport', alt: 7000, back: K.B(g, 'blue') });
      K.air(g, 'f15c', 'blue', { at: K.B(g, 'blue', 4000, -2000), alt: 7500, n: 2, ai: { mode: 'escort' }, group: 'besc' }).forEach(function (e) { e.ai.escort = g.groupAll('bmb')[0]; });
      K.air(g, 'a10c', 'blue', { at: K.toward(c, K.B(g, 'blue'), 9000), alt: 1500, n: 2, role: 'strike', ai: { mode: 'strike', targetGroup: 'enemy' }, group: 'cas' });
      K.air(g, 'su35s', 'red', { at: a, alt: 7000, n: 2, ai: { mode: 'intercept', targetGroup: 'bmb' }, group: 'r1' });
      K.air(g, 'su30sm2', 'red', { at: K.off(a, 4000, 4000), alt: 6000, n: 2, ai: { mode: 'cap', anchor: V3(c.x, 0, c.z) }, group: 'r2' });
      K.later(g, 90, function () { K.air(g, 'tu22m3', 'red', { at: K.toward(K.P(g, 'C'), K.B(g, 'red'), 40000), alt: 6000, n: 2, role: 'ship', ai: { mode: 'ship', targetGroup: 'bfleet' }, group: 'r3' }); g.radioText('awacs', 'Ракетоносцы противника идут на наш флот!'); });
      K.obj(g, { type: 'destroy', group: 'enemy', n: 6, text: 'Наземные силы противника разбиты' });
      K.obj(g, { type: 'destroy', group: 'eport', n: 4, text: 'Порт противника поражён' });
      K.obj(g, { type: 'protect', group: 'bfleet', min: 2, text: 'Флот уцелел' });
      K.obj(g, { type: 'kills', n: 3, text: 'Лично сбить 3 самолёта', secondary: true });
    } });

  add({ id: 'free', camp: 'free', order: 0, name: 'Свободный полёт', type: 'free', era: 'mod', label: 'fic', side: '—',
    desc: 'Изучение самолётов и тренировки: без задач и противников. Учебные мишени и заправщик на кругу.',
    ac: null, rec: 'f16c', map: 'ocean', time: 'day', weather: 'clear', start: 'runway', reward: 0, free: true,
    win: '—', fail: '—',
    build: function (g) {
      var b = K.B(g, 'blue'), t = K.toward(b, K.B(g, 'red'), 15000);
      var l = K.land(g, t);
      K.scatter(g, 'truck', 'red', l, 300, 4, { group: 'targets', label: 'Учебная мишень' });
      K.scatter(g, 'tank', 'red', K.off(l, 500, 0), 300, 3, { group: 'targets', label: 'Учебная мишень' });
      K.tanker(g, 'blue', K.toward(b, K.B(g, 'red'), 8000), { alt: 4500 });
      if (g.mission.freeCarrier) K.fleet(g, 'blue', K.water(g, K.off(b, 6000, -6000), -40), ['carrier', 'destroyer'], { group: 'cvn', speed: 5, hdg: 0.5 });
      g.infiniteFuel = !!g.mission.freeFuel;
      K.obj(g, { type: 'custom', text: 'Свободный полёт: Backspace — завершить', secondary: true, check: function () { return false; } });
    } });

  SF.MISSIONS = M;
  SF.MISSION = {}; M.forEach(function (m) { SF.MISSION[m.id] = m; });
  SF.CAMPS = { us: 'США', ru: 'Россия', eu: 'Европа', cn: 'Китай', other: 'Турция · Япония · Корея · Израиль', hist: 'Исторические', special: 'Специальные', free: 'Свободный полёт' };
  SF.MTYPES = { strike: 'Удар по наземным целям', bomb: 'Бомбардировка', escort: 'Сопровождение', air: 'Воздушный бой', intercept: 'Перехват', cas: 'Штурмовая поддержка', naval: 'Морская операция', carrier: 'Палубная операция', defense: 'Оборона', sead: 'Подавление ПВО', special: 'Специальное задание', battle: 'Большое сражение', free: 'Свободный полёт' };
  SF.ERAS = { cw: 'Поздняя холодная война', '90s': '1990-е', '00s': '2000-е', '10s': '2010-е', mod: 'Современность' };
  SF.LABELS = { hist: 'Исторический сценарий', alt: 'Альтернативная история', fic: 'Вымышленная операция' };
  SF.TIME_NAMES = { day: 'День', sunset: 'Закат', night: 'Ночь', dawn: 'Рассвет' };
  SF.WEATHER_NAMES = { clear: 'Ясно', cloudy: 'Облачно', rain: 'Дождь', storm: 'Гроза', fog: 'Туман', wind: 'Сильный ветер' };

  // ================= ПРОВЕРКА ЦЕЛЕЙ =================
  SF.Missions = {
    // доступность миссии: предыдущая по порядку в кампании пройдена
    available: function (m) {
      if (SF.TEST) return true;
      if (m.camp === 'free' || m.camp === 'special' || m.camp === 'hist') return true;
      if (m.bonus) return true;
      var prev = M.filter(function (x) { return x.camp === m.camp && x.order < m.order && !x.bonus; }).sort(function (a, b) { return b.order - a.order; })[0];
      return !prev || SF.Save.missionDone(prev.id) || SF.Save.missionDone(m.id);
    },
    aircraftFor: function (m) {
      var list = m.ac ? m.ac.slice() : SF.AIRCRAFT.map(function (a) { return a.id; });
      return list.filter(function (id) { return SF.AC[id]; });
    },
    unlocksOf: function (m) { return SF.AIRCRAFT.filter(function (a) { return a.unlock === m.id; }); },
    evaluate: function (g) {
      var p = g.player, objs = g.objectives, self = this;
      if (!p.grounded) g.hasFlown = true;
      var landedNow = g.hasFlown && p.alive && p.grounded && p.speed < 4 && !p.belly && (p.onCarrier || g.world.onRunway(p.pos.x, p.pos.z));
      var landedHome = landedNow && (p.onCarrier ? p.onCarrier.side === 'blue' : this.nearBlueRunway(g, p));
      if (landedHome && !g.landedAt) { g.landedAt = { type: p.onCarrier ? 'carrier' : 'runway', time: g.time }; }
      if (!landedNow && g.landedAt && g.landedAt.type !== 'belly') g.landedAt = null;
      var doneIds = {};
      objs.forEach(function (o) { if (o.state === 'done') doneIds[o.id] = 1; });
      objs.forEach(function (o) {
        if (o.state !== 'active' && !(o.keepActive && o.state === 'done')) return;
        if (o.after && !o.after.every(function (id) { return doneIds[id]; })) return;
        var r = self.check(g, o, landedHome);
        if (r === 'done' && o.state !== 'done') { o.state = 'done'; doneIds[o.id] = 1; SF.HUD.objective((o.primary ? '✔ ' : '★ ') + o.text); if (o.primary && objs.some(function (x) { return x.primary && x.state === 'active' && x !== o; })) g.radio('cmd', 'obj', 0.5); if (g.mission.onObjective) g.mission.onObjective(g, o); }
        else if (r && r !== 'done') { o.state = 'failed'; o.failText = r === true ? o.text : r; if (o.primary) g.missionFail(typeof r === 'string' ? r : 'Задача провалена: ' + o.text); else SF.HUD.objective('✖ ' + o.text); }
      });
      // защита: выполняется вместе с остальными основными задачами
      var prim = objs.filter(function (o) { return o.primary; });
      var mainOpen = prim.filter(function (o) { return o.state === 'active' && o.type !== 'protect' && o.type !== 'land' && !o.keepActive; });
      if (!g.missionDoneFlag && !g.over && prim.length && !mainOpen.length && prim.every(function (o) { return o.state !== 'failed'; })) {
        var landPrim = prim.filter(function (o) { return o.type === 'land' && o.state !== 'done'; });
        prim.forEach(function (o) { if (o.type === 'protect' && o.state === 'active') o.state = 'done'; });
        if (!landPrim.length) g.missionComplete();
      }
      if (g.missionDoneFlag) {
        objs.forEach(function (o) { if (o.type === 'protect' && o.state === 'active') o.state = 'done'; });
      }
      // завершение после посадки
      if ((g.missionDoneFlag || g.mission.free) && landedHome && !g.over) {
        var lo = objs.filter(function (o) { return o.type === 'land' && o.state !== 'done'; });
        lo.forEach(function (o) { o.state = 'done'; });
        if (!g._endT) g._endT = g.time + 2.5;
        else if (g.time > g._endT) g.finish(true);
      }
      if (prim.length && prim.every(function (o) { return o.state === 'done'; }) && !g.missionDoneFlag) g.missionComplete();
    },
    nearBlueRunway: function (g, p) {
      return g.world.runways.some(function (r) { return r.side === 'blue' && Math.hypot(r.x - p.pos.x, r.z - p.pos.z) < r.len; });
    },
    check: function (g, o, landedHome) {
      var p = g.player;
      if (o.failIf) { var f = o.failIf(g); if (f) return f; }
      switch (o.type) {
        case 'destroy': {
          var all = g.groupAll(o.group); if (!all.length) return null;
          var dead = all.filter(function (e) { return !e.alive && !e.despawned; }).length;
          var need = o.n ? Math.min(o.n, all.length) : all.length;
          o.progress = dead + '/' + need;
          if (o.group && all.some(function (e) { return e.despawned; }) && all.filter(function (e) { return e.alive; }).length === 0 && dead < need) return 'Цели ушли';
          return dead >= need ? 'done' : null;
        }
        case 'protect': {
          var al = g.groupAll(o.group); if (!al.length) return null;
          var alive = al.filter(function (e) { return e.alive || e.despawned; });
          if (o.unit) { var cv = al.filter(function (e) { return e.type === o.unit; }); if (cv.length && cv.every(function (e) { return !e.alive; })) return (cv[0].label || 'Объект') + ' уничтожен'; }
          o.progress = alive.length + '/' + al.length;
          return alive.length < (o.min || 1) ? 'Не удалось защитить: ' + o.text.replace(/^Сохранить |^Не допустить /, '') : null;
        }
        case 'waves': {
          if (g.time < (o.t || 0)) { o.progress = 'идёт бой'; return null; }
          var left = 0, any = 0;
          o.groups.forEach(function (gr) { var a = g.groupAll(gr); any += a.length; left += a.filter(function (e) { return e.alive && !e.despawned; }).length; });
          o.progress = 'осталось ' + left;
          return any && !left ? 'done' : null;
        }
        case 'zones': {
          var hit = 0;
          o.groups.forEach(function (gr) { var a = g.groupAll(gr); if (a.length && a.filter(function (e) { return !e.alive; }).length / a.length >= (o.frac || 0.6)) hit++; });
          o.progress = hit + '/' + o.n;
          return hit >= o.n ? 'done' : null;
        }
        case 'kills': o.progress = g.stats.airKills + '/' + o.n; return g.stats.airKills >= o.n ? 'done' : null;
        case 'drop': o.progress = (g.cargoOk || 0) + '/' + o.n; return (g.cargoOk || 0) >= o.n ? 'done' : null;
        case 'refuel': o.progress = Math.round(g.refuelTotal || 0) + '/' + o.t + ' с'; return (g.refuelTotal || 0) >= o.t ? 'done' : null;
        case 'reach': return p.pos.distanceTo(V3(o.pt.x, p.pos.y, o.pt.z)) < (o.r || 1500) ? 'done' : null;
        case 'survive': o.progress = Math.max(0, Math.ceil(o.t - g.time)) + ' с'; return g.time >= o.t ? 'done' : null;
        case 'land': {
          var others = g.objectives.filter(function (x) { return x.primary && x !== o && x.type !== 'protect'; });
          if (o.primary && others.some(function (x) { return x.state === 'active'; })) return null;
          return landedHome ? 'done' : null;
        }
        case 'landOrSurvive': return landedHome || (g.missionDoneFlag && p.alive && Math.hypot(p.pos.x - g.base('blue').x, p.pos.z - g.base('blue').z) < 15000) ? 'done' : null;
        case 'accuracy': { if (!g.missionDoneFlag) return null; var acc = g.stats.bombs ? g.stats.bombHits / g.stats.bombs : 0; return acc >= o.v ? 'done' : true; }
        case 'nofriendly': if (g.stats.friendlyFire > 0) return true; return g.missionDoneFlag ? 'done' : null;
        case 'nocity': if (g.stats.cityHits > 0) return true; return g.missionDoneFlag ? 'done' : null;
        case 'custom': return o.check && o.check(g) ? 'done' : null;
      }
      return null;
    },

    // ================= ИТОГИ =================
    // сводка с фронта: зависит от прогресса кампании
    frontReport: function (m) {
      if (!m || m.camp === 'free' || m.camp === 'special') return null;
      var list = this.list ? this.list(m.camp) : SF.MISSIONS.filter(function (x) { return x.camp === m.camp; });
      var done = list.filter(function (x) { return SF.Save.missionDone(x.id); }).length, f = list.length ? done / list.length : 0;
      var T = f < 0.15 ? 'Противник наступает по всему фронту, наши части отходят. Каждый вылет на счету.'
        : f < 0.4 ? 'Фронт удалось остановить, но противник подтягивает резервы и авиацию. Небо пока за ним.'
        : f < 0.7 ? 'Инициатива переходит к нам: ПВО противника ослаблена, его колонны идут с потерями.'
        : f < 1 ? 'Противник отступает. Остались укреплённые узлы и последние полки истребителей.'
        : 'Кампания завершена. Вылеты — повторные, награды и рекорды остаются.';
      return T + ' (выполнено ' + done + ' из ' + list.length + ')';
    },
    debrief: function (g, success, reason) {
      var S = g.stats, m = g.mission, p = g.player, sv = SF.Save.data;
      var prim = g.objectives.filter(function (o) { return o.primary; });
      var sec = g.objectives.filter(function (o) { return !o.primary && o.type !== 'custom' || (!o.primary && o.check); });
      sec = g.objectives.filter(function (o) { return !o.primary; });
      var primDone = prim.filter(function (o) { return o.state === 'done'; }).length;
      var secDone = sec.filter(function (o) { return o.state === 'done'; }).length;
      var acc = S.shots ? S.hits / S.shots : 0;
      var bombAcc = S.bombs ? S.bombHits / S.bombs : null;
      var hpF = p.alive ? p.hp / p.maxHp : 0;
      var score = 0;
      if (success) {
        score += 55;
        score += sec.length ? 20 * secDone / sec.length : 20;
        score += 8 * Math.min(1, acc * 1.6 + (bombAcc != null ? bombAcc * 0.5 : 0));
        score += 8 * hpF;
        score += g.landedAt && g.landedAt.type !== 'belly' ? 9 : (p.alive ? 4 : 0);
      } else {
        score += prim.length ? 35 * primDone / prim.length : 0;
        score += sec.length ? 8 * secDone / sec.length : 0;
      }
      score -= S.friendlyFire * 6 + S.friendlyKilled * 10;
      score -= Math.min(10, S.alliesLost * 2);
      if (g.ejected) score -= 5;
      score = Math.max(0, Math.min(100, Math.round(score)));
      var grade = score >= 92 ? 'S' : score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 45 ? 'C' : 'D';
      if (!success) grade = score >= 30 ? 'D' : 'D';
      var gm = { S: 1.6, A: 1.35, B: 1.15, C: 1, D: 0.8 }[grade];
      var credits = 0, xp = 0, newly = [];
      var killCr = S.airKills * 120 + S.groundKills * 40 + S.shipKills * 200;
      if (m.free) { credits = Math.round(killCr * 0.3); }
      else if (success) {
        credits = Math.round((m.reward * gm + killCr) / 10) * 10;
        if (grade === 'S') credits += 500;
        xp = Math.round(m.reward * 0.6 * gm + S.airKills * 60 + S.groundKills * 20 + S.shipKills * 100);
      } else {
        credits = Math.round(killCr * 0.5 / 10) * 10;
        xp = Math.round((S.airKills * 30 + S.groundKills * 10) + 50);
      }
      credits = Math.max(0, credits - S.friendlyFire * 150);
      // ---- ставки: ремонт, потеря машины, плен, серия, хардкор ----
      var notes = [], pil = sv.pilot = sv.pilot || { streak: 0, sorties: 0, best: 0, careers: 0 };
      var hard = !!sv.settings.hardcore, kia = !p.alive && !g.ejected, capt = false;
      if (g.ejected && !m.free) {
        var pp = g.chute && g.chute.g ? g.chute.g.position : p.pos, bb = g.base('blue'), rb = g.base('red');
        var dB = bb ? Math.hypot(pp.x - bb.x, pp.z - bb.z) : 1e9, dR = rb ? Math.hypot(pp.x - rb.x, pp.z - rb.z) : 1e9;
        capt = dR < dB || g.entities.some(function (e) { return e.alive && e.side === 'red' && e.kind === 'ground' && e.pos.distanceTo(pp) < 5000; });
      }
      var tierCost = 600 + 500 * (p.spec.tier || 1) + (p.spec.cls === 'strategic' || p.spec.cls === 'stealthb' ? 1200 : 0);
      var repair = m.free ? 0 : p.alive ? Math.round((1 - hpF) * tierCost * 0.6 / 10) * 10 : tierCost;
      if (!p.alive) notes.push('Самолёт потерян: замена обойдётся в ' + tierCost + ' ₡.');
      else if (repair > 0) notes.push('Ремонт повреждений: ' + repair + ' ₡.');
      if (capt) { notes.push('Пилот катапультировался над территорией противника и попал в плен. Награда за вылет не выплачена, обмен пленными стоил 600 ₡.'); credits = 0; repair += 600; }
      if (kia && !m.free) { notes.push('Пилот погиб. Половина награды удержана.'); credits = Math.round(credits * 0.5 / 10) * 10; }
      var okSortie = success && p.alive && !g.ejected && !m.free;
      if (okSortie && pil.streak > 0) { var sb = Math.min(0.5, pil.streak * 0.1); credits = Math.round(credits * (1 + sb) / 10) * 10; notes.push('Серия вылетов без потерь: ' + pil.streak + ' — бонус +' + Math.round(sb * 100) + '%.'); }
      if (hard && !m.free) { credits = Math.round(credits * 1.5 / 10) * 10; }
      // фигуры пилотажа: бонус за стиль (не больше 1500 ₡)
      var tr = g.tricks;
      if (tr && tr.pts > 0 && !capt) {
        var tb = Math.min(1500, Math.round(tr.pts * 0.5 / 10) * 10); credits += tb; xp += Math.round(tr.pts * 0.2);
        notes.push('Пилотаж: ' + Object.keys(tr.list).map(function (k) { return SF.TRICKS[k][0].toLowerCase() + (tr.list[k] > 1 ? ' ×' + tr.list[k] : ''); }).join(', ') + ' — ' + tr.pts + ' очков стиля, +' + tb + ' ₡.');
      }
      if (!m.free) { pil.sorties++; pil.streak = okSortie ? pil.streak + 1 : 0; pil.best = Math.max(pil.best, pil.streak); }
      if (hard && (kia || capt) && !m.free) {
        sv.credits = Math.round(sv.credits * 0.5); pil.careers++; pil.sorties = 0;
        notes.push('ХАРДКОР: карьера пилота окончена. Половина накоплений сгорела, начинается новая карьера.');
      }
      credits -= repair;
      var prevRank = SF.Save.rank();
      sv.credits = Math.max(0, sv.credits + credits); sv.xp += xp;
      var st = sv.stats;
      st.airKills += S.airKills; st.groundKills += S.groundKills; st.shipKills += S.shipKills;
      st.bombs += S.bombs; st.bombHits += S.bombHits; st.missiles += S.missiles; st.friendly += S.friendlyFire;
      st.time += g.time;
      if (g.landedAt && g.landedAt.type !== 'belly') { st.landings++; if (g.landedAt.type === 'carrier') st.carrierLandings++; }
      if (success && !m.free) { st.wins++; newly = SF.Save.completeMission(m.id, grade, score); }
      SF.Save.save();
      return {
        mission: m, success: success && !m.free ? true : (m.free ? null : false), reason: reason, grade: m.free ? '—' : grade, score: score,
        credits: credits, repair: repair, notes: notes, xp: xp, newly: newly, rankUp: SF.Save.rank() > prevRank ? SF.RANKS[SF.Save.rank()].name : null,
        objectives: g.objectives.map(function (o) { return { text: o.text, primary: o.primary, state: o.state }; }),
        stats: [
          ['Основные задачи', primDone + ' / ' + prim.length], ['Дополнительные задачи', secDone + ' / ' + sec.length],
          ['Сбито самолётов', S.airKills], ['Уничтожено наземных объектов', S.groundKills], ['Потоплено кораблей', S.shipKills],
          ['Точность стрельбы', Math.round(acc * 100) + '%'], ['Точность бомбометания', bombAcc == null ? '—' : Math.round(bombAcc * 100) + '% (' + S.bombHits + '/' + S.bombs + ')'],
          ['Ракет выпущено', S.missiles], ['Бомб сброшено', S.bombs], ['Снарядов выпущено', S.rounds],
          ['Огонь по своим', S.friendlyFire + (S.friendlyKilled ? ' (уничтожено своих: ' + S.friendlyKilled + ')' : '')], ['Потери союзников', S.alliesLost],
          ['Полученные повреждения', Math.round((1 - hpF) * 100) + '%' + (p.alive ? '' : ' (самолёт потерян)')],
          ['Посадка', g.landedAt ? ({ runway: 'на аэродром', carrier: 'на авианосец', belly: 'аварийная' }[g.landedAt.type]) : '—'],
          ['Время выполнения', Math.floor(g.time / 60) + ':' + ('0' + Math.floor(g.time % 60)).slice(-2)]
        ]
      };
    }
  };
})();
