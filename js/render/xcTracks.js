// The running tracks cross country courses go onto (Mt. SAC's finish in Hilmer Lodge Stadium, Elgoibar's Mintxeta), whole,
// for the 3D ground (chaseGL.js): the 400 m of it whether the race runs there or not, its lanes and marks, and the field
// inside. Still things, made once.

import { onOval, ovalAround } from '../sim/plan.js';
import { PAVED } from '../data/paved.js';
import { SCRAPS } from '../data/roadScraps.js';

/** @typedef {import('../sim/plan.js').TrackOval} TrackOval */
/** @typedef {import('./chase.js').ChaseView} View */
/** a line of paint: its points, width (m), color @typedef {[number[][], number, string]} Mark */
/** a flat piece of the field: rows of points across it, its color, and what it's made of (0 grass, 1 the track's) @typedef {{ rows: number[][][], col: string | null }} Piece
 * (col null: the track's own surface) */

const WHITE = '#f1eee6';
/** the field inside, by course. pitch: its corners in the oval as the aerial photograph has them, m along
 * the straights from the middle and across; turf: grass from curb to curb as far as this along the way the straights lie (m
 * from the middle; under 0, from there on), the track's surface past it, with a soccer field marked on it, if any, so long and wide */
/** @type {Record<string, { pitch?: number[][], turf?: number, lines?: [number, number] }>} */
export const FIELDS = {
  mtsac: { pitch: [[-53.9, -26.9], [-55, 27.4], [59.6, 27.4], [59.9, -25.8]] },
  elgoibar: { turf: 51, lines: [92, 60] },
  lane: { turf: -57 },
  natchitoches: { pitch: [[-69, -10.8], [-68.8, 28], [51.6, 25.7], [50.9, -20.4]] },
  cabell: { turf: 55.5 },
  hpa: { pitch: [[-57.5, 20.7], [-56.3, -24.4], [56.8, -26.7], [58.3, 28.9]] },
};

/** the tracks of a race's course @param {View} v @returns {TrackOval[]} */
export const tracksOf = (v) => {
  if (v.sc.course.track) return [];
  const own = v.sc.race?.plan?.ovals ?? [], more = OVALS[v.sc.course.id];
  return more ? [...own, more] : own;
};
/** the ones there are at a venue whose race runs only a bit of them (paved.js), as if the course went onto them
 * @type {Record<string, TrackOval>} */
const OVALS = Object.fromEntries(Object.entries(PAVED).flatMap(([id, { oval: o }]) => (o
  ? [[id, { x: o.at[0], y: o.at[1], ux: o.u[0], uy: o.u[1], str: o.str, r: o.r, w: o.w, a: 0, b: 0, t0: 0, dir: 1 }]] : [])));
/** a course's track's color, if not the usual red @param {{ sc: { course: { id: string, oval400?: { col?: string } } } }} v */
export const trackColor = (v) => v.sc.course.oval400?.col ?? PAVED[v.sc.course.id]?.oval?.col ?? null;

/** What a running track has at a world point: its surface, the turf inside, or null, neither; its surface taken to be this much
 * wider (m). @param {View} v @param {number} x @param {number} y @param {number} [more] @returns {'track' | 'turf' | null} */
export function trackAt(v, x, y, more = 0) {
  for (const o of tracksOf(v)) {
    const a = (x - o.x) * o.ux + (y - o.y) * o.uy, b = (y - o.y) * o.ux - (x - o.x) * o.uy;
    const d = Math.hypot(Math.max(0, Math.abs(a) - o.str / 2), b) - o.r;
    if (d > o.w + more) continue;
    const F = FIELDS[v.sc.course.id];
    if (d < 0 && !F && o === OVALS[v.sc.course.id]) continue; // (the field inside left as the ground is)
    const turf = F?.turf ?? 0;
    let green = !!turf && a * Math.sign(turf) < Math.abs(turf);
    const inside = (/** @type {number[][]} */ P, /** @type {number} */ k, /** @type {number} */ u) => u > Math.min(...P.map((c) => c[k])) && u < Math.max(...P.map((c) => c[k]));
    if (F?.pitch) green = inside(F.pitch, 0, a) && inside(F.pitch, 1, b);
    return d < 0 && green ? 'turf' : 'track';
  }
  return null;
}
/** a point from the oval's middle: a along its straights, b across @param {TrackOval} o @param {number} a @param {number} b */
const from = (o, a, b) => [o.x + a * o.ux - b * o.uy, o.y + a * o.uy + b * o.ux];
/** a row of n + 1 points from p to q @param {number[]} p @param {number[]} q @param {number} n */
const row = (p, q, n) => Array.from({ length: n + 1 }, (_, i) => [p[0] + ((q[0] - p[0]) * i) / n, p[1] + ((q[1] - p[1]) * i) / n]);

