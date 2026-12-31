// A player's own course: what is kept of one (a small plain object, the doc), what may be in it, and the course the game races
// made from it, the same kind of object as the real ones (js/data/xcCourses.js). Its land, trees, water and buildings are made
// from the same doc by render/ownLand.js. Kept in the browser by ownStore.js, sent to a friend by ownCode.js, drawn by ui/creator.js.
// No page is needed here (no DOM): the view's own worker makes a course again from its doc.

import { clamp, hashStr } from '../util.js';
import { CLIMATE_AT } from '../data/climate.js';
import { ROUTES } from '../data/routes.js';
import { VENUE_WIND } from '../data/courses.js';
import { SEASON } from '../sim/weather.js';
import { placeName, placeNo } from '../data/places.js';
import { LOOKS, SEASONS, climateOf, themeOf } from './ownLooks.js';
import { okName, shownName } from './okName.js';

/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../sim/types.js').Terrain} Terrain */
/**
 * All places in meters on a square of land LAND wide, x east, y south.
 * pts: the points the line goes through: x, y, the ground (SURFACES) and the width (WIDTHS) of the stretch after it
 * loop: the line closes; laps: how many times around, unless dist (m) says how far; fin: where the finish is, in points along the line (3.5: halfway from the fourth to the fifth)
 * hills: x, y, how far out it goes, how high (below 0: a hollow); roll: how much the land rolls by itself (0 to 3), its own way by seed
 * woods: x, y, how far out; trees: x, y; ponds: x, y, how far out, how long for its width (1 to 3), which way (degrees)
 * blds: x, y, which (BUILDINGS), which way (degrees); fences: x, y, x, y, which (FENCES); mud: how soft the ground is (GOING)
 * jumps: x, y, which (JUMPS), across the line where it's nearest; props: x, y, which (PROPS), which way (degrees); areas: x, y, how far out, the ground there (AREAS)
 * cuts: other ways around a lap: the ground (SURFACES), the width (WIDTHS), then x, y of each of its points, the first and last on the line where it is nearest to them
 * order: which way each lap goes, first to last: 0 the whole line, 1 the first of the cuts, and so on; none: laps of the whole line
 * names: x, y, what the maker calls the line there
 * loc: the state or country it is in (data/places.js), where its maker said. It is in no way the course itself: its id and its times go by all the rest
 * @typedef {{ v: 1, name: string, look: string, season: string, mud: number, seed: number, roll: number, loop: boolean, laps: number, dist: number, fin: number,
 *   pts: number[][], hills: number[][], woods: number[][], trees: number[][], ponds: number[][], blds: number[][], fences: number[][],
 *   jumps: number[][], props: number[][], areas: number[][], cuts: number[][], order: number[], names: [number, number, string][], loc?: string }} OwnDoc
 */

export const LAND = 1600;
/** how near the edge of the land the line may go (m) */ const EDGE = 40;
/** @type {{ k: Terrain, label: string, col: string }[]} */
export const SURFACES = [{ k: 'grass', label: 'Grass', col: '#7fae4a' }, { k: 'dirt', label: 'Dirt', col: '#a87a4c' }, { k: 'gravel', label: 'Gravel', col: '#b9b2a3' },
  { k: 'sand', label: 'Sand', col: '#e2cb95' }, { k: 'paved', label: 'Paved', col: '#77797d' }, { k: 'mud', label: 'Mud', col: '#5b4330' }];
export const WIDTHS = [{ label: 'Narrow', w: 6 }, { label: 'Normal', w: 10 }, { label: 'Wide', w: 16 }];
/** w along, d across, h high; look: how it is drawn (chaseRoads.js lookOf: roof, wall, use, levels, shape) */
export const BUILDINGS = [
  { label: 'Barn', w: 24, d: 13, h: 8.5, look: 1 | (6 << 5) | (1 << 8) | (2 << 17) },
  { label: 'House', w: 12, d: 9, h: 7, look: 2 | (2 << 5) | (2 << 12) },
  { label: 'School', w: 58, d: 20, h: 7.5, look: 12 | (1 << 5) | (3 << 8) | (2 << 12) | (1 << 17) },
  { label: 'Church', w: 24, d: 11, h: 9, look: 1 | (2 << 5) | (4 << 8) | (2 << 17) },
  { label: 'Shed', w: 7, d: 5, h: 3.4, look: 3 | (5 << 5) | (1 << 8) },
];
/** as js/render/fences.js has them */
export const FENCES = [{ label: 'Rail fence', k: 'r', h: 1.3 }, { label: 'Hedge', k: 'h', h: 1.5 }, { label: 'Stone wall', k: 'w', h: 1.1 }, { label: 'Chain-link', k: 'c', h: 1.8 }];
/** what is jumped or run through. w: how long it is along the line (m) @type {{ label: string, k: 'hay' | 'log' | 'pond' | 'creek' | 'pit', w: number }[]} */
export const JUMPS = [{ label: 'Hay bales', k: 'hay', w: 1 }, { label: 'Log', k: 'log', w: 1 }, { label: 'Little pond', k: 'pond', w: 3 }, { label: 'Creek', k: 'creek', w: 12 }, { label: 'Mud pit', k: 'pit', w: 12 }];
/** What stands about. k: how it is drawn (render/ownProps.js), or a letter of what maps have (render/yard.js); r: how far from its middle it reaches (m); set: which row of the list it's in
 * @type {{ label: string, k: string, r: number, set: 'race' | 'farm' | 'park' }[]} */
