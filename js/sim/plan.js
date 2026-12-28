// The course plan: where the course goes on the ground, one point per meter of a lap.
// Shared by the race engine (bends make the inside line shorter) and the chase camera.
//
// It starts from the course map drawing, smoothed as a closed loop (the finish meets the
// start without a kink) with every bend wider than the course is there, so the inside tape
// never folds over itself, then resampled so a meter of race is a meter of ground. Narrow
// trails get gentle wiggles, the way woodland paths wind.

import { clamp, RNG, hashStr } from '../util.js';
import { coursePath, pointAt } from '../render/overview.js';
import { ovalOf, ovalPoint } from '../data/oval.js';
import { TRAILS } from '../data/trails.js';
import { Track } from './track.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Terrain} Terrain */
/**
 * @typedef {{ lap: number, n: number, open?: boolean, X: Float32Array, Y: Float32Array, TX: Float32Array, TY: Float32Array,
 *   K: Float32Array, hwL: Float32Array, terrL: Terrain[], mk: number, placed?: { k: number, ox: number, oy: number }, ovals?: TrackOval[], link?: Link }} Plan
 * n points (a lap and one); X, Y: the center line (m); TX, TY: unit direction; K: signed curvature
 * (left positive); hwL: the widest half-width at each lap meter; terrL: its ground; mk: meters per map unit;
 * link: in a race of more than a lap over a course that ends away from its start, the way from one lap to the next;
 * ovals: the running tracks the course goes onto, whole;
 * placed: where a map point (mx, my) lands, at (mx * k + ox, -my * k + oy).
 */

/**
 * The way from one lap to the next: it leaves the lap at lap meter a and joins the next at b, as long as the end and the start
 * of the lap it goes in place of, so every race meter is still the same lap meter. Its points, one a meter (m of them, the
 * first on the lap at a, the last at b), their direction and bend, and the course's own word for it.
 * @typedef {{ a: number, b: number, m: number, X: Float32Array, Y: Float32Array, TX: Float32Array, TY: Float32Array, K: Float32Array, hw: Float32Array, of: NonNullable<Course['link']> }} Link
 */

/**
 * A 400 m running track the course goes onto: its middle x, y; ux, uy: the way its straights lie; str: a straight's
 * length; r: a bend's radius at the curb; w: the track's width; the course is on it from lap meter a to b, at a t0
 * meters around it (onOval), going up (dir 1) or down (-1).
 * @typedef {{ x: number, y: number, ux: number, uy: number, str: number, r: number, w: number, a: number, b: number, t0: number, dir: number }} TrackOval
 */

