// The buildings around a venue that has a map of its ground (js/data/aerials.js): each footprint
// raised to its height as a plain block, its walls lit by which way they face, a band of windows on
// the taller ones, sorted in with the trees and runners by the meter of course nearest it.

import { shade } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {{ pts: [number, number][], h: number, z: number, p: number, cx: number, cy: number, sign: number, deck?: boolean }} Block */

const ROOF = '#a9a59b', GLASS = '#4a5561';

/**
 * The venue's buildings in the world, each with the meter of course nearest it (or none, if the
 * course never comes within 160 m).
 * @param {View} v @param {{ k: number, ox: number, oy: number }} at where map points land @param {number[][]} list
 * @param {(p: number) => number} zAt the ground's height by the course at lap meter p
 * @returns {Block[]}
 */
export function placeBlocks(v, at, list, zAt) {
  const g = placeBlockSteps(v, at, list, zAt);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** placeBlocks, a few buildings at a time (ChaseView.plantSteps) @param {View} v
 * @param {{ k: number, ox: number, oy: number }} at @param {number[][]} list @param {(p: number) => number} zAt
 * @returns {Generator<void, Block[]>} */
export function* placeBlockSteps(v, at, list, zAt) {
  const { X, Y, lap } = v, out = [];
  let n = 0;
  for (const [h, ...c] of list) {
    if (!(++n % 16)) yield;
    /** @type {[number, number][]} */
    const pts = [];
    for (let i = 0; i < c.length; i += 2) pts.push([c[i] * at.k + at.ox, -c[i + 1] * at.k + at.oy]);
    const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cy = pts.reduce((t, q) => t + q[1], 0) / pts.length;
    let best = -1, bd = 160;
    for (let p = 0; p < lap; p += 4) { const d = Math.hypot(X[p] - cx, Y[p] - cy); if (d < bd) { bd = d; best = p; } }
    // a footprint on the course, or at its edge (the course as wide as it's drawn, and a few meters more), is no
    // building to stand there: stands, a shade roof, a finish tent the map has as a building; one the course only passes
    // close by (the Champions parking structure beside the Gauntlet) stands
    if (best < 0 || nearCourse(v, pts, 4)) continue;
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    // a footprint of a few square meters is no building (LaVern Gibson's camera and announcer stands, mapped as tiny
    // buildings): drawn as blocks they were pillars on the course, so they're left out
    const A = Math.abs(area) / 2;
    if (A < 25) continue;
    // a big footprint a few stories high is a parking structure (the Champions one): open decks, not offices
    out.push({ pts, h, z: zAt(best), p: best, cx, cy, sign: Math.sign(area) || 1, deck: A > 6000 && h >= 9 });
  }
  return out;
}

/** whether the course (as wide as it's drawn) reaches inside the footprint or within m meters of its edge
 * @param {View} v @param {[number, number][]} pts @param {number} m */
function nearCourse(v, pts, m) {
  const { X, Y, hwL, n } = v.ways();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  // (most of the course is nowhere near the box the footprint fits in)
  const far = (/** @type {number} */ p, /** @type {number} */ r) => X[p] < x0 - r || X[p] > x1 + r || Y[p] < y0 - r || Y[p] > y1 + r;
  for (let p = 0; p < n; p += 2) if (!far(p, hwL[p] + m + 0.01)) if (inside(pts, X[p], Y[p]) || edgeDist(pts, X[p], Y[p]) < hwL[p] + m) return true;
  return false;
}

/** @param {[number, number][]} pts @param {number} x @param {number} y */
function inside(pts, x, y) {
  let o = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) o = !o;
  }
  return o;
}

/** @param {[number, number][]} pts @param {number} x @param {number} y */
function edgeDist(pts, x, y) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return d;
}

/**
 * The blocks whose walls are in view, as items: each wall that faces the camera in strips a bay or a few meters wide,
 * each sorted by its own depth, and the roof by the middle. (Sorted whole by the middle, a block beside the course
 * stood in front of the rope, the banners and the fans by its near end: its near half was nearer than its middle.)
 * @param {View} v @param {Block[]} blocks @param {number} cs @param {number} sMax @param {Item[]} items
 */
