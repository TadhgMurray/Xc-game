// The steeplechase on screen, in both cameras: the barriers (white with black stripes on a heavy
// frame, across lanes one to three and a little over the kerb), the water jump (a fixed
// barrier, then a pit that is deepest under the barrier and slopes up to track level), the path
// off the oval to it, and the runners' hurdling and water-jump poses. The pit and its path are
// there on every lap; the barriers only on the laps that are run over them.

import { clamp, mix, smooth } from '../util.js';
import { detourDepth, detourAt, jumpPose } from '../sim/trackEvents.js';
import { fillPath } from './sceneryShared.js';

/** @typedef {import('./sceneryShared.js').SceneRace} SceneRace */
/** @typedef {import('./sceneryShared.js').SideCam} SideCam */
/** @typedef {import('./sceneryShared.js').ChaseCam} ChaseCam */
/** @typedef {import('./sceneryShared.js').DrawnRunner} DrawnRunner */
/** @typedef {import('./sceneryShared.js').StripEnd} StripEnd */
/** @typedef {import('./sceneryShared.js').Fog} Fog */
/** @typedef {import('./sceneryShared.js').Edge} Edge */
/** @typedef {import('./sceneryShared.js').P3} P3 */
/** @typedef {import('./runner.js').Pose} Pose */
/** @typedef {import('./runner.js').Leg} Leg */
/** The jump a runner is in the air over (sim/trackEvents.js jumpPose). */
/** @typedef {{ u: number, h: number, water: boolean, on?: boolean, wade?: number }} JumpPose */
/** @typedef {{ at: number, water?: boolean }} Jump */

const PATH_W = 3.66; // the water jump and its path, metres across (the pit is 3.66 m square)
const PIT_L = 3.66;
/** @type {[number, number]} a barrier, from just over the kerb to past lane three */
const BAR = [-0.3, 3.64];
const RAIL = 0.127; // the top bar is 127 mm square
// The side camera looks across the track from the outside, so an outside water jump comes
// straight at it; it is drawn nearer the track than it is, to stay in shot.
const SIDE_OUT = 0.6;
const SURFACE = '#b5523b';

/**
 * Lateral offset of the water-jump path at s (by lap position: the path is always there).
 * @param {SceneRace} race @param {number} s @param {boolean} side
 */
function pathAt(race, s, side) {
  const S = race.steeple;
  if (!S) return 0;
  const d = detourDepth(S, race.track.lapPos(s));
  return side && S.out ? d * SIDE_OUT : d;
}
/**
 * Where a runner is drawn, laterally: on the path only on the laps that use it.
 * @param {SceneRace} race @param {number} s @param {boolean} side
 */
export function runnerShift(race, s, side) {
  const d = detourAt(race, s);
  return side && race.steeple?.out ? d * SIDE_OUT : d;
}
/**
 * Each lap's water-jump stretch between s0 and s1 in race metres: [path start, barrier, path end].
 * @param {SceneRace} race @param {number} s0 @param {number} s1 @returns {[number, number, number][]}
 */
function waters(race, s0, s1) {
  const S = race.steeple, tr = race.track;
  /** @type {[number, number, number][]} */
  const out = [];
  if (!S) return out;
  for (let k = Math.floor((s0 + tr.offset - S.b) / tr.lap) - 1; ; k++) {
    const base = k * tr.lap - tr.offset;
    if (base + S.a > s1) break;
    if (base + S.b >= s0) out.push([base + S.a, base + S.pW, base + S.b]);
  }
  return out;
}
/**
 * The two ends of a barrier across the track, metres from the kerb.
 * @param {SceneRace} race @param {Jump} J @param {boolean} side @returns {[number, number]}
 */
function barEnds(race, J, side) {
  if (!J.water) return BAR;
  const d = pathAt(race, J.at, side);
  return [d, d + PATH_W];
}