/** The surfaces: inside the curb first, then the running surface all the way around. @param {View} v @param {TrackOval} o @returns {Piece[]} */
export function trackPieces(v, o) {
  const F = FIELDS[v.sc.course.id] ?? {}, end = o.str / 2 + o.r, L = ovalAround(o);
  /** the field from a0 to a1 along, curb to curb (and a little under it) @param {number} a0 @param {number} a1 */
  const field = (a0, a1) => {
    // (a row every 3 m of the curb, not of the way along: around a bend's end those were 14 m of the curb apart, and between them,
    // straight across, a strip up to a meter and a half wide of the ground under it all showed inside the curb)
    const arc = (/** @type {number} */ a) => Math.sign(a) * (Math.min(Math.abs(a), o.str / 2) + o.r * Math.asin(Math.min(1, Math.max(0, Math.abs(a) - o.str / 2) / o.r)));
    const back = (/** @type {number} */ q) => Math.sign(q) * (Math.min(Math.abs(q), o.str / 2) + o.r * Math.sin(Math.max(0, Math.abs(q) - o.str / 2) / o.r));
    const q0 = arc(a0), q1 = arc(a1), n = Math.max(1, Math.ceil((q1 - q0) / 3));
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = i === n ? a1 : back(q0 + ((q1 - q0) * i) / n), past = Math.max(0, Math.abs(a) - o.str / 2), h = Math.sqrt(Math.max(0, o.r ** 2 - past ** 2)) + 0.3;
      return row(from(o, a, -h), from(o, a, h), 18);
    });
  };
  /** @type {Piece[]} */ const out = [];
  const past = (F.turf ?? 0) < 0, cut = Math.min(end, F.turf ?? -end), whole = o !== OVALS[v.sc.course.id];
  if (cut > -end && (whole || !past)) out.push({ rows: field(-end, cut), col: past ? null : 'turf' });
  if ((whole || F.pitch) && cut < end) out.push({ rows: field(cut, end), col: past ? 'turf' : null });
  if (F.pitch) { const [A, B, C, D] = F.pitch.map(([p, q]) => from(o, p, q)), a = row(A, D, 29), b = row(B, C, 29); out.push({ rows: a.map((p, i) => row(p, b[i], 18)), col: 'turf' }); }
  const n = Math.ceil(L / 2);
  out.push({ rows: Array.from({ length: n + 1 }, (_, i) => Array.from({ length: 5 }, (_u, k) => onOval(o, (i / n) * L, (k / 4 - 0.5) * o.w))), col: null });
  return out;
}

/**
 * The paint: the lane lines, the curb, the finish line at the end of the home straight, where the 400 m starts in each lane
 * and the 200 m's, and the soccer field's lines. @param {View} v @param {TrackOval} o @returns {Mark[]}
 */
