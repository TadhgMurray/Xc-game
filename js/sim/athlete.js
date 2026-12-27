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
 *   book?: import('./naming.js').NameBook|null, min?: number }} AthleteOpts
 */

/**
 * Build a runner. `level` is roughly their endurance rating; other ratings scatter around it.
 * The name comes from where they're from (`nation`, or the US `region` and `tier`); a `book`
 * keeps it clear of the names already in the field or roster.
 * @param {RNG} rng @param {AthleteOpts} o @returns {Athlete}
 */
export function makeAthlete(rng, {
  sex = 'M', level = 55, spread = 9, nation = null, age = 16, first, last, tactic, region = null, tier = null,
  book = null, min = 20,
} = {}) {
  const end = clamp(Math.round(rng.normal(level, spread * 0.55)), min, 99);
  const near = (bias = 0, sd = 9) => clamp(Math.round(rng.normal(end + bias, sd)), Math.min(15, min), 99);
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
    kick: 0, kickM: 0, kicker: 0, kickKind: undefined, kickBase: 0,
  };
}

/**
 * How much more speed there is over a distance: none up to the mile, all of it from 3000 to 5000 m, and half of it at 10,000 m (over which the
 * model faded too little: the world's best and hundredth best run it in 2.08 and 2.09 times their 5000 m, and the model's did in 2.07).
 * @param {[number, number][]} far meters, times @param {number} D
 */
export function farK(far, D) {
  if (D <= far[0][0]) return far[0][1];
  for (let i = 1; i < far.length; i++) {
    const [a, x] = far[i - 1], [b, y] = far[i];
    if (D <= b) return x + ((y - x) * (D - a)) / (b - a);
  }
  return far[far.length - 1][1];
}
/**
 * On the track the anaerobic reserve buys an elite miler less than the model gives it
 * (calibrated so 1500 m winners land near real times; high schoolers are unchanged). A
 * division can carry its own track calibration (the pro women). Used by Race, relay legs
 * and the ratings, so a time rates the same wherever it is run.
 *
 * The pro men fade too much from 1500 m to 5000 m in the model: a field of the best there are won in 12:58, and the world record is 12:35.
 * So they keep more of their speed in a long race (`far` on the division: farK). Only in a race that asks for it (RaceConfig.far): one from
 * before is run again as it was.
 * @param {Physiology} ph @param {{ a: Ratings }} ath @param {Division|null|undefined} div @param {number} [far] the distance, m, of a race that asks for it
 */
export function trackPhysiology(ph, ath, div, far = 0) {
  ph.dprime *= clamp(1 - (ath.a.end - 62) * 0.005, 0.85, 1);
  const T = div?.track;
  if (T) { ph.cs *= T.cs; ph.dprime *= T.dprime; }
  if (far && div?.far) ph.cs *= farK(div.far, far);
  return ph;
}

/**
 * The kick of a race, by its distance (a relay's: the leg's): where it comes in, meters from the line; how big it is, meters
 * of reserve, and how much bigger for a point of Kick; how much of the tank runners also have left for it;
 * and how much more what's saved is worth for a point of Kick (kickIn).
 * @typedef {{ m: number, base: number, slope: number, eff: number, keep: number, saved: number }} Kick
 * @param {number} D @param {boolean} track @returns {Kick | null}
 */
export function kickOf(D, track) {
  if (D >= (track ? 2000 : 1600)) return track ? KICKS.long : KICKS.xc;
  if (!track || D < 800) return null;
  return D >= 1200 ? KICKS.mile : KICKS.two;
}
/** @type {Record<'xc' | 'long' | 'mile' | 'two', Kick>} set so times are what they were, and 10 more Kick is worth a second or so in a pro race */
const KICKS = {
  xc: { m: 600, base: 26, slope: 0.05, eff: 0, keep: 0.9, saved: 0.11 },
  long: { m: 600, base: 18, slope: 0.05, eff: 0, keep: 0.5, saved: 0.06 },
  mile: { m: 400, base: 9, slope: 0.12, eff: 0.002, keep: 0.2, saved: 0 },
  two: { m: 200, base: 4, slope: 0.2, eff: 0.004, keep: 0, saved: 0 },
};
/**
 * Not everybody's kick is the same: a real kicker's is short and very fast, a strength runner has little of one, and most have
 * the usual one. By their Kick beside their Endurance, so it's theirs for life unless training moves the one past the other.
 * m: where it comes in, of the usual; big: how big, of the usual.
 * @typedef {'fast' | 'usual' | 'small'} KickKind @type {Record<KickKind, { m: number, big: number }>}
 */
