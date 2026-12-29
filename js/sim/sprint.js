// Sprints, hurdles and the 4x100, moved on: every runner, you and the rivals, by the same step() from the same two things, a button (down or
// not) and how hard they push. A rival only presses it a little off, by how good they are. Nothing here knows of the screen or of the
// rest of a race (sprintRace.js); a run is worked out again to the last bit from the same presses.
//
// One idea all through: PUSH HARDER AND THE TIMING GETS TIGHTER. A patch in the lane shows when the button is wanted: the rise out of the
// drive, a stride at top speed, a takeoff, a handoff, the lean. The ways to run:
//   'tap'   tap on each patch; the push is picked (Smooth, Hard, All out), and a harder one has shorter patches and tightens you sooner
//   'hold'  hold to push, let go on the patch; at top speed ride just under a red line that comes down as you tire
//   'mash'  two buttons by turns, fast, and a third on the green of a bar: what you run with (sprintMash.js)
//
// Distances are each runner's own (m, 0 at their start line), times s, speeds m/s. How it feels is all in FEEL.

import { clamp } from '../util.js';
import { MASH, gears, hands, judge, mashing, overHurdles, tapped, toPlace } from './sprintMash.js';

/** @typedef {'tap' | 'hold' | 'mash'} Way */
/** @typedef {'rise' | 'stride' | 'jump' | 'go' | 'pass' | 'line' | 'gear'} MarkKind */
/** at: where the button is wanted; h: the hurdle's own place, i: which one (or which handoff); span: how far before it the bar begins, m @typedef {{ at: number, k: MarkKind, h?: number, i?: number, span?: number }} Mark */
/** g: 2 spot on, 1 good, 0 off, -1 left alone; x: how far off, s (below 0 early) @typedef {{ k: MarkKind, g: number, t: number, m: number, x: number }} Note */
/**
 * What is run. D: m; T: about what this field runs, s; hurdles: how many, the first, between them, their height; relay: four legs of D / 4;
 * wind: from behind, m/s; early: off the blocks sooner after the gun than this is a false start (0.1 s where the blocks tell it, 0 where a
 * starter's eye does); bends: how far each bend goes, by race distance; react: a usual start for these runners
 * @typedef {{ D: number, T: number, hurdles?: { n: number, first: number, space: number, H: number } | null, relay?: boolean, wind?: number,
 *   early?: number, bends?: [number, number][], react?: number, off?: number }} SprintSpec
 */
/** @typedef {SprintSpec & { way: Way, marks: Mark[], split: number, tau: number, long: boolean, rise: number, burn: number }} Setup */
/** @typedef {{ m0: number, m1: number, h: number }} Flight */
/** the next leg's runner: m, v, and since when they have been going @typedef {{ m: number, v: number, on: boolean, t: number, wait: boolean }} Taker */
/**
 * @typedef {{ vm: number, lane: number, m: number, v: number, t: number, phase: 'set' | 'drive' | 'run' | 'done', push: number, ten: number, tank: number,
 *   line: number, next: number, top: number, down: boolean, react: number, falseStart: boolean, out: string | null, time: number | null, lean: number,
 *   leanAt: number, air: Flight | null, hits: number[], notes: Note[], last: Note | null, splits: number[], over: number, tenEnd: number, landed: number,
 *   leg: number, legs: number[] | null, taker: Taker | null, marks: Mark[], legAt: number[], from: number, mash: import('./sprintMash.js').Mash | null, lost: { start: number, rise: number, jumps: number, hands: number } }} Sprinter
 */
/** what is pressed; keys: which of the three, where there are three (sprintMash.js) @typedef {{ down: boolean, push?: number, keys?: number }} Press */

export const PUSH = ['Smooth', 'Hard', 'All out'];
/** the takeoff this far before a hurdle, and the landing past it, m */
export const OFF = 2.1, ON = 1.35;
/** a step, s */
export const DT = 1 / 240;
/** a handoff's zone about the line between two legs, m: from this far before it to this far past it */
export const ZONE = [20, 10];
/** the stick changes hands with this much between them, m; and this far before the zone's end one sent off too soon looks back and waits */
const REACH = 1, WAIT = 8;

