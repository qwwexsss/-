// SKYFRONT — вооружение: ракеты, бомбы, пушки, НАР, ПВО, ловушки.
var SF = window.SF || (window.SF = {});
SF.Game = SF.Game || {};

(function () {
  var G = 9.81, DEG = Math.PI / 180;
  var tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), tv3 = new THREE.Vector3(), tq = new THREE.Quaternion(), tm = new THREE.Matrix4();
  var Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);

  Object.assign(SF.Game, {
    initWeapons: function () {
      this.missiles = []; this.bombs = []; this.bullets = []; this.rockets = []; this.decoys = []; this.shells = []; this.cargo = [];
      var tg = new THREE.BoxGeometry(0.35, 0.35, 9);
      this.tracerMesh = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffd860 }), 600);
      this.tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.tracerMesh.frustumCulled = false; this.tracerMesh.count = 0;
      this.scene.add(this.tracerMesh);
    },

    // ---------------- ракеты ----------------
    fireMissile: function (owner, wid, target, opt) {
      var def = typeof wid === 'string' ? SF.WEAPONS[wid] : wid;
      // начало боя: противник сближается и ещё не стреляет по игроку
      if (target && target.isPlayer && owner && !owner.isPlayer && this.time < 20) return null;
      if (typeof wid === 'string') {
        if (!owner.ammo[wid]) return null;
        owner.ammo[wid]--;
      }
      if (owner && owner.isPlayer && def && this.time - (this._foxT || -99) > 6) {
        this._foxT = this.time;
        var fk = def.kind === 'ir' ? 'fox_ir' : def.kind === 'radar' ? 'fox_rad' : (def.kind === 'agm' || def.kind === 'arm' || def.kind === 'ship') ? 'agm' : null;
        if (fk) this.radio('self', fk);
      }
      opt = opt || {};
      var m = {
        def: def, wid: typeof wid === 'string' ? wid : 'sam', owner: owner, side: owner.side, target: target, alive: true, t: 0,
        pos: owner.pos.clone(), vel: owner.vel ? owner.vel.clone() : new THREE.Vector3(), speed: Math.max(owner.speed || 0, 60),
        turn: def.turn * 0.5 * (owner.isPlayer ? owner.mods.mturn : 1), burn: def.kind === 'cruise' || def.kind === 'ship' ? 6 : 3,
        active: def.kind !== 'radar', trackT: 0, isMissile: true, dmg: def.dmg || 70
      };
      // отделение от носителя: ракета сходит с той точки подвески, где реально висела
      if (owner.kind === 'air') {
        var spot = typeof wid === 'string' ? this.launchStore(owner, wid) : null;
        if (spot) { m.pos.copy(spot.pos); m.side = spot.side; } else m.pos.addScaledVector(owner.up, -2.5);
        m.dir = owner.fwd.clone();
        if (def.kind === 'cruise' || (def.kind === 'ship' && def.speed < 400)) m.dropT = 1.0;
        else {
          m.dropT = 0;
          // тепловые и ракеты «воздух-земля» — с направляющей (мотор сразу), тяжёлые радарные — отстрел вниз, зажигание через ~0.45 с
          var rail = def.kind === 'ir' || def.kind === 'agm' || def.kind === 'arm';
          m.preT = rail ? 0.06 : 0.45; m.rail = rail;
          m.ownVel = owner.vel ? owner.vel.clone() : new THREE.Vector3();
          m.drift = tv.copy(owner.up).multiplyScalar(rail ? -1 : -7).clone();
          if (owner.isPlayer) {
            this.fx.shake = Math.max(this.fx.shake, rail ? 0.35 : 0.55);
            owner.rollKick = (owner.rollKick || 0) + (m.side || (Math.random() < 0.5 ? 1 : -1)) * (rail ? 0.12 : 0.2);
            this.launchJolt = { t: 0, side: m.side || 0, heavy: !rail };
          }
        }
      } else {
        m.pos.y += 6; m.dir = new THREE.Vector3(0, 1, 0); m.speed = 80; m.dropT = 0;
        if (target) { m.dir.copy(target.pos).sub(m.pos).normalize(); m.dir.y = Math.max(0.5, m.dir.y); m.dir.normalize(); }
      }
      var mesh = SF.storeMesh(typeof wid === 'string' ? wid : 'r77') || new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 4, 6), SF.mats().missile);
      if (owner.kind !== 'air') mesh.scale.setScalar(1.4);
      // факел двигателя: яркое ядро позади ракеты
      var plume = new THREE.Sprite(this.plumeMat()); plume.scale.set(5, 5, 1); plume.position.z = -((mesh.userData && mesh.userData.len) || 3.5) / 2 - 1.6; plume.visible = false;
      mesh.add(plume); m.plume = plume;
      mesh.position.copy(m.pos); tq.setFromUnitVectors(Z, m.dir); mesh.quaternion.copy(tq);
      if (owner.kind !== 'air' || m.dropT > 0) m.preT = 0;
      if (!m.preT && owner.kind !== 'air') plume.visible = true;
      this.scene.add(mesh); m.mesh = mesh;
      this.missiles.push(m);
      SF.Audio.missile();
      if (owner.isPlayer) { this.stats.missiles++; this.stats.shots++; }
      if (target && target.isPlayer) this.onMissileLaunched(m);
      if (owner.isPlayer && target) this.radioCall(def.kind);
      return m;
    },
    plumeMat: function () {
      if (this._plumeMat) return this._plumeMat;
      var cv = document.createElement('canvas'); cv.width = cv.height = 64; var c = cv.getContext('2d');
      var g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,220,140,0.9)'); g.addColorStop(0.6, 'rgba(255,140,40,0.35)'); g.addColorStop(1, 'rgba(255,100,20,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      this._plumeMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
      return this._plumeMat;
    },
    // точка подвески, с которой уходит ракета (та, что пропадёт после списания боезапаса)
    launchStore: function (owner, wid) {
      var ud = owner.mesh && owner.mesh.userData; if (!ud || !ud.stores) return null;
      var arr = ud.stores.filter(function (st) { return st.id === wid && !st.lost; }); if (!arr.length) return null;
      var tot = arr[0].total || arr.length, left = (owner.ammo[wid] || 0) + 1;
      var idx = Math.min(arr.length - 1, Math.max(0, Math.ceil(arr.length * left / Math.max(1, tot)) - 1));
      var st = arr[idx]; if (!st.mesh) return null;
      owner.mesh.updateMatrixWorld(true);
      var pos = st.mesh.getWorldPosition(new THREE.Vector3());
      if (st.mesh.userData.internal) pos.addScaledVector(owner.up, -1.5);
      return { pos: pos, side: st.mesh.position.x > 0.3 ? 1 : st.mesh.position.x < -0.3 ? -1 : 0 };
    },
    // зажигание двигателя: вспышка, клубы дыма у самолёта, толчок
    igniteMissile: function (m) {
      var fx = this.fx, own = m.owner;
      m.plume.visible = true; m.ignT = 0;
      fx.flash.position.copy(m.pos); fx.flash.color.setHex(0xffb060); fx.flash.intensity = 3; fx.flash.distance = 260; fx.flashT = 0.18;
      var back = tv3.copy(m.dir).multiplyScalar(-1);
      for (var i = 0; i < 7; i++) {
        var v = back.clone().multiplyScalar(8 + Math.random() * 20).add(new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 10));
        fx.puff(m.pos, v, 3.5 + Math.random() * 2.5, 2 + Math.random() * 2, 9 + Math.random() * 7, SF.COL.white, SF.COL.gray, { drag: 1.6 });
      }
      fx.puff(m.pos, null, 0.25, 3, 6, SF.COL.yellow, SF.COL.orange, { fire: 1 });
      if (own && own.isPlayer) { fx.shake = Math.max(fx.shake, m.rail ? 0.45 : 0.7); this.launchJolt = { t: 0, side: m.side || 0, heavy: !m.rail, missile: m }; }
      SF.Audio.missile && m.rail === false && SF.Audio.missile();
    },
    launchSam: function (unit, target, mdef) {
      unit.lastFireT = this.time;
      var def = { name: 'ЗУР', kind: 'radar', speed: mdef.speed, turn: mdef.turn, dmg: mdef.dmg, life: mdef.life, range: 30000 };
      var m = this.fireMissile(unit, def, target);
      m.sam = true; m.active = true;
      return m;
    },
    updateMissiles: function (dt) {
      var self = this;
      for (var i = this.missiles.length - 1; i >= 0; i--) {
        var m = this.missiles[i];
        if (!m.alive) { this.scene.remove(m.mesh); this.missiles.splice(i, 1); continue; }
        m.t += dt;
        var def = m.def;
        if (m.preT > 0) {
          // до зажигания: летит вместе с носителем, проседает от отстрела и тяжести
          m.preT -= dt; m.drift.y -= 9.8 * 0.5 * dt;
          m.pos.addScaledVector(m.ownVel, dt).addScaledVector(m.drift, dt);
          if (m.owner && m.owner.fwd) m.dir.lerp(m.owner.fwd, Math.min(1, dt * 4)).normalize();
          m.speed = m.ownVel.length();
          m.mesh.position.copy(m.pos); tq.setFromUnitVectors(Z, m.dir); m.mesh.quaternion.copy(tq);
          if (m.preT <= 0) this.igniteMissile(m);
          continue;
        }
        if (m.ignT != null) m.ignT += dt;
        if (m.t > def.life) { this.missileDetonate(m, null); continue; }
        // скорость
        if (m.t < m.burn) m.speed += (def.speed * 1.05 - m.speed) * Math.min(1, dt * 1.6);
        else { var dens = Math.exp(-Math.max(0, m.pos.y) / 9000); m.speed -= ({ cruise: 0, ship: 0, agm: 2.5, arm: 5 }[def.kind] != null ? { cruise: 0, ship: 0, agm: 2.5, arm: 5 }[def.kind] : 8 + 22 * dens) * dt; }
        if (m.speed < 110 && def.kind !== 'cruise' && def.kind !== 'ship' && def.kind !== 'agm') { m.dir.y -= dt * 0.3; m.dir.normalize(); }
        // наведение
        var t = m.target;
        if (m.dropT > 0) { m.dropT -= dt; m.dir.y -= dt * 0.3; m.dir.normalize(); }
        else if (t && (t.alive || t.decoy)) {
          var aim = tv.copy(t.pos);
          var dist = aim.distanceTo(m.pos);
          var tgo = dist / Math.max(100, m.speed);
          if (t.vel) aim.addScaledVector(t.vel, Math.min(tgo, 12) * 0.9);
          if (def.kind === 'cruise' || (def.kind === 'ship' && dist > 2500)) {
            var gy = this.world.ground(m.pos.x, m.pos.z);
            var cr = def.kind === 'ship' ? 18 : 120;
            aim.y = dist > 2500 ? gy + cr + (this.world.ground(m.pos.x + m.dir.x * 600, m.pos.z + m.dir.z * 600) - gy) : aim.y;
            if (def.kind === 'cruise' && dist < 2500) aim.y = t.pos.y;
          }
          var want = tv2.copy(aim).sub(m.pos).normalize();
          var ang = m.dir.angleTo(want);
          var maxT = m.turn * dt * Math.min(1, m.speed / 300 + 0.3);
          if (ang > 1e-4) {
            var ax = tv3.crossVectors(m.dir, want); if (ax.lengthSq() > 1e-10) { ax.normalize(); m.dir.applyAxisAngle(ax, Math.min(ang, maxT)); }
            if (ang > maxT * 1.2 && def.kind !== 'cruise') m.speed -= m.speed * 0.25 * dt; // потеря энергии в манёвре
          }
          // радиолокационная: «нотч» и ЭПР
          if (t.kind === 'air' && (def.kind === 'radar') && !t.decoy) {
            m.trackT -= dt;
            if (m.trackT < 0) {
              m.trackT = 0.5;
              var los = tv3.copy(t.pos).sub(m.pos).normalize();
              var asp = t.vel.lengthSq() > 1 ? Math.abs(tv2.copy(t.vel).normalize().dot(los)) : 1;
              var alt = t.pos.y - this.world.ground(t.pos.x, t.pos.z);
              var pLose = 0;
              if (asp < 0.3 && t.speed > 60) pLose += alt < 600 ? 0.35 : 0.18;
              pLose += SF.ecmOf(t) * 0.15;
              if (Math.random() < pLose) { m.target = null; if (t.isPlayer) this.hint('Ракета потеряла цель'); }
            }
          }
          // взрыватель
          var fuse = t.kind === 'air' ? 14 + (t.radius || 5) * 0.4 : (t.radius || 10) + 6;
          if (t.decoy) fuse = 10;
          if (dist < fuse) { this.missileDetonate(m, t.decoy ? null : t); continue; }
          if (t.decoy && !t.alive) m.target = null;
        }
        m.vel.copy(m.dir).multiplyScalar(m.speed);
        m.pos.addScaledVector(m.vel, dt);
        var gyy = this.world.ground(m.pos.x, m.pos.z);
        if (m.pos.y < gyy + 1) {
          if (m.dropT > 0 || m.t < 1.5) { m.pos.y = gyy + 1.5; m.dir.y = Math.abs(m.dir.y); }
          else { this.missileDetonate(m, null, true); continue; }
        }
        m.mesh.position.copy(m.pos);
        tq.setFromUnitVectors(Z, m.dir); m.mesh.quaternion.copy(tq);
        // след
        if (m.t < m.burn + (def.kind === 'cruise' ? 999 : 2) && m.dropT <= 0) {
          m.trailT = (m.trailT || 0) - dt;
          if (m.trailT < 0) {
            m.trailT = def.kind === 'cruise' ? 0.08 : 0.022;
            var early = m.ignT != null && m.ignT < 1.2, mine = m.owner && m.owner.isPlayer;
            this.fx.trail(m.pos, def.kind === 'cruise' ? 1.2 : early ? 3.4 : 2.2, SF.COL.white, def.kind === 'cruise' ? 1.2 : mine ? 6 : 3.5);
            this.fx.fireTrail(m.pos, 1.2);
          }
          if (m.plume) { m.plume.visible = true; var fl = 4.5 + Math.random() * 2.5; m.plume.scale.set(fl, fl, 1); }
        } else if (m.plume && m.plume.visible) m.plume.visible = false;
      }
    },
    missileDetonate: function (m, target, ground) {
      m.alive = false;
      var def = m.def;
      var sz = def.kind === 'ship' || def.kind === 'cruise' ? 26 : def.kind === 'agm' ? 18 : 9;
      this.fx.explosion(m.pos, sz, { ground: ground && m.pos.y > 2, water: ground && m.pos.y <= 2 });
      if (target && target.alive) {
        var dmg = m.dmg * (0.85 + Math.random() * 0.3);
        if (target.kind === 'air' && (def.kind === 'agm' || def.kind === 'ship' || def.kind === 'cruise')) dmg *= 0.6;
        target.damage(dmg, m.owner, def.name);
        if (m.owner && m.owner.isPlayer) { this.stats.hits++; this.markHit(target); }
      }
      // поражение по площади для ударных ракет
      if (def.kind !== 'ir' && def.kind !== 'radar') this.areaDamage(m.pos, sz * 2.5, m.dmg * 0.5, m.owner, target, def.name);
    },
    incomingFor: function (ac) {
      var best = null, bd = 1e12;
      for (var i = 0; i < this.missiles.length; i++) {
        var m = this.missiles[i];
        if (!m.alive || m.target !== ac) continue;
        var d = m.pos.distanceToSquared(ac.pos);
        if (d < bd) { bd = d; best = m; }
      }
      return best;
    },
    dropCM: function (ac, type) {
      if (type === 'flare') { if (ac.flares <= 0) return false; ac.flares--; }
      else { if (ac.chaff <= 0) return false; ac.chaff--; }
      var vel = ac.vel.clone().multiplyScalar(0.4).addScaledVector(ac.up, -20).add(new THREE.Vector3((Math.random() - 0.5) * 20, 0, (Math.random() - 0.5) * 20));
      var decoy = { decoy: true, alive: true, pos: ac.pos.clone(), vel: vel, t: 0, type: type };
      this.decoys.push(decoy);
      if (type === 'flare') this.fx.flare(ac.pos, vel); else this.fx.puff(ac.pos, vel, 2.5, 3, 12, SF.COL.gray, SF.COL.white, { drag: 2 });
      for (var i = 0; i < this.missiles.length; i++) {
        var m = this.missiles[i];
        if (!m.alive || m.target !== ac) continue;
        var dist = m.pos.distanceTo(ac.pos);
        if (dist > 4500) continue;
        var match = (type === 'flare' && m.def.kind === 'ir') || (type === 'chaff' && m.def.kind === 'radar');
        if (!match) continue;
        // ракурс: cos угла между вектором скорости цели и линией ракета→цель (1 — ракета в хвосте)
        var los = tv.copy(ac.pos).sub(m.pos).normalize();
        var rear = ac.vel.lengthSq() > 1 ? tv2.copy(ac.vel).normalize().dot(los) : 0;
        var p;
        if (type === 'flare') {
          p = 0.22 + 0.22 * (1 - Math.max(0, rear)); // в хвост ловушки работают хуже: головка видит сопло
          if (ac.ab) p *= 0.45; else if ((ac.throttle || 1) < 0.5) p *= 1.5; // форсаж «перебивает» ловушку
          if (m.def.irccm) p *= m.def.irccm;
        } else {
          var beam = 1 - Math.abs(rear);
          p = 0.06 + 0.5 * beam * beam; // диполи эффективны на траверзе (доплер)
          p += SF.ecmOf(ac) * 0.25;
        }
        if (Math.random() < p) m.target = decoy;
      }
      return true;
    },
    updateDecoys: function (dt) {
      for (var i = this.decoys.length - 1; i >= 0; i--) {
        var d = this.decoys[i]; d.t += dt;
        d.vel.y -= G * 0.5 * dt; d.vel.multiplyScalar(Math.exp(-1.5 * dt));
        d.pos.addScaledVector(d.vel, dt);
        if (d.type === 'flare' && Math.random() < 0.5) this.fx.fireTrail(d.pos, 2);
        if (d.t > 3.5) { d.alive = false; this.decoys.splice(i, 1); }
      }
    },

    // ---------------- пушка ----------------
    fireGun: function (ac, target, acc) {
      if (ac.gunAmmo <= 0) return;
      var heavy = ac.spec.gun && ac.spec.gun.heavy;
      ac.gunAmmo--;
      var dir = ac.fwd.clone();
      if (ac.spec.gun && ac.spec.gun.tail) dir.negate();
      if (target && !ac.isPlayer) {
        var dist = target.pos.distanceTo(ac.pos);
        var t = dist / (1000 + ac.speed);
        tv.copy(target.pos).addScaledVector(target.vel || UP.clone().multiplyScalar(0), t).sub(ac.pos).normalize();
        dir.lerp(tv, 0.85).normalize();
        var err = (1 - (acc || 0.4)) * 0.03;
        dir.x += (Math.random() - 0.5) * err; dir.y += (Math.random() - 0.5) * err; dir.z += (Math.random() - 0.5) * err; dir.normalize();
      } else {
        dir = this.touchAssist(ac, dir, null);
        dir.x += (Math.random() - 0.5) * 0.004; dir.y += (Math.random() - 0.5) * 0.004; dir.z += (Math.random() - 0.5) * 0.004; dir.normalize();
      }
      var b = { pos: ac.pos.clone().addScaledVector(ac.fwd, ac.radius * 0.6), vel: dir.multiplyScalar(1000).addScaledVector(ac.vel, 1), life: 2.2, owner: ac, side: ac.side, dmg: heavy ? 11 : (ac.spec.gun && /30/.test(ac.spec.gun.name) ? 8 : 5.5), heavy: heavy };
      this.bullets.push(b);
      if (ac.isPlayer || ac.pos.distanceTo(this.camera.position) < 1500) SF.Audio.gun(heavy);
      if (ac.isPlayer) this.stats.rounds++;
    },
    spawnBullet: function (from, dir, speed, side, dmg, owner, life) {
      this.bullets.push({ pos: from.clone(), vel: dir.clone().multiplyScalar(speed), life: life || 2, owner: owner, side: side, dmg: dmg });
    },
    updateBullets: function (dt) {
      var ents = this.entities, n = 0, m4 = new THREE.Matrix4();
      for (var i = this.bullets.length - 1; i >= 0; i--) {
        var b = this.bullets[i];
        b.life -= dt;
        if (b.life <= 0) { this.bullets.splice(i, 1); continue; }
        b.vel.y -= G * dt * 0.5;
        var p0 = tv.copy(b.pos);
        b.pos.addScaledVector(b.vel, dt);
        var hit = false;
        if (b.dmg > 0) {
          for (var k = 0; k < ents.length; k++) {
            var e = ents[k];
            if (!e.alive || e.kind !== 'air' || e.side === b.side || e === b.owner) continue;
            if (segSphere(p0, b.pos, e.pos, e.radius * 0.9 + 3)) {
              e.damage(b.dmg, b.owner, 'Пушка');
              if (b.owner && b.owner.isPlayer) { this.stats.gunHits++; this.markHit(e); }
              this.fx.puff(b.pos, null, 0.3, 1.5, 3, SF.COL.yellow, SF.COL.orange, { fire: 1 });
              hit = true; break;
            }
          }
        }
        // прямое попадание по технике (30-мм бронебойные у штурмовиков — особенно)
        if (!hit && b.dmg > 0 && b.owner && b.owner.kind === 'air') {
          for (var q = 0; q < ents.length; q++) {
            var u = ents[q];
            if (!u.alive || (u.kind !== 'ground' && u.kind !== 'ship') || u.side === b.side || (u.def && u.def.marker)) continue;
            if (Math.abs(u.pos.x - b.pos.x) > 80 || Math.abs(u.pos.z - b.pos.z) > 80) continue;
            if (segSphere(p0, b.pos, tv2.copy(u.pos).setY(u.pos.y + 2), u.radius + 1.5)) {
              var wasA = u.alive; u.damage(b.dmg * (b.heavy ? 2.4 : 1.2), b.owner, 'Пушка');
              if (b.owner.isPlayer) { if (u.side === 'blue') this.onFriendlyFire(u, wasA && !u.alive); else { this.stats.gunHits++; this.markHit(u); } }
              this.fx.puff(b.pos, null, 0.3, 2, 4, SF.COL.yellow, SF.COL.orange, { fire: 1 });
              hit = true; break;
            }
          }
        }
        if (!hit) {
          var gy = this.world.ground(b.pos.x, b.pos.z);
          if (b.pos.y < gy) {
            hit = true;
            if (gy > 1) this.fx.dust(b.pos, b.heavy ? 6 : 3); else this.fx.splash(b.pos, b.heavy ? 6 : 3);
            if (b.dmg > 0) this.areaDamage(b.pos, b.heavy ? 12 : 8, b.dmg * (b.heavy ? 2.2 : 1), b.owner, null, 'Пушка', true);
          }
        }
        if (hit) { this.bullets.splice(i, 1); continue; }
        if (n < 600 && (i % 2 === 0 || this.bullets.length < 200)) {
          tq.setFromUnitVectors(Z, tv2.copy(b.vel).normalize());
          m4.compose(b.pos, tq, tv3.set(1, 1, 1));
          this.tracerMesh.setMatrixAt(n++, m4);
        }
      }
      this.tracerMesh.count = n; this.tracerMesh.instanceMatrix.needsUpdate = true;
    },

    // ---------------- бомбы ----------------
    releaseBomb: function (ac, wid, delay, target) {
      if (!ac.ammo[wid]) return false;
      ac.ammo[wid]--;
      var self = this;
      var def = SF.WEAPONS[wid];
      var go = function () {
        if (!ac.alive && !ac.isPlayer) return;
        var mesh = SF.storeMesh(wid);
        self.scene.add(mesh);
        var pos = ac.pos.clone().addScaledVector(ac.up, -2.5);
        if (ac.mesh.userData.P.bay) { var bz = ac.mesh.userData.P.bay.z; pos.addScaledVector(ac.fwd, bz); }
        var b = { wid: wid, def: def, owner: ac, side: ac.side, pos: pos, vel: ac.vel.clone(), mesh: mesh, t: 0, target: target || null, acc: ac.isPlayer ? ac.mods.bombAcc * (ac.tpod ? 1.3 : 1) : 1 };
        var spread = target && ac.isPlayer ? 0 : 1.2 / (b.acc || 1); b.vel.x += (Math.random() - 0.5) * spread; b.vel.z += (Math.random() - 0.5) * spread;
        if (def.kind === 'cluster') b.cluster = true;
        self.bombs.push(b);
        if (ac.isPlayer) { if (!self.lastBomb || self.lastBomb.ally) self.lastBomb = b; self.stats.bombs++; SF.Audio.release(); if (self.time - (self._bombCall || -99) > 8) { self._bombCall = self.time; self.radio('self', 'bombs'); } }
        else if (self.mission && self.mission.allyBombCam === ac.group && !self.lastBomb && !self.lastBombEnd && !self.allyCamUsed) { b.ally = 1; self.lastBomb = b; self.allyCamUsed = 1; }
      };
      if (delay > 0) setTimeoutGame(this, go, delay); else go();
      return true;
    },
    updateBombs: function (dt) {
      for (var i = this.bombs.length - 1; i >= 0; i--) {
        var b = this.bombs[i];
        b.t += dt;
        var bvo = tv.copy(b.vel);
        b.vel.y -= G * dt;
        b.vel.multiplyScalar(Math.exp(-0.015 * dt));
        if (this.world.wind) b.pos.addScaledVector(this.world.wind, dt * 0.6);
        // управляемые бомбы
        if (b.target && b.target.alive && b.t > (b.owner && b.owner.isPlayer ? 0.3 : 0.8) && (b.def.kind === 'gbomb' || (b.owner && b.owner.isPlayer))) {
          var imp = this.predictImpact(b.pos, b.vel, 1, true);
          var ex = b.target.pos.x + (b.target.vel ? b.target.vel.x * imp.t : 0) - imp.x, ez = b.target.pos.z + (b.target.vel ? b.target.vel.z * imp.t : 0) - imp.z;
          var tt = Math.max(1, imp.t);
          var ax = ex / (tt * tt) * 2.2, az = ez / (tt * tt) * 2.2;
          var amax = b.owner && b.owner.isPlayer ? 40 : 7 * (b.def.glide || 1) * b.acc;
          var al = Math.sqrt(ax * ax + az * az); if (al > amax) { ax *= amax / al; az *= amax / al; }
          b.vel.x += ax * dt; b.vel.z += az * dt;
          if (b.def.glide > 1.5) b.vel.y += G * dt * 0.35; // планирующие
        }
        b.pos.addScaledVector(bvo.add(b.vel), dt * 0.5);
        b.mesh.position.copy(b.pos);
        tq.setFromUnitVectors(Z, tv.copy(b.vel).normalize()); b.mesh.quaternion.copy(tq);
        if (b.t > 1.5 && !b.whistled && b.pos.distanceTo(this.camera.position) < 3000) { b.whistled = 1; SF.Audio.whistle(); }
        // попадание в здание/корабль
        var hitE = null;
        for (var k = 0; k < this.entities.length; k++) {
          var e = this.entities[k];
          if (!e.alive || e.kind === 'air') continue;
          if ((e.def.building || e.kind === 'ship') && Math.abs(b.pos.x - e.pos.x) < e.radius * 0.8 && Math.abs(b.pos.z - e.pos.z) < e.radius * 0.8 && b.pos.y < e.pos.y + (e.kind === 'ship' ? 18 : 14)) { hitE = e; break; }
        }
        var gy = this.world.ground(b.pos.x, b.pos.z);
        if (hitE || b.pos.y < gy) {
          if (b.pos.y < gy) b.pos.y = gy;
          var bhit = this.bombExplode(b, hitE);
          this.scene.remove(b.mesh); this.bombs.splice(i, 1);
          if (this.lastBomb === b) {
            this.lastBombEnd = { pos: b.pos.clone(), t: 3, hit: bhit };
            // следующая бомба серии подхватывает камеру
            var nb = null; for (var q = this.bombs.length - 1; q >= 0; q--) if (this.bombs[q].owner === b.owner) { nb = this.bombs[q]; break; }
            this.lastBomb = nb; if (nb) this.lastBombEnd.t = 0.01;
          }
        }
      }
    },
    bombExplode: function (b, direct) {
      var d = b.def;
      var water = b.pos.y < 1.5 && !direct;
      if (b.cluster) {
        for (var k = 0; k < 14; k++) {
          var p = b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * d.radius * 1.4, 0, (Math.random() - 0.5) * d.radius * 1.4));
          p.y = this.world.ground(p.x, p.z);
          this.fx.explosion(p, 7, { ground: !water, water: water, silent: k > 1, debris: 1 });
        }
      } else this.fx.explosion(b.pos, Math.min(60, 12 + d.radius * 0.35), { ground: !water, water: water, debris: 8 });
      var hit = this.areaDamage(b.pos, d.radius, d.dmg, b.owner, direct, d.name, false, d.bunker);
      if (b.owner && b.owner.isPlayer) {
        if (hit) { this.stats.bombHits++; }
        this.stats.bombImpacts++;
        if (this.onBombImpact) this.onBombImpact(b.pos, hit);
      }
      return hit;
    },
    // урон по площади: возвращает true, если поражена вражеская цель
    areaDamage: function (pos, radius, dmg, owner, direct, cause, gunOnly, bunker) {
      var hitEnemy = false, ownerSide = owner ? owner.side : null;
      for (var k = 0; k < this.entities.length; k++) {
        var e = this.entities[k];
        if (!e.alive) continue;
        if (e.kind === 'air' && (gunOnly || e.altitude() > 40)) continue;
        if (e.def && e.def.marker) continue;
        var dd = e.pos.distanceTo(pos) - e.radius * 0.6;
        if (e === direct) dd = 0;
        if (dd > radius) continue;
        var f = Math.max(0.15, 1 - Math.max(0, dd) / radius);
        var dm = dmg * f;
        if (e.def && e.def.hard && !bunker) dm *= 0.35;
        if (bunker && e.def && e.def.hard) dm *= 2.5;
        var wasAlive = e.alive;
        e.damage(dm, owner, cause);
        if (owner && owner.isPlayer) {
          if (e.side === ownerSide) this.onFriendlyFire(e, wasAlive && !e.alive);
          else { hitEnemy = true; this.markHit(e); }
        }
      }
      return hitEnemy;
    },
    // прогноз точки падения (баллистика)
    predictImpact: function (pos, vel, acc, quick) {
      var p = tv3.copy(pos), v = tv2.copy(vel), t = 0, dt = quick ? 0.2 : 0.1;
      var px = p.x, py = p.y, pz = p.z, vx = v.x, vy = v.y, vz = v.z;
      var w = this.world.wind || { x: 0, z: 0 };
      for (var i = 0; i < 400; i++) {
        var k = Math.exp(-0.015 * dt), ox = vx, oy = vy, oz = vz;
        vy -= G * dt; vx *= k; vy *= k; vz *= k;
        px += ((ox + vx) * 0.5 + w.x * 0.6) * dt; py += (oy + vy) * 0.5 * dt; pz += ((oz + vz) * 0.5 + w.z * 0.6) * dt; t += dt;
        var gy = this.world.ground(px, pz);
        if (py <= gy) { return { x: px, y: gy, z: pz, t: t }; }
      }
      return { x: px, y: this.world.ground(px, pz), z: pz, t: t };
    },

    // точка встречи пушечных снарядов (rk=null) или НАР с землёй
    directImpact: function (ac, rk) {
      var sp = rk ? rk.speed : 1000, gk = rk ? 0.6 : 0.5;
      var vx = ac.fwd.x * sp + ac.vel.x, vy = ac.fwd.y * sp + ac.vel.y - (rk ? 0.005 * sp : 0), vz = ac.fwd.z * sp + ac.vel.z;
      var x = ac.pos.x, y = ac.pos.y, z = ac.pos.z;
      for (var t = 0; t < 6; t += 0.04) {
        vy -= G * gk * 0.04; x += vx * 0.04; y += vy * 0.04; z += vz * 0.04;
        var gy = this.world.ground(x, z);
        if (y <= gy) return { x: x, y: gy, z: z, t: t, d: Math.hypot(x - ac.pos.x, y - ac.pos.y, z - ac.pos.z) };
      }
      return null;
    },
    nearestEnemyGroundTo: function (p, r) {
      var best = null, bd = r * r;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || (e.kind !== 'ground' && e.kind !== 'ship') || e.side === 'blue' || e.side === 'neutral' || e.def.marker) continue;
        var dx = e.pos.x - p.x, dz = e.pos.z - p.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = e; }
      }
      return best;
    },
    // помощь прицеливания на сенсорном управлении: снаряды «доворачивают» к цели рядом с точкой падения
    touchAssist: function (ac, dir, rk) {
      if (!ac.isPlayer || !SF.HUD.touch) return dir;
      var imp = this.directImpact(ac, rk); if (!imp) return dir;
      var e = this.nearestEnemyGroundTo(imp, rk ? 40 : 28); if (!e) return dir;
      // сдвигаем направление на величину промаха, видимую из кабины
      var off = tv3.set(e.pos.x - imp.x, e.pos.y - imp.y, e.pos.z - imp.z).multiplyScalar(1 / Math.max(300, imp.d));
      return dir.clone().add(off.multiplyScalar(0.85)).normalize();
    },
    // ---------------- НАР ----------------
    fireRockets: function (ac, wid) {
      var def = SF.WEAPONS[wid];
      if (!ac.ammo[wid]) return;
      ac.ammo[wid]--;
      var n = Math.min(def.salvo, 6), base = this.touchAssist(ac, ac.fwd.clone(), def);
      for (var i = 0; i < n; i++) {
        var dir = base.clone(); dir.x += (Math.random() - 0.5) * 0.02; dir.y += (Math.random() - 0.5) * 0.02 - 0.005; dir.z += (Math.random() - 0.5) * 0.02; dir.normalize();
        var r = { def: def, owner: ac, side: ac.side, pos: ac.pos.clone().addScaledVector(ac.up, -2).addScaledVector(dir, i * 6), vel: dir.multiplyScalar(def.speed).addScaledVector(ac.vel, 1), t: 0 };
        r.mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.8, 5), SF.mats().missile); r.mesh.rotation.order = 'YXZ';
        this.scene.add(r.mesh);
        this.rockets.push(r);
      }
      SF.Audio.missile();
      if (ac.isPlayer) this.stats.shots++;
    },
    updateRockets: function (dt) {
      for (var i = this.rockets.length - 1; i >= 0; i--) {
        var r = this.rockets[i]; r.t += dt;
        r.vel.y -= G * dt * 0.6;
        r.pos.addScaledVector(r.vel, dt);
        r.mesh.position.copy(r.pos); tq.setFromUnitVectors(UP, tv.copy(r.vel).normalize()); r.mesh.quaternion.copy(tq);
        if (Math.random() < 0.5) this.fx.trail(r.pos, 1, SF.COL.white, 1);
        var gy = this.world.ground(r.pos.x, r.pos.z);
        if (r.pos.y < gy || r.t > 6) {
          r.pos.y = Math.max(r.pos.y, gy);
          this.fx.explosion(r.pos, 8, { ground: gy > 1, water: gy <= 1, silent: Math.random() < 0.6, debris: 2 });
          var h = this.areaDamage(r.pos, r.def.radius, r.def.dmg, r.owner, null, r.def.name);
          if (r.owner.isPlayer && h) this.stats.hits++;
          this.scene.remove(r.mesh); this.rockets.splice(i, 1);
        }
      }
    },

    // ---------------- снаряды (ганшип, артиллерия) ----------------
    fireShell: function (from, to, speed, def, owner) {
      var dir = to.clone().sub(from); var dist = dir.length(); dir.normalize();
      var s = { pos: from.clone(), dir: dir, speed: speed, left: dist, def: def, owner: owner, side: owner.side };
      s.mesh = new THREE.Mesh(new THREE.SphereGeometry(def.radius > 20 ? 0.9 : 0.4, 4, 3), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      this.scene.add(s.mesh); this.shells.push(s);
    },
    updateShells: function (dt) {
      for (var i = this.shells.length - 1; i >= 0; i--) {
        var s = this.shells[i];
        var st = s.speed * dt; s.left -= st; s.pos.addScaledVector(s.dir, st); s.mesh.position.copy(s.pos);
        if (s.left <= 0) {
          var gy = this.world.ground(s.pos.x, s.pos.z);
          this.fx.explosion(s.pos, s.def.radius > 20 ? 16 : 5, { ground: gy > 1, water: gy <= 1, silent: s.def.radius < 20 && Math.random() < 0.7, debris: s.def.radius > 20 ? 5 : 0 });
          var h = this.areaDamage(s.pos, s.def.radius, s.def.dmg, s.owner, null, s.def.name);
          if (s.owner && s.owner.isPlayer) { this.stats.shots++; if (h) this.stats.hits++; }
          this.scene.remove(s.mesh); this.shells.splice(i, 1);
        }
      }
    },

    // ---------------- ПВО ----------------
    samTarget: function (unit, range) {
      var best = null, bd = 1e12;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || e.kind !== 'air' || e.side === unit.side || e.side === 'neutral' || e.isMissileTarget) continue;
        var det = range * Math.sqrt(Math.max(0.01, e.rcs || 1)) * (1 - Math.min(0.6, SF.ecmOf(e)));
        det = Math.min(range, det);
        var d = e.pos.distanceTo(unit.pos);
        if (d > det) continue;
        var alt = e.pos.y - this.world.ground(e.pos.x, e.pos.z);
        if (alt < 60 && d > 3500) continue; // ниже радиогоризонта
        if (alt < 120 && d > 6000) continue; // отражения от земли: на бреющем РЛС не держит цель
        if (alt < 300 && d > det * 0.6) continue;
        if (!this.los(tv.copy(unit.pos).setY(unit.pos.y + 10), e.pos)) continue; // рельеф закрывает цель
        if (this.missilesOn(e) >= 2) continue;
        var score = d * (e.isPlayer ? 0.8 : 1);
        if (score < bd) { bd = score; best = e; }
      }
      return best;
    },
    missilesOn: function (e) { var n = 0; for (var i = 0; i < this.missiles.length; i++) if (this.missiles[i].alive && this.missiles[i].target === e) n++; return n; },
    nearestEnemyAirTo: function (unit, range, maxAlt) {
      var best = null, bd = range * range;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || e.kind !== 'air' || e.side === unit.side || e.side === 'neutral') continue;
        if (e.pos.y - unit.pos.y > maxAlt) continue;
        var d = e.pos.distanceToSquared(unit.pos);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    },
    flakAt: function (unit, tgt, dmg) {
      unit.lastFireT = this.time;
      var dist = tgt.pos.distanceTo(unit.pos);
      var tt = dist / 900;
      var lead = tgt.pos.clone().addScaledVector(tgt.vel, tt);
      var from = unit.pos.clone(); from.y += 4;
      var err = 35 + dist * 0.02 - (this.difficulty - 1) * 20;
      for (var k = 0; k < 3; k++) {
        var aim = lead.clone().add(new THREE.Vector3((Math.random() - 0.5) * err * 2, (Math.random() - 0.5) * err * 2, (Math.random() - 0.5) * err * 2));
        var dir = aim.sub(from).normalize();
        this.spawnBullet(from, dir, 900, unit.side, dmg * 0.4, unit, tt + 0.2);
      }
      if (Math.random() < 0.5) {
        var burst = lead.clone().add(new THREE.Vector3((Math.random() - 0.5) * err * 2.5, (Math.random() - 0.5) * err * 2.5, (Math.random() - 0.5) * err * 2.5));
        var self = this;
        setTimeoutGame(this, function () {
          self.fx.flak(burst);
          if (tgt.alive && tgt.pos.distanceTo(burst) < 45) { tgt.damage(dmg, unit, 'Зенитный огонь'); if (tgt.isPlayer) self.flakHit(); }
        }, tt);
      }
    },
    ciwsAgainstMissiles: function (unit, r) {
      for (var i = 0; i < this.missiles.length; i++) {
        var m = this.missiles[i];
        if (!m.alive || m.side === unit.side || !m.target) continue;
        if (m.target !== unit && m.target.side !== unit.side) continue;
        var d = m.pos.distanceTo(unit.pos);
        if (d < r) {
          var dir = m.pos.clone().sub(unit.pos).normalize();
          this.spawnBullet(unit.pos.clone().setY(unit.pos.y + 20), dir, 1100, unit.side, 0, unit, 1.5);
          if (Math.random() < (m.def.speed > 600 ? 0.12 : 0.3)) { this.missileDetonate(m, null); if (m.owner && m.owner.isPlayer) this.hint('Ракета сбита ПВО корабля'); }
        }
      }
      // крылатые ракеты-цели
      for (var j = 0; j < this.entities.length; j++) {
        var e = this.entities[j];
        if (!e.alive || !e.isMissileTarget || e.side === unit.side) continue;
        if (e.pos.distanceTo(unit.pos) < r && Math.random() < 0.08) { e.damage(999, unit, 'ЗАК'); }
      }
    },
    nearestEnemyGround: function (u, range, ships) {
      var best = null, bd = range * range;
      for (var i = 0; i < this.entities.length; i++) {
        var e = this.entities[i];
        if (!e.alive || !(e.kind === 'ground' || ships && e.kind === 'ship') || e.side === u.side || e.side === 'neutral' || e.def.marker) continue;
        if (u.kind === 'ship' && e.kind === 'ground' && !SF.GFIRE[u.type]) continue;
        var d = e.pos.distanceToSquared(u.pos); if (d < bd) { bd = d; best = e; }
      }
      return best;
    },
    groundShot: function (a, b, splash) {
      if (splash >= 2) {
        // артиллерия: вспышка у орудия и разрыв у цели через время полёта
        var dc = a.pos.distanceTo(this.camera.position), db = b.pos.distanceTo(this.camera.position);
        if (dc < 9000) this.fx.explosion(a.pos.clone().setY(a.pos.y + 4), 3, { silent: 1, debris: 0 });
        if (db < 9000) { var bp = b.pos.clone(), sz = splash >= 3 ? 9 : 7, self = this, wat = b.kind === 'ship'; setTimeoutGame(this, function () { for (var k = 0; k < (splash >= 3 ? 4 : 1); k++) self.fx.explosion(bp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 70, 1, (Math.random() - 0.5) * 70)), sz, { ground: !wat, water: wat, silent: db > 2500, debris: 0 }); }, Math.min(8, a.pos.distanceTo(b.pos) / 500)); }
        return;
      }
      if (a.pos.distanceTo(this.camera.position) > 6000) return;
      var from = a.pos.clone(); from.y += 2;
      var dir = b.pos.clone().setY(b.pos.y + 1).sub(from); var len = dir.length(); dir.normalize();
      for (var k = 0; k < 3; k++) this.spawnBullet(from, dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.03, 0.01, (Math.random() - 0.5) * 0.03)).normalize(), 700, a.side, 0, a, len / 700);
      if (a.type === 'artillery' || a.type === 'tank') setTimeoutGame(this, function () { SF.Game.fx.explosion(b.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 30, 1, (Math.random() - 0.5) * 30)), 6, { ground: 1, silent: 1, debris: 0 }); }, len / 700);
    }
  });

  function segSphere(a, b, c, r) {
    var abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    var acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
    var ab2 = abx * abx + aby * aby + abz * abz;
    var t = ab2 > 0 ? (acx * abx + acy * aby + acz * abz) / ab2 : 0;
    t = Math.max(0, Math.min(1, t));
    var dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
    return dx * dx + dy * dy + dz * dz < r * r;
  }
  // таймеры в игровом времени (учитывают паузу)
  function setTimeoutGame(game, fn, delay) { game.timers.push({ t: delay, fn: fn }); }
  SF.setTimeoutGame = setTimeoutGame;
})();
