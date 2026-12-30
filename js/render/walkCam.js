// The course on foot, before anybody races on it (ui/creatorLive.js): a lens at a person's height, on the line or off it, turned any way. It takes
// the behind view's camera as an award ceremony does (Scene.staged): nobody is running.

import { clamp } from '../util.js';
import { around } from './flyCam.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** s: how far along the race (m), or null for a place of its own: x, y (m in the picture's world) and which way (a). turn: the head's own turn from there, tip: down (up below 0); up: how high the lens is (m)
 * @typedef {{ s: number | null, x: number, y: number, a: number, turn: number, tip: number, up: number }} Eye */

/** a turned head sees what is behind: the course is listed from this far back of the lens (m) */ const BEHIND = 220;

/** where the line is there, its height, and which way it goes @param {View} v @param {number} s @returns {[number, number, number, number]} */
export function onWay(v, s) {
  const D = v.sc.track.D, a = clamp(s, 0, D), [x, y, z] = around(v, a), b = Math.min(a, D - 12), [ax, ay] = around(v, b), [bx, by] = around(v, b + 12);
  return [x, y, z, Math.atan2(by - ay, bx - ax)];
}
/** the race meter nearest to a place @param {View} v @param {number} x @param {number} y */
export function nearestS(v, x, y) {
  const D = v.sc.track.D; let slack = 9, best = Infinity, at = 0;
  const look = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ by) => { for (let s = a; s <= b; s += by) { const p = v.at(Math.round(s)), d = Math.hypot(p.x - x, p.y - y); if (d < best - slack) { best = d; at = s; } } };
  look(0, D, 8); const c = at; slack = 0; // (of two laps the first)
  look(Math.max(0, c - 20), Math.min(D, c + 20), 1);
  return at;
}

export class WalkCam {
  /** (Scene.staged's: how far off its stage is) */ depth = 0;
  /** @type {Eye} */ eye = { s: 0, x: 0, y: 0, a: 0, turn: 0, tip: 0.06, up: 2.6 };
  /** @type {{ x: number, y: number, s: number } | null} */ was = null;
  /** @param {View} v @returns {any} a place on the course, in place of a runner followed */
  aim(v) {
    const E = this.eye, D = v.sc.track.D, land = v.landFn(); let { x, y, a } = E, z = -1e9, s = E.s ?? 0;
    if (E.s != null) [x, y, z, a] = onWay(v, E.s);
    else { if (this.was?.x !== x || this.was.y !== y) this.was = { x, y, s: nearestS(v, x, y) }; s = this.was.s; }
    // (as high as the land just around it, so it is never in a bank)
    for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) z = Math.max(z, land(x + dx, y + dy));
    const yaw = a + E.turn, way = onWay(v, s)[3], back = Math.cos(yaw - way) < 0.5;
    v.lastF = null; v.cs = clamp(s - (back ? BEHIND : 4), -20, D); v.lat = 0; v.lift = 0; v.turned = 0; v.turnV = 0;
    v.yaw = v.aim = yaw; v.pitch = E.tip; v.roll = -0; v.cam = { x, y, z: z + E.up };
    s = clamp(s, 0, D);
    return { s, l: v.hw(s), vl: v.hw(s), v: 0 };
  }
  draw() { /* nothing more stands there */ }
  tag() { /* nobody to name */ }
}
/** the line of sight through a place in the picture (css pixels): from where, and which way @param {View} v @param {number} px @param {number} py @returns {[number[], number[]]} */
export function sight(v, px, py) {
  const r = (px - v.cx) / v.F, u = (v.cyS - py) / v.F, h = v.cp_ + u * v.sp_, dz = u * v.cp_ - v.sp_, x = h * v.cy_ + r * v.sy_, y = h * v.sy_ - r * v.cy_, L = Math.hypot(x, y, dz);
  return [[v.cam.x, v.cam.y, v.cam.z], [x / L, y / L, dz / L]];
}
