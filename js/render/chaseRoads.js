// The roads and buildings around a course (OpenStreetMap, js/data/osm via lidar.js) for the 3D behind view: asphalt
// strips on the land as drawn with their lane lines, houses as walls and a hipped roof, and traffic on the highways.
// Each is vertices of the ground's mesh format (chaseGL.js): position, color, texture weights (none: plain color),
// normal, 13 floats.

import { clamp } from '../util.js';
import { Corners } from './corners.js';
import { rnd as H1 } from './pixelGround.js';
import { Solids, meshOf } from './solids.js';
import { onAsphalt, onLaid } from './xcTracks.js';

const S = 13;
const ASPHALT = { m: '#55585b', l: '#5c5f62', p: '#5f6164', s: '#696a6b' };
/** a horse racing track's dirt (kind d) */
const DIRT = '#b59c7a';
/** what a path to a footbridge is of (kind t) */
const TRAIL = { dirt: '#a08a68', paved: '#8d8c87', bed: '#7d6d54' };
/** a street's asphalt and its shoulders, for the roads of paved.js */
export const ROAD = { asphalt: ASPHALT.s, shoulder: '#7a7a76' };
const WALLS = ['#cbbd9f', '#b59c7a', '#d9cdb5', '#a7967c', '#c4ab84', '#9a958a', '#bfae94', '#c9c2b2', '#8f9a92'];
const DOORS = ['#6b2f2a', '#2f3b4c', '#e4ddcc', '#4a3527', '#3b4a3c'];
const ROOFS = ['#6f5446', '#5b5c60', '#7d6352', '#4b4e54', '#8a6b55', '#67625c'];
/** what roofs are really colored, by the aerial photos (tools/lidar/looks.py, which reads this list), and walls by their kind in OpenStreetMap:
 * brick, white, gray, stone, wood, red, metal */
const REAL = ['#33373e', '#4b4e51', '#5a5d60', '#6d6660', '#686c71', '#7a736d', '#787b7d', '#878079', '#898886', '#96918c', '#a09c99', '#a9a7a7', '#b4b3b3', '#bfbebf', '#cbcacc', '#d8d7d9',
  '#e5e4e6', '#344556', '#4e6475', '#70664c', '#876d5c', '#927b67', '#6a8996', '#ae7666', '#9c8572', '#a68e7c', '#bf8e7b', '#b09989', '#c1aa9a', '#d9aa91', '#dac4b3'];
const MADE = ['#9a5f4e', '#e2dfd6', '#a9a8a2', '#b8aa8f', '#80634c', '#8a3f35', '#a3b1b8'];
/** what a building is, where OpenStreetMap says (tools/lidar/looks.py); 0: not known, drawn as a house or a block by its size */
const BARN = 1, FLATS = 2, SCHOOL = 3, CHURCH = 4, SHOP = 5, OFFICE = 6, WORKS = 7, OPEN = 8, GLASSHOUSE = 9, RESTROOM = 10;
/** what is known of how a building looks, the last of a row that has it: its roof's color and its walls' (0: not known), what it is, how many stories,
 * and its roof's shape (1 flat, 2 gabled, 3 hipped)
 * @param {{ length: number, [k: number]: number }} b */
const lookOf = (b) => { const v = b.length % 2 ? 0 : b[b.length - 1]; return { roof: v % 32, wall: (v >> 5) % 8, use: (v >> 8) % 16, levels: (v >> 12) % 32, shape: (v >> 17) % 4 }; };
const CARS = ['#e9e9e6', '#1d1f22', '#8e9296', '#b8bcbf', '#7d1d1d', '#24365a', '#e3e0d6', '#3b3f44', '#5d6f7d', '#a33a2a'];

/** @param {string} hex @returns {[number, number, number]} */
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * A road's line, every 2 m, each point with its height (on the land, or a bridge's straight span between its ends)
 * and the unit normal to its left. @param {number[]} xy @param {boolean} bridge @param {(x: number, y: number) => number} hz
 * @param {Ends | null} [ends] a bridge's height at each end, where it isn't the land's (it goes on as another)
 * @param {number} [half] half a bridge's width
 * @returns {{ x: number[], y: number[], z: number[], nx: number[], ny: number[], L: number[] }}
 */
function sample(xy, bridge, hz, ends = null, half = 0) {
  const x = /** @type {number[]} */ ([]), y = /** @type {number[]} */ ([]);
  for (let k = 0; k + 3 < xy.length; k += 2) {
    const x0 = xy[k], y0 = xy[k + 1], x1 = xy[k + 2], y1 = xy[k + 3], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let t = 0; t < n; t++) { x.push(x0 + ((x1 - x0) * t) / n); y.push(y0 + ((y1 - y0) * t) / n); }
  }
  x.push(xy[xy.length - 2]); y.push(xy[xy.length - 1]);
  const m = x.length, L = [0], z = [], nx = /** @type {number[]} */ ([]), ny = /** @type {number[]} */ ([]);
  for (let k = 1; k < m; k++) L.push(L[k - 1] + Math.hypot(x[k] - x[k - 1], y[k] - y[k - 1]));
  for (let k = 0; k < m; k++) {
    const a = Math.max(0, k - 2), b = Math.min(m - 1, k + 2), dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1;
    nx.push(-dy / d); ny.push(dx / d);
  }
  if (bridge) {
    const [z0, z1] = ends?.z ?? [hz(x[0], y[0]), hz(x[m - 1], y[m - 1])], [l0, l1] = ends?.land ?? [true, true], T = L[m - 1] || 1;
    // (never under the land: where the ground between its ends rises over the line from end to end, over that)
    // (all across it, but for its last few meters each end, where it comes down into the bank)
    for (let k = 0; k < m; k++) {
      const line = z0 + ((z1 - z0) * L[k]) / T + (4 * (ends?.rise ?? 0) * L[k] * (T - L[k])) / T ** 2, mid = hz(x[k], y[k]) + 0.02, in8 = clamp(Math.min(l0 ? L[k] : 8, l1 ? T - L[k] : 8) / 8, 0, 1);
      const side = half ? Math.max(...[-half, -half / 2, half / 2, half].map((o) => hz(x[k] + nx[k] * o, y[k] + ny[k] * o))) + 0.55 : mid, top = Math.max(line, mid);
      z.push(top + Math.max(0, side - top) * in8);
    }
  } else {
    // (its middle: across its width it lies on the land, strip())
    for (let k = 0; k < m; k++) z.push(hz(x[k], y[k]));
  }
  return { x, y, z, nx, ny, L };
}

/**
 * The sampled line with only the points it needs: where it is straight and even, a point every 2 m drew the same strip
 * as one every 40 (a long way of road was most of the 3D picture's triangles). A point is kept where the line through
 * it bends, or (high: what isn't laid on the land after, drape.js) its height does, by more than a few centimeters.
 * @param {ReturnType<typeof sample>} q @param {boolean} high @param {(l: number) => number} [wider] how much wider it is at a place along it
 * @returns {ReturnType<typeof sample>}
 */
function thin(q, high, wider = undefined) {
  const m = q.x.length, keep = [0];
  let i = 0;
  while (i < m - 1) {
    let j = i + 1;
    for (let t = i + 2; t < m && q.L[t] - q.L[i] <= 40; t++) {
      const dx = q.x[t] - q.x[i], dy = q.y[t] - q.y[i], d = Math.hypot(dx, dy) || 1, dz = q.z[t] - q.z[i];
      let ok = true;
      for (let k = i + 1; k < t && ok; k++) {
        const f = (q.L[k] - q.L[i]) / ((q.L[t] - q.L[i]) || 1);
        if (Math.abs(((q.x[k] - q.x[i]) * dy - (q.y[k] - q.y[i]) * dx) / d) > 0.08 || high && Math.abs(q.z[k] - (q.z[i] + dz * f)) > 0.06 || wider && Math.abs(wider(q.L[k]) - (wider(q.L[i]) + (wider(q.L[t]) - wider(q.L[i])) * f)) > 0.05) ok = false;
      }
      if (!ok) break;
      j = t;
    }
    keep.push(j); i = j;
  }
  const pick = (/** @type {number[]} */ a) => keep.map((k) => a[k]);
  return { x: pick(q.x), y: pick(q.y), z: pick(q.z), nx: pick(q.nx), ny: pick(q.ny), L: pick(q.L) };
}

/** the least two ways' widths differ by for the step between them to be drawn out (m), how far along for each meter of it, and at least and most */
const STEP = 0.6, DRAWN = 12, LEAST = 12, MOST = 45;
/**
 * Where a road goes on as another way of another width, the narrower opens out to it over some way, as a lane begins: a road stepped out or
 * in square there. By which road: half of what it is wider by at its start, over how many meters, and at its end.
 * @param {any[][]} roads @returns {Map<number, [number, number, number, number]>} */
export function tapers(roads) {
  /** @type {Map<string, [number, number][]>} the ends at each place: which road, and 0 its start or 1 its end */ const at = new Map();
  roads.forEach((r, i) => {
    if (!'mlps'.includes(r[0])) return;
    for (const e of [0, 1]) { const n = r.length, k = e ? `${Math.round(r[n - 2])}|${Math.round(r[n - 1])}` : `${Math.round(r[3])}|${Math.round(r[4])}`; const L = at.get(k); if (L) L.push([i, e]); else at.set(k, [[i, e]]); }
  });
  /** @type {Map<number, [number, number, number, number]>} */ const out = new Map();
  for (const L of at.values()) {
    if (L.length !== 2 || L[0][0] === L[1][0]) continue; // (a junction)
    const [a, b] = roads[L[0][0]][1] < roads[L[1][0]][1] ? L : [L[1], L[0]], r = roads[a[0]], d = roads[b[0]][1] - r[1];
    if (d < STEP || r[2] & 2) continue; // (a bridge's walls stand where they are)
    let len = 0; for (let k = 3; k + 3 < r.length; k += 2) len += Math.hypot(r[k + 2] - r[k], r[k + 3] - r[k + 1]);
    const t = out.get(a[0]) ?? [0, 1, 0, 1]; t[a[1] * 2] = d / 2; t[a[1] * 2 + 1] = Math.max(1, Math.min(len, MOST, Math.max(LEAST, d * DRAWN))); out.set(a[0], t);
  }
  return out;
}

/**
 * The roads' asphalt and their paint, and the railroads. @param {{ roads: any[][], rails?: number[][], water?: number[][], laid?: Float64Array, scraps?: number[][] }} osm laid: laidAsphalt, scraps: roadScraps.js, @param {(x: number, y: number) => number} hz
 * @returns {{ road: { V: Float32Array, I: Uint32Array, on: Float32Array }, paint: { V: Float32Array, I: Uint32Array, on: Float32Array }, lanes: Lane[], bridges: import('./solids.js').Structure[] }}
 *   bridges: what holds up those on one, and their walls; on: per corner of road and paint, how far over the land it is,
 *   NaN on a bridge (drape.js, which lays the rest on the land all over: here only the corners are)
 */
