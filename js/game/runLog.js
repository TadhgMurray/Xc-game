// A run written down so that it can be run again: the race it was in (its field, course, day and luck), how long each
// step was, and all the runner did. Run again anywhere, the race comes out the same to the last bit, so a time can be
// checked and needn't be taken on trust (server/marks.mjs, game/marks.js). No page is needed here (no DOM).
//
// The race is never told of it. What the player does shows in the runner's controls, compared before each frame with
// what the race left in them; an answer to one of the race's questions and a call to the team are noted as they're made.

import { Race, newCtrl } from '../sim/race.js';
import { answerMoment } from '../sim/moments.js';
import { callPack } from '../sim/packCall.js';
import { ENGINE } from '../sim/engine.js';
import { okEasy } from '../sim/easyRace.js';
import { DIVISIONS, courseById } from '../data/courses.js';

/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {'y' | 'n' | 'up' | 'go'} Act an answer, yes or no; a call to the team */
/** One thing done before frame `at`: [at, what, value]. what: a control by its place in CTRL, 'l' the line steered to,
 * 'c' and 'h' a move or a climb given up, or an Act. @typedef {[number, number | string, (number | boolean | null)?]} Did */
/** @typedef {{ v: 1, e: number, q: 0 | 1, steps: string, did: Did[], t: number }} RunLog e: the engine (sim/engine.js); q: the race asks questions; t: the time */
/** A field, small enough to send: who is in it is an array of ENT's fields then ATH's, and `a` in RATE's order.
 * @typedef {{ c: string, temp: number, div: string, D: number, seed: number, rd: 0 | 1, sc: any, mn: string, fc?: any, wd?: any, far?: 1, ez?: any, me: number, tm: string[], tn: string[], R: any[][] }} RaceNote */

/** a frame of the race is a whole number of these to the second */
export const TICK = 2048;
/** the most one step may be, s */
const STEP = 0.1;
const CTRL = /** @type {(keyof import('../sim/types.js').Ctrl)[]} */ (Object.keys(newCtrl()));
const RATE = ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con'];
/** what of a runner the race goes by */
const ATH = ['id', 'first', 'last', 'sex', 'nation', 'tactic', 'hrd', 'spec', 'star'];
const ENT = ['tactic', 'bib', 'freshness', 'dayForm', 'packLeader'];
/** what a course may have of its own in a career and still be that course (its name, its crowd) */
const DRESS = new Set(['name', 'place', 'blurb', 'meets', 'stands', 'theme', 'temp', 'local']);

/** A frame's length in whole ticks: what is over goes to the next one. @param {number} dt @param {{ over: number }} k */
export function whole(dt, k) {
  const x = dt * TICK + k.over, n = Math.max(1, Math.round(x));
  k.over = Math.max(-1, Math.min(1, x - n));
  return n;
}
/** how many steps a frame of n ticks is run in @param {number} n */
export const stepsIn = (n) => Math.max(1, Math.ceil(n / TICK / STEP));

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** a number at the end of a list of letters: five bits a letter, the sixth says there's more @param {string[]} out @param {number} n */
function put(out, n) { while (n > 31) { out.push(ABC[32 | (n & 31)]); n >>>= 5; } out.push(ABC[n]); }
/** @param {string} s @returns {number[]} */
export function frames(s) {
  /** @type {number[]} */ const out = [];
  for (let i = 0, n = 0, by = 0; i < s.length; i++) {
    const k = ABC.indexOf(s[i]);
    if (k < 0) return [];
    n |= (k & 31) << by; by += 5;
    if (!(k & 32)) { out.push(n); n = 0; by = 0; } else if (by > 20) return [];
  }
  return out;
}

/** @param {any} x */
const plain = (x) => (x === undefined ? null : x);

