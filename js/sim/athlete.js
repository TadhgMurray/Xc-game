// Athletes: ratings (Madden-style 0–99), looks, and the mapping from ratings to
// a critical-speed / W' physiology model used by the race engine.

import { clamp } from '../util.js';
import { pickName } from './naming.js';

/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').Ratings} Ratings */
/** @typedef {import('./types.js').Physiology} Physiology */
/** @typedef {import('./types.js').Tactic} Tactic */
/** @typedef {import('./types.js').Division} Division */
/** @typedef {import('./types.js').Look} Look */
/** @typedef {import('../util.js').RNG} RNG */

/** @type {{ k: keyof Ratings, label: string, short: string, tip: string }[]} */
export const ATTRS = [
  { k: 'end', label: 'Endurance', short: 'END', tip: 'The pace you can hold' },
  { k: 'spd', label: 'Speed', short: 'SPD', tip: 'Surges' },
  { k: 'hil', label: 'Hills', short: 'HIL', tip: 'Up and down' },
  { k: 'mud', label: 'Terrain', short: 'TER', tip: 'Mud and rough ground' },
  { k: 'kck', label: 'Kick', short: 'KCK', tip: 'The last 600 m' },
  { k: 'iq', label: 'Racecraft', short: 'IQ', tip: 'Pacing and position' },
  { k: 'con', label: 'Consistency', short: 'CON', tip: 'Fewer bad days' },
];

/** @type {Record<Tactic, { label: string, tip: string }>} */
export const TACTICS = {
  front: { label: 'Front-runner', tip: 'Goes out hard' },
  pack: { label: 'Pack runner', tip: 'Covers moves' },
  even: { label: 'Even pace', tip: 'Even splits' },
  kick: { label: 'Sit and kick', tip: 'Kicks late' },
};

/** @param {Ratings} a */
export const ovr = (a) =>
    Math.round(0.42 * a.end + 0.12 * a.spd + 0.14 * a.hil + 0.08 * a.mud + 0.12 * a.kck + 0.07 * a.iq + 0.05 * a.con);

const SKIN = ['#f1c9a5', '#e5b48f', '#d19a6e', '#b57a50', '#8d5a3b', '#6b4029', '#4a2c1d', '#f6d7bd'];
const HAIR = ['#1d1612', '#2e211a', '#4a3020', '#6b4428', '#a06a3a', '#d4a55a', '#e6c88a', '#7a2e1d', '#151515'];
// skin tones for a runner named from a place where most runners are darker or lighter (no extra draw)
const DARK = ['#6b4029', '#4a2c1d', '#5a3624', '#7a4a30'];
const LIGHT = ['#f1c9a5', '#e5b48f', '#f6d7bd'];
/** @type {Record<string, string[]>} */
const SKIN_FROM = {
  KEN: DARK, ETH: DARK, UGA: DARK, ERI: DARK, afw: DARK, afe: [...DARK, '#8d5a3b'], JPN: LIGHT, jp: LIGHT, cn: LIGHT,
  kr: LIGHT, vn: [...LIGHT, '#d19a6e'], ph: ['#e5b48f', '#d19a6e', '#b57a50'], in: ['#d19a6e', '#b57a50', '#8d5a3b'],
};
// a national team's skin is drawn again from its own (a second draw, as it always was)
/** @type {Record<string, string[]>} */
const SKIN_NATION = { KEN: DARK, ETH: DARK, UGA: DARK, ERI: DARK, JPN: LIGHT };

let NEXT_ID = 1;
export const newId = () => 'a' + (NEXT_ID++).toString(36) + Math.floor(Math.random() * 1e6).toString(36);

/**
 * @param {RNG} rng @param {string} sex @param {string|null} nation @param {string|null} origin
 * @returns {Look}
 */
export function randomLook(rng, sex, nation, origin = null) {
  let skin = rng.pick((!nation && SKIN_FROM[origin ?? '']) || SKIN);
  if (nation && nation in SKIN_NATION) skin = rng.pick(SKIN_NATION[nation]);
  const darkSkin = [...DARK, '#8d5a3b'].includes(skin);
  const hair = rng.pick(darkSkin ? ['#151515', '#1d1612', '#2e211a'] : HAIR);
  const styles = sex === 'F' ?
      ['pony', 'pony', 'bun', 'braid', 'short', 'pony'] : ['short', 'buzz', 'short', 'curly', 'cap', 'long', 'short'];
  return {
    skin, hair, hairStyle: rng.pick(styles),
    height: sex === 'F' ? rng.range(1.58, 1.76) : rng.range(1.68, 1.9),
    shoe: rng.pick(['#f2f2f2', '#ff5a36', '#22d3ee', '#a3e635', '#f472b6', '#facc15', '#111111', '#fb923c']),
    sock: rng.pick(['#ffffff', '#ffffff', '#111111', '#e5e5e5']),
    gait: rng.range(0.92, 1.08),
    arm: rng.range(0.85, 1.15),
  };
}

