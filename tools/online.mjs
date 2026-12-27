// What a cross country race's line runs through: buildings and water, as the maps in js/data have them, and tree trunks, for every
// course at every distance it is raced over. (The behind view leaves out a building or a tree that stands on the course, so none is
// ever a wall across it; but then what is really beside the way is missing, or what the photo doesn't have hides the fault.)
// tests/online.test.js holds every course to it.
//   node tools/online.mjs [course ...] [--all] [--json FILE]   (--all: the known ones too)
// Leaves 1 when any line runs through something that isn't known. Mend the thing first (its outline, from the photo), and move the
// line only where the race really goes round it. One the race really goes through or over is in KNOWN, with why.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COURSES, DIVISIONS, raceDistance } from '../js/data/courses.js';
import { ROUTES } from '../js/data/routes.js';
import { START_WATER } from '../js/data/startWater.js';
import { routed } from '../js/sim/route.js';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { inWater } from '../js/render/chaseRoads.js';
import { hasLidar, lidarOf, lidarPending, loadLidar } from '../js/render/lidar.js';
import { viewOf } from './structures.mjs';

/** how near the line, the middle of the way, a wall or a shore may come (m): less, and the runners on it are in the thing */
export const ROOM = 0.5;
/** half a trunk and half a runner (m) */
const TRUNK = 0.5;

/** @typedef {{ what: 'building' | 'water' | 'trunk', i: number, from: number, to: number, x: number, y: number, meters: number[] }} OnLine
 *   i: its number in the map; from, to: the first and last meter of the race in it; x, y: the middle of that; meters: the races that do it */

/** What the race really goes through or over: near x, y, and why. (Three courses more do, and need no line here: Moesgaard's race runs over
 * the museum's roof, Cinque Mulini's through the mills' yards and Hopkinton's through the barn, and those aren't in the maps as
 * houses, but built as what they are.) @type {Record<string, [number, number, string][]>} */
export const KNOWN = {
  mandria: [[491, -73, "the castle's front wing: in at its south door, along the carriage hall and out at the main door (js/render/castle.js)"]],
};

/** the distances a course is raced over: each division's, and each it has a real route for @param {any} c @returns {number[]} */
export const distances = (c) => [...new Set([...Object.keys(DIVISIONS).map((d) => raceDistance(c, /** @type {any} */ (d))), ...Object.keys(ROUTES[c.id]?.races ?? {}).map(Number)])].filter((m) => m > 0).sort((a, b) => a - b);

/** whether (x, y) is in a building or within m of its wall @param {number[]} b height, x, y, x, y ... */
function inHouse(b, x, y, m) {
  let on = false;
  const n = (b.length - 1) >> 1;
  for (let k = 0, j = n - 1; k < n; j = k++) {
    const ax = b[1 + 2 * j], ay = b[2 + 2 * j], dx = b[1 + 2 * k] - ax, dy = b[2 + 2 * k] - ay;
    if ((ay > y) !== (ay + dy > y) && x < (dx * (y - ay)) / dy + ax) on = !on;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 < m * m) return true;
  }
  return on;
}

