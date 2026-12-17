// Checks every cross-country course's ground in the behind view, without drawing anything:
//   node tools/groundcheck.mjs [course ...] [--old] [--json]
// For each course:
//   meet  where two stretches of the course lie over each other (a crossing, a start and finish on one straight,
//         legs side by side), how far apart in height their two surfaces are drawn at the same spot (m): should be 0
//   shape how far the drawn course strays from its profile (m, exaggerated as drawn): the hills kept
//   kink  the sharpest bend in the drawn course's height along it (change of grade per meter): no creases, none
//         sharper than the profile's own
//   wild  how far the ground anywhere strays outside the course's own range of heights (m): 0
//   ms    how long the ground takes to build
//   tuft  the grass tuft (stone, leaf) drawn furthest off the ground drawn under it, the camera behind a runner every
//         40 m round the course (m at its distance, + above the ground, - sunk into it): 0 (details())
//   edge  how far off the ground under it anything standing at the course's edge or beside it stands (m): 0
// --old: as drawn without the shared ground (each stretch on its own profile), to compare.
// Exits 1 if any course fails: meet over 0.05 m, a kink over 0.05 that is also sharper than the profile's own,
// wild over 2 m, or a tuft or edge over 0.05 m.
import { RNG } from '../js/util.js';
import { COURSES, raceDistance } from '../js/data/courses.js';
import { Race } from '../js/sim/race.js';
import { elevAtLap } from '../js/sim/track.js';
import { makeField, scoringFor } from '../js/game/fields.js';
import { ChaseView, EX } from '../js/render/chase.js';
import { demOf } from '../js/render/aerialTerrain.js';
import { chasePlan } from '../js/render/chasePlan.js';
import { setBend, setStretch, meshZ } from '../js/render/ground.js';
import { ChaseScenery } from '../js/render/chaseScenery.js';

const args = process.argv.slice(2), old = args.includes('--old'), json = args.includes('--json');
const bi = args.indexOf('--bend');
if (bi >= 0) setBend(Number(args.splice(bi, 2)[1]));
const mi = args.indexOf('--stretch');
if (mi >= 0) setStretch(Number(args.splice(mi, 2)[1]));
const ids = args.filter((a) => !a.startsWith('--'));
const courses = COURSES.filter((c) => !c.track && !c.indoor && (!ids.length || ids.includes(c.id)));

/** a behind view of `course` with its plan and (unless --old) its ground, nothing drawn @param {any} course */
export function viewOf(course, withGround = true) {
  const f = makeField(new RNG(7), { divKey: 'hsB', nTeams: 6 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('college'), seed: 7, weather: false });
  const cv = /** @type {any} */ (Object.create(ChaseView.prototype));
  cv.sc = { race, track: race.track, course, theme: course.theme, treeKinds: [course.theme.trees], timeScale: 1 };
  Object.assign(cv, chasePlan(race.plan, !!course.exact), { geom: null, indoor: false });
  const tr = race.track, lap = tr.lap;
  let ms = 0;
  if (withGround) {
    const t0 = performance.now();
    cv.buildGround((/** @type {number} */ p) => { const i = Math.round((((p - tr.offset) % lap) + lap) % lap); return i <= tr.D ? tr.elev[i] : elevAtLap(course, p); });
    ms = performance.now() - t0;
  }
  return { cv, tr, ms };
}

