// What of the far trees nearer woods hide, told before they are sent to the GPU (chaseGL.js), as groundHide.js does for hills.
// From in a wood the trees a couple of hundred meters off are behind a hundred meters of trunks, brush and crowns, and every
// one of their triangles was worked out only to be drawn over. A line of sight is stopped once it has been under a closed roof
// of crowns for THICK meters: a square of trees is hidden when the lines to its top's corners and middle all are.

const C = 8;
/** this much woods stops a line of sight (m); and one it stopped, until there is less than this */ const THICK = 104, THIN = 88;
/** how far past the course's edge its trail is open to see along, m */ const OPEN = 10;
/** nothing nearer than this is asked about, m */ export const WOOD_NEAR = 80;

/** @typedef {{ x0: number, y0: number, nx: number, ny: number, top: Float32Array, w: Uint8Array }} WoodCells top: how high over the ground
 * its roof is sure to be, over all of a cell (none, or not closed: -1e9); w: how thick a meter of a cell counts */

/** A wood's cells, some a step. @param {Float32Array} T its trees (undergrowth.js treesFlat)
 * @param {{ x0: number, y0: number, nx: number, ny: number, q: Uint8Array } | null} B the brush
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hwL: ArrayLike<number>, n: number } | null} [way] the course @returns {Generator<void, WoodCells | null>} */
export function* woodCells(T, B, way = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let o = 0; o < T.length; o += 4) { x0 = Math.min(x0, T[o]); x1 = Math.max(x1, T[o]); y0 = Math.min(y0, T[o + 1]); y1 = Math.max(y1, T[o + 1]); }
  if (!(x1 > x0)) return null;
  const nx = Math.floor((x1 - x0) / C) + 1, ny = Math.floor((y1 - y0) / C) + 1, H = C / 2, mx = nx * 2, on = new Uint8Array(mx * ny * 2), h = new Float32Array(nx * ny).fill(1e9);
  for (let o = 0; o < T.length; o += 4) {
    if (!(o % 6000)) yield;
    const x = T[o], y = T[o + 1], r = T[o + 3] * 0.9 + 1;
    if (T[o + 2] < 6) continue;
    for (let j = Math.max(0, Math.round((y - r - y0) / H)); j < Math.min(ny * 2, Math.round((y + r - y0) / H)); j++) {
      for (let i = Math.max(0, Math.round((x - r - x0) / H)); i < Math.min(mx, Math.round((x + r - x0) / H)); i++) {
        on[j * mx + i] = 1;
        const q = (j >> 1) * nx + (i >> 1);
        if (T[o + 2] < h[q]) h[q] = T[o + 2];
      }
    }
  }
  yield;
  const top = new Float32Array(nx * ny), w = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i, a = j * 2 * mx + i * 2, shut = on[a] + on[a + 1] + on[a + mx] + on[a + mx + 1] > 3;
    top[q] = shut ? h[q] * 0.8 : -1e9;
    const u = B ? Math.floor((x0 + (i + 0.5) * C - B.x0) / 8) : -1, v = B ? Math.floor((y0 + (j + 0.5) * C - B.y0) / 8) : -1;
    const b = B && u >= 0 && v >= 0 && u < B.nx && v < B.ny ? B.q[v * B.nx + u] : 0;
    // (nothing growing under it: trunks alone, which are seen between from one side of a wood to the other)
    w[q] = b ? (b > 3 ? 3 : 2) : B ? 0 : 1;
  }
  // along the course it is a roof with nothing under it: looking down the trail the woods at the end of it are seen, under any length of it
  if (way) for (let p = 0; p < way.n; p += 2) {
    if (!(p % 1000)) yield;
    const R = (way.hwL[p] + OPEN) / C, x = (way.X[p] - x0) / C - 0.5, y = (way.Y[p] - y0) / C - 0.5;
    for (let j = Math.max(0, Math.ceil(y - R)); j <= Math.min(ny - 1, Math.floor(y + R)); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(nx - 1, Math.floor(x + R)); i++) w[j * nx + i] = 0;
  }
  return { x0, y0, nx, ny, top, w };
}

export class WoodHide {
  /** @param {WoodCells} o */
  constructor({ x0, y0, nx, ny, top, w }) { this.x0 = x0; this.y0 = y0; this.nx = nx; this.ny = ny; this.top = top; this.w = w; this.n = 0; }
  /** its roof put on the land @param {(x: number, y: number) => number} land @returns {Generator<void, WoodHide>} */
  *over(land) {
    const { x0, y0, nx, ny, top } = this;
    for (let q = 0; q < nx * ny; q++) {
      if (!(q % 3000)) yield;
      if (top[q] > 0) top[q] += land(x0 + ((q % nx) + 0.5) * C, y0 + (Math.floor(q / nx) + 0.5) * C);
    }
    return this;
  }
  /** whether the line from the lens to a point passes under enough woods on the way @param {{ x: number, y: number, z: number }} cam
   * @param {number} x @param {number} y @param {number} z @param {number} need */
  stops(cam, x, y, z, need) {
    const dx = x - cam.x, dy = y - cam.y, d = Math.sqrt(dx * dx + dy * dy), n = (d / C) | 0, sx = dx / d, sy = dy / d, sz = ((z - cam.z) / d) * C, { x0, y0, nx, ny, top, w } = this;
    let px = (cam.x - x0) / C + sx * 1.5, py = (cam.y - y0) / C + sy * 1.5, pz = cam.z + sz * 1.5, got = 0;
    for (let k = 2; k < n; k++, px += sx, py += sy, pz += sz) {
      const i = px | 0, j = py | 0;
      if (px < 0 || py < 0 || i >= nx || j >= ny) continue;
      const q = j * nx + i;
      if (top[q] > pz && (got += C * w[q]) >= need) return true;
    }
    return false;
  }
  /**
   * Whether the woods hide a piece of a mesh of trees, by its box (P[i + 2 ..]: x0, y0, z0, x1, y1, z1); asked every few frames
   * of each, and what it was kept in was. @param {ArrayLike<number>} P @param {number} i @param {{ x: number, y: number, z: number }} cam
   * @param {Uint8Array} was a byte a piece
   */
  hidden(P, i, cam, was) {
    const k = i >> 3;
    if ((k + this.n) & 3 && was[k] & 2) return !!(was[k] & 1);
    const need = was[k] & 1 ? THIN : THICK, z = P[i + 7], x0 = P[i + 2], y0 = P[i + 3], x1 = P[i + 5], y1 = P[i + 6];
    const h = this.stops(cam, (x0 + x1) / 2, (y0 + y1) / 2, z, need) && this.stops(cam, x0, y0, z, need) && this.stops(cam, x1, y0, z, need) && this.stops(cam, x0, y1, z, need) && this.stops(cam, x1, y1, z, need);
    was[k] = h ? 3 : 2;
    return h;
  }
}
