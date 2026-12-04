// SKYFRONT — HUD: приборы, радар, маркеры, прицелы, предупреждения, карта, радио.
var SF = window.SF || (window.SF = {});

(function () {
  var DEG = Math.PI / 180;
  var tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), hv1 = new THREE.Vector3(), hv2 = new THREE.Vector3();
  var COL = { hud: '#f2fff6', dim: 'rgba(235,250,240,0.68)', red: '#ff5050', blue: '#5ab4ff', yel: '#ffd04a', white: '#ffffff', neutral: '#e0e0e0' };

  function el(id) { return document.getElementById(id); }

  var H = SF.HUD = {
    init: function () {
      this.cv = el('hud'); this.ctx = this.cv.getContext('2d');
      this.mapCv = el('mapcv'); this.mapCtx = this.mapCv.getContext('2d');
      this.radioEl = el('radio'); this.hintEl = el('hint'); this.feedEl = el('feed'); this.objEl = el('objectives');
      this.bannerEl = el('banner'); this.flashEl = el('flash'); this.dmgEl = el('dmgflash'); this.calloutEl = el('callout'); this.toastEl = el('objtoast');
      this.resize();
    },
    resize: function () {
      if (!this.cv) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      this.dpr = dpr;
      this.cv.width = innerWidth * dpr; this.cv.height = innerHeight * dpr;
      this.cv.style.width = innerWidth + 'px'; this.cv.style.height = innerHeight + 'px';
      this.W = innerWidth; this.H = innerHeight;
    },
    begin: function (g) {
      el('hudwrap').style.display = 'block';
      this.radioEl.innerHTML = ''; this.feedEl.innerHTML = ''; this.hintEl.textContent = ''; this.bannerEl.style.display = 'none';
      this.mapImg = null; this.buildMap(g);
      this.hintT = 0; this.flashT = 0; this.calloutT = 0;
      this.resize();
      document.body.classList.toggle('touchmode', SF.UI.touchEnabled());
    },
    end: function () { el('hudwrap').style.display = 'none'; el('mapwrap').style.display = 'none'; },

    // ---------- сообщения ----------
    radio: function (who, text, sender) {
      var d = document.createElement('div');
      d.className = 'rmsg s-' + sender;
      d.innerHTML = '<b>' + who + ':</b> ' + text;
      this.radioEl.appendChild(d);
      while (this.radioEl.children.length > (document.body.classList.contains('touchmode') ? 1 : 4)) this.radioEl.removeChild(this.radioEl.firstChild);
      setTimeout(function () { d.classList.add('fade'); }, 9000);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 10500);
    },
    hint: function (t) { this.hintEl.textContent = t; this.hintEl.style.opacity = 1; this.hintT = 3.5; },
    feed: function (t) {
      var d = document.createElement('div'); d.className = 'feedrow'; d.textContent = t; this.feedEl.appendChild(d);
      while (this.feedEl.children.length > 5) this.feedEl.removeChild(this.feedEl.firstChild);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 6000);
    },
    flash: function (t, col) { this.flashEl.textContent = t; this.flashEl.style.color = col || COL.red; this.flashEl.style.opacity = 1; this.flashT = 2.2; },
    callout: function (t) { this.calloutEl.textContent = t; this.calloutEl.style.opacity = 1; this.calloutT = 1.2; },
    objective: function (t) {
      var d = document.createElement('div'); d.className = 'otoast'; d.textContent = t; this.toastEl.appendChild(d);
      setTimeout(function () { d.classList.add('fade'); }, 3500); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 4500);
    },
    banner: function (t, sub) { this.bannerEl.innerHTML = '<div>' + t + '</div><small>' + (sub || '') + '</small>'; this.bannerEl.style.display = 'block'; var b = this.bannerEl; setTimeout(function () { b.style.display = 'none'; }, 6000); },
    damageFlash: function (a) { this.dmgEl.style.opacity = Math.min(0.7, 0.15 + a / 60); var d = this.dmgEl; clearTimeout(this._dt); this._dt = setTimeout(function () { d.style.opacity = 0; }, 160); },

    // ---------- карта местности ----------
    buildMap: function (g) {
      var N = 220, c = document.createElement('canvas'); c.width = c.height = N;
      var x = c.getContext('2d'), img = x.createImageData(N, N), w = g.world, size = w.map.size;
      var pal = SF.PAL[w.map.pal] || {};
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
        var wx = (i / N - 0.5) * size, wz = (j / N - 0.5) * size;
        var h = w.height(wx, wz), r, gg, b;
        if (h < 0) { var d = Math.max(0, Math.min(1, -h / 300)); r = 40 - d * 20; gg = 120 - d * 50; b = 170 - d * 40; }
        else if (h < 30) { r = 200; gg = 190; b = 140; }
        else if (h < 500) { var t = h / 500; r = 80 + t * 40; gg = 140 - t * 20; b = 70; if (w.map.pal === 'desert') { r = 200 - t * 30; gg = 170 - t * 30; b = 110; } if (w.map.pal === 'arctic') { r = 110 + t * 60; gg = 130 + t * 60; b = 120 + t * 70; } }
        else { var t2 = Math.min(1, (h - 500) / 1500); r = 130 + t2 * 110; gg = 120 + t2 * 120; b = 100 + t2 * 140; }
        var k = (j * N + i) * 4; img.data[k] = r; img.data[k + 1] = gg; img.data[k + 2] = b; img.data[k + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      this.mapImg = c;
    },

    // ================= ОТРИСОВКА =================
    draw: function (g, dt) {
      var ctx = this.ctx, W = this.W, Hh = this.H, p = g.player;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, W, Hh);
      // таймеры сообщений
      if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hintEl.style.opacity = 0; }
      if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flashEl.style.opacity = 0; }
      if (this.calloutT > 0) { this.calloutT -= dt; if (this.calloutT <= 0) this.calloutEl.style.opacity = 0; }
      var hudOn = SF.Save.data.settings.hud !== 0;
      ctx.lineWidth = 1.6; ctx.font = '600 13px Rubik, Arial, sans-serif'; ctx.textBaseline = 'middle';
      // мягкая тень: светлый HUD читается и на облаках, и на земле
      ctx.shadowColor = 'rgba(0,20,30,0.6)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
      this.touch = document.body.classList.contains('touchmode');
      if (hudOn) {
        this.markers(g, ctx);
        if (p.alive) {
          if (g.camMode === 'sensor') this.sensorHud(g, ctx);
          else if (g.camMode === 'pilot') this.pilotHud(g, ctx);
          else this.flightHud(g, ctx);
        }
        if (g.camMode !== 'cockpit' || !p.alive) this.radar(g, ctx);
        this.panel(g, ctx);
        this.warnings(g, ctx);
      }
      if (g.pipOn) this.pipFrame(g, ctx);
      this.objectivesPanel(g);
      el('mapwrap').style.display = g.showMap ? 'flex' : 'none';
      if (g.showMap) this.drawMap(g);
      el('infowrap').style.display = g.showInfo ? 'block' : 'none';
      if (g.showInfo) this.drawInfo(g);
      el('cmdmenu').style.display = g.cmdMenu ? 'block' : 'none';
      el('endprompt').style.display = (g.missionDoneFlag || (g.mission.free)) && !g.over ? 'block' : 'none';
      if (g.timeScale > 1) { ctx.fillStyle = COL.yel; ctx.textAlign = 'center'; ctx.fillText('УСКОРЕНИЕ ×' + g.timeScale, W / 2, 70); }
    },

    // рамка окна камеры бомбы с подписью и итогом
    pipFrame: function (g, ctx) {
      var r = g.pipRect(), b = g.lastBomb, e = g.lastBombEnd;
      ctx.save(); ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(240,255,245,0.9)'; ctx.lineWidth = 2; ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = 'rgba(10,20,28,0.65)'; ctx.fillRect(r.x, r.y, r.w, 20);
      ctx.fillStyle = '#f2fff6'; ctx.textAlign = 'left'; ctx.font = '700 12px Rubik, Arial, sans-serif';
      var name = b ? (b.def.name || 'Бомба') : '';
      ctx.fillText((b && b.ally ? 'БОМБА СОЮЗНИКА' : 'КАМЕРА БОМБЫ') + (name ? ' · ' + name : ''), r.x + 8, r.y + 10);
      if (b) {
        var gy = g.world.ground(b.pos.x, b.pos.z), h = Math.max(0, b.pos.y - gy);
        ctx.textAlign = 'right'; ctx.fillText(Math.round(h) + ' м', r.x + r.w - 8, r.y + 10);
      } else if (e) {
        ctx.font = '800 22px Rubik, Arial, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = e.hit ? '#ffd23a' : '#ff6b5e';
        ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
        ctx.fillText(e.hit ? 'ПОПАДАНИЕ' : 'ПРОМАХ', r.x + r.w / 2, r.y + r.h - 22);
      }
      ctx.restore();
    },

    project: function (g, pos) {
      tv.copy(pos).project(g.camera);
      if (tv.z > 1 || tv.z < -1) return null;
      return { x: (tv.x + 1) / 2 * this.W, y: (1 - tv.y) / 2 * this.H };
    },
    // за краем экрана: стрелка
    edge: function (g, pos) {
      tv2.copy(pos).applyMatrix4(g.camera.matrixWorldInverse);
      var a = Math.atan2(-tv2.y, tv2.x);
      if (tv2.z > 0) a = Math.atan2(tv2.y, -tv2.x) + Math.PI;
      var cx = this.W / 2, cy = this.H / 2, r = Math.min(cx, cy) - 40;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, a: a };
    },

    // районы задач (реализм): центр живых целей группы, без точных меток каждой машины
    objAreas: function (g) {
      if (this._oaT === g.time) return this._oa;
      var out = [];
      g.objectives.forEach(function (o) {
        if (o.state !== 'active' || !(o.type === 'destroy' || o.type === 'zones' || o.type === 'protect' || o.type === 'waves')) return;
        (o.group ? [o.group] : o.groups || []).forEach(function (gr) {
          var al = g.groupAlive(gr).filter(function (e) { return e.kind !== 'air'; }); if (!al.length) return;
          var x = 0, z = 0; al.forEach(function (e) { x += e.pos.x; z += e.pos.z; }); x /= al.length; z /= al.length;
          var t = o.text.replace(/\s*\(.*$/, ''); if (t.length > 26) t = t.slice(0, 25) + '…';
          out.push({ x: x, z: z, col: o.type === 'protect' ? COL.blue : COL.yel, text: o.type === 'protect' ? 'СВОИ' : t, primary: o.primary && o.type !== 'protect' });
        });
      });
      this._oaT = g.time; this._oa = out; return out;
    },
    markers: function (g, ctx) {
      var p = g.player, self = this;
      var lock = g.lockTarget, ir = g.irCand;
      var maxD = 30000 * (g.world.weather.vis || 1), real = SF.real();
      self._lbl = [];
      if (real) self.objAreas(g).forEach(function (A) {
        var d = Math.hypot(A.x - p.pos.x, A.z - p.pos.z); if (d < 2200) return;
        var P3 = new THREE.Vector3(A.x, g.world.ground(A.x, A.z) + 20, A.z), s = self.project(g, P3.clone());
        ctx.strokeStyle = A.col; ctx.fillStyle = A.col; ctx.textAlign = 'center';
        if (!s) { if (!A.primary) return; var ed = self.edge(g, P3); ctx.save(); ctx.translate(ed.x, ed.y); ctx.rotate(ed.a); ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-5, -6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.stroke(); ctx.restore(); return; }
        var r = Math.max(14, Math.min(60, 900000 / d / 40));
        ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        var tx = A.text + ' · ' + (d / 1000).toFixed(1) + ' км', tw = ctx.measureText(tx).width, ty = s.y - r - 8;
        for (var k = 0; k < 4 && !freeLbl(s.x, ty, tw); k++) ty -= 15;
        ctx.fillText(tx, s.x, ty);
      });
      function freeLbl(x, y, w) { for (var k = 0; k < self._lbl.length; k++) { var r = self._lbl[k]; if (Math.abs(r[0] - x) < (r[2] + w) / 2 && Math.abs(r[1] - y) < 13) return false; } self._lbl.push([x, y, w]); return true; }
      g.entities.forEach(function (e) {
        if (!e.alive || e === p || e.hidden) return;
        if (e.def && e.def.marker) {
          var sm = self.project(g, e.pos); if (!sm) return;
          ctx.strokeStyle = '#4dff6a'; ctx.beginPath(); ctx.arc(sm.x, sm.y, 14, 0, 7); ctx.stroke();
          ctx.fillStyle = '#4dff6a'; ctx.textAlign = 'center'; ctx.fillText('ЗОНА СБРОСА', sm.x, sm.y - 22); return;
        }
        var d = e.pos.distanceTo(p.pos);
        var isLock = e === lock;
        var important = e.objective || isLock || (e.kind === 'air' && d < 40000) || d < 9000 || (e.group && g.objectives.some(function (o) { return o.state === 'active' && (o.group === e.group || (o.groups && o.groups.indexOf(e.group) >= 0)); }) && d < 60000);
        if (!important || d > (isLock ? 1e9 : Math.max(maxD, e.kind === 'air' ? 25000 : 60000))) return;
        if (e.kind === 'air' && e.rcs < 0.5 && e.side === 'red' && d > p.radar * Math.sqrt(e.rcs) * 1.6 && d > 3000) return;
        if (real && !isLock) {
          if (!g.known(e)) return;
          if (e.side === 'blue' && d > (e.kind === 'air' ? (g.mission.escortGroup && e.group === g.mission.escortGroup ? 30000 : 9000) : 4000)) return;
        }
        var col = e.side === 'blue' ? COL.blue : e.side === 'neutral' ? COL.neutral : COL.red;
        var s = self.project(g, e.pos);
        if (!s) {
          if (isLock || (e.objective && !real)) { var ed = self.edge(g, e.pos); ctx.save(); ctx.translate(ed.x, ed.y); ctx.rotate(ed.a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.fill(); ctx.restore(); }
          return;
        }
        var sz = Math.max(6, Math.min(30, 2000 / Math.max(1, d) * e.radius));
        ctx.strokeStyle = col; ctx.fillStyle = col;
        if (e.kind === 'air') { ctx.beginPath(); ctx.moveTo(s.x, s.y - sz); ctx.lineTo(s.x + sz, s.y); ctx.lineTo(s.x, s.y + sz); ctx.lineTo(s.x - sz, s.y); ctx.closePath(); ctx.stroke(); }
        else if (e.kind === 'ship') { ctx.strokeRect(s.x - sz, s.y - sz * 0.5, sz * 2, sz); }
        else { ctx.beginPath(); ctx.moveTo(s.x, s.y - sz); ctx.lineTo(s.x + sz, s.y + sz * 0.7); ctx.lineTo(s.x - sz, s.y + sz * 0.7); ctx.closePath(); ctx.stroke(); }
        if (e.objective || (e.group && g.objectives.some(function (o) { return o.state === 'active' && o.type === 'destroy' && o.group === e.group; }))) { ctx.beginPath(); ctx.arc(s.x, s.y, sz + 6, 0, 7); ctx.stroke(); }
        ctx.textAlign = 'center';
        var lbl = e.civilian ? 'ГРАЖДАНСКИЙ' : (e.side === 'blue' ? 'СВОЙ · ' : '') + (e.label || '');
        var quiet = g.camMode === 'sensor' && e.side === 'blue' && !isLock;
        if (real && e.side === 'blue' && !isLock) lbl = e.kind === 'air' ? lbl : 'СВОЙ';
        var showL = real ? (d < 2500 || isLock) : (d < 12000 || isLock);
        if (showL && !quiet && freeLbl(s.x, s.y - sz - 10, ctx.measureText(lbl).width)) ctx.fillText(lbl, s.x, s.y - sz - 10);
        if (!quiet && (!real || isLock) && freeLbl(s.x, s.y + sz + 11, 44)) { ctx.fillStyle = COL.dim; ctx.fillText((d / 1000).toFixed(1) + ' км', s.x, s.y + sz + 11); }
        if (isLock) {
          ctx.strokeStyle = COL.yel; ctx.lineWidth = 2.5;
          var L = sz + 12; ctx.strokeRect(s.x - L, s.y - L, L * 2, L * 2);
          ctx.lineWidth = 1.5; ctx.fillStyle = COL.yel; ctx.fillText('ЗАХВАТ', s.x, s.y + L + 24);
          // упреждение для пушки
          if (e.kind === 'air' && d < 2500) {
            var tt = d / 1000;
            var lp = self.project(g, tv2.copy(e.pos).addScaledVector(e.vel, tt).addScaledVector(p.vel, -tt * 0.1));
            if (lp) { ctx.strokeStyle = COL.hud; ctx.beginPath(); ctx.arc(lp.x, lp.y, 9, 0, 7); ctx.moveTo(lp.x - 3, lp.y); ctx.lineTo(lp.x + 3, lp.y); ctx.stroke(); }
          }
        }
        if (e === ir && !isLock) { ctx.strokeStyle = COL.yel; ctx.beginPath(); ctx.arc(s.x, s.y, sz + 14, 0, 7); ctx.stroke(); }
        // полоска прочности при близком расстоянии
        if (d < 4000 && e.side !== 'blue') { var hpw = 30; ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(s.x - hpw / 2, s.y + sz + 18, hpw, 3); ctx.fillStyle = col; ctx.fillRect(s.x - hpw / 2, s.y + sz + 18, hpw * e.hp / e.maxHp, 3); }
      });
      // ракеты, летящие в игрока
      g.missiles.forEach(function (m) {
        if (!m.alive || m.target !== p) return;
        var s = self.project(g, m.pos); if (!s) return;
        ctx.strokeStyle = COL.red; ctx.beginPath(); ctx.arc(s.x, s.y, 8, 0, 7); ctx.moveTo(s.x - 12, s.y - 12); ctx.lineTo(s.x + 12, s.y + 12); ctx.moveTo(s.x + 12, s.y - 12); ctx.lineTo(s.x - 12, s.y + 12); ctx.stroke();
      });
      // контрольные точки
      if (g.checkpoints) g.checkpoints.forEach(function (c, i) {
        if (i < g.cpIdx) return;
        var s = self.project(g, tv2.set(c.x, c.y, c.z));
        var cur = i === g.cpIdx;
        if (!s) { if (cur) { var ed = self.edge(g, tv2.set(c.x, c.y, c.z)); ctx.fillStyle = COL.yel; ctx.beginPath(); ctx.arc(ed.x, ed.y, 6, 0, 7); ctx.fill(); } return; }
        ctx.strokeStyle = cur ? COL.yel : COL.dim; ctx.lineWidth = cur ? 3 : 1.5;
        var r = Math.max(10, Math.min(120, 350 * g.camera.projectionMatrix.elements[5] * self.H / 2 / Math.max(1, p.pos.distanceTo(tv2))));
        ctx.beginPath(); ctx.moveTo(s.x, s.y - r); ctx.lineTo(s.x + r, s.y); ctx.lineTo(s.x, s.y + r); ctx.lineTo(s.x - r, s.y); ctx.closePath(); ctx.stroke();
        ctx.lineWidth = 1.5; ctx.fillStyle = ctx.strokeStyle; ctx.textAlign = 'center'; ctx.fillText((i + 1) + '', s.x, s.y);
      });
      // точка дозаправки
      if (g.refuel && g.refuel.dist < 3000) {
        var rs = self.project(g, g.refuel.point);
        if (rs) {
          ctx.strokeStyle = g.refuel.active ? '#4dff6a' : COL.yel; ctx.beginPath(); ctx.arc(rs.x, rs.y, 12, 0, 7); ctx.stroke();
          ctx.fillStyle = ctx.strokeStyle; ctx.textAlign = 'center';
          ctx.fillText(g.refuel.active ? 'ЗАПРАВКА ' + Math.round(p.fuel / p.fuelMax * 100) + '%' : 'КОНУС ' + Math.round(g.refuel.dist) + ' м  ΔV ' + Math.round(g.refuel.dv * 7.2) + ' км/ч', rs.x, rs.y - 22);
        }
      }
    },

    // камера на пилота: только короткая строка данных и предупреждения
    pilotHud: function (g, ctx) {
      var p = g.player, cx = this.W / 2, y = this.touch ? 70 : 30;
      ctx.textAlign = 'center'; ctx.fillStyle = COL.hud; ctx.font = '700 15px Rubik, Arial';
      ctx.fillText(Math.round(SF.kmh(p.speed)) + ' км/ч   ' + Math.round(p.pos.y) + ' м   G ' + p.g.toFixed(1), cx, y);
      ctx.font = '700 15px Rubik, Arial, sans-serif';
      if (!p.grounded && p.speed < (p.stallEff || p.stallU) * 1.05) { ctx.fillStyle = COL.red; ctx.fillText('СВАЛИВАНИЕ', cx, y + 22); }
      else if (!p.grounded && p.altitude() < 150 && p.vel.y < -15 && !p.gearDown) { ctx.fillStyle = COL.red; ctx.fillText('ЗЕМЛЯ! ВЫВОД!', cx, y + 22); }
    },

    // ИЛС в кабине: символика только на стекле коллиматора (на F-35/J-20 — нашлемный дисплей на весь обзор)
    cockpitHud: function (g, ctx) {
      var ck = SF.Cockpit; if (!ck || !ck.group) return;
      if (ck.heavy) { this.pilotHud(g, ctx); return; }
      var W = this.W, Hh = this.H, hmd = ck.fam === 'pano' || !ck.hudGlass;
      var R = hmd ? { x: W * 0.28, y: Hh * 0.1, w: W * 0.44, h: Hh * 0.47 } : ck.hudRect(g.camera, W, Hh);
      if (!R || R.w < 40) return;
      this.hudSymbols(g, ctx, R, { col: ck.ru ? '#8dffa8' : '#4dff88', ru: ck.ru, clip: true, glow: true });
    },
    // вертикальная шкала (скорость слева, высота справа)
    tape: function (ctx, x, cy, h, val, range, minor, major, left, fmt, box) {
      var ppu = h / range, start = Math.floor((val - range / 2) / minor) * minor, dir = left ? 1 : -1;
      ctx.textAlign = left ? 'right' : 'left'; ctx.textBaseline = 'middle';
      for (var v = start; v <= val + range / 2; v += minor) {
        var y = cy - (v - val) * ppu; if (Math.abs(y - cy) > h / 2) continue;
        var mj = Math.abs(v % major) < 1e-6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dir * (mj ? 10 : 5), y); ctx.stroke();
        if (mj && Math.abs(y - cy) > box * 0.9) ctx.fillText(fmt(v), x - dir * 5, y);
      }
      // окно текущего значения
      var bw = box * 3.6, bx = left ? x - bw - 4 : x + 4;
      ctx.save(); ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(bx, cy - box * 0.62, bw, box * 1.24); ctx.restore();
      ctx.beginPath(); ctx.rect(bx, cy - box * 0.62, bw, box * 1.24); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x - dir * 4, cy - 4); ctx.lineTo(x - dir * 4, cy + 4); ctx.closePath(); ctx.fill();
      ctx.textAlign = 'center'; ctx.font = ctx.font.replace(/^\d+ /, '700 '); ctx.fillText(fmt(val, true), bx + bw / 2, cy + 1);
      ctx.font = ctx.font.replace(/^700 /, '600 ');
    },
    hudSymbols: function (g, ctx, R, o) {
      var p = g.player, ru = o.ru, col = o.col, cam = g.camera, ck = SF.Cockpit;
      var pxDeg = (this.H / 2) / Math.tan(cam.fov * DEG / 2) * DEG;
      ctx.save();
      if (o.clip) { ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip(); }
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = o.clip ? 1.3 : 1.5;
      if (o.glow) { ctx.shadowColor = col; ctx.shadowBlur = 4; ctx.shadowOffsetY = 0; }
      var fs = Math.round(Math.max(10, Math.min(15, R.h * 0.055)));
      ctx.font = '600 ' + fs + 'px "Courier New", Consolas, monospace';
      ctx.textBaseline = 'middle';
      var vd = hv1.copy(p.speed > 5 ? p.vel : p.fwd).normalize();
      var bs = this.project(g, hv2.copy(p.pos).addScaledVector(p.fwd, 3000));
      bs = bs && { x: bs.x, y: bs.y };
      var fpm = this.project(g, hv2.copy(p.pos).addScaledVector(vd, 3000));
      fpm = fpm && { x: fpm.x, y: fpm.y };
      // крест линии визирования (пушечный)
      if (bs) {
        ctx.beginPath();
        if (ru) { ctx.moveTo(bs.x - 9, bs.y); ctx.lineTo(bs.x + 9, bs.y); ctx.moveTo(bs.x, bs.y - 9); ctx.lineTo(bs.x, bs.y + 9); }
        else { ctx.moveTo(bs.x - 16, bs.y); ctx.lineTo(bs.x - 8, bs.y); ctx.lineTo(bs.x - 4, bs.y + 5); ctx.lineTo(bs.x, bs.y); ctx.lineTo(bs.x + 4, bs.y + 5); ctx.lineTo(bs.x + 8, bs.y); ctx.lineTo(bs.x + 16, bs.y); }
        ctx.stroke();
      }
      // лестница тангажа относительно вектора скорости, повёрнута на угол крена
      var anc = fpm || bs;
      if (anc) {
        var fpa = Math.asin(Math.max(-1, Math.min(1, vd.y))) / DEG;
        var bank = Math.atan2(p.up.x * Math.cos(p.heading()) - p.up.z * Math.sin(p.heading()), p.up.y);
        var lim = o.chase ? R.h * 0.42 : R.h * 0.9;
        ctx.save(); ctx.translate(anc.x, anc.y); ctx.rotate(bank);
        ctx.textAlign = 'left';
        for (var a = -90; a <= 90; a += 5) {
          var y = (fpa - a) * pxDeg; if (Math.abs(y) > lim) continue;
          var gap = R.w * 0.07, w = a === 0 ? R.w * 0.42 : R.w * 0.13;
          if (a === 0) { ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(-gap - w, y); ctx.lineTo(-gap, y); ctx.moveTo(gap, y); ctx.lineTo(gap + w, y); ctx.stroke(); continue; }
          ctx.setLineDash(a < 0 ? [5, 4] : []);
          var tk = a > 0 ? 6 : -6;
          ctx.beginPath(); ctx.moveTo(-gap, y + tk); ctx.lineTo(-gap, y); ctx.lineTo(-gap - w, y); ctx.moveTo(gap, y + tk); ctx.lineTo(gap, y); ctx.lineTo(gap + w, y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillText(Math.abs(a), gap + w + 4, y); ctx.textAlign = 'right'; ctx.fillText(Math.abs(a), -gap - w - 4, y); ctx.textAlign = 'left';
        }
        ctx.setLineDash([]); ctx.restore();
      }
      // символ вектора скорости
      if (fpm) {
        ctx.beginPath(); ctx.arc(fpm.x, fpm.y, 6, 0, 7);
        ctx.moveTo(fpm.x - 17, fpm.y); ctx.lineTo(fpm.x - 6, fpm.y); ctx.moveTo(fpm.x + 6, fpm.y); ctx.lineTo(fpm.x + 17, fpm.y); ctx.moveTo(fpm.x, fpm.y - 6); ctx.lineTo(fpm.x, fpm.y - 12); ctx.stroke();
      }
      // шкалы: скорость и высота (в западных кабинах — узлы и футы, в российских — км/ч и метры)
      var kmh = SF.kmh(p.speed), th = R.h * (o.chase ? 0.5 : 0.46), tcy = R.y + R.h * (o.chase ? 0.46 : 0.4), bx = fs * 1.15;
      var spd = ru ? kmh : kmh / 1.852, alt = ru ? p.pos.y : p.pos.y * 3.281;
      this.tape(ctx, R.x + R.w * 0.16, tcy, th, spd, ru ? 300 : 160, 10, 50, true, function (v, cur) { return Math.round(v); }, bx);
      this.tape(ctx, R.x + R.w * 0.84, tcy, th, alt, ru ? 1000 : 3000, ru ? 50 : 100, ru ? 200 : 500, false, function (v, cur) { var n = Math.round(v); return ru ? n : (cur ? n.toLocaleString('en-US') : (n / 1000).toFixed(1)); }, bx);
      ctx.textAlign = 'center';
      ctx.fillText(ru ? 'КМ/Ч' : 'KTS', R.x + R.w * 0.16 - bx * 1.9, tcy - th / 2 - fs);
      ctx.fillText(ru ? 'М' : 'FT', R.x + R.w * 0.84 + bx * 1.9, tcy - th / 2 - fs);
      // курс: у западных ИЛС внизу, у ИЛС-31 вверху
      var hd = ((p.heading() / DEG) % 360 + 360) % 360, hy = ru || o.chase ? R.y + fs * 1.1 : R.y + R.h - fs * 1.4, hw = R.w * 0.42, hpd = hw / 40;
      ctx.beginPath();
      for (var k = Math.ceil((hd - 20) / 5) * 5; k <= hd + 20; k += 5) {
        var hx = R.x + R.w / 2 + (k - hd) * hpd, big = k % 10 === 0;
        ctx.moveTo(hx, hy); ctx.lineTo(hx, hy + (ru || o.chase ? (big ? 8 : 4) : -(big ? 8 : 4)));
        if (big && Math.abs(hx - R.x - R.w / 2) > fs * 1.6) { var lb = ((k % 360) + 360) % 360 / 10; ctx.fillText(lb < 10 ? '0' + lb : lb, hx, hy + (ru || o.chase ? 17 : -15)); }
      }
      ctx.stroke();
      ctx.font = '700 ' + fs + 'px "Courier New", Consolas, monospace';
      ctx.fillText(('00' + Math.round(hd) % 360).slice(-3), R.x + R.w / 2, hy + (ru || o.chase ? 17 : -15));
      ctx.beginPath(); ctx.moveTo(R.x + R.w / 2, hy); ctx.lineTo(R.x + R.w / 2 - 4, hy + (ru || o.chase ? -5 : 5)); ctx.lineTo(R.x + R.w / 2 + 4, hy + (ru || o.chase ? -5 : 5)); ctx.closePath(); ctx.fill();
      ctx.font = '600 ' + fs + 'px "Courier New", Consolas, monospace';
      // блоки данных
      ctx.textAlign = 'left';
      var lx = R.x + R.w * 0.04, rx = R.x + R.w * 0.96, by = tcy + th / 2 + fs * 1.2;
      this.gMaxHud = Math.max(this.gMaxHud || 1, p.g);
      ctx.fillText((ru ? 'М ' : 'M ') + (p.speed / 170).toFixed(2), lx, by);
      ctx.fillText((ru ? 'n ' : 'G ') + p.g.toFixed(1), lx, by + fs * 1.25);
      ctx.fillText((ru ? 'nmax ' : '') + this.gMaxHud.toFixed(1), lx, by + fs * 2.5);
      var ralt = p.altitude();
      if (ralt < 1500) { ctx.textAlign = 'right'; ctx.fillText('R ' + Math.round(ru ? ralt : ralt * 3.281), rx, tcy + th / 2 + fs * 1.4); }
      ctx.textAlign = 'right';
      var w = p.weapon && p.weapon(), wy = by + fs * 1.25;
      if (w && w.def) ctx.fillText((w.def.name || '').toUpperCase().slice(0, 12) + ' ' + (p.ammo[p.slots[p.sel]] != null ? p.ammo[p.slots[p.sel]] : ''), rx, wy);
      else ctx.fillText((ru ? 'ПУШКА ' : 'GUN ') + (p.gunAmmo || 0), rx, wy);
      var lt = g.lockTarget;
      if (lt && lt.alive) { var d = lt.pos.distanceTo(p.pos); ctx.fillText((ru ? 'Д ' + (d / 1000).toFixed(1) : 'RNG ' + (d / 1852).toFixed(1)), rx, wy + fs * 1.25); }
      ctx.textAlign = 'left';
      if (!o.chase) ctx.fillText(ru ? 'ГОТОВ' : 'ARM', lx, R.y + fs * (ru ? 2.8 : 1.4));
      ctx.restore();
    },
    // внешние камеры: не закрываем обзор — маленький прицел у носа, вектор скорости и компактная строка данных сверху
    chaseHud: function (g, ctx) {
      var p = g.player, W = this.W, tch = this.touch;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 2; ctx.shadowOffsetY = 1;
      var vd = hv1.copy(p.speed > 5 ? p.vel : p.fwd).normalize();
      var bs = this.project(g, hv2.copy(p.pos).addScaledVector(p.fwd, 2500)); bs = bs && { x: bs.x, y: bs.y };
      var fpm = this.project(g, hv2.copy(p.pos).addScaledVector(vd, 2500)); fpm = fpm && { x: fpm.x, y: fpm.y };
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(240,255,245,0.8)';
      if (bs) { ctx.beginPath(); ctx.moveTo(bs.x - 7, bs.y); ctx.lineTo(bs.x - 2, bs.y); ctx.moveTo(bs.x + 2, bs.y); ctx.lineTo(bs.x + 7, bs.y); ctx.moveTo(bs.x, bs.y - 7); ctx.lineTo(bs.x, bs.y - 2); ctx.moveTo(bs.x, bs.y + 2); ctx.lineTo(bs.x, bs.y + 7); ctx.stroke(); }
      if (fpm) { ctx.strokeStyle = 'rgba(125,255,154,0.75)'; ctx.beginPath(); ctx.arc(fpm.x, fpm.y, 4.5, 0, 7); ctx.moveTo(fpm.x - 11, fpm.y); ctx.lineTo(fpm.x - 4.5, fpm.y); ctx.moveTo(fpm.x + 4.5, fpm.y); ctx.lineTo(fpm.x + 11, fpm.y); ctx.moveTo(fpm.x, fpm.y - 4.5); ctx.lineTo(fpm.x, fpm.y - 9); ctx.stroke(); }
      // строка данных
      var fs = tch ? 11 : 13, y = tch ? 17 : 20;
      ctx.font = '700 ' + fs + 'px "Courier New", Consolas, monospace'; ctx.textBaseline = 'middle';
      var hd = ((p.heading() / DEG) % 360 + 360) % 360;
      var items = [[Math.round(SF.kmh(p.speed)) + '', 'км/ч'], [Math.round(p.pos.y) + '', 'м'], ['M' + (p.speed / 170).toFixed(2), ''], ['n ' + p.g.toFixed(1), ''], [('00' + Math.round(hd) % 360).slice(-3) + '°', '']];
      var ralt = p.altitude(); if (ralt < 1500 && !p.grounded) items.splice(2, 0, ['R ' + Math.round(ralt), 'м']);
      var txt = items.map(function (a) { return a[0] + (a[1] ? ' ' + a[1] : ''); }).join('   ');
      var tw = ctx.measureText(txt).width + 22, x0 = W / 2 - tw / 2;
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      this.plate(ctx, x0, y - fs * 0.95, tw, fs * 1.9);
      ctx.fillStyle = 'rgba(240,255,245,0.92)'; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, y + 1);
      // маленький авиагоризонт под строкой: крен и тангаж
      var bank = Math.atan2(p.up.x * Math.cos(p.heading()) - p.up.z * Math.sin(p.heading()), p.up.y), pit = Math.asin(Math.max(-1, Math.min(1, p.fwd.y)));
      var ax = W / 2, ay = y + fs * 2.4, ar = fs * 0.9;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(bank);
      ctx.strokeStyle = 'rgba(240,255,245,0.7)'; ctx.lineWidth = 1.3;
      var py = Math.max(-ar, Math.min(ar, pit / DEG * 0.35));
      ctx.beginPath(); ctx.moveTo(-ar * 2.6, py); ctx.lineTo(-ar * 0.8, py); ctx.moveTo(ar * 0.8, py); ctx.lineTo(ar * 2.6, py); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,208,74,0.85)'; ctx.beginPath(); ctx.moveTo(ax - 6, ay); ctx.lineTo(ax, ay + 4); ctx.lineTo(ax + 6, ay); ctx.stroke();
      ctx.restore();
    },
    flightHud: function (g, ctx) {
      var p = g.player, W = this.W, Hh = this.H, cx = W / 2, cy = Hh / 2;
      var cockpit = g.camMode === 'cockpit';
      if (cockpit) this.cockpitHud(g, ctx);
      else this.chaseHud(g, ctx);
      ctx.strokeStyle = COL.hud; ctx.fillStyle = COL.hud; ctx.lineWidth = 1.5; ctx.textAlign = 'center';
      var ralt = Math.round(p.altitude());
      // предупреждение срыва/земли
      if (!p.grounded && p.speed < (p.stallEff || p.stallU) * 1.05) { ctx.fillStyle = COL.red; ctx.font = '700 16px Rubik, Arial, sans-serif'; ctx.fillText('СВАЛИВАНИЕ', cx, cy + 90); }
      else if (!p.grounded && p.aoaWarn) { ctx.fillStyle = COL.yel; ctx.font = '700 15px Rubik, Arial, sans-serif'; ctx.fillText(p.tvcOn ? 'УВТ · СВЕРХМАНЁВР' : 'БОЛЬШОЙ УГОЛ АТАКИ', cx, cy + 90); }
      else if (!p.grounded && p.gLimited && p.g > 2) { ctx.fillStyle = COL.yel; ctx.font = '700 14px Rubik, Arial, sans-serif'; ctx.fillText('ОГРАНИЧЕНИЕ ПЕРЕГРУЗКИ', cx, cy + 90); }
      if (!p.grounded && ralt < 150 && p.vel.y < -15 && !p.gearDown) { ctx.fillStyle = COL.red; ctx.font = '700 16px Rubik, Arial, sans-serif'; ctx.fillText('ЗЕМЛЯ! ВЫВОД!', cx, cy + 110); }
      // состояние особенностей машины: стреловидность, суперкруиз, УВТ, сопла СВВП
      var ft = p.feat || {}, fs = [];
      if (ft.vg) fs.push('КРЫЛО ' + Math.round(20 + 48 * p.sweep) + '°');
      if (p.superC) fs.push('СУПЕРКРУИЗ');
      if (ft.tvc) fs.push(p.tvcOn ? 'УВТ ●' : 'УВТ');
      if (ft.viff && p.flaps) fs.push('СОПЛА ↓');
      if (fs.length && !p.grounded) { ctx.fillStyle = COL.hud; ctx.font = '700 12px Rubik, Arial, sans-serif'; ctx.fillText(fs.join('   '), cx, cy + 130); }
      // посадочная подсказка
      if (p.gearDown && !p.grounded) this.landingAid(g, ctx);
      // CCIP
      var w = p.weapon();
      if (w && SF.isBombKind(w.def.kind) && !p.grounded) this.ccip(g, ctx, w);
      else if (!p.grounded && p.fwd.y < -0.02 && p.altitude() < 3500) this.ccipDirect(g, ctx, w && w.def.kind === 'rocket' ? w.def : null);
      // ИК-захват
      if (w && w.def.kind === 'ir') { ctx.strokeStyle = g.irCand ? COL.yel : 'rgba(125,255,154,0.25)'; ctx.setLineDash([3, 6]); ctx.beginPath(); ctx.arc(cx, cy, Math.tan(Math.min(60, w.def.cone) * DEG) / Math.tan(g.camera.fov * DEG / 2) * Hh / 2, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      // кнопки отсека
      ctx.font = '600 13px Rubik, Arial';
    },

    // точка падения снарядов пушки / НАР по земле (CCIP)
    ccipDirect: function (g, ctx, rk) {
      var imp = g.directImpact(g.player, rk); if (!imp || imp.d > (rk ? 4000 : 2600)) return;
      var s = this.project(g, new THREE.Vector3(imp.x, imp.y, imp.z)); if (!s) return;
      var near = g.nearestEnemyGroundTo(imp, 30), col = near ? COL.yel : COL.hud;
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(s.x, s.y, rk ? 16 : 11, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(s.x, s.y, 2, 0, 7); ctx.fill();
      ctx.font = '600 11px Rubik, Arial'; ctx.textAlign = 'left';
      ctx.fillText((rk ? 'НАР ' : 'ПУШКА ') + (imp.d / 1000).toFixed(1) + ' км', s.x + (rk ? 20 : 15), s.y + 4);
      ctx.lineWidth = 1.5;
    },
    ccip: function (g, ctx, w) {
      var p = g.player;
      var imp = g.predictImpact(p.pos, p.vel, 1, true);
      if (!imp) return;
      var s = this.project(g, tv2.set(imp.x, imp.y, imp.z));
      var fp = this.project(g, tv2.copy(p.pos).addScaledVector(p.fwd, 2000));
      ctx.strokeStyle = COL.yel; ctx.fillStyle = COL.yel; ctx.textAlign = 'left';
      if (s) {
        if (fp) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(fp.x, fp.y); ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.setLineDash([]); }
        ctx.beginPath(); ctx.arc(s.x, s.y, 12, 0, 7); ctx.moveTo(s.x - 20, s.y); ctx.lineTo(s.x - 12, s.y); ctx.moveTo(s.x + 12, s.y); ctx.lineTo(s.x + 20, s.y); ctx.stroke();
        ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
        ctx.fillText('T ' + imp.t.toFixed(1) + ' c', s.x + 24, s.y - 10);
        // оценка точности относительно ближайшей цели
        var best = null, bd = 1e9;
        g.entities.forEach(function (e) { if (!e.alive || e.kind === 'air' || e.side !== 'red' || e.hidden) return; var dd = Math.hypot(e.pos.x - imp.x, e.pos.z - imp.z); if (dd < bd) { bd = dd; best = e; } });
        if (best && bd < 600) {
          var q = bd < best.radius + 10 ? ['ТОЧНО', '#4dff6a'] : bd < 60 ? ['БЛИЗКО', COL.yel] : bd < 200 ? ['НЕДОЛЁТ/ПЕРЕЛЁТ ' + Math.round(bd) + ' м', '#ffa040'] : ['МИМО ' + Math.round(bd) + ' м', COL.red];
          ctx.fillStyle = q[1]; ctx.fillText(q[0], s.x + 24, s.y + 8);
        }
      } else if (fp) { ctx.fillText('ТОЧКА ПАДЕНИЯ ВНЕ ЭКРАНА', fp.x + 20, fp.y + 40); }
      var bay = p.mesh.userData.bayDoors.length ? (p.bayT > 0.85 ? 'ОТСЕК ОТКРЫТ' : p.bayOpen ? 'ОТСЕК ОТКРЫВАЕТСЯ' : 'ОТСЕК ЗАКРЫТ (B)') : '';
      if (bay || p.salvo !== 1) {
        ctx.textAlign = 'center'; ctx.font = '600 11px Rubik, Arial, sans-serif'; ctx.fillStyle = p.bayT > 0.85 || !bay ? COL.dim : COL.yel;
        ctx.fillText((bay ? bay + '  ·  ' : '') + 'СЕРИЯ ' + (p.salvo === 99 ? 'ВСЕ' : p.salvo), this.W / 2, this.H - (this.touch ? 118 : 160));
      }
    },

    landingAid: function (g, ctx) {
      var p = g.player, tgt = null, best = 1e9;
      g.world.runways.forEach(function (r) { if (r.side !== 'blue') return; var d = Math.hypot(r.x - p.pos.x, r.z - p.pos.z); if (d < best) { best = d; tgt = { x: r.x, z: r.z, y: r.y, hdg: r.hdg, len: r.len, type: 'rw' }; } });
      if (g.playerCarrier && g.playerCarrier.alive) { var c = g.playerCarrier, d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); if (d < best) { best = d; tgt = { x: c.pos.x, z: c.pos.z, y: c.pos.y + SF.carrierDeck.y, hdg: c.hdg + SF.carrierDeck.landHdg, type: 'cv', c: c }; } }
      if (!tgt || best > 15000) return;
      var tp;
      if (tgt.type === 'cv') tp = tgt.c.toWorld(new THREE.Vector3(SF.carrierDeck.landX, SF.carrierDeck.y, (SF.carrierDeck.wireZ[0] + SF.carrierDeck.wireZ[1]) / 2));
      else tp = new THREE.Vector3(tgt.x - Math.sin(tgt.hdg) * tgt.len * 0.35, tgt.y, tgt.z - Math.cos(tgt.hdg) * tgt.len * 0.35);
      var dx = tp.x - p.pos.x, dz = tp.z - p.pos.z, dist = Math.hypot(dx, dz);
      var glide = Math.atan2(p.pos.y - tp.y, dist) / DEG;
      var s = this.project(g, tp);
      ctx.strokeStyle = '#4dff6a'; ctx.fillStyle = '#4dff6a'; ctx.textAlign = 'left';
      if (s) { ctx.beginPath(); ctx.rect(s.x - 10, s.y - 4, 20, 8); ctx.stroke(); }
      var cx = this.W / 2 + 290, cy = this.H / 2 - 60;
      ctx.fillText((tgt.type === 'cv' ? 'АВИАНОСЕЦ ' : 'ПОЛОСА ') + (dist / 1000).toFixed(1) + ' км', cx, cy);
      var gs = glide > 4.2 ? 'ВЫШЕ ГЛИССАДЫ' : glide < 2.2 ? 'НИЖЕ ГЛИССАДЫ' : 'НА ГЛИССАДЕ';
      ctx.fillStyle = gs === 'НА ГЛИССАДЕ' ? '#4dff6a' : COL.yel;
      ctx.fillText(gs + ' (' + glide.toFixed(1) + '°)', cx, cy + 16);
      var rwH = tgt.hdg, ah = Math.atan2(dx, dz), off = ((ah - rwH + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      ctx.fillStyle = Math.abs(off) < 0.06 ? '#4dff6a' : COL.yel;
      ctx.fillText(Math.abs(off) < 0.06 ? 'НА КУРСЕ' : (off > 0 ? 'ЛЕВЕЕ КУРСА ←' : '→ ПРАВЕЕ КУРСА'), cx, cy + 32);
      var vk = SF.kmh(p.speed), vref = SF.kmh(p.stallU) * 1.3;
      ctx.fillStyle = Math.abs(vk - vref) < 40 ? '#4dff6a' : COL.yel;
      ctx.fillText('СКОРОСТЬ ЗАХОДА ~' + Math.round(vref) + ' км/ч', cx, cy + 48);
      if (tgt.type === 'cv') { ctx.fillStyle = COL.dim; ctx.fillText('Цельтесь в тросы (зелёная рамка)', cx, cy + 64); }
    },

    sensorHud: function (g, ctx) {
      var W = this.W, Hh = this.H, cx = W / 2, cy = Hh / 2, gs = g.gs, p = g.player;
      ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 60, cy); ctx.lineTo(cx - 12, cy); ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 60, cy); ctx.moveTo(cx, cy - 60); ctx.lineTo(cx, cy - 12); ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 60); ctx.stroke();
      ctx.strokeRect(cx - 4, cy - 4, 8, 8);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { ctx.beginPath(); ctx.moveTo(cx + c[0] * 160, cy + c[1] * 110); ctx.lineTo(cx + c[0] * 130, cy + c[1] * 110); ctx.moveTo(cx + c[0] * 160, cy + c[1] * 110); ctx.lineTo(cx + c[0] * 160, cy + c[1] * 80); ctx.stroke(); });
      ctx.font = '600 13px monospace'; ctx.textAlign = 'left'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
      ctx.fillText('ТЕПЛОВИЗОР  ПОЛЕ ' + gs.fov.toFixed(0) + '°', 20, 170);
      ctx.fillText('ДАЛЬНОСТЬ ' + Math.round(gs.aim.distanceTo(p.pos)) + ' м', 20, 188);
      ctx.fillText('ОРБИТА R ' + Math.round(gs.r) + ' м (A/D)   ВЫС ' + Math.round(gs.alt) + ' м (W/S)', 20, 206);
      var y = 230;
      p.slots.forEach(function (id, i) { var d = SF.WEAPONS[id]; ctx.fillStyle = i === p.sel ? '#ffffff' : '#9a9a9a'; ctx.fillText((i + 1) + '. ' + d.name + '  ' + p.ammo[id], 20, y); y += 18; });
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
      ctx.fillText('Мышь/стрелки — наведение · колесо — зум · пробел — огонь · C — внешняя камера', cx, Hh - 120);
      // свои рядом с точкой прицеливания
      var near = g.entities.some(function (e) { return e.alive && e.side === 'blue' && e.kind === 'ground' && Math.hypot(e.pos.x - gs.aim.x, e.pos.z - gs.aim.z) < (SF.WEAPONS[p.slots[p.sel]].radius || 10) + 25; });
      if (near) { ctx.fillStyle = COL.blue; ctx.font = '700 18px Rubik, Arial, sans-serif'; ctx.fillText('СВОИ В ЗОНЕ ПОРАЖЕНИЯ!', cx, cy + 90); }
      ctx.shadowBlur = 3;
    },

    radar: function (g, ctx) {
      var p = g.player, R = this.touch ? 46 : 80, cx = this.W - R - 16, cy = R + 14;
      var range = Math.min(60000, Math.max(20000, p.radar || 20000));
      var sb = ctx.shadowBlur; ctx.shadowBlur = 0;
      // стеклянный диск с мягким градиентом
      var gr = ctx.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
      gr.addColorStop(0, 'rgba(26,48,58,0.62)'); gr.addColorStop(1, 'rgba(6,14,20,0.62)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(160,255,200,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(160,255,200,0.14)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, 7); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
      // засечки курса
      for (var ti = 0; ti < 36; ti++) { var ta = ti * Math.PI / 18 + p.heading(), big = ti % 9 === 0; ctx.strokeStyle = big ? 'rgba(200,255,220,0.55)' : 'rgba(200,255,220,0.22)'; ctx.beginPath(); ctx.moveTo(cx + Math.sin(ta) * R, cy - Math.cos(ta) * R); ctx.lineTo(cx + Math.sin(ta) * (R - (big ? 6 : 3)), cy - Math.cos(ta) * (R - (big ? 6 : 3))); ctx.stroke(); }
      var nA = p.heading(); ctx.fillStyle = 'rgba(200,255,220,0.7)'; ctx.font = '700 9px Rubik, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('С', cx + Math.sin(nA) * (R - 11), cy - Math.cos(nA) * (R - 11));
      // развёртка
      var sw = (g.time * 2.2) % (Math.PI * 2);
      ctx.save(); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R - 1, sw - Math.PI / 2 - 0.55, sw - Math.PI / 2); ctx.closePath();
      var sg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R); sg.addColorStop(0, 'rgba(120,255,170,0.0)'); sg.addColorStop(1, 'rgba(120,255,170,0.16)');
      ctx.fillStyle = sg; ctx.fill(); ctx.restore();
      ctx.shadowBlur = sb;
      var hd = p.heading();
      var self = this;
      function plot(pos, col, shape, size) {
        var dx = pos.x - p.pos.x, dz = pos.z - p.pos.z;
        var rx = dx * Math.cos(hd) - dz * Math.sin(hd), rz = dx * Math.sin(hd) + dz * Math.cos(hd);
        var x = -rx / range * R, y = -rz / range * R;
        var d = Math.hypot(x, y); if (d > R) { x = x / d * R; y = y / d * R; }
        ctx.fillStyle = col; ctx.strokeStyle = col;
        if (shape === 'tri') { ctx.beginPath(); ctx.moveTo(cx + x, cy + y - size); ctx.lineTo(cx + x + size, cy + y + size); ctx.lineTo(cx + x - size, cy + y + size); ctx.fill(); }
        else if (shape === 'sq') ctx.fillRect(cx + x - size, cy + y - size, size * 2, size * 2);
        else if (shape === 'ring') { ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(cx + x, cy + y, size, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        else { ctx.beginPath(); ctx.arc(cx + x, cy + y, size, 0, 7); ctx.fill(); }
      }
      g.entities.forEach(function (e) {
        if (!e.alive || e === p || e.hidden || (e.def && e.def.marker)) return;
        var d = e.pos.distanceTo(p.pos);
        if (e.kind === 'air' && e.side === 'red' && e.rcs < 0.5 && d > p.radar * Math.sqrt(e.rcs) * 1.6) return;
        if (!g.linked(e)) return;
        if (d > range * 1.6 && !e.objective) return;
        var col = e.side === 'blue' ? COL.blue : e.side === 'neutral' ? COL.neutral : COL.red;
        plot(e.pos, col, e.kind === 'air' ? 'dot' : e.kind === 'ship' ? 'sq' : 'tri', e.kind === 'air' ? 2.5 : 2.2);
        if (e === g.lockTarget) { ctx.strokeStyle = COL.yel; var dx = e.pos.x - p.pos.x; }
      });
      if (SF.real()) this.objAreas(g).forEach(function (A) { plot(A, A.col, 'ring', 4); });
      g.missiles.forEach(function (m) { if (m.alive && m.target === p) plot(m.pos, '#ffffff', 'dot', 2); });
      if (g.checkpoints && g.checkpoints[g.cpIdx]) plot(g.checkpoints[g.cpIdx], COL.yel, 'sq', 3);
      // база
      var b = g.base('blue'); if (b) plot(b, '#4dff6a', 'sq', 2.5);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 4.5, cy + 4); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 4.5, cy + 4); ctx.closePath(); ctx.fill();
      ctx.font = '600 10px Rubik, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(200,255,220,0.6)'; ctx.fillText((range / 1000).toFixed(0) + ' КМ', cx, cy + R + 11);
    },

    panel: function (g, ctx) {
      if (this.touch) return this.panelTouch(g, ctx);
      if (g.camMode === 'cockpit' && g.player.alive) { ctx.textAlign = 'left'; ctx.fillStyle = COL.dim; ctx.fillText('T+' + Math.floor(g.time / 60) + ':' + ('0' + Math.floor(g.time % 60)).slice(-2), 18, 22); return; }
      var p = g.player, x = 18, y = this.H - 18;
      ctx.textAlign = 'left'; ctx.font = '600 13px Rubik, Arial';
      // оружие
      var lines = [];
      var w = p.weapon();
      if (p.spec.gun) lines.push([(p.spec.gun.name || 'Пушка') + ': ' + p.gunAmmo, p.gunAmmo > 0 ? COL.hud : COL.red]);
      p.slots.forEach(function (id, i) { var d = SF.WEAPONS[id]; lines.push([(i === p.sel ? '▶ ' : '   ') + (i + 1) + '. ' + d.name + ' — ' + p.ammo[id] + (i === p.sel ? '  [' + (SF.WKIND[d.kind] || '') + ']' : ''), i === p.sel ? COL.yel : (p.ammo[id] ? COL.dim : 'rgba(255,80,80,0.6)')]); });
      lines.push(['Ловушки ' + p.flares + ' (Z) · Диполи ' + p.chaff + ' (X)' + (p.ecm ? ' · РЭБ ' + (p.ecmOn ? 'ВКЛ ' + Math.round(p.ecm * 100) + '%' : 'выкл') + ' (U)' : ''), COL.dim]);
      if (SF.TAILGUN[p.spec.id]) lines.push(['Кормовой стрелок: ' + (p.tailAmmo != null ? p.tailAmmo : SF.TAILGUN[p.spec.id]) + ' патр. (авто)', COL.dim]);
      if (!p.grounded && p.altitude() < 120) lines.push(['Бреющий: РЛС ЗРК вас не держат, зенитки — да', '#7dffa0']);
      this.plate(ctx, x - 10, y - lines.length * 17 - 12, 340, lines.length * 17 + 18);
      lines.forEach(function (l, i) { ctx.fillStyle = l[1]; ctx.fillText(l[0], x, y - (lines.length - i) * 17 + 4); });
      // правая панель: тяга, топливо, повреждения
      var rx = this.W - 230, ry = this.H - 175;
      this.plate(ctx, rx - 12, ry - 16, 226, 178);
      ctx.fillStyle = COL.hud;
      ctx.fillText('ТЯГА', rx, ry); this.bar(ctx, rx + 74, ry - 5, 128, 7, p.throttle, p.ab > 0.3 ? '#ff9a3a' : COL.hud);
      if (p.ab > 0.3) { ctx.fillStyle = '#ff9a3a'; ctx.fillText('ФОРСАЖ', rx + 205 - 60, ry + 16); }
      ctx.fillStyle = COL.hud;
      var ff = p.fuel / p.fuelMax;
      ctx.fillText('ТОПЛИВО', rx, ry + 32); this.bar(ctx, rx + 74, ry + 27, 128, 7, ff, ff < 0.2 ? COL.red : COL.hud);
      ctx.fillText('ПРОЧН.', rx, ry + 50); this.bar(ctx, rx + 74, ry + 45, 128, 7, Math.max(0, p.hp / p.maxHp), p.hp / p.maxHp < 0.35 ? COL.red : COL.hud);
      // схема повреждений
      var pt = p.parts, sx = rx + 100, sy = ry + 105;
      function pc(v) { return v > 70 ? '#4dff6a' : v > 35 ? '#ffd04a' : '#ff4a4a'; }
      ctx.lineWidth = 6;
      ctx.strokeStyle = pc(pt.wingL); ctx.beginPath(); ctx.moveTo(sx - 6, sy); ctx.lineTo(sx - 60, sy + 10); ctx.stroke();
      ctx.strokeStyle = pc(pt.wingR); ctx.beginPath(); ctx.moveTo(sx + 6, sy); ctx.lineTo(sx + 60, sy + 10); ctx.stroke();
      ctx.strokeStyle = pc(pt.controls); ctx.beginPath(); ctx.moveTo(sx, sy - 30); ctx.lineTo(sx, sy + 10); ctx.stroke();
      ctx.strokeStyle = pc(pt.engine); ctx.beginPath(); ctx.moveTo(sx, sy + 12); ctx.lineTo(sx, sy + 26); ctx.stroke();
      ctx.strokeStyle = pc(pt.tail); ctx.beginPath(); ctx.moveTo(sx - 18, sy + 32); ctx.lineTo(sx + 18, sy + 32); ctx.stroke();
      ctx.lineWidth = 1.5; ctx.font = '600 10px Rubik, Arial';
      ctx.fillStyle = pc(pt.fuel); ctx.fillText('БАКИ', rx, ry + 76);
      ctx.fillStyle = pc(pt.gear); ctx.fillText('ШАССИ', rx, ry + 90);
      ctx.fillStyle = pc(pt.engine); ctx.fillText('ДВИГ.', rx, ry + 104);
      ctx.fillStyle = pc(pt.controls); ctx.fillText('УПРАВЛ.', rx, ry + 118);
      ctx.font = '600 12px Rubik, Arial';
      ctx.fillStyle = COL.dim;
      ctx.fillText((p.gearDown ? 'ШАССИ ↓' : 'ШАССИ ↑') + '  ' + (p.flaps ? (p.spec.vtol ? 'СОПЛА ↓' : 'ЗАКР.') : '') + (p.mesh.userData.bayDoors.length ? '  ОТСЕК ' + (p.bayOpen ? 'ОТКР' : 'ЗАКР') : ''), rx, ry + 150);
      // время миссии и камера
      ctx.textAlign = 'left'; ctx.fillStyle = COL.dim;
      ctx.fillText('T+' + Math.floor(g.time / 60) + ':' + ('0' + Math.floor(g.time % 60)).slice(-2), 18, 22);
    },
    bar: function (ctx, x, y, w, h, v, col) {
      var sb = ctx.shadowBlur; ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; this.rr(ctx, x, y, w, h, h / 2); ctx.fill();
      ctx.fillStyle = col; this.rr(ctx, x, y, Math.max(h, w * Math.max(0, Math.min(1, v))), h, h / 2); ctx.fill();
      ctx.shadowBlur = sb;
    },
    rr: function (ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); },
    plate: function (ctx, x, y, w, h) {
      var sb = ctx.shadowBlur; ctx.shadowBlur = 0;
      var gr = ctx.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(22,36,46,0.55)'); gr.addColorStop(1, 'rgba(8,16,22,0.55)');
      ctx.fillStyle = gr; this.rr(ctx, x, y, w, h, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; this.rr(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12); ctx.stroke();
      ctx.shadowBlur = sb;
    },
    // компактная панель для телефона: тяга, топливо, прочность и оружие
    panelTouch: function (g, ctx) {
      // компактная карточка слева от радара: три строки «подпись — тонкая шкала — процент»
      var p = g.player, w = 132, x = this.W - 46 * 2 - 32 - w, y = 10, h = 58;
      this.plate(ctx, x, y, w, h);
      var sb = ctx.shadowBlur; ctx.shadowBlur = 0;
      var ff = p.fuel / p.fuelMax, hp = Math.max(0, p.hp / p.maxHp), thr = p.spool != null ? p.spool : p.throttle;
      var rows = [['ТЯГА', thr, p.ab > 0.3 ? '#ffa04a' : '#e8f4ff', p.ab > 0.3 ? 'ФОРС' : Math.round(thr * 100) + '%'],
                  ['ТОПЛ', ff, ff < 0.2 ? '#ff5a5a' : '#e8f4ff', Math.round(ff * 100) + '%'],
                  ['ПРОЧ', hp, hp < 0.35 ? '#ff5a5a' : hp < 0.7 ? '#ffd04a' : '#6dffa0', Math.round(hp * 100) + '%']];
      ctx.textBaseline = 'middle';
      rows.forEach(function (r, i) {
        var ry = y + 12 + i * 17;
        ctx.textAlign = 'left'; ctx.font = '700 9px Rubik, Arial, sans-serif'; ctx.fillStyle = 'rgba(220,235,245,0.6)'; ctx.fillText(r[0], x + 9, ry);
        ctx.fillStyle = 'rgba(255,255,255,0.13)'; this.rr(ctx, x + 38, ry - 1.5, 56, 3, 1.5); ctx.fill();
        ctx.fillStyle = r[2]; this.rr(ctx, x + 38, ry - 1.5, Math.max(3, 56 * Math.max(0, Math.min(1, r[1]))), 3, 1.5); ctx.fill();
        ctx.textAlign = 'right'; ctx.font = '700 10px Rubik, Arial, sans-serif'; ctx.fillStyle = r[2]; ctx.fillText(r[3], x + w - 8, ry);
      }, this);
      ctx.textAlign = 'right'; ctx.font = '600 9px Rubik, Arial, sans-serif'; ctx.fillStyle = 'rgba(220,235,245,0.55)';
      ctx.fillText('ПУШКА ' + p.gunAmmo + '  ·  ЛОВ ' + p.flares, x + w - 6, y + h + 9);
      ctx.textAlign = 'left'; ctx.fillText('T+' + Math.floor(g.time / 60) + ':' + ('0' + Math.floor(g.time % 60)).slice(-2), 12, 12);
      ctx.shadowBlur = sb;
    },

    warnings: function (g, ctx) {
      var p = g.player, cx = this.W / 2, list = [];
      if (!p.alive) return;
      var inc = g.missiles.filter(function (m) { return m.alive && m.target === p; });
      if (inc.length) {
        var near = inc.reduce(function (a, m) { return Math.min(a, m.pos.distanceTo(p.pos)); }, 1e9);
        list.push(['РАКЕТА! ' + (near / 1000).toFixed(1) + ' км — ЛОВУШКИ / ДИПОЛИ / МАНЁВР', COL.red, true]);
        // RWR: направление
        inc.forEach(function (m) {
          var dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, hd = p.heading();
          var a = Math.atan2(dx, dz) - hd;
          var R = this.touch ? 46 : 80, rx = this.W - R - 16, ry = R + 14;
          ctx.strokeStyle = COL.red; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(rx, ry, R + 5, -Math.PI / 2 - a - 0.2, -Math.PI / 2 - a + 0.2); ctx.stroke(); ctx.lineWidth = 1.5;
        }, this);
      }
      // облучение РЛС
      var lockedBy = g.entities.some(function (e) { return e.alive && e.side === 'red' && e.ai && e.ai.target === p && e.pos.distanceTo(p.pos) < 25000; });
      var samLock = g.entities.some(function (e) { return e.alive && e.side === 'red' && e.def && e.def.sam && e.active !== false && e.pos.distanceTo(p.pos) < e.def.sam.range; });
      if (!inc.length && (lockedBy || samLock)) list.push([samLock ? 'ОБЛУЧЕНИЕ ЗРК' : 'ОБЛУЧЕНИЕ РЛС', '#ffa040', false]);
      if (p.fuel / p.fuelMax < 0.15) list.push(['МАЛО ТОПЛИВА', COL.yel, false]);
      if (p.fuel <= 0) list.push(['ТОПЛИВО ЗАКОНЧИЛОСЬ — ПЛАНИРУЙТЕ К БАЗЕ', COL.red, true]);
      if (p.parts.engine < 40) list.push(['ДВИГАТЕЛЬ ПОВРЕЖДЁН', COL.red, false]);
      if (p.parts.fuel < 50) list.push(['УТЕЧКА ТОПЛИВА', COL.yel, false]);
      if (p.parts.gear < 30) list.push(['ШАССИ ПОВРЕЖДЕНО — ВОЗМОЖНА ТОЛЬКО ПОСАДКА НА БРЮХО', COL.yel, false]);
      if (p.hp / p.maxHp < 0.25) list.push(['КРИТИЧЕСКИЕ ПОВРЕЖДЕНИЯ — J×2 КАТАПУЛЬТИРОВАНИЕ', COL.red, true]);
      ctx.textAlign = 'center'; ctx.font = '700 15px Rubik, Arial';
      var blink = Math.floor(g.time * 3) % 2 === 0;
      list.forEach(function (l, i) { if (l[2] && !blink) return; ctx.fillStyle = l[1]; ctx.fillText(l[0], cx, this.H / 2 - 130 - i * 20); }, this);
      if (this.hitT == null) this.hitT = 0;
      if (g.hitMarkerT > 0) {
        g.hitMarkerT -= 0.016; ctx.strokeStyle = '#ffffff'; var c2 = this.H / 2;
        ctx.beginPath(); ctx.moveTo(cx - 14, c2 - 14); ctx.lineTo(cx - 6, c2 - 6); ctx.moveTo(cx + 14, c2 - 14); ctx.lineTo(cx + 6, c2 - 6); ctx.moveTo(cx - 14, c2 + 14); ctx.lineTo(cx - 6, c2 + 6); ctx.moveTo(cx + 14, c2 + 14); ctx.lineTo(cx + 6, c2 + 6); ctx.stroke();
      }
    },

    objectivesPanel: function (g) {
      var h = '';
      g.objectives.forEach(function (o) {
        if (o.state === 'hidden') return;
        var ic = o.state === 'done' ? '✔' : o.state === 'failed' ? '✖' : o.primary ? '◆' : '◇';
        h += '<div class="obj ' + o.state + (o.primary ? '' : ' sec') + '">' + ic + ' ' + o.text + (o.progress && o.state === 'active' ? ' <span>(' + o.progress + ')</span>' : '') + '</div>';
      });
      if (h !== this._objH) { this.objEl.innerHTML = h; this._objH = h; }
    },

    drawMap: function (g) {
      var c = this.mapCv, ctx = this.mapCtx;
      var S = Math.min(innerWidth, innerHeight) * 0.86;
      if (c.width !== Math.round(S)) { c.width = c.height = Math.round(S); }
      S = c.width;
      var size = g.world.map.size;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.mapImg, 0, 0, S, S);
      function M(x, z) { return [(x / size + 0.5) * S, (z / size + 0.5) * S]; }
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1;
      for (var i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(i * S / 10, 0); ctx.lineTo(i * S / 10, S); ctx.moveTo(0, i * S / 10); ctx.lineTo(S, i * S / 10); ctx.stroke(); }
      ctx.font = '600 12px Rubik, Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // районы
      var sites = g.world.map.sites;
      Object.keys(sites).forEach(function (k) { var m = M(sites[k].x, sites[k].z); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText({ port: 'ПОРТ', city: 'ГОРОД' }[k] || k, m[0], m[1] - 16); });
      g.world.runways.forEach(function (r) { var m = M(r.x, r.z); ctx.save(); ctx.translate(m[0], m[1]); ctx.rotate(-r.hdg); ctx.fillStyle = r.side === 'blue' ? '#4fa3ff' : '#ff5a5a'; ctx.fillRect(-2, -r.len / size * S / 2, 4, r.len / size * S); ctx.restore(); ctx.fillStyle = '#fff'; ctx.fillText(r.side === 'blue' ? 'БАЗА' : 'АЭРОДРОМ ПР.', m[0], m[1] + 16); });
      g.entities.forEach(function (e) {
        if (!e.alive || e.hidden || e.isPlayer) return;
        if (e.kind === 'air' && e.side === 'red' && e.rcs < 0.5) return;
        if (!g.linked(e)) return;
        var m = M(e.pos.x, e.pos.z);
        ctx.fillStyle = e.def && e.def.marker ? '#4dff6a' : e.side === 'blue' ? '#4fa3ff' : e.side === 'neutral' ? '#ddd' : '#ff4a4a';
        if (e.kind === 'air') { ctx.beginPath(); ctx.arc(m[0], m[1], 3, 0, 7); ctx.fill(); }
        else if (e.kind === 'ship') ctx.fillRect(m[0] - 4, m[1] - 2, 8, 4);
        else ctx.fillRect(m[0] - 2, m[1] - 2, 4, 4);
      });
      if (SF.real()) this.objAreas(g).forEach(function (A) { var m = M(A.x, A.z); ctx.strokeStyle = A.col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m[0], m[1], 9, 0, 7); ctx.stroke(); ctx.fillStyle = A.col; ctx.fillText(A.text, m[0], m[1] + 20); ctx.lineWidth = 1; });
      if (g.checkpoints) g.checkpoints.forEach(function (cp, i) { if (i < g.cpIdx) return; var m = M(cp.x, cp.z); ctx.strokeStyle = '#ffd04a'; ctx.strokeRect(m[0] - 5, m[1] - 5, 10, 10); ctx.fillStyle = '#ffd04a'; ctx.fillText(i + 1, m[0], m[1] - 12); });
      var p = g.player, pm = M(p.pos.x, p.pos.z), hd = p.heading();
      ctx.save(); ctx.translate(pm[0], pm[1]); ctx.rotate(-hd + Math.PI);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
      ctx.fillText('Масштаб: клетка = ' + (size / 10000).toFixed(0) + ' км   ·   M — закрыть', 10, S - 12);
    },

    drawInfo: function (g) {
      var p = g.player, s = p.spec, m = g.mission;
      var h = '<h3>' + m.name + '</h3><p>' + m.desc + '</p>';
      h += '<p><b>' + s.name + '</b> · ' + SF.CLASSES[s.cls] + ' · Vmax ' + Math.round(SF.kmh(p.vmaxU)) + ' км/ч</p>';
      h += '<p>Скорость ' + Math.round(SF.kmh(p.speed)) + ' км/ч · Высота ' + Math.round(p.pos.y) + ' м · Перегрузка ' + p.g.toFixed(1) + ' · Топливо ' + Math.round(p.fuel) + '/' + Math.round(p.fuelMax) + '</p>';
      h += '<p>Счёт: воздух ' + g.stats.airKills + ' · земля ' + g.stats.groundKills + ' · корабли ' + g.stats.shipKills + ' · ракет ' + g.stats.missiles + ' · бомб ' + g.stats.bombs + (g.stats.bombs ? ' (попаданий ' + g.stats.bombHits + ')' : '') + '</p>';
      var wing = g.wingmen();
      if (wing.length) h += '<p>Ведомые: ' + wing.map(function (w) { return w.label + ' (' + Math.round(w.hp / w.maxHp * 100) + '%)'; }).join(', ') + '</p>';
      h += '<p class="small">Погода: ' + SF.WEATHER_NAMES[m.weather || 'clear'] + ' · ' + SF.TIME_NAMES[m.time || 'day'] + ' · Ветер ' + Math.round(g.world.wind ? g.world.wind.length() : 0) + ' м/с</p>';
      el('infowrap').innerHTML = h;
    }
  };
})();