export function trackMarks(v, o) {
  /** @type {Mark[]} */ const out = [];
  const L = ovalAround(o), R = o.r + o.w / 2, B = Math.PI * R, F = FIELDS[v.sc.course.id] ?? {};
  const n = Math.ceil(L), LANES = v.sc.course.oval400?.lanes ?? PAVED[v.sc.course.id]?.oval?.lanes ?? 8;
  const lane = o.w / LANES;
  const wide = /** @type {Record<number, number>} */ ({ 0: 0.12, [LANES]: 0.08 });
  for (let k = 0; k <= LANES; k++) out.push([Array.from({ length: n + 1 }, (_, i) => onOval(o, (i / n) * L, k * lane - o.w / 2)), wide[k] ?? 0.05, WHITE]);
  // (runners go around with the field on their left, which is the way onOval counts; the home straight is the one the course finishes
  // on, or by the grandstand)
  const fin = v.sc.course.id === 'mtsac' ? L : B + o.str;
  /** across lanes k0 to k1, t meters around @param {number} t @param {number} k0 @param {number} k1 @param {number} w */
  const across = (t, k0, k1, w) => out.push([row(onOval(o, t, k0 * lane - o.w / 2), onOval(o, t, k1 * lane - o.w / 2), 2), w, WHITE]);
  across(fin, 0, LANES, 0.1);
  // a lane's start is ahead of the line by what its bends are longer than lane one's: here in meters down the middle of the track
  /** @param {number} t from the line, back a straight and bends @param {number} bends how many are still to run */
  const starts = (t, bends) => {
    for (let k = 1; k <= LANES; k++) across(t + (bends * Math.PI * lane * (k - 1) * R) / (o.r + (k - 0.5) * lane), k - 1, k, 0.07);
  };
  starts(fin, 2); starts(fin + B + o.str, 1);
  if (F.lines) {
    const [a, b] = F.lines, m = F.turf ? F.turf - a / 2 - 3 : 0; // (its goal line a little short of where the turf ends)
    /** @param {number[][]} P */
    const line = (P) => { for (let i = 0; i + 1 < P.length; i++) out.push([row(from(o, m + P[i][0], P[i][1]), from(o, m + P[i + 1][0], P[i + 1][1]), Math.max(1, Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / 2))), 0.12, '#d6dccb']); };
    line([[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2], [-a / 2, -b / 2]]);
    line([[0, -b / 2], [0, b / 2]]);
    out.push([Array.from({ length: 37 }, (_, i) => from(o, m + 9.15 * Math.cos((i / 36) * 2 * Math.PI), 9.15 * Math.sin((i / 36) * 2 * Math.PI))), 0.12, '#d6dccb']);
    for (const e of [-1, 1]) line([[(e * a) / 2, -20.15], [e * (a / 2 - 16.5), -20.15], [e * (a / 2 - 16.5), 20.15], [(e * a) / 2, 20.15]]);
  }
  return out;
}

/**
 * How far inside the course's edge (and m more) a point is, by the course's lap meter p; under 0: outside. Square to its
 * way: a big race's start is 80 m across, and by the distance alone it reached as far back behind the line, where nobody
 * runs, so what stands there was left out. (10 m behind the line are kept clear.)
 * @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, TX: ArrayLike<number>, TY: ArrayLike<number>, hwL: ArrayLike<number>, sc: { track: { offset: number } } }} v
 * @param {number} p @param {number} x @param {number} y @param {number} m
 */
export function alongside(v, p, x, y, m) {
  const dx = x - v.X[p], dy = y - v.Y[p], tx = v.TX[p], ty = v.TY[p], l = dx * tx + dy * ty;
  return l > 2.5 + m || l < -(p - v.sc.track.offset >= 0 && p - v.sc.track.offset < 2 ? 10 : 2.5 + m) ? -1 : v.hwL[p] + m - Math.abs(dx * ty - dy * tx);
}
/** How far out the rail of a footbridge the course runs over stands: at its edge, or past it where the way bends, clear of
 * the runners (structures.js pathDeck; its planks go on to it, chaseGL.js courseMesh). @param {import('./chase.js').ChaseView} v
 * @param {number} s @param {number} sd -1 the left, 1 the right */
export function railOut(v, s, sd) {
  const q = v.at(s), p = Math.round(v.lapPos(s));
  let o = v.hw(s);
  for (let k = 0; k < 12; k++, o += 0.15) {
    const [x, y] = v.side(q, sd * (o + 0.12));
    if ([-4, -3, -2, -1, 0, 1, 2, 3, 4].every((e) => alongside(v, (p + e + v.lap) % v.lap, x, y, 0.2) <= 0)) break;
  }
  return o;
}

/** whether a point is on the way from one lap to the next, or within m of it @param {View} v @param {number} x @param {number} y @param {number} m */
export function onLink(v, x, y, m) {
  const l = v.link, w = l && { ...l, hwL: l.hw, sc: { track: { offset: v.sc.track.linkAt(0) } } };
  for (let i = 0; w && i < w.m; i++) if (alongside(w, i, x, y, m) > 0) return true;
  return false;
}

