// A venue with a map of its ground (js/data/aerials.js), as one solid model, the way a CAD drawing of the
// place would have it: one ground surface the course is part of (no strip laid over a separate land), the
// raised field cut into it with straight walls down to that same surface, each building a closed block set
// into the ground, the trees and the course's own structures standing on it. Everything takes its height
// from the one ground function, so nothing floats over it or hangs off it, and the ground with the field
// on it is a closed shell: checkModel() counts every edge, and any edge not shared by exactly two faces is
// a hole, a gap or an overlap.

import { terrainZ } from './aerialTerrain.js';
import { GROUND_COL } from './aerialWorld.js';
import { GROUND as GROUND_NAME } from '../data/aerials.js';
import { mtsacGeometry } from './mtsacProps.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {[number, number, number]} V3 */
/**
 * @typedef {{ P: Float32Array, col: Uint32Array, id: Uint32Array, n: number, solid: number, G: (x: number, y: number) => number,
 *   closed: Set<number>, ground?: (x: number, y: number, fine: boolean) => number, matAt: (x: number, y: number) => number, box: [number, number, number, number, number, number], parts: Record<string, number>,
 *   issues: string[] }} Model
 *   P: 9 numbers a triangle; col: its colour as 0xRRGGBB (0: the ground's own, from matAt); id: what it is part of;
 *   the first `solid` triangles are the closed shell (ground, field, skirt), the rest the things on it
 */

const STEP = 2; // the ground's grid (m)
const SHOULDER = 0.6, EASE = 14; // the ground level with the course this far past its edge, then eased to the land over EASE
const COURSE_COL = { paved: '#8b8a86', dirt: '#cbb68c', track: '#b4503e', grass: '#7f9a4a' };
const LAND = '#b5a46c', SKIRT = '#8a7f6a', BASE = '#6e665a';

