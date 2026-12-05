// Course ratings and performance ratings.
//
// Times on different cross country courses, in different conditions, can't be compared.
// This module turns them into something that can.
//
// - A **course rating**: how much slower a course runs than a flat, firm 400 m track,
//   measured with the race engine's own cost model (js/sim/race.js). A reference runner
//   runs the course at an even effort, metre by metre, paying for grade, surface, the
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
import { buildPlan } from './plan.js';
import { physiology, trackPhysiology } from './athlete.js';
import { courseById, DIVISIONS, eventName } from '../data/courses.js';
import { altitudeCS } from '../data/oval.js';
import { isSteeple, evMetres } from '../data/events.js';
import { clamp, lerp, smooth, fmtTime } from '../util.js';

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
const simK = (track, D) => (track ? 1 + SIM_TRACK * (clamp(D, 800, 15000) / 1000 - 5) : 1 + SIM_XC * (clamp(D, 1000, 15000) / 1000 - 5.6));
// the standard track: a 400 m oval in cool, still air, run on the kerb
const STD_TRACK = 'hayward';
// WA scoring tables, men's 5000 m: points = A (B − t)²
const WA_A = 0.002778, WA_B = 1440;
// the reference runner for a course rating runs 15:00 for 5000 m on the track
export const REF5K = 900;
// abilities tabulated for each course (the game's ratings run 20-99; times invert outside it)
const XS = []; for (let x = -60; x <= 160; x += 10) XS.push(x);

// --- the reference runner ---------------------------------------------------------------
// A runner of ability x: endurance x and the other ratings where a typical runner of that
// endurance has them (as makeAthlete scatters them).
const refAth = (x, sex) => ({ sex, a: { end: x, spd: x - 4, hil: x - 3, mud: x - 6, kck: x - 5, iq: x - 8, con: x - 6 } });
const costsOf = (x) => { const ph = physiology(refAth(x, 'M')); return { upK: ph.upK, downK: ph.downK, mudK: ph.mudK }; };

// --- the course, metre by metre --------------------------------------------------------
const cache = new Map();

// Where an average runner in the pack runs across the course, as the race AI chooses it:
// the middle of the pack's spread, pulled to the inside of bends. On the track, the kerb.
function lineAt(tr, i) {
  const w = tr.width[i], wa = Math.min(w, tr.wAhead[i]);
  if (tr.course.track) return tr.lineFactor(i, 0.75 - w / 2);
  const lo = (w - wa) / 2 + 0.35, hi = Math.max(lo, (w + wa) / 2 - 0.35);
  const span = Math.min(wa - 0.8, lerp(wa - 0.8, 2.5 + wa * 0.22, smooth(clamp(i / 700, 0, 1))));
  let lt = lo + 0.1 + 0.5 * Math.max(0, span);
  const bend = tr.bendAhead[i];
  if (Math.abs(bend) > 0.003 && i > 200) {
    const inside = bend > 0 ? lo + 0.3 : hi - 0.3;
    lt = lerp(lt, inside, clamp((Math.abs(bend) - 0.003) * 90, 0, 1) * 0.55);
  }
  return tr.lineFactor(i, clamp(lt, lo, hi) - w / 2);
}

const newTrack = (course, D) => new Track(course, D, { startWidth: course.track ? course.s[0][4] : 50 });

// The course at distance D as the race engine builds it: grade, surface, the ground the
// field leaves on an ordinary day, obstacles and the racing line.
function profile(course, D) {
  D = Math.round(D);
  const key = `${course.id}|${course.lap}|${course.mud}|${course.weather}|${D}`;
  if (cache.has(key)) return cache.get(key);
  const tr = newTrack(course, D);
  const plan = buildPlan(course, tr);
  tr.setBends(plan);
  const N = tr.D;
  const p = { course, D: N, plan, churn: Float32Array.from(tr.churnCap), g: Float32Array.from(tr.grade.subarray(0, N)), ground: Float32Array.from(tr.tcost.subarray(0, N)), mud: new Float32Array(N), obst: Float32Array.from(tr.obst.subarray(0, N)), line: new Float32Array(N), tabs: new Map() };
  for (let i = 0; i < N; i++) {
    // the engine starts the ground a little firmer and lets the field cut it up
    // (Track.churn); on average a runner meets it about this heavy
    p.mud[i] = Math.min(1, tr.mudness[i] + tr.churnCap[i] * 0.45);
    p.line[i] = lineAt(tr, i);
  }
  cache.set(key, p);
  return p;
}

