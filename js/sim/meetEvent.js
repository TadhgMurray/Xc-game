// A sprint, a hurdle race, a jump, a throw or a multi for a whole field, worked out at once or a try at a time
// (docs/events-plan.md, parts 4 and 5). What comes out is plain data, the same shape however it was made.
//
// It draws only from its own generator, seeded by the meet, so no race already in the game changes, and the same seed gives the
// same event on every machine. How much tries scatter and how often they foul was measured from every try of a state meet (New
// Hampshire 2026) and of the 2025 world finals; the marks come from js/sim/eventRatings.js.

import { RNG, hashStr, clamp } from '../util.js';
import { HJ, PV, LJ, TJ, SP, DT, HT, WT, JT, PEN, HEPI, H300, kindOf, biggerWins, hasWind, isMulti, isField } from '../data/events.js';
import { compareMarks, markOf } from '../data/marks.js';
import { rulesOf, partRules, firstHeight, nextHeight, multiRaise, medleyLegs } from '../data/eventRules.js';
import { normalMark, levelMark, eventLevel, divOf, tfOf } from './eventRatings.js';
import { points } from './eventPoints.js';

/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {import('./eventRatings.js').Someone} Someone */
/** @typedef {import('../data/eventRules.js').EventRules} EventRules */
/**
 * @typedef {{ ath?: Someone, legs?: Someone[], teamId?: string|null, dayForm?: number, seedMark?: number|null }} Entrant
 *   legs: a relay's runners, in order, instead of ath. seedMark: what they are entered with (seconds, mm or points)
 * @typedef {'dns'|'dnf'|'dq'|'fs'|'nm'|'nh'} Out
 * @typedef {{ k: 'o'|'x'|'-'|'r', mark?: number, wind?: number }} Try
 * @typedef {{ ev: number, time?: number|null, mark?: number|null, wind?: number, pts: number, out?: Out }} Part
 * @typedef {{ i: number, place: number|null, time?: number|null, mark?: number|null, wind?: number, lane?: number, react?: number, out?: Out,
 *   tries?: Try[], heights?: [number, string][], jumpoff?: [number, string][], parts?: Part[] }} Row
 * @typedef {{ name: string, groups: { wind?: number, rows: Row[] }[], through?: number[] }} Round
 * @typedef {{ ev: number|string, divKey: DivKey, indoor: boolean, seed: number, who: (string|number)[], rounds: Round[], rows: Row[] }} Finished
 * @typedef {{ ev: number|string, divKey: DivKey, indoor?: boolean, state?: string|null, entrants: Entrant[], seed: number, temp?: number,
 *   wind?: number, alt?: number, rounds?: number, multi?: boolean, given?: Record<number, Row|undefined> }} Setup
 *   wind: about what blows down the straight that day, m a second. alt: meters up. rounds: how many (none: as the level has it for this
 *   many entered). multi: a part of one (three tries, no jump-off). given: a finished row for those who have one: it is kept, and
 *   everyone else is placed around it
 */

const ZERO_WIND = 0.3;
/** @param {number} x */
const cs = (x) => Math.ceil(x * 100 - 1e-6) / 100; // times go up to the next hundredth
/** @param {Entrant} e @param {number} i */
const idOf = (e, i) => e.ath?.id ?? e.teamId ?? i;
/** @param {Setup} o */
const rngOf = (o) => new RNG(hashStr(`${o.seed}:${o.ev}:${o.divKey}:${o.indoor ? 'i' : 'o'}`));
/** @param {Setup} o @returns {import('../data/eventRules.js').Where} */
const whereOf = (o) => ({ ...divOf(o.divKey), indoor: !!o.indoor, state: o.state ?? null });
/** The rules it goes by: its level's, or what they'd be if the level held it. @param {Setup} o */
export const setupRules = (o) => rulesOf(o.ev, whereOf(o)) ?? partRules(o.ev, whereOf(o));
/** @param {Setup} o @param {RNG} rng a heat's or a jump's wind, one decimal */
const windFor = (o, rng) => (Math.round(clamp((o.wind ?? ZERO_WIND) + rng.normal(0, 0.9), -5, 6) * 10) || 0) / 10; // (never -0)

