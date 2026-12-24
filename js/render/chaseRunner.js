// A runner in the behind view (chase.js): seen from behind with their shadow and ring, faded where
// they hide the one we follow, leaning in on a banked bend.

import { clamp } from '../util.js';
import { angDiff } from '../sim/plan.js';
import { drawRunnerBack, kitFor, fallAmount } from './runner.js';
import { jumpPose, hurdleAmount, hayHop } from './steeple.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Scene} Scene */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Drawn} Runner */
/** @typedef {import('./chase.js').Proj} Proj */
/** @typedef {import('./chase.js').Spot} Spot */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {{ gloves: boolean, bonk: boolean, bib: boolean | undefined, baton: string | null | undefined, hurdle: number }} Opts */

const TAU = Math.PI * 2;
/** @type {HTMLCanvasElement | null} */
let ghostC = null;

/** how solid your ghost is drawn (js/game/ghost.js) */
export const GHOST_A = 0.6;

/**
 * A runner from behind at s.
 * @param {View} v @param {Frame} F @param {Runner} r @param {number} s
 */
export function drawRunner(v, F, r, s) {
  const sc = v.sc, q = v.spot(s), off = v.laneOf(r);
  q.s = s;
  const jp = sc.race.steeple ? jumpPose(sc.race, r) : null;
  const hop = jp ? Math.max(-0.15, jp.h) : hayHop(sc.hays, r.s), p = v.pt(q, off, hop);
  // a barrier, or the water jump
  if (!p) return;
  stride(sc, r, F.dt);
  const focus = r === v.lastF || !!r.isPlayer;
  if (p.x < -p.k || p.x > sc.W + p.k) return; // off screen
  // kept until it leaves the picture, but for one right at the lens (dropped at 3.6 m, or once half the view tall, a
  // runner went in plain sight at its side)
  if (!focus && p.d < 1.8) return;
  const fade = focus ? 1 : fadeFor(v.focusP, p);
  if (p.k > 4.5 && r !== sc.ghost) {
    const onHay = sc.hays.length > 0 && sc.hays.some((hb) => Math.abs(r.s - hb.at) < 0.3);
    const base = onHay || hop !== 0 ? v.pt(q, off, onHay ? 0.5 : 0) : p;
    if (base) shadow(sc, F.ctx, r, { x: base.x, y: base.y, k: p.k, fade, sun: r.fall ? 0 : sunShadow(v, F, r, q, base) });
  }
  figure(v, F.ctx, r, { s, q, off, hop, p, fade, hurdle: hurdleAmount(jp) });
}
/** smaller than this on screen (pixels to the meter), a runner's shadow is the plain oval */
const SUN_K = 16;
/** the shadow of a runner lying on the ground: along it (0 the feet, 1 the head) and across it, m */
const TRUNK = [[0.5, -0.15], [0.6, -0.25], [0.8, -0.22], [0.85, -0.08], [0.88, -0.11], [0.96, -0.11], [1, 0], [0.96, 0.11], [0.88, 0.11],
  [0.85, 0.08], [0.8, 0.22], [0.6, 0.25], [0.5, 0.15]];
/** @type {{ of: Frame | null, k: number, ex: number, ey: number }} the sun this frame: how clear, and which way shadows fall */
const SUN = { of: null, k: 0, ex: 0, ey: 0 };
/** how clear the sun is: 1 in a clear sky, 0 under cloud, in rain or fog, or indoors @param {Scene} sc */
export function sunClear(sc) {
  if (sc.course.indoor) return 0;
  const st = sc.race.weather?.state();
  if (!st) return sc.course.weather === 'clear' ? 1 : 0;
  return clamp(1 - st.dark / 0.15, 0, 1) * clamp(1 - st.fog * 2, 0, 1);
}
/**
 * On a clear day, the shadow a runner throws away from the sun, legs and all, moving with their stride.
 * @param {View} v @param {Frame} F @param {Runner} r @param {Spot} q @param {Proj} foot where they stand, on the screen
 * @returns {number} how much of their shadow it was (the oval is the rest)
 */
