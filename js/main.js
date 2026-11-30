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
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
