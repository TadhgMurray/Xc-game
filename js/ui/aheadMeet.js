// A race to come, while the page before it is being read: its course is begun on (render/ahead.js), as the page a quick
// race is set up on does. How wide the start is depends on how many run. A meet's field says it in a career: it is picked
// on a copy of the career (1 to 2 ms), and thrown away once counted.

import { beginRace } from './aheadView.js';
import { aheadOf, stopAhead } from '../render/ahead.js';
import { warmWorkers, workerOn } from '../render/buildPool.js';
import { loadLidar } from '../render/lidar.js';
import { preloadChase } from '../render/scene.js';
import { Race } from '../sim/race.js';
import { courseRating } from '../sim/rating.js';
import { store } from '../util.js';

/** @typedef {{ course: { id: string, track?: unknown }, distance: number, n: number, viewed?: boolean }} Coming the race to come, n running; viewed: its view is begun on already */

/** ms on the page before anything is begun: weeks clicked through cost nothing */ const STAY = 500;
/** and before the course is rated for the start sheet (kept: rating.js), once the rest has been seen to */ const RATE = 2500;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;
/** whether the page of now is still the one shown */
const onPage = () => { const page = document.querySelector('.screen.on')?.firstElementChild; return () => !!page?.isConnected; };

/** @param {{ course: Coming['course'], distance: number, entrants: unknown[] }} o a race all but built @returns {Coming} */
export const coming = ({ course, distance, entrants }) => ({ course, distance, n: entrants.length });
/** What any race over a course needs, on its way. @param {{ id: string }} course */
export function aheadLoad(course) { loadLidar(course.id); preloadChase(); warmWorkers(); }
/** Begin on a race's course now, if it is over country: a track is ready in no time. @param {Coming} o */
export function aheadRace({ course, distance, n }) {
  if (course.track) return;
  aheadLoad(course);
  aheadOf(/** @type {any} */ (course), distance, n);
}
/**
 * Begin on it once the page has been stayed on. @param {() => Coming | null} ask asked then (null: none)
 * @param {() => boolean} [still] whether it is still to come (a page drawn again and again, as a lobby is, knows for itself)
 */
export function aheadSoon(ask, still = onPage()) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!still()) return; // (gone on to another page)
    try {
      const o = ask();
      if (!o) return;
      if (!o.viewed) aheadRace(o);
      if (!o.course.track) timer = setTimeout(() => { if (still()) courseRating(/** @type {any} */ (o.course), o.distance); }, RATE);
    } catch (e) { console.warn('race not begun early', e); }
  }, STAY);
}
/**
 * @template C @param {C} c the career, left as it is @param {(copy: C) => { course: { id: string }, distance: number,
 *   entrants: unknown[] }} setup the race it would run now @param {string} [mode] what you do in it (raceScreen.js)
 */
export function aheadMeet(c, setup, mode = 'player') {
  const still = onPage();
  aheadSoon(() => {
    const o = setup(structuredClone(c));
    if (/** @type {Coming['course']} */ (o.course).track || !workerOn() || store.get('harrier.viewPick') === 'side') return coming(o);
    // (its whole view, made for a race of the copy's: the real one looks the same, and takes it)
    aheadLoad(o.course);
    beginRace({ course: /** @type {any} */ (o.course), D: o.distance, n: o.entrants.length }, () => new Race(/** @type {any} */ (o)), still, mode);
    return { ...coming(o), viewed: true };
  });
}
/** the race is on: it makes the rest itself */
export function leaveMeet() { clearTimeout(timer); stopAhead(); }
