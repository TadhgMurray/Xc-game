// Two buttons and a third, for whoever runs a sprint themselves (sprint.js moves everybody on): the two by turns, as fast as they go, are the
// legs, and fill a bar; the third, on the bar's green, is the moment, for a change of gear, a takeoff, or the stick handed on. Past the
// green the bar goes on filling, and it costs you: a gear left too long ties you up till you press, and a hurdle come to with the bar
// full is hit. The 400 and the long hurdles have a part to rest your hands in: tapping there only empties the legs.

import { clamp } from '../util.js';

/** @typedef {import('./sprint.js').Setup} Setup */
/** @typedef {import('./sprint.js').Sprinter} Sprinter */
/** where the green is on the bar, and the best of it in the middle: from and to @typedef {[number, number, number, number]} Zone */
/** eff: the tapping, 0 to about 1; p: what of it counts; y: the bar; form: what the last press was worth; gear, gearT: which, and for how long; jam: how long past
 * the green; hold: the bar as it was pressed, shown in the air; bad: whether it was off
 * @typedef {{ keys: number, was: number, eff: number, p: number, side: number, heldFor: number, taps: number, tapT: number, y: number, zone: Zone, form: number, gear: number, gearT: number, jam: number, bad: boolean }} Mash */

/** the middle of the green @type {number} */ export const MARK = 0.82;
/** the buttons, as bits: left, right, and the third */ export const LEFT = 1, RIGHT = 2, GO = 4;
/** taps a second that count as all of it, by turns */ export const FULL = 8;

/** full: how long each gear's bar takes, s; pace, tau: what each pulls to, and how fast; hard: what no tapping at all takes off */
export const MASH = {
  dash: { names: ['Drive', 'Rise', 'Flat out', 'Hold on'], fill: [1.75, 2.1, 2.7], pace: [0.9, 0.985, 1.05, 1], tau: [0.92, 0.95, 0.85, 1.6], good: 0.05, hard: 0.14 },
  // to: where each gear is wanted, as a part of the race; take, tap: what each takes of the legs a second, and what tapping in it does
  long: { names: ['Drive', 'Float', 'Bend', 'Kick'], fill: [3.2], to: [0, 0.4875, 0.7375], pace: [1.02, 0.995, 0.955, 0.825], take: [0.03, 0.0075, 0.0135, 0.016], tap: [0, 0.03, 0.03, 0.036], kick: 0.135, hard: 0.1 },
  hurdles: { names: ['Run'], hard: 0.12 },
  /** what a takeoff costs of the speed: off, good, spot on, and the hurdle run into */ jump: [0.105, 0.018, 0.004, 0.16],
  /** half of the green, s, and of the best of it: a takeoff's, a gear's in a 400, the next runner sent off, the stick */
  half: { jump: [0.075, 0.034], gear: [0.11, 0.05], go: [0.1, 0.045], pass: [0.1, 0.045] },
};
/** @returns {Mash} */
export const mashing = () => ({ keys: 0, was: 0, eff: 0.55, p: 0.55, side: 0, heldFor: 0, taps: 0, tapT: 0, y: 0, zone: [0, 0, 0, 0], form: 1, gear: 0, gearT: 0, jam: 0, bad: false });

/** about how long one runner is at it, s (a relay: a leg) @param {Setup} S */
const own = (S) => (S.relay ? S.T / 4 + 0.5 : S.T);
/** what is run, for the bar: the long hurdles rest their hands as a 400 does @param {Setup} S @returns {'dash' | 'long' | 'hurdles'} */
export const mashKind = (S) => { if (S.long) return 'long'; return S.hurdles ? 'hurdles' : 'dash'; };
/** whether the hands rest now @param {Setup} S @param {Mash} H */
export const resting = (S, H) => S.long && (H.gear === 1 || H.gear === 2);
/** which gear has a press to come @param {Setup} S @param {Mash} H */
export const gearDue = (S, H) => !S.hurdles && H.gear < (S.relay ? 2 : 3);

