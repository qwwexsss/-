// Офлайн-оболочка: интерфейс открывается без интернета. Музыка и API не кэшируются (оффлайн-треки лежат в IndexedDB).
const VER = 'wave-v18';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/main.js', 'js/ui.js', 'js/util.js', 'js/store.js', 'js/files.js', 'js/id3.js', 'js/sources.js', 'js/wave.js', 'js/lyrics.js', 'js/audio.js', 'js/player.js', 'js/visuals.js', 'js/search.js', 'js/youtube.js', 'js/custom.js', 'js/playlists.js', 'js/artist.js', 'js/sound.js', 'js/editor.js', 'js/onboarding.js', 'js/features.js', 'js/soundcloud.js',
  'fonts/cormorant-italic-cyrillic.woff2', 'fonts/cormorant-italic-latin.woff2', 'fonts/cormorant-normal-cyrillic.woff2', 'fonts/cormorant-normal-latin.woff2',
  'fonts/montserrat-normal-cyrillic.woff2', 'fonts/montserrat-normal-latin.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // сначала сеть (чтобы обновления приходили сразу), без интернета — из кэша
  e.respondWith(caches.open(VER).then(async (c) => {
    try {
      const res = await Promise.race([fetch(r), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]);
      if (res.ok) c.put(r, res.clone());
      return res;
    } catch {
      return (await c.match(r, { ignoreSearch: true })) || Response.error();
    }
  }));
});
