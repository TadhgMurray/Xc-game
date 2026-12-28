// What grows under the trees: bushes, saplings, thin young trees, and the dark of the woods behind them. The laser that measured
// the trees went through their leaves too: how much of it was stopped under 4 m, 8 m of ground at a time, is how thick it is
// there (js/data/brush, tools/lidar/brush.py). Only under crowns: scrub in the open is among the trees themselves (lidar.js).
// Each a picture of a plant (brushArt.js), two triangles, turned to the lens as the runners are; nothing to work out a frame.
import { AH, ART, AW, SH, SW, boundsOf, brushSteps, halfArt } from './brushArt.js';
import { inWater } from './chaseRoads.js';
import { woodCells } from './woodHide.js';

/** the ground by the course the brush is known for, m from its edge */ const REACH = 46;
/** how far out that is worked out to the 2 m */ const NIGH = 9;
/** nothing that hides a fan (they stand to 3.3 m out) or hangs in the rope */ const CLEAR = 3.7;
/** how many numbers a plant: x, y, how far from the course's edge, height, radius, kind, its own number */ export const PN = 7;
/** a bush, a sapling, a young tree gone up under the roof, the thicket behind, a fern */
export const [BUSH, SAPLING, POLE, DARK, FERN] = [0, 1, 2, 3, 4];
/** how far off each is drawn, m: till it is two or three pixels high */ const FAR = [420, 700, 900, 900, 220];
/** each one's pictures */ const KIND = [ART.bush, ART.sapling, ART.pole, ART.thicket, ART.fern];

/** @typedef {{ x0: number, y0: number, nx: number, ny: number, q: Uint8Array }} Brush q: 0 for no woods, 1 to 15 how thick */
/** a hash of integers to [0, 1) @param {number} a @param {number} b */
const hh = (a, b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;

/**
 * Where no laser's points are kept (most courses abroad): a guess, light brush wherever the measured crowns close over 8 m of ground and
 * nearly all of the 24 m about it, so none under a park's trees. That is what most of the measured woods have, of every kind; there a little
 * more under leaves than under needles or bare branches.
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, n: number }} way @param {Float32Array} T its trees (treesFlat)
 * @param {boolean} leafy @returns {Generator<void, Brush>}
 */
export function* guessBrush({ X, Y, n }, T, leafy) {
  const C = 8, OUT = 48;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let p = 0; p < n; p++) { x0 = Math.min(x0, X[p]); x1 = Math.max(x1, X[p]); y0 = Math.min(y0, Y[p]); y1 = Math.max(y1, Y[p]); }
  x0 = Math.floor((x0 - OUT) / C) * C; y0 = Math.floor((y0 - OUT) / C) * C;
  const nx = Math.ceil((x1 + OUT - x0) / C), ny = Math.ceil((y1 + OUT - y0) / C), mx = nx * 4, on = new Uint8Array(mx * ny * 4), q = new Uint8Array(nx * ny);
  for (let o = 0; o < T.length; o += 4) {
    if (!(o % 6000)) yield;
    const x = (T[o] - x0) / 2, y = (T[o + 1] - y0) / 2, r = T[o + 3] / 2;
    if (T[o + 2] < 5) continue;
    for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(ny * 4, y + r); j++) {
      for (let i = Math.max(0, Math.floor(x - r)); i < Math.min(mx, x + r); i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 < r * r) on[j * mx + i] = 1;
    }
  }
  yield;
  // (how much of each 8 m is under them, of 16)
  const s = new Uint8Array(nx * ny);
  for (let j = 0; j < ny * 4; j++) for (let i = 0; i < mx; i++) s[(j >> 2) * nx + (i >> 2)] += on[j * mx + i];
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const k = j * nx + i;
    if (s[k] < 9) continue;
    let a = 0;
    for (let v = -nx; v <= nx; v += nx) a += s[k + v - 1] + s[k + v] + s[k + v + 1];
    if (a > 9 * 16 * 0.6) q[k] = leafy && hh(i >> 1, j >> 1) < 0.5 ? 2 : 1;
  }
  return { x0, y0, nx, ny, q };
}