/** the tapping: by turns, one on the same side again worth little; a button held taps for you, slower @param {Setup} S @param {Mash} H @param {number} dt */
export function tapped(S, H, dt) {
  const now = H.keys & 3, fresh = now & ~(H.was & 3), rest = resting(S, H);
  if (fresh) {
    const s = fresh === 3 ? 3 - (H.side || 1) : fresh;
    H.eff += (s === H.side ? 0.3 : 1) / (FULL * 0.35); H.side = s; H.taps++;
  }
  H.heldFor = now && !fresh ? H.heldFor + dt : 0; if (!rest) H.tapT += dt;
  H.eff = Math.min(1.08, H.eff * (1 - dt / 0.35));
  if (H.heldFor > 0.3 && !rest) H.eff = Math.max(H.eff, 0.7);
  H.p = clamp(H.eff, 0, 1);
}
/**
 * The bar as a place comes up: it starts to fill `span` m before it, is at the green's middle there and full `past` m after.
 * @param {Sprinter} R @param {Mash} H @param {number} at @param {number} span @param {number} past @param {number[]} half s @returns {number} how far off the place, s: below 0 early
 */
export function toPlace(R, H, at, span, past, [good, best]) {
  const v = Math.max(R.v, 4), x = R.m - at, up = MARK / span, on = (1 - MARK) / past;
  H.y = clamp(x < 0 ? MARK + x * up : MARK + x * on, 0, 1);
  H.zone = [MARK - good * v * up, Math.min(1, MARK + good * v * on), MARK - best * v * up, Math.min(1, MARK + best * v * on)];
  return x / v;
}
/** 2 spot on, 1 good, 0 not @param {Mash} H */
export const judge = ({ y, zone: [a, b, a2, b2] }) => { if (y >= a2 && y <= b2) return 2; return y >= a && y <= b ? 1 : 0; };

/**
 * A step in a race with no hurdles: the gears. @param {Setup} S @param {Sprinter} R @param {Mash} H @param {number} dt @param {boolean} taken the bar is showing a place on the track @param {(g: number, off: number) => void} told
 * @returns {{ pace: number, tau: number }} the part of their best speed it pulls to, and how fast
 */
