// SKYFRONT — точка входа.
var SF = window.SF || (window.SF = {});

(function () {
  function boot() {
    SF.Save.load();
    var canvas = document.getElementById('game');
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: SF.Save.data.settings.quality !== 'low', logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    } catch (e) {
      document.getElementById('loading').innerHTML = '<div>Не удалось инициализировать WebGL. Обновите браузер или включите аппаратное ускорение.</div>';
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // плёночная тональная кривая: мягче пересветы неба и облаков, сочнее цвета
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    SF.applyQuality = function () {
      var q = SF.Save.data.settings.quality;
      var mob = SF.isMobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || ('ontouchstart' in window && innerWidth < 1100);
      // телефон: меньше пикселей — меньше нагрев, картинка почти не теряет в чёткости
      // телефон: раньше картинка рисовалась в 1–1.5 раза при экране в 3 раза — отсюда «мыло»
      var dpr = window.devicePixelRatio || 1;
      SF.dprMax = Math.min(dpr, mob ? (q === 'high' ? 3 : q === 'medium' ? 2 : 1.4) : (q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
      SF.dprMin = Math.min(SF.dprMax, mob ? 1.25 : 0.85);
      SF.dprCur = SF.dprMax;
      renderer.setPixelRatio(SF.dprCur);
      renderer.setSize(innerWidth, innerHeight);
    };
    SF.applyQuality();
    SF.renderer = renderer;
    SF.Audio.setVolume(SF.Save.data.settings.volume);
    SF.Game.init(renderer);
    SF.HUD.init();
    SF.UI.init(renderer);
    addEventListener('resize', function () { renderer.setSize(innerWidth, innerHeight); });
    // захват указателя для управления мышью
    canvas.addEventListener('click', function () { if (SF.Game.running && SF.Save.data.settings.mouse && !document.pointerLockElement && canvas.requestPointerLock) canvas.requestPointerLock(); });
    // первая пользовательская активность включает звук
    addEventListener('pointerdown', function () { SF.Audio.init(); }, { once: true });
    addEventListener('keydown', function () { SF.Audio.init(); }, { once: true });
    var last = performance.now(), dyn = { t: 0, n: 0, hold: 0 };
    function frame() {
      requestAnimationFrame(frame);
      var now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
      // динамическое разрешение: держим ~60 кадров/с, чёткость подстраивается сама
      if (SF.Game.running && !SF.Game.paused && raw < 0.5) {
        dyn.t += raw; dyn.n++; dyn.hold -= raw;
        if (dyn.t > 1.5) {
          var fps = dyn.n / dyn.t; dyn.t = 0; dyn.n = 0;
          var cur = SF.dprCur;
          if (fps < 50 && cur > SF.dprMin) { cur = Math.max(SF.dprMin, cur * (fps < 38 ? 0.8 : 0.9)); dyn.hold = 8; }
          else if (fps > 58 && cur < SF.dprMax && dyn.hold <= 0) cur = Math.min(SF.dprMax, cur + 0.1);
          if (Math.abs(cur - SF.dprCur) > 0.01) { SF.dprCur = cur; renderer.setPixelRatio(cur); renderer.setSize(innerWidth, innerHeight); }
          SF.fps = Math.round(fps);
        }
      }
      try {
        if (SF.Game.running) SF.Game.loop();
        else SF.UI.renderPreview(dt);
      } catch (e) {
        console.error(e);
        if (SF.Game.running) { SF.Game.running = false; SF.HUD.end(); SF.UI.show('menu'); SF.UI.toast('Ошибка: ' + e.message); }
      }
    }
    document.getElementById('loading').style.display = 'none';
    frame();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