export const PROPS = [{ label: 'Fans', k: 'fans', r: 3, set: 'race' }, { label: 'Team tent', k: 'tent', r: 2.6, set: 'race' }, { label: 'Flag', k: 'flag', r: 0.5, set: 'race' }, { label: 'Banner', k: 'banner', r: 2.6, set: 'race' }, { label: 'Stand', k: 'stand', r: 7, set: 'race' },
  { label: 'Toilets', k: 'loos', r: 3, set: 'race' }, { label: 'Bus', k: 'bus', r: 6, set: 'race' }, { label: 'Car', k: 'C', r: 2.6, set: 'race' }, { label: 'Hay stack', k: 'stack', r: 2.4, set: 'farm' }, { label: 'Tractor', k: 'tractor', r: 2.6, set: 'farm' },
  { label: 'Windmill', k: 'windmill', r: 5, set: 'farm' }, { label: 'Silo', k: 'silo', r: 3, set: 'farm' }, { label: 'Scarecrow', k: 'scarecrow', r: 0.8, set: 'farm' }, { label: 'Pumpkins', k: 'pumpkins', r: 2, set: 'farm' }, { label: 'Log pile', k: 'logs', r: 2.4, set: 'farm' },
  { label: 'Boulder', k: 'rock', r: 1.8, set: 'park' }, { label: 'Picnic table', k: 'table', r: 1.2, set: 'park' }, { label: 'Lamp', k: 'l', r: 0.5, set: 'park' }, { label: 'Playground', k: 'Y', r: 7, set: 'park' }, { label: 'Soccer goal', k: 'K', r: 4, set: 'park' }, { label: 'Fountain', k: 'fountain', r: 3, set: 'park' }];
/** what the land itself can be off the line. lay: how it is laid (render/mapped.js), col: its color
 * @type {{ label: string, lay: number, col: string }[]} */
export const AREAS = [{ label: 'Mowed', lay: 2, col: '#79a848' }, { label: 'Long grass', lay: 2, col: '#a59a55' }, { label: 'Dirt', lay: 1, col: '#96714a' }, { label: 'Sand', lay: 1, col: '#dcc48c' }, { label: 'Gravel', lay: 1, col: '#a9a294' }, { label: 'Paved', lay: 0, col: '#6d6f73' }, { label: 'Plowed', lay: 1, col: '#6b4c33' }, { label: 'Flowers', lay: 2, col: '#7f9a4c' }];
export const GOING = [{ label: 'Firm', mud: 0.05 }, { label: 'Normal', mud: 0.25 }, { label: 'Soft', mud: 0.5 }, { label: 'Heavy', mud: 0.85 }];
export const ROLLS = ['Flat', 'Gentle', 'Rolling', 'Hilly'];
/** the most of each; race and lap in meters */
export const LIMITS = { pts: 90, hills: 120, woods: 250, trees: 400, ponds: 15, blds: 30, fences: 60, jumps: 20, props: 250, areas: 60, cuts: 3, via: 14, names: 12, laps: 20, race: [1000, 16000], lap: [250, 12000] };
/** how high a hill may be for how far out it goes: about one in four at its steepest */
export const HIGH = 0.17;

// ---------------------------------------------------------------- what may be in one
const num = (/** @type {unknown} */ x, /** @type {number} */ a, /** @type {number} */ b, d = a) => { const n = typeof x === 'number' && Number.isFinite(x) ? x : d; return clamp(n, a, b); };
const int = (/** @type {unknown} */ x, /** @type {number} */ a, /** @type {number} */ b, d = a) => Math.round(num(x, a, b, d));
/** to a quarter of a meter, as a shared one has it @param {unknown} x */
const at = (x, m = 0) => Math.round(num(x, m, LAND - m, LAND / 2) * 4) / 4;
/** @param {unknown} l @param {number} most @returns {any[][]} */
const rows = (l, most) => (Array.isArray(l) ? l.filter(Array.isArray).slice(0, most) : []);
/** a name others may see @param {unknown} s */
export const cleanName = (s, or = 'My course') => { const n = shownName(s); return n && okName(n) ? n : or; };

