// A time trial in the middle of the week, to settle who races: for a place in the seven, or in an event. Once a week. They run it on tired
// legs or fresh ones, it takes something out of them, and whoever is left out has at least had a go. It's one more look at each (seen.js).

import { RNG, clamp, hashStr } from '../util.js';
import { inOrder } from './seen.js';
import { shape5k } from './workouts.js';
import { freshness } from './training.js';
import { timeAt } from './tfTeam.js';
import { markAt, evLevel } from './tfMeets.js';
import { estimate } from './trackEstimate.js';
import { ovr } from '../sim/athlete.js';
import { isBetter } from '../data/marks.js';

/** @typedef {{ key: string, ev: number | 'xc', rows: { id: string, v: number }[], spots: number }} Trial ev 'xc': 3000 m for the seven; rows: the best first; spots: how many places it was for */
/** @typedef {{ tier: 'hs' | 'college' | 'pro', sex: 'M' | 'F', seed: number, season: number, wi: number, part?: string, roster: any[], lineup?: string[], tt?: Trial | null }} Team */
/** 3000 m against 5000, as times go */
const K3 = (3 / 5) ** 1.06;
/** @param {Team} d */
const keyOf = (d) => `${d.season}:${d.part ?? 'xc'}:${d.wi}`;
/** This week's, if there was one. @param {Team} d */
export const trialNow = (d) => (d.tt?.key === keyOf(d) ? d.tt : null);
/** @param {Team} d @param {any} a */
const fit = (d, a) => !a.injury && !(a.rs && a.rs === d.season);
/** The ones on the bubble: the last two of the seven and the next three. @param {Team} d @returns {{ in: any[], out: any[] }} */
export function bubble(d) {
  const at = (/** @type {string} */ id) => d.roster.find((a) => a.id === id), seven = inOrder(/** @type {any} */ (d), (d.lineup ?? []).map(at).filter((a) => a && fit(d, a)));
  return { in: seven.slice(-2), out: inOrder(/** @type {any} */ (d), d.roster.filter((a) => fit(d, a) && !d.lineup?.includes(a.id))).slice(0, 3) };
}
/** Run it. @param {Team} d @param {string[]} ids @param {number | 'xc'} [ev] @param {number} [spots] @returns {Trial | null} */
export function runTrial(d, ids, ev = 'xc', spots = 2) {
  const R = ids.flatMap((id) => { const a = d.roster.find((x) => x.id === id); return a && fit(d, a) ? [a] : []; });
  if (trialNow(d) || R.length < 2) return null;
  const rng = new RNG(hashStr(`${d.seed}:${keyOf(d)}:trial:${ev}`));
  const rows = R.map((a) => {
    let v;
    if (ev === 'xc') v = shape5k(a) * K3 * (1 - freshness(a) * 0.5) * (1 + rng.normal(0, 0.011));
    else if (a.g && a.g !== 'dist') v = markAt(ev, d.sex, evLevel({ id: a.id, sex: a.sex, tf: a.tf, a: a.a }, ev) + rng.normal(0, 1.8) - a.fatigue, d.tier);
    else if (a.g) v = timeAt(ev, d.sex, ovr(a.a) + rng.normal(0, 1.8) - a.fatigue, d.tier);
    else v = (estimate(/** @type {any} */ (d), Number(ev), a) ?? 0) * (1.012 - freshness(a) * 0.5) * (1 + rng.normal(0, 0.009)); // (alone, nobody to chase)
    return { id: a.id, v: +v.toFixed(ev === 'xc' ? 1 : 2) };
  }).sort((x, y) => (ev === 'xc' ? x.v - y.v : isBetter(ev, x.v, y.v) ? -1 : 1));
  const had = new Set(d.lineup ?? []);
  rows.forEach(({ id }, i) => {
    const a = R.find((x) => x.id === id), won = i < spots;
    a.tried = Math.min(8, (a.tried ?? 0) + 1); a.fatigue = clamp(a.fatigue + 0.11, 0, 1.6);
    a.morale = +clamp(a.morale + (won ? (ev === 'xc' && !had.has(id) ? 0.05 : 0.01) : ev === 'xc' && had.has(id) ? -0.05 : -0.01), 0.1, 1).toFixed(3);
    if (a.pers === 'racer') a.buy = +clamp(a.buy + 0.02, 0.05, 1).toFixed(3);
    if (a.pers === 'worrier') a.morale = +clamp(a.morale - 0.02, 0.1, 1).toFixed(3);
    if (ev === 'xc' && a.est) a.est = +(a.est * 0.6 + (rows[i].v / K3) * 0.4).toFixed(1);
  });
  return d.tt = { key: keyOf(d), ev, rows, spots };
}
/** Put the first ones in, for the ones who were behind them. @param {Team} d @returns {boolean} */
export function takeFirst(d) {
  const t = trialNow(d);
  if (!t || t.ev !== 'xc' || !d.lineup) return false;
  const ran = new Set(t.rows.map((r) => r.id)), keep = d.lineup.filter((id) => !ran.has(id)), room = 7 - keep.length;
  d.lineup = [...keep, ...t.rows.slice(0, room).map((r) => r.id)];
  return true;
}
