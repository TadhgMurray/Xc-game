// Course ratings and performance ratings.
//
// Times on different cross country courses, in different conditions, can't be compared.
// This module turns them into something that can.
//
// - A **course rating**: how much slower a course runs than a flat, firm 400 m track,
//   measured with the race engine's own cost model (js/sim/race.js). A reference runner
//   runs the course at an even effort, meter by meter, paying for grade, surface, the
//   course's usual mud and the hay bales and water, and gaining on the inside of the
//   bends; then runs a standard track at the same effort. The ratio is the course factor.
//   For a 15:00 5K runner it reads as seconds per 5 km.
// - A **conditions** adjustment for the day: heat, wind, and ground heavier or firmer
//   than usual, measured the same way against the course on a cool, still, usual day.
// - A **performance rating** for any finishing time. The time, the course and the day
//   give the ability that would run it, on the critical-speed model every runner in a
//   race uses (js/sim/athlete.js). That ability gives the flat-track time the run was
//   worth, and the points.
//
// The points are World Athletics scoring-table points for the men's 5000 m, applied to
// the flat-track 5000 m the performance is worth:
//   points = 0.002778 × (1440 − t)², t in seconds (WA scoring tables, 2025 edition)
// A woman's performance is put on the men's scale with the game's 12% gap first (the
// man of the same ability), so the same rating means the same level for anyone. 1000
// points is a 14:00 5000 m for a man (15:54 for a woman), 800 is 15:03, 600 is 16:15,
// 400 is 17:40 and 200 is 19:32.

import { Track, gradeFactor } from './race.js';
import { routed } from './route.js';
import { buildPlan } from './plan.js';
import { physiology, trackPhysiology } from './athlete.js';
import { courseById, DIVISIONS, eventName } from '../data/courses.js';
import { altitudeCS } from '../data/oval.js';
import { isSteeple, evMeters, kindOf } from '../data/events.js';
import { clamp, lerp, smooth, fmtTime } from '../util.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Wind} Wind */
/** @typedef {import('./types.js').Sex} Sex */
/** @typedef {import('./types.js').Division} Division */
/** @typedef {import('./race.js').Race} Race */
/**
 * The course at a distance as the engine builds it, meter by meter: grade, the track's own
 * surface cost, ordinary mud, obstacles and the racing line; and the work tables made from it.
 * @typedef {{ course: Course, D: number, plan: import('./plan.js').Plan, g: Float32Array, ground: Float32Array,
 *   mud: Float32Array, obst: Float32Array, line: Float32Array, tabs: Map<string, Tab>, venue?: number }} Profile
 */
/** @typedef {{ f: number, speed: number, to: number }} WindAt the wind from a fraction of the race on */
/**
 * A race day: the temperature, the ground when it isn't the usual, the wind, the cost of rain
 * or snow falling, and the wind through the race when it changed.
 * @typedef {{ temp: number, mud: Float32Array|null, wind: Wind|null, wx?: number, winds?: WindAt[], heat?: number, zero?: number }} Day (heat: what the heat costs, where it
 *   isn't by the temperature alone, zero: what makes a track's average day cost nothing, in wx: trackDay.js)
 */
/** @typedef {{ base: number[], day: number[], wind: Float32Array|null, heat: number, wx: number }} Tab */
/**
 * @typedef {{ noGrade?: boolean, noMud?: boolean, noObst?: boolean, noLine?: boolean, noGround?: boolean,
 *   mud?: Float32Array|null, heat?: number, wind?: Float32Array|null }} WorkOpts
 */