const TAU = Math.PI * 2;
// how far a narrow trail wiggles, by its ground (m)
/** @type {Record<Terrain, number>} */
const AMP = { woods: 3.6, dirt: 2.4, mud: 2.6, gravel: 2, sand: 1.5, grass: 1.3, paved: 0, track: 0 };
/** @param {number} a @param {number} b */
export const angDiff = (a, b) =>
    { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

/**
 * A box blur around the loop: entry p of the result is the mean of src over p - r(p) .. p + r(p).
 * Uses a Float64 prefix sum over three copies of the lap so arbitrary radii are O(1) per point.
 * @param {ArrayLike<number>} src @param {number} len @param {number} lap @param {(p: number) => number} r
 */
function loopBlur(src, len, lap, r) {
  const out = new Float32Array(len);
  const lapI = lap | 0;
  if (lapI > 0 && lapI === lap) {
    const pref = new Float64Array(lapI * 3 + 1);
    let acc = 0;
    for (let i = 0; i < lapI; i++) { acc += src[i]; pref[i + 1] = acc; }
    for (let i = 0; i < lapI; i++) { acc += src[i]; pref[lapI + i + 1] = acc; }
    for (let i = 0; i < lapI; i++) { acc += src[i]; pref[2 * lapI + i + 1] = acc; }
    for (let p = 0; p < len; p++) {
      const rp = r(p);
      if (rp < lapI) {
        const base = (p % lapI) + lapI;
        out[p] = (pref[base + rp + 1] - pref[base - rp]) / (2 * rp + 1);
      } else {
        let s = 0;
        for (let j = -rp; j <= rp; j++) s += src[(((p + j) % lap) + lap) % lap];
        out[p] = s / (2 * rp + 1);
      }
    }
    return out;
  }
  for (let p = 0; p < len; p++) {
    const rp = r(p);
    let s = 0;
    for (let j = -rp; j <= rp; j++) s += src[(((p + j) % lap) + lap) % lap];
    out[p] = s / (2 * rp + 1);
  }
  return out;
}

/**
 * An index on the lap: around the loop, or held at the ends of a course that finishes somewhere
 * other than where it starts (Mt. SAC starts on the Airstrip and finishes in the stadium).
 * @param {number} lap @param {boolean} [open]
 */
export const wrapper = (lap, open = false) => open
  ? /** @param {number} p */ (p) => Math.max(0, Math.min(Math.ceil(lap) - 1, p | 0))
  : /** @param {number} p */ (p) => (((p % lap) + lap) % lap) | 0;

/**
 * A box blur along a course that doesn't close, past its ends reflected: through the end point
 * for a position (odd, so a straight runs on straight rather than bending back to the end), as
 * a mirror for anything else. Smoothing across from the finish to the start bent both.
 * @param {ArrayLike<number>} src @param {number} len @param {(p: number) => number} r @param {boolean} odd
 */
export function openBlur(src, len, r, odd) {
  const L = src.length - 1, out = new Float32Array(len);
  /** @param {number} q */
  const at = (q) => {
    if (q < 0) { const v = src[Math.min(L, -q)]; return odd ? 2 * src[0] - v : v; }
    if (q > L) { const v = src[Math.max(0, 2 * L - q)]; return odd ? 2 * src[L] - v : v; }
    return src[q];
  };
  for (let p = 0; p < len; p++) {
    const rp = r(p);
    let s = 0;
    for (let j = -rp; j <= rp; j++) s += at(p + j);
    out[p] = s / (2 * rp + 1);
  }
  return out;
}

/**
 * Built plans, by the course's map (a copy of a course with the same route shares it), then by
 * its sections, distance, lap and start width; never shared with a course of another shape.
 * @type {WeakMap<object, Map<string, Plan & { src: object }>>}
 */
const PLAN_CACHE = new WeakMap();

/**
 * @param {Course} course
 * @param {{ lap: number, D: number, offset: number, width: ArrayLike<number>, linkAt: (s: number) => number }} tr
 * @returns {Plan}
 */
export function buildPlan(course, tr) {
  const g = planSteps(course, tr);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** the same, a piece at a time (kept, as it is: the race that asks for it next has it at once)
 * @param {Course} course @param {Parameters<typeof buildPlan>[1]} tr @returns {Generator<void, Plan>} */
export function* planSteps(course, tr) {
  if (tr.D > tr.lap && !course.track && !course.oval) {
    if (!longKept(course, tr)) yield* planSteps(course, lapOf(course, tr));
    return longPlan(course, tr);
  }
  const key = `${tr.D}:${tr.lap}:${Math.round(tr.width[0] * 100)}:${course.oval ? JSON.stringify(course.oval) : ''}`;
  let byKey = PLAN_CACHE.get(course.map);
  if (!byKey) PLAN_CACHE.set(course.map, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit?.src === course.s) return hit;
  if (course.route) return routePlan(course, course.route, tr, byKey, key);
  const lap = tr.lap, n = Math.ceil(lap) + 1;
  const path = coursePath(course);
  const mk = lap / path.len;
  const { hwL, terrL, ampRaw } = widths(course, tr, n);
  yield;
  const bx = new Float32Array(lap), by = new Float32Array(lap);
  for (let p = 0; p < lap; p++) { const [mx, my] = pointAt(path, p / lap); bx[p] = mx * mk; by[p] = -my * mk; }
  // a course whose map doesn't come back to the start (a gap of more than a few strides). Raced further than one lap
  // (Mt. SAC's college 8K, Glendoveer's 10K) it's run as a loop instead, the finish joined back to the start: an open
  // line run around again would put the whole field from the finish back at the start in one stride
  const open = !course.track && !course.oval && Math.hypot(bx[lap - 1] - bx[0], by[lap - 1] - by[0]) > 15 && tr.D <= lap;
  // a course traced point for point off a detailed map (course.exact) keeps its bends: only the
  // jitter of the trace is smoothed out, and its trails don't wiggle
  const exact = !!course.exact, placed = { k: mk, ox: 0, oy: 0 };
  yield;
  const [cx, cy] = course.oval ? ovalLine(course, n) : resample(...smoothLoop(bx, by, hwL, lap, open, exact), lap, n, open, exact, placed);
  yield;
  const ovals = course.track ? [] : trueOvals(course, [cx, cy], lap, n, placed);
  // trails wiggle (the amplitude blurred so they ease in and out of it); the track doesn't
  let amp = new Float32Array(n);
  yield;
  if (!course.track && !exact) amp = open ? openBlur(ampRaw, n, () => 30, false) : loopBlur(ampRaw, n, lap, () => 30);
  yield;
  const [X, Y] = wiggle(course.id, [cx, cy], amp, { lap, n, open });
  if (!course.oval) for (const t of TRAILS[course.id] ?? []) laid(X, Y, t);
  if (course.id === 'mtsac') onRoad(X, Y);
  if (course.id === 'mandria') along(X, Y, 1020, 1431, MANDRIA_HALL);
  if (course.id === 'newhall') along(X, Y, 2070, 2196, MEMORIAL_RING);
  if (course.id === 'woodward') { along(X, Y, 700, 1934, beside(WOODWARD_TRAIL, 1.5)); along(X, Y, 3520, 4778, beside(WOODWARD_TRAIL.slice(0, -1).reverse(), 1.5)); }
  const { TX, TY, K } = bends(X, Y, lap, n, open);
  const plan = { lap, n, open, X, Y, TX, TY, K, hwL, terrL, mk, placed, ovals, src: course.s };
  if (byKey.size > 32) byKey.clear();
  byKey.set(key, plan);
  return plan;
}

/** La Mandria's way up to the castle, through it and down again: in at the south end of its front wing, along inside it and out at the main door in the
 * middle of its front, as the 2022 championships' map draws it. (That map has the castle too small: its line, laid on the ground, turned back 40 m short of it) */
const MANDRIA_HALL = [[594, -205.5], [578, -198], [562, -191.5], [546, -184.5], [531, -176], [517, -166], [504, -155], [493, -144.5], [482.5, -133], [475, -122.5], [471.8, -114.5], [473.6, -106.8], [475.9, -102.4], [478.2, -97.9], [480.5, -93.5], [482.8, -89.0], [485.0, -84.6], [487.3, -80.2], [489.6, -75.7], [491.9, -71.3], [494.2, -66.8], [496.5, -62.4], [498.8, -58.0], [499.8, -56.0], [500.6, -55.0], [501.5, -54.2], [502.7, -53.6], [503.9, -53.4], [505.1, -53.5], [506.3, -54.0], [508.2, -54.9], [510.8, -56.3], [514.5, -58.0], [519.8, -59.6], [526, -68.5], [538, -78.5], [550, -91], [561, -104], [571, -117], [581, -130], [592, -142], [604.5, -152], [618.5, -160], [632.5, -168], [645, -178.5], [654.5, -191]];
/** Newhall Park's way through the memorial at the top: in at the gap in the ring of oaks, along the inside of it past the flagpole and out at the far
 * end (the park's paths and the aerial photo; the line from the meet's hand-drawn map ran down the row of trees itself) */
const MEMORIAL_RING = [[330, -433.6], [337, -435.2], [345, -437.5], [353, -442.5], [361, -448.5], [370, -454.5], [379, -459.5], [388, -464], [396, -468], [403, -472], [410, -477]];
/** Woodward Park's worn trail, down its middle: around the Christmas Tree Turn from the lake road, up beside the sound wall of Highway 41 (the Roller Coaster hills), over the park road and along the
 * stream to the ponds. It's run out and back on the one trail (the Clovis Invitational's map; where it is, from the aerial photo: the line from that
 * drawing had run up to 20 m beside it, over the wall and through the picnic ground) */
const WOODWARD_TRAIL = [[282, -1062], [276, -1074], [267, -1084], [254, -1091], [239, -1095], [222, -1096], [195, -1094.5], [168, -1090.5], [143, -1085], [122, -1078], [104, -1068.5], [91, -1058], [81.5, -1046], [74, -1033], [67, -1014], [60, -996], [54, -975], [51.5, -950], [51, -920], [49.5, -885], [47.5, -850], [46, -815], [44.5, -780],
  [43, -740], [42, -700], [41, -660], [40, -620], [39.5, -590], [40.5, -573], [45, -562], [55, -560], [68, -565], [85, -576], [105, -588], [128, -599], [150, -606], [168, -615], [184, -629],
  [200, -638], [218, -641], [236, -636], [252, -625], [268, -611], [286, -594], [306, -586], [330, -590], [352, -592], [373, -591], [395, -583], [412, -571], [429, -555], [442, -541], [451, -523], [456.5, -505], [459.5, -487], [460.5, -470]];
/** that line, this many meters to its right as it's run @param {number[][]} way @param {number} m */
const beside = (way, m) => way.map(([x, y], i) => {
  const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [x + ((b[1] - a[1]) / l) * m, y - ((b[0] - a[0]) / l) * m];
});
/** Mt. SAC's road behind the trees, down its middle: from where it comes in past the training track's fence, under the footbridge
 * and out onto the Airstrip (the 2026 aerial, and the college's race map: mile 2) */
const MTSAC_ROAD = [[460, -326.6], [453, -330], [446.7, -333], [439.7, -336.4], [431.8, -341], [421.7, -346.5], [413.7, -350.9], [405.8, -355.9], [397.8, -361], [389.8, -366.2], [381.8, -371.1], [371.9, -377], [361.8, -382.7], [353.8, -387.2], [345.8, -391.8], [338.5, -396], [333, -400.6], [330.6, -407], [332.2, -414]];
/**
 * The race on that road, meters 2,448 to 2,650 of the lap: the traced line ran 4 to 5 m beside it, over a planted bed. The road
 * is 192 m there and the lap still counts 202, so nothing after it moves. @param {Float32Array} X @param {Float32Array} Y
 */
function onRoad(X, Y) { along(X, Y, 2448, 2650, MTSAC_ROAD); }
/** A stretch of a lap on its real trail (data/trails.js): a smooth line through its points, which are evenly spaced
 * @param {Float32Array} X @param {Float32Array} Y @param {number[]} t */
function laid(X, Y, t) {
  const [A, B] = t, k = t.length / 2 - 2, at = (/** @type {number} */ i, /** @type {number} */ j) => t[2 + 2 * clamp(i, 0, k) + j];
  for (let s = A; s <= B; s++) {
    const f = ((s - A) / (B - A)) * k, i = Math.min(k - 1, f | 0), u = f - i;
    const on = (/** @type {number} */ j) => {
      const a = at(i - 1, j), b = at(i, j), c = at(i + 1, j), d = at(i + 2, j);
      return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    };
    X[s] = on(0); Y[s] = on(1);
  }
}
/** Meters A to B of a lap on another line, through these points, laid evenly along it; the rest stays where it is
 * @param {Float32Array} X @param {Float32Array} Y @param {number} A @param {number} B @param {number[][]} way */
// eslint-disable-next-line max-params -- a line and where it goes
function along(X, Y, A, B, way) {
  const P = (/** @type {number} */ s) => [X[s], Y[s]], Q = [P(A - 14), P(A), ...way, P(B), P(B + 14)], F = [], L = [0];
  for (let i = 1; i < Q.length - 2; i++) for (let k = 0; k < 20; k++) {
    const t = k / 20, [a, b, c, d] = [Q[i - 1], Q[i], Q[i + 1], Q[i + 2]];
    F.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  F.push(P(B));
  for (let i = 1; i < F.length; i++) L.push(L[i - 1] + Math.hypot(F[i][0] - F[i - 1][0], F[i][1] - F[i - 1][1]));
  for (let s = A, i = 0; s <= B; s++) {
    const l = (L[L.length - 1] * (s - A)) / (B - A);
    while (i < F.length - 2 && L[i + 1] < l) i++;
    const t = (l - L[i]) / (L[i + 1] - L[i]);
    X[s] = F[i][0] + t * (F[i + 1][0] - F[i][0]); Y[s] = F[i][1] + t * (F[i + 1][1] - F[i][1]);
  }
}

/**
 * Which way a line heads at each of its points, and how it bends there.
 * @param {Float32Array} X @param {Float32Array} Y @param {number} lap @param {number} n @param {boolean} open
 */
function bends(X, Y, lap, n, open) {
  const wrap = wrapper(lap, open);
  // direction along the course, over a long enough span that the tapes 25 m out from the
  // center run smooth rather than zigzagging
  const tx0 = new Float32Array(n), ty0 = new Float32Array(n);
  for (let p = 0; p < n; p++) { const a = wrap(p - 6), b = wrap(p + 6); tx0[p] = X[b] - X[a]; ty0[p] = Y[b] - Y[a]; }
  const TX = new Float32Array(n), TY = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    let tx = 0, ty = 0; for (let j = -6; j <= 6; j++) { const q = wrap(p + j); tx += tx0[q]; ty += ty0[q]; }
    const L = Math.hypot(tx, ty) || 1; TX[p] = tx / L; TY[p] = ty / L;
  }
  // signed curvature (left turns positive), lightly smoothed: used to keep offsets on the
  // inside of a tight bend from crossing its center
  const Kr = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 5), b = wrap(p + 5);
    Kr[p] = angDiff(Math.atan2(TY[b], TX[b]), Math.atan2(TY[a], TX[a])) / 10;
  }
  const K = open ? openBlur(Kr, n, () => 8, false) : loopBlur(Kr, n, lap, () => 8);
  return { TX, TY, K };
}

