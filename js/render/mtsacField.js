// Mt. SAC's training track beside the road by Lot L, as high as it is. The laser scan the course's land is from (2016) is
// older than the track: it has the field level with the road. USGS's scan of 2023 has the track flat at 222.6 m, level with the
// land behind it, and the road below its corner at 218.0 m: a planted bank between them, and the footbridge over the road
// running out level from the top of it, with a stair at its other end only (the aerial photograph of December 2026 shows the same).
// So the ground there is brought up to the footbridge's deck, for the picture; the race, which runs on its own profile, keeps
// it: wherever the course goes (a big race's start, the way from one lap to the next) the land stays as it was, and banks up beside it.

import { groundZ } from './ground.js';
import { clamp } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {{ x: number, y: number, tx: number, ty: number, half: number, go: number }} LotL where the footbridge is: its
 *   middle, along the road toward the Airstrip (tx, ty), half its length (the track to its right, the lot to its left), and
 *   which way its stair sets off along the road (1 toward the Airstrip) */

/** the track's edge, a few meters out from its fence @type {[number, number][]} */
const EDGE = [[278, -281], [289, -262], [357, -223], [383, -240], [436, -321], [350, -381], [341, -381]];
/** the deck over the road (m); how far from the course the land starts to rise, and how far on it is all the way up */
export const DECK = 5.35;
const FROM = 4.2, BANK = 3;

/** how far a point is outside an outline, the track's edge or another (0 inside) @param {number} x @param {number} y @param {[number, number][]} E */
function outside(x, y, E = EDGE) {
  let d = Infinity, inn = false;
  for (let i = 0, j = E.length - 1; i < E.length; j = i++) {
    const [ax, ay] = E[j], [bx, by] = E[i], ux = bx - ax, uy = by - ay, t = clamp(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1);
    d = Math.min(d, Math.hypot(ax + ux * t - x, ay + uy * t - y));
    if ((ay > y) !== (by > y) && x < (ux * (y - ay)) / uy + ax) inn = !inn;
  }
  return inn ? 0 : d;
}

/** how far up its bank a point is, 0 to 1, by how far it is from the course and from the track @param {View} v */
function bankOf(v) {
  const w = v.ways(), P = /** @type {number[]} */ ([]);
  for (let p = 0; p < w.n; p++) if (w.X[p] > 180 && w.X[p] < 520 && w.Y[p] > -470 && w.Y[p] < -140) P.push(w.X[p], w.Y[p], w.hwL[p]);
  return (/** @type {number} */ x, /** @type {number} */ y, from = FROM) => {
    const o = outside(x, y);
    if (o > 7) return 0;
    let d = Infinity;
    for (let i = 0; i < P.length; i += 3) d = Math.min(d, Math.hypot(P[i] - x, P[i + 1] - y) - P[i + 2]);
    return Math.min(clamp((d - from) / (from < FROM ? 0.8 : BANK), 0, 1), clamp((7 - o) / 4, 0, 1));
  };
}

/** @type {WeakMap<View, LotL | null>} */
const PLACED = new WeakMap();
/**
 * Where the footbridge over the Lot L road is (OpenStreetMap way 1228383237, 17.6 m, square across the road): from the training
 * track's corner to the island by the lot. A big race's start is so wide it is on both, and a longer race's way from one lap to
 * the next goes by the corner: then at the nearest place on along the road with its end on the bank and room for its stair.
 * @param {View} v @returns {LotL | null}
 */
export function lotL(v) {
  const had = PLACED.get(v);
  if (had !== undefined) return had;
  const [ax, ay, bx, by] = [343.3, -384.6, 352.7, -400.4], l = Math.hypot(bx - ax, by - ay), half = l / 2, tx = (by - ay) / l, ty = -(bx - ax) / l;
  const clear = v.clearOf(), bank = bankOf(v);
  /** @param {number} e along the road, away from the Airstrip @param {number} c across it, toward the lot @returns {LotL | null} */
  const at = (e, c) => {
    const x = (ax + bx) / 2 - tx * e - ty * c, y = (ay + by) / 2 - ty * e + tx * c;
    const on = (/** @type {number} */ u, /** @type {number} */ w) => /** @type {[number, number]} */ ([x + tx * u + ty * w, y + ty * u - tx * w]);
    for (const u of [-1.6, 0, 1.6]) for (const w of [half + 1.6, half + 3.4]) if (bank(...on(u, w)) < 1) return null;
    const free = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {number} */ w0, /** @type {number} */ w1) => {
      for (let i = 0; i <= 8; i++) for (let k = 0; k <= 8; k++) if (!clear(...on(u0 + ((u1 - u0) * i) / 8, w0 + ((w1 - w0) * k) / 8), 0.3)) return false;
      return true;
    };
    if (!free(-1.8, 1.8, -half - 3.1, -half + 1)) return null;
    const go = [1, -1].find((g) => free(1.8 * g, 9 * g, -half - 3, -half + 4.6));
    return go ? { x, y, tx, ty, half, go } : null;
  };
  const near = [];
  for (let e = 0; e <= 60; e += 2) for (let c = -3; c <= 3; c += 1) near.push([e, c]);
  let F = null;
  for (const [e, c] of near.sort((p, r) => p[0] + Math.abs(p[1]) - r[0] - Math.abs(r[1]))) if ((F = at(e, c))) break;
  PLACED.set(v, F);
  return F;
}

