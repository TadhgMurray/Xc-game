// What is said of a made course in a list: how far the race is, its laps, its climb, and what its times are kept under. The same in the game and on
// the server, which works it out from the course itself and takes nobody's word for it.

import { clamp } from '../util.js';
import { courseOf, heightOf, lineOf, placeAt, raceOf } from './ownCourse.js';
import { raceIn } from './boards.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** race: what its times are kept under; laps: 0 for one from place to place; up: all of the race's climb (m)
 * @typedef {{ race: string, name: string, D: number, laps: number, up: number }} Facts */

/** @param {OwnDoc} doc one that can be raced (ownCheck.js) @returns {Facts} */
export function factsOf(doc) {
  const c = courseOf(doc), l = /** @type {import('./ownCourse.js').Line} */ (lineOf(doc)), r = /** @type {NonNullable<ReturnType<typeof raceOf>>} */ (raceOf(doc));
  const z = heightOf(doc), n = clamp(Math.round(l.len / 10), 20, 600);
  let up = 0, was = NaN;
  for (let i = 0; i <= n; i++) { const [x, y] = placeAt(l, l.loop && i === n ? 0 : (i / n) * l.len), h = z(x, y); if (h > was) up += h - was; was = h; }
  return { race: raceIn(c.id), name: doc.name, D: r.D, laps: doc.loop ? Math.round(r.laps * 10) / 10 : 0, up: Math.round(up * r.laps) };
}

/** the lengths a list can be asked for, and up to where each goes (m): every course is in one */
export const LENGTHS = [{ k: '3', t: '3K', to: 4000 }, { k: '5', t: '5K', to: 6500 }, { k: '8', t: '8K', to: 9000 }, { k: '10', t: '10K', to: Infinity }];
/** @param {number} D @param {string} k one of LENGTHS, or anything else for all */
export function ofLength(D, k) { const i = LENGTHS.findIndex((x) => x.k === k); return i < 0 || (D < LENGTHS[i].to && D >= (LENGTHS[i - 1]?.to ?? 0)); }
/** what may be wrong with one, as it is reported */
export const WRONGS = ['A bad name', 'It can\'t be raced', 'It isn\'t theirs', 'Something else'];
/** how a list is put in order @type {Record<string, (a: { plays: number, likes: number, at: number }, b: { plays: number, likes: number, at: number }) => number>} */
export const SORTS = { popular: (a, b) => b.plays + 3 * b.likes - a.plays - 3 * a.likes || b.at - a.at, new: (a, b) => b.at - a.at, liked: (a, b) => b.likes - a.likes || b.plays - a.plays || b.at - a.at };