// --- running: what someone is worth -------------------------------------------------------------------
/** How much a run varies from day to day, as a part of its time. @param {number} ev */
const runSd = (ev) => {
  if (kindOf(ev) === 'hurdles') return ev >= H300 ? 0.011 : 0.012;
  return ev >= 300 ? 0.01 : 0.008;
};
/**
 * What a sprint or a hurdle race is worth to someone, for a race that is run: `time` on a normal day with no wind, how much that
 * varies (`sd`, seconds), their top speed (m/s), and the ratings behind it (0 to 99). fs, dnf: how likely they false start, or
 * don't finish.
 * @param {Someone} ath @param {number} ev @param {DivKey} divKey
 */
export function sprintAbility(ath, ev, divKey) {
  const time = normalMark(ath, ev, { divKey }) ?? 0, t100 = levelMark(100, divKey, eventLevel(ath, 100)), tf = tfOf(ath);
  return {
    time, sd: time * runSd(ev), level: eventLevel(ath, ev), vmax: 100 / (t100 - 1.6), start: tf.tec.start, vel: tf.vel, hold: tf.hold,
    hurdle: tf.tec.hurdle, fs: 0.004, dnf: kindOf(ev) === 'hurdles' ? 0.012 : 0.003,
  };
}
/** What a meter a second behind, and a thousand meters up, take off a time, as parts of it. @param {number} ev */
const windGain = (ev) => { const m = ev % 5 === 1 ? ev - 1 : ev; return m <= 110 ? 0.0052 : 0.0035; };
/**
 * One run. @param {RNG} rng @param {Setup} o @param {Entrant} e @param {number} wind @param {number} ease an easy heat: a part more
 * @returns {{ time: number|null, react?: number, out?: Out }}
 */
function runOnce(rng, o, e, wind, ease) {
  // (always as many drawn, whatever happens: one athlete's luck isn't another's)
  const z = rng.normal(), bad = rng.next(), r = rng.next(), fall = rng.next();
  if (e.legs) return relayOnce(o, e, z, bad);
  const ev = Number(o.ev), A = sprintAbility(/** @type {Someone} */ (e.ath), ev, o.divKey);
  if (bad < A.fs) return { time: null, out: 'fs' };
  if (bad > 1 - A.dnf) return { time: null, out: 'dnf' };
  const slip = kindOf(ev) === 'hurdles' && fall < 0.05 ? 0.02 + fall : 0; // a hurdle hit hard
  const day = 1 - clamp(e.dayForm ?? 0, -0.06, 0.06) * 0.5, up = ev <= 401 ? 0.003 * ((o.alt ?? 0) / 1000) : 0;
  const cold = Math.max(0, 18 - (o.temp ?? 20)) * 0.0005;
  const blown = hasWind(ev) && !o.indoor ? windGain(ev) * (wind - 0.05 * Math.max(0, wind) * wind) : 0;
  const react = Math.round((0.125 + 0.075 * r ** 1.4) * 1000) / 1000;
  return { time: cs(A.time * day * (1 + z * runSd(ev) + slip + cold - blown - up + ease)), react };
}
/** A relay: its legs' own times with a running start, and the exchanges. @param {Setup} o @param {Entrant} e @param {number} z @param {number} bad @returns {{ time: number|null, out?: Out }} */
function relayOnce(o, e, z, bad) {
  if (bad < 0.035) return { time: null, out: 'dq' }; // a dropped stick, or one passed out of the zone
  const legs = relayLegs(o);
  let t = 0;
  legs.forEach((m, k) => {
    const a = e.legs?.[k];
    if (a) t += levelMark(m, o.divKey, eventLevel(a, m)) * (1 - clamp(e.dayForm ?? 0, -0.06, 0.06) * 0.5) - (k ? FLYING[m] ?? 0.6 : 0);
  });
  return { time: cs(t * (1.004 + 0.007 * z + (bad > 0.93 ? 0.012 : 0))) };
}
/** What a running start saves a leg, seconds. @type {Record<number, number|undefined>} */
const FLYING = { 100: 0.78, 200: 0.72, 400: 0.7, 800: 0.6 };
/** @param {Setup} o meters */
export function relayLegs(o) {
  if (o.ev === 'smr') return medleyLegs({ ...whereOf(o) });
  return new Array(4).fill(o.ev === '4x100' ? 100 : 200);
}

