// Свои файлы и офлайн-копии: IndexedDB (метаданные и сами аудио лежат в разных хранилищах).
const DB_NAME = 'mywave-db';
let dbp;
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore('meta', { keyPath: 'id' });
      d.createObjectStore('blobs');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const db = () => dbp || (dbp = open());

function req(store, mode, fn) {
  return db().then((d) => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r && r.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}

const coverUrls = new Map();
function toTrack(m) {
  let cover = m.coverUrl || null;
  if (m.coverBlob) {
    if (!coverUrls.has(m.id)) coverUrls.set(m.id, URL.createObjectURL(m.coverBlob));
    cover = coverUrls.get(m.id);
  }
  return {
    id: m.id, src: m.src, title: m.title, artist: m.artist, album: m.album, cover,
    duration: m.duration, genre: m.genre, url: m.url, local: m.kind === 'local', offline: true, added: m.added,
  };
}

export const files = {
  offlineIds: new Set(),
  async init() {
    try {
      const all = await req('meta', 'readonly', (s) => s.getAll());
      this.offlineIds = new Set((all || []).map((m) => m.id));
    } catch { /* IndexedDB недоступна — работаем без офлайна */ }
  },
  async put(meta, blob) {
    await req('meta', 'readwrite', (s) => s.put(meta));
    await req('blobs', 'readwrite', (s) => s.put(blob, meta.id));
    this.offlineIds.add(meta.id);
  },
  async blob(id) { return req('blobs', 'readonly', (s) => s.get(id)); },
  async list(kind) {
    const all = (await req('meta', 'readonly', (s) => s.getAll())) || [];
    return all.filter((m) => !kind || m.kind === kind).sort((a, b) => (b.added || 0) - (a.added || 0)).map(toTrack);
  },
  async search(q) {
    const s = q.toLowerCase();
    return (await this.list('local')).filter((t) => (t.title + ' ' + t.artist + ' ' + (t.album || '')).toLowerCase().includes(s));
  },
  async del(id) {
    await req('meta', 'readwrite', (s) => s.delete(id));
    await req('blobs', 'readwrite', (s) => s.delete(id));
    this.offlineIds.delete(id);
    if (coverUrls.has(id)) { URL.revokeObjectURL(coverUrls.get(id)); coverUrls.delete(id); }
  },
  has(id) { return this.offlineIds.has(id); },
};
