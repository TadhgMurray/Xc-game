// Flat things laid on the land as it is drawn: roads, paths, lots, tracks and their lines (chaseRoads.js, chaseGL.js). The
// land is a grid of cells, each two triangles (ground.js meshZ), and a road drawn as a few long flat pieces over it cut the
// corners: on a side slope the land came up through half of it in a jagged line, and the other half hung in the air. Each
// piece here is split until all of it lies within a couple of centimeters of the land under it; one that already does is
// left as it was, so a level road costs what it did.

import { Corners } from './corners.js';
import { meshZ } from './ground.js';

const S = 13;
/** Laid this far over the land (m), and off that by a little less either way: never under the land. Beside the course 2 cm;
 * away from it as much as a pixel is that far off (the lens is never far from the course). */
const LIFT = 0.02, PIXEL = 0.0005;
/** how far from the course (m) the roads are still drawn, and their lines (chaseGL.js near), and some: past it they are left
 * as they are, their corners on the land */
export const ROADS = 720, LINES = 320;
/** a piece this small (m) is left as it is */
const LEAST = 0.2;
/** and one thinner than this, seen from above (a rail upright, corners in a line): there is nothing of it to lie anywhere */
const THIN = 0.001;

/** a polygon's corners, x and y, being cut: no more than a triangle's three and one for each of the five lines */
const A = new Float64Array(24), B = new Float64Array(24), R = new Float64Array(24), Q = new Float64Array(24);
/** the part of a polygon (n corners of P) where a x + b y <= c, into Q: how many corners
 * @param {Float64Array} P @param {number} n @param {Float64Array} Q @param {number} a @param {number} b @param {number} c */
// eslint-disable-next-line max-params -- called for each cell under each piece
function cut(P, n, Q, a, b, c) {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1, x = P[2 * i], y = P[2 * i + 1], u = P[2 * j], w = P[2 * j + 1], d = a * x + b * y - c, e = a * u + b * w - c;
    if (d <= 0) { Q[2 * m] = x; Q[2 * m + 1] = y; m++; }
    if ((d < 0 && e > 0) || (d > 0 && e < 0)) { const t = d / (d - e); Q[2 * m] = x + (u - x) * t; Q[2 * m + 1] = y + (w - y) * t; m++; }
  }
  return m;
}

/**
 * How far the land under a flat triangle strays from it (m), all of it looked at: the land is flat between its cells' edges
 * and diagonals, so it strays most at a corner of what they cut the triangle into. Stops at the first past `most`.
 * @param {import('./ground.js').Ground} G @param {number[] | Float64Array} p x, y, z of each corner in turn @param {number} most
 */
export function strays(G, p, most) {
  const { x0, y0, C, nx, ny } = G, [ax, ay, az, bx, by, bz, cx, cy, cz] = p, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (Math.abs(D) < 1e-9) return 0;
  const sx = ((bz - az) * (cy - ay) - (cz - az) * (by - ay)) / D, sy = ((cz - az) * (bx - ax) - (bz - az) * (cx - ax)) / D;
  let far = 0;
  const j0 = Math.floor((Math.min(ay, by, cy) - y0) / C), j1 = Math.floor((Math.max(ay, by, cy) - y0) / C);
  for (let j = j0; j <= j1; j++) {
    A[0] = ax; A[1] = ay; A[2] = bx; A[3] = by; A[4] = cx; A[5] = cy;
    let n = cut(A, 3, B, 0, -1, -(y0 + j * C));
    n = cut(B, n, R, 0, 1, y0 + (j + 1) * C);
    if (n < 3) continue;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { lo = Math.min(lo, R[2 * i]); hi = Math.max(hi, R[2 * i]); }
    for (let i = Math.floor((lo - x0) / C); i <= Math.floor((hi - x0) / C); i++) {
      let m = cut(R, n, B, -1, 0, -(x0 + i * C));
      m = cut(B, m, Q, 1, 0, x0 + (i + 1) * C);
      if (m < 3) continue;
      for (let k = 0; k < m; k++) {
        const x = Q[2 * k], y = Q[2 * k + 1], d = Math.abs(meshZ(G, x, y) - (az + sx * (x - ax) + sy * (y - ay)));
        if (d > far) { far = d; if (far > most) return far; }
      }
      if (i < 0 || j < 0 || i >= nx || j >= ny) continue; // (past the grid the land runs on level from its edge)
      // (where its diagonal crosses it)
      const c = x0 + y0 + (i + j + 1) * C;
      for (let k = 0; k < m; k++) {
        const l = k + 1 === m ? 0 : k + 1, d = Q[2 * k] + Q[2 * k + 1] - c, e = Q[2 * l] + Q[2 * l + 1] - c;
        if (!((d < 0 && e > 0) || (d > 0 && e < 0))) continue;
        const t = d / (d - e), x = Q[2 * k] + (Q[2 * l] - Q[2 * k]) * t, y = Q[2 * k + 1] + (Q[2 * l + 1] - Q[2 * k + 1]) * t;
        const f = Math.abs(meshZ(G, x, y) - (az + sx * (x - ax) + sy * (y - ay)));
        if (f > far) { far = f; if (far > most) return far; }
      }
    }
  }
  return far;
}

