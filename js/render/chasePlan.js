// The behind view's own copy of the course plan, with every bend at least a little wider than
// the course is there. The plan (sim/plan.js) can bend tighter than a wide field (Mt. SAC's
// start: a 16 m radius on a 45 m field), and squeezing offsets on the inside of such a bend
// (ChaseView.side) swung the camera round and slid runners across the field. Here those bends
// are eased out on the map, and the lap measured out again a metre a sample. Only the picture
// uses this; the race runs on the plan as it is.

import { angDiff, wrapper } from '../sim/plan.js';

/** @typedef {Float32Array | Float64Array} Arr */
/**
 * @typedef {{ lap: number, n: number, open?: boolean, X: Arr, Y: Arr, TX: Arr, TY: Arr, K: Arr, hwL: Arr,
 *   terrL: string[] | ArrayLike<string> }} Plan
 */

const MARGIN = 1.35; // a bend's radius at least this many half-widths of the course there
/** @type {WeakMap<Plan, Plan>} */
const plans = new WeakMap();

/**
 * The plan's direction and curvature, worked out as plan.js does.
 * @param {Arr} X @param {Arr} Y @param {number} lap @param {number} n
 */
function bendsOf(X, Y, lap, n, open = false) {
  const wrap = wrapper(lap, open);
  const tx0 = new Float32Array(n), ty0 = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 6), b = wrap(p + 6);
    tx0[p] = X[b] - X[a]; ty0[p] = Y[b] - Y[a];
  }
  const TX = new Float32Array(n), TY = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    let tx = 0, ty = 0;
    for (let j = -6; j <= 6; j++) { const q = wrap(p + j); tx += tx0[q]; ty += ty0[q]; }
    const L = Math.hypot(tx, ty) || 1;
    TX[p] = tx / L; TY[p] = ty / L;
  }
  const Kr = new Float32Array(n), K = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 5), b = wrap(p + 5);
    Kr[p] = angDiff(Math.atan2(TY[b], TX[b]), Math.atan2(TY[a], TX[a])) / 10;
  }
  for (let p = 0; p < n; p++) { let m = 0; for (let j = -8; j <= 8; j++) m += Kr[wrap(p + j)]; K[p] = m / 17; }
  return { TX, TY, K };
}

// a course traced line for line off a map (Mt. SAC) keeps the corners the tracing made where a road meets a
// road (traced): there every bend is eased to a radius of at least 2.6 half-widths, and never under 10 m
/** how far a bend at p is from being wide enough (> 0: too tight) @param {Arr} K @param {Arr} hwL @param {number} p
 * @param {boolean} traced */
const over = (K, hwL, p, traced) => Math.abs(K[p]) * (traced ? Math.max(hwL[p] * 2.6, 10) : hwL[p] * MARGIN) - 1;

