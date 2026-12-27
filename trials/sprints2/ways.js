// Three ways to run a sprint, for a trial. Each is a step() for one runner, you and the rivals alike, moved by one press (or two), and a hand
// for the rivals. None asks for a tap at a moment shown: what's wanted is judged from how the runner is.
//   edge     hold to push, let go to float. Pushing tightens you; past the red you tie up. The red comes in as you tire.
//   phases   one tap moves you on: drive, rise, flat out, hold on. Each pulls hard at first and then less. You say when.
//   level    left for longer steps, right for quicker ones, both to push. Top speed is level, and tiring tips you off it.
import { OFF, ON, DT } from '../../js/sim/sprint.js';
export { DT };
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const WAYS = {
  edge: {
    dash: { up: 0.42, dn: 0.75, fast: 0.985, near: 0.055, float: 0.93, early: 0.45, wear: 0.034, work: 0, jolt: 0.09, tie: 0.80, tieFor: 1 },
    long: { up: 0.2, dn: 0.36, fast: 0.98, near: 0.06, float: 0.915, early: 0.5, wear: 0.002, work: 0.0235, jolt: 0.06, tie: 0.76, tieFor: 1.8 },
    hurdles: { up: 0.75, dn: 1.3, fast: 0.99, near: 0.05, float: 0.94, early: 0.5, wear: 0.008, work: 0, jolt: 0.05, tie: 0.82, tieFor: 0.7, clean: 0.5 },
  },
  phases: {
    dash: { names: ['Drive', 'Rise', 'Flat out', 'Hold on'] },
    long: { names: ['Drive', 'Float', 'Press', 'Kick'] },
  },
  level: {
    dash: { grow: 5, tire: 6, push: 1.7, fast: 1.035, cruise: 0.975, cost: 0.09, gust: 2.2, hand: 9, damp: 6.5, bend: 0 },
    long: { grow: 3.8, tire: 6, push: 1.8, fast: 1.055, cruise: 0.965, cost: 0.08, gust: 1.8, hand: 8, damp: 6.5, bend: 1.5, burn: 0.03, rest: 0.0165 },
    hurdles: { grow: 4.2, tire: 4, push: 1.6, fast: 1.035, cruise: 0.98, cost: 0.07, gust: 1.5, hand: 9, damp: 6.5, bend: 0, land: 3, clean: 0.42 },
  },
};
/** the kinds of runner, for the phases: how strong off the blocks, how long flat out lasts, how well they hold on */
export const KINDS = {
  starter: { name: 'Quick starter', drive: 1.06, flat: 0.8, hold: 0.985 },
  even: { name: 'All-rounder', drive: 1, flat: 1, hold: 1 },
  finisher: { name: 'Strong finisher', drive: 0.94, flat: 1.25, hold: 1.012 },
};
export const kindOf = (S) => (S.long ? 'long' : S.hurdles ? 'hurdles' : 'dash');

/** someone in their blocks */
export function runner(S, way, vm, { lane = 3, kind = 'even', seed = 1 } = {}) {
  return { way, vm, lane, kind, m: 0, v: 0, t: 0, phase: 'set', react: 0, falseStart: false, out: null, time: null, lean: 0, leanAt: 0, air: null, hits: [], notes: [], splits: [], marks: S.marks, next: 0,
    down: 0, was: 0, ten: 0.05, red: 1, tie: 0, ties: 0, gear: 0, gearT: 0, cell: 1, shifts: [], x: 0, xv: 0, tank: 1, seed, from: 0, leg: 0, over: 0, top: 1, clips: 0, pushed: 0, tenEnd: 0 };
}
const windOn = (S) => { const w = S.wind ?? 0; return S.D <= 200 ? (w > 0 ? 0.0052 : 0.006) * w * (S.D > 110 ? 0.55 : 1) : 0; };
const onBend = (S, m) => (S.bends ?? []).some(([a, b]) => m >= a && m < b);
/** a slow, smooth shove either way, each runner's own */
const shove = (R) => Math.sin(R.t * 1.9 + R.seed) * 0.6 + Math.sin(R.t * 3.1 + R.seed * 2.3) * 0.4;

