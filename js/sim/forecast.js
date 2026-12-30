// The day's weather by what really comes at a place in its racing season: js/data/climate.js, 20 years of hourly reports. A race
// made now gets its forecast from here, rolled as the race is made and sent and kept with it (cfg.forecast). One without a
// forecast of its own (an old run, a day of before) has the weather it always had: weather.js makeForecast.

import { CLIMATE_AT, KINDS } from '../data/climate.js';
import { RNG, clamp } from '../util.js';
import { monthFor } from './timeOfYear.js';
import { SEASON, TYPICAL, seasonTemp } from './weather.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Forecast} Forecast */
/** @typedef {import('../data/climate.js').WxKind} WxKind */

/** the kinds of weather there are to pick, in this order, and what they're called @type {Record<WxKind, string>} */
export const WEATHERS = { clear: 'Clear', partly: 'Partly cloudy', overcast: 'Overcast', mist: 'Mist', fog: 'Fog', drizzle: 'Drizzle', rain: 'Rain', heavy: 'Heavy rain',
  wind: 'Windy', heat: 'Hot', sleet: 'Sleet', snow: 'Snow' };
/** and as a run is said to have been in it @type {Record<WxKind, string>} */
export const IN_WX = { clear: 'in clear weather', partly: 'in partly cloudy weather', overcast: 'under overcast skies', mist: 'in mist', fog: 'in fog', drizzle: 'in drizzle', rain: 'in rain',
  heavy: 'in heavy rain', wind: 'in wind', heat: 'in heat', sleet: 'in sleet', snow: 'in snow' };
/** a kind picked, or null: random @param {unknown} x @returns {WxKind | null} */
export const cleanWx = (x) => (typeof x === 'string' && Object.hasOwn(WEATHERS, x) ? /** @type {WxKind} */ (x) : null);

/** Races of the day from this day on, and team careers begun from then on, go by it: those of before stay as they were. January 1, 2027. */
export const FROM_DAY = 20819;
/** whether a team career goes by the rule of before (its runners' games must all make the same race) @param {number} created ms */
export const wasBefore = (created) => created < FROM_DAY * 864e5;

/** how likely each kind is at a place on race day, those that never come left out (none known: null) @param {{ id?: string }} course @returns {Partial<Record<WxKind, number>> | null} */
export function oddsAt(course) {
  const at = CLIMATE_AT[course.id ?? ''];
  if (!at) return null;
  const all = at[0].reduce((a, r) => a + r[1], 0);
  return Object.fromEntries(at[0].map((r) => [KINDS[r[0]], r[1] / all]));
}
/** the picked weather if it can come there, else null: random @param {{ id?: string }} course @param {unknown} x @returns {WxKind | null} */
export function wxAt(course, x) { const k = cleanWx(x); return k && oddsAt(course)?.[k] ? k : null; }

const HOT = 27, WINDY = 8, GALE = 13.5; // deg C, m/s: as the table has them; more wind than a race is held in
/** rain at the start: usual, spread, least, most @type {Partial<Record<WxKind, [number, number, number, number]>>} */
const WET = { drizzle: [0.15, 0.05, 0.08, 0.24], rain: [0.38, 0.07, 0.26, 0.54], heavy: [0.7, 0.09, 0.56, 1], sleet: [0.32, 0.1, 0.12, 0.7], snow: [0.36, 0.14, 0.12, 0.8] };
const round = (/** @type {number} */ x, d = 2) => +x.toFixed(d);

/** What a day at another time of year makes of a kind: no snow in a warm week, no heat in a cold one. @param {WxKind} k @param {number} t deg C @param {number} shift @returns {WxKind} */
function kindAt(k, t, shift) {
  if ((k === 'snow' && t > 2.5) || (k === 'sleet' && t > 4)) return t > 4 ? 'rain' : 'sleet';
  if ((k === 'rain' || k === 'drizzle' || k === 'heavy') && t < -1) return 'snow';
  if (k === 'heat' && t < HOT) return 'clear';
  return shift > 0 && t >= HOT && !WET[k] && k !== 'fog' ? 'heat' : k;
}

