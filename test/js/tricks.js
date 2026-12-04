// SKYFRONT — фигуры пилотажа: распознавание, очки стиля, серии.
// Считает повороты самолёта в связанных осях (тангаж/крен/рысканье) и узнаёт фигуры:
// петля, бочка, иммельман, переворот, кобра, кульбит, колокол/хаммерхед, полёт на ноже,
// перевёрнутый полёт, бреющий проход. Очки идут в бонус за вылет.
var SF = window.SF || (window.SF = {});
(function () {
  var qPrev = new THREE.Quaternion(), dq = new THREE.Quaternion(), tmp = new THREE.Vector3();
  var NAMES = {
    loop: ['ПЕТЛЯ', 100], roll: ['БОЧКА', 50], roll2: ['ДВОЙНАЯ БОЧКА', 90], imm: ['ИММЕЛЬМАН', 120], splits: ['ПЕРЕВОРОТ', 90],
    cobra: ['КОБРА ПУГАЧЁВА', 180], kulbit: ['КУЛЬБИТ', 250], hammer: ['ХАММЕРХЕД', 160], bell: ['КОЛОКОЛ', 160],
    knife: ['ПОЛЁТ НА НОЖЕ', 90], inv: ['ПЕРЕВЁРНУТЫЙ ПОЛЁТ', 70], low: ['БРЕЮЩИЙ ПРОХОД', 80], spin: ['ШТОПОР И ВЫВОД', 150]
  };
  SF.TRICKS = NAMES;
  SF.Tricks = {
    reset: function (g) { g.tricks = { pts: 0, list: {}, combo: 0, comboT: 0, last: {} }; this.s = null; },
    award: function (g, id) {
      var T = g.tricks, now = g.time;
      if (now - (T.last[id] || -99) < 6) return;
      T.last[id] = now;
      T.combo = now - T.comboT < 10 ? T.combo + 1 : 1; T.comboT = now;
      var mul = Math.min(3, 1 + (T.combo - 1) * 0.5), pts = Math.round(NAMES[id][1] * mul);
      T.pts += pts; T.list[id] = (T.list[id] || 0) + 1;
      if (SF.HUD) {
        SF.HUD.callout(NAMES[id][0] + '  +' + pts + (mul > 1 ? '  ×' + mul.toFixed(1).replace('.0', '') : ''));
        SF.HUD.calloutT = 2.2;
      }
      if (SF.Audio && SF.Audio.ui) SF.Audio.ui();
    },
    step: function (g, p, dt) {
      if (!g.tricks) this.reset(g);
      var s = this.s;
      if (!s || s.p !== p) { s = this.s = { p: p, pitch: 0, roll: 0, yaw: 0, t: 0, idle: 0, knifeT: 0, invT: 0, lowT: 0, cobraT: -1, vertUpT: -99, upHdg: 0, rollStartT: 0, halfLoopT: -99, halfLoopInv: false, spinT: 0, spinYaw: 0 }; qPrev.copy(p.q); return; }
      if (p.grounded || !p.alive || dt <= 0) { qPrev.copy(p.q); s.pitch = s.roll = s.yaw = 0; return; }
      // приращение поворота в связанных осях: x — тангаж, y — рысканье, z — крен
      dq.copy(qPrev).invert().multiply(p.q); qPrev.copy(p.q);
      if (dq.w < 0) { dq.x = -dq.x; dq.y = -dq.y; dq.z = -dq.z; dq.w = -dq.w; }
      var ang = 2 * Math.acos(Math.min(1, dq.w)), sn = Math.sqrt(Math.max(1e-9, 1 - dq.w * dq.w));
      var ax = dq.x / sn * ang, ay = dq.y / sn * ang, az = dq.z / sn * ang;
      if (ang < 1e-6) ax = ay = az = 0;
      var dP = -ax, dY = -ay, dR = az; // знаки как в flightSub: «+» — нос вверх, крен вправо
      s.pitch += dP; s.roll += dR; s.yaw += dY;
      var rate = Math.abs(dP) + Math.abs(dR) + Math.abs(dY);
      // фигура «тухнет», если самолёт долго летит без вращения
      if (rate / dt < 0.25) { s.idle += dt; if (s.idle > 1.5) { s.pitch *= 0.5; s.roll *= 0.5; s.yaw *= 0.5; s.idle = 1; } } else s.idle = 0;
      var spd = SF.kmh(p.speed), agl = p.altitude ? p.altitude() : p.pos.y, upY = p.up.y, fY = p.fwd.y;
      // петля / кульбит: полный оборот по тангажу без заметного крена
      if (Math.abs(s.pitch) > Math.PI * 1.9 && Math.abs(s.roll) < 1.2) {
        var lDur = g.time - (s.loopStart || g.time);
        this.award(g, spd < 450 && lDur < 4.5 ? 'kulbit' : 'loop');
        s.pitch = 0; s.roll = 0;
      }
      if (Math.abs(s.pitch) < 0.2) s.loopStart = g.time;
      // бочка: полный оборот по крену (две подряд — двойная)
      if (Math.abs(s.roll) > Math.PI * 1.85 && Math.abs(s.pitch) < 2.5) {
        this.award(g, g.time - (s.lastRollT || -99) < 4 ? 'roll2' : 'roll');
        s.lastRollT = g.time; s.roll = 0;
      }
      // иммельман: полупетля вверх (оказались вверх ногами с разворотом), затем полубочка
      if (upY < -0.7 && Math.abs(fY) < 0.5 && s.pitch > Math.PI * 0.85 && !s.halfLoopInv) { s.halfLoopInv = true; s.halfLoopT = g.time; s.hlRoll = s.roll; s.hlPitch = s.pitch; }
      if (s.halfLoopInv && g.time - s.halfLoopT < 5 && upY > 0.8 && Math.abs(fY) < 0.5 && Math.abs(s.roll - s.hlRoll) > Math.PI * 0.8 && Math.abs(s.pitch - s.hlPitch) < 1.2) { this.award(g, 'imm'); s.halfLoopInv = false; s.roll = 0; s.pitch = 0; }
      if (s.halfLoopInv && g.time - s.halfLoopT > 5) s.halfLoopInv = false;
      // переворот (split-S): полубочка в перевёрнутое положение, затем полупетля вниз
      if (upY < -0.8 && Math.abs(fY) < 0.4 && !s.invStartPos && Math.abs(s.roll) > Math.PI * 0.75 && Math.abs(s.pitch) < 1) s.invStartPos = { t: g.time, y: p.pos.y, p: s.pitch };
      if (s.invStartPos && upY > 0.8 && Math.abs(fY) < 0.5 && s.pitch - s.invStartPos.p > Math.PI * 0.85 && p.pos.y < s.invStartPos.y - 150 && g.time - s.invStartPos.t < 8) { this.award(g, 'splits'); s.invStartPos = null; s.pitch = 0; s.roll = 0; }
      if (s.invStartPos && g.time - s.invStartPos.t > 8) s.invStartPos = null;
      // кобра: угол атаки за 50° и возврат, без большой смены курса
      var aoa = (p.alpha || 0) * 57.3;
      if (aoa > 50 && s.cobraT < 0) { s.cobraT = g.time; s.cobraHdg = Math.atan2(p.vel.x, p.vel.z); }
      if (s.cobraT >= 0) {
        if (aoa < 18) { var dh = Math.abs(Math.atan2(Math.sin(Math.atan2(p.vel.x, p.vel.z) - s.cobraHdg), Math.cos(Math.atan2(p.vel.x, p.vel.z) - s.cobraHdg))); if (dh < 0.6 && Math.abs(s.pitch) < Math.PI * 1.5) this.award(g, 'cobra'); s.cobraT = -1; }
        else if (g.time - s.cobraT > 8) s.cobraT = -1;
      }
      // хаммерхед/колокол: вертикально вверх до малой скорости, затем нос вниз
      if (fY > 0.85 && spd < 260) { if (s.vertUpT < 0 || g.time - s.vertUpT > 8) { s.vertUpT = g.time; s.vPitch0 = s.pitch; s.vYaw0 = s.yaw; s.vMinV = spd; } }
      if (s.vertUpT > 0) s.vMinV = Math.min(s.vMinV, spd);
      if (s.vertUpT > 0 && g.time - s.vertUpT < 8 && fY < -0.7) {
        var yawd = Math.abs(s.yaw - s.vYaw0), pitd = Math.abs(s.pitch - s.vPitch0);
        if (Math.abs(p.ctlP || 0) > 0.6) { /* ручка на себя — это кульбит/петля, засчитается отдельно */ }
        else if (yawd > 1.6 && yawd > pitd * 0.7) this.award(g, 'hammer');
        else if (s.vMinV < 150) this.award(g, 'bell');
        s.vertUpT = -99;
      }
      // полёт на ноже: крен ~90° 3 с, без потери высоты
      var bank = Math.atan2(-p.up.x * p.fwd.z + p.up.z * p.fwd.x, upY); // знак не важен
      var side = Math.abs(upY) < 0.3 && Math.abs(fY) < 0.3;
      if (side) { if (!s.knifeT) { s.knifeT = g.time; s.knifeY = p.pos.y; } else if (g.time - s.knifeT > 3 && Math.abs(p.pos.y - s.knifeY) < 80) { this.award(g, 'knife'); s.knifeT = g.time + 3; } }
      else s.knifeT = 0;
      // перевёрнутый горизонтальный полёт 5 с
      if (upY < -0.85 && Math.abs(fY) < 0.25) { s.invT += dt; if (s.invT > 5) { this.award(g, 'inv'); s.invT = -5; } } else s.invT = Math.min(0, s.invT);
      // бреющий проход
      if (agl < 40 && agl > 3 && spd > 600 && upY > 0.5) { s.lowT += dt; if (s.lowT > 2) { this.award(g, 'low'); s.lowT = -6; } } else s.lowT = Math.min(0, s.lowT + dt);
      // штопор: быстрое вращение рысканьем на срыве, затем вывод
      if (p.speed < (p.stallEff || p.stallU) * 1.05 && Math.abs(dY / dt) > 0.8) { s.spinYaw += Math.abs(dY); s.spinT = g.time; }
      if (s.spinYaw > Math.PI * 2 && p.speed > (p.stallEff || p.stallU) * 1.3 && upY > 0.6) { this.award(g, 'spin'); s.spinYaw = 0; }
      if (g.time - s.spinT > 6) s.spinYaw = 0;
      void bank; void tmp;
    }
  };
})();
