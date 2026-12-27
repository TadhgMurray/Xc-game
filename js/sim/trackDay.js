// @ts-check
// What the weather does on an outdoor track. The track's times were set against real results, and those were run in ordinary weather,
// so the average day there is the zero (zeroOf): a better one is faster than that, a worse one slower.
import { CLIMATE_AT, KINDS } from '../data/climate.js';
import { VENUE_WIND } from '../data/courses.js';
import { clamp } from '../util.js';

/** @typedef {import('./types.js').Course} Course */

/** what all of the heat's cost is, a share of the time for each degree */ const PER_C = 0.004, /** and from where (deg C) */ COOL = 18;
/**
 * What a warm day does to a race of each length on the track, as a share of that: below 0 it helps. Between them, by distance.
 * - Short races gain: warm muscle is stronger (2 to 5% a degree of its own: Racinais and Oksa 2010) and warm air thinner (only 0.02 s of a
 *   100 m for 20 degrees: Mureika 2005). At the world championships of 1999 to 2011 the sprints were about 1% faster above 25 degrees than
 *   below it and the endurance races about 3% slower (Guy and others 2015). A tenth of a percent a degree here.
 * - 420,000 results of 2005 to 2023 have sprints quickest at about 30 degrees and the 800 up at about 23 (Aragon and Rezazadeh 2025), and the
 *   best 100 to 1500 m marks come at 23 (Haida and others 2013): so a little for the 800 and nothing for the 1500.
 * - 5000 m loses 0.3% for each degree of WBGT over its best (Mantzios and others 2022).
 * AN ESTIMATE from 800 to 3000 m: no figures by themselves were found for those, only what they lie between. Nor any for men and women
 * apart: the same for both.
 * @type {[number, number][]} meters, share
 */
const HEAT = [[400, -0.25], [800, -0.1], [1500, 0], [3000, 0.5], [5000, 1]];
/** @param {number} D what one runner runs (a relay's leg), m */
function shareAt(D) {
  if (D <= HEAT[0][0]) return HEAT[0][1];
  for (let i = 1; i < HEAT.length; i++) {
    const [a, x] = HEAT[i - 1], [b, y] = HEAT[i];
    if (D <= b) return x + ((y - x) * (D - a)) / (b - a);
  }
  return 1;
}
/** How much of the heat's cost a race has: by its length on the track (HEAT), all of it in cross country. @param {Course} course @param {number} D */
export const heatShare = (course, D) => (course.track ? shareAt(D) : 1);
/**
 * The same for a race: where it is run after dark and real times say so, the warmth costs a long race less (the course's `mild`), there being no
 * sun in it. Only for who it was checked for, and in a race that asks for it (RaceConfig.far).
 * @param {{ course: Course, divKey: string, cfg: { far?: boolean } }} race @param {number} D what one runner runs, m
 */
export function heatIn({ course, divKey, cfg }, D) {
  const share = heatShare(course, D), M = cfg.far ? course.mild : null;
  return M && M.div === divKey && share > 0 ? share * M.k : share;
}
/**
 * What the temperature multiplies the cost by. The long races lose above 18 degrees; the short ones gain with every degree up to 32, and on a
 * cold day are slower for it.
 * @param {number} temp deg C @param {number} [share]
 */
export function heatCost(temp, share = 1) {
  if (share < 0) return 1 + (clamp(temp, 5, 32) - COOL) * PER_C * share;
  return temp > COOL ? 1 + (temp - COOL) * PER_C * share : 1;
}
/**
 * The one to call for any track event, sprints, hurdles and relay legs too: what its time is multiplied by at this temperature, against a day
 * of 18 degrees. A 100 at 30 degrees: 0.988. @param {number} D what one runner runs, m @param {number} temp deg C
 */
export const heatTime = (D, temp) => heatCost(temp, shareAt(D));

/** of the air's cost, what a runner in a field pays (the rest run in someone's shelter part of the way) */ const OPEN = 0.5;
/** what a wind costs around a track, as Track.setWind has it (AIR and EXPOSURE there), all of it met from every side @param {number} v m/s */
function windCost(v) {
  let c = 0;
  for (let i = 0; i < 24; i++) { const h = clamp(-Math.cos((i * Math.PI) / 12) * v * 0.51, -3, 5); c += ((5 + h) / 5) ** 2 - 1; }
  return 0.035 * OPEN * (c / 24);
}
/** a normal draw's mean cost, by nine of its values @param {(x: number) => number} f @param {number} m @param {number} s */
function mean(f, m, s) {
  let a = 0, w = 0;
  for (let i = -4; i <= 4; i++) { const k = Math.exp(-(i * i) / 8); w += k; a += k * f(m + (i / 2) * s); }
  return a / w;
}
/** rain at the start, each kind's middle */ const RAIN = { drizzle: 0.15, rain: 0.38, heavy: 0.7, sleet: 0.32, snow: 0.36 };

/** What a track race is multiplied by so that its place's average day costs what a race there always has: at its usual temperature, in its
 * usual light wind. 1 off the track.
 * @param {Course} course @param {number} D @param {number} rainCost @param {number} [share] how much of the heat's cost there is @returns {number} */
export function zeroOf(course, D, rainCost, share = heatShare(course, D)) {
  const at = course.track ? CLIMATE_AT[course.id] : null;
  if (!at) return 1;
  const vw = VENUE_WIND[course.id] ?? 2;
  let sum = 0, all = 0, was = 0;
  for (const [no, n, tm, ts, wm, ws] of at[0]) {
    all += n;
    sum += n * mean((t) => heatCost(t, share), tm, ts) * (1 + mean((v) => windCost(Math.max(0, v)), wm, ws)) * (1 + rainCost * (RAIN[/** @type {'rain'} */ (KINDS[no])] ?? 0));
  }
  for (let i = 0; i < 9; i++) was += windCost(vw * (0.4 + (0.95 * (i + 0.5)) / 9)) / 9;
  return (heatCost(course.temp, share) * (1 + was)) / (sum / all);
}