/** The plan of a race on its real route (route.js): its line as it is, from its start to its finish. @param {Course} course @param {import('./route.js').Route} R
 * @param {Parameters<typeof buildPlan>[1]} tr @param {Map<string, Plan & { src: object }>} byKey @param {string} key @returns {Plan} */
function routePlan(course, R, tr, byKey, key) {
  const lap = tr.lap, n = lap + 1, { hwL, terrL } = widths(course, tr, n);
  const plan = { lap, n, open: true, X: R.X, Y: R.Y, ...bends(R.X, R.Y, n, n, true), hwL, terrL, mk: R.placed.k, placed: R.placed, ovals: [], src: course.s };
  if (byKey.size > 32) byKey.clear();
  byKey.set(key, plan);
  return plan;
}

const longKey = (/** @type {{ D: number, lap: number, width: ArrayLike<number> }} */ tr) => `${tr.D}:${tr.lap}:${Math.round(tr.width[0] * 100)}`;
/** @param {Course} course @param {{ D: number, lap: number, width: ArrayLike<number> }} tr */
const longKept = (course, tr) => PLAN_CACHE.get(course.map)?.get(longKey(tr))?.src === course.s;
/** one lap of it @param {Course} course @param {{ lap: number, width: ArrayLike<number> }} tr */
const lapOf = (course, tr) => new Track(course, Math.floor(tr.lap), { startWidth: tr.width[0] });
/**
 * A race of more than one lap over a cross country course: every lap on the line of the course as it's raced once around,
 * and where that ends away from its start, a link from each lap to the next (the last runs on to the finish).
 * (It was smoothed as a loop, its finish pulled around to its start: up to 194 m from the ground, trees and stands beside it.)
 * @param {Course} course @param {{ lap: number, D: number, offset: number, width: ArrayLike<number>, linkAt: (s: number) => number }} tr @returns {Plan}
 */
