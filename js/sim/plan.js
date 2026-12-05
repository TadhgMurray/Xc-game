// The course plan: where the course goes on the ground, one point per metre of a lap.
// Shared by the race engine (bends make the inside line shorter) and the chase camera.
//
// It starts from the course map drawing, smoothed as a closed loop (the finish meets
// the start without a kink) with every bend wider than the course is there, then
// resampled so a metre of race is a metre of ground. Narrow trails get gentle wiggles,
// the way woodland paths wind.

import { clamp, RNG, hashStr } from '../util.js';
import { coursePath, pointAt } from '../render/overview.js';
import { ovalOf, ovalPoint } from '../data/oval.js';

const TAU = Math.PI * 2;
const AMP = { woods: 3.6, dirt: 2.4, mud: 2.6, gravel: 2, sand: 1.5, grass: 0, paved: 0, track: 0 };
export const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

export function buildPlan(course, tr) {
  const lap = tr.lap;
  const sc = { seed: hashStr(course.id) };
  const n = Math.ceil(lap) + 1;
  const path = coursePath(course);
  const k = lap / path.len;
  // widest the course gets at each lap position (the start funnel included)
  const hwL = new Float32Array(n), terrL = new Array(n), ampRaw = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const sx = course.s.find((x) => p >= x[0] && p < x[1]) || course.s[course.s.length - 1];
    hwL[p] = sx[4] / 2; terrL[p] = sx[3];
    ampRaw[p] = sx[4] < 12 ? (AMP[sx[3]] ?? 1) || (sx[3] === 'grass' ? 1.3 : 0) : 0;
  }
  for (let i = 0; i <= tr.D; i++) { const p = (tr.offset + i) % lap | 0; hwL[p] = Math.max(hwL[p], tr.width[i] / 2); }
  // the plan: the map drawing, smoothed as a closed loop (the finish meets the start
  // without a kink) with every bend wider than the course is there, so the inside
  // tape never folds over itself. Then resampled so a metre of race is a metre of ground.
  let bx = new Float32Array(lap), by = new Float32Array(lap);
  for (let p = 0; p < lap; p++) { const [mx, my] = pointAt(path, p / lap); bx[p] = mx * k; by[p] = -my * k; }
  const wrapL = (p) => ((p % lap) + lap) % lap;
  // the smoothing window follows the course width, but changes gradually (a window
  // that jumps in size would put a kink of its own where the width jumps)
  const rad = new Float32Array(lap);
  for (let p = 0; p < lap; p++) { let m = 0; for (let j = -80; j <= 80; j += 4) m += hwL[wrapL(p + j)]; rad[p] = clamp((m / 41) * 1.6, 10, 90); }
  for (let it = 0; it < 4; it++) {
    const nx = new Float32Array(lap), ny = new Float32Array(lap);
    for (let p = 0; p < lap; p++) {
      const r = Math.round(rad[p]);
      let sx = 0, sy = 0;
      for (let j = -r; j <= r; j++) { const q = wrapL(p + j); sx += bx[q]; sy += by[q]; }
      nx[p] = sx / (2 * r + 1); ny[p] = sy / (2 * r + 1);
    }
    bx = nx; by = ny;
  }
  // fixed-size passes take out the ripple a varying window leaves behind
  for (let it = 0; it < 3; it++) {
    const nx = new Float32Array(lap), ny = new Float32Array(lap);
    for (let p = 0; p < lap; p++) { let sx = 0, sy = 0; for (let j = -8; j <= 8; j++) { const q = wrapL(p + j); sx += bx[q]; sy += by[q]; } nx[p] = sx / 17; ny[p] = sy / 17; }
    bx = nx; by = ny;
  }
  {
    const cum = new Float64Array(lap + 1);
    for (let p = 1; p <= lap; p++) { const q = p % lap; cum[p] = cum[p - 1] + Math.hypot(bx[q] - bx[p - 1], by[q] - by[p - 1]); }
    const Ltot = cum[lap], rx = new Float32Array(n), ry = new Float32Array(n);
    for (let p = 0, j = 0; p < n; p++) {
      const t = ((p % lap) / lap) * Ltot;
      while (j < lap - 1 && cum[j + 1] < t) j++;
      if (cum[j] > t) j = 0;
      const f = (t - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), q = (j + 1) % lap;
      rx[p] = (bx[j] + (bx[q] - bx[j]) * f) * (lap / Ltot); ry[p] = (by[j] + (by[q] - by[j]) * f) * (lap / Ltot);
    }
    bx = rx; by = ry;
  }
  // an indoor oval is laid out exactly: straights and bends of its own measure
  if (course.oval) {
    const g = ovalOf(course), O = { r: g.R, cx0: -g.str / 2, cx1: g.str / 2, cy: 0, bend: g.bend, str: g.str, lap: g.lap };
    for (let p = 0; p < n; p++) { const [x, y] = ovalPoint(O, p); bx[p] = x; by[p] = -y; }
  }
  for (const f of course.features || []) if (f.type === 'bridge') for (let p = Math.floor(f.at - f.len); p < f.at + f.len; p++) ampRaw[((p % lap) + lap) % lap | 0] = 0;
  // blur the bend amplitude so trails ease in and out of their wiggles
  const amp = new Float32Array(n), R = 30;
  for (let p = 0; p < n; p++) { let s = 0; for (let j = -R; j <= R; j++) s += ampRaw[(((p + j) % lap) + lap) % lap | 0]; amp[p] = s / (R * 2 + 1); }
  const rng = new RNG(sc.seed + 5);
  const ph1 = rng.range(0, TAU), ph2 = rng.range(0, TAU);
  // whole numbers of waves per lap, so the wiggle meets itself where the lap wraps
  const w1 = Math.max(1, Math.round(lap / (26 * TAU))) * TAU / lap, w2 = Math.max(1, Math.round(lap / (11.5 * TAU))) * TAU / lap;
  const X = new Float32Array(n), Y = new Float32Array(n);
  const wrap = (p) => (((p % lap) + lap) % lap) | 0;
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 4), b = wrap(p + 4);
    let tx = bx[b] - bx[a], ty = by[b] - by[a]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    const off = course.track ? 0 : amp[p] * (0.62 * Math.sin(p * w1 + ph1) + 0.38 * Math.sin(p * w2 + ph2));
    X[p] = bx[p] + ty * off; Y[p] = by[p] - tx * off;
  }
  // direction along the course, over a long enough span that the tapes 25 m out
  // from the centre run smooth rather than zigzagging
  const tx0 = new Float32Array(n), ty0 = new Float32Array(n);
  for (let p = 0; p < n; p++) { const a = wrap(p - 6), b = wrap(p + 6); tx0[p] = X[b] - X[a]; ty0[p] = Y[b] - Y[a]; }
  const TX = new Float32Array(n), TY = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    let tx = 0, ty = 0; for (let j = -6; j <= 6; j++) { const q = wrap(p + j); tx += tx0[q]; ty += ty0[q]; }
    const L = Math.hypot(tx, ty) || 1; TX[p] = tx / L; TY[p] = ty / L;
  }
  // signed curvature (left turns positive), lightly smoothed: used to keep offsets on the
  // inside of a tight bend from crossing its centre
  const Kr = new Float32Array(n), K = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const a = wrap(p - 5), b = wrap(p + 5);
    Kr[p] = angDiff(Math.atan2(TY[b], TX[b]), Math.atan2(TY[a], TX[a])) / 10;
  }
  for (let p = 0; p < n; p++) { let m = 0; for (let j = -8; j <= 8; j++) m += Kr[wrap(p + j)]; K[p] = m / 17; }
  return { lap, n, X, Y, TX, TY, K, hwL, terrL, mk: k };
}