// --- running: heats and finals -------------------------------------------------------------------------
/** Lanes in the order they are given out: the middle ones to the best. @param {number} n */
const laneOrder = (n) => Array.from({ length: n }, (_, i) => i + 1).sort((a, b) => Math.abs(a - (n + 1) / 2 - 0.1) - Math.abs(b - (n + 1) / 2 - 0.1));
/** What an entrant is expected to do. @param {Setup} o @param {Entrant} e */
function seedOf(o, e) {
  if (e.seedMark != null) return e.seedMark;
  if (e.legs) return relayOnce(o, { legs: e.legs }, 0, 0.5).time ?? 999;
  return e.ath ? normalMark(e.ath, o.ev, { divKey: o.divKey, state: o.state }) ?? 0 : 0;
}
/** Place rows in order; level ones share a place. @param {Row[]} rows in order @param {(a: Row, b: Row) => boolean} level */
function placeRows(rows, level) {
  rows.forEach((r, k) => {
    if (r.out) { r.place = null; return; }
    const up = rows[k - 1];
    r.place = k && level(up, r) ? up.place : k + 1;
  });
  return rows;
}
/** @param {Row} a @param {Row} b */
const byTime = (a, b) => (a.time ?? 1e9) - (b.time ?? 1e9);
/** Heats, semifinals and a final, or sections against the clock. @param {Setup} o @param {EventRules} R @returns {Finished} */
function runEvent(o, R) {
  const rng = rngOf(o), n = o.entrants.length, seeds = o.entrants.map((e) => seedOf(o, e)), given = o.given ?? {};
  let nRounds = Math.min(o.rounds ?? R.rounds, 3);
  if (n <= R.lanes) nRounds = 1; else if (n <= R.lanes * 2) nRounds = Math.min(nRounds, 2);
  let field = seeds.map((_, i) => i).sort((a, b) => seeds[a] - seeds[b] || a - b);
  /** @type {Round[]} */
  const rounds = [];
  /** @type {Row[][]} the finishing order of those who went no further, the last round first */
  const outOf = [];
  for (let k = 0; k < nRounds; k++) {
    const last = k === nRounds - 1, semi = k === 1 && !last;
    let heats = semi ? 2 : Math.ceil(field.length / R.lanes);
    if (last && nRounds > 1) heats = 1;
    const groups = draw(field, heats, last && nRounds === 1).map((g) => heat({ o, R, rng, given }, g, last));
    const all = groups.flatMap((g) => g.rows).sort(byTime);
    if (last) { rounds.push({ name: 'Final', groups }); outOf.unshift(all); break; }
    const size = nRounds === 3 && k === 0 ? 2 * R.lanes : R.lanes, on = through(groups, size, given);
    rounds.push({ name: semi ? 'Semifinals' : 'Heats', groups, through: on });
    outOf.unshift(all.filter((r) => !on.includes(r.i)).map((r) => ({ ...r })));
    field = on;
  }
  // (one section's places are its own; the event's are over all of them)
  const final = placeRows(outOf[0].map((r) => ({ ...r })), (a, b) => a.time === b.time);
  let at = final.length;
  const rest = outOf.slice(1).flatMap((rs) => { const p = placeRows(rs, (a, b) => a.time === b.time); for (const r of p) if (r.place) r.place += at; at += p.length; return p; });
  return { ev: o.ev, divKey: o.divKey, indoor: !!o.indoor, seed: o.seed, who: o.entrants.map(idOf), rounds, rows: [...final, ...rest] };
}
/** Who runs in which heat: spread by their entries; sections go slow to fast. @param {number[]} field best first @param {number} heats @param {boolean} timed */
function draw(field, heats, timed) {
  /** @type {number[][]} */
  const g = Array.from({ length: heats }, () => []);
  if (timed) { // the last section has the best, and is full
    const per = Math.ceil(field.length / heats);
    field.forEach((i, k) => g[heats - 1 - Math.floor(k / per)].push(i));
    return g;
  }
  field.forEach((i, k) => { const row = Math.floor(k / heats), c = k % heats; g[row % 2 ? heats - 1 - c : c].push(i); });
  return g;
}
/** @param {{ o: Setup, R: EventRules, rng: RNG, given: Record<number, Row|undefined> }} meet @param {number[]} who best first @param {boolean} last */
function heat({ o, R, rng, given }, who, last) {
  const wind = hasWind(o.ev) && !o.indoor ? windFor(o, rng) : undefined, lanes = laneOrder(Math.max(R.lanes, who.length));
  const rows = who.map((i, k) => {
    // the best few of a heat don't have to run it hard
    const x = runOnce(rng, o, o.entrants[i], wind ?? 0, last || k > 1 ? 0 : 0.006), g = last ? given[i] : undefined;
    /** @type {Row} */
    const r = g ? { ...g, i, place: null } : { i, place: null, lane: lanes[k], ...x };
    if (wind != null && !g) r.wind = wind;
    if (wind != null && g) r.wind ??= wind;
    return r;
  }).sort(byTime);
  placeRows(rows, (a, b) => a.time === b.time);
  return wind == null ? { rows } : { wind, rows };
}
/** Who goes on: the first few of each heat, then the next best times. @param {Round['groups']} groups @param {number} size @param {Record<number, Row|undefined>} given */
function through(groups, size, given) {
  const each = Math.max(1, Math.floor((size * 0.75) / groups.length));
  const ok = groups.map((g) => g.rows.filter((r) => !r.out)), on = ok.flatMap((g) => g.slice(0, each));
  on.push(...ok.flatMap((g) => g.slice(each)).sort(byTime).slice(0, Math.max(0, size - on.length)));
  const ids = on.sort(byTime).map((r) => r.i);
  for (const r of groups.flatMap((g) => g.rows)) if (given[r.i] && !ids.includes(r.i)) { const k = ids.findLastIndex((i) => !given[i]); if (ids.length >= size && k >= 0) ids.splice(k, 1); ids.push(r.i); }
  return ids;
}

