// The course a race of some length really runs, where a map says how it goes (js/data/routes.js): stretches of the traced lap in
// their real order, some backwards or more than once, and ground the lap doesn't have. Made once into a plain course whose
// lap is the race, start to finish, so all that knows a course (the track, the plan, the scenery, the maps) knows this one.
// Its line is taken from the course's own (plan.js), where that lies: the land, trees, photo and buildings stay where they are.
// The race is its official meters, laid evenly along it. A race that is the end of the lap anyway, or with no route: the course as it was.

import { ROUTES } from '../data/routes.js';
import { clamp, hashStr, lerp, smooth } from '../util.js';
import { buildPlan, planSteps } from './plan.js';
import { Track, elevAtLap } from './track.js';

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Terrain} Terrain */
/**
 * What a course made of a route knows of it: the course it is on; its line, a point a race meter; each race meter's place on
 * that course's lap (of: a piece's, lap + its own meters on past the pieces before it), and which way it is run there. Ground
 * run more than once: same: the race meter it was first run at (its own, where that's now), again: the next at the same place (-1: none).
 * @typedef {{ base: Course, X: Float32Array, Y: Float32Array, of: Float32Array, back: Uint8Array, same: Int32Array, again: Int32Array,
 *   placed: { k: number, ox: number, oy: number }, m: number }} Route
 */

/** The race of D meters as its map has it, or undefined: no map of it. @param {{ id: string }} course @param {number} D */
export const realRace = (course, D) => ROUTES[course.id]?.races[Math.round(D)];

/** made already, by the course's map (a copy of a course in other weather shares it) @type {WeakMap<object, Map<number, Partial<Course> | null>>} */
const MADE = new WeakMap();
/** and the copies @type {WeakMap<object, Map<number, Course>>} */
const COPY = new WeakMap();

