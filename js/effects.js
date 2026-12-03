// SKYFRONT — визуальные эффекты: дым, огонь, взрывы, вспышки, трассеры.
var SF = window.SF || (window.SF = {});

(function () {
  // мягкие частицы дыма/огня: плоскость, всегда повёрнутая к камере, с размытой маской и прозрачностью
  var SOFT_TEX = null;
  function softTex() {
    if (SOFT_TEX) return SOFT_TEX;
    var S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; var c = cv.getContext('2d');
    var seed = 5, r = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i < 18; i++) {
      var x = S / 2 + (r() - 0.5) * S * 0.36, y = S / 2 + (r() - 0.5) * S * 0.36, rr = S * (0.16 + r() * 0.2);
      var g = c.createRadialGradient(x, y, 0, x, y, rr); g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(0, 0, S, S);
    }
    var im = c.getImageData(0, 0, S, S), d = im.data;
    for (var p = 0; p < d.length; p += 4) { var px = (p / 4) % S, py = Math.floor(p / 4 / S), q = Math.hypot(px - S / 2, py - S / 2) / (S / 2); d[p + 3] = Math.min(255, d[p + 3] * 1.5) * Math.max(0, 1 - q * q); }
    c.putImageData(im, 0, 0);
    SOFT_TEX = new THREE.CanvasTexture(cv); return SOFT_TEX;
  }
  var SOFT_VS = '#include <common>\n#include <fog_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n' +
    'attribute vec2 iAR; varying vec2 vUv; varying vec3 vCol; varying float vA;\n' +
    'void main(){ vUv = uv; vA = iAR.x; vCol = instanceColor;' +
    ' vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float sc = length(instanceMatrix[0].xyz);' +
    ' float r = iAR.y; mvPosition.xy += mat2(cos(r), -sin(r), sin(r), cos(r)) * position.xy * sc * 2.7;' +
    ' gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n#include <fog_vertex>\n}';
  var SOFT_FS = '#include <common>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n' +
    'uniform sampler2D map; uniform float lightK; uniform float fireK; varying vec2 vUv; varying vec3 vCol; varying float vA;\n' +
    'void main(){\n#include <logdepthbuf_fragment>\n float a = texture2D(map, vUv).a * vA; if (a < 0.008) discard;' +
    ' vec3 col = fireK > 0.5 ? vCol * (0.4 + 1.2 * a) * a : vCol * lightK * mix(0.72, 1.12, vUv.y);' +
    ' gl_FragColor = vec4(col, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';
  function softMat(fire, lightK) {
    return new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, lightK: { value: lightK }, fireK: { value: fire ? 1 : 0 } }]),
      vertexShader: SOFT_VS, fragmentShader: SOFT_FS, transparent: true, depthWrite: false, fog: !fire,
      blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending
    });
  }
  function Pool(scene, max, material, geo) {
    this.max = max;
    if (material.isShaderMaterial) {
      material.uniforms.map.value = softTex();
      geo = new THREE.PlaneGeometry(1, 1);
      this.ar = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); this.ar.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('iAR', this.ar); this.soft = true;
    }
    this.mesh = new THREE.InstancedMesh(geo, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.p = [];
  }
  Pool.prototype.add = function (o) { if (this.p.length >= this.max) this.p.shift(); this.p.push(o); };

  SF.softTex = softTex;

  // ===== конденсационные жгуты с законцовок крыла (на перегрузке) =====
  var VX_VS = '#include <common>\n#include <fog_pars_vertex>\n#include <logdepthbuf_pars_vertex>\nattribute float va; attribute float vs; varying float vA; varying float vS;\n' +
    'void main(){ vA = va; vS = vs; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n#include <fog_vertex>\n}';
  var VX_FS = '#include <common>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 col; varying float vA; varying float vS;\n' +
    'void main(){\n#include <logdepthbuf_fragment>\n float e = 1.0 - abs(vS); float a = vA * e * e; if (a < 0.004) discard; gl_FragColor = vec4(col, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}';
  SF.Vortex = function (scene) {
    var N = this.N = 56;
    this.samples = [];
    var geo = new THREE.BufferGeometry(), V = 2 * N * 2;
    this.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage);
    this.al = new THREE.BufferAttribute(new Float32Array(V), 1); this.al.setUsage(THREE.DynamicDrawUsage);
    var sd = new Float32Array(V); for (var i = 0; i < V; i++) sd[i] = i % 2 ? 1 : -1;
    geo.setAttribute('position', this.pos); geo.setAttribute('va', this.al); geo.setAttribute('vs', new THREE.BufferAttribute(sd, 1));
    var idx = [];
    for (var side = 0; side < 2; side++) for (var j = 0; j < N - 1; j++) { var b = (side * N + j) * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { col: { value: new THREE.Color(0xf4f8ff) } }]), vertexShader: VX_VS, fragmentShader: VX_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
    this.acc = 0;
  };
  var vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  SF.Vortex.prototype.update = function (p, dt, cam) {
    var P = p.mesh && p.mesh.userData.P, w = P && P.wing;
    var S = this.samples;
    for (var i = S.length - 1; i >= 0; i--) { S[i].t += dt; if (S[i].t > 1.4) S.splice(i, 1); }
    var k = 0;
    if (w && p.alive && !p.grounded && !p.dead) {
      var AE = SF.AERO && (SF.AERO[p.spec.cls] || SF.AERO.def), aS = AE ? AE.aS : 0.4;
      var hum = Math.max(0.35, 1 - Math.max(0, p.pos.y) / 9000);
      k = Math.max(0, Math.min(1, (p.g - 3.2) / 4)) * 0.8 + Math.max(0, Math.min(1, ((p.alpha || 0) / aS - 0.5) / 0.4)) * 0.5;
      k *= hum * Math.min(1, Math.max(0, (p.speed - p.stallU) / p.stallU));
    }
    this.acc += dt;
    if (this.acc >= 0.02) {
      this.acc = 0;
      if (k > 0.03 || (S.length && S[S.length - 1].a > 0.03)) {
        var sx = w.o.x + w.s, sy = w.o.y + w.s * Math.tan((w.d || 0) * Math.PI / 180), sz = w.o.z - w.sw - w.t * 0.3;
        S.push({ L: vA.set(sx, sy, sz).applyQuaternion(p.q).add(p.pos).clone(), R: vA.set(-sx, sy, sz).applyQuaternion(p.q).add(p.pos).clone(), a: Math.min(0.55, k * 0.6), t: 0 });
        if (S.length > this.N) S.shift();
      }
    }
    var n = Math.min(S.length, this.N), pa = this.pos.array, aa = this.al.array, cp = cam.position, width = Math.max(0.12, (p.radius || 8) * 0.012);
    for (var side = 0; side < 2; side++) {
      for (var j = 0; j < this.N; j++) {
        var b = (side * this.N + j) * 2;
        if (j >= n) { aa[b] = aa[b + 1] = 0; if (n) { var q0 = S[n - 1][side ? 'R' : 'L']; pa.set([q0.x, q0.y, q0.z, q0.x, q0.y, q0.z], b * 3); } continue; }
        var sm = S[n - 1 - j], pt = side ? sm.R : sm.L, nx = S[Math.max(0, n - 2 - j)], pn = (j < n - 1 ? (side ? nx.R : nx.L) : pt);
        vB.subVectors(j < n - 1 ? pn : pt, pt); if (vB.lengthSq() < 1e-6) vB.copy(p.fwd);
        vC.subVectors(cp, pt); vB.cross(vC); var l = vB.length(); if (l > 1e-6) vB.multiplyScalar(width * (1 + sm.t * 2.5) / l);
        pa[b * 3] = pt.x + vB.x; pa[b * 3 + 1] = pt.y + vB.y; pa[b * 3 + 2] = pt.z + vB.z;
        pa[b * 3 + 3] = pt.x - vB.x; pa[b * 3 + 4] = pt.y - vB.y; pa[b * 3 + 5] = pt.z - vB.z;
        var fade = sm.a * Math.max(0, 1 - sm.t / 1.4) * Math.min(1, j / 2 + 0.3);
        aa[b] = aa[b + 1] = fade;
      }
    }
    this.pos.needsUpdate = true; this.al.needsUpdate = true;
    this.mesh.visible = n > 1;
  };

  // ===== пар над крылом на больших углах атаки (облачко «сидит» на крыле) =====
  SF.wingVapor = function (p, dt) {
    var P = p.mesh && p.mesh.userData.P, w = P && P.wing; if (!w) return;
    var ud = p.mesh.userData;
    if (!ud.vapor) {
      var mat = new THREE.MeshBasicMaterial({ map: softTex(), color: 0xf6f9ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: true });
      ud.vapor = [];
      [1, -1].forEach(function (s) {
        var c = (w.r + w.t) / 2, m = new THREE.Mesh(new THREE.PlaneGeometry(w.s * 0.85, c * 1.1), mat);
        m.rotation.x = -Math.PI / 2; m.position.set(s * (w.o.x + w.s * 0.48), w.o.y + w.th * 0.5 + 0.25 + w.s * 0.48 * Math.tan((w.d || 0) * Math.PI / 180), w.o.z - w.sw * 0.48 - c * 0.15);
        m.renderOrder = 3; m.userData.base = m.position.y;
        p.mesh.add(m); ud.vapor.push(m);
      });
      ud.vaporMat = mat;
    }
    var AE = SF.AERO && (SF.AERO[p.spec.cls] || SF.AERO.def), aS = AE ? AE.aS : 0.4;
    var hum = Math.max(0.3, 1 - Math.max(0, p.pos.y) / 8000);
    var k = Math.max(0, Math.min(1, ((p.alpha || 0) / aS - 0.45) / 0.4)) * Math.min(1, Math.max(0, (p.speed / p.vmaxU - 0.25) / 0.25)) * hum;
    if (!p.alive || p.grounded) k = 0;
    var o = ud.vaporMat.opacity; o += (k * 0.75 - o) * Math.min(1, dt * 8);
    ud.vaporMat.opacity = o * (0.85 + Math.random() * 0.3);
    ud.vapor.forEach(function (m) { m.visible = o > 0.01; var f = 0.9 + Math.random() * 0.2; m.scale.set(f, 0.8 + o * 0.5 * f, 1); m.position.y = m.userData.base + o * 0.3; });
  };

  SF.Effects = function (scene, quality) {
    this.scene = scene;
    this.q = (quality === 'low' ? 0.5 : quality === 'high' ? 1.3 : 1) * (SF.isMobile ? 0.75 : 1);
    var ico = new THREE.IcosahedronGeometry(1, 0);
    var W = SF.Game && SF.Game.world && SF.Game.world.time, lk = W ? Math.min(1.05, 0.3 + W.light * 0.75) : 1;
    this.smoke = new Pool(scene, Math.floor(2200 * this.q), softMat(false, lk), ico);
    this.fire = new Pool(scene, Math.floor(900 * this.q), softMat(true, 1), ico);
    this.smoke.mesh.renderOrder = 3; this.fire.mesh.renderOrder = 4;
    this.debrisPool = new Pool(scene, 300, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), new THREE.TetrahedronGeometry(1, 0));
    this.m4 = new THREE.Matrix4(); this.q4 = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
    this.flash = new THREE.PointLight(0xffaa55, 0, 1500, 2);
    scene.add(this.flash);
    this.flashT = 0;
    this.shake = 0;
    this.parachutes = [];
    this.columns = [];
    this.wrecks = [];
    this.rings = []; this.ringI = 0;
    for (var r = 0; r < 6; r++) {
      var rm = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
      rm.rotation.x = -Math.PI / 2; rm.visible = false; rm.userData.t = 9; scene.add(rm); this.rings.push(rm);
    }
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
    // огненный шар и ударная волна, у крупных — столб дыма
    if (!water) for (var fb = 0; fb < Math.min(4, 1 + size / 8); fb++) this.puff(pos, new THREE.Vector3((Math.random() - 0.5) * size, size * (0.5 + Math.random()), (Math.random() - 0.5) * size), 0.7 + Math.random() * 0.4, size * 0.8, size * 1.8, COL.yellow, COL.red, { fire: 1, drag: 2 });
    if (size >= 8 && (opt.ground || water)) this.ring(pos, size, water);
    if (size >= 14 && opt.ground) this.columns.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, life: 6 + size * 0.25, s: size });
    this.flash.position.copy(pos); this.flash.intensity = Math.min(6, size * 0.4); this.flash.distance = size * 120; this.flashT = 0.25;
    if (SF.Audio && !opt.silent) SF.Audio.explosion(pos, size);
    if (SF.Game && SF.Game.camera) {
      var dist = SF.Game.camera.position.distanceTo(pos);
      this.shake = Math.max(this.shake, Math.min(1.5, size * 30 / Math.max(50, dist)));
    }
  };
  P.ring = function (pos, size, water) {
    var m = this.rings[this.ringI++ % this.rings.length];
    m.position.set(pos.x, pos.y + 1.5, pos.z); m.userData.t = 0; m.userData.s = size; m.visible = true;
    m.material.color.set(water ? 0xffffff : 0xe8d6b0); m.material.opacity = 0.55;
  };
  // оторванный кусок обшивки: кувыркается и дымит
  P.piece = function (pos, vel, size, col) {
    this.debrisPool.add({ x: pos.x, y: pos.y, z: pos.z, vx: vel.x + (Math.random() - 0.5) * 40, vy: vel.y + Math.random() * 25, vz: vel.z + (Math.random() - 0.5) * 40, t: 0, life: 7, s0: size, s1: size * 0.9, c0: col || COL.gray, c1: COL.dark, drag: 0.5, rise: -12, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14, smk: 1 });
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

  // оторванная часть самолёта (крыло, хвост): настоящий кусок модели кувыркается, горит и падает
  P.wreck = function (mesh, vel, spin) {
    this.scene.add(mesh);
    this.wrecks.push({ m: mesh, v: vel.clone(), w: spin, t: 0 });
    if (this.wrecks.length > 12) { var o = this.wrecks.shift(); this.scene.remove(o.m); o.m.geometry.dispose(); }
  };
  P.updateWrecks = function (dt, world) {
    for (var i = this.wrecks.length - 1; i >= 0; i--) {
      var o = this.wrecks[i]; o.t += dt;
      o.v.y -= 9.8 / 2 * dt; o.v.multiplyScalar(Math.exp(-0.35 * dt));
      o.m.position.addScaledVector(o.v, dt);
      o.m.rotation.x += o.w.x * dt; o.m.rotation.y += o.w.y * dt; o.m.rotation.z += o.w.z * dt;
      if (o.t < 6 && Math.random() < 0.7) { this.trail(o.m.position, 3, COL.dark, 3); if (Math.random() < 0.5) this.fireTrail(o.m.position, 2); }
      var gy = world ? world.ground(o.m.position.x, o.m.position.z) : 0;
      if (o.m.position.y < gy + 1 || o.t > 40) {
        if (o.m.position.y < gy + 1) this.explosion(o.m.position, 8, { ground: gy > 1, water: gy <= 1 });
        this.scene.remove(o.m); o.m.geometry.dispose(); this.wrecks.splice(i, 1);
      }
    }
  };
  P.update = function (dt, world) {
    var self = this;
    this.updateWrecks(dt, world);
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
        if (o.smk && Math.random() < 0.5) { self.v.set(o.x, o.y, o.z); self.puff(self.v, null, 1.6, o.s0 * 0.8, o.s0 * 3, COL.dark, COL.gray, { drag: 0.8 }); }
        if (pool === self.debrisPool && world) { var gy = world.ground(o.x, o.z); if (o.y < gy) { o.y = gy; o.vx *= 0.3; o.vz *= 0.3; o.vy = 0; } o.rot += (o.spin || 0) * dt; }
        var f = o.t / o.life;
        var sz = o.s0 + (o.s1 - o.s0) * Math.sqrt(f);
        if (pool.soft) {
          // мягкое появление и растворение вместо «сжатия» многогранника
          var al = pool === self.fire ? Math.min(1, f / 0.06) * Math.pow(1 - f, 1.3) : Math.min(1, f / 0.05) * Math.pow(1 - f, 1.15) * 0.9;
          pool.ar.setXY(n, al, o.rot);
        } else if (f > 0.7) sz *= (1 - f) / 0.3;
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
      if (pool.ar) pool.ar.needsUpdate = true;
    });
    // ударные волны
    for (var ri = 0; ri < this.rings.length; ri++) {
      var rm = this.rings[ri]; if (!rm.visible) continue;
      rm.userData.t += dt; var rt = rm.userData.t / 0.9;
      if (rt >= 1) { rm.visible = false; continue; }
      var rs = rm.userData.s * (1 + rt * 9); rm.scale.set(rs, rs, rs); rm.material.opacity = 0.55 * (1 - rt);
    }
    // столбы дыма над крупными разрывами
    for (var ci = this.columns.length - 1; ci >= 0; ci--) {
      var cl = this.columns[ci]; cl.t += dt;
      if (cl.t > cl.life) { this.columns.splice(ci, 1); continue; }
      if (Math.random() < dt * 8 * this.q) { self.v.set(cl.x + (Math.random() - 0.5) * cl.s, cl.y + 4, cl.z + (Math.random() - 0.5) * cl.s); this.puff(self.v, new THREE.Vector3(0, 6, 0), 6, cl.s * 0.6, cl.s * 2.4, COL.dark, COL.gray, { drag: 0.3, rise: 5 }); }
    }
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
