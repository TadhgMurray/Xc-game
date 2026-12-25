// Mt. SAC course-specific 3D scenery and track-finish rendering for the behind view (chase.js):
// Hilmer Lodge Stadium track lanes, curb, infield turf and grandstands; Airstrip & Lot L road
// markings; wooden split-rail fences, chain-link fences, Goff's Gauntlet stadium wall, the Lot L
// overhead steel truss pedestrian bridge, Gateway Parking Structure, Reservoir Hill radio tower,
// and video-accurate tree groves.

import { shade } from '../util.js';
import { rnd as H1 } from './pixelGround.js';
import { SIDE } from './sceneryShared.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {[number, number, number]} Vec3 */

/** where the course comes onto the Hilmer Lodge Stadium track (lap meters) */
const TRACK0 = 4457;
/** @param {number} s @param {[number, number][]} spans */
function inSpans(s, spans) {
  for (let i = 0; i < spans.length; i++) if (s >= spans[i][0] && s <= spans[i][1]) return true;
  return false;
}

/**
 * The course meter, as everything here is placed by, at race meter s. The 3-mile race starts at course meter 0 and the two
 * are the same; the longer ones start partway around the lap to finish where it does, and by race meters the fences,
 * the road's lines, the wall and the stands stood hundreds of meters from their places. Before the start s itself (nothing
 * is there); past the line on from the lap's end. @param {{ lap: number, D: number }} tr @param {number} s
 */
export const mtsacMeter = (tr, s) => (s < 0 || tr.D === tr.lap ? s : s >= tr.D ? tr.lap + s - tr.D : (((s - tr.D) % tr.lap) + tr.lap) % tr.lap);
/** the race meters course meter p comes at, each time around, of those from s0 to s1
 * @param {{ lap: number, D: number }} tr @param {number} p @param {number} s0 @param {number} s1 @returns {number[]} */
function timesAt(tr, p, s0, s1) {
  const out = [];
  for (let s = tr.D - tr.lap + p; s >= s0; s -= tr.lap) if (s <= s1) out.unshift(s);
  return out;
}

// Video-accurate Mt. SAC zones (meters along the 4,828 m 3-mile layout, traced from the HS map of 10/08/24)
// the Valley Loop is run twice on the one path (LOOP_A to LOOP_A + LOOP the first time), its fences the same both times
const LOOP_A = 160, LOOP = 744;
const WOOD_L = /** @type {[number, number][]} */ ([[181, 331], [708, 894], [181 + LOOP, 331 + LOOP], [708 + LOOP, 843 + LOOP],
  [2731, 2904], [3794, 3998], [4045, 4150]]);
const WOOD_R = /** @type {[number, number][]} */ ([[159, 181], [181, 297], [728, 843], [181 + LOOP, 297 + LOOP],
  [728 + LOOP, 843 + LOOP], [2731, 2904], [2928, 2993], [3960, 4034]]);
const CHAIN_L = /** @type {[number, number][]} */ ([[3031, 3171]]);
const CHAIN_R = /** @type {[number, number][]} */ ([[2280, 2572]]);
const ROAD_LINES = /** @type {[number, number][]} */ ([[0, 159], [2572, 2689], [4038, 4160], [4245, 4262]]);
const GAUNTLET_WALL = /** @type {[number, number][]} */ ([[4276, 4456]]);
// the black iron fence along the lawn's far side, between it and the parking lot (video 11:00)
const IRON_L = /** @type {[number, number][]} */ ([[4160, 4245]]);
/** the iron fence's offset past the course's edge */
const LAWN_W = 2;
const TREE_GROVES = /** @type {[number, number][]} */ ([[0, 159], [1299, 1760], [2416, 2572], [2796, 2904], [3171, 3395]]);