/** Your run, written down as it goes. */
export class RunRecorder {
  /** @param {Race} race with one player, before the gun */
  constructor(race) {
    this.race = race; this.P = /** @type {Runner} */ (race.player);
    this.note = noteRace(race);
    this.ok = race.t === 0 && !!this.note;
    this.n = 0; this.q = race.moments;
    /** @type {string[]} */ this.steps = []; 
    /** @type {Did[]} */ this.did = [];
    /** @type {any[]} the controls as the race left them */ this.was = CTRL.map(() => null);
    this.lt = this.P.lt; this.cover = this.P.cover; this.hill = this.P.hillAtk;
    this.look();
    for (const [i, x] of Object.values(newCtrl()).entries()) this.was[i] = plain(x); // (what was set before the gun is noted too)
    /** @type {RunLog | null} */ this.log = null;
  }
  /** how things stand, once the race has run or an answer has been given */
  look() {
    const { P, was } = this, c = P.ctrl;
    if (!c) return;
    for (let i = 0; i < CTRL.length; i++) was[i] = plain(c[CTRL[i]]);
    this.lt = P.lt; this.cover = P.cover; this.hill = P.hillAtk;
  }
  /** what the player has changed since */
  changes() {
    const { P, was, did, n } = this, c = P.ctrl;
    if (!c) return;
    for (let i = 0; i < CTRL.length; i++) { const v = plain(c[CTRL[i]]); if (v !== was[i]) did.push([n, i, /** @type {any} */ (v)]); }
    if (P.lt !== this.lt) did.push([n, 'l', P.lt]);
    if (P.cover !== this.cover) did.push([n, 'c']);
    if (P.hillAtk !== this.hill) did.push([n, 'h']);
  }
  /** An answer or a call, noted and then made. @template T @param {Act} what @param {() => T} make @returns {T} */
  act(what, make) {
    if (!this.ok || this.log) return make();
    this.changes(); this.did.push([this.n, what]);
    const out = make();
    this.look();
    return out;
  }
  /** Before a frame of n ticks. @param {number} n */
  before(n) { if (this.ok && !this.log) { this.changes(); put(this.steps, n); this.n++; } }
  /** After it. */
  after() {
    if (!this.ok || this.log) return;
    if (this.P.time != null) this.log = { v: 1, e: ENGINE, q: this.q ? 1 : 0, steps: this.steps.join(''), did: this.did, t: this.P.time };
    else this.look();
  }
  /** run on by the computer: no longer the player's */
  drop() { if (!this.log) this.ok = false; }
}

/** The race as sent, or null: one that can't be made again from that. @param {Race} race @returns {RaceNote | null} */
export function noteRace(race) {
  const { cfg } = race, C = /** @type {any} */ (cfg.course), base = /** @type {any} */ (courseById(C.id)), P = race.player;
  if (!P || !base || race.humans.length !== 1 || race.online || race.league || race.relay || race.cuts) return null;
  for (const k of new Set([...Object.keys(C), ...Object.keys(base)])) if (!DRESS.has(k) && C[k] !== base[k] && JSON.stringify(C[k]) !== JSON.stringify(base[k])) return null;
  const teams = /** @type {Record<string, any>} */ (cfg.teams ?? {}), tm = Object.keys(teams);
  const R = cfg.entrants.map((e, i) => {
    const a = /** @type {any} */ (e.ath), x = /** @type {any} */ (e);
    return [tm.indexOf(e.teamId), +(race.runners[i].csPen ?? 0), RATE.map((k) => a.a[k]), ...ENT.map((k) => plain(x[k])), ...ATH.map((k) => plain(a[k]))];
  });
  if (R.some((r) => r[0] < 0)) return null;
  return { c: C.id, temp: C.temp, div: cfg.divKey, D: cfg.distance, seed: race.seed, rd: cfg.raceDay ? 1 : 0, sc: cfg.scoring ?? null, mn: cfg.meetName ?? '',
    ...(cfg.forecast ? { fc: cfg.forecast } : {}), ...(cfg.wind ? { wd: cfg.wind } : {}), ...(cfg.far ? { far: 1 } : {}), ...(cfg.easy ? { ez: cfg.easy } : {}), me: P.idx, tm, tn: tm.map((k) => String(teams[k]?.name ?? '')), R };
}
/** The race made again. @param {RaceNote} o @param {boolean} [asks] @returns {Race} */
export function raceFrom(o, asks = false) {
  const base = /** @type {Course} */ (courseById(o.c));
  const teams = Object.fromEntries(o.tm.map((id, i) => [id, { id, name: o.tn[i], colors: ['#888888', '#ffffff'] }]));
  const entrants = o.R.map((r) => {
    /** @type {any} */ const e = { teamId: o.tm[r[0]] }, /** @type {any} */ ath = { a: Object.fromEntries(RATE.map((k, i) => [k, r[2][i]])) };
    ENT.forEach((k, i) => { if (r[3 + i] != null) e[k] = r[3 + i]; });
    ATH.forEach((k, i) => { if (r[3 + ENT.length + i] != null) ath[k] = r[3 + ENT.length + i]; });
    return { ...e, ath };
  });
  const race = new Race(/** @type {any} */ ({ course: base.temp === o.temp ? base : { ...base, temp: o.temp }, divKey: o.div, distance: o.D, entrants, teams,
    playerIds: [entrants[o.me].ath.id], meetName: o.mn, seed: o.seed, ...(o.sc ? { scoring: o.sc } : {}), ...(o.rd ? { raceDay: true } : {}),
    ...(o.fc ? { forecast: o.fc } : {}), ...(o.wd ? { wind: o.wd } : {}), ...(o.far ? { far: true } : {}), ...(o.ez ? { easy: o.ez } : {}) }));
  o.R.forEach((r, i) => { if (r[1]) race.runners[i].csPen = r[1]; });
  race.moments = asks;
  return race;
}

