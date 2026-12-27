// What grows under the trees: bushes, saplings, thin young trees, and the dark of the woods behind them. The laser that measured
// the trees went through their leaves too: how much of it was stopped under 4 m, 8 m of ground at a time, is how thick it is
// there (js/data/brush, tools/lidar/brush.py). Only under crowns: scrub in the open is among the trees themselves (lidar.js).
// All one mesh of few triangles, with nothing to work out a frame.
import { Corners, Indices } from './corners.js';

/** the ground by the course the brush is known for, m from its edge */ const REACH = 46;
/** nothing that hides a fan (they stand to 3.3 m out) or hangs in the rope */ const CLEAR = 3.7;
/** how many numbers a plant: x, y, the ground there, height, radius, kind, its own number */ export const PN = 7;
/** a bush, a sapling (a stem, two clumps), a young tree under the roof (a pole, a clump), and the dark behind (one clump) */
export const [BUSH, SAPLING, POLE, DARK] = [0, 1, 2, 3];

/** @typedef {{ x0: number, y0: number, nx: number, ny: number, q: Uint8Array }} Brush q: 0 for no woods, 1 to 15 how thick */
/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/** @param {{ x0: number, y0: number, nx: number, ny: number, q: string }} B @returns {Brush} */
export function brushOf(B) {
  const s = atob(B.q), q = new Uint8Array(B.nx * B.ny);
  for (let i = 0; i < q.length; i++) { const c = s.charCodeAt(i >> 1); q[i] = i & 1 ? c >> 4 : c & 15; }
  return { ...B, q };
}

/**
 * Where it all stands. @param {Brush} B @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hwL: ArrayLike<number>, n: number }} way
 * @param {Iterable<{ x: number, y: number, h: number, L?: { r: number[], shrub?: boolean } }[]>} trees the course's trees, in cells
 * @param {boolean} bare no leaves on them
 * @returns {Generator<void, Float32Array>} PN numbers a plant (the ground's height left 0)
 */
