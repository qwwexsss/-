// SKYFRONT — синтезированный звук (Web Audio API), без внешних файлов.
var SF = window.SF || (window.SF = {});

SF.Audio = (function () {
  var ctx = null, master, sfx, eng = null, noiseBuf = null, enabled = true;
  var vol = 0.7;
  var loops = {};
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { enabled = false; return; }
    master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function noise(loop) { var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = !!loop; return s; }
  function ok() { return enabled && ctx && ctx.state === 'running'; }

  function startEngine(type) {
    if (!ok()) return;
    stopEngine();
    var e = { type: type };
    e.gain = ctx.createGain(); e.gain.gain.value = 0; e.gain.connect(master);
    e.n = noise(true); e.f = ctx.createBiquadFilter(); e.f.type = 'bandpass'; e.f.frequency.value = 600; e.f.Q.value = 0.7;
    e.n.connect(e.f); e.f.connect(e.gain); e.n.start();
    e.o = ctx.createOscillator(); e.o.type = type === 'prop' ? 'square' : 'sawtooth'; e.o.frequency.value = 80;
    e.og = ctx.createGain(); e.og.gain.value = type === 'prop' ? 0.12 : 0.05;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = type === 'prop' ? 400 : 900;
    e.o.connect(lp); lp.connect(e.og); e.og.connect(e.gain); e.o.start();
    if (type === 'prop') {
      e.lfo = ctx.createOscillator(); e.lfo.frequency.value = 18; e.lfoG = ctx.createGain(); e.lfoG.gain.value = 0.08;
      e.lfo.connect(e.lfoG); e.lfoG.connect(e.og.gain); e.lfo.start();
    }
    e.ab = ctx.createGain(); e.ab.gain.value = 0; var an = noise(true); var af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 280;
    an.connect(af); af.connect(e.ab); e.ab.connect(master); an.start(); e.an = an;
    e.w = ctx.createGain(); e.w.gain.value = 0; var wn = noise(true); var wf = ctx.createBiquadFilter(); wf.type = 'highpass'; wf.frequency.value = 1200;
    wn.connect(wf); wf.connect(e.w); e.w.connect(master); wn.start(); e.wn = wn;
    eng = e;
  }
  function stopEngine() {
    if (!eng) return;
    try { eng.n.stop(); eng.o.stop(); eng.an.stop(); eng.wn.stop(); if (eng.lfo) eng.lfo.stop(); } catch (x) { }
    eng.gain.disconnect(); eng.ab.disconnect(); eng.w.disconnect(); eng = null;
  }
  function setEngine(thr, ab, speed, ext, cls, gl) {
    if (!eng || !ok()) return;
    var t = ctx.currentTime;
    var big = cls === 'strategic' || cls === 'medium' || cls === 'stealthb' || cls === 'special';
    var base = eng.type === 'prop' ? 60 : big ? 70 : 110;
    eng.f.frequency.setTargetAtTime((big ? 300 : 500) + thr * (big ? 700 : 1600), t, 0.1);
    eng.o.frequency.setTargetAtTime(base + thr * (eng.type === 'prop' ? 40 : big ? 60 : 160), t, 0.1);
    eng.gain.gain.setTargetAtTime((0.12 + thr * 0.2) * (ext ? 1 : 0.6), t, 0.1);
    eng.ab.gain.setTargetAtTime(ab * 0.35, t, 0.15);
    // ветер: растёт со скоростью, на перегрузке — бафтинг (рваный шум)
    var buf = gl > 5 ? Math.min(0.12, (gl - 5) * 0.025) * (0.6 + Math.random() * 0.8) : 0;
    eng.w.gain.setTargetAtTime(Math.min(0.2, speed / 2200) * (ext ? 1 : 0.55) + buf, t, 0.12);
  }

  function burst(dur, freq, q, g, type, slide, delay) {
    if (!ok()) return;
    var t = ctx.currentTime + (delay || 0);
    var s = noise(false); var f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 1;
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    var gg = ctx.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(gg); gg.connect(sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(freq, dur, g, type, slideTo, delay) {
    if (!ok()) return;
    var t = ctx.currentTime + (delay || 0);
    var o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    var gg = ctx.createGain(); gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(g, t + 0.01); gg.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gg); gg.connect(sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  function loopTone(id, on, freq, g, type) {
    if (!ok()) return;
    var l = loops[id];
    if (on && !l) {
      var o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.value = freq;
      var gg = ctx.createGain(); gg.gain.value = g; o.connect(gg); gg.connect(sfx); o.start();
      loops[id] = { o: o, g: gg };
    } else if (!on && l) { try { l.o.stop(); } catch (e) { } l.g.disconnect(); delete loops[id]; }
    else if (on && l && freq) l.o.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05);
  }
  var gunT = 0;
  return {
    init: init,
    ok: ok,
    setVolume: function (v) { vol = v; if (master) master.gain.value = v; },
    startEngine: startEngine, stopEngine: stopEngine, setEngine: setEngine,
    gun: function (heavy) {
      if (!ok()) return; var now = ctx.currentTime; if (now - gunT < (heavy ? 0.05 : 0.04)) return; gunT = now;
      burst(heavy ? 0.09 : 0.06, heavy ? 500 : 1400, 1.2, heavy ? 0.5 : 0.35, 'bandpass');
    },
    cannon: function (big) { burst(big ? 0.8 : 0.15, big ? 300 : 900, 1, big ? 0.9 : 0.4, 'lowpass', big ? 60 : 200); },
    missile: function () { burst(1.2, 3000, 0.8, 0.5, 'bandpass', 400); },
    release: function () { tone(220, 0.08, 0.2, 'square'); burst(0.25, 400, 1, 0.3); },
    explosion: function (pos, size) {
      if (!ok()) return;
      var d = SF.Game && SF.Game.camera && pos ? SF.Game.camera.position.distanceTo(pos) : 100;
      var g = Math.min(1, size * 25 / Math.max(80, d)); if (g < 0.015) return;
      // звук идёт со скоростью ~340 м/с: дальние разрывы слышны позже и глуше
      var dl = Math.min(3, d / 340), far = Math.min(1, d / 3000);
      burst(1.6 + size * 0.03 + far, 900 - far * 600, 0.7, g, 'lowpass', 50, dl);
      burst(0.3, 2500 - far * 2000, 0.7, g * 0.5 * (1 - far * 0.7), 'lowpass', 300, dl);
      if (size > 15) burst(2.5 + far, 120, 0.6, g * 0.7, 'lowpass', 30, dl + 0.05);
    },
    whistle: function () { tone(1400, 1.6, 0.06, 'sine', 500); },
    beep: function (f, d, g) { tone(f || 880, d || 0.12, g || 0.15, 'square'); },
    lock: function (on, f) { loopTone('lock', on, f || 900, 0.05, 'sine'); },
    warn: function (on) { loopTone('warn', on, 1200, 0.06, 'square'); },
    radio: function () { burst(0.12, 2500, 2, 0.12, 'bandpass'); },
    thunder: function () { burst(3, 200, 0.5, 0.8, 'lowpass', 40); },
    thump: function () { burst(0.4, 200, 1, 0.8, 'lowpass', 50); },
    ui: function () { tone(660, 0.05, 0.08, 'triangle'); },
    stopLoops: function () { Object.keys(loops).forEach(function (k) { loopTone(k, false); }); stopEngine(); }
  };
})();