export function roadGeom(osm, hz) {
  const V = new Corners();
  /** @type {number[]} */ const I = [];
  const PV = new Corners();
  /** @type {number[]} */ const PI = [];
  /** @type {number[]} */ const on = [], /** @type {number[]} */ pon = [];
  /** @type {Lane[]} */ const lanes = [];
  /** a strip along a sampled line between two offsets from its middle, onto (V, I) @param {ReturnType<typeof sample>} q
   * @param {number} o0 @param {number} o1 @param {[number, number, number]} c @param {number} lift @param {Corners} VV
   * @param {number[]} II @param {number[] | null} dash [on, period] meters */
  const strip = (q, o0, o1, c, lift, VV, II, dash = null, worn = 0) => { // (worn: -1 or 1, which side of it is a worn edge: chaseGL.js uWorn)
    const O = VV === V ? on : pon, wears = worn !== 0 && !up;
    const side = worn < 0 ? o0 : o1, inner = wears ? o1 - o0 : 99; // (its worn side, and how far in from it the other is)
    let prev = -1;
    for (let k = 0; k < q.x.length; k++) {
      if (dash && (q.L[k] % dash[1]) > dash[0] && k) { prev = -1; continue; }
      const b = VV.length / S;
      for (const i of [o0, o1]) {
        const d = wears && i === side ? 0 : inner, o = wide && Math.abs(i) >= wide.hw - 1.9 ? i + Math.sign(i) * wide.at(q.L[k]) : i;
        const x = q.x[k] + q.nx[k] * o, y = q.y[k] + q.ny[k] * o;
        O.push(up ? NaN : lift);
        VV.push(x, y, (up ? q.z[k] : hz(x, y)) + lift, c[0], c[1], c[2], 0, 0, 0, 0, 0, 0, 1 + d);
      }
      if (prev >= 0) II.push(prev, prev + 1, b, prev + 1, b + 1, b);
      prev = b;
    }
  };
  /** a horse racing track: too wide and too banked to be level across, so its dirt lies on the land in five strips, with a
   * white rail either side @param {ReturnType<typeof sample>} q @param {number} hw @param {[number, number, number]} white */
  const racetrack = (q, hw, white) => {
    const dirt = rgb(DIRT), n = 5, m = q.x.length;
    /** @param {number} o */ const at = (o) => q.x.map((x, k) => hz(x + q.nx[k] * o, q.y[k] + q.ny[k] * o));
    let b = V.length / S;
    for (let i = 0; i <= n; i++) {
      const o = -hw + (2 * hw * i) / n, z = at(o);
      for (let k = 0; k < m; k++, b++) {
        on.push(0);
        V.push(q.x[k] + q.nx[k] * o, q.y[k] + q.ny[k] * o, z[k], dirt[0], dirt[1], dirt[2], 0, 0, 0, 0, 0, 0, 1 + hw - Math.abs(o));
        if (i && k) I.push(b - m - 1, b - m, b - 1, b - m, b, b - 1);
      }
    }
    for (const o of [-hw - 0.4, hw + 0.4]) {
      const z = at(o);
      for (let k = 0; k < m; k++) {
        const c = PV.length / S;
        for (const h of [0.9, 1.15]) pon.push(h), PV.push(q.x[k] + q.nx[k] * o, q.y[k] + q.ny[k] * o, z[k] + h, white[0], white[1], white[2], 0, 0, 0, 0, 0, 0, 1);
        if (k) PI.push(c - 2, c - 1, c, c - 1, c + 1, c);
      }
    }
  };
  /** the path on from a footbridge: bare ground, worn away to nothing at its far end (where the map's goes on under the
   * trees, a photograph shows it or nothing does) @param {ReturnType<typeof sample>} q @param {number} hw @param {[number, number, number]} c
   * @param {boolean} whole not worn away: it comes out on a street */
  const trail = (q, hw, c, whole) => {
    const T = q.L[q.L.length - 1], m = q.x.length;
    for (let k = 0; k < m; k++) {
      const b = V.length / S, h = whole ? hw : hw * clamp(0.12 + (T - q.L[k]) / 12, 0, 1);
      for (const o of [h, 0, -h]) { // (worn at both its edges, whole along its middle: chaseGL.js uWorn)
        const x = q.x[k] + q.nx[k] * o, y = q.y[k] + q.ny[k] * o;
        on.push(0); V.push(x, y, hz(x, y), c[0], c[1], c[2], 0, 0, 0, 0, 0, 0, o ? 1 : 1.6 + h);
      }
      if (k) for (const i of [b, b + 1]) I.push(i - 2, i - 3, i, i - 2, i, i + 1);
    }
  };
  const ways = waysOf(osm), B = new Solids(), ends = bridgeEnds(ways, hz);
  /** a bridge with nothing under it as drawn: its deck on the ground all the way, and no water there. It was two walls across
   * a field, or across the road it goes over; it is laid on the land as the road beside it is. @param {ReturnType<typeof sample>} q @param {number} o */
  const flat = (q, o) => q.x.every((x, k) => q.z[k] - hz(x, q.y[k]) < 0.9 && !(osm.water && inWater(osm.water, x, q.y[k], o + 6)));
  /** what is about bridge i: whether a place is on a road or railroad under it, and whether it is on another bridge's deck as high @param {number} i @returns {Room} */
  const room = (i) => {
    const xy = ways[i].xy, box = [0, 1].flatMap((o) => { const c = xy.filter((_, k) => k % 2 === o); return [Math.min(...c) - 20, Math.max(...c) + 20]; });
    const by = ways.map((w, j) => ({ w, j })).filter(({ w, j }) => j !== i && 'mlpsrail'.includes(w.kind) && w.xy.some((x, k) => { // (its box: a long straight way has no point near)
      if (k % 2 || k + 3 >= w.xy.length) return false;
      const [y, a, b] = [w.xy[k + 1], w.xy[k + 2], w.xy[k + 3]]; return Math.min(x, a) < box[1] && Math.max(x, a) > box[0] && Math.min(y, b) < box[3] && Math.max(y, b) > box[2];
    }));
    const low = by.filter(({ w }) => !w.on), decks = by.filter(({ w, j }) => ends[j] && w.kind !== 'rail').map(({ w, j }) => ({ w, e: /** @type {Ends} */ (ends[j]), rise: archOver(ways, j, /** @type {Ends} */ (ends[j]), hz) }));
    const tips = [xy.slice(0, 2), xy.slice(-2)], own = new Set(low.filter(({ w }) => tips.some(([x, y]) => [w.xy.slice(0, 2), w.xy.slice(-2)].some(([a, b]) => Math.hypot(a - x, b - y) < 2.5)))); // (the road it is part of)
    return { road: (x, y, end) => low.some((q) => !(end && own.has(q)) && offLine(q.w.xy, x, y) < q.w.w / 2 + 0.3), deck: (x, y, z) => decks.some(({ w, e, rise }) => { const h = deckBy(w, e, x, y, rise); return !!h && h.d < w.w / 2 && Math.abs(h.z - z) < 1; }) };
  };
  let way = 0, /** whether the way being made is a bridge */ up = false;
  /** how much farther out the edges of the way being made are, at a place along it (tapers), and half its own width @type {{ hw: number, at: (l: number) => number } | null} */ let wide = null;
  const taper = tapers(osm.roads);
  /** a lane's line: at the land's own height there, not the road's middle's @param {ReturnType<typeof sample>} q @param {number} o */
  const along = (q, o) => (up || !o ? q : { ...q, z: q.x.map((x, k) => hz(x + q.nx[k] * o, q.y[k] + q.ny[k] * o)) });
  const under = osm.laid?.length ? onLaid(osm.laid) : () => false;
  /** the lengths of a sampled line that show at o from its middle: not over another road's asphalt, where a shoulder or an edge line was a curb
   * across the road @param {ReturnType<typeof sample>} q @param {number} o @param {number} i which road @param {boolean} [gap] those instead
   * where the other road's asphalt begins within the shoulder: grass showed in the gap between them @returns {ReturnType<typeof sample>[]} */
  const shown = (q, o, i, gap = false) => {
    const m = q.x.length, clear = (/** @type {number} */ k) => { const w = o + (wide && o ? Math.sign(o) * wide.at(q.L[k]) : 0), x = q.x[k] + q.nx[k] * w, y = q.y[k] + q.ny[k] * w; const own = up || !onAsphalt(osm.roads, x, y, i) && !under(x, y); if (!gap) return own; const e = w - Math.sign(o) * 0.5, a = q.x[k] + q.nx[k] * e, b = q.y[k] + q.ny[k] * e; return !own && !onAsphalt(osm.roads, a, b, i) && !under(a, b); };
    /** @type {ReturnType<typeof sample>[]} */ const runs = [];
    for (let k = 0; k < m; k++) {
      if (!clear(k)) continue;
      const a = k; while (k + 1 < m && clear(k + 1)) k++;
      if (k > a) { const cut = (/** @type {number[]} */ v) => v.slice(a, k + 1); runs.push({ x: cut(q.x), y: cut(q.y), z: cut(q.z), nx: cut(q.nx), ny: cut(q.ny), L: cut(q.L) }); }
    }
    return runs;
  };
  // the scraps of grass between roads that run together: paved, as the roads around them are
  for (const p of osm.scraps ?? []) {
    const c = rgb(ASPHALT.s), a = V.length / S;
    for (let k = 0; k < p.length; k += 2) { on.push(0); V.push(p[k], p[k + 1], hz(p[k], p[k + 1]), c[0], c[1], c[2], 0, 0, 0, 0, 0, 0, 100); }
    for (let k = 2; k < p.length / 2; k++) I.push(a, a + k - 1, a + k);
  }
  const white = rgb('#e8e6de'), yellow = rgb('#d9b23a'), shoulder = rgb(ROAD.shoulder);
  for (const r of osm.roads) {
    const [kind, w, flags] = r, xy = r.slice(3), hw = w / 2;
    let e = ends[way++], q0 = sample(xy, !!(flags & 2), hz, e, hw + 1.1);
    if (e && kind !== 'f') {
      if (flat(sample(xy, true, hz, e), hw)) { e = null; q0 = sample(xy, false, hz); }
      else { e = { ...e, rise: archOver(ways, way - 1, e, hz) }; q0 = sample(xy, true, hz, e, hw + 1.1); }
    }
    let q = thin(q0, !!e || kind === 'd');
    up = !!e;
    const tp = taper.get(way - 1), T = q0.L[q0.L.length - 1];
    wide = tp ? { hw, at: (l) => Math.max(0, tp[0] * (1 - l / tp[1]), tp[2] * (1 - (T - l) / tp[3])) } : null;
    if (tp && !e) q = thin(q0, false, wide?.at);
    if (kind === 'f') { if (e) pathBridge(B, q0, { hw, high: !!(flags & 4), steep: !!(flags & 16), rail: !!(flags & 32) }, e, hz); continue; }
    if (kind === 't') { trail(q0, hw, rgb(flags & 8 ? TRAIL.paved : TRAIL.dirt), !!(flags & 4)); continue; }
    if (kind === 'b') { trail(q0, hw, rgb(TRAIL.bed), false); continue; } // (a creek's bed, dry most of the year)
    if (kind === 'u') continue;
    if (e) bridge(B, q, hw + 1.1, e, hz, room(way - 1));
    if (kind === 'd') { racetrack(q, hw, white); continue; }
    const col = rgb(/** @type {Record<string, string>} */ (ASPHALT)[kind] ?? ASPHALT.s);
    // the asphalt, a little wider than its lanes: a shoulder of gravel either side
    for (const e of [-1, 1]) for (const s of shown(q0, e * (hw + 0.6), way - 1, true)) strip(thin(s, false), e < 0 ? -hw - 0.65 : hw, e < 0 ? -hw : hw + 0.65, col, 0, V, I);
    for (const s of shown(q0, -hw - 0.6, way - 1)) strip(thin(s, up), -hw - 1.2, -hw, shoulder, 0, V, I, null, -1);
    strip(q, -hw, hw, col, 0, V, I);
    for (const s of shown(q0, hw + 0.6, way - 1)) strip(thin(s, up), hw, hw + 1.2, shoulder, 0, V, I, null, 1);
    if (kind === 'm' || kind === 'l') {
      const sh = kind === 'm' ? 1.8 : 0.6, n = Math.max(1, Math.round((w - 2 * sh) / 3.7)), lw = (w - 2 * sh) / n;
      // (one-way: traffic along the way; on the right, its left edge yellow)
      for (const s of shown(q0, hw - sh, way - 1)) strip(thin(s, up), hw - sh - 0.08, hw - sh + 0.08, white, 0, PV, PI);
      for (const s of shown(q0, -hw + sh, way - 1)) strip(thin(s, up), -hw + sh - 0.08, -hw + sh + 0.08, yellow, 0, PV, PI);
      for (let i = 1; i < n; i++) { const o = -hw + sh + i * lw; strip(q0, o - 0.07, o + 0.07, white, 0, PV, PI, [3, 12]); }
      if (kind === 'm') for (let i = 0, o = hw - sh - lw / 2; i < n; i++, o -= lw) lanes.push({ q: along(q0, o), off: o, fast: i === n - 1, i });
    } else if (kind === 'p') {
      for (const s of shown(q0, 0, way - 1)) { const t = thin(s, up); strip(t, -0.2, -0.06, yellow, 0, PV, PI); strip(t, 0.06, 0.2, yellow, 0, PV, PI); }
    }
  }
  wide = null;
  // the railroads: a bed of ballast, the sleepers' dark band and two steel rails on it
  const ballast = rgb('#8e8a84'), sleepers = rgb('#5b4c40'), steel = rgb('#cfd2d6');
  for (const r of osm.rails ?? []) {
    let e = ends[way++], q0 = sample(r.slice(1), !!(r[0] & 2), hz, e, 2.4);
    if (e) {
      if (flat(sample(r.slice(1), true, hz, e), 2.4)) { e = null; q0 = sample(r.slice(1), false, hz); }
      else { e = { ...e, rise: archOver(ways, way - 1, e, hz) }; q0 = sample(r.slice(1), true, hz, e, 2.4); }
    }
    const q = thin(q0, !!e);
    up = !!e;
    if (e) bridge(B, q, 2.4, e, hz, room(way - 1));
    strip(q, -1.9, 1.9, ballast, 0, V, I);
    strip(q, -1.25, 1.25, sleepers, 0.03, V, I); // (with the asphalt: wide enough to see from afar, where the paint is left out)
    strip(q, -0.8, -0.68, steel, 0, PV, PI); strip(q, 0.68, 0.8, steel, 0, PV, PI);
    // a train now and then on a long enough line
    if (q.L[q.L.length - 1] > 600) lanes.push({ q: q0, off: 0, fast: false, i: lanes.length, train: true });
  }
  return { road: { V: V.done(), I: new Uint32Array(I), on: new Float32Array(on) }, paint: { V: PV.done(), I: new Uint32Array(PI), on: new Float32Array(pon) }, lanes, bridges: B.list };
}