/** Whatever was kept or sent, as a course can have it; null: no course at all. @param {any} o @returns {OwnDoc | null} */
export function cleanDoc(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.pts)) return null;
  const pts = rows(o.pts, LIMITS.pts).map((p) => [at(p[0], EDGE), at(p[1], EDGE), int(p[2], 0, SURFACES.length - 1), int(p[3], 0, WIDTHS.length - 1, 1)])
    .filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1);
  const cuts = o.loop === false ? [] : rows(o.cuts, LIMITS.cuts).filter((c) => c.length >= 6).map((c) => [int(c[0], 0, SURFACES.length - 1), int(c[1], 0, WIDTHS.length - 1, 1), ...c.slice(2, 2 + 2 * LIMITS.via).slice(0, (c.length - 2) & ~1).map((v) => at(v, EDGE))]);
  const loop = o.loop !== false, ends = pts.length - (loop ? 0 : 1);
  return {
    v: 1, name: cleanName(o.name), look: Object.hasOwn(LOOKS, String(o.look)) ? String(o.look) : 'midwest', season: Object.hasOwn(SEASONS, String(o.season)) ? String(o.season) : 'fall',
    mud: int(o.mud, 0, GOING.length - 1, 1), seed: int(o.seed, 0, 65535), roll: int(o.roll, 0, ROLLS.length - 1), loop,
    laps: int(o.laps, 1, LIMITS.laps), dist: o.dist && loop ? int(o.dist, LIMITS.race[0], LIMITS.race[1]) : 0, fin: loop ? Math.round(num(o.fin, 0, Math.max(0, ends - 0.01), 0) * 100) / 100 : 0,
    pts,
    hills: rows(o.hills, LIMITS.hills).map((h) => { const r = int(h[2], 40, 450, 150), top = Math.round(r * HIGH); return [int(h[0], 0, LAND), int(h[1], 0, LAND), r, int(h[3], -top, top)]; }),
    woods: rows(o.woods, LIMITS.woods).map((w) => [int(w[0], 0, LAND), int(w[1], 0, LAND), int(w[2], 15, 160, 45)]),
    trees: rows(o.trees, LIMITS.trees).map((t) => [int(t[0], 0, LAND), int(t[1], 0, LAND)]),
    ponds: rows(o.ponds, LIMITS.ponds).map((p) => [int(p[0], 0, LAND), int(p[1], 0, LAND), int(p[2], 12, 160, 40), Math.round(num(p[3], 1, 3, 1.3) * 10) / 10, int(p[4], 0, 179)]),
    blds: rows(o.blds, LIMITS.blds).map((b) => [int(b[0], 0, LAND), int(b[1], 0, LAND), int(b[2], 0, BUILDINGS.length - 1), int(b[3], 0, 179)]),
    jumps: rows(o.jumps, LIMITS.jumps).map((j) => [int(j[0], 0, LAND), int(j[1], 0, LAND), int(j[2], 0, JUMPS.length - 1)]),
    props: rows(o.props, LIMITS.props).map((p) => [int(p[0], 0, LAND), int(p[1], 0, LAND), int(p[2], 0, PROPS.length - 1), int(p[3], 0, 359)]),
    areas: rows(o.areas, LIMITS.areas).map((a) => [int(a[0], 0, LAND), int(a[1], 0, LAND), int(a[2], 8, 160, 30), int(a[3], 0, AREAS.length - 1)]),
    cuts, order: loop && cuts.length && Array.isArray(o.order) ? tidyOrder(o.order.slice(0, LIMITS.laps).map((/** @type {unknown} */ k) => int(k, 0, cuts.length))) : [],
    names: rows(o.names, LIMITS.names).map((n) => /** @type {[number, number, string]} */ ([int(n[0], 0, LAND), int(n[1], 0, LAND), cleanName(String(n[2] ?? '').slice(0, 20), '')])).filter((n) => n[2]),
    fences: rows(o.fences, LIMITS.fences).map((f) => [int(f[0], 0, LAND), int(f[1], 0, LAND), int(f[2], 0, LAND), int(f[3], 0, LAND), int(f[4], 0, FENCES.length - 1)]),
    ...(placeNo(o.loc) >= 0 ? { loc: String(o.loc) } : {}),
  };
}
/** laps all of the whole line are no order at all @param {number[]} l */
const tidyOrder = (l) => (l.some((k) => k) ? l : []);
/** an empty piece of land @returns {OwnDoc} */
export const blankDoc = () => /** @type {OwnDoc} */ (cleanDoc({ pts: [], loop: false, roll: 1, seed: 1 }));

// ---------------------------------------------------------------- the line
/** a point of the line as drawn every STEP meters */ export const STEP = 2;
/** no bend tighter than this (m), by how wide it is there: tighter corners are rounded, as far as they can be */
const tightest = (/** @type {number} */ w) => 5 + w * 0.45;
/**
 * The line smoothed: a point every STEP m or so (n of them), x, y, how far along (d), which point of the doc's it is past (u), how wide, its ground.
 * r: the radius of the bend there. len: its length. loop: the last is a step before the first.
 * @typedef {{ n: number, X: Float64Array, Y: Float64Array, d: Float64Array, u: Float64Array, w: Float64Array, terr: Uint8Array, r: Float64Array, len: number, loop: boolean }} Line
 */
