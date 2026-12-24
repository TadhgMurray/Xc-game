// For each venue: placed (map -> world), the map, and the LiDAR grid + trees, as raw files for relief.py
import fs from 'node:fs';
const R = new URL('../../js', import.meta.url).pathname; // this checkout's game code
// --mod <dir>: the modules in this directory instead of js/data/lidar (a wider piece of the same land, built only for the
// picture: plan.mjs wide gives make.py --courses its box, and make.py --repo a scratch directory). Where the game's own
// module reaches, its land and trees are drawn, as they are often from a finer survey; <id>.flat keeps the wide land for the water
// node tools/lidar/reliefDump.mjs <outdir> <id>...   then   python3 tools/lidar/relief.py <outdir> <repo> <id>...
const { courseById } = await import(`${R}/data/courses.js`);
const { Track } = await import(`${R}/sim/track.js`);
const { buildPlan } = await import(`${R}/sim/plan.js`);
const args = process.argv.slice(2), mi = args.indexOf('--mod'), MOD = mi >= 0 ? args.splice(mi, 2)[1] : `${R}/data/lidar`;
const [out, ...ids] = args;
/** the game's own land put into the wide one's (eased in over 40 m), and its trees in place of the wide one's there */
function own(G, L, dem, trees) {
  const g = Buffer.from(G.dem, 'base64'), at = (i, j) => g.readUInt16LE(2 * (j * G.nx + i)) / 20 + G.z0;
  for (let j = 0; j < L.ny; j++) for (let i = 0; i < L.nx; i++) {
    const u = (L.x0 + (i + 0.5) * L.step - G.x0) / G.step - 0.5, v = (L.y0 + (j + 0.5) * L.step - G.y0) / G.step - 0.5;
    if (u < 0 || v < 0 || u >= G.nx - 1 || v >= G.ny - 1) continue;
    const a = Math.floor(u), b = Math.floor(v), f = u - a, h = v - b, o = 2 * (j * L.nx + i);
    const z = (at(a, b) * (1 - f) + at(a + 1, b) * f) * (1 - h) + (at(a, b + 1) * (1 - f) + at(a + 1, b + 1) * f) * h;
    const w = Math.min(1, Math.min(u, v, G.nx - 1 - u, G.ny - 1 - v) * G.step / 40), z0 = dem.readUInt16LE(o) / 20 + L.z0;
    dem.writeUInt16LE(Math.max(0, Math.min(65535, Math.round((z0 + (z - z0) * w - L.z0) * 20))), o);
  }
  const rows = (b) => Array.from({ length: Math.floor(b.length / 18) }, (_, k) => b.subarray(k * 18, k * 18 + 18));
  // (int16 tenths run out at 3276 m; a wide box can go on past it)
  const inside = (r) => { let x = r.readInt16LE(0) / 10; const y = r.readInt16LE(2) / 10; if (x < L.x0 - 1) x += 6553.6;
    return x >= G.x0 && y >= G.y0 && x <= G.x0 + G.nx * G.step && y <= G.y0 + G.ny * G.step; };
  return Buffer.concat([...rows(trees).filter((r) => !inside(r)), Buffer.from(G.trees, 'base64')]);
}
for (const id of ids) {
  const c = courseById(id), tr = new Track(c, c.lap ?? 5000, { startWidth: 50 }), p = buildPlan(c, tr);
  const { LIDAR: L } = await import(`${MOD}/${id}.js`);
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify({ placed: p.placed, map: c.map, x0: L.x0, y0: L.y0, z0: L.z0, step: L.step, nx: L.nx, ny: L.ny, nt: L.nt }));
  const dem = Buffer.from(L.dem, 'base64');
  let trees = Buffer.from(L.trees, 'base64');
  fs.rmSync(`${out}/${id}.flat`, { force: true });
  if (mi >= 0) {
    fs.writeFileSync(`${out}/${id}.flat`, dem);
    trees = own((await import(`${R}/data/lidar/${id}.js`)).LIDAR, L, dem, trees);
  }
  fs.writeFileSync(`${out}/${id}.dem`, dem);
  fs.writeFileSync(`${out}/${id}.trees`, trees);
  console.log(id, p.placed, L.nx, L.ny, L.step, L.nt);
}