// --- jumping and throwing: what someone is worth ------------------------------------------------------------
/** [how much tries vary, how often one is a foul], in high school and at the top: measured from every try. The weight's are the hammer's; the women's hammer the men's. @type {Record<number, [number, number, number, number]>} */
const SERIES = {
  [LJ]: [0.03, 0.17, 0.019, 0.27], [TJ]: [0.022, 0.17, 0.0145, 0.25], [SP]: [0.036, 0.14, 0.02, 0.22], [DT]: [0.04, 0.3, 0.036, 0.4],
  [HT]: [0.04, 0.3, 0.0155, 0.2], [WT]: [0.04, 0.3, 0.02, 0.22], [JT]: [0.05, 0.12, 0.028, 0.25],
};
/** @param {number} a at a level of 60 @param {number} b at 95 @param {number} q */
const between = (a, b, q) => a + (b - a) * clamp((q - 60) / 35, 0, 1);
/**
 * What a jump or a throw is worth to someone, in mm. `normal`: their best on an ordinary day of six tries.
 * Long, triple, throws: a measured try is about `mean`, give or take `sd`, and `foul` of them don't count.
 * High jump and vault: `half` is the height they clear every other time, and `width` how fast that changes: a bar at h is cleared
 * with a chance of 1 / (1 + e^((h − half) / width)).
 * @param {Someone} ath @param {number} ev @param {DivKey} divKey
 */
export function ability(ath, ev, divKey) {
  const normal = normalMark(ath, ev, { divKey }) ?? 0, q = eventLevel(ath, ev);
  if (kindOf(ev) === 'height') {
    const width = normal * (ev === HJ ? between(0.011, 0.0075, q) : between(0.02, 0.012, q));
    return { normal, level: q, mean: normal, sd: normal * (ev === HJ ? 0.012 : 0.02), foul: 0, half: normal + 0.55 * width, width };
  }
  const [s0, f0, s1, f1] = SERIES[ev], sd = between(s0, s1, q), foul = between(f0, f1, q);
  // the best of the five or so that count is about this much over their average
  const best = 1.27 - 0.75 * foul;
  return { normal, level: q, mean: normal / (1 + best * sd), sd: (normal / (1 + best * sd)) * sd, foul, half: 0, width: 0 };
}

// --- a jump or a throw, a try at a time ------------------------------------------------------------------------
const PASS = /** @type {Record<number, number>} */ ({ [HJ]: 0.075, [PV]: 0.085 });
/**
 * A jump or a throw as it goes: `next()` says whose try it is, `work()` works it out, `put()` takes one that was played, and
 * `result()` is the finished event.
 */
