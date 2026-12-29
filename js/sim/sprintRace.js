// One sprint, hurdles race or 4x100 in lanes, as a race the pictures know (race.js Race): the running is sprint.js's, each runner's own meters
// put on the track by lane, and with them what each is doing just then (`tp`, render/sprintPoses.js). Nothing of Race's own step is run.

import { Race } from './race.js';
import { DT, OFF, ON, setup, speedFor, sprinter, step, rival, tiedUp, halfOf, zoneOf } from './sprint.js';
import { specOf } from './sprintSpec.js';
import { ovalOf, ovalSections } from '../data/oval.js';
import { clamp, RNG } from '../util.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {import('./sprint.js').Sprinter} Sprinter */
/** @typedef {import('./sprint.js').Way} Way */
/** @typedef {import('./sprintSpec.js').SprintEvent} SprintEvent */
/** what someone is doing, for the picture: low 1 bent forward to 0 upright; tied 0 to 1; u 0 to 1 over a hurdle H high; up 0 to 1 from on your marks to set
 * @typedef {{ k: 'marks' | 'run' | 'hurdle' | 'wait', up?: number, low?: number, tied?: number, out?: number, lean?: number, walk?: number, u?: number, H?: number }} Doing */
/** worth: the time they are good for on a usual day, s; legs: a relay's four @typedef {{ ath: Athlete, teamId: string, lane: number, worth: number, legs?: { ath: Athlete, worth: number }[] }} SprintEntrant */
/** @typedef {{ i: number, a: number, b: number, k: import('./sprint.js').MarkKind, lane: number, hit: number | undefined }} Patch */
/** someone on the track not running for a place now: the next leg's, waiting, or the last one's, easing off
 * @typedef {{ fig: true, ath: Athlete, ph: Runner['ph'], team: Runner['team'], teamId: string, idx: number, s: number, l: number, vl: number, v: number, vEq: number, phase: number,
 *   done: boolean, isPlayer: false, bonk: false, state: 'wait' | 'spent', baton?: null, tp: Doing, lane: number, m: number, k: number, ttl: number }} Other */

/** the hips behind the line, in the blocks, m */
const BACK = 0.62;
/** @param {number} ev meters @param {boolean} indoor */
const straightOn = (ev, indoor) => ev <= 110 && !(indoor && ev > 60);

/** @type {Map<string, Course>} */ const tracks = new Map();
/**
 * The track a race is run on: the course's own, but for a race on the straight, which runs on past the bend as a real one does. (The straights are
 * made longer for it, and what stands about them goes with it.) @param {Course} base @param {SprintEvent} ev @returns {Course}
 */
export function sprintTrack(base, ev) {
  const D = ev === '4x100' ? 400 : Number(ev) - (Number(ev) % 5 === 1 ? 1 : 0), straight = ev !== '4x100' && straightOn(D, !!base.indoor), run = D > 60 ? 's' : 's60', key = `${base.id}|${straight ? run : ev}|${ovalOf(base).lanes}`, had = tracks.get(key);
  if (had) return had;
  const g = ovalOf(base), c = /** @type {Course} */ ({ ...base });
  if (straight) {
    const more = base.indoor ? 42 : 45, str = g.str + more, lap = g.lap + 2 * more, lanes = Math.max(8, g.lanes);
    c.oval = { ...(base.oval ?? {}), str, lanes, laneW: base.indoor ? g.laneW : 1.22, bank: 0, ...(base.indoor ? {} : { outdoor: true }) }; c.lap = lap;
    c.elev = [[0, base.elev[0][1]], [lap, base.elev[0][1]]]; c.s = ovalSections(ovalOf(c));
    const b = g.bend, h = b + g.str, on = str / g.str;
    /** @param {number} p @param {boolean} [end] */
    const at = (p, end) => {
      if (p < b || (p === b && end)) return p;
      if (p < h || (p === h && end)) return b + (p - b) * on;
      return p < h + b || (p === h + b && end) ? p + more : h + b + more + (p - h - b) * on;
    };
    if (base.stands) c.stands = base.stands.map(([a, z, ...x]) => [at(a), at(z, true), ...x]);
    c.painted = (base.indoor ? [60, 55] : [100, 110]).map((m) => [lap - m, 0, '#ffffff', 'line']);
  }
  tracks.set(key, c);
  return c;
}
/** where the bends are along a race, by its own meters @param {import('../data/oval.js').Oval} g @param {number} D @returns {[number, number][]} */
function bendsOf(g, D) {
  /** @type {[number, number][]} */ const L = [];
  for (let p = 0; p < D; p += g.lap / 2) { const b = D - p - g.str, a = b - g.bend; if (b > 0) L.push([Math.max(0, a), b]); }
  return L.reverse();
}