/** @type {WeakMap<object, Map<number, boolean>>} */
const crossCache = new WeakMap();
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
    const [x, y] = v.side(v.at(m), side * (v.hw(m) + 0.5)), { X, Y, hwL, lap } = v;
    hit = false;
    for (let p = 0; p < lap && !hit; p += 2) {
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
function standsOnCourse(v, s, off0, off1) {
  const tr = v.sc.track;
  if (tr.D <= tr.lap) return false; // (run as it lies on the map: nothing meets)
  let c = standCache.get(tr);
  if (!c) { // (all of it worked out at the first frame, before the gun, not as the stadium comes into view)
    standCache.set(tr, (c = new Map()));
    const base = tr.D - tr.lap;
    for (let p = GAUNTLET_WALL[0][0]; p <= tr.lap; p++) {
      if (inSpans(p, GAUNTLET_WALL)) standsOnCourse(v, base + p, 1.2, 1.2);
      if (p < TRACK0) continue;
      if (p < tr.lap - 95) standsOnCourse(v, base + p, 3.5, 13.5); else standsOnCourse(v, base + p, 3.5, 17.5);
      standsOnCourse(v, base + p, RAIL, RAIL);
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
 * The paint on the course as lines along it, for the 3D ground (chaseGL.js): the stadium track's lane lines, the
 * roads' center lines and curb, and the dashed lane line beside the way back up the Airstrip (video 10:50). Each is
 * [from, to (race meters), offset across (m, + right) at s, width (m), color, dash: [on, every] meters or null, whether
 * it pales into the track far off (chaseGL.js paintMesh)].
 * @param {View} v @returns {[number, number, (s: number) => number, number, string, [number, number] | null, boolean?][]}
 */
export function coursePaint(v) {
  const tr = v.sc.track, D = tr.D, out = /** @type {[number, number, (s: number) => number, number, string, [number, number] | null, boolean?][]} */ ([]);
  // a track run at the end of any course: eight lanes, the inside and outside lines wider
  let t0 = -1;
  for (let s = 0; s <= D; s++) {
    const on = tr.terr[tr.idx(s)] === 'track';
    if (on && t0 < 0) t0 = s;
    if ((!on || s === D) && t0 >= 0) {
      const t1 = s;
      for (let k = 0; k <= 8; k++) out.push([t0, t1, (q) => v.hw(q) * (-1 + k / 4), k === 0 || k === 8 ? 0.08 : 0.05, '#f1eee6', null, true]);
      t0 = -1;
    }
  }
  if (v.sc.course.id !== 'mtsac') return out;
  // (each time around; a race that starts partway along a stretch of road has its lines from the start)
  const roads = ROAD_LINES.flatMap(([p, q]) => timesAt(tr, p, p - q, D).map((s) => [Math.max(0, s), Math.min(D, s + q - p), p]));
  for (const [a, b, p] of roads) {
    if (p === 4038) { // the lane back up the Airstrip's west side: the road's lane line dashed on its right
      out.push([a, b, (q) => v.hw(q) + 0.15, 0.12, '#ecebe4', [3, 12]]);
      continue;
    }
    for (const o of [-0.14, 0.14]) out.push([a, b, () => o, 0.1, '#e2b430', null]);
    out.push([a, b, (q) => v.hw(q) - 0.1, 0.14, '#b83a32', null]);
  }
  return out;
}

/**
 * The ground inside Hilmer Lodge Stadium's oval, as the aerial photograph has it: a grass pitch, the red of the track all
 * around it. The red is everything inside the course's inner edge (and 2 m under it: the course is drawn over it), closed where the course doesn't go (from the finish
 * around to where it comes onto the track). The pitch is the photograph's, 13 m south of where it lies there: the course's
 * oval is that much south of the real one. Null at any other course. @param {View} v
 * @returns {{ red: number[][], pitch: number[][] } | null} each in world points, the pitch its four corners in turn
 */
export function stadiumInfield(v) {
  if (v.sc.course.id !== 'mtsac') return null;
  /** @type {number[][]} */ const red = [];
  // (by course meters, on the last lap: by race meters a race of more than a lap had most of the hills inside its oval)
  const tr = v.sc.track, base = tr.D - tr.lap, end = Math.floor(tr.lap);
  for (let p = TRACK0 + 3; p <= end; p += 3) red.push(v.side(v.at(base + p), 2 - v.hw(base + p)));
  const a = red[red.length - 1], b = red[0], c = [a[0], b[1] + 2]; // (straight on down the home straight, and around)
  for (let k = 1; k < 12; k++) {
    const t = k / 12, u = 1 - t;
    red.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return { red, pitch: [[419.3, -68], [473, -70.1], [468.2, -185.1], [414.5, -182.1]] };
}

/** Course-surface overlays: 8-lane track markings & inner curb on track-finish sections, plus Mt. SAC roads & fences.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
export function xcSpecialSurface(v, F, a, b, d) {
  const ctx = F.ctx;
  if (a.terr === 'track') {
    const lineCol = F.fog('#f4f1e8', d);
    ctx.strokeStyle = lineCol;
    for (let k = 0; k <= 8; k++) {
      const f = -1 + (k / 4);
      v.line(ctx, v.pt(a, a.hw * f, 0.03), v.pt(b, b.hw * f, 0.03), k === 0 || k === 8 ? 0.08 : 0.05);
    }
    const curb = [v.edge(a, -a.hw, 0.02), v.edge(b, -b.hw, 0.02), v.edge(b, -b.hw, 0.14), v.edge(a, -a.hw, 0.14)];
    v.poly(ctx, curb, lineCol);
    return;
  }
  if (v.sc.course.id !== 'mtsac') return;
  if (inSpans(mtsacMeter(v.sc.track, a.s), ROAD_LINES)) {
    ctx.strokeStyle = F.fog('#e5b832', d);
    for (const o of [-0.14, 0.14]) v.line(ctx, v.pt(a, o, 0.03), v.pt(b, o, 0.03), 0.1);
    ctx.strokeStyle = F.fog('#b83a32', d);
    v.line(ctx, v.pt(a, a.hw - 0.1, 0.04), v.pt(b, b.hw - 0.1, 0.04), 0.14);
  }
}

/** Add Mt. SAC 3D landmarks/structures along the course (Lot L overpass, Reservoir tower, Stadium lights & scoreboard).
 * @param {View} v @param {Item[]} items @param {number} cs @param {number} sMax */
export function mtsacItems(v, items, cs, sMax) {
  if (v.sc.course.id !== 'mtsac') return;
  const keep = v.glv ? keptOf(v) : null, end = sMax, tr = v.sc.track;
  addAll(items, keep ? (keep.marks ??= landmarks(v)) : landmarks(v), cs, sMax);
  // fences, walls and the stands in 2 m lengths, sorted in with the runners and the trees, so
  // what stands behind them is hidden and what stands in front covers them
  let blkAt = -1, blkFar = false;
  for (let m = Math.max(0, Math.floor(cs / 2) * 2); m < end; m += 2) {
    const s0 = Math.max(m, cs + 0.4), whole = keep && s0 === m; // (the length under the lens is cut shorter every frame)
    if (m + 2 <= s0) continue;
    // far off (where 8 m of fence is a few pixels) in 8 m lengths, a quarter as many to draw: each the 2 m lengths in a
    // row that would be drawn
    const blk = Math.floor(m / 8) * 8;
    if (blk !== blkAt) { blkAt = blk; blkFar = blk > cs + 8 && far(v, blk + 4, 0) > FAR8; }
    if (!blkFar) addAll(items, whole ? (keep.near[m >> 1] ??= nearFences(v, m, s0)) : nearFences(v, m, s0), cs, sMax);
    else if (m === blk) addAll(items, keep && m + 8 <= end ? (keep.far[m >> 3] ??= farFences(v, m, end)) : farFences(v, m, end), cs, sMax);
    addAll(items, whole ? (keep.walls[m >> 1] ??= walls(v, m, s0)) : walls(v, m, s0), cs, sMax);
  }
  // the fences that stand off the course: the rest of the track's rail, around the training track
  const S = v._S ?? [];
  if (S.length) {
    const W = worldFences(v);
    for (let i = 0; i < W.length; i++) {
      const [a, b] = W[i], f = Math.max(v.ahead(a[0], a[1], 4), v.ahead(b[0], b[1], 4));
      if (!f) continue;
      let it = keep?.off[i];
      if (!it) {
        it = offFence(v, W[i]);
        if (keep) keep.off[i] = it;
      }
      it.s = v.sAtDepth(S, f); it.d = f; items.push(it);
    }
  }
  // chaparral: coyote brush, sage and buckwheat dotted over the dry hillsides off the trail
  // (lap by lap, each shrub kept by its course meter, so it is the same one every time around)
  for (let base = tr.D - tr.lap, k = 0; base > cs - tr.lap; base -= tr.lap, k += 1000) {
    const p1 = Math.min(sMax - base, TRACK0), p0 = base ? Math.max(cs - base, -3) : cs;
    for (let p = Math.ceil((p0 + 3) / 5) * 5; p < p1; p += 5) {
      const L = keep ? (keep.shrubs[k + p / 5] ??= shrubs(v, p, base)) : shrubs(v, p, base);
      for (let i = 0; i < L.length; i++) items.push(L[i]);
    }
  }
}
/** what stands still along Mt. SAC's course, by the length of it: made once and drawn frame after frame (made afresh, some
 * hundreds of them a frame, they were a good part of its garbage). marks: the landmarks; near: the 2 m lengths of fence,
 * far: the 8 m ones, walls: the walls, stands, berm and rail; shrubs: every 5 m; off: worldFences'
 * @typedef {{ marks: Item[] | null, near: Item[][], far: Item[][], walls: Item[][], shrubs: Item[][], off: Item[] }} Kept */
/** @type {WeakMap<View, Kept>} */ const KEPT = new WeakMap();
/** @param {View} v @returns {Kept} */
function keptOf(v) {
  let k = KEPT.get(v);
  if (!k) KEPT.set(v, (k = { marks: null, near: [], far: [], walls: [], shrubs: [], off: [] }));
  return k;
}
/** those of a list on the stretch in view @param {Item[]} items @param {Item[]} L @param {number} cs @param {number} sMax */
function addAll(items, L, cs, sMax) {
  for (let i = 0; i < L.length; i++) if (L[i].s > cs + 0.3 && L[i].s < sMax) items.push(L[i]);
}
/** @param {number} s @param {(ctx: Ctx, fog: Fog) => void} draw @returns {Item} */
const still = (s, draw) => ({ s, d: 0.5, kept: true, k: 'scn', draw });
/** @param {View} v @param {[number[], number[], number, string]} w @returns {Item} */
const offFence = (v, [a, b, z, kind]) => ({ s: 0.5, d: 0.5, k: 'scn', draw: (ctx, fog) => worldFence(v, ctx, a, b, z, kind, fog) });
/** @param {View} v */
function landmarks(v) {
  const L = /** @type {Item[]} */ ([]), tr = v.sc.track;
  /** the one at course meter p, each time around @param {number} p @param {(v: View, ctx: Ctx, s: number, fog: Fog) => void} draw */
  const put = (p, draw) => { for (const s of timesAt(tr, p, 0, tr.D)) L.push(still(s, (ctx, fog) => draw(v, ctx, s, fog))); };
  put(2596, drawOverpass); put(3634, drawSummitTower); put(3652, drawShade); put(4251, drawScoreboard);
  for (let p = 4494; p <= 4809; p += 75) if (!standsOnCourse(v, tr.D - tr.lap + p, 17.5, 17.5)) put(p, drawLightTower);
  return L;
}
/** the fences from meter m on (from s0, where the lens has passed m), a 2 m length @param {View} v @param {number} m @param {number} s0 */
function nearFences(v, m, s0) {
  /** @type {Item[]} */ const L = [];
  const s1 = m + 2, at = m + 1, mid = mtsacMeter(v.sc.track, at);
  for (const [side, spans] of /** @type {const} */ ([[-1, WOOD_L], [1, WOOD_R]])) {
    if (inSpans(mid, spans) && !onOtherStretch(v, at, side)) L.push(still(s0 + 0.01, (ctx, fog) => woodFence(v, ctx, s0, s1, side, fog)));
  }
  for (const [side, spans] of /** @type {const} */ ([[-1, CHAIN_L], [1, CHAIN_R]])) {
    if (inSpans(mid, spans) && !onOtherStretch(v, at, side)) L.push(still(s0 + 0.01, (ctx, fog) => chainFence(v, ctx, s0, s1, side, fog)));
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
      if (!on && a >= 0) { const f0 = a, f1 = q; L.push(still(f0 + 0.01, (ctx, fog) => fence(v, ctx, f0, f1, side, fog))); a = -1; }
    }
  }
  return L;
}
/** the walls and all in the 2 m from meter m on (from s0) @param {View} v @param {number} m @param {number} s0 */
function walls(v, m, s0) {
  /** @type {Item[]} */ const L = [];
  const s1 = m + 2, at = m + 1, tr = v.sc.track, L0 = tr.lap, mid = mtsacMeter(tr, at);
  if (inSpans(mid, GAUNTLET_WALL) && !standsOnCourse(v, at, 1.2, 1.2)) L.push(still(s0 + 0.01, (ctx, fog) => gauntletWall(v, ctx, s0, s1, fog)));
  if (inSpans(mid, IRON_L)) L.push(still(s0 + 0.01, (ctx, fog) => ironFence(v, ctx, s0, s1, -1, fog)));
  // Hilmer Lodge: the grandstand along the home straight only; around the rest of the oval a low grass berm
  if (mid >= L0 - 95 && mid <= L0) { if (!standsOnCourse(v, at, 3.5, 17.5)) L.push(still(s0 + 0.01, (ctx, fog) => stands(v, ctx, s0, s1, fog))); }
  else if (mid >= TRACK0 + 6 && mid < L0 - 95 && !standsOnCourse(v, at, 3.5, 13.5)) L.push(still(s0 + 0.01, (ctx, fog) => berm(v, ctx, s0, s1, fog)));
  if (mid >= TRACK0 + 3 && mid <= L0 && !standsOnCourse(v, at, RAIL, RAIL)) L.push(still(s0 + 0.02, (ctx, fog) => trackRail(v, ctx, s0, s1, fog)));
  return L;
}
/** the chaparral of the 5 m from course meter m on, course meter 0 at race meter base @param {View} v @param {number} m @param {number} base */
function shrubs(v, m, base) {
  /** @type {Item[]} */ const L = [];
  /** @param {[number, number, number, number, number]} o */
  const add = (o) => { const B = shrubOf(o); L.push(still(o[0], (ctx, fog) => drawShrub(v, ctx, B, fog))); };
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
  for (const [p, draw] of /** @type {const} */ ([[2596, drawOverpass], [3634, drawSummitTower], [3652, drawShade], [4251, drawScoreboard]])) {
    at(base + p); draw(rec, ctx, base + p, fog);
  }
  for (let p = 4494; p <= 4809; p += 75) { at(base + p); drawLightTower(rec, ctx, base + p, fog); }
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
    if (inSpans(mid, GAUNTLET_WALL)) gauntletWall(rec, ctx, s0, s1, fog);
    if (inSpans(mid, IRON_L)) ironFence(rec, ctx, s0, s1, -1, fog);
    if (mid >= L - 95 && mid <= L) stands(rec, ctx, s0, s1, fog);
    else if (mid >= TRACK0 + 6 && mid < L - 95) berm(rec, ctx, s0, s1, fog);
    if (mid >= TRACK0 + 3 && mid <= L) trackRail(rec, ctx, s0, s1, fog);
  }
  for (const [a, b, z, kind] of worldFences(v)) worldFence(rec, ctx, a, b, z, kind, fog);
  return out;
}

const SHRUB = [['#3c4630', '#55603f', '#6f7a52', '#8c9268'], ['#454a34', '#5f6441', '#7c7f57', '#9c9a72'],
  ['#2f3d2c', '#465a3c', '#5f7450', '#7a8a62']];
/** @typedef {{ s: number, side: number, off: number, sz: number, r: number, L: Float64Array }} Shrub how far along, which
 * side, meters off the edge, size, a random, and L its outline: three overlapping mounds of their own middles, widths
 * and heights (one dome cut in columns was a box with a flat top and straight sides) */
/** @param {[number, number, number, number, number]} o @returns {Shrub} */
function shrubOf([s, side, off, sz, r]) {
  const L = new Float64Array(9);
  for (let n = 0; n < 3; n++) {
    L[n * 3] = (H1(r * 977 + n, 71) - 0.5) * 0.9; L[n * 3 + 1] = 0.45 + H1(r * 977 + n, 72) * 0.4;
    L[n * 3 + 2] = n === 0 ? 1 : 0.55 + H1(r * 977 + n, 73) * 0.35;
  }
  return { s, side, off, sz, r, L };
}
/** a shrub's four colors in the haze */ const SHRUB_FOG = ['', '', '', ''];
/** A chaparral shrub: a low ragged mound of gray-green, its own shadow at its foot.
 * @param {View} v @param {Ctx} ctx @param {Shrub} o @param {Fog} fog */
function drawShrub(v, ctx, { s, side, off, sz, r, L }, fog) {
  const q = v.spot(s), p = v.pt(q, side * (v.hw(s) + off), 0);
  if (!p || p.d < 11) return; // never a wall of leaf blocks right at the lens
  // in whole device pixels, the transform taken off, so cells never blur or seam
  const m = ctx.getTransform(), A = Math.abs(m.a) || 1;
  const k = p.k * A, w = Math.max(1, sz * 1.5 * k), h = Math.max(1, sz * 0.95 * k), pal = SHRUB[Math.floor(r * 3)];
  const x0 = Math.round(m.a * p.x + m.e - w / 2), y0 = Math.round(m.d * p.y + m.f);
  if (x0 + w + 2 < 0 || x0 - 2 > ctx.canvas.width) return; // (off to the side)
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  // a fixed grid of cells scaled to the shrub, so its pattern never reshuffles as it comes nearer;
  // up close the cells stay small rather than growing into blocks
  const sun = v.sc.sunDir || 1, NC = Math.max(4, Math.min(40, Math.round(w / Math.max(1, A)))), cw = w / NC;
  const NR = Math.max(2, Math.round(NC * (h / w))), ch = h / NR;
  const X = (/** @type {number} */ i) => x0 + Math.round(i * cw), Y = (/** @type {number} */ j) => y0 - Math.round(j * ch);
  const fc = SHRUB_FOG;
  for (let i = 0; i < 4; i++) fc[i] = fog(pal[i], p.d);
  ctx.fillStyle = fog(shade(pal[0], -0.2), p.d);
  ctx.fillRect(X(Math.round(NC * 0.1)), Y(1), X(Math.round(NC * 0.9)) - X(Math.round(NC * 0.1)), Y(0) - Y(1));
  /** its outline's height at u across it (-1 to 1) @param {number} u */
  const prof = (u) => {
    let h = 0;
    for (let n = 0; n < 9; n += 3) { const z = (u - L[n]) / L[n + 1]; if (z * z < 1) h = Math.max(h, L[n + 2] * Math.sqrt(1 - z * z)); }
    return h;
  };
  for (let i = 0; i < NC; i++) {
    const u = (i + 0.5) / NC * 2 - 1, col = Math.round(i * 40 / NC);
    const rows = Math.round(NR * prof(u) * (0.85 + 0.3 * H1(col + r * 97, 77)));
    let j0 = 0, c0 = -1; // (cells of one color in a column drawn as one)
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.5) / Math.max(1, rows), row = Math.round(j * 40 / NC);
      const lit = u * sun * 0.9 + t * 1.3 + (H1((col >> 1) * 31 + (row >> 1), 78 + r) - 0.5) * 0.7;
      const cc = Math.max(0, Math.min(3, Math.round(0.6 + lit)));
      if (cc === c0) continue;
      if (c0 >= 0) { ctx.fillStyle = fc[c0]; ctx.fillRect(X(i), Y(j), X(i + 1) - X(i), Y(j0) - Y(j)); }
      c0 = cc; j0 = j;
    }
    if (c0 >= 0) { ctx.fillStyle = fc[c0]; ctx.fillRect(X(i), Y(rows), X(i + 1) - X(i), Y(j0) - Y(rows)); }
  }
  ctx.restore();
}

/** a point beside the course: meter s, off meters from the middle (signed), h up @param {View} v @param {number} s
 * @param {number} off @param {number} h @returns {Vec3} */
const W3 = (v, s, off, h) => w3(v, s, off, h, [0.5, 0.5, 0.5]);
/** W3, put in out @param {View} v @param {number} s @param {number} off @param {number} h @param {Vec3} out */
function w3(v, s, off, h, out) {
  if (/** @type {any} */ (v).model) { v.sideTo(v.at(s), off); out[0] = SIDE[0]; out[1] = SIDE[1]; out[2] = v.z(s) + h; return out; }
  // (the fences are drawn 2 m at a time the length of the course in view: each corner is worked out once, for as long as
  // it is in view: a fixed room for 16384 of them, five numbers each. A list of all of them grew all race)
  let M = W3S.get(v);
  if (!M || M.G !== v.gnd || M.T !== v.terrain) W3S.set(v, (M = { G: v.gnd, T: v.terrain, P: new Float64Array(16384 * 5).fill(NaN) }));
  const P = M.P, i = ((Math.imul((s * 64) | 0, 0x9e3779b1) ^ Math.imul((off * 512) | 0, 0x85ebca6b)) >>> 18) * 5;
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
/** how far the camera is from meter s, off meters out @param {View} v @param {number} s @param {number} off */
const far = (v, s, off) => { v.sideTo(v.at(s), off); return Math.hypot(SIDE[0] - v.cam.x, SIDE[1] - v.cam.y); };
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
  v.poly(ctx, along(v, s - r, s + r, off - sd * r, off - sd * r, h0, h), shade(col, -0.12));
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
  ctx.globalAlpha = 0.16 + 0.14 * Math.min(1, d / 120);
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

/** The shade shelter by the summit tower (video 9:30): four steel posts and a flat dark roof, 8 m by 4 m,
 * 7 m off the trail on the right. @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawShade(v, ctx, s, fog) {
  const o0 = v.hw(s) + 7, o1 = o0 + 4, d = far(v, s, o0);
  const steel = fog('#6c7176', d), roof = fog('#3b4046', d);
  for (const ss of [s - 4, s + 4]) for (const o of [o0, o1]) post(v, ctx, ss, o, 0.1, 2.6, steel);
  const rec = /** @type {any} */ (v).box;
  if (rec) { rec([[s - 4.3, o0 - 0.3], [s + 4.3, o0 - 0.3], [s + 4.3, o1 + 0.3], [s - 4.3, o1 + 0.3]].map(([a, b]) => v.side(v.at(a), b)), 2.6, 2.75, '#3b4046'); return; }
  v.poly(ctx, along(v, s - 4.3, s + 4.3, o0 - 0.3, o0 - 0.3, 2.6, 2.75), roof);
  v.poly(ctx, [W3(v, s - 4.3, o0 - 0.3, 2.75), W3(v, s + 4.3, o0 - 0.3, 2.75), W3(v, s + 4.3, o1 + 0.3, 2.75), W3(v, s - 4.3, o1 + 0.3, 2.75)], roof);
}

/** the track's rail's offset past the course's outer edge */
const RAIL = 0.9;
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
 * around the part of the oval the race doesn't run (the run part turned half about the oval's middle), with the one
 * way in left open where the Gauntlet comes onto the track; and the chain-link around the training track beside the
 * Gauntlet, with its four light poles. @param {View} v
 */