/** @type {WeakMap<object, Line | null>} */ const lines = new WeakMap();
/** @param {OwnDoc} doc @returns {Line | null} null: too few points for a line */
export function lineOf(doc) {
  let l = lines.get(doc);
  if (l === undefined) lines.set(doc, (l = makeLine(doc)));
  return l;
}
/** three averages over r points each way: around a loop, or held at a line's ends @param {Float64Array} v @param {number} r @param {boolean} loop */
function soften(v, r, loop) {
  const n = v.length, get = loop ? (/** @type {number} */ i) => v[((i % n) + n) % n] : (/** @type {number} */ i) => (i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]);
  for (let it = 0; it < 3; it++) {
    const out = new Float64Array(n); let s = 0;
    for (let i = -r; i <= r; i++) s += get(i);
    for (let i = 0; i < n; i++) { out[i] = s / (2 * r + 1); s += get(i + r + 1) - get(i - r); }
    v.set(out);
  }
}
/** the bends' radii @param {Float64Array} X @param {Float64Array} Y @param {boolean} loop @param {Float64Array} r put in here */
function radii(X, Y, loop, r) {
  const n = X.length, k = 3;
  for (let i = 0; i < n; i++) {
    const a = loop ? (i - k + n) % n : i - k, b = loop ? (i + k) % n : i + k;
    if (a < 0 || b >= n) { r[i] = 1e6; continue; }
    const ax = X[i] - X[a], ay = Y[i] - Y[a], bx = X[b] - X[i], by = Y[b] - Y[i], cx = X[b] - X[a], cy = Y[b] - Y[a], cr = Math.abs(ax * by - ay * bx);
    r[i] = cr < 1e-9 ? 1e6 : (Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(cx, cy)) / (2 * cr);
    if (ax * bx + ay * by < 0) r[i] = Math.min(r[i], 1); // (turned right back)
  }
}
/** @param {{ pts: number[][], loop: boolean }} doc @returns {Line | null} */
function makeLine({ pts, loop }) {
  const m = pts.length;
  if (m < (loop ? 3 : 2)) return null;
  const P = (/** @type {number} */ i) => pts[loop ? (i + m) % m : clamp(i, 0, m - 1)], segs = loop ? m : m - 1;
  // a curve through them that keeps to the points however uneven they are (Catmull-Rom, its speed by the root of the gaps)
  /** @type {number[]} */ const x = [], y = [], u = [];
  for (let i = 0; i < segs; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)], g = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.max(0.5, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
    const t01 = g(p0, p1), t12 = g(p1, p2), t23 = g(p2, p3), q = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STEP));
    const slope = (/** @type {number} */ j) => [p2[j] - p1[j] + t12 * ((p1[j] - p0[j]) / t01 - (p2[j] - p0[j]) / (t01 + t12)), p2[j] - p1[j] + t12 * ((p3[j] - p2[j]) / t23 - (p3[j] - p1[j]) / (t12 + t23))];
    const [sx, sy] = [slope(0), slope(1)];
    for (let k = 0; k < q; k++) {
      const t = k / q, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, 3 * t2 - 2 * t3, t3 - t2];
      x.push(h[0] * p1[0] + h[1] * sx[0] + h[2] * p2[0] + h[3] * sx[1]); y.push(h[0] * p1[1] + h[1] * sy[0] + h[2] * p2[1] + h[3] * sy[1]); u.push(i + t);
    }
  }
  x.push(loop ? x[0] : pts[m - 1][0]); y.push(loop ? y[0] : pts[m - 1][1]); u.push(segs);
  let c = even(x, y, u, loop);
  if (!c) return null;
  soften(c.X, 2, loop); soften(c.Y, 2, loop);
  const n = c.X.length, w = new Float64Array(n), r = new Float64Array(n), wide = (/** @type {number} */ q) => WIDTHS[pts[Math.min(m - 1, Math.floor(q))][3]].w;
  for (let i = 0; i < n; i++) w[i] = wide(c.u[i]);
  // corners too tight rounded, a little at a time, where they are
  for (let it = 0; it < 90; it++) {
    radii(c.X, c.Y, loop, r);
    const soft = new Uint8Array(n); let any = false;
    for (let i = 0; i < n; i++) if (r[i] < tightest(w[i])) { any = true; for (let j = -7; j <= 7; j++) { const k = loop ? (i + j + n) % n : i + j; if (k > 0 && k < n - (loop ? 0 : 1)) soft[k] = 1; else if (loop && k === 0) soft[0] = 1; } }
    if (!any) break;
    for (const V of [c.X, c.Y]) for (let pass = 0; pass < 4; pass++) { const o = V.slice(); for (let i = 0; i < n; i++) if (soft[i]) V[i] = (o[(i - 1 + n) % n] + 2 * o[i] + o[(i + 1) % n]) / 4; }
  }
  c = even([...c.X, ...(loop ? [c.X[0]] : [])], [...c.Y, ...(loop ? [c.Y[0]] : [])], [...c.u, ...(loop ? [segs] : [])], loop);
  if (!c) return null;
  const N = c.X.length, R = new Float64Array(N), W = new Float64Array(N), terr = new Uint8Array(N);
  radii(c.X, c.Y, loop, R);
  for (let i = 0; i < N; i++) { W[i] = wide(c.u[i]); terr[i] = pts[Math.min(m - 1, Math.floor(c.u[i]))][2]; }
  return { n: N, ...c, w: W, terr, r: R, loop };
}
/** the line's points evenly spaced @param {ArrayLike<number>} x @param {ArrayLike<number>} y @param {ArrayLike<number>} u @param {boolean} loop */
function even(x, y, u, loop) {
  const m = x.length, L = new Float64Array(m);
  for (let i = 1; i < m; i++) L[i] = L[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  const len = L[m - 1], n = Math.round(len / STEP);
  if (!(n > 12)) return null;
  const N = loop ? n : n + 1, [X, Y, d, U] = [0, 0, 0, 0].map(() => new Float64Array(N));
  for (let i = 0, j = 0; i < N; i++) {
    const t = (i / n) * len;
    while (j < m - 2 && L[j + 1] < t) j++;
    const f = clamp((t - L[j]) / Math.max(1e-9, L[j + 1] - L[j]), 0, 1);
    X[i] = x[j] + (x[j + 1] - x[j]) * f; Y[i] = y[j] + (y[j + 1] - y[j]) * f; U[i] = u[j] + (u[j + 1] - u[j]) * f; d[i] = t;
  }
  return { X, Y, d, u: U, len };
}
/** how far along the line its point u is (m) @param {Line} l @param {number} u */
export function alongOf(l, u) {
  let a = 0, b = l.n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (l.u[m] <= u) a = m; else b = m; }
  return l.d[a] + clamp((u - l.u[a]) / Math.max(1e-9, l.u[b] - l.u[a]), 0, 1) * (l.d[b] - l.d[a]);
}
/** the line's place so far along (m) @param {Line} l @param {number} d @returns {[number, number]} */
export function placeAt(l, d) {
  const n = l.n, q = l.loop ? ((((d / l.len) % 1) + 1) % 1) * n : clamp(d / l.len, 0, 1) * (n - 1), i = Math.min(n - 1, Math.floor(q)), j = l.loop ? (i + 1) % n : Math.min(n - 1, i + 1), f = q - i;
  return [l.X[i] + (l.X[j] - l.X[i]) * f, l.Y[i] + (l.Y[j] - l.Y[i]) * f];
}
/** the point of the line nearest to a place: which, and how far off @param {Line} l @param {number} x @param {number} y @returns {{ i: number, off: number }} */
export function nearestOn(l, x, y) {
  let best = Infinity, i = 0;
  for (let k = 0; k < l.n; k++) { const d = (l.X[k] - x) ** 2 + (l.Y[k] - y) ** 2; if (d < best) { best = d; i = k; } }
  return { i, off: Math.sqrt(best) };
}

