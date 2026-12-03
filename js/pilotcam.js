// SKYFRONT — камера «на пилота»: широкоугольная камера на раме ИЛС смотрит назад на лётчика
// (шлем с забралом и прицелом, кислородная маска со шлангом, подвесная система, кресло),
// за ним видны рама фонаря, гаргрот и крылья с подвесками.
var SF = window.SF || (window.SF = {});

(function () {
  var HELMET = { us: 0x6b7073, ru: 0x3e6fc2, eu: 0x60676c, cn: 0xd8dadc, tr: 0x5d6468, jp: 0x6c7276, kr: 0x5f666a, il: 0x6a6f63 };
  var SUIT = { us: 0x6f7255, ru: 0x8c7b58, eu: 0x5d6450, cn: 0x5b6650, tr: 0x6a6b52, jp: 0x6a6f58, kr: 0x67704f, il: 0x7c7a5c };
  var tv = new THREE.Vector3(), tq = new THREE.Quaternion();

  SF.PilotCam = {
    available: function (p) { var P = p && p.mesh && p.mesh.userData.P; return !!(P && P.canopy && !P.canopy.facet && (p.radius || 0) < 20); },

    build: function (p) {
      this.remove();
      var P = p.mesh.userData.P, c = P.canopy, spec = p.spec, nat = spec.nation;
      var ru = nat === 'ru', Mg = SF.MergeGeo;
      var s = Math.max(0.8, Math.min(1.0, (c.h * 0.72 + 0.17) / 0.62));
      var head = new THREE.Vector3(0, c.y + 0.5 * s, c.z - 0.08 * c.l);
      var root = new THREE.Group(); root.position.copy(head);
      var body = new THREE.Group(); body.scale.setScalar(s); root.add(body);
      var vc = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x161616 });
      var suit = SUIT[nat] || SUIT.us, strap = ru ? 0x3a3934 : 0x4a4a32, metal = 0xa8acb0;
      var seat = ru ? 0x4d524d : 0x2c2e2a;
      // ---- тело и кресло (неподвижно относительно самолёта) ----
      var m = new Mg();
      // кресло: заголовник с контейнером парашюта, боковые направляющие, спинка
      m.box(seat, 0.3, 0.3, 0.14, 0, -0.03, -0.24);
      m.box(ru ? 0x3f443f : 0x23251f, 0.34, 0.1, 0.2, 0, 0.15, -0.26);
      m.box(0xd8b020, 0.24, 0.018, 0.01, 0, 0.07, -0.165);
      [-1, 1].forEach(function (sd) {
        m.box(seat, 0.05, 0.75, 0.09, sd * 0.24, -0.48, -0.2);
        // ручки катапультирования по бокам (К-36) / у сиденья (ACES II)
        m.box(0xd8b020, 0.03, 0.08, 0.03, sd * 0.25, -0.78, 0.12);
      });
      m.box(seat, 0.5, 0.65, 0.1, 0, -0.5, -0.25);
      // шея и торс
      m.cyl(suit, 0.055, 0.065, 0.1, 10, 0, -0.17, 0);
      m.add(new THREE.CapsuleGeometry(0.17, 0.32, 5, 14), suit, 0, -0.5, -0.03, 0, 0, 0, 1.5, 1, 0.82);
      // спасательный жилет / разгрузка
      m.add(new THREE.CapsuleGeometry(0.12, 0.2, 4, 12), ru ? 0x7d7559 : 0x52553a, 0, -0.38, 0.07, 0, 0, Math.PI / 2, 1.0, 1.95, 0.75);
      // плечевые ремни подвесной системы, замки
      [-1, 1].forEach(function (sd) {
        m.box(strap, 0.035, 0.42, 0.012, sd * 0.1, -0.36, 0.17, -0.14, 0, sd * 0.05);
        m.box(metal, 0.05, 0.04, 0.02, sd * 0.11, -0.47, 0.18);
        m.box(strap, 0.05, 0.03, 0.27, sd * 0.13, -0.15, 0.03, 0, 0, 0);
      });
      m.box(strap, 0.34, 0.045, 0.02, 0, -0.66, 0.15);
      m.box(metal, 0.06, 0.06, 0.02, 0, -0.66, 0.165);
      // нашивка, карман с фонарём, флаг
      m.box(0x2a2a26, 0.1, 0.045, 0.01, -0.11, -0.28, 0.2);
      m.box(0x3a3a30, 0.07, 0.1, 0.03, 0.12, -0.56, 0.16);
      // руки: плечо → локоть → кисть уходят к ручке и РУД под борт
      // предплечья — отдельные группы с шарниром в локте: правая рука ходит за ручкой, левая — за РУД
      var forearms = [];
      var arm = function (sd, hx, hy, hz) {
        var sh = new THREE.Vector3(sd * 0.25, -0.24, -0.02), el = new THREE.Vector3(sd * 0.31, -0.55, 0.12), hd = new THREE.Vector3(hx - el.x, hy - el.y, hz - el.z);
        m.strut(suit, sh, el, 0.065);
        m.add(new THREE.SphereGeometry(0.068, 10, 8), suit, sh.x, sh.y, sh.z);
        m.add(new THREE.SphereGeometry(0.06, 8, 6), suit, el.x, el.y, el.z);
        var fm = new Mg();
        fm.strut(suit, new THREE.Vector3(0, 0, 0), hd, 0.055);
        fm.add(new THREE.SphereGeometry(0.052, 10, 8), ru ? 0x5a4232 : 0x8a7c5a, hd.x, hd.y, hd.z, 0, 0, 0, 1, 1, 1.3);
        var fg = new THREE.Group(); fg.position.copy(el); fg.add(fm.mesh(vc)); body.add(fg); forearms.push(fg);
      };
      arm(1, 0.2, -0.72, 0.4); arm(-1, -0.08, -0.78, 0.45);
      body.add(m.mesh(vc));

      // ---- голова: поворачивается к цели ----
      var headG = new THREE.Group(); body.add(headG);
      var h = new Mg();
      var hc = HELMET[nat] || HELMET.us;
      h.add(new THREE.SphereGeometry(0.145, 18, 14), hc, 0, 0.02, -0.005, 0, 0, 0, 0.93, 1.0, 1.08);
      if (ru) {
        // ЗШ-7: белые чашки наушников, крепление нашлемного прицела
        h.add(new THREE.SphereGeometry(0.146, 16, 10, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.2), 0xe8e8e4, 0, 0.02, -0.005, 0, 0, 0, 0.94, 1.0, 1.08);
        h.box(0x16181a, 0.07, 0.045, 0.06, 0, 0.13, 0.11, -0.3, 0, 0);
        h.box(0x16181a, 0.11, 0.015, 0.03, 0, 0.115, 0.135);
      } else {
        // HGU-55 + JHMCS: блок над забралом
        h.box(0x2a2d2f, 0.12, 0.04, 0.05, 0, 0.12, 0.1, -0.35, 0, 0);
        h.box(0x2a2d2f, 0.02, 0.03, 0.08, 0.08, 0.06, 0.08, 0, 0.4, 0);
      }
      [-1, 1].forEach(function (sd) { h.cyl(ru ? 0xe8e8e4 : 0x3c3f42, 0.05, 0.05, 0.03, 12, sd * 0.135, -0.03, 0.0, 0, 0, Math.PI / 2); });
      // кислородная маска КМ-34 / MBU-20 и ремешки
      h.add(new THREE.CylinderGeometry(0.03, 0.068, 0.11, 14), 0x56625a, 0, -0.075, 0.125, Math.PI / 2 + 0.35, 0, 0);
      h.cyl(0x202322, 0.022, 0.022, 0.025, 10, 0, -0.1, 0.185, Math.PI / 2 + 0.35, 0, 0);
      [-1, 1].forEach(function (sd) { h.box(0x2e302e, 0.008, 0.016, 0.12, sd * 0.09, -0.05, 0.07, 0, sd * 0.5, 0); });
      // гофрированный шланг маски вниз к груди
      var curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.11, 0.17), new THREE.Vector3(0.03, -0.2, 0.2), new THREE.Vector3(0.09, -0.32, 0.2), new THREE.Vector3(0.14, -0.46, 0.18)]);
      h.add(new THREE.TubeGeometry(curve, 14, 0.02, 8, false), 0x3b3e3b, 0, 0, 0);
      for (var k = 1; k < 7; k++) { var pt = curve.getPoint(k / 7); h.add(new THREE.TorusGeometry(0.022, 0.004, 4, 10), 0x2c2e2c, pt.x, pt.y, pt.z, Math.PI / 2, 0, 0); }
      headG.add(h.mesh(vc));
      // тонированное забрало
      var visor = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 10, Math.PI / 2 - 0.9, 1.8, 0.85, 0.72),
        new THREE.MeshPhongMaterial({ color: ru ? 0x1a1208 : 0x14161a, specular: ru ? 0xffc070 : 0xb0c8ff, shininess: 120, side: THREE.DoubleSide }));
      visor.position.set(0, 0.02, 0); visor.scale.set(0.93, 1.0, 1.08); headG.add(visor);

      // ---- кабина вокруг: борта, рейки фонаря, задняя дуга ----
      var cm = new Mg(), topY = c.y + c.h * 0.18, half = c.w * 0.42, z0 = head.z - 0.6, z1 = head.z + 1.1, len = z1 - z0;
      cm.box(0x18191a, half * 2, 0.012, len, 0, topY + 0.006, (z0 + z1) / 2);
      [-1, 1].forEach(function (sd) {
        cm.box(0x2a2d30, 0.07, 0.07, len, sd * half, topY + 0.035, (z0 + z1) / 2);
        // боковые пульты видны сверху
        cm.box(ru ? 0x2f6461 : 0x2c3034, 0.09, 0.02, 0.5, sd * (half - 0.1), topY + 0.012, head.z + 0.3);
      });
      // задняя сторона приборной доски и козырёк под камерой
      cm.box(0x1c1d1f, half * 1.7, 0.22, 0.3, 0, topY + 0.11, head.z + 0.85 * s + 0.05);
      cm.box(0x26282b, half * 1.5, 0.03, 0.34, 0, topY + 0.235, head.z + 0.85 * s + 0.05, -0.1, 0, 0);
      var arcR = Math.max(half, 0.3), thick = ru ? 0.035 : 0.022;
      cm.add(new THREE.TorusGeometry(arcR, thick, 6, 18, Math.PI), ru ? 0x2b3b3a : 0x2b2e31, 0, topY + 0.03, head.z - 0.42, 0, 0, 0, 1, Math.max(1, (c.h * 0.72) / arcR), 1);
      var cockpit = cm.mesh(vc);
      var grp = new THREE.Group(); grp.add(root); grp.add(cockpit);
      p.mesh.add(grp);
      this.grp = grp; this.root = root; this.headG = headG; this.body = body; this.owner = p; this.s = s; this.armR = forearms[0]; this.armL = forearms[1]; this.armS = { p: 0, r: 0 };
      this.camL = new THREE.Vector3(0, head.y + 0.07 * s, head.z + 0.85 * s);
      this.lookL = new THREE.Vector3(0, head.y - 0.16 * s, head.z - 0.35);
      this.look = { y: 0, p: 0, t: 0, gy: 0 };
      this.glass = [];
      var self = this;
      p.mesh.traverse(function (o) { if (o.userData && o.userData.canopy) self.glass.push(o); });
    },

    remove: function () {
      if (this.grp && this.grp.parent) this.grp.parent.remove(this.grp);
      if (this.grp) this.grp.traverse(function (o) { if (o.isMesh) { o.geometry.dispose(); } });
      if (this.glass) this.glass.forEach(function (o) { o.visible = true; });
      this.grp = null; this.owner = null; this.glass = [];
    },

    // вызывается из updateCamera
    update: function (g, dt, on) {
      var p = g.player;
      if (!on) { if (this.grp) { this.grp.visible = false; this.glass.forEach(function (o) { o.visible = true; }); } return false; }
      if (!this.grp || this.owner !== p || this.grp.parent !== p.mesh) this.build(p);
      this.grp.visible = true; this.glass.forEach(function (o) { o.visible = false; });
      var cam = g.camera;
      // голова: на цель в захвате / ракету / в сторону виража, иногда «проверка шестого»
      var L = this.look, tgt = null, inc = g.incomingFor ? g.incomingFor(p) : null;
      var lj = g.launchJolt;
      if (inc) tgt = inc.pos;
      else if (lj && lj.missile && lj.missile.alive && lj.t < 1.6) tgt = lj.missile.pos; // провожает взглядом свою ракету
      else if (g.lockTarget && g.lockTarget.alive) tgt = g.lockTarget.pos;
      var wy = 0, wp = 0;
      if (tgt) {
        tv.copy(tgt).sub(p.pos).applyQuaternion(tq.copy(p.q).invert());
        wy = Math.atan2(tv.x, tv.z); wp = Math.atan2(tv.y, Math.hypot(tv.x, tv.z));
      } else {
        L.t -= dt;
        if (L.t <= 0) { L.gy = Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.7); L.t = L.gy ? 1.2 + Math.random() : 3 + Math.random() * 5; }
        var ctl = g.ctl || { roll: 0, pitch: 0 };
        wy = L.gy + ctl.roll * -0.5; wp = ctl.pitch * 0.25;
      }
      wy = Math.max(-1.35, Math.min(1.35, wy)); wp = Math.max(-0.45, Math.min(0.6, wp));
      var k = Math.min(1, dt * 5);
      L.y += (wy - L.y) * k; L.p += (wp - L.p) * k;
      var gl = Math.max(0, Math.min(1, ((p.g || 1) - 1) / 8));
      this.headG.rotation.set(-L.p + gl * 0.2, L.y, -(g.ctl ? g.ctl.roll : 0) * 0.12);
      this.headG.position.y = -gl * 0.05;
      this.body.position.y = -gl * 0.03 * this.s;
      // руки: правая тянет/отдаёт и кладёт ручку, левая двигает РУД
      var ct = g.ctl || { pitch: 0, roll: 0 }, A = this.armS, ka = Math.min(1, dt * 14);
      A.p += (ct.pitch - A.p) * ka; A.r += (ct.roll - A.r) * ka;
      if (this.armR) this.armR.rotation.set(-A.p * 0.32, -A.r * 0.12, -A.r * 0.3);
      if (this.armL) this.armL.rotation.set((p.throttle - 0.6) * 0.45 + (p.ab > 0.3 ? 0.08 : 0), 0, 0);
      // тело: в вираже заваливает к внешнему борту, на перегрузке вжимает в кресло
      var hd = g.headDyn ? g.headDyn(p, dt) : null;
      if (hd) { this.body.position.x = hd.x * 0.8; this.body.rotation.z = -hd.x * 1.2; }
      // положение камеры
      cam.position.copy(this.camL).applyQuaternion(p.q).add(p.pos);
      var look = tv.copy(this.lookL).applyQuaternion(p.q).add(p.pos);
      cam.up.copy(p.up);
      cam.lookAt(look);
      var sh = (g.fx ? g.fx.shake : 0) * 0.02 + Math.min(0.004, Math.max(0, p.speed - 100) * 0.00002) + gl * 0.004;
      if (sh > 0.0005) { cam.rotateX((Math.random() - 0.5) * sh); cam.rotateY((Math.random() - 0.5) * sh); }
      cam.near = 0.05;
      return true;
    }
  };
})();
