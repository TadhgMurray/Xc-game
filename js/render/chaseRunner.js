// A runner in the behind view (chase.js): seen from behind with their shadow and ring, faded where
// they hide the one we follow, leaning in on a banked bend.

import { underRoof, barnLight } from './barn.js';
import { clamp } from '../util.js';
import { angDiff } from '../sim/plan.js';
import { drawRest, restNow, tallAt } from './afterLine.js';
import { wearOf } from './clothes.js';
import { drawRunnerBack, kitFor, fallAmount, turnOf } from './runner.js';
import { STEADY_K } from './steadyPeople.js';
import { jumpPose, hurdleAmount, hayHop } from './steeple.js';
import { flecks, softness } from './mudFlecks.js';
import { SIDE } from './sceneryShared.js';
import { VIEW } from './viewOpts.js';
import { seenBelow } from './wetGround.js';
import { trackWet } from './wetTrack.js';
import { bareAt, onGround, onRoad } from './xcTracks.js';
import { EYES_NEAR } from './firstPerson.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Scene} Scene */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Drawn} Runner */
/** @typedef {import('./chase.js').Proj} Proj */
/** @typedef {import('./chase.js').Spot} Spot */
/** @typedef {import('./chase.js').Vec3} Vec3 */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{ wear: import('./clothes.js').Wear | null, bonk: boolean, bib: boolean | undefined, baton: string | null | undefined, hurdle: number }} Opts */

const TAU = Math.PI * 2, NEAR = 0.35; // (NEAR: chase.js's)
/** @type {HTMLCanvasElement | null} */
let ghostC = null;

/** how solid your ghost is drawn (js/game/ghost.js) */
export const GHOST_A = 0.6;

/** where the runner being drawn is: written over for each, never kept @type {any} */
const SPOT = { a: null, z: 0, s: 0 };
/** and on the screen: their feet, and the ground under them @type {Proj} */
const FOOT = { x: 0.5, y: 0.5, d: 0.5, k: 0.5 }, /** @type {Proj} */ BASE = { x: 0.5, y: 0.5, d: 0.5, k: 0.5 };
/** figure()'s and shadow()'s, the same @type {any} */
const FIG = { s: 0.5, q: SPOT, off: 0.5, hop: 0.5, p: null, fade: 0.5, hurdle: 0.5 }, SHADOW = { x: 0.5, y: 0.5, k: 0.5, fade: 0.5, sun: 0.5 };
/** the plain shadow's shade, made again only when the sun's share of it changes */
const OVAL = { sun: -1, col: '' };
/**
 * A runner from behind, at s.
 * @param {View} v @param {Frame} F @param {Runner} r @param {{ s: number }} at
 */
