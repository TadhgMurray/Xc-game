// Coaching a pro club (coach mode, tier 'pro'): one of the real clubs (clubs.js) with a sponsor's money, runners on
// contracts, and seniors to sign out of college before the other clubs do. The year is a cross country season against the
// other clubs, then the pros' own indoor and outdoor calendars (indoor.js, track.js). The training, the races, the staff, the
// year's choices and the inbox are the ones every coach has. The sums are the game's own.

import { looks } from './seen.js';
import { RNG, clamp, hashStr } from '../util.js';
import { makeAthlete, fullName, ovr } from '../sim/athlete.js';
import { NameBook } from '../sim/naming.js';
import { PRO_CLUBS } from '../data/names.js';
import { BASE_LEVEL } from './fields.js';
import { clubById } from './clubs.js';
import { COLLEGE_ROWS } from './programs.js';
import { ensureTrainingState, MILES } from './training.js';
import * as CO from './coaching.js';
import * as TM from './managerTrack.js';
import * as T from './track.js';
import * as SF from './staff.js';
import * as UP from './upgrades.js';
import * as DR from './director.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member @typedef {import('./manager.js').Offer} Offer */
/** @typedef {{ pay: number, yrs: number, to?: string, said?: number }} Deal pay: thousands a year; yrs: years left, this one too; to: the club they've promised to go to when it's over; said: the season you last asked for a new one */
/** @typedef {{ ask: number, bid: number, yrs: number, mine?: boolean, senior?: boolean, clubs: string[] }} Talks ask: what they want; bid: what you'd pay; clubs: who else is after them */
/** @typedef {import('./director.js').Aim} Aim @typedef {{ t: string, k?: string }} Line */

const row = (/** @type {string} */ id) => PRO_CLUBS.find((t) => `p${t[1]}` === id);
/** How big a club is, 1 to 3. @param {string} id */
export const sizeOf = (id) => row(id)?.[4] ?? 1;
/** Where its runners live, as the regions of the country go @type {Record<string, string>} */
const REGION = { OAC: 'Mountain', SWO: 'West', NAZ: 'Mountain', BBT: 'West', PEL: 'Southeast', DSD: 'Mountain', HBD: 'Great Lakes', BAA: 'Northeast', ATC: 'Southeast', MDE: 'Midwest',
  NYAC: 'Northeast', PDC: 'West', GRC: 'Southeast', GSTC: 'Northeast', DDP: 'Midwest', ARC: 'West', NBB: 'Northeast', SAUC: 'Northeast' };
/** A club's standing on the scale a program's prestige is on. @param {string} id */
export const standingOf = (id) => [0, 55, 69, 83][sizeOf(id)] + (hashStr(id) % 5) - 2;
/** The club as a team. @param {string} id @returns {import('./track.js').Team & { prestige: number }} */
export const clubTeam = (id) => ({ .../** @type {import('./track.js').Team} */ (clubById(id)), region: REGION[id.slice(1)] ?? 'Northeast', prestige: standingOf(id) });
/** The clubs a coach can start at: the small ones. */
export const STARTERS = PRO_CLUBS.filter((t) => t[4] === 1).map((t) => `p${t[1]}`);
/** @param {number} prestige how strong a club's team is, in a field's terms */
export const offOf = (prestige) => (prestige - 72) * 0.2;
/** The other clubs. @param {import('../util.js').RNG} rng @returns {{ id: string, s: number }[]} */
export const others = (rng) => PRO_CLUBS.map((t) => ({ id: `p${t[1]}`, s: offOf(standingOf(`p${t[1]}`)) + rng.normal(0, 1) }));
const FALL = 1.1; // how much weaker each runner of a club is than the one before (fields.js)
/** The club's own strength on the same scale: its best six (a runner's overall is some way under the endurance a field is made by). @param {Team} d */
export function offset(d) {
  const top = d.roster.filter((a) => !a.injury).map((a) => ovr(a.a)).sort((x, y) => y - x).slice(0, 6), low = Math.min(70, top.at(-1) ?? 60);
  while (top.length < 6) top.push(low - 4);
  return top.reduce((s, x) => s + x, 0) / 6 - (BASE_LEVEL.pro - 1.2) + FALL * 2.5;
}

