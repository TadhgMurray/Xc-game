// Your own music files, kept in this browser (IndexedDB): nothing is uploaded anywhere.

/** @typedef {{ id: number, name: string }} Track */

/** @type {Promise<IDBDatabase | null> | null} */
let dbP = null;
function db() {
  return (dbP ??= new Promise((res) => {
    try {
      const rq = globalThis.indexedDB.open('harrier-music', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch { res(null); }
  }));
}
/** @template T @param {'readonly' | 'readwrite'} mode @param {(s: IDBObjectStore) => IDBRequest<T>} fn
 * @returns {Promise<T | null>} */
async function tx(mode, fn) {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const rq = fn(d.transaction('tracks', mode).objectStore('tracks'));
      rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null);
    } catch { res(null); }
  });
}
const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;

/** @returns {Promise<Track[]>} */
export async function list() {
  const all = /** @type {{ id: number, name: string }[] | null} */ (await tx('readonly', (s) => s.getAll())) ?? [];
  return all.map((t) => ({ id: t.id, name: t.name }));
}
/** @param {FileList | File[]} files @returns {Promise<number>} how many were added */
export async function add(files) {
  let n = 0;
  for (const f of files) {
    if (!f.type.startsWith('audio/') && !AUDIO.test(f.name)) continue;
    if ((await tx('readwrite', (s) => s.add({ name: f.name.replace(/\.[^.]+$/, ''), blob: f }))) != null) n++;
  }
  return n;
}
/** @param {number} id */
export const remove = (id) => tx('readwrite', (s) => s.delete(id));
/** @param {number} id @returns {Promise<Blob | null>} */
export async function blob(id) {
  const r = /** @type {{ blob: Blob } | null} */ (await tx('readonly', (s) => s.get(id)));
  return r?.blob ?? null;
}
