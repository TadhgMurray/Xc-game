// The buildings round a venue that has a map of its ground (js/data/aerials.js): each footprint
// raised to its height as a plain block, its walls lit by which way they face, a band of windows on
// the taller ones, sorted in with the trees and runners by the metre of course nearest it.

import { shade } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {{ pts: [number, number][], h: number, z: number, p: number, cx: number, cy: number, sign: number }} Block */

const WALL = '#d9d3c4', ROOF = '#a9a59b', GLASS = '#4a5561';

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
    if (best < 0 || nearCourse(v, pts, 9)) continue; // a footprint the course runs through (stands, a shade roof) stays flat
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    out.push({ pts, h, z: zAt(best), p: best, cx, cy, sign: Math.sign(area) || 1 });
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
  const pc = v.lapPos(cs);
  for (const b of blocks) {
    const ds = b.p - pc, s = cs + (ds < -v.lap / 2 ? ds + v.lap : ds);
    if (s < cs - 40 || s > sMax) continue;
    items.push({ s: Math.max(s, cs + 1), k: 'scn', wx: b.cx, wy: b.cy, draw: (ctx, fog) => drawBlock(v, ctx, b, fog) });
  }
}

/** one block: the walls that face the camera, far ones first, then the roof if it's below the eye
 * @param {View} v @param {CanvasRenderingContext2D} ctx @param {Block} b @param {Fog} fog */
function drawBlock(v, ctx, b, fog) {
  const cam = v.cam, d = Math.hypot(b.cx - cam.x, b.cy - cam.y), { pts, h, z } = b, n = pts.length;
  if (d > 650 || inside(pts, cam.x, cam.y) || edgeDist(pts, cam.x, cam.y) < 3) return;
  const walls = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], c = pts[(i + 1) % n], nx = (c[1] - a[1]) * b.sign, ny = -(c[0] - a[0]) * b.sign;
    const mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    if (nx * (cam.x - mx) + ny * (cam.y - my) <= 0) continue;
    const L = Math.hypot(nx, ny) || 1, lit = 0.5 + 0.5 * ((nx / L) * -0.55 + (ny / L) * 0.83); // the sun high in the south
    walls.push({ a, c, far: Math.hypot(mx - cam.x, my - cam.y), lit });
  }
  walls.sort((p, q) => q.far - p.far);
  for (const w of walls) {
    const col = shade(WALL, -0.22 + w.lit * 0.22);
    v.poly(ctx, [[w.a[0], w.a[1], z], [w.c[0], w.c[1], z], [w.c[0], w.c[1], z + h], [w.a[0], w.a[1], z + h]], fog(col, d));
    if (h >= 6) for (const [f0, f1] of [[0.28, 0.42], [0.62, 0.76]]) {
      const t0 = z + h * f0, t1 = z + h * f1, ins = 0.06, ax = w.a[0] + (w.c[0] - w.a[0]) * ins, ay = w.a[1] + (w.c[1] - w.a[1]) * ins;
      const cx = w.c[0] - (w.c[0] - w.a[0]) * ins, cy = w.c[1] - (w.c[1] - w.a[1]) * ins;
      v.poly(ctx, [[ax, ay, t0], [cx, cy, t0], [cx, cy, t1], [ax, ay, t1]], fog(shade(GLASS, w.lit * 0.15), d));
    }
  }
  if (cam.z > z + h) v.poly(ctx, pts.map(([x, y]) => [x, y, z + h]), fog(ROOF, d));
}