/** Another way around: where it leaves the line and comes back to it (a, b: meters of the lap, from its finish), and its own points there, a couple of meters apart (len m of them)
 * @typedef {{ a: number, b: number, X: number[], Y: number[], len: number, terr: number, w: number }} Cut */
/** @type {WeakMap<object, (Cut | null)[]>} */ const cutsMade = new WeakMap();
/** the doc's cuts as they are run; null: one that comes to nothing there (both ends at one place, or over the finish) @param {OwnDoc} doc @returns {(Cut | null)[]} */
export function cutsOf(doc) {
  let out = cutsMade.get(doc);
  if (out) return out;
  const l = lineOf(doc), from = l && doc.loop ? alongOf(l, doc.fin) : 0;
  out = !l || !doc.loop ? [] : doc.cuts.map((c) => {
    const P = Array.from({ length: (c.length - 2) >> 1 }, (_, i) => [c[2 + 2 * i], c[3 + 2 * i]]), lap = Math.round(l.len);
    const on = (/** @type {number[]} */ p) => { const { i } = nearestOn(l, p[0], p[1]); return { p: [l.X[i], l.Y[i]], d: ((((l.d[i] - from) % l.len) + l.len) % l.len) * (lap / l.len) }; };
    let A = on(P[0]), B = on(P[P.length - 1]);
    if (A.d > B.d) { [A, B] = [B, A]; P.reverse(); }
    if (B.d - A.d < 30 || A.d < 15 || B.d > lap - 40) return null;
    P[0] = A.p; P[P.length - 1] = B.p;
    const m = makeLine({ pts: P.map((p) => [p[0], p[1], c[0], c[1]]), loop: false });
    return m && { a: Math.round(A.d), b: Math.round(B.d), X: [...m.X], Y: [...m.Y], len: m.len, terr: c[0], w: WIDTHS[c[1]].w };
  });
  cutsMade.set(doc, out);
  return out;
}
/** how long a lap that way is (m) @param {number} lap @param {Cut | null | undefined} c */
export const lapWith = (lap, c) => (c ? Math.round(lap - (c.b - c.a) + c.len) : lap);
/** the laps of the race, first to last, as they are run: what order says, or the whole line as often as it takes @param {OwnDoc} doc */
const lapsOrdered = (doc) => (doc.loop && doc.order.some((k) => k && cutsOf(doc)[k - 1]) ? doc.order : null);

/** How the race goes: lap, D meters, how many laps that is (3.4), and where on the line it starts and ends (m along it). way: its laps where they aren't all the same,
 * as stretches of the lap in meters from the finish, or which of the cuts (-1: the first)
 * @param {OwnDoc} doc @returns {{ lap: number, D: number, laps: number, start: number, finish: number, way?: ([number, number] | number)[] } | null} */
export function raceOf(doc) {
  const l = lineOf(doc);
  if (!l) return null;
  const lap = Math.round(l.len);
  if (!doc.loop) return { lap, D: lap, laps: 1, start: 0, finish: l.len };
  const finish = alongOf(l, doc.fin), order = lapsOrdered(doc);
  if (order) return mixed(doc, l, lap, finish, order);
  const D = doc.dist || doc.laps * lap;
  return { lap, D, laps: D / lap, start: (((finish - D) % l.len) + l.len) % l.len, finish };
}
/** a race whose laps aren't all the same @param {OwnDoc} doc @param {Line} l @param {number} lap @param {number} finish @param {number[]} order */
function mixed(doc, l, lap, finish, order) {
  const cuts = cutsOf(doc), all = order.reduce((s, k) => s + lapWith(lap, cuts[k - 1]), 0), D = doc.dist || all;
  /** @type {([number, number] | number)[]} from the last lap back, till it's long enough */ const way = [];
  let left = D, n = 0;
  for (let i = order.length - 1; left > 0 && n < 60; i--, n++) {
    const k = i >= 0 ? order[i] : 0, c = cuts[k - 1];
    if (!c) { const t = Math.min(left, lap); way.unshift([lap - t, lap]); left -= t; continue; }
    const tail = Math.min(left, lap - c.b); way.unshift([lap - tail, lap]); left -= tail;
    if (left <= 0) break;
    // (it never starts on a cut itself, nor just past one: from where the cut begins, then, a little over or under)
    way.unshift(-k); left -= Math.round(c.len);
    if (left < 60) break;
    const head = Math.min(left, c.a); way.unshift([c.a - head, c.a]); left -= head;
  }
  // (a whole lap of the line from the finish and on: one stretch)
  for (let i = way.length - 1; i > 0; i--) { const a = way[i - 1], b = way[i]; if (typeof a !== 'number' && typeof b !== 'number' && a[1] === b[0]) { a[1] = b[1]; way.splice(i, 1); } }
  const run = Math.round(way.reduce((/** @type {number} */ s, r) => s + (typeof r === 'number' ? Number(cuts[-1 - r]?.len) : r[1] - r[0]), 0)), first = way[0], from = typeof first === 'number' ? Number(cuts[-1 - first]?.a) : first[0];
  return { lap, D: doc.dist && Math.abs(run - doc.dist) < 12 ? doc.dist : run, laps: order.length && !doc.dist ? order.length : D / lap, start: (finish + (from / lap) * l.len) % l.len, finish, way };
}

