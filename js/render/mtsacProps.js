// Mt. SAC course-specific 3D scenery and track-finish rendering for the behind view (chase.js):
// Hilmer Lodge Stadium track lanes, curb, infield turf and grandstands; Airstrip & Lot L road
// markings; wooden split-rail fences, chain-link fences, Goff's Gauntlet stadium wall, the Lot L
// overhead steel truss pedestrian bridge, Gateway Parking Structure, Reservoir Hill radio tower,
// and video-accurate tree groves.

import { hexInt, shade } from '../util.js';
import { rnd as H1 } from './pixelGround.js';
import { PROJ, SIDE } from './sceneryShared.js';
import { onOval, ovalAround } from '../sim/plan.js';
import { lotL } from './mtsacField.js';
import { groundOf, onGround, onLink, trackAt } from './xcTracks.js';
import { inSight, sameGround } from './standers.js';
import { VEIL, darker, drawCells, letGo, veil } from './kept.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {[number, number, number]} Vec3 */

/** where the course comes onto the Hilmer Lodge Stadium track (lap meters) */
export const TRACK0 = 4457;
/** @param {number} s @param {[number, number][]} spans */
function inSpans(s, spans) {
  for (let i = 0; i < spans.length; i++) if (s >= spans[i][0] && s <= spans[i][1]) return true;
  return false;
}

/**
 * The course meter, as everything here is placed by, at race meter s. The 3-mile race starts at course meter 0 and the two
 * are the same; the longer ones start partway around the lap to finish where it does, and by race meters the fences,
 * the road's lines, the wall and the stands stood hundreds of meters from their places. Before the start s itself (nothing
 * is there), and -1 on the way from one lap to the next; past the line on from the lap's end.
 * @param {{ lap: number, D: number, linkAt?: (s: number) => number }} tr @param {number} s
 */
export const mtsacMeter = (tr, s) => {
  if (s < 0 || tr.D === tr.lap) return s;
  if ((tr.linkAt?.(s) ?? -1) >= 0) return -1;
  return s >= tr.D ? tr.lap + s - tr.D : (((s - tr.D) % tr.lap) + tr.lap) % tr.lap;
};

/** the planted beds by the road behind the trees: its curb, and the fence behind the bed */
const CURB = [[452, -325], [445, -329], [438, -332.7], [430, -337.5], [420, -343], [412, -347.3], [404, -352.5], [396, -357.6], [388, -362.8], [380, -367.8], [370, -374], [360, -379.6], [352, -384], [344, -388.6], [335, -393.8]];
const BED_TREES = [[351, -379.6, 5, 2.5], [365.4, -371.6, 4.8, 2.4], [371.6, -366.8, 5.4, 2.6], [383, -359.6, 5.4, 2.8], [412.5, -342.6, 7.5, 3.4], [357, -394.6, 4.6, 2.2]];
/** the trees as they stand, and the beds' own: those over the road stand at its edge, their crowns out over it
 * @template {{ x: number, y: number, h: number, base: number, r: ArrayLike<number> }} T @param {T[]} T0 @param {ArrayLike<number>} X @param {ArrayLike<number>} Y @returns {T[]} */