// Equivalent metres of flat-track work over the race for a runner of ability x, with
// parts of the cost switched off (to see what each part is worth).
function work(p, x, { noGrade, noMud, noObst, noLine, noGround, mud = null, heat = 1, wind = null } = {}) {
  const { upK, downK, mudK } = costsOf(x);
  const M = mud || p.mud, g0 = p.ground[0];
  let E = 0;
  for (let i = 0; i < p.D; i++) {
    E += (noGrade ? 1 : gradeFactor(p.g[i], upK, downK)) * (noGround ? g0 : p.ground[i]) * (noMud ? 1 : 1 + M[i] * mudK) * (noObst ? 1 : p.obst[i]) * (noLine ? 1 : p.line[i]) * (wind ? wind[i] : 1);
  }
  return E * heat * venueOf(p);
}

// Indoors the race costs more than the metres show: tight turns, crowded racing on a 200 m
// lap and, at Albuquerque, thin air. The factor is what the engine measures for the same
// fields against a 400 m track (banked about 1.1% slower, flat about 1.7%; altitude costs
// more the longer the race), so an indoor time rates like the outdoor time it equals.
const ALT_W = [[1609, 0.06], [3000, 0.38], [5000, 0.54]];
function venueOf(p) {
  if (p.venue != null) return p.venue;
  const c = p.course;
  p.venue = 1;
  if (!c.indoor) return 1;
  const raw = work(p, refX()) / (stdPerM(p.D) * p.D);
  const D = p.D, i = ALT_W.findIndex(([d]) => d >= D);
  const w = i === 0 ? ALT_W[0][1] : i < 0 ? ALT_W[ALT_W.length - 1][1] : lerp(ALT_W[i - 1][1], ALT_W[i][1], (D - ALT_W[i - 1][0]) / (ALT_W[i][0] - ALT_W[i - 1][0]));
  const T = 1 + ((c.oval?.bank ?? 0) >= 5 ? 0.011 : 0.017) + (1 - altitudeCS(c.alt)) * w;
  return (p.venue = T / raw);
}

// the standard track's work per metre (the kerb line on the bends included)
// at distance D: a 1500 starts part-way round, so its share of bends differs a little,
// and any track's own event rates as itself on a cool, still day
const trackPerM = new Map();
function stdPerM(D = 10000) {
  D = Math.round(D);
  if (!trackPerM.has(D)) { const p = profile(courseById(STD_TRACK), D); trackPerM.set(D, work(p, 60) / p.D); }
  return trackPerM.get(D);
}

// --- conditions on the day ----------------------------------------------------------------
const heatOf = (temp) => (temp > COOL ? 1 + (temp - COOL) * 0.004 : 1); // as Track does
// the solo cost of the wind along the course, as Track.setWind works it out, then the
// share a runner pays over a race
function windOf(p, course, wind) {
  if (!wind || !(wind.speed >= 0.2)) return null;
  const tr = newTrack(course, p.D);
  const before = Float32Array.from(tr.tcost);
  tr.setWind(p.plan, wind);
  const w = new Float32Array(p.D);
  for (let i = 0; i < p.D; i++) w[i] = 1 + (tr.tcost[i] / before[i] - 1) * WIND_SHARE;
  return w;
}

// A wind that changed during the race (weather.js): each metre gets the wind that was
// blowing when the field got there. winds: [{ f, speed, to }] by the leader's fraction run.
function windSeq(p, course, winds) {
  const arrs = winds.map((w) => windOf(p, course, w));
  if (arrs.every((a) => !a)) return null;
  const out = new Float32Array(p.D);
  for (let i = 0, j = 0; i < p.D; i++) {
    while (j + 1 < winds.length && winds[j + 1].f <= i / p.D) j++;
    out[i] = arrs[j] ? arrs[j][i] : 1;
  }
  return out;
}

