// "Start from a random course": a course laid out at random to race or to change, and the ready-made ones to start from, which are the same from fixed numbers.

import { RNG, clamp } from '../util.js';
import { HIGH, LAND, LIMITS, cleanDoc, fromHouse, fromShore, lineOf, nearestOn, placeAt } from './ownCourse.js';
import { LOOKS, SEASONS } from './ownLooks.js';
import { madeLong, troubles } from './ownCheck.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./ownCourse.js').Line} Line */
/** shape: a loop, one that crosses itself, or from one place to another; lap: about how long one is; D: the race; wild: how hilly (0 to 3)
 * @typedef {{ shape?: 'loop' | 'eight' | 'point', lap?: number, D?: number, wild?: number, look?: string, season?: string, name?: string, ponds?: number, wood?: number }} Wish */

const FIRST = ['Fox', 'Oak', 'Mill', 'Cedar', 'Stone', 'Willow', 'Deer', 'Hawk', 'Birch', 'Quarry', 'Orchard', 'Heron', 'Clay', 'Windy', 'Long', 'Maple', 'Sheep', 'Beaver', 'Ridge', 'Creek'];
const LAST = ['Hollow', 'Hill', 'Farm', 'Meadows', 'Park', 'Fields', 'Woods', 'Ridge', 'Valley', 'Bend', 'Run', 'Commons'];

