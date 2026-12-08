// Performance ratings on a career's results: the rating kept with each history entry, season and
// career bests, and ratings for results saved before there were any. The model is js/sim/rating.js.

import { rate, rateRace, usualDay, flatText } from '../sim/rating.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { fmtTime } from '../util.js';

/** @typedef {import('./f2types.js').Rating} Rating */
/** @typedef {import('./f2types.js').HistoryEntry} HistoryEntry */
/** @typedef {HistoryEntry & { place: number, rating: Rating }} RatedEntry */
/** @typedef {{ history?: HistoryEntry[], season: number }} RatedCareer */

/**
 * What a history entry keeps of a rating. est: rated on the course's usual day (conditions not kept).
 * @param {Rating | null | undefined} rt
 * @param {boolean} [est]
 * @returns {Rating | null}
 */
function compact(rt, est = false) {
  if (!rt) return null;
  const { pts, t5, flat, ev, k, day } = rt;
  return est ? { pts, t5, flat, ev, k, day, est: 1 } : { pts, t5, flat, ev, k, day };
}

/**
 * One runner's rating in a finished race (the field's ratings are worked out once and kept on it).
 * @param {import('./f2types.js').Race} race
 * @param {import('./f2types.js').Runner} runner
 * @returns {Rating | null}
 */
export function ratingOf(race, runner) {
  if (!runner.time) return null;
  try {
    if (!race._ratings && race.done) race._ratings = rateRace(race);
    return compact((race._ratings ?? rateRace(race))?.by.get(runner.ath.id));
  } catch (e) { console.warn('rating', e); return null; }
}

/** @type {Record<'M' | 'F', import('../sim/types.js').DivKey>} */
const PRO_DIV = { M: 'proM', F: 'proW' };
/**
 * Saves from before ratings: rate each finished result on the course's usual day. Never throws.
 * @param {HistoryEntry[]} history
 * @param {'M' | 'F'} sex
 * @returns {number} how many were rated
 */
export function rateHistory(history, sex) {
  let n = 0;
  for (const h of history) {
    const time = h.time ?? 0;
    if (h.rating || h.relay || !(time > 0) || !h.dist) continue;
    try {
      const course = courseById(h.course) ?? (h.track ? courseById('drake') : null);
      if (!course) continue;
      const div = h.tier === 'pro' ? PRO_DIV[sex] : null;
      // a relay's key rates as its leg distance, as no event code does
      const ev = typeof h.event === 'number' ? h.event : undefined;
      const rt = rate(time, { course, D: h.dist, ev, sex, day: usualDay(course), div });
      if (rt) { h.rating = compact(rt, true); n++; }
    } catch (e) { console.warn('rating history', e); }
  }
  return n;
}

/**
 * Where a result was run: "Holmdel Park 5K" or "Hayward Field 1500 m".
 * @param {HistoryEntry} h
 */
export function whereText(h) {
  const venue = h.venue ?? courseById(h.course)?.name ?? '';
  return `${venue} ${h.track ? eventName(h.event) : xcDist(Math.round(h.dist))}`.trim();
}

/**
 * @param {RatedCareer} c
 * @returns {RatedEntry[]}
 */
const rated = (c) => /** @type {RatedEntry[]} */ ((c.history ?? []).filter((h) => h.place && h.rating));
/** @param {RatedEntry} a @param {RatedEntry} b */
const byPts = (a, b) => b.rating.pts - a.rating.pts || a.s - b.s;

/**
 * The best rated results: this season's, the career's and the top `n`.
 * @param {RatedCareer} c
 * @param {number} [n]
 */
export function bests(c, n = 5) {
  const all = rated(c).sort(byPts);
  return { career: all[0] ?? null, season: all.find((h) => h.s === c.season) ?? null, top: all.slice(0, n),
    count: all.length };
}

/**
 * Result lines for a race just recorded: the rating, its worth, and whether it's a best.
 * @param {RatedCareer} c
 * @param {HistoryEntry} entry already in c.history or about to be
 * @returns {string[]}
 */
export function ratingLines(c, entry) {
  const rt = entry.rating;
  if (!rt) return [];
  return [`Rating ${rt.pts}: worth ${flatText(rt)} on a flat track. ${bestNote(c, rt.pts, entry.s, entry).t}`.trim()];
}

/**
 * How a rating sits against the rest of a career; k 'good' for a best.
 * @param {RatedCareer} c
 * @param {number} pts
 * @param {number} [season]
 * @param {HistoryEntry | null} [self]
 * @returns {{ t: string, k: '' | 'good' }}
 */
export function bestNote(c, pts, season = c.season, self = null) {
  const others = rated(c).filter((h) => h !== self);
  if (!others.length) return { t: 'Your first rated race.', k: '' };
  /** @param {RatedEntry[]} l */
  const top = (l) => l.reduce((m, h) => Math.max(m, h.rating.pts), -1);
  const best = top(others), sBest = top(others.filter((h) => h.s === season));
  if (pts > best) return { t: `A career-best rating, up from ${best}.`, k: 'good' };
  if (pts <= sBest) return { t: `Season best ${sBest}, career best ${best}.`, k: '' };
  return sBest >= 0 ? { t: `Season best rating, up from ${sBest}.`, k: 'good' }
    : { t: 'First rated race this season.', k: '' };
}

/** @param {Rating | null | undefined} rt */
export const fmtFlat = (rt) => (rt ? `${fmtTime(rt.flat, rt.ev < 3000 ? 1 : 0)} for ${eventName(rt.ev)}` : '');

/**
 * A season's best result: by rating (which weighs the level of the meet), then by place against
 * the field for results without one.
 * @template {{ place?: number | null, of: number, rating?: Rating | null }} T
 * @param {T[]} rows
 * @returns {T | null}
 */
export function bestResult(rows) {
  /** @param {T} h */
  const pts = (h) => h.rating?.pts ?? -1;
  /** @param {T} h */
  const frac = (h) => (h.place ?? 0) / h.of;
  return rows.filter((h) => h.place).sort((x, y) => pts(y) - pts(x) || frac(x) - frac(y))[0] ?? null;
}