// a race starts warm above this; below it, temperature costs nothing (as in Track)
const COOL = 18;
// Sitting in a pack takes most of the wind away; over a race a runner pays about this
// share of the solo cost (calibrated against simulated races; checked in tests/rating.test.js).
const WIND_SHARE = 0.5;
// Real races against the even-effort model. The engine's runners don't run even
// efforts: they go out with the start, cover moves, kick, and pay for it more the longer
// the race (and more over the country, where the ground cuts up and packs bunch). Measured
// from simulated fields at every level: time per km of race beyond 5 km on the track
// (5.6 km over the country). Calibrated so the same runner rates the same in a 1500, a
// 10,000 and a 10K cross country race (checked in tests/rating.test.js).
const SIM_TRACK = 0.0009, SIM_XC = 0.0023;
/** @param {boolean} track @param {number} D */
function simK(track, D) {
  if (track) return 1 + SIM_TRACK * (clamp(D, 800, 15000) / 1000 - 5);
  return 1 + SIM_XC * (clamp(D, 1000, 15000) / 1000 - 5.6);
}
// the standard track: a 400 m oval in cool, still air, run on the curb
const STD_TRACK = 'hayward';
// WA scoring tables, men's 5000 m: points = A (B − t)²
const WA_A = 0.002778, WA_B = 1440;
// the reference runner for a course rating runs 15:00 for 5000 m on the track
export const REF5K = 900;
// abilities tabulated for each course (the game's ratings run 20-99; times invert outside it)
const XS = Array.from({ length: 23 }, (_, i) => -60 + i * 10);

// --- the reference runner ---------------------------------------------------------------
/**
 * A runner of ability x: endurance x and the other ratings where a typical runner of that
 * endurance has them (as makeAthlete scatters them).
 * @param {number} x @param {Sex} sex
 */
const refAth = (x, sex) =>
    ({ sex, a: { end: x, spd: x - 4, hil: x - 3, mud: x - 6, kck: x - 5, iq: x - 8, con: x - 6 } });

// --- the course, meter by meter --------------------------------------------------------
/** @type {Map<string, Profile>} */
const cache = new Map();

/**
 * Where an average runner in the pack runs across the course, as the race AI chooses it: the
 * middle of the pack's spread, pulled to the inside of bends. On the track, the curb.
 * @param {Track} tr @param {number} i
 */
function lineAt(tr, i) {
  const w = tr.width[i], wa = Math.min(w, tr.wAhead[i]);
  if (tr.course.track) return tr.lineFactor(i, 0.75 - w / 2);
  const lo = (w - wa) / 2 + 0.35, hi = Math.max(lo, (w + wa) / 2 - 0.35);
  const span = Math.min(wa - 0.8, lerp(wa - 0.8, 2.5 + wa * 0.22, smooth(clamp(i / 700, 0, 1))));
  let lt = lo + 0.1 + 0.5 * Math.max(0, span);
  const bend = tr.bendAhead[i];
  if (Math.abs(bend) > 0.003 && i > 200) {
    lt = lerp(lt, bend > 0 ? lo + 0.3 : hi - 0.3, clamp((Math.abs(bend) - 0.003) * 90, 0, 1) * 0.55);
  }
  return tr.lineFactor(i, clamp(lt, lo, hi) - w / 2);
}

/** @param {Course} course @param {number} D */
const newTrack = (course, D) => new Track(course, D, { startWidth: course.track ? course.s[0][4] : 50 });

/**
 * The course at distance D as the race engine builds it: grade, surface, the ground the field
 * leaves on an ordinary day, obstacles and the racing line.
 * @param {Course} course @param {number} dist
 */