export class FieldEvent {
  /** @param {Setup} o */
  constructor(o) {
    if (!isField(o.ev)) throw new Error(`event ${o.ev} is not a jump or a throw`);
    this.o = o; this.ev = Number(o.ev); this.R = setupRules(o); this.rng = rngOf(o);
    this.n = o.entrants.length;
    this.vertical = kindOf(o.ev) === 'height';
    // the day each of them has, drawn at the start: one athlete's tries don't change another's
    this.can = o.entrants.map((e) => {
      const A = ability(e.ath ?? {}, this.ev, o.divKey), day = 1 + clamp(e.dayForm ?? 0, -0.06, 0.06) * 0.5 + (A.sd / (A.mean || 1)) * (this.vertical ? 1 : 0.35) * this.rng.normal()
        + (kindOf(o.ev) === 'jump' ? 0.003 * ((o.alt ?? 0) / 1000) : 0);
      return { ...A, normal: A.normal * day, mean: A.mean * day, half: A.half * day };
    });
    this.luck = o.entrants.map((_, i) => new RNG(hashStr(`${this.rng.seed}:${i}`)));
    this.given = o.given ?? {};
    /** the order they go in: the best entry last @type {number[]} */
    this.order = o.entrants.map((_, i) => i).sort((a, b) => seedOf(o, o.entrants[a]) - seedOf(o, o.entrants[b]) || a - b);
    /** @type {Try[][]} */
    this.tries = o.entrants.map((_, i) => [...(this.given[i]?.tries ?? [])]);
    /** @type {[number, string][][]} */
    this.heights = o.entrants.map((_, i) => (this.given[i]?.heights ?? []).map(([h, w]) => /** @type {[number, string]} */ ([h, w])));
    this.done = o.entrants.map((_, i) => !!this.given[i]);
    this.finalists = /** @type {number[]|null} */ (null);
    /** @type {[number, string][][]} */
    this.jumpoff = o.entrants.map(() => []);
    this.height = 0;
    /** those level for first, the bar and the try of their jump-off @type {number[]|null} */
    this.tied = null;
    this.offAt = 0;
    this.offTry = -1;
    if (this.vertical) this.height = this.start();
    this.flights = this.vertical ? [this.order] : flightsOf(this.order);
    this.wind = this.windNow();
  }
  /** The first height: what the committee sets from the entries; in a multi, low enough for all of them. */
  start() {
    const { o, ev } = this, marks = o.entrants.map((e) => (e.ath ? normalMark(e.ath, ev, { divKey: o.divKey }) ?? 0 : e.seedMark ?? 0));
    if (!o.multi) return firstHeight(ev, whereOf(o), marks);
    const up = multiRaise(ev), low = Math.min(...marks.filter((m) => m > 0)) * 0.95;
    return Math.max(up, Math.floor(low / up) * up);
  }
  windNow() { return hasWind(this.ev) && !this.o.indoor ? windFor(this.o, this.rng) : undefined; }
  /** How many are still in, in the high jump or vault. */
  left() { return this.done.filter((d) => !d).length; }
  /**
   * Whose try it is; null: it is over. round: the try's number for all of them (1 to 6), or the height's.
   * @returns {{ i: number, round: number, try: number, height?: number, wind?: number, others: number[], jumpoff?: boolean } | null}
   */
  next() { return this.vertical ? this.nextHigh() : this.nextLong(); }
  nextLong() {
    const { R, tries, done } = this, first = this.o.multi ? 3 : R.tries ?? 3;
    for (const f of this.flights) for (let t = 0; t < first; t++) for (const i of f) {
      if (!done[i] && tries[i].length === t) return { i, round: t + 1, try: t + 1, wind: this.wind, others: f };
    }
    if (this.o.multi || !R.finalTries) return null;
    this.finalists ??= this.pickFinal(R.finalists ?? 8);
    for (let t = first; t < first + R.finalTries; t++) for (const i of this.finalists) {
      if (!done[i] && tries[i].length === t) return { i, round: t + 1, try: t + 1, wind: this.wind, others: this.finalists };
    }
    return null;
  }
  /** Those with the last tries, the best last; level on the last place, both. @param {number} n */
  pickFinal(n) {
    const rows = this.tries.map((t, i) => ({ i, best: bests(t.slice(0, 3)) })).filter((r) => r.best.length).sort((a, b) => cmpBests(a.best, b.best));
    const cut = rows[n - 1]?.best[0];
    return rows.filter((r, k) => k < n || r.best[0] === cut).map((r) => r.i).reverse();
  }
  /** The word they have at the bar where it is. @param {number} i */
  word(i) { const last = this.heights[i].at(-1); return last?.[0] === this.height ? last[1] : ''; }
  /** @returns {{ i: number, round: number, try: number, height?: number, others: number[], jumpoff?: boolean } | null} */
  nextHigh() {
    for (let guard = 0; guard < 400; guard++) {
      const order = this.order;
      for (let t = 0; t < 3; t++) for (const i of order) {
        const w = this.word(i);
        if (!this.done[i] && w.length === t && !/[o\-r]$/.test(w)) return { i, round: guard + 1, try: t + 1, height: this.height, others: order.filter((x) => !this.done[x]) };
      }
      if (!this.left()) return this.nextOff();
      const up = this.o.multi ? this.height + multiRaise(this.ev) : nextHeight(this.ev, whereOf(this.o), this.height, this.left());
      this.height = up;
    }
    return null;
  }
  /**
   * A jump-off for first, one try each: up when more than one clears, down when none does.
   * @returns {{ i: number, round: number, try: number, height: number, others: number[], jumpoff: boolean } | null}
   */
  nextOff() {
    /** @type {number[]} */
    let tied = this.tied ?? (this.o.multi ? [] : this.tiedFirst());
    while (tied.length > 1) {
      if (this.offTry < 0) { this.offTry = 0; this.offAt = nextHeight(this.ev, whereOf(this.o), this.cleared(tied[0]), 1); }
      const at = this.offTry, i = tied.find((x) => this.jumpoff[x].length === at);
      this.tied = tied;
      if (i != null) return { i, round: at + 1, try: 1, height: this.offAt, others: tied, jumpoff: true };
      const over = tied.filter((x) => this.jumpoff[x][at][1] === 'o'), by = this.ev === HJ ? 20 : 50;
      if (over.length) tied = over;
      this.offAt += over.length ? by : -by; this.offTry++;
      if (this.offTry > 20) tied = []; // (they share it)
    }
    this.tied = tied;
    return null;
  }
  tiedFirst() {
    const rows = this.rowsHigh().sort(byHeight), a = rows[0];
    if (!a || a.out || Object.keys(this.given).length) return [];
    return rows.filter((r) => !r.out && byHeight(a, r) === 0).map((r) => r.i);
  }
  /** @param {number} i the best height cleared */
  cleared(i) { return Math.max(0, ...this.heights[i].filter(([, w]) => w.endsWith('o')).map(([h]) => h)); }