export function* plantUnder(B, way, trees, bare) {
  const { X, Y, hwL, n } = way, C = 2, nx = B.nx * 4, ny = B.ny * 4, { x0, y0 } = B;
  // how far each 2 m of ground is from the course's edge, and whether crowns are over it
  const E = new Float32Array(nx * ny).fill(1e9), roof = new Uint8Array(nx * ny);
  for (let p = 0; p < n; p += 2) {
    if (!(p % 200)) yield;
    const x = X[p], y = Y[p], R = REACH + hwL[p], ci = Math.floor((x - x0) / 8), cj = Math.floor((y - y0) / 8);
    if (!(B.q[cj * B.nx + ci] > 0) && !hasNear(B, ci, cj)) continue;
    const i0 = Math.max(0, Math.floor((x - R - x0) / C)), i1 = Math.min(nx - 1, Math.floor((x + R - x0) / C));
    const j0 = Math.max(0, Math.floor((y - R - y0) / C)), j1 = Math.min(ny - 1, Math.floor((y + R - y0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * C - x, dy = y0 + (j + 0.5) * C - y, lim = E[j * nx + i] + hwL[p], d2 = dx * dx + dy * dy;
      if (lim < 0 || d2 < lim * lim) E[j * nx + i] = Math.sqrt(d2) - hwL[p];
    }
  }
  let k = 0;
  for (const cell of trees) for (const t of cell) {
    if (!(++k % 1500)) yield;
    if (!t.L || t.L.shrub) continue;
    const r = Math.max(...t.L.r), i0 = Math.max(0, Math.floor((t.x - r - x0) / C)), i1 = Math.min(nx - 1, Math.floor((t.x + r - x0) / C));
    const j0 = Math.max(0, Math.floor((t.y - r - y0) / C)), j1 = Math.min(ny - 1, Math.floor((t.y + r - y0) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) roof[j * nx + i] = 1;
  }
  yield;
  /** @type {number[]} */ const out = [];
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ kind, /** @type {number} */ id) => { out.push(x, y, 0, h, r, kind, id); };
  for (let j = 0; j < ny; j++) {
    if (!(j % 40)) yield;
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i, q = B.q[(j >> 2) * B.nx + (i >> 2)], e = E[c];
      if (!q || !roof[c] || e < CLEAR || e > REACH) continue;
      const R = (/** @type {number} */ s) => hh(c * 31 + s, 5519), x = x0 + (i + R(1)) * C, y = y0 + (j + R(2)) * C;
      // (thick: how much of a man's height of the woods is leaves; an edge the sun gets to is brush to the ground)
      const thick = Math.min(1, (bare ? 0.14 + q * 0.1 : 0.22 + q * 0.14)), u = R(3);
      if (e < 20) {
        const bush = thick * 0.5, sap = bush + 0.02 + thick * 0.3;
        if (u < bush) { const r = 0.55 + R(4) * 0.75; if (e > CLEAR + r - 0.4) put(x, y, r * (1.1 + R(5) * 0.7), r, BUSH, c); }
        else if (u < sap) { const r = 0.8 + R(4) * 0.7; if (e > CLEAR + r - 0.3) put(x, y, 2.4 + R(5) * 3.4, r, SAPLING, c); }
        else if (u > 0.96 && e > 7) put(x, y, 8 + R(5) * 7, 1.4 + R(4) * 1.1, POLE, c);
      } else if (u < 0.08 + thick * 0.2) put(x, y, 2.6 + R(5) * 3.6, 1.8 + R(4) * 1.4, DARK, c);
      else if (u > 0.965) put(x, y, 8 + R(5) * 7, 1.6 + R(4) * 1.3, POLE, c);
    }
  }
  return Float32Array.from(out);
}
/**
 * The shade under the woods' crowns, a byte each 1.5 m of ground: the crowns' own shadows, a gap of light here and there, soft at
 * their edges. @param {Brush} B @param {Iterable<{ x: number, y: number, h: number, L?: { r: number[], shrub?: boolean } }[]>} trees
 * @param {number} az where the sun is @param {boolean} bare
 */
export function shadeMap(B, trees, az, bare) {
  const C = 1.6, nx = B.nx * 5, ny = B.ny * 5, a = new Uint8Array(nx * ny), dx = -Math.cos(az), dy = -Math.sin(az);
  for (const cell of trees) for (const t of cell) {
    if (!t.L || t.L.shrub) continue;
    const r = Math.max(...t.L.r) * 1.05, x = (t.x + dx * t.h * 0.16 - B.x0) / C, y = (t.y + dy * t.h * 0.16 - B.y0) / C, R = r / C;
    for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(ny - 1, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(nx - 1, x + R); i++) {
      if (Math.hypot(i + 0.5 - x, j + 0.5 - y) < R) a[j * nx + i] = Math.min(255, a[j * nx + i] + 150);
    }
  }
  const lit = bare ? 0.5 : 1, out = new Uint8Array(nx * ny);
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = j * nx + i, m = a[c] * 2 + a[c - 1] + a[c + 1] + a[c - nx] + a[c + nx];
    if (!m) continue;
    // (only where the woods are: as thick as the four cells about it are)
    const u = (i + 0.5) / 5 - 0.5, w = (j + 0.5) / 5 - 0.5, p = Math.floor(u), q = Math.floor(w), k = (/** @type {number} */ e, /** @type {number} */ f) => (e >= 0 && f >= 0 && e < B.nx && f < B.ny && B.q[f * B.nx + e] ? 1 : 0);
    const f = u - p, g = w - q, W = (k(p, q) * (1 - f) + k(p + 1, q) * f) * (1 - g) + (k(p, q + 1) * (1 - f) + k(p + 1, q + 1) * f) * g;
    const n = hh(c, 6151);
    out[c] = Math.round((m / 6) * W * lit * (n < 0.12 ? 0.45 : 0.86 + 0.14 * n));
  }
  return { x0: B.x0, y0: B.y0, nx, ny, C, a: out };
}

/** whether any woods are within the reach of a cell @param {Brush} B @param {number} ci @param {number} cj */
function hasNear(B, ci, cj) {
  for (let b = Math.max(0, cj - 6); b <= Math.min(B.ny - 1, cj + 6); b++) for (let a = Math.max(0, ci - 6); a <= Math.min(B.nx - 1, ci + 6); a++) if (B.q[b * B.nx + a]) return true;
  return false;
}

/** a ball of eight sides and six corners, and one of twenty and twelve */
const OCT = { v: [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], f: [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4], [1, 0, 5], [2, 1, 5], [3, 2, 5], [0, 3, 5]] };
const BALL = (() => {
  // (a five-sided one: a corner on top, a ring, a ring under it: no underside, it is on the ground or over the head)
  const v = [[0, 0, 1]], f = [];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; v.push([Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.45]); }
  for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * Math.PI * 2; v.push([Math.cos(a) * 0.95, Math.sin(a) * 0.95, -0.5]); }
  for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; f.push([0, 1 + k, 1 + n], [1 + k, 7 + k, 1 + n], [1 + n, 7 + k, 7 + n]); }
  return { v, f };
})();