// ---------------------------------------------------------------- the land
const hh = (/** @type {number} */ a, /** @type {number} */ b) => (Math.imul((a * 374761393 + b * 668265263) ^ 0x5bd1e995, 2246822519) >>> 0) / 4294967296;
/** a smooth drift over the land, -1 to 1 @param {number} x @param {number} y @param {number} size @param {number} salt */
function drift(x, y, size, salt) {
  const X = x / size, Y = y / size, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const a = (/** @type {number} */ p, /** @type {number} */ q) => hh((p + 512) * 7919 + salt, q + 512);
  return ((a(i, j) * (1 - u) + a(i + 1, j) * u) * (1 - v) + (a(i, j + 1) * (1 - u) + a(i + 1, j + 1) * u) * v) * 2 - 1;
}
/** how much each kind of land rolls (m) */ const ROLL = [0.5, 4, 10, 17];
/** how far out from its shore the land comes down to a pond (m) */ const BANK = 26;
/** a pond's shore, as many points around; k: how far out of it (1: the shore) @param {number[]} p @param {number} k @param {number} n @returns {[number, number][]} */
export function shoreOf([x, y, r, long, deg], k = 1, n = 36) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), q = Math.sqrt(long);
  return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, m = k * r * wavy(x, y, t), u = Math.cos(t) * m * q, v = (Math.sin(t) * m) / q; return [x + u * c - v * s, y + u * s + v * c]; });
}
/** its shore isn't an egg @param {number} x @param {number} y @param {number} t */
const wavy = (x, y, t) => 1 + 0.09 * Math.sin(2 * t + hh(x, y) * 6.3) + 0.07 * Math.sin(3 * t + hh(y, x) * 6.3) + 0.03 * Math.sin(5 * t + hh(x + 7, y) * 6.3);
/** how far a place is from a pond's shore (m; less than 0: in it), near enough @param {number[]} p @param {number} px @param {number} py */
export function fromShore([x, y, r, long, deg], px, py) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), q = Math.sqrt(long), dx = px - x, dy = py - y, u = (dx * c + dy * s) / q, v = (-dx * s + dy * c) * q, m = Math.hypot(u, v) / (r * wavy(x, y, Math.atan2(v, u)));
  return m < 1e-6 ? -r / q : Math.hypot(dx, dy) * (1 - 1 / m);
}
/** The land's height at any place, off its edges too (m over the look's own level). @param {OwnDoc} doc @returns {(x: number, y: number) => number} */
export function heightOf(doc) {
  const k = ROLL[doc.roll], s = doc.seed;
  const dry = (/** @type {number} */ x, /** @type {number} */ y) => {
    let z = k * (0.6 * drift(x, y, 620, s) + 0.3 * drift(x, y, 270, s + 31) + 0.1 * drift(x, y, 95, s + 57));
    for (const h of doc.hills) { const dx = x - h[0], dy = y - h[1], q = (dx * dx + dy * dy) / (h[2] * h[2]); if (q < 1) z += h[3] * (1 - q) * (1 - q); }
    return z;
  };
  const wet = doc.ponds.map((p) => { const zs = shoreOf(p, 1.05, 16).map(([x, y]) => dry(x, y)).sort((a, b) => a - b); return { p, z: zs[4], far: p[2] * Math.sqrt(p[3]) * 1.2 + BANK }; });
  return (x, y) => {
    let z = dry(x, y);
    for (const { p, z: level, far } of wet) {
      if (Math.abs(x - p[0]) > far || Math.abs(y - p[1]) > far) continue;
      const d = fromShore(p, x, y);
      if (d < BANK) { const t = clamp(d / BANK, 0, 1), e = t * t * (3 - 2 * t); z = level + (z - level) * e; }
    }
    return z;
  };
}
/** a building's four corners @param {number[]} b @param {number} m that much bigger all around @returns {[number, number][]} */
export function cornersOf([x, y, k, deg], m = 0) {
  const B = BUILDINGS[k], a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = B.w / 2 + m, d = B.d / 2 + m;
  return /** @type {[number, number][]} */ ([[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]));
}
/** how far a place is from a building (0: in it) @param {number[]} b @param {number} px @param {number} py */
export function fromHouse([x, y, k, deg], px, py) {
  const B = BUILDINGS[k], a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), dx = px - x, dy = py - y;
  return Math.hypot(Math.max(0, Math.abs(dx * c + dy * s) - B.w / 2), Math.max(0, Math.abs(-dx * s + dy * c) - B.d / 2));
}
/** @param {OwnDoc} doc @param {number} x @param {number} y */
export const inWoods = (doc, x, y) => doc.woods.some((w) => (x - w[0]) ** 2 + (y - w[1]) ** 2 < w[2] * w[2]);

/** how wide the course is there on race day, half of it, with the start's own room (sim/startWidth.js: 60 m for a field of 140) @param {Line} l @param {number} i */
export function roomAt(l, i, /** @type {{ start: number }} */ race, /** @type {number} */ lap) {
  const s = l.loop ? (((l.d[i] - race.start) % l.len) + l.len) % l.len : l.d[i], F = funnelOf(lap), t = clamp(s / F, 0, 1), e = t * t * (3 - 2 * t);
  return Math.max(l.w[i], s < F ? 60 + (l.w[i] - 60) * e : 0) / 2;
}
/** over how many meters the wide start narrows: sooner on a short lap @param {number} lap */
export const funnelOf = (lap) => Math.round(clamp(lap * 0.4, 110, 520));

