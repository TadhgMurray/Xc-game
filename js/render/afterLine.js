// Runners who have finished and stopped (js/sim/afterLine.js): hands on the knees or the hips, on all fours, sitting, flat on their back, or walking it
// off; and now and then two of the organizers carry someone away. From the side, as they are in the pictures: both cameras use the same ones.

import { clamp } from '../util.js';
import { carried, chance, restAt } from '../sim/afterLine.js';
import { headAt, headband } from './pixelPeople.js';
import { standing } from './pressPeople.js';
import { computePose, drawRunnerFigure, fallAmount, kitFor } from './runner.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {any} Runner (a runner as the picture has them: chase.js Drawn) */
/** @typedef {import('./runner.js').Pose} Pose */
/** what: the picture; fr: which moment of it; flip: facing left; u: how far they have wandered, m (out: carried away, m); wide: how wide its shadow is, m
 * @typedef {{ what: 'walk' | 'hips' | 'knees' | 'fours' | 'sit' | 'lie' | 'come' | 'carry', fr: number, flip: boolean, u: number, wide: number, gone: boolean }} At */

/** when each was first seen standing still: the race's time @type {WeakMap<object, number>} */ const STOPPED = new WeakMap();
/** someone walking: strides a second, m a stride (two steps) */ const PACE = 0.85, STRIDE = 1.2;
/** the pictures of a stride */ const STEPS = 8;
/** when the organizers come for someone on the ground, s after they lay down, how long they take to get there, and how far off they come from, m */
const CALL = 7, COMING = 7, FROM = 7, LIFT = 1.6, OFF = 15;

/**
 * What a runner past the line is doing, if they have stopped. @param {{ race: any }} sc @param {Runner} r @param {number} room how far they can wander each way, m
 * @returns {At | null}
 */
export function restNow(sc, r, room) {
  const { race } = sc;
  if (!r.done || r.v > 0 || race.sprint || r.time == null || fallAmount(r, race.t) > 0) { return null; }
  let t0 = STOPPED.get(r) ?? Infinity;
  if (t0 > race.t) STOPPED.set(r, (t0 = race.t));
  const t = race.t - t0, flip = chance(r, 3) < 0.5, breath = Math.floor(race.t * 1.6 + chance(r, 4) * 2) & 1;
  const n = race.runners.length;
  if (t > CALL && carried(r, n)) {
    const k = t - CALL, away = chance(r, 5) < 0.5;
    if (k < COMING) return { what: 'come', fr: Math.min(40, Math.floor((k / COMING) * 40)), flip: away, u: 0, wide: 1.1, gone: false };
    const go = Math.max(0, k - COMING - LIFT) * 1.05;
    return { what: 'carry', fr: go > 0 ? Math.floor((go / STRIDE) * STEPS) % STEPS : 0, flip: away, u: away ? -go : go, wide: 1.5, gone: go > OFF };
  }
  const a = restAt(r, carried(r, n) ? 0 : t);
  // (each walk goes out to one side and back, so they are where they were once it is over)
  const wander = Math.min(room, 1.2 + chance(r, 6) * 2.6);
  if (a.what === 'walk') {
    if (wander < 0.5) return { what: 'hips', fr: breath, flip, u: 0, wide: 0.32, gone: false };
    const way = (chance(r, 20 + a.walks) < 0.5) ? 1 : -1, d = a.t * PACE * STRIDE, leg = Math.floor(d / wander), m = d % wander, back = leg & 1;
    // (there and back, then across to the other side)
    const side = Math.floor(leg / 2) & 1 ? -way : way;
    return { what: 'walk', fr: Math.floor((d / STRIDE) * STEPS) % STEPS, flip: (back ? -side : side) < 0, u: side * (back ? wander - m : m), wide: 0.32, gone: false };
  }
  return { what: a.what, fr: breath, flip, u: 0, wide: a.what === 'lie' ? 0.95 : a.what === 'fours' || a.what === 'sit' ? 0.6 : 0.36, gone: false };
}

