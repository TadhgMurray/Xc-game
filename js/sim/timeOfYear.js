// The time of year a race is run at where there is no date to go by: a quick race's or a room's, picked or random, and the race of the day's, which is
// the day's own. It sets how cold it is (forecast.js) and how the course looks (render/seasons.js).
import { CLIMATE_AT } from '../data/climate.js';
import { regionOf } from '../data/regions.js';
import { RNG } from '../util.js';
import { SEASON, seasonTemp } from './weather.js';

/** @typedef {'spring' | 'summer' | 'fall' | 'winter'} Quarter */
/** @type {Record<Quarter, string>} */
export const QUARTERS = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
/** what there is to pick, as buttons have it @type {[string, string][]} */
export const TIMES = [['random', 'Random'], ...Object.entries(QUARTERS)];
/** @param {unknown} x @returns {Quarter | 'random' | null} */
export const cleanTime = (x) => (x === 'random' || (typeof x === 'string' && Object.hasOwn(QUARTERS, x)) ? /** @type {Quarter | 'random'} */ (x) : null);
/** whether the time of year can be picked at a course: not on a track or under a roof, nor on a player's own (its look is what they gave it) @param {any} course */
export const hasTimes = (course) => !!course && !course.track && !course.indoor && !!SEASON[course.id];

/** from which month to which (1: New Year), north of the equator; where the summers are dry, by when its rain comes @type {Record<'usual' | 'dry', Record<Quarter, [number, number]>>} */
const SPAN = { usual: { spring: [4.4, 5.6], summer: [6, 9], fall: [9.8, 11.7], winter: [12.1, 15] }, dry: { spring: [2.6, 5.2], summer: [6, 9.5], fall: [10.2, 12.2], winter: [12.9, 14.6] } };
/** the kinds of weather there are only when it is cold or warm enough (deg C, what is usual that day) @type {Partial<Record<string, [number, number]>>} */
const ONLY = { snow: [-60, 6], sleet: [-60, 8], heat: [17, 60] };
/** what is usual at a course that month, late in the morning (its own `temp` is one race's day: Belgrade's was 24 in March) @param {any} course @param {number} month */
function usual(course, month) {
  const rows = CLIMATE_AT[course.id]?.[0] ?? [], all = rows.reduce((a, r) => a + r[1], 0);
  return (all ? rows.reduce((a, r) => a + r[1] * r[2], 0) / all : course.temp) + seasonTemp(course, month) - seasonTemp(course, /** @type {[number, number]} */ (SEASON[course.id])[1]);
}
/** (where it comes at all it comes in the coldest weeks, or the warmest) @param {any} course @param {number} month @param {unknown} wx a kind of weather */
function suits(course, month, wx) {
  const at = ONLY[String(wx)];
  if (!at) return true;
  const t = usual(course, month), year = [1.6, 7.6].map((m) => usual(course, m));
  return t >= Math.min(at[0], Math.max(...year) - 3) && t <= Math.max(at[1], Math.min(...year) + 3);
}

/** whether a kind of weather can be had at a course at the time of year picked @param {any} course @param {unknown} time @param {unknown} wx */
export function wxThen(course, time, wx) {
  if (!hasTimes(course) || !(String(time) in QUARTERS)) return true;
  const [a, b] = spanOf(course, /** @type {Quarter} */ (time));
  for (let i = 0; i <= 8; i++) if (suits(course, turn(a + ((b - a) * i) / 8), wx)) return true;
  return false;
}
/** @param {number} m any number of months @returns {number} 1 to 13 */
const turn = (m) => (((m - 1) % 12) + 12) % 12 + 1;
/** @param {any} course @param {Quarter} q */
function spanOf(course, q) {
  const r = regionOf(course), [a, b] = SPAN[r.sun ? 'dry' : 'usual'][q], by = (r.south ? 6 : 0) + (q === 'fall' && !r.sun ? r.late : 0);
  return [a + by, b + by];
}
/**
 * The month a race is run in, from its seed in a stream of its own. Random is the course's own big meet two times in five. Weather picked for it comes
 * at a time it can, if it ever does there.
 * @param {any} course @param {number} seed @param {unknown} time @param {unknown} [wx] @returns {number | null} null: nothing picked, or nothing to pick
 */
export function monthFor(course, seed, time, wx) {
  const t = cleanTime(time);
  if (!t || !hasTimes(course)) return null;
  const rng = new RNG((seed ^ 0x51ed270b) >>> 0), all = /** @type {Quarter[]} */ (Object.keys(QUARTERS)), own = /** @type {[number, number]} */ (SEASON[course.id])[1];
  let first = null;
  for (let i = 0; i < 24; i++) {
    const meet = t === 'random' && rng.chance(0.4), [a, b] = spanOf(course, t === 'random' ? rng.pick(all) : t), at = rng.range(a, b), m = meet ? own : +turn(at).toFixed(2);
    if (suits(course, m, wx)) return m;
    first ??= m;
  }
  return first;
}
/** the month of a day (days since 1970) @param {number} day */
export const monthOfDay = (day) => { const d = new Date(day * 864e5); return +(1 + d.getUTCMonth() + (d.getUTCDate() - 1) / 31).toFixed(2); };
