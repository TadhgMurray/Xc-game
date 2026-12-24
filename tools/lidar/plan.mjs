// What the Python tools need to know of a course, from the game's own code (its plan: the line as raced, in world metres):
//   node tools/lidar/plan.mjs courses <id>...  -> {id: {line: [X, Y], bbox}}      make.py and geofit.py --courses
//   node tools/lidar/plan.mjs line <id>        -> {X, Y}                          osmfeat.py --plan
//   node tools/lidar/plan.mjs placed <id>...   -> {id: {placed, map}}             thumbs.py --placed
//   node tools/lidar/plan.mjs wide <id>...     -> as courses, the bbox wide enough for the cards and maps (thumbs.py's frame), for
//                                                 a relief map (reliefDump.mjs --mod)
// --keep: the bbox is the existing LiDAR module's own box less make.py's default margin (320 m), so a rebuild keeps it.
import fs from 'node:fs';
const R = new URL('../../js', import.meta.url).pathname;
const { courseById } = await import(`${R}/data/courses.js`);
const { Track } = await import(`${R}/sim/track.js`);
const { buildPlan } = await import(`${R}/sim/plan.js`);
const keep = process.argv.includes('--keep'), [what, ...ids] = process.argv.slice(2).filter((a) => a !== '--keep');
/** @type {Record<string, any>} */ const out = {};
for (const id of ids) {
  const c = courseById(id);
  if (!c) throw new Error(`no course ${id}`);
  const p = buildPlan(c, new Track(c, c.lap ?? 5000, { startWidth: 50 }));
  const X = [...p.X].map((v) => +v.toFixed(2)), Y = [...p.Y].map((v) => +v.toFixed(2));
  if (what === 'line') { out.X = X; out.Y = Y; break; }
  if (what === 'placed') { out[id] = { placed: p.placed, map: c.map }; continue; }
  let bbox = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
  if (keep) {
    const b = (await import(`${R}/data/lidar/${id}.js`)).LIDAR.box;
    bbox = [b[0] + 320, b[1] + 320, b[2] - 320, b[3] - 320];
  }
  if (what === 'wide') {
    const { k, ox, oy } = p.placed, m = c.map, far = m.some(([x, y]) => x < -1 || y < -1 || x > 101 || y > 101);
    const f = far ? [Math.min(...m.map((q) => q[0])), Math.min(...m.map((q) => q[1])), Math.max(...m.map((q) => q[0])), Math.max(...m.map((q) => q[1]))] : [0, 0, 100, 100];
    const cx = (f[0] + f[2]) / 2 * k + ox, cy = -(f[1] + f[3]) / 2 * k + oy, w = (f[2] - f[0]) * k, h = (f[3] - f[1]) * k;
    const lx = m.map((q) => q[0]), ly = m.map((q) => q[1]), tx = (Math.min(...lx) + Math.max(...lx)) / 2 * k + ox, th = Math.max((Math.max(...ly) - Math.min(...ly)) * k * 1.4, (Math.max(...lx) - Math.min(...lx)) * k / 2.2);
    // (the race's corner map frames the whole square, a card only the course: both filled, no wider)
    const hw = Math.max(w * 0.66, h * 0.66, th * 1.85 + Math.abs(tx - cx)) + 40, hh = Math.max(h, w * 0.75) * 0.6 + 40;
    bbox = [cx - hw + 320, cy - hh + 320, cx + hw - 320, cy + hh - 320];
  }
  out[id] = { line: [X, Y], bbox };
}
fs.writeSync(1, JSON.stringify(out));
