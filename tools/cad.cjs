// A venue as a CAD model (js/render/venueModel.js), drawn with a depth buffer (js/render/cadRender.js) from
// above, from each corner and from points on the course, with the model's checks: every edge of its solids
// counted (an edge not shared by exactly two faces is a hole, a gap or an overlap), the sky showing through
// the ground in any view, and what stands where it shouldn't.
//
//   node tools/cad.cjs [--course mtsac] [--out cad] [--w 1600] [--h 1000]
//
// Writes out/<view>.png and out/report.json.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v]; }));
const opt = (k, d) => (A[k] ? A[k][0] : d);
const out = path.resolve(opt('out', 'cad')), course = opt('course', 'mtsac'), W = +opt('w', 1600), H = +opt('h', 1000);
fs.mkdirSync(out, { recursive: true });

const probe = `return (async () => {
  const { buildVenueModel, checkModel } = await import('/js/render/venueModel.js');
  const { renderCad } = await import('/js/render/cadRender.js');
  const v = S.scene.chase, W = ${W}, H = ${H}, t0 = performance.now();
  const m = buildVenueModel(v), built = performance.now() - t0, chk = checkModel(m);
  const [x0, y0, zb, x1, y1, zx] = m.box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, zm = m.G(cx, cy);
  const on = (s, h = 0, o = 0) => { const a = v.at(s), [x, y] = v.side(a, o); return [x, y, m.G(x, y) + h]; };
  const views = [['plan', { eye: [cx, cy, zx + 500], at: [cx, cy, zm], up: [0, 1, 0], ortho: Math.min(W / (x1 - x0), H / (y1 - y0)) * 0.98 }]];
  for (const [nm, ex, ey] of [['corner-sw', -1, -1], ['corner-se', 1, -1], ['corner-ne', 1, 1], ['corner-nw', -1, 1]]) {
    views.push([nm, { eye: [cx + ex * (x1 - x0) * 0.75, cy + ey * (y1 - y0) * 0.75, zx + 700], at: [cx, cy, zm], fov: 38 }]);
  }
  // the course's own ground, nearer
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let p = 0; p < v.lap; p++) { a0 = Math.min(a0, v.X[p]); a1 = Math.max(a1, v.X[p]); b0 = Math.min(b0, v.Y[p]); b1 = Math.max(b1, v.Y[p]); }
  const sx = (a0 + a1) / 2, sy = (b0 + b1) / 2, sz = m.G(sx, sy), R = Math.max(a1 - a0, b1 - b0);
  for (const [nm, ex, ey] of [['site-sw', -1, -1], ['site-ne', 1, 1]]) {
    views.push([nm, { eye: [sx + ex * R * 0.55, sy + ey * R * 0.55, sz + R * 0.45], at: [sx, sy, sz], fov: 45 }]);
  }
  const f = v.raised?.[0];
  if (f) {
    views.push(['field-above', { eye: [f.cx + 70, f.cy - 90, f.zTop + 45], at: [f.cx, f.cy, f.zTop], fov: 50 }]);
    // from the course beside it, at eye height
    let best = 0, bd = Infinity;
    for (let p = 0; p < v.lap; p += 2) { const d = Math.hypot(v.X[p] - f.cx, v.Y[p] - f.cy); if (d < bd) { bd = d; best = p; } }
    const e = on(best, 1.7);
    views.push(['field-from-course', { eye: e, at: [f.cx, f.cy, f.zTop], fov: 60 }]);
  }
  for (const [nm, s] of [['valley-above', 900], ['loop-above', 1300], ['start-above', 60]]) {
    const a = on(s), b = on(s + 120);
    views.push([nm, { eye: [a[0] - (b[0] - a[0]) * 0.6, a[1] - (b[1] - a[1]) * 0.6 - 60, a[2] + 70], at: b, fov: 55 }]);
  }
  for (const s of [5, 150, 900, 1500, 2600, 3300, 3462, 4400, 4700]) {
    views.push(['course-' + s, { eye: on(s, 3.2), at: on(s + 45, 1), fov: 62 }]);
  }
  const imgs = [], stats = [];
  for (const [name, c] of views) {
    const r = renderCad(m, { ...c, W, H });
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    cv.getContext('2d').putImageData(new ImageData(r.rgba, W, H), 0, 0);
    imgs.push([name, cv.toDataURL('image/png')]); stats.push({ name, holes: r.holes, drawn: r.drawn });
  }
  return { built: Math.round(built), tris: m.n, parts: m.parts, edges: chk, issues: m.issues, views: stats, imgs };
})();`;
const pf = path.join(out, 'probe.js');
fs.writeFileSync(pf, probe);
execFileSync('node', [path.join(__dirname, 'film.cjs'), '--course', course, '--probe', pf, '--out', out, '--at', '0'], { stdio: 'inherit' });
const r = JSON.parse(fs.readFileSync(path.join(out, 'probe.json'), 'utf8'));
for (const [name, url] of r.imgs) fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
delete r.imgs;
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(r, null, 1));
fs.unlinkSync(path.join(out, 'probe.json')); fs.unlinkSync(pf);
console.log(JSON.stringify(r, null, 1));
