// Минимальный разбор ID3v2: название, исполнитель, альбом, обложка.
function syncsafe(v, o) { return ((v.getUint8(o) & 0x7f) << 21) | ((v.getUint8(o + 1) & 0x7f) << 14) | ((v.getUint8(o + 2) & 0x7f) << 7) | (v.getUint8(o + 3) & 0x7f); }

function decode(bytes, enc) {
  try {
    if (enc === 1) {
      if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
      if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (enc === 2) return new TextDecoder('utf-16be').decode(bytes);
    if (enc === 3) return new TextDecoder('utf-8').decode(bytes);
    return new TextDecoder('windows-1252').decode(bytes);
  } catch { return ''; }
}
const clean = (s) => s.replace(/\0+$/g, '').replace(/\0/g, ' ').trim();

export async function readTags(file) {
  const out = {};
  try {
    const head = await file.slice(0, 10).arrayBuffer();
    const hv = new DataView(head);
    if (hv.getUint8(0) !== 0x49 || hv.getUint8(1) !== 0x44 || hv.getUint8(2) !== 0x33) return out;
    const ver = hv.getUint8(3);
    const size = syncsafe(hv, 6);
    const buf = await file.slice(0, Math.min(10 + size, 8 * 1024 * 1024)).arrayBuffer();
    const v = new DataView(buf);
    const bytes = new Uint8Array(buf);
    let p = 10;
    const end = buf.byteLength;
    while (p + 10 < end) {
      const id = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]);
      if (!/^[A-Z0-9]{4}$/.test(id)) break;
      const fs = ver === 4 ? syncsafe(v, p + 4) : v.getUint32(p + 4);
      const data = bytes.subarray(p + 10, Math.min(p + 10 + fs, end));
      p += 10 + fs;
      if (!fs) continue;
      if (id === 'TIT2') out.title = clean(decode(data.subarray(1), data[0]));
      else if (id === 'TPE1') out.artist = clean(decode(data.subarray(1), data[0]));
      else if (id === 'TALB') out.album = clean(decode(data.subarray(1), data[0]));
      else if (id === 'TCON') out.genre = clean(decode(data.subarray(1), data[0]));
      else if (id === 'APIC' && !out.cover) {
        const enc = data[0];
        let i = 1;
        while (i < data.length && data[i] !== 0) i++;
        const mime = String.fromCharCode(...data.subarray(1, i)) || 'image/jpeg';
        i += 2; // нуль + тип картинки
        if (enc === 1 || enc === 2) { while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2; i += 2; }
        else { while (i < data.length && data[i] !== 0) i++; i += 1; }
        if (i < data.length) out.cover = new Blob([data.slice(i)], { type: mime.includes('/') ? mime : 'image/jpeg' });
      }
    }
  } catch { /* не критично */ }
  return out;
}