export const KINDS = { fast: { m: 2 / 3, big: 1.35 }, usual: { m: 1, big: 1 }, small: { m: 1, big: 0.5 } };
/** @param {{ a: Ratings }} ath @returns {KickKind} */
export function kickKind(ath) {
  const d = ath.a.kck - ath.a.end;
  if (d > 6) return 'fast';
  return d < -12 ? 'small' : 'usual';
}
/** what's saved for the kick, of the tank, that's worth the same to everybody */
const SAVED = 0.17;
/** the kick you can use, of what's left of it: the bigger it is, the more it needs in the tank under it @param {number} kick @param {number} w both in meters @param {number} base */
export const usableKick = (kick, w, base) => Math.min(kick, 0.75 * base + Math.max(0, w));
/**
 * As the kick comes in: a kicker gets more out of what they've saved, and someone with a poor kick less, so sitting in suits
 * the one and running it out of the other's legs suits the other. (Level at the SAVED part of the tank, so on the whole it gains nobody
 * anything.) @param {Physiology} ph @param {number} w meters left in the tank
 */
export function kickIn(ph, w) {
  ph.kickEff *= clamp(1 - (ph.kicker ?? 0) * clamp(w / ph.dprime - SAVED, -0.2, 0.2), 0.6, 1.4);
}
/** a kind of kick before the word @param {KickKind} [kind] */
export const kindWord = (kind) => (kind && kind !== 'usual' ? `${kind} kick` : 'kick');
/** @param {number} k the part of it they have @param {KickKind} [kind] @returns {string} */
export function kickWord(k, kind) {
  if (k > 0.85) return `Your ${kindWord(kind)} is in`;
  if (k > 0.6) return 'Most of your kick left';
  if (k > 0.4) return 'Half a kick left';
  return k > 0.15 ? 'A little kick left' : 'No kick left';
}
/** all the reserve a runner has: the tank, and the kick on the end of it @param {{ ph: { dprime: number, kick?: number } }} r */
export const wholeReserve = (r) => r.ph.dprime + (r.ph.kick || 0);
/**
 * Every runner keeps a kick: a second, smaller reserve nobody can touch before the end of the race, bigger the better their
 * Kick, and of their own kind (kickKind). It comes out of the ordinary tank as big as it is for someone with the Kick that usually
 * goes with their Endurance, so times stay where they are: a better kicker gains by it and a poorer one pays, and one with
 * little of a kick has the rest of it to run on all the way. What's left in the tank is worth more to a kicker in there too, so it pays
 * them to save some. (With the one tank an even pace was the best plan for everybody, and whoever ran it well had nothing left
 * to finish with.)
 * @param {Physiology} ph @param {{ a: Ratings }} ath @param {Kick} K
 */
export function kickPhysiology(ph, ath, K) {
  const more = ath.a.kck - (ath.a.end - 5);
  const kind = kickKind(ath), base = K.base * KINDS[kind].big;
  ph.kickKind = kind; ph.kickBase = base;
  ph.kickM = Math.round(K.m * KINDS[kind].m / 50) * 50; ph.kicker = K.saved * more;
  ph.kick = clamp(base + K.slope * more, 0.3 * base, 1.8 * base);
  ph.dprime -= base;
  ph.kickEff = clamp(ph.kickEff - K.eff * more, 0.7, 1.3);
  return ph;
}

/** @param {RNG} rng @param {{ a: Ratings }} ath */
export const dayFormRoll = (rng, ath) => clamp(rng.normal(0, (2.2 - 0.016 * ath.a.con) / 100), -0.05, 0.04);

// a one-word name (a quick-race player called just "Sam") is shown as that one word
/** @param {{ first: string, last: string, mono?: boolean }} a */
export const fullName = (a) => (a.mono ? a.first : `${a.first} ${a.last}`);
/** @param {{ first: string, last: string, mono?: boolean }} a */
export const shortName = (a) => (a.mono ? a.first : a.first === 'Player' && +a.last > 0 ? `Player ${a.last}` : `${a.first[0]}. ${a.last}`); // (Player 1, not P. 1)
