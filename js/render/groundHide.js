// What of the 3D picture a hill hides, told before it is sent to the GPU (chaseGL.js). The woods past a rise, the course
// on the far side of a hill and the land beyond it all went to the GPU every frame, up to a couple of hundred thousand
// triangles, each corner worked out there only for the depth test to drop every pixel of them.
//
// Each frame the land in view is walked outward from the lens in columns side by side, a ring at a time, keeping for each
// column how steep a line of sight the ground passed so far is sure to stop. A box is hidden when, in every column it
// stands in, a line to its top is stopped by ground nearer than the box. All of it errs one way: a ring's ground is taken
// at the lowest corner anywhere near it, less what the land drawn coarse far off may stray (groundLod.js) and a couple of
// pixels. So a box is never called hidden when any of it could show; the picture is the same to the pixel.

/** @typedef {import('./ground.js').Ground} Ground */

/** columns across the picture */ const M = 48;
/** the rings: from this far off (m), each this much farther than the last */ const R0 = 8, GROW = 1.09;
/** how far out the farthest ends (m): nothing drawn that is hidden is asked for much past it */ const FAR = 760;
/** pixels a line must be under the ground by */ const ROOM = 2;
/** steepest line of sight answered for (rise over run): past it, not hidden */ const STEEP = 0.5;

const RINGS = Math.ceil(Math.log(FAR / R0) / Math.log(GROW));
/** where each ring starts, and the last ends */ const AT = Float64Array.from({ length: RINGS + 1 }, (_, r) => R0 * GROW ** r);
const LOG = 1 / Math.log(GROW);