// --- poses ----------------------------------------------------------------------------
/** @type {('kx' | 'ky' | 'ax' | 'ay' | 'fx' | 'fy')[]} */
const LEG_KEYS = ['kx', 'ky', 'ax', 'ay', 'fx', 'fy'];
/**
 * Bend the side-view pose into a hurdle stride: lead leg reaching out straight in front, trail
 * leg folded up behind. On the water barrier the runner steps up with one foot on the rail,
 * then drives off it into the pit.
 * @param {Pose} pose @param {JumpPose | null} jp @returns {Pose}
 */
export function jumpLegs(pose, jp) {
  if (!jp) return pose;
  const k = pose.k, th = 0.45 * k, sh = 0.46 * k, fl = 0.24 * k;
  /** @param {Leg} L @param {number} a1 thigh angle @param {number} a2 shin angle @param {number} b how far */
  const set = (L, a1, a2, b) => {
    const kx = Math.sin(a1) * th, ky = -Math.cos(a1) * th, ax = kx + Math.sin(a2) * sh, ay = ky - Math.cos(a2) * sh;
    const fa = a2 + Math.PI / 2 - 0.1;
    const to = { kx, ky, ax, ay, fx: ax + Math.sin(fa) * fl, fy: ay - Math.cos(fa) * fl };
    for (const key of LEG_KEYS) L[key] += (to[key] - L[key]) * b;
  };
  const [lead, trail] = pose.legs;
  if (jp.water && jp.on) {
    // one foot up on the rail, knee bent, the other leg swinging through
    const b = smooth(clamp(jp.u / 0.4, 0, 1));
    set(lead, 0.9, -0.5, b); set(trail, -0.35, -0.6, b);
  } else if (jp.wade !== undefined) {
    const b = jp.wade * 0.6; // landing: knees bent, absorbing it
    set(lead, 0.55, -0.35, b); set(trail, -0.25, -0.9, b);
  } else {
    const b = Math.sin(clamp(jp.water ? (jp.u - 0.4) / 0.4 : jp.u, 0, 1) * Math.PI);
    set(lead, 1.25, 1.45, b); set(trail, 0.6, -1.6, b);
  }
  return pose;
}
/** How far through a hurdle stride a runner is, for the camera behind (0: running). @param {JumpPose | null} jp */
export function hurdleAmount(jp) {
  if (!jp || jp.wade !== undefined) return 0;
  if (!jp.water) return Math.sin(clamp(jp.u, 0, 1) * Math.PI);
  return jp.on ? 0.4 : Math.sin(clamp((jp.u - 0.4) / 0.4, 0, 1) * Math.PI);
}
/** Hop height over a hay bale at position s. @param {{ at: number }[]} hays @param {number} s */
export function hayHop(hays, s) {
  let hop = 0;
  for (const hb of hays) {
    const d = s - (hb.at - 1.2);
    if (d > 0 && d < 2.4) hop = Math.sin((d / 2.4) * Math.PI) * 0.5;
  }
  return hop;
}
export { jumpPose };

// --- side view ------------------------------------------------------------------------
/**
 * The path to the water jump and the pit, on the ground, before anyone is drawn.
 * @param {SideCam} sc @param {CanvasRenderingContext2D} ctx @param {number} s0 @param {number} s1
 */
export function sideGround(sc, ctx, s0, s1) {
  const race = sc.race, tr = sc.track;
  const dep = (/** @type {number} */ s, /** @type {number} */ l) => sc.ly(s, tr.widthAt(clamp(s, 0, tr.D)) - l);
  for (const [a, pw, b] of waters(race, s0 - 4, s1 + 4)) {
    const lo = Math.max(a, s0 - 2), hi = Math.min(b, s1 + 2);
    if (hi > lo) sidePath(sc, ctx, dep, [lo, hi]);
    if (pw + PIT_L >= s0 - 2 && pw <= s1 + 2) sidePit(sc, ctx, dep, pw);
  }
}
/**
 * The path off the oval from lo to hi, with white edges where it has left the oval.
 * @param {SideCam} sc @param {CanvasRenderingContext2D} ctx @param {(s: number, l: number) => number} dep
 * @param {[number, number]} span
 */