export function mtsacBed(T0, X, Y) {
  const all = T0.map((t) => {
    if (!(t.base > 0) || t.x < 330 || t.x > 470 || t.y > -315 || t.y < -412) return t;
    let b = 0, d = 4.8;
    for (let s = 2450; s < 2620; s++) { const q = Math.hypot(t.x - X[s], t.y - Y[s]); if (q < d) { d = q; b = s; } }
    if (!b) return t;
    const dx = X[b + 3] - X[b - 3], dy = Y[b + 3] - Y[b - 3], l = Math.hypot(dx, dy);
    return { ...t, x: X[b] - (4.8 * dy) / l, y: Y[b] + (4.8 * dx) / l };
  });
  const add = (/** @type {any} */ t) => all.push(t);
  for (const [x, y, h, r] of BED_TREES) add({ x, y, h, base: h * 0.3, r: [0.75, 1, 0.85, 0.45].map((k) => k * r) });
  for (let i = 0; i + 1 < CURB.length; i++) {
    const [a, b] = [CURB[i], CURB[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, sg = ny > 0 ? 1 : -1;
    for (let u = 0.4; u < l; u += 1.25) for (let o = 1; o < 7; o += 1.2) {
      const k = H1(Math.round((i * 40 + u) * 10), Math.round(o * 10)), x = a[0] + ((b[0] - a[0]) * u) / l + sg * nx * (o + 0.4 * k), y = a[1] + ((b[1] - a[1]) * u) / l + sg * ny * (o + 0.4 * k);
      const back = x > 434 ? -326.6 + (x - 434) * 0.16 : x > 356 ? -374.6 + (x - 356) * 0.626 : x > 338 ? -384 + (x - 338) * 0.5 : -389;
      if (k < 0.16 || y > back || (x > 341 && x < 347.4 && y > -388.4) || BED_TREES.some((t) => Math.hypot(t[0] - x, t[1] - y) < 0.8)) continue;
      add({ x, y, h: 0.4 + 0.35 * k, base: 0, r: [0.38, 0.42, 0.36, 0.2] });
    }
  }
  return all;
}

// Video-accurate Mt. SAC zones (meters along the 4,828 m 3-mile layout, traced from the HS map of 10/08/24)
// the Valley Loop is run twice on the one path (LOOP_A to LOOP_A + LOOP the first time), its fences the same both times
const LOOP_A = 160, LOOP = 744;
const WOOD_L = /** @type {[number, number][]} */ ([[181, 331], [708, 894], [181 + LOOP, 331 + LOOP], [708 + LOOP, 843 + LOOP],
  [2731, 2904], [3794, 3998], [4045, 4150]]);
const WOOD_R = /** @type {[number, number][]} */ ([[159, 181], [181, 297], [728, 843], [181 + LOOP, 297 + LOOP],
  [728 + LOOP, 843 + LOOP], [2731, 2904], [2928, 2993], [3960, 4034]]);
const CHAIN_L = /** @type {[number, number][]} */ ([[3031, 3171]]);
// (open where the race is on the road that comes in behind the trees)
const CHAIN_R = /** @type {[number, number][]} */ ([[2280, 2440]]);
const ROAD_LINES = /** @type {[number, number][]} */ ([[0, 159], [2572, 2689], [4038, 4160], [4245, 4262]]);
export const GAUNTLET_WALL = /** @type {[number, number][]} */ ([[4276, 4456]]);
// the black iron fence along the lawn's far side, between it and the parking lot (video 11:00)
const IRON_L = /** @type {[number, number][]} */ ([[4160, 4245]]);
/** the iron fence's offset past the course's edge */
const LAWN_W = 2;
const TREE_GROVES = /** @type {[number, number][]} */ ([[0, 159], [1299, 1760], [2416, 2572], [2796, 2904], [3171, 3395]]);

/** @type {WeakMap<object, Map<number, boolean>>} */
const crossCache = new WeakMap();
/** the course's even meters by the squares of land they could reach into, CELL m a side @type {WeakMap<object, { X: unknown, at: Map<number, number[]> }>} */
const METERS = new WeakMap(), CELL = 32, NONE = /** @type {number[]} */ ([]);
/** the even course meters that may be within their own half width and half a meter of (x, y). (All of them looked through for
 * each new length of fence was some 2,000 distances, each an object: up to 66 KB a frame at speed.)
 * @param {View} v @param {number} x @param {number} y */
function nearMeters(v, x, y) {
  let g = METERS.get(v);
  if (!g || g.X !== v.X) {
    METERS.set(v, (g = { X: v.X, at: new Map() }));
    for (let p = 0; p < v.lap; p += 2) {
      const r = v.hwL[p] + 1;
      for (let a = Math.floor((v.X[p] - r) / CELL); a <= Math.floor((v.X[p] + r) / CELL); a++) for (let b = Math.floor((v.Y[p] - r) / CELL); b <= Math.floor((v.Y[p] + r) / CELL); b++) {
        const k = a * 100003 + b, L = g.at.get(k);
        if (L) L.push(p); else g.at.set(k, [p]);
      }
    }
  }
  return g.at.get(Math.floor(x / CELL) * 100003 + Math.floor(y / CELL)) ?? NONE;
}
/**
 * Whether the fence at race meter m on one side would stand on another stretch of the course (the Valley Loop's fence ran
 * straight across the start's wide straight, which the loop crosses). @param {View} v @param {number} m @param {number} side
 */
function onOtherStretch(v, m, side) {
  let c = crossCache.get(v);
  if (!c) crossCache.set(v, (c = new Map()));
  const cm = mtsacMeter(v.sc.track, m), k = Math.round(cm / 2) * 2 + (side > 0 ? 0.5 : 0);
  let hit = c.get(k);
  if (hit === undefined) {
    const [x, y] = v.side(v.at(m), side * (v.hw(m) + 0.5)), { X, Y, hwL } = v, N = nearMeters(v, x, y);
    hit = false;
    for (let i = 0; i < N.length && !hit; i++) {
      const p = N[i];
      if (Math.abs(p - cm) < 40) continue;
      // (the Valley Loop's second time round is the same stretch as its first)
      if (Math.min(p, cm) >= LOOP_A - 20 && Math.max(p, cm) <= LOOP_A + 2 * LOOP + 20 && Math.abs(Math.abs(p - cm) - LOOP) < 40) continue;
      if (Math.hypot(X[p] - x, Y[p] - y) < hwL[p] + 0.5) hit = true;
    }
    c.set(k, hit);
  }
  return hit;
}

/** @type {WeakMap<object, Map<number, boolean>>} */
const standCache = new WeakMap();
/**
 * Whether what stands from off0 to off1 meters past the course's right edge at race meter s would stand on another
 * stretch of the course: raced further than a lap, the course is joined up into a loop (plan.js), which swings the
 * stadium over Goff's Gauntlet, and the stands were a wall across it.
 * @param {View} v @param {number} s @param {number} off0 @param {number} off1
 */
export function onStretch(v, s, off0, off1) {
  const tr = v.sc.track;
  if (tr.D <= tr.lap) return false; // (run as it lies on the map: nothing meets)
  let c = standCache.get(tr);
  if (!c) { // (all of it worked out at the first frame, before the gun, not as the stadium comes into view)
    standCache.set(tr, (c = new Map()));
    const base = tr.D - tr.lap;
    for (let p = GAUNTLET_WALL[0][0]; p <= tr.lap; p++) {
      if (p >= TRACK0) onStretch(v, base + p, RAIL, RAIL);
    }
  }
  const cm = mtsacMeter(tr, s), k = Math.round(cm) * 64 + Math.round(off1);
  let hit = c.get(k);
  if (hit === undefined) {
    const { X, Y, hwL, lap } = v, a = v.at(s);
    hit = false;
    for (let o = off0; o <= off1 + 1 && !hit; o += 2) {
      const [x, y] = v.side(a, v.hw(s) + o);
      for (let p = 0; p < lap && !hit; p += 2) {
        const q = Math.abs(p - cm);
        if (Math.min(q, lap - q) >= 40 && (X[p] - x) ** 2 + (Y[p] - y) ** 2 < (hwL[p] + 1.5) ** 2) hit = true;
      }
    }
    c.set(k, hit);
  }
  return hit;
}

/** the trail up Poop Out Hill, no longer raced (it lies in the closed ground on the 10/08/24 map): from the Valley
 * Loop's west side up over the hill to the path around the foot of Reservoir Hill, in map meters */
const POOP_OUT = [[391.1, 607.9], [362.9, 619.1], [340.4, 623.6], [314.2, 624.4], [287.9, 622.1], [265.4, 618.4],
  [242.9, 613.5], [220.4, 606.0], [201.7, 596.6], [184.8, 587.2], [167.9, 577.9], [154.8, 569.6], [142.4, 561.4]];
/** Mt. SAC's trails off the course, as world lines @param {View} v @returns {number[][][]} */
export function mtsacTrails(v) {
  if (v.sc.course.id !== 'mtsac') return [];
  const pl = v.placed ?? { k: v.mk, ox: 0, oy: 0 };
  return [POOP_OUT.map(([mx, my]) => [mx * pl.k + pl.ox, -my * pl.k + pl.oy])];
}

/** Video-accurate tree density for Mt. SAC: lush groves in shaded cuts, open chaparral on hills, none in stadium.
 * @param {number} p @returns {number[][]} */
export function mtsacTreeTries(p) {
  if (p >= TRACK0) return []; // Hilmer Lodge Stadium
  if (inSpans(p, TREE_GROVES)) return [[0.65, 1.5, 8], [0.45, 9, 26]];
  if (p >= 159 && p <= 1607) return [[0.06, 16, 40]]; // Valley Loop perimeter
  return []; // exposed Switchbacks ridge, Reservoir Hill, Return Airstrip, Gauntlet
}

/** Whether Mt. SAC has a permanent fence/wall at race meter s (suppresses generic XC ropes/stakes).
 * @param {{ lap: number, D: number }} tr @param {number} s */
export function mtsacFenced(tr, s) {
  const mm = mtsacMeter(tr, s);
  return mm >= TRACK0 || inSpans(mm, WOOD_L) || inSpans(mm, WOOD_R) || inSpans(mm, CHAIN_L) || inSpans(mm, CHAIN_R)
    || inSpans(mm, GAUNTLET_WALL) || inSpans(mm, IRON_L);
}

/** What edges Mt. SAC's course at race meter s on one side (-1 the runner's left, 1 the right): a wood fence, chain-link,
 * the Gauntlet's wall, the track's curb, or null for the usual tape. @param {{ lap: number, D: number }} tr @param {number} s @param {number} side
 * @returns {'wood' | 'chain' | 'wall' | 'track' | null} */
export function mtsacEdge(tr, s, side) {
  const mm = mtsacMeter(tr, s);
  if (mm >= TRACK0) return 'track';
  if (inSpans(mm, side < 0 ? WOOD_L : WOOD_R)) return 'wood';
  if (inSpans(mm, side < 0 ? CHAIN_L : CHAIN_R)) return 'chain';
  if (side > 0 && inSpans(mm, GAUNTLET_WALL)) return 'wall';
  return null;
}

/** Whether that side is roped: no fence, wall or track there. @param {{ lap: number, D: number }} tr @param {number} s @param {number} side */
export const mtsacRoped = (tr, s, side) => !mtsacEdge(tr, s, side) && !(side < 0 && inSpans(mtsacMeter(tr, s), IRON_L));

/** Shoulder overrides for track-finish sections (any XC course) and Mt. SAC's viewing lawn & stadium stands.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ d: number, vw: number }} o */
export function xcSpecialVerge(v, F, a, b, { d, vw }) {
  const ctx = F.ctx;
  if (a.terr === 'track' && !v.scn?.aerial) {
    // a track finish with no map of its ground: a turf infield on the left (-1), a concourse on the right (+1);
    // where the venue has a map (Mt. SAC) the shoulder is its own ground, the rest of the oval and the infield as they are
    const infield = [v.edge(a, -(a.hw + vw), 0), v.edge(b, -(b.hw + vw), 0), v.edge(b, -b.hw, 0), v.edge(a, -a.hw, 0)];
    v.poly(ctx, infield, F.fog('#4a7c34', d), true);
    const apron = [v.edge(a, a.hw, 0), v.edge(b, b.hw, 0), v.edge(b, b.hw + vw, 0), v.edge(a, a.hw + vw, 0)];
    v.poly(ctx, apron, F.fog('#989a96', d), true);
    return true; // the stands go up with the runners (mtsacItems)
  }
  return false;
}

/**
 * The paint on the Airstrip, for the 3D ground (chaseGL.js; a running track's: xcTracks.js): the double yellow line down its
 * middle, the dashed lane line in its west half (video 10:50), and its curbs; and the training track's football field. Painted along
 * the road itself (paved.js), once, however often and at whatever slant the course goes over it: along the course, they were a set
 * for each time it does, crossing each other and ending wherever it left the road.
 * Each is [points every meter or so, width (m), color, dash: [on, every] meters or null].
 * @param {View} v @returns {[number[][], number, string, [number, number] | null][]}
 */
export function coursePaint(v) {
  if (v.sc.course.id !== 'mtsac') return [];
  const R = groundOf(v)[0]?.rows;
  if (!R) return []; // (its paving didn't load: none to paint)
  /** a line along the road: how far across it, 0 to 1 from the first side given, and meters past that; from the first row to
   * where it gets to y @param {number} f @param {number} o @param {number} y */
  const along = (f, o, y) => {
    const P = R.map((r) => {
      const a = r[0], b = r[r.length - 1], w = Math.hypot(b[0] - a[0], b[1] - a[1]), t = f + o / w;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    });
    /** @type {number[][]} */ const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const [p, q] = [P[i], P[i + 1]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
      for (let k = 0; k < n; k++) { const z = p[1] + ((q[1] - p[1]) * k) / n; if (z >= y) out.push([p[0] + ((q[0] - p[0]) * k) / n, z]); }
    }
    return out;
  };
  return [[along(0.5, -0.14, -452), 0.1, '#e2b430', null], [along(0.5, 0.14, -452), 0.1, '#e2b430', null],
    [along(0.76, 0, -446), 0.12, '#ecebe4', [3, 12]], // (its concrete curbs: where the grass or the sidewalk begins, the edge of a road and not of a picture)
    [along(0, 0, -436), 0.4, '#cfcabc', null], [along(1, 0, -440), 0.4, '#bdb7a8', null], ...yards()];
}

/** the training track's football field: its sides and ends, and a line every five yards between the goal lines (traced: paved.js)
 * @returns {[number[][], number, string, null][]} */
function yards() {
  const [ox, oy] = [340.6, -244], ux = 0.8479, uy = 0.5302; // (its far corner by the track; across it, and along it square to that)
  /** @param {number} a0 @param {number} b0 @param {number} a1 @param {number} b1 @returns {[number[][], number, string, null]} */
  const line = (a0, b0, a1, b1) => {
    const n = Math.ceil(Math.hypot(a1 - a0, b1 - b0) / 2);
    return [Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n, b = b0 + ((b1 - b0) * i) / n; return [ox + a * uy + b * ux, oy - a * ux + b * uy]; }), 0.12, '#e9ebe4', null];
  };
  const A = 1.4, Z = 111.1, L = -49.3, R = -0.5;
  return [line(A, L, Z, L), line(A, R, Z, R), line(A, L, A, R), line(Z, L, Z, R), ...Array.from({ length: 21 }, (_, i) => line(A + 9.14 + i * 4.572, L, A + 9.14 + i * 4.572, R))];
}

