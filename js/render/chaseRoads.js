// The roads and buildings around a course (OpenStreetMap, js/data/osm via lidar.js) for the 3D behind view: asphalt
// strips on the land as drawn with their lane lines, houses as walls and a hipped roof, and traffic on the highways.
// Each is vertices of the ground's mesh format (chaseGL.js): position, color, texture weights (none: plain color),
// normal, 13 floats.

import { clamp } from '../util.js';
import { rnd as H1 } from './pixelGround.js';

const S = 13;
const ASPHALT = { m: '#55585b', l: '#5c5f62', p: '#5f6164', s: '#696a6b' };
const WALLS = ['#cbbd9f', '#b59c7a', '#d9cdb5', '#a7967c', '#c4ab84', '#9a958a', '#bfae94', '#c9c2b2', '#8f9a92'];
const ROOFS = ['#6f5446', '#5b5c60', '#7d6352', '#4b4e54', '#8a6b55', '#67625c'];
const CARS = ['#e9e9e6', '#1d1f22', '#8e9296', '#b8bcbf', '#7d1d1d', '#24365a', '#e3e0d6', '#3b3f44', '#5d6f7d', '#a33a2a'];

/** @param {string} hex @returns {[number, number, number]} */
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * A road's line, every 2 m, each point with its height (on the land, or a bridge's straight span between its ends)
 * and the unit normal to its left. @param {number[]} xy @param {boolean} bridge @param {(x: number, y: number) => number} hz
 * @returns {{ x: number[], y: number[], z: number[], nx: number[], ny: number[], L: number[] }}
 */
function sample(xy, bridge, hz) {
  const x = [], y = [];
  for (let k = 0; k + 3 < xy.length; k += 2) {
    const x0 = xy[k], y0 = xy[k + 1], x1 = xy[k + 2], y1 = xy[k + 3], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let t = 0; t < n; t++) { x.push(x0 + ((x1 - x0) * t) / n); y.push(y0 + ((y1 - y0) * t) / n); }
  }
  x.push(xy[xy.length - 2]); y.push(xy[xy.length - 1]);
  const m = x.length, L = [0], z = [], nx = [], ny = [];
  for (let k = 1; k < m; k++) L.push(L[k - 1] + Math.hypot(x[k] - x[k - 1], y[k] - y[k - 1]));
  for (let k = 0; k < m; k++) {
    const a = Math.max(0, k - 2), b = Math.min(m - 1, k + 2), dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1;
    nx.push(-dy / d); ny.push(dx / d);
  }
  if (bridge) {
    const z0 = hz(x[0], y[0]), z1 = hz(x[m - 1], y[m - 1]), T = L[m - 1] || 1;
    for (let k = 0; k < m; k++) z.push(z0 + ((z1 - z0) * L[k]) / T);
  } else {
    // across its width the land is leveled to its middle (a road is cut and filled flat across)
    for (let k = 0; k < m; k++) z.push(hz(x[k], y[k]));
  }
  return { x, y, z, nx, ny, L };
}

/**
 * The sampled line with only the points it needs: where it is straight and even, a point every 2 m drew the same strip
 * as one every 40 (a long way of road was most of the 3D picture's triangles). A point is kept where the line through
 * it bends, or the land under it does, by more than a few centimeters. @param {ReturnType<typeof sample>} q
 * @returns {ReturnType<typeof sample>}
 */
function thin(q) {
  const m = q.x.length, keep = [0];
  let i = 0;
  while (i < m - 1) {
    let j = i + 1;
    for (let t = i + 2; t < m && q.L[t] - q.L[i] <= 40; t++) {
      const dx = q.x[t] - q.x[i], dy = q.y[t] - q.y[i], d = Math.hypot(dx, dy) || 1, dz = q.z[t] - q.z[i];
      let ok = true;
      for (let k = i + 1; k < t && ok; k++) {
        const f = (q.L[k] - q.L[i]) / ((q.L[t] - q.L[i]) || 1);
        if (Math.abs(((q.x[k] - q.x[i]) * dy - (q.y[k] - q.y[i]) * dx) / d) > 0.08 || Math.abs(q.z[k] - (q.z[i] + dz * f)) > 0.06) ok = false;
      }
      if (!ok) break;
      j = t;
    }
    keep.push(j); i = j;
  }
  const pick = (/** @type {number[]} */ a) => keep.map((k) => a[k]);
  return { x: pick(q.x), y: pick(q.y), z: pick(q.z), nx: pick(q.nx), ny: pick(q.ny), L: pick(q.L) };
}

