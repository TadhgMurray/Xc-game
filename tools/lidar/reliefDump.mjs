// For each venue: placed (map -> world), the map, and the LiDAR grid + trees, as raw files for relief.py
import fs from 'node:fs';
const R = new URL('../../js', import.meta.url).pathname; // this checkout's game code
// node tools/lidar/reliefDump.mjs <outdir> <id>...   then   python3 tools/lidar/relief.py <outdir> <repo> <id>...
const { courseById } = await import(`${R}/data/courses.js`);
const { Track } = await import(`${R}/sim/track.js`);
const { buildPlan } = await import(`${R}/sim/plan.js`);
const out = process.argv[2];
for (const id of process.argv.slice(3)) {
  const c = courseById(id), tr = new Track(c, c.lap ?? 5000, { startWidth: 50 }), p = buildPlan(c, tr);
  const { LIDAR: L } = await import(`${R}/data/lidar/${id}.js`);
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ placed: p.placed, map: c.map, x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, nt: L.nt }));
  fs.writeFileSync(`${out}/${id}.dem`, Buffer.from(L.dem, 'base64'));
  fs.writeFileSync(`${out}/${id}.trees`, Buffer.from(L.trees, 'base64'));
  console.log(id, p.placed, L.nx, L.ny, L.step, L.nt);
}
