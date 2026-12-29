// A pro's winter: which races to accept, a contract that asks for something by spring, and what the money goes on.
// Only a runner's own career has one (`c.pro`, made by newWinter as each cross country season starts): shared, team and
// coached careers, and a save in the middle of a winter from before this, go on as they were.
import { ordinal } from '../util.js';
import { courseById, eventIn } from '../data/courses.js';
import { ensureBody, liftEnd, recoverBody } from './training.js';
import { proChoices } from './schedule.js';
import { proOffer, joinClub, note, formSeconds } from './career.js';
import { toPro } from './followers.js';
import { clubById, clubFor } from './clubs.js';

/** @typedef {import('./career.js').Career} Career @typedef {import('./career.js').Meet} Meet */
/** @typedef {'camp' | 'therapy' | 'early'} Buy @typedef {'strong' | 'weak' | 'home'} Pick */
/**
 * @typedef {{ met: boolean, how: string, lvl: number, pick: 'go' | 'stay', prizes: { t: string, d: number }[], left: number, club?: string, track?: string }} WinterEnd
 *   `lvl`: the contract offered for next winter (0 none), by `club` (yours, or one that has a contract like that).
 *   `track`: what the track season did for it, once that's over.
 *   `pick`: sign it, or stay on this one (when it grew)
 * @typedef {{ s: number, lvl: number, saved: number, picks: Record<string, Pick>, buy: Buy[], set?: boolean, med: number, end?: WinterEnd | null }} Winter
 *   `saved`: from the winters before. `med`: physical therapy paid week by week
 */

/** The contracts, by step (0: none, and a part-time job). */
export const CONTRACTS = [
  { pay: 0, us: true, abroad: 10, wants: 'Make the US team at the trials, or finish in the top 10 abroad, and a club will offer you one. A US team or a Diamond League podium on the track does it too.' },
  { pay: 15000, us: true, abroad: 20, wants: 'Make the US team at the trials, or finish in the top 20 abroad.' },
  { pay: 35000, us: true, abroad: 10, wants: 'Make the US team at the trials, or finish in the top 10 abroad.' },
  { pay: 70000, us: true, worlds: 20, wants: 'Make the US team at the trials, and finish in the top 20 at the World Championships.' },
];
export const LIVING = 12000;
/** @type {Record<Buy, { cost: number, label: string, short: string, sub: string }>} */
export const BUYS = {
  camp: { cost: 15000, label: 'Altitude camp in Flagstaff', short: 'camp', sub: 'Three weeks before the season. Endurance +0.6, and a tired first week.' },
  therapy: { cost: 7500, label: 'Physical therapy all winter', short: 'therapy', sub: 'Your legs recover a little faster every week, and sore spots settle sooner.' },
  early: { cost: 5000, label: 'Fly out early', short: 'early flights', sub: 'No tired legs from the trips abroad.' },
};
const BUY_KEYS = /** @type {Buy[]} */ (Object.keys(BUYS));
/** @type {Record<string, number[]>} prize money by place */
const PURSE = {
  strong: [5000, 3000, 2000, 1500, 1200, 1000, 800, 700, 600, 500],
  weak: [2000, 1200, 800, 600, 500, 400, 300, 200, 150, 100],
  home: [800, 500, 300, 200, 100],
  trials: [3000, 2000, 1500, 1000, 800, 600, 400, 300, 200, 100],
  worlds: [30000, 15000, 10000, 7000, 5000, 3000, 2500, 2000, 1500, 1000],
};
// what a week or a race does to you
export const TUNE = {
  job: 0.035, trip: 0.05, camp: 0.6, campTired: 0.12, therapy: 0.012, unload: 0.3,
  prep: /** @type {Record<string, number>} */ ({ strong: 0.5, weak: 0.2, home: 0.4 }), hard: 0.06, // (`hard`: a strong race takes more out of you)
};

