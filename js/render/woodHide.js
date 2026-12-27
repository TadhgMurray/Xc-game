// What of the far trees nearer woods hide, told before they are sent to the GPU (chaseGL.js), as groundHide.js does for hills.
// From in a wood the trees a couple of hundred meters off are behind a hundred meters of trunks, brush and crowns, and every
// one of their triangles was worked out only to be drawn over. A line of sight is stopped once it has been under a closed roof
// of crowns for THICK meters: a square of trees is hidden when the lines to its top's corners and middle all are.

const C = 8;
/** this much woods stops a line of sight (m); and one it stopped, until there is less than this */ const THICK = 104, THIN = 88;
/** nothing nearer than this is asked about, m */ export const WOOD_NEAR = 80;

export class WoodHide {
  /** @param {Iterable<{ x: number, y: number, h: number, L?: { r: number[], shrub?: boolean } }[]>} trees in cells
   * @param {(x: number, y: number) => number} land @param {{ x0: number, y0: number, nx: number, ny: number, q: Uint8Array } | null} brush */
  constructor(trees, land, brush) {
    this.trees = trees; this.land = land; this.brush = brush; this.ok = false;
    this.x0 = 0; this.y0 = 0; this.nx = 0; this.ny = 0;
    /** how high its roof is sure to be over all of a cell; none, or not closed: -1e9 */ this.top = new Float32Array(0);
    /** how thick a meter of a cell counts */ this.w = new Uint8Array(0);
    this.n = 0;
  }
  /** its cells made, some a step @returns {Generator<void, void>} */
  *steps() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, k = 0;
    for (const c of this.trees) for (const t of c) { if (t.x < x0) x0 = t.x; if (t.x > x1) x1 = t.x; if (t.y < y0) y0 = t.y; if (t.y > y1) y1 = t.y; }
    if (!(x1 > x0)) return;
    this.x0 = x0; this.y0 = y0;
    const nx = this.nx = Math.floor((x1 - x0) / C) + 1, ny = this.ny = Math.floor((y1 - y0) / C) + 1, H = C / 2, mx = nx * 2, on = new Uint8Array(mx * ny * 2), h = new Float32Array(nx * ny).fill(1e9);
    yield;
    for (const c of this.trees) {
      if ((k += c.length) > 1500) { k = 0; yield; }
      for (const t of c) {
        if (!t.L || t.L.shrub || t.h < 6) continue;
        const r = Math.max(...t.L.r) * 0.9 + 1;
        for (let j = Math.max(0, Math.round((t.y - r - y0) / H)); j < Math.min(ny * 2, Math.round((t.y + r - y0) / H)); j++) {
          for (let i = Math.max(0, Math.round((t.x - r - x0) / H)); i < Math.min(mx, Math.round((t.x + r - x0) / H)); i++) {
            on[j * mx + i] = 1;
            const q = (j >> 1) * nx + (i >> 1);
            if (t.h < h[q]) h[q] = t.h;
          }
        }
      }
    }
    yield;
    this.top = new Float32Array(nx * ny); this.w = new Uint8Array(nx * ny);
    const B = this.brush;
    for (let j = 0; j < ny; j++) {
      if (!(j % 40)) yield;
      for (let i = 0; i < nx; i++) {
        const q = j * nx + i, a = j * 2 * mx + i * 2, shut = on[a] + on[a + 1] + on[a + mx] + on[a + mx + 1] > 3, x = x0 + (i + 0.5) * C, y = y0 + (j + 0.5) * C;
        this.top[q] = shut ? this.land(x, y) + h[q] * 0.8 : -1e9;
        const u = B ? Math.floor((x - B.x0) / 8) : -1, v = B ? Math.floor((y - B.y0) / 8) : -1;
        this.w[q] = B && u >= 0 && v >= 0 && u < B.nx && v < B.ny && B.q[v * B.nx + u] ? (B.q[v * B.nx + u] > 3 ? 3 : 2) : 1;
      }
    }
    this.ok = true;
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