// What the day was like in a race, read from its own track and wind: temperature, the
// ground at the gun (if it isn't the course's usual), the wind.
export function raceDay(race) {
  const tr = race.track, p = profile(race.course, race.D);
  const mud0 = tr.mud0 || tr.mudness;
  const A = race.weather?.acc?.t > 0 ? race.weather.acc : null, wet = A ? A.wet / A.t : 0;
  let mud = new Float32Array(p.D), usual = true;
  for (let i = 0; i < p.D; i++) {
    // weather.js: rain over the race soaks the ground; rate on its average wetness
    mud[i] = clamp(Math.min(1, mud0[i] + tr.churnCap[i] * Math.min(1, 0.45 * (wet > 0 ? (1 + 0.8 * wet) * (1 + 1.5 * wet) : 1))) + (A && tr.soak ? tr.soak[i] * wet : 0), 0, 1.25); // as Track.churn and Track.mudAt
    if (Math.abs(mud[i] - p.mud[i]) > 1e-3) usual = false;
  }
  const heat = A ? A.heat / A.t : tr.heat;
  const temp = heat > 1 ? COOL + (heat - 1) / 0.004 : Math.min(COOL, race.course.temp ?? COOL);
  const wx = A ? +(A.wx / A.t).toFixed(4) : 1; // the running cost of rain or snow falling
  // the wind through the race, where it changed
  const winds = [];
  for (const h of race.weather?.hist || []) {
    const l = winds[winds.length - 1];
    if (!l || Math.abs(h.wind - l.speed) > 0.15 || Math.abs(h.to - l.to) > 0.08) winds.push({ f: h.f, speed: +h.wind.toFixed(2), to: +h.to.toFixed(3) });
  }
  return { temp: Math.round(temp * 10) / 10, mud: usual ? null : mud, wind: race.wind && race.wind.speed >= 0.2 ? { speed: race.wind.speed, to: race.wind.to } : null, ...(wx > 1.0005 ? { wx } : {}), ...(winds.length > 1 ? { winds } : {}) };
}
// a day as the course usually has it: its own temperature, its usual ground, no wind known
export const usualDay = (course) => ({ temp: course.temp ?? COOL, mud: null, wind: null });

// Work over the race at each tabulated ability, on the usual day and on this day.
function table(p, course, day) {
  const key = day ? `${day.winds ? day.winds.map((w) => `${w.f.toFixed(2)}:${w.speed},${w.to}`).join(';') : ''}|${day.wx || 1}|${day.temp}|${day.wind ? day.wind.speed.toFixed(2) + ',' + day.wind.to.toFixed(3) : '-'}|${day.mud ? 'm' + day.mud.reduce((s, v) => s + v, 0).toFixed(2) : '-'}` : 'base';
  if (p.tabs.has(key)) return p.tabs.get(key);
  const wind = day ? (day.winds ? windSeq(p, course, day.winds) : windOf(p, course, day.wind)) : null;
  const t = { base: XS.map((x) => work(p, x)), day: null, wind, heat: day ? heatOf(day.temp) : 1, wx: day?.wx || 1 };
  t.day = day ? XS.map((x) => work(p, x, { mud: day.mud, heat: t.heat * t.wx, wind })) : t.base;
  if (p.tabs.size > 40) p.tabs.clear();
  p.tabs.set(key, t);
  return t;
}
const interp = (arr, x) => {
  const f = clamp((x - XS[0]) / 10, 0, XS.length - 1.001), i = Math.floor(f);
  return lerp(arr[i], arr[i + 1], f - i);
};

// --- course rating ---------------------------------------------------------------------
let X15 = null; // the ability that runs 15:00 for 5000 m on the track
const refX = () => (X15 ??= abilityFor(REF5K, 'M', stdPerM(5000) * 5000, true, 5000));

