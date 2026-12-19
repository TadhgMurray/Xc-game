// The one ground of a cross-country venue, for the behind view: a height grid around the whole course that
// the course, its shoulders, the trees, the buildings and the land all stand on. Each used to take its own
// height (the course its profile, a tree the profile at the nearest meter of course, the land its own
// blend of them), so where the course passed over or beside itself its two stretches were drawn at
// different heights, a tree could stand on one stretch's height and then the other's, and the land
// showed through between them. With one ground there is one height at any spot: two stretches that meet
// meet, and anything standing anywhere stands on the same land.
//
// The grid is fitted to the course: its profile at the center line and across the course's width, eased
// smooth (a thin plate) everywhere else; where two stretches that touch disagree it takes the height
// between them, eased in along each. Only the picture: the race runs on the profile.

import { clamp } from '../util.js';

/** @typedef {{ x0: number, y0: number, C: number, nx: number, ny: number, Z: Float32Array }} Ground
 *   nx by ny cells of C meters from (x0, y0); Z the height at each of the (nx + 1) by (ny + 1) corners */

/** Catmull-Rom weights at t in [0, 1] @param {number} t @param {Float64Array} o */
function cr(t, o) {
  const t2 = t * t, t3 = t2 * t;
  o[0] = (-t3 + 2 * t2 - t) / 2; o[1] = (3 * t3 - 5 * t2 + 2) / 2; o[2] = (-3 * t3 + 4 * t2 + t) / 2; o[3] = (t3 - t2) / 2;
}
const WU = new Float64Array(4), WV = new Float64Array(4);
/**
 * The ground's height at a world point (its edge's beyond it): smooth between the corners (Catmull-Rom), as
 * straight lines between them the course's grade changed at every cell's edge, a crease every 4 m.
 * @param {Ground} G @param {number} x @param {number} y
 */
export function groundZ(G, x, y) {
  const fx = Math.max(0, Math.min(G.nx, (x - G.x0) / G.C)), fy = Math.max(0, Math.min(G.ny, (y - G.y0) / G.C));
  const i = Math.min(G.nx - 1, Math.floor(fx)), j = Math.min(G.ny - 1, Math.floor(fy)), N = G.nx + 1, Z = G.Z;
  cr(fx - i, WU); cr(fy - j, WV);
  let z = 0;
  for (let b = 0; b < 4; b++) {
    const jj = Math.max(0, Math.min(G.ny, j - 1 + b)) * N;
    let r = 0;
    for (let a = 0; a < 4; a++) r += WU[a] * Z[jj + Math.max(0, Math.min(G.nx, i - 1 + a))];
    z += WV[b] * r;
  }
  return z;
}

/** The ground's height straight between its corners, as the mesh has it @param {Ground} G @param {number} x @param {number} y */
export function gridZ(G, x, y) {
  const fx = clamp((x - G.x0) / G.C, 0, G.nx), fy = clamp((y - G.y0) / G.C, 0, G.ny);
  const i = Math.min(G.nx - 1, Math.floor(fx)), j = Math.min(G.ny - 1, Math.floor(fy)), u = fx - i, w = fy - j;
  const N = G.nx + 1, Z = G.Z, q = j * N + i;
  return (Z[q] * (1 - u) + Z[q + 1] * u) * (1 - w) + (Z[q + N] * (1 - u) + Z[q + N + 1] * u) * w;
}

/**
 * The ground's height at a world point as its mesh is drawn: each cell two triangles, split from its corner (i + 1, j)
 * to (i, j + 1) (groundLod.js). @param {Ground} G @param {number} x @param {number} y
 */
export function meshZ(G, x, y) {
  const fx = clamp((x - G.x0) / G.C, 0, G.nx), fy = clamp((y - G.y0) / G.C, 0, G.ny);
  const i = Math.min(G.nx - 1, Math.floor(fx)), j = Math.min(G.ny - 1, Math.floor(fy)), u = fx - i, w = fy - j;
  const N = G.nx + 1, Z = G.Z, q = j * N + i, z00 = Z[q], z10 = Z[q + 1], z01 = Z[q + N], z11 = Z[q + N + 1];
  return u + w <= 1 ? z00 + u * (z10 - z00) + w * (z01 - z00) : z11 + (1 - u) * (z01 - z11) + (1 - w) * (z10 - z11);
}

