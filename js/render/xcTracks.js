// The running tracks cross country courses go onto (Mt. SAC's finish in Hilmer Lodge Stadium, Elgoibar's Mintxeta), whole,
// for the 3D ground (chaseGL.js): the 400 m of it whether the race runs there or not, its lanes and marks, and the field
// inside. Still things, made once.

import { onOval, ovalAround } from '../sim/plan.js';

/** @typedef {import('../sim/plan.js').TrackOval} TrackOval */
/** @typedef {import('./chase.js').ChaseView} View */
/** a line of paint: its points, width (m), color @typedef {[number[][], number, string]} Mark */
/** a flat piece of the field: rows of points across it, its color, and what it's made of (0 grass, 1 the track's) @typedef {{ rows: number[][][], col: string | null }} Piece
 * (col null: the track's own surface) */

const WHITE = '#f1eee6';
/** the field inside, by course. pitch: its corners in the oval as the aerial photograph has them, m along
 * the straights from the middle and across; turf: grass from curb to curb as far as this along the way the straights lie (m
 * from the middle), the track's surface past it, with a soccer field marked on it, so long and wide */
/** @type {Record<string, { pitch?: number[][], turf?: number, lines?: [number, number] }>} */
const FIELDS = {
  mtsac: { pitch: [[-53.9, -26.9], [-55, 27.4], [59.6, 27.4], [59.9, -25.8]] },
  elgoibar: { turf: 51, lines: [92, 60] },
};

/** the tracks of a race's course @param {View} v @returns {TrackOval[]} */
export const tracksOf = (v) => (v.sc.course.track ? [] : v.sc.race?.plan?.ovals ?? []);

/** What a running track has at a world point: its surface, the turf inside, or null, neither; its surface taken to be this much
 * wider (m). @param {View} v @param {number} x @param {number} y @param {number} [more] @returns {'track' | 'turf' | null} */
export function trackAt(v, x, y, more = 0) {
  for (const o of tracksOf(v)) {
    const a = (x - o.x) * o.ux + (y - o.y) * o.uy, b = (y - o.y) * o.ux - (x - o.x) * o.uy;
    const d = Math.hypot(Math.max(0, Math.abs(a) - o.str / 2), b) - o.r;
    if (d > o.w + more) continue;
    const F = FIELDS[v.sc.course.id];
    let green = a < (F?.turf ?? -1e9);
    if (F?.pitch) green = Math.abs(a) < 58 && Math.abs(b) < 27;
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
    const n = Math.max(1, Math.ceil((a1 - a0) / 3));
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n, past = Math.max(0, Math.abs(a) - o.str / 2), h = Math.sqrt(Math.max(0, o.r ** 2 - past ** 2)) + 0.3;
      return row(from(o, a, -h), from(o, a, h), 18);
    });
  };
  /** @type {Piece[]} */ const out = [];
  const cut = Math.min(end, F.turf ?? -end);
  if (cut > -end) out.push({ rows: field(-end, cut), col: 'turf' });
  if (cut < end) out.push({ rows: field(cut, end), col: null });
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
  const n = Math.ceil(L), LANES = v.sc.course.oval400?.lanes ?? 8;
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

/** whether a point is on the way from one lap to the next, or within m of it @param {View} v @param {number} x @param {number} y @param {number} m */
export function onLink(v, x, y, m) {
  const l = v.link, w = l && { ...l, hwL: l.hw, sc: { track: { offset: v.sc.track.linkAt(0) } } };
  for (let i = 0; w && i < w.m; i++) if (alongside(w, i, x, y, m) > 0) return true;
  return false;
}