/** @param {any} course */
export function check(course) {
  const { cv, tr, ms } = viewOf(course, !old), D = tr.D, lap = cv.lap;
  // the course's surface, a point every meter along and across, in cells of a meter
  const CELL = 1, grid = new Map(), pts = [];
  for (let s = 0; s < D; s += 1) {
    const a = cv.at(s), z = cv.z(s), hw = cv.hw(s), p = cv.lapPos(s);
    for (let o = -hw; o <= hw + 1e-6; o += 1) {
      const [x, y] = cv.side(a, o), h = z + cv.bank(s, o), k = pts.length;
      pts.push([s, p, x, y, h]);
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      let c = grid.get(key); if (!c) grid.set(key, (c = [])); c.push(k);
    }
  }
  let worst = 0, sum = 0, n = 0, bad = 0;
  /** @type {Map<string, number[]>} */ const spots = new Map();
  for (const [s, p, x, y, h] of pts) {
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const k of grid.get(`${gx + u},${gy + v}`) ?? []) {
      let [s2, p2, x2, y2] = pts[k];
      if (s2 <= s) continue;
      const gap = Math.abs(p - p2), lg = Math.min(gap, lap - gap);
      if (lg < 60 || Math.hypot(x - x2, y - y2) > 1) continue; // the same stretch, or not the same spot
      // the other stretch's surface exactly under this point: where along it and how far across it lies
      let sb = s2;
      for (let it = 0; it < 3; it++) { const b = cv.at(sb); sb += (x - b.x) * b.tx + (y - b.y) * b.ty; }
      const b = cv.at(sb), ob = (x - b.x) * b.ty - (y - b.y) * b.tx;
      if (Math.abs(ob) > cv.hw(sb) || sb < 0 || sb >= D) continue;
      const [xb, yb] = cv.side(b, ob);
      if (Math.hypot(xb - x, yb - y) > 0.05) continue; // (squeezed on a tight bend: not this spot)
      const dz = Math.abs(h - (cv.z(sb) + cv.bank(sb, ob)));
      sum += dz; n++; if (dz > 0.05) bad++;
      if (dz > worst) worst = dz;
      s2 = sb;
      const key = `${Math.round(s / 50) * 50}&${Math.round(s2 / 50) * 50}`, w = spots.get(key);
      if (!w || dz > w[2]) spots.set(key, [s, s2, dz]);
    }
  }
  let shape = 0, kink = 0, kinkAt = 0, own = 0, prevG = null, prevP = null;
  for (let s = 0; s < D - 1; s += 1) {
    shape = Math.max(shape, Math.abs(cv.z(s) - tr.elevAt(s) * EX));
    const g = cv.z(s + 1) - cv.z(s), gp = (tr.elevAt(s + 1) - tr.elevAt(s)) * EX;
    // (not around a hairpin, a turn of a radian in 6 m: the course turns back on itself across the slope of the ground)
    const h0 = cv.at(Math.max(0, s - 3)), h1 = cv.at(s + 3), turn = Math.acos(Math.max(-1, Math.min(1, h0.tx * h1.tx + h0.ty * h1.ty)));
    if (prevG != null && turn < 1 && Math.abs(g - prevG) > kink) { kink = Math.abs(g - prevG); kinkAt = s; }
    if (prevP != null) own = Math.max(own, Math.abs(gp - prevP));
    prevG = g; prevP = gp;
  }
  // the ground off the course stays within the course's own heights (over the real land, where the venue has it)
  let wild = 0;
  if (cv.gnd) {
    const G = cv.gnd, dem = demOf(course.id, cv.placed), b = (/** @type {number} */ x, /** @type {number} */ y) => (dem ? dem(x, y) : 0);
    let lo = Infinity, hi = -Infinity;
    for (let p = 0; p < lap; p++) { const r = cv.zc[p] - b(cv.X[p], cv.Y[p]); lo = Math.min(lo, r); hi = Math.max(hi, r); }
    for (let j = 0; j <= G.ny; j += 2) for (let i = 0; i <= G.nx; i += 2) {
      const r = G.Z[j * (G.nx + 1) + i] - b(G.x0 + i * G.C, G.y0 + j * G.C);
      wild = Math.max(wild, lo - r, r - hi);
    }
  }
  const top = [...spots.values()].sort((a, b) => b[2] - a[2]).slice(0, 3).map(([a, b, d]) => `s${Math.round(a)}&${Math.round(b)}:${d.toFixed(2)}`);
  return { id: course.id, meet: worst, meanMeet: n ? sum / n : 0, overlaps: n, bad, shape, kink, kinkAt, own, wild, ms, top };
}