/**
 * The roads' asphalt and their paint, and the railroads. @param {{ roads: any[][], rails?: number[][] }} osm @param {(x: number, y: number) => number} hz
 * @returns {{ road: { V: Float32Array, I: Uint32Array }, paint: { V: Float32Array, I: Uint32Array }, lanes: Lane[] }}
 */
export function roadGeom(osm, hz) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  /** @type {number[]} */ const PV = [];
  /** @type {number[]} */ const PI = [];
  /** @type {Lane[]} */ const lanes = [];
  /** a strip along a sampled line between two offsets from its middle, onto (V, I) @param {ReturnType<typeof sample>} q
   * @param {number} o0 @param {number} o1 @param {[number, number, number]} c @param {number} lift @param {number[]} VV
   * @param {number[]} II @param {number[] | null} dash [on, period] meters */
  const strip = (q, o0, o1, c, lift, VV, II, dash = null) => {
    let prev = -1;
    for (let k = 0; k < q.x.length; k++) {
      if (dash && (q.L[k] % dash[1]) > dash[0] && k) { prev = -1; continue; }
      const b = VV.length / S;
      for (const o of [o0, o1]) VV.push(q.x[k] + q.nx[k] * o, q.y[k] + q.ny[k] * o, q.z[k] + lift, c[0], c[1], c[2], 0, 0, 0, 0, 0, 0, 1);
      if (prev >= 0) II.push(prev, prev + 1, b, prev + 1, b + 1, b);
      prev = b;
    }
  };
  const white = rgb('#e8e6de'), yellow = rgb('#d9b23a'), shoulder = rgb('#7a7a76');
  for (const r of osm.roads) {
    const [kind, w, flags] = r, xy = r.slice(3), q0 = sample(xy, !!(flags & 2), hz), q = thin(q0), hw = w / 2;
    const col = rgb(/** @type {Record<string, string>} */ (ASPHALT)[kind] ?? ASPHALT.s);
    // the asphalt, a little wider than its lanes: a shoulder of gravel either side
    strip(q, -hw - 0.8, -hw, shoulder, 0, V, I);
    strip(q, -hw, hw, col, 0, V, I);
    strip(q, hw, hw + 0.8, shoulder, 0, V, I);
    if (kind === 'm' || kind === 'l') {
      const sh = kind === 'm' ? 1.8 : 0.6, n = Math.max(1, Math.round((w - 2 * sh) / 3.7)), lw = (w - 2 * sh) / n;
      // (one-way: traffic along the way; on the right, its left edge yellow)
      strip(q, hw - sh - 0.08, hw - sh + 0.08, white, 0, PV, PI);
      strip(q, -hw + sh - 0.08, -hw + sh + 0.08, yellow, 0, PV, PI);
      for (let i = 1; i < n; i++) { const o = -hw + sh + i * lw; strip(q0, o - 0.07, o + 0.07, white, 0, PV, PI, [3, 12]); }
      if (kind === 'm') for (let i = 0; i < n; i++) lanes.push({ q: q0, off: hw - sh - (i + 0.5) * lw, fast: i === n - 1, i });
    } else if (kind === 'p') {
      strip(q, -0.2, -0.06, yellow, 0, PV, PI); strip(q, 0.06, 0.2, yellow, 0, PV, PI);
    }
  }
  // the railroads: a bed of ballast, the sleepers' dark band and two steel rails on it
  const ballast = rgb('#8e8a84'), sleepers = rgb('#5b4c40'), steel = rgb('#cfd2d6');
  for (const r of osm.rails ?? []) {
    const q0 = sample(r.slice(1), !!(r[0] & 2), hz), q = thin(q0);
    strip(q, -1.9, 1.9, ballast, 0, V, I);
    strip(q, -1.25, 1.25, sleepers, 0.03, V, I); // (with the asphalt: wide enough to see from afar, where the paint is left out)
    strip(q, -0.8, -0.68, steel, 0, PV, PI); strip(q, 0.68, 0.8, steel, 0, PV, PI);
    // a train now and then on a long enough line
    if (q.L[q.L.length - 1] > 600) lanes.push({ q: q0, off: 0, fast: false, i: lanes.length, train: true });
  }
  return { road: { V: Float32Array.from(V), I: Uint32Array.from(I) }, paint: { V: Float32Array.from(PV), I: Uint32Array.from(PI) }, lanes };
}

