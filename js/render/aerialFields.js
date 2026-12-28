// The fields around a venue that has a map of its ground (js/data/aerials.js): its lawns, tracks and
// sand as surfaces of their own, drawn over the land and the course's shoulder, in tiles sorted in with
// the trees and runners (a lawn behind a crest stays hidden behind it). Under the land's blended
// color and the shoulder's dry grass a playing field never showed. A field the venue raises on a bank
// (Mt. SAC's field by the start, with its dirt track around it) stands on its bank.

import { shade, mix } from '../util.js';
import { GROUND_COL } from './aerialWorld.js';
import { terrainZ } from './aerialTerrain.js';
import { PROJ } from './sceneryShared.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {[number, number, number][]} Quad */
/**
 * @typedef {{ cx: number, cy: number, rects: { q: Quad, col: string, stripe: number }[], walls: { a: [number, number],
 *   b: [number, number], z0: number, z1: number, nx: number, ny: number }[], zMax: number, r: number }} Tile
 */

const FIELD = { lawn: 1, track: 7, sand: 8 }, TILE = 20; // cells a tile across (about 54 m)
/** fields raised on a bank: [venue, map cell inside it, lift over the land's mean (m), cells added around the lawn] */
const RAISED = /** @type {Record<string, [number, number, number, number][]>} */ ({
  mtsac: [[202.7, 218.6, 1.9, 4]], // the field beside the start line, its dirt track around the edge
});
const DIRT = '#c4a274', TW = 6.5, E = 2; // a raised field's track: how wide, and how far in from the edge

/** @typedef {{ kind: Uint8Array, lift: Float32Array, boxes: Box[] }} FieldMap each map cell's field kind (0 none; 99 a raised field's dirt track) and
 * lift, and the raised fields' places */
/** @type {WeakMap<object, FieldMap>} by the map as laid on a course (aerialWorld.js) */
const maps = new WeakMap();
/**
 * Where a venue's fields are, all the side view needs of them, a few ms at a time: made once for a course as laid out, for that view and
 * the one from behind, and kept (nobody writes on it). @param {View} v its line and widths @param {import('./aerialWorld.js').AerialWorld} aw
 * @param {string} venue @returns {Generator<void, FieldMap>}
 */
export function* fieldMapSteps(v, aw, venue) {
  const had = maps.get(aw);
  if (had) return had;
  const { w, h, cells } = aw, N = w * h, kind = new Uint8Array(N), lift = new Float32Array(N), /** @type {Box[]} */ boxes = [];
  for (let k = 0; k < N; k++) if (cells[k] === FIELD.lawn || cells[k] === FIELD.track || cells[k] === FIELD.sand) kind[k] = cells[k];
  yield;
  // a raised field: the lawn around the point, squared off into a flat bank with a small track on it
  for (const [ci, cj, up, ring] of RAISED[venue] ?? []) {
    const f = yield* boxSteps(v, aw, kind, ci, cj, up, ring);
    if (!f) continue;
    boxes.push(f);
    for (let k = 0; k < N; k++) {
      if (!(k % 5000)) yield;
      const i = k % w, j = (k - i) / w, [x, y] = aw.world(i, j), [a, b] = f.local(x, y), g = f.at(a, b);
      if (g) { lift[k] = up; kind[k] = g; }
    }
  }
  const M = { kind, lift, boxes };
  maps.set(aw, M);
  return M;
}

/**
 * The fields of a venue, cut into tiles. @param {View} v @param {import('./aerialWorld.js').AerialWorld} aw
 * @param {import('./aerialTerrain.js').Terrain} T @param {string} venue
 * @returns {Tile[]}
 */