/** one runner on by DT. down: 0 none, 1 left (or the one button), 2 right, 3 both */
export function step(S, R, down) {
  R.t += DT; R.was = R.down; R.down = down;
  const hit = down && !R.was;
  if (R.phase === 'set') {
    if (hit || R.t > 1.2) { R.react = R.t; if (R.t < 0.1) { R.falseStart = true; R.out = 'fs'; } else R.phase = 'drive'; }
    return;
  }
  if (R.phase === 'done') { R.v += ((R.t - R.time > 0.4 ? 2.2 : 7) - R.v) * DT * 0.75; R.m += R.v * DT; R.over *= 1 - DT * 2; return; }
  if (R.air && R.m >= R.air.m1) { R.air = null; land(S, R); }
  const { pace, tau } = MOVE[R.way](S, R, hit);
  let k = pace * (1 + windOn(S));
  if (onBend(S, R.m)) k *= 0.992 + 0.0008 * R.lane;
  const vt = R.vm * k;
  if (R.air) R.v -= R.v * 0.03 * DT; else R.v += (vt - R.v) * DT / (vt > R.v ? tau : 0.8);
  R.m += R.v * DT;
  jumps(S, R);
  while (R.m >= (R.splits.length + 1) * S.split) R.splits.push(R.t);
  if (!R.lean && R.m > S.D - 1.1) { R.lean = 1; R.leanAt = R.t; }
  if (R.m >= S.D - 0.25) { R.time = R.t - (R.m - S.D + 0.25) / R.v; R.phase = 'done'; }
}
/** hurdles take themselves off: how you come to one is what counts */
function jumps(S, R) {
  if (!S.hurdles || R.air) return;
  while (R.next < R.marks.length && R.marks[R.next].k !== 'jump') { if (R.marks[R.next].at > R.m) break; R.next++; }
  const M = R.marks[R.next];
  if (!M || M.k !== 'jump' || R.m < M.at) return;
  R.next++;
  const clean = R.way === 'level' ? Math.abs(R.x) <= WAYS.level.hurdles.clean : R.ten <= WAYS.edge.hurdles.clean && !R.tie;
  R.v *= clean ? 0.985 : 0.915; R.air = { m0: R.m, m1: M.h + ON, h: M.h };
  if (!clean) { R.hits.push(M.i); R.clips++; }
  R.notes.push({ k: 'jump', g: clean ? 1 : 0, t: R.t });
}
function land(S, R) { if (R.way === 'level') R.xv += WAYS.level.hurdles.land * Math.sin(R.seed * 7.7 + R.next * 2.4); }