/** a strip or band of a venue's other ground (paved.js) as rows of points across it, one every few meters
 * @typedef {{ rows: number[][][], g: import('../data/paved.js').Ground }} Laid */
/** @type {Map<string, Laid[]>} */ const LAID = new Map();
/** a venue's other ground, laid out (once) @param {View} v @returns {Laid[]} */
export function groundOf(v) {
  const id = v.sc.course.id, got = LAID.get(id);
  if (got) return got;
  const at = PAVED[id];
  if (at?.more && !at.ground) return []; // (still on its way)
  const out = (at?.ground ?? []).map((g) => {
    /** @type {number[][][]} */ let rows;
    if (g.way) {
      const P = smooth(g.way, !!g.ring), N = P.length, wide = Math.max(...g.way.map((p) => p[2])), n = Math.max(2, Math.ceil(wide / 5));
      rows = P.map(([x, y, w], i) => {
        const a = P[g.ring ? (i + N - 2) % (N - 1) : Math.max(0, i - 1)], b = P[g.ring ? (i + 1) % (N - 1) : Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, o = g.ring ? 0 : -w / 2; // (to its left)
        return row([x + nx * o, y + ny * o], [x + nx * (o + w), y + ny * (o + w)], n);
      });
    } else {
      const [A, B] = /** @type {[number[][], number[][]]} */ (g.band);
      rows = [];
      // (each side curved through its points, as many places down one as down the other)
      if (g.curve) {
        const w = Math.max(...A.map((p, k) => Math.hypot(p[0] - B[k][0], p[1] - B[k][1]))), m = Math.max(2, Math.ceil(w / 6));
        for (let i = 0; i + 1 < A.length; i++) {
          const n = Math.max(1, Math.ceil(Math.max(Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]), Math.hypot(B[i + 1][0] - B[i][0], B[i + 1][1] - B[i][1])) / 1.5));
          for (let k = i ? 1 : 0; k <= n; k++) rows.push(row(curveAt(A, i, k / n), curveAt(B, i, k / n), m));
        }
      } else for (let i = 0; i + 1 < A.length; i++) {
        const n = Math.max(1, Math.ceil(Math.max(Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]), Math.hypot(B[i + 1][0] - B[i][0], B[i + 1][1] - B[i][1])) / 5));
        const m = Math.max(2, Math.ceil(Math.max(...A.map((p, k) => Math.hypot(p[0] - B[k][0], p[1] - B[k][1]))) / 6)), a = row(A[i], A[i + 1], n), b = row(B[i], B[i + 1], n);
        for (let k = i ? 1 : 0; k <= n; k++) rows.push(row(a[k], b[k], m));
      }
    }
    return { rows, g };
  });
  LAID.set(id, out);
  return out;
}

/** t of the way from point i of an open line to the next, on the curve through them all (by the root of how far apart they are:
 * no loop nor overshoot where a short piece meets a long one) @param {number[][]} P @param {number} i @param {number} t */
function curveAt(P, i, t) {
  const b = P[i], c = P[i + 1], a = P[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]], d = P[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]];
  const far = (/** @type {number[]} */ p, /** @type {number[]} */ q) => Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])) || 1e-3;
  const t1 = far(a, b), t2 = t1 + far(b, c), t3 = t2 + far(c, d), u = t1 + (t2 - t1) * t;
  const on = (/** @type {number[]} */ p, /** @type {number[]} */ q, /** @type {number} */ u0, /** @type {number} */ u1) => [0, 1].map((k) => (p[k] * (u1 - u) + q[k] * (u - u0)) / (u1 - u0));
  const ab = on(a, b, 0, t1), bc = on(b, c, t1, t2), cd = on(c, d, t2, t3);
  return on(on(ab, bc, 0, t2), on(bc, cd, t1, t3), t1, t2);
}

/** a line of points [x, y, width] with a point every 4 m or so, curved through them @param {number[][]} P @param {boolean} ring */
function smooth(P, ring) {
  const N = P.length, at = (/** @type {number} */ i) => P[ring ? (i + N) % N : Math.max(0, Math.min(N - 1, i))];
  /** @type {number[][]} */ const out = [];
  for (let i = 0; i < (ring ? N : N - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 4));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1, 2].map((j) => (j === 2 ? b[2] + (c[2] - b[2]) * t
        : 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))));
    }
  }
  out.push(ring ? [...out[0]] : [...P[N - 1]]);
  return out;
}

