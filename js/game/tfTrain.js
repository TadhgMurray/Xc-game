// A week's training for sprinters, jumpers, throwers and multi-eventers. Fitness, fatigue and form are the runners' own
// (training.js); the week raises the ratings in ath.tf instead of the distance ones, as far as talent and age let it.

import { clamp } from '../util.js';
import { reachAt } from './training.js';
import { getTf, setTf, tecOf, TECS, toEv, allRound } from './tfGroups.js';

/** @typedef {import('../util.js').RNG} RNG */
/** @typedef {import('./tfGroups.js').Grp} Grp */
/** @typedef {import('./tfGroups.js').Tf} Tf */
/** @typedef {import('./tfGroups.js').Body4} Body4 */
/** @typedef {import('./tfGroups.js').Tec} Tec */
/** @typedef {import('./tfGroups.js').TfMod} TfMod */
/** @typedef {import('./career.js').Tier} Tier */
/**
 * What the week needs of an athlete.
 * @typedef {{ tf: Tf, pot: number, age: number, fitness: number, fatigue: number, injury: number, morale: number,
 *   vols?: number[], sharp?: number, stale?: number }} TfAthlete vols: the last weeks' load, 1 a usual one
 * @typedef {{ preset: string, vol: number, tec?: Tec | null, auto?: boolean, g?: Grp }} TfPlan vol: 1 is the level's usual amount; g: whose week it is, for someone in two groups
 */
/** A day: its name, how much (times the week's amount) and of what. @typedef {[string, number, string, 1?]} DayDef */
/** @typedef {import('./tfGroups.js').AnyGrp} AnyGrp */
/** @typedef {{ run?: Partial<Record<'end' | 'spd' | 'hil' | 'kck' | 'iq' | 'con', number>>, label: string, k: number, gain: TfMod & { tec?: number }, days: DayDef[], hurt: string }} PresetDef */

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** @type {Record<string, DayDef>} */
const D = { off: ['Off', 0, ''], lift: ['Lift', 0, 'Heavy'], fast: ['Lift', 0, 'Fast'], light: ['Lift', 0, 'Light'], jog: ['Easy', 0, 'Drills'] };
const OFF = D.off, LIFT = D.lift, FAST = D.fast, LIGHT = D.light, JOG = D.jog;

/** the throws a week that are usual, and the like: what the slider counts @type {Record<AnyGrp, { label: string, n: number, step: number }>} */
export const VOLUME = {
  dist: { label: 'Miles a week', n: 60, step: 1 },
  spr: { label: 'Fast meters a week', n: 2400, step: 100 }, jmp: { label: 'Jumps a week', n: 60, step: 5 },
  thr: { label: 'Throws a week', n: 110, step: 5 }, mul: { label: 'Hours a week', n: 16, step: 1 },
};
/** @type {Record<Tier, number>} a high school week is shorter, a pro's longer */
export const TIER_VOL = { hs: 0.7, college: 1, pro: 1.2 };
export const VOL_MIN = 0.3, VOL_MAX = 1.8;

