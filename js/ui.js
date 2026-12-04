// SKYFRONT — интерфейс: главное меню, кампании, брифинг, ангар, дерево техники, настройки, итоги.
var SF = window.SF || (window.SF = {});

(function () {
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  var STAT_MAX = { vmax: 3400, turn: 30, roll: 280, hp: 700, radar: 60000, fuel: 9000, load: 40000 };

  // ---------- управление наклоном телефона ----------
  var Tilt = SF.Tilt = {
    on: false, base: null, raw: null, listening: false, granted: false,
    request: function (cb) {
      var D = window.DeviceMotionEvent;
      if (D && typeof D.requestPermission === 'function') {
        D.requestPermission().then(function (r) { Tilt.granted = r === 'granted'; if (Tilt.granted) Tilt.listen(); cb && cb(Tilt.granted); }).catch(function () { cb && cb(false); });
      } else { Tilt.granted = !!D; Tilt.listen(); cb && cb(Tilt.granted); }
    },
    listen: function () {
      if (this.listening) return; this.listening = true;
      window.addEventListener('devicemotion', function (e) {
        var a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
        var ang = ((screen.orientation && screen.orientation.angle) != null ? screen.orientation.angle : (window.orientation || 0)) * Math.PI / 180;
        var c = Math.cos(ang), s = Math.sin(ang);
        Tilt.raw = { x: a.x * c - a.y * s, y: a.x * s + a.y * c, z: a.z };
        if (!Tilt.base) Tilt.calibrate();
      });
    },
    calibrate: function () {
      var r = this.raw; if (!r) return;
      var sg = (r.y + r.z) >= 0 ? 1 : -1; // iOS и Android дают противоположные знаки
      this.base = { sg: sg, phi: Math.atan2(r.z * sg, r.y * sg) };
    },
    setMode: function () {
      var S = SF.Save.data.settings, t = document.getElementById('touch');
      this.on = S.tctl === 'tilt';
      if (t) t.classList.toggle('tiltmode', this.on);
      if (this.on && !this.listening && !(window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function')) this.request();
    },
    // вызывается каждый кадр: наклон → ручка
    frame: function (G) {
      if (!this.on || !this.raw || !this.base) return;
      var r = this.raw, sg = this.base.sg, x = r.x * sg, y = r.y * sg, z = r.z * sg, m = Math.hypot(x, y, z) || 9.8;
      var roll = -Math.asin(Math.max(-1, Math.min(1, x / m))) / (32 * Math.PI / 180);
      var pitch = (Math.atan2(z, y) - this.base.phi) / (24 * Math.PI / 180);
      function shape(v) { v = Math.max(-1, Math.min(1, v)); var a = Math.abs(v); a = a < 0.06 ? 0 : (a - 0.06) / 0.94; return Math.sign(v) * (a * a * 0.6 + a * 0.4); }
      G.touch.roll = shape(roll); G.touch.pitch = shape(pitch);
    }
  };

  var UI = SF.UI = {
    screen: 'menu',
    init: function (renderer) {
      this.renderer = renderer;
      this.root = el('ui');
      // сцена предпросмотра (меню / ангар)
      var s = this.pscene = new THREE.Scene();
      s.background = new THREE.Color(0x8fc6e8);
      s.fog = new THREE.Fog(0x8fc6e8, 400, 1600);
      // студийный свет: мягкое небо, ключевой «солнечный» свет и контровой сзади — металл и лак переливаются
      s.add(new THREE.HemisphereLight(0xe4f1ff, 0x4a5560, 0.45));
      var sun = new THREE.DirectionalLight(0xfff4e6, 1.5); sun.position.set(120, 200, 80); s.add(sun);
      var rim = new THREE.DirectionalLight(0xcfe2ff, 1.1); rim.position.set(-150, 90, -160); s.add(rim);
      var fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(-100, -20, 120); s.add(fill);
      try { // окружение для отражений: небо с горизонтом и яркими «софтбоксами»
        var es = new THREE.Scene();
        var skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
          vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: 'varying vec3 vP; void main(){ float y = vP.y; vec3 top = vec3(0.32, 0.52, 0.78), hor = vec3(0.86, 0.9, 0.95), gnd = vec3(0.22, 0.24, 0.26);' +
            ' vec3 c = y > 0.0 ? mix(hor, top, pow(y, 0.6)) : mix(hor * 0.7, gnd, pow(-y, 0.5)); gl_FragColor = vec4(c, 1.0); }' });
        es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyM));
        var boxM = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
        [[20, 30, 15, 18, 6], [-25, 22, -20, 14, 5], [0, 40, -5, 30, 4]].forEach(function (b) { var p = new THREE.Mesh(new THREE.PlaneGeometry(b[3], b[4]), boxM); p.position.set(b[0], b[1], b[2]); p.lookAt(0, 0, 0); es.add(p); });
        var pm = new THREE.PMREMGenerator(renderer); s.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
      } catch (e) { console.warn(e); }
      var geo = new THREE.CylinderGeometry(60, 64, 2, 64); var pad = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x6a7076, roughness: 0.85, metalness: 0 })); pad.position.y = -1; s.add(pad);
      // мягкая тень под самолётом
      var shCv = document.createElement('canvas'); shCv.width = shCv.height = 128; var shC = shCv.getContext('2d'), shG = shC.createRadialGradient(64, 64, 4, 64, 64, 64);
      shG.addColorStop(0, 'rgba(0,0,0,0.55)'); shG.addColorStop(0.5, 'rgba(0,0,0,0.25)'); shG.addColorStop(1, 'rgba(0,0,0,0)'); shC.fillStyle = shG; shC.fillRect(0, 0, 128, 128);
      this.pshadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shCv), transparent: true, depthWrite: false }));
      this.pshadow.rotation.x = -Math.PI / 2; this.pshadow.position.y = 0.03; s.add(this.pshadow);
      var ring = new THREE.Mesh(new THREE.RingGeometry(40, 41.5, 64), new THREE.MeshBasicMaterial({ color: 0xffd04a })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; s.add(ring);
      var sea = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ color: 0x2f8fb8 })); sea.rotation.x = -Math.PI / 2; sea.position.y = -6; s.add(sea);
      // острова-декорации
      var rng = SF.rng(4);
      for (var i = 0; i < 14; i++) {
        var a = rng() * 6.28, d = 500 + rng() * 700;
        var m = new THREE.Mesh(new THREE.ConeGeometry(60 + rng() * 120, 40 + rng() * 90, 7), new THREE.MeshLambertMaterial({ color: rng() < 0.5 ? 0x5f9a4a : 0x7aa858, flatShading: true }));
        m.position.set(Math.cos(a) * d, -6, Math.sin(a) * d); s.add(m);
      }
      for (var j = 0; j < 18; j++) {
        var cl = new THREE.Mesh(new THREE.IcosahedronGeometry(30 + rng() * 40, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, transparent: true, opacity: 0.92 }));
        var a2 = rng() * 6.28; cl.position.set(Math.cos(a2) * (700 + rng() * 500), 140 + rng() * 160, Math.sin(a2) * (700 + rng() * 500)); cl.scale.y = 0.55; s.add(cl);
      }
      this.pcam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 1, 5000);
      this.orbit = { yaw: 0.7, pitch: 0.25, dist: 1, auto: true };
      var self = this, drag = null;
      renderer.domElement.addEventListener('pointerdown', function (e) { if (SF.Game.running) return; drag = { x: e.clientX, y: e.clientY }; self.orbit.auto = false; });
      addEventListener('pointerup', function () { drag = null; });
      addEventListener('pointermove', function (e) { if (!drag || SF.Game.running) return; self.orbit.yaw -= (e.clientX - drag.x) * 0.008; self.orbit.pitch = Math.max(-0.2, Math.min(1.3, self.orbit.pitch + (e.clientY - drag.y) * 0.006)); drag = { x: e.clientX, y: e.clientY }; });
      renderer.domElement.addEventListener('wheel', function (e) { if (SF.Game.running) return; self.orbit.dist = Math.max(0.45, Math.min(2.5, self.orbit.dist * (1 + Math.sign(e.deltaY) * 0.1))); });
      this.root.addEventListener('click', function (e) { self.onClick(e); });
      this.root.addEventListener('change', function (e) { self.onChange(e); });
      this.root.addEventListener('input', function (e) { self.onInput(e); });
      addEventListener('keydown', function (e) { if (self.rebind) { e.preventDefault(); self.finishRebind(e.code); } else if (e.code === 'Escape' && !SF.Game.running && self.screen !== 'menu') self.show('menu'); });
      this.setPreview(SF.Save.data.selected || 'f16c');
      this.show('menu');
    },
    touchEnabled: function () { var t = SF.Save.data.settings.touch; return t === 'on' || (t === 'auto' && ('ontouchstart' in window) && matchMedia('(pointer:coarse)').matches); },

    // ---------- предпросмотр ----------
    setPreview: function (acId, skin, loadout) {
      var spec = SF.AC[acId]; if (!spec) return;
      if (this.pmesh) { this.pscene.remove(this.pmesh); this.pmesh.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); }
      var S = SF.Save.data;
      var g = SF.buildAircraft(spec, { skin: skin || S.skinSel[acId] || 'factory', loadout: loadout || this.currentLoadout(acId) });
      if (S.tail[acId]) SF.setTailNumber(g, S.tail[acId]); else if (SF.AC[acId] && SF.AC[acId].nation === 'ru') SF.setTailNumber(g, '01');
      SF.setGear(g, 1);
      g.position.y = g.userData.gearH;
      this.pscene.add(g); this.pmesh = g; this.pspec = spec;
      if (this.pshadow) this.pshadow.scale.set(spec.m.span * 1.1, spec.m.L * 1.15, 1);
    },
    renderPreview: function (dt) {
      var o = this.orbit, R = (this.pspec ? Math.max(this.pspec.m.L, this.pspec.m.span) : 20) * 1.6 * o.dist + 8;
      if (o.auto) o.yaw += dt * 0.25;
      var c = this.pcam;
      c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
      var off = this.screen === 'hangar' || this.screen === 'brief' ? -R * 0.22 : 0;
      c.position.set(Math.sin(o.yaw) * Math.cos(o.pitch) * R, Math.sin(o.pitch) * R + 2, Math.cos(o.yaw) * Math.cos(o.pitch) * R);
      c.lookAt(0, (this.pspec ? this.pspec.m.L * 0.08 : 2), 0);
      if (off) { c.translateX(off); }
      // в главном меню самолёт чуть выше центра, на низком экране телефона — заметно выше
      if (this.screen === 'menu') { var W = innerWidth, H = innerHeight, oy = H < 500 ? 0.2 : 0.07; c.setViewOffset(W, H, 0, H * oy, W, H); }
      else if (c.view && c.view.enabled) c.clearViewOffset();
      if (this.pmesh) { var t = performance.now() / 1000; SF.setFlame(this.pmesh, 0.2, 0, t); (this.pmesh.userData.props || []).forEach(function (p) { p.rotation.z += dt * 20; }); }
      this.renderer.render(this.pscene, c);
    },

    // ---------- навигация ----------
    show: function (name, arg) {
      this.screen = name;
      this.root.style.display = 'block';
      el('hudwrap').style.display = 'none';
      var html = this['scr_' + name](arg);
      this.root.innerHTML = '<div class="scr scr-' + name + '">' + html + '</div>';
      this.root.className = 'ui-' + name;
      if (this.after) { var f = this.after; this.after = null; f(); }
    },
    topbar: function (title) {
      var S = SF.Save.data, r = SF.Save.rank();
      return '<div class="topbar"><button class="btn ghost" data-go="menu">← Меню</button><h2>' + title + '</h2><div class="wallet"><span class="rank">' + SF.RANKS[r].name + '</span><span class="xp">' + fmt(S.xp) + ' XP</span><span class="cr">' + fmt(S.credits) + ' ₡</span></div></div>';
    },

    // следующая миссия: первая доступная и не пройденная в текущей кампании
    nextMission: function () {
      var order = [this.lastCamp || 'us', 'us', 'ru', 'eu', 'cn', 'other'];
      for (var i = 0; i < order.length; i++) {
        var list = SF.MISSIONS.filter(function (m) { return m.camp === order[i]; }).sort(function (x, y) { return x.order - y.order; });
        for (var j = 0; j < list.length; j++) if (!SF.Save.missionDone(list[j].id) && SF.Missions.available(list[j])) return list[j];
      }
      return SF.MISSION.free || SF.MISSIONS[0];
    },
    scr_menu: function () {
      var S = SF.Save.data, r = SF.Save.rank(), R = SF.RANKS;
      var cur = R[r].xp, nxt = R[r + 1] ? R[r + 1].xp : cur + 1, prog = R[r + 1] ? Math.min(1, (S.xp - cur) / (nxt - cur)) : 1;
      var ac = SF.AC[S.selected] || SF.AC.f16c;
      var nm = this.nextMission(), campList = SF.MISSIONS.filter(function (m) { return m.camp === nm.camp; });
      var campDone = campList.filter(function (m) { return SF.Save.missionDone(m.id); }).length;
      var NAT = { us: 'США', ru: 'Россия', eu: 'Европа', cn: 'Китай', tr: 'Турция', jp: 'Япония', kr: 'Южная Корея', il: 'Израиль', xx: 'Экспериментальные' };
      var I = {
        camp: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="2"/></svg>',
        modes: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" stroke-width="2"/></svg>',
        free: '<svg viewBox="0 0 24 24"><path d="M21 15.5v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0v5l-8 5v2l8-2.5v5.5l-2 1.5v1.5l3.5-1 3.5 1V19l-2-1.5V13z" fill="currentColor"/></svg>',
        hangar: '<svg viewBox="0 0 24 24"><path d="M2 20V10a10 7 0 0 1 20 0v10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 20v-6h12v6M2 20h20" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        tree: '<svg viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="5" rx="1" fill="currentColor"/><rect x="2" y="17" width="6" height="5" rx="1" fill="currentColor"/><rect x="16" y="17" width="6" height="5" rx="1" fill="currentColor"/><path d="M12 7v5M5 17v-5h14v5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
        settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
        stats: '<svg viewBox="0 0 24 24"><path d="M4 20V11M10 20V5M16 20v-7M22 20H2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
        help: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 10h2M11 10h2M16 10h2M7 15h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      };
      var tile = function (go, icon, label, arg) { return '<button class="mm-tile" data-go="' + go + '"' + (arg ? ' data-arg="' + arg + '"' : '') + '><i>' + I[icon] + '</i><span>' + label + '</span></button>'; };
      var nu = S.newUnlocks.length ? '<button class="mm-new" data-go="hangar">★ Новые самолёты: ' + S.newUnlocks.map(function (id) { return SF.AC[id] ? SF.AC[id].name : id; }).join(', ') + '</button>' : '';
      return '<div class="mm">' +
        '<div class="mm-top">' +
          '<div class="logo">SKY<span>FRONT</span>' + (SF.TEST ? '<small class="testbadge">ТЕСТОВАЯ ВЕРСИЯ · всё открыто</small>' : '') + '</div>' +
          '<div class="mm-wallet">' +
            '<div class="mm-rank"><b>' + SF.RANKS[r].name + '</b><div class="mm-xp"><i style="width:' + Math.round(prog * 100) + '%"></i></div><small>' + fmt(S.xp) + (R[r + 1] ? ' / ' + fmt(nxt) : '') + ' XP</small></div>' +
            '<div class="mm-cr">' + fmt(S.credits) + ' ₡</div>' +
            '<button class="mm-ico" data-go="stats" title="Статистика">' + I.stats + '</button>' +
            '<button class="mm-ico" data-go="help" title="Управление">' + I.help + '</button>' +
          '</div>' +
        '</div>' + nu +
        '<div class="mm-bottom">' +
          '<div class="mm-ac"><button class="mm-arrow" data-acstep="-1" aria-label="Предыдущий самолёт">‹</button>' +
            '<div class="mm-acname"><b>' + ac.name + '</b><small>' + (NAT[ac.nation] || '') + ' · открыто ' + S.unlocked.length + ' из ' + SF.AIRCRAFT.length + '</small></div>' +
            '<button class="mm-arrow" data-acstep="1" aria-label="Следующий самолёт">›</button></div>' +
          '<button class="mm-play" data-mission="' + nm.id + '"><b>ИГРАТЬ</b><small>' + nm.name + ' · ' + (SF.CAMPS[nm.camp] || '') + (campList.length > 1 ? ' ' + campDone + '/' + campList.length : '') + '</small></button>' +
          '<div class="mm-tiles">' +
            tile('camp', 'camp', 'Кампании') + tile('modes', 'modes', 'Режимы') + tile('free', 'free', 'Свободный полёт') +
            tile('hangar', 'hangar', 'Ангар') + tile('tree', 'tree', 'Дерево') + tile('settings', 'settings', 'Настройки') +
          '</div>' +
        '</div>' +
      '</div>';
    },

    // ---------- список миссий ----------
    scr_camp: function (camp) {
      camp = camp || this.lastCamp || 'us'; this.lastCamp = camp;
      var tabs = ['us', 'ru', 'eu', 'cn', 'other', 'hist', 'special'];
      var h = this.topbar('Кампании') + '<div class="tabs">' + tabs.map(function (t) { return '<button class="tab' + (t === camp ? ' on' : '') + '" data-go="camp" data-arg="' + t + '">' + SF.CAMPS[t] + '</button>'; }).join('') + '</div>';
      h += this.missionList(SF.MISSIONS.filter(function (m) { return m.camp === camp; }).sort(function (a, b) { return a.order - b.order; }));
      return h;
    },
    scr_modes: function (type) {
      type = type || this.lastType || 'bomb'; this.lastType = type;
      var types = ['air', 'bomb', 'intercept', 'escort', 'naval', 'carrier', 'cas', 'strike', 'sead', 'defense', 'special', 'battle'];
      var h = this.topbar('Режимы игры') + '<div class="tabs">' + types.map(function (t) { return '<button class="tab' + (t === type ? ' on' : '') + '" data-go="modes" data-arg="' + t + '">' + SF.MTYPES[t] + '</button>'; }).join('') + '</div>';
      h += this.missionList(SF.MISSIONS.filter(function (m) { return m.type === type && m.camp !== 'free'; }));
      return h;
    },
    missionList: function (list) {
      var h = '<div class="mlist">';
      list.forEach(function (m) {
        var av = SF.Missions.available(m), done = SF.Save.data.done[m.id];
        var unl = SF.Missions.unlocksOf(m);
        h += '<div class="mcard' + (av ? '' : ' locked') + (done ? ' done' : '') + '" data-mission="' + m.id + '">' +
          '<div class="mhead"><b>' + esc(m.name) + '</b>' + (done ? '<span class="grade g' + done.grade + '">' + done.grade + '</span>' : '') + '</div>' +
          '<div class="mtags"><span class="tag t-' + m.label + '">' + SF.LABELS[m.label] + '</span><span class="tag">' + SF.MTYPES[m.type] + '</span><span class="tag">' + SF.ERAS[m.era] + '</span></div>' +
          '<div class="mdesc">' + esc(m.desc) + '</div>' +
          '<div class="mfoot">' + SF.MAPS[m.map].name + ' · ' + SF.TIME_NAMES[m.time] + ' · ' + SF.WEATHER_NAMES[m.weather] + (unl.length ? ' · <span class="unl">Открывает: ' + unl.map(function (a) { return a.name; }).join(', ') + '</span>' : '') + '</div>' +
          (av ? '' : '<div class="lockmsg">🔒 Пройдите предыдущую миссию кампании</div>') + '</div>';
      });
      return h + '</div>';
    },

    // ---------- брифинг ----------
    scr_brief: function (mid) {
      var m = SF.MISSION[mid], S = SF.Save.data; this.brief = m;
      var acs = SF.Missions.aircraftFor(m);
      var sel = this.briefAc && acs.indexOf(this.briefAc) >= 0 && SF.Save.isUnlocked(this.briefAc) ? this.briefAc : (SF.Save.isUnlocked(m.rec) && acs.indexOf(m.rec) >= 0 ? m.rec : acs.filter(function (a) { return SF.Save.isUnlocked(a); })[0]);
      this.briefAc = sel;
      if (sel) { this.after = function () { UI.setPreview(sel); }; }
      var unl = SF.Missions.unlocksOf(m);
      var h = this.topbar('Брифинг') + '<div class="brief"><div class="bleft">';
      h += '<h1>' + esc(m.name) + '</h1><div class="mtags"><span class="tag t-' + m.label + '">' + SF.LABELS[m.label] + '</span><span class="tag">' + SF.MTYPES[m.type] + '</span><span class="tag">' + SF.ERAS[m.era] + '</span></div>';
      h += '<p class="bdesc">' + esc(m.desc) + '</p>';
      var fr = SF.Missions.frontReport(m); if (fr) h += '<p class="bfront"><b>Обстановка:</b> ' + esc(fr) + '</p>';
      var pil = S.pilot; if (pil && pil.streak) h += '<p class="bfront">Серия вылетов без потерь: ' + pil.streak + ' (бонус +' + Math.min(50, pil.streak * 10) + '%). Потеряете машину или пилота — серия сгорит.</p>';
      h += '<table class="btab"><tr><td>Сторона</td><td>' + esc(m.side) + '</td></tr><tr><td>Место</td><td>' + SF.MAPS[m.map].name + '</td></tr><tr><td>Время / погода</td><td>' + SF.TIME_NAMES[m.time] + ' · ' + SF.WEATHER_NAMES[m.weather] + '</td></tr>' +
        '<tr><td>Старт</td><td>' + { air: 'в воздухе', runway: 'с полосы', carrier: 'с палубы авианосца' }[m.start] + '</td></tr>' +
        '<tr><td>Победа</td><td>' + esc(m.win) + '</td></tr><tr><td>Провал</td><td>' + esc(m.fail) + '</td></tr>' +
        '<tr><td>Награда</td><td>' + fmt(m.reward) + ' ₡ (×1.6 за S)' + (unl.length ? '<br><span class="unl">Открывает: ' + unl.map(function (a) { return a.name; }).join(', ') + '</span>' : '') + '</td></tr></table>';
      if (m.free) {
        h += '<div class="freeopts"><label>Карта <select data-free="map">' + Object.keys(SF.MAPS).map(function (k) { return '<option value="' + k + '"' + (k === m.map ? ' selected' : '') + '>' + SF.MAPS[k].name + '</option>'; }).join('') + '</select></label>' +
          '<label>Время <select data-free="time">' + Object.keys(SF.TIME_NAMES).map(function (k) { return '<option value="' + k + '"' + (k === m.time ? ' selected' : '') + '>' + SF.TIME_NAMES[k] + '</option>'; }).join('') + '</select></label>' +
          '<label>Погода <select data-free="weather">' + Object.keys(SF.WEATHER_NAMES).map(function (k) { return '<option value="' + k + '"' + (k === m.weather ? ' selected' : '') + '>' + SF.WEATHER_NAMES[k] + '</option>'; }).join('') + '</select></label>' +
          '<label>Старт <select data-free="start"><option value="runway"' + (m.start === 'runway' ? ' selected' : '') + '>С полосы</option><option value="air"' + (m.start === 'air' ? ' selected' : '') + '>В воздухе</option><option value="carrier"' + (m.start === 'carrier' ? ' selected' : '') + '>С авианосца (палубные)</option></select></label>' +
          '<label><input type="checkbox" data-free="freeFuel"' + (m.freeFuel ? ' checked' : '') + '> Бесконечное топливо</label></div>';
      }
      h += '<h3>Самолёт</h3><div class="aclist">';
      acs.forEach(function (id) {
        var a = SF.AC[id], u = SF.Save.isUnlocked(id);
        var hint = u ? '' : ' title="Откроется после миссии «' + (SF.MISSION[a.unlock] ? SF.MISSION[a.unlock].name : a.unlock) + '»"';
        h += '<button class="acbtn' + (id === sel ? ' on' : '') + (u ? '' : ' locked') + '" data-brief-ac="' + id + '"' + hint + '>' + SF.NATIONS[a.nation].flag + ' ' + esc(a.name) + (u ? '' : ' 🔒') + (id === m.rec ? ' ★' : '') + '</button>';
      });
      h += '</div>';
      if (m.start === 'carrier' && sel && !SF.AC[sel].carrier) h += '<p class="warn">Этот самолёт не палубный — старт будет в воздухе.</p>';
      h += '</div><div class="bright">';
      if (sel) h += this.loadoutEditor(sel) + '<div class="bskins">' + this.skinPicker(sel, true) + '</div>';
      h += '<div class="fly"><button class="btn big go" data-fly="1"' + (sel ? '' : ' disabled') + '>В ВЫЛЕТ ▶</button></div></div></div>';
      return h;
    },

    // ---------- вооружение ----------
    currentLoadout: function (acId) {
      var S = SF.Save.data;
      var lo = S.loadouts[acId];
      if (lo && lo.length) return lo.filter(function (l) { return SF.Save.weaponAllowed(acId, l.id) && SF.AC[acId].arm[l.id]; });
      return this.presetLoadout(acId, this.defaultRole(SF.AC[acId]));
    },
    defaultRole: function (spec) {
      var c = spec.cls;
      if (spec.gunship) return 'gunship';
      if (spec.arm.cargo) return 'cargo';
      if (c === 'strategic' || c === 'medium' || c === 'stealthb') return Object.keys(spec.arm).some(function (id) { return SF.WEAPONS[id].kind === 'bomb'; }) ? 'bomber' : 'cruise';
      if (c === 'attacker') return 'cas';
      if (c === 'tactical') return 'strike';
      if (spec.id === 'ea18g' || spec.id === 'tornadoecr') return 'sead';
      return 'fighter';
    },
    PRESETS: { fighter: 'Воздушный бой', strike: 'Удар по земле', cas: 'Поддержка войск', bomber: 'Бомбовый', cruise: 'Крылатые ракеты', ship: 'Противокорабельный', sead: 'Подавление ПВО', gunship: 'Ганшип', cargo: 'Груз' },
    presetLoadout: function (acId, role) {
      var spec = SF.AC[acId], out = [], mass = 0, types = 0;
      var order = {
        fighter: [['ir', 'radar'], ['tank']], strike: [['agm', 'gbomb'], ['ir'], ['tpod', 'ecm']], cas: [['rocket', 'agm', 'cluster', 'bomb'], ['ir'], ['tpod']],
        bomber: [['bomb'], ['gbomb'], ['cluster']], cruise: [['cruise'], ['ship']], ship: [['ship'], ['ir', 'radar']], sead: [['arm'], ['radar', 'ir'], ['ecm']], gunship: [['gunship']], cargo: [['cargo']]
      }[role] || [['ir', 'radar']];
      var maxTypes = spec.slots || 4;
      order.forEach(function (kinds) {
        Object.keys(spec.arm).forEach(function (id) {
          var w = SF.WEAPONS[id]; if (!w) return;
          var k = w.kind === 'pod' ? (w.ecm ? 'ecm' : 'tpod') : w.kind;
          if (kinds.indexOf(k) < 0 || SF.ADV_WEAPONS[id] && !SF.Save.weaponAllowed(acId, id)) return;
          if (out.some(function (o) { return o.id === id; })) return;
          if (w.kind !== 'tank' && w.kind !== 'pod' && types >= maxTypes) return;
          // не набирать по две модели одного класса
          if (out.some(function (o) { return SF.WEAPONS[o.id].kind === w.kind && w.kind !== 'bomb' && w.kind !== 'gunship'; }) && role !== 'fighter') return;
          var n = spec.arm[id];
          while (n > 0 && mass + (w.mass || 0) * n > (spec.load || 99999)) n--;
          if (n <= 0) return;
          out.push({ id: id, count: n }); mass += (w.mass || 0) * n; if (w.kind !== 'tank' && w.kind !== 'pod') types++;
        });
      });
      return out;
    },
    loadStats: function (acId, lo) {
      var spec = SF.AC[acId], mass = 0, types = 0;
      lo.forEach(function (l) { var w = SF.WEAPONS[l.id]; mass += (w.mass || 0) * l.count; if (l.count > 0 && w.kind !== 'tank' && w.kind !== 'pod') types++; });
      return { mass: mass, types: types, maxMass: spec.load || 99999, maxTypes: spec.slots || 4 };
    },
    loadoutEditor: function (acId) {
      var spec = SF.AC[acId], lo = this.currentLoadout(acId), st = this.loadStats(acId, lo);
      var h = '<h3>Вооружение</h3><div class="presets">';
      var self = this;
      Object.keys(this.PRESETS).forEach(function (r) {
        var p = self.presetLoadout(acId, r); if (!p.length) return;
        h += '<button class="btn small" data-preset="' + r + '">' + self.PRESETS[r] + '</button>';
      });
      h += '<button class="btn small ghost" data-preset="clear">Очистить</button></div>';
      h += '<div class="loadbar"><span>Масса: <b class="' + (st.mass > st.maxMass ? 'bad' : '') + '">' + fmt(st.mass) + '</b> / ' + fmt(st.maxMass) + ' кг</span><span>Типов: <b class="' + (st.types > st.maxTypes ? 'bad' : '') + '">' + st.types + '</b> / ' + st.maxTypes + '</span>' + (spec.bay ? '<span>Внутренний отсек</span>' : '') + '</div>';
      h += '<div class="wlist">';
      Object.keys(spec.arm).forEach(function (id) {
        var w = SF.WEAPONS[id]; if (!w) return;
        var cur = (lo.filter(function (l) { return l.id === id; })[0] || { count: 0 }).count;
        var allowed = SF.Save.weaponAllowed(acId, id);
        var info = SF.WKIND[w.kind] + (w.range ? ' · ' + Math.round(w.range / 1000) + ' км' : '') + (w.mass ? ' · ' + w.mass + ' кг' : '');
        h += '<div class="wrow' + (cur ? ' on' : '') + (allowed ? '' : ' locked') + '"><div class="wn"><b>' + esc(w.name) + (SF.ADV_WEAPONS[id] ? ' ★' : '') + '</b><small>' + info + (allowed ? '' : ' · нужна модернизация «Расширенное вооружение»') + '</small></div>' +
          (allowed ? '<div class="wc"><button class="mini" data-wadd="' + id + '" data-d="-1">−</button><span>' + cur + '/' + spec.arm[id] + '</span><button class="mini" data-wadd="' + id + '" data-d="1">+</button></div>' : '<div class="wc">🔒</div>') + '</div>';
      });
      h += '</div><div class="presets"><button class="btn small" data-savepreset="1">Сохранить как свою загрузку</button></div>';
      return h;
    },
    changeWeapon: function (acId, id, d) {
      var spec = SF.AC[acId], lo = this.currentLoadout(acId).map(function (l) { return { id: l.id, count: l.count }; });
      var l = lo.filter(function (x) { return x.id === id; })[0];
      if (!l) { l = { id: id, count: 0 }; lo.push(l); }
      var n = Math.max(0, Math.min(spec.arm[id], l.count + d));
      var old = l.count; l.count = n;
      var st = this.loadStats(acId, lo);
      if (d > 0 && (st.mass > st.maxMass || st.types > st.maxTypes)) { l.count = old; this.toast(st.types > st.maxTypes ? 'Нет свободных точек подвески для нового типа' : 'Превышена максимальная боевая нагрузка'); return; }
      SF.Save.data.loadouts[acId] = lo.filter(function (x) { return x.count > 0; });
      SF.Save.save();
    },
    toast: function (t) {
      var d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d);
      setTimeout(function () { d.classList.add('fade'); }, 1800); setTimeout(function () { d.remove(); }, 2400);
    },

    skinPicker: function (acId, compact) {
      var S = SF.Save.data, cur = S.skinSel[acId] || 'factory';
      var h = '<h3>Окраска</h3><div class="skins">';
      SF.SKINS.forEach(function (s) {
        if (s.ac && s.ac.indexOf(acId) < 0) return; // именные окраски — только для своего самолёта
        var own = SF.Save.ownsSkin(acId, s.id);
        h += '<button class="skin' + (s.id === cur ? ' on' : '') + (own ? '' : ' buy') + '" data-skin="' + s.id + '" title="' + esc(s.name) + '"><i style="background:' + (s.swatch || '#888') + '"></i>' + esc(s.name) + (own ? '' : ' · ' + fmt(s.price) + ' ₡') + '</button>';
      });
      h += '</div>';
      if (!compact) h += '<div class="tailnum">Бортовой номер: <input data-tail="' + acId + '" maxlength="6" value="' + esc(S.tail[acId] || '') + '" placeholder="авто"></div>';
      return h;
    },

    // ---------- ангар ----------
    scr_hangar: function (acId) {
      var S = SF.Save.data;
      acId = acId || this.hangarAc || S.selected || 'f16c'; this.hangarAc = acId;
      var nat = this.hangarNat || SF.AC[acId].nation; this.hangarNat = nat;
      this.after = function () { UI.setPreview(acId); };
      var spec = SF.AC[acId], unlocked = SF.Save.isUnlocked(acId);
      var h = this.topbar('Ангар') + '<div class="tabs">' + Object.keys(SF.NATIONS).map(function (n) { return '<button class="tab' + (n === nat ? ' on' : '') + '" data-hnat="' + n + '">' + SF.NATIONS[n].flag + ' ' + SF.NATIONS[n].name + '</button>'; }).join('') + '</div>';
      h += '<div class="hangar"><div class="hlist">';
      SF.AIRCRAFT.filter(function (a) { return a.nation === nat; }).forEach(function (a) {
        var u = SF.Save.isUnlocked(a.id), isNew = S.newUnlocks.indexOf(a.id) >= 0;
        h += '<button class="acbtn' + (a.id === acId ? ' on' : '') + (u ? '' : ' locked') + '" data-hac="' + a.id + '"><span>' + esc(a.name) + (isNew ? ' <em class="new">NEW</em>' : '') + '</span><small>' + SF.CLASSES[a.cls] + (u ? '' : ' 🔒') + '</small></button>';
      });
      h += '</div><div class="hview"><div class="hint3d">Перетаскивайте для вращения · колесо — масштаб</div></div><div class="hinfo">';
      h += '<h1>' + esc(spec.name) + '</h1><div class="mtags"><span class="tag">' + SF.NATIONS[spec.nation].name + '</span><span class="tag">' + SF.CLASSES[spec.cls] + '</span><span class="tag">Ранг ' + spec.tier + '</span></div>';
      if (spec.hist) h += '<p class="small">' + esc(spec.hist) + '</p>';
      var fts = SF.FEAT && SF.FEAT[acId];
      if (fts) { h += '<div class="hsec feats"><b>Особенности</b>'; Object.keys(fts).forEach(function (k) { var f = SF.FEATS[k]; if (f) h += '<div class="small"><span class="tag">' + f.s + '</span> <b>' + esc(f.n) + '</b> — ' + esc(f.d) + '</div>'; }); h += '</div>'; }
      if (!unlocked) { var um = SF.MISSION[spec.unlock]; h += '<div class="lockbox">🔒 Откроется сразу после миссии «' + (um ? esc(um.name) + '» (' + SF.CAMPS[um.camp] + ')' : spec.unlock + '»') + '</div>'; }
      h += this.statBars(acId);
      var cmp = this.compareAc;
      h += '<div class="cmpsel">Сравнить с: <select data-compare="1"><option value="">—</option>' + SF.AIRCRAFT.map(function (a) { return '<option value="' + a.id + '"' + (a.id === cmp ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></div>';
      if (cmp && SF.AC[cmp]) h += this.compareTable(acId, cmp);
      if (unlocked) {
        h += '<div class="hsec"><button class="btn' + (S.selected === acId ? ' on' : '') + '" data-select="' + acId + '">' + (S.selected === acId ? '✔ Основной самолёт' : 'Сделать основным') + '</button></div>';
        h += '<h3>Модернизации</h3><div class="ups">' + this.upgradesHtml(acId) + '</div>';
        h += this.skinPicker(acId);
        h += '<h3>Загрузка по умолчанию</h3>' + this.loadoutEditor(acId);
      }
      h += '</div></div>';
      return h;
    },
    statVals: function (acId) {
      var s = SF.AC[acId], m = SF.Save.mods(acId);
      return { vmax: s.vmax * m.vmax, turn: s.turn * m.turn, roll: s.roll * m.roll, hp: s.hp * m.hp, radar: (s.radar || 15000) * m.radar, fuel: (s.fuel || 600) * m.fuel, load: s.load || 0 };
    },
    STAT_NAMES: { vmax: ['Макс. скорость', 'км/ч'], turn: ['Скорость разворота', '°/с'], roll: ['Скорость крена', '°/с'], hp: ['Живучесть', ''], radar: ['Дальность РЛС', 'км'], fuel: ['Запас топлива', ''], load: ['Боевая нагрузка', 'кг'] },
    statBars: function (acId) {
      var v = this.statVals(acId), s = SF.AC[acId], h = '<div class="stats">', self = this;
      Object.keys(this.STAT_NAMES).forEach(function (k) {
        var val = k === 'radar' ? Math.round(v[k] / 1000) : Math.round(v[k]);
        h += '<div class="srow"><span>' + self.STAT_NAMES[k][0] + '</span><div class="sbar"><i style="width:' + Math.min(100, v[k] / STAT_MAX[k] * 100) + '%"></i></div><b>' + fmt(val) + ' ' + self.STAT_NAMES[k][1] + '</b></div>';
      });
      h += '<div class="srow small">Пушка: ' + (s.gun ? esc(s.gun.name) + ' (' + s.gun.ammo + ')' : 'нет') + ' · Ловушки ' + (s.flares || 0) + ' · ЭПР ' + (s.rcs || 1) + (s.carrier ? ' · палубный' : '') + (s.vtol ? ' · СВВП' : '') + (s.bay ? ' · внутренний отсек' : '') + '</div>';
      return h + '</div>';
    },
    compareTable: function (a, b) {
      var va = this.statVals(a), vb = this.statVals(b), self = this;
      var h = '<table class="cmp"><tr><th></th><th>' + esc(SF.AC[a].name) + '</th><th>' + esc(SF.AC[b].name) + '</th></tr>';
      Object.keys(this.STAT_NAMES).forEach(function (k) {
        var x = va[k], y = vb[k], f = k === 'radar' ? function (n) { return Math.round(n / 1000); } : Math.round;
        h += '<tr><td>' + self.STAT_NAMES[k][0] + '</td><td class="' + (x > y ? 'better' : x < y ? 'worse' : '') + '">' + fmt(f(x)) + '</td><td class="' + (y > x ? 'better' : y < x ? 'worse' : '') + '">' + fmt(f(y)) + '</td></tr>';
      });
      return h + '</table>';
    },
    upgradesHtml: function (acId) {
      var spec = SF.AC[acId], h = '';
      SF.UPGRADES.forEach(function (u) {
        var lvl = SF.Save.upLevel(acId, u.id), inst = SF.Save.upInstalled(acId, u.id);
        var next = lvl < u.max ? lvl + 1 : null;
        var req = next ? SF.upgradeReq(spec, u.id, next) : null;
        var cost = next ? SF.upgradeCost(spec, u.id, next) : 0;
        h += '<div class="uprow"><div><b>' + u.name + '</b> <small>' + u.desc + '</small><div class="pips">';
        for (var i = 1; i <= u.max; i++) h += '<i class="' + (i <= inst ? 'inst' : i <= lvl ? 'own' : '') + '"></i>';
        h += '</div></div><div class="upact">';
        if (next) h += '<button class="btn small" data-buy="' + u.id + '">Купить ур.' + next + ' · ' + fmt(cost) + ' ₡</button>' + (req && req.rank ? '<small>звание: ' + SF.RANKS[req.rank].name + '</small>' : '');
        if (lvl > 0) h += '<button class="btn small ghost" data-inst="' + u.id + '" data-d="-1"' + (inst <= 0 ? ' disabled' : '') + '>Снять</button><button class="btn small ghost" data-inst="' + u.id + '" data-d="1"' + (inst >= lvl ? ' disabled' : '') + '>Установить</button>';
        h += '</div></div>';
      });
      return h;
    },

    // ---------- дерево ----------
    scr_tree: function (nat) {
      nat = nat || this.treeNat || 'us'; this.treeNat = nat;
      var h = this.topbar('Дерево техники') + '<div class="tabs">' + Object.keys(SF.NATIONS).map(function (n) { return '<button class="tab' + (n === nat ? ' on' : '') + '" data-go="tree" data-arg="' + n + '">' + SF.NATIONS[n].flag + ' ' + SF.NATIONS[n].name + '</button>'; }).join('') + '</div>';
      var list = SF.AIRCRAFT.filter(function (a) { return a.nation === nat; });
      var classes = Object.keys(SF.CLASSES).filter(function (c) { return list.some(function (a) { return a.cls === c; }); });
      h += '<div class="tree">';
      classes.forEach(function (c) {
        h += '<div class="tcol"><div class="thead">' + SF.CLASSES[c] + '</div>';
        list.filter(function (a) { return a.cls === c; }).sort(function (a, b) { return a.tier - b.tier; }).forEach(function (a, i, arr) {
          var u = SF.Save.isUnlocked(a.id), m = SF.MISSION[a.unlock];
          if (i) h += '<div class="tlink' + (u ? ' on' : '') + '"></div>';
          h += '<div class="tnode' + (u ? ' on' : '') + '" data-hac="' + a.id + '"><b>' + esc(a.name) + '</b><small>Ранг ' + ['I', 'II', 'III', 'IV', 'V'][a.tier - 1] + '</small><span>' + (a.unlock === 'start' ? 'Доступен с начала' : u ? '✔ Открыт' : '🔒 Миссия «' + (m ? esc(m.name) : a.unlock) + '»') + '</span></div>';
        });
        h += '</div>';
      });
      return h + '</div><p class="small center">Выполнили нужную миссию — самолёт сразу появляется в ангаре. Никаких очков исследования и покупки машин.</p>';
    },

    // ---------- статистика ----------
    scr_stats: function () {
      var st = SF.Save.data.stats, S = SF.Save.data;
      var rows = [['Вылетов', st.flights], ['Успешных миссий', st.wins], ['Сбито самолётов', st.airKills], ['Уничтожено наземных целей', st.groundKills], ['Потоплено кораблей', st.shipKills], ['Сброшено бомб', st.bombs], ['Попаданий бомб', st.bombHits], ['Выпущено ракет', st.missiles], ['Посадок', st.landings], ['Посадок на авианосец', st.carrierLandings], ['Потеряно самолётов', st.deaths], ['Катапультирований', st.ejects], ['Огонь по своим', st.friendly], ['Налёт', Math.round(st.time / 60) + ' мин']];
      var h = this.topbar('Статистика') + '<div class="statpage"><table class="btab">' + rows.map(function (r) { return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>';
      h += '<div><h3>Пройденные миссии</h3><table class="btab">' + SF.MISSIONS.filter(function (m) { return S.done[m.id]; }).map(function (m) { var d = S.done[m.id]; return '<tr><td>' + esc(m.name) + '</td><td><span class="grade g' + d.grade + '">' + d.grade + '</span> ' + d.score + ' · ×' + d.n + '</td></tr>'; }).join('') + '</table></div></div>';
      return h;
    },

    // ---------- настройки ----------
    scr_settings: function () {
      var s = SF.Save.data.settings;
      function opt(key, vals) { return '<select data-set="' + key + '">' + vals.map(function (v) { return '<option value="' + v[0] + '"' + (String(s[key]) === String(v[0]) ? ' selected' : '') + '>' + v[1] + '</option>'; }).join('') + '</select>'; }
      var h = this.topbar('Настройки') + '<div class="settings"><div class="setcol">';
      h += '<label>Графика ' + opt('quality', [['low', 'Низкая'], ['medium', 'Средняя'], ['high', 'Высокая']]) + '</label>';
      h += '<label>Сложность ' + opt('difficulty', [['easy', 'Лёгкая'], ['normal', 'Нормальная'], ['hard', 'Сложная']]) + '</label>';
      h += '<label>Громкость <input type="range" min="0" max="1" step="0.05" data-set="volume" value="' + s.volume + '"></label>';
      h += '<label>Чувствительность управления <input type="range" min="0.4" max="1.8" step="0.05" data-set="sens" value="' + s.sens + '"></label>';
      h += '<label><input type="checkbox" data-set="voice"' + (s.voice ? ' checked' : '') + '> Озвучка радиосообщений (синтез речи)</label>';
      h += '<label><input type="checkbox" data-set="invert"' + (s.invert ? ' checked' : '') + '> Инвертировать тангаж</label>';
      h += '<label><input type="checkbox" data-set="mouse"' + (s.mouse ? ' checked' : '') + '> Управление мышью (захват указателя кликом в полёте)</label>';
      h += '<label><input type="checkbox" data-set="bombCam"' + (s.bombCam !== false ? ' checked' : '') + '> Камера бомбы (окно с падающей бомбой, как в War Thunder)</label>';
      h += '<label><input type="checkbox" data-set="hardcore"' + (s.hardcore ? ' checked' : '') + '> Хардкор: одна жизнь пилота (награды ×1.5, гибель или плен — конец карьеры и −50% кредитов)</label>';
      h += '<label>Метки целей ' + opt('realism', [['real', 'Реализм: только обнаруженные, район задачи'], ['arcade', 'Аркада: все цели с дальностью']]) + '</label>';
      h += '<label>HUD ' + opt('hud', [[1, 'Включён'], [0, 'Минимальный']]) + '</label>';
      h += '<label>Сенсорное управление ' + opt('touch', [['auto', 'Авто'], ['on', 'Вкл'], ['off', 'Выкл']]) + '</label>';
      h += '<label>Управление на телефоне ' + opt('tctl', [['stick', 'Ручка (касание в любом месте слева)'], ['tilt', 'Наклон телефона (гироскоп)']]) + '</label>';
      h += '<label>Лётная модель ' + opt('fm', [['real', 'Реалистичная: угол атаки, срыв, скольжение, инерция'], ['arcade', 'Аркадная (упрощённая)']]) + '</label>';
      h += '<button class="btn danger" data-reset="1">Сбросить прогресс</button></div><div class="setcol"><h3>Клавиши</h3><div class="keys">';
      var custom = s.keys || {};
      Object.keys(SF.DEFAULT_KEYS).forEach(function (a) {
        var k = custom[a] ? custom[a] : SF.DEFAULT_KEYS[a].join(' / ');
        h += '<div class="krow"><span>' + SF.KEY_NAMES[a] + '</span><button class="kbtn" data-rebind="' + a + '">' + k.replace(/Key|Digit/g, '') + '</button></div>';
      });
      h += '</div><button class="btn small ghost" data-resetkeys="1">Сбросить клавиши</button></div></div>';
      return h;
    },
    finishRebind: function (code) {
      var a = this.rebind; this.rebind = null;
      if (code !== 'Escape') { SF.Save.data.settings.keys[a] = code; SF.Save.save(); SF.Game.rebuildKeyMap(); }
      this.show('settings');
    },

    scr_help: function () {
      var rows = [['W / S', 'Тяга больше / меньше'], ['A / D', 'Крен'], ['↓ / ↑', 'Тангаж (нос вверх / вниз)'], ['Q / E (← / →)', 'Рыскание'], ['Shift', 'Форсаж (на палубе — катапульта)'], ['Пробел', 'Пушка'], ['Enter / правый Ctrl', 'Пуск / сброс выбранного оружия'], ['1–9, H', 'Выбор оружия'], ['R', 'Захват цели (повторно — следующая)'], ['B', 'Бомбовый отсек'], ['N', 'Серия сброса (1/2/4/8/все)'], ['Z / X', 'Ловушки / диполи'], ['G / F', 'Шасси / закрылки (СВВП: сопла)'], ['C / V', 'Камера / камера оружия'], ['M / Tab', 'Карта / сведения'], ['T, затем 1–6', 'Команды ведомым: строй, свободная охота, атаковать мою цель, прикрыть бомбардировщики, прикрыть меня, на базу'], ['K', 'Ускорение времени (вне боя)'], ['J дважды', 'Катапультирование'], ['Esc', 'Пауза'], ['Backspace', 'Завершить миссию после выполнения']];
      return this.topbar('Управление') + '<div class="help"><table class="btab">' + rows.map(function (r) { return '<tr><td><kbd>' + r[0] + '</kbd></td><td>' + r[1] + '</td></tr>'; }).join('') + '</table>' +
        '<div class="helptext"><h3>Советы</h3><p><b>Бомбометание:</b> откройте отсек (B), выберите бомбы, совместите круг CCIP (жёлтый) с целью и нажмите Enter. Показывается время до падения и оценка точности.</p><p><b>Посадка:</b> выпустите шасси (G) и закрылки (F), выдерживайте глиссаду ~3° по подсказкам справа. На авианосце цельтесь в тросы — зацеп сам остановит самолёт.</p><p><b>Ракеты:</b> ИК — захват головкой в конусе (тон), радарные — захват R. Противорадиолокационные — только по включённым РЛС.</p><p><b>Дозаправка:</b> подойдите сзади к конусу заправщика (жёлтый круг) и уравняйте скорость.</p><p><b>Свои / чужие:</b> синие маркеры — союзники. Огонь по своим штрафуется.</p></div></div>';
    },

    scr_free: function () { return this.scr_brief('free'); },

    // ---------- итоги ----------
    showDebrief: function (r) {
      this.show('debrief', r);
    },
    scr_debrief: function (r) {
      this.lastResult = r;
      this.after = function () { UI.setPreview(SF.Game.playerSpec.id); };
      var title = r.success === null ? 'Полёт завершён' : r.success ? 'ЗАДАНИЕ ВЫПОЛНЕНО' : 'ЗАДАНИЕ ПРОВАЛЕНО';
      var h = '<div class="debrief"><h1 class="' + (r.success === false ? 'fail' : 'ok') + '">' + title + '</h1><h2>' + esc(r.mission.name) + '</h2>' + (r.reason ? '<p class="small">' + esc(r.reason) + '</p>' : '');
      h += '<div class="dgrid"><div><div class="biggrade g' + r.grade + '">' + r.grade + '</div><div class="center">Очки: ' + r.score + '/100</div><div class="rewards">' + (r.credits >= 0 ? '+' : '−') + fmt(Math.abs(r.credits)) + ' ₡ · +' + fmt(r.xp) + ' XP</div>' + (r.notes && r.notes.length ? '<div class="dnotes">' + r.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div>' : '') + (r.rankUp ? '<div class="newbadge">Новое звание: ' + r.rankUp + '</div>' : '') + (r.newly.length ? '<div class="newbadge">Открыт самолёт: ' + r.newly.map(function (id) { return SF.AC[id].name; }).join(', ') + '</div>' : '') + '</div>';
      h += '<div><h3>Задачи</h3>' + r.objectives.map(function (o) { return '<div class="obj ' + o.state + (o.primary ? '' : ' sec') + '">' + (o.state === 'done' ? '✔' : o.state === 'failed' ? '✖' : '–') + ' ' + esc(o.text) + '</div>'; }).join('') + '</div>';
      h += '<div><h3>Статистика</h3><table class="btab">' + r.stats.map(function (s) { return '<tr><td>' + s[0] + '</td><td>' + s[1] + '</td></tr>'; }).join('') + '</table></div></div>';
      h += '<div class="dbtns"><button class="btn big" data-retry="1">Повторить</button><button class="btn" data-go="brief" data-arg="' + r.mission.id + '">К брифингу</button>' + (r.newly.length ? '<button class="btn" data-hac="' + r.newly[0] + '">В ангар</button>' : '') + '<button class="btn ghost" data-go="camp" data-arg="' + (r.mission.camp === 'free' ? 'us' : r.mission.camp) + '">К миссиям</button><button class="btn ghost" data-go="menu">Меню</button></div></div>';
      return h;
    },

    pauseMenu: function (on) {
      var p = el('pause');
      p.style.display = on ? 'flex' : 'none';
      if (on) {
        var g = SF.Game, m = g.mission;
        p.innerHTML = '<div class="pbox"><h2>Пауза</h2><p>' + esc(m.name) + '</p>' + g.objectives.filter(function (o) { return o.state !== 'hidden'; }).map(function (o) { return '<div class="obj ' + o.state + (o.primary ? '' : ' sec') + '">' + (o.state === 'done' ? '✔' : o.state === 'failed' ? '✖' : o.primary ? '◆' : '◇') + ' ' + esc(o.text) + '</div>'; }).join('') +
          '<div class="dbtns"><button class="btn big" data-pause="resume">Продолжить</button><button class="btn" data-pause="restart">Начать заново</button>' + (g.missionDoneFlag ? '<button class="btn" data-pause="finish">Завершить миссию</button>' : '') + '<button class="btn ghost" data-pause="quit">Выйти в меню</button></div>' +
          '<p class="small">Громкость <input type="range" min="0" max="1" step="0.05" id="pvol" value="' + SF.Save.data.settings.volume + '"></p></div>';
        var self = this;
        p.onclick = function (e) {
          var a = e.target.getAttribute('data-pause'); if (!a) return;
          if (a === 'resume') g.togglePause();
          if (a === 'restart') { p.style.display = 'none'; self.launch(self.lastLaunch); }
          if (a === 'finish') { p.style.display = 'none'; g.paused = false; g.finish(true); }
          if (a === 'quit') { p.style.display = 'none'; g.paused = false; g.running = false; g.over = true; SF.Audio.stopLoops(); g.renderer.domElement.style.filter = ''; SF.HUD.end(); self.show('menu'); }
        };
        el('pvol').oninput = function () { SF.Save.data.settings.volume = +this.value; SF.Audio.setVolume(+this.value); SF.Save.save(); };
      }
    },

    // ---------- запуск ----------
    launch: function (cfg) {
      this.lastLaunch = cfg;
      var m = cfg.mission;
      this.root.style.display = 'none';
      el('pause').style.display = 'none';
      el('loading').style.display = 'flex';
      var self = this;
      setTimeout(function () {
        try {
          SF.Audio.init();
          SF.Game.start(m, cfg.ac, cfg.loadout);
        } catch (e) {
          console.error(e);
          el('loading').style.display = 'none';
          self.show('menu'); self.toast('Ошибка запуска миссии: ' + e.message);
          return;
        }
        el('loading').style.display = 'none';
        self.buildTouch();
        if (SF.Tilt.on && !SF.Tilt.raw && self.touchEnabled()) self.toast('Управление наклоном: нажмите «⟲ Наклон», держа телефон в удобном положении');
      }, 30);
    },
    buildTouch: function () {
      var t = el('touch');
      if (!this.touchEnabled()) { t.style.display = 'none'; return; }
      t.style.display = 'block';
      if (t.dataset.built) return;
      t.dataset.built = 1;
      t.innerHTML =
        '<div class="tthr" id="tthr"><div class="tthr-ab">ФОРС</div><i id="tthrfill"></i><b id="tthrknob"></b><span id="tthrval">0%</span></div>' +
        '<div class="tzone" id="tzone"></div>' +
        '<div class="stick" id="tstick"><i></i></div>' +
        '<div class="tped" id="tped"><em>◄</em><span>ПЕДАЛИ</span><em>►</em><b></b></div>' +
        '<button class="tcal" id="tcal">⟲ Наклон<br><small>калибровка</small></button>' +
        '<div class="ttop">' + [['cam', '◉', 'Камера'], ['map', '▦', 'Карта'], ['gear', '⊥', 'Шасси'], ['flaps', '≋', 'Закр.'], ['bay', '▭', 'Отсек'], ['salvo', '⋮', 'Серия'], ['ecm', '≈', 'РЭБ'], ['pause', 'II', 'Пауза']].map(function (b) { return '<button class="tsm" data-t="' + b[0] + '"><span>' + b[1] + '</span><small>' + b[2] + '</small></button>'; }).join('') + '</div>' +
        '<div class="tact">' +
        '<button class="tb tfire" data-t="fire"><span>ПУСК</span></button>' +
        '<button class="tb tgun" data-t="gun"><span>ПУШКА</span></button>' +
        '<button class="tb tlock" data-t="lock"><span>ЗАХВАТ</span></button>' +
        '<button class="tb tnext" data-t="next"><span>ОРУЖИЕ</span></button>' +
        '<button class="tb tflare" data-t="flare"><span>ЛОВУШКИ</span></button>' +
        '</div>';
      var G = SF.Game, stick = el('tstick'), knob = stick.firstChild, zone = el('tzone'), sid = null, c0 = null;
      // плавающая ручка: касание в любом месте левой половины экрана ставит ручку под палец
      function stickStart(e) {
        if (SF.Tilt.on) return;
        var tt = e.changedTouches[0]; sid = tt.identifier;
        var R = stick.offsetWidth / 2, pr = t.getBoundingClientRect();
        c0 = { x: tt.clientX, y: tt.clientY, R: R };
        stick.style.left = (tt.clientX - pr.left - R) + 'px'; stick.style.top = (tt.clientY - pr.top - R) + 'px'; stick.style.bottom = 'auto';
        stick.classList.add('act'); e.preventDefault();
      }
      function stickMove(e) {
        for (var i = 0; i < e.changedTouches.length; i++) { var tt = e.changedTouches[i]; if (tt.identifier !== sid || !c0) continue; var dx = (tt.clientX - c0.x) / c0.R, dy = (tt.clientY - c0.y) / c0.R; var l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          // мягкая кривая: точнее в центре
          G.touch.roll = dx * Math.abs(dx) * 0.7 + dx * 0.3; G.touch.pitch = dy * Math.abs(dy) * 0.7 + dy * 0.3; knob.style.transform = 'translate(' + dx * c0.R * 0.62 + 'px,' + dy * c0.R * 0.62 + 'px)'; }
        e.preventDefault();
      }
      function stickEnd(e) {
        for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === sid) {
          sid = null; G.touch.roll = 0; G.touch.pitch = 0; knob.style.transform = ''; stick.classList.remove('act');
          stick.style.left = ''; stick.style.top = ''; stick.style.bottom = '';
        }
      }
      [zone, stick].forEach(function (z) {
        z.addEventListener('touchstart', stickStart, { passive: false });
        z.addEventListener('touchmove', stickMove, { passive: false });
        z.addEventListener('touchend', stickEnd); z.addEventListener('touchcancel', stickEnd);
      });
      // педали: горизонтальная полоса, пружинит в центр
      var ped = el('tped'), pedK = ped.querySelector('b'), pid = null;
      function pedSet(e) {
        for (var i = 0; i < e.changedTouches.length; i++) { var tt = e.changedTouches[i]; if (e.type === 'touchstart') pid = tt.identifier; if (tt.identifier !== pid) continue;
          var r = ped.getBoundingClientRect(), v = Math.max(-1, Math.min(1, ((tt.clientX - r.left) / r.width - 0.5) * 2.3));
          G.touch.yaw = v; pedK.style.left = (50 + v * 43) + '%'; }
        e.preventDefault();
      }
      ped.addEventListener('touchstart', pedSet, { passive: false });
      ped.addEventListener('touchmove', pedSet, { passive: false });
      function pedEnd() { pid = null; G.touch.yaw = 0; pedK.style.left = '50%'; }
      ped.addEventListener('touchend', pedEnd); ped.addEventListener('touchcancel', pedEnd);
      el('tcal').addEventListener('click', function () { SF.Tilt.request(function () { SF.Tilt.calibrate(); SF.UI.toast('Наклон откалиброван: держите телефон так — это нейтраль'); }); });
      SF.Tilt.setMode();
      // РУД: вертикальный ползунок, верхняя зона — форсаж
      var thr = el('tthr');
      function setThr(e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var r = thr.getBoundingClientRect(), v = 1 - (e.changedTouches[i].clientY - r.top) / r.height;
          var was = G.touch.thr; G.touch.thr = Math.max(0, Math.min(1, v));
          if (G.touch.thr > 0.97 && !(was > 0.97)) G.press('ab');
        }
        e.preventDefault();
      }
      thr.addEventListener('touchstart', setThr, { passive: false });
      thr.addEventListener('touchmove', setThr, { passive: false });
      t.querySelectorAll('[data-t]').forEach(function (b) {
        var a = b.getAttribute('data-t');
        b.addEventListener('touchstart', function (e) { e.preventDefault(); b.classList.add('on'); if (a === 'pause') { G.togglePause(); return; } G.touch.buttons[a] = true; G.press(a); }, { passive: false });
        b.addEventListener('touchend', function (e) { e.preventDefault(); b.classList.remove('on'); G.touch.buttons[a] = false; }, { passive: false });
        b.addEventListener('touchcancel', function () { b.classList.remove('on'); G.touch.buttons[a] = false; });
      });
    },
    // обновление экранного управления под текущий самолёт
    touchFrame: function (g) {
      var t = el('touch'); if (!t || t.style.display !== 'block') return;
      var p = g.player; if (!p) return;
      Tilt.frame(g);
      if (g.touch.thr == null) g.touch.thr = p.throttle;
      var v = g.touch.thr;
      el('tthrfill').style.height = (v * 100) + '%';
      el('tthrknob').style.bottom = 'calc(' + (v * 100) + '% - 14px)';
      el('tthrval').textContent = v > 0.97 && p.spec.ab !== false ? 'ФОРС' : Math.round(v * 100) + '%';
      var bay = t.querySelector('[data-t=bay]'), salvo = t.querySelector('[data-t=salvo]');
      var hasBay = !!p.spec.bay; if (bay.hidden === hasBay) { bay.hidden = !hasBay; salvo.hidden = !hasBay; }
      var w = SF.WEAPONS[p.slots[p.sel]];
      var lbl = t.querySelector('.tfire span'), txt = w ? (w.short || w.name).split(' ')[0] + ' ' + p.ammo[p.slots[p.sel]] : '—';
      if (lbl.textContent !== txt) lbl.textContent = txt;
    },

    // ---------- события ----------
    onClick: function (e) {
      var t = e.target.closest('[data-go],[data-mission],[data-acstep],[data-brief-ac],[data-preset],[data-wadd],[data-savepreset],[data-skin],[data-fly],[data-hnat],[data-hac],[data-select],[data-buy],[data-inst],[data-rebind],[data-resetkeys],[data-reset],[data-retry]');
      if (!t) return;
      SF.Audio.ui && SF.Audio.ui();
      var S = SF.Save.data, d = t.dataset;
      if (d.go) { this.show(d.go, d.arg); return; }
      if (d.acstep) {
        var U = S.unlocked.filter(function (id) { return SF.AC[id]; }), ci = U.indexOf(S.selected);
        S.selected = U[(ci + (+d.acstep) + U.length) % U.length]; SF.Save.save();
        this.setPreview(S.selected); this.show('menu'); return;
      }
      if (d.mission) { var m = SF.MISSION[d.mission]; if (!SF.Missions.available(m)) { this.toast('Миссия ещё закрыта'); return; } this.briefAc = null; this.show('brief', d.mission); return; }
      if (d.briefAc) { if (!SF.Save.isUnlocked(d.briefAc)) { var um = SF.MISSION[SF.AC[d.briefAc].unlock]; this.toast('Откроется после миссии «' + (um ? um.name : '') + '»'); return; } this.briefAc = d.briefAc; this.show('brief', this.brief.id); return; }
      var acId = this.screen === 'brief' ? this.briefAc : this.hangarAc;
      if (d.preset) { S.loadouts[acId] = d.preset === 'clear' ? [] : this.presetLoadout(acId, d.preset); if (d.preset === 'clear') S.loadouts[acId] = [{ id: '_none', count: 0 }]; SF.Save.save(); this.refresh(); return; }
      if (d.wadd) { this.changeWeapon(acId, d.wadd, +d.d); this.refresh(); return; }
      if (d.savepreset) { SF.Save.data.loadouts[acId] = this.currentLoadout(acId); SF.Save.save(); this.toast('Загрузка сохранена'); return; }
      if (d.skin) {
        if (!SF.Save.ownsSkin(acId, d.skin)) { var r = SF.Save.buySkin(acId, d.skin); if (!r.ok) { this.toast(r.msg || 'Недостаточно кредитов'); return; } this.toast('Окраска куплена'); }
        S.skinSel[acId] = d.skin; SF.Save.save(); this.refresh(); return;
      }
      if (d.fly) {
        var m2 = this.brief;
        var lo = this.currentLoadout(acId).filter(function (l) { return l.count > 0 && SF.WEAPONS[l.id]; });
        S.selected = acId; S.lastMission = m2.id; SF.Save.save();
        this.launch({ mission: m2, ac: acId, loadout: lo });
        return;
      }
      if (d.hnat) { this.hangarNat = d.hnat; var first = SF.AIRCRAFT.filter(function (a) { return a.nation === d.hnat; })[0]; this.show('hangar', first.id); return; }
      if (d.hac) {
        this.hangarNat = SF.AC[d.hac].nation;
        var i = S.newUnlocks.indexOf(d.hac); if (i >= 0) { S.newUnlocks.splice(i, 1); SF.Save.save(); }
        this.show('hangar', d.hac); return;
      }
      if (d.select) { S.selected = d.select; SF.Save.save(); this.refresh(); return; }
      if (d.buy) { var res = SF.Save.buyUpgrade(acId, d.buy); this.toast(res.ok ? 'Модернизация установлена' : res.msg); this.refresh(); return; }
      if (d.inst) { SF.Save.setInstalled(acId, d.inst, SF.Save.upInstalled(acId, d.inst) + (+d.d)); this.refresh(); return; }
      if (d.rebind) { this.rebind = d.rebind; t.textContent = 'нажмите клавишу…'; return; }
      if (d.resetkeys) { S.settings.keys = {}; SF.Save.save(); SF.Game.rebuildKeyMap(); this.refresh(); return; }
      if (d.reset) { if (confirm('Сбросить весь прогресс, самолёты и кредиты?')) { SF.Save.reset(); this.show('menu'); } return; }
      if (d.retry) { this.launch(this.lastLaunch); return; }
    },
    refresh: function () {
      var sc = this.root.querySelector('.scr'); var y = sc ? sc.scrollTop : 0;
      var inner = this.root.querySelector('.hinfo, .bright'); var y2 = inner ? inner.scrollTop : 0;
      this.show(this.screen, this.screen === 'brief' ? this.brief.id : this.screen === 'hangar' ? this.hangarAc : undefined);
      sc = this.root.querySelector('.scr'); if (sc) sc.scrollTop = y;
      inner = this.root.querySelector('.hinfo, .bright'); if (inner) inner.scrollTop = y2;
    },
    onChange: function (e) {
      var t = e.target, S = SF.Save.data;
      if (t.dataset.set) {
        var k = t.dataset.set, v = t.type === 'checkbox' ? t.checked : t.value;
        if (k === 'volume' || k === 'sens') v = +v;
        if (k === 'hud') v = +v;
        S.settings[k] = v; SF.Save.save();
        if (k === 'volume') SF.Audio.setVolume(v);
        if (k === 'quality') SF.applyQuality && SF.applyQuality();
        if (k === 'tctl') { if (v === 'tilt') SF.Tilt.request(function (ok) { if (!ok) SF.UI.toast('Нет доступа к датчику движения'); }); SF.Tilt.setMode(); }
      }
      if (t.dataset.free) { var m = SF.MISSION.free; m[t.dataset.free] = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.free === 'start') m.freeCarrier = t.value === 'carrier'; this.refresh(); }
      if (t.dataset.compare !== undefined) { this.compareAc = t.value || null; this.refresh(); }
      if (t.dataset.tail) { S.tail[t.dataset.tail] = t.value.trim().slice(0, 6); SF.Save.save(); this.setPreview(t.dataset.tail); }
    },
    onInput: function (e) {
      var t = e.target;
      if (t.dataset.set === 'volume') { SF.Save.data.settings.volume = +t.value; SF.Audio.setVolume(+t.value); }
    }
  };
})();