/** the four-sided pieces of a venue's other ground by the 16 m square, a meter to spare: a tuft asks about its place as it's
 * planted, and a speedway is a thousand pieces @type {Map<string, Map<number, number[][][]>>} */
const SQUARES = new Map();
const SQ = 16, sq = (/** @type {number} */ a, /** @type {number} */ b) => (a + 4096) * 8192 + b + 4096;
/** @param {View} v */
function squaresOf(v) {
  const id = v.sc.course.id, got = SQUARES.get(id);
  if (got) return got;
  /** @type {Map<number, number[][][]>} */ const M = new Map();
  const four = groundOf(v).filter(({ g }) => !g.litter).flatMap(({ rows }) => rows.slice(1).map((b, i) => [rows[i][0], rows[i][b.length - 1], b[b.length - 1], b[0]]));
  for (const q of four) {
    const lo = (/** @type {number} */ k) => Math.floor((Math.min(...q.map((p) => p[k])) - 1) / SQ), hi = (/** @type {number} */ k) => Math.floor((Math.max(...q.map((p) => p[k])) + 1) / SQ);
    for (let x = lo(0); x <= hi(0); x++) for (let y = lo(1); y <= hi(1); y++) { const k = sq(x, y); M.set(k, [...M.get(k) ?? [], q]); }
  }
  if (LAID.has(id)) SQUARES.set(id, M);
  return M;
}
/** whether a point is on a venue's other ground, or within m of it (a meter at the most)
 * @param {View} v @param {number} x @param {number} y @param {number} [m] */
export function onGround(v, x, y, m = 0) {
  // (looked through with no function made for it: asked for each tuft that comes into view)
  const L = squaresOf(v).get(sq(Math.floor(x / SQ), Math.floor(y / SQ)));
  if (L) for (let i = 0; i < L.length; i++) if (inFour(L[i], x, y, m)) return true;
  return false;
}
/** the mapped roads of asphalt */
const HARD = new Set(['m', 'l', 'p', 's']);
/** the pieces of the mapped roads (x0, y0, x1, y1, half as wide, its shoulders too, which road of asphalt, -1 for none, and whether it begins and ends there) by the same squares @type {WeakMap<any[][], Map<number, number[][]>>} */
const ROADS = new WeakMap();
/** the squares a piece of road is on: a square's length of it at a time (a long one's box would be most of the map) @param {number[]} piece @returns {Set<number>} */
function squaresAlong([x0, y0, x1, y1, h]) {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / SQ) || 1, on = new Set();
  const lo = (/** @type {number} */ a, /** @type {number} */ d) => Math.floor((a + Math.min(0, d) - h) / SQ), hi = (/** @type {number} */ a, /** @type {number} */ d) => Math.floor((a + Math.max(0, d) + h) / SQ);
  const dx = (x1 - x0) / n, dy = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + dx * i, b = y0 + dy * i;
    for (let x = lo(a, dx); x <= hi(a, dx); x++) for (let y = lo(b, dy); y <= hi(b, dy); y++) on.add(sq(x, y));
  }
  return on;
}
/** @param {any[][]} roads [kind, how wide, bits (2: a bridge), x, y, ...] */
function roadSquares(roads) {
  const got = ROADS.get(roads);
  if (got) return got;
  /** @type {Map<number, number[][]>} */ const M = new Map();
  for (const [i, r] of roads.entries()) if (!(r[2] & 2)) for (let k = 3; k + 3 < r.length; k += 2) { // (the grass grows under a bridge)
    const piece = [...r.slice(k, k + 4), r[1] / 2 + 0.8, HARD.has(r[0]) ? i : -1, k === 3 ? 1 : 0, k + 5 >= r.length ? 1 : 0];
    for (const q of squaresAlong(piece)) M.set(q, [...M.get(q) ?? [], piece]);
  }
  ROADS.set(roads, M);
  return M;
}
/** whether a point is on one of the mapped roads around the course, as they are drawn @param {{ roads?: any[][] }} v @param {number} x @param {number} y */
export function onRoad(v, x, y) {
  const L = v.roads?.length ? roadSquares(v.roads).get(sq(Math.floor(x / SQ), Math.floor(y / SQ))) : undefined;
  if (L) for (let i = 0; i < L.length; i++) { // (nothing made: rows are planted as the race goes)
    const q = L[i], dx = q[2] - q[0], dy = q[3] - q[1], t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1)));
    const a = q[0] + dx * t - x, b = q[1] + dy * t - y;
    if (a * a + b * b < q[4] * q[4]) return true;
  }
  return false;
}
/** whether a point is on the asphalt of a mapped road (its shoulders not) but the one named @param {any[][]} roads @param {number} x @param {number} y @param {number} [but] */
export function onAsphalt(roads, x, y, but = -1) {
  const L = roadSquares(roads).get(sq(Math.floor(x / SQ), Math.floor(y / SQ)));
  return !!L && L.some((q) => {
    if (q[5] < 0 || q[5] === but) return false;
    const dx = q[2] - q[0], dy = q[3] - q[1], l2 = dx * dx + dy * dy || 1, u = ((x - q[0]) * dx + (y - q[1]) * dy) / l2, t = Math.max(0, Math.min(1, u)), in5 = 0.5 / Math.sqrt(l2);
    if (q[6] && u < in5 || q[7] && u > 1 - in5) return false; // (square at its ends: where the road goes on as another, its lines do too)
    return Math.hypot(q[0] + dx * t - x, q[1] + dy * t - y) < q[4] - 0.8;
  });
}
/** the four corners of each piece of the asphalt laid by hand over the ground, one after another: for the mapped roads' own curbs and lines not to show
 * through it (chaseRoads.js roadGeom, on the worker) @param {View} v */