function longPlan(course, tr) {
  const key = longKey(tr);
  let byKey = PLAN_CACHE.get(course.map);
  if (!byKey) PLAN_CACHE.set(course.map, (byKey = new Map()));
  const hit = byKey.get(key);
  if (hit?.src === course.s) return hit;
  const once = buildPlan(course, lapOf(course, tr)), { hwL } = widths(course, tr, once.n);
  /** @type {Plan & { src: object }} */
  const plan = { ...once, hwL, src: course.s };
  if (once.open && course.link) {
    const l = plan.link = linkOf(plan, course.link);
    // (the start funnel of a race that starts on it)
    for (let i = 0; i <= tr.D; i++) { const q = tr.linkAt(i); if (q >= 0) { const k = Math.min(l.m - 1, q | 0); l.hw[k] = Math.max(l.hw[k], tr.width[i] / 2); } }
  }
  byKey.set(key, plan);
  return plan;
}

/**
 * The link of a plan: a smooth line from where it leaves the lap, through its course's points, to where it joins the next.
 * @param {{ lap: number, X: ArrayLike<number>, Y: ArrayLike<number>, TX: ArrayLike<number>, TY: ArrayLike<number>, placed?: Plan['placed'] }} P
 * @param {NonNullable<Course['link']>} of @returns {Link}
 */
