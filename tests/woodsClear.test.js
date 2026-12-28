// Nothing that grows stands on the course: no trunk, no bush, no brush, on any of the real routes a measured course has. A route drawn again
// goes where trees were measured, so each is looked at as it is now.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { brushOf, lidarOf } from '../js/render/lidar.js';
import { raceDistance } from '../js/data/courses.js';
import { PN, guessBrush, plantUnder, treesFlat } from '../js/render/undergrowth.js';

/** how far a point is past the course's edge (m; 99: far off) @param {any} w */
function edgeTo(w) {
  const G = 24, grid = new Map(), key = (/** @type {number} */ a, /** @type {number} */ b) => (a + 4096) * 8192 + b + 4096;
  for (let p = 0; p < w.n; p++) { const k = key(Math.floor(w.X[p] / G), Math.floor(w.Y[p] / G)), c = grid.get(k); if (c) c.push(p); else grid.set(k, [p]); }
  return (/** @type {number} */ x, /** @type {number} */ y) => {
    let d = 99;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of grid.get(key(Math.floor(x / G) + a, Math.floor(y / G) + b)) ?? []) d = Math.min(d, Math.hypot(w.X[p] - x, w.Y[p] - y) - w.hwL[p]);
    return d;
  };
}
// (the game measures from every third meter of the course, so on a bend it is up to half a meter out: the limits here leave room for that)
/** @template T @param {Generator<unknown, T>} g @returns {T} */
const run = (g) => { let r; while (!(r = g.next()).done); return r.value; };

test('no trunk, bush or brush stands on a measured course, whichever of its routes is run', async () => {
  let routes = 0, plants = 0;
  for (const c of OPEN) {
    const seen = new Set();
    for (const div of ['colM', 'colW', 'hsB']) {
      const m = raceDistance(c, div);
      if (seen.has(m)) continue;
      seen.add(m);
      const v = await viewOf(c, { div, teams: 2 });
      if (!lidarOf(c.id)) break;
      routes++;
      const w = v.ways(), edge = edgeTo(w), what = `${c.id} ${m} m`;
      for (const cell of v.aTrees.values()) for (const t of cell) {
        if (!t.L) continue;
        const d = edge(t.x, t.y), r = Math.max(...t.L.r);
        assert.ok(d >= 0.4, `${what}: a ${t.L.shrub ? 'bush' : 'trunk'} ${d.toFixed(2)} m past the edge, at ${t.x.toFixed(0)}, ${t.y.toFixed(0)}`);
        if (t.L.shrub) assert.ok(r <= Math.max(0.6, d) + 0.6, `${what}: a bush ${r.toFixed(1)} m wide each way, ${d.toFixed(1)} m past the edge`);
        else if (d < r - 0.9) assert.ok(t.L.base >= Math.min(5, t.h * 0.6) - 0.01, `${what}: leaves ${t.L.base.toFixed(1)} m up over it`);
      }
      const f = new URL(`../js/data/brush/${c.id}.js`, import.meta.url);
      const T = treesFlat(v.aTrees.values()), B = existsSync(f) ? brushOf((await import(f.href)).BRUSH) : run(guessBrush(w, T, true));
      const P = run(plantUnder(B, w, T, false));
      for (let i = 0; i < P.length; i += PN) {
        plants++;
        const d = edge(P[i], P[i + 1]);
        assert.ok(d >= 0.3, `${what}: brush ${d.toFixed(2)} m past the edge, at ${P[i].toFixed(0)}, ${P[i + 1].toFixed(0)}`);
      }
    }
  }
  assert.ok(routes > 140 && plants > 20000, `${routes} routes, ${plants} plants`);
});
