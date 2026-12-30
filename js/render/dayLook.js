// A course as it looks on the day: its sky, its light and its clouds by the weather the race is run in (sim/forecast.js), not by
// the course's usual. For drawing only; the race itself goes by the course as it is. A race with no kind of day (one of before)
// looks as it always did. And by its season (seasons.js seasonDay: the kind and the season, 'rain@late').
import { mix } from '../util.js';
import { regionOf } from '../data/regions.js';
import { mildGrass, seasonTheme } from './seasons.js';

/** @typedef {import('../data/climate.js').WxKind} WxKind */
/** the sky each kind has, as a course says its own @type {Record<WxKind, string>} */
const SKY = { clear: 'clear', partly: 'clear', wind: 'clear', heat: 'clear', mist: 'clear', overcast: 'overcast', snow: 'overcast', sleet: 'overcast', drizzle: 'drizzle', rain: 'rain', heavy: 'rain', fog: 'fog' };
const BLUE = ['#6f9fd3', '#ece2cb', '#fff2d2'], GRAY = { overcast: ['#8494a3', '#d5d4ca', '#ecebe2'], drizzle: ['#7d8893', '#c6c8c1', '#e4e3dc'], rain: ['#6f7881', '#b0b5b2', '#dadcd7'], fog: ['#a9b0b0', '#d8d8d2', '#f0eee6'] };
/** @type {WeakMap<object, Record<string, any>>} always the same one for the same, as pictures are kept by it */
const made = new WeakMap();

/** @template T @param {T} course @param {WxKind | null | undefined} type (seasonDay's) @returns {T} */
export function dayCourse(course, type) {
  const [kind, season] = String(type ?? '').split('@');
  if (season) {
    const c = /** @type {any} */ (dayCourse(course, /** @type {any} */ (kind || null))), of = made.get(c) ?? {}; made.set(c, of);
    return (of[`@${season}`] ??= { ...c, theme: seasonTheme(c.theme, /** @type {any} */ (season), mildGrass(course, /** @type {any} */ (season)), !!regionOf(course).thin) });
  }
  const c = /** @type {any} */ (course), sky = type && SKY[type];
  if (!sky || c.track || c.indoor) return course;
  const extra = type === 'partly' ? { clouds: 2 } : type === 'heat' && !c.theme.heat ? { heat: true } : null;
  if (sky === c.weather && !extra) return course;
  let of = made.get(c);
  if (!of) made.set(c, (of = {}));
  const key = extra ? /** @type {string} */ (type) : sky;
  return (of[key] ??= { ...c, weather: sky, theme: { ...c.theme, ...(sky === c.weather ? {} : skyOf(c, sky)), ...extra } });
}
/** another sky than the course's own: its colors, with a little of its own left in them @param {any} c @param {string} sky */
function skyOf(c, sky) {
  const [top, low, sun] = sky === 'clear' ? BLUE : GRAY[/** @type {keyof typeof GRAY} */ (sky)], th = c.theme, k = 0.85;
  return { sky: [mix(th.sky[0], top, k), mix(th.sky[1], low, k)], sun: [th.sun[0], th.sun[1], mix(th.sun[2], sun, k)] };
}
