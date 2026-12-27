// What a sprinter, a jumper, a thrower or an all-rounder is made of, and what it is worth in each event (docs/events-plan.md, 7).
//
// `tf` is its own set of ratings, 0 to 99, beside the seven running ones (`ath.a`), which keep their meaning: no race already in
// the game reads `tf`, so none changes. Anyone without `tf` gets it worked out from who they are and how they run, the same every
// time, and never from a race's generator.
//
// Each event has a level from 0 to 99, the ratings that matter in it weighed together, and a table of what each level is worth on
// an ordinary day. The tables are ours, set against real results: about 70 is 8th at a big school state meet, 80 its winner, 88
// 8th at the NCAA championships, 95 8th in a world final and 99 its winner. The checks are in tests/meetEvent.test.js.

import { clamp, hashStr } from '../util.js';
import { H55, H60, H100, H110, H300, H400, HJ, PV, LJ, TJ, SP, DT, HT, WT, JT, PEN, HEPI, HEP, DEC, PENO, isMulti, biggerWins } from '../data/events.js';
import { partRules } from '../data/eventRules.js';
import { makeAthlete } from './athlete.js';
import { points } from './eventPoints.js';

/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {{ start: number, hurdle: number, high: number, vault: number, horiz: number, shot: number, disc: number, hammer: number, jav: number }} Tec */
/**
 * vel: top speed; pow: strength and power; spr: spring; hold: holding speed; tec: technique, by event group. Each 0 to 99.
 * @typedef {{ vel: number, pow: number, spr: number, hold: number, tec: Tec }} Tf
 * @typedef {{ id?: string, last?: string, sex?: string, a?: Partial<import('./types.js').Ratings>, tf?: Tf, hrd?: number }} Someone
 */

// --- the ratings of anyone -----------------------------------------------------------------------
/** 0 to 1, the same for a person and a word every time. @param {Someone} ath @param {string} word */
const luck = (ath, word) => (hashStr(`${word}:${ath.id ?? ath.last ?? 'x'}`) % 1000) / 999;

/**
 * A person's ratings for these events: their own, or a distance runner's, from how they run. A runner with a kick is quick for a
 * distance runner and no more; none of them can throw.
 * @param {Someone} ath @returns {Tf}
 */
export function tfOf(ath) {
  if (ath.tf) return ath.tf;
  const { end = 50, spd = 50, kck = 50, iq = 50 } = ath.a ?? {};
  /** @param {string} w @param {number} at @param {number} spread */
  const r = (w, at, spread) => Math.round(clamp(at + (luck(ath, w) - 0.5) * 2 * spread, 1, 90));
  return {
    vel: r('vel', 12 + 0.34 * kck + 0.16 * spd, 9), pow: r('pow', 22 + 0.06 * kck, 9), spr: r('spr', 24 + 0.14 * kck, 11),
    hold: r('hold', 25 + 0.3 * end + 0.3 * spd, 6),
    tec: {
      start: r('start', 14 + 0.14 * kck, 8), hurdle: r('hurdle', 14 + 0.1 * iq, 10), high: r('high', 16, 9), vault: r('vault', 7, 5),
      horiz: r('horiz', 18, 9), shot: r('shot', 12, 7), disc: r('disc', 9, 6), hammer: r('hammer', 5, 4), jav: r('jav', 12, 8),
    },
  };
}