/** how it feels: all there is to change */
export const FEEL = {
  /** how fast each push is, of their best */ fast: { dash: [0.972, 1, 1.02], long: [0.94, 1, 1.045], hurdles: [0.975, 1, 1.02] },
  /** half of a patch, s: a stride's, a takeoff's */ half: [0.125, 0.09, 0.06], halfJump: [0.095, 0.072, 0.05],
  /** the others': the rise, the lean, the next runner sent off, the stick passed */ rise: 0.15, lean: 0.07, go: 0.09, pass: 0.1,
  /** how each push tightens you, a second */ tight: { dash: [0.04, 0.08, 0.155], long: [0.012, 0.03, 0.062], hurdles: [0.015, 0.035, 0.07] },
  /** what each takes of a 400's legs, a second */ burn: [0.0142, 0.0205, 0.031],
  /** what a stride's tap does to the tightness: spot on, good, off, none, and one with no patch near */ tap: [-0.105, -0.07, 0.075, 0.055, 0.03],
  /** what a takeoff costs of the speed: spot on, good, early, late (the hurdle hit), none */ jump: [0.008, 0.026, 0.062, 0.105, 0.085],
  /** what a handoff costs of the speed: spot on, good, off, none */ hand: [0, 0.015, 0.055, 0.09],
  /** a relay's legs, of the speed the same runner has in a race of their own: a stick to carry, bends, and lanes */ stick: 0.958, stickMash: 0.968,
  /** the most a rise at the wrong moment takes of the top speed, and how fast it does */ late: [0.032, 0.055],
  /** holding: how fast the push builds and falls (dash, long, hurdles) */ up: { dash: 0.5, long: 0.3, hurdles: 0.24 }, dn: { dash: 0.55, long: 0.34, hurdles: 0.5 },
  /** a stride's patches this far apart, s */ every: { dash: 1.02, long: 1.85 },
};
/** @typedef {'dash' | 'long' | 'hurdles'} Kind */
/** @param {Setup} S @returns {Kind} */
const kindOf = (S) => { if (S.long) return 'long'; return S.hurdles ? 'hurdles' : 'dash'; };

/** @param {SprintSpec} o @param {Way} way @returns {Setup} */
export function setup(o, way) {
  const leg = o.relay ? o.D / 4 : o.D, long = leg >= 300, V = o.D / o.T;
  let rise = leg <= 60 ? 22 : 30;
  if (long && o.hurdles) rise = 24;
  const S = /** @type {Setup} */ ({ ...o, way, marks: [], split: long ? 100 : 10, tau: o.hurdles && !long ? 1.05 : 1.28, long, rise,
    // (a slower 400 is a longer one: the same legs for it)
    burn: long ? 45.5 / (o.T * (400 / o.D) ** 1.06) : 0 });
  S.marks = o.relay ? [] : marksOf(S, 0, o.D, V);
  return S;
}
/** the patches from m0 to m1, in order: where the button is wanted @param {Setup} S @param {number} m0 @param {number} m1 @param {number} V @returns {Mark[]} */
function marksOf(S, m0, m1, V) {
  /** @type {Mark[]} */ const L = [], H = S.hurdles, first = m0 === 0, end = m1 >= S.D;
  if (first && S.way !== 'mash' && !(H && !S.long)) L.push({ at: S.rise, k: 'rise' });
  /** strides, evenly between a and b @param {number} a @param {number} b */
  const strides = (a, b) => {
    const gap = clamp(V * FEEL.every[S.long ? 'long' : 'dash'], 8, 18), n = Math.floor((b - a) / gap - 0.6);
    for (let i = 1; i <= n; i++) L.push({ at: a + i * gap, k: 'stride' });
  };
  if (H) {
    for (let i = 0; i < H.n; i++) {
      const h = H.first + i * H.space;
      if (S.way === 'tap' && S.long && i) { const a = h - H.space + ON, w = (H.space - OFF - ON) / 3; L.push({ at: a + w, k: 'stride' }, { at: a + 2 * w, k: 'stride' }); }
      L.push({ at: h - OFF, k: 'jump', h, i, span: Math.min(12, i ? H.space - OFF - ON : h - OFF) });
    }
    if (S.way === 'tap' && S.long) strides(H.first + (H.n - 1) * H.space + ON, S.D);
  } else if (S.way === 'tap') strides(first ? S.rise : m0 + 22, m1);
  if (end && S.way !== 'mash') L.push({ at: S.D - 0.75, k: 'line' });
  return L;
}
/** half of the patch at a mark, s @param {Setup} S @param {{ push: number, ten: number }} R @param {Mark} M */
export function halfOf(S, R, M) {
  if (M.k === 'rise') return FEEL.rise;
  if (M.k === 'line') return FEEL.lean;
  if (M.k === 'gear') return 0;
  if (M.k === 'go' || M.k === 'pass') return FEEL[M.k] * (S.way === 'tap' ? [1.15, 1, 0.8][R.push] : 1);
  if (S.way === 'tap') return (M.k === 'jump' ? FEEL.halfJump : FEEL.half)[R.push];
  return 0.1 - 0.05 * clamp(R.ten, 0, 1);
}

