// The year's big choices (coach mode), out of the one budget (upgrades.js funds): a flight to a big invitational, an
// altitude camp, a better trainer for the year. There's time and money for two of them. A high school's budget is a few thousand
// dollars, from the school and the parents who run the booster club, and its choices are smaller.

import { clamp } from '../util.js';
import { farMeet } from './schedule.js';
import { hsRegion } from './regions.js';
import * as SF from './staff.js';
import * as PC from './proClub.js';

/** @typedef {import('./manager.js').Dynasty} Team */
/** @typedef {'away' | 'camp' | 'physio'} Pick */
/** @typedef {{ s: number, picks: string[], camp?: number }} Year camp: weeks of it left */

/** @type {Record<Pick, Record<import('./manager.js').DTier, { cost: number, label: string, sub: string }>>} */
const CHOICES = {
  away: { hs: { cost: 2.5, label: 'Fly to a big invitational', sub: 'A stronger race in week 5. Everyone wants to go' }, college: { cost: 18, label: 'Fly to a big invitational', sub: 'A strong race in week 5. Recruits notice' },
    pro: { cost: 45, label: 'Travel to Europe in June', sub: 'Two fast races on the track that take everyone' } },
  camp: { hs: { cost: 2, label: 'Two weeks in the mountains', sub: 'Training does more for two weeks' }, college: { cost: 30, label: 'Altitude camp', sub: 'Three weeks in Flagstaff. Training does more' },
    pro: { cost: 50, label: 'Altitude camp in St. Moritz', sub: 'Four weeks. Training does more' } },
  physio: { hs: { cost: 1.5, label: 'A better trainer', sub: 'A physical therapist twice a week, all year' }, college: { cost: 24, label: 'A better trainer', sub: 'A specialist all year. Fewer and shorter injuries' },
    pro: { cost: 40, label: 'A better physical therapist', sub: 'A specialist all year. Fewer and shorter injuries' } },
};
export const PICKS = /** @type {Pick[]} */ (['away', 'camp', 'physio']);
/** how many in a year */
export const MOST = 2;
/** weeks of camp, and how much more training does in one */
const CAMP = { hs: [2, 0.15], college: [3, 0.18], pro: [4, 0.18] };

/** @param {Team} d @returns {Year} */
export const yearOf = (d) => (d.year?.s === d.season ? d.year : { s: d.season, picks: [] });
/** What the camp does to a week. @param {Team} d */
export const yearMods = (d) => (yearOf(d).camp ? { dev: CAMP[d.tier][1], mood: 0.01 } : { dev: 0, mood: 0 });

/** The week the trip would take: a training week early in the cross country season, still ahead. @param {Team} d */
function awayWeek(d) {
  if ((d.part ?? 'xc') !== 'xc') return -1;
  const at = d.sched.findIndex((e, i) => i > d.wi && e.type === 'train' && e.week === 5);
  return at >= 0 ? at : d.sched.findIndex((e, i) => i > d.wi && e.type === 'train' && e.week === 3);
}
/** A big meet in another part of the country that isn't on the calendar already. @param {Team} d */
export function awayMeet(d) {
  const on = new Set(d.sched.map((e) => (e.type === 'meet' ? e.meet.course : '')));
  for (let k = 0; k < 8; k++) { const m = farMeet(hsRegion(d.region) ?? 'Northeast', d.season + k); if (!on.has(m.course)) return m; }
  return farMeet(d.region, d.season);
}
/** Each of the three: its price, and why it can't be had now ('' when it can). @param {Team} d @param {number} cash */
export function choices(d, cash) {
  const y = yearOf(d);
  return PICKS.map((k) => {
    const c = CHOICES[k][d.tier], on = y.picks.includes(k);
    const no = on ? 'Booked' : y.picks.length >= MOST ? 'No time for a third' : d.phase !== 'season' ? 'Once the season starts' : k === 'away' && (d.tier === 'pro' ? !PC.europeAhead(d) : awayWeek(d) < 0) ? 'Too late this year' : cash < c.cost ? 'Not enough money' : '';
    return { k, ...c, on, no };
  });
}
/** Book one. @param {Team} d @param {string} key @param {{ cash: number }} f @returns {string} the notebook's line ('' if it can't be) */
export function book(d, key, f) {
  const c = choices(d, f.cash).find((x) => x.k === key);
  if (!c || c.no) return '';
  const y = { ...yearOf(d), picks: [...yearOf(d).picks, c.k] };
  f.cash = SF.tidy(f.cash - c.cost); d.year = y;
  if (c.k === 'camp') { y.camp = CAMP[d.tier][0]; return `${c.label}, ${y.camp} weeks. You leave on Monday.`; }
  if (c.k === 'away' && d.tier !== 'pro') {
    const at = awayWeek(d), { guest: _, ...m } = awayMeet(d);
    d.sched[at] = { week: d.sched[at].week, type: 'meet', meet: /** @type {import('./manager.js').DMeet} */ (/** @type {unknown} */ ({ ...m, key: 'away', nTeams: 20 })) };
    return `You booked the ${m.name}, week ${d.sched[at].week}.`;
  }
  if (c.k === 'away' && d.part === 'outdoor') PC.trackYear(d, d.sched);
  return c.k === 'physio' ? 'A specialist starts on Monday.' : 'The flights to Europe are booked.';
}
/** A week goes by. @param {Team} d @returns {{ t: string, k?: string }[]} */
export function campWeek(d) {
  const y = d.year;
  if (y?.s !== d.season || !y.camp) return [];
  y.camp--;
  return [y.camp ? { t: 'A good week of training up high.', k: 'good' } : { t: 'The camp is over. Everyone is fitter and glad to be home.', k: 'good' }];
}
/** After the trip's race: recruits heard about it, and those who went liked it. @param {Team} d @param {string} key the meet's @param {number | null} place the team's */
export function afterAway(d, key, place) {
  if (key !== 'away') return [];
  for (const id of d.lineup) { const a = d.roster.find((x) => x.id === id); if (a) a.buy = +clamp(a.buy + 0.03, 0.05, 1).toFixed(3); }
  if (d.tier !== 'college') return [];
  const lift = place && place <= 5 ? 0.06 : 0.025;
  for (const p of d.prospects ?? []) if (!p.committed && !p.gone) p.interest = clamp((p.interest ?? 0) + lift, 0, 0.97);
  return [{ t: place && place <= 5 ? 'A few recruits texted you about the race.' : 'Some recruits were watching.', k: 'good' }];
}
/** A high school's year: what comes in, and where from. @param {Team} d @param {{ goal: boolean, srank: number }} o @returns {[string, number][]} */
export function schoolMoney(d, { goal, srank }) {
  /** @type {[string, number][]} */
  const why = [['The school', 2], ['Booster club', SF.tidy(1.5 + clamp(d.prestige - 40, 0, 55) * 0.05)]];
  if (goal) why.push(['Season goal met', 1.5]);
  if (srank && srank <= 8) why.push(['A good year at State', srank <= 3 ? 2 : 1]);
  return why;
}