/** @type {Record<AnyGrp, Record<string, PresetDef>>} */
export const PRESETS = {
  dist: {
    base: { label: 'Base', k: 1.05, gain: {}, run: { end: 0.2, hil: 0.06, con: 0.05 }, hurt: 'shin',
      days: [['Easy', 6, 'mi'], ['Steady', 8, 'mi', 1], ['Easy', 6, 'mi'], ['Hills', 8, '200 m', 1], ['Easy', 5, 'mi'], ['Long', 12, 'mi', 1], OFF] },
    tempo: { label: 'Tempo', k: 1.1, gain: {}, run: { end: 0.22, iq: 0.06, con: 0.08 }, hurt: 'shin',
      days: [['Easy', 6, 'mi'], ['Tempo', 5, 'mi', 1], ['Easy', 6, 'mi'], ['Easy', 6, 'mi'], ['Cruise', 5, '1000 m', 1], ['Long', 11, 'mi', 1], OFF] },
    reps: { label: 'Intervals', k: 1.2, gain: {}, run: { end: 0.16, spd: 0.14, kck: 0.06 }, hurt: 'hamstring',
      days: [['Easy', 6, 'mi'], ['Reps', 6, '800 m', 1], ['Easy', 6, 'mi'], ['Reps', 10, '400 m', 1], ['Easy', 5, 'mi'], ['Long', 10, 'mi', 1], OFF] },
    speed: { label: 'Speed', k: 1.05, gain: {}, run: { spd: 0.2, kck: 0.18 }, hurt: 'hamstring',
      days: [['Easy', 6, 'mi'], ['Reps', 8, '200 m', 1], ['Easy', 6, 'mi'], ['Reps', 4, '300 m', 1], ['Easy', 5, 'mi'], ['Long', 9, 'mi'], OFF] },
    meet: { label: 'Meet week', k: 0.6, gain: {}, run: { kck: 0.04 }, hurt: 'shin',
      days: [['Easy', 5, 'mi'], ['Reps', 4, '300 m', 1], ['Easy', 5, 'mi'], ['Easy', 4, 'mi'], OFF, ['Easy', 3, 'mi'], ['Long', 8, 'mi']] },
    rest: { label: 'Rest', k: 0.35, gain: {}, run: {}, hurt: 'shin', days: [['Easy', 4, 'mi'], OFF, ['Easy', 4, 'mi'], OFF, ['Easy', 4, 'mi'], ['Easy', 5, 'mi'], OFF] },
  },
  spr: {
    base: { label: 'Base', k: 1.05, gain: { hold: 0.3, pow: 0.16, vel: 0.05 }, hurt: 'shin',
      days: [['Tempo', 8, '200 m', 1], LIFT, ['Hills', 8, '60 m', 1], JOG, ['Tempo', 6, '300 m', 1], LIFT, OFF] },
    starts: { label: 'Starts', k: 1, gain: { pow: 0.24, tec: 0.28, vel: 0.08 }, hurt: 'groin',
      days: [['Blocks', 8, '30 m', 1], FAST, ['Tempo', 6, '200 m'], ['Blocks', 6, '40 m', 1], JOG, LIFT, OFF] },
    speed: { label: 'Speed', k: 1.1, gain: { vel: 0.3, pow: 0.08, tec: 0.08 }, hurt: 'hamstring',
      days: [['Starts', 8, '30 m', 1], FAST, ['Tempo', 8, '200 m'], ['Flys', 5, '30 m', 1], JOG, LIGHT, OFF] },
    hold: { label: 'Speed endurance', k: 1.25, gain: { hold: 0.38, vel: 0.1 }, hurt: 'hamstring',
      days: [['Reps', 4, '150 m', 1], LIFT, JOG, ['Reps', 3, '250 m', 1], ['Drills', 6, '60 m'], LIGHT, OFF] },
    hurdles: { label: 'Hurdles', k: 1.05, gain: { tec: 0.42, vel: 0.08, hold: 0.05 }, hurt: 'hip',
      days: [['Hurdles', 6, '5 hurdles', 1], FAST, ['Tempo', 6, '200 m'], ['Hurdles', 5, '8 hurdles', 1], JOG, LIGHT, OFF] },
    meet: { label: 'Meet week', k: 0.6, gain: { vel: 0.05, tec: 0.05 }, hurt: 'hamstring',
      days: [['Starts', 4, '30 m', 1], LIGHT, JOG, ['Flys', 2, '30 m'], OFF, JOG, OFF] },
    rest: { label: 'Rest', k: 0.35, gain: {}, hurt: 'shin', days: [JOG, OFF, JOG, OFF, JOG, OFF, OFF] },
  },
  jmp: {
    base: { label: 'Base', k: 1.05, gain: { pow: 0.24, vel: 0.08, spr: 0.08 }, hurt: 'shin',
      days: [['Bounds', 8, '30 m', 1], LIFT, ['Tempo', 6, '200 m'], ['Short run', 12, 'jumps', 1], LIFT, JOG, OFF] },
    spring: { label: 'Bounding', k: 1.2, gain: { spr: 0.34, pow: 0.08 }, hurt: 'ankle',
      days: [['Bounds', 10, '30 m', 1], LIFT, JOG, ['Hops', 8, '30 m', 1], FAST, JOG, OFF] },
    speed: { label: 'Speed', k: 1.05, gain: { vel: 0.3, tec: 0.06 }, hurt: 'hamstring',
      days: [['Flys', 6, '30 m', 1], FAST, JOG, ['Run-ups', 8, 'runs', 1], LIGHT, JOG, OFF] },
    tec: { label: 'Technique', k: 1, gain: { tec: 0.42, spr: 0.08 }, hurt: 'heel',
      days: [['Short run', 14, 'jumps', 1], LIGHT, ['Drills', 8, 'run-ups'], ['Full run', 8, 'jumps', 1], FAST, JOG, OFF] },
    meet: { label: 'Meet week', k: 0.6, gain: { tec: 0.06, spr: 0.04 }, hurt: 'heel',
      days: [['Run-ups', 6, 'runs', 1], LIGHT, JOG, ['Pop-ups', 5, 'jumps'], OFF, JOG, OFF] },
    rest: { label: 'Rest', k: 0.35, gain: {}, hurt: 'ankle', days: [JOG, OFF, JOG, OFF, JOG, OFF, OFF] },
  },
  thr: {
    volume: { label: 'Volume', k: 1.15, gain: { tec: 0.3, pow: 0.1 }, hurt: 'back',
      days: [['Throw', 35, 'throws', 1], LIFT, ['Throw', 40, 'throws', 1], LIFT, ['Throw', 35, 'throws', 1], JOG, OFF] },
    strength: { label: 'Strength', k: 1.15, gain: { pow: 0.36 }, hurt: 'back',
      days: [LIFT, ['Throw', 25, 'heavy', 1], LIFT, ['Throw', 25, 'heavy', 1], LIFT, ['Jumps', 6, 'sprints'], OFF] },
    power: { label: 'Power', k: 1.1, gain: { vel: 0.24, pow: 0.14, tec: 0.06 }, hurt: 'knee',
      days: [['Throw', 30, 'throws', 1], FAST, ['Throw', 40, 'throws', 1], FAST, ['Throw', 25, 'light', 1], ['Jumps', 6, 'sprints'], OFF] },
    tec: { label: 'Technique', k: 0.95, gain: { tec: 0.42 }, hurt: 'elbow',
      days: [['Drills', 40, 'throws', 1], LIGHT, ['Throw', 30, 'light', 1], LIFT, ['Throw', 30, 'throws', 1], JOG, OFF] },
    meet: { label: 'Meet week', k: 0.6, gain: { tec: 0.06, vel: 0.04 }, hurt: 'knee',
      days: [['Throw', 20, 'throws', 1], FAST, ['Throw', 15, 'light', 1], JOG, OFF, JOG, OFF] },
    rest: { label: 'Rest', k: 0.35, gain: {}, hurt: 'back', days: [JOG, OFF, LIGHT, OFF, JOG, OFF, OFF] },
  },
  mul: {
    base: { label: 'Base', k: 1.1, gain: { pow: 0.18, hold: 0.18, spr: 0.08, vel: 0.05 }, hurt: 'shin',
      days: [['Tempo', 6, '200 m', 1], LIFT, ['Throw', 30, 'throws', 1], ['Hills', 8, '60 m', 1], LIFT, JOG, OFF] },
    speed: { label: 'Speed', k: 1.1, gain: { vel: 0.26, spr: 0.12, tec: 0.05 }, hurt: 'hamstring',
      days: [['Flys', 5, '30 m', 1], FAST, ['Jumps', 10, 'jumps', 1], JOG, ['Hurdles', 5, '5 hurdles', 1], LIFT, OFF] },
    tec1: { label: 'Jumps & hurdles', k: 1.1, gain: { tec: 0.3, spr: 0.1 }, hurt: 'heel',
      days: [['Hurdles', 6, '5 hurdles', 1], LIFT, ['Jumps', 12, 'jumps', 1], JOG, ['Vault', 10, 'jumps', 1], LIGHT, OFF] },
    tec2: { label: 'Throws', k: 1, gain: { tec: 0.3, pow: 0.12 }, hurt: 'elbow',
      days: [['Shot', 25, 'throws', 1], LIFT, ['Discus', 25, 'throws', 1], JOG, ['Javelin', 20, 'throws', 1], LIFT, OFF] },
    meet: { label: 'Meet week', k: 0.6, gain: { tec: 0.05, vel: 0.03 }, hurt: 'hamstring',
      days: [['Hurdles', 3, '5 hurdles', 1], LIGHT, ['Run-ups', 6, 'runs'], JOG, OFF, JOG, OFF] },
    rest: { label: 'Rest', k: 0.35, gain: {}, hurt: 'back', days: [JOG, OFF, JOG, OFF, JOG, OFF, OFF] },
  },
};
/** the technique a multi's two technique weeks work on @type {Record<string, Tec[]>} */
const HALF = { tec1: ['hurdle', 'high', 'horiz', 'vault'], tec2: ['shot', 'disc', 'jav'] };