function worldFences(v) {
  let out = fenceCache.get(v);
  if (out) return out;
  out = [];
  const D = v.sc.track.D, t0 = D - v.sc.track.lap + TRACK0, Q = [], z = v.z(D); // (t0: onto the track, race meters)
  for (let s = t0 + 2; s <= D; s += 2) Q.push(v.side(v.at(s), v.hw(s) + RAIL));
  // the oval's middle: halfway between each rail point and the one farthest from it
  let cx = 0, cy = 0, n = 0;
  for (let i = 0; i < Q.length; i += 8) {
    let best = 0, bj = i;
    for (let j = 0; j < Q.length; j++) { const e = Math.hypot(Q[j][0] - Q[i][0], Q[j][1] - Q[i][1]); if (e > best) { best = e; bj = j; } }
    cx += (Q[i][0] + Q[bj][0]) / 2; cy += (Q[i][1] + Q[bj][1]) / 2; n++;
  }
  cx /= n; cy /= n;
  /** where the course runs (the Gauntlet into the stadium, and around the track): the rail stops short of it */
  const open = (/** @type {number} */ x, /** @type {number} */ y) => {
    for (let s = t0 - (D > v.sc.track.lap ? 240 : 80); s <= D; s += 1) { // (raced further than a lap, the whole Gauntlet: standsOnCourse)
      const a = v.at(s);
      if (Math.hypot(a.x - x, a.y - y) < v.hw(s) + (s < t0 + 4 ? 1.2 : RAIL - 0.3)) return true;
    }
    return false;
  };
  let prev = null;
  for (const [x, y] of Q) {
    const r = [2 * cx - x, 2 * cy - y];
    const free = !open(r[0], r[1]) && Q.every((q) => Math.hypot(q[0] - r[0], q[1] - r[1]) > 1.5);
    if (free && prev) out.push([prev, r, z, 'rail']);
    prev = free ? r : null;
  }
  // the training track: a fence around it and a light pole at each corner (corners from the aerial, in map meters)
  const pl = v.placed ?? { k: v.mk, ox: 0, oy: 0 };
  const C = [[306, 294], [391, 249], [441, 344], [351, 379]].map(([mx, my]) => [mx * pl.k + pl.ox, -my * pl.k + pl.oy]);
  const G = v.gnd;
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(L / 3);
    for (let k = 0; k < m; k++) {
      const p = [a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m];
      const q = [a[0] + ((b[0] - a[0]) * (k + 1)) / m, a[1] + ((b[1] - a[1]) * (k + 1)) / m];
      const zz = G ? v.landZ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) : z;
      if (!open(p[0], p[1]) && !open(q[0], q[1])) out.push([p, q, zz, 'chain']);
    }
    out.push([a, a, G ? v.landZ(a[0], a[1]) : z, 'pole']);
  }
  fenceCache.set(v, out);
  return out;
}