export function gears(S, R, H, dt, taken, told) {
  const P = MASH[S.long ? 'long' : 'dash'], g = H.gear, hit = !!(H.keys & GO) && !(H.was & GO), T = own(S), slow = T / (S.long ? 45.5 : 10.4);
  H.gearT += dt;
  if (taken) H.jam = 0;
  else if (gearDue(S, H)) {
    const place = S.long && g > 0;
    let off = 0, near = false;
    if (place) { off = toPlace(R, H, MASH.long.to[g] * S.D, 24, 5.3, MASH.half.gear); near = off > -0.6; }
    else {
      const rate = (0.3 + 0.7 * H.p) / (P.fill[g] * slow), good = S.long ? rate * MASH.half.gear[0] : MASH.dash.good;
      H.y = Math.min(1, H.y + rate * dt); H.zone = [MARK - good, MARK + good, MARK - good * 0.45, MARK + good * 0.45];
      off = (H.y - MARK) / rate; near = H.y > (S.long ? MARK - rate * 0.6 : 0.4);
    }
    // past the green nothing moves them on: the bar fills, stays full, and they tie up more and more
    H.jam = H.y > H.zone[1] ? H.jam + dt : 0;
    if (hit && near && R.t > R.react + 0.3) {
      const q = judge(H), full = H.y >= 1, miss = full ? 1 : clamp(S.long ? Math.abs(off) / 0.5 : (Math.abs(H.y - MARK) - MASH.dash.good) / 0.2, 0, 1);
      if (q) H.form = q === 2 ? [1.014, 1.008][Number(S.long)] : 1.003; else H.form = S.long ? 0.988 - 0.012 * miss : 0.985 - 0.02 * miss;
      told(q || !full ? q : -1, off || 0.01); H.gear++; H.gearT = 0; H.jam = 0; H.y = 0;
    }
  } else H.y = 0;
  R.phase = H.gear ? 'run' : 'drive';
  return pull(S, R, H, dt, slow);
}
/** what the gear they are in pulls to @param {Setup} S @param {Sprinter} R @param {Mash} H @param {number} dt @param {number} slow @returns {{ pace: number, tau: number }} */
function pull(S, R, H, dt, slow) {
  const tie = Math.min(0.18, 0.11 * H.jam), g = H.gear;
  R.over = tie;
  if (!S.long) {
    const P = MASH.dash, flat = S.relay && g > 1 ? 1.01 : P.pace[g];
    return { pace: (flat - (g === 3 ? 0.008 * H.gearT : 0)) * (1 - P.hard * (1 - H.p)) * H.form - tie, tau: tie ? 0.8 : P.tau[g] };
  }
  return { pace: legs(R, H, dt, slow) - tie, tau: g ? 1 : 1.2 };
}
/** a long one's legs: what's left of them, and the speed they give @param {Sprinter} R @param {Mash} H @param {number} dt @param {number} slow */
export function legs(R, H, dt, slow) {
  const P = MASH.long, g = H.gear;
  R.tank = Math.max(0, R.tank - ((P.take[g] + P.tap[g] * H.p) * dt) / slow);
  const dead = clamp((0.09 - R.tank) / 0.09, 0, 1); R.over = Math.max(R.over, dead * 0.2);
  let k = P.pace[g] + 0.012 * H.p;
  if (!g) k = P.pace[0] - P.hard * (1 - H.p); else if (g === 3) k = P.pace[3] + P.kick * H.p;
  return (k - 0.03 * (1 - R.tank)) * H.form - 0.2 * dead;
}
/** between the hurdles: the short ones tapped all the way, the long ones out and home @param {Setup} S @param {Sprinter} R @param {Mash} H @param {number} dt @returns {{ pace: number, tau: number }} */
export function overHurdles(S, R, H, dt) {
  R.over = 0;
  if (R.phase === 'drive' && R.m > S.rise) R.phase = 'run';
  if (!S.long) return { pace: 1 - MASH.hurdles.hard * (1 - H.p), tau: R.m < 40 ? 1.2 : 0.7 };
  const n = S.hurdles?.n ?? 10, done = R.marks.slice(0, R.next).filter((m) => m.k === 'jump').length, g = [0, 1, 3][Number(done > 0) + Number(done >= n - 2)];
  if (g !== H.gear) { H.gear = g; H.gearT = 0; }
  H.gearT += dt;
  return { pace: legs(R, H, dt, S.T / 45.5), tau: g ? 0.9 : 1.2 };
}

/**
 * A rival's hands: taps by turns near as fast as counts, and the third button a little off. @param {Setup} S @param {() => number} gauss
 * @param {{ off: number, go: number }} o off: how far off they mostly are, s; go: when they start @returns {(R: Sprinter) => { down: boolean, keys: number }}
 */
export function hands(S, gauss, { off, go }) {
  const loose = off / 0.067, f = FULL * clamp(0.9 - 0.07 * loose + gauss() * 0.02, 0.6, 1);
  let n = -1, e = 0, t0 = 0;
  return (R) => {
    const H = /** @type {Mash} */ (R.mash), say = (/** @type {number} */ keys) => ({ down: keys > 0, keys });
    if (R.phase === 'set') return say(R.t >= go ? LEFT : 0);
    if (R.phase === 'done') return say(0);
    const k = H.gear * 100 + R.next + R.leg * 10; if (k !== n) { n = k; e = clamp(gauss() * 0.55 * loose, -1.6, 1.6); t0 = R.t; }
    const beat = Math.floor((R.t - go) * f * 2), [a, b] = H.zone, at = e < 0 ? MARK + e * (MARK - a) : MARK + e * (b - MARK);
    let keys = 0; if (!resting(S, H) && !(beat & 1)) keys = beat & 2 ? LEFT : RIGHT;
    if (H.y > 0.3 && (!R.landed || R.t - R.landed > 0.13) && H.y >= Math.min(0.995, at) && R.t - t0 > 0.1 && !R.air && !(H.was & GO)) keys |= GO;
    return say(keys);
  };
}
