// The ground solved for a course (ground.js solveGround: the longest wait of a race's making) kept in the browser's own storage, so
// the next race over it, on another day too, has it at once. Kept under all that it is worked out from, to the bit (groundKey), so what
// comes back is just what would be solved: another field's width at the start, a course or its land changed, and it is solved afresh.
// A few courses are kept, the one longest unused let go of. Where the browser has no such storage (a private window, a test) nothing is kept.

import { answered, WAIT, waitOff } from './buildPool.js';
import { DEMS } from '../data/aerialDem.js';
import { demOf } from './aerialTerrain.js';
import { agreeSteps, driving, fitGroundSteps, groundBase, GROUND_BEND, GROUND_STRETCH, solveGround } from './ground.js';
import { lidarOf, lidarZ } from './lidar.js';

/** @typedef {import('./ground.js').Ground} Ground */

/** put up to have every ground solved afresh (what solves it changing does that by itself: codeBits) */
const SOLVER = 1;
/** how many are kept (up to 1 MB each), and how long one is waited for (ms) before it is solved after all */
const KEPT = 12, PATIENCE = 400;
const DB = 'harrier-ground', AT = 'ground';

/** two hashes of the arrays' very bits, one after another @param {ArrayLike<number>[]} L */
export function bitsOf(L) {
  let h = 2166136261, g = 5381;
  for (const a of L) {
    const v = /** @type {any} */ (a), b = ArrayBuffer.isView(v) ? v : Float64Array.from(a);
    // (four bytes at a time; an array of bytes or of halves that ends part way, its last few one by one)
    const n = b.byteLength >> 2, off = b.byteOffset % 4 ? null : new Int32Array(b.buffer, b.byteOffset, n), u = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    if (off) for (let i = 0; i < n; i++) { h = Math.imul(h ^ off[i], 16777619); h ^= h >>> 15; g = Math.imul(g, 33) + off[i] | 0; }
    for (let i = off ? n * 4 : 0; i < u.length; i++) { h = Math.imul(h ^ u[i], 16777619); g = Math.imul(g, 33) + u[i] | 0; }
    h = Math.imul(h ^ b.byteLength, 16777619); g = Math.imul(g, 33) + b.byteLength | 0;
  }
  return `${(h >>> 0).toString(36)}.${(g >>> 0).toString(36)}`;
}

/** what solves it, as a hash of its own words: a game that solves it another way finds none of the old @type {string | undefined} */
let code;
/** @param {((...a: any[]) => unknown)[]} more */
const codeBits = (more) => (code ??= bitsOf([agreeSteps, solveGround, groundBase, fitGroundSteps, demOf, lidarZ, ...more].map((f) => new TextEncoder().encode(String(f)))));

/** the land under a course, as a hash: worked out once for each @type {WeakMap<object, string>} */
const LAND = new WeakMap();
/** @param {string} id @returns {string} */
function landBits(id) {
  const L = lidarOf(id), d = DEMS[id], of = L ?? d;
  if (!of) return '';
  let h = LAND.get(of);
  if (!h) {
    const at = (/** @type {any} */ o) => [o.x0, o.y0, o.step, o.nx, o.ny, ...(o.fit ?? [])];
    LAND.set(of, (h = bitsOf([...(L ? [at(L), L.H] : []), ...(d ? [at(d), new TextEncoder().encode(d.b64)] : [])])));
  }
  return h;
}
/**
 * What a course's ground is kept under: all it is worked out from. @param {string} id @param {{ k: number, ox: number, oy: number } | undefined} placed
 * @param {boolean} open whether its end isn't its start @param {ArrayLike<number>[]} from its points, its widths, its line
 * @param {((...a: any[]) => unknown)[]} by what else has a hand in it
 */
export const groundKey = (id, placed, open, from, by) =>
  `${SOLVER}|${codeBits(by)}|${id}|${open ? 1 : 0}|${landBits(id)}|${bitsOf([placed ? [placed.k, placed.ox, placed.oy] : [], [GROUND_BEND, GROUND_STRETCH], ...from])}`;

/** those of this visit: the same course raced again @type {Map<string, Ground>} */
const here = new Map();
/** @param {string} key @param {Ground} G */
function note(key, G) { here.delete(key); here.set(key, G); if (here.size > 4) here.delete(/** @type {string} */ (here.keys().next().value)); }

/** @type {Promise<IDBDatabase | null> | null} */ let open = null;
/** @returns {Promise<IDBDatabase | null>} */
const db = () => (open ??= new Promise((res) => {
  try {
    const q = globalThis.indexedDB.open(DB, 1);
    q.onupgradeneeded = () => { q.result.createObjectStore(AT); };
    q.onsuccess = () => { const d = q.result; d.onversionchange = () => { d.close(); open = null; }; res(d); };
    q.onerror = q.onblocked = () => res(null);
  } catch { res(null); }
}));

/** whether what came back is a whole ground @param {any} v @returns {v is { G: Ground, t: number }} */
const whole = (v) => v?.G?.Z instanceof Float32Array && v.G.Z.length === (v.G.nx + 1) * (v.G.ny + 1);

/** one kept, or null @param {string} key @returns {Promise<Ground | null>} */
async function read(key) {
  const d = await db();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const s = d.transaction(AT, 'readonly').objectStore(AT), q = s.get(key);
      q.onsuccess = () => res(whole(q.result) ? q.result.G : null);
      q.onerror = () => res(null);
    } catch { res(null); }
  });
}
/** kept, and those past the last few let go of @param {string} key @param {Ground} G */
async function write(key, G) {
  const d = await db();
  if (!d) return;
  try {
    const s = d.transaction(AT, 'readwrite').objectStore(AT);
    s.put({ G, t: Date.now() }, key);
    /** @type {[number, IDBValidKey][]} */ const all = [];
    const c = s.openCursor();
    c.onsuccess = () => {
      const k = c.result;
      if (k) { all.push([k.value.t ?? 0, k.key]); k.continue(); return; }
      all.sort((a, b) => b[0] - a[0]);
      for (const [, old] of all.slice(KEPT)) s.delete(old);
    };
  } catch { /* (full, or closed: solved again next time) */ }
}

/**
 * The ground kept under a key, or solved and kept. @param {string} key @param {() => Generator<unknown, Ground>} solve
 * @returns {Generator<unknown, Ground>}
 */
export function* keptGround(key, solve) {
  let G = here.get(key) ?? null;
  if (!G && typeof globalThis.indexedDB !== 'undefined' && !driving()) {
    let there = false;
    const t0 = performance.now();
    void read(key).then((g) => { G = g; there = true; answered(); });
    while (!there && !driving() && performance.now() - t0 < PATIENCE) { waitOff(); yield WAIT; }
    if (G) void write(key, G); // (used: the most recent)
  }
  if (!G) {
    G = yield* solve();
    if (typeof globalThis.indexedDB !== 'undefined') void write(key, G);
  }
  note(key, G);
  return G;
}
