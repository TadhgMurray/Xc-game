// How often a race isn't run flat out by everyone, by meet: what kind of race it is (sim/easyRace.js runs it). Settled from the
// save's own numbers and the meet, never at random, so that a race built again or on another phone is the same one.

import { RNG, hashStr } from '../util.js';
import { evMeters } from '../data/events.js';

/** @typedef {import('../sim/easyRace.js').EasyPlan} EasyPlan */
/** @typedef {{ key: string, champ?: string | boolean | null, big?: boolean, needs?: string, track?: boolean }} AnyMeet */

/** Meets with nothing riding on them, on the track: a duel at home, a small invitational. @type {Partial<Record<string, number>>} */
export const EASY_TRACK = { topen: 0.3, tinvite: 0.2, iopen: 0.3, iinvite: 0.2 };
/** and in cross country, much rarer @type {Partial<Record<string, number>>} */
export const EASY_XC = { dual: 0.1, opener: 0.08, invite: 0.05, early: 0.05 };
/** A championship final nobody will lead. Of 16 championship men's 1500 finals from 2000 to 2017, four were won in 3:42 or slower
 * (Sandford and others, 2019); a big final is as likely to be fast. @type {Partial<Record<string, number>>} */
export const SLOW_FINAL = { tconf: 0.12, tstate: 0.15, tnats: 0.12, tncaa: 0.2, tusa: 0.22, iconf: 0.12, istate: 0.12, incaa: 0.15, iusa: 0.2 };

/** the events it happens in: the mile and up, on the flat @param {number} ev */
const suits = (ev) => evMeters(ev) >= 1500 && evMeters(ev) === ev;

/**
 * The race's plan, or nothing: most are run as they always are.
 * @param {AnyMeet} meet @param {number | null} ev the event on the track, null in cross country
 * @param {(number | string)[]} when what makes this race this one: the save's seed, the season, the week @param {string} [no] a team that isn't asked: yours
 * @returns {{ easy?: EasyPlan }}
 */
export function easyFor(meet, ev, when, no) {
  const p = oddsAt(meet, ev);
  if (!p) return {};
  const rng = new RNG(hashStr(`easy:${when.join(':')}:${meet.key}:${ev ?? 'xc'}`));
  if (!rng.chance(p)) return {};
  const x = rng.next(), s = rng.int(1, 9e8), k = ev != null && meet.key in SLOW_FINAL ? 'final' : kindOf(x, ev != null ? [0.5, 0.75] : [0.25, 0.6]);
  return { easy: { k, s, ...(no ? { no } : {}) } };
}
/** @param {AnyMeet} meet @param {number | null} ev */
function oddsAt(meet, ev) {
  const idle = !meet.champ && !meet.big && !meet.needs;
  if (ev == null) return idle ? EASY_XC[meet.key] : 0;
  if (!suits(ev)) return 0;
  return SLOW_FINAL[meet.key] ?? (idle ? EASY_TRACK[meet.key] : 0);
}
/** @param {number} x @param {number[]} to @returns {EasyPlan['k']} */
function kindOf(x, [sit, tempo]) {
  if (x < sit) return 'sit';
  return x < tempo ? 'tempo' : 'team';
}