/**
 * A day at a course. Everything of it comes from `rng`, so the same one gives everyone the same day.
 * @param {Course} course @param {RNG} rng
 * @param {{ month?: number | null, pick?: WxKind | null, early?: boolean }} [o] early: run first thing in the morning, when there is mist and fog the most (nothing else of the day changes by it, nor how the race is run); month: the meet's (1 is January), where that isn't the course's own; pick: the kind chosen, which stays all race
 * @returns {Forecast | null} null: nothing is known of the place
 */
export function rollForecast(course, rng, { month = null, pick = null, early: dawn = false } = {}) {
  const at = CLIMATE_AT[course.id];
  if (!at) return null;
  const [rows, turns, winds, low] = at, season = SEASON[course.id], moved = season && month != null ? seasonTemp(course, month) - seasonTemp(course, season[1]) : 0;
  const shift = moved * (moved > 0 ? 1.28 : 1.1); // (late mornings differ more over the season than its rule has it: NASA's hours at ten courses, 2010 to 2022)
  const draw = (/** @type {number[]} */ w) => { let x = rng.next() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (x -= w[i]) >= 0) i++; return i; };
  const drawn = draw(rows.map((r) => r[1])), i = pick ? rows.findIndex((r) => KINDS[r[0]] === pick) : drawn, [no, , tm, ts, wm, ws] = rows[i < 0 ? drawn : i];
  let type = KINDS[no], temp = tm + shift + clamp(rng.normal(0, 1), -2.2, 2.2) * ts * clamp(1 - shift * 0.03, 0.6, 1.3); // (days differ less in a warm season than in a cold one)
  if (!shift) temp = type === 'heat' ? Math.max(HOT, temp) : WET[type] || type === 'fog' ? temp : Math.min(HOT - 1, temp);
  if (!pick) type = kindAt(type, temp, shift);
  if (type === 'snow') temp = Math.min(temp, 1.4); else if (type === 'sleet') temp = clamp(temp, -2, 4); else if (WET[type]) temp = Math.max(temp, 1); // (rain is no colder: a picked one was at -1 once in some hundreds)
  temp = Math.round(temp);
  const wet = WET[type], rain0 = wet ? round(clamp(rng.normal(wet[0], wet[1]), wet[2], wet[3])) : 0, base = TYPICAL[course.weather] ?? 0;
  // the wind at 10 m over open ground, where the station is; from the way it mostly blows there
  let speed = clamp(wm + clamp(rng.normal(0, 1), -2, 2) * ws, 0.2, GALE);
  if (type === 'wind') speed = Math.max(WINDY, speed); else if (!wet && type !== 'heat') speed = Math.min(WINDY - 0.1, speed);
  const from = ((draw(winds) + rng.range(-0.5, 0.5)) * Math.PI) / 4, to = Math.atan2(Math.cos(from), -Math.sin(from)); // (on the map, whose y runs south)
  // what may change in the half hour or so of a race: half of what an hour does
  const gray = type === 'overcast' || type === 'fog', icy = clamp((3.5 - temp) / 4, 0, 0.9);
  const often = rows.reduce((a, r) => a + (WET[KINDS[r[0]]] ? r[1] : 0), 0) / 1e4;
  const early = rng.chance(0.4), peak = round(clamp(rng.normal(0.32 + often * 0.4, 0.13), 0.12, 0.9)), drop = Math.round(rng.range(1, 4));
  const tempDrop = wet && type !== 'snow' && type !== 'sleet' ? Math.min(drop, temp) : drop; // (nor does it freeze as it goes on)
  // (a course whose season is a wet one is soft on a dry day too: its times are of such ground)
  const ground = round(clamp(rng.normal(0, 0.12) + (wet ? (rain0 - base) * 0.3 : 0) + base * 0.5, -0.3, 0.45));
  // of the dry, gray or clear days that aren't windy, as many more are misty early on as the records have
  const dry = type === 'clear' || type === 'partly' || type === 'overcast', u = rng.next() * rows.reduce((a, r) => a + (KINDS[r[0]] === 'clear' || KINDS[r[0]] === 'partly' || KINDS[r[0]] === 'overcast' ? r[1] : 0), 0);
  const more = (/** @type {WxKind} */ k, /** @type {number} */ n) => Math.max(0, n - (rows.find((r) => KINDS[r[0]] === k)?.[1] ?? 0));
  if (dawn && dry && !pick) { const m = more('mist', low[0]); if (u < m) type = 'mist'; else if (u < m + more('fog', low[1])) type = 'fog'; }
  // how the sun shines: soft through haze as often as the air there is hazy, more so in heat; one clear day in six the air is clearer than ever
  const hazy = low[2] / 1e4, air = rng.next(), fair = type === 'clear' || type === 'partly' || type === 'heat' || type === 'wind';
  /** @type {Forecast['sun']} */
  const sun = type === 'mist' || type === 'fog' ? 'misty' : !fair ? 'none' : air < (type === 'heat' ? 0.5 + hazy / 2 : hazy) ? 'hazy' : type === 'clear' && air > 1 - (1 - hazy) / 6 ? 'bright' : 'clear';
  return {
    v: 1, course: course.id, type, sun, temp, sky: type === 'fog' ? 'fog' : wet || type === 'overcast' ? 'overcast' : 'clear', rain0,
    kind0: wet ? (type === 'snow' || type === 'sleet' ? type : 'rain') : null, ground, pFrozen: round(type === 'snow' || type === 'sleet' ? 1 : icy), base,
    ...(pick ? {} : wet ? { pHeavier: type === 'heavy' ? 0.05 : 0.12, pEase: round(turns[2] / 2) } : { pRain: round(turns[gray ? 1 : 0] / 2) }),
    window: early ? [0.1, 0.55] : [0.35, 0.9], peak, tempDrop, wind: { speed: round(speed), to: round(to, 3) },
    pWind: pick ? 0 : round(clamp(0.06 + wm * 0.02, 0.05, 0.25)), windKind: rng.chance(0.55) ? 'up' : 'swing',
  };
}
/** Is a forecast the kind it says? (It comes with a run sent from elsewhere.) @param {Forecast} fc */
function fits(fc) {
  const k = cleanWx(fc.type), wet = k && WET[k], windy = fc.wind?.speed >= WINDY;
  if (!k || !(fc.wind?.speed >= 0)) return false;
  if (wet) return fc.rain0 >= wet[2] && fc.rain0 <= wet[3] && fc.kind0 === (k === 'snow' || k === 'sleet' ? k : 'rain');
  return fc.rain0 === 0 && !fc.kind0 && (fc.sky === 'fog') === (k === 'fog') && (k === 'heat' ? fc.temp >= HOT : k === 'wind' ? windy : !windy);
}
/** The weather a race is run in, for its records: the kind at the gun, whatever comes after. Null where there is none, or a forecast of before the kinds.
 * @param {{ course: { id: string }, weather?: unknown, forecast?: Forecast | null }} race @returns {WxKind | null} */
export const wxOf = (race) => (race.weather && race.forecast && fits(race.forecast) ? wxAt(race.course, race.forecast.type) : null);
/** The day for a race about to be made: from its seed, in a stream of its own, so that nothing else of the race changes. @param {Course} course @param {number} seed
 * @param {unknown} [pick] @param {import('../data/hours.js').Hour} [hour] when it is run @param {unknown} [time] the time of year, picked or random, or the month itself @returns {{ forecast?: Forecast }} */
export function dayFor(course, seed, pick, hour, time) {
  const wx = wxAt(course, pick), month = typeof time === 'number' ? time : monthFor(course, seed, time, wx);
  const forecast = rollForecast(course, new RNG((seed ^ 0x3c6ef372) >>> 0), { pick: wx, early: hour === 'morning', month });
  return forecast ? { forecast: month == null ? forecast : { ...forecast, month } } : {};
}
/** what there is to pick at a course, as buttons have it @param {{ id?: string } | null | undefined} course @returns {[WxKind, string][]} */
export function wxChoices(course) {
  const odds = course ? oddsAt(course) : null;
  return odds ? /** @type {[WxKind, string][]} */ (Object.entries(WEATHERS)).filter(([k]) => odds[k]) : [];
}
