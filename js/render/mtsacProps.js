// Mt. SAC course-specific 3D scenery and track-finish rendering for the behind view (chase.js):
// Hilmer Lodge Stadium track lanes, kerb, infield turf and grandstands; Airstrip & Lot L road
// markings; wooden split-rail fences, chain-link fences, Goff's Gauntlet stadium wall, the Lot L
// overhead steel truss pedestrian bridge, Gateway Parking Structure, Reservoir Hill radio tower,
// and video-accurate tree groves.

import { shade } from '../util.js';
import { rnd as H1 } from './pixelGround.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {[number, number, number]} Vec3 */

/** @param {number} s @param {[number, number][]} spans */
/** where the course comes onto the Hilmer Lodge Stadium track (lap metres) */
const TRACK0 = 4457;
const inSpans = (s, spans) => spans.some(([a, b]) => s >= a && s <= b);

// Video-accurate Mt. SAC zones (metres along the 4,828 m 3-mile layout, traced from the HS map of 10/08/24)
const WOOD_L = /** @type {[number, number][]} */ ([[181, 331], [732, 894], [1447, 1582], [2731, 2904], [3794, 3998], [4045, 4150]]);
const WOOD_R = /** @type {[number, number][]} */ ([[159, 181], [181, 297], [1467, 1582], [2731, 2904], [2928, 2993], [3960, 4034]]);
const CHAIN_L = /** @type {[number, number][]} */ ([[3031, 3171]]);
const CHAIN_R = /** @type {[number, number][]} */ ([[2280, 2572]]);
const ROAD_LINES = /** @type {[number, number][]} */ ([[0, 159], [2572, 2689], [4038, 4160], [4245, 4262]]);
const GAUNTLET_WALL = /** @type {[number, number][]} */ ([[4276, 4456]]);
// the black iron fence along the lawn's far side, between it and the car park (video 11:00)
const IRON_L = /** @type {[number, number][]} */ ([[4160, 4245]]);
/** the iron fence's offset past the course's edge */
const LAWN_W = 2;
const TREE_GROVES = /** @type {[number, number][]} */ ([[0, 159], [1299, 1760], [2416, 2572], [2796, 2904], [3171, 3395]]);

/** @type {WeakMap<object, Map<number, boolean>>} */
const crossCache = new WeakMap();
/**
 * Whether the fence at metre m on one side would stand on another stretch of the course (the Valley Loop's fence ran
 * straight across the start's wide straight, which the loop crosses). @param {View} v @param {number} m @param {number} side
 */
function onOtherStretch(v, m, side) {
  let c = crossCache.get(v);
  if (!c) crossCache.set(v, (c = new Map()));
  const k = Math.round(m / 2) * 2 + (side > 0 ? 0.5 : 0);
  let hit = c.get(k);
  if (hit === undefined) {
    const [x, y] = v.side(v.at(m), side * (v.hw(m) + 0.5)), { X, Y, hwL, lap } = v;
    hit = false;
    for (let p = 0; p < lap && !hit; p += 2) {
      if (Math.abs(p - m) < 40) continue;
      if (Math.hypot(X[p] - x, Y[p] - y) < hwL[p] + 0.5) hit = true;
    }
    c.set(k, hit);
  }
  return hit;
}

/** Video-accurate tree density for Mt. SAC: lush groves in shaded cuts, open chaparral on hills, none in stadium.
 * @param {number} p @returns {number[][]} */
export function mtsacTreeTries(p) {
  if (p >= TRACK0) return []; // Hilmer Lodge Stadium
  if (inSpans(p, TREE_GROVES)) return [[0.65, 1.5, 8], [0.45, 9, 26]];
  if (p >= 159 && p <= 1607) return [[0.06, 16, 40]]; // Valley Loop perimeter
  return []; // exposed Switchbacks ridge, Reservoir Hill, Return Airstrip, Gauntlet
}

/** Whether Mt. SAC has a permanent fence/wall at metre mm (suppresses generic XC ropes/stakes).
 * @param {number} mm */
export function mtsacFenced(mm) {
  return mm >= TRACK0 || inSpans(mm, WOOD_L) || inSpans(mm, WOOD_R) || inSpans(mm, CHAIN_L) || inSpans(mm, CHAIN_R)
    || inSpans(mm, GAUNTLET_WALL) || inSpans(mm, IRON_L);
}