/**
 * What lies and stands on the ground near the lens, against the ground drawn under it, the camera behind a runner every
 * `step` meters round the course: each grass tuft, stone and leaf (drawn over the 3D picture, ChaseScenery.tufts) where
 * it lands on the picture, and the ground's own point there (the one ground's mesh, as chaseGL.js draws it), the
 * difference in meters at its distance (+: standing in the air above the ground, -: sunk into it); and the stakes,
 * rope, fans, barriers and arches standing at the course's edge (ChaseView.edge) against the mesh under them.
 * @param {any} course @param {number} [step]
 */
export function details(course, step = 40) {
  const { cv, tr } = viewOf(course), D = tr.D, G = cv.gnd, W = 1280, Hv = 548;
  if (!G) return { id: course.id, n: 0, worst: 0, worstAt: '', edge: 0, mean: 0 };
  // (nothing drawn: the paths and the picture only take what's put on them)
  const g = /** @type {any} */ (globalThis);
  g.Path2D ??= class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} ellipse() {} };
  const ctx = /** @type {any} */ (new Proxy({}, { get: (_o, k) => (k === 'getTransform' ? () => ({ a: 1 }) : () => {}), set: () => true }));
  Object.assign(cv.sc, { W, H: 720, insetBottom: 720 - Hv });
  const scn = /** @type {any} */ (Object.create(ChaseScenery.prototype));
  Object.assign(scn, { cv, sc: cv.sc, th: course.theme, real: false, aerial: null });
  cv.scn = scn; cv.scrub = null;
  let worst = 0, worstAt = '', n = 0, sum = 0, cam = 0;
  scn.probe = (/** @type {number} */ s, /** @type {number} */ off, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ k) => {
    const [wx, wy] = cv.side(cv.at(s), off), p = cv.proj(wx, wy, meshZ(G, wx, wy));
    if (!p || p.d < 2) return; // (right at the lens: below the picture)
    const dz = (p.y - y) / k; // meters above the ground drawn there
    n++; sum += Math.abs(dz);
    if (Math.abs(dz) > Math.abs(worst)) { worst = dz; worstAt = `cam ${cam} s ${s.toFixed(1)} off ${off.toFixed(1)}`; }
  };
  for (cam = 20; cam < D - 10; cam += step) {
    cv.sc.follow = { s: cam, l: cv.hw(cam) };
    cv.lastF = null; cv.setCamera(0); cv.lens(W, Hv);
    scn.tufts(ctx, () => Hv);
  }
  // what stands at the course's edge, and beside it
  let edge = 0;
  for (let s = 0; s < D; s += 1) {
    const q = { a: cv.at(s), z: cv.z(s), s }, hw = cv.hw(s);
    for (const o of [hw, hw + 0.2, hw + 0.7, hw + 1.2, hw + 2.5, hw + 4]) for (const sd of [-1, 1]) {
      const [x, y, z] = cv.edge(q, sd * o);
      edge = Math.max(edge, Math.abs(z - meshZ(G, x, y)));
    }
  }
  return { id: course.id, n, worst, worstAt, mean: n ? sum / n : 0, edge };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
const out = [];
let fail = false;
for (const c of isMain ? courses : []) {
  const r = check(c);
  out.push(r);
  const d = old ? null : details(c);
  Object.assign(r, d ? { tuft: d.worst, tuftAt: d.worstAt, edge: d.edge } : {});
  const ok = r.meet <= 0.05 && r.kink <= Math.max(0.05, r.own * 1.1) && r.wild <= 2 && (!d || (Math.abs(d.worst) <= 0.05 && d.edge <= 0.05));
  if (!ok) fail = true;
  if (!json) console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.id.padEnd(11)} meet ${r.meet.toFixed(2)} (mean ${r.meanMeet.toFixed(3)}, ${r.bad}/${r.overlaps} over 5 cm)  shape ${r.shape.toFixed(2)}  kink ${r.kink.toFixed(3)} (profile ${r.own.toFixed(3)})  wild ${r.wild.toFixed(1)}${d ? `  tuft ${d.worst.toFixed(2)}  edge ${d.edge.toFixed(2)}` : ''}  ${Math.round(r.ms)} ms  ${r.top.join(' ')}`);
}
if (json && isMain) console.log(JSON.stringify(out));
if (isMain) process.exitCode = fail ? 1 : 0;
