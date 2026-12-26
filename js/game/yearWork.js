// What a pro works on for the year, asked once a winter from 26: a trade, one way of racing for another, worth about
// nothing over a season as a whole, so it's about the courses you race. Kept in the save as `work` (the season, and what).
import { clamp } from '../util.js';
import { courseById, courseStats } from '../data/courses.js';
import { note } from './career.js';
import { proChoices } from './schedule.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Attrs} Attrs */
/** @typedef {'lap' | 'hills' | 'soft' | 'hold' | 'none'} Work */
/** @typedef {{ label: string, d: Partial<Attrs>, sub: string }} WorkDef */
export const FROM_AGE = 26, HOLD_AGE = 30;
/** how much of a year's lost endurance holding on saves, of about 1.1: set so 200 careers that always chose it came out level, and again when Kick came to count for more */
export const HOLD = 0.36;
/** @type {Record<Work, WorkDef>} */
export const WORK = {
  lap: { label: 'The last lap', d: { kck: 3, spd: 3, hil: -1.9 }, sub: 'Kick +3, Speed +3, Hills −1.9' },
  hills: { label: 'Hills', d: { hil: 3, mud: -3 }, sub: 'Hills +3, Terrain −3' },
  soft: { label: 'Soft ground', d: { mud: 3, hil: -2.8 }, sub: 'Terrain +3, Hills −2.8' },
  hold: { label: 'Hold what you have', d: { spd: -2, kck: -2, mud: -1 }, sub: 'Endurance drops about 0.4 less this year. Speed −2, Kick −2, Terrain −1' },
  none: { label: 'A bit of everything', d: {}, sub: 'No change' },
};
/** What there is to choose from. @param {Career} c @returns {Work[]} */
export const worksOf = (c) => ['lap', 'hills', c.ath.age >= HOLD_AGE && c.last !== c.season && c.ath.age < 35 ? 'hold' : 'soft', 'none'];

/** Is it time to ask, as a winter begins? A career of your own only. @param {Career} c */
export const askWork = (c) => c.tier === 'pro' && !c.mp && !c.phase && c.part !== 'track' && !(c.wi > 0) && c.ath.age >= FROM_AGE && c.work?.s !== c.season;
/** Make the trade, once a season. @param {Career} c @param {string} k */
export function startWork(c, k) {
  const w = worksOf(c).find((x) => x === k);
  if (!w || !askWork(c)) return false;
  c.work = { s: c.season, k: w };
  const { d, label, sub } = WORK[w], a = c.ath.a, ks = /** @type {(keyof Attrs)[]} */ (Object.keys(d));
  // (near the top there's less to gain, so there's less to give up)
  const f = Math.min(1, ...ks.filter((x) => Number(d[x]) > 0).map((x) => clamp((99 - a[x]) / Number(d[x]), 0, 1)));
  for (const x of ks) a[x] = clamp(a[x] + Number(d[x]) * f, 1, 99);
  if (w !== 'none') note(c, w === 'hold' ? `This year you hold what you have. ${sub}.` : `This year you work on ${label[0].toLowerCase() + label.slice(1)}. ${sub}.`, 'good');
  return true;
}
/**
 * What a course asks for most, from its climbing and its mud (a race there run with each trade, 24 runners a course: mud this
 * deep is the only place Terrain wins, and hills only tell on firmer ground, for the field cuts a soft course up).
 * @param {string} id @returns {Exclude<Work, 'hold'>}
 */
export function suits(id) {
  const k = courseById(id);
  if (!k) return 'none';
  const up = courseStats(k).perKm, mud = k.mud;
  if (mud >= 0.9) return 'soft';
  if ((up >= 10 && mud <= 0.15) || (up >= 20 && mud <= 0.5)) return 'hills';
  return up <= 12 && mud <= 0.35 ? 'lap' : 'none';
}
/** This winter's races, the ones you can choose among too, and what each asks for. @param {Career} c @returns {{ week: number, meet: string, k: Exclude<Work, 'hold'> }[]} */
export function winterCourses(c) {
  const open = proChoices(c.season);
  return c.sched.flatMap((e) => (open[e.week] ? Object.values(open[e.week]) : [e]).flatMap((x) => (x.type === 'meet' ? [{ week: e.week, meet: x.meet.name, k: suits(x.meet.course) }] : [])));
}
/** The end of the year: what holding on saved. @param {Career} c @param {number} before endurance before the summer took its share */
export function workEnd(c, before) {
  if (c.tier !== 'pro' || c.work?.s !== c.season || c.work.k !== 'hold') return;
  if (c.ath.a.end < before) c.ath.a.end = Math.min(before, c.ath.a.end + HOLD);
}