// --- the year ---------------------------------------------------------------------------------------------------
/** The cross country season: three meets among the clubs and their championship, then the trials for the US team, and Worlds for whoever makes it.
 * @param {import('./manager.js').Sched[]} pro the pros' own calendar for the winter @returns {import('./manager.js').Sched[]} */
export function xcYear(pro) {
  const at = (/** @type {string} */ key) => pro.flatMap((e) => (e.type === 'meet' && e.meet.key === key ? [e.meet] : []))[0];
  /** @type {any[]} */
  const M = [[2, { key: 'cup', name: 'Mayor\'s Cup', course: 'franklin', nTeams: 8, lvl: -4, clubs: true }], [4, { key: 'invite', name: 'Van Cortlandt Club Invitational', course: 'vcp', nTeams: 9, lvl: -3, clubs: true }],
    [6, { key: 'clubs', name: 'Club nationals', course: 'apalachee', nTeams: 16, lvl: -2, clubs: true, champ: 'National', big: true }], [8, at('trials')], [10, at('worlds')]];
  const meets = new Map(M.filter((x) => x[1]));
  return Array.from({ length: 10 }, (_, i) => /** @type {any} */ (meets.has(i + 1) ? { week: i + 1, type: 'meet', meet: { ...meets.get(i + 1) } } : { week: i + 1, type: 'train' }));
}
/** @param {object} m @returns {any} */
const meetOf = (m) => ({ track: true, double: false, depth: 1, n: 14, ...m });
/** Meets in the spring and summer for runners who aren't in the big ones yet, and the two in Europe when the trip is booked. @param {Team} d @param {import('./manager.js').Sched[]} sched */
export function trackYear(d, sched) {
  const evs = T.CAREER_EVENTS.pro.filter((e) => e !== 3000), away = d.year?.s === d.season && d.year.picks.includes('away');
  /** @type {[number, any][]} */
  const extra = [[3, meetOf({ key: 'tphilly', name: 'Philadelphia Distance Night', course: 'franklinfield', teams: 7, lvl: -3, clubs: true, events: evs })],
    [8, meetOf({ key: 'trose', name: 'Rose City Distance Festival', course: 'hayward', teams: 7, lvl: -2, clubs: true, events: evs })],
    [12, meetOf({ key: 'tmile', name: 'Des Moines Mile Night', course: 'drake', teams: 7, lvl: -2, clubs: true, events: evs.filter((e) => e < 10000) })],
    ...(away ? /** @type {[number, any][]} */ ([[6, meetOf({ key: 'tkortrijk', name: 'Flanders Distance Night', course: 'letzigrund', venue: { name: 'Stadium in Kortrijk', place: 'Belgium' }, teams: 10, lvl: 0, events: evs })],
      [10, meetOf({ key: 'tlucerne', name: 'Lake Lucerne Meeting', course: 'letzigrund', venue: { name: 'Allmend', place: 'Lucerne, Switzerland' }, teams: 10, lvl: 0, events: evs.filter((e) => e < 10000) })]]) : [])];
  for (const [w, meet] of extra) { const i = sched.findIndex((e) => e.week === w && e.type === 'train'); if (i > (d.part === 'outdoor' && d.sched === sched ? d.wi : -1)) sched[i] = { week: w, type: 'meet', meet }; }
  return sched;
}
/** Weeks still ahead for the trip to Europe. @param {Team} d */
export const europeAhead = (d) => d.part !== 'outdoor' || d.sched.some((e, i) => i > d.wi && e.type === 'train' && (e.week === 6 || e.week === 10));
/** The big meets abroad and the Diamond League take a runner who has the time, this year or last; one with good travel gets in a little easier.
 * @param {Team} d @param {import('./track.js').TCareer} c the runner @param {import('./manager.js').TrackMeet} meet @param {number[]} evs @param {Partial<Record<number, number[]>>} from */