/** T: about what the field runs, s (none: what a good one of the level does)
 * @typedef {{ course: Course, ev: SprintEvent, divKey: DivKey, way: Way, entrants: SprintEntrant[], teams: Record<string, import('./types.js').Team>, playerIds?: string[],
 *   seed: number, hour?: string, meetName?: string, round?: string, wind?: number, T?: number }} SprintConfig */
export class SprintRace extends Race {
  /** @param {SprintConfig} o */
  constructor(o) {
    const spec = specOf(o.ev, o.divKey, !!o.course.indoor, o.T), course = sprintTrack(o.course, o.ev);
    super({ course, divKey: o.divKey, distance: spec.D, entrants: o.entrants.map(({ ath, teamId }) => ({ ath, teamId })), teams: o.teams, playerIds: o.playerIds ?? [], seed: o.seed, meetName: o.meetName ?? '',
      hour: /** @type {any} */ (o.hour ?? 'day'), weather: false, relay: undefined });
    /** @type {any} (what the pictures ask for) */ this.sprint = this;
    this.spec = spec; this.evc = o.ev; this.round = o.round ?? ''; this.inLanes = true;
    const g = ovalOf(course), bend = !straightOn(spec.D, spec.indoor);
    this.laneW = g.laneW; this.widthM = g.lanes * g.laneW;
    /** the wind's reading, m/s from behind (outdoors, to 200 m) @type {number | null} */
    this.windRead = !spec.indoor && spec.D <= 200 ? o.wind ?? 0 : null;
    this.S = setup({ ...spec, wind: this.windRead ?? 0, bends: bend ? bendsOf(g, spec.D) : [] }, o.way);
    /** in from the lanes there: after two bends (indoors, a 300 or a 400) */ this.cutAt = spec.indoor && spec.D > 200 && bend ? 2 * g.bend + g.str : Infinity;
    this.place = this.placing(bend);
    if (bend) { // (the lines the lanes start on, and a relay's zones)
      const line = (/** @type {number} */ m, /** @type {string} */ col, /** @type {string} */ kind) => { const a = this.place(0)(m), p = (((a - spec.D) % g.lap) + g.lap) % g.lap; return /** @type {[number, number, string, string]} */ ([p, (this.place(5)(m) - a) / 5, col, kind]); };
      course.painted ??= [line(0, '#ffffff', 'line'), ...(spec.relay ? [1, 2, 3].flatMap((k) => zoneOf(this.S, k - 1).map((m) => line(m, '#f2c230', 'bar'))) : [])];
    }
    const { hurdles } = spec, luck = new RNG((o.seed ^ 0x51f15e) >>> 0), gauss = () => luck.normal(0, 1);
    this.hurdlesAt = hurdles ? Array.from({ length: hurdles.n }, (_, i) => hurdles.first + i * hurdles.space) : null;
    this.H = hurdles?.H ?? 0;
    /** when each runner knocked each hurdle down @type {(number | undefined)[][]} */ this.knocks = this.runners.map(() => []);
    /** @type {Sprinter[]} by runner */ this.R = this.runners.map((r, i) => {
      const e = o.entrants[i];
      r.lane = e.lane; r.l = r.lt = r.vl = this.laneW * (e.lane + 0.5); r.phase = 0.5 * Math.PI; r.accK = 1;
      if (!spec.relay) return sprinter(this.S, { vm: speedFor(this.S, e.worth), lane: e.lane });
      const flat = setup({ ...spec, relay: false, D: 100, T: spec.T / 4 + 0.5, bends: [], wind: 0 }, o.way);
      return sprinter(this.S, { vm: 0, lane: e.lane, legs: (e.legs ?? []).map((l) => speedFor(flat, l.worth)) });
    });
    this.legs = spec.relay ? o.entrants.map((e) => (e.legs ?? []).map((l) => l.ath)) : null;
    /** @type {(((R: Sprinter) => import('./sprint.js').Press) | null)[]} the rivals' thumbs */ this.minds = this.runners.map((r, i) => {
      const first = spec.relay ? this.legs?.[i].some((a) => this.playerIds.has(a.id)) : r.isPlayer; r.isPlayer = !!first;
      const brave = luck.next() < 0.45, nerve = 0.03 + luck.next() * 0.09; // (drawn for you too: your rivals are the same whoever you are)
      return first ? null : rival(this.S, gauss, { react: this.S.react ?? 0.165, off: this.S.off ?? 0.04, plan: !this.S.long && !hurdles && brave ? 2 : 1, nerve });
    });
    /** who each is, to the meet it is part of (game/sprintMeet.js) @type {number[]} */ this.ids = this.runners.map((_, i) => i);
    this.meIdx = this.runners.findIndex((r) => r.isPlayer);
    /** what you press: which buttons are down (sprintMash.js; any, where there is one), at which race time @type {{ keys: number, at: number }[]} */ this.presses = [];
    this.keys = 0; this.push = 1; this.left = 0;
    /** before the gun: on your marks (0) to set (1) */ this.up = 0;
    /** what the drawing keeps by runner: meters drawn last, when they rose @type {{ m: number, rose: number, from: number }[]} */ this.seen = this.R.map(() => ({ m: 0, rose: -1, from: 0 }));
    /** @type {Other[] | undefined} */ this.figures = undefined;
    if (spec.relay) { this.figures = []; this.runners.forEach((r) => { r.baton = BATONS[(r.lane ?? 0) % BATONS.length]; for (const k of [1, 2, 3]) this.waiting(r, k); }); }
    this.dress(0);
  }
  /** your runner's own @returns {Sprinter | null} */
  get me() { return this.R[this.meIdx] ?? null; }
  /** where a runner's own meters are along the race, by lane: straight on, or around the bends from a staggered start
   * @param {boolean} bend @returns {(lane: number) => (m: number) => number} */
  placing(bend) {
    if (!bend) return () => (m) => m;
    const { D } = this, tr = this.track, N = D * 4, w = this.widthM, cut = this.cutAt;
    const run = (/** @type {number} */ j) => {
      const G = new Float64Array(N + 1), l = this.laneW * (j + 0.5) - w / 2, in1 = this.laneW * 0.5 - w / 2;
      for (let i = 0; i < N; i++) G[i + 1] = G[i] + 0.25 * tr.lineFactor(i * 0.25, i * 0.25 < cut ? l : in1);
      return G;
    };
    const n = Math.round(w / this.laneW), L = Array.from({ length: n }, (_, j) => run(j)), A = L[0][N];
    return (j) => (m) => {
      const G = L[j], want = G[N] - A + (m * A) / D;
      if (want <= 0) return want; if (m >= D) return m;
      let lo = 0, hi = N; while (hi - lo > 1) { const c = (lo + hi) >> 1; if (G[c] <= want) lo = c; else hi = c; }
      return (lo + (want - G[lo]) / (G[hi] - G[lo])) * 0.25;
    };
  }

