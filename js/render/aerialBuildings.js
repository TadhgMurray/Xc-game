// The buildings around a venue that has a map of its ground (js/data/aerials.js): each footprint where it stands, with
// its height (structures.js makes them of it).

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {{ pts: [number, number][], h: number, z: number, p: number, cx: number, cy: number, sign: number, own: boolean }} Block own: it has a model of its own (mtsacBuildings.js) */

/**
 * The venue's buildings in the world, each with the meter of course nearest it (or none, if the
 * course never comes within 160 m).
 * @param {View} v @param {{ k: number, ox: number, oy: number }} at where map points land @param {number[][]} list
 * @param {(p: number) => number} zAt the ground's height by the course at lap meter p
 * @param {number} [own] how many, the last ones, have models of their own
 * @returns {Block[]}
 */
export function placeBlocks(v, at, list, zAt, own) {
  const g = placeBlockSteps(v, at, list, zAt, own);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** placeBlocks, a few buildings at a time (ChaseView.plantSteps) @param {View} v
 * @param {{ k: number, ox: number, oy: number }} at @param {number[][]} list @param {(p: number) => number} zAt
 * @param {number} [own] @returns {Generator<void, Block[]>} */
export function* placeBlockSteps(v, at, list, zAt, own = 0) {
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
    out.push({ pts, h, z: zAt(best), p: best, cx, cy, sign: Math.sign(area) || 1, own: n > list.length - own });
  }
  return out;
}

/** whether the course (as wide as it's drawn) reaches inside the footprint or within m meters of its edge
 * @param {View} v @param {[number, number][]} pts @param {number} m */
function nearCourse(v, pts, m) {
  const { X, Y, hwL, n } = v.over();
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