/** @typedef {{ z: [number, number], land: [boolean, boolean], rise?: number, even?: boolean }} Ends a bridge's height at each end, whether it comes down to the land there, and how far its middle rises over the line between (archOver); even: not at all, as another bridge joins it or begins where it does */
/** @typedef {{ on: boolean, xy: number[], kind: string, w: number }} Way a road or railroad: whether it is on a bridge, where it goes, its kind (rail: a railroad), its width */
/** the roads and, after them, the railroads @param {{ roads: any[][], rails?: number[][] }} osm @returns {Way[]} */
export const waysOf = (osm) => [...osm.roads.map((r) => ({ on: !!(r[2] & 2), xy: r.slice(3), kind: String(r[0]), w: Number(r[1]) })), ...(osm.rails ?? []).map((r) => ({ on: !!(r[0] & 2), xy: r.slice(1), kind: 'rail', w: 3.8 }))];

/**
 * How far a bridge's middle rises over the straight line between its ends, for what goes under it to have room (a truck 4.5 m, a train 5.5): the land
 * as measured, a point every few meters, is not as deep there as the road is. No steeper at its ends than a street may be, one in fifteen; a railroad, one in forty.
 * @param {Way[]} ways @param {number} i the bridge @param {Ends} e @param {(x: number, y: number) => number} hz
 */
export function archOver(ways, i, e, hz) {
  const { xy } = ways[i];
  if (!e.land[0] || !e.land[1] || e.even) return 0; // (one of several, end to end)
  let T = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < xy.length; k += 2) { if (k) T += Math.hypot(xy[k] - xy[k - 2], xy[k + 1] - xy[k - 1]); x0 = Math.min(x0, xy[k]); x1 = Math.max(x1, xy[k]); y0 = Math.min(y0, xy[k + 1]); y1 = Math.max(y1, xy[k + 1]); }
  let up = 0;
  for (const w of ways) if (!w.on && 'mlpsrail'.includes(w.kind)) for (let j = 0; j + 3 < w.xy.length; j += 2) {
    const [ax, ay, bx, by] = [w.xy[j], w.xy[j + 1], w.xy[j + 2], w.xy[j + 3]];
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1 || Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue;
    for (let k = 0, L = 0; k + 3 < xy.length; k += 2) {
      const ux = xy[k + 2] - xy[k], uy = xy[k + 3] - xy[k + 1], l = Math.hypot(ux, uy), vx = bx - ax, vy = by - ay, d = ux * vy - uy * vx;
      const t = d ? ((ax - xy[k]) * vy - (ay - xy[k + 1]) * vx) / d : -1, o = d ? ((ax - xy[k]) * uy - (ay - xy[k + 1]) * ux) / d : -1;
      if (t >= 0 && t <= 1 && o >= 0 && o <= 1) {
        const u = (L + l * t) / (T || 1), line = e.z[0] + (e.z[1] - e.z[0]) * u, need = w.kind === 'rail' ? 5.5 : 4.5;
        if (u > 0.1 && u < 0.9) up = Math.max(up, (hz(ax + vx * o, ay + vy * o) + need - line) / (4 * u * (1 - u)));
      }
      L += l;
    }
  }
  return Math.min(up, T / (ways[i].kind === 'rail' ? 160 : 60));
}

/**
 * The roads' and railroads' bridges as long as the land has them: the map often ends one at the foot of its bank, and the land as measured goes on
 * up past it, so that the bridge lay down in its own cutting. Each such end goes on along the road from it, up to 16 m, to the top of the bank.
 * @template {{ roads: any[][], rails?: number[][] }} T @param {T} osm @param {(x: number, y: number) => number} hz the land's height
 * @param {(x: number, y: number) => boolean} clear whether a place is well clear of the course @returns {T}
 */
export function toBanks(osm, hz, clear) {
  const ways = waysOf(osm).map((w) => ({ ...w, on: w.on && w.kind !== 'f' && w.kind !== 'u', rail: w.kind === 'rail' }));
  if (!ways.some((w) => w.on)) return osm;
  const key = (/** @type {number} */ x, /** @type {number} */ y) => `${Math.round(x)}|${Math.round(y)}`, bridged = /** @type {Map<string, number>} */ (new Map());
  for (const w of ways) if (w.on) for (const k of [key(w.xy[0], w.xy[1]), key(w.xy[w.xy.length - 2], w.xy[w.xy.length - 1])]) bridged.set(k, (bridged.get(k) ?? 0) + 1);
  // (nor one of two that part from one place: longer, it only went further through the other)
  /** @param {number[]} q @returns {[number, number, number, number]} its first point and its way from there */
  const lead = (q) => { const l = Math.hypot(q[2] - q[0], q[3] - q[1]) || 1; return [q[0], q[1], (q[2] - q[0]) / l, (q[3] - q[1]) / l]; };
  const leads = ways.flatMap((w, i) => (w.on && w.xy.length > 3 ? [lead(w.xy), lead([...w.xy.slice(-2), ...w.xy.slice(-4, -2)])].map((q) => ({ i, q })) : []));
  const forks = new Set(leads.filter(({ i, q }) => leads.some((o) => o.i !== i && Math.hypot(o.q[0] - q[0], o.q[1] - q[1]) < 1.5 && o.q[2] * q[2] + o.q[3] * q[3] > 0.5)).map(({ i }) => i));
  /** the way's points turned about @param {number[]} q */
  const back = (q) => { const o = /** @type {number[]} */ ([]); for (let k = q.length - 2; k >= 0; k -= 2) o.push(q[k], q[k + 1]); return o; };
  /** the roads' ends that are bridge now: whose, whether its last points, and how much of it @type {{ v: (typeof ways)[0], tail: boolean, d: number }[]} */ const taken = [];
  /** a bridge's points with those past its last one @param {(typeof ways)[0]} w @param {number[]} q */
  const on = (w, q) => {
    const n = q.length, x = q[n - 2], y = q[n - 1], l = Math.hypot(x - q[n - 4], y - q[n - 3]) || 1, ux = (x - q[n - 4]) / l, uy = (y - q[n - 3]) / l;
    if ((bridged.get(key(x, y)) ?? 0) > 1) return q; // (it goes on as another)
    // the way on from there: the road that starts at its end and goes on most as it did, or straight on
    let best = 0.9, /** @type {number[]} */ next = [x, y, x + ux * 16, y + uy * 16], /** @type {typeof taken[0] | null} */ from = null;
    for (const v of ways) if (!v.on && v.rail === w.rail) for (const tail of [false, true]) {
      const p = tail ? back(v.xy) : v.xy;
      if (p.length < 4 || Math.hypot(p[0] - x, p[1] - y) > 1.5) continue;
      const m = Math.hypot(p[2] - p[0], p[3] - p[1]) || 1, c = ((p[2] - p[0]) * ux + (p[3] - p[1]) * uy) / m;
      if (c > best) { best = c; next = p; from = { v, tail, d: 0 }; }
    }
    /** @type {number[][]} */ const at = [[x, y, hz(x, y)]];
    for (let k = 0, left = 16; k + 3 < next.length && left > 0; k += 2) {
      const dx = next[k + 2] - next[k], dy = next[k + 3] - next[k + 1], m = Math.hypot(dx, dy), t = Math.max(1, Math.ceil(m / 2));
      for (let i = 1; i <= t && left > 0; i++, left -= m / t) {
        const a = next[k] + (dx * i) / t, b = next[k + 1] + (dy * i) / t;
        if (!clear(a, b)) { left = 0; break; }
        at.push([a, b, hz(a, b)]);
      }
    }
    const top = Math.max(...at.map((p) => p[2]));
    if (top < at[0][2] + 0.4) return q;
    const more = at.slice(1, at.findIndex((p) => p[2] > top - 0.2) + 1);
    if (from) taken.push({ ...from, d: more.reduce((d, p, k) => d + Math.hypot(p[0] - at[k][0], p[1] - at[k][1]), 0) });
    return [...q, ...more.flatMap(([a, b]) => [a, b])];
  };
  const grown = (/** @type {(typeof ways)[0]} */ w) => { const a = on(w, w.xy), r = back(a), b = on(w, r); return b === r ? a : back(b); };
  const long = ways.map((w, i) => (w.on && w.xy.length > 3 && !forks.has(i) ? grown(w) : w.xy)), n = osm.roads.length;
  /** a road less its first d meters @param {number[]} q @param {number} d */
  const less = (q, d) => {
    let k = 0;
    for (; k + 3 < q.length; k += 2) { const l = Math.hypot(q[k + 2] - q[k], q[k + 3] - q[k + 1]); if (l > d + 0.05) return [q[k] + ((q[k + 2] - q[k]) * d) / l, q[k + 1] + ((q[k + 3] - q[k + 1]) * d) / l, ...q.slice(k + 2)]; d -= l; }
    return [];
  };
  // (that road begins where the bridge now ends: it was still drawn under it, down the bank)
  for (const { v, tail, d } of taken) { const i = ways.indexOf(v), q = long[i]; if (q.length) long[i] = tail ? back(less(back(q), d)) : less(q, d); }
  return { ...osm, roads: osm.roads.map((r, i) => (long[i] === ways[i].xy ? r : long[i].length ? [...r.slice(0, 3), ...long[i]] : ['u', ...r.slice(1)])), ...(osm.rails ? { rails: osm.rails.map((r, i) => (long[n + i] === ways[n + i].xy || !long[n + i].length ? r : [r[0], ...long[n + i]])) } : null) };
}