export const asked = (d, c, meet, evs, from) => (meet.intl ? evs.filter((ev) => T.hasTime(c, meet, ev, from[ev] ?? [], 1 + 0.0012 * UP.bought(d, 'travel'))) : evs);

// --- runners ------------------------------------------------------------------------------------------------------
/** A pro of about a level, with last year's marks. @param {import('../util.js').RNG} rng @param {Team} d @param {{ level: number, age: number, avoid?: Member[] }} o @returns {Member} */
export function proRunner(rng, d, { level, age, avoid = [] }) {
  const a = /** @type {Member} */ (/** @type {unknown} */ (makeAthlete(rng, { sex: d.sex, level: clamp(level, 60, 96), spread: 6, age, region: d.region, tier: 'pro', nation: 'USA', book: new NameBook([...d.roster, ...avoid]) })));
  Object.assign(a, { yr: 1, load: 'normal', best: {}, pot: clamp(ovr(a.a) + Math.round((28 - age) * 0.5 + rng.normal(0.5, 2)), ovr(a.a), 98) });
  a.scout = clamp(Math.round(a.pot + rng.normal(0, 3)), 40, 99);
  ensureTrainingState(a, 'pro');
  const mi = clamp(Math.round(rng.normal(MILES.pro.def * 0.8, 9)), MILES.pro.min, MILES.pro.max);
  CO.background(/** @type {any} */ (a), 'pro', rng, mi, clamp(rng.normal(0.62, 0.08), 0.4, 0.85));
  marks(rng, d, a);
  return a;
}
/** What they ran last year: their event outdoors and in, near what they can at their best. @param {import('../util.js').RNG} rng @param {Team} d @param {Member} a */
function marks(rng, d, a) {
  const s = d.phase === 'season' ? d.season - 1 : d.season;
  TM.ensureRunner(d, a);
  for (const [evs, indoor] of /** @type {[number[], boolean][]} */ ([[a.trk.events, false], [a.trk.ievents, true]])) {
    const ev = evs[0], t = T.estimate(TM.runnerView(d, a), ev, a);
    if (!t) continue;
    const time = +(t * (0.988 + Math.abs(rng.normal(0, 0.005)))).toFixed(2);
    a.trk.prs[ev] = { time, s, meet: 'Before the club' };
    a.th.push(/** @type {any} */ ({ s, tier: 'pro', year: 0, week: 9, meet: 'Before the club', key: 'before', event: ev, dist: Math.floor(ev), track: true, ...(indoor ? { indoor: true } : {}), place: null, time, of: 0 }));
  }
}
const SIZES = [0, 8, 9, 10];
export const ROOM = 12;
/** Fewer than this and the club finds someone to train with the rest. */
const LEAST = 6;
/** Who a new coach finds there, on contracts. @param {import('../util.js').RNG} rng @param {Team} d @returns {Member[]} */
export function firstRoster(rng, d) {
  const off = offOf(d.prestige), n = SIZES[sizeOf(d.team.id)];
  for (let k = 0; k < n; k++) {
    const a = proRunner(rng, d, { level: BASE_LEVEL.pro + 1 + off * 0.85 - k * 0.9 + rng.normal(0, 1.6), age: rng.int(23, 32) });
    a.yr = clamp(a.age - 22, 1, 6); a.deal = { pay: worthOf(a), yrs: rng.int(1, 3) };
    d.roster.push(a);
  }
  return d.roster;
}