const MOVE = {
  edge(S, R) {
    const P = WAYS.edge[kindOf(S)], on = R.down && !R.tie && !R.air, first = R.t - R.react < 3;
    if (R.phase === 'drive' && R.m > S.rise) R.phase = 'run';
    if (R.down && !R.was && !R.tie && R.t > R.react + 0.1) R.ten += P.jolt; // (each push has to be gathered)
    if (R.tie) { R.tie = Math.max(0, R.tie - DT); R.ten = Math.max(0.35, R.ten - DT * 0.8); } else if (!R.air) R.ten += (on ? P.up * (0.5 + R.ten) * (first ? P.early : 1) : -P.dn * (0.3 + R.ten)) * DT;
    R.ten = clamp(R.ten, 0, 1.1);
    R.red = Math.max(0.3, R.red - (P.wear + (on ? P.work : 0)) * DT * (S.long ? 45.5 / S.T : 10.4 / S.T));
    if (on) R.pushed += DT;
    if (R.ten >= R.red && !R.tie) { R.tie = P.tieFor; R.ties++; R.notes.push({ k: 'tie', t: R.t }); }
    R.over = R.tie ? 0.2 : Math.max(0, R.ten / R.red - 0.75) * 0.3;
    return { pace: R.tie ? P.tie : on ? P.fast + P.near * clamp(R.ten / R.red, 0, 1) ** 2 : R.air ? R.v / R.vm : P.float, tau: R.m < 40 ? 1.28 : 0.45 };
  },
  phases(S, R, hit) {
    const long = S.long, K = KINDS[R.kind], g = R.gear;
    if (hit && R.gear < 3 && R.t > R.react + 0.15) { R.gear++; R.shifts.push(R.m); R.notes.push({ k: 'shift', i: R.gear, t: R.t }); R.gearT = 0; } else R.gearT += DT;
    R.phase = R.gear ? 'run' : 'drive';
    const u = R.v / R.vm;
    if (!long) {
      // each pulls (vt - v) / tau: the low ones hard and not far, the high ones far and not hard
      const low = (at) => 1 + 2.6 * Math.max(0, at - u); // (a phase begun before you're up to it hardly pulls)
      if (g === 0) return { pace: 0.9 + 0.35 * (K.drive - 1), tau: 0.92 / K.drive };
      if (g === 1) return { pace: 0.985, tau: 0.95 * low(0.85) ** 3 };
      if (g === 2) { R.cell = Math.max(0, R.cell - DT / (3.1 * K.flat * (S.T / 10.4))); R.over = R.cell ? 0 : 0.14; return { pace: R.cell > 0 ? 1.06 : 0.86, tau: 0.85 * low(0.95) ** 5 }; }
      return { pace: 1 * K.hold - 0.009 * R.gearT, tau: 1.6 };
    }
    // a 400: what each takes of the legs
    const take = [0.026, 0.0085, 0.016, 0.034][g] * (1 + R.gearT / [5, 22, 13, 6][g]) * (45.5 / S.T) / (0.6 + 0.4 * K.flat); // (each costs more the longer it's kept)
    R.tank = Math.max(0, R.tank - take * DT); R.cell = R.tank; R.over = R.tank < 0.12 ? (0.12 - R.tank) * 1.6 : 0;
    const dead = clamp((0.1 - R.tank) / 0.1, 0, 1);
    return { pace: [1.02, 0.94, 0.985, 1.05][g] - 0.05 * (1 - R.tank) - 0.22 * dead, tau: g === 0 ? 1.2 : 0.9 * (1 + 7 * Math.max(0, 0.88 - u)) };
  },
  level(S, R) {
    const P = WAYS.level[kindOf(S)], push = R.down === 3, dir = R.down === 1 ? -1 : R.down === 2 ? 1 : 0, u = clamp(R.v / R.vm, 0, 1), far = R.m / S.D;
    if (R.phase === 'drive' && R.m > S.rise) R.phase = 'run';
    if (R.tie) R.tie = Math.max(0, R.tie - DT);
    const tired = S.long ? 1 - R.tank : far, loose = u ** 3 * (P.grow + P.tire * tired ** 1.5) * (push ? P.push : 1);
    if (!R.air) {
      R.xv += (loose * R.x + P.gust * u * u * shove(R) * (0.5 + tired) + dir * P.hand - (onBend(S, R.m) ? P.bend : 0) - P.damp * R.xv) * DT;
      R.x += R.xv * DT;
    }
    if (Math.abs(R.x) > 1) { R.x = Math.sign(R.x) * 0.4; R.xv = 0; R.tie = 0.5; R.ties++; R.notes.push({ k: 'tie', t: R.t }); }
    if (push) R.pushed += DT;
    if (S.long) R.tank = Math.max(0, R.tank - (push ? P.burn : P.rest) * DT * (45.5 / S.T));
    R.over = Math.abs(R.x) * 0.12 + (S.long && R.tank < 0.1 ? 0.1 : 0);
    const dead = S.long ? 0.22 * clamp((0.12 - R.tank) / 0.12, 0, 1) : 0;
    return { pace: (R.tie ? 0.84 : push || R.t - R.react < 0.4 ? P.fast : P.cruise) - P.cost * R.x * R.x - dead, tau: R.m < 40 ? 1.28 : 0.6 };
  },
};

/** how hard the phase you are in still pulls, 1 to 0 (for the picture) */
export function pull(S, R) {
  if (S.long) return R.gear === 0 ? clamp(1.05 - R.v / (R.vm * 0.98), 0, 1) : R.tank;
  if (R.gear === 0) return clamp(1 - R.v / (R.vm * 0.9), 0, 1);
  if (R.gear === 1) return clamp((0.985 - R.v / R.vm) / 0.2, 0, 1);
  return R.gear === 2 ? R.cell : clamp(1 - R.gearT / 8, 0, 1);
}