/**
 * Where it all stands. @param {Brush} B @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hwL: ArrayLike<number>, n: number }} way
 * @param {Float32Array} T its trees (treesFlat)
 * @param {boolean} bare no leaves on them
 * @param {number[][]} [water] the water by it, seen from the course as it is
 * @returns {Generator<void, Float32Array>} PN numbers a plant 
 */
export function* plantUnder(B, way, T, bare, water = []) {
  const { X, Y, hwL, n } = way, C = 2, nx = B.nx * 4, ny = B.ny * 4, { x0, y0 } = B;
  // how far each 2 m of ground is from the course's edge, by the course (NIGH), and each 4 m of it farther out
  const E = new Float32Array(nx * ny).fill(1e9), by = new Int32Array(nx * ny).fill(-1), roof = new Uint8Array(nx * ny), C4 = 4, mx = B.nx * 2, my = B.ny * 2, E4 = new Float32Array(mx * my).fill(1e9);
  /** @param {Float32Array} D @param {number} w @param {number} h @param {number} c @param {number} p @param {number} out */
  const stamp = (D, w, h, c, p, out) => {
    const x = (X[p] - x0) / c, y = (Y[p] - y0) / c, half = hwL[p], R = (out + half) / c, i0 = Math.max(0, Math.floor(x - R)), i1 = Math.min(w - 1, Math.floor(x + R)), j1 = Math.min(h - 1, Math.floor(y + R));
    for (let j = Math.max(0, Math.floor(y - R)); j <= j1; j++) {
      const dy = (j + 0.5 - y) * c;
      for (let i = i0, k = j * w + i0; i <= i1; i++, k++) { const dx = (i + 0.5 - x) * c, d = Math.sqrt(dx * dx + dy * dy) - half; if (d < D[k]) { D[k] = d; if (D === E) by[k] = p; } }
    }
  };
  for (let p = 0; p < n; p += 3) {
    if (!(p % 300)) yield;
    if (!hasNear(B, Math.floor((X[p] - x0) / 8), Math.floor((Y[p] - y0) / 8))) continue;
    stamp(E, nx, ny, C, p, NIGH);
    if (!(p % 9)) stamp(E4, mx, my, C4, p, REACH);
  }
  for (let o = 0; o < T.length; o += 4) {
    if (!(o % 6000)) yield;
    const x = T[o], y = T[o + 1], r = T[o + 3], i0 = Math.max(0, Math.floor((x - r - x0) / C)), i1 = Math.min(nx - 1, Math.floor((x + r - x0) / C));
    const j0 = Math.max(0, Math.floor((y - r - y0) / C)), j1 = Math.min(ny - 1, Math.floor((y + r - y0) / C));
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
  // and between the course and water beside it, to 26 m out, a creek is seen from the path
  if (water.length) for (let p = 1; p < n - 1; p += 2) {
    if (!(p % 201)) yield;
    if (!inWater(water, X[p], Y[p], 28)) continue;
    const dx = X[p + 1] - X[p - 1], dy = Y[p + 1] - Y[p - 1], L = Math.hypot(dx, dy) || 1;
    for (const s of [-1, 1]) {
      const ux = (-dy / L) * s, uy = (dx / L) * s, wide = hwL[p];
      let d = 26;
      while (d > 1 && !inWater(water, X[p] + ux * (wide + d), Y[p] + uy * (wide + d))) d -= 1.5;
      for (; d > 1; d--) {
        const i = Math.floor((X[p] + ux * (wide + d) - x0) / C), j = Math.floor((Y[p] + uy * (wide + d) - y0) / C);
        if (i >= 0 && j >= 0 && i < nx && j < ny) low[j * nx + i] = 1;
      }
    }
  }
  yield;
  /** @type {number[]} */ const out = [];
  const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ h, /** @type {number} */ r, /** @type {number} */ kind, /** @type {number} */ id, /** @type {number} */ e) => {
    // (as wide as there is room for beside those who run by: the course's edge by every meter of it, not by every third from 2 m of ground's middle)
    const wide = kind === BUSH || kind === FERN ? r * 1.25 : h * (kind === DARK ? 0.67 : 0.27);
    if (e < 9 && e - wide < 3.4) {
      const c = Math.floor((y - y0) / C) * nx + Math.floor((x - x0) / C); let d = 1e9;
      for (const k of [c, c - 1, c + 1, c - nx, c + nx]) if (by[k] >= 0) for (let p = Math.max(0, by[k] - 4); p <= Math.min(n - 1, by[k] + 4); p++) d = Math.min(d, Math.hypot(X[p] - x, Y[p] - y) - hwL[p]);
      const k = (d - 0.55) / wide; if (k < 1) { if (k < 0.2) return; h *= k; r *= k; }
    }
    out.push(x, y, e, h, r, kind, id);
  };
  for (let j = 0; j < ny; j++) {
    if (!(j % 40)) yield;
    for (let i = 0; i < nx; i++) {
      const c = j * nx + i, q = B.q[(j >> 2) * B.nx + (i >> 2)];
      if (!q) { i |= 3; continue; } // (none on all 8 m of it)
      const e = Math.min(E[c], Math.max(NIGH, E4[(j >> 1) * mx + (i >> 1)]));
      if (!roof[c] || e < CLEAR || e > REACH) continue;
      // (thick: how much of a man's height of the woods is leaves; two tries at a plant for each 2 m, or it stood in rows)
      const thick = Math.min(1, (bare ? 0.14 + q * 0.1 : 0.22 + q * 0.14));
      for (let g = 0; g < 2; g++) {
        const id = c * 2 + g, R = (/** @type {number} */ s) => hh(id * 31 + s, 5519), x = x0 + (i + R(1)) * C, y = y0 + (j + R(2)) * C, u = R(3);
        if (e < 20) {
          if (!g && R(6) < 0.12 + thick * 0.35) put(x0 + (i + R(7)) * C, y0 + (j + R(8)) * C, 0.4 + R(9) * 0.3, 0.6 + R(10) * 0.35, FERN, id + 5e6, e);
          const bush = thick * 0.52, sap = bush + 0.015 + thick * 0.2;
          if (low[c]) continue;
          if (u < bush) { const r = 0.6 + R(4) * 0.8; if (e > CLEAR + r - 0.4) put(x, y, r * 2.2, r, BUSH, id, e); }
          else if (u < sap) put(x, y, 2.4 + R(5) * 3.6, 1, SAPLING, id, e);
          else if (u > 0.97 && e > 6) put(x, y, 8 + R(5) * 6, 1.6, POLE, id, e);
        } else if (low[c]) continue;
        else if (u < 0.04 + thick * 0.13) put(x, y, 2.6 + R(5) * 2.8, 1.6 + R(4) * 1.1, DARK, id, e);
        else if (u > 0.982) put(x, y, 8 + R(5) * 7, 1.8, POLE, id, e);
      }
    }
  }
  return Float32Array.from(out);
}
/**
 * The shade under the woods' crowns, a byte each 1.5 m of ground: the crowns' own shadows, a gap of light here and there, soft at
 * their edges. @param {Brush} B @param {Float32Array} T
 * @param {number} az where the sun is @param {boolean} bare
 */