/** a length of fence (or a light pole) at world points a to b @param {View} v @param {Ctx} ctx @param {number[]} a
 * @param {number[]} b @param {number} z @param {string} kind @param {Fog} fog */
function worldFence(v, ctx, a, b, z, kind, fog) {
  const [ax, ay] = a, [bx, by] = b;
  face(ax, ay, bx, by, z, 0, 0);
  if (ballOut(v, FACE[0], FACE[1], kind === 'pole' ? 22 : 2.5)) return;
  const d = Math.hypot(ax - v.cam.x, ay - v.cam.y);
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
  const cam = v.cam;
  for (let i = 0; i < 4; i++) {
    // (corners i and i + 1, around from the low one)
    const ex = i === 0 || i === 3 ? x - r : x + r, ey = i < 2 ? y - r : y + r, fx = i < 2 ? x + r : x - r, fy = i === 0 || i === 3 ? y - r : y + r;
    const mx = (ex + fx) / 2 - x, my = (ey + fy) / 2 - y;
    if (mx * (cam.x - x) + my * (cam.y - y) <= 0) continue;
    v.poly(ctx, face(ex, ey, fx, fy, z, 0, h), shade(col, i % 2 ? -0.12 : 0));
  }
}

/** Goff's Gauntlet: the white retaining wall on the right with the stadium's black iron fence on it (video 11:20).
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Fog} fog */
function gauntletWall(v, ctx, s0, s1, fog) {
  // (a planted strip between the path and the wall)
  const o = (/** @type {number} */ s) => v.hw(s) + 1.2, d = far(v, s0, o(s0));
  if (unseen(v, s0, s1, o(s0), o(s1), 2.7)) return;
  const wall = fog('#dcd8ce', d), cap = fog('#eeebe4', d), iron = fog('#22262b', d);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 1.15), wall);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 1.1, 1.2), cap);
  for (const h of [1.85, 2.55]) v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h - 0.03, h + 0.03), iron);
  if (d < 140) for (let p = Math.ceil(s0 / 0.5) * 0.5; p < s1; p += 0.5) post(v, ctx, p, o(p), 0.03, 2.6, iron, 1.2);
}