export function linkOf({ lap, X, Y, TX, TY, placed = { k: 1, ox: 0, oy: 0 } }, of) {
  const a = Math.floor(lap) - of.out, b = of.back, len = of.out + of.back, m = len + 1, n = of.at.length + 1, h = len / n, N = 4 * len;
  // a cubic spline through the points, setting off and coming in the way the course heads there
  const spline = (/** @type {number[]} */ q, /** @type {number} */ s0, /** @type {number} */ s1) => {
    const d = new Float64Array(n + 1), c = new Float64Array(n + 1);
    d[0] = s0;
    for (let i = 1; i < n; i++) { const w = 1 / (4 - c[i - 1]); c[i] = w; d[i] = ((3 * (q[i + 1] - q[i - 1])) / h - d[i - 1]) * w; }
    d[n] = s1;
    for (let i = n - 1; i > 0; i--) d[i] -= c[i] * d[i + 1];
    return Float64Array.from({ length: N + 1 }, (_, j) => {
      const u = (j / N) * n, i = Math.min(n - 1, Math.floor(u)), t = u - i, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * q[i] + (t3 - 2 * t2 + t) * h * d[i] + (3 * t2 - 2 * t3) * q[i + 1] + (t3 - t2) * h * d[i + 1];
    });
  };
  const px = spline([X[a], ...of.at.map((p) => p[0] * placed.k + placed.ox), X[b]], TX[a], TX[b]);
  const py = spline([Y[a], ...of.at.map((p) => placed.oy - p[1] * placed.k), Y[b]], TY[a], TY[b]);
  const cum = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) cum[i] = cum[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
  const [x, y, tx, ty, K] = [0, 0, 0, 0, 0].map(() => new Float32Array(m));
  for (let i = 0, j = 0; i < m; i++) {
    const t = (i / len) * cum[N];
    while (j < N - 1 && cum[j + 1] < t) j++;
    const f = clamp((t - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), 0, 1);
    x[i] = px[j] + (px[j + 1] - px[j]) * f; y[i] = py[j] + (py[j + 1] - py[j]) * f;
  }
  for (let i = 0; i < m; i++) {
    const p = Math.max(0, i - 2), q = Math.min(m - 1, i + 2), L = Math.hypot(x[q] - x[p], y[q] - y[p]) || 1;
    tx[i] = (x[q] - x[p]) / L; ty[i] = (y[q] - y[p]) / L;
  }
  tx[0] = TX[a]; ty[0] = TY[a]; tx[len] = TX[b]; ty[len] = TY[b];
  for (let i = 0; i < m; i++) {
    const p = Math.max(0, i - 5), q = Math.min(len, i + 5);
    K[i] = angDiff(Math.atan2(ty[q], tx[q]), Math.atan2(ty[p], tx[p])) / (q - p);
  }
  return { a, b, m, X: x, Y: y, TX: tx, TY: ty, K, hw: new Float32Array(m).fill(of.w / 2), of };
}

/** The way the course heads at race meter s, and how it bends there. @param {Plan} plan
 * @param {{ offset: number, linkAt: (s: number) => number }} tr @param {number} s @returns {[number, number, number]} */
export function wayAt(plan, tr, s) {
  const l = plan.link, q = l ? tr.linkAt(s) : -1;
  if (l && q >= 0) { const i = Math.min(l.m - 1, q | 0); return [l.TX[i], l.TY[i], l.K[i]]; }
  const p = (tr.offset + s) % plan.lap | 0;
  return [plan.TX[p], plan.TY[p], plan.K[p]];
}

/**
 * The widest the course gets at each lap meter (the start funnel included), and how far a trail
 * there wiggles (none on a bridge).
 * @param {Course} course @param {{ lap: number, D: number, offset: number, width: ArrayLike<number>, linkAt: (s: number) => number }} tr
 * @param {number} n
 */
function widths(course, tr, n) {
  const wrap = wrapper(tr.lap), hwL = new Float32Array(n), ampRaw = new Float32Array(n);
  /** @type {Terrain[]} */
  const terrL = new Array(n);
  const secs = course.s, nSec = secs.length;
  let si = 0;
  for (let p = 0; p < n; p++) {
    while (si < nSec - 1 && p >= secs[si][1]) si++;
    const sx = p >= secs[si][0] && p < secs[si][1] ? secs[si] : secs[nSec - 1];
    hwL[p] = sx[4] / 2; terrL[p] = sx[3];
    ampRaw[p] = sx[4] < 12 ? AMP[sx[3]] : 0;
  }
  for (let i = 0; i <= tr.D; i++) { if (tr.linkAt(i) >= 0) continue; const p = wrap(tr.offset + i); hwL[p] = Math.max(hwL[p], tr.width[i] / 2); }
  for (const f of course.features) {
    if (f.type !== 'bridge') continue;
    const len = f.len ?? 0;
    for (let p = Math.floor(f.at - len); p < f.at + len; p++) ampRaw[wrap(p)] = 0;
  }
  return { hwL, terrL, ampRaw };
}

/**
 * The map drawing smoothed as a loop: a window that follows the course width, changing
 * gradually (a window that jumps in size would put a kink of its own where the width
 * jumps), then fixed-size passes to take out the ripple a varying window leaves behind.
 * @param {Float32Array} bx @param {Float32Array} by @param {Float32Array} hwL @param {number} lap
 * @returns {[Float32Array, Float32Array]}
 */
