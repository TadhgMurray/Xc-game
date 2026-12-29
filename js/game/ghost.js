// Your ghost: your own fastest run on this course and distance, run again beside you as a pale figure.
//
// It is a picture and nothing else. The race never hears of it: it isn't in race.runners, so there's no draft
// behind it, nothing to bump into, and no place, score or line on the board. Off unless picked (Settings, Ghost).
// Every run of your own to the line is timed as you go, whether it's on or not, so there's one to race when you
// turn it on; the fastest is kept, in some 700 bytes, and the KEEP last set are.

import { store, clamp, fmtTime, gapS } from '../util.js';
import { activeProfile } from './profiles.js';
import { timesId } from '../data/courses.js';
import { wayKey } from '../sim/route.js';
import { recordFor, recordText } from '../data/courseRecords.js';

/** @typedef {import('../sim/types.js').Race} Race */
/** @typedef {import('../sim/types.js').Runner} Runner */
/**
 * A run as kept: who and where (k), the distance, the time, and at N even steps of the course the hundredths since
 * the step before (t) and how far across it, in tenths of a meter (l).
 * of: the course's record, not a run of yours.
 * @typedef {{ k: string, D: number, T: number, t: number[], l: number[], of?: import('../data/courseRecords.js').CourseRecord }} Run
 */

const KEY = 'harrier.ghosts', KEEP = 40;
export const N = 100;

/** Only a race of your own: one of you, on this screen, and not a relay or over barriers (it would run through them).
 * @param {Race} race */
export const offersGhost = (race) => !race.cuts && !!race.player && race.humans.length === 1 && !race.online && !race.relay && !race.steeple;
/** your best run, the course's record where one is published (yours where none is), or nobody @typedef {'off' | 'on' | 'record'} GhostKind */
/** @returns {GhostKind} */
export const ghostSet = () => { const v = store.get('harrier.ghost'); return v === 'on' || v === 'record' ? v : 'off'; };
export const ghostOn = () => ghostSet() !== 'off';
/** @param {GhostKind} v */
export const setGhost = (v) => store.set('harrier.ghost', v);

/** whose run, on which course, in which division and event @param {Race} race */
const keyOf = (race) => [activeProfile().id, timesId(race.course.id), race.divKey, race.ev ?? Math.round(race.D)].join('|') + wayKey(race.course, race.D); // (on a real route: not the old one's)
/** @param {unknown} a @returns {a is number[]} */
const nums = (a) => Array.isArray(a) && a.length === N && a.every((x) => Number.isFinite(x));
/** @param {any} g @returns {g is Run} */
const good = (g) => typeof g?.k === 'string' && g.D > 0 && g.T > 0 && nums(g.t) && nums(g.l) && g.t.every((/** @type {number} */ x) => x > 0);
/** the runs kept, newest first: anything that isn't one is passed over @returns {Run[]} */
function runs() {
  const s = /** @type {any} */ (store.get(KEY));
  return Array.isArray(s?.list) ? s.list.filter(good) : [];
}
/** The run to race, or null. (A course measured again since is another course: not that one's.) @param {Race} race */
export function bestRun(race) {
  const k = keyOf(race);
  return runs().find((g) => g.k === k && Math.abs(g.D - race.D) < 1) ?? null;
}

/** how the record was run, as no one wrote it down: the same effort all the way, slower up and faster down by what the ground costs, but for
 * getting out and coming home, so much quicker over so much of it @type {[number, number][]} */
const EDGES = [[0.04, 0.95], [0.9, 1.008], [1.01, 0.96]];
/** The record of this race's course and distance, to race, or null: nobody's is made up. @param {Race} race @returns {Run | null} */
export function recordRun(race) {
  const of = race.course.track ? null : recordFor(race.course.id, race.divKey, race.D);
  if (!of) return null;
  const { track: tr, D } = race, step = D / N;
  /** @type {number[]} */ const w = [], /** @type {number[]} */ l = [];
  for (let k = 0; k < N; k++) {
    let c = 0, n = 0;
    for (let s = k * step; s < (k + 1) * step; s += 5) { c += tr.costRef(tr.idx(s)); n++; }
    w.push((c / n) * (EDGES.find((e) => (k + 0.5) / N < e[0]) ?? EDGES[1])[1]);
    l.push(Math.round((tr.widthAt(Math.min(D, (k + 1) * step)) / 2) * 10));
  }
  const all = w.reduce((a, b) => a + b, 0), T = Math.round(of.t * 100);
  let sum = 0, was = 0;
  const t = w.map((x) => { sum += x; const at = Math.round((sum / all) * T), d = at - was; was = at; return Math.max(1, d); });
  return { k: 'record', D, T: of.t, t, l, of };
}