export function shadeMap(B, T, az, bare) {
  const C = 1.6, nx = B.nx * 5, ny = B.ny * 5, a = new Uint8Array(nx * ny), dx = -Math.cos(az), dy = -Math.sin(az);
  for (let o = 0; o < T.length; o += 4) {
    const h = T[o + 2], R = (T[o + 3] * 1.05) / C, x = (T[o] + dx * h * 0.16 - B.x0) / C, y = (T[o + 1] + dy * h * 0.16 - B.y0) / C;
    for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(ny - 1, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(nx - 1, x + R); i++) {
      if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 < R * R) a[j * nx + i] = Math.min(255, a[j * nx + i] + 150);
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

/** a piece of its mesh is this wide, m */ const SQ = 24;
/** what its corners' last byte is (crowns.js has the crowns') */ const PLANT = 200;
/** how many 4-byte numbers a corner of it is */ export const BV = 8; // (the last: whose leaves it is, treeNo and one, so it can be left out: fadeTrees.js; 0 for a plant)
/**
 * Its mesh: each plant one of brushArt.js's pictures, standing on the ground and turned to the lens (VS_B): corners of BV numbers (its foot;
 * its color and how far off it is drawn, bytes: gone into the ground by there; where in the texture, how far to the side and up and how tall
 * it is, two bytes each, those in cm), two triangles. The ground's heights are put in after (setDown). @param {Float32Array} P plantUnder's @param {number[][]} leaves the colors its leaves are, 0 to 1
 * @param {number[]} to how far off each kind is drawn @param {ReturnType<typeof boundsOf>} full what of its cell each picture fills
 */
export function underGeometry(P, leaves, to, full, bare = false) {
  const cell = (/** @type {number} */ o) => { const [col, row, n] = KIND[P[o + 5]]; return row * (AW / SW) + col + Math.floor(hh(P[o + 6], 93) * n); };
  const boxes = (/** @type {number} */ o) => /** @type {import('./brushArt.js').Box[]} */ (full.get(cell(o)));
  let N = 0;
  for (let o = 0; o < P.length; o += PN) N += boxes(o).length;
  const V = new Float32Array(N * 4 * BV), U8 = new Uint8Array(V.buffer), U16 = new Uint16Array(V.buffer), I16 = new Int16Array(V.buffer), I = new Uint32Array(N * 6);
  // (in squares of SQ meters, each a piece of the mesh drawn or not: first index, how many, its box)
  /** @type {Map<number, number[]>} */ const sq = new Map();
  for (let o = 0; o < P.length; o += PN) { const q = P[o + 5] + 5 * (Math.floor(P[o] / SQ) * 65536 + Math.floor(P[o + 1] / SQ)), c = sq.get(q); if (c) c.push(o); else sq.set(q, [o]); }
  const parts = new Float32Array(sq.size * 8), near = new Float32Array(sq.size);
  let np = 0, v = 0, t = 0;
  for (const c of sq.values()) {
    c.sort((a, b) => P[a + 2] - P[b + 2]); // (those by the course first: from there they stand before the others, which are then drawn less of)
    const i0 = t;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const o of c) {
      const x = P[o], y = P[o + 1], kind = P[o + 5], id = P[o + 6], tall = KIND[kind][3], at = cell(o), col = at % (AW / SW), row = Math.floor(at / (AW / SW)), H = tall * SH;
      const h = kind === BUSH || kind === FERN ? P[o + 4] * 2.5 : P[o + 3] * 1.06, w = (h / tall / 2) * (hh(id, 94) < 0.5 ? -1 : 1) * (kind === DARK ? 1.25 : 1), W = Math.abs(w);
      const k = (kind === DARK ? 0.85 : 1.02) * (0.86 + 0.28 * hh(id, 91)), a = leaves[bare && (kind === POLE || kind === SAPLING) ? leaves.length - 1 : Math.floor(hh(id, 92) * leaves.length)]; // (in winter what still has leaves up there is an evergreen: brown, it was a dead fir)
      for (const [left, right, top, foot] of boxes(o)) {
        for (let q = 0; q < 4; q++) {
          const px = q & 1 ? right : left, py = q >> 1 ? top : foot, e = (v + q) * BV;
          V[e] = x; V[e + 1] = y;
          for (let i = 0; i < 3; i++) U8[e * 4 + 12 + i] = Math.min(255, a[i] * k * 255);
          U8[e * 4 + 15] = PLANT;
          U16[e * 2 + 8] = Math.round(((col * SW + px) / AW) * 65535); U16[e * 2 + 9] = Math.round(((row * SH + py) / AH) * 65535);
          I16[e * 2 + 10] = Math.round(((px / SW) * 2 - 1) * w * 100); I16[e * 2 + 11] = Math.round(h * (1 - py / H) * 100); I16[e * 2 + 12] = 0; I16[e * 2 + 13] = Math.round(h * 100);
        }
        I.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], t); v += 4; t += 6;
      }
      x0 = Math.min(x0, x - W); x1 = Math.max(x1, x + W); y0 = Math.min(y0, y - W); y1 = Math.max(y1, y + W);
    }
    near[np / 8] = Math.max(...c.map((o) => to[P[o + 5]]));
    parts.set([i0, t - i0, x0, y0, 0, x1, y1, 0], np); np += 8;
  }
  return { V, I, P: parts, near };
}