/** Someone in their blocks. @param {Setup} S @param {{ vm: number, lane?: number, legs?: number[] }} o vm: their best speed; legs: a relay's four @returns {Sprinter} */
export function sprinter(S, { vm, lane = 3, legs }) {
  /** @type {Sprinter} */
  const R = { vm: legs?.[0] ?? vm, lane, m: 0, v: 0, t: 0, phase: 'set', push: 1, ten: 0.12, tank: 1, line: 0.92, next: 0, top: 1, down: false, react: 0, falseStart: false,
    out: null, time: null, lean: 0, leanAt: 0, air: null, hits: [], notes: [], last: null, splits: [], over: 0, tenEnd: 0, landed: 0, leg: 0, legs: legs ?? null,
    taker: null, marks: S.marks, legAt: [], from: 0, mash: S.way === 'mash' ? mashing() : null, lost: { start: 0, rise: 0, jumps: 0, hands: 0 } };
  if (S.relay) legMarks(S, R);
  return R;
}
/** @param {Sprinter} R @param {MarkKind} k @param {number} g @param {number} [x] */
const say = (R, k, g, x = 0) => { R.last = { k, g, t: R.t, m: R.m, x }; R.notes.push(R.last); };

// ---------------------------------------------------------------- the button
/** @param {Setup} S @param {Sprinter} R */
function press(S, R) {
  if (R.phase === 'set') {
    R.react = R.t;
    if (R.t < (S.early ?? 0.1)) { R.falseStart = true; R.out = 'fs'; } else { R.phase = 'drive'; R.lost.start = R.t - 0.15; }
    return;
  }
  if (S.way === 'tap' && R.phase !== 'done') act(S, R);
}
/** @param {Setup} S @param {Sprinter} R */
function release(S, R) { if (S.way === 'hold' && R.phase !== 'set' && R.phase !== 'done') act(S, R); }
/** how long before its mark a press still counts for it, s @param {Setup} S @param {MarkKind} k */
const reachOf = (S, k) => ({ rise: 0.9, jump: 0.34, go: S.way === 'tap' ? 0.5 : 0.3, pass: 0.25, stride: 0.32, line: S.way === 'tap' ? 0.32 : 0.2, gear: 0 })[k];
/** the button's moment, told against the mark that is due @param {Setup} S @param {Sprinter} R */
function act(S, R) {
  const M = R.marks[R.next];
  if (!M || R.air) return;
  const off = (R.m - M.at) / Math.max(R.v, 4), w = halfOf(S, R, M), a = Math.abs(off);
  if (off < -reachOf(S, M.k)) { if (S.way === 'tap' && R.phase === 'run') R.ten += FEEL.tap[4]; return; } // (nowhere near one)
  let g = a <= w ? 1 : 0;
  if (a <= w * 0.45) g = 2;
  R.next++;
  if (M.k === 'rise') rise(R, off);
  else if (M.k === 'jump') jump(R, M, g, off);
  else if (M.k === 'go') sendOff(S, R, M, g, off);
  else if (M.k === 'pass') hand(S, R, g, off);
  else if (M.k === 'line') { R.lean = clamp(1 - Math.max(0, -off - 0.09) / 0.25, 0, 1); R.leanAt = R.t; say(R, 'line', g, off); }
  else { R.ten += FEEL.tap[2 - g]; say(R, 'stride', g, off); }
}
/** @param {Sprinter} R @param {number} off */
function rise(R, off) {
  const a = Math.max(0, Math.abs(off) - 0.07);
  R.phase = 'run'; R.top = 1 - Math.min(FEEL.late[0], a * FEEL.late[1]); R.lost.rise = 1 - R.top;
  let g = a < 0.1 ? 1 : 0; if (a === 0) g = 2;
  say(R, 'rise', g, off);
}
/** @param {Sprinter} R @param {Mark} M @param {number} g @param {number} off @param {boolean} [none] */
function jump(R, M, g, off, none = false) {
  const h = M.h ?? R.m, hit = (!none || !!R.mash) && !g && off > 0;
  let c = FEEL.jump[hit ? 3 : 2];
  if (none) c = FEEL.jump[4]; else if (g) c = FEEL.jump[2 - g];
  if (R.mash) c = MASH.jump[none ? 3 : g];
  R.v *= 1 - c; R.lost.jumps += c * 0.75;
  R.air = { m0: R.m, m1: h + ON - (!g && off < 0 ? 0.35 : 0), h }; R.phase = 'run';
  if (hit) R.hits.push(M.i ?? 0);
  R.ten += none ? 0.04 : [0.06, -0.02, -0.05][g];
  say(R, 'jump', none ? -1 : g, off);
}