/** One thing done, done again. @param {Race} race @param {Runner} P @param {Did} d */
function redo(race, P, [, what, v]) {
  const c = /** @type {any} */ (P.ctrl);
  if (typeof what === 'number') c[CTRL[what]] = v ?? undefined;
  else if (what === 'l') P.lt = Number(v);
  else if (what === 'c') P.cover = null;
  else if (what === 'h') P.hillAtk = null;
  else if (what === 'y' || what === 'n') answerMoment(race, P, what === 'y');
  else callPack(race, P, what === 'up' ? 'up' : 'go');
}
/**
 * The run again, a frame at a time (so a page can do it a little at once). Gives the time, or null when it never got
 * to the line. @param {Race} race made by raceFrom @param {RunLog} log @returns {Generator<undefined, number | null>}
 */
export function* rerunSteps(race, log) {
  const P = /** @type {Runner} */ (race.player), fr = frames(log.steps);
  let k = 0;
  for (let i = 0; i < fr.length && P.time == null; i++) {
    for (; k < log.did.length && log.did[k][0] <= i; k++) redo(race, P, log.did[k]);
    const n = stepsIn(fr[i]), dt = fr[i] / TICK / n;
    for (let j = 0; j < n && !race.done; j++) race.step(dt);
    yield;
  }
  return P.time;
}
/** the same at one go @param {Race} race @param {RunLog} log */
export function rerun(race, log) { const g = rerunSteps(race, log); for (;;) { const x = g.next(); if (x.done) return x.value; } }

