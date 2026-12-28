// How far a cross country race may go: every distance its course is raced over, whoever is running it.

import { DIVISIONS, raceDistance } from '../data/courses.js';
import { ROUTES } from '../data/routes.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').DivKey} DivKey */

/** every distance a course is raced over, shortest first: each division's, and each it has a real route for @param {Course} course @returns {number[]} */
export const distancesOf = (course) => (course.track ? [] : [...new Set([...Object.keys(DIVISIONS).map((d) => raceDistance(course, /** @type {DivKey} */ (d))), ...Object.keys(ROUTES[course.id]?.races ?? {}).map(Number)])].filter((m) => m > 0).sort((a, b) => a - b));
/** How far a race goes: the distance picked, where the course is run over it, or else the division's own. @param {Course} course @param {DivKey} div @param {number | null} [dist] */
export const pickedDistance = (course, div, dist) => (dist && distancesOf(course).includes(dist) ? dist : raceDistance(course, div));
