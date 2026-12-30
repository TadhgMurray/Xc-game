// The replay on the results: the stretch of the race where the most places around you were settled for good, usually
// the last 200 m (js/ui/replay.js shows it).
//
// The Tape notes the last part of the race as it's run: each runner's place on the course four times a second, in
// arrays made ahead a piece at a time, so there's nothing for a frame to feel. It only reads the race. The Replay
// plays a stretch of it back through stand-ins: objects that look like the race and its runners to the drawing code,
// and leave the real ones as they finished.

import { clamp, ordinal } from '../util.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ i: number, F: import('../sim/types.js').Fall }} Down a fall, and whose */

/** how much of the race's end is kept (m), a stretch (m), and what is shown before it and after you finish (m, s) */
const KEEP = 2500, LEN = 200, LEAD = 25, AFTER = 2;
/** samples a second, and in a piece of the tape */
const HZ = 4, PIECE = 128;

/** Races it's offered on: not a relay or over barriers (their exchanges and jumps aren't on the tape).
 * @param {Race} race */
export const offersReplay = (race) => !race.relay && !race.steeple && !race.cuts;

/** A piece of the tape: PIECE samples of n runners. @param {number} n */
const piece = (n) => ({ s: new Float32Array(PIECE * n), l: new Int16Array(PIECE * n), e: new Uint8Array(PIECE * n), lean: new Uint8Array(PIECE * n), bonk: new Uint8Array(PIECE * n) });

export class Tape {
  /** @param {Race} race @param {(r: Runner) => boolean} mine whose race it is: the first of these home is the one followed */
  constructor(race, mine) {
    this.race = race;
    this.who = race.runners.filter(mine);
    if (!this.who.length) this.who = race.runners;
    this.from = race.D - Math.min(race.D / 2, KEEP);
    /** @type {Runner | null} the one followed, once home */ this.F = null;
    this.n = 0; this.next = 0; this.on = false; this.over = false;
    /** @type {number[]} */ this.t = [];
    /** @type {ReturnType<typeof piece>[]} */ this.p = [];
    /** @type {Down[]} */ this.falls = [];
    /** @type {(import('../sim/types.js').Fall | null)[]} */ this.down = race.runners.map(() => null);
    /** @type {{ t: number, st: any }[]} the weather, every so often */ this.wx = [];
  }
  /** After each step of the race. */
  note() {
    const { race } = this, t = race.t;
    if (this.over || (t < this.next && !race.done)) return;
    if (!this.on) {
      if (!this.who.some((r) => r.s > this.from)) { this.next = t + 1; return; }
      this.on = true;
    }
    this.next = t + 1 / HZ;
    this.F ??= this.home();
    this.sample();
    if (race.done || (this.F && t > (this.F.time ?? 0) + AFTER + 1)) this.over = true;
  }
  /** the first of them home, by the clock @returns {Runner | null} */
  home() {
    /** @type {Runner | null} */ let F = null;
    for (const r of this.who) if (r.done && r.time != null && (!F || r.time < (F.time ?? 0))) F = r;
    return F;
  }
  sample() {
    const { race, n } = this, R = race.runners, N = R.length, at = n % PIECE;
    if (!at) this.p.push(piece(N));
    const P = this.p[this.p.length - 1];
    for (let i = 0, k = at * N; i < N; i++, k++) {
      const r = R[i];
      P.s[k] = r.s; P.l[k] = r.l * 100; P.e[k] = Math.min(255, (r.vEq / r.ph.cs) * 100); P.lean[k] = r.lean * 200; P.bonk[k] = r.bonk ? 1 : 0;
      if (r.fall !== this.down[i]) { this.down[i] = r.fall ?? null; if (r.fall) this.falls.push({ i, F: r.fall }); }
    }
    if (race.weather && (!this.wx.length || race.t - this.wx[this.wx.length - 1].t > 15)) {
      const st = race.weather.state(); this.wx.push({ t: race.t, st: { ...st, wind: { ...st.wind } } });
    }
    this.t.push(race.t); this.n++;
  }
  /** the race run on to the end of the tape with nobody watching (the results asked for early) @param {number} dt */
  runOn(dt) { for (let i = 0; i < 40000 && !this.over && !this.race.done; i++) { this.race.step(dt); this.note(); } }
  /** how far runner i had gone at sample k @param {number} i @param {number} k */
  sAt(i, k) { return this.p[Math.floor(k / PIECE)].s[(k % PIECE) * this.down.length + i]; }
}