/** Course-surface overlays: 8-lane track markings & inner curb on track-finish sections, plus Mt. SAC roads & fences.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
export function xcSpecialSurface(v, F, a, b, d) {
  const ctx = F.ctx;
  if (a.terr === 'track') {
    const lineCol = F.fog('#f4f1e8', d);
    ctx.strokeStyle = lineCol;
    const n = v.sc.course.oval400?.lanes ?? 8;
    for (let k = 0; k <= n; k++) {
      const f = -1 + ((2 * k) / n);
      v.line(ctx, v.pt(a, a.hw * f, 0.03), v.pt(b, b.hw * f, 0.03), k === 0 || k === n ? 0.08 : 0.05);
    }
    const curb = [v.edge(a, -a.hw, 0.02), v.edge(b, -b.hw, 0.02), v.edge(b, -b.hw, 0.14), v.edge(a, -a.hw, 0.14)];
    v.poly(ctx, curb, lineCol);
    return;
  }
  if (v.sc.course.id !== 'mtsac') return;
  if (inSpans(mtsacMeter(v.sc.track, a.s), ROAD_LINES)) {
    ctx.strokeStyle = F.fog('#e5b832', d);
    for (const o of [-0.14, 0.14]) v.line(ctx, v.pt(a, o, 0.03), v.pt(b, o, 0.03), 0.1);
  }
}

/** Add Mt. SAC 3D landmarks/structures along the course (Lot L overpass, Reservoir tower, Stadium lights & scoreboard).
 * @param {View} v @param {Item[]} items @param {number} cs @param {number} sMax */
export function mtsacItems(v, items, cs, sMax) {
  if (v.sc.course.id !== 'mtsac') return;
  const keep = v.glv ? keptOf(v) : null, end = sMax, tr = v.sc.track;
  // fences, walls and the stands in 2 m lengths, sorted in with the runners and the trees, so
  // what stands behind them is hidden and what stands in front covers them
  let blkAt = -1, blkFar = false;
  if (keep) { const i = Math.max(0, Math.floor(cs / 2) - 5); letGo(keep.near, i, 16); letGo(keep.walls, i, 16); letGo(keep.far, i >> 2, 8); }
  for (let m = Math.max(0, Math.floor(cs / 2) * 2); m < end; m += 2) {
    const s0 = Math.max(m, cs + 0.4), whole = keep && s0 === m; // (the length under the lens is cut shorter every frame)
    if (m + 2 <= s0) continue;
    // far off (where 8 m of fence is a few pixels) in 8 m lengths, a quarter as many to draw: each the 2 m lengths in a
    // row that would be drawn
    const blk = Math.floor(m / 8) * 8;
    if (blk !== blkAt) { blkAt = blk; blkFar = blk > cs + 8 && far(v, blk + 4, 0) > FAR8; }
    if (keep && !blkFar && m === blk) keep.far[m >> 3] = undefined; // (near enough to be drawn in its 2 m lengths from here on)
    if (!blkFar) addAll(items, whole ? (keep.near[m >> 1] ??= stay(nearFences(v, m, s0))) : nearFences(v, m, s0), cs, sMax);
    else if (m === blk) addAll(items, keep && m + 8 <= end ? (keep.far[m >> 3] ??= stay(farFences(v, m, end))) : farFences(v, m, end), cs, sMax);
    addAll(items, whole ? (keep.walls[m >> 1] ??= stay(walls(v, m, s0))) : walls(v, m, s0), cs, sMax);
  }
  // the fences that stand off the course: the rest of the track's rail, around the training track
  const S = v._S ?? [];
  if (S.length) {
    const W = worldFences(v);
    for (let i = 0; i < W.length; i++) {
      const [a, b] = W[i], f = Math.max(v.ahead(a[0], a[1], 4), v.ahead(b[0], b[1], 4));
      if (!f) { if (keep?.off[i]) keep.off[i] = undefined; continue; }
      let it = keep?.off[i];
      if (!it) {
        it = offFence(v, W[i]);
        if (keep) [keep.off[i]] = stay([it]);
      }
      it.s = v.sAtDepth(S, f); it.d = f; items.push(it);
    }
  }
  // chaparral: coyote brush, sage and buckwheat dotted over the dry hillsides off the trail
  // (lap by lap, each shrub kept by its course meter, so it is the same one every time around)
  for (let base = tr.D - tr.lap, k = 0; base > cs - tr.lap; base -= tr.lap, k += 1000) {
    const p1 = Math.min(sMax - base, TRACK0), p0 = base ? Math.max(cs - base, -3) : cs;
    if (keep && p0 > 0) letGo(keep.shrubs, k + Math.max(0, Math.ceil((p0 + 3) / 5) - 3), 8);
    for (let p = Math.ceil((p0 + 3) / 5) * 5; p < p1; p += 5) {
      const L = keep ? (keep.shrubs[k + p / 5] ??= shrubs(v, p, base)) : shrubs(v, p, base);
      for (let i = 0; i < L.length; i++) items.push(L[i]);
    }
  }
  if (keep) beyond(v, items, cs, sMax);
}
/** how tall the tallest of them are, m: farther than where that is a pixel of the picture there is nothing to see */ const TALLEST = 1.4;
/**
 * The same fences, walls and shrubs of the whole course, each with where it stands: past the stretch in view (mtsacItems) those the lens can see across a
 * loop are drawn too, or they weren't there until the way to them was under 650 m. @param {View} v @returns {Generator<void, Far>}
 */
