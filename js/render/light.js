// The light of a race, by the time of day it is run at (data/hours.js): where the sun stands and what color it is, the
// sky, how long the shadows are, and at night the lamps. Worked out once for a race and the same all through it; kept as
// scene.light, read by whatever draws. By day everything here leaves the picture as it was.
import { litCourse } from '../data/hours.js';
import { clamp, hashStr, mix } from '../util.js';
import { before } from './sunLight.js';

/** @typedef {import('../data/hours.js').Hour} Hour */
/** @typedef {[number, number, number]} Three */
/** a lamp by the course: at which meter of the race, on which side of the way @typedef {{ s: number, side: number }} Lamp */
/**
 * @typedef {object} Light
 * @property {Hour} hour
 * @property {{ dir: Three, up: number, col: Three }} sun dir: toward it, one long (x, y, up); up: degrees above the horizon; col: 0 to 1
 * @property {{ top: string, low: string, ambient: Three }} sky ambient: what light comes from all of it (0 to 1)
 * @property {{ col: string, dist: number, low: number }} fog dist: m to where the haze is complete; low: how much of it lies on the ground (0 to 1)
 * @property {number} exposure 1: as by day
 * @property {number} glow how far bright things shine beyond their edges, 0: not
 * @property {number} shafts 0: none
 * @property {{ shadow: Three, mid: Three, high: Three } | null} grade what the picture is multiplied by, dark to bright
 * @property {number} long how many times as long as by day a shadow is
 * @property {boolean} lamps whether lamps are lit
 * @property {number} park how far a whole park lit for its own night meet is lighter between them, 0 to 1
 */

/** the sun's height by day, as the land is lit (chaseGL.js) */ const DAY_UP = 34;
/** @type {Record<Hour, { up: number, col: string, ambient: Three, long: number, exposure: number, glow: number, sky: ((top: string, low: string) => [string, string]) | null }>} */
const KINDS = {
  morning: { up: 14, col: '#ffd08a', ambient: [1, 0.92, 0.82], long: 2.6, exposure: 1, glow: 0.15, sky: (t, l) => [before('morning', t), before('morning', mix(l, '#f2e2ce', 0.5))] },
  day: { up: DAY_UP, col: '', ambient: [1, 1, 1], long: 1, exposure: 1, glow: 0, sky: null },
  evening: { up: 11, col: '#ffb765', ambient: [0.98, 0.84, 0.76], long: 2.6, exposure: 1, glow: 0.2, sky: (t, l) => [before('evening', mix(t, '#b9b4c4', 0.12)), before('evening', mix(l, '#facd9b', 0.55))] },
  night: { up: -20, col: '#c6d2ff', ambient: [0.42, 0.47, 0.65], long: 1, exposure: 0.5, glow: 0.6, sky: null },
};
/** the sun's place on a theme's picture (across, down), and its color @type {Record<Hour, (s: [number, number, string]) => [number, number, string]>} */
const SUN = {
  morning: ([x]) => [x, 0.62, KINDS.morning.col],
  day: (s) => s,
  evening: ([x]) => [(x + 0.5) % 1, 0.66, KINDS.evening.col], // (gone over to the other side since)
  night: ([x, , c]) => [x, -9, c],
};
/** the themes made so far: always the same one for the same, as what is made from a theme is kept by it @type {WeakMap<object, Partial<Record<Hour, any>>>} */
const THEMES = new WeakMap();
/** A course's colors in this light: its own by day. (Its ground's never change: the picture is lit as a whole, sunLight.js and lightOver.js.)
 * @template {{ sky: any, sun: any, lights?: boolean }} T @param {T} th @param {Hour} hour @returns {T} */
