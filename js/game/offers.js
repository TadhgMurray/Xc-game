// Who wants you as a pro, and on what terms. How good you are and what you've won decide who calls, and your following counts
// too: the better you are the more clubs there are to choose between, each with another kind of deal. Nobody calling isn't the
// end: you run as a semi-pro or an amateur, with a job, and earn a contract by results. Your own career only, on the distance side.
import { clamp, hashStr } from '../util.js';
import { ovr } from '../sim/athlete.js';
import { isTf } from './tfCareer.js';
import { fame } from './followers.js';
import { clubById, clubsFor } from './clubs.js';
import { programById } from './programs.js';

/** @typedef {import('./career.js').Career} Career */
/** @typedef {import('./proLife.js').Buy} Buy */
/** @typedef {'money' | 'care' | 'group' | 'two' | 'bonus'} Kind */
/** A club's offer. lvl: the step of the contract (what they want by spring); pay: a winter; club: its id.
 * @typedef {{ kind: Kind, lvl: number, pay: number, club: string }} Deal */
/** How you live without a contract: a part-time job (semi-pro), a full-time one (an amateur), or on what you've saved.
 * @typedef {'part' | 'full' | 'none'} Job */

/** the contracts' pay by step, before the terms @type {number[]} */
export const BASE = [0, 15000, 35000, 70000];
/** @type {Record<Kind, { t: string, sub: string, pay: number }>} */
export const KINDS = {
  money: { t: 'The most money', sub: 'Nothing else comes with it.', pay: 1.2 },
  care: { t: 'Camp, therapy and flights paid', sub: 'A smaller club. It covers them in your first winter.', pay: 0.65 },
  group: { t: 'A strong training group', sub: 'You train with better runners, and gain a little endurance every week.', pay: 0.85 },
  two: { t: 'Two winters for sure', sub: 'Miss what they want in the first, and the contract stays as it is.', pay: 0.85 },
  bonus: { t: 'Prize money doubled', sub: 'Less to start with. They match whatever you win.', pay: 0.7 },
};
/** the least a contract pays: a winter's living */
const LEAST = 12000;
/** @type {Record<Job, { t: string, sub: string }>} */
export const JOBS = {
  part: { t: 'Semi-pro, a part-time job', sub: 'A club uniform, and $ for every race you show up to. Up to 85 miles a week, and a little more tired.' },
  full: { t: 'Amateur, a full-time job', sub: 'You save $6,000 a winter. Up to 70 miles a week, more tired, and the big races abroad don\'t invite you.' },
  none: { t: 'Live on your savings', sub: 'No job, so all the training you like. It costs $12,000.' },
};
/** the most miles a week a job leaves room for; what it costs in tiredness a week; what's saved in a winter */
export const JOB = { miles: { part: 85, full: 70, none: 999 }, tired: { part: 0.035, full: 0.05, none: 0 }, saves: { part: 0, full: 6000, none: -12000 } };

/** the standing a first contract takes, a semi-pro's place, and how much more each further offer takes */
const BAR = 73, SEMI = 66, MORE = [0, 3, 7, 12, 18];
/** a following this big gets anyone a semi-pro's place */
const SEMI_FANS = 50000;

/** The careers this is for. @param {Career} c */
export const own = (c) => !c.mp && !c.coached && !isTf(c);

/** What a college result says to a club, by the best place there. @param {number} p @param {[number, number][]} l */
const worth = (p, l) => l.find(([to]) => p <= to)?.[1] ?? 0;
/** What you've won: nationals in cross country and on the track. (A Division II title says less than a Division I one.) @param {Career} c */
function results(c) {
  const at = (/** @type {string} */ tier, /** @type {string[]} */ keys) => Math.min(99, ...c.history.filter((h) => h.tier === tier && !h.relay && keys.includes(h.key) && h.place && !(tier === 'college' && c.juco && h.s <= c.juco)).map((h) => Number(h.place)));
  if (c.tier === 'pro') {
    const s = c.history.filter((h) => h.tier === 'pro' && h.s >= c.season - 1), us = c.trophies.some((t) => t.s >= c.season - 1 && /^US team/.test(t.label)) || !!c.qual.trials;
    const best = Math.min(99, ...s.filter((h) => !h.track && h.place && h.key !== 'clubs').map((h) => Number(h.place)));
    return (us ? 6 : 0) + worth(best, [[3, 3], [10, 2], [20, 1]]) + worth(Math.min(99, ...s.filter((h) => h.key === 'clubs' && h.place).map((h) => Number(h.place))), [[1, 2], [3, 1]]);
  }
  if (c.tier === 'hs') return Math.min(8, worth(at('hs', ['nationals', 'brooks']), [[1, 5], [5, 3], [15, 1.5]]) + worth(at('hs', ['tnats', 'inbni']), [[1, 3], [5, 2]]));
  const div = programById(c.prog)?.div, k = div && div !== 'D1' ? 0.35 : 1;
  return Math.min(8, worth(at('college', ['nationals']), [[1, 6], [5, 4.5], [10, 3.5], [20, 2.5], [40, 1.5]]) + worth(at('college', ['tncaa', 'incaa']), [[1, 4], [3, 3], [8, 2]])) * k;
}
/** The followers a runner as good as this has, more or less: a high schooler, a third of it. @param {number} s @param {boolean} [hs] */
export const usual = (s, hs) => Math.round((hs ? 12000 : 35000) * 2 ** (clamp(s - 62, -10, 30) * 0.12));
/** What your following does for you with a club, up or down. @param {Career} c @param {number} s */
function following(c, s) {
  const f = fame(c);
  return f ? clamp(Math.log2(Math.max(500, f.n) / usual(s, c.tier === 'hs')) * 1.6, -4, 3) : 0;
}
/** How a club sees you: your running, what you've won, and who follows you. @param {Career} c @returns {{ run: number, won: number, fans: number, n: number, usual: number, all: number }} */
export function standing(c) {
  const run = ovr(c.ath.a), won = results(c), fans = following(c, run + won);
  return { run, won, fans: +fans.toFixed(1), n: Math.round(fame(c)?.n ?? 0), usual: usual(run + won, c.tier === 'hs'), all: run + won + fans };
}