function sidePath(sc, ctx, dep, [lo, hi]) {
  const race = sc.race;
  ctx.fillStyle = race.course.surface ?? SURFACE;
  ctx.beginPath();
  for (let s = lo; s <= hi; s += 1) ctx.lineTo(sc.sx(s), dep(s, pathAt(race, s, true) - 0.15));
  for (let s = hi; s >= lo; s -= 1) ctx.lineTo(sc.sx(s), dep(s, pathAt(race, s, true) + PATH_W + 0.15));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, sc.ppm * 0.05);
  for (const e of [0, PATH_W]) {
    ctx.beginPath();
    let on = false;
    for (let s = lo; s <= hi; s += 1) {
      const d = pathAt(race, s, true), off = race.steeple?.out ? d > 0.3 : d < -0.3;
      if (off) {
        const x = sc.sx(s), y = dep(s, d + e);
        if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      on = off;
    }
    ctx.stroke();
  }
}
/**
 * The pit: deep under the barrier at pw, sloping up to the far end, its near wall and ripples.
 * @param {SideCam} sc @param {CanvasRenderingContext2D} ctx @param {(s: number, l: number) => number} dep
 * @param {number} pw
 */
function sidePit(sc, ctx, dep, pw) {
  const ppm = sc.ppm, d = pathAt(sc.race, pw, true), y = (/** @type {number} */ l) => dep(pw, d + l);
  const x0 = sc.sx(pw + 0.1), x1 = sc.sx(pw + PIT_L);
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#1f4d63'); g.addColorStop(0.55, '#3f7f96');
  g.addColorStop(1, mix('#7fb3c2', sc.race.course.surface ?? SURFACE, 0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x0, y(0)); ctx.lineTo(x1, y(0)); ctx.lineTo(x1, y(PATH_W)); ctx.lineTo(x0, y(PATH_W));
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x0, y(0) - 1, x1 - x0, Math.max(1, ppm * 0.06));
  ctx.strokeStyle = 'rgba(235,245,250,0.5)'; ctx.lineWidth = 1;
  for (let k = 0; k < 6; k++) {
    const u = (k * 0.37 + sc.time * 0.15) % 1, l = 0.4 + ((k * 0.61) % 1) * (PATH_W - 0.8);
    const xx = x0 + (x1 - x0) * u * 0.85;
    ctx.beginPath(); ctx.moveTo(xx, y(l)); ctx.lineTo(xx + ppm * 0.45, y(l)); ctx.stroke();
  }
}

/**
 * The barriers, in short lengths so runners in front of and behind them sort properly (the
 * stripes come from alternating the lengths). Items for the scene's depth sort.
 * @param {SideCam} sc @param {number} s0 @param {number} s1
 * @returns {{ s: number, dep: number, draw: (ctx: CanvasRenderingContext2D) => void }[]}
 */
export function sideItems(sc, s0, s1) {
  const race = sc.race, S = race.steeple, tr = sc.track, n = 8;
  if (!S) return [];
  return S.jumps.filter((J) => J.at >= s0 - 2 && J.at <= s1 + 2).flatMap((J) => {
    const w = tr.widthAt(clamp(J.at, 0, tr.D)), [l0, l1] = barEnds(race, J, true), mid = w - (l0 + l1) / 2;
    return Array.from({ length: n }, (_, i) => {
      const a = l0 + ((l1 - l0) * i) / n, b = l0 + ((l1 - l0) * (i + 1)) / n;
      let post = null; // an upright at each end and in the middle
      if (i === n - 1) post = w - b + 0.06;
      else if (i === 0 || i === n / 2) post = w - a - 0.06;
      const bar = { s: J.at, dA: w - a, dB: w - b, mid, col: i % 2 ? '#1b1b1b' : '#f4f2ec', post, h: S.height };
      /** @param {CanvasRenderingContext2D} ctx */
      const draw = (ctx) => sideBar(sc, ctx, bar);
      return { s: J.at, dep: w - (a + b) / 2, draw };
    });
  });
}
// Seen from the side a barrier runs straight away from the camera; leaning its far end a little
// towards the middle of the screen, as a lens would, makes it read as a bar across the track.
const SKEW = 0.14;
/**
 * One length of a barrier's top bar at s, from depth dA (far) to dB (near), with its upright if any.
 * @param {SideCam} sc @param {CanvasRenderingContext2D} ctx
 * @param {{ s: number, dA: number, dB: number, mid: number, col: string, post: number | null, h: number }} bar
 */