/** the ground's stiffness against bending (against the course's heights): tools/groundcheck.mjs tries others */
export let GROUND_BEND = 30;
/** and against stretching: bending alone carried every slope on out from the course for ever (the land 700 m up
 * at the edge of the venue); stretching keeps it between the heights around it */
export let GROUND_STRETCH = 0.5;
/** @param {number} m */
export const setStretch = (m) => { GROUND_STRETCH = m; };
/** @param {number} b */
export const setBend = (b) => { GROUND_BEND = b; };
/**
 * A ground through `pts` (x, y, height, weight in fours), smooth between them, on `base` (the real land's height,
 * if the venue has it: the fit is what the points differ from it by, and far from them the land is the base).
 * Solved coarse to fine (conjugate gradients at each size, the coarser answer to start the finer).
 * @param {Float64Array} pts @param {{ C?: number, pad?: number, base?: ((x: number, y: number) => number) | null,
 *   bend?: number, stretch?: number }} [o] @returns {Ground}
 */
export const fitGround = (pts, o = {}) => drive(fitGroundSteps(pts, o));
/** A generator run to its end: what it returns. @template T @param {Generator<unknown, T>} g @returns {T} */
export function drive(g) {
  DRIVING++;
  try { let r; while (!(r = g.next()).done); return /** @type {T} */ (r.value); } finally { DRIVING--; }
}
let DRIVING = 0;
/** whether a generator is being run to its end now (drive): what it waits on must be made at once (buildPool.js) */
export const driving = () => DRIVING > 0;
/** @typedef {{ C?: number, pad?: number, base?: ((x: number, y: number) => number) | null, bend?: number, stretch?: number,
 *   at?: { pts: Float64Array, grid: Float64Array } | null,
 *   solve?: (pts: Float64Array, o: GroundOpts) => Generator<unknown, Ground> }} GroundOpts
 * at: the base's heights at the points and at the finest grid's corners, worked out beforehand (groundBase), instead of
 * base; solve: what solves it (a worker, buildPool.js), else solveGround here */
/**
 * fitGround a piece at a time: it yields between the solver's steps, so whoever drives it can let the page breathe.
 * @param {Float64Array} pts @param {GroundOpts} [o] @returns {Generator<unknown, Ground>}
 */
export function* fitGroundSteps(pts, o = {}) {
  // the same points (the same course, another race) make the same ground: kept from the last few, it's not solved again
  let h = 2166136261;
  for (let k = 0; k < pts.length; k++) h = Math.imul(h ^ Math.round(pts[k] * 64), 16777619);
  const key = `${h}|${pts.length}|${o.C}|${o.pad}|${o.bend ?? GROUND_BEND}|${o.stretch ?? GROUND_STRETCH}|${o.base ? 'b' : ''}`;
  const hit = fitted.get(key);
  if (hit) return hit;
  const g = yield* (o.solve ?? solveGround)(pts, o);
  fitted.set(key, g);
  if (fitted.size > 4) fitted.delete(/** @type {string} */ (fitted.keys().next().value));
  return g;
}
/** @type {Map<string, Ground>} */
const fitted = new Map();
/** the box the ground is solved over: the points' with pad around them @param {Float64Array} pts @param {number} pad */
function boxOf(pts, pad) {
  const n = pts.length / 4;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < n; k++) {
    const x = pts[4 * k], y = pts[4 * k + 1];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}
/**
 * The base's heights where solveGround wants them (o.at): at each point, and at each corner of the finest grid, the
 * same numbers it would ask base for (a generator: it yields every few rows). @param {Float64Array} pts
 * @param {GroundOpts} o @returns {Generator<void, { pts: Float64Array, grid: Float64Array } | null>}
 */
