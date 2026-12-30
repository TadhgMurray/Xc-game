// A run that was sent, run again to see that it is what it says (game/runLog.js): on the server before it is listed
// (server/markWorker.mjs), and on claude.ai, where there's no server, by each game before it shows it (net/marks.js).

import { rateRace } from '../sim/rating.js';
import { fullName } from '../sim/athlete.js';
import { wxOf } from '../sim/forecast.js';
import { noteRace, okLog, okRace, raceFrom, rerunSteps } from './runLog.js';
import { dayKey, keyOfRace, okSame } from './boards.js';

/** What is sent: the run, and its race, or the day whose race it was, or the Same runner board. @typedef {{ o?: import('./runLog.js').RaceNote, day?: number, same?: string, l: import('./runLog.js').RunLog }} Sent */
/** wx: the weather it was run in, where that counts @typedef {{ key: string, t: number, r: number | null, rn: string, wx?: string }} Checked */

/** is it a race and a run at all? @param {any} s @param {(id: string) => boolean} [made] the courses somebody made that it may be on (runLog.js okRace) @returns {s is Sent} */
export function okSent(s, made) {
  if (!s || !okLog(s.l)) return false;
  if (typeof s.same === 'string') return okSame(s.same) && !s.o && s.day == null;
  return Number.isInteger(s.day) ? s.day > 20000 && s.day < 40000 && !s.o : okRace(s.o, made);
}
/** the board it is for @param {Sent} s @param {() => string} race the race's own */
const boardOf = (s, race) => s.same ?? (s.day != null ? dayKey(s.day) : race());

/**
 * The run again, a frame at a time. Gives what it was, or null when it isn't what it says.
 * @param {Sent} s @returns {Promise<Generator<undefined, Checked | null>>}
 */
export async function checkSteps(s) {
  let o = s.o;
  if (s.day != null) {
    const [{ dailyRace }, { dailyOn }] = await Promise.all([import('../ui/daily.js'), import('./daily.js')]);
    o = noteRace(dailyRace(dailyOn(s.day), 'Race Day')) ?? undefined; // (everyone's race is the same: none of it is sent)
  }
  if (s.same) o = noteRace((await import('../ui/sameRunner.js')).sameRunnerRace(s.same, 'Race Day')) ?? undefined;
  return again(o ?? null, s);
}
/** @param {import('./runLog.js').RaceNote | null} o @param {Sent} s @returns {Generator<undefined, Checked | null>} */
function* again(o, s) {
  if (!o) return null;
  const race = raceFrom(o, !!s.l.q), t = yield* rerunSteps(race, s.l);
  if (t == null || Math.abs(t - s.l.t) > 1e-6) return null;
  const P = /** @type {import('../sim/types.js').Runner} */ (race.player);
  /** @type {number | null} */ let r = null;
  try { r = rateRace(race)?.by.get(P.ath.id)?.pts ?? null; } catch { /* no rating for this one */ }
  const wx = s.o && !race.course.track && !race.course.own ? wxOf(race) : null; // (a track has no boards by weather, nor a course somebody made)
  return { ...(wx ? { wx } : {}), key: boardOf(s, () => keyOfRace(race)), t: Math.round(t * 100) / 100, r, rn: s.day != null || s.same ? '' : fullName(P.ath) };
}
