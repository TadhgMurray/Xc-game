// The leaves' pictures (undergrowth.js artSteps), the same for every course: painted once by tools/leaves.mjs and fetched
// (data/leaves.bin.gz) as soon as a course is looked at. Whoever wants them before they are here paints them: the same pictures.
import { AH, AW } from './brushArt.js';

/** null: not to be had; undefined: on its way @type {Uint8Array | null | undefined} */ let file;
/** @type {Promise<void> | null} */ let asked = null;
/** the fetching begun, if it isn't yet @returns {Promise<void>} once it is over */
export function leavesSoon() {
  if (asked) return asked;
  if (typeof fetch !== 'function' || typeof DecompressionStream !== 'function' || typeof document === 'undefined') { file = null; return (asked = Promise.resolve()); }
  return (asked = fetch(new URL('data/leaves.bin.gz', document.baseURI).href)
    .then((r) => (r.ok && r.body ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null))
    .then((b) => { file = b && new Uint8Array(b); }).catch(() => { file = null; }));
}
/** whether they are still on their way */
export const leavesDue = () => file === undefined && !!asked;
/** the pictures at each size, if they are here @returns {Uint8Array[] | null} */
export const leavesNow = () => (file ? unpack(file) : null);
/** out of the file: how many colors there are, those, and then which each pixel is, all the sizes on end @param {Uint8Array} f @returns {Uint8Array[]} */
export function unpack(f) {
  const n = f[0], pal = new Uint32Array(f.slice(1, 1 + n * 4).buffer);
  /** @type {Uint8Array[]} */ const art = [];
  for (let k = 0, p = 1 + n * 4; k < 6; k++) {
    const px = new Uint32Array((AW >> k) * (AH >> k));
    for (let i = 0; i < px.length; i++) px[i] = pal[f[p++]];
    art.push(new Uint8Array(px.buffer));
  }
  return art;
}