// ---------------------------------------------------------------- the bar and its three buttons
/** what comes of a step with them: a takeoff or a handoff that is due, or the gears @param {Setup} S @param {Sprinter} R @param {import('./sprintMash.js').Mash} H @returns {{ pace: number, tau: number }} */
function mashed(S, R, H) {
  tapped(S, H, DT);
  if (R.m > S.D - 1.1 && !R.lean && (!S.relay || R.leg === 3)) { R.lean = 1; R.leanAt = R.t; }
  const M = R.marks[R.next], hit = !!(H.keys & 4) && !(H.was & 4), near = !!M && R.m > M.at - (M.span ?? 24);
  if (M && near && !R.air) placed(S, R, H, M, hit);
  else if (S.hurdles && !R.air && R.t - R.landed > 0.12) H.y = 0;
  if (S.hurdles) return overHurdles(S, R, H, DT);
  return gears(S, R, H, DT, near, (g, x) => say(R, 'gear', g, x));
}
/** a place with a press of its own, coming up @param {Setup} S @param {Sprinter} R @param {import('./sprintMash.js').Mash} H @param {Mark} M @param {boolean} hit */
function placed(S, R, H, M, hit) {
  const k = /** @type {'jump' | 'go' | 'pass'} */ (M.k), off = toPlace(R, H, M.at, M.span ?? 24, k === 'jump' ? 1.25 : 4, MASH.half[k]), full = H.y >= 1;
  if (!full && !(hit && off > -0.3)) return;
  const g = full ? 0 : judge(H);
  H.bad = !g; R.next++;
  if (k === 'jump') jump(R, M, g, off, full);
  else if (k === 'go') sendOff(S, R, M, full ? -1 : g, off);
  else hand(S, R, full ? -1 : g, off);
  if (k !== 'jump') H.y = 0;
}