// --- money ---------------------------------------------------------------------------------------------------------
/** What a runner is worth a year: a few thousand for one starting out, six figures for one of the best in the country. @param {Member} a */
export const worthOf = (a) => { const x = 11 * 1.165 ** (ovr(a.a) - 73) * (a.age >= 31 ? 0.8 : 1); return clamp(x < 40 ? Math.round(x) : Math.round(x / 5) * 5, 5, 260); };
/** @param {Team} d */
export const payroll = (d) => SF.tidy(d.roster.reduce((n, a) => n + (a.deal?.pay ?? 0), 0));
/** What the sponsor puts in for a year. @param {Team} d */
export const sponsorSum = (d) => Math.round((240 * Math.exp((d.prestige - 55) * 0.036) * (0.85 + 0.25 * ((DR.bossOf(d)?.trust ?? DR.FIRST) / 100))) / 5) * 5;
/** A new club's money: the sponsor's, less what its runners are owed. @param {Team} d */
export function firstMoney(d) { d.funds = { cash: Math.max(10, SF.tidy(sponsorSum(d) - payroll(d))), up: {}, nil: {} }; }
/** The year's money comes in, and the runners staying on are paid out of it. @param {Team} d @param {number} was prestige before @param {boolean} met @returns {string[]} */
export function moneyIn(d, was, met) {
  const f = UP.funds(d), S = sponsorSum(d), prizes = Math.round(d.trophies.filter((t) => t.s === d.season && t.place <= 3).length * 6);
  /** @type {[string, number][]} */
  const why = [['Your sponsor', S], ...(met ? /** @type {[string, number][]} */ ([['Main goal met', Math.round(S * 0.08)]]) : []), ...(prizes ? /** @type {[string, number][]} */ ([['Prize money', prizes]]) : [])];
  const sum = why.reduce((n, x) => n + x[1], 0);
  f.cash = SF.tidy(f.cash + sum); f.in = { s: d.season, sum, why };
  const dp = d.prestige - was;
  return [`${d.team.name}'s prestige ${dp > 0 ? `rose from ${was} to ${d.prestige}: the sponsor's goal met` : dp < 0 ? `slipped from ${was} to ${d.prestige}: the sponsor's goal missed` : `holds at ${was}`}.`];
}

// --- what the levels do -------------------------------------------------------------------------------------------------
/** Pros are most of the way there: a year of training moves them less than it does a student. */
const SLOW = -0.45;
const PER = { alti: 0.012, physio: 0.035, lab: 0.007, labRest: 0.004, travel: 0.004, base: 0.0006, want: 0.02 };
/** A week at the club. @param {Team} d */
export const clubMods = (d) => (d.tier === 'pro' ? { dev: SLOW + PER.alti * UP.bought(d, 'alti') + PER.lab * UP.bought(d, 'lab'), rest: PER.labRest * UP.bought(d, 'lab') + PER.travel * UP.bought(d, 'travel'), risk: 1 - PER.physio * UP.bought(d, 'physio'), mood: PER.base * UP.bought(d, 'base') }
  : { dev: 0, rest: 0, risk: 1, mood: 0 });

