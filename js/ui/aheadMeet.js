// A race to come, while the page before it is being read: its course is begun on (render/ahead.js), as the page a quick
// race is set up on does. How wide the start is depends on how many run. A meet's field says it in a career: it is picked
// on a copy of the career (1 to 2 ms), and thrown away once counted.

import { seasonDay } from '../render/seasons.js';
import { beginRace, dropRested, farNow, restsOver, viewEarly } from './aheadView.js';
import { aheadOf, stopAhead } from '../render/ahead.js';
import { hourOfSetup } from '../data/hours.js';
import { warmWorkers } from '../render/buildPool.js';
import { leavesSoon } from '../render/leafFile.js';
import { loadLidar } from '../render/lidar.js';
import { preloadChase } from '../render/scene.js';
import { Race } from '../sim/race.js';
import { courseRating } from '../sim/rating.js';
import { dropAhead, viewAhead, viewLoad } from './viewHand.js';

/** @typedef {{ course: { id: string, track?: unknown }, distance: number, n: number, hour?: import('../data/hours.js').Hour, wx?: import('../data/climate.js').WxKind | null, solo?: boolean, viewed?: boolean }} Coming the race to come,
 * n running; solo: you alone at the keys, on a screen of your own (whoever else is in it); viewed: its view is begun on already */

/** ms on the page before anything is begun: weeks clicked through cost nothing */ const STAY = 500;
/** and before the course is rated for the start sheet (kept: rating.js), once the rest has been seen to */ const RATE = 2500;
/** ms after a replay is closed, until the browser has its memory back */ const FREED = 8000;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
/** the last asked for, asked for again @type {(() => void) | null} */ let asked = null;
/** whether the page of now is still the one shown */
const onPage = () => { const page = document.querySelector('.screen.on')?.firstElementChild; return () => !!page?.isConnected; };

/** @param {{ course: Coming['course'], distance: number, entrants: unknown[], divKey?: string, meetName?: string, hour?: Coming['hour'] | 'random', seed?: number, forecast?: import('../sim/types.js').Forecast | null }} o a race all but built @returns {Coming} */
export const coming = (o) => ({ course: o.course, distance: o.distance, n: o.entrants.length, hour: hourOfSetup(o), wx: seasonDay(o.course, o.forecast) });
/** What any race over a course needs, on its way. @param {{ id: string }} course @param {boolean} [solo] yours alone: fetched where it'll be drawn */
export function aheadLoad(course, solo) {
  if (solo && viewLoad(course.id, onPage(), farNow())) return;
  loadLidar(course.id); preloadChase(); warmWorkers(); void leavesSoon();
}
/** Begin on a race's course now, if it is over country: a track is ready in no time. @param {Coming} o @param {() => boolean} [still] whether it is still to come */
export function aheadRace({ course, distance, n, solo, hour, wx }, still = onPage()) {
  if (course.track) return;
  if (restsOver(course, distance, n, hour, wx)) return; // (the last race's view, still here, is its)
  dropRested(true);
  if (solo && viewAhead(/** @type {any} */ (course), distance, n, still, hour, wx)) { stopAhead(); return; } // (made where it'll be drawn)
  dropAhead(); aheadLoad(course);
  aheadOf(/** @type {any} */ (course), distance, n, hour, wx);
}
/**
 * Begin on it once the page has been stayed on. @param {() => Coming | null} ask asked then (null: none)
 * @param {() => boolean} [still] whether it is still to come (a page drawn again and again, as a lobby is, knows for itself)
 * @param {number} [wait] ms
 */
export function aheadSoon(ask, still = onPage(), wait = STAY) {
  clearTimeout(timer);
  asked = () => { aheadSoon(ask, still, FREED); };
  timer = setTimeout(() => {
    if (!still()) return; // (gone on to another page)
    try {
      const o = ask();
      if (!o) return;
      if (!o.viewed) aheadRace(o, still);
      if (!o.course.track) timer = setTimeout(() => { if (still()) courseRating(/** @type {any} */ (o.course), o.distance); }, RATE);
    } catch (e) { console.warn('race not begun early', e); }
  }, wait);
}
/**
 * @template C @param {C} c the career, left as it is @param {(copy: C) => { course: { id: string }, distance: number,
 *   entrants: unknown[] }} setup the race it would run now @param {string} [mode] what you do in it (raceScreen.js)
 */
export function aheadMeet(c, setup, mode = 'player') {
  const still = onPage();
  aheadSoon(() => {
    const o = setup(structuredClone(c));
    if (!viewEarly(o.course)) return { ...coming(o), solo: mode === 'player' };
    // (its whole view, made for a race of the copy's: the real one looks the same, and takes it)
    aheadLoad(o.course, mode === 'player');
    beginRace({ course: /** @type {any} */ (o.course), D: o.distance, n: o.entrants.length }, () => new Race(/** @type {any} */ (o)), still, mode);
    return { ...coming(o), viewed: true };
  });
}
/** the race is on: it makes the rest itself */
export function leaveMeet() { clearTimeout(timer); asked = null; stopAhead(); }
/** A replay is opened over the page: its view and the next race's, begun on a worker, held a good 100 MB between them. The worker is
 * let go of. @returns {() => void} the replay closed again: the race begun on again, if it is still to come */
export function holdAhead() {
  const again = asked;
  clearTimeout(timer); dropAhead();
  return () => { if (again && again === asked) again(); };
}