function profile(course, dist) { return whole(profileSteps(course, dist)); }
/** the same a piece at a time @param {Course} course @param {number} dist @returns {Generator<void, Profile>} */
function* profileSteps(course, dist) {
  course = routed(course, dist);
  const D = Math.round(dist), key = `${course.id}|${course.lap}|${course.mud}|${course.weather}|${D}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const tr = newTrack(course, D);
  yield;
  const plan = buildPlan(course, tr), N = tr.D;
  yield;
  tr.setBends(plan);
  /** @type {Profile} */
  const p = {
    course, D: N, plan, g: Float32Array.from(tr.grade.subarray(0, N)),
    ground: Float32Array.from(tr.tcost.subarray(0, N)), mud: new Float32Array(N),
    obst: Float32Array.from(tr.obst.subarray(0, N)), line: new Float32Array(N), tabs: new Map(),
  };
  for (let i = 0; i < N; i++) {
    // the engine starts the ground a little firmer and lets the field cut it up
    // (Track.churn); on average a runner meets it about this heavy
    p.mud[i] = Math.min(1, tr.mudness[i] + tr.churnCap[i] * 0.45);
    p.line[i] = lineAt(tr, i);
  }
  cache.set(key, p);
  return p;
}

/**
 * Equivalent meters of flat-track work over the race for a runner of ability x, with parts of
 * the cost switched off (to see what each part is worth).
 * @param {Profile} p @param {number} x @param {WorkOpts} o @returns {number}
 */
function work(p, x, { noGrade, noMud, noObst, noLine, noGround, mud = null, heat = 1, wind = null } = {}) {
  const { upK, downK, mudK } = physiology(refAth(x, 'M'));
  const M = mud ?? p.mud, g0 = p.ground[0];
  let E = 0;
  for (let i = 0; i < p.D; i++) {
    E += (noGrade ? 1 : gradeFactor(p.g[i], upK, downK)) * (noGround ? g0 : p.ground[i]) * (noMud ? 1 : 1 + M[i] * mudK)
      * (noObst ? 1 : p.obst[i]) * (noLine ? 1 : p.line[i]) * (wind ? wind[i] : 1);
  }
  return E * heat * venueOf(p);
}

// Indoors the race costs more than the meters show: tight turns, crowded racing on a 200 m
// lap and, at Albuquerque, thin air. The factor is what the engine measures for the same
// fields against a 400 m track (banked about 1.1% slower, flat about 1.7%; altitude costs
// more the longer the race), so an indoor time rates like the outdoor time it equals.
const ALT_W = [[1609, 0.06], [3000, 0.38], [5000, 0.54]];
/** How much of the thin air's cost a race of D meters pays. @param {number} D */
function altWeight(D) {
  const i = ALT_W.findIndex(([d]) => d >= D);
  if (i === 0) return ALT_W[0][1];
  if (i < 0) return ALT_W[ALT_W.length - 1][1];
  return lerp(ALT_W[i - 1][1], ALT_W[i][1], (D - ALT_W[i - 1][0]) / (ALT_W[i][0] - ALT_W[i - 1][0]));
}
/** @param {Profile} p @returns {number} */
function venueOf(p) {
  if (p.venue != null) return p.venue;
  const c = p.course;
  p.venue = 1;
  if (!c.indoor) return 1;
  const raw = work(p, refX()) / (stdPerM(p.D) * p.D);
  const T = 1 + ((c.oval?.bank ?? 0) >= 5 ? 0.011 : 0.017) + (1 - altitudeCS(c.alt)) * altWeight(p.D);
  return (p.venue = T / raw);
}

// the standard track's work per meter (the curb line on the bends included)
// at distance D: a 1500 starts part-way around, so its share of bends differs a little,
// and any track's own event rates as itself on a cool, still day
/** @type {Map<number, number>} */
const trackPerM = new Map();
/** @param {number} dist @returns {number} */
function stdPerM(dist) {
  const D = Math.round(dist), hit = trackPerM.get(D);
  if (hit != null) return hit;
  const p = profile(theCourse(STD_TRACK), D), v = work(p, 60) / p.D;
  trackPerM.set(D, v);
  return v;
}

// --- conditions on the day ----------------------------------------------------------------
/** As Track does. @param {number} temp */
const heatOf = (temp) => (temp > COOL ? 1 + (temp - COOL) * 0.004 : 1);
/**
 * The solo cost of the wind along the course, as Track.setWind works it out, then the share
 * a runner pays over a race.
 * @param {Profile} p @param {Course} course @param {Wind|null|undefined} wind
 */
function windOf(p, course, wind) {
  if (!wind || !(wind.speed >= 0.2)) return null;
  const tr = newTrack(course, p.D);
  const before = Float32Array.from(tr.tcost);
  tr.setWind(p.plan, wind);
  const w = new Float32Array(p.D);
  for (let i = 0; i < p.D; i++) w[i] = 1 + (tr.tcost[i] / before[i] - 1) * WIND_SHARE;
  return w;
}

/**
 * A wind that changed during the race (weather.js): each meter gets the wind that was blowing
 * when the field got there, by the leader's fraction run.
 * @param {Profile} p @param {Course} course @param {WindAt[]} winds
 */
function windSeq(p, course, winds) {
  const arrs = winds.map((w) => windOf(p, course, w));
  if (arrs.every((a) => !a)) return null;
  const out = new Float32Array(p.D);
  for (let i = 0, j = 0; i < p.D; i++) {
    while (j + 1 < winds.length && winds[j + 1].f <= i / p.D) j++;
    const a = arrs[j];
    out[i] = a ? a[i] : 1;
  }
  return out;
}

/**
 * The ground through the race, as Track.churn and Track.mudAt leave it: rain over the race
 * soaks the ground (weather.js), so rate on its average wetness.
 * @param {Race} race @param {number} N @param {{ t: number, wet: number }|null} A
 */
function groundOf(race, N, A) {
  const tr = race.track, mud0 = tr.mud0 ?? tr.mudness, wet = A ? A.wet / A.t : 0;
  const churn = Math.min(1, 0.45 * (wet > 0 ? (1 + 0.8 * wet) * (1 + 1.5 * wet) : 1));
  const mud = new Float32Array(N);
  for (let i = 0; i < N; i++) mud[i] = clamp(Math.min(1, mud0[i] + tr.churnCap[i] * churn) + (A ?
      tr.soak[i] * wet : 0), 0, 1.25);
  return mud;
}
/** The wind through the race, where it changed. @param {Race} race */
function windsOf(race) {
  /** @type {WindAt[]} */
  const winds = [];
  for (const h of race.weather?.hist ?? []) {
    const l = winds.at(-1);
    if (l && Math.abs(h.wind - l.speed) <= 0.15 && Math.abs(h.to - l.to) <= 0.08) continue;
    winds.push({ f: h.f, speed: +h.wind.toFixed(2), to: +h.to.toFixed(3) });
  }
  return winds;
}

/**
 * What the day was like in a race, read from its own track and wind: temperature, the ground
 * at the gun (if it isn't the course's usual), the wind.
 * @param {Race} race @returns {Day}
 */
export function raceDay(race) {
  const tr = race.track, p = profile(race.course, race.D), acc = race.weather?.acc;
  const A = acc && acc.t > 0 ? acc : null;
  const mud = groundOf(race, p.D, A);
  let usual = true;
  for (let i = 0; i < p.D && usual; i++) if (Math.abs(mud[i] - p.mud[i]) > 1e-3) usual = false;
  const heat = A ? A.heat / A.t : tr.heat;
  const W = race.course.track ? race.weather : null, share = W?.hot ?? 1;
  let temp = heat > 1 ? COOL + (heat - 1) / 0.004 : Math.min(COOL, race.course.temp);
  // (on a track in its weather the heat costs by the distance, and helps the short races)
  if (W) temp = share && heat !== 1 ? COOL + (heat - 1) / (0.004 * share) : W.temp;
  const wx = A ? +(A.wx / A.t).toFixed(4) : 1; // the running cost of rain or snow falling
  const winds = windsOf(race), w = race.wind;
  return {
    temp: Math.round(temp * 10) / 10, mud: usual ? null : mud, wind: w.speed >= 0.2 ?
        { speed: w.speed, to: w.to } : null,
    ...(W ? { heat, zero: W.zero } : {}), ...(wx > 1.0005 || (W && wx < 0.9995) ? { wx } : {}), ...(winds.length > 1 ? { winds } : {}),
  };
}
/**
 * A day as the course usually has it: its own temperature, its usual ground, no wind known.
 * @param {Course} course @returns {Day}
 */
export const usualDay = (course) => ({ temp: course.temp, mud: null, wind: null });

/** the keys of days asked for before: a day is never changed once made, and its mud, summed for each runner rated, was most of rating a field
 * @type {WeakMap<Day, string>} */
const dayKeys = new WeakMap();
/** A day's key in a course's tables. @param {Day} day */
function dayKey(day) {
  let k = dayKeys.get(day);
  if (k === undefined) dayKeys.set(day, k = keyOf(day));
  return k;
}
/** @param {Day} day */
function keyOf(day) {
  const winds = day.winds ? day.winds.map((w) => `${w.f.toFixed(2)}:${w.speed},${w.to}`).join(';') : '';
  const wind = day.wind ? day.wind.speed.toFixed(2) + ',' + day.wind.to.toFixed(3) : '-';
  const mud = day.mud ? 'm' + day.mud.reduce((s, v) => s + v, 0).toFixed(2) : '-';
  return `${winds}|${day.wx ?? 1}|${day.temp}|${day.heat ?? ''}|${wind}|${mud}`;
}
/** a generator run to its end @template T @param {Generator<unknown, T>} g @returns {T} */
function whole(g) {
  let r = g.next();
  while (!r.done) r = g.next();
  return r.value;
}
/**
 * Work over the race at each tabulated ability, on the usual day and on this day.
 * @param {Profile} p @param {Course} course @param {Day|null} day
 */
const table = (p, course, day) => whole(tableSteps(p, course, day));
/** the same, an ability a step @param {Profile} p @param {Course} course @param {Day|null} day @returns {Generator<void, Tab>} */
function* tableSteps(p, course, day) {
  const key = day ? dayKey(day) : 'base', hit = p.tabs.get(key);
  if (hit) return hit;
  let wind = null;
  if (day) wind = day.winds ? windSeq(p, course, day.winds) : windOf(p, course, day.wind);
  const base = /** @type {number[]} */ ([]), heat = day ? day.heat ?? heatOf(day.temp) : 1, wx = day?.wx ?? 1;
  for (const x of XS) { base.push(work(p, x)); yield; }
  const dayT = day ? /** @type {number[]} */ ([]) : base;
  if (day) for (const x of XS) { dayT.push(work(p, x, { mud: day.mud, heat: heat * wx, wind })); yield; }
  /** @type {Tab} */
  const t = { base, day: dayT, wind, heat, wx };
  if (p.tabs.size > 40) p.tabs.clear();
  p.tabs.set(key, t);
  return t;
}
/** @param {number[]} arr @param {number} x */
function interp(arr, x) {
  const f = clamp((x - XS[0]) / 10, 0, XS.length - 1.001), i = Math.floor(f);
  return lerp(arr[i], arr[i + 1], f - i);
}

// --- course rating ---------------------------------------------------------------------
/** @type {number|null} the ability that runs 15:00 for 5000 m on the track */
let X15 = null;
/** @returns {number} */
const refX = () => (X15 ??= abilityFor(REF5K, 'M', stdPerM(5000) * 5000, true, 5000));
/** @param {Course|string} c */
const theCourse = (c) => (typeof c === 'string' ? /** @type {Course} */ (courseById(c)) : c);

/**
 * How hard a course is at a distance, for the reference runner: its factor against the
 * standard track (1.04 is 4% slower), that in seconds per 5 km at 15:00 pace, and where it
 * comes from (hills, the surface, mud, obstacles, the bends).
 * @param {Course|string} c @param {number} D
 */
export function courseRating(c, D) {
  const course = theCourse(c), p = profile(course, D), base = stdPerM(p.D) * p.D, x = refX();
  const E = work(p, x), k = E / base;
  /** @type {Partial<Record<keyof typeof PART_LABEL, number>>} */
  const parts = {};
  if (!course.track) {
    /** @param {WorkOpts} o how much faster it would be without it */
    const part = (o) => (E - work(p, x, o)) / base;
    const hills = (parts.hills = part({ noGrade: true })), mud = (parts.mud = part({ noMud: true }));
    const obstacles = (parts.obstacles = part({ noObst: true })), bends = (parts.bends = part({ noLine: true }));
    parts.surface = k - 1 - hills - mud - obstacles - bends; // grass and trail against a track
  }
  return { k, sec5k: Math.round((k - 1) * REF5K) || 0, pct: (k - 1) * 100, parts, D: p.D };
}

/**
 * courseRating(), a piece at a time, for a page that is to stay live meanwhile.
 * @param {Course|string} c @param {number} D @returns {Generator<void, ReturnType<typeof courseRating>>}
 */
export function* courseRatingSteps(c, D) {
  yield* profileSteps(theCourse(STD_TRACK), 5000);
  yield* profileSteps(theCourse(STD_TRACK), (yield* profileSteps(theCourse(c), D)).D);
  yield;
  return courseRating(c, D);
}

/**
 * What a start sheet asks of a course and its day (courseRating, conditions), worked out a piece at a time and kept.
 * @param {Course} c @param {number} D @param {Day} day @returns {Generator<void, void>}
 */
export function* ratingSteps(c, D, day) {
  yield* courseRatingSteps(c, D);
  yield;
  yield* tableSteps(profile(c, D), c, day);
}

/**
 * The day against the course on a cool, still, ordinary day, for the reference runner: the
 * factor (1.02 is 2% slower) and its parts.
 * @param {Course|string} c @param {number} D @param {Day|null} day
 */
export function conditions(c, D, day) {
  const course = theCourse(c), p = profile(course, D), x = refX(), t = table(p, course, day);
  const E0 = interp(t.base, x);
  const parts = {
    heat: t.heat - 1,
    rain: t.wx / (day?.zero ?? 1) - 1,
    wind: t.wind ? work(p, x, { wind: t.wind }) / E0 - 1 : 0,
    mud: day?.mud ? work(p, x, { mud: day.mud }) / E0 - 1 : 0,
  };
  return { k: interp(t.day, x) / E0, parts, sec5k: Math.round((interp(t.day, x) / E0 - 1) * REF5K) };
}

// --- ability, times and points -------------------------------------------------------
/**
 * Even-effort time for a runner of ability x over E equivalent meters, on the track or not
 * (track, D: the event), with a division's own track calibration. Critical speed drifts down
 * through a race (ph.drift per minute), and the anaerobic tank W′ pays for the rest:
 * E − W′ = cs (T − drift T² / 120).
 * @param {number} x @param {Sex} sex @param {number} E @param {{ track: boolean, D: number, div: Division|null, far?: boolean }} o far: as the race had it (trackPhysiology)
 */
function modelTime(x, sex, E, { track, D, div, far }) {
  const ath = refAth(x, sex), ph = physiology(ath);
  if (track) trackPhysiology(ph, ath, div, far ? D : 0); // as Race.makeRunner does on a track
  const cs = ph.cs, a = (cs * ph.drift) / 120, rhs = Math.max(1, E - ph.dprime);
  const disc = cs * cs - 4 * a * rhs;
  const T = disc > 0 && a > 0 ? (cs - Math.sqrt(disc)) / (2 * a) : rhs / cs;
  return T * simK(track, D);
}

/**
 * The ability that runs time T, with E(x) the work over the race for ability x.
 * @param {number} T @param {Sex} sex @param {number|((x: number) => number)} E @param {boolean} track @param {number} D
 * @param {Division|null} [div] @param {boolean} [far]
 */
// eslint-disable-next-line max-params -- the event's own arguments, passed through
function abilityFor(T, sex, E, track, D, div = null, far = false) {
  const Ef = typeof E === 'function' ? E : () => E, o = { track, D, div, far };
  let lo = -150, hi = 250;
  for (let it = 0; it < 50; it++) {
    const m = (lo + hi) / 2;
    if (modelTime(m, sex, Ef(m), o) > T) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/** @param {number} x @param {Sex} sex @param {number} D @param {Division|null} [div] @param {boolean} [far] */
export const flatTrackTime = (x, sex, D, div = null, far = false) => modelTime(x, sex, stdPerM(D) * D, { track: true, D, div, far });
/** @param {number} t5 */
export const waPoints = (t5) => Math.round(WA_A * Math.max(0, WA_B - t5) ** 2);
/** The flat-track 5000 m (men's) a number of points is worth. @param {number} pts */
export const pointsTo5k = (pts) => WA_B - Math.sqrt(Math.max(0, pts) / WA_A);

/**
 * The track event a performance is shown against: the race's own event on a track, and for
 * cross country 5000 m, or 10,000 m for races of 7.5 km and up.
 * @param {number} D @param {boolean} track
 */
function equivEvent(D, track) {
  if (track) return Math.round(D);
  return D >= 7500 ? 10000 : 5000;
}

// A steeplechase is a flat race plus the barriers: the same field runs it about 6.9% slower
// than a flat race of the same distance (men; 5.8% for women, over their lower barriers),
// measured in the engine and close to the real world records (7:52 against 7:20 for men).
const STEEPLE_K = { M: 1.069, F: 1.058 };
// The 800 is run in lanes, with a fast first lap and a fade: the same field runs it slower
// than the even-effort model says, so an 800 time is scaled before it is rated (measured
// in the engine against the same fields' 1500 m ratings). The indoor 1000 is raced the same
// way, and scaled the same way (measured against the same fields' 800 and mile ratings).
const K800 = { M: 1.085, F: 1.048 };
const K1000 = { M: 1.054, F: 1.028 };
/**
 * @typedef {{ course: Course|string|null|undefined, D: number, sex?: Sex, day?: Day|null, ev?: number,
 *   div?: import('./types.js').DivKey|null, far?: boolean }} RateOpts far: the race had it (RaceConfig)
 */
/**
 * pts: the rating; t5: the flat-track 5000 m it is worth (the runner's own sex); flat: the
 * flat-track time for event `ev`; k: the course factor and day: the conditions factor, both
 * at this runner's ability.
 * @typedef {{ pts: number, t5: number, flat: number, ev: number, k: number, day: number }} Rating
 */
/**
 * Rate a finishing time. `day` from raceDay() (or omitted for the course's usual conditions).
 * @param {number} time @param {RateOpts} o @returns {Rating|null}
 */
export function rate(time, o) {
  const course = o.course == null ? null : theCourse(o.course);
  if (!course || !(time > 0) || !isFinite(time) || !(o.D > 0)) return null;
  if (course.track && (kindOf(o.ev ?? 0) || kindOf(o.D))) return null; // (a sprint, a jump or a throw says nothing of a 5000 m)
  const sex = o.sex ?? 'M', K = course.track ? eventK(o.D, o.ev, sex) : null;
  if (K) {
    const r = rate(time / K.k, { ...o, course, D: K.D, ev: 0, ...(isSteeple(o.ev ?? o.D) ? { far: false } : {}) }); // (the steeplechase is set by itself)
    return r && { ...r, flat: +(r.flat * K.k).toFixed(1), ev: K.ev ?? r.ev };
  }
  const div = o.div ? DIVISIONS[o.div] : null; // a division's own track calibration (the pro women)
  return rateFlat(time, course, o.D, { sex, day: o.day === undefined ? usualDay(course) : o.day, div, far: !!o.far && !!course.track });
}
/**
 * A track event raced unlike a flat even effort: a steeplechase, or an 800 or 1000 (unless
 * ev is 0, the flat race the time is scaled to).
 * @param {number} D @param {number|undefined} evCode @param {Sex} sex
 * @returns {{ k: number, D: number, ev?: number }|null}
 */
function eventK(D, evCode, sex) {
  const s = sex === 'F' ? 'F' : 'M', sc = evCode ?? D;
  if (isSteeple(sc)) return { k: STEEPLE_K[s], D: evMeters(sc), ev: sc };
  const d = Math.round(D);
  if ((d === 800 || d === 1000) && evCode !== 0) return { k: (d === 800 ? K800 : K1000)[s], D };
  return null;
}
/**
 * A flat race: the ability the time is worth on the day, then the flat-track times and points.
 * @param {number} time @param {Course} course @param {number} D
 * @param {{ sex: Sex, day: Day|null, div: Division|null, far: boolean }} o
 * @returns {Rating}
 */
function rateFlat(time, course, D, { sex, day, div, far }) {
  const p = profile(course, D), t = table(p, course, day), trk = !!course.track;
  const x = abilityFor(time, sex, (m) => interp(t.day, m), trk, p.D, div, far);
  const t5 = flatTrackTime(x, sex, 5000, div, far);
  const t5m = sex === 'F' ? flatTrackTime(x, 'M', 5000) : t5;
  const ev = equivEvent(p.D, trk);
  const flat = ev === 5000 ? t5 : flatTrackTime(x, sex, ev, div, far);
  const E0 = interp(t.base, x);
  return {
    pts: waPoints(t5m), t5: +t5.toFixed(1), flat: +flat.toFixed(1), ev, k: +(E0 / (stdPerM(p.D) * p.D)).toFixed(4),
    day: +(interp(t.day, x) / E0).toFixed(4),
  };
}

/** Ratings for every finisher in a race, with the course and the day. @param {Race|null|undefined} race */
export const rateRace = (race) => whole(rateRaceSteps(race));
/** the same a piece at a time (ui/runOut.js: with the race's results it held a slow phone up for half a second)
 * @param {Race|null|undefined} race */
export function* rateRaceSteps(race) {
  if (!race || race.relay || !race.finishers.length) return null;
  yield* profileSteps(theCourse(STD_TRACK), 5000);
  const p = yield* profileSteps(race.course, race.D);
  yield* profileSteps(theCourse(STD_TRACK), p.D);
  yield;
  const sex = race.div.sex, day = raceDay(race), D = race.ev ?? race.D;
  yield;
  if (!race.course.track) yield* tableSteps(yield* profileSteps(race.course, D), race.course, day);
  /** @type {Map<string, Rating|null>} */
  const by = new Map();
  for (const r of race.finishers) {
    if (by.size % 8 === 7) yield;
    if (r.time) by.set(r.ath.id, rate(r.time, { course: race.course, D, sex: r.ath.sex, day, div: race.divKey, far: race.cfg.far }));
  }
  yield;
  const course = courseRating(race.course, race.D);
  yield;
  return { course, cond: conditions(race.course, race.D, day), day, by, sex };
}

// --- words ---------------------------------------------------------------------------
/** @param {number} s */
export function secText(s) {
  if (s === 0) return '±0 s';
  const a = Math.abs(s);
  return (s > 0 ? '+' : '−') + (a >= 60 ? fmtTime(a, 0) : `${a} s`);
}
/** "38 s slower" (than a track, over 5K) @param {number} s @param {string} [none] what it is where they are the same */
export const slowText = (s, none = 'Same as a track') => (s ? `${secText(Math.abs(s)).slice(1)} ${s > 0 ? 'slower' : 'faster'}` : none);
/** "38 s slower than" what it is held against, over 5K @param {{ sec5k: number }} cr @param {string} than */
export const courseLine = (cr, than) => `${slowText(cr.sec5k, 'the same')} ${cr.sec5k ? 'than' : 'as'} ${than} over 5K`;
const PART_LABEL = { hills: 'hills', surface: 'grass and trail', mud: 'mud', obstacles: 'hay and water',
    bends: 'bends' };
/**
 * Where a course's time goes, biggest first: "hills +25 s, mud +8 s, bends −3 s".
 * @param {{ parts: Partial<Record<keyof typeof PART_LABEL, number>> }} cr
 */
export function courseParts(cr) {
  return Object.entries(cr.parts)
    .map(([k, v]) => ({ k: /** @type {keyof typeof PART_LABEL} */ (k), s: Math.round(v * REF5K) }))
    .filter((x) => Math.abs(x.s) >= 2)
    .sort((a, b) => Math.abs(b.s) - Math.abs(a.s))
    .map((x) => `${PART_LABEL[x.k]} ${secText(x.s)}`);
}
/**
 * The day in words: "24°C +11 s, wind 3.2 m/s +4 s".
 * @param {{ parts: { heat: number, wind: number, rain: number, mud: number } }} cond @param {Day} day
 */
export function dayParts(cond, day) {
  const bits = [], P = cond.parts;
  /** @param {number} v */
  const s = (v) => Math.round(v * REF5K);
  if (Math.abs(s(P.heat)) >= 1) bits.push(`${Math.round(day.temp)}°C ${secText(s(P.heat))}`);
  const speed = day.wind ? day.wind.speed.toFixed(1) + ' m/s ' : '';
  if (Math.abs(s(P.wind)) >= 1) bits.push(`wind ${speed}${secText(s(P.wind))}`);
  if (s(P.rain) >= 1) bits.push(`rain falling ${secText(s(P.rain))}`);
  if (Math.abs(s(P.mud)) >= 1) bits.push(`${P.mud > 0 ? 'heavier' : 'firmer'} ground than usual ${secText(s(P.mud))}`);
  return bits;
}
/** "14:52 for 5000 m" @param {{ flat: number, ev: number }} rt */
export const flatText = (rt) => `${fmtTime(rt.flat, rt.ev < 3000 ? 1 : 0)} for ${eventName(rt.ev).replace(/^(2 )?mile$/i, (m) => `the ${m.toLowerCase()}`)}`;