export function* groundBase(pts, { C = 4, pad = 120, base = null } = {}) {
  if (!base) return null;
  const n = pts.length / 4, [x0, y0, x1, y1] = boxOf(pts, pad), P = new Float64Array(n);
  for (let k = 0; k < n; k++) { P[k] = base(pts[4 * k], pts[4 * k + 1]); if (!(k % 20000)) yield; }
  const nx = Math.ceil((x1 - x0) / C), ny = Math.ceil((y1 - y0) / C), N1 = nx + 1, G = new Float64Array(N1 * (ny + 1));
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) G[j * N1 + i] = base(x0 + i * C, y0 + j * C);
    if (!(j % 40)) yield;
  }
  return { pts: P, grid: G };
}
/** @param {Float64Array} pts @param {GroundOpts} [o] @returns {Generator<void, Ground>} */
export function* solveGround(pts, { C = 4, pad = 120, base = null, bend = GROUND_BEND, stretch = GROUND_STRETCH, at = null } = {}) {
  const n = pts.length / 4;
  const [x0, y0, x1, y1] = boxOf(pts, pad);
  let tm = 0, wm = 0;
  // what the points want over the base
  const t = new Float64Array(n), w = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let b = 0;
    if (at) b = at.pts[k]; else if (base) b = base(pts[4 * k], pts[4 * k + 1]);
    t[k] = pts[4 * k + 2] - b; w[k] = pts[4 * k + 3];
    tm += t[k] * w[k]; wm += w[k];
  }
  tm /= wm || 1;
  for (let k = 0; k < n; k++) t[k] -= tm; // (solved about their mean: far off the ground eases to it, not to 0)
  // the sizes, coarsest first
  const sizes = [];
  for (let c = C; ; c *= 2) { sizes.unshift(c); if ((x1 - x0) / c < 24 && (y1 - y0) / c < 24) break; }
  /** @type {{ nx: number, ny: number, c: number, R: Float64Array } | null} */
  let prev = null;
  for (const c of sizes) {
    const nx = Math.ceil((x1 - x0) / c), ny = Math.ceil((y1 - y0) / c), N1 = nx + 1, N = N1 * (ny + 1);
    const R = new Float64Array(N);
    if (prev) { // the coarser answer, spread onto this grid
      const P = prev;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const fx = Math.min(P.nx - 1e-9, (i * c) / P.c), fy = Math.min(P.ny - 1e-9, (j * c) / P.c);
        const a = Math.floor(fx), b = Math.floor(fy), u = fx - a, v = fy - b, M = P.nx + 1;
        R[j * N1 + i] = (P.R[b * M + a] * (1 - u) + P.R[b * M + a + 1] * u) * (1 - v) +
            (P.R[(b + 1) * M + a] * (1 - u) + P.R[(b + 1) * M + a + 1] * u) * v;
      }
    }
    // each point's corners and their precomputed bilinear weights
    const I = new Int32Array(n), A0 = new Float64Array(n), A1 = new Float64Array(n), A2 = new Float64Array(n), A3 = new Float64Array(n);
    const b = new Float64Array(N), D = new Float64Array(N);
    for (let k = 0; k < n; k++) {
      const fx = (pts[4 * k] - x0) / c, fy = (pts[4 * k + 1] - y0) / c;
      const i = Math.min(nx - 1, Math.floor(fx)), j = Math.min(ny - 1, Math.floor(fy));
      const u = fx - i, v = fy - j, q = j * N1 + i, wk = w[k], ft = wk * t[k];
      const a0 = (1 - u) * (1 - v), a1 = u * (1 - v), a2 = (1 - u) * v, a3 = u * v;
      I[k] = q; A0[k] = a0; A1[k] = a1; A2[k] = a2; A3[k] = a3;
      b[q] += ft * a0; b[q + 1] += ft * a1; b[q + N1] += ft * a2; b[q + N1 + 1] += ft * a3;
      D[q] += wk * a0 * a0; D[q + 1] += wk * a1 * a1; D[q + N1] += wk * a2 * a2; D[q + N1 + 1] += wk * a3 * a3;
    }
    // bending against fitting: the same stiffness in meters whatever the size of cell
    const lam = bend / (c * c), mu = stretch, eps = 1e-6, diag = 20 * lam + 4 * mu + eps;
    for (let q = 0; q < N; q++) D[q] = 1 / (D[q] + diag);
    const Lap = new Float64Array(N);
    /** out = A r: the points' fit, the bending (the laplacian's square), and a whisker pulling to the mean */
    const A = (/** @type {Float64Array} */ r, /** @type {Float64Array} */ out) => {
      out.fill(0);
      for (let k = 0; k < n; k++) {
        const q = I[k], a0 = A0[k], a1 = A1[k], a2 = A2[k], a3 = A3[k];
        const f = w[k] * (a0 * r[q] + a1 * r[q + 1] + a2 * r[q + N1] + a3 * r[q + N1 + 1]);
        out[q] += f * a0; out[q + 1] += f * a1; out[q + N1] += f * a2; out[q + N1 + 1] += f * a3;
      }
      for (let j = 1; j < ny; j++) {
        let q = j * N1 + 1;
        const end = q + nx - 1;
        for (; q < end; q++) Lap[q] = (r[q - 1] + r[q + 1] + r[q - N1] + r[q + N1] - 4 * r[q]) * lam;
      }
      for (let j = 1; j < ny; j++) {
        let q = j * N1 + 1;
        const end = q + nx - 1;
        for (; q < end; q++) {
          const L = Lap[q];
          out[q] -= 4 * L; out[q - 1] += L; out[q + 1] += L; out[q - N1] += L; out[q + N1] += L;
        }
      }
      for (let j = 0; j <= ny; j++) {
        let q = j * N1;
        const end = q + nx;
        for (; q < end; q++) { const e = mu * (r[q] - r[q + 1]); out[q] += e; out[q + 1] -= e; }
      }
      for (let j = 0; j < ny; j++) {
        let q = j * N1;
        const end = q + N1;
        for (; q < end; q++) { const e = mu * (r[q] - r[q + N1]); out[q] += e; out[q + N1] -= e; }
      }
      for (let q = 0; q < N; q++) out[q] += eps * r[q];
    };
    // conjugate gradients, Jacobi-preconditioned
    const r = new Float64Array(N), z = new Float64Array(N), p = new Float64Array(N), Ap = new Float64Array(N);
    A(R, Ap);
    let bn = 0, rz = 0;
    for (let q = 0; q < N; q++) {
      const rq = b[q] - Ap[q], zq = rq * D[q];
      r[q] = rq; z[q] = zq; p[q] = zq; bn += b[q] * b[q]; rz += rq * zq;
    }
    const iters = !prev ? 400 : (c === C && N > 40000 ? 24 : 120), stop = 1e-10 * (bn || 1);
    for (let it = 0; it < iters; it++) {
      if (!(it & 3)) yield;
      A(p, Ap);
      let pAp = 0;
      for (let q = 0; q < N; q++) pAp += p[q] * Ap[q];
      if (!(pAp > 0)) break;
      const al = rz / pAp;
      let rn = 0;
      for (let q = 0; q < N; q++) { R[q] += al * p[q]; const rq = r[q] - al * Ap[q]; r[q] = rq; rn += rq * rq; }
      if (rn < stop) break;
      let rz2 = 0;
      for (let q = 0; q < N; q++) { const zq = r[q] * D[q]; z[q] = zq; rz2 += r[q] * zq; }
      const be = rz2 / rz; rz = rz2;
      for (let q = 0; q < N; q++) p[q] = z[q] + be * p[q];
    }
    prev = { nx, ny, c, R };
  }
  const P = /** @type {{ nx: number, ny: number, c: number, R: Float64Array }} */ (prev), N1 = P.nx + 1;
  const Z = new Float32Array(N1 * (P.ny + 1));
  for (let j = 0; j <= P.ny; j++) for (let i = 0; i <= P.nx; i++) {
    const q = j * N1 + i, x = x0 + i * P.c, y = y0 + j * P.c;
    let b = 0;
    if (at) b = at.grid[q]; else if (base) b = base(x, y);
    Z[q] = P.R[q] + tm + b;
  }
  return { x0, y0, C: P.c, nx: P.nx, ny: P.ny, Z };
}