// ---------------------------------------------------------------- the stick around
// The next runner waits at the back of the zone with their back to it, and is sent off as you come to a mark; then they run and don't look.
// Sent too soon, they are gone, and have to wait for you; too late, you run up on them before they are at speed. The stick itself is the
// second tap. It keeps the speed of whoever has it.
/** how far one gets in t s from standing, and how fast they are then @param {number} V @param {number} tau @param {number} t @returns {[number, number]} */
const away = (V, tau, t) => { const e = Math.exp(-t / tau); return [V * (t - tau * (1 - e)), V * (1 - e)]; };
/** @param {number} k the zone after leg k (0 on): where it opens, and closes @param {Setup} S @returns {[number, number]} */
export const zoneOf = (S, k) => { const x = (S.D / 4) * (k + 1); return [x - ZONE[0], x + ZONE[1]]; };
/** how far before the zone they are sent off: they meet two thirds of the way through it @param {Setup} S @param {number} vIn @param {number} V */
function goBefore(S, vIn, V) {
  let t = 1.5;
  while (away(V, S.tau, t)[0] < (ZONE[0] + ZONE[1]) * 0.68) t += 0.01;
  return vIn * t - away(V, S.tau, t)[0] + REACH;
}
/** a relay leg's speed against the same runner's own race @param {Setup} S */
const stickOf = (S) => (S.way === 'mash' ? FEEL.stickMash : FEEL.stick);
/** the speed someone comes in at, of their best */
const IN = 0.985;
/** @param {Setup} S @param {Sprinter} R the marks of the leg they are on, and who waits at its end */
function legMarks(S, R) {
  const k = R.leg, L = R.legs ?? [R.vm], x0 = R.from, last = k === 3, end = last ? S.D : zoneOf(S, k)[0];
  R.next = 0; R.taker = null;
  if (last) { R.marks = marksOf(S, x0, S.D, S.D / S.T); return; }
  const go = end - goBefore(S, L[k] * stickOf(S) * IN, L[k + 1] * stickOf(S));
  R.marks = [...(S.way === 'mash' ? [] : marksOf(S, x0, go - 4, S.D / S.T)), { at: go, k: 'go', i: k }];
  R.taker = { m: end, v: 0, on: false, t: 0, wait: false };
}
/** the next one off @param {Setup} S @param {Sprinter} R @param {Mark} M @param {number} g @param {number} off */
function sendOff(S, R, M, g, off) {
  const T = R.taker, k = M.i ?? 0;
  if (!T) return;
  T.on = true; say(R, 'go', g, off);
  const at = meetAt(S, R, T, k);
  R.marks.push({ at, k: 'pass', i: k, span: clamp(at - R.m, 4, 24) });
}
/** where the one with the stick will have come within reach: before the zone's end, as the other slows for them @param {Setup} S @param {Sprinter} R @param {Taker} T @param {number} k */
function meetAt(S, R, T, k) {
  const V = (R.legs ?? [])[k + 1] * stickOf(S), end = zoneOf(S, k)[1] - WAIT;
  let m = R.m, x = T.m, v = R.v, u = T.v;
  while (x - m > REACH && m < S.D) { v += (R.vm * stickOf(S) * IN - v) * DT; u += ((x > end ? V * 0.4 : V) - u) * DT / S.tau; m += v * DT; x += u * DT; }
  return m;
}
/** the stick over: it goes on with the one ahead @param {Setup} S @param {Sprinter} R @param {number} g @param {number} off */
function hand(S, R, g, off) {
  const T = R.taker, L = R.legs;
  if (!T || !L) return;
  const c = g < 0 ? FEEL.hand[3] : FEEL.hand[2 - g];
  say(R, 'pass', g, off); R.lost.hands += c;
  if (R.m + REACH > zoneOf(S, R.leg)[1] + 0.5) R.out = 'dq'; // (past the zone's end)
  R.legAt.push(R.t);
  R.leg++; R.vm = L[R.leg]; R.from = T.m; R.m = Math.max(R.m, T.m); R.v = Math.min(T.v, T.v * (1 - c)); R.ten = 0.12; R.top = 1; R.phase = 'run'; R.line = 0.92;
  if (R.mash) Object.assign(R.mash, { gear: 2, gearT: 0, form: g < 1 ? 0.995 : 1, jam: 0, y: 0 });
  legMarks(S, R);
}