export function* beyondSteps(v) {
  const tr = v.sc.track, { was } = yield* sameGround(v);
  /** @type {Item[]} */ const L = [];
  /** @type {number[]} */ const X = [];
  /** @param {Item[]} l @param {number} at @param {number} r */
  const put = (l, at, r) => { if (!l.length) return; const m = Math.min(tr.D, Math.max(0, Math.round(at))), p = v.at(at), z = v.z(at); for (const it of l) { L.push(it); X.push(p.x, p.y, z, r, it.s, was[m]); } };
  yield;
  for (let m = 0; m < tr.D; m += 8) {
    put(stay(farFences(v, m, tr.D)), m + 4, 12);
    for (let q = m; q < Math.min(tr.D, m + 8); q += 2) put(stay(walls(v, q, q)), q + 1, 12);
    if (m % 40 === 32) yield;
  }
  for (let base = tr.D - tr.lap; base > -tr.lap; base -= tr.lap) for (let p = base ? Math.max(0, Math.ceil(-base / 5) * 5) : 5; p < TRACK0; p += 5) {
    put(shrubs(v, p, base), base + p + 2.5, 24);
    if (p % 50 === 0) yield;
  }
  return { G: v.gnd, T: v.terrain, R: v.sc.race, L, X: Float64Array.from(X) };
}
/** those of a course: X: six numbers each, where it stands, how far around it reaches, its meter and the meter of the time before there
 * @typedef {{ G: any, T: any, R: any, L: Item[], X: Float64Array }} Far */
/** @type {WeakMap<View, Far>} */ const BEYOND = new WeakMap();
/** the ones made ready, a step at a time, if they aren't @param {View} v @returns {Generator<void, void>} */
export function* readyBeyond(v) {
  const K = BEYOND.get(v);
  if (K?.G !== v.gnd || K?.T !== v.terrain || K?.R !== v.sc.race) BEYOND.set(v, yield* beyondSteps(v));
}
/** @param {View} v @param {Item[]} items @param {number} cs @param {number} sMax */
function beyond(v, items, cs, sMax) {
  for (const g = readyBeyond(v); !g.next().done;);
  const { L, X } = /** @type {Far} */ (BEYOND.get(v)), { x, y } = v.cam, to = ((v.F * v.artUnit()) / 3) * TALLEST;
  for (let i = 0, o = 0; i < L.length; i++, o += 6) {
    // (the next time around's: only once this one is run, being the same)
    if (X[o + 4] < sMax || X[o + 5] > cs) continue;
    const dx = X[o] - x, dy = X[o + 1] - y;
    if (dx * dx + dy * dy < to * to && inSight(v, X[o], X[o + 1], X[o + 2], X[o + 3])) items.push(L[i]);
  }
}
/** what stands still along Mt. SAC's course, by the length of it: made once and drawn frame after frame (made afresh, some
 * hundreds of them a frame, they were a good part of its garbage). near: the 2 m lengths of fence,
 * far: the 8 m ones, walls: the iron fence and the rail; shrubs: every 5 m; off: worldFences'; G, T: the ground and the land they stand on
 * @typedef {{ G: any, T: any, near: Item[][], far: (Item[] | undefined)[], walls: Item[][], shrubs: Item[][], off: (Item | undefined)[] }} Kept */
/** @type {WeakMap<View, Kept>} */ const KEPT = new WeakMap();
/** @param {View} v @returns {Kept} */
function keptOf(v) {
  let k = KEPT.get(v);
  if (k?.G !== v.gnd || k?.T !== v.terrain) KEPT.set(v, (k = { G: v.gnd, T: v.terrain, near: [], far: [], walls: [], shrubs: [], off: [] })); // (faces are worked out on the ground as it was)
  return /** @type {Kept} */ (k);
}
/** those of a list on the stretch in view @param {Item[]} items @param {Item[]} L @param {number} cs @param {number} sMax */
function addAll(items, L, cs, sMax) {
  for (let i = 0; i < L.length; i++) if (L[i].s > cs + 0.3 && L[i].s < sMax) items.push(L[i]);
}
/** things kept as faces from here on (kept.js: worked out as each is first drawn) @param {any[]} L @returns {Item[]} */
const stay = (L) => { for (const it of L) it.faces = true; return L; };
/** @param {number} s @param {(ctx: Ctx, fog: Fog, it?: Item, w?: View) => void} draw w: the view, or its stand-in while the thing
 * is kept (kept.js) @returns {Item} */