/**
 * Open water: a pond or a river as a flat sheet on the land as drawn, darker by its shore, with a wet bank around it and
 * short glints lying across it. (The photograph's dark water, brightened to the grass around it, read as low grass.)
 * @param {number[][]} waters [rings, points of the shore, x0, y0, ..., points of an island, ...]
 * @param {(x: number, y: number) => number} hz
 * @returns {{ water: { V: Float32Array, I: Uint32Array }, glint: { V: Float32Array, I: Uint32Array } }}
 */
export function waterGeom(waters, hz) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  /** @type {number[]} */ const GV = [];
  /** @type {number[]} */ const GI = [];
  const deep = rgb('#54707f'), pale = rgb('#7f98a3'), bank = rgb('#5e5642'), lit = rgb('#b4c6cc');
  waters.forEach((w, id) => {
    /** @type {number[][]} */ const E = []; // the shore's edges, each from its lower end up
    /** @type {number[]} */ const zs = [];
    /** @type {number[][]} */ const rings = [];
    let y0 = Infinity, y1 = -Infinity;
    for (let r = 0, i = 1; r < w[0]; r++) {
      const n = w[i], q = w.slice(i + 1, i + 1 + 2 * n); i += 1 + 2 * n; rings.push(q);
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n, a = [q[2 * k], q[2 * k + 1]], b = [q[2 * j], q[2 * j + 1]];
        zs.push(hz(a[0], a[1])); y0 = Math.min(y0, a[1]); y1 = Math.max(y1, a[1]);
        if (a[1] !== b[1]) E.push(a[1] < b[1] ? [...a, ...b] : [...b, ...a]);
      }
    }
    // the stretches of water across at a height y, west to east
    const across = (/** @type {number} */ y) => E.filter((e) => e[1] <= y && e[3] > y).map((e) => e[0] + ((e[2] - e[0]) * (y - e[1])) / (e[3] - e[1])).sort((a, b) => a - b);
    // still water is one level: its middle's, a little up; a river's runs down with the land
    /** @type {number[]} */ const inner = [];
    const st = Math.max(3, (y1 - y0) / 40);
    for (let y = y0 + st / 2; y < y1; y += st) { const X = across(y); for (let k = 0; k + 1 < X.length; k += 2) for (const f of [0.25, 0.5, 0.75]) inner.push(hz(X[k] + (X[k + 1] - X[k]) * f, y)); }
    inner.sort((a, b) => a - b);
    const mid = inner[inner.length >> 1] ?? 0, still = inner.length > 0 && inner[Math.floor(inner.length * 0.85)] - inner[Math.floor(inner.length * 0.15)] < 0.5;
    const level = (/** @type {number} */ x, /** @type {number} */ y) => (still ? mid + 0.05 : hz(x, y) + 0.04);
    /** @param {number} x @param {number} y @returns {number} */
    const put = (x, y) => {
      const t = clamp(0.5 + 0.35 * Math.sin(x * 0.09 + 1.7 * Math.sin(y * 0.05)) + 0.3 * (H1(Math.round(x), Math.round(y)) - 0.5), 0, 1);
      V.push(x, y, level(x, y), ...deep.map((d, i) => d + (pale[i] - d) * t), 0, 0, 0, 0, 0, 0, 1);
      return V.length / S - 1;
    };
    const ys = [...new Set(E.flatMap((e) => [e[1], e[3]]))];
    // (a wide river's pieces bigger, its glints fewer: the Ohio past Angel Mounds was 53,000 triangles)
    let area = 0;
    for (const q of rings) { const n = q.length / 2; let a = 0; for (let k = 0; k < n; k++) { const j = (k + 1) % n; a += q[2 * k] * q[2 * j + 1] - q[2 * j] * q[2 * k + 1]; } area += (Math.abs(a) / 2) * (q === rings[0] ? 1 : -1); }
    const step = clamp(Math.sqrt(area) / 25, 6, 30), sparse = Math.min(1, 60000 / Math.max(1, area));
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
        const L = on[j], R = on[j + 1], n = still ? 1 + Math.floor((R[0] - L[0]) / 40) : 1 + Math.floor((R[0] - L[0]) / (step * 1.6));
        let p0 = -1, p1 = -1;
        for (let f = 0; f <= n; f++) {
          const u = f / n, c0 = put(L[1] + (R[1] - L[1]) * u, a), c1 = put(L[2] + (R[2] - L[2]) * u, b);
          if (f) I.push(p0, c0, c1, p0, c1, p1);
          p0 = c0; p1 = c1;
        }
        // glints
        const g = Math.floor(((b - a) * (R[0] - L[0]) * sparse) / 30 + H1(k * 31 + j, id + 5));
        for (let t = 0; t < g; t++) {
          const s = k * 97 + j * 13 + t * 7, y = a + (b - a) * H1(s, id + 11), len = 0.8 + 2.6 * H1(s, id + 12) ** 2, u = H1(s, id + 13), h = 0.07 + 0.08 * H1(s, id + 14);
          const xa = L[0] + (R[0] - L[0]) * u;
          if (xa + len > R[0] - 0.5 || xa < L[0] + 0.5) continue;
          const o = GV.length / S, c = lit.map((v, i) => v + (pale[i] - v) * 0.6 * H1(s, id + 15));
          for (const [x, yy] of [[xa, y - h], [xa + len, y - h], [xa + len, y + h], [xa, y + h]]) GV.push(x, yy, level(x, yy), c[0], c[1], c[2], 0, 0, 0, 0, 0, 0, 1);
          GI.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
    }
    // the bank: a strip of wet earth along the shore, half of it under the water's edge
    for (const q of rings) {
      const n = q.length / 2;
      let prev = -1;
      for (let k = 0; k <= n; k++) {
        const i = k % n, a = (i + n - 1) % n, b = (i + 1) % n, dx = q[2 * b] - q[2 * a], dy = q[2 * b + 1] - q[2 * a + 1], d = Math.hypot(dx, dy) || 1, o = V.length / S;
        for (const f of [-0.35, 0.35]) { const x = q[2 * i] - (dy / d) * f, y = q[2 * i + 1] + (dx / d) * f; V.push(x, y, Math.max(level(x, y), hz(x, y)) + 0.01, ...bank, 0, 0, 0, 0, 0, 0, 1); }
        if (prev >= 0) I.push(prev, prev + 1, o, prev + 1, o + 1, o);
        prev = o;
      }
    }
  });
  return { water: { V: Float32Array.from(V), I: Uint32Array.from(I) }, glint: { V: Float32Array.from(GV), I: Uint32Array.from(GI) } };
}