/** The ground brought up to the footbridge's deck, on its side of the course. @param {View} v @param {import('./ground.js').Ground} G */
export function raiseTrack(v, G) {
  const F = lotL(v);
  if (!F) return;
  const top = groundZ(G, F.x, F.y) + DECK, bank = bankOf(v), N = G.nx + 1;
  const col = (/** @type {number} */ x) => Math.round((x - G.x0) / G.C), row = (/** @type {number} */ y) => Math.round((y - G.y0) / G.C);
  // (on from the end of the bridge, corner to corner, as far as the bank goes)
  const x = F.x + F.ty * (F.half + 3), y = F.y - F.tx * (F.half + 3), todo = [row(y) * N + col(x)], seen = new Set(todo);
  for (let q = todo.pop(); q !== undefined; q = todo.pop()) {
    // (every corner around the deck's end is all the way up, so that it comes out level from side to side)
    const i = q % N, j = (q - i) / N, gx = G.x0 + i * G.C, gy = G.y0 + j * G.C, h = bank(gx, gy, Math.hypot(gx - x, gy - y) < G.C * 1.42 ? 2.6 : FROM);
    if (h <= 0 || i < 1 || j < 1 || i >= G.nx || j >= G.ny) continue;
    if (G.Z[q] < top) G.Z[q] += (top - G.Z[q]) * h;
    for (const k of [q - 1, q + 1, q - N, q + N]) if (!seen.has(k)) { seen.add(k); todo.push(k); }
  }
}

/** the campus by the course, from the avenue to the wall by the trail: the ground there is all built on, level @type {[number, number][]} */
const CAMPUS = [[118, 68], [-20, -5], [-32, -92], [36, -148], [118, -92], [165, -108], [262, -264], [298, -248], [336, -212], [338, -176], [352, -160], [352, 55], [330, 74]];
/** the land's heights as drawn: 1.8 times over, from the height the course has beside it */
const HIGH = 1.8, LOW = 2.6;
/** and no more than this over the land's own height: the knoll by the gymnasium came out higher than anything the course goes near */
const KNOLL = 203.2;
/**
 * The campus's ground as the scan has it (tools/lidar/regrade.py). Fitted to the course's profile it bent to that over some 60 m,
 * and the level decks and courts by it stood in a slope. Picture only: by the course it is left as it is.
 * @param {View} v @param {import('./ground.js').Ground} G @param {(x: number, y: number) => number} dem
 */
export function levelCampus(v, G, dem) {
  const w = v.ways(), N = G.nx + 1, P = /** @type {number[]} */ ([]);
  for (let p = 0; p < w.n; p += 2) if (w.X[p] > -60 && w.X[p] < 440 && w.Y[p] > -330 && w.Y[p] < 90) P.push(w.X[p], w.Y[p], w.hwL[p]);
  for (let j = Math.max(0, Math.floor((-280 - G.y0) / G.C)); j <= Math.min(G.ny, (85 - G.y0) / G.C); j++) for (let i = Math.max(0, Math.floor((-45 - G.x0) / G.C)); i <= Math.min(G.nx, (365 - G.x0) / G.C); i++) {
    const x = G.x0 + i * G.C, y = G.y0 + j * G.C, o = outside(x, y, CAMPUS);
    if (o >= 12) continue;
    const h = dem(x, y);
    let d = Infinity;
    for (let k = 0; k < P.length; k += 3) d = Math.min(d, Math.hypot(P[k] - x, P[k + 1] - y) - P[k + 2]);
    G.Z[j * N + i] += (Math.min(h * HIGH - LOW, h + KNOLL) - G.Z[j * N + i]) * clamp((d - 2.5) / 5, 0, 1) * (1 - o / 12);
  }
}
/** the shapes these are worked out from, as numbers (what the ground is kept under: groundStore.js) */
export const RAISED = [...EDGE.flat(), FROM, ...CAMPUS.flat(), HIGH, LOW, KNOLL];