// --- the sponsor's goals --------------------------------------------------------------------------------------------------
const WORD = (/** @type {number} */ n) => DR.word(n);
/** @param {string} k @param {string} key @param {number} n */
function say(k, key, n) {
  const at = /** @type {Record<string, string>} */ ({ tusa: 'at the US Championships', iusa: 'at the US Indoor Championships', clubs: 'at Club nationals', trials: 'at the National trials' })[key] ?? 'at a Diamond League meet';
  if (k === 'team') return n === 1 ? 'Win Club nationals.' : `The team in the top ${WORD(n)} ${at}.`;
  return n === 1 ? `A winner ${at}.` : `A runner in the top ${WORD(n)} ${at}.`;
}
const DL = 'tpre tbislett tnyc tmonaco tzurich';
/** What a sponsor could ask of this club, by its best runner and where it's ranked. @param {Team} d @param {import('../util.js').RNG} rng @returns {{ main: Aim, rest: Aim[] }} */
export function aims(d, rng) {
  const best = [...d.roster].map((a) => ovr(a.a)).sort((a, b) => b - a), b = ((best[0] ?? 75) + (best[1] ?? 75)) / 2, mine = offset(d), rank = 1 + Object.values(d.strength).filter((s) => s > mine).length;
  const n = b >= 85 ? 1 : b >= 80.5 ? 2 : b >= 76 ? 3 : b >= 72 ? 5 : 7, team = rank <= 2 ? 1 : clamp(rank - 1, 2, 9);
  const f = (/** @type {Aim['k']} */ k, /** @type {string} */ key, /** @type {number} */ x) => /** @type {Aim} */ ({ k, key, n: x, text: say(k, key, x) });
  const well = Math.max(2, Math.round(d.roster.length * 0.3));
  /** @type {Aim[]} */
  const L = [f('team', 'clubs', team), f('track', 'iusa', n), ...(b >= 84 ? [f('track', DL, b >= 87 ? 3 : 6)] : []), f('track', 'trials', b >= 85 ? 2 : b >= 81 ? 4 : b >= 78 ? 6 : 10)];
  return { main: f('track', 'tusa', n), rest: [...rng.shuffle(L), { k: 'well', n: well, text: `No more than ${WORD(well)} injuries by the end of the year.` }, { k: 'keep', n: 0, text: 'Nobody quits.' }] };
}
/** The year's goals: the sponsor's main one and two more. @param {Team} d @returns {Aim[]} */
export function yearAims(d) { const { main, rest } = aims(d, new RNG(hashStr(`${d.seed}:${d.season}:${d.team.id}:aims`))); setGoal(d, main); return [main, ...rest.slice(0, 2)]; }
/** @param {Team} d @param {Aim} a */
const setGoal = (d, a) => { d.goal = { key: a.key ?? '', place: a.n, text: a.text }; };
/** An easier main goal. @param {Team} d */
export function easeAim(d) {
  const a = DR.bossOf(d)?.aims[0], to = a && /** @type {Record<number, number>} */ ({ 1: 2, 2: 4, 3: 5, 5: 7, 7: 9 })[a.n];
  if (!a || !to) return false;
  a.n = to; a.text = say(a.k, a.key ?? '', to); setGoal(d, a);
  return true;
}
/** The main goal, met or not: never having had anyone there is a miss. @param {Team} d */
export const goalMet = (d) => { const a = DR.bossOf(d)?.aims[0]; return !!a && DR.metNow(d, a) === true; };

