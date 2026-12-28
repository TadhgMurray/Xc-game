// Open water (js/data/osm water): how high each lies, its bed let down in the ground as drawn, and its sheet. Level water
// over the ground as measured skimmed the bumps of its banks, grass showing through it in dashes and its far shore in
// steps; with the bed sloping away from the mapped shore, the ground and the water meet in one clean line.
import { clamp } from '../util.js';
import { meshZ } from './ground.js';
import { boxOf, inWater } from './chaseRoads.js';

/** @typedef {import('./ground.js').Ground} Ground */
const S = 13; // numbers a corner (chaseGL.js)
/** how far under its banks a lake lies (m) */ const UNDER = 0.3;
/** how steep the bed goes down from the shore, at least and at most, and how deep at most */ const SLOPE = 0.12, STEEP = 0.5, DEEP = 0.7;
/** how far under the course beside it a lake lies, and how much lower than it would at most for that (m): else it follows the land */ const BELOW = 0.15, LOWER = 0.4;
/** how far a level lake's rim laps over its sheet (m) */ const LAP = 0.2;
/** the bank: from this far in from the shore to this far out (m) */ const BANK = [-0.15, 0.45];
/** how far in from the shore the water knows of it (chaseGL.js FS_W: the far bank mirrored) */ export const REACH = 40;

/** a water's shores, the outermost first: x0, y0, x1, y1, ... @param {number[]} w */
function ringsOf(w) {
  const R = [];
  for (let r = 0, i = 1; r < w[0]; r++) { R.push(w.slice(i + 1, i + 1 + 2 * w[i])); i += 1 + 2 * w[i]; }
  return R;
}
/** its edges, but those due east and west, each from its lower end up @param {number[][]} R */
function edgesOf(R) {
  /** @type {number[][]} */ const E = [];
  for (const q of R) for (let k = 0, n = q.length / 2; k < n; k++) {
    const j = (k + 1) % n, a = [q[2 * k], q[2 * k + 1]], b = [q[2 * j], q[2 * j + 1]];
    if (a[1] !== b[1]) E.push(a[1] < b[1] ? [...a, ...b] : [...b, ...a]);
  }
  return E;
}
/** where a shore crosses the height y, west to east: in, out, in, ... @param {number[][]} E @param {number} y */
const across = (E, y) => E.filter((e) => e[1] <= y && e[3] > y).map((e) => e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1])).sort((a, b) => a - b);
/** how far (x, y) is from the edge of a shore from its point at j to that at k @param {number} x @param {number} y @param {number[]} q @param {number} j @param {number} k */
function off(x, y, q, j, k) {
  const ax = q[j], ay = q[j + 1], bx = q[k], by = q[k + 1];
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}

/** from x0 to x1, stopping at each even g meters between, and at those of these that are @param {number} x0 @param {number} x1 @param {number} g
 * @param {number[]} at @returns {number[]} */
function stops(x0, x1, g, at) {
  const X = at.filter((x) => x > x0 + 0.01 && x < x1 - 0.01);
  for (let x = Math.floor(x0 / g + 1) * g; x < x1 - 0.01; x += g) if (x > x0 + 0.01) X.push(x);
  X.sort((a, b) => a - b);
  return x1 > x0 ? [x0, ...X, x1] : [x0];
}
/** a ring's edges, each from its lower end up @param {number[]} q x, y, ... @returns {number[][]} */
function ringEdges(q) {
  const n = q.length;
  /** @type {number[][]} */ const E = [];
  for (let k = 0; k < n; k += 2) { const j = (k + 2) % n; if (q[k + 1] !== q[j + 1]) E.push(q[k + 1] < q[j + 1] ? [q[k], q[k + 1], q[j], q[j + 1]] : [q[j], q[j + 1], q[k], q[k + 1]]); }
  return E;
}
/** whether a point is inside a ring @param {number[]} q x, y, ... @param {number} x @param {number} y */
const within = (q, x, y) => ringEdges(q).filter((e) => e[1] <= y && e[3] > y && e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1]) < x).length % 2 === 1;
/** a shore with a corner wherever it goes in or out under a footbridge @param {number[]} q x, y, ... @param {number[][]} decks @returns {number[]} */
function metBy(q, decks) {
  if (!decks.length) return q;
  const E = decks.flatMap(ringEdges), n = q.length;
  /** @type {number[]} */ const out = [];
  for (let k = 0; k < n; k += 2) {
    const j = (k + 2) % n, x = q[k], y = q[k + 1], dx = q[j] - x, dy = q[j + 1] - y;
    /** @type {number[]} */ const at = [];
    for (const [a, b, c, d] of E) {
      const den = dx * (d - b) - dy * (c - a);
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a - x) * (d - b) - (b - y) * (c - a)) / den, u = ((a - x) * dy - (b - y) * dx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= 0 && u <= 1) at.push(t);
    }
    out.push(x, y);
    for (const t of at.sort((p, r) => p - r)) out.push(x + dx * t, y + dy * t);
  }
  return out;
}

