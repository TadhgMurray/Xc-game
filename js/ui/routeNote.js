// What a course page says of a race's way about the course: whose map it follows, that it is the game's own, or that no map of
// that distance was traced (sim/route.js has the routes).

import { xcDist } from '../data/courses.js';
import { ROUTES } from '../data/routes.js';
import { realRace, routed } from '../sim/route.js';

/** @typedef {import('../sim/types.js').Course} Course */

/** whether any race here has its own real route @param {Course} c */
export const hasRoutes = (c) => !!ROUTES[c.id];

/** whether the lap as traced is itself the race of D meters @param {Course} c @param {number} D */
export const isLap = (c, D) => !!c.source && !hasRoutes(c) && Math.abs(D / c.lap - 1) < 0.015;

/** One line on the way a race of D meters goes; none where the lap as traced is that race. @param {Course} c @param {number} D */
export function routeNote(c, D) {
  const real = c.track ? undefined : realRace(c, D);
  if (!real) return untraced(c, [D]);
  const far = R1((routed(c, D).route?.m ?? D) / D - 1);
  const len = far ? `, ${Math.abs(far)}% ${far < 0 ? 'short' : 'long'} on the map` : '';
  if (typeof real.ours === 'string') return `${real.ours}, so this route is our own${len}: ${real.by}.`;
  if (real.ours) return `We know of no ${xcDist(D)} race here, so this route is our own${len}: ${real.by}.`;
  return `The real ${xcDist(D)} route${len}. Source: ${real.by}.`;
}
/** percent, where it is more than 2 @param {number} x */
const R1 = (x) => (Math.abs(x) > 0.02 ? Math.round(x * 100) : 0);

/** The races of those that no map was traced for, in one line. @param {Course} c @param {number[]} Ds */
export function untraced(c, Ds) {
  const L = c.track || c.own ? [] : Ds.filter((D) => !realRace(c, D) && !isLap(c, D)), names = L.map((D) => xcDist(D));
  if (!L.length) return '';
  const all = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0], past = L.some((D) => D > c.lap), short = L.some((D) => D <= c.lap);
  const way = past && short ? 'laps, or the end of one, up to the finish' : past ? 'laps up to the finish' : 'the end of the lap';
  return `No traced map of the ${all}, so ${L.length > 1 ? 'they run' : 'it runs'} ${way}.`;
}