export function buildFields(v, aw, T, venue) {
  const g = buildFieldSteps(v, aw, T, venue);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/**
 * buildFields, a few rows of the map at a time (ChaseView.plantSteps) @param {View} v
 * @param {import('./aerialWorld.js').AerialWorld} aw @param {import('./aerialTerrain.js').Terrain} T @param {string} venue
 * @returns {Generator<void, Tile[]>}
 */
export function* buildFieldSteps(v, aw, T, venue) {
  const { w, h } = aw, N = w * h, M = yield* fieldMapSteps(v, aw, venue), kind = M.kind.slice(), lift = M.lift.slice();
  v.raised = M.boxes.map((b) => raisedField(T, b));
  v.fieldLift = M.lift; v.fieldKind = M.kind; // for the side view (sideAerial.js)
  yield;
  for (let k = 0; k < N; k++) if (lift[k]) { kind[k] = 0; lift[k] = 0; } // drawn whole, below (drawRaised)
  // not on the course or just beside it: the field stops at its shoulder
  const { X, Y, hwL, n: lap } = v.ways(), B = 12, grid = new Map();
  for (let p = 0; p < lap; p += 2) {
    const key = Math.floor(X[p] / B) * 65536 + Math.floor(Y[p] / B);
    let c = grid.get(key); if (!c) grid.set(key, (c = [])); c.push(p);
  }
  /** @type {Map<number, number[][]>} the stretches in each square's 5 by 5 */ const round = new Map();
  for (let k = 0; k < N; k++) {
    if (!(k % 5000)) yield;
    if (!kind[k]) continue;
    const i = k % w, j = (k - i) / w, [x, y] = aw.world(i, j), gx = Math.floor(x / B), gy = Math.floor(y / B);
    const key = gx * 65536 + gy;
    let near = round.get(key);
    if (!near) {
      round.set(key, (near = []));
      for (let u = -2; u <= 2; u++) for (let t = -2; t <= 2; t++) { const c = grid.get((gx + u) * 65536 + gy + t); if (c) near.push(c); }
    }
    for (let n = 0; n < near.length && kind[k]; n++) for (const p of near[n]) {
      if (Math.hypot(X[p] - x, Y[p] - y) < hwL[p] + 2.5) { kind[k] = 0; break; }
    }
  }
  const colOf = /** @param {number} g */ (g) => (g === 99 ? DIRT : g === FIELD.lawn ? GROUND_COL.lawn : g === FIELD.track ?
    GROUND_COL.track : GROUND_COL.sand) ?? DIRT;
  /** a world corner of cell (i, j)'s top left @param {number} i @param {number} j @returns {[number, number]} */
  const corner = (i, j) => aw.world(i - 0.5, j - 0.5);
  /** @type {Tile[]} */ const tiles = [];
  for (let tj = 0; tj < h; tj += TILE) for (let ti = 0; ti < w; ti += TILE) {
    if (!ti) yield;
    /** @type {Tile} */ const tile = { cx: 0, cy: 0, rects: [], walls: [], zMax: -Infinity, r: 0 };
    // runs along each row, merged down the rows while they match
    /** @type {Map<string, { i0: number, i1: number, j0: number, j1: number, g: number }>} */ let open = new Map();
    const done = [];
    for (let j = tj; j < Math.min(h, tj + TILE); j++) {
      /** @type {Map<string, { i0: number, i1: number, j0: number, j1: number, g: number }>} */ const now = new Map();
      for (let i = ti; i < Math.min(w, ti + TILE);) {
        const g = kind[j * w + i], up = lift[j * w + i];
        if (!g) { i++; continue; }
        let e = i;
        while (e + 1 < Math.min(w, ti + TILE) && kind[j * w + e + 1] === g && lift[j * w + e + 1] === up) e++;
        const key = `${i},${e},${g},${up}`, r = open.get(key);
        if (r) { r.j1 = j; now.set(key, r); open.delete(key); } else now.set(key, { i0: i, i1: e, j0: j, j1: j, g });
        i = e + 1;
      }
      done.push(...open.values()); open = now;
    }
    done.push(...open.values());
    if (!done.length) continue;
    let sx = 0, sy = 0;
    for (const r of done) {
      const up = lift[r.j0 * w + r.i0];
      /** @type {Quad} */ const q = [corner(r.i0, r.j0), corner(r.i1 + 1, r.j0), corner(r.i1 + 1, r.j1 + 1), corner(r.i0, r.j1 + 1)]
        .map(([x, y]) => [x, y, terrainZ(T, x, y) + up + 0.04]);
      tile.rects.push({ q, col: colOf(r.g), stripe: r.g === FIELD.lawn ? (r.j0 >> 2) & 1 : -1 });
      for (const p of q) { sx += p[0]; sy += p[1]; tile.zMax = Math.max(tile.zMax, p[2]); }
    }
    tile.cx = sx / (done.length * 4); tile.cy = sy / (done.length * 4);
    for (const r of tile.rects) for (const p of r.q) tile.r = Math.max(tile.r, Math.hypot(p[0] - tile.cx, p[1] - tile.cy));
    // a raised field's bank: each edge of a lifted cell onto one that isn't, merged along the row or column
    for (let j = tj; j < Math.min(h, tj + TILE); j++) for (let i = ti; i < Math.min(w, ti + TILE); i++) {
      const up = lift[j * w + i];
      if (!up) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a >= 0 && b >= 0 && a < w && b < h && lift[b * w + a]) continue;
        // the edge between the cells, its outward normal in the world
        const pA = di === 1 ? corner(i + 1, j) : di === -1 ? corner(i, j + 1) : dj === 1 ? corner(i + 1, j + 1) : corner(i, j);
        const pB = di === 1 ? corner(i + 1, j + 1) : di === -1 ? corner(i, j) : dj === 1 ? corner(i, j + 1) : corner(i + 1, j);
        const [ox, oy] = aw.world(a, b), [mx, my] = aw.world(i, j), L = Math.hypot(ox - mx, oy - my) || 1;
        // the bank slopes out a little: its foot a meter and a half out from the top edge
        const fx = ((ox - mx) / L) * 1.6, fy = ((oy - my) / L) * 1.6;
        tile.walls.push({ a: pA, b: pB, z0: terrainZ(T, (pA[0] + pB[0]) / 2 + fx, (pA[1] + pB[1]) / 2 + fy), z1:
          terrainZ(T, (pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2) + up, nx: fx, ny: fy });
      }
    }
    tiles.push(tile);
  }
  return tiles;
}

