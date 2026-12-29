// The sprinter's poses: in the blocks, set, the drive, top speed, tying up, over a hurdle, leaning at the line. One skeleton in
// meters (as runner.js Pose), drawn from the side by the game's own figure and from behind by back() here where the game's own
// upright one won't do (bent low, or over a hurdle).
import { computePose, drawRunnerFigure, drawRunnerBack, kitFor } from './runner.js';
import { limb, disc, ellipses, fillPath, strokePath } from './sceneryShared.js';
import { shade, clamp } from '../util.js';

/* eslint-disable max-params -- drawing: a place, a size and what is there */
/** @typedef {import('../sim/sprintRace.js').Doing} Doing */
/** @typedef {import('./runner.js').Pose} Pose */
/** @typedef {import('./runner.js').Leg} Leg */
/** @typedef {import('./runner.js').Arm} Arm */
/** @typedef {import('./runner.js').Look} Look */
/** @typedef {import('./runner.js').Kit} Kit */
/** @typedef {[number, number, number]} P3 across, up, forward, m */

const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t, ease = (/** @type {number} */ t) => t * t * (3 - 2 * t);
/** a leg by the angles of its thigh and shin (from straight down, forward positive) and its foot's (0 flat, toes down under it) @param {number} k @param {number} a1 @param {number} a2 @param {number} f @returns {Leg} */
function legBy(k, a1, a2, f) {
  const kx = Math.sin(a1) * 0.45 * k, ky = -Math.cos(a1) * 0.45 * k, ax = kx + Math.sin(a2) * 0.46 * k, ay = ky - Math.cos(a2) * 0.46 * k;
  return { kx, ky, ax, ay, fx: ax + Math.cos(f) * 0.24 * k, fy: ay + Math.sin(f) * 0.24 * k, drop: -ay };
}
/** a leg with its ankle at x, y (y from the ground), the knee bent forward @param {number} k @param {number} hip @param {number} x @param {number} y @param {number} f */
function legTo(k, hip, x, y, f) {
  const dx = x * k, dy = hip - y * k, d = Math.min(Math.hypot(dx, dy), 0.9 * k), th = 0.45 * k, sh = 0.46 * k;
  const a1 = Math.atan2(dx, dy) + Math.acos(clamp((th * th + d * d - sh * sh) / (2 * th * d), -1, 1)), kx = Math.sin(a1) * th, ky = -Math.cos(a1) * th;
  return legBy(k, a1, Math.atan2(dx - kx, dy + ky), f);
}
/** an arm by its shoulder's and its elbow's angles @param {number} k @param {number} sa @param {number} ef @returns {Arm} */
function armBy(k, sa, ef) {
  const ex = Math.sin(sa) * 0.29 * k, ey = -Math.cos(sa) * 0.29 * k, fa = sa + ef;
  return { ex, ey, hx: ex + Math.sin(fa) * 0.27 * k, hy: ey - Math.cos(fa) * 0.27 * k, sa, ef };
}
/** @param {number} k @param {number} hipY @param {number} lean @param {Leg[]} legs @param {Arm[]} arms @param {number} headTilt @returns {Pose} */
const pose = (k, hipY, lean, legs, arms, headTilt) => ({ k, hipY, legs, arms, sx: Math.sin(lean) * 0.5 * k, sy: Math.cos(lean) * 0.5 * k, lean, headTilt, torso: 0.5 * k });
/** all of A's numbers a share of the way to B's @param {any} A @param {any} B @param {number} t @returns {any} */
function blend(A, B, t) {
  if (t <= 0) return A; if (t >= 1) return B;
  if (typeof A === 'number') return mix(A, B, t);
  if (Array.isArray(A)) return A.map((a, i) => blend(a, B[i], t));
  return Object.fromEntries(Object.keys(A).map((q) => [q, blend(A[q], B[q], t)]));
}
/** in the blocks, one knee down @param {number} k */
const marks = (k) => pose(k, 0.53 * k, 1.42, [legTo(k, 0.53 * k, 0.12, 0.16, -0.75), legBy(k, 0.12, -1.42, -1.75)], [armBy(k, 0.02, 0), armBy(k, 0.02, 0)], 0.55);
/** the hips up @param {number} k */
const set = (k) => pose(k, 0.83 * k, 2.0, [legTo(k, 0.83 * k, 0.0, 0.17, -0.8), legTo(k, 0.83 * k, -0.34, 0.24, -1.1)], [armBy(k, -0.04, 0.05), armBy(k, -0.04, 0.05)], 0.35);
/**
 * A stride of a sprint: low 1 driving bent forward to 0 upright, tied 0 to 1.
 * @param {number} k @param {number} ph @param {number} low @param {number} tied
 */