// --- what counts in each event --------------------------------------------------------------------
/** The ratings that matter, and how much: they add up to 1. `end`, `spd`: the running ones, in a multi's last race. @type {Record<number, Record<string, number>>} */
const WEIGHTS = {
  55: { vel: 0.56, start: 0.28, pow: 0.16 }, 60: { vel: 0.58, start: 0.26, pow: 0.16 }, 100: { vel: 0.68, start: 0.14, hold: 0.1, pow: 0.08 },
  200: { vel: 0.62, hold: 0.28, start: 0.1 }, 300: { vel: 0.53, hold: 0.41, start: 0.06 }, 400: { vel: 0.45, hold: 0.5, start: 0.05 },
  [H55]: { hurdle: 0.4, vel: 0.34, start: 0.16, pow: 0.1 }, [H60]: { hurdle: 0.4, vel: 0.35, start: 0.15, pow: 0.1 },
  [H100]: { hurdle: 0.4, vel: 0.41, start: 0.08, hold: 0.06, pow: 0.05 }, [H110]: { hurdle: 0.4, vel: 0.41, start: 0.08, hold: 0.06, pow: 0.05 },
  [H300]: { hurdle: 0.3, vel: 0.36, hold: 0.31, start: 0.03 }, [H400]: { hurdle: 0.26, vel: 0.33, hold: 0.39, start: 0.02 },
  [HJ]: { spr: 0.45, high: 0.35, vel: 0.1, pow: 0.1 }, [PV]: { vault: 0.5, vel: 0.25, pow: 0.15, spr: 0.1 },
  [LJ]: { vel: 0.4, spr: 0.35, horiz: 0.25 }, [TJ]: { spr: 0.45, horiz: 0.3, vel: 0.25 },
  [SP]: { pow: 0.6, shot: 0.4 }, [DT]: { pow: 0.5, disc: 0.5 }, [HT]: { hammer: 0.55, pow: 0.45 }, [WT]: { pow: 0.6, hammer: 0.4 },
  [JT]: { jav: 0.55, pow: 0.35, vel: 0.1 },
  800: { end: 0.42, hold: 0.33, vel: 0.25 }, 1000: { end: 0.5, hold: 0.28, vel: 0.12, spd: 0.1 }, 1500: { end: 0.6, hold: 0.2, vel: 0.1, spd: 0.1 },
};
/** Has an event a level here: all of these events, and the races that end a multi? @param {number|string} ev */
export const hasLevel = (ev) => Number(ev) in WEIGHTS;
const MAIN = new Set(['vel', 'pow', 'spr', 'hold']);
/** @param {Someone} ath @param {Tf} tf @param {string} k @returns {number} */
function ratingOf(ath, tf, k) {
  if (k === 'end' || k === 'spd') return ath.a?.[k] ?? 50;
  return MAIN.has(k) ? tf[/** @type {'vel'} */ (k)] : tf.tec[/** @type {keyof Tec} */ (k)];
}
/** A person's level in an event, 0 to 99. @param {Someone} ath @param {number|string} ev */
export function eventLevel(ath, ev) {
  const tf = tfOf(ath), w = WEIGHTS[Number(ev)];
  let q = 0;
  for (const k in w) q += w[k] * ratingOf(ath, tf, k);
  return q;
}

