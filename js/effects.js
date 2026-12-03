// SKYFRONT — визуальные эффекты: дым, огонь, взрывы, вспышки, трассеры.
var SF = window.SF || (window.SF = {});

(function () {
  function Pool(scene, max, material, geo) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.p = [];
  }
  Pool.prototype.add = function (o) { if (this.p.length >= this.max) this.p.shift(); this.p.push(o); };

  SF.Effects = function (scene, quality) {
    this.scene = scene;
    this.q = quality === 'low' ? 0.5 : quality === 'high' ? 1.3 : 1;
    var ico = new THREE.IcosahedronGeometry(1, 0);
    this.smoke = new Pool(scene, Math.floor(2200 * this.q), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), ico);
    this.fire = new Pool(scene, Math.floor(900 * this.q), new THREE.MeshBasicMaterial({ color: 0xffffff }), ico);
    this.debrisPool = new Pool(scene, 300, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), new THREE.TetrahedronGeometry(1, 0));
    this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    this.flash = new THREE.PointLight(0xffaa55, 0, 1500, 2);
    scene.add(this.flash);
    this.flashT = 0;
    this.shake = 0;
    this.parachutes = [];
  };
  var P = SF.Effects.prototype;

  // базовая частица: {x,y,z, vx,vy,vz, t, life, s0, s1, c0(Color), c1, drag, rise}
  P.puff = function (pos, vel, life, s0, s1, c0, c1, opt) {
    opt = opt || {};
    var o = { x: pos.x, y: pos.y, z: pos.z, vx: vel ? vel.x : 0, vy: vel ? vel.y : 0, vz: vel ? vel.z : 0, t: 0, life: life, s0: s0, s1: s1, c0: c0, c1: c1 || c0, drag: opt.drag != null ? opt.drag : 0.6, rise: opt.rise || 0, rot: Math.random() * 6 };
    (opt.fire ? this.fire : this.smoke).add(o);
  };
  var C = function (h) { return new THREE.Color(h); };
  var COL = { white: C(0xf4f4f4), gray: C(0x9a9a9a), dark: C(0x3a3a3a), black: C(0x1c1c1c), orange: C(0xff8a1a), yellow: C(0xffe066), red: C(0xd8421a), sand: C(0xc9b38a), water: C(0xe8f6ff), flak: C(0x2e2e2e) };
  SF.COL = COL;

  P.explosion = function (pos, size, opt) {
    opt = opt || {};
    size = size || 10;
    var n = Math.min(30, Math.floor((8 + size * 0.6) * this.q));
    var water = opt.water;
    for (var i = 0; i < n; i++) {
      var d = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(size * (0.8 + Math.random() * 2.2));
      if (!water) this.puff(pos, d, 0.5 + Math.random() * 0.6, size * 0.4, size * (0.9 + Math.random() * 0.6), COL.yellow, COL.red, { fire: 1, drag: 2.5 });
      this.puff(pos, d.clone().multiplyScalar(0.6), 2.5 + Math.random() * 3, size * 0.5, size * (1.4 + Math.random()), water ? COL.water : (opt.ground ? COL.sand : COL.gray), water ? COL.white : COL.dark, { drag: 1.5, rise: water ? -2 : 4 });
    }
    if (water) {
      for (var w = 0; w < 10; w++) this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 6, size * (2 + Math.random() * 3), (Math.random() - 0.5) * 6), 1.6 + Math.random(), size * 0.5, size * 0.9, COL.water, COL.white, { drag: 0.2, rise: -14 });
    }
    // обломки
    var dn = opt.debris || Math.floor(size / 2);
    for (var k = 0; k < Math.min(dn, 14); k++) {
      this.debrisPool.add({ x: pos.x, y: pos.y, z: pos.z, vx: (Math.random() - 0.5) * size * 6, vy: Math.random() * size * 5, vz: (Math.random() - 0.5) * size * 6, t: 0, life: 3 + Math.random() * 2, s0: size * 0.12, s1: size * 0.1, c0: opt.debrisCol || COL.dark, c1: COL.black, drag: 0.1, rise: -30, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 10 });
    }
    this.flash.position.copy(pos); this.flash.intensity = Math.min(6, size * 0.4); this.flash.distance = size * 120; this.flashT = 0.25;
    if (SF.Audio && !opt.silent) SF.Audio.explosion(pos, size);
    if (SF.Game && SF.Game.camera) {
      var dist = SF.Game.camera.position.distanceTo(pos);
      this.shake = Math.max(this.shake, Math.min(1.5, size * 30 / Math.max(50, dist)));
    }
  };
  P.flak = function (pos) {
    for (var i = 0; i < 4; i++) this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10), 2.5, 6, 18, COL.flak, COL.dark, { drag: 1.2 });
    this.puff(pos, null, 0.18, 5, 12, COL.yellow, COL.orange, { fire: 1 });
  };
  P.trail = function (pos, size, col, life) {
    this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), life || 2.2, size * 0.5, size * 2, col || COL.white, COL.gray, { drag: 0.8 });
  };
  P.fireTrail = function (pos, size) {
    this.puff(pos, null, 0.25, size, size * 0.4, COL.yellow, COL.orange, { fire: 1 });
  };
  P.dust = function (pos, size) {
    for (var i = 0; i < 3; i++) this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 8, 6 + Math.random() * 6, (Math.random() - 0.5) * 8), 1.2, size * 0.4, size, COL.sand, COL.gray, { drag: 1.5 });
  };
  P.splash = function (pos, size) {
    for (var i = 0; i < 3; i++) this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * 5, 10 + Math.random() * 8, (Math.random() - 0.5) * 5), 1.0, size * 0.3, size * 0.8, COL.water, COL.white, { drag: 0.3, rise: -15 });
  };
  P.flare = function (pos, vel) {
    this.puff(pos, vel, 2.5, 3, 1.5, COL.white, COL.yellow, { fire: 1, drag: 0.4, rise: -8 });
  };

  P.parachute = function (pos, vel, cargo) {
    var g = new THREE.Group();
    var can = new THREE.Mesh(new THREE.SphereGeometry(cargo ? 9 : 5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: cargo ? 0x8a8f5a : 0xe8e2d0, flatShading: true, side: THREE.DoubleSide }));
    can.position.y = cargo ? 14 : 8; g.add(can);
    var load = new THREE.Mesh(new THREE.BoxGeometry(cargo ? 3 : 0.8, cargo ? 2 : 1.6, cargo ? 4 : 0.6), new THREE.MeshLambertMaterial({ color: cargo ? 0x6b5d45 : 0x55603f }));
    g.add(load);
    g.position.copy(pos); this.scene.add(g);
    var p = { g: g, vel: vel.clone(), cargo: cargo, t: 0, landed: false };
    this.parachutes.push(p);
    return p;
  };

  P.update = function (dt, world) {
    var self = this;
    [this.smoke, this.fire, this.debrisPool].forEach(function (pool) {
      var arr = pool.p, n = 0;
      for (var i = arr.length - 1; i >= 0; i--) {
        var o = arr[i]; o.t += dt;
        if (o.t >= o.life) { arr.splice(i, 1); continue; }
      }
      for (var i = 0; i < arr.length; i++) {
        var o = arr[i];
        var k = Math.exp(-o.drag * dt);
        o.vx *= k; o.vz *= k; o.vy = o.vy * k + o.rise * dt;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        if (pool === self.debrisPool && world) { var gy = world.ground(o.x, o.z); if (o.y < gy) { o.y = gy; o.vx *= 0.3; o.vz *= 0.3; o.vy = 0; } o.rot += (o.spin || 0) * dt; }
        var f = o.t / o.life;
        var sz = o.s0 + (o.s1 - o.s0) * Math.sqrt(f);
        if (pool !== self.debrisPool && f > 0.7) sz *= (1 - f) / 0.3;
        self.v.set(o.x, o.y, o.z); self.s.set(sz, sz, sz);
        self.q4.setFromAxisAngle(AX, o.rot);
        self.m4.compose(self.v, self.q4, self.s);
        pool.mesh.setMatrixAt(n, self.m4);
        self.c.copy(o.c0).lerp(o.c1, f);
        pool.mesh.instanceColor.setXYZ(n, self.c.r, self.c.g, self.c.b);
        n++;
      }
      pool.mesh.count = n;
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.mesh.instanceColor.needsUpdate = true;
    });
    if (this.flashT > 0) { this.flashT -= dt; this.flash.intensity *= 0.85; if (this.flashT <= 0) this.flash.intensity = 0; }
    this.shake *= Math.exp(-4 * dt);
    for (var i = this.parachutes.length - 1; i >= 0; i--) {
      var pc = this.parachutes[i]; pc.t += dt;
      if (!pc.landed) {
        pc.vel.multiplyScalar(Math.exp(-1.5 * dt)); pc.vel.y = Math.max(-7, pc.vel.y - 9.8 * dt);
        pc.g.position.addScaledVector(pc.vel, dt);
        var gy = world ? world.ground(pc.g.position.x, pc.g.position.z) : 0;
        if (pc.g.position.y < gy + 1) { pc.g.position.y = gy + 1; pc.landed = true; pc.landT = pc.t; if (pc.onLand) pc.onLand(pc); }
      } else if (pc.t - pc.landT > 20) { this.scene.remove(pc.g); this.parachutes.splice(i, 1); }
    }
  };
  var AX = new THREE.Vector3(0.3, 1, 0.2).normalize();
})();
