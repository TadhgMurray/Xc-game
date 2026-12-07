// The behind view's own copy of the course plan, with every bend at least a little wider
// than the course is there.
//
// The plan (sim/plan.js) smooths the course map as a closed loop, and where the finish comes
// into the start at a sharp angle on a wide field, or a wide field turns hard, it can bend
// tighter than the field is wide (at Mt. SAC's start, a 16 m radius on a 45 m field). The
// behind view keeps offsets on the inside of such a bend from crossing its centre by squeezing
// them (ChaseView.side), so there anyone on the inside half, and the camera with them, was
// swept several metres sideways and back within a few metres of course: the camera swung
// round by most of a right angle just after the gun, and runners slid across the field.
// Here those bends are eased out on the map until each is wider than the course by MARGIN,
// and the lap is then measured out again a metre a sample. Only the picture uses this; the
// race runs on the plan as it is.

import { angDiff } from '../sim/plan.js';

const MARGIN = 1.35; // a bend's radius at least this many half-widths of the course there
const plans = new WeakMap();

// the plan's direction and curvature, worked out as plan.js does
export function bendsOf(X, Y, lap, n) {
  const wrap = (p) => (((p % lap) + lap) % lap) | 0;
  const tx0 = new Float32Array(n), ty0 = new Float32Array(n);
  for (let p = 0; p < n; p++) { const a = wrap(p - 6), b = wrap(p + 6); tx0[p] = X[b] - X[a]; ty0[p] = Y[b] - Y[a]; }
  const TX = new Float32Array(n), TY = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    let tx = 0, ty = 0; for (let j = -6; j <= 6; j++) { const q = wrap(p + j); tx += tx0[q]; ty += ty0[q]; }
    const L = Math.hypot(tx, ty) || 1; TX[p] = tx / L; TY[p] = ty / L;
  }
  const Kr = new Float32Array(n), K = new Float32Array(n);
  for (let p = 0; p < n; p++) { const a = wrap(p - 5), b = wrap(p + 5); Kr[p] = angDiff(Math.atan2(TY[b], TX[b]), Math.atan2(TY[a], TX[a])) / 10; }
  for (let p = 0; p < n; p++) { let m = 0; for (let j = -8; j <= 8; j++) m += Kr[wrap(p + j)]; K[p] = m / 17; }
  return { TX, TY, K };
}

// how far a bend at p is from being wide enough (> 0: too tight)
const over = (K, hwL, p) => Math.abs(K[p]) * hwL[p] * MARGIN - 1;

export function chasePlan(plan) {
  if (!plan || plan.eased) return plan;
  let P = plans.get(plan);
  if (P) return P;
  P = ease(plan);
  plans.set(plan, P);
  return P;
}

function ease(plan) {
  const { lap, n, hwL } = plan;
  if (!(lap > 60)) return plan;
  let tight = false;
  for (let p = 0; p < lap && !tight; p++) tight = over(plan.K, hwL, p) > 0;
  if (!tight) return plan;
  const wrap = (p) => (((p % lap) + lap) % lap) | 0;
  let X = Float64Array.from(plan.X.subarray(0, lap)), Y = Float64Array.from(plan.Y.subarray(0, lap));
  let B = { K: plan.K };
  const w = new Float32Array(lap), used = new Float32Array(lap);
  // the smoothing window follows the course's width, eased along the lap: a window that steps
  // where the width steps (the end of a start funnel) smoothed neighbouring points by different
  // amounts and left the line zigzagging there
  const hwS = new Float32Array(lap);
  for (let p = 0; p < lap; p++) { let m = 0; for (let j = -25; j <= 25; j++) m += hwL[wrap(p + j)]; hwS[p] = m / 51; }
  for (let it = 0; it < 200; it++) {
    // how much to ease each point: fully near a bend that's too tight, tapering off over a
    // course width or two either side of it, so the eased stretch joins the rest smoothly
    w.fill(0);
    let any = false;
    for (let p = 0; p < lap; p++) {
      if (over(B.K, hwL, p) <= 0) continue;
      any = true;
      const R = Math.round(Math.max(12, hwL[p] * 2.5));
      for (let j = -R; j <= R; j++) { const q = wrap(p + j), u = 1 - Math.abs(j) / (R + 1), v = u * u * (3 - 2 * u); if (v > w[q]) w[q] = v; }
    }
    if (!any) break;
    for (let p = 0; p < lap; p++) used[p] = Math.max(used[p], w[p]);
    // each eased point moves toward the average of its neighbours a course half-width round it
    const nx = new Float64Array(lap), ny = new Float64Array(lap);
    for (let p = 0; p < lap; p++) {
      if (!w[p]) { nx[p] = X[p]; ny[p] = Y[p]; continue; }
      const r = Math.round(Math.min(40, Math.max(4, hwS[p])));
      let sx = 0, sy = 0;
      for (let j = -r; j <= r; j++) { const q = wrap(p + j); sx += X[q]; sy += Y[q]; }
      nx[p] = X[p] + (sx / (2 * r + 1) - X[p]) * w[p] * 0.6; ny[p] = Y[p] + (sy / (2 * r + 1) - Y[p]) * w[p] * 0.6;
    }
    // easing cuts the corner and bunches the points there: measured out again, so the
    // curvature is per metre (bunched points hid how tight a bend still was)
    [X, Y] = respace(nx, ny, lap, lap);
    B = bendsOf(X, Y, lap, lap);
  }
  // a last light pass where the line was eased takes out any ripple the passes left
  for (let it = 0; it < 2; it++) {
    const nx = Float64Array.from(X), ny = Float64Array.from(Y);
    for (let p = 0; p < lap; p++) {
      if (!used[p]) continue;
      let sx = 0, sy = 0;
      for (let j = -4; j <= 4; j++) { const q = wrap(p + j); sx += X[q]; sy += Y[q]; }
      nx[p] = X[p] + (sx / 9 - X[p]) * used[p]; ny[p] = Y[p] + (sy / 9 - Y[p]) * used[p];
    }
    [X, Y] = respace(nx, ny, lap, lap);
  }
  const [OX, OY] = respace(X, Y, lap, n, Float32Array);
  const { TX, TY, K } = bendsOf(OX, OY, lap, n);
  return { ...plan, X: OX, Y: OY, TX, TY, K, eased: true };
}

// The lap measured out again evenly from point 0, n points (the lap and one more), keeping its
// length in samples: a metre of race is a metre of ground but for the few metres the eased
// corners cut, spread over the whole lap (a fraction of a metre in a hundred).
function respace(X, Y, lap, n, T = Float64Array) {
  const cum = new Float64Array(lap + 1);
  for (let p = 1; p <= lap; p++) { const q = p % lap; cum[p] = cum[p - 1] + Math.hypot(X[q] - X[p - 1], Y[q] - Y[p - 1]); }
  const Ltot = cum[lap], OX = new T(n), OY = new T(n);
  for (let p = 0, j = 0; p < n; p++) {
    const t = ((p % lap) / lap) * Ltot;
    if (p % lap === 0) j = 0;
    while (j < lap - 1 && cum[j + 1] < t) j++;
    const f = (t - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), q = (j + 1) % lap;
    OX[p] = X[j] + (X[q] - X[j]) * f; OY[p] = Y[j] + (Y[q] - Y[j]) * f;
  }
  return [OX, OY];
}