function stride(k, ph, low, tied) {
  const lean = mix(0.09, 0.98, low) - 0.16 * tied, amp = mix(0.78, 0.7, low) - 0.24 * tied, mid = mix(0.26, 0.1, low) - 0.08 * tied;
  const legs = [ph, ph + Math.PI].map((p) => {
    const a1 = mid + amp * Math.sin(p), sw = Math.max(0, Math.cos(p + 0.75)), a2 = a1 - (0.2 + (1.95 - 0.75 * low - 0.35 * tied) * sw * sw);
    return legBy(k, a1, a2, clamp(a2 - 0.12 - 0.5 * sw, -1.6, 0.3));
  });
  const hipY = Math.max(legs[0].drop, legs[1].drop) + 0.09 * k + 0.05 * Math.max(0, Math.sin(2 * ph));
  for (const L of legs) { // (no foot through the ground)
    const fl = 0.24 * k, floor = -hipY + 0.02;
    if (L.fy >= floor) continue;
    const dy = clamp(floor - L.ay, -fl, fl); L.fx = L.ax + Math.sqrt(Math.max(0, fl * fl - dy * dy)); L.fy = L.ay + dy;
  }
  const wide = 1.02 - 0.45 * tied;
  const arms = [ph + Math.PI, ph].map((p) => { const s = Math.sin(p - 0.25); return armBy(k, -0.12 - wide * s + lean * 0.35, 1.6 + 0.45 * tied - 0.35 * s); });
  return pose(k, hipY, lean, legs, arms, mix(0.04, 0.3, low) - 0.42 * tied);
}
/** a relay's next runner, at the back of the zone: low, a foot ahead, looking to the front @param {number} k */
const waiting = (k) => { const P = stride(k, 1.1, 0.42, 0); P.legs = [legTo(k, 0.8 * k, 0.3, 0.09, 0), legTo(k, 0.8 * k, -0.32, 0.16, -0.7)]; P.hipY = 0.8 * k; return P; };
/** over a hurdle H m high, u 0 at the takeoff to 1 at the landing: the near leg leads @param {number} k @param {number} u @param {number} H @param {number} ph @returns {Pose & { out?: number }} */
function hurdle(k, u, H, ph) {
  const top = Math.sin(Math.PI * clamp(u, 0, 1)), key = (/** @type {[number, number[]][]} */ list) => { let i = 0; while (i < list.length - 2 && u > list[i + 1][0]) i++;
    const [a, A] = list[i], [b, B] = list[i + 1]; return blend(A, B, ease(clamp((u - a) / (b - a), 0, 1))); };
  const [l1, l2, t1, t2, lean, a0, e0, a1, e1] = key([
    [0, [1.25, -0.2, -0.5, -0.75, 0.2, 0.9, 1.3, -1.0, 1.5]],
    [0.3, [1.55, 1.3, -0.35, -1.75, 0.68, 1.5, 0.35, -0.9, 1.5]],
    [0.58, [1.42, 1.38, 0.55, -1.55, 0.78, 1.35, 0.25, -0.75, 1.4]],
    [0.82, [0.65, 0.5, 1.15, -0.75, 0.5, 0.3, 1.2, 0.1, 1.5]],
    [1, [0.1, -0.02, 1.05, -0.5, 0.22, -0.7, 1.4, 0.7, 1.5]]]);
  const legs = [legBy(k, l1, l2, clamp(l2 + 0.25, -1.3, 1.45)), legBy(k, t1, t2, clamp(t2 + 0.1, -1.7, 0.2))];
  const hipY = mix(0.94 * k, H + 0.2, Math.min(1, top * 1.12)), /** @type {Pose & { out?: number }} */ P = pose(k, hipY, lean, legs, [armBy(k, a0, e0), armBy(k, a1, e1)], 0.05);
  P.out = Math.sin(Math.PI * clamp((u - 0.12) / 0.8, 0, 1)); // (the trail knee, out to the side)
  /** @type {Pose & { out?: number }} */ const run = stride(k, ph, 0, 0); run.out = 0;
  return blend(run, P, clamp(Math.min(u / 0.14, (1 - u) / 0.12), 0, 1));
}

