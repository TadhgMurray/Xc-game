// What grows under the trees: bushes, saplings, thin young trees, and the dark of the woods behind them. The laser that measured
// the trees went through their leaves too: how much of it was stopped under 4 m, 8 m of ground at a time, is how thick it is
// there (js/data/brush, tools/lidar/brush.py). Only under crowns: scrub in the open is among the trees themselves (lidar.js).
// Each a picture of a plant (brushArt.js), two triangles, turned to the lens as the runners are; nothing to work out a frame.
import { AH, ART, AW, SH, SW } from './brushArt.js';

/** the ground by the course the brush is known for, m from its edge */ const REACH = 46;
/** nothing that hides a fan (they stand to 3.3 m out) or hangs in the rope */ const CLEAR = 3.7;
/** how many numbers a plant: x, y, the ground there, height, radius, kind, its own number */ export const PN = 7;
/** a bush, a sapling, a young tree gone up under the roof, the thicket behind, a fern */
export const [BUSH, SAPLING, POLE, DARK, FERN] = [0, 1, 2, 3, 4];
/** each one's pictures */ const KIND = [ART.bush, ART.sapling, ART.pole, ART.thicket, ART.fern];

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
  // where a runner looks to see the next bend and who is ahead, 60 m on, the brush stays under the eyes
  const low = new Uint8Array(nx * ny);
  for (let p = 0; p < n; p += 4) {
    if (!(p % 400)) yield;
    for (const on of [20, 32, 46, 60]) {
      const g = (p + on) % n, m = Math.ceil(on / 1.6);
      if (Math.hypot(X[g] - X[p], Y[g] - Y[p]) > on * 1.2) continue; // (the end of a course that isn't a loop)
      for (let k = 1; k < m; k++) {
        const i = Math.floor((X[p] + (X[g] - X[p]) * k / m - x0) / C), j = Math.floor((Y[p] + (Y[g] - Y[p]) * k / m - y0) / C);
        if (i > 0 && j > 0 && i < nx - 1 && j < ny - 1) low[j * nx + i] = low[j * nx + i - 1] = low[j * nx + i + 1] = low[(j - 1) * nx + i] = low[(j + 1) * nx + i] = 1;
      }
    }
  }
  yield;
  /** @type {number[]} */ const out = [];
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ kind, /** @type {number} */ id) => { out.push(x, y, 0, h, r, kind, id); };
  for (let j = 0; j < ny; j++) {
    if (!(j % 40)) yield;
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i, q = B.q[(j >> 2) * B.nx + (i >> 2)], e = E[c];
      if (!q || !roof[c] || e < CLEAR || e > REACH) continue;
      // (thick: how much of a man's height of the woods is leaves; two tries at a plant for each 2 m, or it stood in rows)
      const thick = Math.min(1, (bare ? 0.14 + q * 0.1 : 0.22 + q * 0.14));
      for (let g = 0; g < 2; g++) {
        const id = c * 2 + g, R = (/** @type {number} */ s) => hh(id * 31 + s, 5519), x = x0 + (i + R(1)) * C, y = y0 + (j + R(2)) * C, u = R(3);
        if (e < 20) {
          if (!g && R(6) < 0.12 + thick * 0.35) put(x0 + (i + R(7)) * C, y0 + (j + R(8)) * C, 0.4 + R(9) * 0.3, 0.6 + R(10) * 0.35, FERN, id + 5e6);
          const bush = thick * 0.52, sap = bush + 0.015 + thick * 0.2;
          if (low[c]) continue;
          if (u < bush) { const r = 0.6 + R(4) * 0.8; if (e > CLEAR + r - 0.4) put(x, y, r * 2.2, r, BUSH, id); }
          else if (u < sap) put(x, y, 2.4 + R(5) * 3.6, 1, SAPLING, id);
          else if (u > 0.97 && e > 6) put(x, y, 8 + R(5) * 6, 1.6, POLE, id);
        } else if (low[c]) continue;
        else if (u < 0.1 + thick * 0.28) put(x, y, 2.6 + R(5) * 2.8, 1.6 + R(4) * 1.1, DARK, id);
        else if (u > 0.975) put(x, y, 8 + R(5) * 7, 1.8, POLE, id);
      }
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
/** a piece of its mesh is this wide, m */ const SQ = 24;
/**
 * Its mesh: each plant one of brushArt.js's pictures, standing on the ground and turned to the lens (VS_B): corners of 13 numbers (its foot;
 * its color; where in the texture, which side of it, how far off it is drawn: gone into the ground by there; how far to the side and up),
 * two triangles. @param {Float32Array} P plantUnder's, the ground's heights in @param {number[][]} leaves the colors its leaves are, 0 to 1
 * @param {(kind: number) => number} to how far off a kind is drawn
 */
export function underGeometry(P, leaves, to) {
  const N = P.length / PN, V = new Float32Array(N * 52), I = new Uint32Array(N * 6);
  // (in squares of SQ meters, each a piece of the mesh drawn or not: first index, how many, its box)
  /** @type {Map<number, number[]>} */ const sq = new Map();
  for (let o = 0; o < P.length; o += PN) { const q = (to(P[o + 5]) > 100 ? 1 : 0) + 2 * (Math.floor(P[o] / SQ) * 65536 + Math.floor(P[o + 1] / SQ)), c = sq.get(q); if (c) c.push(o); else sq.set(q, [o]); }
  const parts = new Float32Array(sq.size * 8), near = new Float32Array(sq.size);
  let np = 0, v = 0, t = 0;
  for (const c of sq.values()) {
    const i0 = t;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const o of c) {
      const x = P[o], y = P[o + 1], z = P[o + 2] - 0.06, kind = P[o + 5], id = P[o + 6], [col, row, n, tall] = KIND[kind];
      const h = kind === BUSH || kind === FERN ? P[o + 4] * 2.5 : P[o + 3] * 1.06, w = (h / tall / 2) * (hh(id, 94) < 0.5 ? -1 : 1) * (kind === DARK ? 1.25 : 1), W = Math.abs(w);
      const k = (kind === DARK ? 0.85 : 1.02) * (0.86 + 0.28 * hh(id, 91)), a = leaves[Math.floor(hh(id, 92) * leaves.length)], cell = col + Math.floor(hh(id, 93) * n), far = to(kind);
      for (let q = 0; q < 4; q++) {
        const s = q & 1 ? 1 : -1, up = q >> 1;
        V.set([x, y, z, a[0] * k, a[1] * k, a[2] * k, (cell + 0.5 + s * 0.5) * (SW / AW), (row + (up ? 0 : tall)) * (SH / AH), s * Math.sign(w), far, s * w, up * h, h], v * 13 + q * 13);
      }
      I.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], t); v += 4; t += 6;
      x0 = Math.min(x0, x - W); x1 = Math.max(x1, x + W); y0 = Math.min(y0, y - W); y1 = Math.max(y1, y + W); z0 = Math.min(z0, z); z1 = Math.max(z1, z + h);
    }
    near[np / 8] = to(P[c[0] + 5]);
    parts.set([i0, t - i0, x0, y0, z0, x1, y1, z1], np); np += 8;
  }
  return { V, I, P: parts, near };
}