/** @param {AnyGrp} g @param {string} k @returns {PresetDef} */
export const presetOf = (g, k) => (Object.hasOwn(PRESETS[g], k) ? PRESETS[g][k] : Object.values(PRESETS[g])[0]);
/** The presets to pick from: the hurdles week only for a hurdler. @param {AnyGrp} g @param {number[]} evs */
export const presetsFor = (g, evs) => Object.keys(PRESETS[g]).filter((k) => k !== 'hurdles' || evs.some((e) => tecOf(e).includes('hurdle')));

/** The week, day by day. @param {AnyGrp} g @param {TfPlan} plan @param {Tier} tier */
export function weekDays(g, plan, tier) {
  const v = plan.vol * TIER_VOL[tier];
  return presetOf(g, plan.preset).days.map(([name, n, what, key], i) => {
    const x = n ? Math.max(1, Math.round(n * v)) : 0, reps = /\d/.test(what);
    let sub = what;
    if (x) sub = reps ? `${x} × ${what}` : `${x} ${what}`;
    return { day: DAYS[i], name, sub, key: !!key };
  });
}

const AGE_K = /** @type {[number, number][]} */ ([[17, 1.25], [21, 1], [27, 0.7], [31, 0.35]]);
/** @param {number} age */
const ageK = (age) => AGE_K.find(([lim]) => age <= lim)?.[1] ?? 0.1;
/** Technique goes on improving when strength and speed don't. @param {number} age */
const tecK = (age) => Math.max(0.6, ageK(age));