/** a piece of its mesh is this wide, m */ const SQ = 24;
/**
 * Its mesh, as treeGeometry's: corners of 13 numbers, triangles. @param {Float32Array} P plantUnder's, the ground's heights in
 * @param {number[][]} leaves the colors its leaves are, 0 to 1 @param {number[]} bark @param {number} fill how much of a clump is leaves
 * @param {number} to how far off it is drawn: gone into the ground by there
 */
export function underGeometry(P, leaves, bark, fill, to) {
  const V = new Corners(Math.max(256, (P.length / PN) * 26)), I = new Indices(Math.max(256, (P.length / PN) * 90));
  const ball = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ r, /** @type {number} */ hz, /** @type {number[]} */ col, /** @type {number} */ id, S = BALL) => {
    const o = V.length / 13, t = hh(id, 71) * 6;
    const ca = Math.cos(t), sa = Math.sin(t);
    S.v.forEach(([a, b, c], k) => {
      const j = 0.8 + 0.4 * hh(id * 13 + k, 73), u = a * ca - b * sa, w = a * sa + b * ca, l = Math.hypot(a, b, c);
      V.push(x + u * r * j, y + w * r * j, z + c * hz * j, col[0], col[1], col[2], fill, 2, 0.62 + c * 0.38, -to, u / l * 0.8, w / l * 0.8, 0.35 + c / l * 0.8);
    });
    for (const [a, b, c] of S.f) I.three(o + a, o + b, o + c);
  };
  const stem = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ id) => {
    const o = V.length / 13, lx = (hh(id, 81) - 0.5) * h * 0.12, ly = (hh(id, 82) - 0.5) * h * 0.12;
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + id, ca = Math.cos(a), sa = Math.sin(a), lit = 0.62 + 0.18 * s;
      V.push(x + ca * r, y + sa * r, z - 0.3, bark[0] * lit, bark[1] * lit, bark[2] * lit, 1, 0, 0, -to, 0, 0, 1);
    }
    V.push(x + lx, y + ly, z + h, bark[0] * 0.8, bark[1] * 0.8, bark[2] * 0.8, 1, 0, 0, -to, 0, 0, 1);
    for (let s = 0; s < 3; s++) I.three(o + s, o + ((s + 1) % 3), o + 3);
  };
  // (in squares of SQ meters, each a piece of the mesh drawn or not: first index, how many, its box)
  /** @type {Map<number, number[]>} */ const sq = new Map();
  for (let o = 0; o < P.length; o += PN) { const q = Math.floor(P[o] / SQ) * 65536 + Math.floor(P[o + 1] / SQ), c = sq.get(q); if (c) c.push(o); else sq.set(q, [o]); }
  const parts = new Float32Array(sq.size * 8);
  let np = 0;
  for (const c of sq.values()) {
    const i0 = I.length;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const o of c) {
      const w = P[o + 4] * 1.8 + 0.2;
      x0 = Math.min(x0, P[o] - w); x1 = Math.max(x1, P[o] + w); y0 = Math.min(y0, P[o + 1] - w); y1 = Math.max(y1, P[o + 1] + w); z0 = Math.min(z0, P[o + 2] - 0.5); z1 = Math.max(z1, P[o + 2] + P[o + 3] * 1.2);
      plant(o);
    }
    parts.set([i0, I.length - i0, x0, y0, z0, x1, y1, z1], np); np += 8;
  }
  return { V: V.done(), I: I.done(), P: parts };
  function plant(/** @type {number} */ o) {
    const x = P[o], y = P[o + 1], z = P[o + 2], h = P[o + 3], r = P[o + 4], kind = P[o + 5], id = P[o + 6];
    const k = (kind === DARK ? 0.7 : kind === POLE ? 0.88 : 0.86) * (0.85 + 0.3 * hh(id, 91)), c = leaves[Math.floor(hh(id, 92) * leaves.length)], col = [c[0] * k, c[1] * k, c[2] * k];
    if (kind === BUSH) ball(x, y, z + h * 0.42, r, h * 0.6, col, id);
    else if (kind === SAPLING) {
      stem(x, y, z, h * 0.95, 0.05 + h * 0.008, id);
      ball(x, y, z + h * 0.7, r * 0.85, h * 0.32, col, id);
      ball(x + (hh(id, 93) - 0.5) * r, y + (hh(id, 94) - 0.5) * r, z + h * 0.36, r, h * 0.27, col.map((v) => v * 0.88), id + 7);
    } else if (kind === POLE) { stem(x, y, z, h * 0.98, 0.09 + h * 0.007, id); ball(x, y, z + h * 0.74, r, h * 0.26, col, id); }
    else ball(x, y, z + h * 0.4, r, h * 0.62, col, id, OCT);
  }
}
