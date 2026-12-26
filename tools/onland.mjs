// How the roads, paths, lots and tracks of every cross country course lie on the ground as it is drawn: how much of each is
// under it (the ground comes up through it in jagged patches) or up in the air over it.
//   node tools/onland.mjs [course ...] [--json FILE]
// Every half meter over each: the lowest and highest it is over the ground (m), the share of it under the ground by more
// than 1 cm and over it by more than 5, and how many triangles it takes. Leaves 1 when any course has some of either.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OPEN, viewOf } from './structures.mjs';
import { GroundGL, landOf } from '../js/render/chaseGL.js';
import { osmGeom } from '../js/render/buildJobs.js';
import { liftBy, wayOf } from '../js/render/drape.js';
import { drive, meshZ } from '../js/render/ground.js';
import { lidarOf } from '../js/render/lidar.js';
import { tracksOf } from '../js/render/xcTracks.js';

const UNDER = 0.01, STEP = 0.5, ROAD = 0.68, LINE = 0.3, HID = 0.025; // (650 m from the course, and 270; what the margin the course is drawn with hides)
/** @typedef {{ lo: number, hi: number, n: number, under: number, over: number, tris: number, at?: number[] }} Lie at: where it is worst */

/** the ground as drawn: the one ground's mesh, and the venue's land past it @param {any} v @returns {(x: number, y: number) => number} */
export function drawnOf(v) {
  const G = v.gnd, T = v.terrain, m = 60;
  if (!T) return (x, y) => meshZ(G, x, y);
  const Z = new Float32Array((T.nx + 1) * (T.ny + 1)), land = landOf(v);
  for (let j = 0; j <= T.ny; j++) for (let i = 0; i <= T.nx; i++) Z[j * (T.nx + 1) + i] = land(T.x0 + i * T.C, T.y0 + j * T.C);
  const L = { x0: T.x0, y0: T.y0, C: T.C, nx: T.nx, ny: T.ny, Z };
  return (x, y) => (x >= G.x0 + m && x <= G.x0 + G.nx * G.C - m && y >= G.y0 + m && y <= G.y0 + G.ny * G.C - m ? meshZ(G, x, y) : meshZ(/** @type {any} */ (L), x, y));
}

/** how a mesh lies on the ground @param {ArrayLike<number>} V @param {ArrayLike<number>} I @param {(x: number, y: number) => number} land
 * @param {(x: number, y: number) => number} most how far over it is far
 * @param {number} [far] only what is laid over it by less than this (most): what is near enough to be drawn
 * @param {number} [under] how far under it is far @returns {Lie} */
// eslint-disable-next-line max-params -- each as it says
export function lie(V, I, land, most, far = Infinity, under = UNDER) {
  /** @type {Lie} */ const r = { lo: 0, hi: 0, n: 0, under: 0, over: 0, tris: I.length / 3 };
  for (let k = 0; k < I.length; k += 3) {
    const [a, b, c] = [I[k] * 13, I[k + 1] * 13, I[k + 2] * 13], ax = V[a], ay = V[a + 1], bx = V[b], by = V[b + 1], cx = V[c], cy = V[c + 1];
    const D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(D) < 0.01 * Math.max(Math.hypot(bx - ax, by - ay), Math.hypot(cx - ax, cy - ay), Math.hypot(bx - cx, by - cy))) continue; // (upright: a rail; or under a centimeter wide)
    const see = (/** @type {number} */ x, /** @type {number} */ y) => {
      const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D, t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D;
      if (s < 0 || t < 0 || s + t > 1) return;
      const m = most(x, y);
      if (m > far) return;
      const d = V[a + 2] + (V[b + 2] - V[a + 2]) * s + (V[c + 2] - V[a + 2]) * t - land(x, y);
      r.n++;
      if (d < -under) r.under++;
      if (d > m) r.over++;
      if (d < r.lo || d > r.hi) { if (Math.abs(d) > Math.max(-r.lo, r.hi)) r.at = [Math.round(x), Math.round(y)]; r.lo = Math.min(r.lo, d); r.hi = Math.max(r.hi, d); }
    };
    for (let x = Math.ceil(Math.min(ax, bx, cx) / STEP) * STEP; x <= Math.max(ax, bx, cx); x += STEP) {
      for (let y = Math.ceil(Math.min(ay, by, cy) / STEP) * STEP; y <= Math.max(ay, by, cy); y += STEP) see(x, y);
    }
  }
  return r;
}

/** each kind of flat thing on a view's course, as its mesh @param {any} v @returns {Record<string, { V: ArrayLike<number>, I: ArrayLike<number> }>} */
export function flatsOf(v) {
  const G = v.gnd, osm = lidarOf(v.sc.course.id)?.osm, tex = /** @type {any} */ ([]);
  /** @type {any} */ const gl = Object.assign(Object.create(GroundGL.prototype), { v, land: landOf(v), fieldColor: () => [0.3, 0.4, 0.2], // eslint-disable-next-line require-yield
    meshSteps: function* (/** @type {any} */ V, /** @type {any} */ I) { return { V, I }; } });
  /** @type {Record<string, any>} */ const out = {};
  if (osm) {
    // (bridges apart: they are up in the air to be)
    const roads = (v.roads ?? osm.roads).filter((/** @type {any[]} */ r) => !(r[2] & 2)), rails = (osm.rails ?? []).filter((/** @type {any[]} */ r) => !(r[0] & 2));
    const g = drive(osmGeom({ ...osm, roads, rails, blds: [], water: [] }, G, wayOf(v)));
    // (a racetrack's rails, upright, aren't looked at: they have no share of the ground)
    out.road = g.R.road; out.lines = g.R.paint;
  }
  for (const over of [false, true]) { const m = drive(gl.layMesh(over, tex)); if (m) out[over ? 'over' : 'paving'] = m; }
  for (const o of tracksOf(v)) out.track = drive(gl.ovalMesh(o, tex));
  out.course = drive(gl.courseMesh(tex));
  return out;
}

/** how all of it lies @param {any} v */
export function lies(v) {
  const land = drawnOf(v), lift = liftBy(wayOf(v), 0.04), most = (/** @type {number} */ x, /** @type {number} */ y) => lift(x, y) * 2 + 0.03;
  return Object.fromEntries(Object.entries(flatsOf(v)).filter(([, m]) => m.I.length).map(([k, m]) => [k, lie(m.V, m.I, land, most, k === 'road' ? ROAD : k === 'lines' ? LINE : Infinity, k === 'course' ? HID : UNDER)]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const A = process.argv.slice(2), jf = A.includes('--json') ? A[A.indexOf('--json') + 1] : null, ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--json');
  /** @type {Record<string, any>} */ const res = {};
  let bad = 0;
  for (const c of OPEN) {
    if (ids.length && !ids.includes(c.id)) continue;
    const L = res[c.id] = lies(await viewOf(c, { teams: 8 }));
    const s = Object.entries(L).map(([k, r]) => `${k} ${r.lo.toFixed(2)}/+${r.hi.toFixed(2)} m, ${((100 * r.under) / r.n).toFixed(1)}% under, ${((100 * r.over) / r.n).toFixed(1)}% in the air, ${r.tris} tris`);
    if (Object.values(L).some((r) => r.under || r.over)) bad++;
    console.log(`${c.id}: ${s.join('; ') || 'none'}`);
  }
  console.log(`${Object.keys(res).length} courses, ${bad} with some of it off the ground`);
  if (jf) writeFileSync(jf, JSON.stringify(res));
  process.exitCode = bad ? 1 : 0;
}