/**
 * @typedef {{ sex?: 'M'|'F', level?: number, spread?: number, nation?: string|null, age?: number,
 *   first?: string|null, last?: string|null, tactic?: Tactic, region?: string|null, tier?: string|null,
 *   book?: import('./naming.js').NameBook|null }} AthleteOpts
 */

/**
 * Build a runner. `level` is roughly their endurance rating; other ratings scatter around it.
 * The name comes from where they're from (`nation`, or the US `region` and `tier`); a `book`
 * keeps it clear of the names already in the field or roster.
 * @param {RNG} rng @param {AthleteOpts} o @returns {Athlete}
 */
export function makeAthlete(rng, {
  sex = 'M', level = 55, spread = 9, nation = null, age = 16, first, last, tactic, region = null, tier = null,
  book = null,
} = {}) {
  const end = clamp(Math.round(rng.normal(level, spread * 0.55)), 20, 99);
  const near = (bias = 0, sd = 9) => clamp(Math.round(rng.normal(end + bias, sd)), 15, 99);
  const a = { end, spd: near(-4, 11), hil: near(-3, 10), mud: near(-6, 12), kck: near(-5, 12), iq: near(-8, 12),
      con: near(-6, 11) };
  const t = tactic ?? naturalTactic(rng, a);
  const nm = pickName(rng, { sex, nation, region, tier, book, first: first ?? null, last: last ?? null });
  return {
    id: newId(), first: nm.first, last: nm.last, sex, age, nation,
    a, pot: clamp(Math.round(end + rng.range(4, 22)), end, 99),
    tactic: t,
    look: randomLook(rng, sex, nation, nm.origin),
    fitness: 0.5, fatigue: 0.2, injury: 0,
  };
}

/**
 * The way a runner races if nobody says: mostly in the pack, a kicker if they can.
 * @param {RNG} rng @param {Ratings} a
 */
function naturalTactic(rng, a) {
  /** @type {Tactic} */
  let t = rng.pick(/** @type {Tactic[]} */ (['front', 'pack', 'pack', 'even', 'kick', 'pack']));
  if (a.kck > a.end + 6) t = 'kick';
  if (a.end > a.kck + 10 && rng.chance(0.5)) t = 'front';
  return t;
}

/**
 * Ratings -> physiology. Speeds in m/s, W' in meters.
 * @param {{ a: Ratings, sex: string }} ath @param {{ dayForm?: number, freshness?: number }} o
 * @returns {Physiology}
 */
export function physiology(ath, { dayForm = 0, freshness = 0 } = {}) {
  const a = ath.a, f = ath.sex === 'F';
  const cs = (3.45 + 0.026 * a.end) * (f ? 0.88 : 1) * (1 + dayForm + freshness); // women 13.5% slower per km
  return {
    cs,
    dprime: (100 + 2.0 * a.spd) * (f ? 0.9 : 1),
    vmax: cs * (1.28 + 0.0025 * a.kck),
    drift: 0.0016 - 0.00001 * a.end, // fraction of CS lost per minute of racing
    upK: 4.3 - 0.02 * a.hil,
    downK: 1.6 + 0.012 * a.hil,
    mudK: 0.26 - 0.0018 * a.mud,
    kickEff: 1.15 - 0.003 * a.kck,
    noise: 0.05 - 0.00045 * a.iq,
    startBoost: 1.16 - 0.0006 * a.iq,
    hill: a.hil,
  };
}

/**
 * On the track the anaerobic reserve buys an elite miler less than the model gives it
 * (calibrated so 1500 m winners land near real times; high schoolers are unchanged). A
 * division can carry its own track calibration (the pro women). Used by Race, relay legs
 * and the ratings, so a time rates the same wherever it is run.
 * @param {Physiology} ph @param {{ a: Ratings }} ath @param {Division|null|undefined} div
 */
export function trackPhysiology(ph, ath, div) {
  ph.dprime *= clamp(1 - (ath.a.end - 62) * 0.005, 0.85, 1);
  const T = div?.track;
  if (T) { ph.cs *= T.cs; ph.dprime *= T.dprime; }
  return ph;
}

/** @param {RNG} rng @param {{ a: Ratings }} ath */
export const dayFormRoll = (rng, ath) => clamp(rng.normal(0, (2.2 - 0.016 * ath.a.con) / 100), -0.05, 0.04);

// a one-word name (a quick-race player called just "Sam") is shown as that one word
/** @param {{ first: string, last: string, mono?: boolean }} a */
export const fullName = (a) => (a.mono ? a.first : `${a.first} ${a.last}`);
/** @param {{ first: string, last: string, mono?: boolean }} a */
export const shortName = (a) => (a.mono ? a.first : a.first === 'Player' && +a.last > 0 ? `Player ${a.last}` : `${a.first[0]}. ${a.last}`); // (Player 1, not P. 1)
