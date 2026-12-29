// The running of a program (coach mode), for manager.js in one place: the year begins and ends, a week goes by, a race is run.
// The staff (staff.js), the year's budget (upgrades.js, budget.js), the director's goals (director.js) and the inbox (inbox.js).

import { RNG, hashStr } from '../util.js';
import * as UP from './upgrades.js';
import * as SF from './staff.js';
import * as BG from './budget.js';
import * as DR from './director.js';
import * as IN from './inbox.js';
import * as PC from './proClub.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./inbox.js').Line} Line @typedef {import('./inbox.js').Ctx} Ctx */

/** A new season: the goals for it, and the letter that comes with them. @param {Team} d @param {Ctx} ctx */
export function yearStart(d, ctx) {
  if (d.within) return;
  if (d.year && d.year.s !== d.season) d.year = undefined;
  DR.newYear(d, ctx, d.tier === 'pro' ? PC.yearAims(d) : undefined);
  IN.boxOf(d).list = [];
  IN.yearLetter(d);
}
/** The season is over: a high school's money, the director's verdict, and the staff's pay for the next year. College money comes in with the
 * school's year (manager.js). @param {Team} d @param {{ met: boolean, srank: number }} rev @returns {Line[]} */
export function yearEnd(d, rev) {
  if (d.within) return [];
  const f = UP.funds(d);
  if (d.tier === 'hs') {
    const why = BG.schoolMoney(d, { goal: rev.met, srank: rev.srank }), sum = SF.tidy(why.reduce((n, x) => n + x[1], 0));
    f.cash = SF.tidy(f.cash + sum); f.in = { s: d.season, sum, why };
  }
  const out = [...DR.settle(d, rev.met, f), ...SF.newYear(d, f)];
  IN.boxOf(d).list = [];
  return out;
}
/** A week's training is done: the trainer's work, a week of camp, and who got hurt. @param {Team} d @param {{ injuries: unknown[], quit: unknown[] }} rep @returns {Line[]} */
export function week(d, rep) { DR.bossWeek(d, rep); return [...SF.trainerWeek(d), ...BG.campWeek(d)]; }
/** A new week: the inbox. @param {Team} d @param {{ summer: boolean, busy: boolean, meet: string | null }} o @returns {Line[]} */
export function newWeek(d, o) {
  const w = d.sched.at(d.wi)?.week ?? 0;
  return IN.mailWeek(d, { ...o, on: d.phase === 'season' && d.roster.length > (d.tier === 'pro' ? 2 : 6), mid: !d.within && !o.summer && ((d.part ?? 'xc') !== 'xc' || w >= 7) });
}
/** A freshman class: how many more turn out, and how much faster they are, for who coaches the middle school. @param {Team} d */
export const turnout = (d) => ({ n: d.tier === 'hs' ? Math.round(SF.worth(d, 'crowd')) : 0, up: d.tier === 'hs' ? SF.worth(d, 'gym') : 0 });
/** A coach they believe in stays through a bad year, and one they don't is gone after another. @param {Team} d @param {boolean} fired @param {boolean} met */
export const sacked = (d, fired, met) => (fired && !DR.shielded(d)) || DR.fedUp(d, met);
/** Moving on: what stays behind. */
export const LEFT = { staff: undefined, staffOff: undefined, year: undefined, boss: undefined, inbox: undefined, sc: undefined, rc: undefined };
/** @param {Team} d @param {string} salt */
export const luck = (d, salt) => new RNG(hashStr(`${d.seed}:${d.season}:${d.part ?? 'xc'}:${d.wi}:${salt}`));
