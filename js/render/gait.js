// How a leg moves through a stride: its thigh, knee and ankle, 20 times from one landing to the next, as measured on runners from
// the side. Easy (2.5 m/s) and race pace (4.5 m/s) are the means of 39 runners (Fukuchi, Fukuchi and Duarte 2017, PeerJ 5:e3298, their
// open data), the thigh told from straight down by 15 degrees less than from the pelvis; a sprint (9.9 m/s) is drawn through what 79
// sprinters' legs did at landing, at the push off, at the highest thigh and at the tightest knee (Miyashiro, Nagahara, Yamamoto and
// Nishijima 2019, Front. Sports Act. Living 1:37). A knee is bent a few degrees more than theirs where it is straightest: on a
// leg five pixels wide less than that looks like none.
import { clamp } from '../util.js';

/** @typedef {{ thigh: number, knee: number, ankle: number }} Bend radians: the thigh from straight down (forward positive), the knee's bend, the foot's from square to the shin (toes up positive) */
/** each in degrees, the first at the landing @type {{ thigh: number[], knee: number[], ankle: number[], down: number }[]} down: how much of the stride the foot is on the ground */
const GAITS = [
  { down: 0.37, thigh: [15, 15, 16, 14, 9, 0, -8, -15, -18, -18, -15, -11, -5, 5, 15, 23, 28, 28, 24, 19],
    knee: [19, 27, 37, 43, 41, 36, 30, 25, 24, 29, 40, 59, 76, 88, 93, 87, 73, 52, 33, 21],
    ankle: [3, 2, 10, 18, 22, 21, 11, -3, -14, -19, -18, -15, -12, -7, -2, 1, 2, 3, 4, 4] },
  { down: 0.31, thigh: [24, 22, 23, 18, 7, -6, -18, -25, -25, -22, -19, -13, -2, 13, 29, 39, 44, 45, 40, 32],
    knee: [21, 28, 39, 44, 40, 33, 25, 20, 28, 41, 62, 84, 103, 114, 114, 104, 86, 63, 39, 25],
    ankle: [2, -1, 7, 18, 23, 15, -4, -22, -24, -22, -23, -20, -15, -10, -6, -3, -2, 1, 3, 4] },
  { down: 0.25, thigh: [31, 22, 8, -7, -20, -28, -29, -23, -14, -5, 5, 20, 38, 55, 67, 71, 69, 62, 51, 40],
    knee: [29, 36, 41, 38, 31, 26, 38, 62, 92, 122, 140, 146, 138, 118, 92, 66, 46, 34, 27, 26],
    ankle: [-8, 4, 18, 20, 4, -16, -24, -22, -18, -14, -10, -6, -2, 0, 2, 2, 0, -2, -4, -6] }];
const RAD = Math.PI / 180;
/** @param {number[]} T @param {number} i @param {number} f a curve through its points, a share f past point i, the last going on to the first */
function at(T, i, f) {
  const n = T.length, a = T[(i + n - 1) % n], b = T[i], c = T[(i + 1) % n], d = T[(i + 2) % n];
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
}

/** where in the turn of a runner's phase the near leg lands (the other, half a turn on), as the footstep is heard (audio.js) */ export const LANDS = 3.17;
/** how far through its stride, 0 at the landing to 1, a leg is @param {number} p its phase @returns {number} */
export const through = (p) => { const u = (p - LANDS) / (Math.PI * 2); return u - Math.floor(u); };
/** which of the gaits an effort is seen as: 0 easy, 1 as at 4.5 m/s, 2 a sprint. A race is run a little faster than that 1.
 * @param {number} i how hard they run (1: all they can hold) */
export const gaitOf = (i) => (i < 1 ? clamp((i - 0.7) * 4, 0, RACE) : RACE + clamp((i - 1) / 0.45, 0, 1) * (2 - RACE));
/** a race's gait */ export const RACE = 1.2;
/** the gait to mix from, with the next @param {number} g */
const from = (g) => Math.min(Math.floor(g), GAITS.length - 2);
/** the share of a stride a foot is down @param {number} g gaitOf */
export function downFor(g) { const i = from(g); return GAITS[i].down + (GAITS[i + 1].down - GAITS[i].down) * (g - i); }
/** a leg so far through its stride @param {number} u through @param {number} g gaitOf @returns {Bend} */
export function bendAt(u, g) {
  const x = u * 20, i = Math.floor(x) % 20, f = x - Math.floor(x), j = from(g), A = GAITS[j], B = GAITS[j + 1];
  const of = (/** @type {'thigh' | 'knee' | 'ankle'} */ q) => { const a = at(A[q], i, f); return (a + (at(B[q], i, f) - a) * (g - j)) * RAD; };
  return { thigh: of('thigh'), knee: of('knee'), ankle: of('ankle') };
}