/** all a course's lines run through @param {any} c @returns {Promise<OnLine[]>} */
export async function onLine(c) {
  if (!hasLidar(c.id)) return [];
  const warn = console.warn;
  console.warn = () => { /* the aerial photo, which there is no page for */ };
  loadLidar(c.id);
  for (let i = 0; i < 6000 && lidarPending(c.id); i++) await new Promise((r) => setTimeout(r, 5));
  console.warn = warn;
  const L = /** @type {any} */ (lidarOf(c.id)), osm = L?.osm;
  /** @type {Map<string, OnLine>} */ const out = new Map(), /** @type {Map<number, number[][]>} */ planks = new Map();
  for (const D of distances(c)) {
    const r = routed(c, D), track = new Track(r, D), p = buildPlan(r, track), n = p.X.length, water = START_WATER[c.id]?.[D] ?? osm?.water ?? [];
    // (the race is the last D meters of the plan's line)
    const from = Math.max(0, Math.round((track.lap ?? n) - D));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let s = from; s < n; s++) { x0 = Math.min(x0, p.X[s]); x1 = Math.max(x1, p.X[s]); y0 = Math.min(y0, p.Y[s]); y1 = Math.max(y1, p.Y[s]); }
    /** @param {'building' | 'water' | 'trunk'} what @param {number} i @param {number[]} q x, y, x, y ... @param {(x: number, y: number) => boolean} hit */
    const look = (what, i, q, hit) => {
      let a = Infinity, b = -Infinity, e = Infinity, f = -Infinity;
      for (let k = 0; k + 1 < q.length; k += 2) { a = Math.min(a, q[k]); b = Math.max(b, q[k]); e = Math.min(e, q[k + 1]); f = Math.max(f, q[k + 1]); }
      if (b < x0 - 2 || a > x1 + 2 || f < y0 - 2 || e > y1 + 2) return;
      for (let s = from; s < n; s++) {
        const x = p.X[s], y = p.Y[s];
        if (x < a - 2 || x > b + 2 || y < e - 2 || y > f + 2 || !hit(x, y)) continue;
        let t = s;
        while (t + 1 < n && hit(p.X[t + 1], p.Y[t + 1])) t++;
        const m = (s + t) >> 1, mx = p.X[m], my = p.Y[m];
        const key = [...out.keys()].find((k) => { const o = /** @type {OnLine} */ (out.get(k)); return o.what === what && o.i === i && Math.hypot(o.x - mx, o.y - my) < 12; }) ?? `${what} ${i} ${out.size}`;
        const had = out.get(key);
        if (!had) out.set(key, { what, i, from: s - from, to: t - from, x: +mx.toFixed(1), y: +my.toFixed(1), meters: [D] });
        else if (!had.meters.includes(D)) had.meters.push(D);
        s = t;
      }
    };
    (osm?.blds ?? []).forEach((/** @type {number[]} */ b, /** @type {number} */ i) => look('building', i, b.slice(1, 1 + 2 * ((b.length - 1) >> 1)), (x, y) => inHouse(b, x, y, ROOM)));
    water.forEach((/** @type {number[]} */ w, /** @type {number} */ i) => look('water', i, w.slice(2, 2 + 2 * w[1]), (x, y) => inWater([w], x, y, ROOM)));
    // (the trees as the game stands them, which has taken those on the course away)
    const v = await viewOf(c, { meters: D, teams: 8 }), trees = /** @type {{ x: number, y: number }[]} */ ([...v.aTrees.values()].flat());
    planks.set(D, v.planks());
    trees.forEach((t, i) => look('trunk', i, [t.x, t.y], (x, y) => (x - t.x) ** 2 + (y - t.y) ** 2 < TRUNK * TRUNK));
  }
  // (water under a footbridge the game has there is as it should be)
  for (const [k, o] of out) if (o.what === 'water') {
    for (const D of [...o.meters]) {
      if (/** @type {number[][]} */ (planks.get(D)).some((q) => inHouse([0, ...q], o.x, o.y, 1))) o.meters.splice(o.meters.indexOf(D), 1);
    }
    if (!o.meters.length) out.delete(k);
  }
  return [...out.values()];
}

/** why one is as it should be, if it is @param {string} id @param {OnLine} o */
export const known = (id, o) => KNOWN[id]?.find(([x, y]) => Math.hypot(o.x - x, o.y - y) < 12)?.[2];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), all = A.includes('--all'), jf = A.includes('--json') ? A[A.indexOf('--json') + 1] : null;
  const ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--json'), list = COURSES.filter((c) => !c.track && !c.indoor && (!ids.length || ids.includes(c.id)));
  /** @type {Record<string, OnLine[]>} */ const out = {};
  let bad = 0;
  for (const c of list) {
    out[c.id] = await onLine(c);
    for (const o of out[c.id]) {
      const why = known(c.id, o);
      if (!why) bad++;
      if (!why || all) console.log(`${c.id}: ${o.what} ${o.i} at ${o.x}, ${o.y}, ${o.from} to ${o.to} m of ${o.meters.join(', ')}${why ? `: ${why}` : ''}`);
    }
  }
  console.log(`${list.length} courses, ${bad} things on their lines`);
  if (jf) writeFileSync(jf, JSON.stringify(out));
  process.exitCode = bad ? 1 : 0;
}