// ---------------------------------------------------------------- the rivals' hands. off: 0 perfect, 1 a middling one
export function rival(S, way, { react = 0.16, off = 0.6, rnd = Math.random } = {}) {
  const g = () => (rnd() + rnd() + rnd() - 1.5) * 1.3; return HAND[way](S, { react: Math.max(0.12, react + g() * 0.02), off, g });
}
/** what's seen is acted on this much later, steps: a fifth of a second */ const LAG = 46;
const HAND = {
  edge(S, { react, off, g }) {
    const H = kindOf(S) === 'hurdles', P = WAYS.edge[kindOf(S)], room = 0.05 + 0.13 * off, drop = 0.34 + 0.12 * g(); let on = true, slip = g() * 0.05 * off, eased = -1;
    return (R) => {
      if (R.phase === 'set') return R.t >= react ? 1 : 0;
      const top = R.red - room + slip, left = (S.D - R.m) / Math.max(6, R.v);
      if (H) { const M = R.marks[R.next], to = M?.k === 'jump' ? (M.at - R.m) / Math.max(R.v, 5) : 9, c = P.clean - 0.03 - 0.06 * off; if (M?.k !== 'jump') { if (R.ten > top) on = false; else if (R.ten < top - 0.3) on = true; return on ? 1 : 0; } if (eased === R.next || R.air) return R.air ? R.down : 0; let x = R.ten; for (let t = 0; t < to; t += 0.05) x -= P.dn * (0.3 + x) * 0.05; if (x > c) { eased = R.next; return 0; } return 1; }
      // what it comes to, held from here to the line
      let x = R.ten; for (let t = 0; t < left && x < 2; t += 0.1) x += P.up * (0.5 + x) * 0.1; const red = R.red - (P.wear + P.work) * left * (S.long ? 45.5 / S.T : 10.4 / S.T);
      if (x < red - room * 0.6) return 1;
      if (S.long) { const keep = 1 - (0.62 + 0.05 * slip * 10) * (R.m / S.D); if (R.m > 60 && R.red < keep + 0.02) return on = false, 0; }
      if (on && R.ten > top) { on = false; slip = g() * 0.05 * off; } else if (!on && R.ten < top - drop) on = true;
      return on ? 1 : 0;
    };
  },
  phases(S, { react, off, g }) {
    let at = null, n = 0;
    return (R) => {
      if (R.phase === 'set') return R.t >= react ? 1 : 0;
      at ??= best(S, R.kind).map((m, i) => m * (1 + g() * off * (S.long ? 0.09 : [0.3, 0.16, 0.07][i])));
      if (R.gear < 3 && R.m >= at[R.gear]) { n = R.t; return R.down ? 0 : 1; }
      return R.t - n < 0.05 ? 1 : 0;
    };
  },
  level(S, { react, off, g }) {
    const lag = [], P = WAYS.level[kindOf(S)]; let e = g() * 0.1 * off, next = 0, out = 0;
    return (R) => {
      if (R.phase === 'set') return R.t >= react ? 3 : 0;
      lag.push(R.x + R.xv * 0.2); const seen = lag.length > LAG ? lag[lag.length - LAG - 1] : 0; if (lag.length > 90) lag.shift();
      if (R.t >= next) {
        next = R.t + 0.06 + 0.05 * off; if (Math.random === g) e = 0; e = e * 0.9 + g() * 0.05 * off;
        const x = seen + e, band = 0.10 + 0.07 * off; out = x > band ? 1 : x < -band ? 2 : 0;
        const spare = S.long ? R.tank * S.D > (S.D - R.m) * (P.rest * 45.5 / 8.6 / 1) * 1.02 * (45.5 / 45.5) : true;
        if (Math.abs(x) < band && spare && (S.long ? R.m < 50 || R.m > S.D * 0.3 : true)) out = 3;
      }
      return out;
    };
  },
};
/** a race run through: the time */
export function runOut(S, R, hand) { R.t = -DT; for (let i = 0; i < 240 * 200 && R.time === null && !R.out; i++) step(S, R, hand(R)); return R.time ?? 999; }
const kept = new Map();
/** where each phase is best begun, m, for a kind of runner: looked for */
export function best(S, kind) {
  const key = `${S.D}|${kind}|${S.T.toFixed(1)}|${S.wind ?? 0}`; let b = kept.get(key); if (b) return b;
  const vm = (S.D / S.T) * (S.long ? 1.1 : 1.16), at = (L) => runOut(S, runner(S, 'phases', vm, { kind }), (R) => (R.phase === 'set' ? (R.t >= 0.15 ? 1 : 0) : R.gear < 3 && R.m >= L[R.gear] && !R.down ? 1 : 0));
  b = S.long ? [50, 180, 310] : [14, 42, 75]; let t = at(b);
  for (let d = S.long ? 40 : 12; d >= (S.long ? 2 : 0.5); d /= 2) for (let more = true; more;) { more = false; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const c = [...b]; c[i] = Math.max(3, c[i] + s * d); if (c[0] > c[1] || c[1] > c[2]) continue; const q = at(c); if (q < t - 1e-4) { t = q; b = c; more = true; } } }
  kept.set(key, b); return b;
}
const seq = (i) => { let s = 7 + i * 991; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
/** the top speed of someone good for T s, with a middling hand */
export function speedFor(S, way, T, kind = 'even') {
  const calm = { ...S, wind: 0 }, key = `v|${way}|${S.D}|${S.hurdles ? 1 : 0}|${T.toFixed(2)}|${kind}`; let v = kept.get(key); if (v) return v;
  const time = (vm) => { let a = 0; for (let i = 0; i < 3; i++) a += runOut(calm, runner(calm, way, vm, { kind, seed: i * 2.1 }), rival(calm, way, { off: 0.6, rnd: seq(i) })); return a / 3; };
  let lo = (S.D / T) * 0.9, hi = (S.D / T) * 1.7;
  for (let i = 0; i < 14; i++) { const c = (lo + hi) / 2; if (time(c) > T) lo = c; else hi = c; }
  kept.set(key, v = (lo + hi) / 2); return v;
}
