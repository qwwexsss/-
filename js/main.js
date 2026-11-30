import { files } from './files.js';
import { initPlayer } from './player.js';
import { Wallpaper, Orb, WaveBars } from './visuals.js';
import { initUI, frame } from './ui.js';

async function boot() {
  await files.init();
  const visuals = {
    wallpaper: new Wallpaper(document.getElementById('wallpaper')),
    orb: new Orb(document.getElementById('orb')),
    wavebars: new WaveBars(document.getElementById('wavebars')),
  };
  initPlayer();
  await initUI(visuals);

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(64, now - last); last = now;
    try { frame(now, dt); } catch (e) { console.error(e); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const had = !!navigator.serviceWorker.controller;
    let reloaded = false;
    // обновление применяем, только когда музыка на паузе — песня не оборвётся
    const { engine } = await import('./audio.js');
    const tryReload = () => { if (had && !reloaded && !engine.playing) { reloaded = true; location.reload(); } };
    navigator.serviceWorker.addEventListener('controllerchange', () => { pendingReload = true; tryReload(); });
    let pendingReload = false;
    const { bus } = await import('./store.js');
    bus.on('audio:state', () => { if (pendingReload) setTimeout(tryReload, 500); });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