function smoothLoop(bx, by, hwL, lap, open = false, exact = false) {
  const wrap = wrapper(lap, open), rad = new Float32Array(lap);
  for (let p = 0; p < lap; p++) { let m = 0; for (let j = -80; j <= 80; j += 4) m += hwL[wrap(p + j)]; rad[p] =
      clamp((m / 41) * 1.6, 10, 90); }
  /** @param {number} p */
  const byWidth = (p) => Math.round(rad[p]);
  /** @param {Float32Array} v @param {(p: number) => number} r */
  const blur = (v, r) => open ? openBlur(v, lap, r, true) : loopBlur(v, lap, lap, r);
  if (exact) { for (let it = 0; it < 3; it++) { bx = blur(bx, () => 5); by = blur(by, () => 5); } return [bx, by]; }
  for (let it = 0; it < 4; it++) { bx = blur(bx, byWidth); by = blur(by, byWidth); }
  for (let it = 0; it < 3; it++) { bx = blur(bx, () => 8); by = blur(by, () => 8); }
  return [bx, by];
}

/**
 * An indoor oval is laid out exactly: straights and bends of its own measure.
 * @param {Course} course @param {number} n @returns {[Float32Array, Float32Array]}
 */
function ovalLine(course, n) {
  const g = ovalOf(course), O = { r: g.R, cx0: -g.str / 2,
      cx1: g.str / 2, cy: 0, bend: g.bend, str: g.str, lap: g.lap };
  const bx = new Float32Array(n), by = new Float32Array(n);
  for (let p = 0; p < n; p++) { const [x, y] = ovalPoint(O, p); bx[p] = x; by[p] = -y; }
  return [bx, by];
}

/** The line moved so that its point a is at `to`, eased into over the `ease` meters before a.
 * @param {[Float32Array, Float32Array]} line @param {number} a @param {[number, number]} to @param {number} ease */
function bendTo([cx, cy], a, to, ease) {
  const dx = to[0] - cx[a], dy = to[1] - cy[a];
  for (let p = Math.max(0, a - ease); p < cx.length; p++) { const q = Math.min(1, (p - a + ease) / ease), e = q * q * (3 - 2 * q); cx[p] += dx * e; cy[p] += dy * e; }
}

/**
 * A cross country course that runs onto a track (Mt. SAC's finish in Hilmer Lodge Stadium) gets a
 * true 400 m oval there: two 84.39 m straights and two half circles, laid where the traced line
 * goes around, the course's center line as far out from the curb as it is wide. A traced line of
 * map points wobbled through the bends and kinked on the straights. Eased in from the trail.
 * @param {Course} course @param {[Float32Array, Float32Array]} line @param {number} lap @param {number} n
 * @param {{ k: number, ox: number, oy: number }} placed where a map point lands
 * @returns {TrackOval[]} each oval whole, as it lies on the ground
 */