  /** The next try, worked out from ratings; what it was. */
  work() {
    const at = this.next();
    if (!at) return null;
    const { i } = at, A = this.can[i], g = this.luck[i];
    if (this.vertical) {
      const h = at.height ?? 0, u = g.next(), word = at.jumpoff ? '' : this.word(i);
      if (!at.jumpoff && !word && h < A.normal * (1 - PASS[this.ev]) && this.left() > 1) return this.put('-');
      return this.put(u < 1 / (1 + Math.exp((h - A.half) / A.width)) ? 'o' : 'x');
    }
    const z = g.normal(), u = g.next(), poor = g.next();
    if (u < A.foul) return this.put({ k: 'x' });
    const w = this.wind ?? 0, blown = kindOf(this.ev) === 'jump' && !this.o.indoor ? 1 + 0.0035 * w : 1;
    // (one in twelve goes wrong and is still measured)
    const v = (A.mean + A.sd * (z * 0.9 + 0.1) - (poor < 0.08 ? A.sd * (1.5 + 20 * poor) : 0)) * blown;
    return this.put({ k: 'o', mark: Math.max(300, Math.floor(v / 10) * 10) });
  }
  /**
   * The next try as it was: for a height 'o', 'x', '-' or 'r'; for a jump or a throw a Try (its wind is the one next() gave).
   * @param {Try | 'o' | 'x' | '-' | 'r'} outcome
   */
  put(outcome) {
    const at = this.next();
    if (!at) return null;
    const { i } = at;
    if (this.vertical) this.putHigh(i, typeof outcome === 'string' ? outcome : outcome.k, !!at.jumpoff);
    else {
      /** @type {Try} */
      const t = typeof outcome === 'string' ? { k: outcome } : { ...outcome };
      if (t.k === 'o' && this.wind != null) t.wind ??= this.wind;
      this.tries[i].push(t);
      if (t.k === 'r') this.done[i] = true;
      this.wind = this.windNow();
    }
    return { ...at, outcome };
  }
  /** @param {number} i @param {'o'|'x'|'-'|'r'} k @param {boolean} off */
  putHigh(i, k, off) {
    if (off) { this.jumpoff[i].push([this.offAt, k === 'o' ? 'o' : 'x']); return; }
    const hs = this.heights[i], last = hs.at(-1);
    if (last?.[0] === this.height) last[1] += k; else hs.push([this.height, k]);
    if (k === 'r') { this.done[i] = true; return; }
    // three misses running end it, over a pass too
    let run = 0;
    for (const c of hs.map(([, w]) => w).join('')) if (c === 'x') run++; else if (c === 'o') run = 0;
    if (run >= 3) this.done[i] = true;
  }
  /** @returns {Row[]} */
  rowsLong() {
    return this.tries.map((t, i) => {
      if (this.given[i]) return { ...this.given[i], i, place: null };
      const top = t.filter((x) => x.k === 'o').reduce((/** @type {Try|null} */ b, x) => (b && (b.mark ?? 0) >= (x.mark ?? 0) ? b : x), null);
      /** @type {Row} */
      const r = { i, place: null, mark: top?.mark ?? null, tries: t };
      if (top?.wind != null) r.wind = top.wind;
      if (!top) r.out = 'nm';
      return r;
    });
  }
  /** @returns {Row[]} */
  rowsHigh() {
    return this.heights.map((h, i) => {
      if (this.given[i]) return { ...this.given[i], i, place: null };
      const best = this.cleared(i);
      /** @type {Row} */
      const r = { i, place: null, mark: best || null, heights: h.filter(([, w]) => w) };
      if (this.jumpoff[i].length) r.jumpoff = this.jumpoff[i];
      if (!best) r.out = 'nh';
      return r;
    });
  }
  /** The finished event (or how it stands). @returns {Finished} */
  result() {
    const { o } = this, cmp = this.vertical ? byHeight : byBest;
    const rows = placeRows((this.vertical ? this.rowsHigh() : this.rowsLong()).sort((a, b) => cmp(a, b) || a.i - b.i), (a, b) => cmp(a, b) === 0);
    const groups = this.flights.map((f) => ({ rows: rows.filter((r) => f.includes(r.i)) }));
    return { ev: o.ev, divKey: o.divKey, indoor: !!o.indoor, seed: o.seed, who: o.entrants.map(idOf), rounds: [{ name: 'Final', groups }], rows };
  }
}
/** Flights of up to 16, no smaller than need be; the best in the last (NCAA rule 6). @param {number[]} order the best last */
function flightsOf(order) {
  const k = Math.ceil(order.length / 16) || 1, per = Math.ceil(order.length / k);
  return Array.from({ length: k }, (_, j) => order.slice(Math.max(0, order.length - (k - j) * per), order.length - (k - 1 - j) * per));
}
/** Marks, best first. @param {Try[]} t */
const bests = (t) => t.filter((x) => x.k === 'o').map((x) => x.mark ?? 0).sort((a, b) => b - a);
/** The best try, then the next best, and so on. @param {number[]} a @param {number[]} b */
function cmpBests(a, b) {
  for (let k = 0; k < Math.max(a.length, b.length); k++) if ((a[k] ?? 0) !== (b[k] ?? 0)) return (b[k] ?? 0) - (a[k] ?? 0);
  return 0;
}
/** @param {Row} a @param {Row} b */
const byBest = (a, b) => cmpBests(a.tries?.length ? bests(a.tries) : [a.mark ?? 0], b.tries?.length ? bests(b.tries) : [b.mark ?? 0]);
/** Misses at the last height cleared, then in all up to it. @param {Row} r */
export function misses(r) {
  const h = r.heights ?? [], at = h.findLastIndex(([, w]) => w.endsWith('o'));
  /** @param {string} w */
  const x = (w) => w.split('x').length - 1;
  return at < 0 ? [0, 0] : [x(h[at][1]), h.slice(0, at + 1).reduce((s, [, w]) => s + x(w), 0)];
}
/** The countback: the height, fewer misses at it, fewer in all, then the jump-off. @param {Row} a @param {Row} b */
function byHeight(a, b) {
  const d = (b.mark ?? 0) - (a.mark ?? 0);
  if (d) return d;
  const [a1, a2] = misses(a), [b1, b2] = misses(b);
  return a1 - b1 || a2 - b2 || offOf(b) - offOf(a);
}
/** @param {Row} r how far they got in a jump-off: one more round, or the last bar cleared */
const offOf = (r) => (r.jumpoff ? r.jumpoff.length * 2 + (r.jumpoff.at(-1)?.[1] === 'o' ? 1 : 0) : 0);

