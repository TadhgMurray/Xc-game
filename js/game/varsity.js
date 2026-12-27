// A slow high school runner's four years: the JV race until they make the seven, the day they make it, and each whole minute
// they get under for 5K. A runner who starts at 21:00 was last with varsity every race of freshman year.
import { fmtTime, ordinal } from '../util.js';
import * as K from './career.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Meet} Meet
 * @typedef {import('./career.js').XcResult} XcResult */
/** the best of a team, who race varsity */
export const SEVEN = 7;
/** how much slower a JV field is than varsity's (points of a team's level), how much further apart, and how slow its slowest can be */
export const JV_FIELD = { M: { level: -20, wide: 1.7, floor: 3 }, F: { level: -27, wide: 1.9, floor: 1 } };

/** the meets with a JV race: the ones that lead nowhere (a round of State doesn't have one) */
const JV_MEETS = ['dual', 'invite', 'big', 'conf'];

/** where you'd be on your own team, on speed @param {Career} c */
export function teamSpot(c) {
  const me = K.flat5k(c.ath);
  return 1 + c.mates.filter((m) => !m.injury && K.flat5k(m) < me).length;
}
/** Is this meet's JV race yours? In high school, outside the seven, at a meet that leads nowhere: State is run with varsity.
 * @param {Career} c @param {Meet} meet */
export const inJv = (c, meet) => c.tier === 'hs' && !c.mp && !meet.track && !meet.guest && !meet.qualify && JV_MEETS.includes(meet.key) && teamSpot(c) > SEVEN;
/** @param {Meet} meet @param {boolean} [jv] */
export const raceName = (meet, jv) => (jv ? `${meet.name}, JV race` : meet.name);
/** who runs it for you: those outside the seven @param {Career} c */
export const jvTeam = (c) => [c.ath, ...c.mates.filter((m) => !m.injury).sort((x, y) => K.flat5k(x) - K.flat5k(y)).slice(SEVEN, SEVEN + 6)];

/** The first varsity race of a runner who has raced JV, once. @param {Career} c @param {number | null} spot on the team today
 * @returns {string | null} */
export function madeSeven(c, spot) {
  if (c.seven || c.tier !== 'hs' || !c.history.some((h) => h.jv) || teamSpot(c) > SEVEN) return null;
  c.seven = c.season;
  return `You made the seven.${spot ? ` ${ordinal(spot)} on the team today.` : ''}`;
}

/** @typedef {{ m: number, time: number, year: number, s: number }} Minute under m:00, and the time that did it */
/** a high school 5K, cross country or track @param {Career['history'][number]} h */
const is5k = (h) => h.tier === 'hs' && h.dist === 5000 && !h.relay && !!h.place && Number(h.time) > 0;
/** The whole minutes got under for 5K in high school since the first one raced, first to last. @param {Career} c @returns {Minute[]} */
export function minutes(c) {
  const out = /** @type {Minute[]} */ ([]);
  let best = 0;
  for (const h of c.history) {
    if (!is5k(h)) continue;
    const time = Number(h.time);
    if (best) for (let m = Math.ceil(best / 60) - 1; time < m * 60; m--) out.push({ m, time, year: h.year, s: h.s });
    best = best ? Math.min(best, time) : time;
  }
  return out;
}
/** your best 5K, and the minute after it @param {Career} c */
export function nextMinute(c) {
  const best = Math.min(...c.history.filter(is5k).map((h) => Number(h.time)));
  if (!Number.isFinite(best)) return null;
  const m = Math.ceil(best / 60) - 1;
  return { m, away: best - m * 60 };
}
/** said of the race just put in the history, if it got under one @param {Career} c @returns {string | null} */
export function minuteLine(c) {
  const h = c.history.at(-1);
  if (!h || !is5k(h)) return null;
  const all = minutes(c), was = minutes({ ...c, history: c.history.slice(0, -1) }).length;
  return all.length > was ? `Under ${fmtTime(all[all.length - 1].m * 60, 0)} for 5K for the first time.` : null;
}