/**
 * The tiles in view, as items. @param {View} v @param {Tile[]} tiles @param {Item[]} items
 */
export function fieldItems(v, tiles, items) {
  const S = v._S ?? [];
  if (!S.length) return;
  const cam = v.cam;
  // (the 3D ground has the fields' colors in it already, and on the land these flat tiles stood at, not on it: they
  // came up over the course wherever the land was higher; only the raised field, on its bank, stands on its own)
  if (!v.glv) for (const t of tiles) {
    const dist = Math.hypot(t.cx - cam.x, t.cy - cam.y);
    if (dist - t.r > Infinity) continue;
    const f = v.ahead(t.cx, t.cy, t.r + 5);
    if (!f && dist > t.r + 5) continue;
    // sorted by its far edge: the things standing on it come after
    const s = v.sAtDepth(S, Math.max(4, f + t.r * 0.7));
    items.push({ s, d: Math.max(4, f + t.r * 0.7), k: 'scn', flat: true, draw: (ctx, fog) => drawTile(v, ctx, t, fog) });
  }
  for (const r of v.raised ?? []) raisedItems(v, r, items);
}

/** @param {View} v @param {CanvasRenderingContext2D} ctx @param {Tile} t @param {Fog} fog */
function drawTile(v, ctx, t, fog) {
  const cam = v.cam, d = Math.hypot(t.cx - cam.x, t.cy - cam.y);
  for (const w of t.walls) { // the banks first, those facing the lens
    const mx = (w.a[0] + w.b[0]) / 2, my = (w.a[1] + w.b[1]) / 2;
    if (w.nx * (cam.x - mx) + w.ny * (cam.y - my) <= 0) continue;
    v.poly(ctx, [[w.a[0] + w.nx, w.a[1] + w.ny, w.z0], [w.b[0] + w.nx, w.b[1] + w.ny, w.z0], [w.b[0], w.b[1], w.z1],
      [w.a[0], w.a[1], w.z1]], fog(mix(shade(GROUND_COL.lawn ?? DIRT, -0.12), DIRT, 0.55), d), true);
  }
  for (const r of t.rects) {
    const col = r.stripe < 0 ? r.col : shade(r.col, r.stripe ? 0.05 : -0.03); // mown in stripes
    v.poly(ctx, r.q, fog(col, d), true);
  }
}

