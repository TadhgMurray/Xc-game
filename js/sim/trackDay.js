// @ts-check
// What the weather does on an outdoor track. The track's times were set against real results, and those were run in ordinary weather,
// so the average day there is the zero (zeroOf): a better one is faster than that, a worse one slower.
import { CLIMATE_AT, KINDS } from '../data/climate.js';
import { VENUE_WIND } from '../data/courses.js';
import { clamp } from '../util.js';

/** @typedef {import('./types.js').Course} Course */

/**
 * How much of the heat's cost there is: all of it in cross country and in 5000 m and up on the track, none in an 800, in between by
 * distance. Races of 3000 m and up lose 0.3 to 0.4% a degree (Mantzios and others 2022, 1258 races), and at world championships in heat
 * the endurance races were some 3% slower and the sprints 1% faster (Guy and others 2015). AN ESTIMATE from 800 to 3000 m: no figures by
 * themselves were found for the 800 and the 1500, so that slope is a guess between the two.
 * @param {Course} course @param {number} D
 */
export const heatShare = (course, D) => (course.track ? clamp((D - 800) / 4200, 0, 1) : 1);
/** @param {number} temp deg C @param {number} [share] */
export const heatCost = (temp, share = 1) => (temp > 18 ? 1 + (temp - 18) * 0.004 * share : 1);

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
 * usual light wind. 1 off the track. @param {Course} course @param {number} D @param {number} rainCost @returns {number} */
export function zeroOf(course, D, rainCost) {
  const at = course.track ? CLIMATE_AT[course.id] : null;
  if (!at) return 1;
  const share = heatShare(course, D), vw = VENUE_WIND[course.id] ?? 2;
  let sum = 0, all = 0, was = 0;
  for (const [no, n, tm, ts, wm, ws] of at[0]) {
    all += n;
    sum += n * mean((t) => heatCost(t, share), tm, ts) * (1 + mean((v) => windCost(Math.max(0, v)), wm, ws)) * (1 + rainCost * (RAIN[/** @type {'rain'} */ (KINDS[no])] ?? 0));
  }
  for (let i = 0; i < 9; i++) was += windCost(vw * (0.4 + (0.95 * (i + 0.5)) / 9)) / 9;
  return (heatCost(course.temp, share) * (1 + was)) / (sum / all);
}