/**
 * Each bridge's ends, in the ways' order (none for a way that isn't one). A long bridge is often mapped as several ways one
 * after another: only where it meets a road that isn't a bridge does it come down to the land; between, it is a straight
 * line from the one such end to the other (each way taken by itself dipped to the river's bed and back up).
 * @param {Way[]} ways @param {(x: number, y: number) => number} hz @returns {(Ends | null)[]}
 */
export function bridgeEnds(ways, hz) {
  const key = (/** @type {number} */ x, /** @type {number} */ y) => `${Math.round(x)}|${Math.round(y)}`;
  /** @type {Map<string, number[]>} the bridges ending at a point */ const at = new Map();
  const len = ways.map(({ xy }) => { let l = 0; for (let k = 2; k < xy.length; k += 2) l += Math.hypot(xy[k] - xy[k - 2], xy[k + 1] - xy[k - 1]); return l; });
  const tip = (/** @type {number} */ i, /** @type {number} */ e) => { const q = ways[i].xy; return e ? [q[q.length - 2], q[q.length - 1]] : [q[0], q[1]]; };
  ways.forEach((w, i) => { if (w.on) for (const e of [0, 1]) { const [x, y] = tip(i, e), k = key(x, y); at.set(k, [...(at.get(k) ?? []), i * 2 + e]); } });
  /** from way i's end e on along the bridge: how far to the land, and its height there @returns {[number, number]} */
  const out = (/** @type {number} */ i, /** @type {number} */ e) => {
    let d = 0;
    const seen = new Set([i]);
    for (;;) {
      const [x, y] = tip(i, e), next = (at.get(key(x, y)) ?? []).filter((q) => !seen.has(q >> 1));
      if (next.length !== 1) return [d, hz(x, y)];
      i = next[0] >> 1; e = 1 - (next[0] & 1); seen.add(i); d += len[i];
    }
  };
  /** @type {(Ends | null)[]} */ const E = ways.map((w, i) => {
    if (!w.on) return null;
    const [d0, z0] = out(i, 0), [d1, z1] = out(i, 1), T = d0 + len[i] + d1 || 1;
    return { z: /** @type {[number, number]} */ ([z0 + ((z1 - z0) * d0) / T, z0 + ((z1 - z0) * (d0 + len[i])) / T]), land: /** @type {[boolean, boolean]} */ ([!d0, !d1]) };
  });
  // a ramp's bridge that comes to an end on another's deck, going its way: up at that deck, not down through it to the ground
  // (two that meet, or begin together, are each a straight line: the one risen in its middle went up through the other)
  const joins = /** @type {[Ends, 0 | 1, number][]} */ ([]), cars = (/** @type {string} */ k) => !!k && k !== 'f' && k !== 'u' && k !== 'rail';
  for (const list of at.values()) if (list.length > 1) for (const q of list) { const e = E[q >> 1]; if (e) e.even = true; }
  ways.forEach((w, i) => {
    const e = E[i];
    if (e && cars(w.kind)) for (const k of /** @type {const} */ ([0, 1])) {
      if (!e.land[k]) continue;
      const [x, y] = tip(i, k), n = w.xy.length, [px, py] = k ? [w.xy[n - 4], w.xy[n - 3]] : [w.xy[2], w.xy[3]], l = Math.hypot(x - px, y - py) || 1;
      ways.forEach((o, j) => {
        const f = E[j];
        if (j === i || !f || !cars(o.kind)) return;
        const h = deckBy(o, f, x, y, 0);
        if (h && h.d < (o.w + w.w) / 2 && h.in > 1 && h.z > e.z[k] + 0.6 && Math.abs((x - px) * h.ux + (y - py) * h.uy) / l > 0.75) { f.even = true; joins.push([e, k, h.z - 0.03]); }
      });
    }
  });
  for (const [e, k, z] of joins) { e.z[k] = z; e.land[k] = false; }
  return E;
}
/** a bridge's deck beside a place: how far its middle is, its height and its way there, and how far that is from its nearer end
 * @param {Way} w @param {Ends} e @param {number} x @param {number} y @param {number} rise */