/**
 * How high each water lies, where it is still (null: a river, which runs down with the land): its middle's height, a little under its banks.
 * @param {number[][]} waters @param {(x: number, y: number) => number} hz the ground before its bed is let down @returns {(number | null)[]}
 */
export const lakeLevels = (waters, hz) => waters.map((w) => {
  const E = edgesOf(ringsOf(w));
  /** @type {number[]} */ const inner = [];
  let y0 = Infinity, y1 = -Infinity;
  for (const e of E) { y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[3]); }
  const st = Math.max(3, (y1 - y0) / 40);
  for (let y = y0 + st / 2; y < y1; y += st) { const X = across(E, y); for (let k = 0; k + 1 < X.length; k += 2) for (const f of [0.25, 0.5, 0.75]) inner.push(hz(X[k] + (X[k + 1] - X[k]) * f, y)); }
  inner.sort((a, b) => a - b);
  const at = (/** @type {number} */ f) => inner[Math.floor(inner.length * f)];
  return inner.length && at(0.85) - at(0.15) < 0.5 ? at(0.5) - UNDER : null;
});

/**
 * A river's height: down with the land along it, and level from one bank to the other. As it was, each point of it lay on the ground there, and where the banks slope in
 * the water hung between them like a hammock. at: x, y and the height at places along its middle; R: how far around such places count (m); keep: the ground's squares by
 * the course, whose land stays as it is and the water on it; x0, y0, C, N: that ground's @typedef {{ at: Float32Array, R: number, keep: Set<number>, x0: number, y0: number, C: number, N: number, by?: Map<number, number[]> }} Flow
 */
/** @param {number[]} w @param {Ground} G @param {(x: number, y: number) => number} hz @returns {Flow | null} */
function flowOf(w, G, hz) {
  const R = ringsOf(w), T = 5, Q = R[0];
  /** @type {number[]} */ const at = [], wide = [];
  /** @type {number[][]} */ const E = [];
  for (const q of R) for (let k = 0, n = q.length; k < n; k += 2) { const j = (k + 2) % n; E.push([q[k], q[k + 1], q[j], q[j + 1]]); }
  let a2 = 0, len = 0;
  for (let k = 0, n = Q.length; k < n; k += 2) { const j = (k + 2) % n; a2 += Q[k] * Q[j + 1] - Q[j] * Q[k + 1]; len += Math.hypot(Q[j] - Q[k], Q[j + 1] - Q[k + 1]); }
  const step = Math.max(T, len / 1500), sg = a2 > 0 ? 1 : -1;
  // from every few meters of its shore straight across to the other one: its middle there, and how low the land lies between them
  for (let k = 0, n = Q.length, to = step / 2, so = 0; k < n; k += 2) {
    const j = (k + 2) % n, x = Q[k], y = Q[k + 1], l = Math.hypot(Q[j] - x, Q[j + 1] - y);
    if (!l) continue;
    const ux = (Q[j] - x) / l, uy = (Q[j + 1] - y) / l, nx = -uy * sg, ny = ux * sg;
    for (; to <= so + l; to += step) {
      const px = x + ux * (to - so), py = y + uy * (to - so);
      let d = Infinity;
      for (const [ax, ay, bx, by] of E) {
        const ex = bx - ax, ey = by - ay, den = nx * ey - ny * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - px) * ey - (ay - py) * ex) / den, v = ((ax - px) * ny - (ay - py) * nx) / den;
        if (t > 0.05 && t < d && v >= 0 && v <= 1) d = t;
      }
      if (d > 400) continue;
      let z = Infinity;
      for (const f of [0.3, 0.5, 0.7]) z = Math.min(z, hz(px + nx * d * f, py + ny * d * f));
      at.push(px + nx * d * 0.5, py + ny * d * 0.5, z + 0.12); wide.push(d);
    }
    so += l;
  }
  if (!wide.length) return null;
  wide.sort((a, b) => a - b);
  return { at: Float32Array.from(at), R: clamp(wide[wide.length >> 1] * 1.5 + 8, 14, 120), keep: new Set(), x0: G.x0, y0: G.y0, C: G.C, N: G.nx + 1 };
}
/** a river's height at (x, y), or null where no place along its middle is near @param {Flow} F @param {number} x @param {number} y @returns {number | null} */
function flowZ(F, x, y) {
  const { at, R } = F, key = (/** @type {number} */ i, /** @type {number} */ j) => (i + 4096) * 8192 + j + 4096;
  if (!F.by) { F.by = new Map(); for (let k = 0; k < at.length; k += 3) { const o = key(Math.floor(at[k] / R), Math.floor(at[k + 1] / R)), L = F.by.get(o); if (L) L.push(k); else F.by.set(o, [k]); } }
  const i = Math.floor(x / R), j = Math.floor(y / R);
  let z = 0, s = 0;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const k of F.by.get(key(a, b)) ?? []) {
    const u = 1 - ((at[k] - x) ** 2 + (at[k + 1] - y) ** 2) / (R * R);
    if (u > 0) { z += at[k + 2] * u * u; s += u * u; }
  }
  return s > 1e-6 ? z / s : null;
}
/** a river's height as it is drawn at (x, y): by the course, where the land stays as it is, no lower than that @param {Flow} F @param {(x: number, y: number) => number} hz @param {number} x @param {number} y */
function flowAt(F, hz, x, y) {
  const z = flowZ(F, x, y);
  if (z === null) return hz(x, y) + 0.15;
  const o = Math.floor((y - F.y0) / F.C) * F.N + Math.floor((x - F.x0) / F.C);
  return F.keep.has(o) ? Math.max(z, hz(x, y) + 0.05) : z;
}