/**
 * @typedef {{ cx: number, cy: number, r: number, zTop: number, local: (x: number, y: number) => [number, number],
 *   at: (a: number, b: number) => number, top: Quad, outer: Quad, inner: Quad, lane: Quad, stripes: Quad[],
 *   banks: { q: Quad, nx: number, ny: number, mx: number, my: number, n: number }[], fence: [number, number][][] }} Raised
 */
const LW = 0.12, TRACK = '#b5523b', LAWN_TOP = '#3f6f4a', MARGIN = '#b3ada0', BANK = '#b9b2a3', COPING = '#d6d0c2';

/**
 * Where a raised field is: the lawn around a map cell, squared off along its long side and kept clear of the course, a small track
 * around its infield. @param {View} v @param {import('./aerialWorld.js').AerialWorld} aw
 * @param {Uint8Array} kind @param {number} ci @param {number} cj @param {number} up @param {number} ring
 */
function* boxSteps(v, aw, kind, ci, cj, up, ring) {
  const { w, h } = aw, N = w * h, seed = Math.floor(cj) * w + Math.floor(ci);
  if (kind[seed] !== FIELD.lawn) return null;
  const inF = new Uint8Array(N), stack = [seed], P = [];
  inF[seed] = 1;
  while (stack.length) {
    const k = /** @type {number} */ (stack.pop()), i = k % w, j = (k - i) / w;
    P.push(aw.world(i, j));
    if (!(P.length % 1500)) yield;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj, q = b * w + a;
      if (a >= 0 && b >= 0 && a < w && b < h && !inF[q] && kind[q] === FIELD.lawn) { inF[q] = 1; stack.push(q); }
    }
  }
  if (P.length < 60) return null;
  yield;
  // its long axis
  let ox = 0, oy = 0;
  for (const [x, y] of P) { ox += x; oy += y; }
  ox /= P.length; oy /= P.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of P) { sxx += (x - ox) ** 2; syy += (y - oy) ** 2; sxy += (x - ox) * (y - oy); }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
  /** @type {(x: number, y: number) => [number, number]} */
  const local = (x, y) => [(x - ox) * ux + (y - oy) * uy, -(x - ox) * uy + (y - oy) * ux];
  /** @type {(a: number, b: number, z: number) => [number, number, number]} */
  const world = (a, b, z) => [ox + a * ux - b * uy, oy + a * uy + b * ux, z];
  const L = P.map(([x, y]) => local(x, y)), q = (/** @type {number[]} */ arr, /** @type {number} */ f) =>
    arr.sort((m, n) => m - n)[Math.floor(f * (arr.length - 1))];
  const pad = ring * aw.size;
  let a0 = q(L.map((p) => p[0]), 0.03) - pad, a1 = q(L.map((p) => p[0]), 0.97) + pad;
  let b0 = q(L.map((p) => p[1]), 0.03) - pad, b1 = q(L.map((p) => p[1]), 0.97) + pad;
  // clear of the course: each bit of course in its box pushes the nearest side back
  const { X, Y, hwL, n: lap } = v.ways();
  // (each judged against the box as it was, or a road along one end creeps in along a side)
  const [A0, A1, B0, B1] = [a0, a1, b0, b1];
  for (let p = 0; p < lap; p += 2) {
    const [pa, pb] = local(X[p], Y[p]), m = hwL[p] + (v.sc.course.id === 'mtsac' && p > 2440 && p < 2616 ? 6.4 : 4); // (the planted bed under its wall)
    if (pa < A0 - m || pa > A1 + m || pb < B0 - m || pb > B1 + m) continue;
    const cut = [pa + m - A0, A1 - (pa - m), pb + m - B0, B1 - (pb - m)], k = cut.indexOf(Math.min(...cut));
    if (k === 0) a0 = Math.max(a0, pa + m); else if (k === 1) a1 = Math.min(a1, pa - m);
    else if (k === 2) b0 = Math.max(b0, pb + m); else b1 = Math.min(b1, pb - m);
  }
  if (a1 - a0 < 40 || b1 - b0 < 30) return null;
  const ac = (a0 + a1) / 2, bc = (b0 + b1) / 2, A = (a1 - a0) / 2, B = (b1 - b0) / 2;
  /** inside the stadium inset e @param {number} a @param {number} b @param {number} e */
  const inStad = (a, b, e) => {
    const hA = A - e, hB = B - e, R = Math.min(hA, hB), da = Math.max(0, Math.abs(a - ac) - (hA - R)),
      db = Math.max(0, Math.abs(b - bc) - (hB - R));
    return Math.hypot(da, db) <= R;
  };
  return {
    up, local, world, a0, a1, b0, b1, ac, bc, A, B, ox, oy,
    at: (/** @type {number} */ a, /** @type {number} */ b) => (a < a0 || a > a1 || b < b0 || b > b1 ? 0 : inStad(a, b, E) && !inStad(a, b, E + TW) ? 99 : FIELD.lawn),
  };
}
/** @typedef {NonNullable<ReturnType<typeof boxSteps> extends Generator<any, infer R> ? R : never>} Box */
/**
 * The raised field there: lifted flat on a bank, a chain-link fence along its edge.
 * @param {import('./aerialTerrain.js').Terrain} T @param {Box} box @returns {Raised}
 */
