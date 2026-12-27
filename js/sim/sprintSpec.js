// What each sprint, hurdles race and the 4x100 is: how far, over what, and about how fast each level runs it. (The times are what a good
// field's middle runs in the season; a runner's own come from their ratings.)

import { DIVISIONS } from '../data/courses.js';

/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {import('./sprint.js').SprintSpec} SprintSpec */
/** a race's code: meters, hurdles one more (110 hurdles: 111), or the relay's word @typedef {number | '4x100'} SprintEvent */
/** @typedef {SprintSpec & { ev: SprintEvent, name: string, short: string, sd: number, indoor: boolean }} Spec */

const KEYS = /** @type {const} */ (['hsB', 'hsG', 'colM', 'colW', 'proM', 'proW']);
/** by event: the time of each of KEYS, s (0: they don't run it) @type {Record<string, number[]>} */
const TIMES = {
  55: [6.55, 7.2, 0, 0, 0, 0], 60: [7.05, 7.75, 6.72, 7.35, 6.6, 7.18], 100: [11.0, 12.25, 10.3, 11.4, 10.03, 11.08], 200: [22.3, 25.2, 20.8, 23.2, 20.2, 22.5],
  300: [35.6, 40.8, 33.2, 37.4, 0, 0], 400: [49.6, 57.8, 46.1, 52.4, 44.8, 50.6],
  56: [7.65, 8.3, 0, 0, 0, 0], 61: [8.25, 9.0, 7.82, 8.25, 7.6, 7.95], 101: [0, 14.9, 0, 13.2, 0, 12.7], 111: [14.8, 0, 13.7, 0, 13.25, 0],
  301: [39.0, 45.0, 0, 0, 0, 0], 401: [0, 0, 50.6, 57.3, 48.5, 54.6], '4x100': [42.4, 48.3, 39.3, 44.2, 38.2, 42.7],
};
/** the hurdles: from the line to the first, between them, how many, and how high for each of KEYS, m @type {Record<string, { n: number, men: [number, number], women: [number, number], H: number[] }>} */
const HURDLES = {
  56: { n: 5, men: [13.72, 9.14], women: [13, 8.5], H: [0.991, 0.838, 1.067, 0.838, 1.067, 0.838] }, 61: { n: 5, men: [13.72, 9.14], women: [13, 8.5], H: [0.991, 0.838, 1.067, 0.838, 1.067, 0.838] },
  101: { n: 10, men: [13, 8.5], women: [13, 8.5], H: [0.838, 0.838, 0.838, 0.838, 0.838, 0.838] }, 111: { n: 10, men: [13.72, 9.14], women: [13.72, 9.14], H: [0.991, 0.991, 1.067, 1.067, 1.067, 1.067] },
  301: { n: 8, men: [45, 35], women: [45, 35], H: [0.914, 0.762, 0.914, 0.762, 0.914, 0.762] }, 401: { n: 10, men: [45, 35], women: [45, 35], H: [0.914, 0.762, 0.914, 0.762, 0.914, 0.762] },
};
/** a usual start and how far off a usual press is, by tier, s @type {Record<string, [number, number]>} */
const HANDS = { hs: [0.185, 0.05], college: [0.165, 0.04], pro: [0.15, 0.032] };
const OUTDOORS = [100, 200, 400, 101, 111, 301, 401, '4x100'], INDOORS = [55, 60, 200, 300, 400, 56, 61];

/** @param {unknown} ev */
export const isSprint = (ev) => Object.hasOwn(TIMES, String(ev));
/** @param {number | string} ev */
export const metersOf = (ev) => { if (ev === '4x100') return 400; return HURDLES[ev] ? Number(ev) - 1 : Number(ev); };
/** @param {number | string} ev */
export const sprintName = (ev) => { if (ev === '4x100') return '4×100 m relay'; return HURDLES[ev] ? `${metersOf(ev)} m hurdles` : `${ev} m`; };
/** @param {number | string} ev */
export const sprintShort = (ev) => { if (ev === '4x100') return '4×100'; return HURDLES[ev] ? `${metersOf(ev)} H` : `${ev} m`; };
/** what a level runs, outdoors or in @param {DivKey} divKey @param {boolean} [indoor] @returns {SprintEvent[]} */
export const sprintsFor = (divKey, indoor = false) => /** @type {SprintEvent[]} */ ((indoor ? INDOORS : OUTDOORS).filter((ev) => TIMES[ev][KEYS.indexOf(divKey)] > 0));

/** The race itself. @param {SprintEvent} ev @param {DivKey} divKey @param {boolean} [indoor] @returns {Spec} */
export function specOf(ev, divKey, indoor = false) {
  const i = KEYS.indexOf(divKey), h = HURDLES[ev], D = metersOf(ev), { tier, sex } = DIVISIONS[divKey], [react, off] = HANDS[tier], T = TIMES[ev][i];
  const [first, space] = h ? h[sex === 'F' ? 'women' : 'men'] : [0, 0];
  return { ev, D, T, name: sprintName(ev), short: sprintShort(ev), relay: ev === '4x100', hurdles: h ? { n: h.n, first, space, H: h.H[i] } : null, react, off, indoor,
    // (blocks that tell a start under a tenth of a second: not at a high school meet, where going before the gun is what the starter sees)
    early: tier === 'hs' ? 0 : 0.1, sd: T * (h ? 0.018 : 0.0125) };
}