/** What edges Mt. SAC's course at metre mm on one side (-1 the runner's left, 1 the right): a wood fence, chain-link,
 * the Gauntlet's wall, the track's kerb, or null for the usual tape. @param {number} mm @param {number} side
 * @returns {'wood' | 'chain' | 'wall' | 'track' | null} */
export function mtsacEdge(mm, side) {
  if (mm >= TRACK0) return 'track';
  if (inSpans(mm, side < 0 ? WOOD_L : WOOD_R)) return 'wood';
  if (inSpans(mm, side < 0 ? CHAIN_L : CHAIN_R)) return 'chain';
  if (side > 0 && inSpans(mm, GAUNTLET_WALL)) return 'wall';
  return null;
}

/** Verge overrides for track-finish sections (any XC course) and Mt. SAC's viewing lawn & stadium stands.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ d: number, vw: number }} o */
export function xcSpecialVerge(v, F, a, b, { d, vw }) {
  const ctx = F.ctx;
  if (a.terr === 'track' && !v.scn?.aerial) {
    // a track finish with no map of its ground: a turf infield on the left (-1), a concourse on the right (+1);
    // where the venue has a map (Mt. SAC) the verge is its own ground, the rest of the oval and the infield as they are
    const infield = [v.edge(a, -(a.hw + vw), 0), v.edge(b, -(b.hw + vw), 0), v.edge(b, -b.hw, 0), v.edge(a, -a.hw, 0)];
    v.poly(ctx, infield, F.fog('#4a7c34', d), true);
    const apron = [v.edge(a, a.hw, 0), v.edge(b, b.hw, 0), v.edge(b, b.hw + vw, 0), v.edge(a, a.hw + vw, 0)];
    v.poly(ctx, apron, F.fog('#989a96', d), true);
    return true; // the stands go up with the runners (mtsacItems)
  }
  return false;
}