// How hard a course is at a distance, for the reference runner: its factor against the
// standard track (1.04 is 4% slower), that in seconds per 5 km at 15:00 pace, and where
// it comes from (hills, the surface, mud, obstacles, the bends).
export function courseRating(course, D) {
  if (typeof course === 'string') course = courseById(course);
  const p = profile(course, D), base = stdPerM(p.D) * p.D, x = refX();
  const E = work(p, x), k = E / base;
  const parts = {};
  if (!course.track) {
    const part = (o) => (E - work(p, x, o)) / base; // how much faster it would be without it
    parts.hills = part({ noGrade: true });
    parts.mud = part({ noMud: true });
    parts.obstacles = part({ noObst: true });
    parts.bends = part({ noLine: true });
    parts.surface = k - 1 - parts.hills - parts.mud - parts.obstacles - parts.bends; // grass and trail against a track
  }
  return { k, sec5k: Math.round((k - 1) * REF5K), pct: (k - 1) * 100, parts, D: p.D };
}

// The day against the course on a cool, still, ordinary day, for the reference runner:
// the factor (1.02 is 2% slower) and its parts.
export function conditions(course, D, day) {
  if (typeof course === 'string') course = courseById(course);
  const p = profile(course, D), x = refX(), t = table(p, course, day);
  const E0 = interp(t.base, x);
  const parts = {
    heat: t.heat - 1,
    rain: t.wx - 1,
    wind: t.wind ? work(p, x, { wind: t.wind }) / E0 - 1 : 0,
    mud: day?.mud ? work(p, x, { mud: day.mud }) / E0 - 1 : 0,
  };
  return { k: interp(t.day, x) / E0, parts, sec5k: Math.round((interp(t.day, x) / E0 - 1) * REF5K) };
}

// --- ability, times and points -------------------------------------------------------
// Even-effort time for a runner of ability x over E equivalent metres. Critical speed
// drifts down through a race (ph.drift per minute), and the anaerobic tank W′ pays for
// the rest: E − W′ = cs (T − drift T² / 120).
export function modelTime(x, sex, E, track = false, D = E, div = null) {
  const ath = refAth(x, sex), ph = physiology(ath);
  if (track) trackPhysiology(ph, ath, div); // as Race.makeRunner does on a track
  const W = ph.dprime;
  const cs = ph.cs, a = (cs * ph.drift) / 120, rhs = Math.max(1, E - W);
  const disc = cs * cs - 4 * a * rhs;
  const T = disc > 0 && a > 0 ? (cs - Math.sqrt(disc)) / (2 * a) : rhs / cs;
  return T * simK(track, D);
}