// --- contracts --------------------------------------------------------------------------------------------------------------
/** @param {Member} a */
export const dealText = (a) => (a.deal ? `${UP.money(a.deal.pay)}, ${a.deal.yrs === 1 ? 'last year' : `${WORD(a.deal.yrs)} years left`}` : '');
/** How keen they are at what's on the table. @param {Member} p */
export function keen(p) {
  const t = p.talks;
  if (!t) return 0;
  const over = t.bid / Math.max(1, t.ask) - 1;
  return clamp((p.interest ?? 0) + over * (over < 0 ? 1.6 : 0.8) + (t.yrs === 2 ? 0.04 : t.yrs === 3 ? 0.07 : 0), 0.02, 0.97);
}
/** The season is over: who retires, whose contract is up. Those are taken off the roster; the ones you could keep are in the market. @param {Team} d @param {import('../util.js').RNG} rng @returns {{ gone: Member[], up: Member[], lines: Line[] }} */
export function endings(d, rng) {
  /** @type {Member[]} */
  const gone = [], up = [];
  /** @type {Line[]} */
  const lines = [];
  for (const a of d.roster) {
    const D = a.deal ??= { pay: worthOf(a), yrs: 1 };
    D.yrs--;
    if (a.age >= 33 && rng.chance(0.2 + (a.age - 33) * 0.15)) { gone.push(a); lines.push({ t: `${fullName(a)} retires at ${a.age}.` }); }
    else if (D.yrs <= 0 && D.to) { gone.push(a); lines.push({ t: `${fullName(a)} left for ${clubById(D.to)?.name ?? 'another club'}.`, k: 'bad' }); }
    else if (D.yrs <= 0) up.push(a);
  }
  const off = new Set([...gone, ...up]);
  d.roster = d.roster.filter((a) => !off.has(a));
  return { gone, up, lines };
}
/** The runners staying are paid for the year; if there isn't the money, the dearest are let go. @param {Team} d @returns {Line[]} */
export function payAll(d) {
  const f = UP.funds(d);
  /** @type {Line[]} */
  const out = [];
  while (payroll(d) > f.cash && d.roster.length) {
    const a = [...d.roster].sort((x, y) => (y.deal?.pay ?? 0) - (x.deal?.pay ?? 0))[0];
    d.roster = d.roster.filter((x) => x !== a); out.push({ t: `There was no money for ${fullName(a)}'s contract. Another club has it now.`, k: 'bad' });
  }
  f.cash = SF.tidy(f.cash - payroll(d));
  return out;
}
/** Who could be signed: your own whose contracts are up, seniors out of college, and a few pros between clubs. @param {Team} d @param {import('../util.js').RNG} rng @param {Member[]} [up] @returns {Member[]} */
export function market(d, rng, up = []) {
  /** @type {Member[]} */
  const out = [], colleges = COLLEGE_ROWS.filter((c) => (c[8] ?? 'D1') === 'D1' && c[d.sex === 'F' ? 5 : 4] >= 80), off = offOf(d.prestige), miss = Math.max(1, 4 - SF.worth(d, 'eye'));
  const cheaper = 1 - SF.worth(d, 'deals');
  const put = (/** @type {Member} */ p, /** @type {Partial<Talks>} */ o) => {
    const w = worthOf(p), hot = Object.entries(d.strength).filter(([, s]) => s > off - 3).map(([id]) => id), n = clamp(Math.round((ovr(p.a) - 73) / 5 + rng.normal(0, 0.8)), 0, 4);
    const ask = Math.max(5, Math.round(w * rng.range(0.9, 1.2) * cheaper));
    p.talks = { ask, bid: ask, yrs: o.mine ? 2 : p.age <= 25 ? 2 : 1, clubs: rng.shuffle(hot).slice(0, n), ...o };
    p.scout = clamp(Math.round(p.pot + rng.normal(0, miss)), 40, 99);
    // a bigger club draws more, a runner with other clubs after them is harder, and your own go by how it's been
    p.interest = clamp((o.mine ? 0.55 + (p.buy - 0.5) * 0.7 : 0.62 + (d.prestige - 70) / 110 - Math.max(0, ovr(p.a) - 79 - off) * 0.035) - n * 0.06 + SF.worth(d, 'home') + PER.want * UP.bought(d, 'base') + rng.normal(0, 0.07), 0.05, 0.95);
    Object.assign(p, { offered: false, committed: false, visited: false, scouted: false }); delete p.gone;
    out.push(p);
  };
  for (const a of up) put(a, { mine: true });
  for (let i = 0; i < 12; i++) {
    const p = proRunner(rng, d, { level: BASE_LEVEL.pro - 1 + off * 0.6 + rng.normal(0, 3.6), age: rng.int(22, 23), avoid: out });
    p.from = String(rng.pick(colleges)[0]); put(p, { senior: true });
  }
  for (let i = 0; i < 5; i++) { const p = proRunner(rng, d, { level: BASE_LEVEL.pro + off * 0.8 + rng.normal(0, 3), age: rng.int(25, 31), avoid: out }); p.from = 'Between clubs'; put(p, {}); }
  return out.sort((a, b) => Number(!!b.talks?.mine) - Number(!!a.talks?.mine) || looks(d, b) - looks(d, a));
}
/** A senior from a small college nobody else has called, for a trip to turn up (scout.js). @param {import('../util.js').RNG} rng @param {Team} d @param {number} up @param {Member[]} avoid @returns {Member} */
export function senior(rng, d, up, avoid) {
  const p = proRunner(rng, d, { level: BASE_LEVEL.pro - 1 + offOf(d.prestige) * 0.6 + up, age: 22, avoid }), ask = Math.max(5, Math.round(worthOf(p) * 0.6));
  p.from = String(rng.pick(COLLEGE_ROWS.filter((c) => ['D2', 'D3', 'NAIA'].includes(String(c[8]))))[0]);
  p.talks = { ask, bid: ask, yrs: 2, clubs: [], senior: true };
  p.interest = clamp(0.6 + (d.prestige - 70) / 110 + rng.normal(0, 0.07), 0.05, 0.95);
  return p;
}
/** @param {Team} d */
export const promised = (d) => (d.prospects ?? []).reduce((n, p) => n + (p.offered && !p.gone ? p.talks?.bid ?? 0 : 0), 0);
/** Change what's on the table. @param {Team} d @param {string} id @param {'offer' | 'more' | 'less' | 'years'} what @returns {string} why not ('' when it's done) */
export function deal(d, id, what) {
  const p = d.prospects?.find((x) => x.id === id && !x.gone), t = p?.talks;
  if (!p || !t) return 'They\'ve signed somewhere else.';
  const step = t.ask >= 60 ? 10 : t.ask >= 25 ? 5 : 2, cash = UP.funds(d).cash;
  if (what === 'years') { t.yrs = t.yrs % 3 + 1; return ''; }
  if (what === 'less') { t.bid = Math.max(5, t.bid - step); return ''; }
  if (what === 'more') { if (p.offered && promised(d) + step > cash) return 'That\'s more than you have.'; t.bid = Math.min(t.ask * 2, t.bid + step); return ''; }
  if (p.offered) { p.offered = false; return ''; }
  if (promised(d) + t.bid > cash) return 'You don\'t have the money for that one too.';
  if ((d.prospects ?? []).filter((x) => x.offered && !x.gone).length >= ROOM - d.roster.length + 2) return 'You can have two more offers out than places.';
  p.offered = true;
  return '';
}
/** Signing day: each offer is taken or it isn't, the keenest first. @param {Team} d @param {import('../util.js').RNG} rng */
export function signAll(d, rng) {
  const f = UP.funds(d), P = (d.prospects ?? []).filter((p) => !p.gone);
  /** @type {Member[]} */
  const signed = [], lost = [], walk = [];
  for (const p of P.filter((x) => x.offered).sort((a, b) => keen(b) - keen(a))) {
    const t = /** @type {Talks} */ (p.talks);
    if (d.roster.length >= ROOM || f.cash < t.bid || !rng.chance(keen(p))) { lost.push(p); continue; }
    f.cash = SF.tidy(f.cash - t.bid); p.deal = { pay: t.bid, yrs: t.yrs }; if (!t.mine) p.yr = 1;
    signed.push(p); d.roster.push(p);
  }
  for (const p of P) {
    if (!signed.includes(p) && p.talks) p.gone = clubById(p.talks.clubs[0] ?? '')?.name ?? 'another club';
  }
  while (d.roster.length < LEAST) {
    const a = proRunner(rng, d, { level: BASE_LEVEL.pro - 9 + offOf(d.prestige) * 0.5 + rng.normal(0, 1), age: rng.int(23, 27) });
    a.deal = { pay: 0, yrs: 1 }; a.walk = true; d.roster.push(a); walk.push(a);
  }
  for (const p of d.roster) clean(p);
  return { signed, lost, walk };
}
/** @param {Member} p */
const clean = (p) => { for (const k of /** @type {(keyof Member)[]} */ (['talks', 'offered', 'interest', 'visited', 'scouted', 'committed', 'gone', 'from', 'sct', 'sctTop', 'slow', 'hid'])) if (k !== 'from') delete p[k]; };
/** Another club is after one of yours. @param {Team} d @param {{ id: string }} a */
const wooer = (d, a) => { const L = Object.keys(d.strength).sort(); return L[hashStr(`${d.seed}:${d.season}:${a.id}`) % L.length]; };
/** A new contract in the middle of one: more money from next year, and a year longer. @param {Member} a @param {number} [by] */
export function extend(a, by = 1.2) { const D = a.deal ??= { pay: worthOf(a), yrs: 1 }; D.pay = Math.max(D.pay + 2, Math.round(Math.max(D.pay, worthOf(a) * 0.9) * by)); D.yrs++; delete D.to; }