function deckBy({ xy }, e, x, y, rise) {
  let T = 0, /** @type {{ d: number, l: number, ux: number, uy: number } | null} */ b = null;
  for (let k = 0; k + 3 < xy.length; k += 2) {
    const dx = xy[k + 2] - xy[k], dy = xy[k + 3] - xy[k + 1], l = Math.hypot(dx, dy) || 1, t = clamp(((x - xy[k]) * dx + (y - xy[k + 1]) * dy) / (l * l), 0, 1), d = Math.hypot(xy[k] + dx * t - x, xy[k + 1] + dy * t - y);
    if (!b || d < b.d) b = { d, l: T + l * t, ux: dx / l, uy: dy / l };
    T += l;
  }
  if (!b) return null;
  const u = b.l / (T || 1);
  return { d: b.d, ux: b.ux, uy: b.uy, in: Math.min(b.l, T - b.l), z: e.z[0] + (e.z[1] - e.z[0]) * u + 4 * rise * u * (1 - u) };
}
/** @typedef {{ road: (x: number, y: number, end: boolean) => boolean, deck: (x: number, y: number, z: number) => boolean }} Room */
/** how far a place is from a line of points [x, y, ...] @param {number[]} q @param {number} x @param {number} y */
function offLine(q, x, y) {
  let b = Infinity;
  for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dy = q[k + 3] - q[k + 1], t = clamp(((x - q[k]) * dx + (y - q[k + 1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); b = Math.min(b, Math.hypot(q[k] + dx * t - x, q[k + 1] + dy * t - y)); }
  return b;
}
/** What a road on a bridge stands on: a deck as deep as it should be, a wall along each edge, piers down to the ground
 * some 24 m apart where it is high enough over it, none of them on a road or railroad that goes under, and at each end on the land a block set
 * into the bank. No wall where a ramp's deck joins it. @param {Solids} S
 * @param {ReturnType<typeof sample>} q @param {number} o half its width @param {Ends} e @param {(x: number, y: number) => number} hz @param {Room} room */
function bridge(S, q, o, e, hz, room) {
  const m = q.x.length, T = q.L[m - 1], K = q.x.map((_, k) => k);
  const s = S.begin('road bridge', 'road bridge'), C = '#b3b0a6';
  const at = (/** @type {number} */ k, /** @type {number} */ w, /** @type {number} */ h) => /** @type {[number, number, number]} */ ([q.x[k] + q.nx[k] * w, q.y[k] + q.ny[k] * w, q.z[k] + h]);
  S.loft(K.map((k) => [at(k, -o, -0.06), at(k, o, -0.06), at(k, o, -1), at(k, -o, -1)]), (i) => (i === 0 ? '#6a6b6a' : C));
  // the walls along its edges, but not where another's deck joins it (looked for every 2 m)
  const P = q.x.flatMap((_, k) => {
    const n = k ? Math.max(1, Math.ceil((q.L[k] - q.L[k - 1]) / 2)) : 1;
    return Array.from({ length: n }, (_, i) => {
      const g = (/** @type {number[]} */ v) => (k ? v[k - 1] + ((v[k] - v[k - 1]) * (i + 1)) / n : v[0]);
      return { x: g(q.x), y: g(q.y), z: g(q.z), nx: g(q.nx), ny: g(q.ny), own: i === n - 1 };
    });
  });
  for (const sd of [-1, 1]) {
    const on = P.map((p) => !room.deck(p.x + p.nx * sd * o, p.y + p.ny * sd * o, p.z));
    let run = /** @type {[number, number, number][][]} */ ([]);
    P.forEach((p, i) => {
      if (on[i] && (p.own || !on[i - 1] || !on[i + 1])) run.push([[o - 0.3, -0.1], [o - 0.3, 0.95], [o + 0.05, 0.95], [o + 0.05, -0.1]].map(([w, h]) => [p.x + p.nx * sd * w, p.y + p.ny * sd * w, p.z + h]));
      if (on[i] && on[i + 1]) return;
      if (run.length > 1) S.loft(run, '#c3c0b6');
      run = [];
    });
  }
  /** a wall across under the deck at length l, `along` thick each way, `wide` to each side: not made (false) on a road under it @param {number} l @param {number} along @param {number} [wide] */
  const post = (l, along, wide = o - 0.5) => {
    let k = 0;
    while (k < m - 2 && q.L[k + 1] < l) k++;
    const f = clamp((l - q.L[k]) / (q.L[k + 1] - q.L[k] || 1), 0, 1), mid = (/** @type {number[]} */ a) => a[k] + (a[k + 1] - a[k]) * f;
    const x = mid(q.x), y = mid(q.y), z = mid(q.z), tx = q.ny[k], ty = -q.nx[k];
    const end = along > 0.7, road = (/** @type {number} */ w) => [-along, along].some((i) => room.road(x + q.nx[k] * w + tx * i, y + q.ny[k] * w + ty * i, end));
    let a = -wide, b = wide;
    if (end) { while (a < b && road(a)) a += 0.25; while (a < b && road(b)) b -= 0.25; if (b - a < 0.6) return false; } // (only as wide as there is room for beside a road that goes by)
    const c = [[-1, a], [1, a], [1, b], [-1, b]].map(([i, w]) => [x + q.nx[k] * w + tx * i * along, y + q.ny[k] * w + ty * i * along]), g = Math.min(...c.map(([u, v]) => hz(u, v)));
    if (!end) {
      if (z - 1 - hz(x, y) <= 1.5) return true;
      for (let i = -6; i <= 6; i++) if (road((wide * i) / 6)) return false;
    }
    (s.posts ??= []).push({ c, up: z - 1 - g, end });
    S.prism(c, Math.min(g, z - 1.2) - 0.8, z - 0.25, C, C, 0);
    return true;
  };
  // (each as near its even place as there is room for it beside what goes under; as wide as the deck, else narrow, else none)
  const n = Math.floor(T / 24), each = T / (n + 1);
  for (let i = 1; i <= n; i++) pier: for (const wide of [o - 0.5, 1]) for (let d = 0; d < each * 0.45; d++) if (post(each * i + d, 0.6, wide) || (d && post(each * i - d, 0.6, wide))) break pier;
  if (e.land[0]) { s.ends.push({ p: at(0, 0, 0), to: 'ground', r: o + 10 }); post(0.8, 0.8); }
  if (e.land[1]) { s.ends.push({ p: at(m - 1, 0, 0), to: 'ground', r: o + 10 }); post(T - 0.8, 0.8); }
}

/**
 * A footbridge, or a path's or a drive's (kind f): planks on two girders, a railing along each side (a long one's a truss, as
 * they are made), a concrete block under each end and posts under the middle of a long one. It clears what it is over: a
 * creek the land's grid hardly shows by a slight arch, a road by as much as a truck needs, and then with a stair or a ramp
 * down at an end left in the air. @param {Solids} S @param {ReturnType<typeof sample>} q @param {{ hw: number, high: boolean, steep: boolean, rail?: boolean }} o half its
 * width, whether it is over a road or a railroad, and whether the course is close by its end @param {Ends} e @param {(x: number, y: number) => number} hz
 */
function pathBridge(S, q, { hw, high, steep, rail = false }, e, hz) {
  const m = q.x.length, T = q.L[m - 1], long = T > 16, wood = rail ? '#8b7a5f' : '#93826a', post = rail ? '#4d8263' : long ? '#5d4a3e' : '#7b6a54', C = '#b3b0a6';
  const s = S.begin('path bridge', 'path bridge'), over = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ k, /** @type {number} */ w) => Math.max(...[-w, 0, w].map((o) => hz(x + q.nx[k] * o, y + q.ny[k] * o)));
  // (the ground all across it, but at an end its middle's: there it comes down to it)
  const g = q.x.map((x, k) => over(x, q.y[k], k, hw * clamp(Math.min(e.land[0] ? q.L[k] : 9, e.land[1] ? T - q.L[k] : 9) / 2.5, 0, 1))), need = high ? 4.9 : 0.55;
  const line = q.x.map((_, k) => e.z[0] + ((e.z[1] - e.z[0]) * q.L[k]) / (T || 1) + 0.08);
  // how far its middle half has to come up; as an arch where that is gentle, and all of it, its ends too, by the rest
  // (by 2 m or less: not at all. The road lies in a cutting the land's grid half fills, and the real deck meets both banks)
  let up = 0;
  for (let k = 0; k < m; k++) { const u = q.L[k] / T; if (u > 0.25 && u < 0.75) up = Math.max(up, g[k] + need - line[k]); }
  const arch = Math.min(up, T / 24), lift = up - arch < 2.1 ? 0 : up - arch;
  const z = line.map((h, k) => { const u = q.L[k] / T; return Math.max(h + lift + arch * Math.min(1, 4 * u * (1 - u) * 1.34), g[k] + 0.06); });
  /** the points that make its line (all of them where the ground comes up to it) @type {number[]} */ const K = [0], tight = z.some((h, k) => h < g[k] + 0.07);
  for (let k = 1; k < m; k++) if (k === m - 1 || q.L[k] - q.L[K[K.length - 1]] >= (tight ? 1 : 3.9)) K.push(k);
  const at = (/** @type {number} */ k, /** @type {number} */ w, /** @type {number} */ h) => /** @type {[number, number, number]} */ ([q.x[k] + q.nx[k] * w, q.y[k] + q.ny[k] * w, z[k] + h]);
  const W0 = rail ? hw - 0.25 : hw;
  S.loft(K.map((k) => [at(k, -W0, 0), at(k, W0, 0), at(k, W0, -0.14), at(k, -W0, -0.14)]), (i) => (i === 0 ? wood : '#6f6150'));
  const deep = clamp(T / 28, 0.28, 0.8), H = 1.15;
  if (rail) for (const sd of [-1, 1]) { // an old railroad's: two green girders as high as its sides, a flange along each's top and foot, ribs up them
    const o = sd * (hw - 0.2), U = 1.05, D = -0.14 - 1.1;
    for (const [w, a, b] of [[0.06, U, D], [0.22, U + 0.08, U - 0.02], [0.22, D + 0.1, D]]) S.loft(K.map((k) => [at(k, o - w, a), at(k, o + w, a), at(k, o + w, b), at(k, o - w, b)]), post);
    K.forEach((k) => S.beam(at(k, o, D), at(k, o, U), 0.34, 0.12, '#41705a', true));
  } else for (const sd of [-1, 1]) {
    const o = sd * (hw - 0.09);
    S.loft(K.map((k) => [at(k, o - 0.09, -0.1), at(k, o + 0.09, -0.1), at(k, o + 0.09, -0.1 - deep), at(k, o - 0.09, -0.1 - deep)]), post);
    K.forEach((k, i) => {
      S.beam(at(k, o, -0.1), at(k, o, H), 0.11, 0.11, post);
      if (!i) return;
      const j = K[i - 1];
      S.beam(at(j, o, H), at(k, o, H), 0.12, 0.09, post);
      S.beam(at(j, o, 0.62), at(k, o, 0.62), 0.05, 0.08, post, true);
      if (long) { const [a, b] = i % 2 ? [0.05, H] : [H, 0.05]; S.beam(at(j, o, a), at(k, o, b), 0.07, 0.07, post, true); }
      else S.beam(at(j, o, 0.3), at(k, o, 0.3), 0.05, 0.08, post, true);
    });
  }
  /** a block across under it at point k, `along` thick each way, w to each side @param {number} k @param {number} along @param {number} w */
  const block = (k, along, w) => {
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [q.x[k] + q.nx[k] * j * w + q.ny[k] * i * along, q.y[k] + q.ny[k] * j * w - q.nx[k] * i * along]);
    S.prism(c, Math.min(z[k] - 0.5, ...c.map(([a, b]) => hz(a, b))) - 0.6, z[k] - 0.12, C, C, 0);
  };
  const n = Math.floor(T / 22);
  for (let i = 1; i <= n; i++) { let k = 0; while (k < m - 1 && q.L[k] < (T * i) / (n + 1)) k++; if (z[k] - g[k] > 0.8) block(k, 0.25, hw * 0.7); }
  for (const [k, on] of /** @type {[number, boolean][]} */ ([[0, e.land[0]], [m - 1, e.land[1]]])) {
    if (!on) continue;
    block(k, 0.5, hw + 0.15);
    const drop = z[k] - g[k], sg = k ? 1 : -1, tx = q.ny[k] * sg, ty = -q.nx[k] * sg;
    if (drop < 0.22) { s.ends.push({ p: at(k, 0, 0), to: 'ground', r: hw + 3 }); continue; }
    // left in the air: a ramp down to where it meets the ground, one in five (one in two with the course close by), its sides solid
    /** @type {number[][]} */ const R = [];
    for (let d = 0; d <= 40; d += steep ? 0.75 : 1.5) {
      const x = q.x[k] + tx * d, y = q.y[k] + ty * d, h = z[k] - d / (steep ? 2 : 5), l = hz(x, y), c = over(x, y, k, hw);
      if (h <= l + 0.05 || d > 38) { R.push([x, y, l + 0.05]); break; }
      R.push([x, y, Math.max(h, c + 0.05)]);
    }
    const P = (/** @type {number[]} */ r, /** @type {number} */ w, /** @type {number} */ h) => /** @type {[number, number, number]} */ ([r[0] + q.nx[k] * w, r[1] + q.ny[k] * w, h]), W = hw + 0.1;
    S.loft(R.map((r) => { const b = Math.min(hz(r[0] + q.nx[k] * W, r[1] + q.ny[k] * W), hz(r[0] - q.nx[k] * W, r[1] - q.ny[k] * W), r[2] - 0.05) - 0.5; return [P(r, -W, r[2]), P(r, W, r[2]), P(r, W, b), P(r, -W, b)]; }), (i) => (i === 0 ? '#a7a398' : C));
    for (const w of [-hw + 0.09, hw - 0.09]) for (let i = 0; i < R.length; i += 2) {
      const a = R[i], b = R[Math.min(R.length - 1, i + 2)];
      S.beam(P(a, w, a[2] - 0.05), P(a, w, a[2] + H), 0.09, 0.09, post);
      if (b !== a) S.beam(P(a, w, a[2] + H), P(b, w, b[2] + H), 0.09, 0.09, post);
    }
    const f = R[R.length - 1];
    s.ends.push({ p: P(f, 0, f[2]), to: 'ground', r: hw + 3 });
  }
}

/** each water's box: x from, to, y from, to @type {WeakMap<number[], number[]>} */
const wetBox = new WeakMap();
/** @param {number[]} w */
export function boxOf(w) {
  const b = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 2; i < 2 + 2 * w[1]; i += 2) { // (the first ring is the shore, the rest islands in it)
    b[0] = Math.min(b[0], w[i]); b[1] = Math.max(b[1], w[i]); b[2] = Math.min(b[2], w[i + 1]); b[3] = Math.max(b[3], w[i + 1]);
  }
  wetBox.set(w, b);
  return b;
}
/**
 * Whether (x, y) is in open water, or within m of its shore: nobody stands there, and nothing is put up.
 * @param {number[][]} waters as in js/data/osm @param {number} x @param {number} y @param {number} [m]
 */
export function inWater(waters, x, y, m = 0) {
  for (const w of waters) {
    const b = wetBox.get(w) ?? boxOf(w);
    if (x < b[0] - m || x > b[1] + m || y < b[2] - m || y > b[3] + m) continue;
    let wet = false;
    for (let r = 0, i = 1; r < w[0]; r++) {
      const n = w[i], o = i + 1;
      for (let k = 0, j = n - 1; k < n; j = k++) {
        const ax = w[o + 2 * j], ay = w[o + 2 * j + 1], bx = w[o + 2 * k], by = w[o + 2 * k + 1], dx = bx - ax, dy = by - ay;
        if ((ay > y) !== (by > y) && x < (dx * (y - ay)) / dy + ax) wet = !wet; // (an island's shore: out again)
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        if ((ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 < m * m) return true;
      }
      i = o + 2 * n;
    }
    if (wet) return true;
  }
  return false;
}

/** the waters by each 8 m square of a map that has been asked about: those that reach it, or within a meter of it @type {WeakMap<number[][], Map<number, number[][]>>} */
const wetBy = new WeakMap();
const WET_SQ = 8;
/** inWater, for one asked thousands of times (every tuft of grass as it comes): only the waters by its own square are looked
 * through, mostly none. @param {number[][]} waters the map's own list, the same one each time @param {number} x @param {number} y @param {number} m */
export function wetNear(waters, x, y, m) {
  if (m > 1) return inWater(waters, x, y, m);
  let M = wetBy.get(waters);
  if (!M) wetBy.set(waters, (M = new Map()));
  const i = Math.floor(x / WET_SQ), j = Math.floor(y / WET_SQ), key = i * 65536 + j;
  let near = M.get(key);
  if (!near) M.set(key, (near = waters.filter((w) => inWater([w], (i + 0.5) * WET_SQ, (j + 0.5) * WET_SQ, WET_SQ * Math.SQRT1_2 + 1.01))));
  return near.length > 0 && inWater(near, x, y, m);
}

/** @typedef {{ q: ReturnType<typeof sample>, off: number, fast: boolean, i: number, train?: boolean }} Lane a highway lane: its road's
 * line, how far right of its middle (on the way's left normal: negative is right) and whether it's the fast lane */

/** A footprint's corners moved out by d (in: negative), each along both its walls' way out; null where that folds it over
 * itself. @param {number[][]} p counterclockwise @param {number} d @returns {number[][] | null} */
function offset(p, d) {
  const n = p.length, out = p.map(([x, y], i) => {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], l0 = Math.hypot(x - a[0], y - a[1]) || 1, l1 = Math.hypot(b[0] - x, b[1] - y) || 1;
    const n0 = [(y - a[1]) / l0, -(x - a[0]) / l0], n1 = [(b[1] - y) / l1, -(b[0] - x) / l1], k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [x + (d * (n0[0] + n1[0])) / k, y + (d * (n0[1] + n1[1])) / k];
  });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if ((out[j][0] - out[i][0]) * (p[j][0] - p[i][0]) + (out[j][1] - out[i][1]) * (p[j][1] - p[i][1]) <= 0) return null; }
  // (nor one side of it across another: two arms with a narrow neck)
  const side = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number[]} */ c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (!i && j === n - 1) continue;
    const a = out[i], b = out[i + 1], c = out[j], e = out[(j + 1) % n];
    if (side(a, b, c) * side(a, b, e) <= 0 && side(c, e, a) * side(c, e, b) <= 0) return null;
  }
  return out;
}

