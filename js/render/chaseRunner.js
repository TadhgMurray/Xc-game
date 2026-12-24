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
    if (base) shadow(sc, F.ctx, r, { x: base.x, y: base.y, k: p.k, fade });
  }
  figure(v, F.ctx, r, { s, q, off, hop, p, fade, hurdle: hurdleAmount(jp) });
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
 * k: number, fade: number }} at
 */
function shadow(sc, ctx, r, { x, y, k, fade }) {
  if (ctx.globalAlpha !== fade) ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(15,20,10,0.22)'; ctx.beginPath(); ctx.ellipse(x, y, 0.32 * k, 0.07 * k, 0, 0, TAU); ctx.fill();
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
