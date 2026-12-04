// SKYFRONT — игровой цикл: миссии, управление, камеры, захват, радио, события.
var SF = window.SF || (window.SF = {});
SF.Game = SF.Game || {};

(function () {
  var DEG = Math.PI / 180;
  var tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tq = new THREE.Quaternion();
  SF.ecmOf = function (ac) { return !ac ? 0 : ac.isPlayer ? (ac.ecmOn ? ac.ecm || 0 : 0) : (ac.ecm || 0); };
  SF.TAILGUN = { b52h: 1200, tu95ms: 1000, tu22m3: 900, b47: 800, b36: 1400, m50: 800 };
  SF.real = function () { var s = SF.Save && SF.Save.data && SF.Save.data.settings; return !s || s.realism !== 'arcade'; };
  var UP = new THREE.Vector3(0, 1, 0);

  SF.DEFAULT_KEYS = {
    thrUp: ['KeyW'], thrDown: ['KeyS'], rollL: ['KeyA'], rollR: ['KeyD'], pitchUp: ['ArrowDown'], pitchDown: ['ArrowUp'],
    yawL: ['KeyQ', 'ArrowLeft'], yawR: ['KeyE', 'ArrowRight'], ab: ['ShiftLeft', 'ShiftRight'], gun: ['Space'], fire: ['Enter', 'ControlRight'],
    gear: ['KeyG'], flaps: ['KeyF'], cam: ['KeyC'], lock: ['KeyR'], map: ['KeyM'], info: ['Tab'], bay: ['KeyB'], salvo: ['KeyN'],
    flare: ['KeyZ'], chaff: ['KeyX'], ecm: ['KeyU'], wcam: ['KeyV'], next: ['KeyH'], eject: ['KeyJ'], cmd: ['KeyT'], time: ['KeyK'], end: ['Backspace']
  };
  SF.KEY_NAMES = {
    thrUp: 'Увеличить тягу', thrDown: 'Уменьшить тягу', rollL: 'Крен влево', rollR: 'Крен вправо', pitchUp: 'Тангаж: нос вверх', pitchDown: 'Тангаж: нос вниз',
    yawL: 'Рыскание влево', yawR: 'Рыскание вправо', ab: 'Форсаж', gun: 'Пушка', fire: 'Выбранное оружие', gear: 'Шасси', flaps: 'Закрылки / сопла (СВВП)',
    cam: 'Смена камеры', lock: 'Захват цели', map: 'Карта', info: 'Доп. информация', bay: 'Бомбовый отсек', salvo: 'Серия сброса', flare: 'Тепловые ловушки',
    chaff: 'Дипольные отражатели', ecm: 'РЭБ вкл/выкл', wcam: 'Камера оружия', next: 'Следующее оружие', eject: 'Катапультирование (2×)', cmd: 'Команды ведомым', time: 'Ускорение времени', end: 'Завершить миссию'
  };

  var RADIO = {
    names: { jtac: 'Авианаводчик «Гранит»', cmd: 'Командование', awacs: 'Оператор радара «Око»', lead: 'Ведущий', wing: 'Ведомый', carrier: 'Авианосец', ground: 'Наземные силы', self: 'Борт', bomber: 'Бомбардировщики', tower: 'Вышка', tanker: 'Заправщик' },
    contact: ['Внимание, обнаружена воздушная цель.', 'Контакт! Самолёты противника на радаре.', 'Новые отметки на радаре, принадлежность — противник.', 'Группа противника входит в зону, будьте внимательны.'],
    missile_warn: ['Ракета! Манёвр!', 'Пуск по вам! Уходите!', 'Ракета на хвосте, ловушки!'],
    kill: ['Цель сбита!', 'Есть попадание, противник падает.', 'Подтверждаю поражение.', 'Отличный выстрел!'],
    gkill: ['Цель уничтожена.', 'Объект поражён.', 'Прямое попадание.', 'Есть подрыв, цель разрушена.'],
    wing_lost: ['Ведомый сбит!', 'Потеряли ведомого!', 'Борт упал, парашют не наблюдаю…'],
    ally_lost: ['Мы потеряли союзный самолёт.', 'Один из наших сбит.', 'Потеря в группе!'],
    bomber_lost: ['Бомбардировщик сбит!', 'Потеряли машину из ударной группы!', 'Один из бомбардировщиков горит и падает!'],
    obj: ['Задача выполнена.', 'Задача решена, продолжайте.', 'Отлично, этап выполнен.'],
    done: ['Задание выполнено. Возвращайтесь на базу.', 'Все цели поражены. Можно возвращаться.', 'Отличная работа. Задание выполнено.'],
    engine_hit: ['Получено повреждение двигателя!', 'Двигатель повреждён, падает тяга!'],
    fuel_leak: ['Утечка топлива!', 'Пробит топливный бак!'],
    gear_hit: ['Повреждено шасси!', 'Шасси не выходит — готовьтесь к аварийной посадке.'],
    wing_hit: ['Повреждено крыло, машину тянет в сторону!', 'Крыло пробито, управляемость снижена.'],
    land_wire: ['Зацеп за трос! Отличная посадка.', 'Есть трос, добро пожаловать на борт.'],
    bolter: ['Мимо тросов! Уходите на второй круг!', 'Болтер! Полный газ!'],
    land_ok: ['Посадка подтверждена.', 'Касание, отличная работа.'],
    flak: ['Зенитный огонь!', 'Попали под зенитки!'],
    friendly: ['Прекратить огонь! Вы бьёте по своим!', 'Внимание! Это дружественные силы!', 'Огонь по своим! Проверяйте цели!'],
    tanker: ['Заправщик на позиции, подходите к конусу.', 'Готов к дозаправке, скорость держу.'],
    takeoff: ['Взлёт разрешаю.', 'Счастливой охоты.', 'Полоса свободна, взлёт.'],
    carrier_clear: ['Палуба свободна, посадку разрешаю.', 'Авианосец разрешает посадку.'],
    fox_ir: ['Пуск! Тепловая пошла!', 'Ракета пошла, тепловая!', 'Пуск ближней!'],
    fox_rad: ['Пуск! Радарная пошла!', 'Ракета средней дальности, пуск!', 'Пуск, сопровождаю цель!'],
    bombs: ['Бомбы пошли!', 'Сброс! Груз ушёл!', 'Есть сброс!'],
    agm: ['Ракета по наземной цели, пуск!', 'Пуск по цели, наведение есть!'],
    wing_kill: ['Сбил одного! Минус один!', 'Есть! Мой готов!', 'Противник падает, это я его!'],
    wing_spot: ['Ведущий, бандит у вас на шести!', 'Сзади противник, разворачивайся!', 'Тебя догоняют, ведущий, манёвр!'],
    ground_thanks: ['Спасибо, небо! Отличная работа!', 'Вот это удар! Продвигаемся!', 'Прямо в точку, благодарим!'],
    ground_loss: ['Потеряли машину! Небо, нам нужна помощь!', 'У нас потери! Танки бьют прямой наводкой!', 'Ещё одна машина горит! Где поддержка?!', 'Нас выбивают по одному, работайте по танкам!'],
    ground_shelled: ['Нас накрывает артиллерия!', 'Разрывы по позиции! Найдите батарею!']
  };
  SF.RADIO = RADIO;

  Object.assign(SF.Game, {
    running: false, paused: false, time: 0,
    init: function (renderer) {
      this.renderer = renderer;
      this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 260000);
      this.keys = {}; this.keyMap = {};
      var self = this;
      addEventListener('keydown', function (e) { self.onKey(e, true); });
      addEventListener('keyup', function (e) { self.onKey(e, false); });
      addEventListener('resize', function () { self.resize(); });
      this.mouse = { x: 0, y: 0, dx: 0, dy: 0, down: false, rdown: false, wheel: 0 };
      var cv = renderer.domElement;
      cv.addEventListener('mousedown', function (e) { if (e.button === 2) self.mouse.rdown = true; else self.mouse.down = true; self.mouse.lx = e.clientX; self.mouse.ly = e.clientY; });
      addEventListener('mouseup', function (e) { if (e.button === 2) self.mouse.rdown = false; else self.mouse.down = false; });
      addEventListener('mousemove', function (e) {
        self.mouse.x = e.clientX / innerWidth * 2 - 1; self.mouse.y = e.clientY / innerHeight * 2 - 1;
        if (self.mouse.lx != null) { self.mouse.dx += e.clientX - self.mouse.lx; self.mouse.dy += e.clientY - self.mouse.ly; }
        self.mouse.lx = e.clientX; self.mouse.ly = e.clientY;
      });
      cv.addEventListener('wheel', function (e) { self.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
      cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      this.touch = { pitch: 0, roll: 0, buttons: {}, thr: null };
      this.rebuildKeyMap();
    },
    rebuildKeyMap: function () {
      var km = {}, custom = (SF.Save.data && SF.Save.data.settings.keys) || {};
      Object.keys(SF.DEFAULT_KEYS).forEach(function (act) {
        var arr = custom[act] ? [custom[act]] : SF.DEFAULT_KEYS[act];
        arr.forEach(function (code) { (km[code] = km[code] || []).push(act); });
      });
      this.keyMap = km;
    },
    act: function (a) { // зажата ли клавиша действия
      if (this.touch.buttons[a]) return true;
      var codes = Object.keys(this.keys);
      for (var i = 0; i < codes.length; i++) { var acts = this.keyMap[codes[i]]; if (acts && acts.indexOf(a) >= 0) return true; }
      return false;
    },
    onKey: function (e, down) {
      if (!this.running) return;
      if (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      var acts = this.keyMap[e.code] || [];
      if (e.code === 'Escape' && down) { this.togglePause(); e.preventDefault(); return; }
      if (acts.length || e.code === 'Tab' || e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
      if (down) {
        if (this.keys[e.code]) return; // автоповтор
        this.keys[e.code] = true;
        if (this.paused) return;
        var self = this;
        acts.forEach(function (a) { self.press(a); });
        if (/^Digit[1-9]$/.test(e.code)) {
          var n = +e.code.slice(5);
          if (this.cmdMenu) { this.wingCommand(n); return; }
          if (this.player && this.player.slots[n - 1]) { this.player.sel = n - 1; this.lockTarget = null; SF.Audio.ui(); }
        }
      } else delete this.keys[e.code];
    },
    press: function (a) {
      var p = this.player; if (!p) return;
      if (a === 'eject') { var now = this.time; if (this.ejectArm && now - this.ejectArm < 1.2) this.eject(); else { this.ejectArm = now; this.hint('Повторно нажмите J для катапультирования'); } return; }
      if (a === 'end') { if (this.missionDoneFlag || this.over) this.finish(true); return; }
      if (a === 'map') { this.showMap = !this.showMap; return; }
      if (a === 'info') { this.showInfo = !this.showInfo; return; }
      if (a === 'cam') { this.cycleCam(); return; }
      if (a === 'wcam') { this.camMode = this.camMode === 'weapon' ? 'chase' : 'weapon'; return; }
      if (a === 'time') { this.timeScale = this.timeScale >= 4 ? 1 : this.timeScale * 2; this.hint('Ускорение времени: ×' + this.timeScale); return; }
      if (a === 'cmd') { this.cmdMenu = !this.cmdMenu; return; }
      if (!p.alive) return;
      if (a === 'gear') { if (p.grounded) return; p.gearDown = !p.gearDown; SF.Audio.ui(); this.hint(p.gearDown ? 'Шасси выпущено' : 'Шасси убрано'); }
      if (a === 'flaps') { p.flaps = !p.flaps; SF.Audio.ui(); this.hint(p.spec.vtol ? (p.flaps ? 'Сопла вниз — режим висения' : 'Сопла назад') : (p.flaps ? 'Закрылки выпущены' : 'Закрылки убраны')); }
      if (a === 'bay') { if (p.mesh.userData.bayDoors.length) { p.bayOpen = !p.bayOpen; SF.Audio.ui(); this.hint(p.bayOpen ? 'Створки отсека открыты' : 'Створки отсека закрыты'); } }
      if (a === 'salvo') { var opts = [1, 2, 4, 8, 99]; var i = opts.indexOf(p.salvo); p.salvo = opts[(i + 1) % opts.length]; this.hint('Серия сброса: ' + (p.salvo === 99 ? 'весь боезапас' : p.salvo)); }
      if (a === 'lock') this.cycleLock();
      if (a === 'next') { p.selectNext(); this.lockTarget = null; SF.Audio.ui(); }
      if (a === 'flare') { if (this.dropCM(p, 'flare')) { this.dropCM(p, 'flare'); } else this.hint('Ловушки закончились'); }
      if (a === 'chaff') { if (!this.dropCM(p, 'chaff')) this.hint('Диполи закончились'); }
      if (a === 'ecm') { if (!p.ecm) this.hint('На самолёте нет станции РЭБ'); else { p.ecmOn = !p.ecmOn; SF.Audio.ui(); this.hint(p.ecmOn ? 'РЭБ ВКЛ: ракетам труднее, но вас видно издалека' : 'РЭБ выключена'); } }
      if (a === 'fire') this.playerFire();
      if (p.grounded && p.onCarrier && a === 'ab' && p.speed < 5 && !p.catapult) { p.catapult = true; p.throttle = 1; this.hint('Катапульта!'); SF.Audio.thump(); }
    },
    resize: function () {
      if (!this.renderer) return;
      this.renderer.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
      if (SF.HUD) SF.HUD.resize();
    },

    // ================= ЗАПУСК МИССИИ =================
    start: function (mission, acId, loadout, opts) {
      opts = opts || {};
      var S = SF.Save.data;
      this.cleanup();
      this.mission = mission;
      this.quality = S.settings.quality;
      this.difficulty = { easy: 0.7, normal: 1, hard: 1.3 }[S.settings.difficulty] || 1;
      this.scene = new THREE.Scene();
      this.entities = []; this.carriers = []; this.timers = []; this.objectives = []; this.events = []; this.groups = {};
      this.radioLog = []; this.hints = []; this.time = 0; this.timeScale = 1; this.over = false; this.missionDoneFlag = false;
      this.lockTarget = null; this.lockT = 0; this.camMode = 'chase'; this.camDist = 1; this.orbit = { yaw: 0, pitch: 0.15 };
      this.touch.thr = null; this.touch.pitch = 0; this.touch.roll = 0; this.touch.yaw = 0; this.touch.buttons = {}; this.headLook = null;
      this.flags = {}; this.hasFlown = false; this.checkpoints = null; this.cpIdx = 0; this.infiniteFuel = false; this._endT = 0; this.landedAt = null;
      this.stats = { cityHits: 0, shots: 0, hits: 0, missiles: 0, bombs: 0, bombHits: 0, bombImpacts: 0, rounds: 0, gunHits: 0, airKills: 0, groundKills: 0, shipKills: 0, friendlyFire: 0, friendlyKilled: 0, alliesLost: 0, start: 0 };
      this.showMap = false; this.showInfo = false; this.cmdMenu = false; this.launchJolt = null; this.jtacMark = null; this.jtacT = null; this.slowT = 0;
      var m = mission;
      this.world = new SF.World(m.map, {});
      this.world.build(this.scene, this.quality);
      this.world.setupSky(this.scene, m.time || 'day', m.weather || 'clear', this.quality);
      SF.buildRoadNet(this.world, this.scene);
      this.renderer.shadowMap.enabled = this.quality === 'high' || (this.quality === 'medium' && !SF.isMobile);
      this.fx = new SF.Effects(this.scene, this.quality);
      this.initWeapons();
      this.env = { mapStyle: SF.MAPS[m.map].pal };
      // игрок
      var spec = SF.AC[acId];
      this.playerSpec = spec;
      var mods = SF.Save.mods(acId);
      var start = m.start || 'air';
      if (start === 'carrier' && !spec.carrier) start = 'air';
      if (start === 'air' || start === 'runway' || start === 'carrier') { }
      var player = new SF.Aircraft(this, spec, 'blue', { player: true, mods: mods, loadout: loadout, skin: S.skinSel[acId] || 'factory', tail: S.tail[acId] || null, speed: 0 });
      this.player = player;
      this.entities.push(player);
      SF.Audio.startEngine(spec.m.a === 'tu95' || spec.m.a === 'herc' || spec.m.a === 'b36' ? 'prop' : 'jet');
      // построение сценария
      this.startType = start;
      if (m.build) m.build(this, SF.MissionKit);
      if (start === 'carrier' && this.playerCarrier && !m.noShift) this.shiftFleet();
      this.placePlayer(start, m);
      this.player.mesh.userData.body.castShadow = true;
      if (spec.gunship) this.initGunship();
      this.radioLog = this.radioLog || [];
      this.running = true; this.paused = false;
      this.lastT = performance.now();
      SF.HUD.begin(this);
      if (m.intro) m.intro.forEach(function (r, i) { this.radioText(r[0], r[1], 1 + i * 4.5); }, this);
      S.stats.flights++; SF.Save.save();
      if (SF.Tricks) SF.Tricks.reset(this);
    },
    // старт с авианосца: если цель далеко, авианосная группа подходит ближе (только по воде)
    shiftFleet: function () {
      var c = this.playerCarrier, x = c.pos.x, z = c.pos.z, best = null, bd = 1e9, want = 10000, self = this;
      SF.HUD._oaT = null;
      SF.HUD.objAreas(this).filter(function (o) { return o.primary; }).forEach(function (o) { var d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } });
      SF.HUD._oaT = null;
      if (!best) {
        this.entities.forEach(function (e) {
          if (!e.alive || e.side !== 'red' || e.kind !== 'air' || e.isMissileTarget) return;
          var d = Math.hypot(e.pos.x - x, e.pos.z - z); if (d < bd) { bd = d; best = { x: e.pos.x, z: e.pos.z }; }
        });
        want = 14000;
      }
      if (!best || bd < want + 2000) return;
      var fleet = this.entities.filter(function (e) { return e.side === 'blue' && (e.kind === 'ship' || (e.kind === 'air' && !e.isPlayer)) && Math.hypot(e.pos.x - x, e.pos.z - z) < 8000; });
      var sams = this.entities.filter(function (e) { return e.side === 'red' && e.def && e.def.sam; });
      var k = (bd - want) / bd;
      var ok = function (t) {
        var dx = (best.x - x) * t, dz = (best.z - z) * t;
        return fleet.every(function (e) {
          if (e.kind !== 'ship') return true;
          for (var f = 0.1; f <= 1.001; f += 0.1) { var px = e.pos.x + dx * f, pz = e.pos.z + dz * f; if (self.world.height(px, pz) > -15) return false; }
          return true;
        }) && sams.every(function (e) { return Math.hypot(e.pos.x - x - dx, e.pos.z - z - dz) > e.def.sam.range * 0.6; });
      };
      while (k > 0 && !ok(k)) k -= 0.04;
      if (k <= 0) return;
      var mx = (best.x - x) * k, mz = (best.z - z) * k;
      fleet.forEach(function (e) { e.pos.x += mx; e.pos.z += mz; if (e.sync) e.sync(); if (e.mesh) e.mesh.position.copy(e.pos); });
    },
    placePlayer: function (start, m) {
      var p = this.player, b = this.base('blue');
      var fts = SF.FEAT && SF.FEAT[p.spec.id];
      if (fts && SF.FEATS) this.killFeed('Особенности: ' + Object.keys(fts).map(function (k) { return SF.FEATS[k] ? SF.FEATS[k].n : k; }).join(', '));
      if (start === 'carrier' && this.playerCarrier) {
        var c = this.playerCarrier;
        p.onCarrier = c; p.grounded = true; p.gearDown = true; p.gearT = 1;
        p.carrierLocal = new THREE.Vector3(SF.carrierDeck.catapult[0].x, 0, SF.carrierDeck.catapult[0].z - 40);
        p.groundHdg = c.hdg; p.speed = 0; p.throttle = 0.3;
        p.pos.copy(c.toWorld(p.carrierLocal)); p.pos.y = c.pos.y + SF.carrierDeck.y + p.gearH();
        p.setHeading(c.hdg, 0);
        SF.setGear(p.mesh, 1);
        this.hint('Палуба: нажмите Shift (форсаж) для запуска катапульты');
        this.radio('carrier', 'takeoff', 2);
      } else if (start === 'runway' && b) {
        var rw = this.world.runways.filter(function (r) { return r.side === 'blue'; })[0];
        var pt = this.world.runwayPoint(rw, -rw.len / 2 + 120, 0);
        p.pos.copy(pt); p.grounded = true; p.gearDown = true; p.gearT = 1; p.speed = 0; p.throttle = 0.2;
        p.groundHdg = rw.hdg; p.pos.y = rw.y + p.gearH();
        p.setHeading(rw.hdg, 0); SF.setGear(p.mesh, 1);
        this.radio('tower', 'takeoff', 1.5);
        this.hint('Полный газ (W) и тяните на себя (↓) для взлёта');
      } else {
        var sp = m.playerStart || {};
        var bb = b || { x: 0, z: 0 };
        var x = sp.x != null ? sp.x : bb.x, z = sp.z != null ? sp.z : bb.z;
        // короткий перелёт: до цели ~40 с полёта (5–10 км), до воздушного противника ~22 км;
        // свои самолёты рядом (сопровождаемые бомбардировщики, звено) переносятся вместе с игроком
        if (!m.noShift && SF.HUD && SF.HUD.objAreas) {
          SF.HUD._oaT = null;
          var oa = SF.HUD.objAreas(this).filter(function (o) { return o.primary; }), best = null, bd = 1e9;
          oa.forEach(function (o) { var d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; best = o; } });
          SF.HUD._oaT = null;
          var want = Math.max(5000, Math.min(7500, p.vmaxU * 0.6 * 30));
          if (!best) {
            this.entities.forEach(function (e) {
              if (!e.alive || e.side !== 'red' || e.kind !== 'air' || e.isMissileTarget) return;
              var d = Math.hypot(e.pos.x - x, e.pos.z - z); if (d < bd) { bd = d; best = { x: e.pos.x, z: e.pos.z }; }
            });
            want = 12000;
          }
          if (best && bd > want + 1500) {
            // не ставим игрока в зону ЗРК: отступаем по линии, пока до всех ПВО > дальность + 1,5 км
            var sams = this.entities.filter(function (e) { return e.side === 'red' && e.def && e.def.sam; });
            var k = (bd - want) / bd, safe = function (t) { var px = x + (best.x - x) * t, pz = z + (best.z - z) * t; return sams.every(function (e) { return Math.hypot(e.pos.x - px, e.pos.z - pz) > Math.min(e.def.sam.range * 0.5, 6000); }); };
            while (k > 0 && !safe(k)) k -= 0.03;
            k = Math.max(0, k);
            var mx = (best.x - x) * k, mz = (best.z - z) * k, ox = x, oz = z;
            this.entities.forEach(function (e) {
              if (e === p || e.side !== 'blue' || e.kind !== 'air' || e.grounded || Math.hypot(e.pos.x - ox, e.pos.z - oz) > 9000) return;
              e.pos.x += mx; e.pos.z += mz; if (e.sync) e.sync();
            });
            x += mx; z += mz;
          }
        }
        var alt = sp.alt || (p.spec.cls === 'strategic' || p.spec.cls === 'stealthb' ? 6000 : 3000);
        p.pos.set(x, Math.max(alt, this.world.ground(x, z) + 800), z);
        var hdg = sp.hdg != null ? sp.hdg : this.headingTo(p.pos, m.aim || this.site('A'));
        p.setHeading(hdg, 0);
        p.speed = p.vmaxU * (p.spec.cls === 'strategic' ? 0.75 : 0.6); p.throttle = 0.75;
        p.vel.copy(p.fwd).multiplyScalar(p.speed);
      }
      p.sync();
      // ведомые на позиции
      this.entities.forEach(function (e) { if (e.ai && e.ai.mode === 'formation' && e.ai.leader === p) { e.pos.copy(e.ai.offset).applyQuaternion(p.q).add(p.pos); e.q.copy(p.q); e.fwd.copy(p.fwd); e.speed = p.speed || e.vmaxU * 0.6; e.sync(); if (p.grounded) { e.ai.waitTakeoff = true; e.mesh.visible = false; } } });
    },
    headingTo: function (from, to) { return Math.atan2(to.x - from.x, to.z - from.z); },
    base: function (side) { var bs = this.world.map.bases; for (var i = 0; i < bs.length; i++) if (bs[i].side === side) return bs[i]; return null; },
    site: function (n) { var s = this.world.map.sites[n]; return s ? { x: s.x, z: s.z } : { x: 0, z: 0 }; },
    homeFor: function (side) { if (side === 'blue' && this.playerCarrier && this.playerCarrier.alive) return this.playerCarrier.pos; var b = this.base(side); return b ? { x: b.x, z: b.z } : null; },

    // ---------- создание объектов ----------
    spawnAir: function (specId, side, o) {
      o = o || {};
      var spec = SF.AC[specId] || SF.AI_ONLY[specId];
      if (o.opfor && spec.nation !== 'opfor') spec = Object.assign({}, spec, { nation: 'opfor' });
      if (o.at) o.pos = new THREE.Vector3(o.at.x, o.at.y != null ? o.at.y : 3000, o.at.z);
      var ac = new SF.Aircraft(this, spec, side, o);
      if (o.ai && o.ai.after) ac.ai.afterRoute = o.ai.after;
      if (spec.m.a === 'cruise') { ac.isMissileTarget = true; ac.ai.dmg = o.dmg || 300; ac.radius = 6; }
      this.entities.push(ac);
      if (o.group) (this.groups[o.group] = this.groups[o.group] || []).push(ac);
      return ac;
    },
    spawnUnit: function (type, side, o) {
      o = o || {};
      var u = new SF.Unit(this, type, side, o);
      if (o.onArrive) u.onArrive = o.onArrive;
      this.entities.push(u);
      if (o.group) (this.groups[o.group] = this.groups[o.group] || []).push(u);
      if (type === 'carrier') { this.carriers.push(u); if (side === 'blue' && !this.playerCarrier) this.playerCarrier = u; }
      return u;
    },
    groupAll: function (g) { return this.groups[g] || []; },
    groupAlive: function (g) { return (this.groups[g] || []).filter(function (e) { return e.alive; }); },
    nearestEnemyAir: function (ac, range) {
      var best = null, bd = range * range;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || e.kind !== 'air' || e.side === ac.side || e.side === 'neutral') continue;
        if (e.isMissileTarget && ac.side !== 'blue') continue;
        var det = e.rcs < 0.5 ? range * Math.sqrt(e.rcs) * 1.5 : range;
        var d = e.pos.distanceToSquared(ac.pos);
        if (d < Math.min(bd, det * det)) { bd = d; best = e; }
      }
      return best;
    },

    // ---------- события ----------
    onDestroyed: function (e, killer, cause) {
      var byPlayer = killer && killer.isPlayer;
      if (this.jtacMark && this.jtacMark.e === e) {
        this.jtacMark.t = Math.min(this.jtacMark.t, 8); this.jtacMark.e = null; this.jtacT = Math.min(this.jtacT || 0, 10);
        if (byPlayer) this.radioText('jtac', ['Есть! Прямо по дыму, цель уничтожена!', 'Попадание! Цель горит, спасибо, небо!', 'Точно в цель! Пехота поднимается!'][Math.floor(Math.random() * 3)], 0.8);
      }
      if (e.kind === 'air' && !e.isPlayer && this.player && (byPlayer || cause === 'Столкновение в воздухе') && e.pos.distanceTo(this.camera.position) < 2500 && SF.Save.data.settings.slowmo !== false) this.slowT = 1.3;
      var S = this.stats;
      if (e.isPlayer) {
        this.playerDown(cause);
        return;
      }
      if (byPlayer) {
        if (e.side === 'blue') { S.friendlyKilled++; this.radio('cmd', 'friendly'); }
        else if (e.kind === 'air') { S.airKills++; this.radio(Math.random() < 0.5 ? 'awacs' : 'wing', 'kill'); this.killFeed((e.isMissileTarget ? 'Перехват: ' : 'Сбит: ') + e.label); }
        else if (e.kind === 'ship') { S.shipKills++; this.radio('cmd', 'gkill'); this.killFeed('Потоплен: ' + e.label); }
        else if (!(e.def && e.def.marker)) { S.groundKills++; if (e.objective || e.def.building) this.radio('cmd', 'gkill'); this.killFeed('Уничтожено: ' + e.label); }
        this.reward(e);
      } else if (killer && killer.side === 'blue' && killer.group === 'wing' && e.kind === 'air' && Math.random() < 0.7) {
        this.radio('wing', 'wing_kill');
      } else if (e.side === 'blue' && !e.isMissileTarget) {
        S.alliesLost++;
        if (e.kind === 'air') {
          var bom = e.spec && (e.spec.cls === 'strategic' || e.spec.cls === 'medium' || e.spec.cls === 'stealthb');
          if (e.ai && e.ai.leader === this.player) this.radio('lead', 'wing_lost'); else this.radio('awacs', bom ? 'bomber_lost' : 'ally_lost');
        }
        else if (e.kind === 'ground' && !(killer && killer.isPlayer) && this.time - (this._glossT || -99) > 14) { this._glossT = this.time; this.radio('ground', 'ground_loss'); }
      }
      if (this.mission.onDestroyed) this.mission.onDestroyed(this, e, killer);
    },
    reward: function (e) {
      var sc = e.kind === 'air' ? 100 : (e.def ? e.def.score : 50);
      this.scoreFx = (this.scoreFx || 0) + sc;
    },
    onFriendlyFire: function (e, killed) {
      this.stats.friendlyFire++;
      if (killed) this.stats.friendlyKilled++;
      if (this.time - (this._ffT || -10) > 4) { this._ffT = this.time; this.radio('ground', 'friendly'); SF.HUD.flash('ОГОНЬ ПО СВОИМ', '#4fa3ff'); }
    },
    markHit: function (e) { this.hitMarkerT = 0.35; },
    onPlayerHit: function (amt, cause) { SF.HUD.damageFlash(amt); if (this.mission.onPlayerHit) this.mission.onPlayerHit(this, amt, cause); },
    onBombImpact: function (pos, hit) {
      var m = this.mission; if (!m || !m._cityObj) return;
      var c = m._cityObj; if (Math.hypot(pos.x - c.c.x, pos.z - c.c.z) < c.r && !hit) this.stats.cityHits = (this.stats.cityHits || 0) + 1;
    },
    flakHit: function () { SF.HUD.flash('ЗЕНИТНЫЙ ОГОНЬ', '#ffb040'); if (this.time - (this._flakT || -20) > 15) { this._flakT = this.time; this.radio('self', 'flak'); } },
    onMissileLaunched: function (m) {
      if (this.mission.onMissileLaunched) this.mission.onMissileLaunched(this, m);
      if (this.time - (this._mwT || -10) > 5) { this._mwT = this.time; this.radio(Math.random() < 0.5 ? 'awacs' : 'wing', 'missile_warn'); }
    },
    onTouchdown: function (ac, s) {
      if (!ac.isPlayer) return;
      this.hint(s.type === 'carrier' ? 'Касание палубы' : 'Касание');
    },
    onTakeoff: function (ac) {
      if (!ac.isPlayer) return;
      ac.gearDown = true;
      this.hint('Отрыв! Уберите шасси (G)');
      this.entities.forEach(function (e) { if (e.ai && e.ai.waitTakeoff) { e.ai.waitTakeoff = false; e.ai.delayT = 4 + Math.random() * 6; } });
    },
    onBellyLanding: function (ac) {
      if (!ac.isPlayer) return;
      ac.grounded = true; ac.speed = 0; ac.belly = true;
      ac.pos.y = ac.surface().y + 1;
      this.fx.explosion(ac.pos, 6, { ground: 1, silent: 1 });
      this.landedAt = { type: 'belly', time: this.time };
      SF.HUD.flash('АВАРИЙНАЯ ПОСАДКА', '#ffcf40');
      this.radioText('self', 'Аварийная посадка выполнена, экипаж цел.');
      setTimeout(function () { }, 0);
      var self = this;
      SF.setTimeoutGame(this, function () { self.finish(self.missionDoneFlag, 'Аварийная посадка'); }, 4);
    },
    onCruiseImpact: function (ac, t) { },
    playerDown: function (cause) {
      var self = this;
      if (this.ejected) return;
      this.deathCause = cause;
      SF.HUD.flash('САМОЛЁТ ПОТЕРЯН', '#ff4040');
      SF.Save.data.stats.deaths++;
      SF.setTimeoutGame(this, function () { self.finish(false, cause || 'Самолёт потерян'); }, 4);
    },
    eject: function () {
      var p = this.player; if (!p.alive || this.ejected) return;
      this.ejected = true;
      SF.Save.data.stats.ejects++;
      var chute = this.fx.parachute(p.pos.clone().addScaledVector(p.up, 6), p.vel.clone().multiplyScalar(0.3).add(new THREE.Vector3(0, 25, 0)), false);
      this.chute = chute;
      p.damage(9999, null, 'Катапультирование');
      p.alive = false;
      this.camMode = 'chute';
      SF.HUD.flash('КАТАПУЛЬТИРОВАНИЕ', '#ffcf40');
      var self = this;
      SF.setTimeoutGame(this, function () { self.finish(self.missionDoneFlag, 'Пилот катапультировался'); }, 7);
    },

    // ---------- радио ----------
    radio: function (sender, key, delay) {
      var bank = RADIO[key]; if (!bank) return;
      var text = bank[Math.floor(Math.random() * bank.length)];
      if (bank.length > 1 && text === this._lastRadio) text = bank[(bank.indexOf(text) + 1) % bank.length];
      this._lastRadio = text;
      this.radioText(sender, text, delay);
    },
    radioText: function (sender, text, delay) {
      var self = this;
      var go = function () {
        var name = RADIO.names[sender] || sender;
        self.radioLog.push({ who: name, text: text, t: self.time, sender: sender });
        if (self.radioLog.length > 6) self.radioLog.shift();
        SF.Audio.radio();
        SF.HUD.radio(name, text, sender);
        if (SF.Save.data.settings.voice && window.speechSynthesis && window.SpeechSynthesisUtterance) {
          try {
            if (speechSynthesis.pending || speechSynthesis.speaking) { if ((self._voiceQ = (self._voiceQ || 0) + 1) > 2) { speechSynthesis.cancel(); self._voiceQ = 0; } }
            var u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; u.rate = 1.15; u.volume = 0.8;
            u.pitch = { cmd: 0.8, awacs: 1.0, wing: 1.2, ground: 0.9, carrier: 0.85, tower: 1.0, bomber: 0.75, self: 1.1, tanker: 0.9, lead: 1.0 }[sender] || 1;
            speechSynthesis.speak(u);
          } catch (e) { }
        }
      };
      if (delay) SF.setTimeoutGame(this, go, delay); else go();
    },
    radioCall: function (kind) {
      var calls = { ir: 'Фокс-2!', radar: 'Фокс-3!', arm: 'Магнум!', agm: 'Ракета пошла!', ship: 'Пуск по кораблю!', cruise: 'Крылатая ракета пущена!' };
      if (calls[kind]) SF.HUD.callout(calls[kind]);
    },
    hint: function (t) { SF.HUD.hint(t); },
    killFeed: function (t) { SF.HUD.feed(t); },

    // ================= ЗАХВАТ ЦЕЛЕЙ =================
    lockMode: function () {
      var w = this.player.weapon(); if (!w) return 'air';
      var k = w.def.kind;
      if (k === 'ir' || k === 'radar') return 'air';
      if (k === 'ship') return 'ship';
      if (k === 'arm') return 'emitter';
      if (k === 'cruise') return 'any';
      if (k === 'agm' || k === 'gbomb' || k === 'bomb' || k === 'cluster' || k === 'rocket') return 'ground';
      return 'none';
    },
    lockCandidates: function () {
      var p = this.player, mode = this.lockMode(), w = p.weapon();
      var range = mode === 'air' ? (w && w.def.kind === 'ir' ? w.def.range * 1.3 : p.radar) : mode === 'any' ? (w ? w.def.range : 40000) : (w && w.def.range ? w.def.range * 1.3 : 12000);
      if (mode === 'ground' && w && SF.isBombKind(w.def.kind)) range = 20000;
      var cone = mode === 'any' ? Math.PI : mode === 'air' ? 65 * DEG : 55 * DEG;
      var list = [];
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || e.side === 'blue' || e === p || e.hidden) continue;
        if (e.side === 'neutral' && (mode !== 'air' || e.kind !== 'air')) continue;
        if (e.def && e.def.marker) continue;
        if (mode === 'air' && e.kind !== 'air') continue;
        if (mode === 'ship' && e.kind !== 'ship') continue;
        if (mode === 'ground' && e.kind === 'air') continue;
        if (mode === 'emitter' && !(e.emitter && e.active)) continue;
        if (mode === 'any' && e.kind === 'air') continue;
        tv.copy(e.pos).sub(p.pos); var d = tv.length();
        if (d > range) continue;
        var ang = p.fwd.angleTo(tv);
        if (ang > cone) continue;
        if (mode === 'air' && e.rcs < 0.5 && d > p.radar * Math.sqrt(e.rcs) * 1.6) continue;
        if (!this.known(e)) continue;
        list.push({ e: e, ang: ang + (e.objective ? -0.05 : 0), d: d });
      }
      list.sort(function (a, b) { return a.ang - b.ang; });
      return list;
    },
    // ================= ОБНАРУЖЕНИЕ (реализм): что игрок реально видит =================
    spot: function (dt) {
      this._spotT = (this._spotT || 0) - dt;
      if (this._spotT > 0) return; this._spotT = 0.25;
      var p = this.player, w = this.world, t = this.time, real = SF.real();
      var vis = (w.weather.vis || 1) * (this.mission.time === 'night' ? 0.45 : this.mission.time === 'dawn' || this.mission.time === 'sunset' ? 0.8 : 1);
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || e === p) continue;
        if (!real || e.side === 'blue') { e.spotT = t; continue; }
        var d = e.pos.distanceTo(p.pos), seen = false;
        if (e.kind === 'air') {
          var ang = p.fwd.angleTo(tv.copy(e.pos).sub(p.pos));
          if (p.radar && ang < 62 * DEG && d < p.radar * Math.sqrt(Math.min(1, e.rcs || 1)) * 1.15) seen = true;
          else if (d < 5500 * vis * (e.radius > 20 ? 1.6 : 1)) seen = true;
          else if (!this.mission.noAwacs && d < 70000 && (e.rcs || 1) >= 0.5) e.linkT = t;
        } else {
          var base = e.def.building ? 7500 : e.kind === 'ship' ? 15000 : 3400;
          if (e.speed > 1) base *= 1.3;
          if (t - (e.lastFireT || -99) < 5) base *= e.def.sam ? 4 : 2.2;
          if (e.emitter && e.active && p.spec.cls === 'special') base = Math.max(base, 40000);
          if (d < base * vis && this.los(p.pos, e.pos)) seen = true;
        }
        if (seen) { if (!e.spotT || t - e.spotT > 25) e.firstSpot = t; e.spotT = t; }
      }
    },
    // авианаводчик: при поддержке пехоты обозначает цель цветным дымом и наводит голосом (направление и дальность от своих)
    jtac: function (dt) {
      var p = this.player; if (!p || !p.alive) return;
      var M = this.jtacMark;
      if (M) {
        M.t -= dt;
        if (M.e && M.e.alive) { M.pos.copy(M.e.pos); M.e.spotT = this.time; }
        // столб дыма: густой у земли, ветер сносит в сторону
        M.acc = (M.acc || 0) + dt;
        while (M.acc > 0.12 && M.t > 0) {
          M.acc -= 0.12;
          var gy = this.world.ground(M.pos.x, M.pos.z) + 1;
          this.fx.puff(new THREE.Vector3(M.pos.x + (Math.random() - 0.5) * 3, gy, M.pos.z + (Math.random() - 0.5) * 3), new THREE.Vector3(1.5 + Math.random(), 5 + Math.random() * 3, 0.6), 11 + Math.random() * 4, 5, 26 + Math.random() * 12, M.col, M.col2, { drag: 0.12, rise: 4 });
        }
        if (M.t <= 0) this.jtacMark = M = null;
      }
      this.jtacT = (this.jtacT == null ? 6 : this.jtacT) - dt;
      if (this.jtacT > 0 || (M && M.e && M.e.alive)) return;
      this.jtacT = 30 + Math.random() * 15;
      // свои, которые ведут наземный бой и находятся в пределах досягаемости
      var self = this, best = null, bd = 1e9, ally = null;
      this.entities.forEach(function (a) {
        if (!a.alive || a.side !== 'blue' || a.kind === 'air' || !a.fight) return;
        if (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) > 11000) return;
        self.entities.forEach(function (e) {
          if (!e.alive || e.side !== 'red' || e.kind === 'air' || e.hidden || e.kind === 'ship') return;
          var d = Math.hypot(e.pos.x - a.pos.x, e.pos.z - a.pos.z);
          if (d < 3500 && d < bd) { bd = d; best = e; ally = a; }
        });
      });
      if (!best) return;
      var reds = [[0xd8442a, 0x8a3a2a, 'красным'], [0xe28a22, 0x9a6a3a, 'оранжевым'], [0xc8c23a, 0x8e8a52, 'жёлтым']], pick = reds[Math.floor(Math.random() * reds.length)];
      this.jtacMark = { e: best, pos: best.pos.clone(), t: 45, col: new THREE.Color(pick[0]), col2: new THREE.Color(pick[1]) };
      best.spotT = this.time;
      var dx = best.pos.x - ally.pos.x, dz = best.pos.z - ally.pos.z;
      var dirs = ['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'];
      var az = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, dir = dirs[Math.round(az / 45) % 8];
      var nm = (best.label || best.name || 'техника').toLowerCase(), dist = Math.round(bd / 50) * 50;
      var lines = [
        'Небо, я «Гранит». Цель — ' + nm + ', обозначаю ' + pick[2] + ' дымом. ' + dir[0].toUpperCase() + dir.slice(1) + ', ' + dist + ' метров от нас. Работайте по дыму!',
        '«Гранит» — небу: нас держит ' + nm + '. Дым ' + pick[2] + ', ' + dist + ' метров на ' + dir + ' от наших позиций. Свои — ' + dirs[(Math.round(az / 45) + 4) % 8] + 'нее дыма, не ближе ' + Math.max(100, Math.round(bd / 100) * 50) + ' метров. Заход вдоль линии фронта!',
        'Небо, видите ' + (pick[2] === 'красным' ? 'красный' : pick[2] === 'жёлтым' ? 'жёлтый' : 'оранжевый') + ' дым? Это цель — ' + nm + '. ' + dist + ' метров ' + dir + ' от нас. Разрешаю работу!'
      ];
      this.radioText('jtac', lines[Math.floor(Math.random() * lines.length)]);
    },
    linked: function (e) { return this.known(e) || (e.linkT != null && this.time - e.linkT < 2); },
    // кормовые стрелки бомбардировщиков (игрок и ИИ): очередь по истребителю в заднюю полусферу
    tailGuns: function (dt) {
      for (var i = 0; i < this.entities.length; i++) {
        var ac = this.entities[i];
        if (!ac.alive || ac.kind !== 'air' || !SF.TAILGUN[ac.spec.id]) continue;
        if (ac.tailAmmo == null) ac.tailAmmo = SF.TAILGUN[ac.spec.id];
        ac.tgCd = (ac.tgCd || 0) - dt;
        if (ac.tgCd > 0 || ac.tailAmmo <= 0) continue;
        ac.tgCd = 0.3;
        var best = null, bd = 1500;
        for (var j = 0; j < this.entities.length; j++) {
          var e = this.entities[j];
          if (!e.alive || e.kind !== 'air' || e.side === ac.side || e.side === 'neutral' || e.isMissileTarget) continue;
          var d = e.pos.distanceTo(ac.pos); if (d > bd) continue;
          tv.copy(e.pos).sub(ac.pos).normalize();
          if (tv.dot(ac.fwd) > -0.45) continue; // только задняя полусфера ±60°
          best = e; bd = d;
        }
        if (!best) { ac.tgBurst = 0; continue; }
        if (!ac.tgBurst) { ac.tgBurst = 1; if (ac.isPlayer && this.time - (this._tgT || -99) > 12) { this._tgT = this.time; this.radioText('self', 'Стрелок: истребитель на шести, ' + Math.round(bd) + ' метров — открываю огонь!'); } }
        // очередь 8 выстрелов, упреждение с ошибкой
        var from = ac.pos.clone().addScaledVector(ac.fwd, -ac.radius * 0.95), tt = bd / 900;
        var aim = best.pos.clone().addScaledVector(best.vel, tt).sub(from).normalize();
        for (var k = 0; k < 8 && ac.tailAmmo > 0; k++, ac.tailAmmo--) {
          var dir = aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.035, (Math.random() - 0.5) * 0.035, (Math.random() - 0.5) * 0.035)).normalize();
          this.spawnBullet(from, dir.multiplyScalar(900).add(ac.vel).normalize(), 900 + ac.speed, ac.side, 7, ac, 1.8);
        }
        ac.tgCd = 0.55 + Math.random() * 0.5;
        if (ac.isPlayer || ac.pos.distanceTo(this.camera.position) < 1500) SF.Audio.gun(false);
      }
    },
    known: function (e) { return !SF.real() || e.side === 'blue' || (e.spotT != null && this.time - e.spotT < (e.kind === 'air' ? 4 : 25)); },
    los: function (a, b) {
      for (var k = 1; k < 8; k++) {
        var f = k / 8, x = a.x + (b.x - a.x) * f, z = a.z + (b.z - a.z) * f, y = a.y + (b.y + 3 - a.y) * f;
        if (this.world.height(x, z) > y + 5) return false;
      }
      return true;
    },
    cycleLock: function () {
      var c = this.lockCandidates();
      if (!c.length) { this.lockTarget = null; this.hint('Нет целей для захвата'); return; }
      var idx = -1;
      for (var i = 0; i < c.length; i++) if (c[i].e === this.lockTarget) idx = i;
      this.lockTarget = c[(idx + 1) % c.length].e;
      this.lockT = 0;
      SF.Audio.beep(1200, 0.06, 0.1);
    },
    updateLock: function (dt) {
      var p = this.player; if (!p.alive) { this.lockTarget = null; return; }
      var w = p.weapon();
      var t = this.lockTarget;
      if (t && !t.alive) { this.lockTarget = t = null; }
      // автозахват для ИК
      if (w && w.def.kind === 'ir') {
        if (!t || t.kind !== 'air') {
          var c = this.lockCandidates().filter(function (x) { return x.ang < w.def.cone * DEG && x.d < w.def.range * (SF.Game.world.weather.vis || 1); });
          this.irCand = c.length ? c[0].e : null;
        } else this.irCand = t;
        if (this.irCand) { this.lockT += dt; } else this.lockT = 0;
        SF.Audio.lock(this.irCand != null, this.lockT > 0.6 ? 1400 : 700);
      } else { this.irCand = null; SF.Audio.lock(false); }
      if (t) {
        var d = t.pos.distanceTo(p.pos), ang = p.fwd.angleTo(tv.copy(t.pos).sub(p.pos));
        var maxR = t.kind === 'air' ? p.radar * 1.2 : 60000;
        var maxA = t.kind === 'air' ? 75 * DEG : (w && w.def.kind === 'cruise' ? Math.PI : 80 * DEG);
        if (d > maxR || ang > maxA) { this.lockTarget = null; this.hint('Захват потерян'); }
        else this.lockT += dt;
      }
    },

    // ================= СТРЕЛЬБА ИГРОКА =================
    playerFire: function () {
      var p = this.player; if (!p.alive) return;
      var w = p.weapon();
      if (!w || w.n <= 0) { this.hint('Нет боеприпасов — выберите другое оружие (1-9 / H)'); p.selectNext(); return; }
      var k = w.def.kind, id = w.id, t = this.lockTarget;
      if (p.grounded) { this.hint('Нельзя применять оружие на земле'); return; }
      if (k === 'ir') {
        var tgt = (t && t.kind === 'air') ? t : (this.lockT > 0.6 ? this.irCand : null);
        this.fireMissile(p, id, tgt); return;
      }
      if (k === 'radar') {
        if (!t || t.kind !== 'air') { this.hint('Нужен радиолокационный захват (R)'); return; }
        if (t.pos.distanceTo(p.pos) > w.def.range * 1.15) { this.hint('Цель вне дальности пуска'); return; }
        this.fireMissile(p, id, t); return;
      }
      if (k === 'arm') {
        var em = (t && t.emitter) ? t : null;
        if (!em) { var c = this.lockCandidates(); em = c.length ? c[0].e : null; }
        if (!em) { this.hint('Нет излучающих РЛС в секторе'); return; }
        this.fireMissile(p, id, em); return;
      }
      if (k === 'agm' || k === 'ship' || k === 'cruise') {
        if (!t || t.kind === 'air') { this.hint('Захватите цель (R)'); return; }
        if (t.pos.distanceTo(p.pos) > w.def.range * 1.1) { this.hint('Цель вне дальности пуска'); return; }
        this.fireMissile(p, id, t); return;
      }
      if (SF.isBombKind(k)) {
        if (p.mesh.userData.bayDoors.length && (p.spec.bay || (p.spec.bayInt && !(k === 'bomb' && false)))) {
          if (p.bayT < 0.85) { this.hint(p.bayOpen ? 'Створки открываются…' : 'Откройте бомбовый отсек (B)'); return; }
        }
        var n = Math.min(p.salvo, w.n);
        for (var i = 0; i < n; i++) this.releaseBomb(p, id, i * (p.spec.cls === 'strategic' || p.spec.cls === 'medium' ? 0.18 : 0.12), t && t.kind !== 'air' ? t : null);
        if (n > 1) this.hint('Сброс серии: ' + n);
        return;
      }
      if (k === 'rocket') { this.fireRockets(p, id); return; }
      if (k === 'gunship') { this.gunshipFire(id); return; }
      if (k === 'cargo') { this.dropCargo(); return; }
    },
    dropCargo: function () {
      var p = this.player; if (!p.ammo.cargo) return;
      p.ammo.cargo--;
      var pos = p.pos.clone().addScaledVector(p.fwd, -p.radius).addScaledVector(p.up, -2);
      var pc = this.fx.parachute(pos, p.vel.clone().multiplyScalar(0.6), true);
      var self = this;
      pc.onLand = function (c) {
        var zones = self.groupAll('dz');
        var ok = zones.some(function (z) { return z.pos.distanceTo(c.g.position) < 320; });
        self.cargoLanded = (self.cargoLanded || 0) + 1;
        if (ok) { self.cargoOk = (self.cargoOk || 0) + 1; self.hint('Груз в зоне сброса!'); } else self.hint('Груз вне зоны сброса');
      };
      this.hint('Груз сброшен');
    },

    // ---------- AC-130 ----------
    initGunship: function () {
      var p = this.player;
      var c = this.mission.gunshipCenter ? this.mission.gunshipCenter(this) : this.site('A');
      this.gs = { center: new THREE.Vector3(c.x, 0, c.z), r: 2600, alt: 2600, yaw: 0, pitch: -0.5, fov: 30, aim: new THREE.Vector3(), cd: {} };
      p.pos.set(c.x + this.gs.r, this.gs.alt, c.z);
      this.camMode = 'sensor';
      this.hint('Ганшип: камера наведения — мышь/стрелки, огонь — Пробел/Enter, оружие — 1/2, колесо — зум');
    },
    gunshipStep: function (dt) {
      var p = this.player, gs = this.gs;
      // автопилот: левый вираж вокруг центра
      tv.set(p.pos.x - gs.center.x, 0, p.pos.z - gs.center.z);
      var dist = tv.length(); tv.normalize();
      var tang = tv2.set(tv.z, 0, -tv.x); // против часовой: цель слева
      var want = tang.clone().addScaledVector(tv, (gs.r - dist) / gs.r * 1.2).normalize();
      if (this.act('rollL')) gs.r = Math.max(1500, gs.r - 300 * dt);
      if (this.act('rollR')) gs.r = Math.min(5000, gs.r + 300 * dt);
      if (this.act('thrUp')) gs.alt = Math.min(5000, gs.alt + 150 * dt);
      if (this.act('thrDown')) gs.alt = Math.max(1200, gs.alt - 150 * dt);
      want.y = (gs.alt - p.pos.y) / 1500;
      p.ai = p.ai || new SF.AI(p, { mode: 'orbit' });
      p.ai.steer(want.normalize(), p.vmaxU * 0.6, dt);
      p.fuel = Math.max(0, p.fuel - 0.4 * dt);
      // управление сенсором
      var s = 0.9 * dt;
      if (this.act('pitchUp')) gs.pitch += s; if (this.act('pitchDown')) gs.pitch -= s;
      if (this.act('yawL')) gs.yaw += s; if (this.act('yawR')) gs.yaw -= s;
      if (this.mouse.down || this.mouse.rdown || document.pointerLockElement) { gs.yaw -= this.mouse.dx * 0.002 * gs.fov / 40; gs.pitch -= this.mouse.dy * 0.002 * gs.fov / 40; }
      gs.pitch = Math.max(-1.45, Math.min(-0.1, gs.pitch));
      if (this.mouse.wheel) { gs.fov = Math.max(6, Math.min(60, gs.fov * (1 + this.mouse.wheel * 0.12))); }
      if (this.act('gun')) this.gunshipFire(p.slots[p.sel]);
    },
    gunshipFire: function (id) {
      var p = this.player, gs = this.gs; if (!gs || !id || !p.ammo[id]) return;
      var def = SF.WEAPONS[id];
      gs.cd[id] = gs.cd[id] || 0;
      if (this.time < gs.cd[id]) return;
      gs.cd[id] = this.time + 1 / def.rate;
      p.ammo[id]--;
      var from = p.pos.clone().addScaledVector(p.up, -2);
      var aim = gs.aim.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
      this.fireShell(from, aim, def.speed, def, p);
      SF.Audio.cannon(def.radius > 20);
      if (def.radius > 20) this.fx.shake = Math.max(this.fx.shake, 0.4);
    },

    // ================= КОМАНДЫ ВЕДОМЫМ =================
    wingmen: function () { var p = this.player; return this.entities.filter(function (e) { return e.alive && e.ai && e.ai.leader === p; }); },
    wingCommand: function (n) {
      this.cmdMenu = false;
      var w = this.wingmen(); if (!w.length) { this.hint('Нет ведомых'); return; }
      var self = this, txt;
      w.forEach(function (e) {
        var ai = e.ai;
        if (n === 1) { ai.cmd = null; ai.mode = 'formation'; ai.engageNear = false; txt = 'Держим строй.'; }
        if (n === 2) { ai.cmd = null; ai.mode = 'formation'; ai.engageNear = true; txt = 'Следуем за вами, атакуем по обстановке.'; }
        if (n === 3) { ai.cmd = 'engage'; ai.target = self.lockTarget && self.lockTarget.kind === 'air' ? self.lockTarget : null; if (self.lockTarget && self.lockTarget.kind !== 'air') { ai.cmd = 'strike'; ai.targetGroup = null; ai.mode = 'strike'; ai.target = self.lockTarget; ai.targetGroup = self.lockTarget.group; } txt = 'Атакуем цель!'; }
        if (n === 4) { var bg = self.mission.escortGroup; if (bg && self.groupAlive(bg).length) { ai.cmd = null; ai.mode = 'escort'; ai.escort = self.groupAlive(bg)[0]; txt = 'Прикрываем бомбардировщики.'; } else txt = 'Некого прикрывать.'; }
        if (n === 5) { ai.cmd = null; ai.mode = 'escort'; ai.escort = self.player; txt = 'Прикрываю вас!'; }
        if (n === 6) { ai.cmd = null; ai.mode = 'rtb'; txt = 'Возвращаемся на базу.'; }
      });
      if (txt) this.radioText('wing', txt);
    },

    // ================= ОБНОВЛЕНИЕ =================
    loop: function () {
      var now = performance.now();
      var dt = Math.min(0.05, (now - this.lastT) / 1000);
      this.lastT = now;
      if (!this.running) return;
      // замедление на эффектных моментах (сбитие вблизи, столкновение)
      if (this.slowT > 0 && !this.paused) { this.slowT -= dt; dt *= 0.3; }
      if (!this.paused) {
        var steps = this.timeScale > 1 && this.canCompress() ? this.timeScale : 1;
        if (steps !== this.timeScale) this.timeScale = 1;
        for (var s = 0; s < steps; s++) this.update(dt);
      }
      this.updateCamera(dt);
      if (!this.paused) this.feel(dt);
      this.world.update(dt, this.camera.position, this.player.pos);
      this.renderer.render(this.scene, this.camera);
      this.renderBombCam(dt);
      SF.HUD.draw(this, dt);
      if (SF.UI.touchFrame) SF.UI.touchFrame(this);
      this.mouse.dx = 0; this.mouse.dy = 0; this.mouse.wheel = 0;
    },
    // столкновения в воздухе: оба самолёта теряют крылья и падают
    airCollisions: function () {
      var A = this.entities, n = A.length;
      for (var i = 0; i < n; i++) {
        var a = A[i]; if (!a.alive || a.kind !== 'air' || a.grounded || a.isMissileTarget || (a.ai && (a.ai.waitTakeoff || a.ai.delayT > 0))) continue;
        for (var j = i + 1; j < n; j++) {
          var b = A[j]; if (!b.alive || b.kind !== 'air' || b.grounded || b.isMissileTarget || (b.ai && (b.ai.waitTakeoff || b.ai.delayT > 0))) continue;
          if ((a.ai && a.ai.mode === 'tanker') || (b.ai && b.ai.mode === 'tanker')) continue;
          var rr = (a.radius + b.radius) * 0.42, dx = a.pos.x - b.pos.x; if (dx > rr || dx < -rr) continue;
          if (a.pos.distanceToSquared(b.pos) > rr * rr) continue;
          this.fx.explosion(a.pos.clone().lerp(b.pos, 0.5), 18 + (a.radius + b.radius) * 0.4, { debris: 16 });
          [a, b].forEach(function (e, k) {
            var o = k ? a : b;
            e.loseWing(Math.random() < 0.5 ? 1 : -1, 0.5 + Math.random() * 0.5);
            e.lastAttacker = o;
            e.damage(9999, o, 'Столкновение в воздухе');
          });
          if (a.isPlayer || b.isPlayer) this.fx.shake = Math.max(this.fx.shake || 0, 2);
        }
      }
    },
    canCompress: function () {
      var p = this.player; if (!p.alive || p.grounded) return false;
      if (this.missiles.some(function (m) { return m.alive && m.target === p; })) return false;
      return !this.nearestEnemyAir(p, 15000);
    },
    controls: function () {
      var sens = SF.Save.data.settings.sens || 1, inv = SF.Save.data.settings.invert ? -1 : 1;
      var c = { pitch: 0, roll: 0, yaw: 0, thr: 0, ab: false };
      if (this.act('pitchUp')) c.pitch += 1; if (this.act('pitchDown')) c.pitch -= 1;
      if (this.act('rollL')) c.roll -= 1; if (this.act('rollR')) c.roll += 1;
      if (this.act('yawL')) c.yaw -= 1; if (this.act('yawR')) c.yaw += 1;
      if (this.act('thrUp')) c.thr += 1; if (this.act('thrDown')) c.thr -= 1;
      c.ab = this.act('ab');
      // РУД с сенсорного ползунка: тяга стремится к положению ползунка
      if (this.touch.thr != null && this.player) {
        var tt = Math.min(this.touch.thr, 0.98), dthr = tt - this.player.throttle;
        if (Math.abs(dthr) > 0.015) c.thr = dthr > 0 ? 1 : -1;
        if (this.touch.thr > 0.97) c.ab = true;
      }
      c.pitch += this.touch.pitch; c.roll += this.touch.roll; c.yaw += this.touch.yaw || 0;
      if (SF.Save.data.settings.mouse && document.pointerLockElement) {
        this.mouseStick = this.mouseStick || { x: 0, y: 0 };
        this.mouseStick.x = Math.max(-1, Math.min(1, this.mouseStick.x + this.mouse.dx * 0.004));
        this.mouseStick.y = Math.max(-1, Math.min(1, this.mouseStick.y + this.mouse.dy * 0.004));
        this.mouseStick.x *= 0.96; this.mouseStick.y *= 0.96;
        c.roll += this.mouseStick.x; c.pitch += this.mouseStick.y;
      }
      c.pitch = Math.max(-1, Math.min(1, c.pitch * sens * inv)); c.roll = Math.max(-1, Math.min(1, c.roll * sens));
      // плавность ввода
      this.ctl = this.ctl || { pitch: 0, roll: 0, yaw: 0 };
      var k = 0.25;
      this.ctl.pitch += (c.pitch - this.ctl.pitch) * k; this.ctl.roll += (c.roll - this.ctl.roll) * k; this.ctl.yaw += (c.yaw - this.ctl.yaw) * k;
      return { pitch: this.ctl.pitch, roll: this.ctl.roll, yaw: this.ctl.yaw, thr: c.thr, ab: c.ab };
    },
    update: function (dt) {
      this.time += dt;
      var p = this.player;
      // таймеры
      for (var i = this.timers.length - 1; i >= 0; i--) { var tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
      this.airCollisions();
      this.jtac(dt);
      if (p.alive && SF.Tricks && !this.gs) SF.Tricks.step(this, p, dt);
      // игрок
      if (p.alive) {
        if (this.gs && !p.grounded) {
          this.gunshipStep(dt);
          SF.setFlame(p.mesh, 0.7, 0, this.time); p.sync();
        } else {
          var c = this.controls();
          p.update(dt, c);
          if (this.act('gun') && p.gunAmmo > 0 && !p.grounded) {
            p.gunCd -= dt;
            var rate = p.spec.gun && p.spec.gun.heavy ? 0.035 : 0.045;
            while (p.gunCd <= 0) { p.gunCd += rate; this.fireGun(p, null); }
            // отдача: тяжёлая пушка заметно тормозит самолёт и трясёт нос
            var heavyG = p.spec.gun && p.spec.gun.heavy;
            p.vel.addScaledVector(p.fwd, -(heavyG ? 5.5 : 2.2) * dt);
            if (!p.firingT) p.firingT = 0; p.firingT += dt;
            this.fx.shake = Math.max(this.fx.shake, heavyG ? 0.35 : 0.18);
            p.gunBuzz = heavyG ? 1 : 0.5;
          } else { p.gunCd = 0; p.gunBuzz = 0; }
        }
        this.updateLock(dt);
        this.spot(dt);
        this.tailGuns(dt);
        if (p.ai && !this.gs) p.ai = null;
        this.checkRefuel(dt);
      } else p.update(dt);
      // ИИ и объекты
      for (var j = 0; j < this.entities.length; j++) {
        var e = this.entities[j];
        if (e === p) continue;
        if (e.ai && e.ai.waitTakeoff) { continue; }
        if (e.ai && e.ai.delayT > 0) { e.ai.delayT -= dt; if (e.ai.delayT <= 0) { e.mesh.visible = true; e.pos.copy(p.pos).add(new THREE.Vector3(0, 30, 0)).addScaledVector(p.fwd, -300); e.q.copy(p.q); e.fwd.copy(p.fwd); e.speed = Math.max(p.speed, e.stallU * 1.4); } continue; }
        e.update(dt);
        if (e.despawn && e.alive) { e.alive = false; e.mesh.visible = false; e.despawned = true; }
        if (e.hidden !== undefined && e.alive) e.mesh.visible = !e.hidden;
      }
      // удаление мёртвых невидимых
      this.updateMissiles(dt); this.updateBombs(dt); this.updateBullets(dt); this.updateRockets(dt); this.updateDecoys(dt); this.updateShells(dt);
      this.fx.update(dt, this.world);
      if (p) {
        if (!this.vortex || this.vortex.mesh.parent !== this.scene) this.vortex = new SF.Vortex(this.scene);
        this.vortex.update(p, dt, this.camera);
        SF.wingVapor(p, dt);
      }
      if (this.lastBombEnd) { this.lastBombEnd.t -= dt; if (this.lastBombEnd.t <= 0) { this.lastBombEnd = null; if (!this.lastBomb) this.bcamInit = false; } }
      // миссия
      this.evalT = (this.evalT || 0) - dt;
      if (this.evalT <= 0) { this.evalT = 0.4; SF.Missions.evaluate(this); }
      if (this.mission.update) this.mission.update(this, dt);
      // звук
      if (p.alive) SF.Audio.setEngine(p.throttle, p.ab, p.speed, this.camMode !== 'cockpit', p.spec.cls, p.g);
      else SF.Audio.setEngine(0, 0, 0, true, 'x');
      // предупреждения
      var inc = this.incomingFor(p);
      SF.Audio.warn(!!inc && p.alive && Math.floor(this.time * 4) % 2 === 0);
    },
    checkRefuel: function (dt) {
      var p = this.player; this.refuel = null;
      var tk = this.entities.filter(function (e) { return e.alive && e.ai && e.ai.mode === 'tanker' && e.side === 'blue'; })[0];
      if (!tk) return;
      var drogue = tv.copy(tk.pos).addScaledVector(tk.fwd, -tk.radius * 1.2 - 25).addScaledVector(tk.up, -8);
      var d = drogue.distanceTo(p.pos);
      this.refuel = { tanker: tk, dist: d, dv: p.speed - tk.speed, point: drogue.clone() };
      if (d < 45 && Math.abs(p.speed - tk.speed) < 18) {
        p.fuel = Math.min(p.fuelMax, p.fuel + p.fuelMax * 0.06 * dt);
        this.refuel.active = true;
        this.refuelTotal = (this.refuelTotal || 0) + dt;
      }
    },

    // ================= КАМЕРА =================
    cycleCam: function () {
      var modes = this.gs ? ['sensor', 'chase', 'orbit'] : ['chase', 'cockpit', 'pilot', 'orbit', 'target', 'weapon', 'flyby'];
      if (!(SF.PilotCam && SF.PilotCam.available(this.player))) modes = modes.filter(function (m) { return m !== 'pilot'; });
      var i = modes.indexOf(this.camMode);
      this.camMode = modes[(i + 1) % modes.length];
      if (this.camMode === 'flyby') this.flybyPos = null;
      var names = { chase: 'Камера: сзади', cockpit: 'Камера: кабина', pilot: 'Камера: на пилота', orbit: 'Камера: свободная (мышь)', target: 'Камера: на цель', weapon: 'Камера: оружие', flyby: 'Камера: пролёт', sensor: 'Камера: прицельная система' };
      this.hint(names[this.camMode]);
    },
    // динамика головы пилота: пружина-демпфер от ускорений в связанных осях + отставание от угловых скоростей + вибрация планера
    headDyn: function (p, dt) {
      var H = this.hdS || (this.hdS = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, pv: p.vel.clone(), pq: p.q.clone(), rr: 0, rp: 0, ry: 0, wr: 0, wp: 0, wy: 0, t: 0, out: {} });
      dt = Math.max(1e-3, Math.min(0.05, dt));
      var ax = 0, ay = 0, az = 0;
      if (p.alive && !p.dead) {
        var acc = tv2.copy(p.vel).sub(H.pv).divideScalar(dt); acc.y += 9.81; // удельная сила (то, что чувствует тело)
        var rt = tv.crossVectors(p.up, p.fwd);
        ax = acc.dot(rt) / 9.81; ay = acc.dot(p.up) / 9.81; az = acc.dot(p.fwd) / 9.81;
        if (!isFinite(ax + ay + az)) ax = ay = az = 0;
        ax = Math.max(-3, Math.min(3, ax)); ay = Math.max(-4, Math.min(11, ay)); az = Math.max(-3, Math.min(3, az));
      } else ay = 1;
      H.pv.copy(p.vel);
      // угловые скорости планера (связанные оси)
      var dq = tq.copy(H.pq).invert().multiply(p.q); H.pq.copy(p.q);
      var wR = 2 * dq.z / dt, wP = -2 * dq.x / dt, wY = -2 * dq.y / dt;
      if (dq.w < 0) { wR = -wR; wP = -wP; wY = -wY; }
      var kw = Math.min(1, dt * 12); H.wr += (wR - H.wr) * kw; H.wp += (wP - H.wp) * kw; H.wy += (wY - H.wy) * kw;
      // смещение головы: перегрузка вниз, боковые и продольные рывки
      var tx = -ax * 0.035, ty = -(ay - 1) * 0.011, tz = -az * 0.025;
      var K = 70, C = 11;
      H.vx += (K * (tx - H.x) - C * H.vx) * dt; H.vy += (K * (ty - H.y) - C * H.vy) * dt; H.vz += (K * (tz - H.z) - C * H.vz) * dt;
      H.x += H.vx * dt; H.y += H.vy * dt; H.z += H.vz * dt;
      // голова отстаёт от вращения: при резком крене горизонт уходит, кабина чуть «проворачивается» вокруг взгляда
      var tr = H.wr * 0.035, tp = -H.wp * 0.02 - Math.max(0, ay - 1) * 0.006, ty2 = H.wy * 0.03;
      var kr = Math.min(1, dt * 9); H.rr += (tr - H.rr) * kr; H.rp += (tp - H.rp) * kr; H.ry += (ty2 - H.ry) * kr;
      // вибрация: двигатель, скоростной напор, бафтинг, перегрузка, пуск
      H.t += dt;
      var q = p.alive ? Math.min(1, p.speed / Math.max(1, p.vmaxU)) : 0;
      var vib = 0.0006 + q * q * 0.0012 + (p.gunBuzz || 0) * 0.006 + (p.buffet || 0) * 0.012 + Math.max(0, ay - 5) * 0.0007 + (p.ab || 0) * 0.0008 + (this.fx ? this.fx.shake * 0.02 : 0);
      if (p.grounded) vib += Math.min(1, p.speed / 40) * 0.004;
      var t = H.t, o = H.out;
      o.x = H.x; o.y = H.y + Math.sin(t * 71) * vib * 0.6; o.z = H.z;
      o.rr = H.rr + (Math.sin(t * 53.1) + Math.sin(t * 37.7)) * vib * 0.5;
      o.rp = H.rp + (Math.sin(t * 61.3) + Math.sin(t * 29.3)) * vib * 0.5;
      o.ry = H.ry + Math.sin(t * 43.9) * vib * 0.3;
      return o;
    },
    updateCamera: function (dt) {
      var cam = this.camera, p = this.player, mode = this.camMode;
      var R = p.radius;
      if (this.mouse.wheel && mode !== 'sensor') this.camDist = Math.max(0.4, Math.min(4, this.camDist * (1 + this.mouse.wheel * 0.1)));
      p.mesh.visible = !(mode === 'cockpit' && p.alive) && !(p.dead && !p.falling && p.deathT > 1);
      if (p.dead && !p.falling) p.mesh.visible = false;
      var fov = 65;
      cam.near = 0.5;
      if (mode === 'chute' && this.chute) {
        var cp = this.chute.g.position;
        cam.position.lerp(tv.copy(cp).add(new THREE.Vector3(30, 12, 30)), 0.1); cam.up.set(0, 1, 0); cam.lookAt(cp);
      } else if (mode === 'sensor' && this.gs && p.alive) {
        var gs = this.gs;
        // направление сенсора: относительно направления на центр орбиты (влево)
        var base = Math.atan2(gs.center.x - p.pos.x, gs.center.z - p.pos.z) + gs.yaw;
        var dir = tv.set(Math.sin(base) * Math.cos(gs.pitch), Math.sin(gs.pitch), Math.cos(base) * Math.cos(gs.pitch));
        cam.position.copy(p.pos).addScaledVector(p.up, -3);
        cam.up.set(0, 1, 0);
        cam.lookAt(tv2.copy(cam.position).add(dir));
        fov = gs.fov;
        // точка прицеливания
        var pt = cam.position.clone();
        for (var i = 0; i < 400; i++) { pt.addScaledVector(dir, 25); if (pt.y < this.world.ground(pt.x, pt.z)) break; }
        gs.aim.copy(pt);
        p.mesh.visible = false;
      } else if (mode === 'cockpit') {
        var P = p.mesh.userData.P;
        var cz = P.canopy ? P.canopy.z : P.L * 0.35, cy = P.canopy ? P.canopy.y + P.canopy.h * 0.5 : 1.5;
        cam.position.copy(p.pos).addScaledVector(p.fwd, cz).addScaledVector(p.up, cy);
        if (SF.Cockpit && SF.Cockpit.heavy && SF.Cockpit.owner === p) cam.position.addScaledVector(tv.crossVectors(p.up, p.fwd), 0.55);
        cam.quaternion.copy(p.q).multiply(tq.setFromAxisAngle(UP, Math.PI));
        if (SF.Cockpit) SF.Cockpit.place(cam.position, cam.quaternion);
        // голова пилота на «пружине»: перегрузка вдавливает в кресло, рывки качают, голова чуть отстаёт от вращения планера —
        // кабина и самолёт двигаются как одно целое, мир за остеклением вращается
        var hd = this.headDyn(p, dt);
        cam.position.addScaledVector(tv.crossVectors(p.up, p.fwd), hd.x).addScaledVector(p.up, hd.y).addScaledVector(p.fwd, hd.z);
        // обзор головой: правая кнопка мыши / свободный взгляд
        if (this.mouse.rdown) { this.headLook = this.headLook || { y: 0, p: 0 }; this.headLook.y = Math.max(-2.4, Math.min(2.4, this.headLook.y - this.mouse.dx * 0.005)); this.headLook.p = Math.max(-0.6, Math.min(1.2, this.headLook.p - this.mouse.dy * 0.005)); }
        else if (this.headLook) { this.headLook.y *= 0.88; this.headLook.p *= 0.88; }
        if (this.headLook) { cam.rotateY(this.headLook.y); cam.rotateX(this.headLook.p); }
        cam.rotateX(-0.07 + hd.rp); cam.rotateY(hd.ry); cam.rotateZ(hd.rr);
        cam.near = 0.05;
        fov = 80;
      } else if (mode === 'pilot' && p.alive && SF.PilotCam && SF.PilotCam.available(p)) {
        SF.PilotCam.update(this, dt, true);
        fov = 80;
      } else if (mode === 'weapon' && (this.lastBomb || this.lastBombEnd || this.lastPlayerMissile())) {
        var obj = this.lastBomb || this.lastPlayerMissile();
        if (obj) {
          var v = tv.copy(obj.vel || obj.dir).normalize();
          var want = tv2.copy(obj.pos).addScaledVector(v, -25).add(new THREE.Vector3(0, 6, 0));
          cam.position.lerp(want, 0.25); cam.up.set(0, 1, 0); cam.lookAt(tv.copy(obj.pos).addScaledVector(v, 60));
        } else { cam.up.set(0, 1, 0); cam.lookAt(this.lastBombEnd.pos); }
      } else if (mode === 'orbit' || (mode === 'target' && !this.lockTarget) || (mode === 'weapon') || mode === 'flyby' && false) {
        if (this.mouse.down || this.mouse.rdown) { this.orbit.yaw -= this.mouse.dx * 0.006; this.orbit.pitch = Math.max(-1.3, Math.min(1.4, this.orbit.pitch + this.mouse.dy * 0.006)); }
        var dist = (R * 3 + 14) * this.camDist;
        var yaw = this.orbit.yaw + p.heading() + Math.PI;
        cam.position.set(p.pos.x + Math.sin(yaw) * Math.cos(this.orbit.pitch) * dist, p.pos.y + Math.sin(this.orbit.pitch) * dist, p.pos.z + Math.cos(yaw) * Math.cos(this.orbit.pitch) * dist);
        cam.up.set(0, 1, 0); cam.lookAt(p.pos);
      } else if (mode === 'target' && this.lockTarget) {
        var t = this.lockTarget;
        var dirT = tv.copy(t.pos).sub(p.pos).normalize();
        var d2 = (R * 2.6 + 14) * this.camDist;
        var wantT = tv2.copy(p.pos).addScaledVector(dirT, -d2).addScaledVector(UP, R * 0.6 + 4);
        cam.position.lerp(wantT, 0.2); cam.up.lerp(p.up, 0.1); cam.lookAt(t.pos);
      } else if (mode === 'flyby') {
        if (!this.flybyPos || this.flybyPos.distanceTo(p.pos) > 900 + R * 10 || (tv.copy(this.flybyPos).sub(p.pos).dot(p.fwd) < -400)) {
          this.flybyPos = p.pos.clone().addScaledVector(p.vel, 3.5).add(new THREE.Vector3((Math.random() - 0.5) * 60 + R * 1.5, 8 + Math.random() * 20, (Math.random() - 0.5) * 60));
          var gy = this.world.ground(this.flybyPos.x, this.flybyPos.z);
          if (this.flybyPos.y < gy + 3) this.flybyPos.y = gy + 3;
        }
        cam.position.copy(this.flybyPos); cam.up.set(0, 1, 0); cam.lookAt(p.pos);
        fov = 45;
      } else {
        // погоня
        var dist2 = (R * 1.8 + 7) * this.camDist;
        var look = (mode === 'chase' && (this.mouse.rdown)) ? 1 : 0;
        if (look) { this.orbit.yaw -= this.mouse.dx * 0.006; this.orbit.pitch = Math.max(-1.2, Math.min(1.2, this.orbit.pitch + this.mouse.dy * 0.006)); }
        else { this.orbit.yaw *= 0.9; this.orbit.pitch += (0.15 - this.orbit.pitch) * 0.1; }
        this.camUp = this.camUp || new THREE.Vector3(0, 1, 0);
        this.camUp.lerp(p.grounded ? UP : p.up, 0.08).normalize();
        var off = tv.set(0, R * 0.45 + 2.2, -dist2);
        off.applyAxisAngle(new THREE.Vector3(1, 0, 0), -this.orbit.pitch * 0.6 + 0.09).applyAxisAngle(UP, this.orbit.yaw);
        var want2 = off.applyQuaternion(p.q).add(p.pos);
        if (!this.camInit) { cam.position.copy(want2); this.camInit = true; }
        cam.position.lerp(want2, p.alive ? 0.35 : 0.05);
        var gyc = this.world.ground(cam.position.x, cam.position.z) + 2;
        if (cam.position.y < gyc) cam.position.y = gyc;
        cam.up.copy(this.camUp);
        cam.lookAt(tv2.copy(p.pos).addScaledVector(p.fwd, R * 1.5).addScaledVector(p.up, R * 0.15));
        fov = 62 + Math.min(10, Math.max(0, (p.speed - p.vmaxU * 0.6) * 0.05)) + p.ab * 3;
      }
      // пуск ракеты: толчок и вибрация планера (сильнее при отстреле тяжёлой ракеты и зажигании рядом с кабиной)
      var LJ = this.launchJolt;
      if (LJ) {
        LJ.t += dt;
        var js = (LJ.heavy ? 1 : 0.75) * Math.exp(-LJ.t * 5);
        if (js < 0.02) this.launchJolt = null;
        else if (p.alive && (mode === 'cockpit' || mode === 'pilot' || mode === 'chase')) {
          var amp = mode === 'chase' ? 0.35 : 0.035;
          cam.position.addScaledVector(p.up, Math.sin(LJ.t * 48) * amp * js).addScaledVector(p.fwd, -Math.sin(LJ.t * 31) * amp * 0.6 * js);
          cam.rotateZ(LJ.side * 0.012 * js * Math.cos(LJ.t * 20)); cam.rotateX((Math.random() - 0.5) * 0.01 * js);
        }
      }
      if (this.fx.shake > 0.02 && mode !== 'cockpit' && mode !== 'pilot') {
        cam.position.x += (Math.random() - 0.5) * this.fx.shake * 2; cam.position.y += (Math.random() - 0.5) * this.fx.shake * 2;
      }
      if (SF.Cockpit) SF.Cockpit.update(this, dt, mode === 'cockpit' && p.alive);
      if (SF.PilotCam && (mode !== 'pilot' || !p.alive)) SF.PilotCam.update(this, dt, false);
      if (Math.abs(cam.fov - fov) > 0.1 || cam.near !== this._near) { this._near = cam.near; cam.fov += (fov - cam.fov) * 0.15; cam.updateProjectionMatrix(); }
      // эффект ТВ-камеры ганшипа
      var cv = this.renderer.domElement;
      var filt = mode === 'sensor' ? (this.mission.time === 'night' ? 'grayscale(1) invert(1) brightness(0.42) contrast(1.5)' : 'grayscale(1) contrast(1.35) brightness(' + ({ sunset: 1.4, dawn: 1.4 }[this.mission.time] || 1.05) + ')') : '';
      if (cv.style.filter !== filt) cv.style.filter = filt;
    },
    // ===== ощущение полёта: перегрузка, бафтинг, потоки воздуха =====
    feel: function (dt) {
      var p = this.player, cam = this.camera, mode = this.camMode;
      // 1) перегрузка: кровь отливает от глаз — края темнеют; отрицательная — краснеют
      var gl = p.alive && !p.grounded ? p.g : 1;
      this.gBlood = this.gBlood == null ? 0 : this.gBlood;
      var tgt = gl > 7 ? Math.min(1, (gl - 7) / 4) : gl < -1.5 ? -Math.min(1, (-gl - 1.5) / 2) : 0;
      this.gBlood += (tgt - this.gBlood) * Math.min(1, dt * (Math.abs(tgt) > Math.abs(this.gBlood) ? 0.9 : 1.6));
      var v = this.gVig || (this.gVig = (function () { var d = document.createElement('div'); d.id = 'gvig'; document.getElementById('hudwrap').appendChild(d); return d; })());
      var a = Math.abs(this.gBlood), sp = p.alive ? Math.max(0, p.speed / p.vmaxU - 0.7) : 0;
      var op = Math.min(0.92, a * 0.95 + sp * 0.35);
      if (Math.abs(op - (this._vigOp || 0)) > 0.01) { v.style.opacity = op.toFixed(2); this._vigOp = op; }
      var red = this.gBlood < -0.05;
      if (red !== this._vigRed) { v.classList.toggle('red', red); this._vigRed = red; }
      // 2) бафтинг и тряска: скорость у земли, форсаж, перегрузка, сваливание
      if (p.alive && !p.grounded && mode !== 'orbit' && mode !== 'flyby') {
        var alt = p.altitude(), t = this.time;
        var amp = (p.speed > p.vmaxU * 0.75 && alt < 300 ? (p.speed / p.vmaxU - 0.75) * 0.6 * (1 - alt / 300) : 0) + p.ab * 0.03 + Math.max(0, gl - 6) * 0.025 + (p.buffet != null ? p.buffet * 0.09 : (p.speed < p.stallU * 1.15 ? 0.06 : 0));
        if (amp > 0.002) {
          var k = mode === 'cockpit' ? 0.012 : 0.06;
          cam.rotateX((Math.sin(t * 37) + Math.sin(t * 23.3) * 0.6) * amp * k);
          cam.rotateZ((Math.sin(t * 29.7) + Math.sin(t * 41.1) * 0.5) * amp * k * 0.6);
        }
      }
      // ведомый предупреждает о противнике на хвосте
      this._sixT = (this._sixT || 0) - dt;
      if (p.alive && this._sixT < 0) {
        this._sixT = 1;
        var en = this.nearestEnemyAir(p, 1800);
        if (en && tv.copy(en.pos).sub(p.pos).dot(p.fwd) < 0 && this.time - (this._sixCall || -99) > 25 && this.groupAlive('wing').length) { this._sixCall = this.time; this.radio('wing', 'wing_spot'); }
      }
      // 3) потоки воздуха: светлые штрихи мимо камеры на большой скорости
      var S = this.streaks;
      if (!S) {
        var N = SF.isMobile ? 24 : 40, gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
        S = this.streaks = { N: N, pts: [], mesh: new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false })) };
        S.mesh.frustumCulled = false;
        for (var i = 0; i < N; i++) S.pts.push(new THREE.Vector3(0, -1e5, 0));
      }
      if (S.mesh.parent !== this.scene) this.scene.add(S.mesh);
      var f = p.alive && !p.grounded ? Math.max(0, Math.min(1, (p.speed / p.vmaxU - 0.45) / 0.4)) : 0;
      var low = p.alive ? Math.max(0, 1 - p.altitude() / 1500) : 0;
      S.mesh.material.opacity = f * (0.12 + low * 0.16) * (mode === 'cockpit' ? 0.6 : 1);
      S.mesh.visible = f > 0.02;
      if (S.mesh.visible) {
        var pos = S.mesh.geometry.attributes.position.array, fwd = tv.set(0, 0, -1).applyQuaternion(cam.quaternion);
        var vel = p.vel, len = 0.012 + f * 0.02;
        for (var j = 0; j < S.N; j++) {
          var q = S.pts[j];
          q.addScaledVector(vel, -dt);
          var rel = tv2.copy(q).sub(cam.position);
          if (rel.dot(fwd) < 2 || rel.lengthSq() > 160 * 160) {
            // новая частица впереди камеры, в стороне от центра
            var ang = Math.random() * Math.PI * 2, rr = 6 + Math.random() * 22;
            q.copy(cam.position).addScaledVector(fwd, 60 + Math.random() * 90);
            q.x += Math.cos(ang) * rr; q.y += Math.sin(ang) * rr * 0.7; q.z += Math.sin(ang * 1.7) * rr * 0.5;
          }
          pos[j * 6] = q.x; pos[j * 6 + 1] = q.y; pos[j * 6 + 2] = q.z;
          pos[j * 6 + 3] = q.x - vel.x * len; pos[j * 6 + 4] = q.y - vel.y * len; pos[j * 6 + 5] = q.z - vel.z * len;
        }
        S.mesh.geometry.attributes.position.needsUpdate = true;
      }
    },
    // окно «камера бомбы» как в War Thunder: ведёт сброшенную бомбу до взрыва
    pipRect: function () {
      var W = window.innerWidth, H = window.innerHeight, touch = SF.HUD.touch;
      var w = Math.round(Math.min(touch ? 260 : 360, W * (touch ? 0.3 : 0.28))), h = Math.round(w * 0.6);
      return touch ? { x: Math.round(W / 2 - w / 2), y: 46, w: w, h: h } : { x: W - w - 16, y: 196, w: w, h: h };
    },
    renderBombCam: function (dt) {
      var b = this.lastBomb, end = this.lastBombEnd;
      this.pipOn = false;
      if (SF.Save.data.settings.bombCam === false || this.camMode === 'weapon' || (!b && !end) || !this.player) return;
      var bc = this.bcam || (this.bcam = new THREE.PerspectiveCamera(48, 1.6, 1, 60000));
      var r = this.pipRect();
      bc.aspect = r.w / r.h; bc.updateProjectionMatrix();
      if (b) {
        var v = tv.copy(b.vel); if (v.lengthSq() < 1) v.set(0, -1, 0); v.normalize();
        var want = tv2.copy(b.pos).addScaledVector(v, -16); want.y += 5;
        if (!this.bcamInit) { bc.position.copy(want); this.bcamInit = true; } else bc.position.lerp(want, 0.35);
        bc.up.set(0, 1, 0); bc.lookAt(tv.copy(b.pos).addScaledVector(v, 30));
      } else {
        // после взрыва камера отходит и смотрит на разрыв
        bc.position.y += dt * 6;
        bc.position.lerp(tv2.copy(end.pos).add(tv.set(0, 38, 0)).addScaledVector(tv.copy(bc.position).sub(end.pos).setY(0).normalize(), 55), dt * 1.2);
        bc.up.set(0, 1, 0); bc.lookAt(end.pos);
      }
      var R2 = this.renderer, H = window.innerHeight, sm = R2.shadowMap.autoUpdate;
      R2.shadowMap.autoUpdate = false;
      R2.setScissorTest(true);
      R2.setViewport(r.x, H - r.y - r.h, r.w, r.h); R2.setScissor(r.x, H - r.y - r.h, r.w, r.h);
      R2.render(this.scene, bc);
      R2.setScissorTest(false);
      R2.setViewport(0, 0, window.innerWidth, H);
      R2.shadowMap.autoUpdate = sm;
      this.pipOn = true;
    },
    lastPlayerMissile: function () {
      for (var i = this.missiles.length - 1; i >= 0; i--) if (this.missiles[i].owner === this.player && this.missiles[i].alive) return this.missiles[i];
      return null;
    },

    // ================= ПАУЗА / ЗАВЕРШЕНИЕ =================
    togglePause: function () {
      if (this.over) return;
      this.paused = !this.paused;
      SF.UI.pauseMenu(this.paused);
      if (this.paused) { SF.Audio.setEngine(0, 0, 0, false, 'x'); SF.Audio.lock(false); SF.Audio.warn(false); if (window.speechSynthesis) speechSynthesis.cancel(); }
    },
    missionComplete: function () {
      if (this.missionDoneFlag) return;
      this.missionDoneFlag = true;
      SF.HUD.banner('ЗАДАНИЕ ВЫПОЛНЕНО', 'Вернитесь на базу или нажмите Backspace для завершения');
      this.radio('cmd', 'done', 1);
      if (this.mission.onComplete) this.mission.onComplete(this);
      var needLand = this.objectives.some(function (o) { return o.type === 'land' && o.state !== 'done'; });
      var self = this;
      if (!needLand) SF.setTimeoutGame(this, function () { if (!self.over && !self.player.grounded) self.endPrompt = true; }, 2);
    },
    missionFail: function (reason) {
      if (this.over || this.missionDoneFlag) return;
      SF.HUD.banner('ЗАДАНИЕ ПРОВАЛЕНО', reason || '');
      var self = this;
      this.failReason = reason;
      SF.setTimeoutGame(this, function () { self.finish(false, reason); }, 4);
      this.over = true;
    },
    finish: function (success, reason) {
      if (this.finished) return;
      this.finished = true; this.over = true; this.running = false;
      SF.Audio.stopLoops();
      if (window.speechSynthesis) speechSynthesis.cancel();
      this.renderer.domElement.style.filter = '';
      var res = SF.Missions.debrief(this, success && !this.failReason && (this.missionDoneFlag || this.mission.free), reason || this.failReason);
      SF.HUD.end();
      SF.UI.showDebrief(res);
    },
    cleanup: function () {
      this.running = false; this.finished = false; this.ejected = false; this.chute = null; this.gs = null; this.playerCarrier = null; this.landedAt = null;
      this.cargoOk = 0; this.cargoLanded = 0; this.refuelTotal = 0; this.failReason = null; this.endPrompt = false; this.lastBomb = null; this.lastBombEnd = null; this.camInit = false; this.allyCamUsed = 0; this.bcamInit = false;
      if (this.scene) {
        this.scene.traverse(function (o) { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); });
      }
      this.scene = null;
      SF.Audio.stopLoops();
    }
  });
})();