export function drawRunner(v, F, r, { s }) {
  const sc = v.sc, q = SPOT, hw = v.hw(s), lane = v.laneOf(r), rest = r.done && r.v <= 0 ? restNow(sc, r, Math.max(0, hw - Math.abs(lane) - 0.3)) : null, off = lane + (rest?.u ?? 0);
  if (sc.eyes && r === v.lastF) return; // (it is through their eyes)
  q.a = v.at(s); q.z = v.zOn(s); q.s = s;
  const jp = sc.race.steeple ? jumpPose(sc.race, r) : null;
  const hop = jp ? Math.max(-0.15, jp.h) : hayHop(sc.hays, r.s), p = v.ptTo(q, off, hop, FOOT);
  // a barrier, or the water jump
  if (!p) return;
  // (put down where the one followed lands on a whole art pixel: steadyPeople.js)
  const st = p.k >= STEADY_K ? sc.steady : null, at = st?.place(r, p.x, p.y), hx = at ? p.x - at[0] : 0, hy = at ? p.y - at[1] : 0;
  p.x -= hx; p.y -= hy;
  stride(sc, r, F.dt);
  const focus = r === v.lastF || !!r.isPlayer;
  SHADE[0] = SHADE[1] = 0;
  if (p.x < -p.k || p.x > sc.W + p.k) { coming(v, r, p, q.a); return; } // off screen
  // kept until it leaves the picture, but for one right at the lens (dropped at 3.6 m, or once half the view tall, a
  // runner went in plain sight at its side)
  if (!focus && p.d < (sc.eyes ? EYES_NEAR : LENS_D)) { coming(v, r, p, q.a); return; }
  // (where their head is, all the same, for their name)
  if (!focus && r !== sc.ghost && unseen(v, F, r, p)) { r._sx = p.x; r._sy = p.y - (r.ath.look.height + 0.2) * p.k; return; }
  if (rest) {
    if (rest.gone) return;
    if (p.k > 4.5) { const o = SHADOW; o.sun = 0; o.x = p.x; o.y = p.y; o.k = p.k; o.fade = 1; shadow(sc, F.ctx, r, o); if (rest.wide > 0.4) { F.ctx.fillStyle = ovalCol(0); F.ctx.beginPath(); F.ctx.ellipse(p.x, p.y, rest.wide * p.k, 0.08 * p.k, 0, 0, TAU); F.ctx.fill(); } }
    drawRest(sc, F.ctx, r, rest, [p.x, p.y, p.k], wearOf(sc.race, r));
    if (st) { st.add(p.x, p.y, p.k, 0, 0); }
    r._sx = p.x + hx; r._sy = p.y + hy - (r.ath.look.height * tallAt(rest.what) + 0.2) * p.k;
    return;
  }
  let fade = focus ? 1 : fadeFor(v.focusP, p);
  const roof = underRoof(sc.track.features, r.s);
  if (VIEW.see && !focus) fade = seeFade(v, r, p, F.dt);
  if (p.k > 4.5 && r !== sc.ghost) {
    const onHay = sc.hays.length > 0 && sc.hays.some((hb) => Math.abs(r.s - hb.at) < 0.3);
    const base = onHay || hop !== 0 ? v.ptTo(q, off, onHay ? 0.5 : 0, BASE) : p;
    if (base && base !== p) { base.x -= hx; base.y -= hy; }
    if (base) {
      const g = /** @type {any} */ (F.ctx), m = g.isRec ? g.m : null, sun = r.fall || roof > 0.5 ? 0 : sunShadow(v, F, r, q, base, st);
      if (st && sun < 1) st.shade(base.x, base.y, 0.32 * p.k, 0.07 * p.k);
      // (the plain one, as nearly all are, straight into the 3D picture's list)
      if (m && !m[1] && !m[2] && !r.isPlayer && !(sc.highlightTeam && r.teamId === sc.highlightTeam)) {
        if (sun < 1) g.g.oval(m, base.x, base.y, 0.32 * p.k, 0.07 * p.k, ovalCol(sun), fade, g.d);
      } else {
        const o = SHADOW;
        o.sun = sun; o.x = base.x; o.y = base.y; o.k = p.k; o.fade = fade;
        shadow(sc, F.ctx, r, o);
      }
    }
  }
  FIG.s = s; FIG.off = off; FIG.hop = hop; FIG.p = p; FIG.fade = fade; FIG.hurdle = hurdleAmount(jp);
  const gl = roof && /** @type {any} */ (F.ctx).isRec ? /** @type {any} */ (F.ctx).g : null;
  if (gl) gl.light(barnLight(sc.track.features, r.s, off, roof, v.sunIn));
  const g = /** @type {any} */ (F.ctx).isRec ? /** @type {any} */ (F.ctx).g : null, k = g?.wet > 0 && hop <= 0 && !r.fall && r !== sc.ghost && !roof ? seenBelow(g.wet, hardUnder(v, r, off), p.d) : 0;
  if (k) { const m = /** @type {any} */ (F.ctx).m, B = g.below; B.k = k; B.y = m[3] * p.y + m[5]; B.level = m[3] * (v.cyS - (v.F * v.sp_) / v.cp_) + m[5]; B.d = p.d; }
  const low = !g && hop <= 0 && !r.fall && r !== sc.ghost ? seenBelow(trackWet(sc), 'track', p.d) * 0.6 : 0;
  if (low) turned(v, F.ctx, r, low);
  figure(v, F.ctx, r, FIG);
  if (k) g.below.k = 0;
  if (gl) gl.light(1);
  if (st) { st.add(p.x, p.y, p.k, SHADE[0], SHADE[1]); r._sx = p.x + hx; r._sy = (r._sy ?? 0) + hy; }
}
/** in the wet track of a stadium (all of it on the canvas): their own picture once more, feet to feet @param {View} v @param {Ctx} ctx @param {Runner} r @param {number} k how clearly */
function turned(v, ctx, r, k) {
  const { p } = FIG, st = v.sc.steady, a0 = ctx.globalAlpha;
  ctx.save(); ctx.translate(0, 2 * p.y); ctx.scale(1, -1);
  // (not told of to who holds them still: it isn't them)
  v.sc.steady = NOBODY; LOW.k = k;
  try { figure(v, ctx, r, FIG); } finally { v.sc.steady = st; LOW.k = 0; ctx.restore(); ctx.globalAlpha = a0; }
}
/** what is told instead: as one who holds nobody @type {any} */ const NOBODY = { x: 0, y: 0 };
/** how clearly the one being drawn is seen in the ground (0: it is they themselves) */ const LOW = { k: 0 };
/** the ground each runner was last on, asked again every half a meter @type {WeakMap<Runner, { s: number, terr: string }>} */ const UNDER = new WeakMap();
/** the ground a runner is on: the course's own, or grass where that is drawn as the land it lies on and no road or path is there @param {View} v
 * @param {Runner} r @param {number} off */
