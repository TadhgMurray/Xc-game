// The ground the course takes up at its widest, for watercut.py: [x, y, half its width] every 2 m, for every division's
// distance (on its own route, if it has one) and the start of the biggest field (220 runners).   node tools/lidar/wide.mjs [course ...] > wide.json
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
const { COURSES, raceDistance, DIVISIONS } = await import('../../js/data/courses.js'), { Track } = await import('../../js/sim/track.js');
const { buildPlan } = await import('../../js/sim/plan.js'), { startOf } = await import('../../js/sim/startWidth.js'), { routed } = await import('../../js/sim/route.js');
const ids = process.argv.slice(2), out = /** @type {Record<string, number[][]>} */ ({}), r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;
for (const c of COURSES) {
  if (c.track || c.indoor || (ids.length && !ids.includes(c.id))) continue;
  const O = await import(`../../js/data/osm/${c.id}.js`).then((m) => m.OSM, () => null);
  if (!O?.water) continue;
  const W = (out[c.id] = /** @type {number[][]} */ ([]));
  for (const D of new Set([Math.floor(/** @type {number} */ (c.lap)), ...Object.keys(DIVISIONS).map((d) => raceDistance(c, /** @type {any} */ (d)))])) {
    for (const n of [84, 220]) {
      const q = routed(c, D), p = /** @type {any} */ (buildPlan(q, new Track(q, D, { startWidth: startOf(n) })));
      for (let i = 0; i < p.X.length; i += 2) W.push([r1(p.X[i]), r1(p.Y[i]), r1(p.hwL[i])]);
      if (p.link?.X) for (let i = 0; i < p.link.X.length; i += 2) W.push([r1(p.link.X[i]), r1(p.link.Y[i]), r1(p.link.hw?.[i] ?? 4)]);
    }
  }
}
console.log(JSON.stringify(out));