/** a course's trees as numbers, four each: x, y, height, how far its crown goes; its scrub left out
 * @param {Iterable<{ x: number, y: number, h: number, L?: { r: number[], shrub?: boolean } }[]>} trees in cells */
export function treesFlat(trees) {
  /** @type {number[]} */ const T = [];
  for (const c of trees) for (const t of c) if (t.L && !t.L.shrub) T.push(t.x, t.y, t.h, Math.max(...t.L.r));
  return Float32Array.from(T);
}

/**
 * The plants of underGeometry's mesh put on the ground, a few a step; one that may not stand where it is, left out.
 * @param {{ V: Float32Array, P: Float32Array }} g @param {(x: number, y: number) => number} land @param {(x: number, y: number) => boolean} no
 * @returns {Generator<void, void>}
 */
export function* setDown({ V, P }, land, no) {
  const I16 = new Int16Array(V.buffer), Q = BV * 4;
  for (let i = 0, k = 0; i < P.length; i += 8) {
    let z0 = Infinity, z1 = -Infinity;
    for (let t = P[i]; t < P[i] + P[i + 1]; t += 6) {
      const o = (t / 6) * Q, x = V[o], y = V[o + 1], gone = no(x, y), z = land(x, y) - 0.06;
      if (!(++k % 1500)) yield;
      for (let q = o; q < o + Q; q += BV) { V[q + 2] = z; if (gone) I16[q * 2 + 10] = I16[q * 2 + 11] = 0; }
      z0 = Math.min(z0, z); z1 = Math.max(z1, z + I16[o * 2 + 13] / 100);
    }
    P[i + 4] = z0; P[i + 7] = z1;
  }
}