/** @param {string} h */
const rgb = (h) => parseInt(h.slice(1), 16);
/** @param {number} c @param {number} k */
const scale = (c, k) => {
  const f = (/** @type {number} */ v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

/**
 * The course's middle line, found fast: the nearest point of each stretch of it near a map point.
 * @param {View} v
 */
function courseIndex(v) {
  const { X, Y, lap } = v, B = 16, grid = new Map(), RUN = 60;
  for (let p = 0; p < lap; p++) {
    const k = Math.floor(X[p] / B) * 100003 + Math.floor(Y[p] / B);
    let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(p);
  }
  /** onto the segment either side of p: [lap metre (fractional), distance] @param {number} p @param {number} x @param {number} y */
  const onto = (p, x, y) => {
    let out = /** @type {[number, number]} */ ([p, Math.hypot(X[p] - x, Y[p] - y)]);
    for (const q of [p - 1, p]) {
      if (q < 0 || q + 1 >= lap) continue;
      const ax = X[q], ay = Y[q], dx = X[q + 1] - ax, dy = Y[q + 1] - ay, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
      if (d <= out[1] + 1e-9) out = [q + t, d];
    }
    return out;
  };
  /** the nearest point of each stretch within r m, nearest first @param {number} x @param {number} y @param {number} [r]
   * @returns {[number, number][]} */
  const all = (x, y, r = 48) => {
    const gx = Math.floor(x / B), gy = Math.floor(y / B), n = Math.ceil(r / B), best = new Map();
    for (let u = -n; u <= n; u++) for (let t = -n; t <= n; t++) for (const p of grid.get((gx + u) * 100003 + gy + t) ?? []) {
      const d = (X[p] - x) ** 2 + (Y[p] - y) ** 2, k = Math.floor(p / RUN), b = best.get(k);
      if (d < r * r && (!b || d < b[1])) best.set(k, [p, d]);
    }
    // one a stretch: the best of neighbouring runs is the same stretch's
    const list = [...best.values()].sort((a, b) => a[1] - b[1]), out = /** @type {[number, number][]} */ ([]);
    for (const [p] of list) if (!out.some(([q]) => Math.abs(q - p) < RUN * 1.5 || Math.abs(q - p) > lap - RUN * 1.5)) out.push(onto(p, x, y));
    return out.sort((a, b) => a[1] - b[1]);
  };
  /** the nearest point within r m, or null @param {number} x @param {number} y @param {number} [r] */
  const near = (x, y, r = 48) => all(x, y, r)[0] ?? null;
  near.all = all;
  return near;
}

/**
 * What the map has that cannot stand where it is, taken out (of the view too, which draws the same lists):
 * a building that overlaps a bigger one (the map's footprints of one building's parts), one half on the raised
 * field, or one on a slope steeper than its pad can be graded so near the course; a tree on the course, the field
 * or in a building. @param {View} v @param {ReturnType<typeof courseIndex>} near @param {(x: number, y: number) => number} G0
 * @returns {string[]}
 */
export function cleanVenue(v, near, G0) {
  const notes = /** @type {string[]} */ ([]), f = v.raised?.[0], B = v.blocks ?? [];
  const area = (/** @type {number[][]} */ pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a / 2);
  };
  const drop = new Set();
  const order = [...B.keys()].sort((a, b) => area(B[b].pts) - area(B[a].pts));
  for (const [k, i] of order.entries()) {
    const b = B[i], pts = /** @type {[number, number][]} */ (b.pts), sp = samplePoly(pts);
    if (order.slice(0, k).some((j) => !drop.has(j) && (sp.some(([x, y]) => inPoly(B[j].pts, x, y)) ||
        samplePoly(B[j].pts).some(([x, y]) => inPoly(pts, x, y))))) { drop.add(i); notes.push(`a building inside a bigger one: left out`); continue; }
    if (f && sp.some(([x, y]) => inPoly(f.top, x, y)) && !pts.every(([x, y]) => inPoly(f.top, x, y))) {
      drop.add(i); notes.push(`a building half on the raised field: left out`); continue;
    }
    // so near the course its pad can't be graded (the course keeps its own height), on a slope: it would be half buried
    const nb = Math.min(...sp.map(([x, y]) => near(x, y, 30)?.[1] ?? 99)), zs = sp.map(([x, y]) => G0(x, y));
    if (nb < 24 && Math.max(...zs) - Math.min(...zs) > 1) { drop.add(i); notes.push(`a building on a steep slope by the course: left out`); }
  }
  if (v.blocks) v.blocks = B.filter((_, i) => !drop.has(i));
  let trees = 0;
  for (const [key, ts] of v.aTrees ?? []) {
    const keep = ts.filter((t) => {
      const n = near(t.x, t.y, 30);
      return !((n && n[1] < v.hwL[Math.min(v.lap - 1, Math.round(n[0]))] + 0.8) || (f && inPoly(f.top, t.x, t.y)) ||
        (v.blocks ?? []).some((b) => inPoly(b.pts, t.x, t.y)));
    });
    trees += ts.length - keep.length;
    if (keep.length < ts.length) v.aTrees.set(key, keep);
  }
  if (trees) notes.push(`${trees} trees on the course, the field or in a building: left out`);
  return notes;
}

/** cleanVenue() for the view, as it sets the venue up (chase.js) @param {View} v */
export function cleanVenueOf(v) { const near = courseIndex(v); return cleanVenue(v, near, groundOf(v, near)); }

/**
 * The ground graded as a site is: a level pad under each building (its footprint's middling height), banked
 * back to the land round it, and the land round the raised field kept at least a wall's height under its top,
 * so the field stands up on its wall all round (never cut into a slope). None of it touches the course, whose
 * height is the race's own. @param {View} v @param {ReturnType<typeof courseIndex>} near
 * @param {(x: number, y: number) => number} G0 @returns {{ G: (x: number, y: number) => number, pads: number[] }}
 */
function graded(v, near, G0) {
  const f = v.raised?.[0], BANK = 12, WALL_MIN = 1.2, { hwL, lap } = v;
  const blocks = (v.blocks ?? []).map((b) => {
    const pts = /** @type {[number, number][]} */ (b.pts), zs = samplePoly(pts).map(([x, y]) => G0(x, y)).sort((a, c) => a - c);
    const onField = f && pts.every(([x, y]) => inPoly(f.top, x, y));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { pts, ring: [...pts, pts[0]], pad: onField ? f.zTop : zs[Math.floor(zs.length / 2)],
      box: [Math.min(...xs) - BANK, Math.max(...xs) + BANK, Math.min(...ys) - BANK, Math.max(...ys) + BANK] };
  });
  const fRing = f ? [...f.top, f.top[0]] : [];
  /** @param {number} x @param {number} y */
  const G = (x, y) => {
    const g = G0(x, y), n = near(x, y, 30);
    const fade = n ? sstep((n[1] - hwL[Math.min(lap - 1, Math.round(n[0]))] - SHOULDER) / 4) : 1;
    if (!fade) return g;
    let to = g, bw = 0;
    for (const b of blocks) {
      if (x < b.box[0] || x > b.box[1] || y < b.box[2] || y > b.box[3]) continue;
      const dd = inPoly(b.pts, x, y) ? 0 : polyDist(b.ring, x, y), w = 1 - sstep(dd / BANK);
      if (w > bw) { bw = w; to = g + (b.pad - g) * w; }
    }
    if (f) {
      const dp = inPoly(f.top, x, y) ? 0 : polyDist(fRing, x, y), cap = f.zTop - WALL_MIN + 0.3 * Math.max(0, dp - 3);
      if (to > cap) to = cap;
    }
    return g + (to - g) * fade;
  };
  return { G, pads: blocks.map((b) => b.pad) };
}

/** smooth step 0..1 @param {number} t */
const sstep = (t) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/**
 * The one ground: the course's own height across it and a little past its edge, eased from there to the land.
 * @param {View} v @param {ReturnType<typeof courseIndex>} near
 */
function groundOf(v, near) {
  const T = /** @type {import('./aerialTerrain.js').Terrain} */ (v.terrain), { hwL, lap } = v;
  const zc = (/** @type {number} */ p) => { const i = Math.floor(p), f = p - i; return v.z(i) * (1 - f) + v.z(Math.min(lap - 1, i + 1)) * f; };
  const hwAt = (/** @type {number} */ p) => hwL[Math.min(lap - 1, Math.round(p))];
  // each stretch near by would have the ground level with it across it and eased to the land past its edge: where
  // two stretches come near each other, what each would have is weighed by how near it is (taken nearest only, the
  // ground between them folded in a sharp ridge or gully where the nearest changed)
  /** @param {number} x @param {number} y */
  return (x, y) => {
    const land = terrainZ(T, x, y);
    let s = 0, w = 0;
    for (const [p, d] of near.all(x, y, 48)) {
      const e = Math.max(0, d - hwAt(p) - SHOULDER), z = zc(p), k = 1 / (e * e + 1e-4);
      s += (z + (land - z) * sstep(e / EASE)) * k; w += k;
    }
    // far from the course (past 48 m) the land; between, eased to it so there is no step
    if (!w) return land;
    const zs = s / w, n = near(x, y, 48), far = n ? sstep((n[1] - 34) / 14) : 1;
    return zs + (land - zs) * far;
  };
}

/**
 * What the ground is at a map point, as a colour: the raised field's paint, the course's surface, else the map's.
 * @param {View} v @param {ReturnType<typeof courseIndex>} near
 */
function materialOf(v, near) {
  const aw = /** @type {import('./aerialWorld.js').AerialWorld} */ (v.scn?.aerial), tr = v.sc.track, { hwL, lap } = v;
  const rough = v.sc.theme.rough ?? LAND, f = v.raised?.[0];
  // the map's kind of ground, its cells' edges smoothed: each cell within a cell and a half counts, nearer more,
  // so a lawn's edge is the curve the map's squares stand for, not a staircase of them
  /** @param {number} x @param {number} y */
  const smoothKind = (x, y) => {
    if (!aw) return 'dry';
    const [fi, fj] = aw.frac(x, y), i0 = Math.floor(fi - 0.5), j0 = Math.floor(fj - 0.5);
    /** @type {Record<number, number>} */ const wt = {};
    let best = -1, bw = 0;
    for (let j = j0 - 1; j <= j0 + 2; j++) for (let i = i0 - 1; i <= i0 + 2; i++) {
      if (i < 0 || j < 0 || i >= aw.w || j >= aw.h) continue;
      const d = Math.hypot(i + 0.5 - fi, j + 0.5 - fj), k = Math.max(0, 1 - d / 1.6) ** 2;
      if (!k) continue;
      const c = aw.cells[j * aw.w + i], t = (wt[c] = (wt[c] ?? 0) + k);
      if (t > bw) { bw = t; best = c; }
    }
    return best < 0 ? 'dry' : GROUND_NAME[best] ?? 'dry';
  };
  /** @param {number} x @param {number} y */
  return (x, y) => {
    if (f && inPoly(f.top, x, y)) {
      if (inPoly(f.inner, x, y)) {
        const [a] = f.local(x, y);
        return rgb(Math.floor(a / 7) & 1 ? '#6fa241' : '#679a3c');
      }
      if (inPoly(f.outer, x, y)) return Math.abs(polyDist(f.lane, x, y)) < 0.12 ? rgb('#efe6d6') : rgb('#b9714c');
      return rgb('#7f9450');
    }
    const n = near(x, y, 30);
    if (n) {
      const p = Math.min(lap - 1, Math.round(n[0])), hw = hwL[p];
      if (n[1] <= hw) {
        const t = /** @type {keyof typeof COURSE_COL} */ (tr.terr[tr.idx(Math.min(tr.D - 1, p))] ?? 'grass');
        return rgb(COURSE_COL[t] ?? COURSE_COL.grass);
      }
      if (n[1] <= hw + 0.3) return rgb('#efeee8'); // its edge, a line, as a plan draws it
    }
    const g = smoothKind(x, y);
    return rgb((g === 'tree' ? '#7d7a4a' : GROUND_COL[g]) ?? rough);
  };
}

/** @param {number[][]} pts @param {number} x @param {number} y */
function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** the distance from a closed polyline @param {number[][]} pts @param {number} x @param {number} y */
function polyDist(pts, x, y) {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return best;
}

/** a convex polygon cut by the half plane n·p <= c (points as [x, y, z], z carried along) @param {V3[]} poly
 * @param {number} nx @param {number} ny @param {number} c @returns {V3[]} */
function clipHalf(poly, nx, ny, c) {
  /** @type {V3[]} */ const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

/**
 * A polygon with any of the given points that lie along its edges put in as corners of its own: a piece of ground
 * whose edge runs on past the field's corner meets there the wall and the next piece, which end at that corner.
 * @param {V3[]} poly @param {[number, number][]} pts @returns {V3[]}
 */
function withCorners(poly, pts) {
  /** @type {V3[]} */ const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    out.push(a);
    if (L2 < 1e-12) continue;
    const add = [];
    for (const [x, y] of pts) {
      const t = ((x - a[0]) * dx + (y - a[1]) * dy) / L2;
      if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      if (Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / Math.sqrt(L2) > 1e-6) continue;
      add.push([t, /** @type {V3} */ ([x, y, a[2] + (b[2] - a[2]) * t])]);
    }
    for (const [, p] of add.sort((m, n) => /** @type {number} */ (m[0]) - /** @type {number} */ (n[0]))) out.push(/** @type {V3} */ (p));
  }
  return out;
}

/** A growing list of triangles. */
class Mesh {
  constructor() { this.P = new Float32Array(9 * 4096); this.col = new Uint32Array(4096); this.id = new Uint32Array(4096); this.n = 0; }
  /** @param {V3} a @param {V3} b @param {V3} c @param {number} col @param {number} id */
  tri(a, b, c, col, id) {
    if (this.n === this.col.length) {
      const P = new Float32Array(this.P.length * 2); P.set(this.P); this.P = P;
      const C = new Uint32Array(this.col.length * 2); C.set(this.col); this.col = C;
      const I = new Uint32Array(this.id.length * 2); I.set(this.id); this.id = I;
    }
    this.P.set([...a, ...b, ...c], this.n * 9); this.col[this.n] = col; this.id[this.n] = id; this.n++;
  }
  /** a convex polygon, as a fan @param {V3[]} q @param {number} col @param {number} id */
  poly(q, col, id) { for (let i = 1; i + 1 < q.length; i++) this.tri(q[0], q[i], q[i + 1], col, id); }
  /**
   * A closed block: a footprint (any simple polygon) from z0 up to z1. @param {[number, number][]} pts
   * @param {number} z0 @param {number} z1 @param {number} col @param {number} id
   */
  prism(pts, z0, z1, col, id) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n], L = Math.hypot(bx - ax, by - ay) || 1;
      const lit = 0.86 + 0.14 * ((by - ay) * 0.6 - (bx - ax) * 0.8) / L; // each wall lit by which way it faces
      this.poly([[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]], scale(col, lit), id);
    }
    for (const [a, b, c] of earcut(pts)) {
      this.tri([...pts[a], z1], [...pts[b], z1], [...pts[c], z1], scale(col, 1.06), id);
      this.tri([...pts[a], z0], [...pts[c], z0], [...pts[b], z0], col, id);
    }
  }
}

