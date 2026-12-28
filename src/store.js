// Everything stays on this device: entries in localStorage, photos in IndexedDB.
import { cleanData, mergeOldReset } from './logic.js';

const KEY = 'reset';
const OLD_KEY = 'journey'; // the earlier version; read once, never changed

export function load() {
  let text = null;
  try {
    text = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!text) return { data: null, broken: false };
    const data = cleanData(JSON.parse(text));
    if (data) return { data, broken: false };
  } catch { /* handled below */ }
  // Never overwrite data that can't be read: keep a copy first.
  try { if (text) localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, text); } catch { /* storage is off */ }
  return { data: null, broken: true };
}
export function store(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export const onOtherTab = (fn) => addEventListener('storage', (e) => { if (e.key === KEY) fn(); });

// ---------- photos ----------
let opening;
function db() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('reset', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = undefined; reject(req.error); };
  });
  return opening;
}
async function run(mode, work) {
  const tx = (await db()).transaction('photos', mode);
  const req = work(tx.objectStore('photos'));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
export const getPhoto = (id) => run('readonly', (s) => s.get(id));
export const deletePhotos = (ids) => run('readwrite', (s) => { for (const id of ids) s.delete(id); });
export const photoIds = () => run('readonly', (s) => s.getAllKeys());
export const putPhotos = (entries) => run('readwrite', (s) => { for (const [id, blob] of entries) s.put(blob, id); });

// Shrinks a photo and drops its hidden data, such as where it was taken.
export async function shrink(file, max = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.8));
    if (!blob) throw new Error('no image');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------- backup ----------
const toBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result.slice(r.result.indexOf(',') + 1));
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});
export async function makeBackup(data) {
  const parts = [JSON.stringify(data).slice(0, -1), ',"photos":{'];
  let missing = 0, first = true;
  for (const t of data.treats.filter((x) => x.photo)) {
    const blob = await getPhoto(t.id);
    if (!blob) { missing += 1; continue; }
    parts.push(`${first ? '' : ','}${JSON.stringify(t.id)}:"${await toBase64(blob)}"`);
    first = false;
  }
  parts.push('}}');
  return { parts, missing };
}
const toBlob = (b64) => new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
// Reads a backup without changing anything. Returns null if it isn't one.
export function readBackup(text, current) {
  try {
    const raw = JSON.parse(text);
    if (Array.isArray(raw?.entries)) {
      if (!current) return { needsSetup: true };
      const old = mergeOldReset(raw, current);
      return old?.data ? { ...old, merge: true, photos: old.photos.map(([id, b64]) => [id, toBlob(b64)]) } : null;
    }
    const data = cleanData(raw);
    if (!data) return null;
    const photos = [];
    for (const t of data.treats) {
      const b64 = t.photo && Object.hasOwn(raw.photos ?? {}, t.id) ? raw.photos[t.id] : null;
      if (typeof b64 !== 'string') { t.photo = false; continue; }
      photos.push([t.id, toBlob(b64)]);
    }
    return { data, photos };
  } catch {
    return null;
  }
}