/** @param {number} n */
export const usd = (n) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;
/** This winter, if it's being run this way. @param {Career} c @returns {Winter | null} */
export const winter = (c) => (c.pro && c.tier === 'pro' && !c.mp && c.pro.s === c.season ? c.pro : null);
const racing = (/** @type {Career} */ c) => (c.part === 'track' ? null : winter(c));
/** Its two pages are still to come. @param {Career} c */
export const pending = (c) => { const w = racing(c); return !!w && !w.set && c.wi === 0; };
/** @param {Meet | null | undefined} m */
const abroad = (m) => !!m && courseById(m.course)?.country !== 'USA';
/** @param {Career} c */
const meets = (c) => c.sched.flatMap((e) => (e.type === 'meet' ? [e.meet] : []));


/** A new winter, as its season starts. @param {Career} c @returns {boolean} whether it has pages to show */
export function newWinter(c) {
  if (c.tier !== 'pro' || c.mp || c.part === 'track' || c.phase) return false;
  if (c.pro?.s !== c.season) {
    const old = c.pro ?? null, end = old?.end;
    let lvl = old ? old.lvl : proOffer(c).step;
    if (end && end.pick !== 'stay') {
      const to = end.lvl && end.club ? clubById(end.club) : null;
      lvl = end.lvl;
      if (to && to.id !== c.team.id) joinClub(c, to);
    }
    /** @type {Winter} */
    const w = { s: c.season, lvl, saved: (end ? end.left : old?.saved ?? 0) + toPro(c, lvl, !old), picks: { 2: 'strong', 4: 'strong' }, buy: [], med: 0 };
    c.pro = w;
    for (const k of old?.buy ?? []) if (canBuy(c, k)) w.buy.push(k); // (last winter's, marked again if you can pay for them)
  }
  return pending(c);
}

/** How much a college result says to a club: how big the meet was, less for every place down. @type {Record<string, number>} */
const WEIGHS = { nationals: 100, tncaa: 100, incaa: 100, regional: 70, tregional: 70, conf: 60, tconf: 60, iconf: 55 };
/** What a college place is worth: a title at nationals over one at the home opener. @param {{ key: string, place?: number | null }} h */
const weigh = (h) => (WEIGHS[h.key] ?? 40) - 12 * Math.log2(Number(h.place));
/** The best college result of one season. @param {Career} c @param {number} s */
export const bestOfSeason = (c, s) => c.history.filter((h) => h.s === s && h.tier === 'college' && Number(h.place) > 0)
  .sort((a, b) => weigh(b) - weigh(a))[0] ?? null;
/** The three college results a club would look at first, one a meet a season. @param {Career} c */
export function bestCollege(c) {
  const seen = new Set();
  return c.history.filter((h) => h.tier === 'college' && Number(h.place) > 0).sort((a, b) => weigh(b) - weigh(a) || b.s - a.s)
    .filter((h) => { const k = `${h.key}:${h.s}`; return seen.has(k) ? false : seen.add(k); }).slice(0, 3);
}