/** @typedef {{ q: ReturnType<typeof sample>, off: number, fast: boolean, i: number, train?: boolean }} Lane a highway lane: its road's
 * line, how far right of its middle (on the way's left normal: negative is right) and whether it's the fast lane */

/**
 * The buildings: walls from the land's lowest corner up, a hipped roof (a flat one on a big block).
 * @param {{ blds: number[][] }} osm @param {(x: number, y: number) => number} hz
 * @returns {{ V: Float32Array, I: Uint32Array }}
 */
export function bldGeom(osm, hz) {
  /** @type {number[]} */ const V = [];
  /** @type {number[]} */ const I = [];
  osm.blds.forEach((b, n) => {
    const h = b[0], m = (b.length - 1) / 2, /** @type {number[]} */ px = [], /** @type {number[]} */ py = [];
    for (let k = 0; k < m; k++) { px.push(b[1 + 2 * k]); py.push(b[2 + 2 * k]); }
    // wound counterclockwise, so each wall's outward normal is to its right
    let area = 0;
    for (let k = 0; k < m; k++) { const k1 = (k + 1) % m; area += px[k] * py[k1] - px[k1] * py[k]; }
    if (area < 0) { px.reverse(); py.reverse(); }
    area = Math.abs(area) / 2;
    let zl = Infinity, zh = -Infinity, cx = 0, cy = 0;
    for (let k = 0; k < m; k++) { const z = hz(px[k], py[k]); zl = Math.min(zl, z); zh = Math.max(zh, z); cx += px[k] / m; cy += py[k] / m; }
    // the roof: hipped up to its middle on a house, flat (a parapet's worth of edge) on a block; a house's height
    // is to its ridge, so its walls are that less the roof
    const flat = area > 700 || h > 9 || m > 12, rise = flat ? 0 : clamp(Math.sqrt(area) * 0.22, 1.2, 3.2);
    const zb = zl - 0.4, zt = zh + Math.max(2.6, h - rise) * (zh - zl > 3 ? 0.8 : 1);
    const wc = rgb(WALLS[Math.floor(H1(n, 71) * WALLS.length)]), rc = rgb(ROOFS[Math.floor(H1(n, 72) * ROOFS.length)]);
    for (let k = 0; k < m; k++) {
      const k1 = (k + 1) % m, ex = px[k1] - px[k], ey = py[k1] - py[k], d = Math.hypot(ex, ey) || 1, nx = ey / d, ny = -ex / d;
      // a wall's shade by which way it faces (the sun's side lighter), a little on top of the lighting
      const c = wc.map((v) => v * (0.86 + 0.14 * (nx * 0.5 + ny * 0.8))), o = V.length / S;
      for (const [x, y, z] of [[px[k], py[k], zb], [px[k1], py[k1], zb], [px[k1], py[k1], zt], [px[k], py[k], zt]])
        V.push(x, y, z, c[0], c[1], c[2], 0, 0, 0, 0, nx, ny, 0.15);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      // windows, a row a story, and a dark band at the foot: a house reads as one close up, not a slab
      const tx = ex / d, ty = ey / d, q = 0.06, fl = Math.max(1, Math.round(h / 2.9)), zf = Math.max(hz(px[k], py[k]), hz(px[k1], py[k1]));
      const quad = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {number[]} */ cc) => {
        const p = V.length / S;
        for (const [a, z] of [[a0, z0], [a1, z0], [a1, z1], [a0, z1]])
          V.push(px[k] + tx * a + nx * q, py[k] + ty * a + ny * q, z, cc[0], cc[1], cc[2], 0, 0, 0, 0, nx, ny, 0.15);
        I.push(p, p + 1, p + 2, p, p + 2, p + 3);
      };
      quad(0, d, zb, zf + 0.35, c.map((v) => v * 0.62));
      if (d >= 2.4 && zt - zf > 2.2) {
        const win = c.map((v, i) => [0.16, 0.2, 0.26][i] + v * 0.12);
        const pad = Math.min(0.6, d * 0.14);
        for (let f = 0; f < fl; f++) {
          const z0 = zf + 1 + f * 2.9, z1 = z0 + 1.2;
          if (z1 > zt - 0.3) break;
          quad(pad, d - pad, z0, z1, win);
        }
      }
    }
    const apex = V.length / S;
    V.push(cx, cy, zt + rise, rc[0], rc[1], rc[2], 0, 0, 0, 0, 0, 0, 1);
    for (let k = 0; k < m; k++) {
      const k1 = (k + 1) % m, o = V.length / S, ex = px[k1] - px[k], ey = py[k1] - py[k], d = Math.hypot(ex, ey) || 1;
      const nx = (ey / d) * (rise > 0 ? 0.6 : 0), ny = (-ex / d) * (rise > 0 ? 0.6 : 0), c = flat ? rc.map((v) => v * 0.9 + 0.08) : rc;
      // (the eaves just past the walls)
      const e = flat ? 0.02 : 0.07, ox = (px[k] - cx) * e, oy = (py[k] - cy) * e, ox1 = (px[k1] - cx) * e, oy1 = (py[k1] - cy) * e;
      V.push(px[k] + ox, py[k] + oy, zt, c[0], c[1], c[2], 0, 0, 0, 0, nx, ny, 1);
      V.push(px[k1] + ox1, py[k1] + oy1, zt, c[0], c[1], c[2], 0, 0, 0, 0, nx, ny, 1);
      I.push(apex, o, o + 1);
    }
  });
  return { V: Float32Array.from(V), I: Uint32Array.from(I) };
}