/** the pictures, the trees' leaves in them too, at each size, and what of its cell each fills (brushAhead.js) @returns {Generator<void, { art: Uint8Array[], full: ReturnType<typeof boundsOf> }>} */
export function* artSteps() {
  const art = [yield* brushSteps()];
  for (let k = 0, w = AW, h = AH; k < 5; k++, w >>= 1, h >>= 1) { yield; art.push(halfArt(art[k], w, h, k)); }
  return { art, full: boundsOf(art[0]) };
}
/**
 * All of it that is numbers alone, for a worker (buildJobs.js): the plants' mesh, the shade under the
 * trees, and what of the woods hides what is behind them.
 * @param {Brush | null} B @param {{ X: Float32Array, Y: Float32Array, hwL: Float32Array, n: number }} way @param {Float32Array} T treesFlat
 * @param {{ az: number, bare: boolean, leafy: boolean, leaves: number[][], water: number[][], full: ReturnType<typeof boundsOf> }} o az: where the sun is; full: artSteps'
 */
export function* underJob(B, way, T, o) {
  B ??= yield* guessBrush(way, T, o.leafy);
  const hide = yield* woodCells(T, B, way);
  const all = yield* plantUnder(B, way, T, o.bare, o.water);
  let n = 0;
  for (let k = 0; k < all.length; k += PN) { // (none in a creek, and it is seen from the path)
    if (!(k % 7000)) yield;
    if (o.water.length && inWater(o.water, all[k], all[k + 1], all[k + 5] === FERN ? 0.5 : 6)) continue;
    if (n < k) all.copyWithin(n, k, k + PN);
    n += PN;
  }
  yield;
  const g = underGeometry(all.subarray(0, n), o.leaves, FAR, o.full, o.bare);
  yield;
  const shade = shadeMap(B, T, o.az, o.bare);
  return { hide, g, shade };
}
