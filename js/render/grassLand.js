// The land the grass stands on (grassGL.js), worked out once for a race's ground, on a worker (buildJobs.js): how high it lies and how
// near the course each square of it comes, and the straw at a dry country's trail, each of it found its place.

/** a square's side, and that of the small ones the thickest grass near the lens is in, m */
const WIDE = 32;
export const FINE = 8;
/** straws looked for a square meter */ const STRAW = 3;

/** @typedef {{ x0: number, y0: number, C: number, nx: number, ny: number, D: Float32Array, side: number, w: number, h: number, box: Float32Array, own: number[],
 *   edge: Float32Array | null, straw: { at: Uint32Array, S: Float32Array } | null }} Laid land the grass stands on: a grid of its corners' height, meters off the course and woods (D), its squares' boxes (x0, y0, z0, x1, y1, z1,
 *   how steep it is at most, one spare), what of it is drawn, how near the course each square comes, and the straw at its edge: x, y, which it is, how soon it shows; and where each small square's starts */

/**
 * @param {Pick<import('./ground.js').Ground, 'nx' | 'ny' | 'C' | 'x0' | 'y0' | 'Z'>} G its heights @param {{ dist: Float32Array, woods: Float32Array } | null} near how near the course each corner is, and in how
 * much of a wood @param {number[]} own the part of it drawn (x0, y0, x1, y1), or with none of near's, the hole in it @param {boolean} [dry] with straw @returns {Generator<void, Laid>}
 */
export function* landSteps(G, near, own, dry = false) {
  const { nx, ny, C, x0, y0, Z } = G, N = nx + 1, D = new Float32Array(N * (ny + 1) * 3);
  for (let q = 0; q < Z.length; q++) { D[q * 3] = Z[q]; D[q * 3 + 1] = near ? Math.min(near.dist[q], 99) : 99; D[q * 3 + 2] = near ? near.woods[q] : 0; }
  yield;
  const side = near ? WIDE : WIDE * 2, w = Math.ceil((nx * C) / side), h = Math.ceil((ny * C) / side), box = new Float32Array(w * h * 8), edge = near ? new Float32Array(w * h) : null;
  for (let j = 0; j < h; j++) {
    if (j && !(j % 12)) yield;
    for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 8, a0 = Math.floor((i * side) / C), b0 = Math.floor((j * side) / C), a1 = Math.min(nx, Math.ceil(((i + 1) * side) / C)), b1 = Math.min(ny, Math.ceil(((j + 1) * side) / C));
      let lo = Infinity, hi = -Infinity, e = 99, up = 0;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const q = (b * N + a) * 3, z = D[q]; if (z < lo) lo = z; if (z > hi) hi = z; if (D[q + 1] < e) e = D[q + 1];
        if (a < a1) up = Math.max(up, Math.abs(D[q + 3] - z)); if (b < b1) up = Math.max(up, Math.abs(D[q + N * 3] - z)); }
      box.set([x0 + i * side, y0 + j * side, lo, x0 + (i + 1) * side, y0 + (j + 1) * side, hi + 0.7, (up / C) * 1.42], o);
      // (none of it drawn: nothing to stand on)
      if (near ? box[o + 3] < own[0] || box[o] > own[2] || box[o + 4] < own[1] || box[o + 1] > own[3] : box[o] >= own[0] && box[o + 3] <= own[2] && box[o + 1] >= own[1] && box[o + 4] <= own[3]) box[o + 5] = -1e9;
      if (edge) edge[j * w + i] = e;
    }
  }
  return { x0, y0, C, nx, ny, D, side, w, h, box, own, edge, straw: edge && dry ? yield* straws({ x0, y0, C, nx, ny, w, h, side, edge }, D) : null };
}
/**
 * The straw along the course's edge, thickest at it: found once, square by small square, those that show from farthest first.
 * @param {{ x0: number, y0: number, C: number, nx: number, ny: number, w: number, h: number, side: number, edge: Float32Array }} L @param {Float32Array} D @returns {Generator<void, { at: Uint32Array, S: Float32Array }>}
 */
function* straws({ x0, y0, C, nx, ny, w, h, side, edge }, D) {
  const m = side / FINE, N = nx + 1, n = FINE * FINE * STRAW, at = new Uint32Array(w * h * m * m + 1), S = [];
  /** @param {number} a */ const hash = (a) => { a ^= a >>> 16; a = Math.imul(a, 0x7feb352d); a ^= a >>> 15; a = Math.imul(a, 0x846ca68b); return (a ^ (a >>> 16)) >>> 0; };
  for (let q = 0, c = 0; q < w * h; q++) {
    if (!(q % 64)) yield;
    for (let k = 0; k < m * m; k++, c++) {
      at[c] = S.length / 4;
      if (edge[q] >= 6) continue;
      const X = ((q % w) * m + (k % m)) * FINE, Y = (Math.floor(q / w) * m + Math.floor(k / m)) * FINE;
      for (let i = 0; i < n; i++) {
        const a = hash(c * n + i + 1), x = X + ((a & 65535) / 65536) * FINE, y = Y + ((a >>> 16) / 65536) * FINE, gx = Math.floor(x / C), gy = Math.floor(y / C);
        if (gx >= nx || gy >= ny) continue;
        const o = (gy * N + gx) * 3 + 1, fx = x / C - gx, fy = y / C - gy;
        const d = fx + fy <= 1 ? D[o] + fx * (D[o + 3] - D[o]) + fy * (D[o + N * 3] - D[o]) : D[o + N * 3 + 3] + (1 - fx) * (D[o + N * 3] - D[o + N * 3 + 3]) + (1 - fy) * (D[o + 3] - D[o + N * 3 + 3]);
        const u = (d - 0.4) / 5.5;
        if (u > 0 && u < 1 && (hash(a) & 65535) / 65536 < 0.33 / Math.cbrt(Math.max(u, 0.03))) S.push(x0 + x, y0 + y, a & 0xffffff, (i + 0.5) / n);
      }
    }
  }
  at[at.length - 1] = S.length / 4;
  return { at, S: Float32Array.from(S) };
}