  // --- the running ------------------------------------------------------------------------
  /** the button down or up, at a race time (as it is pressed: before the gun it is below 0) @param {boolean | number} down the buttons, or whether the one is down @param {number} [at] */
  press(down, at = this.t) { this.presses.push({ keys: typeof down === 'number' ? down : Number(down) * 4, at }); }
  /** the race on by dt @param {number} dt */
  step(dt) {
    if (this.done) return;
    this.left += dt;
    while (this.left >= DT && !this.done) { this.left -= DT; this.tick(); }
    this.dress(dt);
  }
  tick() {
    this.t += DT;
    const q = this.presses;
    if (q.length && q[0].at <= this.t) this.keys = /** @type {{ keys: number }} */ (q.shift()).keys; // (one a step: a quick tap is never lost)
    for (let i = 0; i < this.R.length; i++) {
      const R = this.R[i], mind = this.minds[i], hits = R.hits.length, was = R.leg;
      if (R.out && R.out !== 'dq') continue;
      R.t = this.t - DT;
      step(this.S, R, mind ? mind(R) : { down: this.keys > 0, keys: this.keys, push: this.push });
      if (R.hits.length > hits) this.knocks[i][R.hits[hits]] = this.t;
      if (R.leg !== was) this.handed(this.runners[i], R);
      const r = this.runners[i];
      if (R.time !== null && !r.done) this.home(r, R);
    }
    if (this.R.every((R) => R.time !== null || (R.out && R.out !== 'dq')) || this.t > this.spec.T * 1.8 + 6) this.finish();
  }
  /** @param {Runner} r @param {Sprinter} R */
  home(r, R) { r.done = true; r.time = R.time; r.splits = R.splits; if (!R.out) { this.finishers.push(r); this.finishers.sort((a, b) => (a.time ?? 0) - (b.time ?? 0)); } this.sortOrder(); }
  finish() {
    this.done = true;
    for (let i = 0; i < this.R.length; i++) if (this.R[i].time === null) this.R[i].out ??= 'dnf';
    this.sortOrder();
    this.rows().forEach((w) => { if (w.place) this.runners[w.i].place = w.place; });
  }
  sortOrder() {
    const { R } = this, at = (/** @type {Runner} */ r) => { const q = R[r.idx]; if (q.out) return 1e6; return q.time ?? 1e3 - q.m; };
    this.order.sort((a, b) => at(a) - at(b) || (a.lane ?? 0) - (b.lane ?? 0));
    this.order.forEach((r, i) => { r.curPlace = i + 1; if (r.done) r.place = i + 1; });
  }
  /** Everyone as they came in: the same hundredth and their thousandths told apart; those put out last. The times are rounded up, as they are read off a finish picture.
   * @returns {{ i: number, place: number | null, time: number | null, lane: number, react: number | null, out?: string, exact?: number }[]} */
  rows() {
    const L = this.R.map((q, i) => ({ i, lane: (this.runners[i].lane ?? 0) + 1, react: q.phase === 'set' && !q.falseStart ? null : Math.round(q.react * 1000) / 1000, q }));
    const inn = L.filter((x) => x.q.time !== null && !x.q.out).sort((a, b) => /** @type {number} */ (a.q.time) - /** @type {number} */ (b.q.time)), rest = L.filter((x) => !inn.includes(x));
    const mil = (/** @type {number | null} */ t) => Math.ceil((t ?? 0) * 1000 - 1e-6);
    let place = 0;
    return [...inn.map((x, n) => { if (!n || mil(x.q.time) !== mil(inn[n - 1].q.time)) place = n + 1; return { i: x.i, place, time: Math.ceil(mil(x.q.time) / 10 - 1e-6) / 100, lane: x.lane, react: x.react, exact: x.q.time ?? 0 }; }),
      ...rest.map((x) => ({ i: x.i, place: null, time: null, lane: x.lane, react: x.react, out: x.q.out ?? 'dnf' }))];
  }

