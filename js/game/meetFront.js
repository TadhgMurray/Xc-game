// How fast the fields of the summer's track meets are, so that they are won in the times they are really won in. One field for every
// stadium had Monaco's 1500 six seconds slow and New York's 800 a second fast: Herculis has the year's best fields and pacemakers,
// the NYC Grand Prix a smaller one.
import { MILE, TWO_MILE, evMeters, isSteeple } from '../data/events.js';
import { setFront } from '../sim/trackEvents.js';

/** @typedef {import('../sim/types.js').DivKey} DivKey @typedef {import('../sim/types.js').Entrant} Entrant */

/**
 * The winner's level (eventFit) at 800, 1500 and 5000 m: from 40 seeded races at each of six levels, in the weather of the place, set to the
 * mean of the real winning times beside each (years, seconds). There are no pacemakers in the game: what they give is in the level.
 * - 5000 m: AS NEAR AS IT GETS. The best of the game's 5000 m runners are some 30 s behind the real ones at every track (docs/times.md), and
 *   a level over 98 has everyone at the top of the scale.
 * - An estimate where no mark is given.
 * @type {Record<string, Partial<Record<DivKey, [number, number, number]>>>}
 */
const PRO = {
  // Herculis 2021 to 2025: men 102.3, 207.5, 766; women 116.9, 230.7, 879 (its 1500s Kipyegon's alone: a little under them)
  louis2: { proM: [97, 96.3, 98], proW: [94.7, 98.5, 98] },
  // Bislett Games 2022 to 2025: men 102.8, 208.8, 767; women 118.2, a mile of 257.1, 866
  bislett: { proM: [96.7, 95, 98], proW: [93.2, 94, 98] },
  // Weltklasse 2022 to 2024: men 103.3, 209.6, 767; women 117.5, 240.4, 850
  letzigrund: { proM: [95, 94.3, 98], proW: [94, 91.8, 98] },
  // NYC Grand Prix 2022 to 2024: men 104.9, 215.5; women 119.9 (its 1500 by that; no 5000 m there: left as strong as it was)
  icahn: { proM: [92, 90, 94.5], proW: [90, 90, 94.5] },
};
/** The finals at Austin that were off, by the event (m): the NCAA's of 2019 and 2023 (men's 800 104.3, 1500 222.1: slow races for the place, and the
 * field a little under the rest for it; women's 5000 930.6 and 10,000 1959.1) and the 6A and 5A State's of 2023 and 2024 (boys 1600 248.4 and 3200
 * 532.6, girls 284.7 and 611). @type {Partial<Record<DivKey, Record<number, number>>>} */
const AUSTIN = { colM: { 800: 92.7, 1500: 85 }, colW: { 5000: 95, 10000: 95 }, hsB: { 1600: 78, 3200: 86.9 }, hsG: { 1600: 79.5, 3200: 85.6 } };
/** @type {Record<number, number>} */ const LIKE = { [MILE]: 1600, [TWO_MILE]: 3200 };
/** what a smaller meeting or a world final there has on it */ const MORE = { dual: -2, inv: 0, champ: 1 };

/** The winner's level there, null where the field is as it's drawn: other places, and a steeplechase.
 * @param {string} place @param {DivKey} div @param {number} ev @param {string} [field] quick race's @returns {number | null} */
export function meetFront(place, div, ev, field = 'inv') {
  if (isSteeple(ev)) return null;
  const m = evMeters(ev), P = Object.hasOwn(PRO, place) ? PRO[place][div] : null;
  if (P) {
    let at = P[2];
    if (m <= 1000) at = P[0];
    else if (m <= 1700) at = P[1];
    else if (m < 4000) at = (P[1] + P[2]) / 2;
    return at + (MORE[/** @type {'inv'} */ (field)] ?? 0);
  }
  if (place !== 'myers' || field !== 'champ') return null;
  return AUSTIN[div]?.[LIKE[ev] ?? ev] ?? null;
}
/** A picked field, best first, made as fast as the real one there. @param {Entrant[]} picked @param {number} ev @param {number} win @param {string} tier
 * @param {import('../util.js').RNG} rng */
export const setMeet = (picked, ev, win, tier, rng) => setFront(picked, ev, win, win - (tier === 'hs' ? 6 : 4), rng, 99);
