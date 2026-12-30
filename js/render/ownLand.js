// The land, trees, water, buildings and fences of a player's own course (js/game/ownCourse.js), made from its doc in the very form a real
// course's measured ones come in (lidar.js): from there on nothing knows the difference. Past the land drawn on, the country goes on:
// the same hills, with woods here and there.

import { clamp, RNG } from '../util.js';
import { AREAS, BUILDINGS, FENCES, PROPS, LAND, cornersOf, fromHouse, fromShore, heightOf, inWoods, lineOf, shoreOf } from '../game/ownCourse.js';
import { LOOKS } from '../game/ownLooks.js';
import { buildPlan } from '../sim/plan.js';
import { Track } from '../sim/track.js';

/** @typedef {import('../sim/types.js').Course} Course */
/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** how far past the course its land goes (m) */ const PAST = 620;
/** a square of the land's heights (m) */ const CELL = 4;
/** the most trees there are: about as many as a wooded real course has */ const MOST = 15000;
/** how far apart they stand in a wood (m) */ const APART = 7;

/** @param {Course} course @returns {{ L: any, D: Uint16Array, T: Int16Array, O: import('./lidar.js').OsmFeat, B: null }} */
export function landOf(course) {
  const doc = /** @type {OwnDoc} */ (course.own), look = LOOKS[doc.look], high = heightOf(doc);
  // where the course's own plan puts a place of the doc's: x = X k + ox, y = oy - Y k
  const { placed, X, Y } = buildPlan(course, new Track(course, Math.floor(course.lap), { startWidth: 50 })), P = placed ?? { k: 1, ox: 0, oy: 0 }, k = (P.k * 100) / LAND;
  const wx = (/** @type {number} */ x) => x * k + P.ox, wy = (/** @type {number} */ y) => P.oy - y * k, dx = (/** @type {number} */ x) => (x - P.ox) / k, dy = (/** @type {number} */ y) => (P.oy - y) / k;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < X.length; i += 4) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); y0 = Math.min(y0, Y[i]); y1 = Math.max(y1, Y[i]); }
  x0 = Math.floor(x0 - PAST); y0 = Math.floor(y0 - PAST);
  const nx = Math.ceil((x1 + PAST - x0) / CELL), ny = Math.ceil((y1 + PAST - y0) / CELL), H = new Float32Array(nx * ny);
  let low = Infinity;
  for (let j = 0, q = 0; j < ny; j++) { const Yd = dy(y0 + (j + 0.5) * CELL); for (let i = 0; i < nx; i++, q++) { const h = (H[q] = high(dx(x0 + (i + 0.5) * CELL), Yd)); if (h < low) low = h; } }
  const z0 = Math.floor(low) - 1, D = new Uint16Array(H.length);
  for (let q = 0; q < H.length; q++) D[q] = clamp(Math.round((H[q] - z0) * 20), 0, 65535);
  const T = treesOf(doc, look, { x0: dx(x0), x1: dx(x0 + nx * CELL), y0: dy(y0 + ny * CELL), y1: dy(y0) }, wx, wy);
  const flat = (/** @type {[number, number][]} */ p) => p.flatMap(([x, y]) => [Math.round(wx(x) * 10) / 10, Math.round(wy(y) * 10) / 10]);
  /** @type {import('./lidar.js').OsmFeat} */
  const O = {
    roads: [], blds: doc.blds.map((b) => { const B = BUILDINGS[b[2]]; return [B.h, ...flat(cornersOf(b)), B.look]; }),
    water: doc.ponds.map((p) => { const s = flat(shoreOf(p)); return [1, s.length / 2, ...s]; }),
    fences: [...doc.fences.map((f) => { const F = FENCES[f[4]]; return [F.k, F.h, ...flat([[f[0], f[1]], [f[2], f[3]]])]; }),
      // (its degrees go around as the doc's do, y down: the world's y is up. A lone letter's third number is how tall it is, the others' how much room it needs)
      ...doc.props.filter((p) => PROPS[p[2]].k !== 'fans').map((p) => { const { k: kind, r } = PROPS[p[2]]; return [kind, (360 - p[3]) % 360, ...flat([[p[0], p[1]]]), ...(kind.length > 1 ? [r * 0.7] : [])]; })],
    ...(doc.areas.length ? { mapped: { WAYS: [], LINES: [], THINGS: [], AREAS: doc.areas.flatMap((a) => { const A = AREAS[a[3]]; return [[A.lay, A.col, 0, ...flat(shoreOf([a[0], a[1], a[2], 1, 0], 1, 28))], ...(A.label === 'Flowers' ? bedsOf(a).map((b) => [A.lay, b.col, 0, ...flat(b.p)]) : [])]; }) } } : null),
  };
  return { L: { x0, y0, z0: look.alt + z0, step: CELL, nx, ny, nt: T.length / 9, box: [x0, y0, x0 + nx * CELL, y0 + ny * CELL] }, D, T, O, B: null };
}

/** flowers, in little beds of a color each @param {number[]} a @returns {{ col: string, p: [number, number][] }[]} */
function bedsOf([x, y, r]) {
  const g = new RNG(x * 131 + y), n = Math.round(clamp(r * r * 0.12, 14, 120));
  return Array.from({ length: n }, () => {
    const t = g.range(0, 6.283), q = r * 0.86 * Math.sqrt(g.next()), s = g.range(0.3, 0.9), cx = x + Math.cos(t) * q, cy = y + Math.sin(t) * q;
    return { col: g.pick(['#d4567f', '#e3b93a', '#8d62b5', '#e8e2d0', '#cf4a3a']), p: Array.from({ length: 7 }, (_, i) => /** @type {[number, number]} */ ([cx + Math.cos((i / 7) * 6.283) * s * g.range(0.7, 1.3), cy + Math.sin((i / 7) * 6.283) * s * g.range(0.7, 1.3)])) };
  });
}
/** The trees: the woods' own, those set down alone, and the country's past the land drawn on. @param {OwnDoc} doc @param {import('../game/ownLooks.js').Look} look
 * @param {{ x0: number, x1: number, y0: number, y1: number }} box in the doc's meters @param {(x: number) => number} wx @param {(y: number) => number} wy @returns {Int16Array} */