const still = (s, draw) => ({ s, d: 0.5, kept: true, k: 'scn', draw });
/** @param {View} v @param {[number[], number[], number, string]} w @returns {Item} */
const offFence = (v, [a, b, z, kind]) => ({ s: 0.5, d: 0.5, k: 'scn', draw: (ctx, fog, _it, w = v) => worldFence(w, ctx, a, b, z, kind, fog) });
/** the fences from meter m on (from s0, where the lens has passed m), a 2 m length @param {View} v @param {number} m @param {number} s0 */
function nearFences(v, m, s0) {
  /** @type {Item[]} */ const L = [];
  const s1 = m + 2, at = m + 1, mid = mtsacMeter(v.sc.track, at);
  for (const [side, spans] of /** @type {const} */ ([[-1, WOOD_L], [1, WOOD_R]])) {
    if (inSpans(mid, spans) && !onOtherStretch(v, at, side)) L.push(still(s0 + 0.01, (ctx, fog, _it, w = v) => woodFence(w, ctx, s0, s1, side, fog)));
  }
  for (const [side, spans] of /** @type {const} */ ([[-1, CHAIN_L], [1, CHAIN_R]])) {
    if (inSpans(mid, spans) && !onOtherStretch(v, at, side)) L.push(still(s0 + 0.01, (ctx, fog, _it, w = v) => chainFence(w, ctx, s0, s1, side, fog)));
  }
  return L;
}
/** the fences of the 8 m from meter m on, as far as end, the 2 m lengths in a row as one @param {View} v @param {number} m @param {number} end */
function farFences(v, m, end) {
  /** @type {Item[]} */ const L = [];
  for (const [side, spans, fence] of /** @type {const} */ ([[-1, WOOD_L, woodFence], [1, WOOD_R, woodFence],
    [-1, CHAIN_L, chainFence], [1, CHAIN_R, chainFence]])) {
    let a = -1;
    for (let q = m; q <= m + 8; q += 2) {
      const on = q < m + 8 && q + 2 <= end && inSpans(mtsacMeter(v.sc.track, q + 1), spans) && !onOtherStretch(v, q + 1, side);
      if (on && a < 0) a = q;
      if (!on && a >= 0) { const f0 = a, f1 = q; L.push(still(f0 + 0.01, (ctx, fog, _it, w = v) => fence(w, ctx, f0, f1, side, fog))); a = -1; }
    }
  }
  return L;
}
/** the iron fence and the track's rail in the 2 m from meter m on (from s0) @param {View} v @param {number} m @param {number} s0 */
function walls(v, m, s0) {
  /** @type {Item[]} */ const L = [];
  const s1 = m + 2, at = m + 1, tr = v.sc.track, L0 = tr.lap, mid = mtsacMeter(tr, at);
  if (inSpans(mid, IRON_L)) L.push(still(s0 + 0.01, (ctx, fog, _it, w = v) => ironFence(w, ctx, s0, s1, -1, fog)));
  if (mid >= TRACK0 + 3 && mid <= L0 && !onStretch(v, at, RAIL, RAIL)) L.push(still(s0 + 0.02, (ctx, fog, _it, w = v) => trackRail(w, ctx, s0, s1, fog)));
  return L;
}
/** the chaparral of the 5 m from course meter m on, course meter 0 at race meter base @param {View} v @param {number} m @param {number} base */
function shrubs(v, m, base) {
  /** @type {Item[]} */ const L = [];
  /** @param {[number, number, number, number, number]} o */
  const add = (o) => {
    const [x, y] = v.side(v.at(o[0]), o[1] * (v.hw(o[0]) + o[2]));
    if (v.builtAt?.(x, y)) return; // (none growing through a wall)
    if (trackAt(v, x, y, 2) || onLink(v, x, y, 0.5) || onGround(v, x, y)) return;
    const B = shrubOf(o); L.push(still(o[0], (ctx, fog) => drawShrub(v, ctx, B, fog)));
  };
  if (inSpans(m, ROAD_LINES)) return L;
  if (inSpans(m, GAUNTLET_WALL)) { // video 11:20: thick brush and young trees on the left, a planted strip under the wall
    for (let j = 0; j < 2; j++) {
      add([base + m + j * 2.5 + H1(m + j, 661) * 2, -1, 0.8 + H1(m + j, 662) ** 1.4 * 7, 1.3 + H1(m + j, 663) * 1.6, H1(m + j, 664) * 0.66]);
    }
    for (let j = 0; j < 3; j++) add([base + m + j * 1.7 + H1(m + j, 671) * 1.2, 1, 0.6, 0.35 + H1(m + j, 672) * 0.3, 0.34 + H1(m + j, 673) * 0.6]);
    return L;
  }
  for (const side of [-1, 1]) {
    const salt = side > 0 ? 610 : 640;
    if (H1(m, salt) > (inSpans(m, TREE_GROVES) ? 0.25 : 0.6)) continue;
    add([base + m + H1(m, salt + 1) * 5, side, 1.6 + H1(m, salt + 2) ** 1.6 * 14, 0.6 + H1(m, salt + 3) * 1.1, H1(m, salt + 4)]);
  }
  return L;
}

/**
 * Mt. SAC's structures as the venue model wants them (venueModel.js): each face a world polygon whose corners carry
 * their height over the ground, each post, pier and mast a block, drawn by the same code that draws them in the view.
 * @param {View} v @returns {({ pts: Vec3[], col: string, box?: undefined } | { box: [number, number][], h0: number,
 *   h: number, col: string, pts?: undefined })[]}
 */