function sideBar(sc, ctx, { s, dA, dB, mid, col, post, h }) {
  const ppm = sc.ppm, x0 = sc.sx(s), dir = Math.sign(sc.W / 2 - x0) || 1;
  const sk = sc.depthScale(sc.vd(s, (dA + dB) / 2)) * ppm;
  const X = (/** @type {number} */ d) => x0 + (d - mid) * SKEW * ppm * dir;
  const hw = Math.max(1.5, 0.07 * sk), t = Math.max(2, RAIL * sk * 1.3);
  if (post !== null) {
    const yp = sc.ly(s, post), hp = h * sk, xp = X(post);
    ctx.fillStyle = '#e9e6df'; ctx.fillRect(xp - hw * 0.5, yp - hp, hw, hp); // the upright
    ctx.strokeStyle = '#8d8a83'; ctx.lineWidth = Math.max(1, 0.06 * sk); // a foot along the track
    ctx.beginPath(); ctx.moveTo(xp - 0.35 * ppm, yp); ctx.lineTo(xp + 0.35 * ppm, yp); ctx.stroke();
  }
  // the top face from the far end to the near one, then the bar's own depth below it
  const ya = sc.ly(s, dA) - h * sk, yb = sc.ly(s, dB) - h * sk, xa = X(dA), xb = X(dB);
  fillPath(ctx, col, [xa - hw, ya, xa + hw, ya, xb + hw, yb, xb + hw, yb + t, xb - hw, yb + t, xb - hw, yb]);
  fillPath(ctx, 'rgba(0,0,0,0.22)', [xa - hw, ya, xb - hw, yb, xb - hw, yb + t, xa - hw, ya + t]); // face to the camera
}

// --- behind view ----------------------------------------------------------------------
/** An outside water jump pushes the stands back on that bend. @param {ChaseCam} view @param {number} s */
export function standPush(view, s) {
  const race = view.sc.race;
  if (!race.steeple?.out) return 0;
  const hw = view.hw(s);
  return Math.max(0, -hw + pathAt(race, s, false) + PATH_W + 0.6 - (hw + 3.5));
}
/**
 * The path and the pit, as part of each strip of the course (drawn far to near).
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {StripEnd} a @param {StripEnd} b
 * @param {number} dist @param {Edge} edge @param {Fog} fog
 */
