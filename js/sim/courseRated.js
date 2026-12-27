// What a course's rating comes to (rating.js), as the course cards and the atlas show it: worked out ahead for every course
// (js/data/ratings.js, made by scripts/ratings.mjs, and afresh by each build), as working out a list of them took longer than
// all else on its page. Each is kept with a number made of all of the course the rating comes from: a course changed since has
// another number, and is worked out here and now as it always was.

import { RATED } from '../data/ratings.js';
import { routeVersion } from './route.js';
import { courseRating, courseRatingSteps, REF5K } from './rating.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {Pick<ReturnType<typeof courseRating>, 'sec5k' | 'parts' | 'D'>} Shown a rating to the second, which is all that is ever shown of it */

/** what a rating is made of, of a course (sim/track.js, sim/plan.js) */
const OF = ['id', 'lap', 'mud', 'weather', 'temp', 'elev', 's', 'features', 'map', 'funnel', 'exact', 'link', 'rough', 'alt', 'oval400', 'track'];
/** a rating's parts, in the order rating.js has them */
const PARTS = /** @type {const} */ (['hills', 'mud', 'obstacles', 'bends', 'surface']);
/** @type {WeakMap<Course, number>} */
const marks = new WeakMap();
/** @param {Course} c */
function markOf(c) {
  let h = marks.get(c);
  if (h === undefined) {
    const s = JSON.stringify(OF.map((k) => /** @type {Record<string, unknown>} */ (/** @type {unknown} */ (c))[k] ?? null)) + (c.ease ?? '');
    h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    marks.set(c, (h >>>= 0));
  }
  return h;
}
/** a course's own number at a distance @param {Course} c @param {number} D */
export const ratedKey = (c, D) => `${markOf(c).toString(36)}${routeVersion(c, D)}`;

/** @type {Map<string, string[]> | null} */
let table = null;
/** the rating worked out ahead, or null: none, or the course has changed since @param {Course} c @param {number} D @returns {Shown | null} */
export function ratedAhead(c, D) {
  if (c.route) return null;
  table ??= new Map(RATED.split('\n').filter(Boolean).map((l) => { const x = l.split(' '); return [`${x[0]} ${x[1]}`, x]; }));
  const x = table.get(`${c.id} ${Math.round(D)}`);
  if (!x || x[2] !== ratedKey(c, D)) return null;
  return { sec5k: +x[3], parts: Object.fromEntries(PARTS.map((k, i) => [k, +x[4 + i] / REF5K])), D: Math.round(D) };
}
/** @param {Course} c @param {number} D @returns {Shown} */
export const ratingShown = (c, D) => ratedAhead(c, D) ?? courseRating(c, D);
/** the same, a piece at a time @param {Course} c @param {number} D @returns {Generator<void, Shown>} */
export function* ratingShownSteps(c, D) { return ratedAhead(c, D) ?? (yield* courseRatingSteps(c, D)); }

/** a line of the table @param {Course} c @param {number} D */
export function ratedLine(c, D) {
  const r = courseRating(c, D);
  return [c.id, Math.round(D), ratedKey(c, D), r.sec5k, ...PARTS.map((k) => Math.round((r.parts[k] ?? 0) * REF5K))].join(' ');
}
