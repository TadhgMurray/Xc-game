// The race of the day: one course, field and weather each day, the same for everyone, and your first try counts.
//
// Everything about a day's race comes from its number, so nothing has to be looked up: two phones on the same day make
// the same race. The day is the one in UTC, everywhere, and turns at midnight UTC. No page is needed here (no DOM):
// the screens are in ui/daily.js.

import { RNG, store, fmtTime, hashStr, ordinal } from '../util.js';
import { activeProfile } from './profiles.js';

/**
 * The courses the days are drawn from, in the order they joined: [the first day they can come up, their ids].
 * A new course goes in a new row at the end, with a day still to come. Never change a row that is there: the days
 * gone by would become other races.
 * @type {[number, string[]][]}
 */
export const POOL = [
  [20812, ['vcp', 'mtsac', 'franklin', 'holmdel', 'balboa', 'glendoveer', 'lavern', 'zimmer', 'parliament', 'holyrood',
    'moesgaard', 'bathurst', 'cinque', 'apalachee', 'osu', 'khp', 'belgrade', 'crystal', 'lehigh', 'ganscreek',
    'abbotstown', 'italica', 'elgoibar', 'panorama', 'tomsawyer', 'woodward', 'detweiller', 'kololo', 'fukuoka',
    'bydgoszcz', 'mandria', 'belmont', 'mcalpine', 'dannehl', 'hershey', 'obetz', 'rimrock', 'westwindsor',
    'watts', 'agripark', 'mis', 'griak', 'bowdoin', 'atapuerca', 'wakemed', 'chamberscreek', 'capdecouverte',
    'wickham', 'plouay', 'trentham', 'johnhunt', 'angelmounds', 'oatlands', 'iveyredmon']],
  [20840, ['laeken', 'sunkenmeadow', 'wollaton']], // from January 22, 2027
  [20852, ['yankton', 'forestakers', 'hopkinton', 'stlawrence', 'whitetail', 'riverside', 'pomona', 'wartburg', 'lubbock',
    'houghton', 'slcrac', 'rutledge', 'dreampark', 'kearney', 'hartranch']], // from February 3, 2027
];
const REST = 10; // a course isn't back within this many days

/** the day now, as days since 1970 in UTC @param {number} [now] ms */
export const dayOf = (now = Date.now()) => Math.floor(now / 864e5);
/** when a day starts, ms @param {number} day */
export const dayStart = (day) => day * 864e5;
/** a day in words @param {number} day @param {boolean} [short] Dec 25, not Friday, December 25 */
export const dayName = (day, short = false) => new Date(dayStart(day)).toLocaleDateString('en-US',
  { timeZone: 'UTC', month: short ? 'short' : 'long', day: 'numeric', ...(short ? {} : { weekday: 'long' }) });

/**
 * The course of a day: all of the pool once around in a drawn order, then again in another. Worked out from the
 * first day on, so a course that joins later moves nothing before it.
 * @param {number} day @param {[number, string[]][]} [pool]
 */
export function courseOn(day, pool = POOL) {
  /** @type {string[]} */ const days = [], /** @type {string[]} */ all = [], first = pool[0][0];
  const want = Math.max(0, day - first);
  for (let e = 0; e < pool.length && days.length <= want; e++) {
    all.push(...pool[e][1]);
    const end = (pool[e + 1]?.[0] ?? Infinity) - first;
    for (let k = 0; days.length <= want && days.length < end; k++) {
      const deck = new RNG(hashStr(`day ${pool[e][0]} ${k}`)).shuffle([...all]), late = days.slice(-REST);
      // (those just raced wait: the deck in its order, but for them, until they have rested)
      for (let n = 0; deck.length && days.length < end; n++) {
        const i = Math.max(0, deck.findIndex((id) => !late.slice(n).includes(id)));
        days.push(...deck.splice(i, 1));
      }
    }
  }
  return days[want];
}

/** @typedef {{ day: number, course: string, div: import('../sim/types.js').DivKey, field: 'inv' | 'champ', seed: number }} Daily */
/** @type {import('../sim/types.js').DivKey[]} */
const DIVS = ['hsB', 'hsG', 'colM', 'colW', 'proM', 'proW'];
/** The race of a day: Saturdays are championships. @param {number} day @returns {Daily} */
export function dailyOn(day) {
  const seed = hashStr(`race of the day ${day}`) % 1e9;
  return { day, course: courseOn(day), div: new RNG(seed).pick(DIVS), field: (day + 4) % 7 === 6 ? 'champ' : 'inv', seed };
}

// --- your tries ------------------------------------------------------------------------------
const KEY = 'harrier.daily', KEEP = 40;
/** A day's counted try: the day, your place (0: not finished), of how many, the time in hundredths. @typedef {[number, number, number, number]} Try */
/** run: days in a row finished, up to the newest try (0 if that one wasn't) @typedef {{ days: Try[], run: number, best: number }} Tries */
/** @param {any} x @returns {x is Try} */
const good = (x) => Array.isArray(x) && x.length === 4 && x.every((n) => Number.isInteger(n) && n >= 0);
/** the days tried by whoever is playing, newest first (anything damaged is passed over) @returns {Tries} */
export function tries() {
  const t = /** @type {any} */ (store.get(KEY))?.by?.[activeProfile().id], days = Array.isArray(t?.days) ? t.days.filter(good) : [];
  const n = Math.round(Number(t?.run ?? 1)), run = days.length ? Math.max(0, Number.isFinite(n) ? n : 1) : 0;
  return { days, run, best: Math.max(run, Math.round(Number(t?.best)) || 0) };
}
/** a day's counted try, or null @param {number} day */
export const tryOn = (day) => tries().days.find((x) => x[0] === day) ?? null;
/** days in a row, still going today: only a race finished is a day @param {number} today */
export function streak(today) { const { days, run } = tries(); return days.length && days[0][0] >= today - 1 ? run : 0; }
/**
 * Count a try, the day's first only. @param {number} day @param {{ place: number, of: number, time: number | null }} r
 * @returns {boolean} it counted
 */
export function countTry(day, { place, of, time }) {
  const s = /** @type {any} */ (store.get(KEY)), t = tries();
  if (t.days.some((x) => x[0] === day)) return false;
  const newest = t.days[0]?.[0] ?? -1;
  if (day > newest) t.run = time == null ? 0 : (newest === day - 1 ? t.run : 0) + 1;
  t.best = Math.max(t.best, t.run);
  t.days = [/** @type {Try} */ ([day, time == null ? 0 : place, of, Math.round((time ?? 0) * 100)]), ...t.days].sort((a, b) => b[0] - a[0]).slice(0, KEEP);
  store.set(KEY, { v: 1, by: { ...s?.by, [activeProfile().id]: t } });
  return true;
}
/** a try in words: 9th of 84, 18:44.1 @param {Try} t */
export const tryText = ([, place, of, cs]) => (place ? `${ordinal(place)} of ${of}, ${fmtTime(cs / 100)}` : 'Did not finish');
/** The line to send. @param {Try} t @param {string} race the course and the race @param {number} run days in a row @param {string} [link] */
export const shareText = (t, race, run, link = '') =>
  `Harrier race of the day, ${dayName(t[0], true)}: ${race}. ${tryText(t)}.${run > 1 ? ` ${run} days in a row.` : ''}${link ? ` ${link}` : ''}`;
