// A track meet's timetable: when each event goes off, the rest between two of your races, and what a race
// earlier in the meet costs the next one. Everything that needs to know "how long have I got" asks here.
//
// The orders are real ones: a high school meet's is the usual order of events; a high school State's is
// Oklahoma's two days (3200 and 4x800 on Friday, 800 and 1600 on Saturday); a college conference's is the
// Southland's of 2026 (three days); the NCAA Championships' is Eugene's of 2026 (a sex runs on two days, with
// a day between). One race an event: the heats before a final aren't run in the game.
//
// What it costs: next to nothing the day after (12 good 1500 m runners ran the same again 24 hours later:
// Birdsey and others 2026), about 1% with two hours' rest, 2% with one, over 3% with half an hour. The numbers under
// two hours are the game's own: no study of it was found.

import { DT, HJ, HT, JT, LJ, PV, SP, TJ, WT, isField, isMulti, MILE, TWO_MILE, SC2000, SC3000, H55, H60, H100, H110, H300, H400, evMeters } from '../data/events.js';

/** @typedef {number | string} Ev an event in meters, or a relay key */
/** @typedef {{ ev: Ev, at: number }} Slot at: minutes from the first race of the meet's first day (a day is 1440) */
/** @typedef {{ key?: string, track?: boolean, indoor?: boolean, local?: boolean, dl?: boolean, champ?: string, big?: boolean, teams?: number, events?: unknown, relays?: string[] }} ClockMeet */
/** @typedef {[Ev, number][]} Order */

export const DAY = 1440;
const D1 = DAY, D2 = 2 * DAY, D3 = 3 * DAY;

/** @type {Order} */
const HS_DAY = [['4x800', 0], [H100, 20], [H110, 26], [100, 35], ['4x200', 50], [1600, 60], ['4x100', 80], [400, 90], [H300, 105], [800, 120], [200, 140],
  [3200, 155], ['4x1600', 175], ['dmr', 175], ['4x400', 190]];
/** @type {Order} */
const HS_STATE = [[3200, 0], ['4x800', 205], ['4x200', 460], ['4x100', D1 + 165], [800, D1 + 185], [H100, D1 + 205], [H110, D1 + 215], [100, D1 + 230], [400, D1 + 260],
  [H300, D1 + 285], [200, D1 + 310], [1600, D1 + 325], ['4x400', D1 + 365]];
/** @type {Order} */
const HS_NATS = [[5000, 180], ['4x800', D1], [SC2000, D1 + 60], [3200, D1 + 200], ['dmr', D1 + 260], [H400, D2 + 30], [800, D2 + 90], ['4x1600', D2 + 180], [100, D3], [400, D3 + 30], [1600, D3 + 75],
  [200, D3 + 100], ['4x400', D3 + 150]];
/** @type {Order} */
const COL_DAY = [['4x100', 0], [SC3000, 10], [1500, 35], [H100, 50], [H110, 56], [400, 65], [100, 80], [800, 95], [H400, 110], [200, 125], [5000, 140], [10000, 165], ['4x400', 205]];
/** @type {Order} */
const COL_CONF = [[10000, 180], [SC3000, D1 + 180], ['4x100', D2], [1500, D2 + 20], [H100, D2 + 40], [H110, D2 + 50], [400, D2 + 60], [100, D2 + 80], [800, D2 + 100], [H400, D2 + 120],
  [200, D2 + 140], [5000, D2 + 160], ['4x400', D2 + 205]];
/** @type {Order} */
const NCAA = [[10000, 171], ['4x100', D2], [1500, D2 + 10], [SC3000, D2 + 22], [H100, D2 + 40], [H110, D2 + 40], [100, D2 + 50], [400, D2 + 60], [800, D2 + 72], [H400, D2 + 85], [200, D2 + 95],
  [5000, D2 + 113], ['4x400', D2 + 139]];