export function mtsacGeometry(v) {
  /** @type {any[]} */ const out = [];
  const ctx = /** @type {any} */ ({ globalAlpha: 1, set strokeStyle(/** @type {string} */ _c) { /* lines are not solid */ }, set lineWidth(/** @type {number} */ _w) { /* nor these */ },
    beginPath() { /* the model has no strokes */ }, moveTo() { /* */ }, lineTo() { /* */ }, stroke() { /* */ } });
  const rec = /** @type {any} */ (Object.create(v));
  rec.z = () => 0; rec.model = true; // heights over the ground, which the model lays them on
  rec.poly = (/** @type {unknown} */ _c, /** @type {Vec3[]} */ pts, /** @type {string} */ col) => {
    if (ctx.globalAlpha > 0.99) out.push({ pts: pts.map((p) => [p[0], p[1], p[2]]), col }); // a see-through mesh is no solid
  };
  rec.line = () => { /* lines are not solid */ };
  rec.box = (/** @type {[number, number][]} */ box, /** @type {number} */ h0, /** @type {number} */ h, /** @type {string} */ col) =>
    out.push({ box, h0, h, col });
  // (one lap, the last, which every race of a lap or more runs whole: base its course meter 0)
  const fog = (/** @type {string} */ c) => c, tr = v.sc.track, L = tr.lap, base = tr.D - L;
  /** @param {number} s */
  const at = (s) => { const a = v.at(s); rec.cam = { x: a.x, y: a.y, z: 1e4 }; };
  // (what is built there: each corner's height over the ground under it)
  for (const q of v.structs ?? []) if (q.kind !== 'building' && !['tent', 'bus', 'car'].includes(q.kind)) for (const f of q.faces) {
    if (!f.fine) out.push({ pts: f.p.map(([x, y, z]) => [x, y, z - v.landZ(x, y)]), col: `#${f.c.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}` });
  }
  for (let m = 0; m < L; m += 2) {
    const s0 = base + m, s1 = s0 + 2, mid = m + 1;
    if (s0 < 0) continue;
    at(base + mid);
    for (const [side, spans] of /** @type {const} */ ([[-1, WOOD_L], [1, WOOD_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, base + mid, side)) woodFence(rec, ctx, s0, s1, side, fog);
    }
    for (const [side, spans] of /** @type {const} */ ([[-1, CHAIN_L], [1, CHAIN_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, base + mid, side)) chainFence(rec, ctx, s0, s1, side, fog);
    }
    if (inSpans(mid, IRON_L)) ironFence(rec, ctx, s0, s1, -1, fog);
    if (mid >= TRACK0 + 3 && mid <= L) trackRail(rec, ctx, s0, s1, fog);
  }
  for (const [a, b, z, kind] of worldFences(v)) worldFence(rec, ctx, a, b, z, kind, fog);
  return out;
}

const SHRUB = [['#3c4630', '#55603f', '#6f7a52', '#8c9268'], ['#454a34', '#5f6441', '#7c7f57', '#9c9a72'],
  ['#2f3d2c', '#465a3c', '#5f7450', '#7a8a62']];
/** each one's colors as numbers, and its foot's */ const SHRUB_INT = SHRUB.map((p) => [...p, shade(p[0], -0.2)].map(hexInt));
/** @typedef {{ s: number, side: number, off: number, sz: number, r: number, L: Float64Array,
 * cells?: { nc: number, nr: number, sun: number, C: Uint8Array }, at?: { G: any, T: any, x: number, y: number, z: number } }} Shrub at: where it stands (G, T: on which ground); cells: its cells as last drawn (shrubCells); how far along, which
 * side, meters off the edge, size, a random, and L its outline: three overlapping mounds of their own middles, widths
 * and heights (one dome cut in columns was a box with a flat top and straight sides) */
/** @param {[number, number, number, number, number]} o @returns {Shrub} */
export function shrubOf([s, side, off, sz, r]) {
  const L = new Float64Array(9);
  for (let n = 0; n < 3; n++) {
    L[n * 3] = (H1(r * 977 + n, 71) - 0.5) * 0.9; L[n * 3 + 1] = 0.45 + H1(r * 977 + n, 72) * 0.4;
    L[n * 3 + 2] = n === 0 ? 1 : 0.55 + H1(r * 977 + n, 73) * 0.35;
  }
  return { s, side, off, sz, r, L };
}
/** how many cells high a shrub is at column i of NC, its rows NR of them @param {Shrub} o @param {number} i @param {number} NC @param {number} NR */
function rowsOf({ r, L }, i, NC, NR) {
  const u = (i + 0.5) / NC * 2 - 1;
  let h = 0; // (its outline's height at u across it, -1 to 1)
  for (let n = 0; n < 9; n += 3) { const z = (u - L[n]) / L[n + 1]; if (z * z < 1) h = Math.max(h, L[n + 2] * Math.sqrt(1 - z * z)); }
  return Math.round(NR * h * (0.85 + 0.3 * H1(Math.round(i * 40 / NC) + r * 97, 77)));
}
/** which of its four colors the cell j up column i is @param {number} r @param {number} i @param {number} j @param {number} rows
 * @param {number} NC @param {number} sun */
// eslint-disable-next-line max-params -- called a few hundred times a shrub
function cellOf(r, i, j, rows, NC, sun) {
  const t = (j + 0.5) / Math.max(1, rows), row = Math.round(j * 40 / NC), col = Math.round(i * 40 / NC);
  const lit = ((i + 0.5) / NC * 2 - 1) * sun * 0.9 + t * 1.3 + (H1((col >> 1) * 31 + (row >> 1), 78 + r) - 0.5) * 0.7;
  return Math.max(0, Math.min(3, Math.round(0.6 + lit)));
}
/** a shrub's cells as rectangles (kept.js drawCells): its foot, then up each column those of one color as one
 * @param {Shrub} o @param {number} NC @param {number} NR @param {number} sun */
function shrubCells(o, NC, NR, sun) {
  // (put together in one list kept for it, and copied out)
  const C = CELLS;
  let n = 5;
  C[0] = 4; C[1] = Math.round(NC * 0.1); C[2] = Math.round(NC * 0.9); C[3] = 0; C[4] = 1;
  for (let i = 0; i < NC; i++) {
    const rows = rowsOf(o, i, NC, NR);
    let j0 = 0, c0 = -1;
    for (let j = 0; j < rows; j++) {
      const c = cellOf(o.r, i, j, rows, NC, sun);
      if (c === c0) continue;
      if (c0 >= 0) { C[n] = c0; C[n + 1] = i; C[n + 2] = i + 1; C[n + 3] = j0; C[n + 4] = j; n += 5; }
      c0 = c; j0 = j;
    }
    if (c0 >= 0) { C[n] = c0; C[n + 1] = i; C[n + 2] = i + 1; C[n + 3] = j0; C[n + 4] = rows; n += 5; }
  }
  return C.slice(0, n);
}
/** shrubCells' list as it is made: a column's cells are at most as many as its rows, five numbers each */ const CELLS = new Uint8Array(5 + 40 * 256 * 5);
/** a shrub's four colors in the haze */ const SHRUB_FOG = ['', '', '', ''];
/** A chaparral shrub: a low ragged mound of gray-green, its own shadow at its foot.
 * @param {View} v @param {Ctx} ctx @param {Shrub} o @param {Fog} fog */
export function drawShrub(v, ctx, o, fog) {
  const { s, side, off, sz, r } = o;
  let A0 = o.at;
  if (!A0 || A0.G !== v.gnd || A0.T !== v.terrain) { const [x, y, z] = v.edge(v.spot(s), side * (v.hw(s) + off), 0); A0 = o.at = { G: v.gnd, T: v.terrain, x, y, z }; }
  if (/** @type {any} */ (ctx).isRec && v.glv?.kept && v.glv.out(A0.x, A0.y, A0.z, sz * 1.5 + 1)) return;
  if (!v.projTo(A0.x, A0.y, A0.z)) return;
  const px = PROJ[0], py = PROJ[1], pd = PROJ[2], pk = PROJ[3];
  if (pd < 11) return; // never a wall of leaf blocks right at the lens
  // in whole device pixels, the transform taken off, so cells never blur or seam
  const m = ctx.getTransform(), A = Math.abs(m.a) || 1;
  const k = pk * A, w = Math.max(1, sz * 1.5 * k), h = Math.max(1, sz * 0.95 * k), pal = SHRUB[Math.floor(r * 3)];
  const x0 = Math.round(m.a * px + m.e - w / 2), y0 = Math.round(m.d * py + m.f);
  if (x0 + w + 2 < 0 || x0 - 2 > ctx.canvas.width) return; // (off to the side)
  // a fixed grid of cells scaled to the shrub, so its pattern never reshuffles as it comes nearer;
  // up close the cells stay small rather than growing into blocks
  const sun = v.sc.sunDir || 1, NC = Math.max(4, Math.min(40, Math.round(w / Math.max(1, A)))), cw = w / NC;
  const NR = Math.max(2, Math.round(NC * (h / w))), ch = h / NR, rec = /** @type {any} */ (ctx);
  // straight into the 3D picture, which cells it has worked out once while it has as many (kept.js)
  if (rec.isRec && v.glv?.kept) {
    if (o.cells?.nc !== NC || o.cells.nr !== NR || o.cells.sun !== sun) o.cells = { nc: NC, nr: NR, sun, C: shrubCells(o, NC, NR, sun) };
    const at = CELLS_AT;
    at.x = x0; at.y = y0; at.cw = cw; at.ch = ch; at.d = pd; at.dd = rec.d;
    if (drawCells(rec.g, o.cells.C, SHRUB_INT[Math.floor(r * 3)], at, fog)) return;
  }
  shrubCanvas(ctx, o, { x0, y0, cw, ch, NC, NR, d: pd, sun, pal }, fog);
}
/** where a shrub's cells go (drawCells), written over for each */
const CELLS_AT = { x: 0.5, y: 0.5, cw: 0.5, ch: 0.5, d: 0.5, dd: 0.5 };
/** drawShrub on the canvas, a cell at a time: its corner, its cells' size and how many, how far off it is. (On its own: with functions made in
 * it, it made something every time it was asked, drawn this way or not.) @param {Ctx} ctx @param {Shrub} o
 * @param {{ x0: number, y0: number, cw: number, ch: number, NC: number, NR: number, d: number, sun: number, pal: string[] }} at @param {Fog} fog */
function shrubCanvas(ctx, o, { x0, y0, cw, ch, NC, NR, d, sun, pal }, fog) {
  const { r } = o;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const X = (/** @type {number} */ i) => x0 + Math.round(i * cw), Y = (/** @type {number} */ j) => y0 - Math.round(j * ch);
  const fc = SHRUB_FOG;
  for (let i = 0; i < 4; i++) fc[i] = fog(pal[i], d);
  ctx.fillStyle = fog(shade(pal[0], -0.2), d);
  ctx.fillRect(X(Math.round(NC * 0.1)), Y(1), X(Math.round(NC * 0.9)) - X(Math.round(NC * 0.1)), Y(0) - Y(1));
  for (let i = 0; i < NC; i++) {
    const rows = rowsOf(o, i, NC, NR);
    let j0 = 0, c0 = -1; // (cells of one color in a column drawn as one)
    for (let j = 0; j < rows; j++) {
      const cc = cellOf(r, i, j, rows, NC, sun);
      if (cc === c0) continue;
      if (c0 >= 0) { ctx.fillStyle = fc[c0]; ctx.fillRect(X(i), Y(j), X(i + 1) - X(i), Y(j0) - Y(j)); }
      c0 = cc; j0 = j;
    }
    if (c0 >= 0) { ctx.fillStyle = fc[c0]; ctx.fillRect(X(i), Y(rows), X(i + 1) - X(i), Y(j0) - Y(rows)); }
  }
  ctx.restore();
}

/** a point beside the course: meter s, off meters from the middle (signed), h up @param {View} v @param {number} s
 * @param {number} off @param {number} h @param {Vec3} out where it is put */
function w3(v, s, off, h, out) {
  if (/** @type {any} */ (v).model) { v.sideTo(v.at(s), off); out[0] = SIDE[0]; out[1] = SIDE[1]; out[2] = v.z(s) + h; return out; }
  // (the fences are drawn 2 m at a time the length of the course in view: each corner is worked out once, for as long as
  // it is in view: a fixed room for 1024 of them, five numbers each (most fences are kept as faces: kept.js). A list of all of them grew all race)
  const own = keeps(v) ?? v;
  let M = W3S.get(own);
  if (!M || M.G !== v.gnd || M.T !== v.terrain) W3S.set(own, (M = { G: v.gnd, T: v.terrain, P: new Float64Array(1024 * 5).fill(NaN) }));
  const P = M.P, i = ((Math.imul((s * 64) | 0, 0x9e3779b1) ^ Math.imul((off * 512) | 0, 0x85ebca6b)) >>> 22) * 5;
  if (P[i] !== s || P[i + 1] !== off) {
    v.sideTo(v.at(s), off);
    const x = SIDE[0], y = SIDE[1];
    P[i] = s; P[i + 1] = off; P[i + 2] = x; P[i + 3] = y; P[i + 4] = v.gnd ? v.landZ(x, y) : v.z(s); // (on the ground where it stands)
  }
  out[0] = P[i + 2]; out[1] = P[i + 3]; out[2] = P[i + 4] + h;
  return out;
}
/** @type {WeakMap<object, { G: any, T: any, P: Float64Array }>} */ const W3S = new WeakMap();
/** a face's four corners, the one lot of them: drawn (View.poly) before the next is worked out @type {Vec3[]} */
const FACE = [[0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]];
/** an upright face at height z over world points (ax, ay) and (bx, by), h0 to h1 up, in FACE
 * @param {number} ax @param {number} ay @param {number} bx @param {number} by @param {number} z @param {number} h0 @param {number} h1 */
// eslint-disable-next-line max-params -- called hundreds of times a frame
function face(ax, ay, bx, by, z, h0, h1) {
  const [A, B, C, E] = FACE;
  A[0] = ax; A[1] = ay; A[2] = z + h0; B[0] = bx; B[1] = by; B[2] = z + h0;
  C[0] = bx; C[1] = by; C[2] = z + h1; E[0] = ax; E[1] = ay; E[2] = z + h1;
  return FACE;
}
/** how far off (meters) the fences go in 8 m lengths */
const FAR8 = 120;
/** the view a stand-in is for, while a thing is kept (kept.js) @param {View} v @returns {View | undefined} */
const keeps = (v) => /** @type {any} */ (v).keeps;
/** how far the camera is from (x, y); while a thing is kept, from where its haze is measured @param {View} v @param {number} x @param {number} y */
const farXY = (v, x, y) => { if (keeps(v)) /** @type {any} */ (v).ref = [x, y]; return Math.hypot(x - v.cam.x, y - v.cam.y); };
/** how far the camera is from meter s, off meters out @param {View} v @param {number} s @param {number} off */
const far = (v, s, off) => { v.sideTo(v.at(s), off); return farXY(v, SIDE[0], SIDE[1]); };
/** a color in the haze darkened @param {View} v @param {string} col @param {number} k */
const dark = (v, col, k) => (keeps(v) ? darker(col, k) : shade(col, k));
/** a face along the course from s0 to s1, from offset o0 to o1 (at both ends), h0 to h1 up
 * @param {View} v @param {number} s0 @param {number} s1 @param {number} o0 @param {number} o1 @param {number} h0
 * @param {number} h1 @returns {Vec3[]} FACE */
const along = (v, s0, s1, o0, o1, h0, h1) => {
  w3(v, s0, o0, h0, FACE[0]); w3(v, s1, o1, h0, FACE[1]); w3(v, s1, o1, h1, FACE[2]); w3(v, s0, o0, h1, FACE[3]);
  return FACE;
};
/** whether a length of fence from (s0, o0) to (s1, o1), h high, is wholly out of the picture: at a bend most are, and each
 * was a few dozen shapes worked out to show nothing @param {View} v @param {number} s0 @param {number} s1
 * @param {number} o0 @param {number} o1 @param {number} h */
const unseen = (v, s0, s1, o0, o1, h) => /** @type {any} */ (v).model ? false : ballOut(v, w3(v, s0, o0, 0, FACE[0]), w3(v, s1, o1, 0, FACE[1]), h);
/** @param {View} v @param {number[]} a @param {number[]} b @param {number} h */
function ballOut(v, a, b, h) {
  if (!v.glv || /** @type {any} */ (v).model) return false;
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  return v.glv.out((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + h / 2, Math.sqrt(dx * dx + dy * dy + dz * dz) / 2 + h / 2 + 1);
}
/** a post: a square column w wide at meter s, offset off, from the ground to h, its sides that face the lens
 * @param {View} v @param {Ctx} ctx @param {number} s @param {number} off @param {number} w @param {number} h
 * @param {string} col @param {number} [h0] */
function post(v, ctx, s, off, w, h, col, h0 = 0) {
  const r = w / 2, sd = Math.sign(off) || 1, rec = /** @type {any} */ (v).box;
  if (rec) { // the model (mtsacGeometry): a closed block
    rec([[s - r, off - r], [s + r, off - r], [s + r, off + r], [s - r, off + r]].map(([a, o]) => v.side(v.at(a), o)), h0, h, col);
    return;
  }
  // the face toward the lens (the near end), then the face toward the course
  v.poly(ctx, along(v, s - r, s - r, off - r, off + r, h0, h), col);
  v.poly(ctx, along(v, s - r, s + r, off - sd * r, off - sd * r, h0, h), dark(v, col, -0.12));
}

/** Two-rail wooden split-rail fence (the Airstrip, Valley Loop, the Saddle and its return, video 0:20-1:10,
 * 6:00-6:30): round posts every 2.4 m and two rails, solid wood at its true size.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function woodFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + 0.45), d = far(v, s0, o(s0));
  if (unseen(v, s0, s1, o(s0), o(s1), 1.2)) return;
  const rail = fog('#a77a4a', d), lit = fog('#c19463', d), postC = fog('#8a6238', d);
  for (const h of [0.5, 0.98]) {
    v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h - 0.06, h + 0.06), rail);
    v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h + 0.04, h + 0.06), lit);
  }
  for (let p = Math.ceil(s0 / 2.4) * 2.4; p < s1; p += 2.4) post(v, ctx, p, o(p), 0.16, 1.18, postC);
}

/** Chain-link fence, 2 m (the Corridor and the Saddle straight, video 4:40-5:30, 7:30-7:50): galvanized posts
 * every 3 m, a top rail, and the mesh, which hazes what is behind it rather than hiding it.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function chainFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + 0.5), d = far(v, s0, o(s0));
  if (unseen(v, s0, s1, o(s0), o(s1), 2.1)) return;
  // the mesh is a faint dark veil, as chain-link is through a camera: pale and half opaque it was a white slab
  const mesh = fog('#5f686e', d), steel = fog('#9aa2a8', d);
  ctx.globalAlpha = keeps(v) ? VEIL : veil(d);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 2.0), mesh);
  ctx.globalAlpha = 1;
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 1.95, 2.05), steel);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0.02, 0.07), steel);
  for (let p = Math.ceil(s0 / 3) * 3; p < s1; p += 3) post(v, ctx, p, o(p), 0.07, 2.1, steel);
}

/** The black iron picket fence between the Return Airstrip's lawn and the parking lot (video 11:00): square posts
 * every 2.4 m, a rail top and bottom, and the pickets, close enough to read as a dark screen one sees through.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function ironFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + LAWN_W), d = far(v, s0, o(s0));
  if (unseen(v, s0, s1, o(s0), o(s1), 1.9)) return;
  const iron = fog('#24282d', d);
  ctx.globalAlpha = 0.42;
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0.1, 1.75), iron);
  ctx.globalAlpha = 1;
  for (const h of [0.1, 1.68]) v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h, h + 0.07), iron);
  for (let p = Math.ceil(s0 / 2.4) * 2.4; p < s1; p += 2.4) post(v, ctx, p, o(p), 0.08, 1.85, iron);
}

/** the track's rail's offset past the course's outer edge */
export const RAIL = 0.9;
/** The black rail around the outside of Hilmer Lodge's track: posts and two rails, waist high.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Fog} fog */
function trackRail(v, ctx, s0, s1, fog) {
  const o = (/** @type {number} */ s) => v.hw(s) + RAIL, d = far(v, s0, o(s0)), iron = fog('#23272c', d);
  if (unseen(v, s0, s1, o(s0), o(s1), 1.2)) return;
  for (const h of [0.55, 1.07]) v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h - 0.04, h + 0.04), iron);
  for (let p = Math.ceil(s0 / 2.5) * 2.5; p < s1; p += 2.5) post(v, ctx, p, o(p), 0.06, 1.12, iron);
}

/** @type {WeakMap<object, [number[], number[], number, string][]>} */
const fenceCache = new WeakMap();
/**
 * Mt. SAC's fences that don't run along the course, as world lengths [a, b, ground height, kind]: the track's rail
 * around the part of the oval the race doesn't run, with the one
 * way in left open where the Gauntlet comes onto the track; and the chain-link around the training track beside the
 * Gauntlet, with its four light poles. @param {View} v
 */
export function worldFences(v) {
  let out = fenceCache.get(v);
  if (out) return out;
  out = [];
  const D = v.sc.track.D, t0 = D - v.sc.track.lap + TRACK0, Q = [], z = v.z(D); // (t0: onto the track, race meters)
  for (let s = t0 + 2; s <= D; s += 2) Q.push(v.side(v.at(s), v.hw(s) + RAIL));
  /** the course there, a point a meter: x, y, how near is on it (worked out once, not for each length of fence) @type {number[]} */ const R = [];
  for (let s = t0 - (D > v.sc.track.lap ? 240 : 80); s <= D; s += 1) { // (raced further than a lap, the whole Gauntlet: onStretch)
    const a = v.at(s);
    R.push(a.x, a.y, v.hw(s) + (s < t0 + 4 ? 1.2 : RAIL - 0.3));
  }
  /** where the course runs (the Gauntlet into the stadium, and around the track): the rail stops short of it */
  const open = (/** @type {number} */ x, /** @type {number} */ y) => {
    for (let i = 0; i < R.length; i += 3) if (Math.hypot(R[i] - x, R[i + 1] - y) < R[i + 2]) return true;
    return false;
  };
  const o = v.sc.race.plan?.ovals?.[0], around = o ? ovalAround(o) : 0, n = Math.round(around / 2);
  let prev = null;
  for (let i = 0; o && i <= n; i++) {
    const p = onOval(o, (i / n) * around, o.w / 2 + RAIL);
    const free = !open(p[0], p[1]) && Q.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 1.5);
    if (free && prev) out.push([prev, p, z, 'rail']);
    prev = free ? p : null;
  }
  // the training track: a fence around its walk, and its four light poles (from the aerial, in map meters)
  const pl = v.placed ?? { k: v.mk, ox: 0, oy: 0 };
  const world = (/** @type {number[]} */ [mx, my]) => [mx * pl.k + pl.ox, -my * pl.k + pl.oy];
  const C = [[290.3, 286.8], [296.4, 275.7], [366.0, 236.3], [390.2, 254.5], [441.7, 335.7], [361.0, 386.3], [350.9, 387.2], [342.8, 377.7]].map(world);
  const G = v.gnd, l = v.link;
  const B = lotL(v);
  /** open where the way from one lap to the next goes in and out and where the footbridge comes out, its gates @param {number[]} p */
  const gate = (p) => (!!l && onLink(v, p[0], p[1], 1)) || (!!B && Math.hypot(p[0] - B.x - B.ty * (B.half + 3), p[1] - B.y + B.tx * (B.half + 3)) < 3.2);
  for (let i = 0; i < C.length; i++) {
    const a = C[i], b = C[(i + 1) % C.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(L / 3);
    for (let k = 0; k < m; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m];
      const q = [a[0] + ((b[0] - a[0]) * (k + 1)) / m, a[1] + ((b[1] - a[1]) * (k + 1)) / m];
      const zz = G ? v.landZ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) : z;
      if (![p, q].some((e) => open(e[0], e[1]) || gate(e))) out.push([p, q, zz, 'chain']);
    }
  }
  for (const a of [[325.6, 361.5], [426.6, 310.0], [466.5, 332.5], [395.3, 247.4]].map(world)) out.push([a, a, G ? v.landZ(a[0], a[1]) : z, 'pole']);
  fenceCache.set(v, out);
  return out;
}