/** Course-surface overlays: 8-lane track markings & inner kerb on track-finish sections, plus Mt. SAC roads & fences.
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
    const kerb = [v.edge(a, -a.hw, 0.02), v.edge(b, -b.hw, 0.02), v.edge(b, -b.hw, 0.14), v.edge(a, -a.hw, 0.14)];
    v.poly(ctx, kerb, lineCol);
    return;
  }
  if (v.sc.course.id !== 'mtsac') return;
  if (inSpans(a.s, ROAD_LINES)) {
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
  /** @param {number} s @param {(ctx: Ctx, fog: Fog) => void} draw */
  const add = (s, draw) => { if (s > cs + 0.3 && s < sMax) items.push({ s, k: 'scn', draw }); };
  add(2596, (ctx, fog) => drawOverpass(v, ctx, 2596, fog));
  add(3634, (ctx, fog) => drawSummitTower(v, ctx, 3634, fog));
  add(3652, (ctx, fog) => drawShade(v, ctx, 3652, fog));
  add(4251, (ctx, fog) => drawScoreboard(v, ctx, 4251, fog));
  for (let s = 4494; s <= 4809; s += 75) add(s, (ctx, fog) => drawLightTower(v, ctx, s, fog));
  // fences, walls and the stands in 2 m lengths, sorted in with the runners and the trees, so
  // what stands behind them is hidden and what stands in front covers them
  const end = sMax, D = v.sc.track.D;
  for (let m = Math.max(0, Math.floor(cs / 2) * 2); m < end; m += 2) {
    const s0 = Math.max(m, cs + 0.4), s1 = m + 2, mid = m + 1;
    if (s1 <= s0) continue;
    for (const [side, spans] of /** @type {const} */ ([[-1, WOOD_L], [1, WOOD_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, mid, side)) add(s0 + 0.01, (ctx, fog) => woodFence(v, ctx, s0, s1, side, fog));
    }
    for (const [side, spans] of /** @type {const} */ ([[-1, CHAIN_L], [1, CHAIN_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, mid, side)) add(s0 + 0.01, (ctx, fog) => chainFence(v, ctx, s0, s1, side, fog));
    }
    if (inSpans(mid, GAUNTLET_WALL)) add(s0 + 0.01, (ctx, fog) => gauntletWall(v, ctx, s0, s1, fog));
    if (inSpans(mid, IRON_L)) add(s0 + 0.01, (ctx, fog) => ironFence(v, ctx, s0, s1, -1, fog));
    // Hilmer Lodge: the grandstand along the home straight only; round the rest of the oval a low grass berm
    if (mid >= D - 95 && mid <= D) add(s0 + 0.01, (ctx, fog) => stands(v, ctx, s0, s1, fog));
    else if (mid >= TRACK0 + 6 && mid < D - 95) add(s0 + 0.01, (ctx, fog) => berm(v, ctx, s0, s1, fog));
  }
  // chaparral: coyote brush, sage and buckwheat dotted over the dry hillsides off the trail
  const s1 = Math.min(sMax, TRACK0);
  for (let m = Math.ceil((cs + 3) / 5) * 5; m < s1; m += 5) {
    if (inSpans(m, ROAD_LINES) || inSpans(m, GAUNTLET_WALL)) continue;
    for (const side of [-1, 1]) {
      const salt = side > 0 ? 610 : 640;
      if (H1(m, salt) > (inSpans(m, TREE_GROVES) ? 0.25 : 0.6)) continue;
      const sm = m + H1(m, salt + 1) * 5, off = 1.6 + H1(m, salt + 2) ** 1.6 * 14, sz = 0.6 + H1(m, salt + 3) * 1.1;
      items.push({ s: sm, k: 'scn', draw: (ctx, fog) => drawShrub(v, ctx, [sm, side, off, sz, H1(m, salt + 4)], fog) });
    }
  }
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
  rec.z = () => 0; // heights over the ground, which the model lays them on
  rec.poly = (/** @type {unknown} */ _c, /** @type {Vec3[]} */ pts, /** @type {string} */ col) => {
    if (ctx.globalAlpha > 0.99) out.push({ pts: pts.map((p) => [p[0], p[1], p[2]]), col }); // a see-through mesh is no solid
  };
  rec.line = () => { /* lines are not solid */ };
  rec.box = (/** @type {[number, number][]} */ box, /** @type {number} */ h0, /** @type {number} */ h, /** @type {string} */ col) =>
    out.push({ box, h0, h, col });
  const fog = (/** @type {string} */ c) => c, D = v.sc.track.D;
  /** @param {number} s */
  const at = (s) => { const a = v.at(s); rec.cam = { x: a.x, y: a.y, z: 1e4 }; };
  at(2596); drawOverpass(rec, ctx, 2596, fog);
  at(3634); drawSummitTower(rec, ctx, 3634, fog);
  at(3652); drawShade(rec, ctx, 3652, fog);
  at(4251); drawScoreboard(rec, ctx, 4251, fog);
  for (let s = 4494; s <= 4809; s += 75) { at(s); drawLightTower(rec, ctx, s, fog); }
  for (let m = 0; m < D; m += 2) {
    const s0 = m, s1 = m + 2, mid = m + 1;
    at(mid);
    for (const [side, spans] of /** @type {const} */ ([[-1, WOOD_L], [1, WOOD_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, mid, side)) woodFence(rec, ctx, s0, s1, side, fog);
    }
    for (const [side, spans] of /** @type {const} */ ([[-1, CHAIN_L], [1, CHAIN_R]])) {
      if (inSpans(mid, spans) && !onOtherStretch(v, mid, side)) chainFence(rec, ctx, s0, s1, side, fog);
    }
    if (inSpans(mid, GAUNTLET_WALL)) gauntletWall(rec, ctx, s0, s1, fog);
    if (inSpans(mid, IRON_L)) ironFence(rec, ctx, s0, s1, -1, fog);
    if (mid >= D - 95 && mid <= D) stands(rec, ctx, s0, s1, fog);
    else if (mid >= TRACK0 + 6 && mid < D - 95) berm(rec, ctx, s0, s1, fog);
  }
  return out;
}

const SHRUB = [['#3c4630', '#55603f', '#6f7a52', '#8c9268'], ['#454a34', '#5f6441', '#7c7f57', '#9c9a72'],
  ['#2f3d2c', '#465a3c', '#5f7450', '#7a8a62']];
/** A chaparral shrub: a low ragged mound of grey-green, its own shadow at its foot.
 * @param {View} v @param {Ctx} ctx @param {[number, number, number, number, number]} o along, side, metres off the
 *   edge, size, a random @param {Fog} fog */
function drawShrub(v, ctx, [s, side, off, sz, r], fog) {
  const q = v.spot(s), p = v.pt(q, side * (v.hw(s) + off), 0);
  if (!p || p.d < 11) return; // never a wall of leaf blocks right at the lens
  // in whole device pixels, the transform taken off, so cells never blur or seam
  const m = ctx.getTransform(), A = Math.abs(m.a) || 1;
  const k = p.k * A, w = Math.max(1, sz * 1.5 * k), h = Math.max(1, sz * 0.95 * k), pal = SHRUB[Math.floor(r * 3)];
  const x0 = Math.round(m.a * p.x + m.e - w / 2), y0 = Math.round(m.d * p.y + m.f);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  // a fixed grid of cells scaled to the shrub, so its pattern never reshuffles as it comes nearer;
  // up close the cells stay small rather than growing into blocks
  const sun = v.sc.sunDir || 1, NC = Math.max(4, Math.min(40, Math.round(w / Math.max(1, A)))), cw = w / NC;
  const NR = Math.max(2, Math.round(NC * (h / w))), ch = h / NR;
  const X = (/** @type {number} */ i) => x0 + Math.round(i * cw), Y = (/** @type {number} */ j) => y0 - Math.round(j * ch);
  const fc = pal.map((c) => fog(c, p.d));
  ctx.fillStyle = fog(shade(pal[0], -0.2), p.d);
  ctx.fillRect(X(Math.round(NC * 0.1)), Y(1), X(Math.round(NC * 0.9)) - X(Math.round(NC * 0.1)), Y(0) - Y(1));
  // its outline: three overlapping mounds of their own widths and heights (one dome cut in columns was a box with a
  // flat top and straight sides)
  const lobes = [0, 1, 2].map((n) => ({ c: (H1(r * 977 + n, 71) - 0.5) * 0.9, w: 0.45 + H1(r * 977 + n, 72) * 0.4,
    h: n === 0 ? 1 : 0.55 + H1(r * 977 + n, 73) * 0.35 }));
  const prof = (/** @type {number} */ u) => Math.max(0, ...lobes.map((L) => {
    const z = (u - L.c) / L.w; return z * z < 1 ? L.h * Math.sqrt(1 - z * z) : 0;
  }));
  for (let i = 0; i < NC; i++) {
    const u = (i + 0.5) / NC * 2 - 1, col = Math.round(i * 40 / NC);
    const rows = Math.round(NR * prof(u) * (0.85 + 0.3 * H1(col + r * 97, 77)));
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.5) / Math.max(1, rows), row = Math.round(j * 40 / NC);
      const lit = u * sun * 0.9 + t * 1.3 + (H1((col >> 1) * 31 + (row >> 1), 78 + r) - 0.5) * 0.7;
      ctx.fillStyle = fc[Math.max(0, Math.min(3, Math.round(0.6 + lit)))];
      ctx.fillRect(X(i), Y(j + 1), X(i + 1) - X(i), Y(j) - Y(j + 1));
    }
  }
  ctx.restore();
}