export function themeIn(th, hour) {
  if (hour === 'day') return th;
  let of = THEMES.get(th);
  if (!of) THEMES.set(th, (of = {}));
  const sky = KINDS[hour].sky;
  return (of[hour] ??= { ...th, ...(sky ? { sky: sky(th.sky[0], th.sky[1]) } : {}), sun: SUN[hour](th.sun), ...(hour === 'night' ? { lights: true } : {}) });
}
const three = (/** @type {string} */ h) => /** @type {Three} */ ([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
/** How a race is lit. @param {any} course @param {{ fc?: { sky?: string, type?: string } } | null | undefined} weather the day's (none: the course's usual) @param {Hour} hour @returns {Light} */
export function lightOf(course, weather, hour) {
  const k = KINDS[hour], th = themeIn(course.theme, hour), az = th.sun[0] * Math.PI * 2, up = (k.up * Math.PI) / 180, foggy = (weather?.fc?.sky ?? course.weather) === 'fog';
  return {
    hour, sun: { dir: [Math.cos(az) * Math.cos(up), Math.sin(az) * Math.cos(up), Math.sin(up)], up: k.up, col: three(th.sun[2]) },
    sky: { top: th.sky[0], low: th.sky[1], ambient: k.ambient },
    fog: { col: th.sky[1], dist: foggy ? 260 : 1500, low: hour === 'morning' || weather?.fc?.type === 'mist' ? mist(course, weather) : 0 },
    exposure: k.exposure, glow: k.glow, shafts: 0, grade: null, long: k.long, lamps: hour === 'night' && !course.indoor, park: litCourse(course) ? 0.75 : 0,
  };
}
/** where the ground seldom mists over at night: high, dry or windy land, a few by name among wetter neighbors */
const SELDOM = new Set(['osu', 'nrc', 'watts', 'oldsettlers', 'cottonwood', 'colfax', 'sunwillows', 'pocatello', 'eagle', 'amend', 'spokane']);
/** the West's courses near its cold sea, where it often does */ const BY_THE_SEA = new Set(['balboa', 'crystal', 'toro', 'stanfordgc', 'ggp', 'ashcreek', 'fortvan']);
/** of the cool, still, clear mornings there, how many have mist @param {any} c */
const mistsUp = (c) => (SELDOM.has(c.id) || (/^(West|Southwest)$/.test(c.region) && !BY_THE_SEA.has(c.id)) ? 0.2 : 0.85);
/** Mist lying at daybreak: fog is forecast, or the night was still and clear and the dew hangs over the grass, or under cloud where the ground is wet. That
 * is likelier in some places than others, and settled by the race's own forecast, so the same race always has it or not. None in rain, on a track
 * or in a dry country. @param {any} course @param {any} weather */
function mist(course, weather) {
  const type = weather?.fc?.type;
  if (type) return type === 'fog' ? 1 : type === 'mist' ? clamp(0.5 + (COOL - weather.fc.temp) / 20, 0.5, 1) : 0; // (how often it comes there is known: data/climate.js)
  const fc = weather?.fc;
  if (course.track || course.theme.dry || fc?.rain0 > 0) return 0;
  if ((fc?.sky ?? course.weather) === 'fog') return 1;
  if (!fc || (fc.sky !== 'clear' && fc.ground <= 0) || fc.temp >= COOL || fc.wind.speed >= STILL) return 0;
  return (hashStr(`mist ${course.id} ${fc.wind.to} ${fc.ground} ${fc.temp}`) % 1000) / 1000 < mistsUp(course) ? clamp(0.5 + (COOL - fc.temp) / 20, 0.5, 1) : 0;
}
/** for a race at this many degrees C the night was cool enough (some eight cooler), and the m/s under which it is still */ const COOL = 21, STILL = 4;

/** a lamp every so many meters, on one side and then the other */ export const GAP = 24;
/** how high they hang, m */ export const LAMP_H = 7.5;
/** How many times as high one has to be, and as far as it lights, that can only stand so far off (m past the way's edge: a wide start's field is no place for a post) @param {number} o */
export const tallOf = (o) => 1 + Math.max(0, o - 9) / 18;
/** @type {WeakMap<object, Lamp[]>} */ const LAMPS = new WeakMap();
/** the middle of each stretch of lights strung up in a barn, by race meter @type {WeakMap<object, number[]>} */ const HUNG = new WeakMap();
/** @param {any} tr a race's track @returns {number[]} */
export function hungOf(tr) {
  let L = HUNG.get(tr);
  if (!L) HUNG.set(tr, (L = tr.features.filter((/** @type {any} */ f) => f.type === 'barn').flatMap((/** @type {any} */ f) => Array.from({ length: 5 }, (_, i) => f.at + (f.len * (i + 0.5)) / 5))));
  return /** @type {number[]} */ (L);
}
/** The lamps along a race's course: at the same places of the way each time around, none on a bridge or under a roof. @param {any} tr its track @returns {Lamp[]} */
export function lampsOf(tr) {
  const had = LAMPS.get(tr);
  if (had) return had;
  /** @type {Lamp[]} */ const L = [], over = tr.features.filter((/** @type {any} */ f) => f.type === 'bridge' || f.type === 'roof' || f.type === 'barn');
  const put = (/** @type {number} */ s, /** @type {number} */ n) => {
    if (!over.some((/** @type {any} */ f) => s > f.at - 2 && s < f.at + (f.len ?? 0) + 2)) L.push({ s, side: n % 2 ? 1 : -1 });
  };
  for (let s = 0, was = -1; s < tr.D; s++) {
    const n = Math.floor(tr.lapAt[s] / GAP);
    if (n !== was && s - (L.at(-1)?.s ?? -GAP) > GAP / 2) put(s, n);
    was = n;
  }
  put(tr.D + 14, 0);
  LAMPS.set(tr, L);
  return L;
}

/** The glow around a lamp, the only one there is: its color, how strong in its middle, how far it reaches in meters, and how much
 * of it is seen k pixels a meter away (one far off has next to none) */
export const GLOW = { col: [255, 208, 138], by: 0.62, reach: 1.7, seen: (/** @type {number} */ k) => Math.min(1, Math.max(0, (k - 3) / 22)) };