/** @param {Team} d @param {string | undefined} id */
export const wooerName = (d, id) => clubById(wooer(d, { id: id ?? '' }))?.name ?? 'Another club';
/** Who a message is about, by their contract or their age. @param {Team} d @param {string | undefined} who @returns {Member[]} */
export function about(d, who) {
  const R = d.roster.filter((a) => !a.injury && a.deal), good = [...R].sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, Math.ceil(R.length / 2));
  if (who === 'wanted') return good.filter((a) => !a.deal?.to);
  if (who === 'last') return R.filter((a) => a.deal?.yrs === 1 && !a.deal.to && a.age < 33);
  return who === 'kid' ? R.filter((a) => a.age <= 25) : who === 'old' ? R.filter((a) => a.age >= 31) : [];
}
/** What an answer does to a contract. @param {Team} d @param {Member | undefined} a @param {string} what @returns {string} what to add to the line */
export function did(d, a, what) {
  if (!a?.deal) return '';
  if (what === 'extend') { extend(a); return ` ${UP.money(a.deal.pay)} a year, ${WORD(a.deal.yrs)} years left.`; }
  if (what === 'sold') a.deal.to = wooer(d, a);
  if (what === 'free' && d.roster.length > 3) { d.roster = d.roster.filter((x) => x !== a); d.lineup = d.lineup.filter((id) => id !== a.id); }
  return '';
}

