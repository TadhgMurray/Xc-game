// A course's height profile (its `elev` in js/data/xcCourses*.js) from the land in its LiDAR module, so the course and the
// ground it runs on agree after the module is rebuilt: the land sampled along the course's line every lap metre, smoothed
// along it (Gaussian, --sigma m: 8 suits a scan or a 1-5 m ground model; 30 was used on Copernicus GLO-30), at the
// profile's own distances.
//   node tools/lidar/elevline.mjs <id> [--sigma 8] [--write]
// Prints how far the new profile is from the stored one; --write puts it in place of the stored one.
import fs from 'node:fs';
const R = new URL('../../js', import.meta.url).pathname;
const args = process.argv.slice(2), id = args[0];
const si = args.indexOf('--sigma'), sigma = si >= 0 ? +args[si + 1] : 8;
const { courseById } = await import(`${R}/data/courses.js`);
const { Track } = await import(`${R}/sim/track.js`);
const { buildPlan } = await import(`${R}/sim/plan.js`);
const c = courseById(id), tr = new Track(c, c.lap ?? 5000, { startWidth: 50 }), p = buildPlan(c, tr);
const { LIDAR: L } = await import(`${R}/data/lidar/${id}.js`);
const b = Buffer.from(L.dem, 'base64'), D = new Uint16Array(b.buffer, b.byteOffset, b.length / 2);
/** the land at a world point (bilinear on the module's grid, as lidar.js lidarZ) @param {number} x @param {number} y */
const z = (x, y) => {
  const fx = Math.max(0, Math.min(L.nx - 1.001, (x - L.x0) / L.step - 0.5)), fy = Math.max(0, Math.min(L.ny - 1.001, (y - L.y0) / L.step - 0.5));
  const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, q = j * L.nx + i, H = (/** @type {number} */ k) => L.z0 + D[k] / 20;
  return (H(q) * (1 - u) + H(q + 1) * u) * (1 - w) + (H(q + L.nx) * (1 - u) + H(q + L.nx + 1) * u) * w;
};
const n = p.n, m = p.lap / n, raw = new Float64Array(n), sm = new Float64Array(n);
for (let k = 0; k < n; k++) raw[k] = z(p.X[k], p.Y[k]);
const r = Math.ceil(3 * sigma / m);
for (let k = 0; k < n; k++) {
  let s = 0, ws = 0;
  for (let j = -r; j <= r; j++) {
    let q = k + j;
    if (p.open) { if (q < 0 || q >= n) continue; } else q = (q + n) % n;
    const w = Math.exp(-0.5 * (j * m / sigma) ** 2); s += w * raw[q]; ws += w;
  }
  sm[k] = s / ws;
}
const out = c.elev.map(([d]) => [d, sm[Math.min(n - 1, Math.round(d / p.lap * n)) % n]]);
let rms = 0, mx = 0;
c.elev.forEach(([, e], i) => { const dd = out[i][1] - e; rms += dd * dd; mx = Math.max(mx, Math.abs(dd)); });
console.log(id, `sigma ${sigma} m: from the stored profile rms ${Math.sqrt(rms / out.length).toFixed(2)} m, max ${mx.toFixed(2)} m;`,
  `heights ${Math.min(...out.map((e) => e[1])).toFixed(1)}..${Math.max(...out.map((e) => e[1])).toFixed(1)}`);
if (args.includes('--write')) {
  const pairs = out.map(([d, e]) => `[${d}, ${e.toFixed(1)}]`), lines = [];
  for (let i = 0; i < pairs.length; i += 10) lines.push(pairs.slice(i, i + 10).join(', '));
  for (const f of ['xcCourses.js', 'xcCourses2.js']) {
    const path = `${R}/data/${f}`, s = fs.readFileSync(path, 'utf8'), at = s.indexOf(`id: '${id}'`);
    if (at < 0) continue;
    const a = s.indexOf('elev: [', at), e = s.indexOf(']]', a) + 2, next = s.indexOf('\n    id: \'', at + 1);
    if (a < 0 || (next >= 0 && a > next)) throw new Error(`${id}: no elev`);
    fs.writeFileSync(path, s.slice(0, a) + 'elev: [' + lines.join(',\n      ') + ']' + s.slice(e));
    console.log(id, 'written to', f);
  }
}
