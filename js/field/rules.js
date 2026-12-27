// What an attempt comes to, from how hard it was pushed and how well it was timed. Nothing drawn. You and the others go through the same
// functions; somebody else's timing is drawn at random, as good as a practiced person's.
//
// One idea in all of them: press at the mark, hold, let go at the moment. Pushing harder is worth more, and the moment goes by faster
// (SLOW: how slowly time runs at the mark), so the same slip of the finger costs more. These numbers are the feel of it.

/** @typedef {import('./base.js').FieldKey} FieldKey */
/** @typedef {() => number} Rnd */
/** @typedef {{ foul: string | null, mark: number, full: number, gap?: number, angle?: number, dir?: number, cage?: boolean, clear?: boolean, over?: number, rattle?: boolean, wind?: number, why?: string, lost?: { plant: number, kick: number } }} Result
 *   one attempt. mark: in meters, 0 for a foul; full: how far it really was; gap: from the toe to the line (under 0 is over it); dir: degrees from the middle, right over 0; over: by how much a bar was cleared */

export const PUSH = ['Smooth', 'Hard', 'All out'];
/** how slowly time runs at the mark, by push */
export const SLOW = [0.34, 0.56, 0.84];
/** how fast an angle climbs while the button is held, a share of its usual rate */
const CLIMB = [0.8, 1.15, 1.6];
/** what each push is worth, of a good mark @type {Record<FieldKey, [number, number, number]>} */
export const WORTH = {
  long: [0.972, 1, 1.012], triple: [0.972, 1, 1.012], high: [0.974, 1, 1.011], vault: [0.97, 1, 1.012],
  shot: [0.965, 1, 1.016], discus: [0.96, 1, 1.018], hammer: [0.96, 1, 1.018], weight: [0.962, 1, 1.016], javelin: [0.955, 1, 1.02],
};
/** no two attempts are the same, however well they are timed: a share of the mark @type {Record<FieldKey, number>} */
const SPREAD = { long: 0.008, triple: 0.007, high: 0.005, vault: 0.007, shot: 0.009, discus: 0.012, hammer: 0.011, weight: 0.01, javelin: 0.016 };
/** how far off a practiced person's finger is, in seconds */
export const HAND = 0.026;

const cm = (/** @type {number} */ v) => Math.floor(v * 100 + 1e-6) / 100;
const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));
/** a bell curve's number @param {Rnd} rnd */
export const bell = (rnd) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
/** the day's luck in one attempt @param {FieldKey} ev @param {Rnd} rnd */
export const formOf = (ev, rnd) => 1 + bell(rnd) * SPREAD[ev];
/** how slowly time runs at the mark for somebody tired (0 to 1) @param {number} push @param {number} [tired] */
export const slowAt = (push, tired = 0) => Math.min(0.95, SLOW[push] * (1 + 0.3 * tired));
/** a wind for an attempt, m/s, blowing along the runway @param {Rnd} rnd @param {number} day what blows today */
export const windOf = (rnd, day) => Math.round(clamp(day + bell(rnd) * 0.7, -4.5, 4.5) * 10) / 10;

// ------------------------------------------------------------------ to the board
export const ANGLE = 21;
/** the speed at the board of somebody who jumps this far, m/s @param {FieldKey} ev @param {number} M */
export function runSpeed(ev, M) {
  if (ev === 'long') return 4.2 + 0.78 * M;
  if (ev === 'triple') return 4.2 + 0.36 * M;
  if (ev === 'vault') return 4.9 + 0.8 * M;
  if (ev === 'javelin') return 4.4 + 0.03 * M;
  return 4.6 + 1.35 * M;
}
/** degrees an angle climbs in a second of holding @param {FieldKey} ev @param {number} push */
export const climbRate = (ev, push) => (ev === 'javelin' ? 58 : 42) * CLIMB[push];
/** @param {number} a @param {number} good */
const off = (a, good) => (a - good) / good;
/** @param {number} gap */
const over = (gap) => (gap < -0.45 ? 'Ran through' : 'Foul');
/** @param {number} M a good mark for them @param {{ push: number, gap: number, angle: number, form?: number, wind?: number }} o @returns {Result} */
export function longJump(M, { push, gap, angle, form = 1, wind = 0 }) {
  const full = M * 1.012 * form * (1 + 0.0035 * wind) * WORTH.long[push] * Math.max(0.55, 1 - 0.9 * off(angle, ANGLE) ** 2), foul = gap < 0 ? over(gap) : null;
  return { foul, mark: foul ? 0 : cm(full - gap), full, gap, angle, wind };
}
/** how the three parts of a triple jump share it */
export const PHASES = [0.365, 0.295, 0.34];
/** @param {number} M @param {{ push: number, gap: number, q: number[], angle: number, form?: number, wind?: number }} o q: how well the two landings were hit, 0 to 1 @returns {Result} */
export function tripleJump(M, { push, gap, q, angle, form = 1, wind = 0 }) {
  const beats = 1 - 0.05 * (1 - (q[0] ?? 0)) - 0.07 * (1 - (q[1] ?? 0));
  const full = M * 1.014 * form * (1 + 0.003 * wind) * WORTH.triple[push] * beats * Math.max(0.7, 1 - 0.4 * off(angle, ANGLE) ** 2), foul = gap < 0 ? over(gap) : null;
  return { foul, mark: foul ? 0 : cm(full - gap), full, gap, angle, wind };
}