/**
 * The buildings: walls from the land's lowest corner up, a hipped roof with its eaves, a ridge along a long one (a flat roof
 * on a big block), each a closed solid. @param {number[][]} blds @param {(x: number, y: number) => number} hz
 * @param {number} [first] the first one's number (its colors go by it)
 * @param {ArrayLike<number> | null} [way] the course's points, x and y in turn (drape.js wayOf): only what is seen from it, so no
 *   longer closed: no house past where they are drawn, no wall that faces away from all of it
 * @param {number} [px] the drawn pixels a meter is, a meter off (ChaseView.pixels): with way, what is under one from the nearest
 *   of the course isn't made, its color in the wall's
 * @returns {import('./solids.js').Structure[]}
 */
export function bldSolids(blds, hz, first = 0, way = null, px = Infinity) {
  const S = new Solids(), H = way && way.length > 5 ? hullOf(way) : null;
  blds.forEach((b, i) => {
    const off = way && H ? wayOff(b, way) : 0;
    if (off > BLD_NEAR + 10) return;
    const n = first + i, h = lookOf(b).use === RESTROOM ? Math.min(b[0], 4.2) : b[0], /** @type {number[][]} */ p = [];
    for (let k = 1; k + 1 < b.length; k += 2) { const q = p[p.length - 1]; if (!q || Math.hypot(b[k] - q[0], b[k + 1] - q[1]) > 0.05) p.push([b[k], b[k + 1]]); }
    if (p.length > 1 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.05) p.pop();
    const s = S.begin('house', `house ${n}`), m = p.length;
    if (m < 3) return;
    // wound counterclockwise, so each wall's outward normal is to its right
    let area = 0;
    for (let k = 0; k < m; k++) { const q = p[(k + 1) % m]; area += p[k][0] * q[1] - q[0] * p[k][1]; }
    if (area < 0) p.reverse();
    area = Math.abs(area) / 2;
    s.foot.push(/** @type {any} */ (p));
    const zs = p.map(([x, y]) => hz(x, y));
    let zl = Math.min(...zs), zh = Math.max(...zs);
    p.forEach(([x, y], k) => { // (and along its walls: a dip between two corners showed under it)
      const q = p[(k + 1) % m], c = Math.ceil(Math.hypot(q[0] - x, q[1] - y) / 5);
      for (let j = 1; j < c; j++) { const z = hz(x + ((q[0] - x) * j) / c, y + ((q[1] - y) * j) / c); zl = Math.min(zl, z); zh = Math.max(zh, z); }
      for (let j = 1, e = c * 4; j < e; j++) zl = Math.min(zl, hz(x + ((q[0] - x) * j) / e, y + ((q[1] - y) * j) / e)); // (its foot closer: a river's bank falls away in a meter or two)
    });
    // the roof: hipped up to its middle on a house, flat on a block; a house's height is to its ridge, so its walls are
    // that less the roof
    const look = lookOf(b), { use } = look, gabled = m === 4 && (look.shape === 2 || (!look.shape && (use === CHURCH || use === GLASSHOUSE)));
    const flat = look.shape > 1 || gabled ? m > 12 : look.shape === 1 || area > 700 || h > 9 || m > 12, rise = flat ? 0 : clamp(Math.sqrt(area) * 0.22, 1.2, use === RESTROOM ? 1.6 : 3.2);
    const zb = zl - 0.4, zt = Math.max(zh + Math.max(2.6, h - rise) * (zh - zl > 3 ? 0.8 : 1), under(p, hz) + 0.4);
    const wall = use === GLASSHOUSE ? '#b4c6c2' : MADE[look.wall - 1] ?? WALLS[Math.floor(H1(n, 71) * WALLS.length)], roof = use === GLASSHOUSE ? '#c3d2ce' : REAL[look.roof - 1] ?? ROOFS[Math.floor(H1(n, 72) * ROOFS.length)], wc = rgb(wall);
    const eave = flat ? null : offset(p, 0.4), at = (/** @type {number[][]} */ q, /** @type {number} */ z) => q.map(([x, y]) => /** @type {[number, number, number]} */ ([x, y, z]));
    const top = eave && hipped(p, eave, gabled);
    /** the roof's color, by its side: a gable's ends are wall */ const side = gabled && top ? (/** @type {number} */ k) => { const a = top.q[k], c = top.q[(k + 1) % m]; return Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.1 ? wall : roof; } : roof;
    /** whether what is so high (m) is under a pixel from the course */ const tiny = (/** @type {number} */ v) => off > 0 && v * px < off * (off > FAR ? 3 : 1);
    const win = wc.map((v, j) => [0.16, 0.2, 0.26][j] + v * 0.12), fl = look.levels || Math.max(1, Math.round(h / 2.9)), sh = look.levels ? clamp((zt - zh - 0.1) / fl, 2.6, 4.6) : 2.9;
    /** a wall's color with its windows' in it, by their share of it @param {number} k */
    const glazed = (k) => {
      const a = p[k], b = p[(k + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]), zf = Math.max(zs[k], zs[(k + 1) % m]);
      if (use === BARN || use === RESTROOM || use > OFFICE || d < 2.4 || zt - zf <= 2.2) return wc;
      const u = (Math.min(fl, Math.floor((zt - 0.3 - 2.2 - zf) / sh) + 1) * 1.2 * (d - 2 * Math.min(0.6, d * 0.14))) / (d * (zt - (zs[k] + zs[(k + 1) % m]) / 2));
      return wc.map((v, j) => v + (win[j] - v) * clamp(u, 0, 1));
    };
    if (use === OPEN) { // (a roof on posts, nothing under it: a park's shelter has a pitched one, low, over a slab and its tables)
      const shed = area < 460 && top && !gabled && look.shape !== 1;
      if (shed) { // (its slab over the land all the way across)
        let mx = 0, my = 0; for (const [x, y] of p) { mx += x / m; my += y / m; }
        for (const [x, y] of p) for (const k of [0.3, 0.65, 1]) zh = Math.max(zh, hz(x + (mx - x) * k, y + (my - y) * k));
      }
      const z = shed ? zh + clamp(h - rise, 2.5, 3.1) : zt;
      if (shed) {
        S.loft([at(offset(p, 0.5) ?? eave, z - 0.14), at(offset(p, 0.5) ?? eave, z + 0.08), at(top.q, z + Math.min(rise, 2) * top.k)], roof, { cap: roof });
        if (off < 260) { S.prism(p, zl - 0.3, zh + 0.05, '#aaa69b', '#b7b3a8', 0); if (!tiny(0.4)) tables(S, p, zh + 0.05); }
      } else S.prism(p, zt - 0.35, zt, tint(roof), tint(roof), 0);
      if (!tiny(0.3)) for (const [x, y] of offset(p, -0.3) ?? p) S.beam([x, y, hz(x, y) - 0.2], [x, y, z - 0.1], shed ? 0.2 : 0.24, shed ? 0.2 : 0.24, shed ? '#6d5a48' : '#8f8f8b');
      return;
    }
    const see = p.map((q, k) => !H || faces(q, p[(k + 1) % m], H));
    if (H) {
      const [lo, hi] = [at(p, zb), at(p, zt)];
      for (let k = 0; k < m; k++) if (see[k]) { const j = (k + 1) % m; S.face([lo[k], lo[j], hi[j], hi[k]], tiny(1.2) ? glazed(k) : wall, false, false); }
      if (!top) S.face(hi, tint(roof), false, false);
    } else S.prism(p, zb, zt, wall, tint(roof), top ? 2 : 1);
    if (top && !H) S.loft([at(eave, zt - 0.08), at(eave, zt + 0.1), at(top.q, zt + rise * top.k)], side, { cap: roof });
    else if (top) {
      S.loft([at(eave, zt + 0.1), at(top.q, zt + rise * top.k)], side, { cap: roof, bare: 1 });
      // (the eaves' edge, 18 cm: where it is seen from the course and over a quarter of a pixel; their underside, only from near by)
      const [lo, hi] = [at(eave, zt - 0.08), at(eave, zt + 0.1)];
      if (!tiny(4 * 0.18)) for (let k = 0; k < m; k++) if (see[k]) { const j = (k + 1) % m; S.face([lo[k], lo[j], hi[j], hi[k]], roof, false, false); }
      if (off < 60) S.face(lo.reverse(), roof, false, false);
    }
    // near enough to tell them apart (a window over a pixel wide: about 190 m off on a phone or a laptop): windows one by one, and a door on
    // the longest wall seen from the course; farther off a story's windows are one band. A barn, a shed or a garage has its wide door alone
    const near = !tiny(0.7), hall = use === SCHOOL || use === OFFICE || (use !== FLATS && (area >= 400 || h > 9));
    let front = -1, fd = 3; // (a church's on its gable end)
    if (near) for (let k = 0; k < m; k++) { const q = p[(k + 1) % m], d = Math.hypot(q[0] - p[k][0], q[1] - p[k][1]); const v = use === CHURCH && m === 4 ? 400 / d : d; if (see[k] && d > 3 && v > fd) { fd = v; front = k; } }
    for (let k = 0; k < m; k++) {
      if (!see[k]) continue;
      const [ax, ay] = p[k], [bx, by] = p[(k + 1) % m], ex = bx - ax, ey = by - ay, d = Math.hypot(ex, ey), nx = ey / d, ny = -ex / d;
      // windows, a row a story, and a dark band at the foot: a house reads as one close up, not a slab
      const tx = ex / d, ty = ey / d, q = 0.06, zf = Math.max(zs[k], zs[(k + 1) % m]);
      const quad = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ z0, /** @type {number} */ z1, /** @type {number[]} */ cc) =>
        S.face([[a0, z0], [a1, z0], [a1, z1], [a0, z1]].map(([a, z]) => /** @type {[number, number, number]} */ ([ax + tx * a + nx * q, ay + ty * a + ny * q, z])), cc);
      if (d < 0.4) continue; // (a jog in the wall: its trim would lie against the next one)
      const foot = Math.min(zs[k], zs[(k + 1) % m]) - 0.1;
      if (!tiny(2 * (zf + 0.35 - foot))) quad(0, d, foot, zf + 0.35, wc.map((v) => v * 0.62));
      if (flat && near && use !== GLASSHOUSE) quad(0, d, zt - 0.4, zt, wc.map((v) => Math.min(1, v * 1.1 + 0.04))); // (a flat roof's edge)
      if (d < 2.4 || zt - zf <= 2.2 || tiny(1.2)) continue;
      if (use === CHURCH || use === WORKS || use === GLASSHOUSE) { ownWall(quad, use, { d, zf, zt, wc, win, front: k === front, near }); continue; }
      if (use === RESTROOM) { // (blank walls, a strip of vents under its eaves, and its two doors)
        quad(0.3, d - 0.3, zt - 0.5, zt - 0.22, wc.map((v) => v * 0.45));
        if (k === front) for (const a of [d * 0.25, d * 0.75]) quad(a - 0.5, a + 0.5, zf, zf + 2.05, rgb('#4d5a50'));
        continue;
      }
      if (use === BARN) { const w = Math.min(1.7, d * 0.3); if (k === front) quad(d / 2 - w, d / 2 + w, zf, zf + Math.min(2.8, zt - zf - 0.3), wc.map((v) => v * 0.7)); continue; }
      const pad = Math.min(0.6, d * 0.14);
      for (let f = 0; f < fl; f++) {
        const shop = use === SHOP && !f, z0 = zf + (shop ? 0.5 : 1 + f * sh), z1 = z0 + (shop ? 2 : 1.2);
        if (z1 > zt - 0.3) break;
        if (!near) { quad(pad, d - pad, z0, z1, win); continue; }
        if (shop && zt - z1 > 1) quad(0.1, d - 0.1, z1 + 0.25, z1 + 0.8, wc.map((v) => v * 0.7)); // (the board over a shop's front)
        const { c, w, n: nw } = panes(d, hall || shop), door = k === front && !f ? Math.floor(nw * (0.3 + 0.5 * H1(n, 73))) : -1;
        for (let j = 0; j < nw; j++) {
          const a = (d - nw * c) / 2 + (j + 0.5) * c;
          if (j !== door) quad(a - w / 2, a + w / 2, z0, z1, win);
          else quad(a - (hall ? 1 : 0.5), a + (hall ? 1 : 0.5), zf, zf + 2.1, hall ? win : rgb(DOORS[Math.floor(H1(n, 74) * DOORS.length)]));
        }
      }
    }
  });
  return S.list;
}
/** the tables under a shelter, a row down its length @param {Solids} S @param {number[][]} p @param {number} z the slab's top */
function tables(S, p, z) {
  let l = 0, u = [1, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > l) { l = d; u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; } });
  const U = p.map(([x, y]) => x * u[0] + y * u[1]), W = p.map(([x, y]) => -x * u[1] + y * u[0]), u0 = Math.min(...U), L = Math.max(...U) - u0, w = (Math.min(...W) + Math.max(...W)) / 2, n = clamp(Math.floor((L - 1.5) / 3), 1, 5);
  for (let i = 0; i < n; i++) {
    const a = u0 + (L * (i + 0.5)) / n, P = (/** @type {number} */ q, /** @type {number} */ e, /** @type {number} */ h) => /** @type {[number, number, number]} */ ([(a + q) * u[0] - (w + e) * u[1], (a + q) * u[1] + (w + e) * u[0], z + h]);
    S.beam(P(-0.9, 0, 0.72), P(0.9, 0, 0.72), 0.75, 0.07, '#8b7355');
    for (const e of [-0.68, 0.68]) S.beam(P(-0.9, e, 0.43), P(0.9, e, 0.43), 0.26, 0.06, '#7d674c');
    for (const q of [-0.6, 0.6]) { S.beam(P(q, 0, 0), P(q, 0, 0.7), 0.1, 0.5, '#5f5a52'); S.beam(P(q, -0.74, 0.37), P(q, 0.74, 0.37), 0.08, 0.08, '#5f5a52'); }
  }
}
/** The wall of a church (a row of tall windows and its door), of a works (a strip of windows high up, wide doors) or of a greenhouse (its bars)
 * @param {(a0: number, a1: number, z0: number, z1: number, c: number[]) => void} quad what lies on it, from a0 to a1 along it @param {number} use
 * @param {{ d: number, zf: number, zt: number, wc: number[], win: number[], front: boolean, near: boolean }} o */
