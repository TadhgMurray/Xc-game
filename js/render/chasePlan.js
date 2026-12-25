// The behind view's own copy of the course plan, with every bend at least a little wider than
// the course is there. The plan (sim/plan.js) can bend tighter than a wide field (Mt. SAC's
// start: a 16 m radius on a 45 m field), and squeezing offsets on the inside of such a bend
// (ChaseView.side) swung the camera round and slid runners across the field. Here those bends
// are opened out on the map, each in its own stretch: as long as before, so runners keep their speed
// through it, and never far from where the course has it, so the fences, trees and photo around it still
// fit. Everything outside those stretches stays exactly where it was. (Smoothing the bends and then
// spacing the whole lap out again shrank loops, Holyrood's 1,500 m lap to 1,067 m, and drew the rest of
// the lap up to hundreds of meters from its place.) Only the picture uses this; the race runs on the plan as it is.

import { angDiff, wrapper } from '../sim/plan.js';

/** @typedef {Float32Array | Float64Array} Arr */
/**
 * @typedef {{ lap: number, n: number, open?: boolean, ovals?: import('../sim/plan.js').TrackOval[], X: Arr, Y: Arr, TX: Arr, TY: Arr, K: Arr, hwL: Arr,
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

const OPEN = 1.6; // half-widths of radius a bend is opened to where it's under MARGIN
const H = 4; // the solve's points are this many meters apart
const NEAR = 16; // a bend is as wide as the course gets within this many meters (a start's full width begins all at once)
// how far a bend is moved at most (m, and a meter or two more where it pulls hardest), even if it stays tighter than it
// should be: from there side() squeezes what's inside it, evenly, as the bend itself is now a smooth one
const CAP = 14, CAP_TRACED = 12;

/** The lap meters a running track holds the line to it. (Not the last 60 m of a finish on one in a race of more laps: it turns
 * off there for the start of the next.) @param {{ a: number, b: number }} o @param {number} lap @param {boolean} open @returns {[number, number]} */
const held = (o, lap, open) => [Math.ceil(o.a), Math.min(lap, Math.floor(o.b) + 1) - (!open && o.b >= lap - 1 ? 60 : 0)];

/**
 * The stretches of the lap to open out: around each bend that's too tight, far enough either side for the line to
 * leave its place and come back to it gently. From a up to b (past the lap's end where one runs over the finish).
 * @param {Uint8Array} tight @param {Arr} hwL @param {boolean} open @param {{ a: number, b: number }[]} [ovals]
 * @returns {[number, number][]}
 */
function stretches(tight, hwL, open, ovals = []) {
  const lap = tight.length, near = new Uint8Array(lap);
  for (let p = 0; p < lap; p++) {
    if (!tight[p]) continue;
    const R = Math.round(60 + hwL[p] * 3);
    for (let q = p - R; q <= p + R; q++) if (!open || (q >= 0 && q < lap)) near[((q % lap) + lap) % lap] = 1;
  }
  // (never on a running track: its bends are as they are, and the runners keep to its lanes)
  for (const o of ovals) near.fill(0, ...held(o, lap, open));
  let from = 0;
  if (!open) {
    from = near.indexOf(0);
    // (all of a short lap: held at the meter furthest from any tight bend)
    if (from < 0) {
      const d = new Float64Array(lap).fill(1e9);
      for (let i = 1; i < 2 * lap; i++) d[i % lap] = tight[i % lap] ? 0 : Math.min(d[i % lap], d[(i - 1) % lap] + 1);
      for (let i = 2 * lap; i > 0; i--) d[i % lap] = Math.min(d[i % lap], d[(i + 1) % lap] + 1);
      from = d.indexOf(Math.max(...d));
      return [[from, from + lap]];
    }
  }
  /** @type {[number, number][]} */ const out = [];
  for (let i = 0; i < lap; i++) {
    const q = from + i;
    if (!near[q % lap]) continue;
    const last = out.at(-1);
    if (last?.[1] === q - 1) last[1] = q; else out.push([q, q]);
  }
  return out;
}

/**
 * Solves A x = b in place for a symmetric band matrix, factored once by bandOf: A has two bands either side.
 * @param {Float64Array} A rows of [diagonal, next, the one after] @param {number} n
 */
