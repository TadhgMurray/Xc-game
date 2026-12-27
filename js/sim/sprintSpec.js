// What each sprint, hurdles race and the 4x100 is as a race to run: how far, over what, and about how fast its field goes. The rules are
// data/eventRules.js's and what a runner is worth meetEvent.js's, so a race run and one worked out at once come from the same numbers.

import { DIVISIONS, eventName } from '../data/courses.js';
import { evMeters, evShort } from '../data/events.js';
import { partRules } from '../data/eventRules.js';
import { levelMark } from './eventRatings.js';
import { sprintAbility } from './meetEvent.js';

/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {import('./sprint.js').SprintSpec} SprintSpec */
/** @typedef {import('../data/sprints.js').SprintEvent} SprintEvent */
/** @typedef {SprintSpec & { ev: SprintEvent, name: string, short: string, indoor: boolean, react: number, off: number }} Spec */

/** a usual start and how far off a usual press is, by tier, s @type {Record<string, [number, number]>} */
const HANDS = { hs: [0.185, 0.05], college: [0.165, 0.04], pro: [0.15, 0.032] };
/** the middle of a good field, as the ratings go (eventRatings.js), by tier @type {Record<string, number>} */
const MIDDLE = { hs: 60, college: 78, pro: 90 };
/** what three running starts save a 4x100, s, and what its exchanges cost, as meetEvent.js has them */
const FLYING = 2.34, HANDED = 1.004;

/** @param {number | string} ev */
export const metersOf = (ev) => (ev === '4x100' ? 400 : evMeters(ev));
/** @param {number | string} ev */
export const sprintName = (ev) => (ev === '4x100' ? '4×100 m relay' : eventName(Number(ev)));
/** @param {number | string} ev */
export const sprintShort = (ev) => evShort(ev);
/** about what a level's good field runs, s @param {SprintEvent} ev @param {DivKey} divKey */
const usual = (ev, divKey) => {
  const q = MIDDLE[DIVISIONS[divKey].tier];
  return ev === '4x100' ? relayTime([1, 2, 3, 4].map(() => levelMark(100, divKey, q))) : levelMark(ev, divKey, q);
};
/** a 4x100 from its legs' own 100s, s @param {number[]} legs */
export const relayTime = (legs) => (legs.reduce((a, b) => a + b, 0) - FLYING) * HANDED;
/** what a runner is good for on a usual day, s @param {import('./types.js').Athlete} ath @param {SprintEvent} ev @param {DivKey} divKey */
export const worthOf = (ath, ev, divKey) => sprintAbility(ath, ev === '4x100' ? 100 : ev, divKey).time;

/** The race itself. @param {SprintEvent} ev @param {DivKey} divKey @param {boolean} [indoor] @param {number} [T] about what this field runs, s @returns {Spec} */
export function specOf(ev, divKey, indoor = false, T = usual(ev, divKey)) {
  const { tier, sex } = DIVISIONS[divKey], [react, off] = HANDS[tier], h = ev === '4x100' ? null : partRules(ev, { tier, sex, indoor }).hurdles;
  return { ev, D: metersOf(ev), T, name: sprintName(ev), short: sprintShort(ev), relay: ev === '4x100', react, off: h ? off * 0.84 : off, indoor, // (hurdlers have the same steps every time)
    hurdles: h ? { n: h.n, first: h.first, space: h.gap, H: h.height / 1000 } : null,
    // (blocks that tell a start under a tenth of a second: not at a high school meet, where going before the gun is what the starter sees)
    early: tier === 'hs' ? 0 : 0.1 };
}