function sunShadow(v, F, r, q, foot) {
  const sc = v.sc;
  if (SUN.of !== F) {
    const az = sc.theme.sun[0] * TAU + Math.PI;
    SUN.of = F; SUN.k = sunClear(sc); SUN.ex = Math.cos(az); SUN.ey = Math.sin(az);
  }
  const { k, ex, ey } = SUN;
  if (k < 0.05 || foot.k < SUN_K) return 0;
  const [wx, wy] = v.side(q.a, v.laneOf(r)), L = r.ath.look.height * 0.95;
  // laid on the slope it falls across (no steeper than it can be: at a bank's edge it was thrown into the air)
  const dz = v.gnd ? clamp(v.landZ(wx + ex * L, wy + ey * L) - v.landZ(wx, wy), -0.6, 0.6) : 0;
  const T = v.proj(wx + ex * L, wy + ey * L, q.z + dz), S = v.proj(wx - ey, wy + ex, q.z);
  if (!T || !S) return 0;
  const { ctx } = F, ax = T.x - foot.x, ay = T.y - foot.y, bx = S.x - foot.x, by = S.y - foot.y, g = T.k / foot.k - 1;
  /** @param {number} t @param {number} w @param {boolean} [first] */
  const to = (t, w, first) => {
    const u = w * (1 + g * t), x = foot.x + ax * t + bx * u, y = foot.y + ay * t + by * u;
    if (first) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  };
  const sw = Math.sin(r.phase) * 0.17;
  ctx.fillStyle = `rgba(14,20,34,${(0.34 * k).toFixed(3)})`;
  for (const [f, w0] of [[sw, -0.14], [-sw, 0]]) { // a leg each side of the hip, the feet a stride apart
    ctx.beginPath(); to(0.02, f - 0.06, true); to(0.5, w0); to(0.5, w0 + 0.14); to(0.02, f + 0.06); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); TRUNK.forEach(([t, w], i) => to(t, w, !i)); ctx.closePath(); ctx.fill();
  return k;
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
  const sc = v.sc, opts = { gloves: sc.cold, bonk: !!r.bonk && !r.done, bib: r.isPlayer, baton: r.baton, hurdle };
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
    if (a0 !== 1) ctx.globalAlpha = 1;
    if (r === sc.ghost) ctx.globalAlpha = GHOST_A;
    const [wx, wy] = v.side(q.a, off);
    const ang = angDiff(Math.atan2(q.a.ty, q.a.tx), Math.atan2(wy - v.cam.y, wx - v.cam.x));
    const turn = p.k < 24 ? 0 : Math.round(clamp(ang / 0.45, -1, 1));
    if (!sc.pp.back(ctx, r, p.x, p.y, p.k, { ...opts, turn })) drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look,
        kitFor(r.team), opts);
  } else if (covers) ghost(sc, ctx, r, p, { fade, opts });
  else {
    ctx.globalAlpha = r === sc.ghost ? GHOST_A : haze;
    drawRunnerBack(ctx, p.x, p.y, p.k, r.phase, r.ath.look, kitFor(r.team), opts);
  }
  if (xform) ctx.restore();
  if (ctx.globalAlpha !== 1) ctx.globalAlpha = 1;
  r._sx = p.x; r._sy = p.y - (r.ath.look.height + 0.2) * (1 - down * 0.7) * p.k;
}
/**
 * A nearer runner who hides the one we follow (on screen at F) fades, but stays solid enough to
 * read (never below 0.55).
 * @param {Proj | null} F @param {Proj} p
 */
function fadeFor(F, p) {
  if (!F || p.d >= F.d - 0.3) return 1;
  const ox = Math.min(p.x + 0.24 * p.k, F.x + 0.24 * F.k) - Math.max(p.x - 0.24 * p.k, F.x - 0.24 * F.k);
  const oy = Math.min(p.y, F.y) - Math.max(p.y - 1.8 * p.k, F.y - 1.8 * F.k);
  const cover = ox > 0 && oy > 0 ? (ox * oy) / (0.48 * 1.8 * F.k * F.k) : 0;
  return 1 - 0.45 * clamp((cover - 0.12) / 0.45, 0, 1);
}
/**
 * shadow and ring under a runner @param {Scene} sc @param {Ctx} ctx @param {Runner} r @param {{ x: number, y: number,
 * k: number, fade: number, sun: number }} at sun: how much of the shadow the sun has cast already (sunShadow)
 */
function shadow(sc, ctx, r, { x, y, k, fade, sun }) {
  if (ctx.globalAlpha !== fade) ctx.globalAlpha = fade;
  if (sun < 1) { ctx.fillStyle = `rgba(15,20,10,${(0.22 * (1 - sun)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(x, y, 0.32 * k, 0.07 * k, 0, 0, TAU); ctx.fill(); }
  if (r.isPlayer || (sc.highlightTeam && r.teamId === sc.highlightTeam)) {
    ctx.strokeStyle = r.isPlayer ? (r.tag ?? '#e2231a') : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1.5, 0.05 * k);
    ctx.beginPath(); ctx.ellipse(x, y, 0.42 * k, 0.1 * k, 0, 0, TAU); ctx.stroke();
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