/**
 * The most of a rating someone can have at their age. A technique they don't train stays low, so a new event takes a year or so.
 * @param {{ pot: number, age: number, sex?: string }} a @param {Body4 | Tec} k @param {TfMod | null} [mod] their type's @param {string} [g] their group
 */
export const topOf = (a, k, mod = null, g = '') => {
  const top = toEv(reachAt(a.pot, a.age) + 4 + (mod?.[k] ?? 0) * 0.6);
  return clamp(g === 'mul' ? allRound(top, a.sex) : top, 1, 99);
};

/** @param {TfAthlete} a @param {Body4 | Tec} k @param {number} d @param {RNG} rng @param {{ mod: TfMod | null, g: string }} o */
function raise(a, k, d, rng, { mod, g }) {
  if (d <= 0) return 0;
  const now = getTf(a.tf, k), top = topOf(a, k, mod, g);
  const isTec = TECS.includes(/** @type {Tec} */ (k));
  // (what's furthest behind comes fastest: a technique never trained, above all)
  const room = clamp((top - now) / (isTec ? 26 : 30), 0, isTec ? 2 : 1.3);
  const up = d * (isTec ? tecK(a.age) : ageK(a.age)) * room * (0.8 + rng.next() * 0.4);
  setTf(a.tf, k, now + up);
  return up;
}