/**
 * A runner's pose from what they are doing. @param {Doing} tp @param {number} ph @param {number} height @returns {Pose & { out?: number }}
 */
export function poseOf(tp, ph, height) {
  const k = height / 1.75;
  if (tp.k === 'marks') return blend(marks(k), set(k), ease(tp.up ?? 0));
  if (tp.k === 'hurdle') return hurdle(k, tp.u ?? 0, tp.H ?? 0, ph);
  if (tp.k === 'wait') return waiting(k);
  const P = tp.walk ? computePose(ph, { height, gait: 1, intensity: 0.9, lean: 0.05, walk: tp.walk > 0.8 }) : stride(k, ph, tp.low ?? 0, tp.tied ?? 0);
  if (tp.out) { const S = set(k); return blend(S, P, ease(tp.out)); } // (coming out of the blocks)
  if (tp.lean) { // the chest at the line, the arms thrown back
    const L = tp.lean, l = P.lean + 0.62 * L; P.lean = l; P.sx = Math.sin(l) * P.torso; P.sy = Math.cos(l) * P.torso; P.headTilt -= 0.1 * L;
    P.arms = P.arms.map((a) => blend(a, armBy(k, -1.25, 0.5), L));
  }
  return P;
}
/** what is told apart of a pose, for keeping its picture @param {Doing} tp @param {number} ph @returns {string} */
export const nameOf = (tp, ph) => {
  const q = (/** @type {number | undefined} */ x, /** @type {number} */ n) => Math.round((x ?? 0) * n), p = ((Math.round(ph / (Math.PI / 8)) % 16) + 16) % 16;
  if (tp.k === 'wait') return 'w';
  if (tp.k === 'marks') return `m${q(tp.up, 6)}`;
  return tp.k === 'hurdle' ? `h${q(tp.u, 12)}` : `r${p}.${q(tp.low, 8)}.${q(tp.tied, 4)}.${q(tp.lean, 3)}.${q(tp.walk, 1)}.${tp.out ? q(tp.out, 5) : 9}`;
};
/** the same rounded, so what is kept is what is drawn @param {Doing} tp @param {number} ph @returns {[Doing, number]} */
export const plainOf = (tp, ph) => {
  const q = (/** @type {number | undefined} */ x, /** @type {number} */ n) => (x === undefined ? undefined : Math.round(x * n) / n);
  return [{ ...tp, up: q(tp.up, 6), u: q(tp.u, 12), low: q(tp.low, 8), tied: q(tp.tied, 4), lean: q(tp.lean, 3), out: tp.out ? Math.max(0.01, q(tp.out, 5) ?? 0) : undefined }, Math.round(ph / (Math.PI / 8)) * Math.PI / 8];
};

/** from the side, ctx in meters, y up @param {CanvasRenderingContext2D} ctx @param {Doing} tp @param {number} ph @param {Look} look @param {Kit} kit @param {import('./runner.js').FigureOpts} o */
export function drawSide(ctx, tp, ph, look, kit, o) { drawRunnerFigure(ctx, poseOf(tp, ph, look.height), look, kit, { ...o, phase: ph }); }

/** how much higher on the screen a meter farther off is, seen from behind and above */
const RISE = 0.2;
/** from behind: (x, y) the ground under the hips, s pixels a meter
 * @param {CanvasRenderingContext2D} ctx @param {number} x @param {number} y @param {number} s @param {Doing} tp @param {number} ph @param {Look} look @param {Kit} kit @param {import('./runner.js').BackOpts} o */
