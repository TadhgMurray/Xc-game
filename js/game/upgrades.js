// What a college coach spends (coach mode): each year the school gives the program money, more for a better season, and
// the coach picks what it goes on: facilities, academics, campus life and recruiting, each thing in eight levels
// (data/upgrades.js), and NIL for runners and recruits. A school starts partway up, by what it already is, so a small one
// has more to build and its first levels are cheap. The training, the injuries, the moods and the recruiting read it.
// The sums are the game's own.

import { clamp } from '../util.js';
import { UPGRADES } from '../data/upgrades.js';
import { CLUB_UPS } from '../data/clubUps.js';
import * as PC from './proClub.js'; // a pro club's own levels and money
import { programById } from './programs.js';
import * as SF from './staff.js'; // who works for the coach, paid from the same money
import { yearMods } from './budget.js'; // the year's camp and trips

/** @typedef {import('../data/upgrades.js').UpKey | import('../data/clubUps.js').ClubUp} UpKey */
/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member */
/** @typedef {{ cash: number, up: Partial<Record<UpKey, number>>, nil: Partial<Record<string, number>>, in?: { s: number, sum: number, why: [string, number][] } }} Funds
 *   cash: in thousands of dollars; up: levels bought; nil: this year's, by runner; in: the last year's money, and where from */

export const TOP = 8;
/** what each level costs, thousands */
const COST = [15, 25, 40, 60, 85, 115, 150, 190];
/** what one level bought is worth */
const PER = { track: 0.012, recovery: 0.008, medical: 0.03, altitude: 0.03, locker: 0.012, advisers: 0.09, house: 1.5, dining: 0.0006, scouts: 0.6 };
/** a new coach's first money, and what a point of success banked before this was worth */
const FIRST = 60, BANKED = 12;
const NIL_STEP = 5, NIL_MOST = 40;