/** the course's points for liftBy, one about every 8 m @param {{ X: ArrayLike<number>, Y: ArrayLike<number> }} v */
export function wayOf(v) {
  const n = Math.ceil(v.X.length / 8), w = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) { w[i * 2] = v.X[i * 8]; w[i * 2 + 1] = v.Y[i * 8]; }
  return w;
}
/** whether a place is well clear of the course (25 m: its line's points are 8 m apart) @param {ArrayLike<number>} way (wayOf) @returns {(x: number, y: number) => boolean} */
export const clearBy = (way) => (x, y) => { for (let q = 0; q < way.length; q += 2) if ((way[q] - x) ** 2 + (way[q + 1] - y) ** 2 < 625) return false; return true; };
/** How far over the land a thing at a world point is laid (m), by how far it is from the course.
 * @param {ArrayLike<number>} way the course's points, x and y in turn (wayOf) @param {number} [least] beside it
 * @returns {(x: number, y: number) => number} */
export function liftBy(way, least = LIFT) {
  const C = 32, K = 16384, /** @type {Map<number, number>} */ had = new Map(), far = 2000;
  /** @param {number} i @param {number} j */
  const at = (i, j) => { // (at the corners of squares of 32 m, straight between them)
    const k = (i + K) * K * 2 + j + K, h = had.get(k);
    if (h !== undefined) return h;
    let d = far * far;
    for (let q = 0; q < way.length; q += 2) { const a = way[q] - i * C, b = way[q + 1] - j * C, e = a * a + b * b; if (e < d) d = e; }
    const z = Math.max(least, Math.sqrt(d) * PIXEL);
    had.set(k, z);
    return z;
  };
  return (x, y) => {
    const u = x / C, w = y / C, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

/**
 * A mesh's triangles laid on the land: each split across its longest side (at the land's height there) until it lies on it.
 * @param {ArrayLike<number>} V its corners (chaseGL.js), 13 numbers each: where, how high @param {ArrayLike<number>} I
 * @param {import('./ground.js').Ground} G @param {(x: number, y: number) => number} lift how far over it (liftBy)
 * @param {ArrayLike<number> | null} [on] each corner's height over that (its paint, a rail's top); NaN: not on the land (a
 * bridge), left where it is @param {number} [far] m from the course: only what is nearer is split
 * @param {number} [slack] how much further off that (m) a piece may be than its lift
 * @returns {Generator<void, { V: Float32Array, I: Uint32Array }>}
 */
// eslint-disable-next-line max-params, max-lines-per-function -- its splitting is one loop over arrays they all share
export function* drapeSteps(V, I, G, lift, on = null, far = Infinity, slack = -0.002) {
  const most = far * PIXEL, n = V.length / S, P = new Corners(n + 64);
  /** each corner's lift, and its height over that @type {number[]} */ const up = [], /** @type {number[]} */ over = [];
  /** @param {number} x @param {number} y @param {number} e */
  const high = (x, y, e) => { const l = lift(x, y); up.push(l); over.push(e); return meshZ(G, x, y) + l + e; };
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 3999) yield;
    const o = i * S, e = on ? on[i] : 0, z = high(V[o], V[o + 1], e);
    P.push(V[o], V[o + 1], Number.isNaN(e) ? V[o + 2] : z, V[o + 3], V[o + 4], V[o + 5], V[o + 6], V[o + 7], V[o + 8], V[o + 9], V[o + 10], V[o + 11], V[o + 12]);
  }
  // Where two pieces meet both must be split at the same places, or a hair of the land shows between them: so a side is
  // known by where its ends are (a road and its shoulder have corners of their own there), and a piece left whole is
  // split after all if the one beside it was.
  /** where a corner is, as a number: the same for all the corners there @type {number[]} */ const spot = [];
  /** @type {Map<number, number>} */ const spots = new Map();
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 3999) yield;
    const k = (Math.round(V[i * S] * 256) + 0x400000) * 0x800000 + Math.round(V[i * S + 1] * 256) + 0x400000;
    let s = spots.get(k);
    if (s === undefined) { s = spots.size; spots.set(k, s); }
    spot.push(s);
  }
  let ns = spots.size;
  /** a side split: where halfway is @type {Map<number, number>} */ const split = new Map();
  /** and the corner there, of the two it is between @type {Map<number, number>} */ const mid = new Map();
  const side = (/** @type {number} */ a, /** @type {number} */ b) => (a < b ? a * 0x4000000 + b : b * 0x4000000 + a);
  /** the pieces to look at, and those that lie as they should (five numbers each, below; the last -1: taken up again)
   * @type {number[]} */ const todo = [], /** @type {number[]} */ done = [];
  /** the last piece of done that has a side, and for each of its up to five sides the one before that had it, or -1
   * @type {Map<number, number>} */ const last = new Map();
  /** @type {number[]} */ const before = [];
  /** a piece's side, noted @param {number} a @param {number} b */
  const note = (a, b) => { const g = side(spot[a], spot[b]), i = before.length, h = last.get(g) ?? -1; before.push(h); last.set(g, i); };
  /** a piece done with @param {number} a @param {number} b @param {number} c @param {number} d @param {number} t */
  const lay = (a, b, c, d, t) => {
    done.push(a, b, c, d, t);
    if (left(a, b, c) && (d < 0 || left(b, d, c))) { before.push(-1, -1, -1, -1, -1); return; }
    note(a, b); note(b, c); note(c, a);
    if (d >= 0) { note(b, d); note(d, c); } else before.push(-1, -1);
  };
  /** whether the side between two spots is split (a corner twice over is no side) @param {number} s @param {number} t */
  const isSplit = (s, t) => s !== t && split.has(side(s, t));
  /** @param {number} a @param {number} b */
  const half = (a, b) => {
    const k = side(a, b), had = mid.get(k);
    if (had !== undefined) return had;
    const q = P.length / S, W = P.a, o = a * S, p = b * S, h = (/** @type {number} */ i) => (W[o + i] + W[p + i]) / 2, x = h(0), y = h(1), g = side(spot[a], spot[b]);
    let s = split.get(g);
    if (s === undefined) {
      s = ns++; split.set(g, s);
      // (those done that have it: to be split there too)
      for (let i = last.get(g) ?? -1; i >= 0; i = before[i]) {
        const k = i - (i % 5);
        if (done[k + 4] < 0) continue;
        for (let j = 0; j < 5; j++) todo.push(done[k + j]);
        done[k + 4] = -1;
      }
    }
    spot.push(s);
    P.push(x, y, high(x, y, (over[a] + over[b]) / 2), h(3), h(4), h(5), h(6), h(7), h(8), h(9), h(10), h(11), h(12));
    mid.set(k, q);
    return q;
  };
  /** whether a flat piece is left as it is @type {(a: number, b: number, c: number) => boolean} */
  const left = (a, b, c) => {
    if (Number.isNaN(over[a] + over[b] + over[c]) || (up[a] > most && up[b] > most && up[c] > most)) return true;
    const W = P.a, x = W[a * S], y = W[a * S + 1], u = W[b * S] - x, w = W[b * S + 1] - y, e = W[c * S] - x, f = W[c * S + 1] - y;
    return Math.abs(u * f - e * w) < THIN * Math.max(Math.hypot(u, w), Math.hypot(e, f), Math.hypot(u - e, w - f));
  };
  const p = new Float64Array(9);
  /** whether it lies too far off the land @type {(a: number, b: number, c: number) => boolean} */
  const off = (a, b, c) => {
    if (left(a, b, c)) return false;
    const W = P.a;
    for (let i = 0; i < 3; i++) { p[i] = W[a * S + i]; p[3 + i] = W[b * S + i]; p[6 + i] = W[c * S + i]; }
    p[2] -= up[a] + over[a]; p[5] -= up[b] + over[b]; p[8] -= up[c] + over[c];
    const m = Math.min(up[a], up[b], up[c]) + slack;
    return strays(G, p, m) > m;
  };
  const long = (/** @type {number} */ a, /** @type {number} */ b) => Math.hypot(P.a[a * S] - P.a[b * S], P.a[a * S + 1] - P.a[b * S + 1]);
  const met = (/** @type {number} */ a, /** @type {number} */ b) => isSplit(spot[a], spot[b]);
  // Two triangles with a side between them (a road's strip is made of such) are split as one, straight across, for as long
  // as it is long for its width: by itself each only came out as thin as it was long, and thinner.
  // (five numbers each: its corners a, b, c, and d where it is two, a b c and b d c, or -1; which of the mesh's own it is of)
  for (let k = I.length - 3; k >= 0; k -= 3) {
    const two = k >= 3 && I[k] === I[k - 2] && I[k + 2] === I[k - 1];
    if (two) { todo.push(I[k - 3], I[k - 2], I[k - 1], I[k + 1], k / 3 - 1); k -= 3; } else todo.push(I[k], I[k + 1], I[k + 2], -1, k / 3);
  }
  for (let w = 1; todo.length; w++) {
    if (!(w % 1500)) yield;
    const o = todo.length - 5, a = todo[o], b = todo[o + 1], c = todo[o + 2], d = todo[o + 3], t = todo[o + 4];
    todo.length = o;
    if (d >= 0) {
      const meets = !(left(a, b, c) && left(b, d, c)) && (met(a, b) || met(b, d) || met(d, c) || met(c, a) || met(b, c));
      if (!meets && !off(a, b, c) && !off(b, d, c)) { lay(a, b, c, d, t); continue; }
      const ab = Math.max(long(a, b), long(c, d)), ac = Math.max(long(a, c), long(b, d));
      if (ac > ab * 1.5 && !met(a, b) && !met(c, d)) { const m = half(a, c), n = half(b, d); todo.push(a, b, m, n, t, m, n, c, d, t); }
      else if (ab > ac * 1.5 && !met(a, c) && !met(b, d)) { const m = half(a, b), n = half(c, d); todo.push(a, m, c, n, t, m, b, n, d, t); }
      else todo.push(a, b, c, -1, t, b, d, c, -1, t);
      continue;
    }
    const ab = long(a, b), bc = long(b, c), ca = long(c, a), most3 = Math.max(ab, bc, ca);
    if (left(a, b, c) || !(met(a, b) || met(b, c) || met(c, a) || (most3 >= LEAST && off(a, b, c)))) lay(a, b, c, -1, t);
    else if (ab === most3) { const m = half(a, b); todo.push(a, m, c, -1, t, m, b, c, -1, t); }
    else if (bc === most3) { const m = half(b, c); todo.push(a, b, m, -1, t, a, m, c, -1, t); }
    else { const m = half(c, a); todo.push(a, b, m, -1, t, m, b, c, -1, t); }
  }
  // (in the order the mesh had them: what comes later lies over what came before)
  const m = I.length / 3, at = new Uint32Array(m + 1);
  for (let i = 0; i < done.length; i += 5) if (done[i + 4] >= 0) at[done[i + 4] + 1] += done[i + 3] < 0 ? 1 : 2;
  for (let i = 0; i < m; i++) at[i + 1] += at[i];
  yield;
  const T = new Uint32Array(at[m] * 3);
  for (let i = 0; i < done.length; i += 5) {
    const b = done[i + 1], c = done[i + 2], d = done[i + 3], t = done[i + 4];
    if (t < 0) continue;
    let o = 3 * at[t];
    at[t] += d < 0 ? 1 : 2;
    T[o++] = done[i]; T[o++] = b; T[o++] = c;
    if (d >= 0) { T[o++] = b; T[o++] = d; T[o] = c; }
  }
  return { V: P.done(), I: T };
}