// ---------------------------------------------------------------- a step
/** one runner on by DT @param {Setup} S @param {Sprinter} R @param {Press} c */
export function step(S, R, c) {
  R.t += DT;
  if (c.push !== undefined) R.push = c.push;
  if (R.mash) { R.mash.was = R.mash.keys; R.mash.keys = c.keys ?? (c.down ? 4 : 0); if (R.phase === 'set' && R.mash.keys && !R.mash.was) { press(S, R); R.mash.was = R.mash.keys; } }
  else if (c.down !== R.down) { R.down = c.down; if (c.down) press(S, R); else release(S, R); }
  if (R.falseStart || R.t < 0) return;
  if (R.phase === 'set') { if (R.t > 1.4) press(S, R); return; } // (asleep in the blocks)
  if (R.phase === 'done') { R.v += ((R.t - (R.time ?? 0) > 0.4 ? 2.2 : 7) - R.v) * DT * 0.75; R.m += R.v * DT; R.ten *= 1 - DT; return; }
  if (R.air && R.m >= R.air.m1) { R.air = null; R.landed = R.t; }
  const mash = R.mash && mashed(S, R, R.mash);
  if (!mash) goneBy(S, R);
  if (!mash && R.phase === 'run') tighten(S, R);
  // how fast they'd run now, and on toward it
  const vt = R.vm * (mash ? mash.pace * laneOf(S, R) : paceOf(S, R));
  let tau = mash ? 0.8 : 0.9;
  if (vt > R.v && mash) tau = mash.tau; else if (vt > R.v) tau = R.phase === 'drive' || R.m < 40 || R.m - R.from < 40 ? S.tau : 0.75;
  if (!R.air) R.v += (vt - R.v) * DT / tau; else R.v -= R.v * 0.03 * DT;
  R.m += R.v * DT;
  if (R.taker?.on) runTaker(S, R, R.taker);
  while (R.m >= (R.splits.length + 1) * S.split) R.splits.push(R.t);
  // the chest gets there first, more so leaning
  const reach = S.D - 0.28 * R.lean * clamp(1 - Math.max(0, R.t - R.leanAt - 0.12) / 0.3, 0, 1);
  if (R.m >= reach && (!S.relay || R.leg === 3)) { R.time = R.t - (R.m - reach) / R.v; R.phase = 'done'; R.tenEnd = R.ten; }
}
/** @param {Setup} S @param {Sprinter} R @param {Taker} T */
function runTaker(S, R, T) {
  const V = (R.legs ?? [])[R.leg + 1] * stickOf(S), [, end] = zoneOf(S, R.leg);
  T.t += DT; T.wait = T.m > end - WAIT;
  T.v += ((T.wait ? V * 0.4 : V) - T.v) * DT / S.tau; T.m += T.v * DT;
  if (T.m - R.m < 0.45) { R.v = Math.min(R.v, T.v); } // (run up on them)
}
/** a patch gone by with no press @param {Setup} S @param {Sprinter} R */
function goneBy(S, R) {
  const M = R.marks[R.next];
  if (!M || R.air) return;
  const late = (R.m - M.at) / Math.max(R.v, 4);
  if (M.k === 'rise' && late > 0.45) { R.next++; rise(R, 0.45); }
  else if (M.k === 'jump' && R.m > (M.h ?? 0) - 1.15) { R.next++; jump(R, M, 0, 0, true); }
  else if (M.k === 'go' && late > 0.4) { R.next++; sendOff(S, R, M, -1, late); }
  else if (M.k === 'pass' && late > 0.35) { R.next++; hand(S, R, -1, late); }
  else if (M.k === 'stride' && late > halfOf(S, R, M) + 0.05) { R.ten += FEEL.tap[3]; say(R, 'stride', -1); R.next++; }
}
/** the form tightening by itself, and the 400's legs going @param {Setup} S @param {Sprinter} R */
function tighten(S, R) {
  const tired = 1 - R.tank, K = kindOf(S), t2 = S.long ? 1 + 2.2 * tired * tired : 1;
  if (S.way === 'tap') {
    R.ten += FEEL.tight[K][R.push] * t2 * DT;
    R.tank -= FEEL.burn[R.push] * S.burn * DT;
  } else {
    R.ten += (R.down && !R.air ? FEEL.up[K] * (1 + 0.8 * R.ten) : -FEEL.dn[K]) * DT;
    if (S.long) { R.tank -= (0.0095 + 0.021 * Math.max(0, R.ten) ** 2) * S.burn * DT; R.line = 0.93 - 0.5 * tired * tired; }
    else { const D = S.relay ? S.D / 4 : S.D; R.line = 0.93 - 0.26 * clamp((R.m - R.from - D * 0.35) / (D * 0.65), 0, 1); }
    R.over = Math.max(0, R.ten - R.line);
    if (R.over) R.top = Math.max(0.93, R.top - R.over * 0.09 * DT);
  }
  R.ten = clamp(R.ten, 0, 1.12); R.tank = Math.max(0, R.tank);
}
/** the share of their best speed they are at now @param {Setup} S @param {Sprinter} R */
function paceOf(S, R) {
  const K = kindOf(S), at = R.m - (S.relay ? R.from : 0);
  let k = R.top;
  if (S.way === 'hold') {
    const u = Math.min(R.ten, R.line);
    if (K === 'hurdles') k *= 0.93 + (R.down || R.air ? 0.07 : 0) + 0.025 * u - 0.3 * R.over;
    else if (R.phase === 'run') k *= (S.long ? 0.915 + 0.125 * u : 0.96 + 0.065 * u) - Math.min(0.12, 0.7 * R.over);
  } else {
    if (R.phase === 'run') k *= FEEL.fast[K][R.push];
    k *= 1 - 0.16 * Math.max(0, R.ten - 0.28) ** 1.4;
  }
  if (S.long) k *= 1 - 0.24 * (1 - R.tank) ** 1.35 - 0.17 * clamp((0.2 - R.tank) / 0.2, 0, 1) ** 1.4;
  else if (!S.hurdles && at > 60) k *= 1 - 0.0006 * (at - 60);
  return k * laneOf(S, R);
}
/** what the bend, the stick and the wind do to it @param {Setup} S @param {Sprinter} R */
function laneOf(S, R) {
  let k = S.relay ? stickOf(S) : 1;
  for (const [a, b] of S.bends ?? []) if (R.m >= a && R.m < b) { k *= 0.992 + 0.0008 * R.lane; break; } // (tighter in the inside lanes)
  return k * (1 + windOn(S));
}
/** what the wind does to the speed: 0.10 s for 2 m/s over a man's 100 m, half of that where the race goes around a bend too @param {Setup} S */
const windOn = (S) => { const w = S.wind ?? 0; return S.D <= 200 ? (w > 0 ? 0.0052 : 0.006) * w * (S.D > 110 ? 0.55 : 1) : 0; };
/** the form's ill look: 0 loose to 1 tied up (for the picture) @param {Setup} S @param {Sprinter} R */
export const tiedUp = (S, R) => clamp(S.way !== 'tap' ? R.over * 5 + Math.max(0, 0.985 - R.top) * 8 : (R.ten - 0.45) / 0.5, 0, 1);