export function blockItems(v, blocks, cs, sMax, items) {
  const S = v._S ?? [];
  if (!S.length) return;
  const cam = v.cam;
  for (const b of blocks) {
    // in view by where the camera looks (any corner), not by the meter of course nearest it: around the start that
    // was the return leg's, so the buildings by the start line were never drawn
    // (and along its walls: a long one beside the course, the Champions parking structure along the Gauntlet, crossed
    // the view with all its corners out of it)
    let f = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const [ax, ay] = b.pts[i], [cx, cy] = b.pts[(i + 1) % b.pts.length], n = Math.ceil(Math.hypot(cx - ax, cy - ay) / 6);
      for (let k = 0; k < n; k++) f = Math.max(f, v.ahead(ax + ((cx - ax) * k) / n, ay + ((cy - ay) * k) / n, 10));
    }
    if (!f || inside(b.pts, cam.x, cam.y) || edgeDist(b.pts, cam.x, cam.y) < 3) continue;
    const d = Math.hypot(b.cx - cam.x, b.cy - cam.y), fc = v.ahead(b.cx, b.cy, 1e4) || f;
    /** @param {number} x @param {number} y @param {number} dd @param {(ctx: CanvasRenderingContext2D, fog: Fog) => void} draw */
    const put = (x, y, dd, draw) => items.push({ s: v.sAtDepth(S, Math.max(4, dd)), d: Math.max(4, dd), land: true, k: 'scn', wx: x, wy: y, draw });
    for (const w of wallsOf(b, cam)) {
      const bays = b.deck ? (d < 320 ? Math.max(1, Math.round(w.len / 8.5)) : 1) : d < 260 ? Math.max(1, Math.round(w.len / 3.5)) : 1;
      const per = bays > 1 ? Math.max(1, Math.floor(6 / (w.len / bays))) : 1, n = bays > 1 ? Math.ceil(bays / per) : Math.max(1, Math.ceil(w.len / 6));
      for (let k = 0; k < n; k++) {
        const u0 = bays > 1 ? (k * per) / bays : k / n, u1 = bays > 1 ? Math.min(bays, (k + 1) * per) / bays : (k + 1) / n;
        const mx = w.a[0] + (w.c[0] - w.a[0]) * (u0 + u1) / 2, my = w.a[1] + (w.c[1] - w.a[1]) * (u0 + u1) / 2;
        const dd = v.ahead(mx, my, 1e4) || fc;
        put(mx, my, dd, b.deck ? (ctx, fog) => deckStrip(v, ctx, b, w, bays, u0, u1, d, fog) : (ctx, fog) => wallStrip(v, ctx, b, w, bays, u0, u1, d, fog));
      }
    }
    if (cam.z > b.z + b.h) put(b.cx, b.cy, fc + 0.01, (ctx, fog) => v.poly(ctx, b.pts.map(([x, y]) => [x, y, b.z + b.h]), fog(b.deck ? '#9c9a94' : ROOF, d)));
  }
}

/** @typedef {{ a: [number, number], c: [number, number], lit: number, len: number, n: [number, number] }} Wall n: its outward
 * normal, a meter long */
/** the walls that face the camera @param {Block} b @param {{ x: number, y: number }} cam @returns {Wall[]} */
function wallsOf(b, cam) {
  const { pts } = b, n = pts.length, walls = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], c = pts[(i + 1) % n], nx = (c[1] - a[1]) * b.sign, ny = -(c[0] - a[0]) * b.sign;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    if (nx * (cam.x - mx) + ny * (cam.y - my) <= 0) continue;
    const L = Math.hypot(nx, ny) || 1, lit = 0.5 + 0.5 * ((nx / L) * -0.55 + (ny / L) * 0.83); // the sun high in the south
    walls.push({ a, c, lit, len: Math.hypot(c[0] - a[0], c[1] - a[1]), n: [nx / L, ny / L] });
  }
  return walls;
}

// Mt. SAC's buildings: cream and white stucco, tan block, a few in gray concrete; dark glass in bands
const WALLS = ['#c9b99a', '#b8ab95', '#a89478', '#bfb4a2', '#c4a882']; // stucco and block in sun: paler ones read as ghosts against the haze
/** @param {Block} b */
const wallOf = (b) => WALLS[Math.abs(Math.round(b.cx * 7.31 + b.cy * 3.17)) % WALLS.length];

/** a strip of a wall, u0 to u1 of its length: the wall, its stories of windows (the bays in it), the cornice, the plinth
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Block} b @param {Wall} w @param {number} bays
 * @param {number} u0 @param {number} u1 @param {number} d @param {Fog} fog */
