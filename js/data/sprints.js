// Which sprints, hurdles races and short relays there are to run at each level (sim/sprintSpec.js has what they are).

import { DIVISIONS } from './courses.js';
import { H55, H60, H100, H110, H300, H400, kindOf } from './events.js';

/** a race's code: meters, hurdles one more (110 hurdles: 111), or the relay's word @typedef {number | '4x100'} SprintEvent */

/** @param {unknown} ev @returns {ev is SprintEvent} */
export const isSprint = (ev) => { const k = kindOf(/** @type {number} */ (ev)); return k === 'sprint' || k === 'hurdles' || ev === '4x100'; };
/**
 * What a level runs, outdoors or in, in a meet's order. A high school's are all that some state holds (eventRules.js has each state's): the
 * 55 or the 60, the 300 hurdles or the 400. The 4x100 is run at every level.
 * @param {import('../sim/types.js').DivKey} divKey @param {boolean} [indoor] @returns {SprintEvent[]}
 */
export function sprintsFor(divKey, indoor = false) {
  const { tier, sex } = DIVISIONS[divKey], hs = tier === 'hs', high = sex === 'F' ? H100 : H110;
  if (indoor) return hs ? [55, 60, 200, 300, 400, H55, H60] : [60, 200, 400, H60];
  return [100, 200, 400, high, ...(hs ? [H300] : []), H400, '4x100'];
}
