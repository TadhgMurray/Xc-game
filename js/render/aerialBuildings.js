// The buildings round a venue that has a map of its ground (js/data/aerials.js): each footprint
// raised to its height as a plain block, its walls lit by which way they face, a band of windows on
// the taller ones, sorted in with the trees and runners by the metre of course nearest it.

import { shade } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {{ pts: [number, number][], h: number, z: number, p: number, cx: number, cy: number, sign: number, deck?: boolean }} Block */

const ROOF = '#a9a59b', GLASS = '#4a5561';

/**
 * The venue's buildings in the world, each with the metre of course nearest it (or none, if the
 * course never comes within 160 m).
 * @param {View} v @param {{ k: number, ox: number, oy: number }} at where map points land @param {number[][]} list
 * @param {(p: number) => number} zAt the ground's height by the course at lap metre p
 * @returns {Block[]}
 */
export function placeBlocks(v, at, list, zAt) {
  const { X, Y, lap } = v, out = [];
  for (const [h, ...c] of list) {
    /** @type {[number, number][]} */
    const pts = [];
    for (let i = 0; i < c.length; i += 2) pts.push([c[i] * at.k + at.ox, -c[i + 1] * at.k + at.oy]);
    const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length, cy = pts.reduce((t, q) => t + q[1], 0) / pts.length;
    let best = -1, bd = 160;
    for (let p = 0; p < lap; p += 4) { const d = Math.hypot(X[p] - cx, Y[p] - cy); if (d < bd) { bd = d; best = p; } }
    // a footprint the course runs through (stands, a shade roof) stays flat; one it only passes close by (the Champions
    // parking structure beside the Gauntlet) stands
    if (best < 0 || nearCourse(v, pts, 1.5)) continue;
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    // a big footprint a few storeys high is a parking structure (the Champions one): open decks, not offices
    out.push({ pts, h, z: zAt(best), p: best, cx, cy, sign: Math.sign(area) || 1, deck: Math.abs(area) / 2 > 6000 && h >= 9 });
  }
  return out;
}

/** whether the course passes inside the footprint or within m metres of its edge
 * @param {View} v @param {[number, number][]} pts @param {number} m */
function nearCourse(v, pts, m) {
  const { X, Y, lap } = v;
  for (let p = 0; p < lap; p += 2) if (inside(pts, X[p], Y[p]) || edgeDist(pts, X[p], Y[p]) < m) return true;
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
 * The blocks whose nearest metre of course is in view, as items. @param {View} v @param {Block[]} blocks
 * @param {number} cs @param {number} sMax @param {Item[]} items
 */
export function blockItems(v, blocks, cs, sMax, items) {
  const S = v._S ?? [];
  if (!S.length) return;
  for (const b of blocks) {
    // in view by where the camera looks (any corner), not by the metre of course nearest it: round the start that
    // was the return leg's, so the buildings by the start line were never drawn
    // (and along its walls: a long one beside the course, the Champions parking structure along the Gauntlet, crossed
    // the view with all its corners out of it)
    let f = 0;
    for (let i = 0; i < b.pts.length; i++) {
      const [ax, ay] = b.pts[i], [cx, cy] = b.pts[(i + 1) % b.pts.length], n = Math.ceil(Math.hypot(cx - ax, cy - ay) / 6);
      for (let k = 0; k < n; k++) f = Math.max(f, v.ahead(ax + ((cx - ax) * k) / n, ay + ((cy - ay) * k) / n, 10));
    }
    if (!f || Math.hypot(b.cx - v.cam.x, b.cy - v.cam.y) > Infinity) continue;
    const fc = v.ahead(b.cx, b.cy, 1e4) || f, s = v.sAtDepth(S, Math.max(4, fc));
    items.push({ s, d: Math.max(4, fc), land: true, k: 'scn', wx: b.cx, wy: b.cy, draw: (ctx, fog) => drawBlock(v, ctx, b, fog) });
  }
}

// Mt. SAC's buildings: cream and white stucco, tan block, a few in grey concrete; dark glass in bands
const WALLS = ['#c9b99a', '#b8ab95', '#a89478', '#bfb4a2', '#c4a882']; // stucco and block in sun: paler ones read as ghosts against the haze
/** @param {Block} b */
const wallOf = (b) => WALLS[Math.abs(Math.round(b.cx * 7.31 + b.cy * 3.17)) % WALLS.length];

/** one block: the walls that face the camera, far ones first, each with its storeys of windows, a cornice along the
 * top; then the roof if it's below the eye
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Block} b @param {Fog} fog */
function drawBlock(v, ctx, b, fog) {
  const cam = v.cam, d = Math.hypot(b.cx - cam.x, b.cy - cam.y), { pts, h, z } = b, n = pts.length;
  if (d > Infinity || inside(pts, cam.x, cam.y) || edgeDist(pts, cam.x, cam.y) < 3) return;
  const walls = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], c = pts[(i + 1) % n], nx = (c[1] - a[1]) * b.sign, ny = -(c[0] - a[0]) * b.sign;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    if (nx * (cam.x - mx) + ny * (cam.y - my) <= 0) continue;
    const L = Math.hypot(nx, ny) || 1, lit = 0.5 + 0.5 * ((nx / L) * -0.55 + (ny / L) * 0.83); // the sun high in the south
    walls.push({ a, c, far: Math.hypot(mx - cam.x, my - cam.y), lit, len: Math.hypot(c[0] - a[0], c[1] - a[1]) });
  }
  walls.sort((p, q) => q.far - p.far);
  if (b.deck) { drawDeck(v, ctx, b, walls, d, fog); return; }
  const base = wallOf(b), floors = Math.max(1, Math.round(h / 3.8)), fh = h / floors;
  for (const w of walls) {
    const col = shade(base, -0.26 + w.lit * 0.26), dx = w.c[0] - w.a[0], dy = w.c[1] - w.a[1];
    /** @param {number} u @param {number} t @returns {[number, number, number]} */
    const P = (u, t) => [w.a[0] + dx * u, w.a[1] + dy * u, z + t];
    v.poly(ctx, [P(0, 0), P(1, 0), P(1, h), P(0, h)], fog(col, d));
    if (w.len < 4) continue;
    const glass = fog(shade(GLASS, w.lit * 0.18), d), ins = Math.min(0.12, 1.2 / w.len);
    for (let f = 0; f < floors; f++) { // a band of windows a storey, broken by piers every 3.5 m up close
      const t0 = f * fh + fh * 0.32, t1 = f * fh + fh * 0.78;
      const bays = d < 260 ? Math.max(1, Math.round(w.len / 3.5)) : 1;
      for (let k = 0; k < bays; k++) {
        const u0 = ins + ((1 - 2 * ins) * k) / bays, u1 = ins + ((1 - 2 * ins) * (k + 1)) / bays, g = bays > 1 ? (u1 - u0) * 0.14 : 0;
        v.poly(ctx, [P(u0 + g, t0), P(u1 - g, t0), P(u1 - g, t1), P(u0 + g, t1)], glass);
      }
    }
    v.poly(ctx, [P(0, h - 0.45), P(1, h - 0.45), P(1, h), P(0, h)], fog(shade(base, 0.1 + w.lit * 0.1), d)); // the cornice
    v.poly(ctx, [P(0, 0), P(1, 0), P(1, 0.5), P(0, 0.5)], fog(shade(col, -0.15), d)); // the plinth
  }
  if (cam.z > z + h) v.poly(ctx, pts.map(([x, y]) => [x, y, z + h]), fog(ROOF, d));
}

