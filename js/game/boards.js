// All players' records: which board a run is for, and what a board's rows are. The same on the server (server/marks.mjs)
// and in the game (net/marks.js, ui/allRecords.js). No page is needed here (no DOM).
//
//   x|vcp|1a2b3c|hsB|5000   cross country: the course, its route as it is measured now, the division, the distance
//   t|o|hsB|1600            a track event, on any outdoor track (i: indoors)
//   s|x|vcp|1a2b3c|hsB|5000, s|t|o|hsB|1600   the same, everyone with the same runner in the same race (ui/sameRunner.js)
//   w|rain|x|vcp|1a2b3c|hsB|5000   a course's board of the runs in one kind of weather (they stand on its own board too)
//   o|1a2b3c|hsB|5000       a course somebody made and shared (server/courses.mjs), by what its times are kept under (ownCourse.js idOf)
//   d|20812                 a day's race of the day

import { DIVISIONS, TRACK_EVENTS, courseById } from '../data/courses.js';
import { biggerWins } from '../data/events.js';
import { INDOOR_QUICK } from '../data/indoor.js';
import { cleanWx } from '../sim/forecast.js';
import { distancesOf } from '../sim/distances.js';
import { routeVersion } from '../sim/route.js';
import { hashStr } from '../util.js';

/** A row: who, and by which of their runners, how good a run it was, the time and the day; e: the engine it
 * was run on (sim/engine.js), older ones said to be; no: the player's number; w: the weather at the gun, where that is known. @typedef {{ id: string, n: string, rn: string, r: number | null, t: number, d: string, e: number, no?: number, w?: string }} Row */
/** rows: the best, in order; of: how many; me: your place, if it is on the board; old: the same race on the course's older routes; Ds: distances run here
 * @typedef {{ rows: Row[], of: number, me: number | null, old: Row[][], Ds: number[] }} Board */

/** how many a board keeps, and the race of the day's */
export const KEEP = 100, KEEP_DAY = 2000;
/** what of a course isn't its route: a word changed doesn't start a new board */
const WORDS = new Set(['name', 'place', 'country', 'region', 'blurb', 'meets', 'stands', 'theme', 'temp', 'weather', 'landmarks', 'features', 'source', 'dists']);
/** @type {Map<string, string>} */ const routes = new Map();
/** A race's route, as a short word: another one as soon as it is measured or drawn again, or goes its own way at that distance. @param {string} id @param {number} D */
export function routeOf(id, D) {
  const at = `${id}|${Math.round(D)}`;
  let r = routes.get(at);
  if (!r) {
    const course = courseById(id), way = course ? routeVersion(course, D) : '';
    const c = /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (course)) ?? {};
    r = hashStr(JSON.stringify(Object.keys(c).filter((k) => !WORDS.has(k)).sort().map((k) => [k, c[k]])) + way).toString(36);
    routes.set(at, r);
  }
  return r;
}
/** what a made course's times are kept under, out of its id: the same one when only its looks or its name change @param {string} id */
export const raceIn = (id) => id.split('_')[1] ?? '';
/** @param {string} id the course or stadium @param {string} div @param {number} D the distance, or the track event @returns {string} */
export function boardKey(id, div, D) {
  if (id.startsWith('own_')) return `o|${raceIn(id)}|${div}|${Math.round(D)}`;
  const c = courseById(id);
  return c?.track ? trackKey(!!c.indoor, div, D) : `x|${id}|${routeOf(id, D)}|${div}|${Math.round(D)}`;
}
/** @param {boolean} indoor @param {string} div @param {number} ev */
export const trackKey = (indoor, div, ev) => `t|${indoor ? 'i' : 'o'}|${div}|${Math.round(ev)}`;
/** the board where everyone has the same runner @param {string} key a course's or an event's */
export const sameKey = (key) => `s|${key}`;
/** the board of the runs in one kind of weather @param {string} key a course's @param {string} wx */
export const wxKey = (key, wx) => `w|${wx}|${key}`;
/** a weather's board without the weather @param {string} key */
export const plainKey = (key) => (key[0] === 'w' ? key.split('|').slice(2).join('|') : key);
/** Is there a race for this Same runner board: a distance the course is raced at now, an event the division runs? @param {string} key */
export function okSame(key) {
  if (key[0] !== 's' || !okKey(key)) return false;
  const p = key.split('|'), div = /** @type {keyof typeof DIVISIONS} */ (p[p.length - 2]), D = Number(p[p.length - 1]), c = courseById(p[2]);
  if (p[1] === 't') return (p[2] === 'i' ? INDOOR_QUICK : TRACK_EVENTS)[DIVISIONS[div].tier].includes(D);
  return !!c && p[3] === routeOf(p[2], D) && distancesOf(c).some((d) => Math.round(d) === D);
}
/** @param {number} day */
export const dayKey = (day) => `d|${day}`;
/** the board a race is for @param {import('../sim/race.js').Race} race */
export const keyOfRace = (race) => boardKey(race.course.id, race.divKey, race.cfg.distance);
/** the same race whatever the route: the course's boards, old and new. @param {string} key @returns {string} */
export const anyRoute = (key) => { if (key[0] === 'w') return wxKey(anyRoute(plainKey(key)), key.split('|')[1]); if (key[0] === 's') return `s|${anyRoute(key.slice(2))}`; const p = key.split('|'); return p[0] === 'x' ? `x|${p[1]}|${p[3]}|${p[4]}` : key; };
/** @param {unknown} key @returns {key is string} */
export function okKey(key) {
  if (typeof key !== 'string' || key.length > 60) return false;
  if (key.startsWith('s|')) return /^s\|[xt]\|/.test(key) && okKey(key.slice(2));
  const p = key.split('|');
  if (p[0] === 'w') return !!cleanWx(p[1]) && p[2] === 'x' && okKey(plainKey(key));
  if (p[0] === 'd') return p.length === 2 && /^\d{5}$/.test(p[1]);
  if (!Object.hasOwn(DIVISIONS, p[p.length - 2] ?? '') || !/^\d{2,5}$/.test(p[p.length - 1])) return false;
  // (a jump, a throw or a multi has no board: nothing can check one again as a race is checked)
  if (p[0] === 't') return p.length === 4 && !biggerWins(Number(p[3])) && (p[1] === 'o' || p[1] === 'i');
  if (p[0] === 'o') return p.length === 4 && /^[a-z0-9]{1,8}$/.test(p[1]); // (whether there is such a course only the server knows)
  return p[0] === 'x' && p.length === 5 && !!courseById(p[1]) && /^[a-z0-9]{1,8}$/.test(p[2]);
}
/** @param {string} key */
export const keeps = (key) => (key[0] === 'd' ? KEEP_DAY : KEEP);
/** @param {Row} a @param {Row} b */
export const faster = (a, b) => a.t - b.t || (a.d < b.d ? -1 : Number(a.d > b.d));
