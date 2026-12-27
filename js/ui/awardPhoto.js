// The picture of an award ceremony kept with its season: one for each part of a season, the last of them there was. Small, in the
// browser's own storage and never in a save. Where there is no such storage (a private window) none is kept, and nothing else changes.

import { esc } from '../util.js';

/** @typedef {{ blob: Blob, line: string, t: number }} Photo line: what it says under it; t: when it was taken */
const DB = 'harrier-awards', AT = 'photos';
/** how many are kept, some 60 KB each: the oldest go */ const KEPT = 90;
/** the parts of a season, as they come */ const PARTS = ['xc', 'indoor', 'outdoor'];

/** @type {Promise<IDBDatabase | null> | null} */ let open = null;
/** @returns {Promise<IDBDatabase | null>} */
const db = () => (open ??= new Promise((res) => {
  try {
    const q = globalThis.indexedDB.open(DB, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore(AT).createIndex('t', 't'); };
    q.onsuccess = () => { const d = q.result; d.onversionchange = () => { d.close(); open = null; }; res(d); };
    q.onerror = q.onblocked = () => res(null);
  } catch { res(null); }
}));

/** what a picture is kept under @param {string} season its season's row (seasons.js) @param {{ track?: unknown, indoor?: unknown }} course */
export function photoKey(season, course) {
  const track = course.indoor ? 'indoor' : 'outdoor';
  return `${season}|${course.track ? track : 'xc'}`;
}

/** @param {string} key @param {Blob | null} blob @param {string} line */
export async function keepPhoto(key, blob, line) {
  const d = await db();
  if (!blob || !d) return;
  try {
    const s = d.transaction(AT, 'readwrite').objectStore(AT), n = s.count();
    s.put(/** @type {Photo} */ ({ blob, line, t: Date.now() }), key);
    n.onsuccess = () => {
      let over = n.result - KEPT; if (over <= 0) return;
      const q = s.index('t').openCursor();
      q.onsuccess = () => { const at = q.result; if (at && over-- > 0) { at.delete(); at.continue(); } };
    };
  } catch { /* no room: none kept */ }
}
/** @param {string} key @returns {Promise<Photo | null>} */
async function read(key) {
  const d = await db();
  return new Promise((res) => {
    if (!d) { res(null); return; }
    try { const q = d.transaction(AT, 'readonly').objectStore(AT).get(key); q.onsuccess = () => res(q.result?.blob instanceof Blob ? q.result : null); q.onerror = () => res(null); } catch { res(null); }
  });
}
/** A season's pictures put at the top of its results, if it has any. @param {Element} box @param {string} season */
export async function photosIn(box, season) {
  const all = (await Promise.all(PARTS.map((p) => read(`${season}|${p}`)))).filter((x) => x !== null);
  if (!all.length || !box.isConnected) return;
  const row = document.createElement('div');
  row.className = 'aw-photos';
  row.innerHTML = all.map((p) => `<figure><img alt=""><figcaption>${esc(p.line)}</figcaption></figure>`).join('');
  row.querySelectorAll('img').forEach((im, i) => { const u = URL.createObjectURL(all[i].blob); im.onload = im.onerror = () => { URL.revokeObjectURL(u); }; im.src = u; });
  box.prepend(row);
}