/** a simple polygon's triangles, by ear clipping @param {[number, number][]} pts @returns {[number, number, number][]} */
function earcut(pts) {
  const n = pts.length, idx = [...Array(n).keys()], out = /** @type {[number, number, number][]} */ ([]);
  let area = 0;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area < 0) idx.reverse();
  const cross = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) =>
    (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
      if (cross(a, b, c) <= 1e-9) continue;
      let ear = true;
      for (const q of idx) {
        if (q === a || q === b || q === c) continue;
        if (cross(a, b, q) >= 0 && cross(b, c, q) >= 0 && cross(c, a, q) >= 0) { ear = false; break; }
      }
      if (!ear) continue;
      out.push([a, b, c]); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}

/**
 * The venue's model. @param {View} v @returns {Model}
 */
export function buildVenueModel(v) {
  const T = /** @type {import('./aerialTerrain.js').Terrain} */ (v.terrain), near = courseIndex(v), G0 = groundOf(v, near);
  const notes = cleanVenue(v, near, G0);
  const { G, pads } = graded(v, near, G0);
  const M = new Mesh(), closed = new Set(), issues = /** @type {string[]} */ ([...notes]), parts = /** @type {Record<string, number>} */ ({});
  const count = (/** @type {string} */ k, /** @type {number} */ n0) => { parts[k] = M.n - n0; };
  // the ground, on a grid over the land's whole extent
  const x0 = T.x0, y0 = T.y0, nx = Math.floor((T.nx * T.C) / STEP), ny = Math.floor((T.ny * T.C) / STEP), N = nx + 1;
  const Z = new Float64Array(N * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) Z[j * N + i] = G(x0 + i * STEP, y0 + j * STEP);
  const f = v.raised?.[0];
  // the raised field's top, its corners counter-clockwise
  const top = f ? /** @type {[number, number][]} */ (f.top.map((p) => [p[0], p[1]])) : [];
  if (top.length) {
    let a = 0;
    for (let i = 0; i < top.length; i++) { const p = top[i], q = top[(i + 1) % top.length]; a += p[0] * q[1] - q[0] * p[1]; }
    if (a < 0) top.reverse();
  }
  // each edge of it as a half plane: outward normal and offset
  const halves = top.map(([ax, ay], i) => {
    const [bx, by] = top[(i + 1) % top.length], L = Math.hypot(bx - ax, by - ay), nxo = (by - ay) / L, nyo = -(bx - ax) / L;
    return [nxo, nyo, nxo * ax + nyo * ay];
  });
  const tb = top.length ? [Math.min(...top.map((p) => p[0])), Math.max(...top.map((p) => p[0])), Math.min(...top.map((p) => p[1])),
    Math.max(...top.map((p) => p[1]))] : [0, -1, 0, -1];
  const zTop = f?.zTop ?? 0, GROUND = 0, FIELD_TOP = 1, WALL = 2, SKIRT_ID = 3;
  const wallCol = rgb('#b9b2a3');
  let n0 = M.n;
  // near the field each triangle is cut in two passes: first into its pieces (outside each edge of the field, and
  // inside it), then each piece given the points its neighbours' cuts made along their shared edges, so no piece
  // has an edge that runs past a corner of the one beside it (a crack, however thin, is a gap in the shell)
  const PAD = 3 * STEP, cand = (/** @type {number[]} */ xs, /** @type {number[]} */ ys) =>
    !(Math.max(...xs) < tb[0] - PAD || Math.min(...xs) > tb[1] + PAD || Math.max(...ys) < tb[2] - PAD || Math.min(...ys) > tb[3] + PAD);
  /** @type {V3[][]} */ const pieces = [];
  /** @type {Map<number, V3[]>} */ const marks = new Map();
  const hk = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / 4) * 65536 + Math.floor(y / 4);
  const mark = (/** @type {V3} */ p) => { const k = hk(p[0], p[1]); let c = marks.get(k); if (!c) marks.set(k, (c = [])); c.push(p); };
  /** one triangle of the ground, the field's top cut out of it and its wall put in @param {V3} a @param {V3} b @param {V3} c */
  const groundTri = (a, b, c) => {
    if (!cand([a[0], b[0], c[0]], [a[1], b[1], c[1]])) { M.tri(a, b, c, 0, GROUND); return; }
    let rem = /** @type {V3[]} */ ([a, b, c]);
    const outs = [];
    for (const [hx, hy, hc] of halves) {
      if (rem.length < 3) break;
      const out = clipHalf(rem, -hx, -hy, -hc); // the part outside this edge
      if (out.length >= 3) outs.push(out);
      rem = clipHalf(rem, hx, hy, hc);
    }
    if (rem.length < 3) { pieces.push([a, b, c]); return; } // clear of the field: whole
    for (const o of outs) { pieces.push(o); for (const p of o) mark(p); }
    for (const p of rem) mark(p);
    // inside: the field's top, and the wall under each stretch of its edge
    M.poly(rem.map((p) => /** @type {V3} */ ([p[0], p[1], zTop])), 0, FIELD_TOP);
    for (let i = 0; i < rem.length; i++) {
      const p = rem[i], q = rem[(i + 1) % rem.length];
      const on = halves.some(([hx, hy, hc]) => Math.abs(hx * p[0] + hy * p[1] - hc) < 1e-6 && Math.abs(hx * q[0] + hy * q[1] - hc) < 1e-6);
      if (!on || (p[0] === q[0] && p[1] === q[1])) continue;
      // facing out: down the wall from q's top to p's foot (the ground beside has p then q)
      M.poly([[q[0], q[1], q[2]], [p[0], p[1], p[2]], [p[0], p[1], zTop], [q[0], q[1], zTop]], wallCol, WALL);
      lowWall = Math.max(lowWall, p[2] - zTop);
    }
  };
  let lowWall = -Infinity;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const xa = x0 + i * STEP, ya = y0 + j * STEP, xb = xa + STEP, yb = ya + STEP;
    const p00 = /** @type {V3} */ ([xa, ya, Z[j * N + i]]), p10 = /** @type {V3} */ ([xb, ya, Z[j * N + i + 1]]);
    const p01 = /** @type {V3} */ ([xa, yb, Z[(j + 1) * N + i]]), p11 = /** @type {V3} */ ([xb, yb, Z[(j + 1) * N + i + 1]]);
    if ((i + j) & 1) { groundTri(p00, p10, p11); groundTri(p00, p11, p01); } else { groundTri(p00, p10, p01); groundTri(p10, p11, p01); }
  }
  for (const pc of pieces) {
    const xs = pc.map((p) => p[0]), ys = pc.map((p) => p[1]), near2 = [];
    for (let x = Math.floor(Math.min(...xs) / 4) - 1; x <= Math.floor(Math.max(...xs) / 4) + 1; x++) {
      for (let y = Math.floor(Math.min(...ys) / 4) - 1; y <= Math.floor(Math.max(...ys) / 4) + 1; y++) near2.push(...marks.get(x * 65536 + y) ?? []);
    }
    const q = withCorners(pc, /** @type {[number, number][]} */ (near2.map((p) => [p[0], p[1]])));
    if (q.length === 3) M.tri(q[0], q[1], q[2], 0, GROUND);
    else { // round its middle: a fan from a corner makes slivers of no area along an edge with points on it
      const m = /** @type {V3} */ ([0, 1, 2].map((e) => q.reduce((t, p) => t + p[e], 0) / q.length));
      for (let i = 0; i < q.length; i++) M.tri(m, q[i], q[(i + 1) % q.length], 0, GROUND);
    }
  }
  if (lowWall > 0) issues.push(`raised field: the land stands up to ${lowWall.toFixed(1)} m over its top along part of its edge`);
  count('ground and field', n0);
  // the skirt round the edge and the base under it: a closed slab, as a model of a site is
  n0 = M.n;
  let zMin = Infinity;
  for (let k = 0; k < Z.length; k++) zMin = Math.min(zMin, Z[k]);
  const zb = zMin - 25, sk = rgb(SKIRT);
  /** @param {number} i @param {number} j */
  const gp = (i, j) => /** @type {V3} */ ([x0 + i * STEP, y0 + j * STEP, Z[j * N + i]]);
  const ring = /** @type {[number, number][]} */ ([]);
  for (let i = 0; i < nx; i++) ring.push([i, 0]);
  for (let j = 0; j < ny; j++) ring.push([nx, j]);
  for (let i = nx; i > 0; i--) ring.push([i, ny]);
  for (let j = ny; j > 0; j--) ring.push([0, j]);
  for (let k = 0; k < ring.length; k++) {
    const p = gp(...ring[k]), q = gp(...ring[(k + 1) % ring.length]);
    M.poly([q, p, [p[0], p[1], zb], [q[0], q[1], zb]], sk, SKIRT_ID);
  }
  // the base: one fan from its middle (it meets every skirt panel's foot)
  const mid = /** @type {V3} */ ([x0 + (nx * STEP) / 2, y0 + (ny * STEP) / 2, zb]);
  for (let k = 0; k < ring.length; k++) {
    const p = gp(...ring[k]), q = gp(...ring[(k + 1) % ring.length]);
    M.tri(mid, [q[0], q[1], zb], [p[0], p[1], zb], rgb(BASE), SKIRT_ID);
  }
  count('skirt and base', n0);
  const solid = M.n;
  // the buildings: closed blocks, set into the ground under their lowest corner
  n0 = M.n;
  let id = 10;
  for (const [bi, b] of (v.blocks ?? []).entries()) {
    let gMin = Infinity, gMax = -Infinity;
    const pts = /** @type {[number, number][]} */ (b.pts), pad = pads[bi];
    for (const [x, y] of samplePoly(pts)) { const g = G(x, y); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); }
    // on its pad: the ground graded level under it (graded()), the block set half a metre into it
    const z0 = gMin - 0.5, z1 = pad + b.h;
    if (gMax - gMin > 0.5) issues.push(`building ${id}: the ground under it is ${(gMax - gMin).toFixed(1)} m out of level (the course too near to grade it)`);
    closed.add(id);
    M.prism(pts, z0, z1, rgb('#a9a59b'), id++);
  }
  count('buildings', n0);
  // the course's own structures (fences, walls, the garage, the stands, the bridge, the towers), on the ground
  n0 = M.n;
  if (v.sc.course.id === 'mtsac') {
    for (const part of mtsacGeometry(v)) {
      if (part.box) { // a post, a pier, a mast: a closed block from the ground (or h0 over it) to h
        const gs = part.box.map(([x, y]) => G(x, y)), g = gs.reduce((a, b) => a + b, 0) / gs.length;
        M.prism(part.box, part.h0 > 0 ? g + part.h0 : Math.min(...gs) - 0.3, g + part.h, rgb(part.col), id);
        closed.add(id);
      } else {
        // a face: each corner its height over the ground where it stands, its foot a little into it
        M.poly(part.pts.map(([x, y, h]) => /** @type {V3} */ ([x, y, (h <= 0.001 ? -0.3 : h) + G(x, y)])), rgb(part.col), id);
      }
      id++;
    }
  }
  count('course structures', n0);
  // the trees: a trunk and a crown, on the ground where they stand
  n0 = M.n;
  for (const ts of v.aTrees?.values() ?? []) for (const t of ts) {
    const z = G(t.x, t.y), r = Math.max(0.12, t.h * 0.03), cr = t.h * 0.32;
    M.prism([[t.x - r, t.y - r], [t.x + r, t.y - r], [t.x + r, t.y + r], [t.x - r, t.y + r]], z - 0.3, z + t.h * 0.45, rgb('#5a4630'), id);
    closed.add(id); id++; // the trunk, then the crown: each closed
    const zc = z + t.h * 0.62, ring6 = [...Array(6).keys()].map((k) => /** @type {V3} */ ([t.x + cr * Math.cos(k * Math.PI / 3 + t.v),
      t.y + cr * Math.sin(k * Math.PI / 3 + t.v), zc]));
    const green = rgb(['#4d6a32', '#56713a', '#46602c'][t.v % 3]);
    for (let k = 0; k < 6; k++) {
      const a = ring6[k], b = ring6[(k + 1) % 6];
      M.tri(a, b, [t.x, t.y, z + t.h], scale(green, 1.08), id);
      M.tri(b, a, [t.x, t.y, z + t.h * 0.42], scale(green, 0.82), id);
    }
    closed.add(id); id++;
  }
  count('trees', n0);
  checkOverlaps(v, near, f, issues);
  let zx = -Infinity;
  for (let k = 0; k < Z.length; k++) zx = Math.max(zx, Z[k]);
  return { P: M.P.subarray(0, M.n * 9), col: M.col.subarray(0, M.n), id: M.id.subarray(0, M.n), n: M.n, solid, G,
    closed, matAt: materialOf(v, near), box: [x0, y0, zb, x0 + nx * STEP, y0 + ny * STEP, zx], parts, issues };
}