/** The course for a race of D meters: its real route, where it has one that isn't just the end of the lap. @param {Course} course @param {number} D @returns {Course} */
export function routed(course, D) {
  const g = routedSteps(course, D);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** the same, a piece at a time, for a page that is to stay live meanwhile @param {Course} course @param {number} D @returns {Generator<void, Course>} */
export function* routedSteps(course, D) {
  if (course.route) { if (course.lap === Math.round(D)) return course; course = course.route.base; } // (one race's course, asked for another length)
  const real = realRace(course, D);
  if (!real) return course;
  let by = COPY.get(course);
  if (!by) COPY.set(course, (by = new Map()));
  const had = by.get(D);
  if (had) return had;
  let made = MADE.get(course.map);
  if (!made) MADE.set(course.map, (made = new Map()));
  let r = made.get(D);
  if (r === undefined) made.set(D, (r = plainEnd(course, real.run, D) ? null : yield* routeOf(course, real.run, Math.round(D))));
  const out = r ? { ...course, ...r, link: undefined } : course;
  by.set(D, out);
  return out;
}

/** whether routed() has it already: it's a moment's work the first time @param {Course} course @param {number} D */
export const isRouted = (course, D) => !realRace(course, D) || !!COPY.get(course)?.has(D);
/** a course's lap run once: a route's line is taken from its plan @param {Course} course */
const lapOnce = (course) => new Track(course, Math.floor(course.lap), { startWidth: 50 });
/** Where a race of D meters goes, made a piece at a time and kept: the race that asks for it next (race.js) has its course and its
 * plan at once. @param {Course} course @param {number} D @param {number} startWidth @returns {Generator<void, void>} */
export function* routeSteps(course, D, startWidth) {
  const real = course.route ? undefined : realRace(course, D);
  if (real && !plainEnd(course, real.run, D) && !MADE.get(course.map)?.has(D)) yield* planSteps(course, lapOnce(course));
  const c = yield* routedSteps(course, D);
  yield;
  yield* planSteps(c, new Track(c, D, { startWidth }));
}

/** Laps traced again since the game had them (which tracing it is now): what was run there before went another way.
 * @type {Record<string, number>} */
const LAP_AGAIN = { crystal: 2, woodward: 2, newhall: 2, bowdoin: 2, deerfield: 2, eagle: 2, getafe: 2, pierce: 2, panorama: 2, tomsawyer: 2, vcp: 2, glendoveer: 2, parliament: 2, cedarville: 2, holmdel: 2, calvin: 2, cinque: 2, mtsac: 3, hopkinton: 2, polegreen: 2, franklin: 3, moesgaard: 2, khp: 2, fukuoka: 2, elgoibar: 2, lubbock: 2,
  italica: 2, griak: 2, harlow: 2, johnhunt: 2, kololo: 2, toro: 2, harkness: 2, mandria: 2 };

/** the same for a race with a route of its own, over a lap traced again since that route was made @type {Record<string, number[]>} */
const WAY_AGAIN = { harkness: [2], mandria: [2], franklin: [2], woodward: [2], newhall: [2], bowdoin: [2], eagle: [2], getafe: [2], pierce: [2] };
/** whether it goes over any of the part of the lap that was moved, where only a part was (Course.ease: not La Mandria's 5,000 m) @param {Course} c @param {(number | [number, number])[]} run */
const overMoved = ({ lap, ease }, run) => !ease || run.some((r) => typeof r !== 'number' && [0, lap].some((o) => Math.min(...r) < ease[1] + o && Math.max(...r) > ease[0] + o));

/** Which way a race of D meters goes here, as a few letters that only change when its route does: '' for the end of the lap, as a race
 * with no route is (or which tracing of the lap, where it was traced again). For times kept apart by route, and two games telling whether they run the same one. @param {Course | null | undefined} course @param {number} D */
export function routeVersion(course, D) {
  const d = Math.round(D), real = course && !course.track && realRace(course, d);
  if (!real || plainEnd(course.route?.base ?? course, real.run, d)) return course && LAP_AGAIN[course.id] ? `lap${LAP_AGAIN[course.id]}` : '';
  const own = ROUTES[course.id].pieces;
  return hashStr(JSON.stringify([d, real.run, real.run.flatMap((r) => (typeof r === 'number' ? [own[r < 0 ? -1 - r : r].slice(1)] : [])), ...((overMoved(course.route?.base ?? course, real.run) && WAY_AGAIN[course.id]) || [])])).toString(36);
}

/** What is put on the end of the key a time over D meters here is kept under: a race with its own route is not the race over
 * the lap's end that was run here before it had one (nor one over a lap traced again the one over the old), and its times are not set against those. @param {Course | null | undefined} course @param {number} D */
export function wayKey(course, D) {
  return routeVersion(course, D) && '|r';
}

/** whether it is the lap's last D meters, as a race with no route is @param {Course} course @param {(number | [number, number])[]} run @param {number} D */
function plainEnd({ lap }, run, D) {
  const r = run[0];
  return run.length === 1 && typeof r !== 'number' && r[1] === lap && r[1] - r[0] === D;
}

/** One stretch as run: a point a meter or so. @typedef {{ X: number[], Y: number[], of: number[], E: [number, number][], S: [number, number, string, Terrain, number][], len: number, back: boolean }} Leg */

/** A stretch of the lap (to may be past its end: on from its start). @param {Course} c @param {import('./plan.js').Plan} P @param {number} from @param {number} to @returns {Leg} */
function lapLeg(c, P, from, to) {
  const back = from > to, a = Math.min(from, to), b = Math.max(from, to), len = b - a, along = (/** @type {number} */ p) => (back ? b - p : p - a), L = c.lap;
  const z = (/** @type {number} */ p) => elevAtLap(c, p > L ? p - L : p), laps = b > L ? [0, L] : [0];
  /** @type {number[]} */ const of = [];
  for (let p = a; p <= b; p++) of.push(p > L ? p - L : p);
  const mid = laps.flatMap((o) => c.elev.map((e) => [e[0] + o, e[1]])).filter((e, i, all) => e[0] > a + 4 && e[0] < b - 4 && (!i || e[0] > all[i - 1][0]));
  const E = [[a, z(a)], ...mid, [b, z(b)]].map((e) => /** @type {[number, number]} */ ([along(e[0]), e[1]]));
  const S = laps.flatMap((o) => c.s.map((s) => /** @type {const} */ ([s[0] + o, s[1] + o, s]))).filter(([u, v]) => u < b && v > a).map(([u, v, s]) => {
    const x = along(Math.max(a, u)), y = along(Math.min(b, v));
    return /** @type {Leg['S'][0]} */ ([Math.min(x, y), Math.max(x, y), s[2], s[3], s[4]]);
  });
  if (back) { of.reverse(); E.reverse(); S.reverse(); }
  const at = (/** @type {Float32Array} */ A) => of.map((p) => A[Math.min(p, P.n - 1)]);
  return { X: at(P.X), Y: at(P.Y), of, E, S, len, back };
}

/** A stretch of a lap whose meters are not all as long on the ground (Course.ease): its heights and named stretches where the ground they are of is, as its line is laid.
 * @param {Leg} l */
function byGround(l) {
  const n = l.X.length, cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(l.X[i] - l.X[i - 1], l.Y[i] - l.Y[i - 1]);
  const at = (/** @type {number} */ s) => { const i = clamp(Math.floor(s), 0, n - 2); return cum[i] + (cum[i + 1] - cum[i]) * clamp(s - i, 0, 1); };
  l.E = l.E.map(([s, z]) => [at(s), z]); l.S = l.S.map(([a, b, name, terr, w]) => [at(a), at(b), name, terr, w]); l.len = cum[n - 1];
}

/** Ground of its own: its points joined by a smooth line. @param {import('../data/routes.js').Piece} piece @param {import('./plan.js').Plan} P @param {number} at0 its first meter's number @param {boolean} back @returns {Leg} */
function pieceLeg([name, terr, w, line, elev], P, at0, back) {
  const { k, ox, oy } = P.placed ?? { k: P.mk, ox: 0, oy: 0 }, n = line.length / 2, px = Array.from({ length: n }, (_, i) => line[2 * i] * k + ox), py = Array.from({ length: n }, (_, i) => oy - line[2 * i + 1] * k);
  /** @type {number[]} */ const fx = [], fy = [];
  for (let i = 0; i + 1 < n; i++) {
    const a = Math.max(0, i - 1), d = Math.min(n - 1, i + 2), N = Math.max(2, Math.ceil(Math.hypot(px[i + 1] - px[i], py[i + 1] - py[i])));
    const cr = (/** @type {number[]} */ q, /** @type {number} */ t) => 0.5 * (2 * q[i] + (q[i + 1] - q[a]) * t + (2 * q[a] - 5 * q[i] + 4 * q[i + 1] - q[d]) * t * t + (3 * q[i] - q[a] - 3 * q[i + 1] + q[d]) * t * t * t);
    for (let j = 0; j < N; j++) { fx.push(cr(px, j / N)); fy.push(cr(py, j / N)); }
  }
  fx.push(px[n - 1]); fy.push(py[n - 1]);
  const [X, Y, len] = evenly(fx, fy, 0), of = X.map((_, i) => at0 + i), long = elev.at(-1)?.[0] || 1;
  const E = elev.map(([s, z]) => /** @type {[number, number]} */ ([(back ? 1 - s / long : s / long) * len, z]));
  if (back) { X.reverse(); Y.reverse(); of.reverse(); E.reverse(); }
  return { X, Y, of, E, S: [[0, len, name, terr, w]], len, back };
}

/**
 * A line's points spaced evenly along it: m + 1 of them, or about one a meter (m 0). @param {ArrayLike<number>} X @param {ArrayLike<number>} Y @param {number} m
 * @param {ArrayLike<number>[]} [more] what else each point has, kept with it (the nearest point's) @returns {[number[], number[], number, number[][]]}
 */
function evenly(X, Y, m, more = []) {
  const n = X.length, cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
  const len = cum[n - 1], N = m || Math.max(1, Math.round(len)), x = [], y = [], rest = more.map(() => /** @type {number[]} */ ([]));
  for (let i = 0, j = 0; i <= N; i++) {
    const t = (i / N) * len;
    while (j < n - 2 && cum[j + 1] < t) j++;
    const f = clamp((t - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), 0, 1);
    x.push(X[j] + (X[j + 1] - X[j]) * f); y.push(Y[j] + (Y[j + 1] - Y[j]) * f);
    more.forEach((a, k) => rest[k].push(a[f < 0.5 ? j : j + 1]));
  }
  return [x, y, len, rest];
}

/** meters either side of a join over which a step d m to the side is made: gently enough for the bend it takes @param {number} d */
const easeOver = (d) => clamp(Math.sqrt(75 * d), 6, 40);

/**
 * The stretches one after another, each step at a join shared between the two and eased out into both, then its corners rounded.
 * @param {Leg[]} legs @returns {{ X: Float64Array, Y: Float64Array, of: Float32Array, back: Uint8Array, joins: number[] }}
 */
function joined(legs) {
  for (let i = 0; i + 1 < legs.length; i++) {
    const A = legs[i], B = legs[i + 1], a = A.X.length - 1, dx = B.X[0] - A.X[a], dy = B.Y[0] - A.Y[a], W = easeOver(Math.hypot(dx, dy));
    for (let j = 0; j <= Math.min(a, W); j++) { const k = 0.5 * smooth(1 - j / Math.min(a, W)); A.X[a - j] += dx * k; A.Y[a - j] += dy * k; }
    const b = Math.min(B.X.length - 1, W);
    for (let j = 0; j <= b; j++) { const k = 0.5 * smooth(1 - j / b); B.X[j] -= dx * k; B.Y[j] -= dy * k; }
  }
  /** @type {number[][]} */ const [x, y, of, back, joins] = [[], [], [], [], []];
  legs.forEach((l, i) => {
    if (i) joins.push(x.length);
    for (let j = i ? 1 : 0; j < l.X.length; j++) { x.push(l.X[j]); y.push(l.Y[j]); of.push(l.of[j]); back.push(l.back ? 1 : 0); }
  });
  const X = Float64Array.from(x), Y = Float64Array.from(y);
  for (const at of joins) round(X, Y, at);
  return { X, Y, of: Float32Array.from(of), back: Uint8Array.from(back), joins };
}

const TURN = 11; // no corner at a join tighter than this (m of radius)
/** A corner at point `at` rounded: the line by it smoothed, a little wider each time, till it bends no tighter than TURN. @param {Float64Array} X @param {Float64Array} Y @param {number} at */
function round(X, Y, at) {
  const n = X.length;
  for (let pass = 0; pass < 14; pass++) {
    const R = 22 + pass * 3, a = Math.max(1, at - R), b = Math.min(n - 2, at + R);
    if (pass) {
      let tight = 0;
      for (let i = Math.max(5, a); i <= Math.min(n - 6, b); i++) {
        const u = Math.atan2(Y[i] - Y[i - 5], X[i] - X[i - 5]), v = Math.atan2(Y[i + 5] - Y[i], X[i + 5] - X[i]);
        tight = Math.max(tight, Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) / 5);
      }
      if (tight < 1 / TURN) return;
    }
    for (const A of [X, Y]) {
      const old = A.slice(Math.max(0, a - 8), Math.min(n, b + 9)), o = Math.max(0, a - 8);
      for (let i = a; i <= b; i++) {
        const r = Math.min(4 + (pass >> 2), i, n - 1 - i);
        let s = 0;
        for (let j = -r; j <= r; j++) s += old[clamp(i + j - o, 0, old.length - 1)];
        A[i] = lerp(A[i], s / (2 * r + 1), smooth(clamp((R - Math.abs(i - at)) / 10, 0, 1)));
      }
    }
  }
}