const KEYS = /** @type {import('../data/upgrades.js').UpKey[]} */ (Object.keys(UPGRADES));
/** What can be bought here. @param {Pick<Team, 'tier'>} d @returns {Partial<Record<string, { g: string, label: string, sub: string, is: string[] }>>} */
export const upsOf = (d) => (d.tier === 'pro' ? CLUB_UPS : UPGRADES);
/** @param {Team} d */
export const hasFunds = (d) => d.tier !== 'hs' && !d.within;
/** Money of any size to spend: a high school has a little, for staff and a trip (budget.js). @param {Team} d */
export const hasBudget = (d) => !d.within;
/** @param {number} k thousands */
export const money = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(2).replace(/0$/, '')}M` : k && Math.abs(k) < 1 ? `$${Math.round(k * 1000)}` : `$${Math.round(k * 10) / 10}K`);
/** The program's money, and what it has bought. @param {Team} d @returns {Funds} */
export function funds(d) {
  const f = d.funds;
  if (f && typeof f === 'object' && Number.isFinite(f.cash)) { f.up ??= {}; f.nil ??= {}; return f; }
  if (d.tier === 'hs') return (d.funds = { cash: SF.tidy(3 + clamp(d.prestige - 40, 0, 50) * 0.06), up: {}, nil: {} });
  if (d.tier === 'pro') { PC.firstMoney(d); return /** @type {Funds} */ (d.funds); }
  const bank = Number(d.school?.bank) || 0;
  return (d.funds = { cash: Math.round(FIRST + bank * BANKED), up: {}, nil: {} });
}
/** Where a school starts on each, from what it already is. @param {Team} d @param {UpKey} k */
export function startLevel(d, k) {
  if (d.tier === 'pro') return PC.sizeOf(d.team.id) - 1;
  const p = programById(d.team.id), g = UPGRADES[/** @type {import('../data/upgrades.js').UpKey} */ (k)].g;
  if (!p) return 1;
  if (g === 'facilities') return clamp(p.facilities - 1, 0, 3);
  if (g === 'recruiting') return clamp(Math.floor((p.prestige - 50) / 15), 0, 3);
  return clamp(Math.floor(((g === 'academics' ? p.acad : p.life) - 50) / 12), 0, 4);
}
/** @param {Team} d @param {UpKey} k how many levels the coach has bought */
export const bought = (d, k) => (hasFunds(d) ? d.funds?.up[k] ?? 0 : 0);
/** @param {Team} d @param {UpKey} k */
export const levelOf = (d, k) => Math.min(TOP, startLevel(d, k) + bought(d, k));
/** The next level: what it is and costs, or null at the top. @param {Team} d @param {UpKey} k */
export function nextLevel(d, k) { const n = levelOf(d, k); return n >= TOP ? null : { n: n + 1, cost: COST[n], is: upsOf(d)[k]?.is[n] ?? '' }; }
/** how many of the facilities' levels make the whole place a step better (programs.js facilities: basic to elite) */
const WHOLE = 5;
/** @param {Team} d */
const built = (d) => KEYS.reduce((n, k) => n + (UPGRADES[k].g === 'facilities' ? bought(d, k) : 0), 0);

/** Buy the next level. @param {Team} d @param {string} key @returns {string} what it is ('' if there's no money for it) */
export function buy(d, key) {
  if (!hasFunds(d) || !Object.hasOwn(upsOf(d), key)) return '';
  const k = /** @type {UpKey} */ (key), f = funds(d), x = nextLevel(d, k);
  if (!x || f.cash < x.cost) return '';
  const was = Math.floor(built(d) / WHOLE);
  f.cash -= x.cost; f.up[k] = (f.up[k] ?? 0) + 1;
  const s = (d.school ??= {});
  if (k === 'tutors') s.a = (s.a ?? 0) + 1; else if (k === 'degrees') s.a = (s.a ?? 0) + 2;
  else if (k === 'dining') s.l = (s.l ?? 0) + 1; else if (k === 'dorms') s.l = (s.l ?? 0) + 2;
  else if (k === 'trips') d.visits = (d.visits ?? 0) + 1;
  if (Math.floor(built(d) / WHOLE) > was) s.f = (s.f ?? 0) + 1;
  return x.is;
}

/** What the levels bought do to a week (coaching.js runnerWeek). @param {Team} d @param {boolean} summer */
export function weekMods(d, summer) {
  const S = SF.teamMods(d), Y = yearMods(d), C = PC.clubMods(d);
  return { dev: 1 + PER.track * bought(d, 'track') + (summer ? PER.altitude * bought(d, 'altitude') : 0) + S.dev + Y.dev + C.dev, rest: PER.recovery * bought(d, 'recovery') + S.rest + C.rest,
    risk: (1 - PER.medical * bought(d, 'medical')) * S.risk * C.risk, mood: PER.dining * bought(d, 'dining') + S.mood + Y.mood + C.mood };
}
/** @param {Team} d how much likelier a recruit is to say yes */
export const lockerPull = (d) => PER.locker * bought(d, 'locker') + SF.worth(d, 'home');
/** @param {Team} d */
export const houseLift = (d) => PER.house * bought(d, 'house');
/** @param {Team} d how far off a first guess at a recruit is */
export const scoutMiss = (d) => Math.max(1, 6 - PER.scouts * bought(d, 'scouts') - SF.worth(d, 'eye'));
/** @param {Team} d */
export const moreVisits = (d) => bought(d, 'trips') + Math.round(SF.worth(d, 'trips'));

/**
 * The year's money, with where it came from.
 * @param {Team} d @param {{ pts: number, goal: boolean }} o the season's success (schools.js seasonSuccess)
 */
export function yearMoney(d, { pts, goal }) {
  const f = funds(d), div = programById(d.team.id)?.div ?? 'D1', k = div === 'D1' ? 1 : 0.7;
  /** @type {[string, number][]} */
  const why = [['The athletic department', Math.round((20 + d.prestige * 0.4) * k)]];
  if (pts > 0) why.push(['Winning', Math.round(pts * 24 * k)]);
  if (goal) why.push(['Season goal met', Math.round(20 * k)]);
  if (pts >= 2) why.push(['Alumni who saw it', Math.round(pts * 9 * k)]);
  const sum = why.reduce((n, x) => n + x[1], 0);
  f.cash += sum; f.nil = {}; f.in = { s: d.season, sum, why };
  return f.in;
}

// --- NIL -------------------------------------------------------------------------------------
/** Divisions whose schools pay runners here. @param {Team} d */
export const paysNil = (d) => hasFunds(d) && ['D1', 'D2', 'NAIA'].includes(programById(d.team.id)?.div ?? '');
/** @param {Team} d @param {string} id */
export const nilOf = (d, id) => (hasFunds(d) ? d.funds?.nil[id] ?? 0 : 0);
/** Another $5,000 for someone on the team: it's gone for the year. @param {Team} d @param {string} id */
export function pay(d, id) {
  const f = funds(d), a = d.roster.find((x) => x.id === id);
  if (!a || !paysNil(d) || f.cash < NIL_STEP || nilOf(d, id) >= NIL_MOST) return false;
  f.cash -= NIL_STEP; f.nil[id] = nilOf(d, id) + NIL_STEP;
  a.buy = +clamp(a.buy + 0.04, 0.05, 1).toFixed(3); a.morale = clamp(a.morale + 0.04, 0.1, 1);
  return true;
}
/** Another $5,000 for a recruit, if they come: less each time. @param {Team} d @param {string} id */
export function payRecruit(d, id) {
  const f = funds(d), p = d.prospects?.find((x) => x.id === id && !x.committed && !x.gone), had = p?.nil ?? 0;
  if (!p || !paysNil(d) || f.cash < NIL_STEP || had >= NIL_MOST) return false;
  f.cash -= NIL_STEP; p.nil = had + NIL_STEP;
  p.interest = clamp((p.interest ?? 0) + 0.09 / (1 + had / 10), 0, 0.97);
  return true;
}
/** Recruits who went elsewhere: their money comes back. @param {Team} d */
export function backFrom(d) {
  if (!hasFunds(d)) return;
  for (const p of d.prospects ?? []) if (p.gone && p.nil) { funds(d).cash += p.nil; p.nil = 0; }
}
/** Does a runner feel left out? Someone no better is paid 10,000 more. @param {Team} d @param {Member} a @param {(a: Member) => number} rate */
export const leftOut = (d, a, rate) => paysNil(d) && d.lineup.includes(a.id) && d.roster.some((x) => x !== a && nilOf(d, x.id) >= nilOf(d, a.id) + 10 && rate(x) <= rate(a));
/** How much less likely they are to transfer: 1, down to nearly nothing. @param {Team} d @param {Member} a */
export const staying = (d, a) => clamp(1 - PER.advisers * bought(d, 'advisers') - nilOf(d, a.id) * 0.02, 0.1, 1);