// --- the money ------------------------------------------------------------------
/** @param {Career} c what there is to spend: savings, and the contract less a winter's living (a job pays for that without one) */
export function toSpend(c) {
  const w = winter(c);
  return w ? w.saved + (w.lvl ? CONTRACTS[w.lvl].pay - LIVING : 0) : 0;
}
/** @param {Winter} w */
const spent = (w) => w.buy.reduce((s, k) => s + BUYS[k].cost, 0) + w.med;
/** What's left before any prize money. @param {Career} c */
export const left = (c) => { const w = winter(c); return w ? toSpend(c) - spent(w) : 0; };
/** @param {Career} c @param {Buy} k */
export const canBuy = (c, k) => { const w = winter(c); return !!w && (w.buy.includes(k) || left(c) >= BUYS[k].cost); };
/** @param {Career} c @param {string} k */
export function toggleBuy(c, k) {
  const w = winter(c), b = BUY_KEYS.find((x) => x === k);
  if (!w || w.set || !b) return false;
  if (w.buy.includes(b)) w.buy = w.buy.filter((x) => x !== b);
  else if (canBuy(c, b)) w.buy.push(b);
  else return false;
  return true;
}
/** The prize money so far. @param {Career} c @returns {{ t: string, d: number }[]} */
export function prizes(c) {
  const all = meets(c);
  return c.history.flatMap((h) => {
    if (h.s !== c.season || h.track || !h.place) return [];
    const kind = PURSE[h.key] ? h.key : all.find((m) => m.key === h.key)?.purse ?? 'strong', d = PURSE[kind]?.[h.place - 1] ?? 0;
    return d ? [{ t: `${h.meet}, ${ordinal(h.place)}`, d }] : [];
  });
}
const sum = (/** @type {{ d: number }[]} */ l) => l.reduce((s, x) => s + x.d, 0);
/** A week of physical therapy for an injury: what it costs you. @param {Career} c */
export function therapyCost(c) {
  const w = winter(c);
  if (!w) return null;
  if (w.set && !w.end && w.buy.includes('therapy')) return { text: 'already paid for this winter', cash: 0, morale: 0.01, fat: 0 };
  const cost = w.lvl ? 225 : 450, have = w.end ? w.end.left : left(c) + sum(prizes(c));
  if (have < cost) return { text: 'extra shifts at your job, so more tired', cash: 0, morale: 0.03, fat: 0.04 };
  return w.lvl ? { text: '$450 a week, half paid by your club', cash: cost, morale: 0.01, fat: 0 } : { text: '$450 a week', cash: cost, morale: 0.04, fat: 0 };
}
/** @param {Career} c @param {number} cash */
export function pay(c, cash) {
  const w = winter(c);
  if (!w || !cash) return;
  if (w.end) w.end.left -= cash; else w.med += cash;
}

// --- the races ------------------------------------------------------------------
/** @param {Career} c */
export const choices = (c) => proChoices(c.season);
/** @param {Career} c @param {string} week @param {string} k */
export function pickRace(c, week, k) {
  const w = winter(c);
  if (!w || w.set || !(week in w.picks) || (k !== 'strong' && k !== 'weak' && k !== 'home')) return false;
  w.picks[week] = k;
  return true;
}
/** Both pages done: the calendar, the camp, and the season starts. @param {Career} c */
export function startWinter(c) {
  const w = winter(c), all = choices(c);
  if (!w || w.set) return false;
  w.set = true;
  c.sched = c.sched.map((e) => all[e.week]?.[w.picks[e.week]] ?? e);
  if (w.buy.includes('camp')) {
    liftEnd(c.ath, TUNE.camp); c.ath.fatigue += TUNE.campTired;
    note(c, `Three weeks at altitude in Flagstaff: Endurance +${TUNE.camp}, and tired legs.`, 'good');
  }
  return true;
}
/** Would the trip to this race leave your legs tired? @param {Career} c @param {Meet | null | undefined} m */
const tiring = (c, m) => { const w = racing(c); return !!w?.set && !w.buy.includes('early') && abroad(m); };
/** The week, after its training: a job, a flight, therapy. @param {Career} c @param {Meet | null} meet the race you go to this week */
export function lifeWeek(c, meet) {
  const w = racing(c), a = c.ath;
  if (!w?.set) return;
  if (!w.lvl) a.fatigue += TUNE.job;
  if (tiring(c, meet)) a.fatigue += TUNE.trip;
  if (w.buy.includes('therapy')) { a.fatigue -= TUNE.therapy; ensureBody(a); recoverBody(a, TUNE.unload); }
}
/** After a race: what the trip cost, and what a race like that did for you. @param {Career} c @param {Meet} meet @param {number} D @returns {string[]} */
export function raced(c, meet, D) {
  const w = racing(c);
  if (!w?.set) return [];
  liftEnd(c.ath, TUNE.prep[meet.purse ?? ''] ?? 0);
  if (meet.purse === 'strong') c.ath.fatigue += TUNE.hard;
  const out = [];
  if (meet.purse === 'strong') out.push('A race that hard brings you on: Endurance up a little.');
  if (tiring(c, meet)) out.push(`Tired legs from the flight cost you about ${formSeconds(TUNE.trip * 0.0315, D, c.sex, c.tier)} s.`);
  return out;
}