// --- what a level is worth --------------------------------------------------------------------------
const Q = [0, 20, 50, 70, 80, 88, 95, 99, 104];
// Seconds, or meters for a jump or a throw, at each level of Q; the senior hurdles and implements.
/** @type {Record<'M'|'F', Record<number, number[]>>} */
const WORTH = {
  M: {
    60: [9, 8.15, 7.45, 7.04, 6.82, 6.62, 6.53, 6.42, 6.33], 100: [14.6, 13.2, 11.9, 11.14, 10.66, 10.2, 10.0, 9.82, 9.65],
    200: [30.4, 27.2, 24.2, 22.45, 21.5, 20.4, 20.05, 19.6, 19.25], 300: [48, 43, 38.5, 35.6, 34.1, 32.5, 31.9, 31.2, 30.6],
    400: [70, 62, 54.5, 49.7, 47.7, 45.3, 44.5, 43.8, 43.1],
    [H60]: [13, 11, 9.4, 8.5, 8.05, 7.6, 7.49, 7.39, 7.3], [H110]: [27, 22.5, 18.2, 15.65, 14.62, 13.6, 13.25, 13.02, 12.85],
    [H300]: [57, 50, 43.8, 40.4, 38.3, 36.2, 35.1, 34.2, 33.5], [H400]: [82, 72, 62, 56, 53, 49.8, 48.3, 47.1, 46.2],
    [HJ]: [1.2, 1.45, 1.68, 1.85, 1.98, 2.16, 2.25, 2.33, 2.41], [PV]: [1.2, 1.8, 2.75, 3.73, 4.45, 5.45, 5.75, 6.0, 6.2],
    [LJ]: [3.6, 4.6, 5.7, 6.5, 7.12, 7.8, 8.08, 8.36, 8.65], [TJ]: [7.6, 9.4, 11.8, 13.3, 14.4, 16.05, 16.95, 17.7, 18.2],
    [SP]: [5, 7, 10.2, 12.8, 14.9, 19.3, 21.0, 22.3, 23.2], [DT]: [12, 18, 28, 38, 45.8, 61, 65, 69.5, 73], [HT]: [9, 15, 28, 45, 55, 70.5, 77, 82, 85.5],
    [WT]: [5.5, 8, 11.5, 15, 18, 22.9, 24.1, 25.5, 26.5], [JT]: [17, 25, 37, 46, 55.5, 75, 82.5, 88.5, 93],
    800: [205, 170, 134, 118, 112, 107.5, 105, 103.5, 102], 1000: [280, 235, 188, 166, 155, 145, 139, 136, 133], 1500: [440, 370, 300, 265, 245, 225, 216, 212, 208],
  },
  F: {
    60: [10.4, 9.35, 8.4, 7.82, 7.52, 7.22, 7.1, 7.0, 6.92], 100: [17.4, 15.6, 13.8, 12.65, 12.02, 11.25, 11.03, 10.8, 10.6],
    200: [37, 32.5, 28.6, 25.7, 24.4, 22.9, 22.4, 21.85, 21.5], 300: [60, 52, 45.5, 41.3, 39.2, 36.6, 35.7, 34.8, 34.1],
    400: [88, 76, 66, 58.9, 55.6, 51.5, 50.2, 48.8, 47.8],
    [H60]: [15, 12.8, 10.8, 9.45, 8.75, 8.12, 7.95, 7.8, 7.7], [H100]: [30, 25, 19.6, 16.2, 14.55, 12.95, 12.62, 12.35, 12.15],
    [H300]: [78, 66, 54.5, 47.2, 44, 41, 39.8, 38.7, 37.8], [H400]: [105, 90, 77, 66.5, 61.3, 55.8, 54, 52, 50.9],
    [HJ]: [1, 1.18, 1.37, 1.54, 1.68, 1.83, 1.92, 2.0, 2.06], [PV]: [0.9, 1.3, 2, 2.65, 3.42, 4.37, 4.62, 4.85, 5],
    [LJ]: [2.8, 3.5, 4.5, 5.2, 5.65, 6.38, 6.72, 7.02, 7.3], [TJ]: [6, 7.4, 9.2, 10.75, 11.75, 13.2, 14.05, 14.8, 15.4],
    [SP]: [4, 5.5, 8, 10.3, 12.8, 17.6, 19.1, 20.3, 21.3], [DT]: [9, 14, 22, 32, 42.5, 59, 63.8, 67.5, 71], [HT]: [8, 14, 25, 38, 49, 67.5, 72.5, 77.5, 81],
    [WT]: [5.5, 8, 11.5, 15, 17.6, 22.4, 23.8, 25.4, 26.5], [JT]: [9, 14, 23, 31, 38, 56, 61, 64.5, 68.5],
    800: [240, 205, 160, 140, 131, 123, 119, 116.5, 114], 1000: [320, 270, 215, 188, 175, 163, 156, 152, 149], 1500: [500, 425, 340, 300, 280, 252, 241, 236, 231],
  },
};
/** 55 m as a part of 60: the last five meters at top speed. */
const SHORT = { [55]: [60, 0.927], [H55]: [H60, 0.927] };
/**
 * A high school's lighter implements and lower hurdles, as a part of the senior ones. Set so that the state meets' marks come out;
 * no table was found that gives them. The girls' shot, discus, javelin and short hurdles are the women's own.
 * @type {Record<'M'|'F', Record<number, number|undefined>>}
 */
const HS_FACTOR = { M: { [SP]: 1.135, [DT]: 1.125, [WT]: 1.17, [H110]: 0.972, [H55]: 0.985, [H60]: 0.985 }, F: { [WT]: 1 } };

/** A smooth way through the table, always up or always down. @param {number[]} ys @param {number} q */
function through(ys, q) {
  const n = Q.length, x = clamp(q, Q[0], Q[n - 1]);
  let i = 0;
  while (i < n - 2 && x > Q[i + 1]) i++;
  /** @param {number} j */
  const slope = (j) => (ys[j + 1] - ys[j]) / (Q[j + 1] - Q[j]);
  /** @param {number} j the tangent at a point: the harmonic mean of the slopes beside it */
  const tan = (j) => {
    if (j === 0) return slope(0);
    if (j === n - 1) return slope(n - 2);
    const a = slope(j - 1), b = slope(j);
    return (2 * a * b) / (a + b);
  };
  const h = Q[i + 1] - Q[i], t = (x - Q[i]) / h, u = 1 - t;
  return ys[i] * u * u * (1 + 2 * t) + ys[i + 1] * t * t * (3 - 2 * t) + h * t * u * (tan(i) * u - tan(i + 1) * t);
}
/** @param {DivKey} divKey @returns {{ tier: string, sex: 'M'|'F' }} */
export function divOf(divKey) {
  return { tier: { h: 'hs', c: 'college', p: 'pro' }[divKey[0]] ?? 'pro', sex: divKey.endsWith('G') || divKey.endsWith('W') ? 'F' : 'M' };
}
/** What a level is worth on an ordinary day: seconds, or mm. @param {number|string} ev @param {DivKey} divKey @param {number} q */
export function levelMark(ev, divKey, q) {
  const { tier, sex } = divOf(divKey), n = Number(ev);
  const [base, part] = /** @type {Record<number, number[]|undefined>} */ (SHORT)[n] ?? [n, 1];
  const v = through(WORTH[sex][base], q) * part * ((tier === 'hs' ? HS_FACTOR[sex][n] : null) ?? 1);
  return biggerWins(ev) ? v * 1000 : v;
}