/** The grass berm around the rest of Hilmer Lodge: a curb wall, then a low bank of dry lawn sloping up away.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Fog} fog */
function berm(v, ctx, s0, s1, fog) {
  const o = (/** @type {number} */ s) => v.hw(s) + 3.5, d = far(v, s0, o(s0));
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 0.9), fog('#c8c6be', d));
  v.poly(ctx, [W3(v, s0, o(s0), 0.9), W3(v, s1, o(s1), 0.9), W3(v, s1, o(s1) + 10, 3.4), W3(v, s0, o(s0) + 10, 3.4)],
      fog('#8f9a55', d));
}

/** Hilmer Lodge Stadium's stands outside the home straight: a concrete wall, the blue seats raked back with red
 * aisles every 12 m, the white press box rail along the top.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Fog} fog */
function stands(v, ctx, s0, s1, fog) {
  const o = (/** @type {number} */ s) => v.hw(s) + 3.5, d = far(v, s0, o(s0));
  const rows = 14, wall = fog('#c8c6be', d), top = fog('#e4e2dc', d);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 1.8), wall);
  for (let r = 0; r < rows; r++) { // a row: its riser, then its seats
    const u0 = r / rows, u1 = (r + 1) / rows, x0 = 14 * u0, x1 = 14 * u1, h0 = 1.8 + 9.7 * u0, h1 = 1.8 + 9.7 * u1;
    const aisle = Math.floor(s0 / 12) !== Math.floor(s1 / 12);
    const seat = aisle ? '#b9473c' : r % 2 ? '#3f5878' : '#48627f';
    v.poly(ctx, [W3(v, s0, o(s0) + x0, h0), W3(v, s1, o(s1) + x0, h0), W3(v, s1, o(s1) + x0, h1), W3(v, s0, o(s0) + x0, h1)],
        fog(shade(seat, -0.18), d));
    v.poly(ctx, [W3(v, s0, o(s0) + x0, h1), W3(v, s1, o(s1) + x0, h1), W3(v, s1, o(s1) + x1, h1), W3(v, s0, o(s0) + x1, h1)],
        fog(seat, d));
    if (!(/** @type {any} */ (v).box) && !aisle) for (let k = 0; k < 3; k++) { // the people seated in the row: most seats taken
      const key = Math.round(s0 * 2) * 53 + r * 7 + k;
      if (H1(key, 61) > 0.72) continue;
      const p = s0 + (k + 0.15 + H1(key, 62) * 0.5) * (s1 - s0) / 3, ox = (x0 + x1) / 2, w = 0.25;
      const shirt = FAN_SHIRTS[Math.floor(H1(key, 63) * FAN_SHIRTS.length)], skin = FAN_SKIN[Math.floor(H1(key, 64) * FAN_SKIN.length)];
      v.poly(ctx, [W3(v, p - w, o(p) + ox, h1), W3(v, p + w, o(p) + ox, h1), W3(v, p + w, o(p) + ox, h1 + 0.75),
        W3(v, p - w, o(p) + ox, h1 + 0.75)], fog(shirt, d));
      v.poly(ctx, [W3(v, p - 0.12, o(p) + ox, h1 + 0.75), W3(v, p + 0.12, o(p) + ox, h1 + 0.75), W3(v, p + 0.12, o(p) + ox, h1 + 1.0),
        W3(v, p - 0.12, o(p) + ox, h1 + 1.0)], fog(skin, d));
    }
  }
  v.poly(ctx, [W3(v, s0, o(s0) + 14, 11.5), W3(v, s1, o(s1) + 14, 11.5), W3(v, s1, o(s1) + 14, 13.5), W3(v, s0, o(s0) + 14, 13.5)],
      top);
}

