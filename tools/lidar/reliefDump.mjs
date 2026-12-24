// For each venue: placed (map -> world), the map, and the LiDAR grid + trees, as raw files for relief.py
import fs from 'node:fs';
const R = new URL('../../js', import.meta.url).pathname; // this checkout's game code
// --mod <dir>: the modules in this directory instead of js/data/lidar (a wider piece of the same land, built only for the
// picture: plan.mjs wide gives make.py --courses its box, and make.py --repo a scratch directory)
// node tools/lidar/reliefDump.mjs <outdir> <id>...   then   python3 tools/lidar/relief.py <outdir> <repo> <id>...
const { courseById } = await import(`${R}/data/courses.js`);
const { Track } = await import(`${R}/sim/track.js`);
const { buildPlan } = await import(`${R}/sim/plan.js`);
const args = process.argv.slice(2), mi = args.indexOf('--mod'), MOD = mi >= 0 ? args.splice(mi, 2)[1] : `${R}/data/lidar`;
const [out, ...ids] = args;
for (const id of ids) {
  const c = courseById(id), tr = new Track(c, c.lap ?? 5000, { startWidth: 50 }), p = buildPlan(c, tr);
  const { LIDAR: L } = await import(`${MOD}/${id}.js`);
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ placed: p.placed, map: c.map, x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, nt: L.nt }));
  fs.writeFileSync(`${out}/${id}.dem`, Buffer.from(L.dem, 'base64'));
  fs.writeFileSync(`${out}/${id}.trees`, Buffer.from(L.trees, 'base64'));
  console.log(id, p.placed, L.nx, L.ny, L.step, L.nt);
}