// ---------------------------------------------------------------- the course
/** the course's line from its finish around (or from its start), a place every meter or so of the lap @param {OwnDoc} doc @param {Line} l @param {number} lap */
function lapLine(doc, l, lap) {
  const from = doc.loop ? alongOf(l, doc.fin) : 0;
  return (/** @type {number} */ p) => placeAt(l, from + (p / lap) * l.len);
}
/** where the doc's jumps and names are on the lap (m from its finish; Infinity: too far from the line to be on it) @param {OwnDoc} doc @param {Line} l @param {number} lap @param {number[] | [number, number, string]} o @param {number} [near] */
export function onLap(doc, l, lap, o, near = 25) {
  const { i, off } = nearestOn(l, Number(o[0]), Number(o[1])), from = doc.loop ? alongOf(l, doc.fin) : 0;
  return off > near ? Infinity : (((l.d[i] - from) % l.len + l.len) % l.len) * (lap / l.len);
}
/** the maker's own names laid over the game's: each from 90 m before its place to 90 m past it, or halfway to the next @param {import('../sim/types.js').Section[]} S @param {{ p: number, name: string }[]} N @param {number} lap */
function named(S, N, lap) {
  if (!N.length) return S;
  const L = N.filter((n) => n.p < lap).sort((a, b) => a.p - b.p), spans = L.map((n, i) => ({ name: n.name, a: Math.round(Math.max(0, n.p - 90, i ? (L[i - 1].p + n.p) / 2 : 0)), b: Math.round(Math.min(lap, n.p + 90, i + 1 < L.length ? (L[i + 1].p + n.p) / 2 : lap)) }));
  return S.flatMap((s) => {
    const cuts = [...new Set([s[0], ...spans.flatMap((q) => [q.a, q.b]).filter((v) => v > s[0] && v < s[1]), s[1]])].sort((a, b) => a - b);
    return cuts.slice(0, -1).map((a, i) => { const b = cuts[i + 1], q = spans.find((v) => a >= v.a && b <= v.b); return /** @type {import('../sim/types.js').Section} */ ([a, b, q?.name ?? s[2], s[3], s[4]]); });
  });
}
/** its stretches: [from, to, name, ground, width] @param {OwnDoc} doc @param {Line} l @param {number} lap @param {(p: number) => number} z @returns {import('../sim/types.js').Section[]} */
function sectionsOf(doc, l, lap, z) {
  const N = Math.max(8, Math.round(lap / 5)), from = doc.loop ? alongOf(l, doc.fin) : 0, STEPM = lap / N;
  const at = Array.from({ length: N }, (_, i) => {
    const q = from + ((i + 0.5) / N) * l.len, k = l.loop ? Math.floor((((q / l.len) % 1 + 1) % 1) * l.n) % l.n : Math.min(l.n - 1, Math.round((q / l.len) * (l.n - 1)));
    const x = l.X[k], y = l.Y[k], g = SURFACES[l.terr[k]].k, wood = inWoods(doc, x, y);
    return { x, y, wood, g: /** @type {Terrain} */ (g === 'dirt' && wood ? 'woods' : g), w: l.w[k] };
  });
  for (const j of doc.jumps) if (JUMPS[j[2]].k === 'pit') { const p = onLap(doc, l, lap, j), i = Math.floor(p / STEPM); for (const q of [i - 1, i, i + 1]) if (at[q]) at[q].g = 'mud'; }
  /** @type {{ a: number, b: number, g: Terrain, w: number }[]} */ const runs = [];
  at.forEach((p, i) => { const r = runs.at(-1); if (r && r.g === p.g && r.w === p.w) r.b = i + 1; else runs.push({ a: i, b: i + 1, g: p.g, w: p.w }); });
  // (a few strides of wood by a trail that goes on: the trail)
  for (let i = runs.length - 1; i > 0; i--) { const r = runs[i], q = runs[i - 1], kin = (/** @type {Terrain} */ t) => t === 'woods' || t === 'dirt'; if (r.w === q.w && (r.g === q.g || (kin(r.g) && kin(q.g) && Math.min(r.b - r.a, q.b - q.a) * STEPM < 40))) { if (r.b - r.a > q.b - q.a) q.g = r.g; q.b = r.b; runs.splice(i, 1); } }
  const parts = runs.flatMap((r) => { const k = Math.max(1, Math.round(((r.b - r.a) * STEPM) / 480)), n = r.b - r.a; return Array.from({ length: k }, (_, i) => ({ ...r, a: r.a + Math.round((i * n) / k), b: r.a + Math.round(((i + 1) * n) / k) })); });
  /** @type {Set<string>} */ const used = new Set();
  const once = (/** @type {string[]} */ ...names) => { const n = names.find((q) => !used.has(q)) ?? names[names.length - 1]; used.add(n); return n; };
  return named(parts.map((r, i) => {
    const a = Math.round(r.a * STEPM), b = i === parts.length - 1 ? lap : Math.round(r.b * STEPM), mid = at[(r.a + r.b) >> 1], mine = at.slice(r.a, r.b);
    let name = '';
    if (i === parts.length - 1) name = once('The Finish');
    else if (!i && !doc.loop) name = once('The Start');
    else {
      const up = z(b) - z(a), wood = mine.filter((p) => p.wood).length > mine.length * 0.5, pond = doc.ponds.some((p) => fromShore(p, mid.x, mid.y) < 45), bld = doc.blds.find((q) => fromHouse(q, mid.x, mid.y) < 45);
      if (up > 9) name = once('Up the Hill', 'The Second Climb', 'Another Climb');
      else if (up < -9) name = once('Down the Hill', 'Down Again', 'Another Drop');
      else if (wood) name = once('Through the Woods', 'Back in the Woods', 'More Woods');
      else if (pond) name = once('By the Pond', 'Past the Water', 'Along the Shore');
      else if (bld) name = once(`Past the ${BUILDINGS[bld[2]].label}`, 'By the Buildings');
      else name = once(...{ grass: ['Open Grass', 'Across the Field', 'The Far Side', 'The Long Grass', 'More Grass'], dirt: ['Dirt Trail', 'More Trail'], woods: ['Wooded Trail', 'More Trail'], gravel: ['Gravel Path', 'More Gravel'], sand: ['The Sand', 'More Sand'],
        paved: ['The Road', 'Back on the Road'], mud: ['The Mud', 'More Mud'], track: [''] }[r.g]);
    }
    return /** @type {import('../sim/types.js').Section} */ ([a, b, name, r.g, r.w]);
  }), doc.names.map((n) => ({ p: onLap(doc, l, lap, n, 60), name: n[2] })), lap);
}