function hardUnder(v, r, off) {
  let u = UNDER.get(r);
  if (!u) UNDER.set(r, (u = { s: Infinity, terr: '' }));
  if (Math.abs(r.s - u.s) > 0.5) {
    u.s = r.s; u.terr = v.sc.track.terr[v.sc.track.idx(r.s)];
    if (u.terr !== 'track' && bareAt(v, v.lapPos(r.s))) { const [x, y] = v.side(v.at(r.s), off); u.terr = onGround(v, x, y) || onRoad(v, x, y) ? 'paved' : 'grass'; }
  }
  return u.terr;
}
/** a runner nearer the lens than this isn't drawn, and one out of the picture farther off than NEAR_BY isn't looked out for (m); those
 * nearer are, so many frames on */
const LENS_D = 1.8, NEAR_BY = 12, COMING = 7;
/** how far from the lens those out of the picture were, their stride, in which frame, and how much each goes on a frame
 * @type {WeakMap<object, { d: number, p: number, no: number, v: number, w: number }>} */
const outs = new WeakMap();
/** the frames on one will be in the picture (coming), written over: how many, their size and how they're turned then */
const THEN = [0, 0, 0, 0].map(() => ({ j: 1, k: 0.5, turn: 0 }));
/**
 * A runner by the lens but not in the picture (coming up from behind it, nearly always): the pictures they come into it with are
 * asked of the worker. They are the biggest there are, and the page made each in the very frame it was wanted, 3 to 10 ms on a
 * slow one. @param {View} v @param {Runner} r @param {Proj} p @param {{ tx: number, ty: number }} way the course's there
 */