/** Which technique a week's work goes to, as shares of it. @param {number[]} evs @param {TfPlan} plan @returns {[Tec, number][]} */
export function tecShares(evs, plan) {
  const half = HALF[plan.preset];
  /** @type {Partial<Record<Tec, number>>} */
  const w = {};
  evs.forEach((ev, i) => tecOf(ev).filter((t) => !half || half.includes(t)).forEach((t, j) => {
    w[t] = (w[t] ?? 0) + (i ? 0.6 : 1) * (half || evs.length > 2 || tecOf(ev).length > 2 ? 1 : 1 / (1 + j));
  }));
  if (plan.tec && w[plan.tec]) w[plan.tec] = Number(w[plan.tec]) * 2;
  const list = /** @type {[Tec, number][]} */ (Object.entries(w)), sum = list.reduce((s, [, x]) => s + x, 0) || 1;
  // (more than one to learn: a little more is learned in all, each a good deal less)
  const all = Math.min(half ? 3.4 : 2.4, 1 + (half ? 0.75 : 0.25) * (list.length - 1));
  return list.map(([t, x]) => [t, (x / sum) * all]);
}

/** The chance of getting hurt this week. @param {TfAthlete} a @param {number} load @param {number} vol @param {number} riskMul */
export function hurtRisk(a, load, vol, riskMul = 1) {
  const h = (a.vols ?? []).slice(-3), avg = h.length ? h.reduce((s, x) => s + x, 0) / h.length : vol;
  const fat = clamp(a.fatigue * 0.55 + load * 0.42, 0, 1.6), ramp = vol / Math.max(0.3, avg);
  return clamp((0.007 + 0.09 * Math.max(0, fat - 0.82) + 0.08 * Math.max(0, ramp - 1.15)) * riskMul, 0.002, 0.5);
}

/** A thrower's work goes into two ratings and a multi-eventer's into a dozen: this keeps their years about level. @type {Record<Grp, number>} */
const PACE = { spr: 1.05, jmp: 1.45, thr: 0.85, mul: 2.4 };
/**
 * One week. Out injured, nothing is trained.
 * @param {TfAthlete} a
 * @param {{ g: Grp, plan: TfPlan, evs: number[], rng: RNG, mod?: TfMod | null, devMul?: number, riskMul?: number, race?: boolean, of?: Grp }} o race: a meet this week; of: the athlete's own group, when the week is another one's
 * @returns {{ gains: TfMod, risk: number, hurt: { what: string, weeks: number } | null }}
 */
export function trainTf(a, { g, plan, evs, rng, mod = null, devMul = 1, riskMul = 1, race = false, of = g }) {
  if (a.injury > 0) {
    a.injury--;
    a.fitness = clamp(a.fitness - 0.05, 0, 1.3);
    a.fatigue = clamp(a.fatigue * 0.5, 0, 1.5);
    a.vols = [...(a.vols ?? []), plan.vol * 0.3].slice(-8);
    return { gains: {}, risk: 0, hurt: null };
  }
  const p = presetOf(g, plan.preset), vol = plan.vol * (race ? 0.85 : 1), load = p.k * vol;
  const risk = hurtRisk(a, load, vol, riskMul);
  a.fatigue = clamp(a.fatigue * 0.55 + load * 0.42, 0, 1.6);
  a.fitness = clamp(a.fitness + (Math.min(1.25, load * 0.9) - a.fitness) * 0.22, 0, 1.3);
  /** @type {TfMod} */
  const gains = {}, k = Math.min(1.3, load + 0.1) * devMul * PACE[g] * (a.fatigue > 1 ? 0.7 : 1);
  /** @param {Body4 | Tec} key @param {number} d */
  const add = (key, d) => { const x = raise(a, key, d * k, rng, { mod, g: of }); if (x) gains[key] = (gains[key] ?? 0) + x; };
  for (const b of /** @type {Body4[]} */ (['vel', 'pow', 'spr', 'hold'])) add(b, p.gain[b] ?? 0);
  if (p.gain.tec) for (const [t, w] of tecShares(evs, plan)) add(t, p.gain.tec * w);
  a.vols = [...(a.vols ?? []), vol].slice(-8);
  const hurt = rng.chance(risk) ? { what: p.hurt, weeks: rng.int(1, 4) } : null;
  if (hurt) a.injury = hurt.weeks;
  return { gains, risk, hurt };
}