function bandOf(A, n) {
  const D = new Float64Array(n), L1 = new Float64Array(n), L2 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    D[i] = A[3 * i] - (i > 0 ? L1[i - 1] ** 2 * D[i - 1] : 0) - (i > 1 ? L2[i - 2] ** 2 * D[i - 2] : 0);
    L1[i] = (A[3 * i + 1] - (i > 0 ? L2[i - 1] * L1[i - 1] * D[i - 1] : 0)) / D[i];
    L2[i] = A[3 * i + 2] / D[i];
  }
  return (/** @type {Float64Array} */ b) => {
    for (let i = 0; i < n; i++) b[i] -= (i > 0 ? L1[i - 1] * b[i - 1] : 0) + (i > 1 ? L2[i - 2] * b[i - 2] : 0);
    for (let i = n - 1; i >= 0; i--) b[i] = b[i] / D[i] - (i + 1 < n ? L1[i] * b[i + 1] : 0) - (i + 2 < n ? L2[i] * b[i + 2] : 0);
  };
}

/**
 * One stretch opened out: a line of points H meters apart, its first two and last two held, that wants to keep its
 * length, to bend no tighter than kMax, and to stay by its place. Each pass takes the nearest line that meets each
 * wish on its own, then the line closest to all of them (the matrix never changes, so it's factored once).
 * @param {Float64Array} X0 @param {Float64Array} Y0 @param {Float64Array} kMax
 * @param {number} cap how far a point may move (m), or little more
 * @returns {Generator<void, [Float64Array, Float64Array]>}
 */
function* openOut(X0, Y0, kMax, cap) {
  const n = X0.length, X = X0.slice(), Y = Y0.slice(), A = new Float64Array(3 * n);
  const WL = 10, WK = 40, WC = 0.3, W0 = 0.0005; // length, bend, the cap, its own place
  const hold = (/** @type {number} */ i) => (i < 2 || i >= n - 2 ? 1e6 : 0);
  // (evenly spaced along the stretch, so runners go through it at one speed)
  let len = 0;
  for (let i = 0; i + 1 < n; i++) len += Math.hypot(X0[i + 1] - X0[i], Y0[i + 1] - Y0[i]) / (n - 1);
  for (let i = 0; i < n; i++) {
    A[3 * i] += W0 + WC + hold(i);
    if (i + 1 < n) { A[3 * i] += WL; A[3 * i + 3] += WL; A[3 * i + 1] -= WL; }
    if (i > 0 && i + 1 < n) {
      A[3 * i - 3] += WK; A[3 * i] += 4 * WK; A[3 * i + 3] += WK;
      A[3 * i - 2] -= 2 * WK; A[3 * i + 1] -= 2 * WK; A[3 * i - 1] += WK;
    }
  }
  const solve = bandOf(A, n), bx = new Float64Array(n), by = new Float64Array(n);
  for (let it = 0; it < 1500; it++) {
    if (it % 100 === 99) yield;
    for (let i = 0; i < n; i++) {
      const dx = X[i] - X0[i], dy = Y[i] - Y0[i], f = Math.min(1, cap / (Math.hypot(dx, dy) || 1)), w = W0 + hold(i);
      bx[i] = w * X0[i] + WC * (X0[i] + dx * f); by[i] = w * Y0[i] + WC * (Y0[i] + dy * f);
    }
    for (let i = 0; i + 1 < n; i++) {
      const ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], f = (WL * len) / (Math.hypot(ex, ey) || 1);
      bx[i] -= ex * f; by[i] -= ey * f; bx[i + 1] += ex * f; by[i + 1] += ey * f;
    }
    for (let i = 1; i + 1 < n; i++) {
      const cx = X[i - 1] - 2 * X[i] + X[i + 1], cy = Y[i - 1] - 2 * Y[i] + Y[i + 1];
      const f = WK * Math.min(1, (kMax[i] * H * H) / (Math.hypot(cx, cy) || 1e-9));
      bx[i - 1] += cx * f; bx[i] -= 2 * cx * f; bx[i + 1] += cx * f;
      by[i - 1] += cy * f; by[i] -= 2 * cy * f; by[i + 1] += cy * f;
    }
    solve(bx); solve(by); X.set(bx); Y.set(by);
  }
  return [X, Y];
}