// --- marks -------------------------------------------------------------------------------------------
/** The division someone is in if nobody says: a professional's. @param {Someone} ath @returns {DivKey} */
const proOf = (ath) => (ath.sex === 'F' ? 'proW' : 'proM');
/**
 * What someone does on an ordinary day with no wind, not rounded: seconds, mm (the best of a competition) or points. Nothing is drawn.
 * @param {Someone} ath @param {number|string} ev @param {{ divKey?: DivKey, state?: string|null }} [o]
 * @returns {number | null} null: an event with no level here (a distance race, a relay)
 */
export function normalMark(ath, ev, { divKey = proOf(ath), state = null } = {}) {
  if (isMulti(ev)) {
    const { tier, sex } = divOf(divKey);
    const parts = partRules(ev, { tier, sex, indoor: ev === PEN || ev === HEPI, state }).parts ?? [];
    return parts.flat().reduce((sum, p) => sum + points(p, multiPart(p, levelMark(p, divKey, eventLevel(ath, p))), sex), 0);
  }
  return hasLevel(ev) ? levelMark(ev, divKey, eventLevel(ath, ev)) : null;
}
/** Three tries in a multi, not six, are worth a little less. @param {number} ev @param {number} v */
const multiPart = (ev, v) => (biggerWins(ev) && ev !== HJ && ev !== PV ? v * 0.988 : v);

/** @param {Tf} tf @returns {Tf} */
const copy = (tf) => ({ ...tf, tec: { ...tf.tec } });
/** Move the ratings an event asks for by so much. @param {Tf} tf @param {number} ev @param {number} by */
function shift(tf, ev, by) {
  for (const k in WEIGHTS[ev]) {
    if (MAIN.has(k)) tf[/** @type {'vel'} */ (k)] = clamp(tf[/** @type {'vel'} */ (k)] + by, 0, 99);
    else if (k in tf.tec) tf.tec[/** @type {keyof Tec} */ (k)] = clamp(tf.tec[/** @type {keyof Tec} */ (k)] + by, 0, 99);
  }
}
/**
 * The ratings with which someone's ordinary mark in an event is this one: theirs, those the event asks for all moved by the same.
 * A mark nobody could have gives the nearest there is. Theirs aren't changed.
 * @param {Someone} ath @param {number|string} ev @param {number} mark @param {{ divKey?: DivKey, state?: string|null }} [o] @returns {Tf}
 */
export function tfForMark(ath, ev, mark, o = {}) {
  const from = tfOf(ath), n = Number(ev), sex = divOf(o.divKey ?? proOf(ath)).sex;
  const evs = isMulti(ev) ? [100, sex === 'F' ? H100 : H110, HJ, PV, LJ, SP, DT, JT] : [n];
  if (!isMulti(ev) && !hasLevel(ev)) return copy(from);
  let lo = -99, hi = 99, tf = copy(from);
  for (let i = 0; i < 22; i++) {
    const by = (lo + hi) / 2;
    tf = copy(from);
    if (isMulti(ev)) shiftAll(tf, by); else shift(tf, evs[0], by);
    const v = normalMark({ ...ath, tf }, ev, o) ?? 0;
    if (biggerWins(ev) ? v < mark : v > mark) lo = by; else hi = by;
  }
  /** @param {number} x */
  const r1 = (x) => Math.round(x * 10) / 10;
  return { vel: r1(tf.vel), pow: r1(tf.pow), spr: r1(tf.spr), hold: r1(tf.hold), tec: /** @type {Tec} */ (Object.fromEntries(Object.entries(tf.tec).map(([k, x]) => [k, r1(x)]))) };
}
/** @param {Tf} tf @param {number} by */
function shiftAll(tf, by) {
  for (const k of /** @type {const} */ (['vel', 'pow', 'spr', 'hold'])) tf[k] = clamp(tf[k] + by, 0, 99);
  for (const k of /** @type {(keyof Tec)[]} */ (Object.keys(tf.tec))) tf.tec[k] = clamp(tf.tec[k] + by, 0, 99);
}

