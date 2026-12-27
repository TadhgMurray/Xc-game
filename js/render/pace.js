// Which stride a runner is drawn in, by how fast they are really going (gait.js has the strides). A few for each, at their own speeds, so
// that a fast field strides bigger than a slow one with no more pictures of anyone; and a margin between them, so that a hill or a short
// change of speed doesn't turn a runner back and forth from one to the next.
import { clamp } from '../util.js';
import { RACE } from './gait.js';

/** @typedef {{ step: number, rel: number, t: number }} Pace a runner's, kept: which stride, how fast of late (1: all they can hold), and when that was */
/** @returns {Pace} */ export const newPace = () => ({ step: 1, rel: 1, t: -1 });

/** the gait at a speed: 4.17 m/s a 20:00 5K, 4.9 a 17:00, 5.95 a 14:00 @param {number} v m/s */
export const gaitAt = (v) => (v < 4.17 ? clamp((v - 2.5) * 0.7066, 0, 1.18) : Math.min(2, 1.18 + (v - 4.17) * 0.17));
/** the strides: slowed, racing, a move, a kick; as shares of what they can hold */
const AT = [0.82, 1, 1.17, 1.42], TO = [0.91, 1.09, 1.28], MARGIN = 0.03;
/** (jogging down after the finish, and spent: less than their speed's own) */ const JOG = 0.55, SPENT = 0.35;
/** how long a change of speed takes to tell (s), and the start, that nobody is slow in though they stand */ const LATE = 1.5, START = 10;

/**
 * The gait to draw a runner in now. How fast they go counts half as the ground has it and half as it would be on the flat.
 * @param {Pace} p @param {import('./sceneryShared.js').DrawnRunner} r @param {number} t race time (s) @returns {number}
 */
export function gaitNow(p, r, t) {
  const cs = r.ph?.cs, dt = t - p.t;
  if (!cs) return RACE;
  if (dt) {
    let rel = ((r.v ?? cs) + (r.vEq ?? cs)) / (2 * cs);
    if (t < START) rel = Math.max(1, rel);
    p.rel = dt > 0 && dt < 5 && p.t >= 0 ? p.rel + ((rel - p.rel) * dt) / (dt + LATE) : rel; // (put on to another moment: as they are there)
    p.t = t;
    while (p.step < 3 && p.rel > TO[p.step] + MARGIN) p.step++;
    while (p.step > 0 && p.rel < TO[p.step - 1] - MARGIN) p.step--;
  }
  if (r.done && p.step < 2) return round(gaitAt(cs * JOG));
  return round(r.bonk && !r.done ? gaitAt(cs * AT[0]) - SPENT : gaitAt(cs * AT[p.step]));
}
/** The one a runner has from behind all race: their racing one, or the spent one. (Changing with their speed there as from the side made up to
 * a third more pictures at 32x.) @param {import('./sceneryShared.js').DrawnRunner} r @param {boolean} [spent] @returns {number} */
export function gaitFor(r, spent) { const cs = r.ph?.cs; if (!cs) return spent ? 0.2 : RACE; return round(spent ? gaitAt(cs * AT[0]) - SPENT : gaitAt(cs)); }
/** @param {number} g in hundredths, for a sprite's name */
const round = (g) => Math.max(0, Math.round(g * 100) / 100);
