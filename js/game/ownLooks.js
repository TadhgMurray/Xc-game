// What a player's own course can look like: a part of the country, and a time of year. Its colors, sky and trees are those of real
// courses there, and so is its weather, moved to the time of year picked (how each place's temperature goes through a year: sim/weather.js SEASON).

import { CLIMATE_AT, KINDS } from '../data/climate.js';
import { placeName } from '../data/places.js';
import { VENUE_WIND } from '../data/courses.js';
import { SEASON } from '../sim/weather.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** place: as js/data/regions.js knows it, for its trees; alt: how high the land lies (m); like: a real course there; needles: its trees keep their leaves
 * @typedef {{ label: string, place: string, country: string, alt: number, like: string, needles?: boolean, theme: any }} Look */

/** @type {Record<string, Look>} */
export const LOOKS = {
  newengland: { label: 'New England', place: 'New England', country: 'USA', alt: 120, like: 'thetford',
    theme: { sky: ['#7fa6cc', '#e4dfce'], sun: [0.6, 0.25, '#f6ead0'], backdrop: 'mountains', back: '#667058', trees: 'autumn', grass: '#6c9148', rough: '#72804a', dirt: '#7c6347', leaves: true } },
  midwest: { label: 'Midwest', place: 'The Midwest', country: 'USA', alt: 250, like: 'griak',
    theme: { sky: ['#6aa3dc', '#ece6d0'], sun: [0.6, 0.34, '#fff4d8'], backdrop: 'farms', back: '#7a8455', trees: 'autumn', grass: '#6a9645', rough: '#7f8f4c', dirt: '#8c7252', leaves: true } },
  plains: { label: 'Plains', place: 'The Plains', country: 'USA', alt: 270, like: 'rimrock',
    theme: { sky: ['#6f9ad0', '#e6dcc4'], sun: [0.55, 0.26, '#fff1d2'], backdrop: 'prairie', back: '#93906c', trees: 'autumn', grass: '#7f9150', rough: '#9c8a58', dirt: '#8a6a48', leaves: true } },
  south: { label: 'South', place: 'The South', country: 'USA', alt: 200, like: 'ungxc',
    theme: { sky: ['#7fb0dc', '#e4ecec'], sun: [0.6, 0.4, '#fff2d6'], backdrop: 'pines', back: '#66754f', trees: 'autumn', grass: '#7a9a4c', rough: '#8f8f50', dirt: '#a5694a', leaves: true } },
  california: { label: 'California', place: 'California', country: 'USA', alt: 60, like: 'crystal', needles: true,
    theme: { sky: ['#7fa9d6', '#efe6cf'], sun: [0.7, 0.25, '#fff4d8'], backdrop: 'rolling', back: '#9a9a7c', trees: 'eucalyptus', grass: '#a39a58', rough: '#8a8150', dirt: '#b39070' } },
  northwest: { label: 'Northwest', place: 'The Northwest', country: 'USA', alt: 90, like: 'mciver', needles: true,
    theme: { sky: ['#8fa8bd', '#dfe2e0'], sun: [0.5, 0.25, '#f3ead8'], backdrop: 'firs', back: '#4d6152', trees: 'conifer', grass: '#6d9148', rough: '#849056', dirt: '#8f7a5c', leaves: true } },
  rockies: { label: 'Rockies', place: 'The Rockies', country: 'USA', alt: 1850, like: 'monu', needles: true,
    theme: { sky: ['#5f9fe0', '#e8e4d6'], sun: [0.56, 0.28, '#fff0d0'], backdrop: 'mountains', back: '#77806c', trees: 'conifer', pines: true, grass: '#93905c', rough: '#8f8757', dirt: '#b89f80', leaves: true } },
  desert: { label: 'Desert', place: 'The Desert', country: 'USA', alt: 400, like: 'toka', needles: true,
    theme: { sky: ['#5f9fdc', '#f0dfc0'], sun: [0.56, 0.28, '#ffecc4'], backdrop: 'mesa', back: '#9a8468', trees: 'oak', grass: '#a59466', rough: '#a8966a', dirt: '#c2a27c' } },
  england: { label: 'England', place: 'England', country: 'GBR', alt: 60, like: 'wollaton',
    theme: { sky: ['#8c9cab', '#d8dad2'], sun: [0.5, 0.3, '#ece8da'], backdrop: 'rolling', back: '#6a7450', trees: 'autumn', grass: '#668a43', rough: '#768650', dirt: '#715b43', leaves: true } },
};
/** month: 1 is New Year @type {Record<string, { label: string, month: number }>} */
export const SEASONS = { summer: { label: 'Summer', month: 8.3 }, fall: { label: 'Fall', month: 10.5 }, winter: { label: 'Winter', month: 1.4 }, spring: { label: 'Spring', month: 4.6 } };