/** what a course is known by: its race (times are kept under that), then all of what it looks like. As long as nothing that is run changes, times stay
 * @param {Partial<Course>} c @param {OwnDoc} doc @param {unknown} way */
const idOf = (c, doc, way) => `own_${hashStr(JSON.stringify([c.lap, c.dist, c.elev, c.s?.map((x) => [x[0], x[1], x[3], x[4]]), c.map, c.mud, ...(c.features?.length ? [c.features] : []), ...(way ? [way] : [])])).toString(36)}_${hashStr(JSON.stringify(doc, (k, v) => (k === 'loc' ? undefined : v))).toString(36)}`;

/** what is jumped on the lap, as the real courses have it @param {OwnDoc} doc @param {Line} l @param {number} lap @returns {Course['features']} */
const jumpsOn = (doc, l, lap) => doc.jumps.flatMap((j) => {
  const { k, w } = JUMPS[j[2]], at = Math.round(onLap(doc, l, lap, j)) - (w > 1 ? w / 2 : 0);
  if (!(at > 5 && at < lap - 25) || k === 'pit') return [];
  return [/** @type {Course['features'][number]} */ (k === 'hay' ? { at, type: 'hay' } : k === 'log' ? { at, type: 'hay', log: true } : { at, type: 'water', len: w, ...(k === 'pond' ? { leap: true } : {}) })];
}).sort((a, b) => a.at - b.at);

/** @type {WeakMap<object, Course>} */ const made = new WeakMap();
/** The course the game races. Asked only of a doc whose race is all right (ownCheck.js). @param {OwnDoc} doc @returns {Course} */
export function courseOf(doc) {
  const had = made.get(doc);
  if (had) return had;
  const l = lineOf(doc), race = raceOf(doc);
  if (!l || !race) throw new Error('no line to race on');
  const { lap, D } = race, spot = lapLine(doc, l, lap), high = heightOf(doc), look = LOOKS[doc.look], base = look.alt;
  const z = (/** @type {number} */ p) => { const [x, y] = spot(p); return high(x, y); };
  const n = Math.round(lap / 8), k = Math.round(lap / 10);
  const map = Array.from({ length: n + 1 }, (_, i) => /** @type {[number, number]} */ (spot(doc.loop && i === n ? 0 : (i * lap) / n).map((v) => Math.round((v * 1e5) / LAND) / 1e3)));
  const elev = Array.from({ length: k + 1 }, (_, i) => /** @type {[number, number]} */ ([i === k ? lap : Math.round((i * lap) / k), Math.round((base + z(doc.loop && i === k ? 0 : (i * lap) / k)) * 10) / 10]));
  const kind = SEASONS[doc.season];
  /** @type {Course} */
  const c = {
    id: '', name: doc.name, place: placeName(doc.loc) || look.place, country: look.country, region: 'Your courses', blurb: doc.loop ? `A ${(lap / 1000).toFixed(2)} km loop${race.laps > 1.02 ? `, run ${Math.abs(race.laps - Math.round(race.laps)) < 0.02 ? Math.round(race.laps) : race.laps.toFixed(1)} times` : ''}.` : 'From one place to another.', meets: '', exact: true, lap,
    dist: { hs: D, colM: D, colW: D, proM: D, proW: D }, rough: 1.02, mud: GOING[doc.mud].mud, temp: Math.round(climateOf(doc).temp), weather: 'clear', funnel: funnelOf(lap),
    elev, s: sectionsOf(doc, l, lap, z), features: jumpsOn(doc, l, lap), landmarks: [], map, theme: themeOf(look, kind), own: doc,
  };
  c.id = idOf(c, doc, race.way && [race.way, doc.cuts]);
  made.set(doc, c);
  known(c);
  return c;
}
/** What the game looks up by a course's id told of this one: the weather that comes there, the wind, the time of year. (On the page, and in the view's worker, which is sent the course.)
 * @param {Course} c */
export function known(c) {
  if (!c.own || Object.hasOwn(CLIMATE_AT, c.id)) return;
  const k = climateOf(c.own);
  const r = raceOf(c.own), cuts = cutsOf(c.own);
  if (r?.way) {
    const z = heightOf(c.own), base = LOOKS[c.own.look].alt, u = (/** @type {number} */ v) => (v * 100) / LAND;
    // (a cut that comes to nothing keeps its number: nothing goes there)
    ROUTES[c.id] = { pieces: cuts.map((q, i) => {
      if (!q) return ['', 'grass', 10, [0, 0, 1, 1], [[0, 0], [1, 0]]];
      const g = SURFACES[q.terr].k, mid = q.X.length >> 1, every = q.X.map((_, j) => j).filter((j) => j % 4 === 0 || j === q.X.length - 1);
      return [cuts.length > 1 ? `Short Way ${i + 1}` : 'The Short Way', g === 'dirt' && inWoods(/** @type {OwnDoc} */ (c.own), q.X[mid], q.Y[mid]) ? 'woods' : g, q.w, every.flatMap((j) => [u(q.X[j]), u(q.Y[j])]), every.map((j) => [(j / (q.X.length - 1)) * q.len, base + z(q.X[j], q.Y[j])])];
    }), races: { [r.D]: { run: r.way, by: '' } } };
  }
  CLIMATE_AT[c.id] = k.at; SEASON[c.id] = [k.swing, k.month]; VENUE_WIND[c.id] = k.wind;
}
