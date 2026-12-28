// The race through your runner's eyes (Scene.eyes): the behind view's own picture (chase.js) with the lens at their eyes, a small soft bounce
// as they run, and their own arms (ownArms.js) swinging at the bottom of it.

import { angDiff } from '../sim/plan.js';
import { clamp } from '../util.js';
import { wearOf } from './clothes.js';
import { armModel, armPose, drawArm } from './ownArms.js';
import { through } from './gait.js';
import { PixelImage } from './pixelImage.js';
import { hayHop, jumpPose } from './steeple.js';
import { VIEW } from './viewOpts.js';

/** @typedef {import('./chase.js').ChaseView} View */

const TAU = Math.PI * 2;
/** the eyes' share of a runner's height */ const EYES = 0.935;
/** how far down they look on the flat (radians), how far on (m), and the share of a slope they look up or down with */ const DOWN = 0.085, ON = 13, FOLLOW = 0.7;
/** the most the head turns with the course a second (radians, race time) */ const TURN = 1.3;
/** the bounce: up and down twice a stride, over to the foot that is down once, m. (A runner's head goes up and down some 8 cm: all of it is a sick picture) */
const BOB = 0.016, SWAY = 0.010;
/** nobody nearer than this is drawn, m */ export const EYES_NEAR = 0.8;
/** the arms' own lens, lower and a little wider than the picture's: eyes see far lower than a screen does, and by the picture's a hand never came into it */
const ARM_F = 0.68, ARM_DOWN = 0.37;
/** gloves (clothes.js): the runners' own near black (runner.js), light enough here for its fingers to show */ const GLOVE = '#3c3d46';
/** pictures of an arm to a stride */ const STEPS = 48;

/** the lens at the eyes of the runner followed (ChaseView.setCamera) @param {View} v @param {any} f @param {number} dt */
export function aimEyes(v, f, dt) {
  const sc = v.sc, quick = Math.max(1, sc.timeScale || 1), ease = (/** @type {number} */ r) => 1 - Math.exp(-dt * r * quick);
  const jump = v.lastF !== f || v.cs == null || Math.abs(f.s - v.cs) > 40, off = v.laneOf(f);
  v.lastF = f; v.cs = f.s; v.lat = off; v.lift = 0;
  if (f.v > 0.05 && dt > 0) sc.stride(f, dt * (f.done && f.v < 2.6 ? 0.9 : 0.55 + f.v * 0.18) * TAU * Math.min(sc.timeScale, 2.5)); // (as drawRunner moves everyone's on)
  const at = v.edge({ a: v.at(f.s), z: v.zOn(f.s), s: f.s }, off, 0), a = v.at(f.s + ON), [lx, ly] = v.side(a, clamp(off, -v.hw(f.s + ON), v.hw(f.s + ON)) * 0.7);
  const jp = sc.race.steeple ? jumpPose(sc.race, f) : null, hop = jp ? Math.max(-0.15, jp.h) : hayHop(sc.hays, f.s), u = through(f.phase);
  // (none at speed: the strides are not the race's own then; nor where less motion is asked for)
  const run = VIEW.still || sc.timeScale > 2.5 ? 0 : clamp(f.v / 3.5, 0, 1.15), up = Math.cos((u - 0.40) * 2 * TAU) * BOB * run, over = -Math.cos((u - 0.15) * TAU) * SWAY * run;
  const yawT = Math.atan2(ly - at[1], lx - at[0]), rise = (v.edge({ a, z: v.zOn(f.s + ON), s: f.s + ON }, off * 0.7, 0)[2] - at[2]) / ON;
  const pitchT = DOWN - Math.atan(rise) * FOLLOW;
  if (jump || isNaN(v.yaw)) { v.yaw = yawT; v.pitch = pitchT; } else {
    const most = TURN * dt * quick;
    if (most > 0) v.yaw += most * Math.tanh((angDiff(yawT, v.yaw) * ease(4)) / most);
    v.pitch += (pitchT - v.pitch) * ease(2.5);
  }
  // (how high the ground is, eased: each bump of it at one's own eyes was a jolt)
  const z = at[2] + hop; v.eyeZ = jump || isNaN(v.eyeZ) ? z : v.eyeZ + (z - v.eyeZ) * ease(14);
  v.roll = 0;
  v.cam = { x: at[0] - Math.sin(v.yaw) * -over, y: at[1] + Math.cos(v.yaw) * -over, z: v.eyeZ + f.ath.look.height * EYES + up };
  return f;
}