/** @param {Look} look @param {{ month: number }} season */
export function themeOf({ theme, needles }, season) {
  const cold = season.month < 3, dry = season.month === SEASONS.fall.month || cold;
  return { ...theme, sky: [...theme.sky], sun: [...theme.sun], crowd: 1.1, ...(theme.leaves && !needles && !dry ? { leaves: false } : {}), ...(cold ? { breath: true } : {}) };
}

/** of every hundred wet hours that cold, some are snow */
const wetAs = (/** @type {string} */ k, /** @type {number} */ t) => {
  if (k === 'snow' || k === 'sleet') return t > 4 ? 'rain' : t > 2 ? 'sleet' : 'snow';
  if (k === 'heavy' || k === 'rain' || k === 'drizzle') return t < 0 ? 'snow' : t < 1.5 ? 'sleet' : k;
  if (k === 'heat') return t < 27 ? 'clear' : k;
  return k === 'clear' && t >= 28 ? 'heat' : k;
};
/** @typedef {{ at: any, swing: number, month: number, temp: number, wind: number }} Climate */
/** @type {Map<string, Climate>} */ const climates = new Map();
/** the weather there at that time of year, as the game keeps a place's (js/data/climate.js) @param {{ look: string, season: string }} doc @returns {Climate} */
export function climateOf({ look, season }) {
  const key = `${look} ${season}`, had = climates.get(key);
  if (had) return had;
  const { like } = LOOKS[look], month = SEASONS[season].month, [swing, was] = SEASON[like], cos = (/** @type {number} */ m) => Math.cos((2 * Math.PI * (m - 7.65)) / 12);
  const by = swing * (cos(month) - cos(was)), [rows, turns, winds, low] = CLIMATE_AT[like];
  /** @type {Map<number, number[]>} rows that come to the same kind put together */ const all = new Map();
  for (const [k, often, t, ts, w, ws] of rows) {
    const q = KINDS.indexOf(/** @type {any} */ (wetAs(KINDS[k], t + by))), o = all.get(q), n = (o?.[1] ?? 0) + often, mean = (/** @type {number} */ i, /** @type {number} */ v) => Math.round((o ? (o[i] * o[1] + v * often) / n : v) * 10) / 10;
    all.set(q, [q, n, mean(2, t + by), mean(3, ts), mean(4, w), mean(5, ws)]);
  }
  const at = [[...all.values()].sort((a, b) => a[0] - b[0]), turns, winds, low], sum = [...all.values()].reduce((a, r) => a + r[1], 0);
  const c = { at, swing, month, temp: [...all.values()].reduce((a, r) => a + r[1] * r[2], 0) / sum, wind: VENUE_WIND[like] ?? 3 };
  climates.set(key, c);
  return c;
}
/** Where one is, as said beside it: its own state or country, or the part of the country it looks like. @param {{ loc?: string, look: string }} doc */
export const whereIs = (doc) => placeName(doc.loc) || LOOKS[doc.look].label;
/** the states a course with no place of its own may stand for, by its look (England's: none) @type {Record<string, string[]>} */
const NEAR = { newengland: ['CT', 'MA', 'RI', 'NH', 'VT', 'ME', 'NY', 'NJ', 'PA', 'DE', 'MD'], midwest: ['OH', 'IN', 'IL', 'MI', 'WI', 'MN', 'IA', 'MO'], plains: ['KS', 'NE', 'SD', 'ND', 'OK', 'IA', 'TX'],
  south: ['VA', 'WV', 'NC', 'SC', 'GA', 'FL', 'AL', 'MS', 'LA', 'AR', 'TN', 'KY', 'TX', 'DC', 'MD', 'HI'], california: ['CA', 'HI'], northwest: ['OR', 'WA', 'ID', 'AK'], rockies: ['CO', 'UT', 'WY', 'MT', 'ID', 'NM'], desert: ['AZ', 'NV', 'NM'], england: [] };
/** Whether it is in this state, or may be. @param {{ loc?: string, look: string }} doc @param {string} state */
export const mayBeIn = (doc, state) => (doc.loc ? doc.loc === state : (NEAR[doc.look] ?? []).includes(state));
