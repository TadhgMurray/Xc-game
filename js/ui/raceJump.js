// Timing a jump on screen (sim/jumpTiming.js): the console's Jump button, there for the last strides to one and lit
// at the takeoff spot, and what the status line says of the jump ahead and of how the last one went.

import { jumpAhead, jumpsOf, TAKEOFF, GOOD } from '../sim/jumpTiming.js';
import { $$ } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */

/** shown from this far out, m */
const SEE = 26;
const NAME = { hay: 'Hay bales', barrier: 'Barrier', water: 'Water jump' };
const HOW = { clean: 'Clean', good: 'Good', early: 'Too early', late: 'Too late' };

/** whether this race has jumps to time @param {Race} race */
export const hasJumps = (race) => !race.online && !race.relay && jumpsOf(race).length > 0;
/**
 * The jump ahead, and whether it's now. Not over 4x: nobody could time one.
 * @param {Race} race @param {Runner} P @param {number} [speed] the race's speed @returns {{ text: string, now: boolean } | null}
 */
export function jumpCue(race, P, speed = 1) {
  const J = speed > 4 ? null : jumpAhead(race, P, SEE);
  if (!J) return null;
  const d = J.at - P.s - TAKEOFF, now = d <= GOOD;
  return { text: now ? 'Jump now' : `${NAME[J.kind]}: jump in ${Math.ceil(d)} m`, now };
}
/** How the last tap went, for a moment after it. @param {Race} race @param {Runner} P @param {number} [speed] */
export function tapSaid(race, P, speed = 1) {
  const p = P.tap;
  if (!p || race.t - p.t > 1.5 * speed) return '';
  return HOW[p.grade] + (Math.abs(p.dt) < 0.005 ? '' : `, ${Math.abs(p.dt).toFixed(2)} s ${p.dt < 0 ? 'won' : 'lost'}`);
}
/** The Jump button: its room is kept while it's away, so nothing moves under a thumb. @param {HTMLElement} root @param {{ now: boolean } | null} cue */
export function jumpButton(root, cue) {
  for (const b of $$('[data-act=jump], [data-mact=jump]', root)) {
    b.classList.toggle('off', !cue); b.classList.toggle('now', !!cue?.now);
  }
}