/** the start and finish where the line is straight and wide open: which point along it @param {Line} l @param {OwnDoc} doc */
function straightest(l, doc) {
  let best = -Infinity, at = 0;
  for (let i = 0; i < l.n; i += 10) {
    let bend = 0, room = 60;
    for (let k = -40; k <= 70; k += 5) { const j = ((i + k) % l.n + l.n) % l.n; bend += Math.min(1, 40 / l.r[j]); for (const w of doc.woods) room = Math.min(room, Math.hypot(w[0] - l.X[j], w[1] - l.Y[j]) - w[2]); }
    for (let j = 0; j < l.n; j += 5) if (Math.min(Math.abs(j - i), l.n - Math.abs(j - i)) > 60 && Math.hypot(l.X[j] - l.X[i], l.Y[j] - l.Y[i]) < 130) { bend += 40; break; } // (not where it comes by again)
    const v = room * 0.05 - bend - (l.terr[i] ? 6 : 0);
    if (v > best) { best = v; at = i; }
  }
  return Math.round(l.u[at] * 100) / 100;
}
/** @param {RNG} rng @param {Wish} w @returns {number[][]} the points of a line of its kind */
function shapeOf(rng, { shape = 'loop', lap = 2000 }) {
  const C = LAND / 2, /** @type {number[][]} */ out = [], put = (/** @type {number} */ x, /** @type {number} */ y) => out.push([x, y, 0, 1]);
  if (shape === 'point') {
    const legs = clamp(Math.round(lap / 1500), 1, 4), wide = Math.min(LAND - 260, (lap / legs) * 0.86), gap = 300, top = C - ((legs - 1) * gap) / 2;
    for (let k = 0; k < legs; k++) for (let i = 0; i < 5; i++) { const t = (k % 2 ? 4 - i : i) / 4; put(C - wide / 2 + t * wide + (i % 4 ? rng.range(-40, 40) : 0), top + k * gap + (i % 4 ? rng.range(-85, 85) : 0)); }
    return out;
  }
  if (shape === 'eight') {
    const r = lap / 9.9;
    for (let i = 0; i < 12; i++) { const t = ((i + 0.5) / 12) * Math.PI * 2, k = rng.range(0.86, 1.14); put(C + Math.sin(t) * r * 1.5 * k, C + Math.sin(2 * t) * r * 0.85 * k); }
    return out;
  }
  const n = lap > 3000 ? 14 : lap > 1500 ? 10 : 7, wavy = lap > 3000 ? 0.36 : 0.24, a = rng.range(0, 6.28), b = rng.range(0, 6.28), long = rng.range(1.05, 1.5), tilt = rng.range(0, 3.14), r = lap / (lap > 3000 ? 8.1 : 6.9);
  const lobes = lap > 3000 ? rng.int(3, 4) : rng.int(2, 3);
  for (let i = 0; i < n; i++) {
    const t = ((i + rng.range(-0.18, 0.18)) / n) * Math.PI * 2, q = r * (1 + wavy * Math.sin(lobes * t + a) + 0.1 * Math.sin((lobes + 2) * t + b)), x = Math.cos(t) * q * long, y = (Math.sin(t) * q) / Math.sqrt(long);
    put(C + x * Math.cos(tilt) - y * Math.sin(tilt), C + x * Math.sin(tilt) + y * Math.cos(tilt));
  }
  return out;
}
/** a course laid out, whether it can be raced or not @param {RNG} rng @param {Wish} w @returns {OwnDoc | null} */
function tryOne(rng, w) {
  const looks = Object.keys(LOOKS), wild = w.wild ?? rng.int(0, 3);
  let doc = /** @type {OwnDoc} */ (cleanDoc({ name: w.name ?? `${rng.pick(FIRST)} ${rng.pick(LAST)}`, look: w.look ?? rng.pick(looks), season: w.season ?? rng.pick(['fall', 'fall', ...Object.keys(SEASONS)]), mud: rng.pick([0, 1, 1, 1, 2]), seed: rng.int(1, 65535),
    roll: clamp(wild - rng.int(0, 1), 0, 3), loop: w.shape !== 'point', pts: shapeOf(rng, w) }));
  let l = lineOf(doc);
  if (!l) return null;
  const on = (/** @type {number} */ f) => placeAt(/** @type {Line} */ (l), f * /** @type {Line} */ (l).len);
  // hills beside the line, so that it goes up one side of each and down the other
  const hills = Array.from({ length: [1, 2, 4, 6][wild] }, () => { const [x, y] = on(rng.next()), r = rng.range(130, 300); return [x + rng.range(-70, 70), y + rng.range(-70, 70), r, r * HIGH * rng.range(0.32, wild > 2 ? 0.8 : 0.65) * (rng.chance(0.2) ? -1 : 1)]; });
  // a wood the line goes into, on dirt, and others around
  const /** @type {number[][]} */ woods = [], n = doc.pts.length, in0 = rng.int(1, n - 2), pts = doc.pts.map((p) => p.slice()), wood = w.wood ?? rng.int(1, 3);
  for (let k = 0; k < Math.min(wood, 2); k++) {
    const i = (in0 + k * Math.floor(n / 2)) % n, a = l.u.findIndex((u) => u >= i), b = l.u.findIndex((u) => u >= i + 1), A = l.d[Math.max(0, a)], B = b < 0 ? l.len : l.d[b];
    if (!doc.loop && (i < 2 || i > n - 4)) continue;
    pts[i][2] = k ? rng.pick([1, 1, 2]) : 1; pts[i][3] = rng.pick([0, 0, 1]);
    for (let d = A + 25; d < B - 25; d += 38) { const [x, y] = placeAt(l, d); for (const s of [-1, 1]) woods.push([x + s * rng.range(18, 52), y + rng.range(-46, 46), rng.range(34, 66)]); }
  }
  for (let k = 0; k < 2 + wood * 2; k++) { const x = rng.range(80, LAND - 80), y = rng.range(80, LAND - 80), r = rng.range(40, 90); if (nearestOn(l, x, y).off < r + 34) continue; for (let i = 0; i < 4; i++) woods.push([x + rng.range(-r, r), y + rng.range(-r, r) * 0.6, r * rng.range(0.5, 0.95)]); }
  if (rng.chance(0.18)) pts[(in0 + 2) % n][2] = rng.pick([3, 5]);
  doc = /** @type {OwnDoc} */ (cleanDoc({ ...doc, pts, hills, woods: woods.filter((q) => nearestOn(/** @type {Line} */ (l), q[0], q[1]).off < 900) }));
  l = /** @type {Line} */ (lineOf(doc));
  if (doc.loop) doc = { ...doc, fin: straightest(l, doc) };
  // water, a barn by the start, a fence or two and some trees by themselves, all clear of the line
  const clear = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ m) => x > 30 && y > 30 && x < LAND - 30 && y < LAND - 30 && nearestOn(/** @type {Line} */ (l), x, y).off > m;
  const /** @type {number[][]} */ ponds = [], /** @type {number[][]} */ blds = [], /** @type {number[][]} */ trees = [], /** @type {number[][]} */ fences = [], home = placeAt(l, doc.loop ? l.d[l.u.findIndex((u) => u >= doc.fin)] ?? 0 : 0);
  for (let k = 0; k < 40 && ponds.length < (w.ponds ?? 1); k++) { const r = rng.range(24, 58), [x, y] = on(rng.next()), a = rng.range(0, 6.28), d = r * 1.5 + rng.range(16, 60), p = [x + Math.cos(a) * d, y + Math.sin(a) * d, r, rng.range(1, 2), rng.range(0, 179)]; if (clear(p[0], p[1], r * 1.5 + 12) && Math.hypot(p[0] - home[0], p[1] - home[1]) > 220) ponds.push(p); }
  for (let k = 0; k < 60 && blds.length < 2; k++) { const a = rng.range(0, 6.28), d = rng.range(65, 170), x = home[0] + Math.cos(a) * d, y = home[1] + Math.sin(a) * d; if (clear(x, y, 58) && blds.every((b) => Math.hypot(b[0] - x, b[1] - y) > 40) && !ponds.some((p) => fromShore(/** @type {any} */ (p), x, y) < 25)) blds.push([x, y, blds.length ? rng.pick([1, 4]) : rng.pick([0, 0, 2, 3]), rng.range(0, 179)]); }
  for (let k = 0; k < 90 && trees.length < 34; k++) { const [x, y] = on(rng.next()), a = rng.range(0, 6.28), d = rng.range(16, 70), t = [x + Math.cos(a) * d, y + Math.sin(a) * d]; if (clear(t[0], t[1], 14) && Math.hypot(t[0] - home[0], t[1] - home[1]) > 60) trees.push(t); }
  if (blds.length) { const b = blds[0], a = (b[3] * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = (/** @type {number} */ u, /** @type {number} */ v) => [b[0] + u * c - v * s, b[1] + u * s + v * c], kind = rng.int(0, 2), q = [at(-34, 24), at(34, 24), at(34, -24), at(-34, -24)]; for (const i of [0, 1, 2]) if ([q[i], q[i + 1]].every((p) => clear(p[0], p[1], 20) && blds.every((o) => fromHouse(/** @type {any} */ (o.map(Math.round)), p[0], p[1]) > 3))) fences.push([...q[i], ...q[i + 1], kind]); }
  return cleanDoc({ ...doc, ponds, blds, trees, fences });
}
/** A course at random that can be raced. @param {number} seed @param {Wish} [wish] @returns {OwnDoc} */
export function makeOne(seed, wish) {
  const rng = new RNG(seed);
  for (let i = 0; i < 60; i++) {
    const w = wish ?? rng.pick(/** @type {Wish[]} */ ([{ lap: 1700, D: 5000 }, { lap: 2500, D: 5000 }, { lap: 2000, D: 6000 }, { lap: 2700, D: 8000 }, { lap: 5000, D: 5000 }, { lap: 1500, D: 3000 }, { shape: 'eight', lap: 2500, D: 5000 }, { shape: 'eight', lap: 1650, D: 5000 }, { shape: 'point', lap: 5000, D: 5000 }]));
    const doc = tryOne(rng, w), long = doc && madeLong(doc, w.D ?? 5000), d = long && cleanDoc(long);
    if (d && d.pts.length <= LIMITS.pts && !troubles(d).length) return d;
  }
  return /** @type {OwnDoc} */ (cleanDoc(FIRST_ONE));
}
/** the ready-made ones: what each is, and the numbers it is made from @type {{ k: string, t: string, seed: number, wish: Wish }[]} */
export const READY = [
  { k: 'park', t: 'Two laps of a park, with a pond and a wood', seed: 11, wish: { name: 'Heron Park', lap: 2500, D: 5000, wild: 1, look: 'newengland', season: 'fall', ponds: 1, wood: 2 } },
  { k: 'hills', t: 'One big loop over the hills', seed: 5, wish: { name: 'Windy Ridge', lap: 5000, D: 5000, wild: 3, look: 'rockies', season: 'fall', ponds: 0, wood: 3 } },
  { k: 'eight', t: 'A figure eight, three times', seed: 3, wish: { name: 'Quarry Fields', shape: 'eight', lap: 2650, D: 8000, wild: 2, look: 'midwest', season: 'summer', ponds: 1, wood: 1 } },
  { k: 'point', t: 'From one end of the land to the other', seed: 8, wish: { name: 'Long Valley', shape: 'point', lap: 5000, D: 5000, wild: 2, look: 'northwest', season: 'spring', ponds: 1, wood: 2 } },
];
/** (never needed so far: should nothing at random come out right) */
const FIRST_ONE = { name: 'Oak Fields', roll: 1, seed: 3, look: 'midwest', season: 'fall', loop: true, laps: 2, dist: 5000, fin: 0.5, hills: [[1000, 700, 220, 18]], woods: [[520, 1000, 60], [580, 1040, 60]],
  pts: [[560, 480, 0, 2], [1000, 460, 0, 1], [1180, 700, 0, 1], [1040, 1000, 0, 1], [760, 1060, 1, 0], [480, 1000, 0, 1], [420, 700, 0, 1]] };
