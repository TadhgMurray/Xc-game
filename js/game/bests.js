// Performance ratings on a career's results: the rating stored with each history entry,
// season and career bests by rating, and ratings for results saved before there were any.
// The model itself is in js/sim/rating.js.

import { rate, rateRace, usualDay, flatText } from '../sim/rating.js';
import { courseById, eventName, xcDist } from '../data/courses.js';
import { fmtTime } from '../util.js';

// what a history entry keeps: points, the flat-track 5000 m, the equivalent event and
// time, the course factor and the day's conditions factor. est: conditions not known
// (a result from before ratings, rated on the course's usual day).
export function compact(rt, est = false) {
  if (!rt) return null;
  const o = { pts: rt.pts, t5: rt.t5, flat: rt.flat, ev: rt.ev, k: rt.k, day: rt.day };
  if (est) o.est = 1;
  return o;
}

// the rating of one runner in a finished race (ratings for the whole field are worked out
// once per race and kept on it)
export function ratingOf(race, runner) {
  if (!race || !runner || !runner.time) return null;
  try {
    if (!race._ratings && race.done) race._ratings = rateRace(race);
    const rr = race._ratings || rateRace(race);
    return compact(rr?.by.get(runner.ath.id));
  } catch (e) { console.warn('rating', e); return null; }
}

// Saves from before ratings: rate every finished result on the course's usual day (the
// wind and the day's temperature weren't kept). Never throws.
export function rateHistory(history, sex) {
  if (!Array.isArray(history)) return 0;
  let n = 0;
  for (const h of history) {
    if (!h || h.rating || !(h.time > 0) || !h.dist) continue;
    try {
      const course = courseById(h.course) || (h.track ? courseById('drake') : null);
      if (!course) continue;
      const rt = rate(h.time, { course, D: h.dist, ev: h.event, sex: sex === 'F' ? 'F' : 'M', day: usualDay(course), div: h.tier === 'pro' ? (sex === 'F' ? 'proW' : 'proM') : null });
      if (rt) { h.rating = compact(rt, true); n++; }
    } catch (e) { console.warn('rating history', e); }
  }
  return n;
}

// where a result was run, in words: "Holmdel Park 5K" or "Hayward Field 1500 m"
export function whereText(h) {
  const venue = h.venue || courseById(h.course)?.name || '';
  return `${venue} ${h.track ? eventName(h.event || h.dist) : xcDist(Math.round(h.dist))}`.trim();
}

// The best rated results: this season's best, the career best and the top `n`.
export function bests(c, n = 5) {
  const rated = (c?.history || []).filter((h) => h && h.place && h.rating && h.rating.pts != null);
  const by = (a, b) => b.rating.pts - a.rating.pts || a.s - b.s;
  const all = [...rated].sort(by);
  const season = rated.filter((h) => h.s === c.season).sort(by)[0] || null;
  return { career: all[0] || null, season, top: all.slice(0, n), count: rated.length };
}

// Lines for the results of a race just recorded: the rating, what it's worth, and whether
// it's a season or career best. `entry` is already in c.history or about to be.
export function ratingLines(c, entry) {
  const rt = entry?.rating;
  if (!rt) return [];
  return [`Rating ${rt.pts}: worth ${flatText(rt)} on a flat track. ${bestNote(c, rt.pts, entry.s ?? c.season, entry).t}`.trim()];
}

// How a rating sits against the rest of a career: { t, k } with k 'good' for a best.
export function bestNote(c, pts, season = c.season, self = null) {
  const others = (c?.history || []).filter((h) => h && h !== self && h.place && h.rating);
  const best = others.reduce((m, h) => Math.max(m, h.rating.pts), -1);
  const sBest = others.filter((h) => h.s === season).reduce((m, h) => Math.max(m, h.rating.pts), -1);
  if (!others.length) return { t: 'Your first rated race.', k: '' };
  if (pts > best) return { t: `A career-best rating, up from ${best}.`, k: 'good' };
  if (pts > sBest) return { t: sBest >= 0 ? `Your best rating this season, up from ${sBest}. Career best: ${best}.` : `Your first rated race this season. Career best: ${best}.`, k: sBest >= 0 ? 'good' : '' };
  return { t: `Season best ${sBest}, career best ${best}.`, k: '' };
}

export const ptsText = (rt) => (rt ? String(rt.pts) : '—');
export const fmtFlat = (rt) => (rt ? `${fmtTime(rt.flat, rt.ev < 3000 ? 1 : 0)} for ${eventName(rt.ev)}` : '');

// A season's best result: the best run by performance rating, which weighs the level of the
// meet (12th at state beats 4th at a small opener), then the place against the field size
// for results without a rating.
export function bestResult(rows) {
  const done = (rows || []).filter((h) => h && h.place);
  const pts = (h) => h.rating?.pts ?? -1;
  return done.sort((x, y) => pts(y) - pts(x) || x.place / x.of - y.place / y.of)[0] || null;
}
