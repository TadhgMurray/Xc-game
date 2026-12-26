// What crosses between the page and the worker that draws the race (viewWorker.js, ui/viewHand.js): once, a race to
// draw, as much of one as the drawing reads and no more; then each picture's places, in one array of numbers handed back
// and forth, so nothing is made for it.

import { hourOf } from '../data/hours.js';
import { BANDS } from '../sim/mudLines.js';
import { Track } from '../sim/track.js';
import { clamp } from '../util.js';

/** @typedef {import('./sceneTypes.js').SceneRace} SceneRace */
/** @typedef {import('./sceneTypes.js').SceneRunner} SceneRunner */
/** @typedef {import('../sim/types.js').Wind} Wind */
/** @typedef {{ rain: number, kind: string, snowing: boolean, temp: number, wind: Wind, wet: number, snow: number, fog: number, dark: number }} Sky */
/** how the page has the scene set, but for what goes with the places
 * @typedef {{ timeScale: number, zoomTarget: number, insetBottom: number, hideBottom: number, follow: SceneRunner | null, ghost: SceneRunner | null,
 *   fixedS: number | null }} Sets fixedS: where the side view stands still (raceScreen.js: at the finish) */
/** a race to draw, as it is sent @typedef {ReturnType<typeof pictureOf>} Picture */

/** out at a cut of a guillotine race: which one and when, the drawing doesn't ask */
const OUT = /** @type {SceneRunner['out']} */ (/** @type {unknown} */ ({}));
const KINDS = ['rain', 'snow', 'sleet'];
/** the numbers before the runners', and each runner's */
const HEAD = 32, EACH = 13;
/** the ground sent with each picture, from behind the one followed to past the farthest drawn (chase.js reach), m */
const BACK = 40, AHEAD = 800;

/** What can be drawn there so far: a race on foot, with nothing on the course that the race itself moves. Not on a track, whose
 * ground is drawn on the canvas, cut off at lines inside an art pixel: a worker's canvas cuts those hard, and they'd show.
 * @param {SceneRace} race */
export const drawable = (race) => !race.course.track && !race.steeple && !race.onCourse && !('figures' in race);

/** The race as the drawing wants it, to be sent (postMessage copies it, and what two of its parts share they still share).
 * @param {SceneRace} race */
export function pictureOf(race) {
  return {
    cuts: race.cuts?.map(({ k, s }) => ({ k, s })) ?? null, t: race.t, D: race.D, hour: hourOf(race), seed: race.cfg.seed ?? 0, course: race.course, track: { ...race.track }, plan: race.plan, teams: race.teams,
    player: race.player?.idx ?? -1, live: race.weather ? { fc: race.weather.fc, events: race.weather.events } : null,
    runners: race.runners.map((r) => ({ ...drawnOf(r), ath: r.ath, team: r.team, tag: r.tag, isPlayer: r.isPlayer })),
  };
}
/** a runner's own part in it (vl: not drawn yet, none, and the first picture puts them where they are: sent a race put on to the middle, they
 * slid there from the start) @param {SceneRunner} r */
const drawnOf = (r) => ({ idx: r.idx, teamId: r.teamId, s: r.s, l: r.l, v: r.v, vl: r.vl ?? null, phase: r.phase, curPlace: r.curPlace, place: r.place, ph: { cs: r.ph.cs } });

/** The race to draw, from what was sent. @param {Picture} q @returns {SceneRace} */
export function raceFrom(q) {
  const track = /** @type {Track} */ (Object.assign(Object.create(Track.prototype), q.track));
  track.mud0 ??= Float32Array.from(track.mudness); // (the ground as it was: track.js churn, which isn't run there)
  // (every runner made with all the drawing will ever keep on them, as race.js makeRunner does)
  const runners = /** @type {SceneRunner[]} */ (/** @type {unknown} */ (q.runners.map((r) => ({
    ath: r.ath, team: r.team, teamId: r.teamId, idx: r.idx, isPlayer: r.isPlayer, tag: r.tag, s: r.s, l: r.l, v: r.v, vl: r.vl, phase: r.phase,
    curPlace: r.curPlace, place: r.place, done: false, bonk: false, fall: null, dep: undefined, _ord: undefined, _sx: undefined, _sy: undefined, _stT: undefined,
    vEq: 0, ph: r.ph, lean: 0, time: null, out: undefined,
  }))));
  /** @type {Sky} */ const sky = { rain: 0, kind: 'rain', snowing: false, temp: 0, wind: { speed: 0, to: 0 }, wet: 0, snow: 0, fog: 0, dark: 0 };
  const race = { t: q.t || -0, /* (a fraction from the start: a whole 0 before the gun, unpack lost its fast code at it) */ D: q.D, hour: q.hour, cfg: { seed: q.seed }, course: q.course, track, plan: q.plan, teams: q.teams, runners, order: [...runners],
    player: runners[q.player] ?? null, humans: runners.filter((r) => r.isPlayer), weather: q.live ? { ...q.live, state: () => sky } : null, sky,
    steeple: null, cuts: q.cuts, onCourse: null,
    get leader() { return this.order.find((r) => !r.done || r.place === 1) ?? this.order[0]; } };
  return /** @type {SceneRace} */ (/** @type {unknown} */ (race));
}

/** how many numbers a picture's places are @param {SceneRace} race */
export const roomFor = (race) => HEAD + race.runners.length * EACH + (BACK + AHEAD) * (race.track.lines ? BANDS + 1 : 1);