// ---------------------------------------------------------------- the rivals
/**
 * A rival's thumb: the same button, pressed as far off as they are good. off: how far off they mostly are, s; react: their usual start; plan: the
 * push they go by; nerve: how near the red line they ride. @param {Setup} S @param {() => number} gauss @param {{ off: number, react: number, plan?: number, nerve?: number }} o
 * @returns {(R: Sprinter) => Press}
 */
export function rival(S, gauss, { off, react, plan = 1, nerve = 0.07 }) {
  const go = Math.max(0.115, react + gauss() * 0.014);
  if (S.way === 'mash') return hands(S, gauss, { off, go });
  let down = false, no = -1, leg = 0, at = 0, until = 0;
  /** @type {Partial<Record<MarkKind, number>>} */ const HOW = { jump: 0.8, rise: 1.3 };
  return (R) => {
    const M = R.marks[R.next];
    if (R.phase === 'set') { down = R.t >= go; return { down, push: 1 }; }
    if (R.phase === 'done') return { down: false };
    if (M && (no !== R.next || leg !== R.leg)) { no = R.next; leg = R.leg; at = gauss() * off * (HOW[M.k] ?? 1); }
    const due = !!M && (R.m - M.at) / Math.max(R.v, 4) >= at;
    if (S.way === 'tap') {
      if (due && !down) { down = true; until = R.t + 0.05; } else if (R.t > until) down = false;
      return { down, push: pushNow(S, R, plan) };
    }
    if (R.phase === 'drive' && !(S.hurdles && !S.long)) down = !due;
    else if (M?.k === 'jump' && M.at - R.m < R.v * 0.36) { if (due) down = false; else if (!R.air && R.t > R.landed + 0.04 + off * 0.6) down = true; }
    else if (S.hurdles && !S.long) down = !R.air && R.t > R.landed + 0.04 + off * 0.6;
    else {
      let top = R.line - nerve - (S.hurdles ? 0.2 : 0); // (room for the hold before each hurdle)
      if (S.long) { let most = 0.6 + plan * 0.06; if (R.m < 60) most = 0.85; else if (R.m > S.D * 0.82) most = 1; top = Math.min(top, most); }
      down = R.ten < top - (down ? 0 : 0.05);
    }
    // (a let-go is wanted soon: held till then)
    if (M && (M.k === 'line' || M.k === 'go' || M.k === 'pass') && (M.at - R.m) / Math.max(R.v, 4) < 0.35) down = !due;
    return { down };
  };
}
/** what a rival pushes: a 400 out fast, even, and all there is left for the end; a 200 all out only as it straightens for home @param {Setup} S @param {Sprinter} R @param {number} plan */
function pushNow(S, R, plan) {
  if (S.long) { if (R.m < 45 || (R.m > S.D * 0.86 && R.tank > 0.1)) return 2; return R.m < S.D / 2 ? plan : Math.min(1, plan); }
  if (S.D === 200) return R.m > 135 && R.ten < 0.45 ? plan : Math.min(1, plan);
  return plan;
}
/** a race run through with no one watching: the time (null: a false start, or put out) @param {Setup} S @param {Sprinter} R @param {(R: Sprinter) => Press} c */
export function runOut(S, R, c) {
  R.t = -DT;
  for (let i = 0; i < 240 * 150 && R.time === null && !R.out; i++) step(S, R, c(R));
  return R.out ? null : R.time;
}
/** @type {Map<string, [number, number][]>} best speeds worked out, by time: kept a race's setup at a time */ const kept = new Map();
/** steady hands, no luck: how the time someone is worth is run @param {Setup} S */
const steady = (S) => { const seq = [0.7, -0.7]; let n = 0; return rival({ ...S }, () => seq[n++ & 1], { react: S.react ?? 0.165, off: S.off ?? 0.04 }); };
/**
 * The best speed of someone worth T here, on a still day in a middle lane with usual hands: worked out at a few times and in between them from those.
 * @param {Setup} S @param {number} T */
export function speedFor(S, T) {
  const calm = { ...S, wind: 0 }, key = [S.D, S.T.toFixed(2), S.way, S.react, S.off, S.hurdles?.first, S.hurdles?.space, S.relay ? 'r' : ''].join('|');
  /** @param {number} t */
  const solve = (t) => {
    let lo = (S.D / t) * 0.85, hi = (S.D / t) * 1.9;
    for (let i = 0; i < 18; i++) {
      const vm = (lo + hi) / 2, x = runOut(calm, sprinter(calm, { vm, lane: 4 }), steady(calm));
      if (x === null || x > t) lo = vm; else hi = vm;
    }
    return (lo + hi) / 2;
  };
  let L = kept.get(key);
  if (!L) kept.set(key, L = []);
  const w = S.T * 0.03, i = Math.floor(T / w), knot = (/** @type {number} */ j) => { let k = L.find(([n]) => n === j); if (!k) L.push(k = [j, solve(j * w)]); return k[1]; };
  const a = knot(i), b = knot(i + 1), f = T / w - i;
  return a * (1 - f) + b * f;
}