/** @param {Plan} plan @param {boolean} [exact] a course traced off its map, corners and all @returns {Plan} */
export function chasePlan(plan, exact = false) {
  const g = chasePlanSteps(plan, exact);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** chasePlan, a few of its passes at a time (ChaseView.buildSteps) @param {Plan} plan @param {boolean} [exact]
 * @returns {Generator<void, Plan>} */
export function* chasePlanSteps(plan, exact = false) {
  let P = plans.get(plan);
  if (!P) { P = yield* ease(plan, exact); plans.set(plan, P); }
  return P;
}

/**
 * Each point eased toward the average of its neighbours rad[p] round it, by w[p] times k.
 * @param {Arr} X @param {Arr} Y @param {Float32Array} w @param {number} k
 * @param {{ rad: Int32Array, open: boolean }} o
 */
function smoothPass(X, Y, w, k, { rad, open }) {
  const lap = rad.length, wrap = wrapper(lap), nx = Float64Array.from(X), ny = Float64Array.from(Y), L = lap - 1;
  for (let p = 0; p < lap; p++) {
    const wp = w[p];
    if (!wp) continue;
    const rp = rad[p];
    let sx = 0, sy = 0;
    for (let j = -rp; j <= rp; j++) {
      const i = p + j;
      // past the ends of a course that doesn't close, reflected through the end point
      if (open && (i < 0 || i > L)) {
        const e = i < 0 ? 0 : L, q = Math.max(0, Math.min(L, 2 * e - i));
        sx += 2 * X[e] - X[q]; sy += 2 * Y[e] - Y[q];
      } else { const q = wrap(i); sx += X[q]; sy += Y[q]; }
    }
    nx[p] = X[p] + (sx / (2 * rp + 1) - X[p]) * wp * k; ny[p] = Y[p] + (sy / (2 * rp + 1) - Y[p]) * wp * k;
  }
  // easing cuts the corner and bunches the points there: measured out again, so the curvature
  // is per metre (bunched points hid how tight a bend still was)
  return respace(nx, ny, lap, lap, { open });
}

/** @param {Plan} plan @param {boolean} traced @returns {Generator<void, Plan>} */
function* ease(plan, traced) {
  const { lap, n, hwL } = plan, open = !!plan.open;
  if (!(lap > 60)) return plan;
  let tight = false;
  for (let p = 0; p < lap && !tight; p++) tight = over(plan.K, hwL, p, traced) > 0;
  if (!tight) return plan;
  const wrap = wrapper(lap, open);
  /** @type {Arr} */ let X = Float64Array.from(plan.X.subarray(0, lap));
  /** @type {Arr} */ let Y = Float64Array.from(plan.Y.subarray(0, lap));
  /** @type {Arr} */
  let K = plan.K;
  const w = new Float32Array(lap), used = new Float32Array(lap);
  // the smoothing window follows the course's width, eased along the lap (a window that steps
  // where the width steps left the line zigzagging there)
  const rad = new Int32Array(lap);
  for (let p = 0; p < lap; p++) {
    let m = 0;
    for (let j = -25; j <= 25; j++) m += hwL[wrap(p + j)];
    rad[p] = Math.round(Math.min(40, Math.max(4, m / 51)));
  }
  for (let it = 0; it < (traced ? 600 : 200); it++) {
    yield;
    // fully near a bend that's too tight, tapering off over a course width or two either side
    w.fill(0);
    let any = false;
    for (let p = 0; p < lap; p++) {
      if (over(K, hwL, p, traced) <= 0) continue;
      any = true;
      const R = Math.round(Math.max(12, hwL[p] * 2.5));
      for (let j = -R; j <= R; j++) {
        const q = wrap(p + j), u = 1 - Math.abs(j) / (R + 1);
        w[q] = Math.max(w[q], u * u * (3 - 2 * u));
      }
    }
    if (!any) break;
    for (let p = 0; p < lap; p++) used[p] = Math.max(used[p], w[p]);
    [X, Y] = smoothPass(X, Y, w, 0.6, { rad, open });
    yield;
    K = bendsOf(X, Y, lap, lap, open).K;
  }
  // a last light pass where the line was eased takes out any ripple the passes left
  for (let it = 0; it < 2; it++) [X, Y] = smoothPass(X, Y, used, 1, { rad: new Int32Array(lap).fill(4), open });
  yield;
  const [OX, OY] = respace(X, Y, lap, n, { T: Float32Array, open });
  yield;
  return { ...plan, X: OX, Y: OY, ...bendsOf(OX, OY, lap, n, open) };
}

/**
 * The lap measured out again evenly from point 0, n points, keeping its length in samples (the
 * few metres the eased corners cut are spread over the whole lap).
 * @param {Arr} X @param {Arr} Y @param {number} lap @param {number} n
 * @param {{ T?: Float64ArrayConstructor | Float32ArrayConstructor, open?: boolean }} [o]
 * @returns {[Arr, Arr]}
 */
function respace(X, Y, lap, n, { T = Float64Array, open = false } = {}) {
  const cum = new Float64Array(lap + 1);
  for (let p = 1; p <= lap; p++) { const q = p % lap; cum[p] = cum[p - 1] +
      Math.hypot(X[q] - X[p - 1], Y[q] - Y[p - 1]); }
  // (a course that doesn't close: measured to its last point, not back across to the start)
  if (open) cum[lap] = cum[lap - 1] + 1e-6;
  const Ltot = open ? cum[lap - 1] : cum[lap], OX = new T(n), OY = new T(n);
  for (let p = 0, j = 0; p < n; p++) {
    const t = open ? (Math.min(p, lap - 1) / (lap - 1)) * Ltot : ((p % lap) / lap) * Ltot;
    if (p % lap === 0) j = 0;
    while (j < lap - 1 && cum[j + 1] < t) j++;
    const f = (t - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), q = (j + 1) % lap;
    OX[p] = X[j] + (X[q] - X[j]) * f; OY[p] = Y[j] + (Y[q] - Y[j]) * f;
  }
  return [OX, OY];
}