/**
 * Where each place between you and another runner was settled for good: how far you'd gone, and whether you came out
 * ahead. (Only those settled on the tape.) @param {Tape} T @returns {{ s: number, up: boolean }[]}
 */
export function settled(T) {
  const { race, F } = T, R = race.runners;
  if (F?.time == null) return [];
  const f = R.indexOf(F), out = [];
  let end = T.n - 1;
  while (end > 0 && T.t[end] >= F.time) end--;
  for (let i = 0; i < R.length; i++) {
    if (i === f) continue;
    const up = (R[i].time ?? Infinity) > F.time;
    let k = end;
    while (k >= 0 && (T.sAt(f, k) > T.sAt(i, k)) === up) k--;
    if (k >= 0) out.push({ s: T.sAt(f, k), up });
  }
  return out;
}

/**
 * The stretch to show. The last 200 m unless another had clearly more settled in it.
 * @param {Tape} T @returns {{ from: number, to: number, won: number, lost: number, last: boolean } | null}
 */
export function decided(T) {
  if (T.F?.time == null || T.n < HZ * 4) return null;
  const D = T.race.D, P = settled(T), end = D - LEN;
  const inIt = (/** @type {number} */ a) => P.filter((p) => p.s >= a && p.s < a + LEN);
  let from = end, best = inIt(end).length * 1.5 + 3;
  for (const p of P) {
    const a = Math.min(p.s, end), n = inIt(a).length;
    if (n > best) { best = n; from = a; }
  }
  const got = inIt(from), won = got.filter((p) => p.up).length;
  return { from, to: from + LEN, won, lost: got.length - won, last: from === end };
}
/** @type {WeakMap<Tape, ReturnType<typeof decided>>} */
const found = new WeakMap();
/** decided, looked for once: of a race that's over @param {Tape} T */
export function decidedOnce(T) {
  if (!found.has(T)) found.set(T, decided(T));
  return found.get(T) ?? null;
}
/** What happened there, in a line. @param {Tape} T @param {NonNullable<ReturnType<typeof decided>>} W */
export function decidedText(T, W) {
  const F = /** @type {Runner} */ (T.F), n = (/** @type {number} */ k) => `${k} place${k === 1 ? '' : 's'}`;
  const where = W.last ? 'in the last 200 m' : `with ${Math.max(200, Math.round((T.race.D - W.from) / 100) * 100)} m to go`;
  if (W.won && W.lost) return `${n(W.won)} won and ${W.lost} lost for good ${where}.`;
  if (W.won || W.lost) return `${n(W.won || W.lost)} ${W.won ? 'won' : 'lost'} for good ${where}.`;
  return `The last 200 m, to ${ordinal(F.place)}.`;
}

/** The same as the results say it, of whoever it is about. @param {Tape} T @param {NonNullable<ReturnType<typeof decided>>} W @param {string} who You, or their name */
export function decidedLine(T, W, who) {
  const F = /** @type {Runner} */ (T.F), n = (/** @type {number} */ k) => `${k} place${k === 1 ? '' : 's'}`;
  const where = W.last ? 'in the last 200 m' : `with ${Math.max(200, Math.round((T.race.D - W.from) / 100) * 100)} m to go`;
  if (W.won && W.lost) return `${who} gained ${n(W.won)} and lost ${W.lost} ${where}.`;
  if (W.won || W.lost) return `${who} ${W.won ? 'gained' : 'lost'} ${n(W.won || W.lost)} ${where}.`;
  return `${who} held ${ordinal(F.place)} over the last 200 m.`;
}

