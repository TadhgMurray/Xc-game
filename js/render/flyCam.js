// The course looked over before a race (ui/coursePreview.js): the behind view's own picture from a lens up over the course, with nobody
// followed (Scene.fly: how far along it is, race meters). Where it is depends on nothing but that, so a skip ahead needs no catching up.

import { clamp } from '../util.js';
import { sunInto, underRoof } from './barn.js';

/** @typedef {import('./chase.js').ChaseView} View */

/** how high up, and under a roof (m) */ const UP = 6.5, ROOF = 2.4;
/** how far behind the place looked over (m), and how far past it the lens looks */ const BACK = 16, ON = 34;
/** the way is taken as the middle of so many meters of it to each side: a hairpin is a wide swing, not a jerk */ const EASE = 18, STEPS = 7;
/** which way the lens faces: the middle of the course's headings from this far before the place looked over to this far past it (m), so a
 * turn is one steady pan that starts before it. (Faced at the course ahead, a hairpin's other leg went by under the lens and it was flung around.) */
const PAN = [-32, 44], PANS = 18;

/** the middle of the course around s, and its height @param {View} v @param {number} s @returns {[number, number, number]} */
export function around(v, s) {
  let x = 0, y = 0, z = 0, n = 0;
  for (let i = -STEPS; i <= STEPS; i++) {
    const u = i / STEPS, w = 1 + Math.cos(u * Math.PI), at = s + u * EASE, a = v.at(at);
    x += a.x * w; y += a.y * w; z += v.z(at) * w; n += w;
  }
  return [x / n, y / n, z / n];
}
/** where the lens is with its own meter at s: over the middle of the course, and over the land beside it
 * @param {View} v @param {number} s @returns {[number, number, number]} */
export function flyWay(v, s) {
  const [x, y, z] = around(v, s), up = UP + (ROOF - UP) * Math.min(1, 2 * underRoof(v.sc.track.features, s, 14));
  // (never under it: a cutting, or a bend around the foot of a bank)
  const L = v.gnd ? v.landFn() : null;
  return [x, y, Math.max(z + up, L ? L(x, y) + Math.min(up, 3.5) : -1e9)];
}
/** @param {number} i @returns {[number, number]} the i-th place of the pan (m), and its weight */
const panAt = (i) => { const u = (i + 0.5) / PANS; return [PAN[0] + (PAN[1] - PAN[0]) * u, 1 - Math.cos(u * 2 * Math.PI)]; };
/** the way it faces with s looked over (radians) @param {View} v @param {number} s */
export function panYaw(v, s) {
  const last = v.sc.track.D + 6;
  let was = 0, h0 = 0, sum = 0, n = 0;
  for (let i = 0; i < PANS; i++) {
    const [d, w] = panAt(i), a = v.at(Math.min(last, s + d)), h = Math.atan2(a.ty, a.tx);
    if (!i) h0 = h; else was += Math.atan2(Math.sin(h - h0 - was), Math.cos(h - h0 - was));
    sum += was * w; n += w;
  }
  return h0 + sum / n;
}
/** how fast that turns with s, radians a meter @param {{ curv: ArrayLike<number>, D: number }} tr @param {number} s */
export function panRate(tr, s) {
  let sum = 0, n = 0;
  for (let i = 0; i < PANS; i++) { const [d, w] = panAt(i); for (let k = -2; k <= 2; k++) { const at = Math.round(s + d + (k * (PAN[1] - PAN[0])) / PANS / 5); if (at >= 0 && at < tr.D) sum += w * (tr.curv[at] ?? 0); n += w; } }
  return Math.abs(sum / n);
}
/** what it is there to show: the course under where it looks, and on toward the middle of the picture @param {View} v @param {number} s @returns {number[][]} */
export const flySight = (v, s) => [0, ON / 2, ON].map((d) => { const [x, y, z] = around(v, Math.min(s + d, v.sc.track.D)); return [x, y, z + 0.8]; });
/** @type {WeakMap<View, { s: number, l: number, vl: number, v: number }>} */ const who = new WeakMap();
/** the lens over the course (ChaseView.setCamera) @param {View} v @param {number} s @returns {any} what stands for a runner followed: a place on the course */
export function aimFly(v, s) {
  const cs = s - BACK, D = v.sc.track.D, [x, y, cz] = flyWay(v, cs), [, , lz] = around(v, Math.min(s + ON, D + 6));
  let P = who.get(v); if (!P) who.set(v, (P = { s: 0, l: 0, vl: 0, v: 0 }));
  P.s = clamp(s, 0, D); P.l = P.vl = v.hw(P.s);
  v.lastF = null; v.cs = cs; v.lat = 0; v.lift = 0; v.turned = 0; v.turnV = 0;
  sunInto(v, v.sc.track.features, cs, () => 0);
  v.yaw = v.aim = panYaw(v, s); v.pitch = Math.atan2(cz - lz - 0.8, BACK + ON); v.roll = -0;
  v.cam = { x, y, z: cz };
  return P;
}
