// The course looked over before a race (ui/coursePreview.js): the behind view's own picture from a lens up over the course, with nobody
// followed (Scene.fly: how far along it is, race meters). Where it is depends on nothing but that, so a skip ahead needs no catching up.

import { clamp } from '../util.js';
import { sunInto, underRoof } from './barn.js';

/** @typedef {import('./chase.js').ChaseView} View */

/** how high up, and under a roof (m) */ const UP = 6.5, ROOF = 2.4;
/** how far behind the place looked over (m), and how far past it the lens looks */ const BACK = 16, ON = 34;
/** the way is taken as the middle of so many meters of it to each side: a hairpin is a wide swing, not a jerk */ const EASE = 14, STEPS = 7;

/** the middle of the course around s, and its height @param {View} v @param {number} s @returns {[number, number, number]} */
function around(v, s) {
  let x = 0, y = 0, z = 0, n = 0;
  for (let i = -STEPS; i <= STEPS; i++) {
    const u = i / STEPS, w = 1 + Math.cos(u * Math.PI), at = s + u * EASE, a = v.at(at);
    x += a.x * w; y += a.y * w; z += v.z(at) * w; n += w;
  }
  return [x / n, y / n, z / n];
}
/** @type {WeakMap<View, { s: number, l: number, vl: number, v: number }>} */ const who = new WeakMap();
/** the lens over the course (ChaseView.setCamera) @param {View} v @param {number} s @returns {any} what stands for a runner followed: a place on the course */
export function aimFly(v, s) {
  const cs = s - BACK, D = v.sc.track.D, [x, y, z] = around(v, cs), [lx, ly, lz] = around(v, Math.min(s + ON, D + 6));
  let P = who.get(v); if (!P) who.set(v, (P = { s: 0, l: 0, vl: 0, v: 0 }));
  P.s = clamp(s, 0, D); P.l = P.vl = v.hw(P.s);
  v.lastF = null; v.cs = cs; v.lat = 0; v.lift = 0; v.turned = 0; v.turnV = 0;
  sunInto(v, v.sc.track.features, cs, () => 0);
  const up = UP + (ROOF - UP) * Math.min(1, 2 * underRoof(v.sc.track.features, cs, 14));
  // (never under the land beside it: a cutting, or a bend around the foot of a bank)
  const L = v.gnd ? v.landFn() : null, cz = Math.max(z + up, L ? L(x, y) + Math.min(up, 3.5) : -1e9);
  v.yaw = v.aim = Math.atan2(ly - y, lx - x); v.pitch = Math.atan2(cz - lz - 0.8, Math.hypot(lx - x, ly - y)); v.roll = -0;
  v.cam = { x, y, z: cz };
  return P;
}