/**
 * The ground with its still waters' beds let down: a corner in the water under it by how far in it is, and one by it at least as much
 * over it, so that the two meet along the shore. Never so by the course: its land stays as it is, and the lake lies under it, or follows
 * the land like a river (Flow) where it would lie too deep for that. A river's as well, each corner by the river's height there. A new one: the
 * measured one is kept as it is. @param {Ground} G @param {number[][]} waters
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hw: ArrayLike<number> }} [way] the course's middle, and half its width there
 * @returns {{ G: Ground, levels: (number | Flow | null)[] }}
 */
export function lakeBeds(G, waters, way) {
  /** @type {(number | Flow | null)[]} */ const levels = lakeLevels(waters, (x, y) => meshZ(G, x, y));
  if (!waters.length) return { G, levels };
  const Z = G.Z.slice(), N = G.nx + 1, C = G.C, D = new Float32Array(Z.length), far = DEEP / SLOPE;
  // (one the course runs over, on a bridge, lies on the land under it, which stays as it is)
  waters.forEach((w, id) => {
    if (levels[id] === null || !way) return;
    const [x0, x1, y0, y1] = boxOf(w);
    for (let k = 0; k < way.X.length; k++) if (way.X[k] > x0 && way.X[k] < x1 && way.Y[k] > y0 && way.Y[k] < y1 && inWater([w], way.X[k], way.Y[k])) { levels[id] = null; return; }
  });
  // (the corners of the squares the course goes over)
  const run = new Uint8Array(Z.length);
  for (let k = 0; way && k < way.X.length; k++) {
    const r = way.hw[k] / C + 1, u = (way.X[k] - G.x0) / C, v = (way.Y[k] - G.y0) / C;
    for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(G.ny, v + r); j++) for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(G.nx, u + r); i++) run[j * N + i] = 1;
  }
  waters.forEach((w, id) => {
    const still = levels[id], flow = still === null ? flowOf(w, G, (x, y) => meshZ(G, x, y)) : null;
    if (still === null && !flow) return;
    const R = ringsOf(w), E = edgesOf(R), i0 = (/** @type {number} */ x) => Math.max(0, Math.ceil((x - G.x0) / C)), i1 = (/** @type {number} */ x) => Math.min(G.nx, Math.floor((x - G.x0) / C));
    const j0 = (/** @type {number} */ y) => Math.max(0, Math.ceil((y - G.y0) / C)), j1 = (/** @type {number} */ y) => Math.min(G.ny, Math.floor((y - G.y0) / C));
    // each corner's way to the shore, where it is near
    /** @type {Set<number>} */ const by = new Set();
    for (const q of R) for (let k = 0, n = q.length / 2; k < n; k++) {
      const m = (k + 1) % n, X = [q[2 * k], q[2 * m]], Y = [q[2 * k + 1], q[2 * m + 1]], iz = i1(Math.max(...X) + far), jz = j1(Math.max(...Y) + far);
      const near = (/** @type {number} */ i, /** @type {number} */ j) => {
        const d = off(G.x0 + i * C, G.y0 + j * C, q, 2 * k, 2 * m), o = j * N + i;
        if (d < (by.has(o) ? D[o] : far)) { by.add(o); D[o] = d; }
      };
      for (let j = j0(Math.min(...Y) - far); j <= jz; j++) for (let i = i0(Math.min(...X) - far); i <= iz; i++) near(i, j);
    }
    /** @type {Set<number>} */ const wet = new Set();
    let y0 = Infinity, y1 = -Infinity;
    for (const e of E) { y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[3]); }
    /** @type {number[]} */ const inside = [];
    for (let j = j0(y0); j <= j1(y1); j++) {
      const X = across(E, G.y0 + j * C);
      for (let k = 0; k + 1 < X.length; k += 2) for (let i = i0(X[k]); i <= i1(X[k + 1]); i++) {
        const o = j * N + i;
        inside.push(o); if (by.delete(o)) wet.add(o);
      }
    }
    /** a river's bed, under its own height there; not by the course @param {Flow} F */
    const bedOf = (F) => {
      const h = (/** @type {number} */ o) => flowZ(F, G.x0 + (o % N) * C, G.y0 + Math.floor(o / N) * C), held = (/** @type {number} */ o) => { for (const q of [o, o - 1, o - N, o - N - 1]) F.keep.add(q); };
      for (const o of inside) { const l = h(o); if (run[o] || l === null) held(o); else Z[o] = Math.min(Z[o], l - (wet.has(o) ? Math.min(DEEP, 0.06 + D[o] * STEEP) : DEEP)); }
      for (const o of by) { if (D[o] >= C * 1.5) continue; const l = h(o); if (run[o]) held(o); else if (l !== null) Z[o] = Math.max(Z[o], l + D[o] * SLOPE * 0.7); }
    };
    if (flow) { bedOf(flow); levels[id] = flow; return; }
    let L = /** @type {number} */ (still), low = Infinity;
    for (const o of by) if (run[o]) low = Math.min(low, Z[o]);
    if (low - BELOW < L - LOWER) { // (a level sheet would lie in a pit there)
      const f = levels[id] = flowOf(w, G, (x, y) => meshZ(G, x, y));
      if (f) bedOf(f);
      return;
    }
    L = levels[id] = Math.min(L, low - BELOW);
    for (const o of inside) Z[o] = L - (wet.has(o) ? D[o] * SLOPE : DEEP) - 0.02;
    for (const o of by) if (D[o] < C * 1.5 && !run[o]) Z[o] = Math.max(Z[o], L + D[o] * SLOPE * 0.7);
    // (a corner in the water as steeply under it as the banks next to it are over it: else grass came up through it short of its shore)
    for (const o of wet) {
      if (D[o] > C * 1.5) continue;
      let up = SLOPE;
      for (const q of [o - 1, o + 1, o - N, o + N, o - N - 1, o + N + 1, o - N + 1, o + N - 1]) if (by.has(q)) up = Math.max(up, (Z[q] - L) / Math.max(D[q], 0.3));
      Z[o] = Math.min(Z[o], L - D[o] * Math.min(up, STEEP) - 0.02);
    }
  });
  return { G: { ...G, Z }, levels };
}

