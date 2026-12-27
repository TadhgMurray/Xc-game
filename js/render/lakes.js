// Open water (js/data/osm water): how high each lies, its bed let down in the ground as drawn, and its sheet. Level water
// over the ground as measured skimmed the bumps of its banks, grass showing through it in dashes and its far shore in
// steps; with the bed sloping away from the mapped shore, the ground and the water meet in one clean line.
import { clamp } from '../util.js';
import { meshZ } from './ground.js';

/** @typedef {import('./ground.js').Ground} Ground */
const S = 13; // numbers a corner (chaseGL.js)
/** how far under its banks a lake lies (m) */ const UNDER = 0.3;
/** how steep the bed goes down from the shore, at least and at most, and how deep at most */ const SLOPE = 0.12, STEEP = 0.5, DEEP = 0.7;
/** how far under the course beside it a lake lies, and how much lower than it would at most for that (m): else it follows the land */ const BELOW = 0.15, LOWER = 0.3;
/** how far the sheet's pieces lap over each other (m): edge to edge, the bed showed between them in specks */ const LAP = 0.2;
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
 * The ground with its still waters' beds let down: a corner in the water under it by how far in it is, and one by it at least as much
 * over it, so that the two meet along the shore. Never so by the course: its land stays as it is, and the lake lies under it, or follows
 * the land like a river (level null) where it would lie too deep for that. A new one: the
 * measured one is kept as it is. @param {Ground} G @param {number[][]} waters
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hw: ArrayLike<number> }} [way] the course's middle, and half its width there
 * @returns {{ G: Ground, levels: (number | null)[] }}
 */
export function lakeBeds(G, waters, way) {
  const levels = lakeLevels(waters, (x, y) => meshZ(G, x, y));
  if (levels.every((l) => l === null)) return { G, levels };
  const Z = G.Z.slice(), N = G.nx + 1, C = G.C, D = new Float32Array(Z.length), far = DEEP / SLOPE;
  // (the corners of the squares the course goes over)
  const run = new Uint8Array(Z.length);
  for (let k = 0; way && k < way.X.length; k++) {
    const r = way.hw[k] / C + 1, u = (way.X[k] - G.x0) / C, v = (way.Y[k] - G.y0) / C;
    for (let j = Math.max(0, Math.ceil(v - r)); j <= Math.min(G.ny, v + r); j++) for (let i = Math.max(0, Math.ceil(u - r)); i <= Math.min(G.nx, u + r); i++) run[j * N + i] = 1;
  }
  waters.forEach((w, id) => {
    let L = levels[id];
    if (L === null) return;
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
    let low = Infinity;
    for (const o of by) if (run[o]) low = Math.min(low, Z[o]);
    if (low - BELOW < L - LOWER) { levels[id] = null; return; } // (a level sheet would lie in a pit there)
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

/**
 * Open water: a pond or a river as a flat sheet, and the strip of wet earth along what runs down with the land, a thin line
 * (chaseGL.js uThin: never under a pixel wide, and paler as it would be). A level lake has none: its shore's last meter is at times behind the
 * lip of its bank, which broke the line into dashes. A corner's color in the sheet is how far in from the shore it is (0 to 1, REACH), for the water's shader.
 * @param {number[][]} waters [rings, points of the shore, x0, y0, ..., points of an island, ...]
 * @param {(x: number, y: number) => number} hz the ground as drawn @param {(number | null)[]} levels lakeLevels
 * @returns {{ V: Float32Array, I: Uint32Array, bank: { V: Float32Array, I: Uint32Array } }}
 */
export function waterGeom(waters, hz, levels) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  /** @type {number[]} */ const BV = [];
  /** @type {number[]} */ const BI = [];
  waters.forEach((w, id) => {
    const R = ringsOf(w), E = edgesOf(R), L = levels[id];
    const level = (/** @type {number} */ x, /** @type {number} */ y) => L ?? hz(x, y) + 0.15;
    const put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ d) => { V.push(x, y, level(x, y), Math.min(1, d / REACH), 0, 1, 0, 0, 0, 0, 0, 0, 1); return V.length / S - 1; };
    const shore = (/** @type {number} */ x, /** @type {number} */ y) => {
      let d = REACH;
      for (const q of R) for (let k = 0, n = q.length, j = n - 2; k < n; j = k, k += 2) {
        if (Math.min(q[j], q[k]) - d > x || Math.max(q[j], q[k]) + d < x) continue;
        d = Math.min(d, off(x, y, q, j, k));
      }
      return d;
    };
    const ys = [...new Set(E.flatMap((e) => [e[1], e[3]]))];
    // (a wide river's pieces bigger: the Ohio past Angel Mounds was 53,000 triangles)
    let area = 0, y0 = Infinity, y1 = -Infinity;
    for (const q of R) { const n = q.length / 2; let a = 0; for (let k = 0; k < n; k++) { const j = (k + 1) % n; a += q[2 * k] * q[2 * j + 1] - q[2 * j] * q[2 * k + 1]; } area += (Math.abs(a) / 2) * (q === R[0] ? 1 : -1); }
    for (const e of E) { y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[3]); }
    const step = clamp(Math.sqrt(area) / 25, 6, 30);
    for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) ys.push(y);
    ys.sort((a, b) => a - b);
    for (let k = 0; k + 1 < ys.length; k++) {
      const a = ys[k], b = ys[k + 1];
      if (b - a < 0.02) continue;
      const m = (a + b) / 2, on = E.filter((e) => e[1] <= m && e[3] > m).map((e) => {
        const at = (/** @type {number} */ y) => e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1]);
        return [at(m), at(a), at(b)];
      }).sort((p, q) => p[0] - q[0]);
      for (let j = 0; j + 1 < on.length; j += 2) {
        const P = on[j], Q = on[j + 1], n = 2 + Math.floor((Q[0] - P[0]) / (step * 1.6));
        let p0 = -1, p1 = -1;
        for (let f = 0; f <= n; f++) {
          const u = f / n, xa = P[1] + (Q[1] - P[1]) * u, xb = P[2] + (Q[2] - P[2]) * u, c0 = put(xa, a - LAP / 2, shore(xa, a)), c1 = put(xb, b + LAP / 2, shore(xb, b));
          if (f) I.push(p0, c0, c1, p0, c1, p1);
          p0 = c0; p1 = c1;
        }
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
      let rim = [-1, -1], wet = [-1, -1];
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n, m = Math.max(1, Math.ceil(Math.hypot(q[2 * j] - q[2 * k], q[2 * j + 1] - q[2 * k + 1]) / (L === null ? 3 : 1)));
        for (let t = k ? 1 : 0; t <= m; t++) {
          const u = t / m, x = q[2 * k] + (q[2 * j] - q[2 * k]) * u, y = q[2 * k + 1] + (q[2 * j + 1] - q[2 * k + 1]) * u, ox = out[k][0] + (out[j][0] - out[k][0]) * u, oy = out[k][1] + (out[j][1] - out[k][1]) * u;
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