function coming(v, r, p, way) {
  const { sc } = v, { pp } = sc;
  if (!pp || p.d > NEAR_BY || r.fall || r === sc.ghost) return;
  const no = pp.frameNo, m = outs.get(r), n = m ? no - m.no : 0;
  if (!m) { outs.set(r, { d: p.d, p: r.phase, no, v: 0, w: 0 }); return; }
  if (n < 1) return; // (a second view's)
  const dv = (p.d - m.d) / n;
  m.v = n > 3 || !m.v ? dv : m.v * 0.7 + dv * 0.3; m.w = (r.phase - m.p) / n; m.d = p.d; m.p = r.phase; m.no = no;
  if (n > 3 || Math.abs(m.v) > 1.5 || (p.d < LENS_D && m.v <= 0)) return; // (seen since, or a cut of the camera; or falling back)
  // (where they are across the lens and under it: there they stay as they come on)
  const R = (p.x - v.cx) / p.k, U = (v.cyS - p.y) / p.k, dir = Math.atan2(way.ty, way.tx);
  let c = 0;
  for (let j = 1; j <= COMING && c < THEN.length; j++) {
    const d = p.d + m.v * j, k = v.F / d, up = U + ((d - p.d) * v.sp_) / v.cp_, x = v.cx + R * k;
    if (d < LENS_D || x < -k || x > sc.W + k) continue; // (as drawRunner leaves them out)
    const fwd = d * v.cp_ + up * v.sp_, t = THEN[c++];
    t.j = j; t.k = k; t.turn = turnOf(angDiff(dir, Math.atan2(fwd * v.sy_ - R * v.cy_, fwd * v.cy_ + R * v.sy_)), k);
  }
  if (c) pp.soon(r, { wear: wearOf(sc.race, r), bonk: !!r.bonk && !r.done, bib: r.isPlayer, baton: r.baton }, m.w, THEN, c);
}
/** a runner's box, corner to corner, for unseen */ const BOX = [0, 0, 0, 0, 0, 0];
/**
 * Whether the ground hides all of a runner past a rise (groundHide.js: never said of one any of whom could show). Nothing
 * is looked up, made or sent for them then: some eight of ninety in a big pack at Mt. SAC. Told a meter or more
 * early, so a picture of them is being made again by the time they show. (Nearer ones, with a shadow thrown by the sun or
 * held still on the screen, are drawn as ever: those reach past the box.)
 * @param {View} v @param {Frame} F @param {Runner} r @param {Proj} p
 */
function unseen(v, F, r, p) {
  const hide = v.glv?.hide, sc = v.sc;
  if (p.k >= SUN_K || !hide || !sc.pp || r.fall || VIEW.see || !(/** @type {any} */ (F.ctx).isRec)) return false;
  // (where their feet are, from where the lens has them: ChaseView.proj undone)
  const R = (p.x - v.cx) / p.k, U = (v.cyS - p.y) / p.k, fwd = p.d * v.cp_ + U * v.sp_;
  const x = v.cam.x + fwd * v.cy_ + R * v.sy_, y = v.cam.y + fwd * v.sy_ - R * v.cy_, z = v.cam.z + U * v.cp_ - p.d * v.sp_;
  BOX[0] = x - 0.8; BOX[1] = y - 0.8; BOX[2] = z - 1; BOX[3] = x + 0.8; BOX[4] = y + 0.8;
  BOX[5] = z + 3.6 + 0.12 * sc.timeScale;
  return hide.hidden(BOX, 0, 0, 0.8);
}
/** smaller than this on screen (pixels to the meter), a runner's shadow is the plain oval */
const SUN_K = 16;
/** the shadow of a runner lying on the ground: along it (0 the feet, 1 the head) and across it, m */
const TRUNK = [[0.5, -0.15], [0.6, -0.25], [0.8, -0.22], [0.85, -0.08], [0.88, -0.11], [0.96, -0.11], [1, 0], [0.96, 0.11], [0.88, 0.11],
  [0.85, 0.08], [0.8, 0.22], [0.6, 0.25], [0.5, 0.15]];
/**
 * The sun this frame: how clear (k), its shade, which way shadows fall (ex, ey), and as the lens has them (right, up,
 * depth) a meter that way (A), a meter across it (B) and a meter up (Z).
 * @type {{ of: Frame | null, k: number, col: string, ex: number, ey: number, A: Vec3, B: Vec3, Z: Vec3 }}
 */
const SUN = { of: null, k: 0, col: '', ex: 0, ey: 0, A: [0, 0, 0], B: [0, 0, 0], Z: [0, 0, 0] };
/** the trunk's corners, along and across in pairs, after the legs' eight, and its triangles two at a time: a corner all of them have and three
 * next to each other (the last of them again where there's one left over) @param {number[][][]} parts shapes whose first corner sees all of each */