// --- the contract ----------------------------------------------------------------
/** The club with next winter's offer. @param {Career} c */
export const nextClub = (c) => clubById(winter(c)?.end?.club ?? '') ?? c.team;
/** What you've done of what they want. @param {Career} c */
export function progress(c) {
  const w = winter(c), K = CONTRACTS[w?.lvl ?? 0], rows = c.history.filter((h) => h.s === c.season && !h.track && !!h.place), all = meets(c);
  const us = !!c.qual.trials;
  const best = [...rows].filter((h) => h.key !== 'worlds' && abroad(all.find((m) => m.key === h.key))).sort((x, y) => Number(x.place) - Number(y.place))[0];
  const wc = rows.find((h) => h.key === 'worlds'), trials = rows.find((h) => h.key === 'trials');
  const met = K.worlds ? us && Number(wc?.place ?? 999) <= K.worlds : us || Number(best?.place ?? 999) <= (K.abroad ?? 0);
  const said = [
    trials ? `${ordinal(Number(trials.place))} at the trials${us ? ', and on the US team' : ''}` : '',
    best ? `${ordinal(Number(best.place))} in your best race abroad` : '', wc ? `${ordinal(Number(wc.place))} at the World Championships` : '',
  ].filter(Boolean);
  return { met, us, how: said.length ? `You were ${said.join(', ')}.` : '' };
}
/** The cross country season is over: the contract and the money, once. @param {Career} c */
export function settle(c) {
  const w = racing(c);
  if (!w?.set || w.end) return;
  const { met, how } = progress(c), won = prizes(c), step = met ? 1 : -1;
  const lvl = Math.max(0, Math.min(CONTRACTS.length - 1, w.lvl + step));
  w.end = { met, how, lvl, pick: 'go', prizes: won, left: left(c) + sum(won), ...(lvl ? { club: clubFor(c, lvl).id } : {}) };
}
/** The podiums that count with a club: the Diamond League's. */
const DIAMOND = ['tpre', 'tbislett', 'tnyc', 'tmonaco', 'tzurich'];
/** The best of this season's track, as a club sees it: a US team, indoors or out, or a Diamond League podium. '' without one. @param {Career} c */
export function trackCase(c) {
  const made = c.trophies.find((t) => t.s === c.season && t.track && /^US team/.test(t.label));
  if (made) return `You made the ${made.label.replace(/^(US team[^,]*), /, '$1 in the ')}.`;
  const h = c.history.filter((x) => x.s === c.season && x.tier === 'pro' && x.track && DIAMOND.includes(x.key) && !!x.place && x.place <= 3).sort((a, b) => Number(a.place) - Number(b.place))[0];
  return h?.track ? `You were ${ordinal(Number(h.place))} in the ${eventIn(h.event)} at the ${h.meet}.` : '';
}
/** The track season is over: a US team or a podium brings what the winter would have, a step up. It doesn't add to a winter that did. @param {Career} c */
export function settleTrack(c) {
  const w = winter(c), e = w?.end, how = e && !e.track ? trackCase(c) : '';
  if (!w || !e || !how) return;
  e.track = how;
  const lvl = Math.min(CONTRACTS.length - 1, w.lvl + 1);
  if (lvl <= e.lvl) return;
  Object.assign(e, { lvl, pick: 'go', club: clubFor(c, lvl).id });
  note(c, `${how} ${nextClub(c).name} offers ${usd(CONTRACTS[lvl].pay)} for next winter.`, 'good');
}
/** Sign for more, or stay where you are. @param {Career} c @param {string} k */
export function answerOffer(c, k) {
  const e = winter(c)?.end, w = winter(c);
  if (!e || !w?.lvl || e.lvl <= w.lvl || (k !== 'go' && k !== 'stay')) return false;
  e.pick = k;
  return true;
}
