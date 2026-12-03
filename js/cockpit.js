// SKYFRONT — 3D-кабина: приборная панель с живыми дисплеями, стекло ИЛС, каркас фонаря.
// Группа крепится к камере: камера смотрит в −Z, верх +Y, единицы — метры.
var SF = window.SF || (window.SF = {});

(function () {
  var MATS = null;
  function mats() {
    if (MATS) return MATS;
    MATS = {
      panel: new THREE.MeshLambertMaterial({ color: 0x59616b, emissive: 0x23282e, fog: false }),
      dark: new THREE.MeshLambertMaterial({ color: 0x30353b, emissive: 0x15181b, fog: false }),
      frame: new THREE.MeshLambertMaterial({ color: 0x5d666f, emissive: 0x1e2226, fog: false }),
      trim: new THREE.MeshLambertMaterial({ color: 0x7a838c, emissive: 0x2a2e33, fog: false }),
      seat: new THREE.MeshLambertMaterial({ color: 0x4a4436, fog: false }),
      glass: new THREE.MeshBasicMaterial({ color: 0x9dffc8, transparent: true, opacity: 0.06, depthWrite: false, fog: false, side: THREE.DoubleSide }),
      warn: new THREE.MeshBasicMaterial({ color: 0xff5a3a, fog: false }),
      ok: new THREE.MeshBasicMaterial({ color: 0x3aff7a, fog: false })
    };
    return MATS;
  }
  function box(g, m, w, h, d, x, y, z, rx, ry, rz) {
    var o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); g.add(o); return o;
  }
  // стойка между двумя точками
  function strut(g, m, a, b, r) {
    var d = new THREE.Vector3().subVectors(b, a), L = d.length();
    var o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(o); return o;
  }
  function screen(g, w, h, x, y, z, tilt, px) {
    var cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w);
    var tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    m.position.set(x, y, z + 0.006); m.rotation.x = tilt; g.add(m);
    var bez = box(g, mats().dark, w + 0.025, h + 0.025, 0.01, x, y, z - 0.002, tilt);
    return { cv: cv, ctx: cv.getContext('2d'), tex: tex, mesh: m, bez: bez };
  }

  SF.Cockpit = {
    build: function (game) {
      var p = game.player, spec = p.spec, M = mats();
      if (this.group && this.group.parent) this.group.parent.remove(this.group);
      var g = new THREE.Group();
      var heavy = /strategic|medium|stealthb/.test(spec.cls) || (spec.cls === 'special' && (p.radius || 0) > 18);
      // приборная доска: всё на одной наклонённой плоскости
      var panY = -0.4, panZ = -0.8, PW = heavy ? 2.0 : 1.2;
      var face = new THREE.Group(); face.position.set(0, panY, panZ); face.rotation.x = -0.5; g.add(face);
      box(face, M.panel, PW, 0.36, 0.06, 0, 0, -0.03);
      // козырёк над приборами
      box(g, M.dark, heavy ? 1.6 : 0.8, 0.035, 0.18, 0, panY + 0.19, panZ + 0.02, -0.12);
      // боковые пульты
      box(g, M.panel, 0.3, 0.05, 0.9, -0.66, -0.55, -0.35, 0, 0, 0.2);
      box(g, M.panel, 0.3, 0.05, 0.9, 0.66, -0.55, -0.35, 0, 0, -0.2);
      // РУД
      box(g, M.trim, 0.035, 0.1, 0.035, -0.6, -0.5, -0.42);
      this.thrKnob = box(g, M.dark, 0.07, 0.045, 0.07, -0.6, -0.44, -0.42);
      // дисплеи: центр — авиагоризонт, слева РЛС, справа вооружение
      var sx = heavy ? 0.72 : 0.38;
      this.mfd = [
        screen(face, 0.3, 0.24, -sx, 0.01, 0.004, 0, 256),
        screen(face, 0.24, 0.2, 0, -0.01, 0.004, 0, 256),
        screen(face, 0.3, 0.24, sx, 0.01, 0.004, 0, 256)
      ];
      if (heavy) this.mfd.push(screen(face, 0.24, 0.2, -0.36, -0.01, 0.004, 0, 192), screen(face, 0.24, 0.2, 0.36, -0.01, 0.004, 0, 192));
      // лампы предупреждения
      this.lamps = [];
      for (var i = 0; i < 4; i++) this.lamps.push(box(face, M.ok, 0.035, 0.018, 0.01, -0.09 + i * 0.06, 0.145, 0.004));
      // каркас фонаря
      var A = new THREE.Vector3(), B = new THREE.Vector3();
      if (heavy) {
        // остекление бомбардировщика: две стойки по бокам от центра и боковые рамы
        strut(g, M.frame, A.set(-0.5, panY + 0.2, panZ + 0.02), B.set(-0.42, 0.62, -0.6), 0.016);
        strut(g, M.frame, A.set(0.5, panY + 0.2, panZ + 0.02), B.set(0.42, 0.62, -0.6), 0.016);
        strut(g, M.frame, A.set(-1.05, panY + 0.2, panZ + 0.1), B.set(-0.9, 0.62, -0.5), 0.02);
        strut(g, M.frame, A.set(1.05, panY + 0.2, panZ + 0.1), B.set(0.9, 0.62, -0.5), 0.02);
        strut(g, M.frame, A.set(-1.0, 0.62, -0.55), B.set(1.0, 0.62, -0.55), 0.02);
        box(g, M.panel, 2.4, 0.04, 0.8, 0, 0.66, -0.1, 0.25);
      } else {
        // каплевидный фонарь: тонкая передняя дуга уходит за верх кадра
        strut(g, M.frame, A.set(-0.44, panY + 0.2, panZ + 0.06), B.set(-0.3, 0.55, -0.35), 0.012);
        strut(g, M.frame, A.set(0.44, panY + 0.2, panZ + 0.06), B.set(0.3, 0.55, -0.35), 0.012);
        // бортовые рейки
        strut(g, M.frame, A.set(-0.55, -0.26, -0.55), B.set(-0.62, -0.3, 0.4), 0.025);
        strut(g, M.frame, A.set(0.55, -0.26, -0.55), B.set(0.62, -0.3, 0.4), 0.025);
        // стекло коллиматора
        var gl = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.15), M.glass);
        gl.position.set(0, panY + 0.3, panZ + 0.1); gl.rotation.x = 0.2; g.add(gl);
        box(g, M.dark, 0.18, 0.025, 0.07, 0, panY + 0.215, panZ + 0.1);
      }
      g.traverse(function (o) { if (o.isMesh) { o.renderOrder = 5; o.frustumCulled = false; } });
      game.camera.add(g);
      if (game.camera.parent !== game.scene) game.scene.add(game.camera);
      this.group = g; this.game = game; this.owner = p; this.scene = game.scene; this.heavy = heavy; this.t = 0;
      g.visible = false;
    },

    update: function (game, dt, on) {
      if (on && (!this.group || this.owner !== game.player || this.scene !== game.scene)) this.build(game);
      if (!this.group) return;
      this.group.visible = !!on;
      if (!on) return;
      var p = game.player;
      if (this.thrKnob) this.thrKnob.position.z = -0.36 - p.throttle * 0.14;
      this.t -= dt; if (this.t > 0) return; this.t = 0.12;
      var M = mats(), parts = p.parts;
      var bad = [parts.engine < 50, parts.fuel < 60, parts.gear < 40, parts.controls < 50];
      this.lamps.forEach(function (l, i) { l.material = bad[i] ? M.warn : M.ok; });
      this.drawAdi(this.mfd[1], p);
      this.drawRadar(this.mfd[0], game);
      this.drawStores(this.mfd[2], p);
      if (this.mfd[3]) this.drawEngine(this.mfd[3], p);
      if (this.mfd[4]) this.drawFuel(this.mfd[4], p);
      this.mfd.forEach(function (s) { s.tex.needsUpdate = true; });
    },

    frame: function (s, title) {
      var c = s.ctx, W = s.cv.width, H = s.cv.height;
      c.fillStyle = '#0b1410'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#58e08a'; c.font = 'bold ' + Math.round(W / 14) + 'px monospace'; c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText(title, W / 2, 4);
      return c;
    },
    drawAdi: function (s, p) {
      var c = s.ctx, W = s.cv.width, H = s.cv.height;
      var r = new THREE.Vector3().crossVectors(p.fwd, p.up);
      var roll = Math.asin(Math.max(-1, Math.min(1, r.y))), pitch = Math.asin(Math.max(-1, Math.min(1, p.fwd.y)));
      c.save(); c.translate(W / 2, H / 2); c.rotate(roll);
      var off = pitch * H * 1.2;
      c.fillStyle = '#3f8fd8'; c.fillRect(-W, -H * 2 + off, W * 2, H * 2);
      c.fillStyle = '#8a5a2e'; c.fillRect(-W, off, W * 2, H * 2);
      c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-W, off); c.lineTo(W, off); c.stroke();
      c.lineWidth = 1; c.fillStyle = '#fff'; c.font = '12px monospace'; c.textAlign = 'left'; c.textBaseline = 'middle';
      for (var a = -30; a <= 30; a += 10) { if (!a) continue; var y = off - a * Math.PI / 180 * H * 1.2; c.beginPath(); c.moveTo(-22, y); c.lineTo(22, y); c.stroke(); c.fillText(a, 26, y); }
      c.restore();
      c.strokeStyle = '#ffd04a'; c.lineWidth = 3; c.beginPath(); c.moveTo(W / 2 - 40, H / 2); c.lineTo(W / 2 - 12, H / 2); c.lineTo(W / 2, H / 2 + 8); c.lineTo(W / 2 + 12, H / 2); c.lineTo(W / 2 + 40, H / 2); c.stroke();
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, H - 34, W, 34); c.fillRect(0, 0, W, 30);
      c.fillStyle = '#fff'; c.font = 'bold 20px monospace'; c.textBaseline = 'middle';
      c.textAlign = 'left'; c.fillText(Math.round(SF.kmh(p.speed)) + ' км/ч', 8, H - 17);
      c.textAlign = 'right'; c.fillText(Math.round(p.pos.y) + ' м', W - 8, H - 17);
      var hd = ((Math.round(-p.heading() * 180 / Math.PI) % 360) + 360) % 360;
      c.textAlign = 'center'; c.fillText(('00' + hd).slice(-3) + '°', W / 2, 15);
    },
    drawRadar: function (s, game) {
      var c = this.frame(s, 'РЛС'), W = s.cv.width, H = s.cv.height, p = game.player;
      var range = Math.min(60000, Math.max(20000, p.radar || 20000)), cx = W / 2, cy = H - 12, R = H - 40;
      c.strokeStyle = 'rgba(88,224,138,0.5)'; c.lineWidth = 1;
      for (var k = 1; k <= 3; k++) { c.beginPath(); c.arc(cx, cy, R * k / 3, Math.PI * 1.17, Math.PI * 1.83); c.stroke(); }
      var h = p.heading();
      game.entities.forEach(function (e) {
        if (!e.alive || e === p || e.kind !== 'air' || e.hidden) return;
        var dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d > range) return;
        var a = Math.atan2(dx, dz) - h;
        var x = cx - Math.sin(a) * d / range * R, y = cy - Math.cos(a) * d / range * R;
        if (y > cy) return;
        c.fillStyle = e.side === 'blue' ? '#5ab4ff' : e.side === 'red' ? '#ff5050' : '#e0e0e0';
        c.fillRect(x - 4, y - 4, 8, 8);
        if (e === game.lockTarget) { c.strokeStyle = '#ffd04a'; c.strokeRect(x - 8, y - 8, 16, 16); }
      });
      c.fillStyle = '#58e08a'; c.font = '14px monospace'; c.textAlign = 'left'; c.fillText(Math.round(range / 1000) + ' км', 6, 6);
    },
    drawStores: function (s, p) {
      var c = this.frame(s, 'ВООРУЖЕНИЕ'), W = s.cv.width, y = 34;
      c.font = '16px monospace'; c.textAlign = 'left';
      c.fillStyle = '#cfe'; c.fillText('ПУШКА ' + (p.gunAmmo || 0), 8, y); y += 22;
      p.slots.forEach(function (id, i) {
        var d = SF.WEAPONS[id]; if (!d) return;
        c.fillStyle = i === p.sel ? '#ffd04a' : '#9fc';
        c.fillText((i === p.sel ? '▶' : ' ') + d.name.slice(0, 14) + ' ' + p.ammo[id], 8, y); y += 20;
      });
      if (p.spec.bay) { c.fillStyle = p.bayOpen ? '#ffd04a' : '#6a8'; c.fillText('ОТСЕК: ' + (p.bayOpen ? 'ОТКРЫТ' : 'ЗАКРЫТ'), 8, y + 4); }
    },
    drawEngine: function (s, p) {
      var c = this.frame(s, 'ДВИГ.'), W = s.cv.width, H = s.cv.height;
      var v = p.throttle;
      c.strokeStyle = '#333'; c.lineWidth = 10; c.beginPath(); c.arc(W / 2, H * 0.62, H * 0.3, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
      c.strokeStyle = p.ab ? '#ffb030' : '#58e08a'; c.beginPath(); c.arc(W / 2, H * 0.62, H * 0.3, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * v)); c.stroke();
      c.fillStyle = '#fff'; c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Math.round(v * 100) + '%', W / 2, H * 0.62);
    },
    drawFuel: function (s, p) {
      var c = this.frame(s, 'ТОПЛИВО'), W = s.cv.width, H = s.cv.height, f = p.fuel / p.fuelMax;
      c.fillStyle = '#223'; c.fillRect(W * 0.35, 36, W * 0.3, H - 50);
      c.fillStyle = f < 0.2 ? '#ff5050' : '#58e08a'; c.fillRect(W * 0.35, 36 + (H - 50) * (1 - f), W * 0.3, (H - 50) * f);
      c.fillStyle = '#fff'; c.font = 'bold 18px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(Math.round(f * 100) + '%', W / 2, H / 2 + 10);
    }
  };
})();