// eslint-disable-next-line max-params -- the line, how long it is, and where its map lies
function trueOvals(course, [cx, cy], lap, n, placed) {
  /** @type {TrackOval[]} */ const out = [];
  for (const [a0, b0, , terr, w] of course.s) {
    if (terr !== 'track' || b0 - a0 < 120) continue;
    const a = Math.max(0, Math.ceil(a0)), b = Math.min(n - 1, Math.floor(b0)), N = b - a;
    // where the stadium is, and which way it lies: the middle and long axis of the traced loop
    let mx = 0, my = 0;
    for (let p = a; p < b; p++) { mx += cx[p]; my += cy[p]; }
    mx /= N; my /= N;
    let sxx = 0, syy = 0, sxy = 0;
    for (let p = a; p < b; p++) { const dx = cx[p] - mx, dy = cy[p] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
    const real = course.exact ? course.oval400 : undefined; // (the track itself, measured)
    const str = real?.str ?? 84.39, R = (real?.r ?? 36.8) + w / 2, L = 2 * str + 2 * Math.PI * R;
    /** the oval's point t meters around from the start of the far end's bend @param {number} t @returns {[number, number]} */
    const ov = (t) => { flat(t, UV, 0); const u = UV[0], v = UV[1]; return [mx + u * ux - v * uy, my + u * uy + v * ux]; };
    const UV = new Float64Array(2);
    /** the same before it is turned and set down, into S at i @param {number} t @param {Float64Array} S @param {number} i */
    const flat = (t, S, i) => {
      t = ((t % L) + L) % L;
      let u, v;
      if (t < Math.PI * R) { const q = t / R - Math.PI / 2; u = str / 2 + R * Math.cos(q); v = R * Math.sin(q); }
      else if (t < Math.PI * R + str) { u = str / 2 - (t - Math.PI * R); v = R; }
      else if (t < 2 * Math.PI * R + str) { const q = (t - Math.PI * R - str) / R + Math.PI / 2; u = -str / 2 + R *
          Math.cos(q); v = R * Math.sin(q); }
      else { u = -str / 2 + (t - 2 * Math.PI * R - str); v = -R; }
      S[i] = u; S[i + 1] = v;
    };
    // the way around and starting point that lie closest to the traced line all the way around
    const k = a;
    let t0 = 0, dir = 1;
    // (a course traced exactly: its middle found too, and which way it lies, as the traced line most of the way around has
    // them: three quarters of a lap's mean and spread lie toward the quarter that's there)
    /** how far the traced line lies off the oval started t round, going d (no further than it takes to be past most: it
     * only grows) @param {number} t @param {number} d @param {number} most */
    const off = (t, d, most) => {
      const known = seen[d > 0 ? 0 : 1], S = known.get(t) ?? new Float64Array(2 * Math.ceil(N / 6)).fill(NaN);
      if (!known.has(t)) known.set(t, S);
      let e = 0;
      for (let p = a, i = 0; p < b && e < most; p += 6, i += 2) {
        if (Number.isNaN(S[i])) flat(t + d * (p - k), S, i);
        const u = S[i], v = S[i + 1];
        e += (mx + u * ux - v * uy - cx[p]) ** 2 + (my + u * uy + v * ux - cy[p]) ** 2;
      }
      return e;
    };
    /** the points off() asks for, before the oval is turned and set down: the same at each of the angles tried @type {Map<number, Float64Array>[]} */
    const seen = [new Map(), new Map()];
    for (let pass = 0; pass < (course.exact ? 3 : 1); pass++) {
      let best = Infinity, thB = th, tB = t0, dB = dir;
      const ths = course.exact ? Array.from({ length: 41 }, (_, i) => th + (i - 20) * (pass ? 0.005 : 0.03)) : [th];
      for (const tq of ths) {
        ux = Math.cos(tq); uy = Math.sin(tq);
        // every 4 m around and then the meters either side of the best of those (every meter round, at every angle,
        // was most of a second); once the angle's close, only near where it was and the same way around
        for (const d of pass ? [dir] : [1, -1]) {
          let bt = 0, be = Infinity;
          const [lo, hi, st] = pass ? [t0 - 12, t0 + 12, 1] : [0, L, 4];
          for (let t = lo; t < hi; t += st) { const e = off(t, d, be); if (e < be) { be = e; bt = t; } }
          if (!pass) for (let t = bt - 3; t <= bt + 3; t++) { const e = off(t, d, be); if (e < be) { be = e; bt = t; } }
          if (be < best) { best = be; tB = ((bt % L) + L) % L; dB = d; thB = tq; }
        }
      }
      t0 = tB; dir = dB;
      th = thB; ux = Math.cos(th); uy = Math.sin(th);
      if (!course.exact) break;
      let dx = 0, dy = 0;
      for (let p = a; p < b; p++) { const [x, y] = ov(t0 + dir * (p - k)); dx += cx[p] - x; dy += cy[p] - y; }
      mx += dx / N; my += dy / N;
    }
    // a finish on the track is where a straight ends (the finish line at the end of the home straight)
    // (a course traced exactly keeps the oval where the map has it, as it best fits)
    if (course.exact) {
      if (real) { // where the track itself was measured: the course moved onto it, the trail in bent to meet it
        mx = real.at[0] * placed.k + placed.ox; my = -real.at[1] * placed.k + placed.oy; ux = Math.cos(real.turn); uy = Math.sin(real.turn);
        const ends = [Math.PI * R + str, L].map((te) => (((te - dir * (lap - a)) % L) + L) % L), far = (/** @type {number} */ t) => Math.min(Math.abs(t - t0), L - Math.abs(t - t0));
        t0 = far(ends[0]) < far(ends[1]) ? ends[0] : ends[1];
        if (real.str) { // (its own straights measured too: the finish stays where the map has it on them)
          let be = Infinity;
          for (let t = 0; t < L; t++) { const e = off(t, dir, be); if (e < be) { be = e; t0 = t; } }
        }
        bendTo([cx, cy], a, ov(t0), real.ease);
      }
      out.push({ x: mx, y: my, ux, uy, str, r: R - w / 2, w, a, b, t0, dir });
      easeOval(cx, cy, [a, b], (p) => ov(t0 + dir * (p - k)), b0 >= lap - 1);
      if (real?.str && b0 >= lap - 1) { // the way on from the finish leaves from where the track has it
        const [x, y] = ov(t0 + dir * (lap - k)), dx = x - cx[0], dy = y - cy[0];
        for (let p = 0; p < real.ease; p++) { const q = 1 - p / real.ease, e = q * q * (3 - 2 * q); cx[p] += dx * e; cy[p] += dy * e; }
      }
      continue;
    }
    if (b0 >= lap - 1) {
      const ends = [Math.PI * R + str, L].map((te) => (((te - dir * (b - a)) % L) + L) % L);
      /** @param {number} t */
      const far = (t) => Math.min(Math.abs(t - t0), L - Math.abs(t - t0));
      t0 = far(ends[0]) < far(ends[1]) ? ends[0] : ends[1];
    }
    // then turned and moved to meet the trail exactly where it comes onto the track, heading the
    // way it heads, so it runs straight on to the oval without an S
    const [ox, oy] = ov(t0), [ax, ay] = ov(t0 + dir), [bx, by] = ov(t0 - dir), i0 = Math.max(0, a - 3);
    const phi = Math.atan2(cy[a + 3] - cy[i0], cx[a + 3] - cx[i0]) - Math.atan2(ay - by, ax - bx);
    const c = Math.cos(phi), sn = Math.sin(phi), px = cx[a], py = cy[a];
    const end = b0 >= lap - 1; // the finish: nothing after it to ease back to
    out.push({ x: px + (mx - ox) * c - (my - oy) * sn, y: py + (mx - ox) * sn + (my - oy) * c, ux: ux * c - uy * sn, uy: ux * sn + uy * c, str, r: R - w / 2, w, a, b, t0, dir });
    for (let p = a; p <= b; p++) {
      const [x0, y0] = ov(t0 + dir * (p - a)), x = px + (x0 - ox) * c - (y0 - oy) * sn, y = py + (x0 - ox) * sn + (y0 - oy) * c;
      let e = Math.min(1, (p - a) / 8);
      if (!end) e = Math.min(e, (b - p) / 60);
      e = e * e * (3 - 2 * e);
      cx[p] += (x - cx[p]) * e; cy[p] += (y - cy[p]) * e;
    }
  }
  return out;
}

/**
 * The point t meters around a course's running track (measured down its middle), off meters out from the middle: the
 * far end's bend first, then the straight, the near bend and the other straight. @param {TrackOval} o @param {number} t @param {number} [off]
 * @returns {[number, number]}
 */
export function onOval({ x, y, ux, uy, str, r, w }, t, off = 0) {
  const R = r + w / 2, B = Math.PI * R, L = 2 * (str + B), q = ((t % L) + L) % L, d = R + off;
  let u, v;
  if (q < B) { u = str / 2 + d * Math.sin(q / R); v = -d * Math.cos(q / R); }
  else if (q < B + str) { u = str / 2 - (q - B); v = d; }
  else if (q < 2 * B + str) { const k = (q - B - str) / R; u = -str / 2 - d * Math.sin(k); v = d * Math.cos(k); }
  else { u = q - 2 * B - 1.5 * str; v = -d; }
  return [x + u * ux - v * uy, y + u * uy + v * ux];
}
/** all the way around it, down its middle (m) @param {TrackOval} o */
export const ovalAround = (o) => 2 * (o.str + Math.PI * (o.r + o.w / 2));

/**
 * The traced line moved onto the oval between a and b, eased in from the trail over 20 m (and back
 * out to it over 60, unless it finishes there). @param {Float32Array} cx @param {Float32Array} cy
 * @param {number[]} ab @param {(p: number) => [number, number]} ov @param {boolean} end
 */
function easeOval(cx, cy, [a, b], ov, end) {
  for (let p = a; p <= b; p++) {
    const [x, y] = ov(p);
    let e = Math.min(1, (p - a) / 20);
    if (!end) e = Math.min(e, (b - p) / 60);
    e = e * e * (3 - 2 * e);
    cx[p] += (x - cx[p]) * e; cy[p] += (y - cy[p]) * e;
  }
}

/**
 * Narrow trails wind: an offset across the line of amp meters, two waves of whole numbers per
 * lap (so the wiggle meets itself where the lap wraps), their phases seeded by the course.
 * @param {string} id @param {[Float32Array, Float32Array]} line @param {Float32Array} amp
 * @param {{ lap: number, n: number, open: boolean }} at @returns {[Float32Array, Float32Array]}
 */
function wiggle(id, [bx, by], amp, { lap, n, open }) {
  const wrap = wrapper(lap, open), rng = new RNG(hashStr(id) + 5);
  const ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU);
  const w1 = Math.max(1, Math.round(lap / (26 * TAU))) * TAU / lap, w2 = Math.max(1,
      Math.round(lap / (11.5 * TAU))) * TAU / lap;
  const X = new Float32Array(n), Y = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 4), b = wrap(p + 4);
    let tx = bx[b] - bx[a], ty = by[b] - by[a]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    const off = amp[p] * (0.62 * Math.sin(p * w1 + ph1) + 0.38 * Math.sin(p * w2 + ph2));
    X[p] = bx[p] + ty * off; Y[p] = by[p] - tx * off;
  }
  return [X, Y];
}