  /** gone before the gun: out, and the others run without you */
  outAtGun() { const { me } = this; if (me) { me.falseStart = true; me.out = 'fs'; } }
  /** the rest of your race run as a rival would */
  auto() { if (this.meIdx >= 0) this.minds[this.meIdx] = rival(this.S, () => 0.3, { react: this.S.react ?? 0.165, off: this.S.off ?? 0.04 }); }

  // --- a relay's others ---------------------------------------------------------------------
  /** the next leg's, at the back of the zone @param {Runner} r @param {number} k */
  waiting(r, k) {
    const ath = this.legs?.[r.idx][k], m = zoneOf(this.S, k - 1)[0], lane = r.lane ?? 0;
    if (!ath || !this.figures) return;
    this.figures.push({ fig: true, ath, ph: r.ph, team: r.team, teamId: r.teamId, idx: r.idx, s: this.place(lane)(m), l: r.l + 0.2, vl: r.l + 0.2, v: 0, vEq: 0, phase: 1.1, done: false, isPlayer: false, bonk: false, state: 'wait', baton: null,
      tp: { k: 'wait' }, lane, m, k, ttl: 0 });
  }
  /** the stick over: who had it eases off, and it is the next one's race @param {Runner} r @param {Sprinter} R */
  handed(r, R) {
    /** @type {Other[] | undefined} */ const F = this.figures, i = F?.findIndex((f) => f.idx === r.idx && f.k === R.leg) ?? -1, to = this.legs?.[r.idx][R.leg];
    if (!F || i < 0 || !to) return;
    const g = F[i], was = r.ath, ph = r.phase, see = this.seen[r.idx];
    r.ath = to; r.phase = g.phase; F[i] = { ...g, ath: was, phase: ph, m: see.m, v: R.v * 0.98, l: r.l, vl: r.l, state: 'spent', k: -1, ttl: 6, tp: { k: 'run' } };
    see.from = R.from; see.m = R.m; see.rose = this.t - 0.4;
  }
  /** @param {number} dt */
  others(dt) {
    /** @type {Other[] | undefined} */ const F = this.figures;
    if (!F) return;
    for (let i = F.length - 1; i >= 0; i--) {
      const f = F[i], R = this.R[f.idx];
      if (f.state === 'spent') { f.v = Math.max(0, f.v - (f.v * 0.7 + 1) * dt); f.m += f.v * dt; f.phase += (Math.PI * f.v * dt) / clamp(f.v * 0.22 + 0.35, 0.7, 2.2); f.tp = { k: 'run', walk: f.v < 4 ? 1 : 0 }; if ((f.ttl -= dt) < 0) { F.splice(i, 1); continue; } }
      else if (f.k === R.leg + 1 && R.taker?.on) {
        const m = R.taker.m, x = m - zoneOf(this.S, R.leg)[0]; f.phase += (Math.PI * (m - f.m)) / (1.05 + 1.25 * clamp(x / 38, 0, 1)); f.m = m; f.v = R.taker.v;
        f.tp = { k: 'run', low: 0.5 * (1 - clamp(x / 14, 0, 1)) };
      }
      f.vEq = f.v; f.s = this.place(f.lane)(f.m);
    }
  }