const shape = (...parts) => {
  const Q = [0, 1, 2, 3, 4, 5, 6, 7]; let at = 8;
  for (const P of parts) { for (let i = 1; i + 1 < P.length; i += 2) Q.push(at, at + i, at + i + 1, at + Math.min(i + 2, P.length - 1)); at += P.length; }
  return { P: new Float64Array(parts.flat(2)), Q: new Uint8Array(Q) };
};
/** whole, and with fewer corners for one too small for the rest to show (FINE_K pixels to the meter) */
const FULL = shape([...TRUNK.slice(0, 4), ...TRUNK.slice(9)], TRUNK.slice(3, 10)), FEW = shape([[0.5, -0.15], [0.6, -0.25], [0.8, -0.22], [0.8, 0.22], [0.6, 0.25], [0.5, 0.15]],
  [[0.8, -0.1], [0.97, -0.09], [0.97, 0.09], [0.8, 0.1]]), FINE_K = 45;
/** a shadow's corners on the screen, x, y: the two legs' and the trunk's; and the legs' along and across, in pairs */
const ST = new Float64Array(16 + FULL.P.length), /** how much nearer than their feet each is, m (toward the lens, the ground there hid all but the legs) */ SD = new Float64Array(8 + FULL.P.length / 2), LEGS = new Float64Array(16);
/** how far the shadow just thrown goes across the screen, CSS pixels */ const SHADE = [0, 0];
/** how clear the sun is: 1 in a clear sky, 0 under cloud, in rain or fog, or indoors @param {Scene} sc */
export function sunClear(sc) {
  if (sc.course.indoor || sc.light?.lamps) return 0;
  const st = sc.race.weather?.state();
  if (!st) return sc.course.weather === 'clear' ? 1 : 0;
  return clamp(1 - st.dark / 0.15, 0, 1) * clamp(1 - st.fog * 2, 0, 1);
}
/** the last frame let go of (the view is done with): it held the view, and so its whole land, until the next was drawn */
export function dropSun() { SUN.of = null; }
/** @param {View} v @param {Frame} F */
function sunNow(v, F) {
  const az = v.sc.theme.sun[0] * TAU + Math.PI, ex = Math.cos(az), ey = Math.sin(az), k = sunClear(v.sc);
  const o = v.cs3(0, 0, 0), by = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => {
    const c = v.cs3(x, y, z);
    return /** @type {Vec3} */ ([c[0] - o[0], c[1] - o[1], c[2] - o[2]]);
  };
  Object.assign(SUN, { of: F, k, col: `rgba(14,20,34,${(0.34 * k).toFixed(3)})`, ex, ey, A: by(ex, ey, 0), B: by(-ey, ex, 0), Z: by(0, 0, 1) });
}
/**
 * On a clear day, the shadow a runner throws away from the sun, legs and all, moving with their stride: one shape,
 * its corners worked out from where they stand (a field of 200 has a hundred in the picture).
 * @param {View} v @param {Frame} F @param {Runner} r @param {Spot} q @param {Proj} foot where they stand, on the screen
 * @param {import('./steadyPeople.js').SteadyPeople | null} st who holds them still, told of it @returns {number} how much of their shadow it was (the oval is the rest)
 */