/** @param {number[]} a @returns {any} */ const leg = ([kx, ky, ax, ay, fx, fy]) => ({ kx, ky, ax, ay, fx, fy, drop: -ay });
/** @param {number[]} a @returns {any} */ const arm = ([ex, ey, hx, hy]) => ({ ex, ey, hx, hy, sa: 0, ef: 0 });
/** a pose from where the joints are, for someone 1.75 m tall @param {number} h how tall they are @param {{ hip: number, lean: number, legs: number[][], arms: number[][], tilt: number }} p @returns {Pose} */
function posed(h, { hip, lean, legs, arms, tilt }) {
  const k = h / 1.75, all = (/** @type {number[][]} */ L) => L.map((a) => a.map((x) => x * k));
  return /** @type {any} */ ({ k, hipY: hip * k, legs: all(legs).map(leg), arms: all(arms).map(arm), sx: Math.sin(lean) * 0.5 * k, sy: Math.cos(lean) * 0.5 * k, lean, headTilt: tilt, torso: 0.5 * k });
}
const FOURS = { hip: 0.47, lean: 1.42, legs: [[0.06, -0.42, -0.38, -0.4, -0.5, -0.45], [-0.04, -0.42, -0.46, -0.4, -0.58, -0.45]], arms: [[0.03, -0.27, 0.02, -0.5], [-0.03, -0.27, -0.06, -0.5]], tilt: 0.5 };
const SIT = { hip: 0.13, lean: -0.38, legs: [[0.34, 0.3, 0.62, -0.06, 0.84, -0.02], [0.38, 0.27, 0.7, -0.06, 0.92, 0]], arms: [[-0.12, -0.25, -0.16, -0.5], [-0.07, -0.26, -0.09, -0.52]], tilt: 0.62 };
const FLAT = [{ hip: 0, lean: -0.02, legs: [[0.16, -0.42, 0.05, -0.86, 0.27, -0.9], [0.03, -0.45, 0.02, -0.9, 0.24, -0.94]], arms: [[0.16, -0.24, 0.05, -0.46], [-0.1, 0.27, 0.02, 0.5]], tilt: -0.1 },
  { hip: 0, lean: -0.02, legs: [[0.16, -0.42, 0.05, -0.86, 0.27, -0.9], [0.03, -0.45, 0.02, -0.9, 0.24, -0.94]], arms: [[0.17, -0.22, 0.12, -0.47], [0.12, -0.26, 0.1, -0.5]], tilt: -0.1 }];
const HELD = { hip: 0, lean: 0.12, legs: [[-0.12, -0.42, 0.1, -0.82, 0.18, -1.02], [-0.16, -0.4, 0.06, -0.82, 0.14, -1.02]], arms: [[-0.1, 0.25, -0.16, 0.46], [-0.06, 0.26, -0.12, 0.48]], tilt: -0.55 };
/** the organizers' vests, and who they are */
const VEST = { primary: '#e8a91c', secondary: '#e8a91c', style: /** @type {'plain'} */ ('plain'), shorts: '#23262c' };
const HAIR = ['#2b1d14', '#8a5a2b', '#161616', '#5a3b22'], SKIN = ['#e5b48f', '#8d5a3b', '#f1c9a5', '#c68a5e'];