/** a point beside the course: metre s, off metres from the middle (signed), h up @param {View} v @param {number} s
 * @param {number} off @param {number} h @returns {Vec3} */
const W3 = (v, s, off, h) => { const [x, y] = v.side(v.at(s), off); return [x, y, v.z(s) + h]; };
/** how far the camera is from metre s, off metres out @param {View} v @param {number} s @param {number} off */
const far = (v, s, off) => { const [x, y] = v.side(v.at(s), off); return Math.hypot(x - v.cam.x, y - v.cam.y); };
/** a face along the course from s0 to s1, from offset o0 to o1 (at both ends), h0 to h1 up
 * @param {View} v @param {number} s0 @param {number} s1 @param {number} o0 @param {number} o1 @param {number} h0
 * @param {number} h1 @returns {Vec3[]} */
const along = (v, s0, s1, o0, o1, h0, h1) => [W3(v, s0, o0, h0), W3(v, s1, o1, h0), W3(v, s1, o1, h1), W3(v, s0, o0, h1)];
/** a post: a square column w wide at metre s, offset off, from the ground to h, its sides that face the lens
 * @param {View} v @param {Ctx} ctx @param {number} s @param {number} off @param {number} w @param {number} h
 * @param {string} col @param {number} [h0] */
function post(v, ctx, s, off, w, h, col, h0 = 0) {
  const r = w / 2, sd = Math.sign(off) || 1, rec = /** @type {any} */ (v).box;
  if (rec) { // the model (mtsacGeometry): a closed block
    rec([[s - r, off - r], [s + r, off - r], [s + r, off + r], [s - r, off + r]].map(([a, o]) => v.side(v.at(a), o)), h0, h, col);
    return;
  }
  // the face toward the lens (the near end), then the face toward the course
  v.poly(ctx, [W3(v, s - r, off - r, h0), W3(v, s - r, off + r, h0), W3(v, s - r, off + r, h), W3(v, s - r, off - r, h)], col);
  v.poly(ctx, [W3(v, s - r, off - sd * r, h0), W3(v, s + r, off - sd * r, h0), W3(v, s + r, off - sd * r, h),
    W3(v, s - r, off - sd * r, h)], shade(col, -0.12));
}