// eslint-disable-next-line max-params -- called for each runner, every frame
function sunShadow(v, F, r, q, foot, st) {
  if (SUN.of !== F) sunNow(v, F);
  const { k, A, B, Z } = SUN;
  if (k < 0.05 || foot.k < SUN_K) return 0;
  const L = r.ath.look.height * 0.95 * (v.sc.light?.long ?? 1), dz = v.gnd ? slopeOut(v, r, q, L, foot.k > 60 ? 1 : 3) : 0;
  // the head's end and a meter to the side, as the lens has them, from the feet's
  const cx = (foot.x - v.cx) / foot.k, cy = (v.cyS - foot.y) / foot.k, td = foot.d + A[2] * L + Z[2] * dz, sd = foot.d + B[2];
  if (td < NEAR || sd < NEAR) return 0;
  const tk = v.F / td, sk = v.F / sd, g = tk / foot.k - 1;
  const ax = v.cx + (cx + A[0] * L + Z[0] * dz) * tk - foot.x, ay = v.cyS - (cy + A[1] * L + Z[1] * dz) * tk - foot.y;
  const bx = v.cx + (cx + B[0]) * sk - foot.x, by = v.cyS - (cy + B[1]) * sk - foot.y;
  const { ctx } = F, sw = Math.sin(r.phase - 0.57) * 0.17;
  SHADE[0] = ax; SHADE[1] = ay;
  if (/** @type {any} */ (ctx).isRec) {
    const M = /** @type {any} */ (ctx).m, X = M[0] * foot.x + M[2] * foot.y + M[4], Y = M[1] * foot.x + M[3] * foot.y + M[5];
    const aX = M[0] * ax + M[2] * ay, aY = M[1] * ax + M[3] * ay, bX = M[0] * bx + M[2] * by, bY = M[1] * bx + M[3] * by;
    for (let leg = 0, n = 0; leg < 2; leg++) { // a leg each side of the hip, the feet a stride apart
      const f = leg ? -sw : sw, w = leg ? 0 : -0.14, G = LEGS;
      G[n++] = 0.02; G[n++] = f - 0.06; G[n++] = 0.5; G[n++] = w; G[n++] = 0.5; G[n++] = w + 0.14; G[n++] = 0.02; G[n++] = f + 0.06;
    }
    const body = foot.k < FINE_K ? FEW : FULL;
    const near = foot.d - td, out = foot.d - sd;
    let n = 0;
    for (let part = 0; part < 2; part++) {
      const P = part ? body.P : LEGS;
      for (let i = 0; i < P.length; i += 2) {
        const t = P[i], u = P[i + 1] * (1 + g * t);
        SD[n / 2] = Math.max(0, near * t + out * P[i + 1]);
        ST[n++] = X + aX * t + bX * u; ST[n++] = Y + aY * t + bY * u;
      }
    }
    /** @type {any} */ (ctx).g.shade(ST, n, body.Q, SUN.col, ctx.globalAlpha, /** @type {any} */ (ctx).d, SD);
    st?.thrown(ST, body.Q);
    return k;
  }
  sunCanvas(ctx, foot, { ax, ay, bx, by, g, sw });
  return k;
}
/** sunShadow's shape on the canvas itself @param {Ctx} ctx @param {Proj} foot
 * @param {{ ax: number, ay: number, bx: number, by: number, g: number, sw: number }} o its head's end and a meter to the side of the feet, how it narrows, the stride */
function sunCanvas(ctx, foot, { ax, ay, bx, by, g, sw }) {
  /** @param {number} t @param {number} w @param {boolean} [first] */
  const to = (t, w, first) => {
    const u = w * (1 + g * t), x = foot.x + ax * t + bx * u, y = foot.y + ay * t + by * u;
    if (first) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  };
  ctx.fillStyle = SUN.col;
  for (const [f, w0] of [[sw, -0.14], [-sw, 0]]) {
    ctx.beginPath(); to(0.02, f - 0.06, true); to(0.5, w0); to(0.5, w0 + 0.14); to(0.02, f + 0.06); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); TRUNK.forEach(([t, w], i) => to(t, w, !i)); ctx.closePath(); ctx.fill();
}
/** @type {WeakMap<Runner, { s: number, to: number, dz: number }>} */
const SLOPES = new WeakMap();
/**
 * How far the land rises to the head of a runner's shadow, so it lies on the slope it falls across (no steeper than it
 * can be: at a bank's edge it was thrown into the air): looked up as they come `every` so many meters, and eased to.
 * @param {View} v @param {Runner} r @param {Spot} q @param {number} L @param {number} every
 */