function ownWall(quad, use, { d, zf, zt, wc, win, front, near }) {
  const high = zt - zf, dark = wc.map((v) => v * 0.68), step = use === CHURCH ? 2.9 : use === WORKS ? 12 : 2.4, n = clamp(Math.floor((d - 0.8) / step), 1, 20), c = d / n;
  if (use === GLASSHOUSE) { if (near) for (let j = 0; j <= n; j++) quad(clamp(j * c - 0.06, 0, d - 0.12), clamp(j * c + 0.06, 0.12, d), zf, zt, [0.93, 0.94, 0.93]); return; }
  if (use === WORKS) {
    if (high > 4.5) quad(0.8, d - 0.8, zt - 1.6, zt - 0.7, win);
    if (front) for (let j = 0; j < n; j++) quad((j + 0.5) * c - Math.min(1.9, d * 0.3), (j + 0.5) * c + Math.min(1.9, d * 0.3), zf, zf + Math.min(3.8, high * 0.7), dark);
    return;
  }
  const door = front ? n >> 1 : -1, z1 = zf + Math.min(high - 0.6, 5.2);
  for (let j = 0; j < n; j++) { const a = (j + 0.5) * c; if (j === door) quad(a - 0.8, a + 0.8, zf, zf + 2.5, dark); else quad(a - 0.6, a + 0.6, zf + 1.4, z1, win); }
}
/** A story's windows along a wall d long: how many, how far apart from middle to middle and how wide, m. A house's about 1.1 m
 * wide; a school's or a hall's wider and closer. @param {number} d @param {boolean} hall */
function panes(d, hall) {
  const n = clamp(hall ? Math.floor((d - 0.6) / 3.2) : Math.round((d - 0.6) / 2.7), 1, 16), c = (d - 0.6) / n;
  return { n, c, w: hall ? c * 0.62 : Math.min(1.15, c * 0.5) };
}
/** how far from the course houses are made, m: as far as one is more than a pixel or two (those far off in few pieces) */
export const BLD_NEAR = 2500;
/** past here one has no more to it than the picture's own pixels show, each three of the screen's: hundreds of them with every window
 * were the ground's making a tenth longer, m */ const FAR = 550;
/** how far a footprint is from the course, m, at the least (to its middle, less its size, and half the way between two of
 * the points looked at) @param {number[]} b @param {ArrayLike<number>} way */
function wayOff(b, way) {
  let x = 0, y = 0, d = Infinity, r = 0;
  const n = (b.length - 1) >> 1;
  for (let k = 0; k < n; k++) { x += b[2 * k + 1] / n; y += b[2 * k + 2] / n; }
  for (let k = 0; k < n; k++) r = Math.max(r, Math.hypot(b[2 * k + 1] - x, b[2 * k + 2] - y));
  for (let i = 0; i + 1 < way.length; i += 8) { const u = way[i] - x, w = way[i + 1] - y, q = u * u + w * w; if (q < d) d = q; }
  return Math.sqrt(d) - r - 16;
}
/** the course's outer corners, x and y in turn: what is in front of none of them is in front of no point of it
 * @param {ArrayLike<number>} way */
function hullOf(way) {
  const P = Array.from({ length: way.length >> 1 }, (_, i) => [way[2 * i], way[2 * i + 1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (/** @type {number[][]} */ L) => {
    /** @type {number[][]} */ const o = [];
    for (const c of L) {
      while (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1]; if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); }
      o.push(c);
    }
    return o.slice(0, -1);
  };
  return [...half(P), ...half(P.reverse())].flat();
}
/** whether a wall from a to b (its outside to the right) can be seen from the course: some of it, or of the 40 m around
 * it that a camera may stand in, is in front @param {number[]} a @param {number[]} b @param {number[]} H hullOf */
function faces(a, b, H) {
  const dx = b[0] - a[0], dy = b[1] - a[1], r = -40 * Math.hypot(dx, dy);
  for (let i = 0; i < H.length; i += 2) if ((H[i] - a[0]) * dy - (H[i + 1] - a[1]) * dx > r) return true;
  return false;
}
/** the highest land inside a footprint, looked at every 4 m (a hump in the middle of a big block came up through its roof)
 * @param {number[][]} p @param {(x: number, y: number) => number} hz */
function under(p, hz) {
  const X = p.map((q) => q[0]), Y = p.map((q) => q[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  let g = -Infinity;
  for (let y = y0 + 2; y < y1; y += 4) for (let x = x0 + 2; x < x1; x += 4) {
    let o = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) o = !o;
    if (o) g = Math.max(g, hz(x, y));
  }
  return g;
}
/** a flat roof's gray of a roof's color @param {string} c */
const tint = (c) => `#${rgb(c).map((v) => Math.round((v * 0.9 + 0.08) * 255).toString(16).padStart(2, '0')).join('')}`;
/** A roof's upper ring over a footprint, a corner for each of its own: on a square or a long one its ridge, on one with a
 * hollow corner (an L) the same shape further in, k of the way up. @param {number[][]} p @param {number[][]} eave
 * @param {boolean} [gabled] the ridge from end to end @returns {{ q: number[][], k: number } | null} */
function hipped(p, eave, gabled = false) {
  const m = p.length, turn = (/** @type {number} */ i) => { const a = eave[(i + m - 1) % m], b = eave[i], c = eave[(i + 1) % m]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); };
  if (eave.every((_, i) => turn(i) > -0.05)) {
    // along its longest wall: the ridge, half its width short of each end
    let l = 0, ux = 1, uy = 0;
    for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % m], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > l) { l = d; ux = (b[0] - a[0]) / d; uy = (b[1] - a[1]) / d; } }
    const U = p.map(([x, y]) => x * ux + y * uy), W = p.map(([x, y]) => -x * uy + y * ux), u0 = Math.min(...U), u1 = Math.max(...U), w0 = Math.min(...W), w1 = Math.max(...W);
    const cu = (u0 + u1) / 2, cw = (w0 + w1) / 2, r = gabled ? (u1 - u0) / 2 : Math.max(0, (u1 - u0 - (w1 - w0)) / 2);
    return { k: 1, q: U.map((u) => { const a = u1 - u0 < w1 - w0 ? cu : clamp(cu + Math.sign(u - cu) * r, u0, u1); return [a * ux - cw * uy, a * uy + cw * ux]; }) };
  }
  for (const d of [1.8, 1.1, 0.6]) { const q = offset(p, -d); if (q) return { q, k: d / 2.4 }; }
  return null;
}
/** the buildings as one mesh @param {{ blds: number[][] }} osm @param {(x: number, y: number) => number} hz 
 * @param {ArrayLike<number> | null} [way] @param {number} [px] bldSolids'
 * @returns {{ V: Float32Array, I: Uint32Array }} */
export const bldGeom = (osm, hz, way = null, px = Infinity) => meshOf(bldSolids(osm.blds, hz, 0, way, px), false);

/**
 * A lane's line in stretches of equal length: a circle around each (x, y, z, r: four numbers of C), a car's place on it
 * (Traffic.update) and the longest car's reach, and a meter over, inside it.
 * B: a box around every car on it (x0, y0, z0, x1, y1, z1), for what hides it (GroundHide.hidden).
 * far: how far off (m a pixel) the largest car is under a pixel. @param {Lane} ln @param {{ len: number, hgt: number }[]} cars
 */
function stretches(ln, cars) {
  const { q, off } = ln, m = q.L.length, T = q.L[m - 1], n = Math.max(1, Math.round(T / 60)), C = new Float64Array(n * 4), B = new Float64Array(n * 6);
  const len = cars.reduce((a, c) => Math.max(a, c.len), 0), far = cars.reduce((a, c) => Math.max(a, c.len, 3 * c.hgt), 0), top = cars.reduce((a, c) => Math.max(a, c.hgt), 0);
  for (let i = 0, k0 = 0; i < n; i++) {
    const a0 = (T * i) / n - 0.01, a1 = (T * (i + 1)) / n + 0.01;
    while (k0 < m - 2 && q.L[k0 + 1] < a0) k0++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    // (every sample from the one before its start to the one after its end: a car is between two of them, across by the
    // first one's normal)
    for (let k = k0; k < m; k++) {
      for (const j of [k, Math.max(k0, k - 1)]) {
        const x = q.x[k] + q.nx[j] * off, y = q.y[k] + q.ny[j] * off, z = q.z[k];
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
      }
      if (q.L[k] > a1) break;
    }
    C.set([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + len + 1], i * 4);
    B.set([x0 - len - 1, y0 - len - 1, z0, x1 + len + 1, y1 + len + 1, z1 + top], i * 6);
  }
  return { n, C, B, far };
}

const SHAPE = 8;
/** a car's two boxes (Traffic.shape): a coach and its roof, a truck and its cab, a car and its windows
 * @param {{ len: number, wid: number, hgt: number, c: [number, number, number], lorry: boolean, gap?: number }} car @returns {number[]} */