/** The big relay carnivals: distance night first. @type {Order} */
const COL_BIG = [[SC3000, 0], [1500, 40], [5000, 120], [10000, 200], [800, D1 + 60], ['dmr', D1 + 150], [H400, D1 + 180], ['4x100', D2], [100, D2 + 30], ['4x800', D2 + 60], [400, D2 + 90], [200, D2 + 120], ['4x400', D2 + 170]];
/** @type {Order} */
const EVENING = [[1500, 0], [800, 60], [SC3000, 90], [5000, 170], [10000, 230]];
/** @type {Order} */
const DL = [[5000, 0], [3000, 0], [SC3000, 35], [H400, 50], [800, 60], [H100, 72], [H110, 72], [100, 80], [400, 90], [200, 105], [1500, 115]];
/** @type {Order} */
const US = [[10000, 240], [100, D1 + 90], [SC3000, D2 + 60], [1500, D2 + 100], [400, D2 + 115], [H100, D2 + 120], [H110, D2 + 125], [5000, D3 + 30], [H400, D3 + 60], [800, D3 + 80], [200, D3 + 100]];
/** @type {Order} */
const IN_HS = [['4x800', 0], [H55, 20], [H60, 20], [55, 30], [60, 30], ['4x200', 40], [1600, 50], [600, 65], [500, 65], [400, 70], [300, 80], [1000, 90], [800, 95], [200, 105], [3200, 125], [3000, 125], [5000, 125], ['dmr', 150], ['4x1600', 150], ['4x400', 175]];
/** @type {Order} */
const IN_NATS = [[5000, 180], ['4x800', D1], [3200, D1 + 120], [3000, D1 + 120], ['dmr', D1 + 200], [60, D2], [H60, D2 + 20], [400, D2 + 40], [1000, D2 + 60], [800, D2 + 60], [200, D2 + 100], [1600, D2 + 130], ['4x1600', D2 + 170], ['4x400', D2 + 190]];
/** @type {Order} */
const IN_COL = [[5000, 165], ['dmr', 215], [1600, D1 + 10], [1500, D1 + 10], [60, D1 + 25], [600, D1 + 40], [400, D1 + 40], [H60, D1 + 55], [1000, D1 + 70], [800, D1 + 70], [200, D1 + 95], [3000, D1 + 120], ['4x800', D1 + 145], ['4x400', D1 + 160]];
/** @type {Order} */
const IN_DAY = [[5000, 0], [60, 20], [H60, 35], [400, 50], [1000, 65], [800, 65], [200, 80], [1600, 95], [1500, 95], [3000, 125], [3200, 125], ['dmr', 150], ['4x800', 150], ['4x400', 175]];

/** The jumps and throws, from the first race of the day with the most of them: two or three go on at once, while the races do. @type {Order} */
const FIELD = [[SP, 5], [WT, 5], [LJ, 10], [PV, 15], [HT, 15], [HJ, 40], [JT, 60], [DT, 75], [TJ, 100]];

/** the mile stands where the 1600 does, and so on @type {Record<number, number>} */
const LIKE = { [MILE]: 1600, [TWO_MILE]: 3200 };
/** @type {Record<string, Order>} */
const BY_KEY = { tstate: HS_STATE, tnats: HS_NATS, inbni: IN_NATS, tpj: EVENING, tregional: NCAA, tncaa: NCAA, tusa: US, incaa: IN_COL };

/** @param {ClockMeet} meet @param {string} tier @returns {Order} */
function orderOf(meet, tier) {
  const own = BY_KEY[meet.key ?? ''];
  if (own) return own;
  if (meet.indoor) return tier === 'hs' ? IN_HS : meet.champ && tier === 'college' ? IN_COL : IN_DAY;
  if (tier === 'hs') return HS_DAY;
  if (tier === 'pro') return DL;
  return meet.champ ? COL_CONF : meet.big ? COL_BIG : COL_DAY;
}
/** A small meet moves along: three teams need fewer heats than twenty. @param {ClockMeet} meet @param {string} tier */
const paceOf = (meet, tier) => (tier === 'hs' && !BY_KEY[meet.key ?? ''] ? Math.min(1.35, 0.7 + 0.05 * Math.max(0, (meet.teams ?? 8) - 3)) : 1);

/** When an event goes off, in minutes from the meet's first race (null: this meet has no place for it). @param {ClockMeet} meet @param {string} tier @param {Ev} ev */
export function startOf(meet, tier, ev) {
  const O = orderOf(meet, tier), find = (/** @type {Ev} */ e) => O.find(([x]) => x === e)?.[1];
  if (typeof ev === 'number' && (isField(ev) || isMulti(ev))) { const day = Math.floor(O.reduce((m, [, t]) => Math.max(m, t), 0) / DAY) * DAY; return O.reduce((m, [, t]) => (t >= day ? Math.min(m, t) : m), Infinity) + (FIELD.find(([e]) => e === ev)?.[1] ?? 0); }
  let at = find(ev) ?? (typeof ev === 'number' ? find(LIKE[ev]) ?? near(O, ev) : undefined);
  if (at === undefined) at = O.reduce((m, [, t]) => Math.max(m, t), 0) + 15; // (a relay the order doesn't have: at the end)
  const d = Math.floor(at / DAY) * DAY;
  return d + Math.round((at - d) * paceOf(meet, tier));
}
/** An event the order doesn't have goes with the nearest one that it does. @param {Order} O @param {number} ev */
function near(O, ev) {
  const m = evMeters(ev);
  let best = /** @type {[number, number] | null} */ (null);
  for (const [e, t] of O) { if (typeof e !== 'number') continue; const d = Math.abs(Math.log(evMeters(e) / m)); if (!best || d < best[0]) best = [d, t]; }
  return best?.[1];
}
/** Events in the order they are run. @template {Ev} E @param {ClockMeet} meet @param {string} tier @param {E[]} evs @returns {{ ev: E, at: number }[]} */
export const timetable = (meet, tier, evs) => evs.map((ev) => ({ ev, at: startOf(meet, tier, ev) })).sort((a, b) => a.at - b.at || Number(typeof a.ev === 'string') - Number(typeof b.ev === 'string'));
/** @param {ClockMeet} meet @param {string} tier @param {Ev} a @param {Ev} b which is run first */
export const runsFirst = (meet, tier, a, b) => startOf(meet, tier, a) - startOf(meet, tier, b);

