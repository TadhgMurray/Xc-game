// Letting go on a downhill on screen (sim/downhill.js): the console's Jump button says Let go while there's a hill to
// roll down and no jump to time, filling as your balance goes, and the status line says when to ease off.

import { canLetGo, STEEP, SAFE } from '../sim/downhill.js';
import { ctrlOf, $$ } from './screenTypes.js';
import { jumpButton } from './raceJump.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */

/** faster than this nobody could judge it */
export const TOP_SPEED = 4;
/** whether this race has downhills to let go on @type {WeakMap<Race['track'], boolean>} */
const hills = new WeakMap();
/** @param {Race} race */
export function hasRolls(race) {
  if (race.online || race.relay || race.course.track) return false;
  let h = hills.get(race.track);
  if (h == null) hills.set(race.track, (h = Array.from(race.track.grade).some((g) => g < STEEP)));
  return h;
}
/** the button held or let up @param {Race} race @param {Runner} P @param {boolean} down @param {number} [speed] the race's speed */
export function letGo(race, P, down, speed = 1) {
  const c = ctrlOf(P), on = down && speed <= TOP_SPEED && hasRolls(race);
  if (on || c.letgo) c.letgo = on;
}
/**
 * The one button for a jump and a hill. @param {HTMLElement} root @param {{ now: boolean } | null} cue the jump ahead
 * @param {Race} race @param {Runner} P @param {number} [speed]
 */
export function groundButton(root, cue, race, P, speed = 1) {
  const roll = !cue && speed <= TOP_SPEED && hasRolls(race) && canLetGo(race, P), b = P.roll?.b ?? 0, held = roll && !!ctrlOf(P).letgo;
  jumpButton(root, cue ?? (roll ? { now: false } : null));
  if (!roll && !cue) return; // (away: it keeps its last word, and nothing beside it moves)
  for (const e of $$('[data-act=jump], [data-mact=jump]', root)) {
    const word = roll ? 'Let go' : 'Jump', t = e.firstChild;
    if (t && t.nodeValue !== word) t.nodeValue = word;
    e.classList.toggle('roll', roll); e.classList.toggle('held', held); e.classList.toggle('over', roll && b > SAFE);
    if (roll) e.style.setProperty('--gone', `${Math.round(b * 100)}%`);
  }
}
/** What to say of it: while it's held, and for a moment after. @param {Race} race @param {Runner} P @param {number} [speed] */
export function rollSaid(race, P, speed = 1) {
  const R = P.roll;
  if (!R || P.fall || race.t - R.last > 2 * speed) return null;
  if (R.b > SAFE && ctrlOf(P).letgo) return { text: 'Off balance: ease off', bad: true };
  if (!ctrlOf(P).letgo && Math.abs(R.s) < 0.05) return null; // (nothing in it: no news)
  return { text: ctrlOf(P).letgo ? 'Rolling down it' : `Downhills this race: ${Math.abs(R.s).toFixed(1)} s ${R.s < 0 ? 'lost' : 'won'}`, bad: false };
}