function treesOf(doc, look, box, wx, wy) {
  const rng = new RNG(doc.seed * 7919 + 11), line = lineOf(doc), pine = look.theme.trees === 'conifer', wide = look.theme.trees === 'eucalyptus' || look.theme.trees === 'oak';
  /** @type {number[][]} */ const out = [];
  const free = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ m) => !doc.ponds.some((p) => fromShore(p, x, y) < m) && !doc.blds.some((b) => fromHouse(b, x, y) < m + 2);
  /** a tree: how high, where its crown starts and how wide it is at four heights, as trees there are @param {number} x @param {number} y @param {number} h @param {boolean} [open] one that stands alone is fuller */
  const tree = (x, y, h, open = false) => {
    const r = h * (pine ? 0.2 : wide ? 0.34 : 0.25) * rng.range(0.85, 1.25) * (open ? 1.3 : 1), b = h * (open ? 0.12 : rng.range(0.12, 0.3)), R = pine ? [1, 0.85, 0.66, 0.4] : [0.98, 1, 0.94, 0.74];
    out.push([x, y, h, b, ...R.map((q) => q * r)]);
  };
  const bush = (/** @type {number} */ x, /** @type {number} */ y) => { const h = rng.range(0.9, 2.4), r = h * rng.range(0.5, 0.9); out.push([x, y, h, 0, r, r, r * 0.8, r * 0.5]); };
  const tall = pine ? 23 : wide ? 12 : 19;
  // the woods, a tree in each square of a grid, off its middle; near the line first where there are more than can stand
  /** @type {{ x: number, y: number, off: number }[]} */ const spots = [];
  /** @type {Set<number>} */ const seen = new Set();
  for (const w of doc.woods) for (let i = Math.floor((w[0] - w[2]) / APART); i <= (w[0] + w[2]) / APART; i++) for (let j = Math.floor((w[1] - w[2]) / APART); j <= (w[1] + w[2]) / APART; j++) {
    const at = (i + 4096) * 8192 + j + 4096;
    if (seen.has(at)) continue;
    seen.add(at);
    const h = new RNG((at ^ (doc.seed * 65537)) >>> 0), x = (i + h.range(0.12, 0.88)) * APART, y = (j + h.range(0.12, 0.88)) * APART;
    if (inWoods(doc, x, y)) spots.push({ x, y, off: 0 });
  }
  if (line) {
    /** @type {number[]} the line every 24 m */ const L = []; for (let i = 0; i < line.n; i += 12) L.push(line.X[i], line.Y[i]);
    for (const s of spots) { let d = Infinity; for (let i = 0; i < L.length; i += 2) d = Math.min(d, (L[i] - s.x) ** 2 + (L[i + 1] - s.y) ** 2); s.off = Math.sqrt(d); }
  }
  spots.sort((a, b) => a.off - b.off);
  const all = doc.trees.length + 1500, keep = spots.length > MOST - all ? spots.filter((_, i) => i < MOST * 0.6 || rng.next() < (MOST * 0.4 - all) / (spots.length - MOST * 0.6)) : spots;
  for (const s of keep) {
    if (!free(s.x, s.y, 2)) continue;
    const edge = !inWoods(doc, s.x + 12, s.y) || !inWoods(doc, s.x - 12, s.y) || !inWoods(doc, s.x, s.y + 12) || !inWoods(doc, s.x, s.y - 12);
    const young = rng.next() < (edge ? 0.3 : 0.14);
    tree(s.x, s.y, young ? rng.range(4, 9) : tall * rng.range(0.72, 1.22), edge);
    if (rng.next() < (edge ? 0.55 : 0.18)) bush(s.x + rng.range(-4, 4), s.y + rng.range(-4, 4));
  }
  for (const [x, y] of doc.trees) if (free(x, y, 1)) tree(x, y, tall * rng.range(0.6, 0.95), true);
  // past the land drawn on
  const clumps = Math.round(((box.x1 - box.x0) * (box.y1 - box.y0)) / 9e4);
  let more = Math.min(4200, MOST + 1500 - out.length);
  for (let c = 0; c < clumps && more > 0; c++) {
    const x = rng.range(box.x0, box.x1), y = rng.range(box.y0, box.y1), r = rng.range(25, 95), n = Math.min(more, Math.round((r * r * 3.1) / 75));
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.2832), q = r * Math.sqrt(rng.next()), tx = x + Math.cos(a) * q, ty = y + Math.sin(a) * q * 0.7;
      if ((tx > -20 && tx < LAND + 20 && ty > -20 && ty < LAND + 20) || !free(tx, ty, 2)) continue;
      tree(tx, ty, tall * rng.range(0.6, 1.15), q > r * 0.75); more--;
    }
  }
  const T = new Int16Array(out.length * 9);
  out.forEach((t, i) => { const v = [wx(t[0]), wy(t[1]), 0, t[2], t[3], t[4], t[5], t[6], t[7]]; for (let q = 0; q < 9; q++) T[i * 9 + q] = clamp(Math.round(v[q] * 10), -32768, 32767); });
  return T;
}