/** The heights of the stretches one after another: a step at a join shared, and eased out over 60 m. @param {Leg[]} legs @param {number} D @returns {[number, number][]} */
function heights(legs, D) {
  /** @type {[number, number][]} */ const out = [];
  const step = legs.map((l, i) => { const n = legs[i + 1]; return n ? n.E[0][1] - l.E[l.E.length - 1][1] : 0; }), total = legs.reduce((a, l) => a + l.len, 0);
  let at = 0;
  legs.forEach((l, i) => {
    const W = Math.min(60, l.len / 2);
    for (const [s, z] of l.E) {
      const x = ((at + s) / total) * D, was = out.at(-1);
      const e = z + (i < legs.length - 1 ? 0.5 * step[i] * smooth(clamp(1 - (l.len - s) / W, 0, 1)) : 0) - (i ? 0.5 * step[i - 1] * smooth(clamp(1 - s / W, 0, 1)) : 0);
      if (was && x - was[0] < 0.5) continue; // (the end of one stretch is the start of the next)
      out.push([Math.round(x * 10) / 10, Math.round(e * 100) / 100]);
    }
    at += l.len;
  });
  out[0][0] = 0; out[out.length - 1][0] = D;
  return out;
}

/** The named stretches in race meters. @param {Leg[]} legs @param {number} D @returns {Course['s']} */
function sections(legs, D) {
  /** @type {any[]} */ const out = [];
  const total = legs.reduce((a, l) => a + l.len, 0);
  let at = 0;
  for (const l of legs) {
    for (const [a, b, name, terr, w] of l.S) {
      const u = Math.round(((at + a) / total) * D), v = Math.round(((at + b) / total) * D), was = out.at(-1);
      if (v <= u) continue;
      if (was && was[2] === name && was[3] === terr && was[4] === w) was[1] = v; else out.push([was ? was[1] : 0, v, name, terr, w]);
    }
    at += l.len;
  }
  out[out.length - 1][1] = D;
  return out;
}