/** the stretches of water across a row from y = a to b: pairs of a shore's x at its middle, at a and at b, but for the planks over it
 * @param {number[][]} E its shores' edges @param {number[][][]} over the planks' @param {number} a @param {number} b @returns {number[][]} */
function rowOf(E, over, a, b) {
  const m = (a + b) / 2, meet = (/** @type {number[][]} */ F) => F.filter((e) => e[1] <= m && e[3] > m).map((e) => {
    const at = (/** @type {number} */ y) => e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1]);
    return [at(m), at(a), at(b)];
  }).sort((p, q) => p[0] - q[0]);
  let on = meet(E);
  for (const D of over) { // (what is left either side of the planks)
    const d = meet(D);
    for (let j = 0; j + 1 < d.length; j += 2) {
      /** @type {number[][]} */ const left = [];
      for (let k = 0; k + 1 < on.length; k += 2) {
        const [P, Q] = [on[k], on[k + 1]];
        if (d[j][0] >= Q[0] || d[j + 1][0] <= P[0]) { left.push(P, Q); continue; }
        if (d[j][0] > P[0]) left.push(P, d[j]);
        if (d[j + 1][0] < Q[0]) left.push(d[j + 1], Q);
      }
      on = left;
    }
  }
  if (on.length % 2) on.pop();
  return on;
}