export function laidAsphalt(v) {
  const fan = (/** @type {number[]} */ p) => Array.from({ length: Math.ceil((p.length / 2 - 2) / 2) }, (_, i) => { const a = 2 + i * 4, b = Math.min(a + 4, p.length - 2); return [p[0], p[1], p[a], p[a + 1], p[a + 2], p[a + 3], p[b], p[b + 1]]; }).flat();
  return Float64Array.from([...(SCRAPS[v.sc.course.id] ?? []).flatMap(fan), ...groundOf(v).flatMap(({ rows, g }) => (g.surf !== 'road' && g.surf !== 'paved' || !g.over ? [] : rows.slice(1).flatMap((b, j) => { const a = rows[j]; return [...a[0], ...a[a.length - 1], ...b[b.length - 1], ...b[0]]; })))]);
}
/** whether a point is on that @param {Float64Array} L laidAsphalt @returns {(x: number, y: number) => boolean} */
export function onLaid(L) {
  /** @type {Map<number, number[][][]>} */ const M = new Map();
  for (let o = 0; o < L.length; o += 8) {
    const q = [0, 2, 4, 6].map((k) => [L[o + k], L[o + k + 1]]), lo = (/** @type {number} */ k) => Math.floor(Math.min(...q.map((p) => p[k])) / SQ), hi = (/** @type {number} */ k) => Math.floor(Math.max(...q.map((p) => p[k])) / SQ);
    for (let x = lo(0); x <= hi(0); x++) for (let y = lo(1); y <= hi(1); y++) { const k = sq(x, y), G = M.get(k); if (G) G.push(q); else M.set(k, [q]); }
  }
  return (x, y) => !!M.get(sq(Math.floor(x / SQ), Math.floor(y / SQ)))?.some((q) => inFour(q, x, y, 0));
}
/** A laid road's gravel shoulders, each in the lengths that show: not across other asphalt, where they were a curb in the middle of a road.
 * @param {View & { roads?: any[][] }} v @param {number} i which of groundOf @returns {{ rows: number[][][], end: 0 | 1 }[]} */
