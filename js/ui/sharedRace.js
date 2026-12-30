// A race someone shared, opened from its link (?race=ID: server/share.mjs): the same runner in the same field, with the same weather and luck. The
// race of the day is that day's, and on the day itself its own page, where your first try counts. A race that can't be made again opens its course.

import { fmtTime, gapS, ordinal } from '../util.js';
import { cardOf, okShared } from '../game/shareCard.js';
import { courseFor } from '../data/courses.js';
import { dailyOn, dayOf } from '../game/daily.js';
import { okRace, raceFrom } from '../game/runLog.js';
import { sameRace } from '../game/ghost.js';
import { HttpError, api, accountBase } from '../net/account.js';
import { dailyPage, dailyRace, dayRunner, yourName } from './daily.js';
import { quickRace } from './quick.js';
import { runRace } from './raceScreen.js';

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('../game/shareCard.js').Shared} Shared */

/** @param {any} x what the server has of it @returns {Race | null} */
function raceOf({ s, note, col }) {
  if (s.day != null) return dailyRace(dailyOn(s.day));
  if (!okRace(note) || note.c !== s.c) return null;
  const race = /** @type {Race} */ (raceFrom(note));
  note.tm.forEach((id, i) => { const c = col?.[i]; if (Array.isArray(c) && c.length === 2 && c.every((q) => /^#[0-9a-f]{6}$/i.test(q)) && race.teams[id]) race.teams[id].colors = c; });
  return dayRunner(race, yourName());
}
/** @param {App} app @param {Race} race @param {Shared} s @param {{ last: import('./raceScreen.js').LastRun | null }} [rerun] */
function start(app, race, s, rerun) {
  const c = cardOf(s), theirs = `${c.name} ran ${fmtTime(s.t)} for ${ordinal(s.place)}.`, home = () => app.home();
  const note = () => { const t = race.player?.time, d = t == null ? 0 : t - Number(s.t); if (t == null || Math.abs(d) < 0.05) return theirs; return `${theirs} You were ${gapS(Math.abs(d))} ${d < 0 ? 'faster' : 'slower'}.`; };
  runRace(app, { race, mode: 'player', onDone: home, onQuit: home, leave: home, continueLabel: 'Menu', straight: !!rerun, last: rerun?.last,
    again: { same: (last) => start(app, sameRace(race), s, { last }), note } });
}
/** @param {App} app @param {string} id */
export async function sharedRace(app, id) {
  const base = accountBase();
  try {
    if (!base || !/^[0-9a-z]{12}$/.test(id)) throw new HttpError('This race is gone.', 404);
    const x = /** @type {any} */ (await api({ base }, 'GET', `share/${id}`)), s = okShared(x.s);
    if (!s) throw new HttpError('This race is gone.', 404);
    if (s.day === dayOf()) { dailyPage(app); return; }
    const race = s.k === 'run' ? raceOf({ ...x, s }) : null;
    if (race) start(app, race, s); else quickRace(app, courseFor(s.c).track ? { track: s.c } : { course: s.c });
  } catch (e) { app.toast(e instanceof HttpError && e.status === 404 ? 'That race is gone. A shared race is kept for 90 days.' : 'That race can’t be opened right now. Try again.'); }
}