  // --- for the picture ----------------------------------------------------------------------
  /** where everyone is, and what they are doing @param {number} dt */
  dress(dt) {
    const { S } = this, H = this.spec.hurdles;
    for (let i = 0; i < this.R.length; i++) {
      const q = this.R[i], r = this.runners[i], see = this.seen[i], { m } = q, d = m - see.m; see.m = m;
      r.s = this.place(r.lane ?? 0)(m - BACK * (1 - clamp(m / 2.5, 0, 1))); r.v = r.vEq = q.v;
      if (this.cutAt < Infinity) this.across(r, q, dt);
      if (q.phase === 'set') { r.tp = { k: 'marks', up: this.up }; continue; }
      const at = m - see.from, tied = q.phase === 'done' ? 0 : tiedUp(S, q);
      let low;
      if (H && !S.long) low = clamp(1 - m / 8.5, 0, 1);
      else if (q.phase === 'drive') low = 1 - 0.55 * clamp(m / S.rise, 0, 1);
      else { if (see.rose < 0) see.rose = q.t; low = 0.5 * (1 - clamp((q.t - see.rose) / 0.75, 0, 1)); }
      if (H && q.phase !== 'done' && q.hits.length + 1 && this.nextJump(q) >= 0) r.phase = this.hurdlePhase(q, m); else r.phase += (Math.PI * d) / (q.phase === 'done' ? clamp(q.v * 0.22 + 0.35, 0.7, 2.2) : 1.05 + 1.25 * clamp(at / 38, 0, 1) - 0.25 * tied);
      if (q.air) r.tp = { k: 'hurdle', u: clamp((m - q.air.m0) / (q.air.m1 - q.air.m0), 0, 1), H: H?.H ?? 0 };
      else { const l = q.t - q.leanAt; r.tp = { k: 'run', low, tied, out: m < 1.6 ? 0.02 + 0.97 * (m / 1.6) : undefined, lean: q.lean ? q.lean * clamp(l / 0.07, 0, 1) * clamp(1 - (l - 0.3) / 0.35, 0, 1) : 0, walk: q.phase === 'done' && q.v < 4 ? 1 : 0 }; }
    }
    this.others(dt); if (!this.done) this.sortOrder();
  }
  /** the hurdle to come, or -1 @param {Sprinter} q */
  nextJump(q) { for (let i = q.next; i < q.marks.length; i++) if (q.marks[i].k === 'jump') return q.marks[i].i ?? -1; return q.air ? (this.hurdlesAt?.length ?? 0) : -1; }
  /** their stride between the hurdles: a whole number of steps, so that the same leg leads @param {Sprinter} q @param {number} m */
  hurdlePhase(q, m) {
    const H = /** @type {number[]} */ (this.hurdlesAt), { long } = this.S;
    if (q.air) return Math.PI * (0.5 + 0.5 * clamp((m - q.air.m0) / (q.air.m1 - q.air.m0), 0, 1));
    const i = this.nextJump(q), to = H[i] - OFF, from = i ? H[i - 1] + ON : 0, u = clamp((m - from) / (to - from), 0, 1.05);
    if (!i) return Math.PI * (0.5 + (long ? 2 * Math.round(to / 4.1) : 8) * u ** 0.72);
    return Math.PI * (1 + (long ? 2 * Math.round(((to - from) / 2.3 - 1.5) / 2) + 1.5 : 3.5) * u);
  }
  /** in from their lane after the break, and out again to go by @param {Runner} r @param {Sprinter} q @param {number} dt */
  across(r, q, dt) {
    if (r.s < this.cutAt || q.phase === 'set') return;
    const w = this.laneW;
    let l = w * 0.5;
    for (const o of this.runners) if (o !== r && !o.done && o.s - r.s > -1 && o.s - r.s < 2.6 && Math.abs(o.l - l) < 0.7 && (o.s > r.s || (o.s === r.s && o.idx < r.idx))) l = o.l + 0.85;
    r.l += clamp(l - r.l, -1.6 * dt, 1.6 * dt); r.lt = r.l;
  }
  /** how far over a hurdle is: 0 up, to 1 down @param {number} i whose lane @param {number} n which */
  downAt(i, n) { const k = this.knocks[i][n]; return k === undefined ? 0 : clamp((this.t - k) / 0.22, 0.001, 1); }
  /** the patches in your lane: the one due and the next two, and the last one as it was hit @returns {Patch[]} */
  patches() {
    const { S, me } = this, r = this.runners[this.meIdx];
    /** @type {Patch[]} */ const L = [];
    if (!me || me.mash || me.phase === 'done' || me.out) return L;
    for (let i = Math.max(0, me.next - 1); i < Math.min(me.marks.length, me.next + 3); i++) {
      const M = me.marks[i], gone = i < me.next;
      if (S.way === 'hold' && M.k === 'line' && me.m < M.at - 45) continue;
      let k = 0.93; if (M.k === 'rise') k = 0.9; else if (M.k === 'jump' && !M.i) k = 0.85;
      const w = halfOf(S, { ten: me.ten, push: this.push }, M) * Math.max(me.v, me.vm * k);
      L.push({ i, lane: r.lane ?? 0, a: M.at - w, b: M.k === 'line' ? M.at + 0.72 : M.at + w, k: M.k, hit: gone ? me.last?.g ?? 0 : undefined });
    }
    return L;
  }
  /** the ring closing on your feet: how long until the button is wanted, and whether it is now @returns {{ lane: number, m: number, left: number, on: boolean } | null} */
  closing() {
    const { me } = this, M = me?.marks[me.next];
    if (!me || !M || me.mash || me.phase === 'set' || me.phase === 'done' || me.air) return null;
    const left = (M.at - me.m) / Math.max(me.v, 4);
    return left > 0.85 || left < -0.2 ? null : { lane: this.runners[this.meIdx].lane ?? 0, m: me.m, left, on: Math.abs(left) <= halfOf(this.S, { ten: me.ten, push: this.push }, M) };
  }
}
const BATONS = ['#f2c230', '#e2231a', '#2f80ed', '#27ae60', '#f2994a', '#9b51e0', '#f4f4f0', '#ec4899'];
/** A race with nobody watching, to its end. @param {SprintRace} race */
export function runSprintOut(race) { for (let i = 0; i < 240 * 200 && !race.done; i++) race.tick(); race.dress(0); return race; }
