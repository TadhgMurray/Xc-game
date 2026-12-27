// Every fault of the bridges by the cross country courses: what the game draws (the roads and railways of js/data/osm on a bridge)
// against the real ones within 500 m of each course (tools/lidar/bridges.json, from the map: tools/lidar/bridgemap.py).
//   node tools/bridges.mjs [course ...] [--all] [--json FILE]     (the 60 worst, or all; --ways FILE: for bridgemap.py)
// missing    a real one that isn't drawn
// unclear    one that isn't, left out on purpose: the map has nothing under it, or no way on from it
// ghost      one drawn where the map has none any more
// flat       one the land doesn't show: its deck would lie on the ground all the way, so it is drawn as plain road there (chaseRoads.js flat)
// grounded   a real one, over something, laid on the ground (clearRoads, structures.js: it would stand in the course's way)
// low        its deck is too near what passes under it (a road 4.2 m, a railway 5, water 0.6)
// end        an end that comes down on nothing: no road, path or railway goes on from it
// width      half as wide again as the real one, or two thirds of it
// Worst first: how bad a fault of its kind looks, by how big the bridge is, over how far it is from the runners.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPEN, viewOf } from './structures.mjs';
import { buildPlan } from '../js/sim/plan.js';
import { Track } from '../js/sim/track.js';
import { startOf } from '../js/sim/startWidth.js';
import { raceDistance } from '../js/data/courses.js';
import { ROUTES } from '../js/data/routes.js';
import { routed } from '../js/sim/route.js';
import { lidarOf } from '../js/render/lidar.js';
import { landOf } from '../js/render/chaseGL.js';
import { archOver, bridgeEnds, inWater, toBanks } from '../js/render/chaseRoads.js';
import { clearBy, wayOf } from '../js/render/drape.js';

/** @typedef {{ sub: string, cls: string, lvl: number, len: number, w: number, wd: number | null, d: number, over: string[], on: [boolean, boolean], id: string, name: string | null, pts: number[][], app: number[][][] }} Real */
/** @typedef {{ course: string, what: string, kind: string, name: string, x: number, y: number, at: number, off: number, len: number, more: string, bad: number }} Fault */
export const REAL = /** @type {Record<string, Real[]>} */ (JSON.parse(readFileSync(new URL('./lidar/bridges.json', import.meta.url), 'utf8')));
const HOW = /** @type {Record<string, number>} */ ({ missing: 1, unclear: 0.2, ghost: 1, flat: 1.4, grounded: 0.8, low: 0.9, end: 1.2, width: 0.4 });

const DIVS = /** @type {const} */ (['hsB', 'colM', 'colW']);
/** points every 2 m along [x, y, x, y, ...] @param {number[]} xy */
function every2(xy) {
  /** @type {number[][]} */ const o = [];
  for (let k = 0; k + 3 < xy.length; k += 2) {
    const n = Math.max(1, Math.round(Math.hypot(xy[k + 2] - xy[k], xy[k + 3] - xy[k + 1]) / 2));
    for (let i = 0; i < n; i++) o.push([xy[k] + ((xy[k + 2] - xy[k]) * i) / n, xy[k + 1] + ((xy[k + 3] - xy[k + 1]) * i) / n]);
  }
  o.push([xy[xy.length - 2], xy[xy.length - 1]]);
  return o;
}
/** how far from a point to a line of points @param {number[][]} L @param {number} x @param {number} y */
const away = (L, x, y) => { let r = Infinity; for (const [a, b] of L) r = Math.min(r, (a - x) ** 2 + (b - y) ** 2); return Math.sqrt(r); };