/** the picture itself: 1 unit a meter, y up, from the ground they are on @param {Ctx} g @param {Runner} r @param {At} at @param {any} o drawRunnerFigure's */
function draw(g, r, at, o) {
  const { look } = r.ath, kit = kitFor(r.team), h = look.height, person = (/** @type {Pose} */ p) => drawRunnerFigure(g, p, look, kit, o);
  const lying = () => { g.save(); g.translate(0, 0.13); g.rotate(Math.PI / 2); person(posed(h, FLAT[chance(r, 7) < 0.5 ? 0 : 1])); g.restore(); };
  /** @param {number} i @param {number} x @param {number} ph @param {number} reach which way they reach (0: not) */
  const org = (i, x, ph, reach) => {
    const tall = 1.74 + chance(r, 30 + i) * 0.12, p = computePose(ph, { height: tall, gait: 1, intensity: 1, walk: true, lean: 0.02 });
    if (reach) p.arms = [arm([reach * 0.02, -0.28, reach * 0.22, -0.44]), arm([reach * 0.04, -0.28, reach * 0.26, -0.42])];
    const j = Math.floor(chance(r, 40 + i) * 4), wears = /** @type {any} */ ({ ...look, height: tall, hair: HAIR[j], skin: SKIN[(j + i) & 3], hairStyle: 'short', shoes: '#2b2f38' });
    g.save(); g.translate(x, 0); drawRunnerFigure(g, p, wears, VEST, { ...o, noBib: true, headband: false, wear: null }); g.restore();
  };
  if (at.what === 'carry') {
    const ph = (at.fr / STEPS) * Math.PI * 2;
    org(1, 0.98, ph, -1); org(2, -1.02, ph + 1.8, 1);
    g.save(); g.translate(0.02, 0.62); g.rotate(-Math.PI / 2); g.scale(-1, 1); person(posed(h, HELD)); g.restore();
  } else if (at.what === 'lie' || at.what === 'come') lying();
  else if (at.what === 'fours') person(posed(h, { ...FOURS, tilt: FOURS.tilt + at.fr * 0.08 }));
  else if (at.what === 'sit') person(posed(h, { ...SIT, lean: SIT.lean + at.fr * 0.03 }));
  else if (at.what === 'walk') person(computePose((at.fr / STEPS) * Math.PI * 2, { height: h, gait: look.gait, arm: look.arm, intensity: 1, walk: true, lean: 0.04 }));
  else person(standing(at.what, h, { breath: at.fr, low: at.what === 'hips' && chance(r, 8) < 0.4 }));
}
/** one of the organizers on the way to someone, side: which @param {Ctx} g @param {Runner} r @param {number} side @param {number} fr @param {any} o */
function drawComing(g, r, side, fr, o) {
  const tall = 1.74 + chance(r, side > 0 ? 31 : 32) * 0.12, i = side > 0 ? 1 : 2, j = Math.floor(chance(r, 40 + i) * 4);
  const p = computePose((fr / STEPS) * Math.PI * 2, { height: tall, gait: 1, intensity: 1, walk: true, lean: 0.05 });
  drawRunnerFigure(g, p, /** @type {any} */ ({ ...r.ath.look, height: tall, hair: HAIR[j], skin: SKIN[(j + i) & 3], hairStyle: 'short', shoes: '#2b2f38' }), VEST, { ...o, noBib: true, headband: false, wear: null });
}

/**
 * Someone who has stopped, put down at (x, y), k pixels a meter. @param {any} sc the scene @param {Ctx} ctx @param {Runner} r @param {At} at @param {number[]} where [x, y, k] @param {any} wear their clothes
 */
export function drawRest(sc, ctx, r, at, [x, y, k], wear) {
  if (at.gone) return;
  const pic = (/** @type {string} */ key, /** @type {number} */ wide, /** @type {boolean} */ flip, /** @type {number} */ px, /** @type {(g: Ctx, o: any) => void} */ body) => {
    const o = { wear, phase: 0, headband: headband(/** @type {any} */ (r)) };
    if (sc.pixel !== false && sc.pp?.pose(ctx, r, [px, y, k], { key: `${key}${flip ? '<' : '>'}`, wide }, (/** @type {Ctx} */ g, /** @type {number} */ q) => { g.scale(flip ? -1 : 1, 1); body(g, { ...o, noBib: q < 14, head: headAt(q), px: 1 / q }); })) return;
    ctx.save(); ctx.translate(px, y); ctx.scale(flip ? -k : k, -k); body(ctx, { ...o, noBib: k < 14 }); ctx.restore();
  };
  if (at.what === 'come') { // (one from each side, and stop at their head and feet)
    pic('lie', 4.2, at.flip, x, (g, o) => draw(g, r, { ...at, what: 'lie' }, o));
    for (const side of [-1, 1]) {
      const d = 1 + (FROM * (40 - at.fr)) / 40, fr = at.fr >= 40 ? 0 : Math.floor((d / STRIDE) * STEPS) % STEPS;
      pic(`come${side}.${fr}`, 1.8, side > 0, x + side * d * k, (g, o) => drawComing(g, r, side, fr, o));
    }
    return;
  }
  pic(`${at.what}${at.fr}`, at.what === 'carry' ? 4.4 : at.what === 'lie' ? 4.2 : 2.6, at.flip, x, (g, o) => draw(g, r, at, o));
}
/** how much of their height someone doing this has, for the name over them @param {At['what']} what */
export const tallAt = (what) => clamp(({ lie: 0.28, come: 0.28, sit: 0.5, fours: 0.5, knees: 0.85 })[/** @type {'lie'} */ (what)] ?? 1, 0, 1);