/**
 * A lane's line in stretches of equal length: a circle around each (x, y, z, r: four numbers of C), a car's place on it
 * (Traffic.update) and the longest car's reach, and a meter over, inside it.
 * far: how far off (m a pixel) the largest car is under a pixel. @param {Lane} ln @param {{ len: number, hgt: number }[]} cars
 */
function stretches(ln, cars) {
  const { q, off } = ln, m = q.L.length, T = q.L[m - 1], n = Math.max(1, Math.round(T / 60)), C = new Float64Array(n * 4);
  const len = cars.reduce((a, c) => Math.max(a, c.len), 0), far = cars.reduce((a, c) => Math.max(a, c.len, 3 * c.hgt), 0);
  for (let i = 0, k0 = 0; i < n; i++) {
    const a0 = (T * i) / n - 0.01, a1 = (T * (i + 1)) / n + 0.01;
    while (k0 < m - 2 && q.L[k0 + 1] < a0) k0++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    // (every sample from the one before its start to the one after its end: a car is between two of them, across by the
    // first one's normal)
    for (let k = k0; k < m; k++) {
      for (const j of [k, Math.max(k0, k - 1)]) {
        const x = q.x[k] + q.nx[j] * off, y = q.y[k] + q.ny[j] * off, z = q.z[k];
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      if (q.L[k] > a1) break;
    }
    C.set([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + len + 1], i * 4);
  }
  return { n, C, far };
}

const SHAPE = 8;
/** a car's two boxes (Traffic.shape): a coach and its roof, a truck and its cab, a car and its windows
 * @param {{ len: number, wid: number, hgt: number, c: [number, number, number], lorry: boolean, gap?: number }} car @returns {number[]} */
function shapeOf({ len, wid, hgt, c, lorry, gap }) {
  if (gap) return [0, len, wid, 0.6, hgt - 0.5, ...c, 0, len * 0.96, wid * 0.8, hgt - 0.5, hgt, ...mixc(c, [0.55, 0.56, 0.58], 0.7)];
  if (lorry) return [-2, len - 4, wid, 0.5, hgt, ...c, len / 2 - 1.2, 2.4, wid, 0.5, 3.1, ...c.map((v) => v * 0.7)];
  return [0, len, wid, 0.25, 0.85, ...c, -0.3, len * 0.5, wid * 0.88, 0.85, hgt, ...mixc(c, [0.12, 0.14, 0.17], 0.6)];
}

/** numbers a car's box */
export const BOX = 15;
/**
 * Traffic on the highways' lanes: cars and now and then a truck, each a box with a cab, moving at highway speed;
 * where one is at time t is worked out afresh each frame (so a seek or a replay has them where they'd be).
 * @param {Lane[]} lanes
 */
export class Traffic {
  /** @param {Lane[]} lanes */
  constructor(lanes) {
    /** @type {{ lane: Lane, at: number, v: number, len: number, wid: number, hgt: number, c: [number, number, number], lorry: boolean, back?: number, gap?: number }[]} */
    this.cars = [];
    lanes.forEach((ln, li) => {
      const T = ln.q.L[ln.q.L.length - 1];
      if (ln.train) { // a train of 3 to 6 coaches, along the line and gone, then back again a while later
        const nc = 3 + Math.floor(H1(li, 9) * 4), c = rgb(['#c8312b', '#2f5d8a', '#e3e1d8', '#3d6b3f', '#d9a72e'][Math.floor(H1(li, 10) * 5)]);
        const at = H1(li, 11) * (T + 4000), v = 22 + H1(li, 12) * 10;
        for (let j = 0; j < nc; j++) this.cars.push({ lane: ln, at, v, len: 19.5, wid: 2.9, hgt: 3.9, c: j ? c : /** @type {[number, number, number]} */ (c.map((x) => x * 0.82)), lorry: false, back: j * 20.5, gap: 4000 });
        return;
      }
      // a car every 45 m or so on average, bunched (the fast lane busier)
      for (let a = H1(li, 5) * 40; a < T; a += 18 + H1(li * 977 + Math.round(a), 6) * (ln.fast ? 40 : 70)) {
        const r = H1(li * 131 + Math.round(a), 7), lorry = !ln.fast && r < 0.14;
        this.cars.push({ lane: ln, at: a, v: (ln.fast ? 31 : 27) + H1(li, Math.round(a)) * 3 - (lorry ? 4 : 0),
          len: lorry ? 15 : 4.4 + r * 0.8, wid: lorry ? 2.5 : 1.85, hgt: lorry ? 3.8 : 1.45,
          c: lorry ? rgb(['#e9e9e6', '#c9c9c4', '#8d2a22', '#2b4f7a'][Math.floor(r * 28) % 4]) : rgb(CARS[Math.floor(H1(li * 7 + Math.round(a), 8) * CARS.length)]), lorry });
      }
    });
    /** a box's record, BOX numbers each (chaseGL.js VS_CAR): its four corners on the ground (x, y), its foot and top, the
     * way it faces, its color. Most cars are two boxes */
    this.V = new Float32Array(this.cars.length * 2 * BOX);
    // each lane's line in stretches of about 60 m, each with a circle around it and its longest car: most of a highway is
    // out of the picture, and a car there needs no more than which stretch it is on (update)
    /** @type {{ n: number, C: Float64Array, far: number, at: number }[]} */ this.st = [];
    let ns = 0;
    for (const ln of lanes) { const s = stretches(ln, this.cars.filter((c) => c.lane === ln)); this.st.push({ ...s, at: ns }); ns += s.n; }
    /** whether the lens may see any of each stretch (all the lanes') */ this.see = new Uint8Array(ns).fill(1);
    /** for each car: where on its lane it starts and how far it goes a second (1: the lane's length), its lane's stretches,
     * the first of them (a train's coach, away at times: none, looked at itself) */
    this.where = new Float64Array(this.cars.length * 4);
    /** for each car's two boxes, along its way from its middle, length, width, foot, top, color: SHAPE numbers each */
    this.shape = Float64Array.from(this.cars.flatMap(shapeOf));
    const of = new Map(lanes.map((ln, i) => [ln, this.st[i]]));
    this.cars.forEach((c, i) => {
      const s = of.get(c.lane), T = c.lane.q.L[c.lane.q.L.length - 1];
      if (s) this.where.set([c.at / T, c.v / T, c.gap ? 0 : s.n, s.at], i * 4);
    });
  }
  /**
   * every car's boxes at race time t, into V (how many); a car too far off to cover a pixel (cam: the lens, px: its size in
   * pixels a meter away) is left out, and one the lens can't see (pl: GroundGL.prepFrustum's planes: most of a highway is off
   * to the sides or behind). @param {number} t @param {{ x: number, y: number } | null} [cam] @param {number} [px]
   * @param {Float64Array | null} [pl]
   */
  update(t, cam = null, px = 0, pl = null) {
    const V = this.V;
    // (each side's plane's length: a car's middle no further past any than its own length is in view)
    const nl = pl ? Math.hypot(pl[6], pl[7], pl[8]) : 0, nr = pl ? Math.hypot(pl[9], pl[10], pl[11]) : 0;
    // (nothing is made anew here, and no number handed to a function that may box it: 130 KB of garbage a frame)
    let b = 0, o = 0;
    const see = this.see, W = this.where, H = this.shape, cars = this.cars, all = !(cam && px && pl);
    if (all) see.fill(1);
    else for (const { n, C, far, at } of this.st) for (let i = 0; i < n; i++) {
      const x = C[i * 4], y = C[i * 4 + 1], z = C[i * 4 + 2], r = C[i * 4 + 3], dx = x - pl[0], dy = y - pl[1], dz = z - pl[2], ex = x - cam.x, ey = y - cam.y;
      see[at + i] = far * px < Math.sqrt(ex * ex + ey * ey) - r || pl[3] * dx + pl[4] * dy + pl[5] * dz < -r || pl[6] * dx + pl[7] * dy + pl[8] * dz < -r * nl
        || pl[9] * dx + pl[10] * dy + pl[11] * dz < -r * nr ? 0 : 1;
    }
    for (let i = 0; i < cars.length; i++) {
      // (over a thousand cars a frame, a few dozen of them in view)
      const m = W[i * 4 + 2];
      if (m) { const u = W[i * 4] + W[i * 4 + 1] * t; if (!see[W[i * 4 + 3] + Math.min(m - 1, Math.floor((u - Math.floor(u)) * m))]) continue; }
      const car = cars[i];
      const q = car.lane.q, T = q.L[q.L.length - 1];
      let a;
      if (car.gap) { // a train's coach: not drawn while the train is away
        a = ((car.at + car.v * t) % (T + car.gap)) - (car.back ?? 0);
        if (a < 10 || a > T - 10) continue;
      } else { a = (car.at + car.v * t) % T; if (a < 0) a += T; }
      // the sample it's on (the line is every 2 m)
      let k = Math.min(q.L.length - 2, Math.floor((a / T) * (q.L.length - 1)));
      while (k > 0 && q.L[k] > a) k--;
      while (k < q.L.length - 2 && q.L[k + 1] < a) k++;
      const g = (a - q.L[k]) / ((q.L[k + 1] - q.L[k]) || 1), f = Math.min(1, Math.max(0, g));
      const nx = q.nx[k], ny = q.ny[k], fx = ny, fy = -nx; // (along the way: the left normal turned right)
      const x = q.x[k] + (q.x[k + 1] - q.x[k]) * f + nx * car.lane.off, y = q.y[k] + (q.y[k + 1] - q.y[k]) * f + ny * car.lane.off;
      const z = q.z[k] + (q.z[k + 1] - q.z[k]) * f;
      if (cam && px) { // (under a pixel: specks)
        const ex = x - cam.x, ey = y - cam.y;
        if (Math.max(car.len, 3 * car.hgt) * px < Math.sqrt(ex * ex + ey * ey)) continue;
      }
      if (pl) {
        const dx = x - pl[0], dy = y - pl[1], dz = z - pl[2], r = car.len;
        if (pl[3] * dx + pl[4] * dy + pl[5] * dz < -r || pl[6] * dx + pl[7] * dy + pl[8] * dz < -r * nl
          || pl[9] * dx + pl[10] * dy + pl[11] * dz < -r * nr) continue;
      }
      for (let j = i * 2 * SHAPE, e = j + 2 * SHAPE; j < e; j += SHAPE) {
        const bx = x + fx * H[j], by = y + fy * H[j], hl = H[j + 1] / 2, hw = H[j + 2] / 2, lx = -fy, ly = fx;
        V[o] = bx - fx * hl - lx * hw; V[o + 1] = by - fy * hl - ly * hw; V[o + 2] = bx + fx * hl - lx * hw; V[o + 3] = by + fy * hl - ly * hw;
        V[o + 4] = bx + fx * hl + lx * hw; V[o + 5] = by + fy * hl + ly * hw; V[o + 6] = bx - fx * hl + lx * hw; V[o + 7] = by - fy * hl + ly * hw;
        V[o + 8] = z + H[j + 3]; V[o + 9] = z + H[j + 4]; V[o + 10] = fx; V[o + 11] = fy; V[o + 12] = H[j + 5]; V[o + 13] = H[j + 6]; V[o + 14] = H[j + 7];
        o += BOX; b++;
      }
    }
    return b;
  }
}

/** @param {number[]} a @param {number[]} b @param {number} k */
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