export function drawBack(ctx, x, y, s, tp, ph, look, kit, o) {
  if (tp.k === 'run' && !tp.out && (tp.low ?? 0) < 0.2 && !tp.lean) { // upright: the game's own
    drawRunnerBack(ctx, x, y, s, ph, look, kit, { ...o, turn: 0, hurdle: 0 }); return;
  }
  const P = poseOf(tp, ph, look.height), k = P.k, small = clamp(1.5 - 0.01 * s / 1, 1, 1.15);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  /** @type {{ z: number, d: () => void }[]} */ const L = [];
  /** to the screen @param {number} a @param {number} u @param {number} f @returns {[number, number]} */
  const at = (a, u, f) => { const g = 1 - f * 0.1; return [a * g, -(u * g + f * RISE)]; };
  const w = (/** @type {number} */ n) => n * k * small, dark = shade(look.skin, -0.12), hipA = 0.08 * k, shA = 0.19 * k;
  const part = (/** @type {number} */ z, /** @type {() => void} */ d) => L.push({ z, d });
  const seg = (/** @type {P3} */ A, /** @type {P3} */ B, /** @type {[number, number]} */ wd, /** @type {string} */ col, /** @type {number | undefined} */ z = undefined) => { const p = at(...A), q = at(...B); part(z ?? (A[2] + B[2]) / 2, () => limb(ctx, [...p, ...q], wd, col)); };
  P.legs.forEach((g, i) => {
    // (the trail leg goes over flat: the knee up and out to the side, the foot tucked in behind it)
    const sd = i ? -1 : 1, out = i && P.out ? P.out : 0;
    /** @type {P3} */ const H = [sd * hipA, P.hipY - 0.03, 0];
    /** @type {P3} */ const K = [sd * (0.09 * k + 0.33 * out), P.hipY + g.ky * (1 - 0.82 * out), g.kx * (1 - 0.6 * out)];
    /** @type {P3} */ const A = [sd * (0.075 * k + 0.24 * out), mix(P.hipY + g.ay, K[1] - 0.1, out), g.ax];
    /** @type {P3} */ const F = [sd * (0.08 * k + 0.42 * out), mix(P.hipY + g.fy, K[1] - 0.15, out), g.fx];
    const thigh = Math.min(K[2] / 2, 0.1); seg(H, K, [w(0.155), w(0.105)], look.skin, thigh); seg(K, A, [w(0.105), w(0.062)], look.skin, Math.min(K[2], A[2]));
    const a = at(...A), f = at(...F);
    part(Math.min(A[2], F[2]) - 0.02, () => {
      limb(ctx, [...a, ...f], [w(0.1), w(0.1)], '#ff5a36');
      if (F[1] < A[1] - 0.1) limb(ctx, [a[0], a[1] + (f[1] - a[1]) * 0.35, f[0], f[1]], [w(0.05), w(0.06)], '#efeee6'); // the sole
      ellipses(ctx, '#fff', [[a[0], a[1] - 0.02, w(0.035), w(0.03)]]);
    });
    /** @type {P3} */ const m = [mix(H[0], K[0], 0.42), mix(H[1], K[1], 0.42), mix(H[2], K[2], 0.42)];
    seg([H[0], H[1] + 0.02, H[2]], m, [w(0.2), w(0.175)], kit.shorts, Math.min(0, thigh) - 0.005); // (straight after their own thigh: a leg going back is still in them)
  });
  const S = { u: P.hipY + P.sy, f: P.sx }, c = Math.sign(Math.cos(P.lean)) || 1;
  P.arms.forEach((A, i) => {
    const sd = i ? 1 : -1;
    /** @type {P3} */ const sh = [sd * shA, S.u - 0.05 * c, S.f];
    /** @type {P3} */ const E = [sd * (shA + 0.055), sh[1] + A.ey, S.f + A.ex];
    /** @type {P3} */ const H = [sd * (tp.k === 'marks' ? shA + 0.07 : shA - 0.03), sh[1] + A.hy, S.f + A.hx];
    seg(sh, E, [w(0.1), w(0.072)], look.skin, Math.min(S.f, E[2]) + (E[2] < 0.05 && P.lean < 0.5 ? -0.3 : 0.05)); seg(E, H, [w(0.072), w(0.056)], dark, Math.min(E[2], H[2]) + (H[2] > S.f ? 0.15 : 0));
    const h = at(...H); part(H[2] + (H[2] > S.f ? 0.15 : -0.02), () => { disc(ctx, dark, h[0], h[1], w(0.045)); if (i && o.baton) strokePath(ctx, o.baton, 0.05, [h[0] - 0.01, h[1] - 0.08, h[0] + 0.025, h[1] + 0.1]); });
  });
  // the trunk: from the seat to the shoulders, its back to us
  const b0 = at(-0.15 * k, P.hipY - 0.03, 0), b1 = at(0.15 * k, P.hipY - 0.03, 0), t0 = at(-0.2 * k, S.u, S.f), t1 = at(0.2 * k, S.u, S.f);
  /** @returns {[number, number][]} */
  const up = (/** @type {number} */ u) => [[mix(b0[0], t0[0], u), mix(b0[1], t0[1], u)], [mix(b1[0], t1[0], u), mix(b1[1], t1[1], u)]];
  part(P.lean > 1.3 ? S.f * 0.4 : 0.02, () => {
    const h = Math.hypot(t0[1] - b0[1], 0.02), r = Math.min(0.06, h * 0.4);
    strokePath(ctx, kit.primary, r * 2, [t0[0] + r, t0[1], t1[0] - r, t1[1]]);
    fillPath(ctx, kit.primary, [...b0, ...b1, ...t1, ...t0]);
    if (kit.style !== 'plain' && kit.style !== 'hoops') {
      const [l0, r0] = up(0.4), [l1, r1] = up(0.68);
      if (kit.style === 'sash') fillPath(ctx, kit.secondary, [...up(1)[0], up(1)[0][0] + 0.1, up(1)[0][1], up(0)[1][0], up(0)[1][1], up(0)[1][0] - 0.1, up(0)[1][1]]);
      else if (kit.style === 'stripe') fillPath(ctx, kit.secondary, [-0.045, b0[1], 0.045, b0[1], 0.045, t0[1], -0.045, t0[1]]);
      else fillPath(ctx, kit.secondary, [...l0, ...r0, ...r1, ...l1]);
    }
    fillPath(ctx, 'rgba(0,0,0,0.12)', [mix(b0[0], b1[0], 0.6), b0[1], ...b1, ...t1, mix(t0[0], t1[0], 0.6), t0[1]]);
  });
  part(-0.03, () => { // the seat of the shorts
    const p = at(0, P.hipY - 0.02, -0.02), q = clamp(P.lean / 1.6, 0, 1);
    ellipses(ctx, kit.shorts, [[p[0], p[1], 0.17 * k, (0.1 + 0.05 * q) * k]]);
    ellipses(ctx, 'rgba(255,255,255,0.08)', [[p[0] - 0.05, p[1] - 0.03, 0.07 * k, 0.05 * k]]);
    fillPath(ctx, 'rgba(0,0,0,0.2)', [p[0] - 0.008, p[1] - 0.02, p[0] + 0.008, p[1] - 0.02, p[0] + 0.008, p[1] + 0.13 * k, p[0] - 0.008, p[1] + 0.13 * k]);
  });
  const hl = P.lean + P.headTilt, hu = S.u + Math.cos(hl) * 0.2 * k, hf = S.f + Math.sin(hl) * 0.2 * k, hd = at(0, hu, hf);
  let hz = -0.1; if (P.lean > 1.3) hz = hf + 0.3; else if (P.lean > 0.45) hz = hf;
  part(hz, () => {
    const n = at(0, S.u, S.f); limb(ctx, [n[0], n[1], hd[0], hd[1]], [w(0.12), w(0.105)], dark);
    ellipses(ctx, look.hair, [[hd[0], hd[1], 0.112 * k, 0.128 * k]]);
    if (look.hairStyle === 'bun') disc(ctx, look.hair, hd[0], hd[1] - 0.1 * k, 0.055 * k);
    if (look.hairStyle === 'pony' || look.hairStyle === 'braid' || look.hairStyle === 'long') ellipses(ctx, look.hair, [[hd[0], hd[1] + 0.13 * k, 0.045 * k, 0.1 * k]]);
    if (look.hairStyle === 'cap') ellipses(ctx, kit.secondary, [[hd[0], hd[1] - 0.03 * k, 0.118 * k, 0.1 * k]]);
    ellipses(ctx, look.skin, [[hd[0], hd[1] + 0.1 * k, 0.06 * k, 0.025 * k]]);
    if (o.headband) { ctx.strokeStyle = kit.secondary; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(hd[0] - 0.105 * k, hd[1] - 0.02); ctx.lineTo(hd[0] + 0.105 * k, hd[1] - 0.02); ctx.stroke(); }
  });
  L.sort((a, b) => b.z - a.z);
  for (const q of L) q.d();
  ctx.restore();
}
export { kitFor };