/**
 * Resample a closed loop so its points are evenly spaced, `lap` of them to the loop (n in all).
 * @param {Float32Array} bx @param {Float32Array} by @param {number} lap @param {number} n
 * @returns {[Float32Array, Float32Array]}
 */
function resample(bx, by, lap, n, open = false, exact = false, placed = { k: 1, ox: 0, oy: 0 }) {
  const cum = new Float64Array(lap + 1);
  for (let p = 1; p <= lap; p++) { const q = p % lap; cum[p] = cum[p - 1] + Math.hypot(bx[q] - bx[p - 1],
      by[q] - by[p - 1]); }
  // (a course that doesn't close: measured to its last point, not back across to the start)
  if (open) cum[lap] = cum[lap - 1] + 1e-6;
  const Ltot = open ? cum[lap - 1] : cum[lap], rx = new Float32Array(n), ry = new Float32Array(n);
  // scaled to the lap's length: a course traced exactly about its middle, so it stays where its map
  // has it (others about the map's corner, as their times were set)
  let mx = 0, my = 0;
  if (exact) { for (let p = 0; p < lap; p++) { mx += bx[p]; my += by[p]; } mx /= lap; my /= lap; }
  const sc = (open ? lap - 1 : lap) / Ltot;
  for (let p = 0, j = 0; p < n; p++) {
    const t = open ? (Math.min(p, lap - 1) / (lap - 1)) * Ltot : ((p % lap) / lap) * Ltot;
    while (j < lap - 1 && cum[j + 1] < t) j++;
    if (cum[j] > t) j = 0;
    const f = (t - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), q = (j + 1) % lap;
    rx[p] = mx + (bx[j] + (bx[q] - bx[j]) * f - mx) * sc; ry[p] = my + (by[j] + (by[q] - by[j]) * f - my) * sc;
  }
  // where a map point lands in the world now: x = mx * k + ox, y = -my * k + oy
  placed.ox = mx * (1 - sc); placed.oy = my * (1 - sc); placed.k *= sc;
  return [rx, ry];
}