/**
 * Open water: a pond or a river as a flat sheet, and the strip of wet earth along what runs down with the land, a thin line
 * (chaseGL.js uThin: never under a pixel wide, and paler as it would be). A level lake has none: its shore's last meter is at times behind the
 * lip of its bank, which broke the line into dashes. A corner's color in the sheet is how far in from the shore it is (0 to 1, REACH), for the water's shader.
 * @param {number[][]} waters [rings, points of the shore, x0, y0, ..., points of an island, ...]
 * @param {(x: number, y: number) => number} hz the ground as drawn @param {(number | Flow | null)[]} levels lakeLevels, or lakeBeds'
 * @param {number[][]} [decks] the planks of the footbridges the course runs over, x, y, ... around each: no water on top of them
 * @returns {{ V: Float32Array, I: Uint32Array, bank: { V: Float32Array, I: Uint32Array } }}
 */
export function waterGeom(waters, hz, levels, decks = []) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  /** @type {number[]} */ const BV = [];
  /** @type {number[]} */ const BI = [];
  waters.forEach((w, id) => {
    const R = ringsOf(w).map((q) => metBy(q, decks)), E = edgesOf(R), L = levels[id];
    const level = (/** @type {number} */ x, /** @type {number} */ y) => (typeof L === 'number' ? L : L ? flowAt(L, hz, x, y) : hz(x, y) + 0.15);
    const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ d) => { V.push(x, y, level(x, y), Math.min(1, d / REACH), 0, 1, 0, 0, 0, 0, 0, 0, 1); return V.length / S - 1; };
    const shore = (/** @type {number} */ x, /** @type {number} */ y) => {
      let d = REACH;
      for (const q of R) for (let k = 0, n = q.length, j = n - 2; k < n; j = k, k += 2) {
        if (Math.min(q[j], q[k]) - d > x || Math.max(q[j], q[k]) + d < x) continue;
        d = Math.min(d, off(x, y, q, j, k));
      }
      return d;
    };
    // (a wide river's pieces bigger: the Ohio past Angel Mounds was 53,000 triangles)
    let area = 0, y0 = Infinity, y1 = -Infinity;
    for (const q of R) { const n = q.length / 2; let a = 0; for (let k = 0; k < n; k++) { const j = (k + 1) % n; a += q[2 * k] * q[2 * j + 1] - q[2 * j] * q[2 * k + 1]; } area += (Math.abs(a) / 2) * (q === R[0] ? 1 : -1); }
    for (const e of E) { y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[3]); }
    const over = decks.map(ringEdges).filter((D) => D.some((e) => e[1] < y1 && e[3] > y0)), step = clamp(Math.sqrt(area) / 25, 6, 30);
    const ys = [...new Set([...E, ...over.flat()].flatMap((e) => [e[1], e[3]]))].filter((y) => y >= y0 && y <= y1);
    for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) ys.push(y);
    ys.sort((a, b) => a - b);
    let nr = 0; for (const y of ys) if (!nr || y - ys[nr - 1] >= 0.02) ys[nr++] = y;
    ys.length = nr;
    /** the water across each row @type {number[][][]} */ const rows = [];
    /** and where along each line between rows one of them has a corner @type {number[][]} */ const ends = ys.map(() => []);
    for (let k = 0; k + 1 < ys.length; k++) {
      const on = rowOf(E, over, ys[k], ys[k + 1]);
      rows.push(on);
      for (const e of on) { ends[k].push(e[1]); ends[k + 1].push(e[2]); }
    }
    for (let k = 0; k < rows.length; k++) for (let j = 0, a = ys[k], b = ys[k + 1], on = rows[k]; j + 1 < on.length; j += 2) {
      const P = on[j], Q = on[j + 1], A = stops(P[1], Q[1], step * 1.6, ends[k]), C = stops(P[2], Q[2], step * 1.6, ends[k + 1]);
      // (corners at the same places along a line for the row below it and the row above: else the ground showed in thin lines between them)
      let i0 = 0, i1 = 0, p0 = put(A[0], a, shore(A[0], a)), p1 = put(C[0], b, shore(C[0], b));
      while (i0 + 1 < A.length || i1 + 1 < C.length) {
        if (i1 + 1 === C.length || (i0 + 1 < A.length && A[i0 + 1] <= C[i1 + 1])) { const x = A[++i0], c = put(x, a, shore(x, a)); I.push(p0, c, p1); p0 = c; } else { const x = C[++i1], c = put(x, b, shore(x, b)); I.push(p0, c, p1); p1 = c; }
      }
    }
    // along the shore: the water on out under the bank, to where the ground comes up through it, and a river's wet earth on the ground there
    R.forEach((q, r) => {
      const n = q.length / 2;
      let a2 = 0;
      for (let k = 0; k < n; k++) { const j = (k + 1) % n; a2 += q[2 * k] * q[2 * j + 1] - q[2 * j] * q[2 * k + 1]; }
      const sg = (a2 > 0 ? 1 : -1) * (r ? -1 : 1); // (away from the water: out of the lake, into an island)
      const out = Array.from({ length: n }, (_, k) => {
        const a = (k + n - 1) % n, b = (k + 1) % n, dx = q[2 * b] - q[2 * a], dy = q[2 * b + 1] - q[2 * a + 1], d = Math.hypot(dx, dy) || 1;
        return [(dy / d) * sg, (-dx / d) * sg];
      });
      const box = boxOf(w), others = waters.filter((v) => { const c = v === w ? null : boxOf(v); return c && c[0] < box[1] && c[1] > box[0] && c[2] < box[3] && c[3] > box[2]; });
      // (none where a creek runs into other water, or out of it, or under the planks)
      const bare = (/** @type {number} */ x, /** @type {number} */ y) => decks.some((D) => within(D, x, y)) || (L === null && others.length > 0 && inWater(others, x, y, 0.5));
      let rim = [-1, -1], wet = [-1, -1];
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n, m = Math.max(1, Math.ceil(Math.hypot(q[2 * j] - q[2 * k], q[2 * j + 1] - q[2 * k + 1]) / (L === null ? 3 : 1)));
        for (let t = k ? 1 : 0; t <= m; t++) {
          const u = t / m, x = q[2 * k] + (q[2 * j] - q[2 * k]) * u, y = q[2 * k + 1] + (q[2 * j + 1] - q[2 * k + 1]) * u, ox = out[k][0] + (out[j][0] - out[k][0]) * u, oy = out[k][1] + (out[j][1] - out[k][1]) * u;
          const h = (t - 0.5) / m;
          if (t && bare(q[2 * k] + (q[2 * j] - q[2 * k]) * h, q[2 * k + 1] + (q[2 * j + 1] - q[2 * k + 1]) * h)) { rim = [-1, -1]; wet = [-1, -1]; }
          if (L !== null) { const p = [put(x - ox * LAP, y - oy * LAP, 0), put(x + ox * 0.1, y + oy * 0.1, 0)]; if (rim[0] >= 0) I.push(rim[0], rim[1], p[0], rim[1], p[1], p[0]); rim = p; continue; }
          const l = Math.hypot(ox, oy) || 1, p = BANK.map((f, e) => { const X = x + (ox / l) * f, Y = y + (oy / l) * f, to = (e * 2 - 1) / l; BV.push(X, Y, Math.max(level(X, Y), hz(X, Y)) + 0.05, 0.33, 0.3, 0.22, 0, 0, 0, 0, ox * to, oy * to, (BANK[1] - BANK[0]) / 2); return BV.length / S - 1; });
          if (wet[0] >= 0) BI.push(wet[0], wet[1], p[0], wet[1], p[1], p[0]);
          wet = p;
        }
      }
    });
  });
  return { V: Float32Array.from(V), I: Uint32Array.from(I), bank: { V: Float32Array.from(BV), I: Uint32Array.from(BI) } };
}
