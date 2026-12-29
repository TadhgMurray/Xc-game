// Scratches: someone ahead of you is hurt, or runs another event, and the next one in gets the place. A state moves the next finisher up;
// the NCAA's first meet takes the top so many who enter, so its list goes a few places further than it says. The NCAA final doesn't fill
// a place left empty (its technical manual, 2025-26), so nobody gets into that one this way.
// Settled from the save's own numbers and the meet, never at random: the same meet run again has the same scratches.

import { RNG, hashStr } from '../util.js';

/** @typedef {{ seed: number, season: number }} Save */
/** how often one of those through scratches, and a second: my estimate, about one in thirty of them */
const ONE = 0.16, TWO = 0.04;
/** the rounds whose places are left empty @type {string[]} */
const KEPT = ['tregional'];

/** How many of an event's qualifiers scratch before the next round. @param {Save} c @param {string} key the meet they came through @param {number | string} ev */
export function outOf(c, key, ev) {
  if (KEPT.includes(key)) return 0;
  const x = new RNG(hashStr(`scratch:${c.seed}:${c.season}:${key}:${ev}`)).next();
  if (x < TWO) return 2;
  return x < TWO + ONE ? 1 : 0;
}
/** Does a place just outside get in after all? @param {Save} c @param {{ key: string }} meet @param {import('./track.js').Qualify} q @param {number} ev @param {{ place?: number | null, time?: number | null } | undefined} d */
export function movesUp(c, meet, q, ev, d) {
  const top = (typeof q.top === 'object' ? q.top[ev] : q.top) ?? 0, min = q.min?.[ev];
  if (!top || !d?.place || d.place <= top || (min && !(d.time && d.time <= min))) return false;
  return d.place <= top + outOf(c, meet.key, ev);
}
/** Is a place the first one outside: the alternate? @param {import('./track.js').Qualify} q @param {number} ev @param {number} place */
export const alternate = (q, ev, place) => { const top = (typeof q.top === 'object' ? q.top[ev] : q.top) ?? 0; return !!top && place === top + 1; };
/** How many above the line of a college list don't enter: about one in twelve of 48, one or two of an indoor 16 (an estimate). @param {Save} c @param {string} key @param {number | string} ev @param {number} n the list's length */
export function notEntered(c, key, ev, n) {
  const x = new RNG(hashStr(`scratch:${c.seed}:${c.season}:${key}:${ev}`)).next(), most = n / 6;
  return Math.round(x * most);
}

// --- your own ------------------------------------------------------------------------------
/** A race you, or a coach's runner, scratch from this week. `k`: the season, its part and the week. @typedef {{ k: string, out: string[] }} Scratched */
/** @param {{ scr?: Scratched | null }} o @param {string} k @param {string} id */
export const isOut = (o, k, id) => o.scr?.k === k && o.scr.out.includes(id);
/** @param {{ scr?: Scratched | null }} o @param {string} k @param {string} id @param {boolean} on */
export function setOut(o, k, id, on) {
  const rest = (o.scr?.k === k ? o.scr.out : []).filter((x) => x !== id);
  o.scr = { k, out: on ? [...rest, id] : rest };
}