const FAN_SHIRTS = ['#c8423a', '#2f5d8a', '#e8e4da', '#3c7a46', '#d9a63a', '#5a4a7a', '#2b2d33', '#8a8f96'];
const FAN_SKIN = ['#e0b48e', '#c48a5e', '#8d5a3a', '#f0c8a4'];

/** The blue steel truss footbridge over the Lot L road (video 5:40): a concrete pier each side, the deck between
 * them and a truss along each edge of the deck, all of it in the world, so nothing is left standing alone.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawOverpass(v, ctx, s, fog) {
  const hw = v.hw(s) + 1.5, d = far(v, s, 0), half = 1.3;
  if (d > 700) return;
  const pier = fog('#c4c0b6', d), pierS = fog('#a29e95', d), under = fog('#56606a', d), edge = fog('#7d8a94', d);
  const steel = fog('#3d6c96', d), steelD = fog('#2f5578', d);
  const camAbove = v.cam.z > v.z(s) + 5, rec = /** @type {any} */ (v).box;
  if (rec) { // the model (mtsacGeometry): the piers and the deck as closed blocks
    const foot = (/** @type {number} */ a, /** @type {number} */ b) =>
      [[s - half, a], [s + half, a], [s + half, b], [s - half, b]].map(([p, o]) => v.side(v.at(p), o));
    for (const sd of [-1, 1]) rec(foot(sd * hw, sd * (hw + 2.4)), 0, 5, '#c4c0b6');
    rec(foot(-(hw + 2.4), hw + 2.4), 5, 5.8, '#7d8a94');
  }
  for (const sd of rec ? [] : [-1, 1]) { // the piers: the face toward the road, then the near face
    const a = sd * hw, b = sd * (hw + 2.4);
    v.poly(ctx, [W3(v, s - half, a, 0), W3(v, s + half, a, 0), W3(v, s + half, a, 5), W3(v, s - half, a, 5)], pierS);
    v.poly(ctx, [W3(v, s - half, a, 0), W3(v, s - half, b, 0), W3(v, s - half, b, 5), W3(v, s - half, a, 5)], pier);
  }
  const L = -(hw + 2.4), R = hw + 2.4;
  /** @param {number} ss @param {string} col */
  const truss = (ss, col) => {
    v.poly(ctx, [W3(v, ss, L, 7.4), W3(v, ss, R, 7.4), W3(v, ss, R, 7.6), W3(v, ss, L, 7.6)], col); // top chord
    const n = 8;
    for (let i = 0; i <= n; i++) {
      const x = L + ((R - L) * i) / n;
      v.poly(ctx, [W3(v, ss, x - 0.08, 5.8), W3(v, ss, x + 0.08, 5.8), W3(v, ss, x + 0.08, 7.5), W3(v, ss, x - 0.08, 7.5)], col);
      if (i < n) {
        const x2 = L + ((R - L) * (i + 1)) / n, [xa, xb] = i % 2 ? [x, x2] : [x2, x];
        v.poly(ctx, [W3(v, ss, xa - 0.07, 5.8), W3(v, ss, xa + 0.07, 5.8), W3(v, ss, xb + 0.07, 7.5), W3(v, ss, xb - 0.07, 7.5)],
            col);
      }
    }
  };
  truss(s + half, steelD); // the far truss, seen through the near one
  if (rec) { truss(s - half, steel); return; }
  if (camAbove) v.poly(ctx, [W3(v, s - half, L, 5.8), W3(v, s - half, R, 5.8), W3(v, s + half, R, 5.8), W3(v, s + half, L, 5.8)], edge);
  else v.poly(ctx, [W3(v, s - half, L, 5), W3(v, s - half, R, 5), W3(v, s + half, R, 5), W3(v, s + half, L, 5)], under);
  v.poly(ctx, [W3(v, s - half, L, 5), W3(v, s - half, R, 5), W3(v, s - half, R, 5.8), W3(v, s - half, L, 5.8)], edge);
  truss(s - half, steel);
}