// ------------------------------------------------------------------ over a bar
/** how long the way up to the bar takes, s; and what being off costs: at the takeoff per 25 cm, and with the legs per 0.07 s, m */
export const RISE = { high: 0.44, vault: 1.02 };
const COST = { high: [0.085, 0.06], vault: [0.1, 0.13] };
/** how fast the way up goes by, against the run-up @param {'high' | 'vault'} ev @param {number} slow */
export const airRate = (ev, slow) => (ev === 'vault' ? Math.sqrt(slow) : slow);
/**
 * @param {'high' | 'vault'} ev @param {number} M the height they clear on a good day @param {{ push: number, off: number, kick: number, bar: number, form?: number }} o
 * off: how far from the mark the foot went down (m, over 0 early); kick: how far from the moment they let go, s @returns {Result}
 */
export function overBar(ev, M, { push, off: d, kick, bar, form = 1 }) {
  const [a, b] = COST[ev], k = ev === 'vault' ? M / 5.5 : 1, plant = Math.min(0.6 * k, a * k * (d / 0.25) ** 2), legs = Math.min(0.5 * k, b * k * (kick / 0.07) ** 2);
  const by = M * 1.007 * form * WORTH[ev][push] - plant - legs - bar;
  return { foul: null, mark: by >= -0.012 ? bar : 0, full: bar + by, clear: by >= -0.012, over: by, rattle: Math.abs(by) < 0.022, lost: { plant, kick: legs } };
}

// ------------------------------------------------------------------ out of a ring
export const SECTOR = 17.46, CAGE = 38;
/** @typedef {'shot' | 'discus' | 'hammer' | 'weight'} RingKey */
/**
 * A throw's turns, in radians before it goes straight down the middle: where they begin, the beats (all but the last a tap, the last held), and
 * how fast it turns at each of those and at the end, rad/s; what a missed beat costs.
 * @type {Record<RingKey, { from: number, beats: number[], w: number[], cost: number[] }>}
 */
