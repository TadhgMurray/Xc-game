// A sprint or a hurdles race for the playable trial: every runner, the player and the rivals, is moved by the same step() from the same
// three things: the button down or not, and how hard they push. A rival only presses it a little off, by how good they are.
//
// Two ways to run the same race, to choose between:
//   'tap'   tap on each patch: out of the drive, the stride at top speed, the takeoffs, the line. Pushing harder makes the patches shorter.
//   'hold'  hold and let go: hold to push, let go on the patch to rise, take off or lean. At top speed ride just under the red line.
// Distances are each runner's own (m, 0 at their blocks), times s.

/** @typedef {'tap' | 'hold'} Way */
export const EVENTS = {
  100: { D: 100, name: '100 meters', rise: 30, gap: 10 },
  400: { D: 400, name: '400 meters', rise: 30, gap: 16.5, long: true },
  110: { D: 110, name: '110 meter hurdles', first: 13.72, space: 9.14, n: 10 },
};
export const LEVELS = {
  hs: { name: 'High school', T: { 100: [10.95, 0.17], 400: [49.0, 0.8], 110: [14.75, 0.32] }, react: 0.185, off: 0.05, H: 0.991 },
  college: { name: 'College', T: { 100: [10.3, 0.11], 400: [45.9, 0.55], 110: [13.7, 0.18] }, react: 0.165, off: 0.04, H: 1.067 },
  pro: { name: 'Pro', T: { 100: [10.0, 0.08], 400: [44.7, 0.45], 110: [13.22, 0.12] }, react: 0.15, off: 0.032, H: 1.067 },
};
export const PUSH = ['Smooth', 'Hard', 'All out'];
/** off the blocks sooner than this after the gun is a false start */
export const FALSE = 0.1;
/** the takeoff, m before a hurdle, and the landing past it */
export const OFF = 2.1, ON = 1.35;
const DT = 1 / 240;
/** how fast each push is, and the half of its patch (s) */
const FAST = { 100: [0.972, 1, 1.02], 400: [0.94, 1, 1.045], 110: [0.975, 1, 1.02] };
const HALF = [0.125, 0.09, 0.06], HALF_H = [0.095, 0.072, 0.05];
/** how fast each tightens you, a second */
const TIGHT = { 100: [0.04, 0.08, 0.155], 400: [0.012, 0.03, 0.062], 110: [0.015, 0.035, 0.07] };
const BURN = [0.0142, 0.0205, 0.031];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** the patches: where the button is wanted, in order @param {number} ev @param {Way} way */
export function marksOf(ev, way) {
  const E = EVENTS[ev], L = [];
  if (E.n) for (let i = 0; i < E.n; i++) L.push({ at: E.first + i * E.space - OFF, k: 'jump', h: E.first + i * E.space, i });
  else {
    L.push({ at: E.rise, k: 'rise' });
    if (way === 'tap') for (let m = E.rise + E.gap; m < E.D - E.gap * 0.6; m += E.gap) L.push({ at: m, k: 'stride' });
  }
  L.push({ at: E.D - 0.75, k: 'line' });
  return L;
}
/** half of the patch at a mark, s @param {any} S @param {any} R @param {any} M */
export function halfOf(S, R, M) {
  if (M.k === 'rise') return 0.15;
  if (M.k === 'line') return 0.07;
  if (S.way === 'tap') return (M.k === 'jump' ? HALF_H : HALF)[R.push];
  return 0.1 - 0.05 * clamp(R.ten, 0, 1);
}

/** @param {{ ev: number, way: Way }} S @param {{ vm: number, lane?: number }} o */
export function runner(S, o) {
  return { ...o, m: 0, v: 0, t: 0, phase: 'set', push: 1, ten: 0.12, tank: 1, line: 0.92, next: 0, top: 1, down: false, react: 0, falseStart: false,
    time: null, lean: 0, leanAt: 0, air: null, hits: [], notes: [], last: null, splits: [], lost: { start: 0, rise: 0, form: 0, jumps: 0 }, over: 0 };
}
const say = (R, k, g, x = 0) => { R.last = { k, g, t: R.t, m: R.m, x }; R.notes.push(R.last); };