/**
 * The least change to a course's heights T (by lap meter) that makes the pairs of lap meters that share ground
 * agree, smooth along the course (no bend sharper than the change needs) and nothing far from them: solved at once
 * (conjugate gradients). pairs: p, q, weight in threes. open: the course doesn't come around to its start.
 * @param {Float64Array} T @param {number[]} pairs @param {boolean} open @param {number} [ease] meters the change
 *   dies away over @returns {Float64Array} the change, by lap meter
 */
export function agree(T, pairs, open, ease = 40) { return drive(agreeSteps(T, pairs, open, ease)); }
/** agree, a few dozen of its steps at a time (or on the worker: buildJobs.js) @param {Float64Array} T
 * @param {number[]} pairs @param {boolean} open @param {number} [ease] @returns {Generator<void, Float64Array>} */
export function* agreeSteps(T, pairs, open, ease = 40) {
  const n = T.length, W = 1e3, al = ease ** 4 / 16, np = pairs.length / 3;
  const idx = (/** @type {number} */ p) => (open ? p : ((p % n) + n) % n);
  /** out = A c: the pairs' disagreement, the bending, and the pull to no change @param {Float64Array} c @param {Float64Array} out */
  const A = (c, out) => {
    for (let p = 0; p < n; p++) out[p] = c[p];
    for (let k = 0; k < np; k++) {
      const p = pairs[3 * k], q = pairs[3 * k + 1], w = W * pairs[3 * k + 2], e = w * (c[p] - c[q]);
      out[p] += e; out[q] -= e;
    }
    for (let p = 1 - (open ? 0 : 1); p < n - 1 + (open ? 0 : 1); p++) {
      const a = idx(p - 1), b = idx(p), d = idx(p + 1);
      if (open && (p < 1 || p > n - 2)) continue;
      const L = al * (c[a] - 2 * c[b] + c[d]);
      out[a] += L; out[b] -= 2 * L; out[d] += L;
    }
  };
  const b = new Float64Array(n);
  for (let k = 0; k < np; k++) {
    const p = pairs[3 * k], q = pairs[3 * k + 1], w = W * pairs[3 * k + 2], e = w * (T[q] - T[p]);
    b[p] += e; b[q] -= e;
  }
  const D = new Float64Array(n).fill(1 + 6 * al);
  for (let k = 0; k < np; k++) { D[pairs[3 * k]] += W * pairs[3 * k + 2]; D[pairs[3 * k + 1]] += W * pairs[3 * k + 2]; }
  const c = new Float64Array(n), r = Float64Array.from(b), z = new Float64Array(n), p = new Float64Array(n), Ap = new Float64Array(n);
  let rz = 0, bn = 0;
  for (let i = 0; i < n; i++) { z[i] = r[i] / D[i]; p[i] = z[i]; rz += r[i] * z[i]; bn += b[i] * b[i]; }
  if (!(bn > 0)) return c;
  for (let it = 0; it < 4000; it++) {
    if (!(it % 32)) yield;
    A(p, Ap);
    let pAp = 0;
    for (let i = 0; i < n; i++) pAp += p[i] * Ap[i];
    if (!(pAp > 0)) break;
    const a = rz / pAp;
    let rn = 0;
    for (let i = 0; i < n; i++) { c[i] += a * p[i]; r[i] -= a * Ap[i]; rn += r[i] * r[i]; }
    if (rn < 1e-14 * bn) break;
    let rz2 = 0;
    for (let i = 0; i < n; i++) { z[i] = r[i] / D[i]; rz2 += r[i] * z[i]; }
    const be = rz2 / rz; rz = rz2;
    for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i];
  }
  return c;
}