/** points over a polygon: its corners and a grid inside it @param {[number, number][]} pts */
function samplePoly(pts) {
  const out = [...pts], xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  for (let x = a; x <= b; x += 2) for (let y = c; y <= d; y += 2) if (inPoly(pts, x, y)) out.push([x, y]);
  return out;
}

/** the things that stand in one another's way: buildings over the course, the field or each other
 * @param {View} v @param {ReturnType<typeof courseIndex>} near @param {any} f @param {string[]} issues */
function checkOverlaps(v, near, f, issues) {
  const B = v.blocks ?? [];
  B.forEach((b, i) => {
    for (const [x, y] of samplePoly(b.pts)) {
      const n = near(x, y, 30);
      if (n && n[1] < v.hwL[Math.min(v.lap - 1, Math.round(n[0]))]) { issues.push(`building ${i + 10} stands on the course`); break; }
    }
    if (f && samplePoly(b.pts).some(([x, y]) => inPoly(f.top, x, y)) && !b.pts.every(([x, y]) => inPoly(f.top, x, y))) {
      issues.push(`building ${i + 10} stands half on the raised field`);
    }
    for (let k = i + 1; k < B.length; k++) {
      if (samplePoly(b.pts).some(([x, y]) => inPoly(B[k].pts, x, y))) issues.push(`buildings ${i + 10} and ${k + 10} overlap`);
    }
  });
  if (f) {
    for (let p = 0; p < v.lap; p += 2) {
      for (const o of [-1, 0, 1]) {
        const [x, y] = v.side(v.at(p), o * v.hwL[p]);
        if (inPoly(f.top, x, y)) { issues.push(`the course runs over the raised field at ${p} m`); p = v.lap; break; }
      }
    }
  }
}

