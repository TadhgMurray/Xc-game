// How far a runner has come: the ratings a season began with, against now; and high school or college from the first year to the last.

import { flat5k } from './career.js';
import { seasonGains, equiv } from './workouts.js';
import { estimate } from './trackEstimate.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('../sim/types.js').Ratings} Ratings */
/** @typedef {'xc' | 'indoor' | 'outdoor'} Part */
/** @typedef {{ ev: number, flat?: boolean, from: number, to: number, raced: boolean }} Better a time in the first year and in the last; raced: both run in races */
/** @typedef {{ s: number, year: number, wins: number, races: number, big: number | null, conf: number | null, t5: number | null }} Year big: the place at State, or at nationals in college */

/** The part of the season a career is in. @param {Career} c @returns {Part} */
export const partNow = (c) => (c.part !== 'track' ? 'xc' : c.track?.season === 'indoor' ? 'indoor' : 'outdoor');

/** A part of a season begins: its ratings are kept, for its last page. (A coach's runners don't have one.) @param {Career} c */
export function markStart(c) {
  if (c.coached || c.grp) return;
  const a = /** @type {Ratings} */ (Object.fromEntries(Object.entries(c.ath.a).map(([k, v]) => [k, +v.toFixed(1)])));
  c.began = { ...c.began, [`${c.season}:${partNow(c)}`]: a };
}

/**
 * The ratings this part of the season began with. A save from before they were kept: what training has added since is taken off.
 * @param {Career} c @returns {Ratings | null}
 */
export function startOf(c) {
  const kept = c.began?.[`${c.season}:${partNow(c)}`];
  if (kept) return kept;
  if (c.part === 'track') return null; // (indoors and outdoors are counted as one there)
  const by = seasonGains(c), all = Object.entries(by);
  return all.length ? /** @type {Ratings} */ (Object.fromEntries(Object.entries(c.ath.a).map(([k, v]) => [k, v - (by[k]?.total ?? 0)]))) : null;
}
/** A flat 5K in week 1 and now, null when nobody knows. @param {Career} c */
export function seasonFar(c) {
  const a = startOf(c);
  return a ? { from: flat5k({ ...c.ath, a }), to: flat5k(c.ath), a } : null;
}

/** @param {Career} c @param {'hs' | 'college'} tier */
const ran = (c, tier) => c.history.filter((h) => h.tier === tier && h.place && !h.relay);
/** Each year of high school or college. @param {Career} c @param {'hs' | 'college'} tier @returns {Year[]} */
export function yearsOf(c, tier) {
  const all = ran(c, tier), out = /** @type {Year[]} */ ([]);
  for (const s of [...new Set(all.map((h) => h.s))].sort((a, b) => a - b)) {
    const H = all.filter((h) => h.s === s), at = (/** @type {string} */ key) => H.filter((h) => (c.grp ? h.key === `t${key}` : !h.track && h.key === key)).sort((x, y) => Number(x.place) - Number(y.place))[0]?.place ?? null;
    const t = H.flatMap((h) => (h.rating?.t5 ? [h.rating.t5] : []));
    out.push({ s, year: H[0].year, races: H.length, wins: H.filter((h) => h.place === 1).length, big: at(tier === 'hs' ? 'state' : c.grp ? 'ncaa' : 'nationals'), conf: at('conf'), t5: t.length ? Math.min(...t) : null });
  }
  return out;
}
/** The year to point at: the best place at the big meet, or the fastest where nobody got there. @param {Year[]} years @returns {Year | undefined} */
export const bestYear = (years) => [...years].filter((y) => y.big).sort((a, b) => Number(a.big) - Number(b.big))[0]
  ?? [...years].filter((y) => y.t5).sort((a, b) => Number(a.t5) - Number(b.t5))[0];

const EVENTS = { hs: [3200, 1600, 800], college: [1500, 5000, 10000] };
/**
 * Times in the first year and the last. A race's own where both years have one; otherwise what a trial would give, by the ratings then
 * and now (or by the flat 5K, in a save that didn't keep them).
 * @param {Career} c @param {'hs' | 'college'} tier @returns {Better[]}
 */
export function timesOf(c, tier) {
  const years = yearsOf(c, tier), a = years[0], b = years.at(-1), all = ran(c, tier), out = /** @type {Better[]} */ ([]);
  if (!a || !b || a === b) return out;
  if (tier === 'hs' && a.t5 && b.t5) out.push({ ev: 5000, flat: true, from: a.t5, to: b.t5, raced: true });
  const was = c.began?.[`${a.s}:xc`], best = (/** @type {number} */ s, /** @type {number} */ ev) => { const l = all.filter((h) => h.s === s && h.track && h.event === ev && h.time).map((h) => Number(h.time)); return l.length ? Math.min(...l) : null; };
  for (const ev of EVENTS[tier]) {
    const x = best(a.s, ev), y = best(b.s, ev);
    let from = x, to = y;
    if (!x || !y) {
      from = was ? estimate({ ...c, tier }, ev, { ...c.ath, a: was }) : a.t5 && ev >= 1500 ? equiv(c.ath, a.t5, ev) : null;
      to = was ? estimate({ ...c, tier }, ev) : b.t5 && ev >= 1500 ? equiv(c.ath, b.t5, ev) : null;
    }
    if (from && to) out.push({ ev, from, to, raced: !!(x && y) });
  }
  return out;
}