/** @param {any} v a view (viewOf) @returns {Fault[]} */
export function faultsOf(v) {
  const id = v.sc.course.id, map = lidarOf(id)?.osm, land = landOf(v), osm = map && toBanks(map, land, clearBy(wayOf(v))), // (its bridges as they are drawn)
     { X, Y, TX, TY, hwL, lap } = v;
  /** @type {Fault[]} */ const out = [];
  if (!osm) return out;
  /** the race meter nearest a line of points, and how far past the course's edge it is @param {number[][]} L */
  const by = (L) => { let b = Infinity, s = 0; for (let p = 0; p < lap; p += 2) for (const [x, y] of L) { const d = Math.hypot(X[p] - x, Y[p] - y) - hwL[p]; if (d < b) { b = d; s = p; } } return [s, Math.max(0, b)]; };
  /** @param {string} what @param {number[][]} L @param {{ kind: string, name?: string | null, more?: string, w: number }} o */
  const put = (what, L, o) => {
    const [at, off] = by(L), len = Math.hypot(L[0][0] - L[L.length - 1][0], L[0][1] - L[L.length - 1][1]), [x, y] = L[L.length >> 1];
    if (off > 500) return;
    // (twice as bad where the runners see it: ahead of some stretch of the course within 250 m, 35 degrees of its way or less)
    let seen = false; for (let p = 0; p < lap && !seen; p += 6) { const dx = x - X[p], dy = y - Y[p], d = Math.hypot(dx, dy); if (d < 250 && (dx * TX[p] + dy * TY[p]) / (d || 1) > 0.82) seen = true; }
    out.push({ course: id, what, kind: o.kind, name: o.name ?? '', x: Math.round(x), y: Math.round(y), at, off: Math.round(off), len: Math.round(len), more: o.more ?? '',
      bad: (HOW[what] * (seen ? 2 : 1) * Math.sqrt(Math.max(4, Math.min(60, len)) * Math.min(12, o.w))) / (12 + off) * 10 });
  };
  const ways = [...osm.roads.map((r) => ({ on: !!(r[2] & 2), xy: r.slice(3), kind: String(r[0]), w: Number(r[1]) })), ...(osm.rails ?? []).map((r) => ({ on: !!(r[0] & 2), xy: r.slice(1), kind: 'rail', w: 4 }))];
  const roads = v.roads ?? osm.roads, laid = new Set(); // (laid on the ground by clearRoads)
  /** @type {Set<string>} */ const had = new Set(roads.filter((/** @type {any[]} */ r) => (r[2] & 2) || r[0] === 'u').map((/** @type {any[]} */ r) => r.slice(3).join()));
  map?.roads.forEach((r, i) => {
    if (!(r[2] & 2) || had.has(r.slice(3).join())) return;
    const L = every2(r.slice(3)); // (or it stops at the course's edge)
    if (!roads.some((/** @type {any[]} */ q) => { if (q[0] !== 'f' || r[0] !== 'f') return false; const M = every2(q.slice(3)); return M.every(([x, y]) => away(L, x, y) < 1.2); })) laid.add(i);
  });
  // (the footbridges: each as it is drawn, laid as a path, or the course's own planks, clearRoads)
  const E = bridgeEnds(ways, land), tips = new Map(), key = (/** @type {number} */ x, /** @type {number} */ y) => `${Math.round(x)}|${Math.round(y)}`;
  for (const w of ways) for (const k of [key(w.xy[0], w.xy[1]), key(w.xy[w.xy.length - 2], w.xy[w.xy.length - 1])]) tips.set(k, (tips.get(k) ?? 0) + 1);
  const real = (REAL[id] ?? []).map((b) => ({ b, L: every2(b.pts.flat()), used: false }));
  ways.forEach((w, i) => {
    if (!w.on) return;
    const L = every2(w.xy);
    if (by(L)[1] > 480) return;
    const e = /** @type {{ z: [number, number], land: [boolean, boolean] }} */ (E[i]), m = L.length - 1, ov = new Set();
    let hit = null;
    for (const r of real) if ((r.b.sub === 'rail') === (w.kind === 'rail')) {
      const [px, py] = r.L[r.L.length >> 1];
      if (away(L, px, py) < 3.5) { r.used = true; hit = r; for (const o of r.b.over) ov.add(o); }
    }
    const o = { kind: w.kind, name: hit?.b.name, w: w.w };
    if (!hit) { put('ghost', L, o); return; }
    if (laid.has(i)) { put('grounded', L, { ...o, more: [...ov].join(' ') }); return; }
    // how high its deck is over the ground, at the highest
    let up = 0; const over = () => { for (let k = 0; k <= m; k++) up = Math.max(up, e.z[0] + ((e.z[1] - e.z[0]) * k) / (m || 1) + (4 * rise * k * (m - k)) / (m || 1) ** 2 - land(L[k][0], L[k][1])); };
    let rise = 0; over(); if (up >= 0.9) { rise = archOver(ways, i, e, land); over(); } // (chaseRoads.js roadGeom)
    if (w.kind === 'f') return; // (as high as it should be, and down to the ground at its ends: structures.test.js)
    const s = [...ov], wet = L.some(([x, y]) => inWater(osm.water ?? [], x, y, w.w / 2 + 6)), need = s.some((q) => q.startsWith('rail')) ? 5 : s.some((q) => /^road:(?!foot|path|cycle|steps|track|service)/.test(q)) ? 4.2 : s.some((q) => q.startsWith('road')) ? 2.4 : 0.6;
    if (up < 0.6 && up < need && !wet) put('flat', L, { ...o, more: `${up.toFixed(1)} m up; over ${s.join(' ') || 'nothing on the map'}` });
    else if (up < need - 0.3 && need > 1) put('low', L, { ...o, more: `${up.toFixed(1)} m up, ${need} needed; over ${s.join(' ')}` });
    for (const k of [0, 1]) { const [x, y] = k ? L[m] : L[0]; if ((tips.get(key(x, y)) ?? 0) < 2 && !ways.some((q, j) => j !== i && away(every2(q.xy), x, y) < 3)) put('end', [[x, y], [x, y]], o); }
    if (hit.b.wd && w.kind !== 'rail' && (w.w > hit.b.wd * 1.5 || w.w < hit.b.wd * 0.5)) put('width', L, { ...o, more: `${w.w} m, really ${hit.b.wd}` });
  });
    const wide = ways.filter((w) => w.on && w.kind !== 'f' && w.kind !== 'rail').map((w) => ({ L: every2(w.xy), w: w.w }));
  for (const r of real) if (!r.used) {
    // (a sidewalk on a road's bridge is that bridge)
    if (r.L.filter(([x, y]) => wide.some((q) => away(q.L, x, y) < q.w / 2 + 5)).length > r.L.length * 0.6) continue;
    put(r.b.over.length && r.b.app.every((q) => q.length > 1) ? 'missing' : 'unclear', r.L, { kind: r.b.cls, name: r.b.name, w: r.b.w, more: `over ${r.b.over.join(' ') || 'nothing on the map'}` });
  }
  return out;
}

