// Each course's line on the ground, one file a course: node tools/lidar/courselines.mjs <folder> [id…]
import fs from 'node:fs';
import { COURSES, courseById } from '../../js/data/courses.js';
import { Track } from '../../js/sim/track.js';
import { buildPlan } from '../../js/sim/plan.js';

const [dir, ...only] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
for (const id of only.length ? only : COURSES.filter((c) => !c.track && !c.indoor).map((c) => c.id)) {
  const c = courseById(id), p = buildPlan(c, new Track(c, c.lap, { startWidth: 50 }));
  fs.writeFileSync(`${dir}/${id}.json`, JSON.stringify(Array.from({ length: p.lap }, (_, i) => [+p.X[i].toFixed(1), +p.Y[i].toFixed(1), +p.hwL[i].toFixed(1)])));
}