/**
 * A lap whose end isn't at its start (Mt. SAC raced further than once around: its line stops on the track, 90 m from
 * the start): the way across drawn in, the extra meters taken up over 600 m either side, so nobody jumps the gap.
 * @param {Plan} plan @returns {Plan}
 */
function bridged(plan) {
  const { lap, n } = plan, W = Math.min(600, Math.floor(lap / 3)), gap = Math.hypot(plan.X[0] - plan.X[lap - 1], plan.Y[0] - plan.Y[lap - 1]) - 1;
  if (plan.open || gap < 3) return plan;
  const X = Float32Array.from(plan.X), Y = Float32Array.from(plan.Y), at = (/** @type {number} */ i) => (lap - W + i) % lap;
  for (let i = 0; i < 2 * W; i++) {
    const u = i / (2 * W), t = i + gap * u * u * (3 - 2 * u); // how far along the line with the gap in it
    let a = at(Math.min(W - 1, Math.floor(t))), b = at(Math.min(W - 1, Math.floor(t) + 1)), f = t - Math.floor(t);
    if (t >= W + gap) { const v = t - gap; a = at(Math.floor(v)); b = at(Math.floor(v) + 1); f = v - Math.floor(v); }
    else if (t >= W - 1) { a = lap - 1; b = 0; f = (t - W + 1) / (gap + 1); }
    X[at(i)] = plan.X[a] + (plan.X[b] - plan.X[a]) * f; Y[at(i)] = plan.Y[a] + (plan.Y[b] - plan.Y[a]) * f;
  }
  for (let p = lap; p < n; p++) { X[p] = X[p % lap]; Y[p] = Y[p % lap]; }
  return { ...plan, X, Y, ...bendsOf(X, Y, lap, n) };
}

/** @param {Plan} from @param {boolean} traced @returns {Generator<void, Plan>} */
function* ease(from, traced) {
  if (!(from.lap > 60)) return from;
  const plan = bridged(from), { lap, n, hwL, K } = plan, open = !!plan.open;
  const tight = new Uint8Array(lap);
  for (let p = 0; p < lap; p++) tight[p] = over(K, hwL, p, traced) > 0 ? 1 : 0;
  for (const o of plan.ovals ?? []) tight.fill(0, ...held(o, lap, open));
  if (!tight.includes(1)) return plan;
  const X = Float32Array.from(plan.X), Y = Float32Array.from(plan.Y);
  for (const [a, b] of stretches(tight, hwL, open, plan.ovals)) {
    const m = Math.floor((b - a) / H) + 1;
    if (m < 8) continue;
    const x0 = new Float64Array(m), y0 = new Float64Array(m), kMax = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const q = (a + i * H) % lap;
      x0[i] = plan.X[q]; y0[i] = plan.Y[q];
      // (the widest it gets within a few strides: a start's width begins all at once)
      let hw = 0;
      for (let j = -NEAR; j <= NEAR; j += 4) hw = Math.max(hw, hwL[open ? Math.max(0, Math.min(lap - 1, q + j)) : (q + j + lap) % lap]);
      kMax[i] = 1 / (traced ? Math.max(hw * 2.6, 10) : hw * OPEN);
    }
    const [x, y] = yield* openOut(x0, y0, kMax, traced ? CAP_TRACED : CAP);
    // how far each point moved, run smoothly between them (a cubic B-spline, so the bend has no corners)
    for (let i = 0; i < m; i++) { x[i] -= x0[i]; y[i] -= y0[i]; }
    for (let j = 0; j <= (m - 1) * H; j++) {
      const i = Math.floor(j / H), t = j / H - i, q = (a + j) % lap, u = 1 - t;
      const w = [u * u * u, 3 * t * t * t - 6 * t * t + 4, 3 * u * u * u - 6 * u * u + 4, t * t * t];
      let dx = 0, dy = 0;
      for (let k = 0; k < 4; k++) { const c = Math.max(0, Math.min(m - 1, i - 1 + k)); dx += w[k] * x[c]; dy += w[k] * y[c]; }
      X[q] = plan.X[q] + dx / 6; Y[q] = plan.Y[q] + dy / 6;
    }
  }
  yield;
  for (let p = lap; p < n; p++) { const q = open ? lap - 1 : p % lap; X[p] = X[q]; Y[p] = Y[q]; }
  return { ...plan, X, Y, ...bendsOf(X, Y, lap, n, open) };
}