function shapeOf({ len, wid, hgt, c, lorry, gap }) {
  if (gap) return [0, len, wid, 0.6, hgt - 0.5, ...c, 0, len * 0.96, wid * 0.8, hgt - 0.5, hgt, ...mixc(c, [0.55, 0.56, 0.58], 0.7)];
  if (lorry) return [-2, len - 4, wid, 0.5, hgt, ...c, len / 2 - 1.2, 2.4, wid, 0.5, 3.1, ...c.map((v) => v * 0.7)];
  return [0, len, wid, 0.25, 0.85, ...c, -0.3, len * 0.5, wid * 0.88, 0.85, hgt, ...mixc(c, [0.12, 0.14, 0.17], 0.6)];
}

/** numbers a car's box */
export const BOX = 15;
/**
 * Traffic on the highways' lanes: cars and now and then a truck, each a box with a cab, moving at highway speed;
 * where one is at time t is worked out afresh each frame (so a seek or a replay has them where they'd be).
 * @param {Lane[]} lanes
 */
export class Traffic {
  /** @param {Lane[]} lanes */
  constructor(lanes) {
    /** @type {{ lane: Lane, at: number, v: number, len: number, wid: number, hgt: number, c: [number, number, number], lorry: boolean, back?: number, gap?: number }[]} */
    this.cars = [];
    lanes.forEach((ln, li) => {
      const T = ln.q.L[ln.q.L.length - 1];
      if (ln.train) { // a train of 3 to 6 coaches, along the line and gone, then back again a while later
        const nc = 3 + Math.floor(H1(li, 9) * 4), c = rgb(['#c8312b', '#2f5d8a', '#e3e1d8', '#3d6b3f', '#d9a72e'][Math.floor(H1(li, 10) * 5)]);
        const at = H1(li, 11) * (T + 4000), v = 22 + H1(li, 12) * 10;
        for (let j = 0; j < nc; j++) this.cars.push({ lane: ln, at, v, len: 19.5, wid: 2.9, hgt: 3.9, c: j ? c : /** @type {[number, number, number]} */ (c.map((x) => x * 0.82)), lorry: false, back: j * 20.5, gap: 4000 });
        return;
      }
      // a car every 45 m or so on average, bunched (the fast lane busier)
      for (let a = H1(li, 5) * 40; a < T; a += 18 + H1(li * 977 + Math.round(a), 6) * (ln.fast ? 40 : 70)) {
        const r = H1(li * 131 + Math.round(a), 7), lorry = !ln.fast && r < 0.14;
        this.cars.push({ lane: ln, at: a, v: (ln.fast ? 31 : 27) + H1(li, Math.round(a)) * 3 - (lorry ? 4 : 0),
          len: lorry ? 15 : 4.4 + r * 0.8, wid: lorry ? 2.5 : 1.85, hgt: lorry ? 3.8 : 1.45,
          c: lorry ? rgb(['#e9e9e6', '#c9c9c4', '#8d2a22', '#2b4f7a'][Math.floor(r * 28) % 4]) : rgb(CARS[Math.floor(H1(li * 7 + Math.round(a), 8) * CARS.length)]), lorry });
      }
    });
    /** a box's record, BOX numbers each (chaseGL.js VS_CAR): its four corners on the ground (x, y), its foot and top, the
     * way it faces, its color. Most cars are two boxes */
    this.V = new Float32Array(this.cars.length * 2 * BOX);
    /** for each lane, where along it the course goes over it: from, to, ... @type {Map<Lane, number[]>} */ this.under = new Map();
    // each lane's line in stretches of about 60 m, each with a circle around it and its longest car: most of a highway is
    // out of the picture, and a car there needs no more than which stretch it is on (update)
    /** @type {{ n: number, C: Float64Array, B: Float64Array, far: number, at: number }[]} */ this.st = [];
    let ns = 0;
    /** @type {Map<Lane, typeof this.cars>} */ const on = new Map(lanes.map((ln) => [ln, []]));
    for (const c of this.cars) on.get(c.lane)?.push(c);
    for (const ln of lanes) { const s = stretches(ln, on.get(ln) ?? []); this.st.push({ ...s, at: ns }); ns += s.n; }
    /** whether the lens may see any of each stretch (all the lanes'): 2 once the ground in front is known not to hide it */ this.see = new Uint8Array(ns).fill(1);
    /** every stretch's box */ this.box = new Float64Array(ns * 6);
    for (const { B, at } of this.st) this.box.set(B, at * 6);
    /** for each car: where on its lane it starts and how far it goes a second (1: the lane's length), its lane's stretches,
     * the first of them (a train's coach, away at times: none, looked at itself) */
    this.where = new Float64Array(this.cars.length * 4);
    /** for each car's two boxes, along its way from its middle, length, width, foot, top, color: SHAPE numbers each */
    this.shape = Float64Array.from(this.cars.flatMap(shapeOf));
    const of = new Map(lanes.map((ln, i) => [ln, this.st[i]]));
    this.cars.forEach((c, i) => {
      const s = of.get(c.lane), T = c.lane.q.L[c.lane.q.L.length - 1];
      if (s) this.where.set([c.at / T, c.v / T, c.gap ? 0 : s.n, s.at], i * 4);
    });
  }
  /**
   * Where the course goes over each lane, some of it a step: what drives there is under its bridge, not driven through the runners.
   * @param {Lane[]} lanes @param {(x: number, y: number) => boolean} covered whether the course is over a point @returns {Generator<void, void>}
   */
  *underSteps(lanes, covered) {
    let n = 0;
    for (const ln of lanes) {
      const { x, y, nx, ny, L } = ln.q, U = /** @type {number[]} */ ([]);
      for (let k = 0; k + 1 < L.length; k++) for (let a = L[k]; a < L[k + 1]; a++) {
        if (!(++n % 2000)) yield;
        const f = (a - L[k]) / (L[k + 1] - L[k]);
        if (!covered(x[k] + (x[k + 1] - x[k]) * f + nx[k] * ln.off, y[k] + (y[k + 1] - y[k]) * f + ny[k] * ln.off)) continue;
        if (U.length && a - U[U.length - 1] < 3) U[U.length - 1] = a; else U.push(a, a);
      }
      if (U.length) this.under.set(ln, U);
    }
  }
  /**
   * every car's boxes at race time t, into V (how many); a car too far off to cover a pixel (cam: the lens, px: its size in
   * pixels a meter away) is left out, and one the lens can't see (pl: GroundGL.prepFrustum's planes: most of a highway is off
   * to the sides or behind). Nor one on a stretch behind a hill (hide: this frame's; at Crystal half of those on a stretch in the
   * picture). @param {number} t @param {{ x: number, y: number } | null} [cam] @param {number} [px]
   * @param {Float64Array | null} [pl] @param {import('./groundHide.js').GroundHide | null} [hide]
   */
  update(t, cam = null, px = 0, pl = null, hide = null) {
    const V = this.V;
    // (each side's plane's length: a car's middle no further past any than its own length is in view)
    const nl = pl ? Math.hypot(pl[6], pl[7], pl[8]) : 0, nr = pl ? Math.hypot(pl[9], pl[10], pl[11]) : 0;
    // (nothing is made anew here, and no number handed to a function that may box it: 130 KB of garbage a frame)
    let b = 0, o = 0;
    const see = this.see, W = this.where, H = this.shape, cars = this.cars, all = !(cam && px && pl);
    if (all) see.fill(1);
    else for (const { n, C, far, at } of this.st) for (let i = 0; i < n; i++) {
      const x = C[i * 4], y = C[i * 4 + 1], z = C[i * 4 + 2], r = C[i * 4 + 3], dx = x - pl[0], dy = y - pl[1], dz = z - pl[2], ex = x - cam.x, ey = y - cam.y;
      see[at + i] = far * px < Math.sqrt(ex * ex + ey * ey) - r || pl[3] * dx + pl[4] * dy + pl[5] * dz < -r || pl[6] * dx + pl[7] * dy + pl[8] * dz < -r * nl
        || pl[9] * dx + pl[10] * dy + pl[11] * dz < -r * nr ? 0 : 1;
    }
    for (let i = 0; i < cars.length; i++) {
      // (over a thousand cars a frame, a few dozen of them in view)
      const m = W[i * 4 + 2];
      if (m) {
        const u = W[i * 4] + W[i * 4 + 1] * t, k = W[i * 4 + 3] + Math.min(m - 1, Math.floor((u - Math.floor(u)) * m));
        if (!see[k]) continue;
        // (looked at once a frame, and only where there is a car)
        if (hide && see[k] === 1) { if (hide.hidden(this.box, k * 6, 0, 0)) { see[k] = 0; continue; } see[k] = 2; }
      }
      const car = cars[i];
      const q = car.lane.q, T = q.L[q.L.length - 1];
      let a;
      if (car.gap) { // a train's coach: not drawn while the train is away
        a = ((car.at + car.v * t) % (T + car.gap)) - (car.back ?? 0);
        if (a < 10 || a > T - 10) continue;
      } else { a = (car.at + car.v * t) % T; if (a < 0) a += T; }
      const U = this.under.get(car.lane); // (under the course: not drawn)
      if (U) {
        const h = car.len / 2;
        let in0 = false;
        for (let k = 0; k < U.length; k += 2) if (a > U[k] - h && a < U[k + 1] + h) in0 = true;
        if (in0) continue;
      }
      // the sample it's on (the line is every 2 m)
      let k = Math.min(q.L.length - 2, Math.floor((a / T) * (q.L.length - 1)));
      while (k > 0 && q.L[k] > a) k--;
      while (k < q.L.length - 2 && q.L[k + 1] < a) k++;
      const g = (a - q.L[k]) / ((q.L[k + 1] - q.L[k]) || 1), f = Math.min(1, Math.max(0, g));
      const nx = q.nx[k], ny = q.ny[k], fx = ny, fy = -nx; // (along the way: the left normal turned right)
      const x = q.x[k] + (q.x[k + 1] - q.x[k]) * f + nx * car.lane.off, y = q.y[k] + (q.y[k + 1] - q.y[k]) * f + ny * car.lane.off;
      const z = q.z[k] + (q.z[k + 1] - q.z[k]) * f;
      if (cam && px) { // (under a pixel: specks)
        const ex = x - cam.x, ey = y - cam.y;
        if (Math.max(car.len, 3 * car.hgt) * px < Math.sqrt(ex * ex + ey * ey)) continue;
      }
      if (pl) {
        const dx = x - pl[0], dy = y - pl[1], dz = z - pl[2], r = car.len;
        if (pl[3] * dx + pl[4] * dy + pl[5] * dz < -r || pl[6] * dx + pl[7] * dy + pl[8] * dz < -r * nl
          || pl[9] * dx + pl[10] * dy + pl[11] * dz < -r * nr) continue;
      }
      for (let j = i * 2 * SHAPE, e = j + 2 * SHAPE; j < e; j += SHAPE) {
        const bx = x + fx * H[j], by = y + fy * H[j], hl = H[j + 1] / 2, hw = H[j + 2] / 2, lx = -fy, ly = fx;
        V[o] = bx - fx * hl - lx * hw; V[o + 1] = by - fy * hl - ly * hw; V[o + 2] = bx + fx * hl - lx * hw; V[o + 3] = by + fy * hl - ly * hw;
        V[o + 4] = bx + fx * hl + lx * hw; V[o + 5] = by + fy * hl + ly * hw; V[o + 6] = bx - fx * hl + lx * hw; V[o + 7] = by - fy * hl + ly * hw;
        V[o + 8] = z + H[j + 3]; V[o + 9] = z + H[j + 4]; V[o + 10] = fx; V[o + 11] = fy; V[o + 12] = H[j + 5]; V[o + 13] = H[j + 6]; V[o + 14] = H[j + 7];
        o += BOX; b++;
      }
    }
    return b;
  }
}

/** @param {number[]} a @param {number[]} b @param {number} k */
const mixc = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