function slopeOut(v, r, q, L, every) {
  let c = SLOPES.get(r);
  if (!c || Math.abs(r.s - c.s) > every) {
    const [x, y] = v.side(q.a, v.laneOf(r)), to = clamp(v.landZ(x + SUN.ex * L, y + SUN.ey * L) - v.landZ(x, y), -0.6, 0.6);
    if (!c || Math.abs(r.s - c.s) > 12) SLOPES.set(r, (c = { s: r.s, to, dz: to }));
    c.s = r.s; c.to = to;
  }
  c.dz += (c.to - c.dz) * 0.35;
  return c.dz;
}
/** move a runner's legs on @param {Scene} sc @param {Runner} r @param {number} dt */
function stride(sc, r, dt) {
  if (r.v > 0.05) sc.stride(r, dt * (r.done && r.v < 2.6 ? 0.9 : 0.55 + r.v * 0.18) * TAU *
      Math.min(sc.timeScale, 2.5));
}
/**
 * The figure, leaning with a banked bend or falling; in the pixel style a baked sprite, else drawn,
 * as a ghost where it covers the one we follow.
 * @param {View} v @param {Ctx} ctx @param {Runner} r
 * @param {{ s: number, q: Spot, off: number, hop: number, p: Proj, fade: number, hurdle: number }} o
 */
function figure(v, ctx, r, { s, q, off, hop, p, fade, hurdle }) {
  const sc = v.sc, opts = { turn: 0, wear: wearOf(sc.race, r), bonk: !!r.bonk && !r.done, bib: r.isPlayer, baton: r.baton, hurdle };
  const down = fallAmount(r, sc.race.t), lean = v.bankLean(s, q, off, hop, p);
  const xform = !!(lean || down);
  if (xform) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (lean) ctx.rotate(lean); // square to a banked bend
    if (down) { ctx.rotate((r.fall?.side ?? 0) * down * 0.35); ctx.scale(1 + down * 0.15, 1 - down * 0.7); }
    ctx.translate(-p.x, -p.y);
  }
  const haze = 1 - clamp((p.d - 140) / 700, 0, 1) * 0.35, covers = fade < 0.995; // keep pack runners solid and crisp
  const a0 = ctx.globalAlpha;
  if (sc.pp) {
    // the pixel style: a baked sprite, always solid (a see-through runner read as a glitch, two
    // figures smeared into each other); from off to one side, or around a bend, three-quarter on
    if (LOW.k) ctx.globalAlpha = LOW.k; else if (a0 !== 1) ctx.globalAlpha = 1;
    if (r === sc.ghost) ctx.globalAlpha = GHOST_A; else if (VIEW.see && covers) ctx.globalAlpha = fade; // (asked for: the race's settings)
    v.sideTo(q.a, off);
    const ang = angDiff(Math.atan2(q.a.ty, q.a.tx), Math.atan2(SIDE[1] - v.cam.y, SIDE[0] - v.cam.x));
    opts.turn = turnOf(ang, p.k);
    if (!sc.pp.back(ctx, r, p.x, p.y, p.k, opts, ang)) drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look,
        kitFor(r.team), { ...opts, turn: 0 }); // (this one never was turned)
  } else if (covers && !LOW.k) ghost(sc, ctx, r, p, { fade, opts });
  else {
    ctx.globalAlpha = LOW.k || (r === sc.ghost ? GHOST_A : haze);
    drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
  }
  if (xform) ctx.restore();
  if (ctx.globalAlpha !== 1) ctx.globalAlpha = 1;
  if (!down && !hop && r !== sc.ghost && p.k >= 9) flecks(ctx, sc.dpr, r, sc.race.runners.indexOf(/** @type {any} */ (r)), p, softness(sc, sc.track.idx(s)));
  r._sx = p.x; r._sy = p.y - (r.ath.look.height + 0.2) * (1 - down * 0.7) * p.k;
}
/**
 * A nearer runner who hides the one we follow (on screen at F) fades, but stays solid enough to
 * read (never below 0.55).
 * @param {Proj | null} F @param {Proj} p
 */