// the ability that runs time T, with E(x) the work over the race for ability x
function abilityFor(T, sex, E, track, D, div = null) {
  const Ef = typeof E === 'function' ? E : () => E;
  let lo = -150, hi = 250;
  for (let it = 0; it < 50; it++) {
    const m = (lo + hi) / 2;
    if (modelTime(m, sex, Ef(m), track, D, div) > T) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

export const flatTrackTime = (x, sex, D, div = null) => modelTime(x, sex, stdPerM(D) * D, true, D, div);
export const waPoints = (t5) => Math.round(WA_A * Math.max(0, WA_B - t5) ** 2);
// the flat-track 5000 m (men's) a number of points is worth
export const pointsTo5k = (pts) => WA_B - Math.sqrt(Math.max(0, pts) / WA_A);

// The track event a performance is shown against: the race's own event on a track, and
// for cross country 5000 m, or 10,000 m for races of 7.5 km and up.
export const equivEvent = (D, track) => (track ? Math.round(D) : D >= 7500 ? 10000 : 5000);

// Rate a finishing time. `sex` 'M' or 'F'; `day` from raceDay() (or omitted for the
// course's usual conditions). Returns
//   { pts, t5, flat, ev, k, day }
// pts: the rating; t5: the flat-track 5000 m it is worth (the runner's own sex); flat: the
// flat-track time for event `ev`; k: the course factor and day: the conditions factor,
// both at this runner's ability.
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
export function rate(time, { course, D, sex = 'M', day = undefined, ev: evCode = undefined, div: divKey = null } = {}) {
  if (typeof course === 'string') course = courseById(course);
  const div = DIVISIONS[divKey] || null; // a division's own track calibration (the pro women)
  if (!course || !(time > 0) || !isFinite(time) || !(D > 0)) return null;
  const sc = course.track && isSteeple(evCode ?? D) ? (evCode ?? D) : null;
  if (sc) {
    const K = STEEPLE_K[sex === 'F' ? 'F' : 'M'], r = rate(time / K, { course, D: evMetres(sc), sex, day, ev: 0, div: divKey });
    return r && { ...r, flat: +(r.flat * K).toFixed(1), ev: sc };
  }
  if (course.track && (Math.round(D) === 800 || Math.round(D) === 1000) && evCode !== 0) {
    const K = (Math.round(D) === 800 ? K800 : K1000)[sex === 'F' ? 'F' : 'M'], r = rate(time / K, { course, D, sex, day, ev: 0, div: divKey });
    return r && { ...r, flat: +(r.flat * K).toFixed(1) };
  }
  const p = profile(course, D), t = table(p, course, day === undefined ? usualDay(course) : day);
  const trk = !!course.track;
  const x = abilityFor(time, sex, (m) => interp(t.day, m), trk, p.D, div);
  const t5 = flatTrackTime(x, sex, 5000, div);
  const t5m = sex === 'F' ? flatTrackTime(x, 'M', 5000) : t5;
  const ev = equivEvent(p.D, trk);
  const flat = ev === 5000 ? t5 : flatTrackTime(x, sex, ev, div);
  const E0 = interp(t.base, x);
  return { pts: waPoints(t5m), t5: +t5.toFixed(1), flat: +flat.toFixed(1), ev, k: +(E0 / (stdPerM(p.D) * p.D)).toFixed(4), day: +(interp(t.day, x) / E0).toFixed(4) };
}

// Ratings for every finisher in a race, with the course and the day.
export function rateRace(race) {
  if (!race || race.relay || !race.course || !race.finishers?.length) return null;
  const sex = race.div?.sex || DIVISIONS[race.divKey]?.sex || 'M';
  const day = raceDay(race);
  const by = new Map();
  for (const r of race.finishers) if (r.time) by.set(r.ath.id, rate(r.time, { course: race.course, D: race.ev ?? race.D, sex: r.ath.sex || sex, day, div: race.divKey }));
  return { course: courseRating(race.course, race.D), cond: conditions(race.course, race.D, day), day, by, sex };
}

// --- words ---------------------------------------------------------------------------
export const secText = (s) => (s === 0 ? '±0 s' : (s > 0 ? '+' : '−') + (Math.abs(s) >= 60 ? fmtTime(Math.abs(s), 0) : `${Math.abs(s)} s`));
// "+38 s per 5 km"
export const courseLine = (cr) => `${secText(cr.sec5k)} per 5 km`;
// where a course's time goes, biggest first: "hills +25 s, mud +8 s, bends −3 s"
const PART_LABEL = { hills: 'hills', surface: 'grass and trail', mud: 'mud', obstacles: 'hay and water', bends: 'bends' };
export function courseParts(cr) {
  return Object.entries(cr.parts).map(([k, v]) => ({ k, s: Math.round(v * REF5K) })).filter((x) => Math.abs(x.s) >= 2).sort((a, b) => Math.abs(b.s) - Math.abs(a.s)).map((x) => `${PART_LABEL[x.k]} ${secText(x.s)}`);
}
// the day in words: "24°C +11 s, wind 3.2 m/s +4 s"
export function dayParts(cond, day) {
  const bits = [], s = (v) => Math.round(v * REF5K);
  if (s(cond.parts.heat) >= 1) bits.push(`${Math.round(day.temp)}°C ${secText(s(cond.parts.heat))}`);
  if (Math.abs(s(cond.parts.wind)) >= 1) bits.push(`wind ${day.wind ? day.wind.speed.toFixed(1) + ' m/s ' : ''}${secText(s(cond.parts.wind))}`);
  if (s(cond.parts.rain || 0) >= 1) bits.push(`rain falling ${secText(s(cond.parts.rain))}`);
  if (Math.abs(s(cond.parts.mud)) >= 1) bits.push(`${cond.parts.mud > 0 ? 'heavier' : 'firmer'} ground than usual ${secText(s(cond.parts.mud))}`);
  return bits;
}
// "14:52 for 5000 m"
export const flatText = (rt) => `${fmtTime(rt.flat, rt.ev < 3000 ? 1 : 0)} for ${eventName(rt.ev)}`;