/** A stretch played back: race is what the scene is given, and to(t) moves everyone in it. */
export class Replay {
  /** @param {Tape} T @param {{ from: number, to: number, last: boolean }} W */
  constructor(T, W) {
    this.T = T;
    const { race, F, t } = T, f = race.runners.indexOf(/** @type {Runner} */ (F)), end = t[T.n - 1];
    const when = (/** @type {number} */ s) => { let k = 0; while (k < T.n - 1 && T.sAt(f, k) < s) k++; return t[k]; };
    this.t0 = when(W.from - LEAD); this.t1 = Math.min(end, W.last ? (F?.time ?? 0) + AFTER : when(W.to));
    /** the race with its own clock, order, runners and weather over it; the rest is the race's */
    const own = { t: this.t0, runners: race.runners.map((r) => this.standIn(r)), order: /** @type {any[]} */ ([]), done: false,
      weather: race.weather ? { fc: race.weather.fc, events: race.weather.events, state: () => this.sky } : race.weather }; // (the day's sky is painted from the first two)
    own.order = [...own.runners];
    /** @type {Race} */ this.race = Object.create(race, Object.getOwnPropertyDescriptors(own));
    /** @type {Runner} */ this.F = this.race.runners[f];
    this.k = 0; this.sky = T.wx[0]?.st;
    // the chest crosses the line at the very time the clock gave, whatever fell between two samples
    this.fix = new Float32Array(race.runners.length);
    race.runners.forEach((r, i) => {
      const at = this.crossed(r);
      if (at <= t[0] || at >= end) return;
      this.to(at); const q = this.race.runners[i];
      this.fix[i] = race.D - (q.s + q.lean);
    });
    this.to(this.t0);
  }
  /** @param {Runner} r @returns {Runner} */
  standIn(r) {
    return Object.create(r, Object.getOwnPropertyDescriptors({ s: 0, l: 0, vl: undefined, v: 0, vEq: 0, lean: 0, bonk: false, done: false, fall: null, curPlace: 0,
      phase: r.phase, dep: undefined, _sx: null, _sy: null, _stT: undefined }));
  }
  /** when their chest was at the line (a mile's clock runs a third of a meter on) @param {Runner} r */
  crossed(r) { return r.time == null ? Infinity : r.time - this.T.race.extraD / Math.max(1, r.ph.cs); }
  /** Everyone where they were at race time t. @param {number} t */
  to(t) {
    const { T, race } = this, N = race.runners.length;
    race.t = t = clamp(t, T.t[0], T.t[T.n - 1]);
    let k = T.t[this.k] <= t ? this.k : 0;
    while (k < T.n - 2 && T.t[k + 1] <= t) k++;
    this.k = k;
    const h = T.t[k + 1] - T.t[k], u = (t - T.t[k]) / h;
    const A = T.p[Math.floor(k / PIECE)], B = T.p[Math.floor((k + 1) / PIECE)], a = (k % PIECE) * N, b = ((k + 1) % PIECE) * N;
    for (let i = 0; i < N; i++) this.put(i, { k, h, u, A, B, a: a + i, b: b + i });
    this.places();
    for (const w of T.wx) if (w.t <= t) this.sky = w.st;
    for (const { i, F } of T.falls) if (t >= F.t0 && t < F.t0 + F.dur) race.runners[i].fall = F;
    return race;
  }
  /** one runner, u of the way between two samples @param {number} i
   * @param {{ k: number, h: number, u: number, A: ReturnType<typeof piece>, B: ReturnType<typeof piece>, a: number, b: number }} o */
  put(i, { k, h, u, A, B, a, b }) {
    const { T, race } = this, q = race.runners[i], s0 = A.s[a], s1 = B.s[b], at = this.crossed(q);
    // a smooth curve through the samples, its slope at each their speed there; never back
    const v = (s1 - s0) / h, m0 = Math.min(3 * v, k ? (s1 - T.sAt(i, k - 1)) / (T.t[k + 1] - T.t[k - 1]) : v);
    const m1 = Math.min(3 * v, k + 2 < T.n ? (T.sAt(i, k + 2) - s0) / (T.t[k + 2] - T.t[k]) : v), u2 = u * u, u3 = u2 * u;
    const near = Math.max(0, 1 - Math.abs(race.t - at) / 0.5);
    q.s = s0 * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + s1 * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2) + (this.fix ? this.fix[i] * near : 0);
    q.v = v; q.l = (A.l[a] + (B.l[b] - A.l[a]) * u) / 100;
    q.vEq = ((A.e[a] + (B.e[b] - A.e[a]) * u) / 100) * q.ph.cs; q.lean = (A.lean[a] + (B.lean[b] - A.lean[a]) * u) / 200;
    q.bonk = !!A.bonk[a]; q.done = race.t >= at; q.fall = null;
  }
  /** the order as it was: those home by their place, the rest by how far they'd gone */
  places() {
    const O = this.race.order;
    for (let i = 1; i < O.length; i++) {
      const x = O[i]; let j = i - 1;
      while (j >= 0 && after(O[j], x)) { O[j + 1] = O[j]; j--; }
      O[j + 1] = x;
    }
    for (let i = 0; i < O.length; i++) O[i].curPlace = i + 1;
  }
}
/** whether a is behind b @param {Runner} a @param {Runner} b */
const after = (a, b) => { if (a.done !== b.done) return b.done; return a.done ? a.place > b.place : a.s < b.s; };