function fadeFor(F, p) {
  if (!F || p.d >= F.d - 0.3) return 1;
  return 1 - 0.45 * clamp((coverOf(F, p) - 0.12) / 0.45, 0, 1);
}
/** how much of the runner followed (at F) one nearer (at p) hides @param {Proj} F @param {Proj} p */
function coverOf(F, p) {
  const ox = Math.min(p.x + 0.24 * p.k, F.x + 0.24 * F.k) - Math.max(p.x - 0.24 * p.k, F.x - 0.24 * F.k);
  const oy = Math.min(p.y, F.y) - Math.max(p.y - 1.8 * p.k, F.y - 1.8 * F.k);
  return ox > 0 && oy > 0 ? (ox * oy) / (0.48 * 1.8 * F.k * F.k) : 0;
}
/** how solid a runner right in front of yours is left, with "see-through" on, and how long (s) they take to get there */
const SEE_A = 0.36, SEE_S = 0.28;
/**
 * The same with "Runners in front: see-through" on: further, and eased in and out, so nobody blinks as the pack sways.
 * @param {View} v @param {Runner} r @param {Proj} p @param {number} dt
 */
export function seeFade(v, r, p, dt) {
  const F = v.focusP, to = F && p.d < F.d - 0.3 && r !== v.sc.ghost ? 1 - (1 - SEE_A) * clamp((coverOf(F, p) - 0.04) / 0.26, 0, 1) : 1;
  const was = v.seen.get(r) ?? 1;
  if (was === 1 && to === 1) return 1;
  let now = was + (to - was) * (1 - Math.exp(-dt / SEE_S));
  if (to === 1 && now > 0.99) now = 1;
  v.seen.set(r, now);
  return now;
}
/** @param {number} sun */
function ovalCol(sun) {
  if (OVAL.sun !== sun) { OVAL.sun = sun; OVAL.col = `rgba(15,20,10,${(0.22 * (1 - sun)).toFixed(3)})`; }
  return OVAL.col;
}
/**
 * shadow and ring under a runner @param {Scene} sc @param {Ctx} ctx @param {Runner} r @param {{ x: number, y: number,
 * k: number, fade: number, sun: number }} at sun: how much of the shadow the sun has cast already (sunShadow)
 */
function shadow(sc, ctx, r, { x, y, k, fade, sun }) {
  if (ctx.globalAlpha !== fade) ctx.globalAlpha = fade;
  if (sun < 1) { ctx.fillStyle = ovalCol(sun); ctx.beginPath(); ctx.ellipse(x, y, 0.32 * k, 0.07 * k, 0, 0, TAU); ctx.fill(); }
  if (r.isPlayer || (sc.highlightTeam && r.teamId === sc.highlightTeam)) {
    ctx.strokeStyle = r.isPlayer ? (r.tag ?? '#e2231a') : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1.5, 0.05 * k);
    ctx.beginPath(); ctx.ellipse(x, y, 0.42 * k, 0.1 * k, 0, 0, TAU); ctx.stroke();
    if (k >= STEADY_K) sc.steady.shade(x, y, 0.42 * k, 0.1 * k, ctx.lineWidth);
  }
  if (ctx.globalAlpha !== 1) ctx.globalAlpha = 1;
}
/**
 * The whole figure faded as one layer: faded shape by shape, every limb showed through the body
 * behind it as a gray box.
 * @param {Scene} sc @param {Ctx} ctx @param {Runner} r @param {Proj} p @param {{ fade: number, opts: Opts }} o
 */
function ghost(sc, ctx, r, p, { fade, opts }) {
  const dpr = sc.dpr || 1, bw = p.k * 1.1, bh = p.k * 2.25, foot = p.k * 0.12, gw = Math.ceil(bw * dpr);
  const gh = Math.ceil(bh * dpr);
  const g = (ghostC ??= document.createElement('canvas')), gx = g.getContext('2d');
  if (!gx) return;
  if (g.width < gw || g.height < gh) { g.width = Math.max(g.width, gw); g.height = Math.max(g.height, gh); }
  gx.setTransform(1, 0, 0, 1, 0, 0); gx.clearRect(0, 0, gw, gh); gx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawRunnerBack(gx, bw / 2, bh - foot, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
  ctx.globalAlpha = fade;
  ctx.drawImage(g, 0, 0, gw, gh, p.x - bw / 2, p.y - (bh - foot), bw, bh);
}
