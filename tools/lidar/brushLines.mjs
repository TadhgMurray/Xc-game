// The ground every route of a course runs on, for brush.py: a point each 2 m of the men's, the women's and the high school race, no place twice.
//   node tools/lidar/brushLines.mjs out [id...]    writes out/<id>.json: { id, src, L: [[x, y]...] } (every course with measured land)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { OPEN, viewOf } from '../structures.mjs';
import { raceDistance } from '../../js/data/courses.js';
import { hasLidar } from '../../js/render/lidar.js';
const [out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const c of OPEN) {
  if (!hasLidar(c.id) || (only.length && !only.includes(c.id))) continue;
  const runs = new Set(), had = new Set(), L = [];
  for (const div of ['colM', 'colW', 'hsB']) {
    const m = raceDistance(c, div);
    if (runs.has(m)) continue;
    runs.add(m);
    const { X, Y, n } = (await viewOf(c, { teams: 2, div })).ways();
    for (let p = 0; p < n; p += 2) {
      const k = `${Math.round(X[p] / 2)},${Math.round(Y[p] / 2)}`;
      if (!had.has(k)) { had.add(k); L.push([+X[p].toFixed(1), +Y[p].toFixed(1)]); }
    }
  }
  const src = readFileSync(new URL(`../../js/data/lidar/${c.id}.js`, import.meta.url), 'latin1').slice(0, 400).split('\n')[0];
  writeFileSync(`${out}/${c.id}.json`, JSON.stringify({ id: c.id, src, L }));
}
process.exit(0);