// --- what it costs -----------------------------------------------------------------------------------------
/** How much a race takes out of you, a 1500 being 1. @param {Ev} ev */
export function toll(ev) {
  const m = typeof ev === 'string' ? (ev === 'dmr' ? 1200 : Number(ev.split('x')[1]) || 800) : evMeters(ev);
  return m < 700 ? 0.6 : m < 1000 ? 0.85 : m < 2500 ? 1 : m < 4000 ? 1.05 : m < 8000 ? 1.12 : 1.3;
}
/** What one race costs another `gap` minutes later, as a part of the time (0.01 is 1%). @param {Ev} ev the one before @param {number} gap */
export function costOf(ev, gap) {
  const g = Math.max(5, gap), long = typeof ev === 'number' ? evMeters(ev) : 0;
  return toll(ev) * (0.04 * Math.exp(-g / 50) + 0.013 * Math.exp(-g / 240)) + (long >= 8000 ? 0.007 : long >= 4500 ? 0.0025 : 0) * Math.exp(-g / DAY);
}
/**
 * What the races before this one cost it: all of them, the nearest the most. A big engine gets over a race sooner.
 * @param {{ ev: Ev, at: number, eased?: number }[]} before eased: 0 (all out) to 1 (jogged in) @param {number} at @param {number} [end] the runner's Endurance
 */
export function tired(before, at, end = 60) {
  const all = before.filter((x) => x.at < at).reduce((s, x) => s + costOf(x.ev, at - x.at) * (1 - 0.6 * (x.eased ?? 0)), 0);
  return Math.min(0.08, all * Math.min(1.2, Math.max(0.75, 1.3 - 0.005 * end)));
}
/** "35 min", "2 h 20 min", "the next day", "two days". @param {number} gap minutes */
export function restText(gap) {
  const days = Math.round(gap / DAY);
  if (gap >= 16 * 60) return days <= 1 ? 'a day' : `${['', '', 'two', 'three', 'four'][days] ?? days} days`;
  if (gap < 90) return `${gap} min`;
  return gap % 60 ? `${Math.floor(gap / 60)} h ${gap % 60} min` : `${gap / 60} h`;
}
/** A meet's first race, by the clock (minutes after midnight). @param {ClockMeet} meet @param {string} tier */
function firstGun(meet, tier) {
  if (meet.key === 'tstate') return 9 * 60 + 45;
  if (meet.key === 'tregional' || meet.key === 'tncaa') return 17 * 60 + 5;
  if (tier === 'hs') return meet.champ === 'League' || meet.key === 'topen' || meet.key === 'iopen' ? 16 * 60 : 11 * 60;
  if (tier === 'pro') return meet.indoor ? 16 * 60 : 19 * 60;
  return meet.key === 'tpj' || meet.champ || meet.big ? 17 * 60 : 13 * 60;
}
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** How many days a meet takes. @param {ClockMeet} meet @param {string} tier */
export const daysOf = (meet, tier) => 1 + Math.max(...orderOf(meet, tier).map(([, t]) => Math.floor(t / DAY)));
/** When that is: "Friday 1:10 pm", or "1:10 pm" at a one-day meet. A meet ends on a Saturday (a small one is midweek). @param {ClockMeet} meet @param {string} tier @param {number} at @param {{ at: number, t: string } | null} [known] a race whose time of day is known (data/hours.js), 'HH:MM': the rest go by it */
export function clockAt(meet, tier, at, known = null) {
  const n = daysOf(meet, tier), day = Math.floor(at / DAY), gun = known ? Number(known.t.slice(0, 2)) * 60 + Number(known.t.slice(3)) - (known.at % DAY) : firstGun(meet, tier), m = (gun + (at % DAY) + DAY) % DAY, h = Math.floor(m / 60);
  const t = `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  return n > 1 ? `${DAYS[(6 - (n - 1) + day + 7) % 7]} ${t}` : t;
}
