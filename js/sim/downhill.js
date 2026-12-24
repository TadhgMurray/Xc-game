// Letting go on a downhill: held, the legs roll and the hill does the work, a little speed for nothing out of the
// reserve; but balance goes while you hold, quicker the steeper it is, in mud and among other runners, and with it
// going the legs are braking to stay up, slower than if they'd been left alone, and there's a chance of a fall. Let up
// and it comes back. Held in bursts it wins a few seconds on a hilly course; held all the way down it wins next to
// nothing, or loses. Leave it alone and the race is the same to the last hundredth: nothing here runs. The computer's
// runners never do it, nor auto pace. (Not online: the controls sent there have no room for it.)

import { clamp } from '../util.js';

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {{ b: number, s: number, falls: number, last: number }} Rolling b: the balance gone, 0 to 1; s: the seconds
 *   won; falls: the falls it led to; last: when it was last held */

/** steep enough to let go on */
export const STEEP = -0.025;
/** the most speed it gives, as a share, on a hill of FULL or steeper */
export const GAIN = 0.03, FULL = 0.07;
/** seconds of holding that use up the balance on a hill of 5%, and seconds that bring it all back */
export const LASTS = 16, BACK = 24;
/** past this much balance gone the gain turns to a loss, BRAKE of it with it all gone, and falls come, up to RISK a second */
export const SAFE = 0.6, BRAKE = 0.35, RISK = 0.0025;

/** Whether there's a hill to let go on, here. @param {Race} race @param {Runner} r */
export function canLetGo(race, r) {
  if (race.online || race.relay || race.course.track || r.done || r.fall || r.bonk || r.ctrl?.auto) return false;
  return r.s > 150 && race.D - r.s > 20 && race.track.grade[race.track.idx(r.s)] < STEEP;
}
/** Someone right by you, to trip on. @param {Race} race @param {Runner} r */
function crowded(race, r) {
  const o = race.order, i = o.indexOf(r);
  for (let j = Math.max(0, i - 6); j < o.length && j <= i + 6; j++) {
    const q = o[j];
    if (q !== r && !q.done && Math.abs(q.s - r.s) < 2 && Math.abs(q.l - r.l) < 1) return true;
  }
  return false;
}
/**
 * On a runner's step, only once they've let go (race.js). @param {Race} race @param {Runner} r @param {number} v
 * @param {number} dt @returns {number} the speed run
 */
export function letGoStep(race, r, v, dt) {
  const R = (r.roll ??= { b: 0, s: 0, falls: 0, last: -99 });
  if (!r.ctrl?.letgo || !canLetGo(race, r)) { R.b = Math.max(0, R.b - dt / BACK); return v; }
  const tr = race.track, ix = tr.idx(r.s), steep = clamp(-tr.grade[ix] / FULL, 0, 1), mud = tr.mudAt(ix), near = crowded(race, r);
  R.last = race.t;
  R.b = Math.min(1, R.b + (dt / LASTS) * (0.5 + 0.7 * steep) * (1 + mud) * (near ? 1.6 : 1));
  const u = Math.max(0, (R.b - SAFE) / (1 - SAFE));
  if (u > 0 && race.rng.next() < RISK * u * (1 + 1.5 * mud) * (near ? 2 : 1) * dt) { R.falls++; R.b = 0; race.fallDown(r); return v; }
  // (held up behind someone, there's nowhere to roll to)
  if (r.blocked) return v;
  const k = 1 + GAIN * steep * (1 - (1 + BRAKE) * u);
  R.s += dt * (k - 1);
  return v * k;
}
/** For the results. @param {Runner} r @returns {{ t: string, k: string } | null} */
export function rollLine(r) {
  const R = r.roll;
  if (!R || (Math.abs(R.s) < 0.05 && !R.falls)) return null;
  const fell = R.falls === 0 ? '' : `, and ${R.falls === 1 ? 'a fall' : `${R.falls} falls`} for it`;
  return { t: `Letting go on the downhills ${R.s < 0 ? 'cost' : 'won'} you ${Math.abs(R.s).toFixed(1)} s${fell}.`, k: R.falls || R.s < 0 ? 'bad' : 'good' };
}