/** Your run, noted as you go. */
export class Recorder {
  /** @param {Race} race */
  constructor(race) {
    this.race = race;
    /** @type {number[]} */ this.at = [];
    /** @type {number[]} */ this.l = [];
    this.t0 = 0; this.s0 = 0;
    this.ok = race.t === 0; // (from the gun, or not at all)
    /** @type {Run | null} */ this.run = null;
  }
  /** After each step of the race. True as you cross the line. */
  note() {
    const { race, at, l } = this, P = race.player, t = race.t;
    if (!P || !this.ok || this.run) return false;
    for (let k = at.length + 1; k <= N && (race.D * k) / N <= P.s; k++) {
      const f = clamp(((race.D * k) / N - this.s0) / Math.max(1e-6, P.s - this.s0), 0, 1);
      at.push(k === N ? P.time ?? t : this.t0 + (t - this.t0) * f); l.push(P.l);
    }
    this.t0 = t; this.s0 = P.s;
    if (P.time == null) return false;
    if (at.length !== N) { this.ok = false; return false; }
    at[N - 1] = P.time;
    this.run = { k: keyOf(race), D: race.D, T: P.time, t: at.map((x, i) => Math.max(1, Math.round(x * 100) - Math.round((i ? at[i - 1] : 0) * 100))),
      l: l.map((x) => Math.round(x * 10)) };
    return true;
  }
}

/** Keep a run if it's your fastest here. @param {Race} race @param {Run} run */
export function keepRun(race, run) {
  const old = bestRun(race);
  if (old && old.T <= run.T) return false;
  store.set(KEY, { v: 1, list: [run, ...runs().filter((g) => g.k !== run.k)].slice(0, KEEP) });
  return true;
}

/** A finished race made again: the same runners, weather and luck, from the gun (Run it again, ui/quick.js).
 * @template {Race} T @param {T} race @returns {T} */
export const sameRace = (race) => new (/** @type {new (cfg: any) => T} */ (race.constructor))(race.cfg);

const KIT = { primary: '#dfeaf6', secondary: '#a9bfd8', style: 'plain', shorts: '#b9cbe0' };
const GOLD = { primary: '#f4c630', secondary: '#fff0b8', style: 'plain', shorts: '#b8860b' };
/** The figure: a runner to the drawing code, and to nothing else. */
export class Ghost {
  /** @param {Race} race @param {Run} run @param {string} [says] on its tag */
  constructor(race, run, says = run.of ? 'RECORD' : 'YOUR BEST') {
    const P = /** @type {Runner} */ (race.player), look = P.ath.look, kit = run.of ? GOLD : KIT;
    this.run = run;
    this.pts = [0]; for (const d of run.t) this.pts.push(this.pts[this.pts.length - 1] + d / 100);
    this.gun = P.s; // (from where you start)
    const ath = { ...P.ath, id: 'ghost', look: { ...look, skin: '#d5e2f0', hair: '#b4c7dc', shoes: '#eef4fb', socks: '#eef4fb' } };
    /** @type {import('../render/sceneTypes.js').SceneRunner} */
    this.r = /** @type {any} */ ({ ghost: true, says, idx: 9999, ath, team: { id: 'ghost', name: '', colors: [kit.primary, kit.secondary], kit },
      ph: P.ph, phase: 1.7, s: P.s, l: P.l, vl: P.l, v: 0, vEq: P.ph.cs, done: false, fall: null, bonk: false, curPlace: 0 });
  }
  get done() { return this.r.done; }
  /** Where it was t seconds in. @param {number} t */
  to(t) {
    const { r, run, pts } = this, step = run.D / N;
    let i = Math.min(this.i ?? 0, N - 1);
    if (pts[i] > t) i = 0;
    while (i < N - 1 && pts[i + 1] <= t) i++;
    this.i = i;
    const a = i ? i * step : Math.min(this.gun, 0), f = clamp((t - pts[i]) / Math.max(0.01, pts[i + 1] - pts[i]), 0, 1);
    r.s = a + ((i + 1) * step - a) * f;
    r.v = t > 0 && t < run.T ? step / Math.max(0.01, pts[i + 1] - pts[i]) : 0;
    const l0 = (i ? run.l[i - 1] : run.l[0]) / 10, l1 = run.l[i] / 10;
    r.l = r.vl = l0 + (l1 - l0) * f;
    r.done = t >= run.T;
    return r;
  }
  /** How it's going, for the console. @param {number} s how far you've gone */
  text(s) {
    const who = this.run.of ? 'Record' : 'Ghost';
    if (this.r.done) return `${who} finished, ${fmtTime(this.run.T)}`;
    const g = Math.round(this.r.s - s);
    return g === 0 ? `${who} beside you` : `${who} ${Math.abs(g)} m ${g > 0 ? 'ahead' : 'behind'}`;
  }
}
/** The results' line on it. @param {Run} old @param {number} T your time now @param {boolean} [last] it was your last run,
 * not your best @returns {{ k: '' | 'good', t: string }} */
export function ghostLine(old, T, last = false) {
  const d = Math.abs(T - old.T), by = d < 0.05 ? '' : ` by ${gapS(d)}`;
  if (old.of) return T < old.T ? { k: 'good', t: `Faster than the course record${by}: ${recordText(old.of)}.` } : { k: '', t: `Behind the course record${by}: ${recordText(old.of)}.` };
  if (last) return T < old.T ? { k: 'good', t: `You beat your last run${by}.` } : { k: '', t: `Your last run beat you${by}: ${fmtTime(old.T)}.` };
  if (T < old.T) return { k: 'good', t: `You beat your ghost${by}. This run is the one to beat now.` };
  return { k: '', t: `Your ghost beat you${by}: ${fmtTime(old.T)} is still the one to beat.` };
}