const DECK = '#dedad2', DECK_IN = '#3b3d40';
/**
 * A parking structure's walls: white concrete, each level a slab edge and a low parapet over a dark open deck, the
 * columns between bays standing in the opening; the top deck open to the sky, lamp posts along it.
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Block} b
 * @param {{ a: [number, number], c: [number, number], lit: number, len: number }[]} walls @param {number} d
 * @param {Fog} fog
 */
function drawDeck(v, ctx, b, walls, d, fog) {
  const { h, z } = b, levels = Math.max(2, Math.round(h / 3)), lh = h / levels, PAR = 1.05;
  for (const w of walls) {
    const dx = w.c[0] - w.a[0], dy = w.c[1] - w.a[1];
    /** @param {number} u @param {number} t @returns {[number, number, number]} */
    const P = (u, t) => [w.a[0] + dx * u, w.a[1] + dy * u, z + t];
    const face = fog(shade(DECK, -0.2 + w.lit * 0.2), d), dark = fog(shade(DECK_IN, w.lit * 0.12), d);
    v.poly(ctx, [P(0, 0), P(1, 0), P(1, h + PAR), P(0, h + PAR)], face); // the whole face, then the openings cut dark into it
    const bays = d < 320 ? Math.max(1, Math.round(w.len / 8.5)) : 1, col = bays > 1 ? 0.55 / w.len : 0;
    for (let f = 0; f < levels; f++) {
      const t0 = f * lh + (f ? PAR : 0.2), t1 = (f + 1) * lh - 0.35; // under each slab's edge, over the parapet below
      if (t1 - t0 < 0.6) continue;
      for (let k = 0; k < bays; k++) {
        const u0 = k / bays + col, u1 = (k + 1) / bays - col;
        v.poly(ctx, [P(u0, t0), P(u1, t0), P(u1, t1), P(u0, t1)], dark);
      }
    }
    // a lamp post now and then along the top deck's edge
    if (d < 400) for (let u = 0.12; u < 1; u += Math.max(0.12, 24 / w.len)) {
      ctx.strokeStyle = fog('#8a8d90', d);
      v.line(ctx, v.proj(...P(u, h + PAR)), v.proj(...P(u, h + 6.5)), 0.12);
    }
  }
  if (v.cam.z > z + h) v.poly(ctx, b.pts.map(([x, y]) => [x, y, z + h]), fog('#9c9a94', d));
}