/** Can you ask them about a new contract now? Once a season, in the last year of the one they have. @param {Team} d @param {Member} a */
export const canRenew = (d, a) => a.deal?.yrs === 1 && !a.deal.to && a.deal.said !== d.season;
/** Ask for two more years, before the other clubs can: a happy runner says yes. @param {Team} d @param {string} id @returns {{ t: string, k: string } | null} */
export function renew(d, id) {
  const a = d.roster.find((x) => x.id === id);
  if (!a?.deal || !canRenew(d, a)) return null;
  a.deal.said = d.season;
  const ok = new RNG(hashStr(`${d.seed}:${d.season}:${id}:renew`)).chance(clamp(0.15 + a.buy * 0.7 + SF.worth(d, 'home') + UP.bought(d, 'base') * PER.want, 0.1, 0.95));
  if (!ok) return { t: `${fullName(a)} wants to wait until the season is over.`, k: '' };
  extend(a, 1.15); a.deal.yrs++;
  return { t: `${fullName(a)} signed for two more years at ${UP.money(a.deal.pay)}.`, k: 'good' };
}
/** What they'd be on. @param {Member} a */
export const renewPay = (a) => { const b = structuredClone(a); extend(b, 1.15); return b.deal?.pay ?? 0; };

// --- the clubs call -----------------------------------------------------------------------------------------------------------
/** @param {string} id @returns {Offer} */
export const offerOf = (id) => { const t = clubTeam(id); return { id, tier: 'pro', region: t.region ?? '', idx: 0, name: t.name, colors: t.colors, prestige: t.prestige, level: t.prestige }; };
/** Every other club, as jobs. @param {Team} d */
export const clubJobs = (d) => PRO_CLUBS.map((t) => `p${t[1]}`).filter((id) => id !== d.team.id).map(offerOf);
const SOON = 3, HIRE = 0.5;
/** After a few good years at a college a club calls: a small one the first time, one your name has earned after that. @param {Team} d @returns {Offer | null} */
export function clubCall(d) {
  if (d.tier !== 'college' || d.within) return null;
  const at = d.career.filter((s) => s.tier === 'college').reduce((n, s) => n + (s.to ?? d.season) - s.from + 1, 0), last = (d.hist ?? []).slice(-SOON), rng = new RNG(hashStr(`${d.seed}:${d.season}:club`));
  if (at < SOON || last.filter((h) => h.met).length < 2 || !rng.chance(HIRE)) return null;
  const been = d.career.some((s) => s.tier === 'pro'), can = clubJobs(d).filter((o) => (been ? o.level <= d.rep + 4 : sizeOf(o.id) === 1));
  return can.length ? rng.pick(can) : null;
}