export function shouldersOf(v, i) {
  const L = groundOf(v), { rows } = L[i], all = /** @type {{ rows: number[][][], end: 0 | 1 }[]} */ ([]);
  const under = (/** @type {number} */ x, /** @type {number} */ y) => (!!v.roads && onAsphalt(v.roads, x, y))
    || L.some(({ rows: R, g }, k) => k !== i && (g.surf === 'road' || g.surf === 'paved') && R.some((b, j) => j > 0 && Math.abs(b[0][0] - x) + Math.abs(b[0][1] - y) < 120 && inFour([R[j - 1][0], R[j - 1][R[j - 1].length - 1], b[b.length - 1], b[0]], x, y, 0)));
  for (const end of /** @type {(0 | 1)[]} */ ([0, 1])) {
    /** @type {number[][][]} */ let run = [];
    const done = () => { if (run.length > 1) all.push({ rows: run, end }); run = []; };
    for (const r of rows) {
      const a = r[end ? r.length - 1 : 0], b = r[end ? r.length - 2 : 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, o = [a[0] + ((a[0] - b[0]) * 0.8) / l, a[1] + ((a[1] - b[1]) * 0.8) / l];
      if (under(a[0] + (o[0] - a[0]) / 2, a[1] + (o[1] - a[1]) / 2)) done(); else run.push(end ? [a, o] : [o, a]);
    }
    done();
  }
  return all;
}
/** the lines painted on a venue's roads (paved.js paint), as mtsacProps.js coursePaint's @param {View} v @returns {[number[][], number, string, [number, number] | null][]} */
export function roadPaint(v) {
  return (PAVED[v.sc.course.id]?.paint ?? []).map(({ line, w = 0.12, col = '#e8e6de', dash = null }) => {
    // (a point every meter: farther apart, the land rose over it between them, and it was a row of dots)
    const P = smooth(line.map(([x, y]) => [x, y, 0]), false).map(([x, y]) => [x, y]);
    return [P.flatMap((a, i) => { const b = P[i + 1]; return b ? row(a, b, Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))).slice(0, -1) : [a]; }), w, col, dash];
  });
}
/** whether something r meters around standing at a point would be on a venue's other ground or its track (paved.js): a tent, a
 * bus, a fan @param {View} v @param {number} x @param {number} y @param {number} r */
export function standsOn(v, x, y, r) {
  if (!PAVED[v.sc.course.id]) return false;
  if (trackAt(v, x, y, r) === 'track' || onGround(v, x, y, 1)) return true;
  for (let q = 1; q <= r; q++) for (let k = 0; k < 8; k++) if (onGround(v, x + q * Math.cos((k * Math.PI) / 4), y + q * Math.sin((k * Math.PI) / 4))) return true;
  return false;
}
/** whether a point is on a venue's own marked running surface (paved.js): its oval, a chute, the high jump's apron
 * @param {View} v @param {number} x @param {number} y */
export const ownTrack = (v, x, y) => {
  const id = v.sc.course.id;
  return (!!OVALS[id] && trackAt(v, x, y) === 'track') || (onGround(v, x, y) && groundOf(v).some(({ rows, g }) => g.surf === 'track' && rows.some((b, i) => i > 0 && inFour([rows[i - 1][0], rows[i - 1][b.length - 1], b[b.length - 1], b[0]], x, y, 0))));
};
/** whether a point is in a four-sided piece, or within m of an edge of it @param {number[][]} q @param {number} x @param {number} y @param {number} m */
function inFour(q, x, y, m) {
  let s = 0; // (of its four sides, how many it's to the left of, less how many to the right)
  for (let k = 0; k < 4; k++) {
    const [px, py] = q[k], ux = q[(k + 1) % 4][0] - px, uy = q[(k + 1) % 4][1] - py;
    s += ux * (y - py) - uy * (x - px) > 0 ? 1 : -1;
    if (!m) continue;
    const t = Math.max(0, Math.min(1, ((x - px) * ux + (y - py) * uy) / (ux * ux + uy * uy || 1)));
    if (Math.hypot(x - px - t * ux, y - py - t * uy) < m) return true;
  }
  return Math.abs(s) === 4;
}
/**
 * Whether the course at its meter p is drawn as the ground it lies on. paved.js has its bare stretches in the traced lap's meters:
 * a race on a real route is asked which of those it is on. @param {{ sc: { course: import('../sim/types.js').Course } }} v @param {number} p
 */
export function bareAt({ sc: { course } }, p) {
  const bare = PAVED[course.id]?.bare, of = course.route?.of;
  if (!bare) return false;
  const q = of ? of[Math.min(Math.round(p), of.length - 1)] : p;
  return bare.some(([a, b]) => q >= a && q <= b);
}