/** Two-rail wooden split-rail fence (the Airstrip, Valley Loop, the Saddle and its return, video 0:20-1:10,
 * 6:00-6:30): round posts every 2.4 m and two rails, solid wood at its true size.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function woodFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + 0.45), d = far(v, s0, o(s0));
  if (d > Infinity) return;
  const rail = fog('#a77a4a', d), lit = fog('#c19463', d), postC = fog('#8a6238', d);
  for (const h of [0.5, 0.98]) {
    v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h - 0.06, h + 0.06), rail);
    v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h + 0.04, h + 0.06), lit);
  }
  for (let p = Math.ceil(s0 / 2.4) * 2.4; p < s1; p += 2.4) post(v, ctx, p, o(p), 0.16, 1.18, postC);
}

/** Chain-link fence, 2 m (the Corridor and the Saddle straight, video 4:40-5:30, 7:30-7:50): galvanised posts
 * every 3 m, a top rail, and the mesh, which hazes what is behind it rather than hiding it.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function chainFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + 0.5), d = far(v, s0, o(s0));
  if (d > Infinity) return;
  // the mesh is a faint dark veil, as chain-link is through a camera: pale and half opaque it was a white slab
  const mesh = fog('#5f686e', d), steel = fog('#9aa2a8', d);
  ctx.globalAlpha = 0.16 + 0.14 * Math.min(1, d / 120);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 2.0), mesh);
  ctx.globalAlpha = 1;
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 1.95, 2.05), steel);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0.02, 0.07), steel);
  for (let p = Math.ceil(s0 / 3) * 3; p < s1; p += 3) post(v, ctx, p, o(p), 0.07, 2.1, steel);
}

/** The black iron picket fence between the Return Airstrip's lawn and the car park (video 11:00): square posts
 * every 2.4 m, a rail top and bottom, and the pickets, close enough to read as a dark screen one sees through.
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {number} side @param {Fog} fog */
function ironFence(v, ctx, s0, s1, side, fog) {
  const o = (/** @type {number} */ s) => side * (v.hw(s) + LAWN_W), d = far(v, s0, o(s0));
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

/** Goff's Gauntlet: the white retaining wall on the right with the stadium's black iron fence on it (video 11:20).
 * @param {View} v @param {Ctx} ctx @param {number} s0 @param {number} s1 @param {Fog} fog */
function gauntletWall(v, ctx, s0, s1, fog) {
  const o = (/** @type {number} */ s) => v.hw(s) + 0.35, d = far(v, s0, o(s0));
  const wall = fog('#dcd8ce', d), cap = fog('#eeebe4', d), iron = fog('#22262b', d);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 0, 1.15), wall);
  v.poly(ctx, along(v, s0, s1, o(s0), o(s1), 1.1, 1.2), cap);
  for (const h of [1.85, 2.55]) v.poly(ctx, along(v, s0, s1, o(s0), o(s1), h - 0.03, h + 0.03), iron);
  if (d < 140) for (let p = Math.ceil(s0 / 0.5) * 0.5; p < s1; p += 0.5) post(v, ctx, p, o(p), 0.03, 2.6, iron, 1.2);
}

/** The grass berm round the rest of Hilmer Lodge: a kerb wall, then a low bank of dry lawn sloping up away.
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
    if (!(/** @type {any} */ (v).box) && !aisle) for (let k = 0; k < 3; k++) { // the people sat in the row: most seats taken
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

/** A light tower above the stands (video 2:10-3:50 shows them over the hills): a grey mast and its lamp bank.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawLightTower(v, ctx, s, fog) {
  const o = v.hw(s) + 17.5, d = far(v, s, o);
  if (d > Infinity) return;
  post(v, ctx, s, o, 0.9, 36, fog('#8a9298', d)); // a mast from the ground: from far off the stands it stood on aren't drawn
  v.poly(ctx, [W3(v, s, o - 2.6, 34), W3(v, s, o + 2.6, 34), W3(v, s, o + 2.6, 37), W3(v, s, o - 2.6, 37)], fog('#dfe5ea', d));
}