export const TURN = {
  shot: { from: -7.2, beats: [-2.7], w: [3.2, 7.4, 11.4], cost: [0.12] },
  discus: { from: -9.6, beats: [-6.6, -3.3], w: [3.2, 6.9, 8.4, 13.2], cost: [0.06, 0.1] },
  hammer: { from: -28.3, beats: [-22, -15.7, -9.4, -3.1], w: [4.2, 6.2, 7.8, 9.4, 11, 13.6], cost: [0.03, 0.04, 0.05, 0.06] },
  weight: { from: -22, beats: [-15.7, -9.4, -3.1], w: [4, 6.2, 8.2, 10.2, 12.8], cost: [0.04, 0.05, 0.07] },
};
/** how fast they turn at an angle, for how well the beats so far were hit @param {RingKey} ev @param {number} a @param {number[]} q */
export function turnSpeed(ev, a, q) {
  const T = TURN[ev], at = [T.from, ...T.beats, 0]; let i = 0; while (i < at.length - 2 && a > at[i + 1]) i++;
  const t = clamp((a - at[i]) / (at[i + 1] - at[i]), 0, 1), good = T.beats.reduce((s, _, j) => s + (j < q.length ? q[j] : 1), 0) / T.beats.length;
  return (T.w[i] + (T.w[i + 1] - T.w[i]) * t) * (0.9 + 0.1 * good);
}
/** how well a beat was hit: 1 on it, 0 a good way off @param {number} e seconds of the throw off it */
export const beatOf = (e) => Math.exp(-((e / 0.055) ** 2));
/** @param {RingKey} ev @param {number} M @param {{ push: number, q: number[], dir: number, form?: number }} o @returns {Result} */
export function ringThrow(ev, M, { push, q, dir, form = 1 }) {
  const lost = TURN[ev].cost.reduce((s, c, i) => s + c * (1 - (q[i] ?? 0)), 0), full = M * 0.992 * form * WORTH[ev][push] * (1 - lost) * (1 - 0.1 * Math.min(1, (dir / 30) ** 2));
  const cage = ev !== 'shot' && Math.abs(dir) > CAGE, out = Math.abs(dir) > SECTOR; let foul = null; if (cage) foul = 'Into the cage'; else if (out) foul = 'Out of the sector';
  return { foul, mark: foul ? 0 : cm(full), full, dir, cage };
}

// ------------------------------------------------------------------ the javelin
/** the angle that goes furthest in this wind: up with it behind you, down with it in your face @param {number} wind */
export const spearAngle = (wind) => 35 + 1.3 * wind;
/** @param {number} M @param {{ push: number, gap: number, angle: number, wind: number, form?: number, dir?: number }} o @returns {Result} */
export function javelin(M, { push, gap, angle, wind, form = 1, dir = 0 }) {
  const full = M * 1.022 * form * (1 + 0.006 * wind) * WORTH.javelin[push] * Math.max(0.45, 1 - 1.1 * off(angle, spearAngle(wind)) ** 2), foul = gap < 0 ? over(gap) : null;
  return { foul, mark: foul ? 0 : cm(full - gap), full, gap, angle, wind, dir };
}

// ------------------------------------------------------------------ people nobody plays
/** one attempt by somebody nobody plays, or by you when you leave it to the game
 * @param {FieldKey} ev @param {{ M: number, push: number, bar?: number, wind?: number, tired?: number, hand?: number }} o @param {Rnd} rnd @returns {Result} */
export function auto(ev, { M, push, bar = 0, wind = 0, tired = 0, hand = HAND }, rnd) {
  const slow = slowAt(push, tired), slip = () => bell(rnd) * hand * slow, form = formOf(ev, rnd);
  if (ev === 'high' || ev === 'vault') return overBar(ev, M, { push, off: slip() * runSpeed(ev, M), kick: bell(rnd) * hand * airRate(ev, slow) * 1.5, bar, form });
  if (ev === 'long' || ev === 'triple' || ev === 'javelin') {
    const v = runSpeed(ev, M), gap = hand * slow * v * 1.05 + slip() * v, good = ev === 'javelin' ? spearAngle(wind) : ANGLE, angle = clamp(good + bell(rnd) * hand * 1.3 * climbRate(ev, push), 2, 60), o = { push, gap, angle, form, wind };
    if (ev === 'long') return longJump(M, o);
    return ev === 'triple' ? tripleJump(M, { ...o, q: [beatOf(slip()), beatOf(slip())] }) : javelin(M, { ...o, dir: bell(rnd) * 5 });
  }
  return ringThrow(ev, M, { push, q: TURN[ev].beats.map(() => beatOf(slip())), dir: (slip() * turnSpeed(ev, 0, []) * 180) / Math.PI, form });
}
/** how hard to go: one in the book first, then what is needed @param {{ best: number, round: number, need: number, M: number }} o @param {Rnd} rnd */
export function pushFor({ best, round, need, M }, rnd) {
  if (!best) return round > 0 || rnd() < 0.5 ? 0 : 1;
  return need > M || rnd() < 0.25 ? 2 : 1;
}
/** how hard to go at a bar @param {number} bar @param {number} M */
export const pushAt = (bar, M) => { if (bar > M * 0.985) return 2; return bar > M * 0.955 ? 1 : 0; };
/** numbers that come out the same from the same seed @param {number} seed @returns {Rnd} */
export const seeded = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
