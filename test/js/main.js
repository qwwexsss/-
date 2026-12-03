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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    SF.applyQuality = function () {
      var q = SF.Save.data.settings.quality;
      var mob = SF.isMobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || ('ontouchstart' in window && innerWidth < 1100);
      // телефон: меньше пикселей — меньше нагрев, картинка почти не теряет в чёткости
      // телефон: раньше картинка рисовалась в 1–1.5 раза при экране в 3 раза — отсюда «мыло»
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mob ? (q === 'high' ? 2.6 : q === 'medium' ? 2 : 1.4) : (q === 'high' ? 2 : q === 'medium' ? 1.5 : 1)));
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
    var last = performance.now();
    function frame() {
      requestAnimationFrame(frame);
      var now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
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
