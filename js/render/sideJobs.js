// What of the side view's buildings (sidePaint.js) a worker can paint while the race goes on (buildPool.js): a building's triangles, the
// nearest at every point, and the trees that stand before the far-off ones. Numbers in, pixels out: the same ones wherever it is done.

import { leavesSoon } from './leafFile.js';
import { modeDownInto } from './pixel.js';
import { pixelTree } from './pixelArt.js';

/** two by two of what is painted make one pixel of the picture */ export const SS = 2;
/** about how many pixels are gone over between one stop (yield) and the next: some tenths of a millisecond */
const PIECE = 60000;

/**
 * The nearest of some triangles at every point of a picture. @param {Float64Array} T their corners, nine numbers each (tri) @param {Uint32Array} C their colors @param {Uint32Array | null} S those with
 * snow on them @param {{ w: number, h: number, ox: number, oy: number }} o how large the picture is and where in it 0, 0 is
 * @returns {Generator<void, { px: Uint32Array, white: Uint32Array | null }>} a piece at a time: a grandstand is twenty thousand faces */
export function* facesJob(T, C, S, { w, h, ox, oy }) {
  const W = w * SS, H = h * SS, px = new Uint32Array(W * H), D = new Float32Array(W * H), white = S ? new Uint32Array(W * H) : null;
  for (let a = 0; a < D.length; a += 4 * PIECE) { D.fill(Infinity, a, a + 4 * PIECE); yield; }
  const to = { px, D, white, W, H, ox: ox * SS, oy: oy * SS, left: PIECE };
  for (let t = 0; t < C.length; t++) for (let r = 0; r >= 0;) {
    r = tri(T, t * 9, C[t], to, S ? S[t] : 0, r);
    if (to.left <= 0) { to.left = PIECE; yield; }
  }
  const down = function* (/** @type {Uint32Array} */ from, /** @type {number} */ cover) {
    const out = new Uint32Array(w * h), rows = Math.ceil(PIECE / (4 * w));
    for (let y = 0; y < h; y += rows) { const m = Math.min(rows, h - y); modeDownInto(from.subarray(y * SS * W, (y + m) * SS * W), [w, m, SS, cover], out.subarray(y * w, (y + m) * w)); yield; }
    return out;
  };
  const small = yield* down(px, 2);
  return { px: small, white: white && (yield* down(white, 3)) };
}
/**
 * One triangle, where it is the nearest yet. @param {Float64Array} T @param {number} o its corners in T from o: across, up, depth @param {number} c its color
 * @param {{ px: Uint32Array, D: Float32Array, white: Uint32Array | null, W: number, H: number, ox: number, oy: number, left: number }} to left: how much more of this until a stop @param {number} s its color with snow on it
 * @param {number} from the row it is done from (0: all of it) @returns {number} the row to go on from after a stop, -1: done
 */
// eslint-disable-next-line max-params -- thousands a building
function tri(T, o, c, to, s, from) {
  const { px, D, white, W, H, ox, oy } = to, t2 = T[o + 2];
  const ax = T[o] + ox, ay = oy - T[o + 1], bx = T[o + 3] + ox, by = oy - T[o + 4], cx = T[o + 6] + ox, cy = oy - T[o + 7], bax = bx - ax, bay = by - ay, cax = cx - ax, cay = cy - ay, A = bax * cay - bay * cax;
  to.left -= 50;
  if (Math.abs(A) < 1e-9) return -1;
  const du = T[o + 5] - t2, dv = T[o + 8] - t2, r1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let r = from || Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); r <= r1; r++) {
    if (to.left <= 0) return r;
    const y = r + 0.5;
    let l = Infinity, m = -Infinity;
    if ((ay <= y) !== (by <= y)) { const x = ax + ((y - ay) / (by - ay)) * (bx - ax); if (x < l) l = x; if (x > m) m = x; }
    if ((by <= y) !== (cy <= y)) { const x = bx + ((y - by) / (cy - by)) * (cx - bx); if (x < l) l = x; if (x > m) m = x; }
    if ((cy <= y) !== (ay <= y)) { const x = cx + ((y - cy) / (ay - cy)) * (ax - cx); if (x < l) l = x; if (x > m) m = x; }
    if (l > m) continue;
    const v = y - ay, vc = v * cax, vb = v * bax, i0 = Math.max(0, Math.ceil(l - 0.5)), e = Math.min(W - 1, Math.ceil(m - 0.5) - 1);
    // (its depth goes by a straight line along the row: what is plainly behind is told by that, and worked out to the last bit only where it isn't)
    const line = A > 1 || A < -1, slope = line ? (cay * du - bay * dv) / A : 0, d0 = line ? t2 + (vb * dv - vc * du) / A - 0.001 : -Infinity;
    for (let i = i0, at = r * W + i0; i <= e; i++, at++) {
      const x = i + 0.5 - ax;
      if (d0 + x * slope > D[at]) continue;
      const d = t2 + ((x * cay - vc) * du + (vb - x * bay) * dv) / A;
      if (d < D[at]) { D[at] = d; px[at] = c; if (white) white[at] = s; }
    }
    to.left -= 8 + Math.max(0, e - i0);
  }
  return -1;
}

/** @typedef {{ w: number, h: number, px: Uint32Array }} Pic */
/** Trees drawn (pixelArt.js pixelTree), those turned around the other way about, too. @param {[any, number, number, boolean][]} L each its plan, height, sun and whether turned
 * @param {string} base the page's address, for the leaves' pictures @returns {Promise<Pic[]>} */
export async function treePics(L, base) {
  const g = /** @type {any} */ (globalThis), own = g.document;
  // (a worker has no page to make a canvas of: what would be put on one is all that is wanted)
  let got = /** @type {ImageData | null} */ (null);
  const page = { baseURI: base, createElement: () => ({ width: 0, height: 0, getContext: () => ({ putImageData: (/** @type {ImageData} */ d) => { got = d; } }) }) };
  try { g.document = page; const come = leavesSoon(); g.document = own; await come; g.document = page; return L.map(([plan, h, sun, turned]) => { pixelTree(plan, h, sun); return about(/** @type {any} */ (got), turned); }); } finally { g.document = own; }
}
/** @param {ImageData} d @param {boolean} turned @returns {Pic} */
function about({ width: w, height: h, data }, turned) {
  const px = new Uint32Array(data.buffer);
  if (turned) for (let y = 0; y < h; y++) px.subarray(y * w, (y + 1) * w).reverse();
  return { w, h, px };
}