/** The places now, into A. @param {Float64Array} A @param {SceneRace} race @param {Sets} set @param {number} dt how long since the last picture (s)
 * @param {{ see: boolean, high: boolean }} look viewOpts.js @param {boolean} [side] the side view, not the one from behind */
export function pack(A, race, set, dt, look, side = false) {
  const { runners: R, order: O, track: tr } = race, f = set.follow, g = set.ghost, w = race.weather;
  A[0] = race.t; A[1] = dt; A[2] = set.timeScale; A[3] = set.zoomTarget; A[4] = set.insetBottom; A[5] = set.hideBottom;
  A[6] = f ? f.idx : -1; A[7] = (look.see ? 1 : 0) + (look.high ? 2 : 0) + (side ? 4 : 0); A[8] = tr.wet;
  if (g) { A[9] = g.s; A[10] = g.l; A[11] = g.v; A[12] = g.done ? 1 : 0; }
  if (w) {
    const st = w.state();
    A[13] = st.rain; A[14] = KINDS.indexOf(st.kind); A[15] = st.snowing ? 1 : 0; A[16] = st.temp; A[17] = st.wind.speed; A[18] = st.wind.to;
    A[19] = st.wet; A[20] = st.snow; A[21] = st.fog; A[22] = st.dark;
  }
  let o = HEAD;
  for (let i = 0; i < R.length; i++) {
    const r = R[i], d = r.fall;
    A[o] = r.s; A[o + 1] = r.l; A[o + 2] = r.v; A[o + 3] = r.curPlace; A[o + 4] = r.place;
    A[o + 5] = (r.done ? 1 : 0) + (r.bonk ? 2 : 0) + (d ? 4 : 0) + (r.out ? 8 : 0);
    if (d) { A[o + 6] = d.t0; A[o + 7] = d.dur; A[o + 8] = d.side; }
    A[o + 9] = O[i].idx; A[o + 10] = r.vEq; A[o + 11] = r.lean ?? 0; A[o + 12] = r.time ?? -1;
    o += EACH;
  }
  // the ground near enough to be seen, as the field has cut it up so far
  const m = tr.mudness, from = groundFrom(set.fixedS ?? (f ?? race.player ?? race.leader).s, m.length), to = Math.min(m.length, from + BACK + AHEAD), c = tr.lines?.c;
  A[23] = from; A[24] = set.fixedS ?? -1;
  for (let i = from; i < to; i++) A[o++] = m[i];
  if (c) for (let i = from; i < to; i++) { const k = tr.lapAt[i] * BANDS; for (let b = 0; b < BANDS; b++) A[o++] = c[k + b]; }
}
/** @param {number} s @param {number} n the meters there are */
const groundFrom = (s, n) => clamp(Math.floor(s) - BACK, 0, Math.max(0, n - BACK - AHEAD));

/** Those places put on the race to draw and its scene. @param {Float64Array} A @param {SceneRace & { sky?: Sky }} race @param {Sets} set
 * @param {{ see: boolean, high: boolean }} look @returns {'side' | 'chase'} the view asked for */
export function unpack(A, race, set, look) {
  const { runners: R, order: O, track: tr } = race, g = set.ghost, w = race.sky;
  race.t = A[0]; set.timeScale = A[2]; set.zoomTarget = A[3]; set.insetBottom = A[4]; set.hideBottom = A[5];
  set.follow = R[A[6]] ?? null; look.see = (A[7] & 1) > 0; look.high = (A[7] & 2) > 0; tr.wet = A[8]; set.fixedS = A[24] < 0 ? null : A[24];
  if (g) { g.s = A[9]; g.l = g.vl = A[10]; g.v = A[11]; g.done = A[12] > 0; }
  if (w) {
    w.rain = A[13]; w.kind = KINDS[A[14]] ?? 'rain'; w.snowing = A[15] > 0; w.temp = A[16]; w.wind.speed = A[17]; w.wind.to = A[18];
    w.wet = A[19]; w.snow = A[20]; w.fog = A[21]; w.dark = A[22];
  }
  let o = HEAD;
  for (let i = 0; i < R.length; i++) {
    const r = R[i], k = A[o + 5];
    r.s = A[o]; r.l = A[o + 1]; r.v = A[o + 2]; r.curPlace = A[o + 3] | 0; r.place = A[o + 4] | 0; r.done = (k & 1) > 0; r.bonk = (k & 2) > 0; r.out = k & 8 ? OUT : undefined;
    if (!(k & 4)) r.fall = null;
    else if (r.fall?.t0 !== A[o + 6]) r.fall = { t0: A[o + 6], dur: A[o + 7], side: A[o + 8] };
    O[i] = R[A[o + 9]]; r.vEq = A[o + 10]; r.lean = A[o + 11]; r.time = A[o + 12] < 0 ? null : A[o + 12];
    o += EACH;
  }
  const m = tr.mudness, from = A[23], to = Math.min(m.length, from + BACK + AHEAD), c = tr.lines?.c;
  for (let i = from; i < to; i++) m[i] = A[o++];
  if (c) for (let i = from; i < to; i++) { const k = tr.lapAt[i] * BANDS; for (let b = 0; b < BANDS; b++) c[k + b] = A[o++]; }
  return A[7] & 4 ? 'side' : 'chase';
}
