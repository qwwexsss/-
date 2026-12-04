// SKYFRONT — сущности: самолёты (физика и ИИ), наземные объекты, корабли.
var SF = window.SF || (window.SF = {});

(function () {
  var DEG = Math.PI / 180, G = 9.81;
  var UP = new THREE.Vector3(0, 1, 0);
  var tv1 = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3(), tq = new THREE.Quaternion(), tm = new THREE.Matrix4(), te = new THREE.Euler();
  var nextId = 1;

  // ================= ЗАГРУЗКИ ИИ =================
  SF.aiLoadout = function (spec, role) {
    var out = [], arm = spec.arm || {}, load = 0;
    function addKind(kinds, n) {
      Object.keys(arm).forEach(function (id) {
        var w = SF.WEAPONS[id]; if (kinds.indexOf(w.kind) < 0 || n <= 0) return;
        if (SF.ADV_WEAPONS[id]) return;
        var c = Math.min(arm[id], n);
        if (out.some(function (o) { return o.id === id; })) return;
        out.push({ id: id, count: c }); n -= c;
      });
    }
    if (role === 'bomber') { addKind(['bomb'], 40); addKind(['gbomb'], 8); }
    else if (role === 'cruise') { addKind(['cruise'], 8); }
    else if (role === 'strike') { addKind(['agm', 'gbomb'], 4); addKind(['bomb', 'rocket'], 6); addKind(['ir'], 2); }
    else if (role === 'ship') { addKind(['ship'], 4); addKind(['ir'], 2); }
    else if (role === 'sead') { addKind(['arm'], 4); addKind(['ir'], 2); }
    else { addKind(['radar'], 4); addKind(['ir'], 2); }
    return out;
  };

  // ================= САМОЛЁТ =================
  SF.Aircraft = function (game, spec, side, o) {
    o = o || {};
    this.id = nextId++;
    this.game = game; this.spec = spec; this.side = side; this.kind = 'air';
    this.name = spec.name; this.type = spec.id; this.group = o.group || null; this.label = o.label || spec.name;
    this.isPlayer = !!o.player;
    var mods = o.mods || { thr: 1, vmax: 1, turn: 1, roll: 1, hp: 1, radar: 1, lock: 1, cm: 1, ecm: 0, mturn: 1, bombAcc: 1, fuel: 1 };
    this.mods = mods;
    var skill = o.skill != null ? o.skill : 0.6;
    this.skill = skill;
    this.vmaxU = SF.toU(spec.vmax * mods.vmax);
    this.stallU = SF.toU(spec.stall || 250);
    this.thr = spec.thr * mods.thr;
    this.abMul = spec.ab ? 1.45 : 1;
    this.kDrag = this.thr * this.abMul / (this.vmaxU * this.vmaxU);
    this.turnR = spec.turn * DEG * mods.turn;
    this.rollR = spec.roll * DEG * mods.roll;
    this.maxHp = spec.hp * mods.hp * (o.hpMul || 1); this.hp = this.maxHp;
    this.fuelMax = (spec.fuel || 600) * mods.fuel; this.fuel = this.fuelMax;
    this.radar = (spec.radar || 15000) * mods.radar;
    this.rcs = spec.rcs || 1;
    // особенности машины (УВТ, стреловидность, суперкруиз…)
    var ft = this.feat = (SF.FEAT && SF.FEAT[spec.id]) || {};
    if (ft.fbw) this.rollR *= 1.15;
    if (ft.rng) { this.fuelMax *= 1.25; this.fuel = this.fuelMax; }
    if (ft.alt) this.radar *= 1.25;
    this.radius = Math.max(spec.m.L, spec.m.span) * 0.45;
    this.alive = true; this.dead = false;
    this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.vel = new THREE.Vector3();
    this.fwd = new THREE.Vector3(0, 0, 1); this.up = new THREE.Vector3(0, 1, 0);
    this.speed = 0; this.throttle = 0.7; this.ab = 0; this.abOn = false;
    this.gearDown = false; this.gearT = 0; this.flaps = false; this.bayOpen = false; this.bayT = 0;
    this.grounded = false; this.onCarrier = null; this.catapult = false; this.hook = false;
    this.bank = 0; this.g = 1; this.aoa = 0; this.sweep = 0.2;
    this.parts = { engine: 100, wingL: 100, wingR: 100, tail: 100, gear: 100, fuel: 100, controls: 100 };
    this.flares = Math.round((spec.flares || 0) * mods.cm); this.chaff = Math.round((spec.chaff || 0) * mods.cm);
    this.ecm = (spec.ecmBase || 0) + mods.ecm;
    this.gunAmmo = spec.gun ? spec.gun.ammo : 0;
    this.gunCd = 0;
    // вооружение
    this.loadout = o.loadout || SF.aiLoadout(spec, o.role || 'fighter');
    this.ammo = {}; this.slots = [];
    var self = this, loadKg = 0;
    this.loadout.forEach(function (l) {
      var w = SF.WEAPONS[l.id]; if (!w || l.count <= 0) return;
      loadKg += (w.mass || 0) * l.count;
      if (w.kind === 'tank') { self.fuelMax *= 1 + w.fuel * l.count; self.fuel = self.fuelMax; return; }
      if (w.kind === 'pod') { if (w.ecm) self.ecm += w.ecm * 0.6; if (w.tpod) self.tpod = true; return; }
      self.ammo[l.id] = w.kind === 'gunship' ? l.count * (w.ammo || 1) : l.count; self.slots.push(l.id);
    });
    this.loadKg = loadKg;
    var lf = Math.min(1, loadKg / Math.max(1000, spec.load || 5000));
    this.massF = 1 + lf * 0.25;
    this.sel = 0;
    this.salvo = 1;
    this.lastShot = 0;
    this.cd = {};
    this.lockT = 0; this.target = null; this.lockTarget = null;
    this.smokeT = 0; this.killer = null;
    this.mesh = SF.buildAircraft(spec, { skin: o.skin, loadout: this.loadout, shadow: this.isPlayer, noGear: true, lod: !this.isPlayer });
    if (o.tail) SF.setTailNumber(this.mesh, o.tail);
    else if (spec.nation === 'ru' && this.mesh.userData.P && this.mesh.userData.P.comps) SF.setTailNumber(this.mesh, ('0' + (o.player ? 1 : 2 + Math.floor(Math.random() * 97))).slice(-2));
    if (this.isPlayer && SF.Game.quality !== 'low') this.mesh.userData.body.castShadow = true;
    game.scene.add(this.mesh);
    this.ai = this.isPlayer ? null : new SF.AI(this, o.ai || {});
    if (o.pos) this.pos.copy(o.pos);
    this.setHeading(o.hdg || 0, o.pitch || 0);
    this.speed = o.speed != null ? o.speed : this.vmaxU * 0.6;
    this.vel.copy(this.fwd).multiplyScalar(this.speed);
    this.home = o.home || null;
    this.objective = !!o.objective;
    this.friendlyLabel = o.friendlyLabel;
    this.sync();
  };
  var A = SF.Aircraft.prototype;
  // лётные ограничения по классу: предел перегрузки (+/−), постоянная времени отклика (инерция)
  var FMC = {
    strategic: { g: 2.5, gn: 1, tau: 0.8 }, stealthb: { g: 2.5, gn: 1, tau: 0.65 }, medium: { g: 3.5, gn: 1.5, tau: 0.5 },
    special: { g: 3, gn: 1, tau: 0.55 }, attacker: { g: 7, gn: 3, tau: 0.22 }, tactical: { g: 7.5, gn: 3, tau: 0.2 },
    interceptor: { g: 7, gn: 3, tau: 0.18 }, def: { g: 9, gn: 3, tau: 0.13 }
  };
  A.setHeading = function (hdg, pitch) {
    te.set(-(pitch || 0), hdg, 0, 'YXZ'); this.q.setFromEuler(te);
    this.fwd.set(0, 0, 1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q);
  };
  A.heading = function () { return Math.atan2(this.fwd.x, this.fwd.z); };
  A.sync = function () {
    this.mesh.position.copy(this.pos); this.mesh.quaternion.copy(this.q);
  };
  A.weapon = function () { var id = this.slots[this.sel]; return id ? { id: id, def: SF.WEAPONS[id], n: this.ammo[id] } : null; };
  A.selectNext = function () {
    if (!this.slots.length) return;
    for (var i = 1; i <= this.slots.length; i++) { var k = (this.sel + i) % this.slots.length; if (this.ammo[this.slots[k]] > 0) { this.sel = k; return; } }
  };
  A.altitude = function () { return this.pos.y - this.game.world.ground(this.pos.x, this.pos.z); };
  A.gearH = function () { return this.mesh.userData.gearH; };

  // ---------- физика игрока ----------
  A.stepPlayer = function (dt, c) {
    var spec = this.spec, p = this.parts;
    // эффективность рулей
    var corner = Math.max(this.stallU * 1.8, this.vmaxU * 0.38);
    var eff = Math.max(0.12, Math.min(1, (this.speed - this.stallU * 0.55) / (corner - this.stallU * 0.55)));
    if (this.speed > this.vmaxU * 0.85) eff *= 1 - 0.35 * Math.min(1, (this.speed / this.vmaxU - 0.85) / 0.25);
    var ctrlF = 0.5 + 0.5 * p.controls / 100;
    var turnR = this.turnR * eff * ctrlF / Math.sqrt(this.massF) * (0.55 + 0.45 * p.tail / 100);
    var rollR = this.rollR * eff * ctrlF * (0.5 + 0.5 * Math.min(p.wingL, p.wingR) / 100) / Math.sqrt(this.massF);
    if (this.flaps) turnR *= 1.1;
    var pitchIn = c.pitch, rollIn = c.roll, yawIn = c.yaw;
    var vtolHover = spec.vtol && this.flaps && this.speed < this.stallU * 1.3;
    // асимметрия крыла — увод по крену
    var asym = (p.wingR - p.wingL) / 100;
    rollIn += asym * 0.25;
    // оторванная часть крыла: подъёмная сила с одной стороны пропала — сильный крен в сторону потери
    var wl = this.wingLoss || null, lossL = wl ? wl[1] : 0, lossR = wl ? wl[-1] : 0, lost = lossL + lossR;
    if (lost) rollIn += (lossR - lossL) * 1.8;
    if (this.grounded) { this.stepGround(dt, c); return; }
    // полноценная аэродинамическая модель (аркадная — в настройках)
    if (!vtolHover && SF.Save.data.settings.fm !== 'arcade') {
      this.stepFlight(dt, c, rollIn, pitchIn, yawIn, eff, ctrlF, lost || 0);
      this.animParts(dt); this.checkGround(dt); return;
    }
    // вращение: предел перегрузки по классу, аэродинамический предел у сваливания, инерция тяжёлых машин
    var FM = FMC[spec.cls] || FMC.def;
    var dens = Math.exp(-Math.max(0, this.pos.y) / 9000);
    var stallEff = this.stallU * (1 + 0.5 * (1 - dens)) * Math.sqrt(this.massF);
    this.stallEff = stallEff;
    var spdC = Math.max(25, this.speed);
    var prMax = FM.g * G / (spdC * 1.1), prMin = -FM.gn * G / (spdC * 1.1);
    var pr = Math.max(prMin, Math.min(prMax, pitchIn * turnR)), rr = rollIn * rollR, yr = yawIn * turnR * 0.3;
    this.gLimited = pitchIn * turnR > prMax * 1.02;
    // у сваливания: срыв на крыло при резком взятии ручки
    this.aoaWarn = this.speed < stallEff * 1.3 && pitchIn > 0.55;
    if (this.aoaWarn && !this.rollKick && Math.random() < dt * 0.6 * (1.3 - this.speed / stallEff) * 3) this.rollKick = (Math.random() < 0.5 ? -1 : 1) * (1.2 + Math.random());
    if (this.rollKick) { rr += this.rollKick; this.rollKick *= Math.exp(-dt * 1.6); if (Math.abs(this.rollKick) < 0.05) this.rollKick = 0; }
    var kT = Math.min(1, dt / FM.tau);
    this.prS = (this.prS || 0) + (pr - (this.prS || 0)) * kT;
    this.rrS = (this.rrS || 0) + (rr - (this.rrS || 0)) * Math.min(1, dt / (FM.tau * 0.8));
    this.yrS = (this.yrS || 0) + (yr - (this.yrS || 0)) * kT;
    pr = this.prS; rr = this.rrS; yr = this.yrS;
    this.g = Math.max(-3, Math.min(14, (pr * this.speed) / G * 1.1 + this.up.y));
    // турбулентность
    var tb = this.game.world.weather.turb || 0;
    if (tb > 0) { pr += (Math.random() - 0.5) * tb * 0.08; rr += (Math.random() - 0.5) * tb * 0.15; }
    te.set(-pr * dt, -yr * dt, rr * dt, 'XYZ'); tq.setFromEuler(te);
    this.q.multiply(tq).normalize();
    this.fwd.set(0, 0, 1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q);
    // сваливание: нос опускается
    var stall = vtolHover ? 0 : this.stallU;
    if (!vtolHover) stall = this.stallEff;
    if (this.speed < stall && this.fwd.y > -0.85) {
      var k = (1 - this.speed / stall) * 0.9 * dt;
      var right = tv1.crossVectors(this.fwd, UP); if (right.lengthSq() > 1e-4) { right.normalize(); tq.setFromAxisAngle(right, -k); this.q.premultiply(tq).normalize(); }
      this.fwd.set(0, 0, 1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q);
    }
    // тяга/сопротивление
    this.throttle = Math.max(0, Math.min(1, this.throttle + c.thr * dt * 0.6));
    var abT = c.ab && spec.ab && this.fuel > 0 ? 1 : 0;
    this.ab += (abT - this.ab) * Math.min(1, dt * 4);
    var engF = p.engine / 100; if (this.fuel <= 0) engF = 0;
    // тяга падает с высотой, сопротивление тоже; трансзвуковой «горб»
    var thrust = this.thr * this.throttle * (1 + (this.abMul - 1) * this.ab) * engF / this.massF * Math.pow(dens, 0.7);
    var mach = this.speed * 2 / 340, trans = mach > 0.88 && mach < 1.12 ? 0.22 * Math.sin(Math.PI * (mach - 0.88) / 0.24) : 0;
    var drag = this.kDrag * this.speed * this.speed * Math.pow(dens, 0.85) * (1 + trans) * (1 + (this.gearT * 0.6) + (this.flaps ? 0.35 : 0) + this.bayT * 0.08 + (this.loadKg / 40000));
    // индуктивное сопротивление ~ квадрату перегрузки: затяжной вираж съедает скорость
    var gl = Math.abs(pr) * this.speed / G * 1.1;
    var induced = 0.0173 * this.thr * gl * gl * this.massF;
    this.mach = mach;
    var grav = -G * this.fwd.y;
    this.speed += (thrust - drag - induced + grav) * dt;
    if (this.speed < 0) this.speed = 0;
    // топливо
    var burn = (0.18 + 0.5 * this.throttle + this.ab * 1.6) * dt * (p.fuel < 50 ? 1 + (50 - p.fuel) / 25 : 1);
    if (!this.game.infiniteFuel) this.fuel = Math.max(0, this.fuel - burn * (this.isPlayer ? 0.5 : 1));
    // скорость: по носу + проседание
    var sink = 0;
    if (vtolHover) {
      this.speed = Math.max(0, this.speed);
      sink = -(this.throttle - 0.55) * 40 * engF;
      if (this.speed < this.stallU) sink += 0;
    } else {
      if (this.speed < stall) sink = (stall - this.speed) / stall * 30;
      sink += (1 - Math.max(0, this.up.y)) * 4 * Math.max(0, 1 - Math.abs(pitchIn));
      if (lost) sink += lost * 22;
    }
    // угол атаки: нос выше вектора скорости — тем сильнее, чем больше перегрузка и меньше скорость
    var nz = pr * this.speed / G * 1.1 + this.up.y, sr = stallEff / Math.max(20, this.speed);
    var alpha = vtolHover ? 0 : Math.max(-0.12, Math.min(0.42, 0.24 * (nz - Math.max(0, this.up.y)) * sr * sr)); // балансировка: в горизонте 1g держит высоту
    this.alpha = (this.alpha || 0) + (alpha - (this.alpha || 0)) * Math.min(1, dt * 5);
    this.vel.copy(this.fwd).multiplyScalar(Math.cos(this.alpha)).addScaledVector(this.up, -Math.sin(this.alpha)).multiplyScalar(this.speed);
    this.vel.y -= sink;
    if (this.game.world.wind) this.vel.addScaledVector(this.game.world.wind, 1);
    this.pos.addScaledVector(this.vel, dt);
    // шасси/закрылки/отсек
    this.animParts(dt);
    this.checkGround(dt);
  };

  // ================= ЛЁТНАЯ МОДЕЛЬ =================
  // aS — критический угол атаки (рад), lim — ограничитель угла атаки (доля aS; >1 — можно сорваться),
  // kY — боковая сила от скольжения, bMax — скольжение от полной педали, dih — поперечная устойчивость, spool — приёмистость двигателя (с)
  var AERO = {
    def: { aS: 0.42, lim: 0.95, kY: 0.35, bMax: 0.12, dih: 1.1, spool: 1.6 },
    interceptor: { aS: 0.33, lim: 1.05, kY: 0.3, bMax: 0.09, dih: 0.9, spool: 2.2 },
    attacker: { aS: 0.36, lim: 1.08, kY: 0.4, bMax: 0.12, dih: 1.2, spool: 2.5 },
    tactical: { aS: 0.36, lim: 0.97, kY: 0.32, bMax: 0.1, dih: 1.0, spool: 2.0 },
    medium: { aS: 0.3, lim: 0.92, kY: 0.3, bMax: 0.08, dih: 1.3, spool: 3.0 },
    special: { aS: 0.3, lim: 0.92, kY: 0.3, bMax: 0.08, dih: 1.3, spool: 3.0 },
    strategic: { aS: 0.28, lim: 0.9, kY: 0.25, bMax: 0.06, dih: 1.4, spool: 3.5 },
    stealthb: { aS: 0.28, lim: 0.9, kY: 0.2, bMax: 0.05, dih: 0.8, spool: 3.5 }
  };
  SF.AERO = AERO;
  var fA = new THREE.Vector3(), fB = new THREE.Vector3(), fC = new THREE.Vector3(), fD = new THREE.Vector3();
  A.stepFlight = function (dt, c, rollIn, pitchIn, yawIn, eff, ctrlF, lost) {
    // момент крена от несимметричной подвески (кг·м, «+» — тянет вправо)
    var st = this.mesh.userData.stores, am = 0;
    if (st) for (var si = 0; si < st.length; si++) { var so = st[si]; if (!so.mesh.visible || so.mesh.userData.hiddenByBay) continue; var wd = SF.WEAPONS[so.id]; if (wd) am += (wd.mass || 100) * so.mesh.position.x; }
    if (this.asymM0 == null) this.asymM0 = am; // стартовая загрузка сбалансирована триммером
    this.asymM = am - this.asymM0; // локальная ось x — влево: масса слева даёт am > 0 → крен влево (rr < 0 — влево)
    this.ctlP = pitchIn; this.ctlY = yawIn;
    var n = dt > 0.026 ? 2 : 1, h = dt / n;
    for (var i = 0; i < n; i++) this.flightSub(h, c, rollIn, pitchIn, yawIn, eff, ctrlF, lost);
    // РУД и форсаж
    var spec = this.spec;
    this.throttle = Math.max(0, Math.min(1, this.throttle + c.thr * dt * 0.6));
    var abT = c.ab && spec.ab && this.fuel > 0 ? 1 : 0;
    this.ab += (abT - this.ab) * Math.min(1, dt * (abT ? 2.2 : 4)); // форсаж разгорается не мгновенно
    var p = this.parts, burn = (0.18 + 0.5 * (this.spool != null ? this.spool : this.throttle) + this.ab * 1.6) * dt * (p.fuel < 50 ? 1 + (50 - p.fuel) / 25 : 1);
    if (!this.game.infiniteFuel) this.fuel = Math.max(0, this.fuel - burn * (this.isPlayer ? 0.5 : 1));
  };
  A.flightSub = function (h, c, rollIn, pitchIn, yawIn, eff, ctrlF, lost) {
    var spec = this.spec, p = this.parts, FM = FMC[spec.cls] || FMC.def, AE = AERO[spec.cls] || AERO.def, w = this.game.world;
    var alt = Math.max(0, this.pos.y), dens = Math.exp(-alt / 9000), dL = Math.pow(dens, 0.6);
    if (this.vel.lengthSq() < 1e-4) this.vel.set(0, -0.01, 0); // на «нулевой» скорости (колокол) самолёт просто начинает падать
    var v = this.vel.length(), vdir = fA.copy(this.vel).divideScalar(v);
    var right = fB.set(-1, 0, 0).applyQuaternion(this.q);
    var alpha = Math.atan2(-vdir.dot(this.up), vdir.dot(this.fwd)), beta = Math.atan2(vdir.dot(right), vdir.dot(this.fwd));
    // подъёмная сила: линейно до критического угла, дальше срыв
    var ft = this.feat || {};
    var aS = AE.aS * (this.flaps ? 1.1 : 1) * (ft.aoa ? 1.12 : 1) * (ft.can ? 1.04 : 1);
    var kL = G / (AE.aS * this.stallU * this.stallU) * (this.flaps ? 1.25 : 1) / this.massF * (1 - lost * 0.45) * (0.65 + 0.35 * Math.min(p.wingL, p.wingR) / 100);
    // крыло изменяемой стреловидности: раскрыто — больше подъёмной силы и сопротивления, сложено — наоборот
    var swp = ft.vg ? this.sweep : -1;
    if (ft.vg) { kL *= 1.18 - 0.28 * swp; aS *= 1.12 - 0.12 * swp; }
    var aa = Math.abs(alpha), cl = aa <= aS ? alpha : Math.sign(alpha) * aS * Math.max(0.45, 1 - 0.55 * Math.min(1, (aa - aS) / aS));
    var agl = this.pos.y - w.ground(this.pos.x, this.pos.z), span = spec.m.span || 12;
    var ge = agl < span ? 1 + 0.12 * (1 - Math.max(0, agl) / span) : 1; // экранный эффект
    var q2 = dL * v * v;
    var L = kL * cl * q2 * ge;
    var Y = -AE.kY * kL * beta * q2;
    // тяга: двигатель раскручивается с задержкой
    var engF = this.fuel > 0 ? p.engine / 100 : 0, tgt = this.throttle * engF;
    if (this.spool == null) this.spool = tgt;
    this.spool += (tgt - this.spool) * Math.min(1, h / (tgt > this.spool ? AE.spool : AE.spool * 0.6));
    var mach = v * 2 / 340, trans = mach > 0.88 && mach < 1.12 ? 0.22 * Math.sin(Math.PI * (mach - 0.88) / 0.24) : 0;
    var thrust = this.thr * this.spool * (1 + (this.abMul - 1) * this.ab * engF) / this.massF * Math.pow(dens, ft.alt ? 0.35 : 0.7);
    // суперкруиз: без форсажа тяги хватает на сверхзвук, волновой «горб» меньше
    this.superC = false;
    if (ft.sc) { var dry = 1 - this.ab; thrust *= 1 + 0.3 * dry * Math.max(0, Math.min(1, (mach - 0.75) / 0.25)); trans *= 0.5; this.superC = mach > 1 && this.ab < 0.05 && this.spool > 0.85; }
    // сопротивление: вредное, волновое (трансзвук), индуктивное, от скольжения и срыва
    var drag = this.kDrag * v * v * Math.pow(dens, 0.85) * (ft.vg ? 1.1 - 0.22 * swp : 1) * (1 + trans) * (1 + this.gearT * 0.6 + (this.flaps ? 0.35 : 0) + this.bayT * 0.08 + this.loadKg / 40000 + 3 * beta * beta);
    var gl = L / G, vR = this.stallU * 2.2 / Math.max(20, v);
    var induced = 0.0173 * this.thr * gl * gl * this.massF / ge * Math.max(0.3, Math.min(1.6, vR * vR)) * (ft.vg ? 0.8 + 0.35 * swp : 1); // ~ n²/q: на большой скорости вираж почти бесплатен
    if (aa > aS) { drag += this.kDrag * v * v * dens * 6 * (aa - aS); var sa = Math.sin(Math.min(aa, 1.5)), s0 = Math.sin(aS); drag += kL * q2 * 1.2 * (sa * sa - s0 * s0); } // закритика: корпус «плитой» поперёк потока — резкое торможение
    // ускорение
    var liftDir = fC.copy(this.up).addScaledVector(vdir, -this.up.dot(vdir)); if (liftDir.lengthSq() > 1e-6) liftDir.normalize();
    var acc = fD.copy(this.fwd).multiplyScalar(thrust).addScaledVector(vdir, -(drag + induced)).addScaledVector(liftDir, L).addScaledVector(right, Y);
    acc.y -= G;
    var tb = w.weather.turb || 0;
    if (tb > 0) acc.addScaledVector(this.up, (Math.random() - 0.5) * tb * 6);
    var ox = vdir.x, oy = vdir.y, oz = vdir.z;
    this.vel.addScaledVector(acc, h);
    v = this.vel.length(); vdir.copy(this.vel).divideScalar(v);
    // как повернулся вектор скорости (нос «догоняет» траекторию)
    var dx = vdir.x - ox, dy = vdir.y - oy, dz = vdir.z - oz;
    var pathUp = (dx * this.up.x + dy * this.up.y + dz * this.up.z) / h, pathRight = (dx * right.x + dy * right.y + dz * right.z) / h;
    alpha = Math.atan2(-vdir.dot(this.up), vdir.dot(this.fwd)); beta = Math.atan2(vdir.dot(right), vdir.dot(this.fwd));
    // ручка задаёт перегрузку (как система управления современного истребителя), педали — скольжение
    var sqm = Math.sqrt(this.massF);
    var nCap = Math.min(FM.g * (p.controls < 30 ? 0.6 : 1), 1 + this.turnR * 1.15 * (ft.can ? 1.08 : 1) * (ft.vg ? 1.12 - 0.17 * swp : 1) * eff * ctrlF * (0.55 + 0.45 * p.tail / 100) * v / G / sqm);
    // ручка в нейтрали — держит траекторию (балансировка), отклонение — перегрузку
    var liftY = Math.max(-1, Math.min(1, fC.y)), n0 = Math.max(-FM.gn, Math.min(nCap, liftY));
    var nT = pitchIn >= 0 ? n0 + pitchIn * (nCap - n0) : n0 + pitchIn * (n0 + FM.gn);
    var aT = nT * G / Math.max(1e-4, kL * q2 * ge);
    var aLim = aS * AE.lim;
    // УВТ: ручка до упора на скорости ниже «угловой» — закритические углы атаки (кобра, разворот на пятачке)
    this.tvcOn = false;
    if (ft.tvc && engF > 0) {
      aLim = aS * Math.max(AE.lim, 1.15);
      var nStall = kL * aS * q2 * ge / G;
      if (pitchIn > 0.85 && nStall < FM.g * 0.9 && v > this.stallU * 0.5) { aLim = aS * 2.3; aT = Math.max(aT, aLim * (pitchIn - 0.85) / 0.15); this.tvcOn = true; }
      if (aa > aS * 0.9) this.tvcOn = true;
    }
    this.gLimited = aT > aLim && pitchIn > 0.3;
    aT = Math.max(-aS * 0.6, Math.min(aLim, aT));
    var kA = Math.min(7, 0.75 / FM.tau) * (ft.can ? 1.25 : 1) * (ft.tvc ? 1.2 : 1);
    // вектор тяги даёт управляемость и на малой скорости
    if (ft.tvc && engF > 0) kA = Math.max(kA, 2.2 * this.spool);
    var pr = pathUp + kA * (aT - alpha);
    // кульбит: с УВТ на малой скорости ручка до упора крутит нос через 360°
    if (ft.tvc && engF > 0 && pitchIn > 0.95 && v < this.stallU * 1.8 && this.tvcOn) pr = Math.max(pr, 2.0 * pitchIn * this.spool);
    // пилотажные машины: руль направления эффективнее — можно лететь «на ноже»
    var agile = spec.cls === 'fighter' || spec.cls === 'multirole' || spec.cls === 'attacker';
    var bT = -yawIn * AE.bMax * (agile ? 1.6 : 1) * Math.max(ft.tvc ? 0.8 : 0.3, eff);
    // на почти нулевой скорости флюгерный момент слаб: нос можно развернуть педалью (хаммерхед), с УВТ — резко
    var lowQ = Math.max(0, 1 - v / (this.stallU * 1.2));
    var yr = pathRight + kA * 0.6 * (beta - bT) * (1 - 0.85 * lowQ * Math.min(1, Math.abs(yawIn) * 2));
    yr += yawIn * lowQ * (ft.tvc ? 1.8 * Math.max(0.5, this.spool) : agile ? 1.3 : 0.4) * (engF > 0 ? 1 : 0.4);
    // крен: на больших углах атаки эффективность элеронов падает; скольжение кренит самолёт
    var hiA = Math.max(0, Math.min(1, (Math.abs(alpha) / aS - 0.6) / 0.4));
    var rr = rollIn * this.rollR * Math.max(eff, ft.tvc && engF > 0 ? 0.6 : 0) * ctrlF * (0.5 + 0.5 * Math.min(p.wingL, p.wingR) / 100) / sqm * (1 - (ft.tvc ? 0.2 : 0.55) * hiA) - beta * AE.dih;
    // несимметричная подвеска: тяжёлое крыло опускается (момент от массы подвесок, растёт с перегрузкой)
    rr -= (this.asymM || 0) * Math.max(0.5, Math.abs(L / G)) * 0.00004 / this.massF;
    // нос «гуляет» от очередей тяжёлой пушки
    if (this.gunBuzz) { pr += (Math.random() - 0.5) * 0.05 * this.gunBuzz; yr += (Math.random() - 0.5) * 0.04 * this.gunBuzz; }
    this.rrS = (this.rrS || 0) + (rr - (this.rrS || 0)) * Math.min(1, h / (FM.tau * 0.8));
    rr = this.rrS;
    // срыв: тряска, сваливание на крыло
    this.aoaWarn = alpha > aS * 0.85;
    if (!ft.tvc && alpha > aS * 0.98 && Math.random() < h * 1.2 && !this.rollKick) this.rollKick = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 1.5);
    if (this.rollKick) { rr += this.rollKick; this.rollKick *= Math.exp(-h * 1.6); if (Math.abs(this.rollKick) < 0.05) this.rollKick = 0; }
    if (this.isPlayer && this.game.fx) {
      var buf = Math.max(0, Math.min(1, (Math.abs(alpha) / aS - 0.8) / 0.35));
      if (mach > 0.95 && mach < 1.05) buf = Math.max(buf, 0.3);
      if (buf > 0) this.game.fx.shake = Math.max(this.game.fx.shake, buf * 0.35);
      this.buffet = buf;
    }
    var maxR = 3;
    pr = Math.max(-maxR, Math.min(maxR, pr)); yr = Math.max(-maxR, Math.min(maxR, yr));
    te.set(-pr * h, -yr * h, rr * h, 'XYZ'); tq.setFromEuler(te);
    this.q.multiply(tq).normalize();
    this.fwd.set(0, 0, 1).applyQuaternion(this.q); this.up.set(0, 1, 0).applyQuaternion(this.q);
    this.speed = v; this.mach = mach; this.alpha = alpha; this.beta = beta;
    this.g = Math.max(-4, Math.min(14, L / G));
    this.stallEff = this.stallU * sqm / Math.sqrt(dL);
    this.pos.addScaledVector(this.vel, h);
    if (w.wind) this.pos.addScaledVector(w.wind, h);
  };

  A.animParts = function (dt) {
    var gT = this.gearDown ? 1 : 0;
    if (this.parts.gear < 30 && this.gearDown && !this.grounded) gT = 0.25;
    this.gearT += Math.sign(gT - this.gearT) * Math.min(Math.abs(gT - this.gearT), dt * 0.7);
    SF.setGear(this.mesh, this.gearT);
    var bT = this.bayOpen ? 1 : 0;
    this.bayT += Math.sign(bT - this.bayT) * Math.min(Math.abs(bT - this.bayT), dt * 0.9);
    if (this.mesh.userData.bayDoors.length) SF.setBay(this.mesh, this.bayT);
    if (this.mesh.userData.vg.length || (this.feat && this.feat.vg)) {
      var sw = Math.max(0, Math.min(1, (this.speed / this.vmaxU - 0.35) / 0.45));
      if (this.flaps || this.gearDown) sw = 0;
      this.sweep += (sw - this.sweep) * Math.min(1, dt * 0.6);
      if (this.mesh.userData.vg.length) SF.setSweep(this.mesh, this.sweep);
    }
    // отклонение сопел (УВТ): тангаж и рысканье
    var np = this.mesh.userData.nozPiv;
    if (np && np.length && this.feat && this.feat.tvc) {
      // нос вверх — срез сопла уходит вниз (поворот вокруг x с минусом)
      var tp = -Math.max(-1, Math.min(1, this.ctlP || 0)) * (this.tvcOn ? 0.35 : 0.12), ty = -Math.max(-1, Math.min(1, this.ctlY || 0)) * 0.1;
      this.nozP = (this.nozP || 0) + (tp - (this.nozP || 0)) * Math.min(1, dt * 8);
      this.nozY = (this.nozY || 0) + (ty - (this.nozY || 0)) * Math.min(1, dt * 8);
      for (var ni = 0; ni < np.length; ni++) { np[ni].rotation.x = this.nozP; np[ni].rotation.y = this.nozY; }
    }
    // внутренние подвески видны только с открытым отсеком
    var st = this.mesh.userData.stores;
    for (var i = 0; i < st.length; i++) if (st[i].mesh.userData.internal) st[i].mesh.userData.hiddenByBay = this.bayT < 0.5;
    SF.updateStores(this.mesh, this.ammo);
    for (var j = 0; j < st.length; j++) if (st[j].mesh.userData.internal && this.bayT < 0.5) st[j].mesh.visible = false;
  };

  // поверхность под самолётом: ВПП, палуба, земля, вода
  A.surface = function () {
    var w = this.game.world, x = this.pos.x, z = this.pos.z;
    var cs = this.game.carriers;
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i]; if (!c.alive) continue;
      var l = c.toLocal(this.pos);
      if (l.x > -40 && l.x < 38 && l.z > -165 && l.z < 160) return { y: c.pos.y + SF.carrierDeck.y, type: 'carrier', carrier: c, local: l };
    }
    var h = w.meshHeight(x, z);
    if (h < 0.5) return { y: 0, type: 'water' };
    var rw = w.onRunway(x, z);
    if (rw) return { y: rw.y, type: 'runway', runway: rw };
    return { y: h, type: 'ground' };
  };

  A.checkGround = function (dt) {
    var s = this.surface();
    this.lastSurface = s;
    var gh = this.gearT > 0.9 ? this.gearH() : 1.2;
    var alt = this.pos.y - s.y;
    if (alt > gh + 0.2) return;
    // касание
    var vs = this.vel.y;
    var roll = Math.asin(Math.max(-1, Math.min(1, -this.up.x * this.fwd.z + this.up.z * this.fwd.x))) || 0;
    var bankOk = this.up.y > 0.95;
    var pitchOk = this.fwd.y > -0.12 && this.fwd.y < 0.35;
    var spdOk = this.speed < this.stallU * 1.9 || (this.spec.vtol && this.flaps);
    var vsOk = vs > -14 || (this.spec.vtol && vs > -18);
    if (s.type === 'water') { this.crash('Падение в воду'); return; }
    if (this.gearT > 0.9 && this.parts.gear > 30 && bankOk && pitchOk && spdOk && vsOk && (s.type !== 'ground' || this.terrainFlat())) {
      this.pos.y = s.y + gh;
      this.grounded = true; this.onCarrier = s.type === 'carrier' ? s.carrier : null;
      this.touchType = s.type;
      if (this.onCarrier) {
        var l = s.local; this.carrierLocal = l.clone();
        // трос: посадочная зона в корме
        if (l.z > SF.carrierDeck.wireZ[0] && l.z < SF.carrierDeck.wireZ[1]) { this.hook = true; SF.Audio.thump(); this.game.radio('carrier', 'land_wire'); }
        else if (this.spec.vtol && this.speed < this.stallU) { this.hook = true; }
        else this.game.radio('carrier', 'bolter');
      }
      if (vs < -8) this.damageParts(8, 'gear');
      this.game.onTouchdown(this, s);
      var fl = tv1.copy(this.fwd); fl.y = 0; fl.normalize();
      this.groundHdg = Math.atan2(fl.x, fl.z);
      this.setHeading(this.groundHdg, 0);
      return;
    }
    // посадка «на брюхо»
    if ((this.gearT < 0.9 || this.parts.gear <= 30) && s.type !== 'water' && bankOk && pitchOk && this.speed < this.stallU * 1.7 && vs > -10) {
      this.game.onBellyLanding(this);
      return;
    }
    this.crash(s.type === 'carrier' ? 'Столкновение с палубой' : 'Столкновение с землёй');
  };
  A.terrainFlat = function () {
    var w = this.game.world, x = this.pos.x, z = this.pos.z;
    var h0 = w.meshHeight(x, z), h1 = w.meshHeight(x + 60, z), h2 = w.meshHeight(x, z + 60);
    return Math.abs(h1 - h0) < 6 && Math.abs(h2 - h0) < 6;
  };

  A.stepGround = function (dt, c) {
    var spec = this.spec;
    this.throttle = Math.max(0, Math.min(1, this.throttle + c.thr * dt * 0.6));
    var abT = c.ab && spec.ab ? 1 : 0; this.ab += (abT - this.ab) * Math.min(1, dt * 4);
    var engF = this.fuel > 0 ? this.parts.engine / 100 : 0;
    var thrust = this.thr * this.throttle * (1 + (this.abMul - 1) * this.ab) * engF / this.massF;
    var brake = this.throttle < 0.05 ? 9 : 0.6;
    // стояночные тормоза: держат самолёт, пока тяга ниже 45 % (кроме катапульты)
    if (this.throttle < 0.45 && !this.catapult && !this.hook) brake = Math.max(brake, thrust + (this.speed > 1 ? 6 : 0));
    if (this.hook) { brake = 28; if (this.speed < 2) { this.hook = false; this.throttle = 0; } }
    if (this.catapult) { thrust += 42; }
    this.speed += (thrust - brake - this.kDrag * this.speed * this.speed * 2) * dt;
    if (this.speed < 0) this.speed = 0;
    if (this.hook) this.speed = Math.max(0, this.speed - 28 * dt);
    // руление
    var steer = (c.yaw || c.roll) * 0.5 * Math.min(1, this.speed / 15 + 0.2);
    if (this.catapult) steer = 0;
    this.groundHdg -= steer * dt;
    this.fuel = Math.max(0, this.fuel - (0.2 + 0.6 * this.throttle) * dt);
    // авианосец
    var surf;
    if (this.onCarrier) {
      var car = this.onCarrier;
      var hdgL = this.groundHdg - car.hdg;
      this.carrierLocal.x += Math.sin(hdgL) * this.speed * dt;
      this.carrierLocal.z += Math.cos(hdgL) * this.speed * dt;
      this.pos.copy(car.toWorld(this.carrierLocal));
      this.pos.y = car.pos.y + SF.carrierDeck.y + this.gearH();
      var l = this.carrierLocal;
      if (l.x < -42 || l.x > 40 || l.z > 163 || l.z < -168) {
        // сошёл с палубы
        this.grounded = false; this.onCarrier = null; this.catapult = false;
        if (this.speed < this.stallU * 0.95) this.speed = Math.max(this.speed, this.stallU * 0.9);
        this.setHeading(this.groundHdg, 4 * DEG);
        this.vel.copy(this.fwd).multiplyScalar(this.speed);
        this.game.onTakeoff(this);
        return;
      }
    } else {
      this.pos.x += Math.sin(this.groundHdg) * this.speed * dt;
      this.pos.z += Math.cos(this.groundHdg) * this.speed * dt;
      surf = this.surface();
      if (surf.type === 'water') { this.crash('Выкатывание в воду'); return; }
      if (surf.type === 'ground' && this.speed > 15 && !this.terrainFlat()) { this.crash('Выкатывание за пределы ВПП'); return; }
      this.pos.y = surf.y + this.gearH();
    }
    var pitch = 0;
    // отрыв
    var vt = spec.vtol && this.flaps;
    if ((this.speed > this.stallU * 1.08 && c.pitch > 0.2) || (this.catapult && this.speed > this.stallU * 1.15) || (vt && this.throttle > 0.75 && c.pitch >= 0)) {
      this.grounded = false; this.onCarrier = null; this.catapult = false;
      pitch = vt ? 0 : 6 * DEG;
      this.setHeading(this.groundHdg, pitch);
      this.pos.y += 1.5;
      if (vt) { this.speed = Math.max(this.speed, 5); }
      this.vel.copy(this.fwd).multiplyScalar(this.speed);
      this.game.onTakeoff(this);
      this.animParts(dt);
      return;
    }
    if (c.pitch > 0.2 && this.speed > this.stallU * 0.85) pitch = 5 * DEG * c.pitch;
    this.setHeading(this.groundHdg, pitch);
    this.vel.copy(this.fwd).multiplyScalar(this.speed);
    this.g = 1;
    this.animParts(dt);
  };

  A.crash = function (reason) {
    if (!this.alive) return;
    this.hp = 0;
    this.destroy(reason || 'Крушение');
  };

  // ---------- отрыв крыла: вырезаем треугольники модели за линией разлома и сбрасываем их обломком ----------
  // side: +1 — левое крыло (локальная +x), -1 — правое; frac — какая доля полуразмаха отрывается (0.2–1)
  A.loseWing = function (side, frac) {
    var ud = this.mesh.userData, P = ud.P, body = ud.body;
    this.wingLoss = this.wingLoss || { 1: 0, '-1': 0 };
    if (!P || !P.wing || P.flying || P.vg || !body || this.wingLoss[side] >= frac) return false;
    var w = P.wing, xc = w.o.x + w.s * (1 - frac), geo = body.geometry, roles = geo.userData.roles;
    var pos = geo.attributes.position.array, col = geo.attributes.color.array, nrm = geo.attributes.normal.array;
    // область крыла по z (по треугольникам 'w' за линией разлома)
    var z0 = 1e9, z1 = -1e9, t, i;
    for (t = 0; t < roles.length; t++) { if (roles[t] !== 'w') continue; i = t * 9; var cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3 * side; if (cx < xc) continue; var cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3; z0 = Math.min(z0, cz); z1 = Math.max(z1, cz); }
    if (z0 > z1) return false;
    z0 -= 0.6; z1 += 0.6;
    var P2 = [], C2 = [], N2 = [], nT = 0;
    for (t = 0; t < roles.length; t++) {
      i = t * 9;
      var mx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, mz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
      if (mx * side < xc || (roles[t] !== 'w' && (mz < z0 || mz > z1))) continue;
      if (pos[i] === 0 && pos[i + 1] === 0 && pos[i + 2] === 0 && pos[i + 3] === 0) continue;
      for (var k = 0; k < 9; k++) { P2.push(pos[i + k]); C2.push(col[i + k]); N2.push(nrm[i + k]); pos[i + k] = 0; }
      nT++;
    }
    if (!nT) return false;
    geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere();
    // центр обломка — середина отрезанной части
    var cxm = 0, cym = 0, czm = 0; for (i = 0; i < P2.length; i += 3) { cxm += P2[i]; cym += P2[i + 1]; czm += P2[i + 2]; }
    var nV = P2.length / 3; cxm /= nV; cym /= nV; czm /= nV;
    for (i = 0; i < P2.length; i += 3) { P2[i] -= cxm; P2[i + 1] -= cym; P2[i + 2] -= czm; }
    var g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
    g2.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3));
    g2.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3));
    var piece = new THREE.Mesh(g2, body.material);
    this.mesh.updateMatrixWorld(true);
    var wp = new THREE.Vector3(cxm, cym, czm).applyMatrix4(body.matrixWorld);
    piece.scale.copy(body.getWorldScale(new THREE.Vector3()));
    piece.position.copy(wp); body.getWorldQuaternion(piece.quaternion);
    var sideV = new THREE.Vector3(side, 0, 0).applyQuaternion(this.q);
    this.game.fx.wreck(piece, this.vel.clone().multiplyScalar(0.8).addScaledVector(sideV, 12).add(new THREE.Vector3(0, 6, 0)), new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3, side * (3 + Math.random() * 4)));
    // подвески и знаки на оторванной части исчезают
    this.mesh.children.forEach(function (o) { if (o !== body && o.position && o.position.x * side > xc - 0.3 && o.position.z > z0 - 1 && o.position.z < z1 + 1 && !o.userData.gear) o.visible = false; if (o.userData && o.userData.lost == null && o.position && o.position.x * side > xc - 0.3) o.userData.lost = 1; });
    var self = this;
    (ud.stores || []).forEach(function (st) {
      if (!st.lost && st.mesh && st.mesh.position.x * side > xc - 0.3) {
        st.lost = true; st.mesh.visible = false;
        var n = ud.stores.filter(function (o) { return o.id === st.id; }).length;
        if (self.ammo && self.ammo[st.id] > 0) self.ammo[st.id] = Math.max(0, self.ammo[st.id] - Math.max(1, Math.round((st.total || n) / n)));
      }
    });
    this.wingLoss[side] = frac;
    this.parts[side > 0 ? 'wingL' : 'wingR'] = Math.min(this.parts[side > 0 ? 'wingL' : 'wingR'], Math.round((1 - frac) * 40));
    this.game.fx.explosion(wp, 6 + this.radius * 0.2, { debris: 6 });
    if (this.isPlayer) { this.game.radio('self', 'wing_hit'); if (this.game.hint) this.game.hint(frac > 0.55 ? 'Оторвано крыло! Катапультируйтесь (крен не удержать)' : 'Потеряна часть крыла — держите ручку против крена, сбросьте скорость'); }
    return true;
  };

  A.damageParts = function (amt, part) {
    var p = this.parts;
    var keys = ['engine', 'wingL', 'wingR', 'tail', 'gear', 'fuel', 'controls'];
    var k = part || keys[Math.floor(Math.random() * keys.length)];
    p[k] = Math.max(0, p[k] - amt * (2.2 + Math.random()));
    if ((k === 'wingL' || k === 'wingR') && p[k] <= 0 && !(this.wingLoss && this.wingLoss[k === 'wingL' ? 1 : -1])) this.loseWing(k === 'wingL' ? 1 : -1, 0.35 + Math.random() * 0.4);
    if (this.isPlayer) {
      if (k === 'engine' && p.engine < 50 && !this._engWarn) { this._engWarn = 1; this.game.radio('self', 'engine_hit'); }
      if (k === 'fuel' && p.fuel < 60 && !this._fuelWarn) { this._fuelWarn = 1; this.game.radio('self', 'fuel_leak'); }
      if (k === 'gear' && p.gear < 30 && !this._gearWarn) { this._gearWarn = 1; this.game.radio('self', 'gear_hit'); }
      if ((k === 'wingL' || k === 'wingR') && p[k] < 50 && !this._wingWarn) { this._wingWarn = 1; this.game.radio('self', 'wing_hit'); }
    }
  };
  A.damage = function (amt, attacker, cause) {
    if (!this.alive) return;
    if (this.game.godMode && this.isPlayer) amt *= 0.1;
    if (this.feat && this.feat.arm) amt *= 0.6;
    this.hp -= amt;
    // видимые попадания: искры, куски обшивки
    var fx = this.game.fx;
    if (amt > 6 && this.pos.distanceTo(this.game.camera.position) < 4000) {
      tv1.set((Math.random() - 0.5) * this.radius, (Math.random() - 0.3) * this.radius * 0.3, (Math.random() - 0.5) * this.radius).add(this.pos);
      fx.puff(tv1, null, 0.25, 2, 5, SF.COL.yellow, SF.COL.orange, { fire: 1 });
      if (amt > 18) for (var pc = 0; pc < (amt > 50 ? 3 : 1); pc++) fx.piece(tv1, this.vel.clone().multiplyScalar(0.85), 0.6 + this.radius * 0.05, SF.COL.gray);
    }
    if (attacker) this.lastAttacker = attacker;
    if (this.isPlayer) {
      this.damageParts(amt * 0.6);
      if (amt > 20) this.damageParts(amt * 0.4);
      if (amt > 35 && this.alive && Math.random() < 0.35) this.loseWing(Math.random() < 0.5 ? 1 : -1, 0.25 + Math.random() * 0.5);
      this.game.onPlayerHit(amt, cause);
    } else if (this.ai) this.ai.onHit(attacker);
    if (this.hp <= 0) this.destroy(cause, attacker);
  };
  A.destroy = function (cause, attacker) {
    if (!this.alive) return;
    this.alive = false; this.dead = true; this.deathT = 0;
    this.killer = attacker || this.lastAttacker;
    this.game.fx.explosion(this.pos, Math.min(40, 10 + this.radius * 0.8), { debris: 10 });
    this.falling = !this.grounded;
    this.fallVel = this.vel.clone();
    this.spin = (Math.random() - 0.5) * 3;
    if (this.falling && this.kind === 'air' && this.radius < 40 && Math.random() < 0.65 && this.pos.distanceTo(this.game.camera.position) < 6000) {
      var sd = Math.random() < 0.5 ? 1 : -1;
      if (this.loseWing(sd, 0.4 + Math.random() * 0.6)) this.spin = sd * (3 + Math.random() * 3);
    }
    this.game.onDestroyed(this, this.killer, cause);
  };

  A.update = function (dt, ctl) {
    if (!this.alive) {
      // падение обломков
      this.deathT += dt;
      if (this.falling) {
        this.fallVel.y -= G * dt; this.fallVel.multiplyScalar(Math.exp(-0.3 * dt));
        this.pos.addScaledVector(this.fallVel, dt);
        tq.setFromAxisAngle(this.fwd, this.spin * dt); this.q.premultiply(tq);
        if (Math.random() < 0.8) this.game.fx.trail(this.pos, 6, SF.COL.dark, 4);
        if (Math.random() < 0.6) this.game.fx.fireTrail(this.pos, 4);
        var gy = this.game.world.ground(this.pos.x, this.pos.z);
        if (this.pos.y < gy + 1) { this.falling = false; this.game.fx.explosion(this.pos, 18, { ground: gy > 1, water: gy <= 1 }); this.mesh.visible = false; }
        this.sync();
      }
      return;
    }
    if (this.isPlayer) this.stepPlayer(dt, ctl);
    else this.ai.update(dt);
    // эффекты
    SF.setFlame(this.mesh, this.throttle, this.ab, this.game.time);
    var dmg = 1 - this.hp / this.maxHp;
    this.smokeT -= dt;
    if ((dmg > 0.45 || (this.isPlayer && this.parts.engine < 50)) && this.smokeT <= 0) {
      this.smokeT = 0.05;
      tv1.copy(this.pos).addScaledVector(this.fwd, -this.radius * 0.8);
      this.game.fx.trail(tv1, 3 + this.radius * 0.15, dmg > 0.7 ? SF.COL.dark : SF.COL.gray, 3);
      if (dmg > 0.75 || (this.isPlayer && this.parts.engine < 20)) this.game.fx.fireTrail(tv1, 2 + this.radius * 0.1);
    }
    this.sync();
  };

  // ================= ИИ =================
  // режимы: route, cap, escort, intercept, formation, strike, ship, tanker, cruise, orbit, rtb
  SF.AI = function (ac, o) {
    this.ac = ac; this.mode = o.mode || 'cap';
    this.route = o.route || null; this.wp = 0; this.loop = !!o.loop;
    this.leader = o.leader || null; this.offset = o.offset ? o.offset.clone() : new THREE.Vector3(-40, 0, -40);
    this.escort = o.escort || null; this.targetGroup = o.targetGroup || null; this.target = null;
    this.anchor = o.anchor ? o.anchor.clone() : ac.pos.clone();
    this.alt = o.alt || null; this.cruise = o.cruise || 0.75;
    this.retarget = 0; this.evade = 0; this.fireCd = 2 + Math.random() * 2;
    this.bombTargets = o.bombTargets || null; this.dropped = 0;
    this.orbitR = o.orbitR || 3000;
    this.speedTarget = ac.vmaxU * this.cruise;
    this.defaultMode = this.mode;
    this.onArrive = o.onArrive || null;
    this.aggr = o.aggr != null ? o.aggr : 1;
    this.cmd = null;
    this.desired = new THREE.Vector3();
  };
  var AI = SF.AI.prototype;
  AI.onHit = function (att) { if (att && att.alive && att.kind === 'air' && (this.mode === 'cap' || this.mode === 'escort' || this.mode === 'formation' || this.mode === 'intercept') && !(this.target && this.target.alive)) this.target = att; };

  AI.update = function (dt) {
    var ac = this.ac, g = ac.game;
    this.retarget -= dt; this.fireCd -= dt; this.evade -= dt;
    var d = this.desired.copy(ac.fwd);
    var speedT = ac.vmaxU * this.cruise;
    // угроза ракет
    var threat = g.incomingFor(ac);
    // замечает ли пилот пуск: опытный почти всегда, новичок — не всегда
    if (threat && !threat._seenBy) threat._seenBy = {};
    var noticed = threat && (threat._seenBy[ac.id] != null ? threat._seenBy[ac.id] : (threat._seenBy[ac.id] = Math.random() < 0.45 + ac.skill * 0.55));
    if (threat && noticed && this.evade < -1.5 && ac.spec.cls !== 'strategic' && ac.spec.cls !== 'stealthb' && ac.spec.cls !== 'special') {
      var md = threat.pos.distanceTo(ac.pos);
      this.evade = Math.min(6, 1.5 + md / 900);
      var side = Math.random() < 0.5 ? 1 : -1;
      if (threat.def.kind === 'radar' || threat.def.kind === 'arm') {
        // радарная ракета: выход на траверз (notch) со снижением
        this.evadeDir = new THREE.Vector3().crossVectors(threat.vel, UP).normalize().multiplyScalar(side);
        this.evadeDir.y = ac.pos.y > 1500 ? -0.35 : 0.05; this.evadeAB = 0;
      } else {
        // ИК-ракета: резкий разворот на ракету, газ на минимум
        this.evadeDir = new THREE.Vector3().copy(threat.pos).sub(ac.pos).normalize().add(new THREE.Vector3().crossVectors(threat.vel, UP).normalize().multiplyScalar(side * 0.8)).normalize();
        this.evadeDir.y = -0.2; this.evadeAB = -1;
      }
    }
    if (threat && noticed && Math.random() < dt * (1 + 2 * ac.skill)) g.dropCM(ac, threat.def.kind === 'ir' ? 'flare' : 'chaff');
    // выход из боя при тяжёлых повреждениях: уходит домой, отстреливая ловушки, потом может вернуться
    if (!this.hurt && ac.hp < ac.maxHp * 0.35 && (this.mode === 'cap' || this.mode === 'intercept' || this.mode === 'escort' || this.cmd === 'engage') && !ac.isPlayer && ac.group !== 'wing') {
      this.hurt = 1; this.fleeT = 25 + Math.random() * 20; this.prevMode = this.mode; this.mode = 'flee'; this.cmd = null;
      var hm = ac.home || g.homeFor(ac.side); this.fleeDir = hm ? new THREE.Vector3(hm.x - ac.pos.x, 0, hm.z - ac.pos.z).normalize() : ac.fwd.clone();
      if (ac.side === 'red' && Math.random() < 0.6) g.radioText('awacs', 'Повреждённый бандит выходит из боя, уходит на свою базу — можно добить.');
    }
    if (this.mode === 'flee' && this.hurt === 1) { this.fleeT -= dt; if (Math.random() < dt * 0.5) g.dropCM(ac, 'flare'); if (this.fleeT < 0) { this.hurt = 2; this.mode = this.prevMode || 'cap'; } }
    var mode = this.cmd || this.mode;
    if (this.evade > 0 && this.evadeDir) { d.copy(this.evadeDir); speedT = this.evadeAB < 0 ? ac.vmaxU * 0.55 : ac.vmaxU; }
    else switch (mode) {
      case 'route': this.doRoute(d); speedT = ac.vmaxU * this.cruise; break;
      case 'formation': speedT = this.doFormation(d, dt); break;
      case 'cap': case 'intercept': case 'escort': case 'engage':
        speedT = this.doCombat(d, dt, mode); break;
      case 'strike': speedT = this.doStrike(d, dt); break;
      case 'ship': speedT = this.doShip(d, dt); break;
      case 'cruise': speedT = this.doCruiseMissile(d, dt); break;
      case 'orbit': case 'tanker': this.doOrbit(d); speedT = ac.vmaxU * (mode === 'tanker' ? 0.55 : this.cruise); break;
      case 'rtb': this.doRtb(d); speedT = ac.vmaxU * 0.7; break;
      case 'flee': d.copy(this.fleeDir || ac.fwd); d.y = 0.05; speedT = ac.vmaxU; break;
    }
    // уклонение от земли
    var look = tv3.copy(ac.pos).addScaledVector(ac.fwd, Math.max(400, ac.speed * 4));
    var gh = Math.max(g.world.ground(look.x, look.z), g.world.ground(ac.pos.x, ac.pos.z));
    var minAlt = mode === 'cruise' ? 40 : (ac.spec.cls === 'attacker' ? 120 : 220);
    if (ac.pos.y < gh + minAlt) { d.y = Math.max(d.y, 0.5); d.normalize(); }
    if (ac.pos.y > 14000) d.y = Math.min(d.y, -0.1);
    this.steer(d.normalize(), speedT, dt);
  };

  AI.steer = function (d, speedT, dt) {
    var ac = this.ac;
    var eff = Math.max(0.3, Math.min(1, (ac.speed - ac.stallU * 0.5) / (ac.stallU * 1.5)));
    var rate = ac.turnR * eff * (0.65 + 0.4 * ac.skill);
    var ang = ac.fwd.angleTo(d);
    var oldF = tv1.copy(ac.fwd);
    if (ang > 1e-4) {
      var axis = tv2.crossVectors(ac.fwd, d);
      if (axis.lengthSq() < 1e-8) axis.copy(ac.up);
      axis.normalize();
      ac.fwd.applyAxisAngle(axis, Math.min(ang, rate * dt)).normalize();
    }
    // крен по развороту
    var turnY = tv2.crossVectors(oldF, ac.fwd).y / Math.max(dt, 1e-3); // + влево
    var wantBank = Math.max(-1.3, Math.min(1.3, -Math.atan(turnY * ac.speed / G * 1.4)));
    if (ac.spec.cls === 'strategic' || ac.spec.cls === 'stealthb' || ac.spec.cls === 'medium') wantBank *= 0.6;
    ac.bank += (wantBank - ac.bank) * Math.min(1, dt * ac.rollR * 0.8);
    var f = ac.fwd;
    var right = tv2.crossVectors(f, UP);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    var up0 = tv3.crossVectors(right, f).normalize();
    ac.up.copy(up0).multiplyScalar(Math.cos(ac.bank)).addScaledVector(right, Math.sin(ac.bank)).normalize();
    var left = tv2.crossVectors(ac.up, f).normalize();
    tm.makeBasis(left, ac.up, f); ac.q.setFromRotationMatrix(tm);
    // скорость
    var acc = ac.thr * (ac.spec.ab ? 1.3 : 1);
    var dv = speedT - ac.speed;
    ac.speed += Math.max(-acc * 1.2, Math.min(acc, dv)) * dt - G * f.y * dt * 0.4;
    ac.speed = Math.max(ac.stallU * 1.1, Math.min(ac.vmaxU, ac.speed));
    ac.throttle = Math.max(0.3, Math.min(1, 0.6 + dv / 40)); ac.ab = dv > 30 && ac.spec.ab ? 1 : 0;
    ac.vel.copy(f).multiplyScalar(ac.speed);
    ac.pos.addScaledVector(ac.vel, dt);
    if (ac.game.world.wind) ac.pos.addScaledVector(ac.game.world.wind, dt);
    var gy = ac.game.world.ground(ac.pos.x, ac.pos.z);
    if (ac.pos.y < gy + 4) ac.crash('Столкновение с землёй');
    // анимации
    ac.gearT = 0; SF.setGear(ac.mesh, 0);
    if (ac.mesh.userData.vg.length) SF.setSweep(ac.mesh, Math.max(0, Math.min(1, (ac.speed / ac.vmaxU - 0.35) / 0.45)));
    if (ac.mesh.userData.bayDoors.length) { ac.bayT += ((ac.bayOpen ? 1 : 0) - ac.bayT) * Math.min(1, dt * 2); SF.setBay(ac.mesh, ac.bayT); }
  };

  AI.doRoute = function (d) {
    var ac = this.ac;
    if (!this.route || !this.route.length) { this.mode = this.defaultMode === 'route' ? 'rtb' : this.defaultMode; return; }
    var p = this.route[Math.min(this.wp, this.route.length - 1)];
    tv1.set(p.x, p.y != null ? p.y : ac.pos.y, p.z).sub(ac.pos);
    var hd = Math.sqrt(tv1.x * tv1.x + tv1.z * tv1.z);
    if (hd < Math.max(900, ac.speed * 5)) {
      if (p.cb) p.cb(ac);
      this.wp++;
      if (this.wp >= this.route.length) {
        if (this.loop) this.wp = 0;
        else { if (this.onArrive) this.onArrive(ac); this.wp = this.route.length; this.mode = this.afterRoute || 'rtb'; }
      }
    }
    d.copy(tv1).normalize();
    // бомбометание по ходу маршрута
    if (this.bombTargets) this.tryBomb();
  };
  AI.tryBomb = function () {
    var ac = this.ac, g = ac.game;
    var bid = null;
    for (var i = 0; i < ac.slots.length; i++) { var w = SF.WEAPONS[ac.slots[i]]; if (SF.isBombKind(w.kind) && ac.ammo[ac.slots[i]] > 0) { bid = ac.slots[i]; break; } }
    if (!bid) { ac.bayOpen = false; return; }
    var tgts = g.groupAlive(this.bombTargets);
    if (!tgts.length) { ac.bayOpen = false; return; }
    // ближайшая цель по горизонтали
    var best = null, bd = 1e9;
    tgts.forEach(function (t) { var dx = t.pos.x - ac.pos.x, dz = t.pos.z - ac.pos.z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; best = t; } });
    if (!best) return;
    var imp = g.predictImpact(ac.pos, ac.vel, 1);
    var dx = imp.x - best.pos.x, dz = imp.z - best.pos.z;
    var miss = Math.sqrt(dx * dx + dz * dz);
    ac.bayOpen = Math.sqrt(bd) < 9000;
    var heavy = ac.spec.cls === 'strategic' || ac.spec.cls === 'medium';
    // ковровое бомбометание: тяжёлые машины сыплют серии, пока точка падения над целями
    if (miss < (heavy ? 340 : 260) && this.fireCd < 0 && ac.bayT > 0.8) {
      var n = Math.min(ac.ammo[bid], heavy ? 4 : 2);
      for (var k = 0; k < n; k++) g.releaseBomb(ac, bid, k * 0.12, best);
      this.fireCd = heavy ? 0.45 : 1.2;
    }
  };

  AI.doFormation = function (d, dt) {
    var ac = this.ac, L = this.leader;
    if (!L || !L.alive) { this.mode = 'cap'; return ac.vmaxU * 0.7; }
    var slot = tv1.copy(this.offset).applyQuaternion(L.q).add(L.pos);
    // при атаке противника — в бой
    if (this.engageNear && ac.game.nearestEnemyAir(ac, 9000)) { this.cmd = 'engage'; }
    tv2.copy(slot).addScaledVector(L.fwd, 250).sub(ac.pos);
    d.copy(tv2).normalize();
    var along = tv3.copy(slot).sub(ac.pos).dot(L.fwd);
    var spd = L.speed + Math.max(-40, Math.min(60, along * 0.25));
    return Math.max(ac.stallU * 1.15, spd);
  };

  AI.pickTarget = function (mode) {
    var ac = this.ac, g = ac.game;
    if (mode === 'intercept' && this.targetGroup) {
      var arr = g.groupAlive(this.targetGroup);
      var best = null, bd = 1e12;
      arr.forEach(function (t) { var dd = t.pos.distanceToSquared(ac.pos); if (dd < bd) { bd = dd; best = t; } });
      if (best) return best;
    }
    if (mode === 'escort' && this.escort) {
      var esc = this.escort, e = null, ed = 1e12;
      g.entities.forEach(function (t) {
        if (t.kind !== 'air' || !t.alive || t.side === ac.side || t.isMissileTarget) return;
        var dd = t.pos.distanceToSquared(esc.pos || esc); if (dd < 12000 * 12000 && dd < ed) { ed = dd; e = t; }
      });
      return e;
    }
    var det = Math.max(ac.radar, 18000) * (ac.game.world.weather.vis || 1);
    // наведение на источник помех: включённая РЭБ игрока видна издалека
    var P = g.player; if (P && P.alive && P.ecmOn && ac.side !== P.side && ac.pos.distanceTo(P.pos) < 70000 && Math.random() < 0.6) return P;
    return g.nearestEnemyAir(ac, det);
  };

  AI.doCombat = function (d, dt, mode) {
    var ac = this.ac, g = ac.game;
    if (!this.target || !this.target.alive || this.retarget < 0) { this.target = this.pickTarget(mode); this.retarget = 4 + Math.random() * 3; }
    var t = this.target;
    if (!t) {
      if (mode === 'escort' && this.escort && this.escort.alive !== false) {
        var E = this.escort; var slot = tv1.copy(this.offset).applyQuaternion(E.q).add(E.pos);
        d.copy(slot).addScaledVector(E.fwd, 300).sub(ac.pos).normalize();
        var along = tv3.copy(slot).sub(ac.pos).dot(E.fwd);
        return Math.max(ac.stallU * 1.2, E.speed + Math.max(-40, Math.min(80, along * 0.2)));
      }
      if (this.cmd === 'engage') { this.cmd = null; }
      if (this.route) { this.doRoute(d); return ac.vmaxU * this.cruise; }
      // патруль вокруг точки
      this.doOrbitAround(d, this.anchor, 5000, this.alt || 4000);
      return ac.vmaxU * 0.6;
    }
    // погоня: упреждение
    var rel = tv1.copy(t.pos).sub(ac.pos);
    var dist = rel.length();
    var tgo = dist / Math.max(200, ac.speed + 300);
    var lead = tv2.copy(t.pos).addScaledVector(t.vel, Math.min(2.5, tgo * 0.6));
    // пара: второй заходит «вилкой» с другого борта
    if (dist > 2500 && ac.group) {
      var mates = g.groups[ac.group] || [], self = this, second = false;
      for (var mi = 0; mi < mates.length; mi++) { var mt = mates[mi]; if (mt !== ac && mt.alive && mt.ai && mt.ai.target === t && mt.id < ac.id) { second = true; break; } }
      if (second) { var rgt = tv3.crossVectors(rel, UP).normalize(); lead.addScaledVector(rgt, (ac.id % 2 ? 1 : -1) * Math.min(2200, (dist - 2500) * 0.35)); }
    }
    // запас высоты: на подходе набирает высоту над целью
    if (dist > 7000 && ac.spec.cls !== 'attacker') lead.y = Math.max(lead.y, Math.min(t.pos.y + 1200, 11000));
    d.copy(lead).sub(ac.pos).normalize();
    // после пуска радарной ракеты — «крэнк»: отворот на 45° с подсветкой цели
    if (this.crankT > 0 && dist > 4000) { this.crankT -= dt; d.applyAxisAngle(UP, this.crankSide * 0.8); }
    // если слишком близко — проскочить и развернуться
    if (dist < 250 && rel.dot(ac.fwd) < 0) { d.copy(ac.fwd).addScaledVector(UP, 0.3).normalize(); }
    var ang = ac.fwd.angleTo(tv3.copy(t.pos).sub(ac.pos));
    this.fireAt(t, dist, ang);
    var spd = dist > 3000 ? ac.vmaxU : Math.max(ac.stallU * 1.6, t.speed + (dist - 600) * 0.1);
    return Math.min(ac.vmaxU, spd);
  };

  AI.fireAt = function (t, dist, ang) {
    var ac = this.ac, g = ac.game;
    if (this.fireCd > 0) return;
    var diff = g.difficulty;
    // ракеты
    for (var i = 0; i < ac.slots.length; i++) {
      var id = ac.slots[i], w = SF.WEAPONS[id];
      if (!ac.ammo[id]) continue;
      if (w.kind === 'radar' && dist < w.range * 0.75 && dist > 3000 && ang < 35 * DEG && t.kind === 'air') {
        g.fireMissile(ac, id, t); this.fireCd = (9 + Math.random() * 8) / diff; this.crankT = 6 + Math.random() * 4; this.crankSide = Math.random() < 0.5 ? 1 : -1; return;
      }
      if (w.kind === 'ir' && dist < w.range * 0.85 && dist > 500 && ang < 22 * DEG && t.kind === 'air') {
        g.fireMissile(ac, id, t); this.fireCd = (6 + Math.random() * 6) / diff; return;
      }
    }
    // пушка
    if (ac.gunAmmo > 0 && dist < 900 && ang < 5 * DEG) {
      g.fireGun(ac, t, 0.35 * ac.skill * diff);
      this.fireCd = 0.12;
    }
  };

  AI.doStrike = function (d, dt) {
    var ac = this.ac, g = ac.game;
    var tg = this.targetGroup ? g.groupAlive(this.targetGroup) : [];
    if (!tg.length) { this.mode = this.afterStrike || 'rtb'; return ac.vmaxU * 0.7; }
    if (!this.target || !this.target.alive) {
      var best = null, bd = 1e12; tg.forEach(function (t) { var dd = t.pos.distanceToSquared(ac.pos); if (dd < bd) { bd = dd; best = t; } });
      this.target = best;
    }
    var t = this.target;
    var rel = tv1.copy(t.pos).sub(ac.pos); var hd = Math.sqrt(rel.x * rel.x + rel.z * rel.z);
    var alt = ac.altitude();
    // заход: снижение к цели
    if (hd > 3500) { d.copy(rel); d.y = 0; d.normalize(); d.y = ((this.alt || 1500) - ac.pos.y) / 3000; }
    else { d.copy(rel).normalize(); if (alt < 400) d.y = Math.max(d.y, 0.2); }
    var ang = ac.fwd.angleTo(tv2.copy(rel).normalize());
    if (this.fireCd < 0) {
      for (var i = 0; i < ac.slots.length; i++) {
        var id = ac.slots[i], w = SF.WEAPONS[id]; if (!ac.ammo[id]) continue;
        if ((w.kind === 'agm' || w.kind === 'arm') && hd < w.range * 0.8 && ang < 25 * DEG) { g.fireMissile(ac, id, t); this.fireCd = 5; break; }
        if (w.kind === 'rocket' && hd < 2500 && ang < 6 * DEG) { g.fireRockets(ac, id); this.fireCd = 1.5; break; }
        if (SF.isBombKind(w.kind)) {
          var imp = g.predictImpact(ac.pos, ac.vel, 1);
          if (Math.hypot(imp.x - t.pos.x, imp.z - t.pos.z) < 120) { g.releaseBomb(ac, id, 0, t); g.releaseBomb(ac, id, 0.15, t); this.fireCd = 3; break; }
        }
      }
      if (this.fireCd < 0 && ac.gunAmmo > 0 && hd < 1500 && ang < 5 * DEG) { g.fireGun(ac, t, 0.4); this.fireCd = 0.12; }
    }
    if (hd < 600) { this.fireCd = Math.max(this.fireCd, 0.5); this.target = null; }
    return ac.vmaxU * 0.75;
  };

  AI.doShip = function (d, dt) {
    var ac = this.ac, g = ac.game;
    var tg = this.targetGroup ? g.groupAlive(this.targetGroup) : [];
    if (!tg.length) { this.mode = 'rtb'; return ac.vmaxU * 0.7; }
    var t = tg[0];
    d.copy(t.pos).sub(ac.pos); var dist = d.length(); d.y = 0; d.normalize(); d.y = ((this.alt || 800) - ac.pos.y) / 3000;
    if (this.fireCd < 0) {
      for (var i = 0; i < ac.slots.length; i++) {
        var id = ac.slots[i], w = SF.WEAPONS[id];
        if (ac.ammo[id] && (w.kind === 'ship' || w.kind === 'cruise') && dist < w.range * 0.8) { g.fireMissile(ac, id, t); this.fireCd = 4; if (!this.launched) { this.launched = 1; } break; }
      }
    }
    var left = 0; ac.slots.forEach(function (id) { var w = SF.WEAPONS[id]; if (w.kind === 'ship' || w.kind === 'cruise') left += ac.ammo[id]; });
    if (!left) this.mode = 'rtb';
    return ac.vmaxU * 0.8;
  };

  AI.doCruiseMissile = function (d, dt) {
    var ac = this.ac, g = ac.game;
    var tg = this.targetGroup ? g.groupAlive(this.targetGroup) : [];
    var t = this.target && this.target.alive ? this.target : tg[0];
    if (!t) { ac.destroy('self'); return 0; }
    this.target = t;
    d.copy(t.pos).sub(ac.pos);
    var dist = d.length();
    var cr = this.alt || 60;
    var gy = g.world.ground(ac.pos.x, ac.pos.z);
    if (dist > 1500) { d.y = 0; d.normalize(); d.y = (gy + cr - ac.pos.y) / 300; }
    else d.normalize();
    if (dist < (t.radius || 30) + 25) {
      t.damage(this.dmg || 250, ac, 'Крылатая ракета');
      g.fx.explosion(ac.pos, 25);
      ac.alive = false; ac.dead = true; ac.mesh.visible = false; ac.silentDeath = true;
      g.onCruiseImpact(ac, t);
    }
    return ac.vmaxU;
  };

  AI.doOrbit = function (d) { this.doOrbitAround(d, this.anchor, this.orbitR, this.alt || this.ac.pos.y); };
  AI.doOrbitAround = function (d, c, r, alt) {
    var ac = this.ac;
    tv1.set(ac.pos.x - c.x, 0, ac.pos.z - c.z);
    var dist = tv1.length() || 1; tv1.divideScalar(dist);
    var tang = tv2.set(-tv1.z, 0, tv1.x);
    d.copy(tang).addScaledVector(tv1, (r - dist) / r * 1.5).normalize();
    d.y = (alt - ac.pos.y) / 2000;
  };
  AI.doRtb = function (d) {
    var ac = this.ac, h = ac.home || ac.game.homeFor(ac.side);
    if (!h) { d.copy(ac.fwd); return; }
    tv1.set(h.x - ac.pos.x, 0, h.z - ac.pos.z);
    if (tv1.length() < 3000) { ac.despawn = true; }
    d.copy(tv1.normalize()); d.y = ((this.alt || 3000) - ac.pos.y) / 3000;
  };

  // ================= НАЗЕМНЫЕ ОБЪЕКТЫ И КОРАБЛИ =================
  SF.Unit = function (game, type, side, o) {
    o = o || {};
    var def = SF.UNIT_TYPES[type];
    this.id = nextId++; this.game = game; this.type = type; this.def = def; this.side = side;
    this.kind = def.ship ? 'ship' : 'ground';
    this.label = o.label || def.label; this.group = o.group || null;
    this.maxHp = def.hp * (o.hpMul || 1); this.hp = this.maxHp; this.radius = def.r; this.alive = true;
    this.pos = new THREE.Vector3(o.x || 0, 0, o.z || 0);
    this.hdg = o.hdg || 0; this.speed = o.speed || 0;
    this.vel = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.mesh = SF.buildUnit(type, side);
    this.mesh.rotation.y = this.hdg;
    game.scene.add(this.mesh);
    this.emitter = !!def.emitter && o.emitter !== false;
    this.objective = !!o.objective;
    this.route = o.route || null; this.wp = 0; this.loop = o.loop;
    this.ammo = def.sam ? def.sam.ammo * (o.ammoMul || 1) : 0;
    this.cd = 3 + Math.random() * 4;
    this.aaaCd = Math.random();
    this.active = o.active !== false; // РЛС включена
    this.fight = o.fight || 0; // наземный бой: множитель огневой мощи
    this.fightRange = o.fightRange || 0; this.advance = !!o.advance; this.advSpeed = o.advSpeed || 0;
    this.rcs = 1;
    this.placeY();
    this.sync();
  };
  var U = SF.Unit.prototype;
  U.placeY = function () {
    if (this.kind === 'ship') this.pos.y = this.type === 'sub' ? -2 : 0;
    else this.pos.y = this.game.world.ground(this.pos.x, this.pos.z);
  };
  U.sync = function () { this.mesh.position.copy(this.pos); this.mesh.rotation.y = this.hdg; this.q.setFromEuler(te.set(0, this.hdg, 0)); };
  U.toLocal = function (p) {
    var dx = p.x - this.pos.x, dz = p.z - this.pos.z, c = Math.cos(this.hdg), s = Math.sin(this.hdg);
    return new THREE.Vector3(dx * c - dz * s, p.y - this.pos.y, dx * s + dz * c);
  };
  U.toWorld = function (l) {
    var c = Math.cos(this.hdg), s = Math.sin(this.hdg);
    return new THREE.Vector3(this.pos.x + l.x * c + l.z * s, this.pos.y + l.y, this.pos.z - l.x * s + l.z * c);
  };
  U.damage = function (amt, attacker, cause) {
    if (!this.alive || this.def.marker) return;
    if (this.game.carrierInvuln && this === this.game.playerCarrier) amt *= 0.2;
    this.hp -= amt * (this.def.armor || 1);
    if (attacker) this.lastAttacker = attacker;
    if (this.hp <= 0) this.destroy(cause, attacker);
  };
  U.destroy = function (cause, attacker) {
    if (!this.alive) return;
    this.alive = false;
    var big = this.def.building ? 30 : this.kind === 'ship' ? 45 : 12;
    this.game.fx.explosion(this.pos.clone().setY(this.pos.y + 4), big, { ground: this.kind !== 'ship', water: this.kind === 'ship', debris: 10, debrisCol: SF.COL.dark });
    // обломки: затемнить и осесть
    this.mesh.traverse(function (o) { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25); } });
    if (this.kind === 'ship') this.sinking = 1; else this.mesh.scale.y = 0.35;
    this.burnT = 25;
    this.game.onDestroyed(this, attacker || this.lastAttacker, cause);
  };
  U.update = function (dt) {
    var g = this.game;
    if (!this.alive) {
      if (this.burnT > 0) { this.burnT -= dt; if (Math.random() < dt * 12) g.fx.trail(this.pos.clone().setY(this.pos.y + 6 + Math.random() * 6), 10 + this.radius * 0.1, SF.COL.dark, 6); }
      if (this.sinking) { this.pos.y -= dt * 1.2; this.mesh.rotation.z += dt * 0.02; if (this.pos.y < -60) { this.mesh.visible = false; this.sinking = 0; } this.mesh.position.y = this.pos.y; }
      return;
    }
    if (this.mesh.userData.spin) this.mesh.userData.spin.rotation.y += dt * 1.5;
    // движение
    if (this.route && this.route.length) {
      var p = this.route[Math.min(this.wp, this.route.length - 1)];
      var dx = p.x - this.pos.x, dz = p.z - this.pos.z, dd = Math.sqrt(dx * dx + dz * dz);
      if (dd < Math.max(60, this.radius)) { this.wp++; if (this.wp >= this.route.length) { if (this.loop) this.wp = 0; else { this.route = null; this.speed = 0; if (this.onArrive) this.onArrive(this); } } }
      else {
        var want = Math.atan2(dx, dz), diff = want - this.hdg;
        while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
        var tr = this.kind === 'ship' ? 0.05 : 0.6;
        this.hdg += Math.max(-tr * dt, Math.min(tr * dt, diff));
      }
    }
    if (this.speed) {
      this.vel.set(Math.sin(this.hdg) * this.speed, 0, Math.cos(this.hdg) * this.speed);
      this.pos.addScaledVector(this.vel, dt);
      if (this.kind !== 'ship') this.placeY();
      if (this.kind === 'ship' && Math.random() < dt * 6) g.fx.puff(this.toWorld(new THREE.Vector3(0, 1, -this.radius * 0.9)), null, 4, 6, 14, SF.COL.white, SF.COL.water, { drag: 0.5 });
    } else this.vel.set(0, 0, 0);
    this.sync();
    if (this.side === 'neutral') return;
    // ПВО
    var def = this.def;
    if (def.sam && this.active && this.ammo > 0) {
      this.cd -= dt;
      if (this.cd < 0) {
        var tg = g.samTarget(this, def.sam.range);
        // первые ~20 с боя ПВО ищет и сопровождает цель — по игроку не стреляет
        if (tg && tg.isPlayer && g.time < 30) { tg = null; }
        if (tg) {
          g.launchSam(this, tg, def.sam.missile);
          this.ammo--; this.cd = def.sam.cd * (0.8 + Math.random() * 0.5) / g.difficulty;
        } else this.cd = 1;
      }
    }
    if (def.aaa || def.ciws) {
      this.aaaCd -= dt;
      if (this.aaaCd < 0) {
        this.aaaCd = def.ciws ? 0.25 : 0.6;
        var ar = def.aaa ? def.aaa.range : 2600, aalt = def.aaa ? def.aaa.alt : 3000;
        var tgt = g.nearestEnemyAirTo(this, ar, aalt);
        if (tgt) g.flakAt(this, tgt, def.aaa ? def.aaa.dmg : 5);
        if (def.ciws) g.ciwsAgainstMissiles(this, 1500);
      }
    }
    // наземный бой: огневая мощь по типу, дальность, наступление
    if (this.fight) {
      var gf = GFIRE[this.type] || GFIRE.def, rng = this.fightRange || gf.r;
      this.fightCd = (this.fightCd == null ? Math.random() * gf.cd : this.fightCd) - dt;
      if (this.fightCd < 0) {
        this.fightCd = gf.cd * (0.8 + Math.random() * 0.5);
        var en = g.nearestEnemyGround(this, Math.max(rng, this.advance ? 3500 : 0), gf.ship);
        this.foe = en;
        if (en && en.pos.distanceTo(this.pos) < rng) {
          var hitP = gf.acc * (en.speed > 2 ? 0.7 : 1);
          // пока игрок далеко (>7 км), бой идёт вяло — свои ждут авиаподдержку и не «выигрывают за игрока»
          var pl = g.player, far = pl && pl.alive && Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z) > 7000 ? (this.side === 'blue' ? 0.1 : 0.35) : 1;
          if (Math.random() < hitP) en.damage(gf.dmg * this.fight * far * (SF.GROUND_DMG || 1) * (0.7 + Math.random() * 0.6), this, 'Наземный бой');
          g.groundShot(this, en, gf.splash); this.lastFireT = g.time;
        }
      }
      // наступление: подойти к противнику на дистанцию огня и встать
      if (this.advance && !this.route) {
        var fo = this.foe && this.foe.alive ? this.foe : null;
        if (fo) {
          var dd = fo.pos.distanceTo(this.pos);
          if (dd > rng * 0.75) { this.hdgTo(fo.pos, dt); this.speed = this.advSpeed || 3.5; }
          else this.speed = 0;
        } else this.speed = 0;
      }
    }
  };
  U.hdgTo = function (p, dt) {
    var want = Math.atan2(p.x - this.pos.x, p.z - this.pos.z), diff = want - this.hdg;
    while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    this.hdg += Math.max(-0.5 * dt, Math.min(0.5 * dt, diff));
  };
  // огневая мощь наземных средств: урон за выстрел, дальность, перезарядка, точность
  var GFIRE = {
    tank: { dmg: 16, r: 2400, cd: 5, acc: 0.6, splash: 1 },
    apc: { dmg: 6, r: 1500, cd: 3.5, acc: 0.55 },
    infantry: { dmg: 3, r: 900, cd: 3, acc: 0.5 },
    artillery: { dmg: 22, r: 7000, cd: 9, acc: 0.45, splash: 2, ship: 1 },
    launcher: { dmg: 30, r: 9000, cd: 16, acc: 0.5, splash: 3, ship: 1 },
    aaa: { dmg: 5, r: 1600, cd: 2.5, acc: 0.5 },
    bunker: { dmg: 12, r: 2500, cd: 4, acc: 0.55, splash: 1, ship: 1 },
    boat: { dmg: 6, r: 1500, cd: 3, acc: 0.5, ship: 1 },
    frigate: { dmg: 25, r: 9000, cd: 8, acc: 0.5, splash: 2 },
    destroyer: { dmg: 30, r: 10000, cd: 8, acc: 0.5, splash: 2 },
    cruiser: { dmg: 40, r: 12000, cd: 8, acc: 0.5, splash: 2 },
    def: { dmg: 4, r: 1200, cd: 4, acc: 0.5 }
  };
  SF.GFIRE = GFIRE; SF.GROUND_DMG = 0.6;
})();