/** Which race meters are the same ground. @param {ArrayLike<number>} of @returns {{ same: Int32Array, again: Int32Array }} */
function repeats(of) {
  const n = of.length, same = new Int32Array(n), again = new Int32Array(n).fill(-1), last = Int32Array.from({ length: n }, (_, i) => i);
  /** @type {Map<number, number>} */ const first = new Map();
  for (let i = 0; i < n; i++) {
    const p = Math.round(of[i]);
    // (a race meter isn't quite a meter of the lap: one of those either side, if this one was stepped over)
    const q = [p, p - 1, p + 1].map((v) => first.get(v)).find((v) => v !== undefined && i - v > 30);
    if (q === undefined) { first.set(p, i); same[i] = i; } else { same[i] = q; again[last[q]] = i; last[q] = i; }
  }
  return { same, again };
}

/**
 * The lap's bridges, bales and water in race meters, each time the race comes to one and none where it doesn't.
 * @param {Course} c @param {ArrayLike<number>} of each race meter's place on the lap @returns {Course['features']}
 */
function featuresOn(c, of) {
  /** @type {Course['features']} */ const out = [];
  for (const f of c.features) {
    const mid = f.type === 'bridge', len = f.len ?? (mid ? 20 : 15), a = mid ? f.at - len / 2 : f.at, b = a + len;
    for (let i = 0, from = -1; i <= of.length; i++) {
      const on = i < of.length && of[i] >= a && of[i] <= b;
      if (on && from < 0) from = i;
      if (on || from < 0) continue;
      // (all of it: a route that only joins the lap or leaves it there doesn't cross it)
      if (i - from > len * 0.8) out.push({ ...f, at: mid ? (from + i - 1) / 2 : from, ...(f.hall ? { len: i - from } : null) }); // (a hall's own doors: race meters are longer than the lap's there)
      from = -1;
    }
  }
  return out.sort((u, v) => u.at - v.at);
}