/** a length of fence (or a light pole) at world points a to b @param {View} v @param {Ctx} ctx @param {number[]} a
 * @param {number[]} b @param {number} z @param {string} kind @param {Fog} fog */
function worldFence(v, ctx, a, b, z, kind, fog) {
  const [ax, ay] = a, [bx, by] = b;
  face(ax, ay, bx, by, z, 0, 0);
  if (ballOut(v, FACE[0], FACE[1], kind === 'pole' ? 22 : 2.5)) return;
  const d = farXY(v, ax, ay);
  if (kind === 'pole') {
    const steel = fog('#8a8f94', d);
    column(v, ctx, a, z, 0.4, 18, steel);
    v.poly(ctx, face(ax - 1.6, ay, ax + 1.6, ay, z, 17.2, 18.6), fog('#5d6266', d));
    return;
  }
  if (kind === 'rail') {
    const iron = fog('#23272c', d);
    v.poly(ctx, face(ax, ay, bx, by, z, 0.55 - 0.04, 0.55 + 0.04), iron);
    v.poly(ctx, face(ax, ay, bx, by, z, 1.07 - 0.04, 1.07 + 0.04), iron);
    column(v, ctx, a, z, 0.06, 1.12, iron);
    return;
  }
  // chain-link: the mesh hazes what's behind it, a top rail, a post at each end
  const steel = fog('#9aa0a4', d);
  ctx.globalAlpha = 0.35;
  v.poly(ctx, face(ax, ay, bx, by, z, 0, 2.4), fog('#7d8489', d));
  ctx.globalAlpha = 1;
  v.poly(ctx, face(ax, ay, bx, by, z, 2.36, 2.44), steel);
  column(v, ctx, a, z, 0.07, 2.45, steel);
}
/** a square column at world point p, the ground at z, w wide and h high: its sides that face the lens
 * @param {View} v @param {Ctx} ctx @param {number[]} p @param {number} z @param {number} w @param {number} h @param {string} col */
// eslint-disable-next-line max-params -- called hundreds of times a frame
function column(v, ctx, p, z, w, h, col) {
  const r = w / 2, [x, y] = p, rec = /** @type {any} */ (v).box;
  if (rec) { rec([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]], 0, h, col); return; }
  const cam = v.cam, kept = keeps(v) ? /** @type {any} */ (v) : null;
  for (let i = 0; i < 4; i++) {
    // (corners i and i + 1, around from the low one)
    const ex = i === 0 || i === 3 ? x - r : x + r, ey = i < 2 ? y - r : y + r, fx = i < 2 ? x + r : x - r, fy = i === 0 || i === 3 ? y - r : y + r;
    const mx = (ex + fx) / 2 - x, my = (ey + fy) / 2 - y;
    if (kept) kept.cull = [mx, my, x, y]; else if (mx * (cam.x - x) + my * (cam.y - y) <= 0) continue;
    v.poly(ctx, face(ex, ey, fx, fy, z, 0, h), i % 2 ? dark(v, col, -0.12) : col);
  }
  if (kept) kept.cull = null;
}
