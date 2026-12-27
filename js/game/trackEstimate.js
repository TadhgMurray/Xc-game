// A runner's time for an event, run solo: what the track career suggests events by, and how a
// rival's level reads on the track.

import { courseFor } from '../data/courses.js';
import { Race } from '../sim/race.js';
import { divFor } from './career.js';

/**
 * @typedef {import('./track.js').TCareer} TCareer
 * @typedef {import('./track.js').Ath} Ath
 */

/** @type {Map<string, number | null>} */
const EST = new Map();
/**
 * A solo time trial on a calm day, paced to empty the tank. Cached per ratings.
 * @param {Pick<TCareer, 'sex' | 'tier' | 'ath'>} c @param {number} ev @param {Ath} [ath]
 */
export function estimate(c, ev, ath = c.ath) {
  const key = `${c.sex}:${c.tier}:${ev}:${(ath.hrd ?? -1).toFixed(1)}:${Object.values(ath.a).map((v) => v.toFixed(1)).join(',')}`;
  if (EST.has(key)) return EST.get(key) ?? null;
  const me = { ...ath, id: 'tt', a: { ...ath.a }, tactic: /** @type {const} */ ('even') };
  const r = new Race({ course: { ...courseFor('drake'), temp: 14 }, divKey: divFor(c.tier, c.sex), distance: ev,
    entrants: [{ ath: me, teamId: 'x' }], teams: { x: { id: 'x', name: 'x', short: 'x', colors: ['#000', '#fff'] } },
    seed: 7, raceDay: true, wind: { speed: 0, to: 0 }, far: true });
  r.simulateToEnd(0.5);
  /** @type {number | null} */
  const t = r.results()[0]?.r.time ?? null;
  if (EST.size > 200) EST.clear();
  EST.set(key, t);
  return t;
}