/** @typedef {{ im: PixelImage, x: number, y: number } | null} Pic an arm at a moment of the stride (null: out of the picture)
 * @typedef {{ key: string, look: string, L: Map<number, Pic>, old: Map<number, Pic>, e: number, t: number, up: number }} Kept the pictures of one runner's arms, by side and moment of the stride;
 * those at the effort before, shown until each is made anew; how hard and how spent they run, eased; and how far up the arms have come (0 to 1) */
/** @type {WeakMap<View, Kept>} */ const kept = new WeakMap();
/** the arms put over the picture @param {View} v @param {any} ctx the canvas, or the 3D picture's list @param {any} f @param {number} Hv @param {number} dt */
export function ownArms(v, ctx, f, Hv, dt) {
  // (modeled a little a frame, the first time: they come up into the picture once they are there)
  if (!armModel(3)) return;
  const sc = v.sc, a = sc.dpr, w = Math.ceil(sc.W * a), h = Math.ceil(Hv * a), look = f.ath.look, on = wearOf(sc.race, f), turn = v.turned || 0;
  let K = kept.get(v); if (!K) kept.set(v, (K = { key: '', look: '', L: new Map(), old: new Map(), e: 1, t: 0, up: 0 }));
  // how hard, and how spent: eased, and in steps, so a stride's pictures do for many
  const hard = f.vEq / f.ph.cs, eT = f.bonk || f.done ? 0.95 : clamp(hard, 0.8, 1.45), q = 1 - Math.exp(-dt * 1.6);
  K.e += (eT - K.e) * q; K.t += ((f.bonk && !f.done ? 1 : 0) - K.t) * q; K.up = Math.min(1, K.up + dt * 2.5);
  const eff = Math.round(K.e * 12) / 12, sp = Math.round(K.t * 4) / 4, tn = Math.round(turn * 12) / 12;
  const at = `${f.idx}|${look.skin}|${w}|${h}|${tn}|${on?.code ?? ''}`, key = `${at}|${eff}|${sp}`;
  if (K.key !== key) {
    if (K.look !== at) K.old = new Map(); else if (K.L.size > K.old.size / 2) K.old = K.L;
    K.key = key; K.look = at; K.L = new Map();
  }
  const n = Math.floor(((f.phase / TAU) % 1) * STEPS), k = look.height / 1.75, F = v.F * a * ARM_F, sun = sc.sunDir ?? 1, low = Math.round((1 - K.up) ** 2 * h * 0.5);
  let made = 0;
  for (const side of [-1, 1]) {
    const id = n * 2 + (side > 0 ? 1 : 0);
    let p = K.L.get(id);
    if (p === undefined && made && K.old.has(id)) p = K.old.get(id); // (one made a frame)
    if (p === undefined) {
      const A = armPose(side, ((n + 0.5) / STEPS) * TAU, { effort: eff, spent: sp, k, arm: look.arm ?? 1 });
      const got = drawArm(A, side, { F, cx: v.cx * a, cy: v.cyS * a, w, h, pitch: ARM_DOWN, turn: tn, sun, skin: look.skin, glove: on?.gloves ? GLOVE : null, sleeve: on?.sleeves ?? on?.under });
      p = got && { im: new PixelImage(got.w, got.h, got.px), x: got.x, y: got.y };
      if (p) { p.im.solid = true; sc.pp?.keepPx(p.im); made++; }
      K.L.set(id, p);
    }
    if (!p) continue;
    const x = p.x / a, y = (p.y + low) / a, W = p.im.width / a, H = p.im.height / a;
    if (ctx.isRec) { ctx.begin(0.3); ctx.drawImage(p.im, x, y, W, H); ctx.end(); } else ctx.drawImage(canvasOf(p.im), x, y, W, H);
  }
}
/** @type {WeakMap<PixelImage, HTMLCanvasElement>} */ const onCanvas = new WeakMap();
/** @param {PixelImage} im */
function canvasOf(im) {
  let c = onCanvas.get(im);
  if (!c) {
    onCanvas.set(im, (c = document.createElement('canvas'))); c.width = im.width; c.height = im.height;
    c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(/** @type {ArrayBuffer} */ (im.px.buffer)), im.width, im.height), 0, 0);
  }
  return c;
}