/**
 * Every edge of the closed shell (the ground, the field, the skirt and base) and of each building and tree,
 * counted: in a closed surface each is shared by exactly two faces. One used once is a hole's or a gap's
 * edge; three or more, faces overlapping. @param {Model} m
 * @returns {{ edges: number, open: number, over: number, where: number[][] }}
 */
export function checkModel(m) {
  const key = (/** @type {number} */ k) => `${Math.round(m.P[k] * 1000)},${Math.round(m.P[k + 1] * 1000)},${Math.round(m.P[k + 2] * 1000)}`;
  /** @type {Map<string, number>} */ const E = new Map();
  let edges = 0;
  for (let t = 0; t < m.n; t++) {
    if (t >= m.solid && !m.closed.has(m.id[t])) continue; // an open face (a fence's rail): not a solid
    const ks = [key(t * 9), key(t * 9 + 3), key(t * 9 + 6)];
    if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue; // no area: no edge of anything
    for (let e = 0; e < 3; e++) {
      const a = ks[e], b = ks[(e + 1) % 3], k = `${m.id[t]}|${a < b ? `${a}|${b}` : `${b}|${a}`}`;
      E.set(k, (E.get(k) ?? 0) + 1);
    }
  }
  // the shell's parts share edges with one another (the wall with the ground and the top): one key space for them
  /** @type {Map<string, number>} */ const shell = new Map();
  for (const [k, c] of E) {
    const [i, ...rest] = k.split('|'), kk = +i < 10 ? `S|${rest.join('|')}` : k;
    shell.set(kk, (shell.get(kk) ?? 0) + c);
  }
  let open = 0, over = 0;
  const where = /** @type {number[][]} */ ([]);
  for (const [k, c] of shell) {
    edges++;
    if (c === 2) continue;
    if (c < 2) open++; else over++;
    if (where.length < 20) where.push(k.split('|')[1].split(',').map((s) => +s / 1000));
  }
  return { edges, open, over, where };
}
