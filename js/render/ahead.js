// A course's behind view begun before its race is: while the page a race is set up on is still being filled in, the
// ground is fitted and the jobs that follow from it (how near the course is, the roads and houses, the trees) are given
// to the workers, all in the page's spare time. The race's own view asks for the very same jobs (buildPool.js job: the
// same arguments, number for number) and finds them done or under way; a guess that was wrong is asked for by nobody.

import { WAIT, ahead, dropEarly, restWorkers, workerOn } from './buildPool.js';
import { dropPlanted } from './planted.js';
import { dropBaked } from './bakeCache.js';
import { startOf } from '../sim/startWidth.js';

/** @typedef {import('./chase.js').Course} Course */

let gen = 0, now = '';
/** the page's spare time, or a moment of it where a browser won't say (Safari) @param {(ms: number) => void} f */
const spare = (f) => {
  if (globalThis.requestIdleCallback) globalThis.requestIdleCallback((d) => f(Math.min(8, d.timeRemaining())));
  else if (typeof document !== 'undefined' && document.body) setTimeout(() => f(4), 40);
  else setTimeout(() => f(12), 0); // (on the view's worker, with nothing to hold up: viewWorker.js)
};

/**
 * Begin on a course's ground for a race of D meters with n runners in it (its start is as wide as they need); another
 * course begun is let go. @param {Course} course @param {number} D @param {number} n @param {import('../data/hours.js').Hour} [hour] the light it is run in @param {import('../data/climate.js').WxKind | null} [wx] and the weather, where it is known
 */
export function aheadOf(course, D, n, hour = 'day', wx = null) {
  const key = `${course.id}|${D}|${startOf(n)}|${hour}|${wx ?? ''}`;
  if (key === now || !workerOn()) return;
  stopAhead(); dropEarly(); dropPlanted(); dropBaked(course.id);
  now = key;
  const id = ++gen, live = () => gen === id;
  Promise.all([import('./aheadSteps.js'), import('./picturesAhead.js'), import('./lidar.js')]).then(([{ aheadSteps }, { picturesAhead }, { lidarPending }]) => {
    // (its ground and all that stands on it, the longest to make, then its pictures)
    const all = function* () { yield* aheadSteps(course, D, n, hour, wx); yield* picturesAhead(course, hour, wx); };
    /** @type {Generator<unknown, void> | null} */ let g = null;
    const next = (/** @type {number} */ ms) => {
      if (!live()) return;
      if (lidarPending(course.id)) { setTimeout(() => spare(next), 60); return; }
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        const r = ahead(() => (g ??= all()).next());
        if (r.done) return;
        if (r.value === WAIT) { setTimeout(() => spare(next), 30); return; }
      }
      spare(next);
    };
    spare(next);
  }).catch((e) => { console.warn('course not begun early', e); });
}
/** no more of it: a race is starting, or another course was picked (the jobs begun are kept for the race) */
export function stopAhead() { gen++; now = ''; }
/** nor any use for what was begun: the race is drawn elsewhere (ui/viewHand.js), and its workers held on to all they made it with */
export function letAheadGo() { stopAhead(); dropEarly(); dropPlanted(); dropBaked(''); restWorkers(); }
