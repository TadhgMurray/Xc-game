// The week of a meet, in a career or coaching: while its page is being read, the meet's course is begun on
// (render/ahead.js), as the page a quick race is set up on does. How wide the start is depends on how many run, which
// only the meet's field says: it is picked on a copy of the career (1 to 2 ms), and thrown away once counted.

import { aheadOf, stopAhead } from '../render/ahead.js';
import { warmWorkers } from '../render/buildPool.js';
import { loadLidar } from '../render/lidar.js';
import { preloadChase } from '../render/scene.js';
import { courseRating } from '../sim/rating.js';

/** ms on the page before anything is begun: weeks clicked through cost nothing */ const STAY = 500;
/** and before the course is rated for the start sheet (kept: rating.js), once the rest has been seen to */ const RATE = 2500;
/** @type {ReturnType<typeof setTimeout> | undefined} */ let timer;

/**
 * @template C @param {C} c the career, left as it is @param {(copy: C) => { course: { id: string }, distance: number,
 *   entrants: unknown[] }} setup the race it would run now
 */
export function aheadMeet(c, setup) {
  clearTimeout(timer);
  const page = document.querySelector('.screen.on')?.firstElementChild;
  timer = setTimeout(() => {
    if (!page?.isConnected) return; // (gone on to another page)
    try {
      const { course, distance, entrants } = setup(structuredClone(c));
      loadLidar(course.id); preloadChase(); warmWorkers();
      aheadOf(/** @type {any} */ (course), distance, entrants.length);
      timer = setTimeout(() => { if (page.isConnected) courseRating(/** @type {any} */ (course), distance); }, RATE);
    } catch (e) { console.warn('meet not begun early', e); }
  }, STAY);
}
/** the week goes on: the race makes the rest itself */
export function leaveMeet() { clearTimeout(timer); stopAhead(); }