function raisedField(T, { up, local, world, a0, a1, b0, b1, ac, bc, A, B, ox, oy, at }) {
  // flat on top, graded into the land: banked up where the land falls away below it
  let zs = 0, n = 0;
  for (let s = 0; s <= 6; s++) for (let t = 0; t <= 6; t++) {
    const [x, y] = world(a0 + ((a1 - a0) * s) / 6, b0 + ((b1 - b0) * t) / 6, 0), z = terrainZ(T, x, y);
    zs += z; n++;
  }
  const zTop = zs / n + up;
  /** a stadium shape: half lengths along a and b, inside the top by e @param {number} e @returns {[number, number][]} */
  const stad = (e) => {
    const hA = A - e, hB = B - e, R = Math.min(hA, hB), La = hA - R, Lb = hB - R, /** @type {[number, number][]} */ out = [];
    for (let k = 0; k <= 48; k++) {
      const an = (k / 48) * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an);
      out.push([ac + (ca >= 0 ? La : -La) + R * ca, bc + (sa >= 0 ? Lb : -Lb) + R * sa]);
    }
    return out;
  };
  const zt = zTop + 0.05, flat = (/** @type {[number, number][]} */ pts, /** @type {number} */ dz) =>
    /** @type {Quad} */ (pts.map(([a, b]) => world(a, b, zt + dz)));
  const corners = /** @type {[number, number][]} */ ([[a0, b0], [a1, b0], [a1, b1], [a0, b1]]);
  // a football field's lines on it, cut to the inside of the track: its sides, its ends, and one every five yards between the goal lines
  const stripes = [], YD = 4.572, HALF = 24.4, END = 54.9;
  const hb = (/** @type {number} */ a) => { // the inner stadium's half width at a
    const hA = A - E - TW, hB = B - E - TW, R = Math.min(hA, hB), x = Math.abs(a - ac) - (hA - R);
    return x <= 0 ? hB : x >= R ? 0 : Math.sqrt(R * R - x * x) + (hB - R);
  };
  for (let i = -12; i <= 12; i++) {
    const a = ac + (Math.abs(i) === 12 ? Math.sign(i) * END : i * YD), h = Math.min(HALF, hb(a) - 0.3);
    if (Math.abs(i) !== 11 && h > 0) stripes.push(flat([[a, bc - h], [a, bc + h]], 0.03));
  }
  for (const k of [-HALF, HALF]) stripes.push(flat(/** @type {[number, number][]} */ ([-1, 1].map((e) => { let a = ac + e * END; while (hb(a) < HALF + 0.3 && Math.abs(a - ac) > 5) a -= e; return [a, bc + k]; })), 0.03));
  // the bank: each side one smooth slope, its foot a fixed way out on the land (never above the top)
  const banks = [], OUT = 0.25; // a retaining wall: straight down to the land
  /** a point of the foot @param {number} a @param {number} b */
  const footAt = (a, b) => {
    const [x, y] = world(a, b, 0);
    return /** @type {[number, number, number]} */ ([x, y, Math.min(terrainZ(T, x, y), zTop) - 0.4]);
  };
  const nrm = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // outward, for the corners in order
  for (let s = 0; s < 4; s++) {
    const [pa, pb] = corners[s], [qa, qb] = corners[(s + 1) % 4], [na, nb] = nrm[s], len = Math.hypot(qa - pa, qb - pb);
    const m = Math.max(2, Math.ceil(len / 4)), top = [], foot = [];
    for (let k = 0; k <= m; k++) {
      const a = pa + ((qa - pa) * k) / m, b = pb + ((qb - pb) * k) / m;
      top.push(world(a, b, zTop)); foot.push(footAt(a + na * OUT, b + nb * OUT));
    }
    const [mx, my] = world((pa + qa) / 2, (pb + qb) / 2, 0), [ex, ey] = world(na, nb, 0);
    banks.push({ q: /** @type {Quad} */ ([...top, ...foot.reverse()]), nx: ex - ox, ny: ey - oy, mx, my, n: m + 1 });
    // the rounded corner to the next side
    const [ma, mb] = nrm[(s + 1) % 4], c = [];
    for (let k = 0; k <= 4; k++) {
      const an = Math.atan2(nb, na) + (angTo(Math.atan2(nb, na), Math.atan2(mb, ma)) * k) / 4;
      c.push(footAt(qa + Math.cos(an) * OUT, qb + Math.sin(an) * OUT));
    }
    const [cx2, cy2] = world(qa, qb, 0), [fx, fy] = world(na + ma, nb + mb, 0);
    banks.push({ q: /** @type {Quad} */ ([world(qa, qb, zTop), ...c]), nx: fx - ox, ny: fy - oy, mx: cx2, my: cy2, n: 0 });
  }
  const fence = corners.map(([a, b], s) => {
    const [c, d] = corners[(s + 1) % 4];
    return [world(a, b, 0), world(c, d, 0)].map(([x, y]) => /** @type {[number, number]} */ ([x, y]));
  });
  const [cx, cy] = world(ac, bc, 0);
  return {
    cx, cy, r: Math.hypot(A, B) + 6, zTop, local: (x, y) => { const [a, b] = local(x, y); return [a, b]; },
    at,
    top: flat(corners, 0), outer: flat(stad(E), 0.01), inner: flat(stad(E + TW), 0.02), lane: flat(stad(E + TW / 2), 0.025),
    stripes, banks, fence,
  };
}