export class GroundHide {
  /** @param {Ground} G @param {number} cut how many of its cells in from its edge it is drawn from */
  constructor(G, cut) {
    this.G = G; this.cut = cut;
    this.x0 = G.x0 + cut * G.C; this.y0 = G.y0 + cut * G.C; this.C = G.C;
    /** the lowest corner of each cell, then of each two by two of those, and so on: how many across and down, and their numbers
     * @type {{ nx: number, ny: number, Z: Float32Array }[]} */
    this.lev = [];
    /** whether it is made, with ground to go by */ this.ok = false;
    /** by ring and column: the steepest line of sight stopped by the end of it */ this.S = new Float64Array(RINGS * M);
    /** the lines between the columns: x and y a meter ahead */ this.D = new Float64Array(2 * M + 2);
    this.cx = 0; this.cy = 0; this.cz = 0; this.fx = 1; this.fy = 0; this.U = 1;
  }
  /** its lowest heights made, some rows a step (a generator) @returns {Generator<void, void>} */
  *steps() {
    const { G, cut } = this, N = G.nx + 1;
    let nx = G.nx - 2 * cut, ny = G.ny - 2 * cut;
    if (!(nx > 0 && ny > 0)) return;
    let Z = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      if (j && !(j % 100)) yield;
      for (let i = 0; i < nx; i++) {
        const q = (j + cut) * N + i + cut;
        Z[j * nx + i] = Math.min(G.Z[q], G.Z[q + 1], G.Z[q + N], G.Z[q + N + 1]);
      }
    }
    this.lev.push({ nx, ny, Z });
    while (nx > 1 || ny > 1) {
      const mx = (nx + 1) >> 1, my = (ny + 1) >> 1, W = new Float32Array(mx * my);
      for (let j = 0; j < my; j++) {
        if (j && !(j % 100)) yield;
        for (let i = 0; i < mx; i++) {
          let z = Infinity; // (one past the last cell: no ground there to hide anything)
          for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) z = Math.min(z, i * 2 + a < nx && j * 2 + b < ny ? Z[(j * 2 + b) * nx + i * 2 + a] : -Infinity);
          W[j * mx + i] = z;
        }
      }
      this.lev.push({ nx: mx, ny: my, Z: W });
      nx = mx; ny = my; Z = W;
      yield;
    }
    this.ok = true;
  }
  /**
   * This frame's lens. @param {{ x: number, y: number, z: number }} cam @param {number} cy the way it looks (cos, sin of its yaw)
   * @param {number} sy @param {number} side the most a direction in the picture is to one side, over how far ahead it is
   * @param {number} px pixels a meter is at a meter off @param {number} tol how far the land drawn coarse may stray (pixels)
   */
  frame(cam, cy, sy, side, px, tol) {
    if (!this.ok) return;
    this.cx = cam.x; this.cy = cam.y; this.cz = cam.z; this.fx = cy; this.fy = sy; this.U = side;
    const { S, C, lev, D } = this, ox = cam.x - this.x0, oy = cam.y - this.y0, du = (2 * side) / M, room = ROOM / px, stray = tol / px;
    for (let m = 0; m <= M; m++) { const u = m * du - side; D[2 * m] = cy + u * sy; D[2 * m + 1] = sy - u * cy; }
    for (let r = 0, o = 0; r < RINGS; r++) {
      const a = AT[r], b = AT[r + 1], low = cam.z + stray * (b + 30); // (a block is coarse by its nearest corner or its middle: gridLodPick)
      // (the level whose cells are about as big as the ring's part of a column)
      const span = Math.max(b - a, du * b);
      let k = 0;
      while (k + 1 < lev.length && C * 2 ** (k + 1) < span) k++;
      const { nx, ny } = lev[k], c = 1 / (C * 2 ** k), ia = 1 / a, ib = 1 / b;
      const z0 = lev[k].Z;
      // (each column's part of the ring lies between two lines out from the lens, and their ends' reach is the box around it)
      let px0 = 0, px1 = 0, py0 = 0, py1 = 0;
      for (let m = 0; m <= M; m++) {
        const dx = D[2 * m], dy = D[2 * m + 1];
        const x0 = (ox + dx * (dx > 0 ? a : b)) * c, x1 = (ox + dx * (dx > 0 ? b : a)) * c, y0 = (oy + dy * (dy > 0 ? a : b)) * c, y1 = (oy + dy * (dy > 0 ? b : a)) * c;
        if (m) {
          const xa = x0 < px0 ? x0 : px0, xb = x1 > px1 ? x1 : px1, ya = y0 < py0 ? y0 : py0, yb = y1 > py1 ? y1 : py1;
          let s = r ? S[o - M] : -Infinity;
          if (xa >= 0 && ya >= 0 && xb < nx && yb < ny) {
            const i0 = xa | 0, i1 = xb | 0, j0 = ya | 0, j1 = yb | 0;
            let z = Infinity;
            for (let j = j0; j <= j1; j++) for (let q = j * nx + i0, e = j * nx + i1; q <= e; q++) if (z0[q] < z) z = z0[q];
            const h = z - low, t = (h > 0 ? h * ib : h * ia) - room;
            if (t > s) s = t;
          }
          S[o++] = s;
        }
        px0 = x0; px1 = x1; py0 = y0; py1 = y1;
      }
    }
  }
  /**
   * Whether the ground hides all of a box (P[i ..]: x0, y0, z0, x1, y1, z1), drawn as though nearer than it is by a share b0 of
   * its distance and b1 meters (Mesh.bias). @param {ArrayLike<number>} P @param {number} i @param {number} b0 @param {number} b1
   */
  hidden(P, i, b0, b1) {
    if (!this.ok) return false;
    const { cx, cy, fx, fy, U, S } = this;
    let f0 = Infinity, f1 = 0, u0 = Infinity, u1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const x = P[i + (k & 1 ? 3 : 0)] - cx, y = P[i + (k & 2 ? 4 : 1)] - cy, f = x * fx + y * fy;
      if (f < 12) return false;
      const u = (x * fy - y * fx) / f;
      if (f < f0) f0 = f; if (f > f1) f1 = f;
      if (u < u0) u0 = u; if (u > u1) u1 = u;
    }
    const d = f0 * (0.98 - (b0 > 0 ? b0 : 0)) - 2 - (b1 > 0 ? b1 : 0), r = Math.min(RINGS, Math.floor(Math.log(d / R0) * LOG + 1e-9)) - 1; // (the last ring all nearer than it)
    if (!(r >= 0)) return false;
    const h = P[i + 5] - this.cz, s = h > 0 ? h / f0 : h / f1;
    if (s > STEEP || s < -STEEP) return false;
    // (what is past the picture's sides doesn't show, hidden or not)
    const g = M / (2 * U), m0 = Math.max(0, Math.floor((u0 + U) * g)), m1 = Math.min(M - 1, Math.floor((u1 + U) * g));
    for (let o = r * M + m0, e = r * M + m1; o <= e; o++) if (S[o] < s) return false;
    return true;
  }
}
/** the most a direction in the picture is to one side over how far ahead it is, for lines no steeper than hidden answers for
 * @param {number} k half the picture's width (with room to spare) over the lens's length @param {number} cp @param {number} sp its pitch */
export const sideOf = (k, cp, sp) => k * (Math.abs(cp) + STEEP * Math.abs(sp));