// --- multis ----------------------------------------------------------------------------------------------------
/** The parts of a multi, in order, for a meet. @param {Setup} o @returns {number[]} */
export const partsOf = (o) => (setupRules({ ...o, indoor: o.ev === PEN || o.ev === HEPI }).parts ?? []).flat();
/** A part of a multi as an event of its own: what quickPart runs. @param {Setup} o the multi's @param {number} p which part, from 0 @param {Record<number, Row|undefined>} [given] @returns {Setup} */
export const partSetup = (o, p, given = {}) => ({ ...o, ev: partsOf(o)[p], entrants: o.entrants.map((e) => ({ ...e, seedMark: null })), seed: hashStr(`${o.seed}:${o.ev}:${p}`), rounds: 1, multi: true, given });
/**
 * One part of a multi for its whole field, a finished event of its own.
 * @param {Setup} o the multi's @param {number} p which part, from 0 @param {Record<number, Row|undefined>} [given] rows already done
 */
export const quickPart = (o, p, given = {}) => quickEvent(partSetup(o, p, given));
/** A multi's standings from its parts so far, each a finished event. @param {Setup} o @param {Finished[]} done @returns {Finished} */
export function multiResult(o, done) {
  const sex = divOf(o.divKey).sex;
  /** @type {Row[]} */
  const rows = o.entrants.map((_, i) => {
    if (o.given?.[i]) return { ...o.given[i], i, place: null };
    const parts = done.map((f) => {
      const r = /** @type {Row} */ (f.rows.find((x) => x.i === i)), v = markOf(f.ev, r);
      /** @type {Part} */
      const part = { ev: Number(f.ev), ...(biggerWins(f.ev) ? { mark: v } : { time: v }), pts: points(f.ev, v, sex) };
      if (r.wind != null) part.wind = r.wind;
      if (r.out) part.out = r.out;
      return part;
    });
    return { i, place: null, mark: parts.reduce((s, p) => s + p.pts, 0), parts };
  });
  rows.sort((a, b) => compareMarks(o.ev, a.mark, b.mark) || a.i - b.i);
  placeRows(rows, (a, b) => a.mark === b.mark);
  return { ev: o.ev, divKey: o.divKey, indoor: !!o.indoor, seed: o.seed, who: o.entrants.map(idOf), rounds: [{ name: 'Final', groups: [{ rows }] }], rows };
}