/** Reservoir Hill summit radio/cell lattice tower and shade canopy (frames 8:50–9:30).
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawSummitTower(v, ctx, s, fog) {
  const rec = /** @type {any} */ (v).box;
  if (rec) { // the model: its four legs leaning in to the top, as a tapered mast
    const o = v.hw(s) + 12;
    rec([[s - 0.9, o - 0.9], [s + 0.9, o - 0.9], [s + 0.9, o + 0.9], [s - 0.9, o + 0.9]].map(([a, b]) => v.side(v.at(a), b)), 0, 24, '#c2c8ce');
    return;
  }
  const q = v.spot(s), hw = v.hw(s), b0 = v.pt(q, hw + 12, 0), t0 = v.pt(q, hw + 12, 24);
  if (!b0 || !t0) return;
  const k = b0.k, d = b0.d;
  ctx.strokeStyle = fog('#c2c8ce', d); ctx.lineWidth = Math.max(1, 0.14 * k);
  ctx.beginPath();
  ctx.moveTo(b0.x - 0.9 * k, b0.y); ctx.lineTo(t0.x - 0.25 * k, t0.y);
  ctx.moveTo(b0.x + 0.9 * k, b0.y); ctx.lineTo(t0.x + 0.25 * k, t0.y);
  for (let i = 1; i <= 5; i++) {
    const u = i / 6, y = b0.y + (t0.y - b0.y) * u, hwT = (0.9 - 0.65 * u) * k;
    ctx.moveTo(b0.x - hwT, y); ctx.lineTo(b0.x + hwT, y);
  }
  ctx.stroke();
}

