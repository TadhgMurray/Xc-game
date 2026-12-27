// The way and the ground of a race to come, made a piece at a time before the race is (Race makes them itself, all at once, where
// they aren't there: route.js and plan.js keep what they've made, and it takes them from there). For the race behind the menu.

import { startOf } from './startWidth.js';
import { Track } from './track.js';
import { routedSteps } from './route.js';
import { buildPlan } from './plan.js';

/** @param {import('./types.js').Course} course over country @param {number} D @param {number} n how many run @returns {Generator<void, void>} */
export function* wayAhead(course, D, n) {
  if (course.track) return;
  const way = yield* routedSteps(course, D), startWidth = startOf(n);
  yield;
  // (a race of more than a lap has its one lap's plan under it)
  if (D > way.lap) { const once = new Track(way, Math.floor(way.lap), { startWidth }); yield; buildPlan(way, once); yield; }
  const tr = new Track(way, D, { startWidth });
  yield;
  buildPlan(way, tr);
  yield;
}