/** what the button does as it goes down (t: since the gun) */
function press(S, R) {
  if (R.phase === 'set') {
    R.react = R.t;
    if (R.t < FALSE) R.falseStart = true; else { R.phase = 'drive'; R.lost.start = R.t - 0.15; }
    return;
  }
  if (S.way === 'tap' && R.phase !== 'done') act(S, R);
}
function release(S, R) {
  if (S.way === 'hold' && R.phase !== 'set' && R.phase !== 'done') act(S, R);
}
/** the button's moment, told against the mark that is due */
function act(S, R) {
  const M = S.marks[R.next];
  if (!M || R.air) return;
  const off = (R.m - M.at) / Math.max(R.v, 4), w = halfOf(S, R, M), a = Math.abs(off);
  const far = M.k === 'rise' ? 0.9 : M.k === 'jump' ? 0.34 : S.way === 'tap' ? 0.32 : 0.2;
  if (off < -far) { // nowhere near one
    if (S.way === 'tap' && R.phase === 'run') R.ten += 0.03;
    return;
  }
  const g = a <= w * 0.45 ? 2 : a <= w ? 1 : 0;
  if (M.k === 'rise') rise(R, off);
  else if (M.k === 'jump') jump(R, M, g, off);
  else if (M.k === 'line') { if (off > -0.45) { R.lean = clamp(1 - Math.max(0, -off - 0.09) / 0.25, 0, 1); R.leanAt = R.t; R.dipOff = off; say(R, 'line', g, off); } }
  else { R.ten += g === 2 ? -0.105 : g ? -0.07 : 0.075; say(R, 'stride', g, off); }
  R.next++;
}
function rise(R, off) {
  const a = Math.max(0, Math.abs(off) - 0.07);
  R.phase = 'run'; R.top = 1 - Math.min(0.032, a * 0.055); R.rose = R.m;
  say(R, 'rise', a === 0 ? 2 : a < 0.1 ? 1 : 0, off);
}
/** what each takeoff costs of the speed: spot on, good, early, late (the hurdle hit), and left alone */
const COST = { 2: 0.008, 1: 0.026, early: 0.062, late: 0.105, none: 0.085 };
function jump(R, M, g, off, none = false) {
  const hit = !none && g === 0 && off > 0, c = none ? COST.none : g ? COST[g] : COST[hit ? 'late' : 'early'];
  R.v *= 1 - c; R.lost.jumps += c * 0.75;
  R.air = { m0: R.m, m1: M.h + ON - (g === 0 && off < 0 ? 0.35 : 0), h: M.h }; R.phase = 'run';
  if (hit) R.hits.push(M.i);
  R.ten += none ? 0.04 : g === 2 ? -0.05 : g ? -0.02 : 0.06;
  say(R, 'jump', none ? -1 : g, off);
}

/** one runner on by DT @param {any} S @param {any} R @param {{ down: boolean, push?: number }} c */
export function step(S, R, c) {
  R.t += DT;
  if (c.push !== undefined) R.push = c.push;
  if (c.down !== R.down) { R.down = c.down; if (c.down) press(S, R); else release(S, R); }
  if (R.falseStart || R.t < 0) return;
  if (R.phase === 'set') { if (R.t > 1.4) press(S, R); return; } // (asleep in the blocks)
  if (R.phase === 'done') { R.v += ((R.t - R.time > 0.4 ? 2.2 : 7) - R.v) * DT * 0.75; R.m += R.v * DT; R.ten *= 1 - DT; return; }
  const E = EVENTS[S.ev], M = S.marks[R.next], hold = S.way === 'hold';
  // a patch gone by
  if (M && !R.air) {
    const late = (R.m - M.at) / Math.max(R.v, 4);
    if (M.k === 'rise' && late > 0.45) { rise(R, 0.45); R.next++; }
    else if (M.k === 'jump' && R.m > M.h - 1.15) { jump(R, M, 0, 0, true); R.next++; }
    else if (M.k === 'stride' && late > halfOf(S, R, M) + 0.05) { R.ten += 0.055; say(R, 'stride', -1); R.next++; }
  }
  if (R.air && R.m >= R.air.m1) { R.air = null; R.landed = R.t; }
  R.phase === 'run' && tighten(S, R, E, hold);
  // how fast they'd run now, and on toward it
  const vt = R.vm * paceOf(S, R, E, hold), tau = vt > R.v ? (R.phase === 'drive' || R.m < 40 ? S.tau : 0.75) : 0.9;
  if (!R.air) R.v += (vt - R.v) * DT / tau; else R.v -= R.v * 0.03 * DT;
  R.m += R.v * DT;
  while (R.m >= (R.splits.length + 1) * S.split) R.splits.push(R.t);
  // the chest gets there first, more so leaning
  const reach = E.D - 0.28 * R.lean * clamp(1 - Math.max(0, R.t - R.leanAt - 0.12) / 0.3, 0, 1);
  if (R.m >= reach) { R.time = R.t - (R.m - reach) / R.v; R.phase = 'done'; R.tenEnd = R.ten; }
}
/** the form tightening by itself, and the 400's tank going down */
function tighten(S, R, E, hold) {
  const tired = 1 - R.tank;
  if (!hold) {
    R.ten += TIGHT[S.ev][R.push] * (E.long ? 1 + 2.2 * tired * tired : 1) * DT;
    if (E.long) R.tank -= BURN[R.push] * DT;
  } else {
    const up = E.n ? 0.24 : E.long ? 0.3 : 0.5, dn = E.n ? 0.5 : E.long ? 0.34 : 0.55;
    R.ten += (R.down && !R.air ? up * (1 + 0.8 * R.ten) : -dn) * DT;
    if (E.long) { R.tank -= (0.0095 + 0.021 * Math.max(0, R.ten) ** 2) * DT; R.line = 0.93 - 0.5 * tired * tired; }
    else R.line = 0.93 - 0.26 * clamp((R.m - E.D * 0.35) / (E.D * 0.65), 0, 1);
    R.over = Math.max(0, R.ten - R.line);
    if (R.over) R.top = Math.max(0.93, R.top - R.over * 0.09 * DT);
  }
  R.ten = clamp(R.ten, 0, 1.12); R.tank = Math.max(0, R.tank);
}
/** the share of their best speed they are at now */
function paceOf(S, R, E, hold) {
  let k = R.top;
  if (hold) {
    if (E.n) k *= 0.93 + (R.down || R.air ? 0.07 : 0) + 0.025 * Math.min(R.ten, R.line) - 0.3 * R.over;
    else if (R.phase === 'run') k *= (E.long ? 0.915 + 0.125 * Math.min(R.ten, R.line) : 0.96 + 0.065 * Math.min(R.ten, R.line)) - Math.min(0.12, 0.7 * R.over);
  } else {
    if (R.phase === 'run') k *= FAST[S.ev][R.push];
    k *= 1 - 0.16 * Math.max(0, R.ten - 0.28) ** 1.4;
  }
  if (E.long) {
    k *= 1 - 0.24 * (1 - R.tank) ** 1.35 - 0.17 * clamp((0.2 - R.tank) / 0.2, 0, 1) ** 1.4;
    if (R.m < 116 || (R.m > 200 && R.m < 316)) k *= 0.992 + 0.0008 * (R.lane ?? 4); // the bend, tighter in the inside lanes
  } else if (!E.n && R.m > 60) k *= 1 - 0.0006 * (R.m - 60);
  return k;
}
/** the form's ill look: 0 loose to 1 tied up (for the picture) @param {any} S @param {any} R */
export const tiedUp = (S, R) => clamp(S.way === 'hold' ? R.over * 5 + Math.max(0, 0.985 - R.top) * 8 : (R.ten - 0.45) / 0.5, 0, 1);