/** @param {Course} course @param {(number | [number, number])[]} run @param {number} D @returns {Generator<void, Partial<Course>>} */
function* routeOf(course, run, D) {
  const tr = lapOnce(course);
  yield;
  const P = buildPlan(course, tr), R = ROUTES[course.id];
  yield;
  /** @type {number[]} where each piece's meters are numbered from */ const from = [];
  let at = Math.ceil(course.lap) + 20;
  for (const p of R.pieces) { from.push(at); at += Math.ceil((p[4].at(-1)?.[0] ?? 0) * 1.1) + 20; }
  const legs = run.map((r) => (typeof r !== 'number' ? lapLeg(course, P, r[0], r[1]) : r < 0 ? pieceLeg(R.pieces[-1 - r], P, from[-1 - r], true) : pieceLeg(R.pieces[r], P, from[r], false)));
  yield;
  if (course.ease) legs.forEach((l, i) => { if (typeof run[i] !== 'number') byGround(l); });
  const J = joined(legs), [x, y, m, [of, back]] = evenly(J.X, J.Y, D, [J.of, J.back]), { k, ox, oy } = P.placed ?? { k: P.mk, ox: 0, oy: 0 };
  yield;
  /** @type {[number, number][]} */ const map = [];
  for (let i = 0; i <= D; i += 5) map.push([Math.round(((x[i] - ox) / k) * 1000) / 1000, Math.round(((oy - y[i]) / k) * 1000) / 1000]);
  if (D % 5) map.push([(x[D] - ox) / k, (oy - y[D]) / k]);
  return {
    lap: D, map, s: sections(legs, D), elev: heights(legs, D), features: featuresOn(course, of),
    route: { base: course, X: Float32Array.from(x), Y: Float32Array.from(y), of: Float32Array.from(of), back: Uint8Array.from(back), ...repeats(of), placed: P.placed ?? { k, ox, oy }, m },
  };
}