/** @param {Kind} kind @param {number} lvl @param {number} k */
const payFor = (kind, lvl, k) => Math.max(LEAST, Math.round((BASE[lvl] * KINDS[kind].pay * k) / 500) * 500);
/**
 * The offers you have, the best paid first; none if nobody calls. The same every time it's asked in a season.
 * @param {Career} c @returns {Deal[]}
 */
export function offers(c) {
  const s = standing(c), hs = c.tier === 'hs', over = s.all - BAR; // (nobody asks a high schooler who isn't good enough: early.js)
  const n = Math.max(hs ? 1 : 0, MORE.filter((x) => over >= x).length);
  let lvl = over >= 14 ? 3 : over >= 4 ? 2 : 1;
  if (hs) lvl = 2;
  return dealsAt(c, lvl, n, s);
}
/** @param {Career} c @param {number} lvl @param {number} n @param {ReturnType<typeof standing>} s @returns {Deal[]} */
function dealsAt(c, lvl, n, s) {
  if (!n) return [];
  const h = (/** @type {string} */ k) => hashStr(`${c.seed}|deal|${c.season}|${k}`), rest = /** @type {Kind[]} */ (['group', 'two', 'bonus']).sort((a, b) => h(a) - h(b));
  /** @type {Kind[]} */ const kinds = n === 1 ? [h('one') % 7 < 3 ? 'care' : 'money'] : /** @type {Kind[]} */ (['money', 'care', ...rest]).slice(0, n);
  const k = 1 + s.fans * 0.05 + clamp((s.all - BAR) * 0.008, 0, 0.15), used = new Set();
  return kinds.map((kind) => {
    const at = kind === 'care' ? Math.max(1, lvl - 1) : lvl, all = clubsFor(c, at, `${c.season}|${kind}`, kind === 'care').filter((id) => !used.has(id)), club = all[0];
    used.add(club);
    return { kind, lvl: at, pay: payFor(kind, lvl, k), club };
  }).sort((a, b) => b.pay - a.pay);
}
/** You did what they asked, or better: what the next winter's step brings, from two or three clubs, yours among them if it can pay it. @param {Career} c @param {number} lvl @param {string} [mine] the club that offers for sure @returns {Deal[]} */
export function stepUpDeals(c, lvl, mine) {
  const s = standing(c), l = dealsAt(c, lvl, s.all - BAR >= 7 ? 3 : 2, s);
  const m = l.find((d) => d.kind === 'money'), other = l.find((d) => d.club === mine);
  if (mine && clubById(mine) && m && m !== other) { if (other) other.club = m.club; m.club = mine; } // (yours is the one with the most money)
  return l;
}
/** @param {Deal} d */
export const clubOf = (d) => /** @type {import('./career.js').Team} */ (clubById(d.club));
/** What a deal pays for besides the money, in its first winter. @param {Deal | null | undefined} d @returns {Buy[]} */
export const covers = (d) => { if (d?.kind !== 'care') return []; return d.lvl > 1 ? ['camp', 'therapy', 'early'] : ['therapy', 'early']; };

/** Would a club sign you now, whatever you did this winter? @param {Career} c */
export const wanted = (c) => standing(c).all >= BAR;
/** Is there a semi-pro's place for you? @param {Career} c */
export function canSemi(c) { const s = standing(c); return s.run + s.won >= SEMI || s.n >= SEMI_FANS; }
/** Why nobody called, in a line. @param {Career} c */
export function whyNone(c) {
  const s = standing(c), best = s.run + s.won;
  if (best >= BAR) return 'You\'re fast enough, but too few people follow you for a club to pay.';
  if (best + 3 >= BAR) return 'You\'re close. A bit faster, or a lot more followers, and a club would have called.';
  return 'You\'re not fast enough yet for a club to pay you.';
}
/** What your following did, in a line. @param {Career} c */
export function fansLine(c) {
  const s = standing(c), n = s.n.toLocaleString('en-US');
  if (!s.n) return '';
  if (s.fans >= 1) return `${n} followers, more than most as good as you. It brought better offers.`;
  if (s.fans <= -1) return `${n} followers. Most as good as you have more, and it cost you offers.`;
  return `${n} followers, about as many as others as good as you.`;
}
/** What a race pays a semi-pro for showing up: more, the more people follow them. @param {Career} c */
export const showUp = (c) => clamp(Math.round((150 + (fame(c)?.n ?? 0) * 0.006) / 50) * 50, 150, 1500);
/** The most miles a week your job leaves room for. @param {Career} c */
export const mostMiles = (c) => { const w = c.tier === 'pro' && !c.mp && c.pro?.s === c.season ? c.pro : null; return w && !w.lvl && w.job ? JOB.miles[w.job] : 999; };
/** A week's miles, with a job in the way. @template {{ days: { mi: number }[], miles: number, raceWeek?: boolean }} W @param {Career} c @param {W} wk @returns {W} */
export function jobDays(c, wk) {
  const most = mostMiles(c);
  if (wk.miles <= most) return wk;
  const days = wk.days.map((d) => ({ ...d, mi: Math.round((d.mi * most) / wk.miles) }));
  return { ...wk, days, miles: days.reduce((t, d) => t + d.mi, 0) };
}
