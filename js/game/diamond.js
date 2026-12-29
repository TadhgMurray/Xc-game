// The Diamond League asks for a time: a pro who hasn't run it goes to smaller meets at home until they have. A runner's own career only;
// shared, team and coached ones keep the summer they have, the same for everyone in it.

import { fmtTime } from '../util.js';
import { MILE, SC3000, runAs } from '../data/events.js';
import { eventIn } from '../data/courses.js';
import { trackSchedule, seasonEvents, meetEvents, ensureTrack } from './track.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Meet} Meet @typedef {import('./career.js').SchedEntry} SchedEntry */

/** What gets you in, by event: about the slowest season's bests on those start lines (an estimate: a meeting asks who it likes). @type {Record<string, Partial<Record<number, number>>>} */
export const ENTRY = {
  M: { 800: 106, 1500: 216, [MILE]: 233.5, 3000: 463, [SC3000]: 508, 5000: 795, 10000: 1665 },
  F: { 800: 121.5, 1500: 247, [MILE]: 267.5, 3000: 527, [SC3000]: 577, 5000: 915, 10000: 1890 },
};
const small = { n: 14, teams: 12, lvl: -3, depth: 1, clubs: true, track: true, double: false };
/** Where you race instead, in the week of each: real meets, on a stadium's standard track. @type {Partial<Record<string, Meet>>} */
export const INSTEAD = {
  tpre: { ...small, key: 'tfest', name: 'Track Fest', course: 'arcadia', venue: { name: 'Occidental College', place: 'Los Angeles, California' }, events: [800, 1500, SC3000, 5000] },
  tnyc: { ...small, key: 'tportland', name: 'Portland Track Festival', course: 'drake', venue: { name: 'Griswold Stadium', place: 'Portland, Oregon' }, events: [800, 1500, SC3000, 5000, 10000] },
  tmonaco: { ...small, key: 'tsunset', name: 'Sunset Tour', course: 'arcadia', venue: { name: 'Occidental College', place: 'Los Angeles, California' }, events: [800, 1500, 5000] },
  tzurich: { ...small, key: 'tmiler', name: 'Sir Walter Miler', course: 'drake', venue: { name: 'Meredith College', place: 'Raleigh, North Carolina' }, events: [MILE] },
};
/** Does this career's summer go by it? @param {Career} c */
export const asks = (c) => c.tier === 'pro' && !c.mp && !c.coached && c.part === 'track' && ensureTrack(c).dl === c.season;
/** The best mark you have for an event, this season's or last's, against what gets you in: 1 or less is in. @param {Career} c @param {number[]} evs the event, and what a meet holds for it @param {number} [from] */
function closest(c, evs, from = c.season - 1) {
  /** @type {{ ev: number, time: number, of: number } | null} */
  let best = null;
  for (const h of c.history) {
    const ev = Number(h.track ? h.event : 0), std = ENTRY[c.sex][ev];
    if (!std || !h.time || h.s < from || !evs.some((x) => x === ev || (x === 1500 && ev === MILE) || (x === MILE && ev === 1500))) continue;
    if (!best || h.time / std < best.time / best.of) best = { ev, time: h.time, of: std };
  }
  return best;
}
/** Would this meet have you? @param {Career} c @param {Meet} meet */
export function has(c, meet) {
  return seasonEvents(c).some((ev) => {
    const x = runAs(ev, meetEvents(meet, c.sex)), b = x == null ? null : closest(c, [ev, x]);
    return !!c.qual[`tusa:${ev}`] || (!!b && b.time <= b.of);
  });
}
/** The rest of the summer, as you stand: the Diamond League's meets if you have the time, the smaller ones if not. @param {Career} c @param {number} from the first week to look at */
function lay(c, from) {
  /** @type {SchedEntry[]} */
  const out = c.sched.slice(0, from);
  for (const e of trackSchedule(c).slice(from)) {
    if (e.type !== 'meet' || !e.meet.dl || has(c, e.meet)) { out.push(e); continue; }
    const alt = INSTEAD[e.meet.key], ok = alt && seasonEvents(c).some((ev) => runAs(ev, meetEvents(alt, c.sex)) != null);
    out.push(ok ? { week: e.week, type: 'meet', meet: { ...alt } } : { week: e.week, type: 'train' });
  }
  while (out.length > from && out[out.length - 1].type === 'train') out.pop(); // (nothing left to train for)
  return out;
}
/** Set the summer's meets, as it starts and after each of them. @param {Career} c @param {number} from @returns {string} what to say when a time has just got you in */
export function setSummer(c, from) {
  if (!asks(c)) return '';
  const count = () => c.sched.slice(from).filter((e) => e.type === 'meet' && e.meet.dl).length, was = count();
  c.sched = lay(c, from);
  const to = c.sched.slice(from).find((e) => e.type === 'meet' && e.meet.dl);
  return from && count() > was && to?.type === 'meet' ? `That gets you into the Diamond League. The ${to.meet.name} is next, week ${to.week}.` : '';
}
/** The time you still need and the best you have, in a line; '' once you're in. @param {Career} c */
export function needTime(c) {
  if (!asks(c)) return '';
  const next = trackSchedule(c).find((e, i) => i > c.wi && e.type === 'meet' && e.meet.dl);
  if (next?.type !== 'meet' || has(c, next.meet)) return '';
  const ev = seasonEvents(c)[0], x = runAs(ev, meetEvents(next.meet, c.sex)) ?? ev, b = closest(c, [ev, x]), at = b?.ev ?? (ENTRY[c.sex][ev] ? ev : x);
  return `The Diamond League takes ${fmtTime(ENTRY[c.sex][at] ?? 0, 2)} in the ${eventIn(at)}, this season or last. ${b ? `Your best is ${fmtTime(b.time, 2)}.` : 'You have no time yet.'}`;
}