/**
 * A rival's thumb: the same button, pressed as far off as they are good. o: off (s, how far off they mostly are), react, plan (the push they
 * go by), nerve (how near the red line they ride). @param {() => number} gauss
 */
export function rival(S, gauss, o) {
  const A = { ...o, down: false, no: -1, at: 0, go: Math.max(0.115, o.react + gauss() * 0.014), until: 0 };
  return (R) => {
    const E = EVENTS[S.ev], M = S.marks[R.next];
    if (R.phase === 'set') { A.down = R.t >= A.go; return { down: A.down, push: 1 }; }
    if (R.phase === 'done') return { down: false };
    if (A.no !== R.next && M) { A.no = R.next; A.at = gauss() * A.off * (M.k === 'jump' ? 0.8 : M.k === 'rise' ? 1.3 : 1); }
    const due = M && (R.m - M.at) / Math.max(R.v, 4) >= A.at;
    let push = A.plan;
    if (E.long && S.way === 'tap') push = R.m < 45 ? 2 : R.m > 345 && R.tank > 0.1 ? 2 : R.m < 200 ? A.plan : 1;
    if (S.way === 'tap') { if (due && !A.down) { A.down = true; A.until = R.t + 0.07; } else if (R.t > A.until) A.down = false; return { down: A.down, push }; }
    // holding
    if (R.phase === 'drive' && !E.n) A.down = !due;
    else if (E.n) { if (due && M.k === 'jump') A.down = false; else if (!R.air && R.t > (R.landed ?? 0) + 0.04 + A.off * 0.6) A.down = true; }
    else {
      const top = E.long ? Math.min(R.line - A.nerve, R.m < 60 ? 0.85 : R.m > 330 ? 1 : 0.6 + A.plan * 0.06) : R.line - A.nerve;
      A.down = R.ten < top - (A.down ? 0 : 0.05);
    }
    if (M?.k === 'line' && (E.D - R.m) / R.v < 0.35) A.down = !due;
    return { down: A.down };
  };
}
/** @param {number} ev @param {Way} way @param {string} level */
export function setup(ev, way, level) {
  return { ev, way, level, marks: marksOf(ev, way), split: ev === 400 ? 100 : 10, tau: ev === 110 ? 1.05 : 1.28 };
}
/** a race run through with no one watching: the time @param {any} S @param {any} R @param {(R: any) => any} c */
export function runOut(S, R, c) {
  R.t = -0.01;
  for (let i = 0; i < 240 * 120 && R.time === null && !R.falseStart; i++) step(S, R, c(R));
  return R.time;
}
const kept = new Map();
/** the best speed (m/s) of one who runs T here, running it well: steady hands, no luck @param {any} S @param {number} T */
export function speedFor(S, T) {
  const key = `${S.ev}${S.way}${S.level}${T.toFixed(3)}`;
  if (kept.has(key)) return kept.get(key);
  let lo = 6, hi = 15;
  const L = LEVELS[S.level];
  for (let i = 0; i < 22; i++) {
    const vm = (lo + hi) / 2, seq = [0.7, -0.7]; let n = 0;
    const t = runOut(S, runner(S, { vm }), rival(S, () => seq[n++ & 1], { react: L.react, off: L.off, plan: 1, nerve: 0.07 }));
    if (t === null || t > T) lo = vm; else hi = vm;
  }
  kept.set(key, (lo + hi) / 2);
  return (lo + hi) / 2;
}
export { DT };