// --- what came from someone else ---------------------------------------------------------------
/** @param {unknown} x @param {number} a @param {number} b @returns {x is number} */
const num = (x, a, b) => typeof x === 'number' && x >= a && x <= b;
/** @param {unknown} x @param {number} n */
const str = (x, n) => typeof x === 'string' && x.length <= n;
/** @param {unknown} x @param {number} [deep] numbers, short words, and lists and objects of them, no more @returns {boolean} */
function tame(x, deep = 4) {
  if (x == null || typeof x === 'boolean') return true;
  if (typeof x === 'number') return Number.isFinite(x) && Math.abs(x) < 1e6;
  if (typeof x === 'string') return x.length <= 40;
  const v = Object.entries(/** @type {object} */ (x));
  return deep > 0 && v.length <= 40 && v.every(([k, y]) => k !== '__proto__' && tame(y, deep - 1));
}
/** the most a day's wind is, m/s, and the most a warm-up or a teammate's lift is worth */
const GALE = 14, LIFTED = -0.03;
/** @param {any} r @param {number} nt @param {string} sex */
function okRunner(r, nt, sex) {
  if (!Array.isArray(r) || r.length !== 3 + ENT.length + ATH.length) return false;
  const [tm, pen, a, tac, bib, fresh, form, pack, id, first, last, sx, nation, tactic, hrd, spec, star] = r;
  const style = (/** @type {unknown} */ x) => x == null || ['front', 'pack', 'even', 'kick'].includes(String(x));
  return Number.isInteger(tm) && num(tm, 0, nt - 1) && num(pen, LIFTED, 0.5) && Array.isArray(a) && a.length === RATE.length && a.every((x) => num(x, 1, 99))
    && style(tac) && style(tactic) && (bib == null || num(bib, 0, 1e5)) && (fresh == null || num(fresh, -0.2, 0.03)) && (form == null || num(form, -0.1, 0.05))
    && (pack == null || str(pack, 40)) && str(id, 40) && str(first, 40) && str(last, 40) && sx === sex && (nation == null || str(nation, 40))
    && (hrd == null || num(hrd, 0, 99)) && tame(spec, 2) && tame(star, 2);
}
/** @param {any} w */
const okWind = (w) => w == null || (tame(w) && num(w.speed ?? w.v ?? 0, 0, GALE));
/** Is it a race the game could have made? @param {any} o @param {(id: string) => boolean} [made] whether a course somebody made may be run on: by itself, none
 * @returns {o is RaceNote} */
export function okRace(o, made = () => false) {
  const own = !!o && str(o.c, 30) && o.c.startsWith('own_'), there = own ? made(o.c) : !!o && str(o.c, 30) && !!courseById(o.c), div = o && Object.hasOwn(DIVISIONS, String(o.div)) ? DIVISIONS[/** @type {'hsB'} */ (o.div)] : null;
  if (!there || !div || !num(o.temp, -25, 45) || !num(o.D, 400, 20000) || !Number.isInteger(o.seed) || !str(o.mn, 80) || !tame(o.sc, 1)) return false;
  if (!Array.isArray(o.tm) || !Array.isArray(o.tn) || o.tm.length !== o.tn.length || o.tm.length > 120 || ![...o.tm, ...o.tn].every((x) => str(x, 60) && x !== '__proto__')) return false;
  if (!Array.isArray(o.R) || o.R.length < 2 || o.R.length > 300 || !o.R.every((/** @type {any} */ r) => okRunner(r, o.tm.length, div.sex))) return false;
  if (new Set(o.R.map((/** @type {any[]} */ r) => r[3 + ENT.length])).size !== o.R.length) return false;
  return Number.isInteger(o.me) && num(o.me, 0, o.R.length - 1) && tame(o.fc) && okWind(o.fc?.wind) && okWind(o.wd) && okEasy(o.ez);
}
/** steps a run may take: a long race at 1× on a fast screen */
const MOST = 250e3;
/** @param {any} l @returns {l is RunLog} */
export function okLog(l) {
  if (l?.v !== 1 || !Number.isInteger(l.e) || !num(l.t, 40, 7200) || !str(l.steps, 6e5) || !Array.isArray(l.did) || l.did.length > 2e4) return false;
  const fr = frames(l.steps);
  let n = 0, at = 0;
  for (const x of fr) { if (x < 1 || x > 4 * TICK) return false; n += stepsIn(x); }
  if (!fr.length || n > MOST) return false;
  for (const d of l.did) {
    if (!Array.isArray(d) || d.length > 3 || !Number.isInteger(d[0]) || d[0] < at) return false;
    at = d[0];
    if (!okDid(d)) return false;
  }
  return true;
}
/** @param {any[]} d */
function okDid([, w, v]) {
  if (typeof w === 'string') return w === 'l' ? num(v, -50, 200) : ['c', 'h', 'y', 'n', 'up', 'go'].includes(w);
  const k = CTRL[w];
  if (!k) return false;
  if (k === 'effort') return num(v, 0.7, 1.4);
  if (k === 'base') return v == null || num(v, 0.5, 1.6);
  return v == null || typeof v === 'boolean' || (k === 'steer' && num(v, -1, 1));
}
