// A few looks at the recruits before you make your offers, for the coaches of the sprints, jumps, throws and the whole team (tfCoach.js). Their
// marks are on the list already: a look says how much is left in them. Or a look goes on a small meet, where there may be somebody nobody lists.

import { RNG, clamp, hashStr } from '../util.js';

/** @typedef {import('./tfCoach.js').TfTeam} TfTeam @typedef {import('./tfCoach.js').Prospect} Prospect */

/** looks a class, for one group and for a whole team @param {TfTeam} d */
const most = (d) => (d.job === 'head' ? 6 : 4);
/** @param {TfTeam} d */
export const looksLeft = (d) => Math.max(0, most(d) - (d.looked?.s === d.season ? d.looked.n : 0));
/** @param {TfTeam} d */
function spend(d) { d.looked = { s: d.season, n: most(d) - looksLeft(d) + 1 }; }
/** @param {number} level @param {number} pot */
export const starsFrom = (level, pot) => clamp(Math.round((level + pot * 0.4 - 75) / 4.5), 1, 5);
/** How good they look: by their marks alone, until you've seen them. @param {Prospect} p */
export const starsSeen = (p) => (p.seen ? p.stars : starsFrom(p.level, p.level + 12));
/** What you know, once you've been. @param {Prospect} p */
export function noteOf(p) {
  if (!p.seen) return '';
  const n = p.pot - p.level;
  return `${n >= 17 ? 'A lot left in them' : n >= 12 ? 'More to come' : n >= 8 ? 'Some left' : 'Close to all there is'}${p.hid ? '. Your find' : ''}`;
}
/** Go and watch one. They like that you came. @param {TfTeam} d @param {string} id */
export function look(d, id) {
  const p = d.prospects?.find((x) => x.id === id);
  if (!p || p.seen || p.state !== 'open' || !looksLeft(d)) return false;
  spend(d); p.seen = true; p.want = clamp(p.want + 14, 3, 97);
  return true;
}
/** A small meet: maybe somebody nobody lists. @param {TfTeam} d @param {(rng: RNG, id: string) => Prospect} make @returns {Prospect | null} */
export function smallMeet(d, make) {
  if (!looksLeft(d)) return null;
  spend(d);
  const n = d.looked?.n ?? 0, rng = new RNG(hashStr(`${d.seed}:${d.season}:${n}:small`));
  if (!rng.chance(0.35)) return null;
  const p = make(rng, `p${d.season}-h${n}`);
  p.pot = clamp(p.level + rng.int(10, 20), 40, 97);
  Object.assign(p, { stars: starsFrom(p.level, p.pot), seen: true, hid: true, want: clamp(p.want + 6, 3, 97) });
  d.prospects = [p, ...d.prospects ?? []];
  return p;
}