/** the turn from angle p to angle q, the short way @param {number} p @param {number} q */
function angTo(p, q) { return ((((q - p) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; }

/**
 * A raised field as items: its top sorted by its far edge, then its wall and fence a panel at a time,
 * each sorted by its own depth, so a fan or a rail standing nearer than a panel stands in front of it and
 * one beyond it is hidden. @param {View} v @param {Raised} f @param {Item[]} items
 */
function raisedItems(v, f, items) {
  const S = v._S ?? [], cam = v.cam, dist = Math.hypot(f.cx - cam.x, f.cy - cam.y);
  if (dist - f.r > Infinity) return;
  const fc = v.ahead(f.cx, f.cy, f.r + 5);
  if (!fc && dist > f.r + 5) return;
  const at = (/** @type {number} */ d, /** @type {(ctx: CanvasRenderingContext2D, fog: Fog) => void} */ draw) => {
    const dd = Math.max(1, d);
    items.push({ s: v.sAtDepth(S, dd), d: dd, k: 'scn', draw });
  };
  /** how far ahead a stretch from p to q stands (its nearer end, if it shows at all) @param {number[]} p @param {number[]} q */
  const depth = (p, q) => {
    const a = v.ahead(p[0], p[1], 4), b = v.ahead(q[0], q[1], 4), m = v.ahead((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 6);
    const ds = [a, b, m].filter((x) => x > 0);
    return ds.length ? Math.min(...ds) + 0.6 * (Math.max(...ds) - Math.min(...ds)) : 0;
  };
  const above = cam.z > f.zTop;
  if (above) at(Math.max(4, fc + f.r * 0.7), (ctx, fog) => drawTop(v, ctx, f, fog));
  for (const b of f.banks) {
    const faces = b.nx * (cam.x - b.mx) + b.ny * (cam.y - b.my) > 0;
    if (!b.n) { // a rounded corner, whole
      if (faces) { const d = depth(b.q[1], b.q[b.q.length - 1]); if (d) at(d, (ctx, fog) => wallPiece(v, ctx, f, b.q, false, fog)); }
      continue;
    }
    for (let k = 0; k + 1 < b.n; k++) {
      const t0 = b.q[k], t1 = b.q[k + 1], f1 = b.q[b.q.length - 2 - k], f0 = b.q[b.q.length - 1 - k], d = depth(t0, t1);
      if (!d) continue;
      if (faces) {
        at(d, (ctx, fog) => wallPiece(v, ctx, f, [t0, t1, f1, f0], true, fog));
        at(d - 0.05, (ctx, fog) => fencePiece(v, ctx, f, t0, t1, fog));
      } else at(d + 0.05, (ctx, fog) => fencePiece(v, ctx, f, t0, t1, fog)); // seen through the field, behind its top
    }
  }
}

/** the top of a raised field, seen from over it: the margin, the track and its lane line, the infield
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Raised} f @param {Fog} fog */
function drawTop(v, ctx, f, fog) {
  const d = Math.hypot(f.cx - v.cam.x, f.cy - v.cam.y);
  v.poly(ctx, f.top, fog(MARGIN, d), true);
  v.poly(ctx, f.outer, fog(TRACK, d), true);
  v.poly(ctx, f.inner, fog(LAWN_TOP, d), true);
  ctx.strokeStyle = fog('#e9ebe4', d);
  for (const [p, q] of f.stripes) v.line(ctx, v.proj(...p), v.proj(...q), LW);
  ctx.beginPath();
  if (v.path(ctx, f.lane)) { // a lane line around the middle of the track
    ctx.strokeStyle = fog('#efe6d6', d); ctx.lineWidth = Math.max(1, (0.12 * v.F) / Math.max(4, d)); ctx.stroke();
  }
}

/** one panel of the retaining wall, down to the ground as it is drawn there (the course's own ground, near
 * it, stands a little off the map's), with its joint and its coping @param {View} v
 * @param {CanvasRenderingContext2D} ctx @param {Raised} f @param {Quad} q top points, then foot points back
 * @param {boolean} panel @param {Fog} fog */
function wallPiece(v, ctx, f, q, panel, fog) {
  const cam = v.cam, mx = q[0][0], my = q[0][1], d = Math.hypot(mx - cam.x, my - cam.y);
  const pts = /** @type {Quad} */ (q.map((p) => p[2] < f.zTop - 0.01 ? [p[0], p[1], v.groundZ(p[0], p[1], p[2])] : p));
  // lit from one side, by which way it faces
  const ex = q[q.length - 1][0] - q[0][0], ey = q[q.length - 1][1] - q[0][1], L = Math.hypot(ex, ey) || 1;
  v.poly(ctx, pts, fog(shade(BANK, ((ex * 0.6 - ey * 0.8) / L) * 0.1), d), true);
  if (!panel) return;
  ctx.strokeStyle = fog(shade(BANK, -0.18), d); // the joint at its start
  v.line(ctx, v.proj(...pts[0]), v.proj(...pts[3]), 0.03);
  ctx.strokeStyle = fog(COPING, d); // the coping along its top
  v.line(ctx, v.proj(...pts[0]), v.proj(...pts[1]), 0.25);
}

/** one panel of the fence along the top: black iron pickets between posts, a rail along the top and one low
 * down (as along the Gauntlet's wall), so the field shows through it
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Raised} f @param {number[]} a @param {number[]} b
 * @param {Fog} fog */
function fencePiece(v, ctx, f, a, b, fog) {
  const z0 = f.zTop, z1 = f.zTop + 2.2, d = Math.hypot(a[0] - v.cam.x, a[1] - v.cam.y), iron = fog('#26292c', d);
  // (no line under one of the picture's pixels wide: thinner, it was there or not by chance, the fence in odd pieces)
  const pa = to(v, a[0], a[1], z0, E0), L = Math.hypot(b[0] - a[0], b[1] - a[1]), px = 1 / (v.sc.dpr || 1) / (pa?.k ?? 1), n = Math.round(L / 0.16);
  // the pickets, or where they'd stand closer than a few pixels apart, the screen they make: one sees through it, and it is even
  const apart = 0.16 >= px * 3;
  if (!apart) {
    ctx.globalAlpha = 0.4;
    v.poly(ctx, [[a[0], a[1], z0 + 0.15], [b[0], b[1], z0 + 0.15], [b[0], b[1], z1], [a[0], a[1], z1]], iron);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = iron;
  if (L >= px * 4) v.line(ctx, to(v, a[0], a[1], z0, E0), to(v, a[0], a[1], z1 + 0.1, E1), Math.max(0.08, px));
  v.line(ctx, to(v, a[0], a[1], z1, E0), to(v, b[0], b[1], z1, E1), Math.max(0.05, px));
  if (z1 - z0 >= px * 5) v.line(ctx, to(v, a[0], a[1], z0 + 0.15, E0), to(v, b[0], b[1], z0 + 0.15, E1), Math.max(0.05, px));
  if (apart) for (let k = 1; k < n; k++) {
    const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    v.line(ctx, to(v, x, y, z0, E0), to(v, x, y, z1, E1), Math.max(0.025, px));
  }
}
/** a line's two ends on the picture, written over for each (a new pair for every picket was some 10 KB a frame) @type {import('./chase.js').Proj} */
const E0 = { x: 0.5, y: 0.5, d: 0.5, k: 0.5 }, E1 = { x: 0.5, y: 0.5, d: 0.5, k: 0.5 };
/** View.proj(), into o @param {View} v @param {number} x @param {number} y @param {number} z @param {import('./chase.js').Proj} o */
function to(v, x, y, z, o) {
  if (!v.projTo(x, y, z)) return null;
  o.x = PROJ[0]; o.y = PROJ[1]; o.d = PROJ[2]; o.k = PROJ[3];
  return o;
}