/** each course's line, a point every 4 m, and the way run, as wide as its widest start, with room for its edge (for bridgemap.py) @param {string} file */
async function ways(file) {
  /** @type {Record<string, any>} */ const o = {};
  for (const c of OPEN) {
    const v = await viewOf(c, { teams: 2 }), l = v.link;
    /** @type {[number[][], number, number?][]} */ const runs = [], /** @type {number[][]} */ P = [], /** @type {Map<string, number>} */ had = new Map();
    for (let p = 0; p < v.lap; p += 4) P.push([v.X[p], v.Y[p]]);
    /** @param {{ X: ArrayLike<number>, Y: ArrayLike<number>, hw: ArrayLike<number>, n: number }} w @param {number} [D] */
    const add = ({ X, Y, hw, n }, D) => {
      for (let p = 0; p + 4 < n; p += 4) {
        const q = [0, 1, 2, 3, 4].map((i) => [+X[p + i].toFixed(1), +Y[p + i].toFixed(1)]), h = Math.max(...[0, 1, 2, 3, 4].map((i) => hw[p + i]));
        const wd = +Math.max(4.9, h + 1).toFixed(1), k = `${q[0].map(Math.round).join()},${q[4].map(Math.round).join()}${wd > 6.1 ? `@${D}` : ''}`;
        if (Math.hypot(q[0][0] - q[4][0], q[0][1] - q[4][1]) < 7 && !((had.get(k) ?? 0) >= wd)) { had.set(k, wd); runs.push(wd > 6.1 && D ? [q, wd, D] : [q, wd]); } // (once, where races share it; a wide start or finish: whose)
      }
    };
    for (const D of new Set([c.lap ?? 5000, ...DIVS.map((d) => raceDistance(c, d)), ...Object.keys(ROUTES[c.id]?.races ?? {}).map(Number)])) {
      const r = routed(c, D), p = buildPlan(r, new Track(r, D, { startWidth: startOf(220) }));
      add({ X: p.X, Y: p.Y, hw: p.hwL, n: p.X.length }, D);
    }
    add({ X: v.X, Y: v.Y, hw: v.hwL, n: v.lap });
    if (l) add({ X: l.X, Y: l.Y, hw: l.hw, n: l.m });
    const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
    o[c.id] = { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], P, runs };
  }
  writeFileSync(file, JSON.stringify(o));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wi = process.argv.indexOf('--ways');
  if (wi > 0) { await ways(process.argv[wi + 1]); process.exit(0); }
  const args = process.argv.slice(2), ji = args.indexOf('--json'), json = ji >= 0 ? args.splice(ji, 2)[1] : '', all = args.includes('--all'), ids = args.filter((a) => !a.startsWith('--'));
  /** @type {Fault[]} */ const F = [];
  for (const c of OPEN) if (!ids.length || ids.includes(c.id)) F.push(...faultsOf(await viewOf(c, { teams: 8 })));
  F.sort((a, b) => b.bad - a.bad);
  for (const f of all ? F : F.slice(0, 60)) console.log(`${f.bad.toFixed(1).padStart(5)} ${f.course.padEnd(13)} ${f.what.padEnd(8)} ${f.kind.padEnd(12)} ${String(f.len).padStart(4)} m long, ${String(f.off).padStart(3)} m off at ${f.at} (${f.x}, ${f.y}) ${f.name} ${f.more}`);
  /** @type {Record<string, number[]>} */ const N = {};
  for (const f of F) { const n = (N[f.what] ??= [0, 0, 0]); n[0]++; if (f.off < 100) n[1]++; if (f.off < 30) n[2]++; }
  console.log('\nfault      all  within 100 m  within 30 m'); for (const [k, n] of Object.entries(N)) console.log(k.padEnd(9), ...n.map((q) => String(q).padStart(5)));
  if (json) writeFileSync(json, JSON.stringify(F, null, 1));
  process.exit(0);
}