/** Hilmer Lodge Stadium's scoreboard beside the Return Airstrip (video 11:10): the board facing up the course on two
 * white legs. @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawScoreboard(v, ctx, s, fog) {
  const o = v.hw(s) + 8, d = far(v, s, o + 6);
  if (d > 800) return;
  const white = fog('#eceae4', d), side = fog('#c9c6bd', d), face = fog('#1a2230', d);
  for (const x of [o + 1.2, o + 10.8]) post(v, ctx, s, x, 0.8, 8, side);
  v.poly(ctx, [W3(v, s, o, 7.6), W3(v, s, o + 12, 7.6), W3(v, s, o + 12, 16), W3(v, s, o, 16)], white);
  v.poly(ctx, [W3(v, s - 0.01, o + 0.7, 8.4), W3(v, s - 0.01, o + 11.3, 8.4), W3(v, s - 0.01, o + 11.3, 15.2),
    W3(v, s - 0.01, o + 0.7, 15.2)], face);
}

/** A light tower above the stands (video 2:10-3:50 shows them over the hills): a gray mast and its lamp bank.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawLightTower(v, ctx, s, fog) {
  const o = v.hw(s) + 17.5, d = far(v, s, o);
  if (d > Infinity) return;
  post(v, ctx, s, o, 0.9, 36, fog('#8a9298', d)); // a mast from the ground: from far off the stands it stood on aren't drawn
  v.poly(ctx, [W3(v, s, o - 2.6, 34), W3(v, s, o + 2.6, 34), W3(v, s, o + 2.6, 37), W3(v, s, o - 2.6, 37)], fog('#dfe5ea', d));
}