// eslint-disable-next-line max-params -- the call shape chase.js uses
export function chaseGround(view, ctx, a, b, dist, edge, fog) {
  const race = view.sc.race, S = race.steeple;
  if (!S) return;
  const dA = pathAt(race, a.s, false), dB = pathAt(race, b.s, false);
  if (Math.abs(dA) < 0.05 && Math.abs(dB) < 0.05) return;
  /** @type {(q: Omit<StripEnd, 's'> & { s?: number }, d: number, l: number, h?: number) => P3} */
  const L = (q, d, l, h = 0.025) => edge(q, -q.hw + d + l, h);
  const surf = race.course.surface ?? SURFACE;
  view.poly(ctx, [L(a, dA, -0.15), L(b, dB, -0.15), L(b, dB, PATH_W + 0.15), L(a, dA, PATH_W + 0.15)], fog(surf, dist));
  if (S.out ? dA >= 0.3 : dA <= -0.3) {
    for (const e of [0, PATH_W]) {
      const p1 = view.proj(...L(a, dA, e, 0.03)), p2 = view.proj(...L(b, dB, e, 0.03));
      if (!p1 || !p2) continue;
      ctx.strokeStyle = fog('#f1eee8', dist); ctx.lineWidth = Math.max(0.7, 0.05 * p1.k);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
  }
  for (const [, pw] of waters(race, a.s - PIT_L, b.s + 1)) { // the pit
    const lo = Math.max(a.s, pw), hi = Math.min(b.s, pw + PIT_L);
    if (hi <= lo) continue;
    const q0 = { a: view.at(lo), z: view.z(lo), hw: view.hw(lo) };
    const q1 = { a: view.at(hi), z: view.z(hi), hw: view.hw(hi) };
    const d = pathAt(race, pw, false), col = mix('#1f4d63', '#6fa6b6', (lo - pw) / PIT_L);
    const pts = [L(q0, d, 0, 0.03), L(q1, d, 0, 0.03), L(q1, d, PATH_W, 0.03), L(q0, d, PATH_W, 0.03)];
    view.poly(ctx, pts, fog(col, dist));
  }
}
/**
 * Barriers ahead, as items sorted with the runners.
 * @param {ChaseCam} view @param {number} cs @param {number} sMax
 * @returns {{ s: number, k: 'steeple', J: Jump }[]}
 */
export function chaseItems(view, cs, sMax) {
  const S = view.sc.race.steeple;
  return (S?.jumps ?? []).filter((J) => J.at > cs + 0.8 && J.at < sMax).map((J) => ({ s: J.at, k: 'steeple', J }));
}
/**
 * A barrier seen from behind: uprights and the striped top bar.
 * @param {ChaseCam} view @param {CanvasRenderingContext2D} ctx @param {{ J: Jump }} it @param {Fog} fog
 */
export function chaseBarrier(view, ctx, it, fog) {
  const race = view.sc.race, s = it.J.at, a = view.at(s), z = view.z(s), hw = view.hw(s), h = race.steeple?.height ?? 0;
  const [l0, l1] = barEnds(race, it.J, false);
  const pt = (/** @type {number} */ l, /** @type {number} */ dz) => {
    const [x, y] = view.side(a, -hw + l);
    return view.proj(x, y, z + dz);
  };
  const p0 = pt(l0, 0);
  if (!p0 || p0.k < 0.4) return;
  const dist = p0.d;
  for (const l of [l0 + 0.08, (l0 + l1) / 2, l1 - 0.08]) { // uprights and feet
    const g = pt(l, 0), t = pt(l, h - RAIL);
    if (!g || !t) continue;
    ctx.strokeStyle = fog('#dcd8cf', dist); ctx.lineWidth = Math.max(1, 0.07 * g.k);
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  }
  for (let i = 0, n = 8; i < n; i++) { // the top bar, striped
    const u = l0 + ((l1 - l0) * i) / n, v = l0 + ((l1 - l0) * (i + 1)) / n;
    const A = pt(u, h), B = pt(v, h), B2 = pt(v, h - RAIL), A2 = pt(u, h - RAIL);
    if (!A || !B || !A2 || !B2) continue;
    fillPath(ctx, fog(i % 2 ? '#1b1b1b' : '#f4f2ec', dist), [A.x, A.y, B.x, B.y, B2.x, B2.y, A2.x, A2.y]);
  }
}

/** @type {WeakMap<DrawnRunner, number | undefined>} the jump each runner last splashed down from */
const splashed = new WeakMap();
/**
 * A splash as a runner lands in the pit (side view particles).
 * @param {SideCam} sc @param {DrawnRunner} r @param {JumpPose | null} jp
 */
export function splashFx(sc, r, jp) {
  if (jp?.wade === undefined || jp.wade < 0.5 || splashed.get(r) === r.nj) return;
  splashed.set(r, r.nj);
  sc.emit('splash', r, 8);
}