function wallStrip(v, ctx, b, w, bays, u0, u1, d, fog) {
  const { h, z } = b, base = wallOf(b), floors = Math.max(1, Math.round(h / 3.8)), fh = h / floors;
  const col = shade(base, -0.26 + w.lit * 0.26), dx = w.c[0] - w.a[0], dy = w.c[1] - w.a[1];
  const e0 = u0 > 0 ? u0 - 0.04 / w.len : u0, e1 = u1; // a hair of overlap, so no seam shows between strips
  // what's on the wall stands a little out from it: in the 3D picture, laid in its plane, each window fought the wall
  // for which was nearer and came out cut corner to corner (by 15 cm, the same at every distance: it changed with distance and the windows crept as the lens came on)
  const out = 0.15;
  /** @param {number} u @param {number} t @param {number} [o] meters out from the wall @returns {[number, number, number]} */
  const P = (u, t, o = 0) => [w.a[0] + dx * u + w.n[0] * o, w.a[1] + dy * u + w.n[1] * o, z + t];
  v.poly(ctx, [P(e0, 0), P(e1, 0), P(e1, h), P(e0, h)], fog(col, d));
  if (w.len >= 4) {
    const glass = fog(shade(GLASS, w.lit * 0.18), d), ins = Math.min(0.12, 1.2 / w.len);
    for (let f = 0; f < floors; f++) { // a band of windows a story, broken by piers every 3.5 m up close
      const t0 = f * fh + fh * 0.32, t1 = f * fh + fh * 0.78;
      for (let k = 0; k < bays; k++) {
        const a0 = ins + ((1 - 2 * ins) * k) / bays, a1 = ins + ((1 - 2 * ins) * (k + 1)) / bays, g = bays > 1 ? (a1 - a0) * 0.14 : 0;
        const q0 = Math.max(a0 + g, u0), q1 = Math.min(a1 - g, u1);
        if (q1 > q0) v.poly(ctx, [P(q0, t0, out), P(q1, t0, out), P(q1, t1, out), P(q0, t1, out)], glass);
      }
    }
  }
  v.poly(ctx, [P(e0, h - 0.45, out), P(e1, h - 0.45, out), P(e1, h, out), P(e0, h, out)], fog(shade(base, 0.1 + w.lit * 0.1), d)); // the cornice
  v.poly(ctx, [P(e0, 0, out), P(e1, 0, out), P(e1, 0.5, out), P(e0, 0.5, out)], fog(shade(col, -0.15), d)); // the plinth
}

const DECK = '#dedad2', DECK_IN = '#3b3d40';
/**
 * A strip of a parking structure's wall: white concrete, each level a slab edge and a low parapet over a dark open
 * deck, the columns between bays standing in the opening; lamp posts along the top deck.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Block} b @param {Wall} w @param {number} bays
 * @param {number} u0 @param {number} u1 @param {number} d @param {Fog} fog
 */
function deckStrip(v, ctx, b, w, bays, u0, u1, d, fog) {
  const { h, z } = b, levels = Math.max(2, Math.round(h / 3)), lh = h / levels, PAR = 1.05;
  const dx = w.c[0] - w.a[0], dy = w.c[1] - w.a[1], e0 = u0 > 0 ? u0 - 0.04 / w.len : u0;
  const out = 0.15; // the openings a little out from the face (see wallStrip)
  /** @param {number} u @param {number} t @param {number} [o] @returns {[number, number, number]} */
  const P = (u, t, o = 0) => [w.a[0] + dx * u + w.n[0] * o, w.a[1] + dy * u + w.n[1] * o, z + t];
  const face = fog(shade(DECK, -0.2 + w.lit * 0.2), d), dark = fog(shade(DECK_IN, w.lit * 0.12), d);
  v.poly(ctx, [P(e0, 0), P(u1, 0), P(u1, h + PAR), P(e0, h + PAR)], face); // the face, then the openings cut dark into it
  const col = bays > 1 ? 0.55 / w.len : 0;
  for (let f = 0; f < levels; f++) {
    const t0 = f * lh + (f ? PAR : 0.2), t1 = (f + 1) * lh - 0.35; // under each slab's edge, over the parapet below
    if (t1 - t0 < 0.6) continue;
    for (let k = 0; k < bays; k++) {
      const q0 = Math.max(k / bays + col, u0), q1 = Math.min((k + 1) / bays - col, u1);
      if (q1 > q0) v.poly(ctx, [P(q0, t0, out), P(q1, t0, out), P(q1, t1, out), P(q0, t1, out)], dark);
    }
  }
  // a lamp post now and then along the top deck's edge
  if (d < 400) for (let u = 0.12; u < 1; u += Math.max(0.12, 24 / w.len)) {
    if (u < u0 || u >= u1) continue;
    ctx.strokeStyle = fog('#8a8d90', d);
    v.line(ctx, v.proj(...P(u, h + PAR)), v.proj(...P(u, h + 6.5)), 0.12);
  }
}
