// What stands at a course already, for outlines.py: node tools/lidar/near.mjs <id> -> {X, Y (the line, every meter, world metres),
// feet: the ground its own structures and map's blocks cover, box: the photo's ground}
import process from 'node:process';
import { OPEN, viewOf } from '../structures.mjs';
import { lidarOf } from '../../js/render/lidar.js';

const c = OPEN.find((q) => q.id === process.argv[2]);
if (!c) throw new Error(`no course ${process.argv[2]}`);
const v = await viewOf(c), r = (/** @type {ArrayLike<number>} */ a) => Array.from(a, (q) => +q.toFixed(1));
process.stdout.write(JSON.stringify({ X: r(v.X), Y: r(v.Y), feet: [...v.structs.flatMap((s) => s.foot), ...(v.blocks ?? []).map((/** @type {any} */ b) => b.pts)].filter((p) => p.length > 2),
  box: lidarOf(c.id)?.box ?? null }));