/** A distance runner's week, for a coach who has them beside another group: the ratings in `a.a` rise with it.
 * @param {{ a: import('../sim/types.js').Ratings, pot: number, fitness: number, fatigue: number, injury: number, vols?: number[] }} k
 * @param {{ plan: TfPlan, rng: RNG, devMul?: number, race?: boolean }} o @returns {{ what: string, weeks: number } | null} hurt */
export function trainRun(k, { plan, rng, devMul = 1, race = false }) {
  if (k.injury > 0) { k.injury--; k.fitness = clamp(k.fitness - 0.05, 0, 1.3); k.fatigue *= 0.5; return null; }
  const p = presetOf('dist', plan.preset), vol = plan.vol * (race ? 0.85 : 1), load = p.k * vol, risk = hurtRisk(/** @type {TfAthlete} */ (/** @type {unknown} */ (k)), load, vol);
  k.fatigue = clamp(k.fatigue * 0.55 + load * 0.42, 0, 1.6);
  k.fitness = clamp(k.fitness + (Math.min(1.25, load * 0.9) - k.fitness) * 0.22, 0, 1.3);
  const m = Math.min(1.3, load + 0.1) * devMul * (k.fatigue > 1 ? 0.7 : 1);
  for (const x of /** @type {const} */ (['end', 'spd', 'hil', 'kck', 'iq', 'con'])) k.a[x] = clamp(k.a[x] + (p.run?.[x] ?? 0) * 2.1 * m * clamp((k.pot - 4 - k.a[x]) / 25, 0, 1.2) * (0.6 + rng.next() * 0.8), 1, 99);
  k.vols = [...(k.vols ?? []), vol].slice(-8);
  if (!rng.chance(risk)) return null;
  const hurt = { what: p.hurt, weeks: rng.int(1, 4) };
  k.injury = hurt.weeks;
  return hurt;
}

/** What a year does for the body, by age: up to it, and how much. @type {[number, number][]} */
const BY_AGE = [[15, 2.6], [17, 2], [19, 1.3], [22, 0.6], [29, 0.1], [32, -0.8]];
/**
 * A year older: growing up adds a little of everything, up to what the age allows, and past 30 takes some away.
 * @param {TfAthlete} a @param {RNG} rng @param {TfMod | null} [mod] @param {string} [grp]
 */
export function growTf(a, rng, mod = null, grp = '') {
  const up = { ...a, age: a.age + 1 };
  const y = BY_AGE.find(([to]) => a.age <= to)?.[1] ?? -1.6;
  for (const k of /** @type {Body4[]} */ (['vel', 'pow', 'spr', 'hold'])) {
    const now = getTf(a.tf, k), g = y * (0.6 + rng.next() * 0.8);
    setTf(a.tf, k, g > 0 ? Math.max(now, Math.min(now + g, topOf(up, k, mod, grp))) : now + g);
  }
}

/** The coach's week: work early on, speed and technique in the middle, rest before the big meets. @param {{ g: AnyGrp, evs: number[],
 *   week: number, weeks: number, race: 'champ' | 'meet' | null, soon: boolean, fatigue: number }} o soon: a championship next week @returns {TfPlan} */
export function coachTf({ g, evs, week, weeks, race, soon, fatigue }) {
  const keys = presetsFor(g, evs).filter((k) => k !== 'meet' && k !== 'rest'), at = week / Math.max(1, weeks);
  if (race === 'champ' || soon) return { preset: 'meet', vol: 0.9 };
  if (fatigue > 0.95) return { preset: 'rest', vol: 0.8 };
  let third = keys.slice(-2);
  if (at < 0.34) third = keys.slice(0, 2); else if (at < 0.67) third = keys.slice(1, 4);
  const hurdler = keys.includes('hurdles') && week % 2 === 0;
  return { preset: hurdler ? 'hurdles' : third[week % third.length], vol: at < 0.5 ? 1.05 : 0.95 };
}