// --- at once -----------------------------------------------------------------------------------------------------
/**
 * A whole event at once. @param {Setup} o @returns {Finished}
 */
export function quickEvent(o) {
  if (isMulti(o.ev)) return multiResult(o, partsOf(o).map((_, p) => quickPart(o, p)));
  if (isField(o.ev)) {
    const F = new FieldEvent(o);
    while (F.work());
    return F.result();
  }
  if (!kindOf(o.ev) && !['4x100', '4x200', 'smr'].includes(String(o.ev)) && !o.multi) throw new Error(`event ${o.ev} is a race: run it as one`);
  return o.multi && !kindOf(o.ev) ? lastRace(o) : runEvent(o, o.multi ? { ...setupRules(o), rounds: 1 } : setupRules(o));
}
/** The 800, 1000 or 1500 that ends a multi: everyone in one race. @param {Setup} o @returns {Finished} */
function lastRace(o) {
  const rng = rngOf(o), ev = Number(o.ev);
  /** @type {Row[]} */
  const rows = o.entrants.map((e, i) => {
    const z = rng.normal(), bad = rng.next();
    if (o.given?.[i]) return { ...o.given[i], i, place: null };
    if (bad < 0.012 || !e.ath) return { i, place: null, time: null, out: 'dnf' };
    return { i, place: null, time: cs(levelMark(ev, o.divKey, eventLevel(e.ath, ev)) * (1 + 0.014 * z)) };
  });
  placeRows(rows.sort(byTime), (a, b) => a.time === b.time);
  return { ev, divKey: o.divKey, indoor: !!o.indoor, seed: o.seed, who: o.entrants.map(idOf), rounds: [{ name: 'Final', groups: [{ rows }] }], rows };
}