// --- making one ----------------------------------------------------------------------------------------
/** What each kind of athlete has of what their own event doesn't ask for, as a part of their level: [speed, power, spring, holding]. */
const REST = { spr: [0.95, 0.72, 0.75, 0.8], jmp: [0.8, 0.66, 0.85, 0.62], thr: [0.55, 0.9, 0.55, 0.4], mul: [1, 1, 1, 1] };
/** @param {number} ev */
const restOf = (ev) => {
  if (isMulti(ev)) return REST.mul;
  if ((ev >= HJ && ev <= TJ)) return REST.jmp;
  return ev >= SP ? REST.thr : REST.spr;
};
/** What a multi's level is worth, points, at each level of Q; and about what level that takes in each part of it. @type {Record<number, number[]>} */
const MULTI = {
  [DEC]: [500, 1700, 3900, 5600, 6700, 7750, 8330, 8780, 9100], [HEPI]: [400, 1300, 3000, 4300, 5000, 5650, 6050, 6430, 6700],
  [HEP]: [300, 1000, 2650, 4100, 5000, 5750, 6370, 6800, 7200], [PEN]: [300, 900, 2100, 3150, 3700, 4150, 4500, 4800, 5000],
  [PENO]: [250, 800, 1950, 2800, 3300, 3750, 4150, 4400, 4600],
};
const PART_OF = 0.87;
/** Which multis have a hammer in them: none; and the ones with a vault, a discus or a javelin. @type {Record<number, (keyof Tec)[]>} */
const NOT_IN = {
  [DEC]: ['hammer'], [HEP]: ['hammer', 'disc', 'vault'], [HEPI]: ['hammer', 'disc', 'jav'], [PEN]: ['hammer', 'disc', 'vault', 'jav'], [PENO]: ['hammer', 'disc', 'vault', 'jav'],
};
/**
 * A sprinter, hurdler, jumper, thrower or all-rounder. level: about what theirs is in the event (see the top of this page); the
 * rest of `o` is makeAthlete's (nation, age, tier and so on). It draws from the generator it is given.
 * @param {import('../util.js').RNG} rng @param {{ ev: number|string, level?: number, spread?: number } & Record<string, any>} o @returns {Athlete & { tf: Tf }}
 */
export function makeEventAthlete(rng, { ev, level = 60, spread = 4, ...o }) {
  const n = Number(ev) || 100, multi = isMulti(n);
  const at = clamp(rng.normal(level, spread), 5, 99), part = multi ? at * PART_OF : at;
  // they can run, a little: a 400 runner more than a shot putter
  const ath = makeAthlete(rng, { ...o, level: clamp(multi ? 18 + 0.55 * at : 22 + 0.2 * at, 20, 70), spread: 6 });
  const [v, p, s, h] = restOf(n);
  /** @param {number} k @param {number} [sd] */
  const r = (k, sd = 5) => clamp(rng.normal(part * k, sd), 1, 99);
  /** @type {Tf} */
  const tf = {
    vel: r(v), pow: r(p), spr: r(s), hold: r(h),
    tec: { start: r(0.6), hurdle: r(0.35), high: r(0.35), vault: r(0.15), horiz: r(0.4), shot: r(0.35), disc: r(0.3), hammer: r(0.15), jav: r(0.25) },
  };
  const own = multi ? /** @type {(keyof Tec)[]} */ (Object.keys(tf.tec)).filter((k) => !NOT_IN[n].includes(k)) : [];
  for (const k of own) tf.tec[k] = r(1, 7);
  const out = /** @type {Athlete & { tf: Tf }} */ (ath);
  if (multi) { out.tf = tf; out.tf = tfForMark(out, n, through(MULTI[n], at)); return out; }
  // what the event asks for is moved until their level is the one drawn, some of it above and some below
  for (const k in WEIGHTS[n]) {
    const x = clamp(rng.normal(at, 5), 1, 99);
    if (MAIN.has(k)) tf[/** @type {'vel'} */ (k)] = x; else if (k in tf.tec) tf.tec[/** @type {keyof Tec} */ (k)] = x;
  }
  out.tf = tf;
  for (let i = 0; i < 4; i++) shift(tf, n, at - eventLevel(out, n));
  return out;
}
