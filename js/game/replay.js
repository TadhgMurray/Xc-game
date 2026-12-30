// The replays on the results: the whole race, and the stretch of it where the most places around you were settled for
// good, usually the last 200 m (js/ui/replay.js shows them).
//
// The Tape notes the race as it's run: each runner's place on the course four times a second (twice in the long middle
// of a cross country race), in arrays made ahead a piece at a time, so there's nothing for a frame to feel. It only
// reads the race. The Replay plays it back through stand-ins: objects that look like the race and its runners to the
// drawing code, and leave the real ones as they finished.

import { clamp, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { figuresOf } from '../sim/relay.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {{ i: number, F: import('../sim/types.js').Fall }} Down a fall, and whose */

/** how much of the race's end is noted closely and looked through for the stretch (m), a stretch (m), and what is shown before it and after you finish (m, s) */
const KEEP = 2500, LEN = 200, LEAD = 25, AFTER = 2;
/** samples a second, in the middle of a cross country race, how long its start is noted closely (s), and samples in a piece of the tape */
const HZ = 4, SLOW = 2, START = 45, PIECE = 128;

/** A relay's: whose leg it is with each team and whether they have the baton, then who waits in the zone (or has set off) and who eases off after it.
 * @param {number} n */
const legPiece = (n) => ({ k: new Uint8Array(PIECE * n), on: new Uint8Array(PIECE * n * 2), s: new Float32Array(PIECE * n * 2), v: new Float32Array(PIECE * n * 2), l: new Int16Array(PIECE * n * 2) });
/** A piece of the tape: PIECE samples of n runners. @param {number} n @param {boolean} relay */
const piece = (n, relay) => ({ legs: relay ? legPiece(n) : null, nj: new Uint8Array(PIECE * n), s: new Float32Array(PIECE * n), l: new Int16Array(PIECE * n), e: new Uint8Array(PIECE * n), lean: new Uint8Array(PIECE * n), bonk: new Uint8Array(PIECE * n) });

export class Tape {
  /** @param {Race} race @param {(r: Runner) => boolean} mine whose race it is: the first of these home is the one followed */
  constructor(race, mine) {
    this.race = race;
    this.who = race.runners.filter(mine);
    if (!this.who.length) this.who = race.runners;
    this.from = race.D - Math.min(race.D / 2, KEEP);
    /** @type {Runner | null} the one followed, once home */ this.F = null;
    this.n = 0; this.next = 0; this.over = false;
    /** near the end: noted closely */ this.on = !!race.course.track;
    /** the runners in each team's legs, and its baton @type {{ ath: Runner['ath'], ph: Runner['ph'] }[][] | null} */
    this.legs = race.relay ? race.runners.map((r) => (r.relay?.legs ?? []).map((/** @type {any} */ l) => ({ ath: l.ath, ph: l.ph }))) : null;
    this.baton = race.runners.map((r) => r.baton);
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
    this.on ||= this.who.some((r) => r.s > this.from);
    this.next = t + 1 / (this.on || t < START ? HZ : SLOW);
    this.F ??= this.home();
    this.sample();
    if (race.done) this.over = true;
  }
  /** the first of them home, by the clock @returns {Runner | null} */
  home() {
    /** @type {Runner | null} */ let F = null;
    for (const r of this.who) if (r.done && r.time != null && (!F || r.time < (F.time ?? 0))) F = r;
    return F;
  }
  sample() {
    const { race, n } = this, R = race.runners, N = R.length, at = n % PIECE;
    if (!at) this.p.push(piece(N, !!this.legs));
    const P = this.p[this.p.length - 1];
    for (let i = 0, k = at * N; i < N; i++, k++) {
      const r = R[i];
      P.s[k] = r.s; P.l[k] = r.l * 100; P.e[k] = Math.min(255, (r.vEq / r.ph.cs) * 100); P.lean[k] = r.lean * 200; P.bonk[k] = r.bonk ? 1 : 0; P.nj[k] = r.nj ?? 0;
      if (r.fall !== this.down[i]) { this.down[i] = r.fall ?? null; if (r.fall) this.falls.push({ i, F: r.fall }); }
    }
    if (P.legs) this.exchanges(P.legs, at * N);
    if (race.weather && (!this.wx.length || race.t - this.wx[this.wx.length - 1].t > 15)) {
      const st = race.weather.state(); this.wx.push({ t: race.t, st: { ...st, wind: { ...st.wind } } });
    }
    this.t.push(race.t); this.n++;
  }
  /** a relay's zones @param {ReturnType<typeof legPiece>} L @param {number} at */
  exchanges(L, at) {
    const R = this.race.runners;
    for (let i = 0; i < R.length; i++) L.k[at + i] = (R[i].relay?.k ?? 0) * 2 + (R[i].baton ? 1 : 0);
    for (const f of figuresOf(this.race)) {
      const j = (at + f.idx) * 2 + (f.state === 'spent' ? 1 : 0);
      L.on[j] = 1; L.s[j] = f.s; L.v[j] = f.v; L.l[j] = f.l * 100;
    }
  }
  /** the race run on to the end of the tape with nobody watching (the results asked for early) @param {number} dt */
  runOn(dt) { for (let i = 0; i < 40000 && !this.over && !this.race.done; i++) { this.race.step(dt); this.note(); } }
  /** how far runner i had gone at sample k @param {number} i @param {number} k */
  sAt(i, k) { return this.p[Math.floor(k / PIECE)].s[(k % PIECE) * this.down.length + i]; }
}

/**
 * Where each place between you and another runner was settled for good: how far you'd gone, and whether you came out
 * ahead. (Only those settled in the last KEEP meters.) @param {Tape} T @returns {{ s: number, up: boolean }[]}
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
    if (k >= 0 && !(T.sAt(f, k) < T.from)) out.push({ s: T.sAt(f, k), up });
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
/** What happened there, in a line: of you, or of whoever it is by name. @param {Tape} T @param {NonNullable<ReturnType<typeof decided>>} W */
export function decidedText(T, W) {
  const F = /** @type {Runner} */ (T.F), n = (/** @type {number} */ k) => `${k} place${k === 1 ? '' : 's'}`;
  const who = T.legs ? (F.isPlayer ? 'Your team' : F.team?.name ?? shortName(F.ath)) : F.isPlayer && (T.race.online || !(T.race.humans?.length > 1)) ? 'You' : shortName(F.ath);
  const where = W.last ? 'in the last 200 m' : `with ${Math.max(200, Math.round((T.race.D - W.from) / 100) * 100)} m to go`;
  if (W.won && W.lost) return `${who} gained ${n(W.won)} and lost ${W.lost} ${where}.`;
  if (W.won || W.lost) return `${who} ${W.won ? 'gained' : 'lost'} ${n(W.won || W.lost)} ${where}.`;
  return `${who} held ${ordinal(F.place)} over the last 200 m.`;
}

/** A stretch played back: race is what the scene is given, and to(t) moves everyone in it. */
export class Replay {
  /** @param {Tape} T @param {{ from: number, to: number, last: boolean } | null} W null: the whole race */
  constructor(T, W) {
    this.T = T;
    const { race, t } = T, F = T.F ?? T.who[0], f = race.runners.indexOf(F), end = t[T.n - 1];
    const when = (/** @type {number} */ s) => { let k = 0; while (k < T.n - 1 && T.sAt(f, k) < s) k++; return t[k]; };
    this.t0 = W ? when(W.from - LEAD) : t[0]; this.t1 = !W ? end : Math.min(end, W.last ? (F.time ?? 0) + AFTER : when(W.to));
    /** the race with its own clock, order, runners and weather over it; the rest is the race's */
    const own = { t: this.t0, runners: race.runners.map((r) => this.standIn(r)), order: /** @type {any[]} */ ([]), done: false, figs: /** @type {any[]} */ ([]),
      weather: race.weather ? { fc: race.weather.fc, events: race.weather.events, state: () => this.sky } : race.weather }; // (the day's sky is painted from the first two)
    own.order = [...own.runners];
    /** @type {Race} */ this.race = Object.create(race, Object.getOwnPropertyDescriptors(own));
    /** @type {Runner} */ this.F = this.race.runners[f];
    this.k = 0; this.sky = T.wx[0]?.st;
    // the chest crosses the line at the very time the clock gave, whatever fell between two samples
    this.fix = new Float32Array(race.runners.length);
    race.runners.forEach((r, i) => {
      const at = this.crossed(r);
      if (r.time == null || at <= t[0] || at >= end) return;
      this.to(at); const q = this.race.runners[i];
      this.fix[i] = race.D - (q.s + q.lean);
    });
    this.to(this.t0);
  }
  /** @param {Runner} r @returns {Runner} */
  standIn(r) {
    return Object.create(r, Object.getOwnPropertyDescriptors({ s: 0, l: 0, vl: undefined, v: 0, vEq: 0, lean: 0, bonk: false, done: false, fall: null, curPlace: 0,
      phase: r.phase, out: undefined, stopT: undefined, nj: 0, baton: r.baton, ath: r.ath, ph: r.ph, dep: undefined, _sx: null, _sy: null, _stT: undefined }));
  }
  /** when their chest was at the line (a mile's clock runs a third of a meter on) @param {Runner} r */
  crossed(r) { const x = this.T.race.runners[r.idx]; return x.time == null ? x.out?.t ?? Infinity : x.time - this.T.race.extraD / Math.max(1, x.ph.cs); }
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
    if (T.legs && A.legs && B.legs) this.zones(A.legs, B.legs, [a, b], u, h);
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
    if (T.legs && A.legs && B.legs) {
      // (the baton changes hands half way between the two samples it does it between)
      const L = u < 0.5 ? A.legs : B.legs, c = L.k[u < 0.5 ? a : b], on = T.legs[i].at(c >> 1);
      q.baton = c & 1 ? T.baton[i] : null;
      if (on && on.ath !== q.ath) { q.ath = on.ath; q.ph = on.ph; }
    }
    q.nj = A.nj[a];
    q.vEq = ((A.e[a] + (B.e[b] - A.e[a]) * u) / 100) * q.ph.cs; q.lean = (A.lean[a] + (B.lean[b] - A.lean[a]) * u) / 200;
    q.bonk = !!A.bonk[a]; q.done = race.t >= at; q.fall = null;
    const x = T.race.runners[i];
    q.out = x.out && q.done ? x.out : undefined; q.stopT = x.stopT != null && race.t >= x.stopT ? x.stopT : undefined;
  }
  /** those waiting in a relay's zones, and those easing off @param {ReturnType<typeof legPiece>} A @param {ReturnType<typeof legPiece>} B
   * @param {[number, number]} at @param {number} u @param {number} h */
  zones(A, B, [a, b], u, h) {
    const { T, race } = this, was = /** @type {any} */ (race).figs, N = race.runners.length, now = [];
    for (let i = 0; i < N; i++) for (const spent of [0, 1]) {
      const P = u < 0.5 ? A : B, i0 = (a + i) * 2 + spent, i1 = (b + i) * 2 + spent, j = u < 0.5 ? i0 : i1;
      if (!P.on[j]) continue;
      const k = P.k[u < 0.5 ? a + i : b + i] >> 1, by = T.legs?.[i].at(spent ? k - 1 : k + 1), r = race.runners[i];
      if (!by) continue;
      const both = A.on[i0] && B.on[i1] && A.k[a + i] >> 1 === B.k[b + i] >> 1, state = spent ? 'spent' : 'wait';
      const f = was.find((/** @type {any} */ x) => x.idx === i && x.state === state && x.ath === by.ath) ?? { fig: true, state, ath: by.ath, ph: by.ph, team: r.team, teamId: r.teamId, idx: i, phase: i * 1.7, isPlayer: false, bonk: false };
      f.s = both ? A.s[i0] + (B.s[i1] - A.s[i0]) * u : P.s[j] + P.v[j] * h * (u < 0.5 ? u : u - 1);
      f.l = f.vl = P.l[j] / 100; f.v = f.vEq = P.v[j]; f.done = f.v < 0.1;
      now.push(f);
    }
    was.splice(0, was.length, ...now);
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
const after = (a, b) => { if (!a.out !== !b.out) return !!a.out; if (a.done !== b.done) return b.done; return a.done ? a.place > b.place : a.s < b.s; };
