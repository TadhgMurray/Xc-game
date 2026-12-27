// The behind view's inspector: plays short clips of a race on every cross-country course and looks for what
// shouldn't happen, so nobody has to watch for it.
//
//   node tools/inspect.cjs [--course mtsac,vcp | all] [--clips 3] [--frames 36] [--w 960] [--h 540] [--out inspect]
//
// Each course: --clips clips of --frames frames (30 a second), from points spread along the race (as the runner
// followed reaches 12%, 45%, 78% of the distance), every frame drawn twice over in the page's own terms:
//   teleport  a thing that stands still (a tree, a tent, a fan, a stake, a building, a piece of land) drawn from one
//             frame to the next at a different place in the world (its lowest point moved): it jumped
//   pop       a thing well inside the picture and not small drawn in one frame and not the next, or the reverse
//   flicker   a patch of the picture that changes for one frame and changes back (two 16 px squares or more)
//   hole      the sky seen below the horizon: the land has a hole in it (the sky is painted magenta for this)
// Writes OUT/<course>/f-<clip>-<frame>.png, OUT/<course>/report.json, a picture of each problem marked
// (OUT/<course>/bad-*.png), OUT/sheet-<course>.png (one frame a clip, problems marked) and OUT/report.md; prints a
// line per course. Exits 1 if any course has a problem.
const { chromium } = require('playwright'), { find } = require('./pagekit.cjs');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v]; }));
const opt = (k, d) => (A[k] ? A[k][0] : d);
const root = path.resolve(path.join(__dirname, '..')), out = path.resolve(opt('out', 'inspect'));
const clips = +opt('clips', 3), frames = +opt('frames', 36), W = +opt('w', 960), H = +opt('h', 540);
const FRACS = [0.12, 0.45, 0.78, 0.3, 0.62, 0.93].slice(0, clips);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

// in the page: every item the behind view draws, recorded with the world points it drew (what cs3 was asked)
function hook() {
  const S = globalThis.__film.screen, cv = S.scene.chase, P = Object.getPrototypeOf(cv);
  globalThis.__inspect = { sky: true, rec: null, frame: [] };
  const I = globalThis.__inspect;
  if (!P.__hooked) {
    P.__hooked = true;
    const cs3 = P.cs3, item = P.item;
    P.cs3 = function (x, y, z) { const c = cs3.call(this, x, y, z); if (I.rec) I.rec.push(x, y, z, c[0], c[1], c[2]); return c; };
    P.item = function (it, F) {
      if (it.k === 'runner' || it.k === 'finish' || it.k === 'mill') return item.call(this, it, F); // (they move: a mill's sails turn)
      I.rec = [];
      item.call(this, it, F);
      const r = I.rec; I.rec = null;
      if (!r.length) return;
      // where it stands: the point drawn nearest its own place on the map (a big thing's lowest point can be any of its
      // corners from frame to frame), or for a thing placed along the course its lowest
      const ax = it.wx ?? it.t?.x, ay = it.wy ?? it.t?.y;
      let fx = 0, fy = 0, fz = Infinity, best = Infinity, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
      if (ax == null) { // the middle of its foot: the points within 5 cm of its lowest (its lowest point alone could be
        // either of two corners level with each other, frame by frame)
        let lo = Infinity, sx = 0, sy = 0, m = 0;
        for (let k = 0; k < r.length; k += 6) lo = Math.min(lo, r[k + 2]);
        for (let k = 0; k < r.length; k += 6) if (r[k + 2] < lo + 0.05) { sx += r[k]; sy += r[k + 1]; m++; }
        fx = sx / m; fy = sy / m; fz = lo;
      }
      for (let k = 0; k < r.length; k += 6) {
        const m = ax != null ? Math.hypot(r[k] - ax, r[k + 1] - ay) * 1000 + r[k + 2] : Infinity;
        if (m < best) { best = m; fz = r[k + 2]; fx = r[k]; fy = r[k + 1]; }
        if (r[k + 5] < 0.5) continue;
        const sx = this.cx + (r[k + 3] * this.F) / r[k + 5], sy = this.cyS - (r[k + 4] * this.F) / r[k + 5];
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); n++;
      }
      const t = it.t, key = it.k === 'tree' ? `tree:${t.x.toFixed(2)},${t.y.toFixed(2)}` :
          it.wx != null ? `${it.k}:${it.wx.toFixed(2)},${it.wy.toFixed(2)}` :
          it.k === 'fan' ? `fan:${it.m}:${it.side}` : it.m != null ? `${it.k}:${it.m}:${it.side ?? ''}` :
          it.k === 'scn' ? null : `${it.k}:${(+it.s).toFixed(1)}:${it.side ?? ''}:${it.n ?? ''}`;
      if (!key || !n) return;
      I.frame.push([key, +fx.toFixed(2), +fy.toFixed(2), +fz.toFixed(2), Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)]);
    };
  }
}

async function inspectCourse(b, port, course) {
  const dir = path.join(out, course);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  await pg.addInitScript(() => { let a = 1; globalThis.__reseed = (n) => { a = n >>> 0; }; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?film${opt('q', '')}`); await pg.waitForTimeout(400);
  await pg.evaluate(() => { localStorage.setItem('harrier.viewPick', JSON.stringify('chase')); localStorage.setItem('harrier.view', JSON.stringify('chase')); localStorage.removeItem('harrier.quick'); });
  await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForTimeout(300);
  await pg.click(`[data-course=${course}]`);
  await pg.evaluate(() => globalThis.__reseed(1));
  await pg.click('#q-go'); await pg.waitForTimeout(400);
  await pg.click('[data-o=go]');
  await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
  // (the bar is hidden below: what it covered drawn too, or an old frame shows there, as in film.cjs --bare)
  await pg.evaluate(() => { Object.defineProperty(globalThis.__film.screen.scene, 'hideBottom', { get: () => 0, set() {} }); });
  await pg.evaluate(() => { const S = globalThis.__film.screen; S.state.speed = 1; for (let k = 0; k < 40; k++) S.filmStep(0); });
  await pg.addStyleTag({ content: 'body *{visibility:hidden!important} .race-cv{visibility:visible!important}' });
  await pg.evaluate(hook);
  const cvs = pg.locator('.race-cv');
  const clipsOut = [];
  for (let c = 0; c < FRACS.length; c++) {
    const t = await pg.evaluate(async (fr) => { const S = globalThis.__film.screen, f = () => S.scene.follow ?? S.race.player, m = fr * S.race.track.D;
      let n = 0; while (f().s < m && !S.race.done && n++ < 200000) S.filmStep(0.1, true);
      for (let k = 0; k < 3000 && !S.state.warm; k++) { S.filmStep(0); if (!S.state.warm) await new Promise((ok) => { setTimeout(ok, 4); }); }
      for (let k = 0; k < 45; k++) S.filmStep(1 / 30);
      return S.race.t; }, FRACS[c]);
    const fr = [];
    for (let i = 0; i < frames; i++) {
      const rec = await pg.evaluate(() => { const S = globalThis.__film.screen, I = globalThis.__inspect, cv = S.scene.chase;
        I.frame = []; S.filmStep(1 / 30);
        return { items: I.frame, cx: cv.cx, hz: cv.cyS - cv.F * Math.tan(cv.pitch), roll: cv.roll, hv: S.scene.H - S.scene.insetBottom, dpr: S.scene.dpr || 1, s: (S.scene.follow ?? S.race.player).s }; });
      const file = path.join(dir, `f-${c}-${String(i).padStart(3, '0')}.png`);
      await cvs.screenshot({ path: file });
      fr.push({ file: path.basename(file), ...rec });
    }
    clipsOut.push({ clip: c, t, frames: fr });
  }
  await pg.context().close();
  // the things drawn, frame to frame
  const bad = [];
  for (const cl of clipsOut) {
    for (let i = 1; i < cl.frames.length; i++) {
      const A0 = new Map(cl.frames[i - 1].items.map((r) => [r[0], r])), B0 = new Map(cl.frames[i].items.map((r) => [r[0], r]));
      for (const [k, b2] of B0) {
        const a = A0.get(k);
        if (!a) continue;
        const dz = Math.abs(b2[3] - a[3]), dxy = Math.hypot(b2[1] - a[1], b2[2] - a[2]);
        if (dz > 0.3 || dxy > 0.6) bad.push({ kind: 'teleport', clip: cl.clip, frame: i, key: k, dz: +dz.toFixed(2), dxy: +dxy.toFixed(2), box: b2.slice(4) });
      }
      // popping: in one frame and not the next, well inside the picture and bigger than a few pixels (not at the far
      // end of the course drawn, where things come and go small)
      const hv = cl.frames[i].hv ?? H, inside = (r) => r[4] > 24 && r[6] < W - 24 && r[5] > 24 && r[7] < hv - 24 && (r[6] - r[4]) * (r[7] - r[5]) > 60;
      for (const [k, r] of B0) if (!A0.has(k) && inside(r) && cl.frames[i - 1].items.length) bad.push({ kind: 'pop in', clip: cl.clip, frame: i, key: k, box: r.slice(4) });
      for (const [k, r] of A0) if (!B0.has(k) && inside(r) && cl.frames[i].items.length) bad.push({ kind: 'pop out', clip: cl.clip, frame: i - 1, key: k, box: r.slice(4) });
    }
  }
  const meta = { course, W, H, clips: clipsOut.map((c) => ({ clip: c.clip, t: c.t, frames: c.frames.map(({ items, ...f }) => ({ ...f, n: items.length })) })), errors: [...new Set(errs)] };
  fs.writeFileSync(path.join(dir, 'items.json'), JSON.stringify({ bad }));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
  // the pixels (flicker, holes), the pictures, and the report
  const r = JSON.parse(execFileSync('python3', [path.join(__dirname, 'inspect_px.py'), dir], { encoding: 'utf8', maxBuffer: 1 << 26 }));
  return r;
}

(async () => {
  await new Promise((r) => (srv.listening ? r() : srv.once('listening', r)));
  const port = srv.address().port, b = await chromium.launch();
  const { COURSES } = await import(path.join(root, 'js/data/courses.js'));
  const all = COURSES.filter((c) => !c.track && !c.indoor).map((c) => c.id);
  const pick = opt('course', 'all');
  const list = pick === 'all' ? all : pick.split(',');
  fs.mkdirSync(out, { recursive: true });
  const lines = [];
  let fail = false;
  for (const id of list) {
    let r;
    try { r = await inspectCourse(b, port, id); } catch (e) { r = { course: id, error: String(e.message || e).split('\n')[0] }; }
    const n = r.error ? -1 : r.teleport + r.pop + r.flicker + r.hole + r.errors;
    if (n !== 0) fail = true;
    const line = r.error ? `FAIL ${id.padEnd(11)} could not run: ${r.error}` :
        `${n ? 'FAIL' : 'ok  '} ${id.padEnd(11)} teleport ${r.teleport}  pop ${r.pop}  flicker ${r.flicker}  hole ${r.hole}  page errors ${r.errors}`;
    console.log(line); lines.push(line);
  }
  fs.writeFileSync(path.join(out, 'report.md'), ['# Behind-view inspection', '', '```', ...lines, '```', '',
    'Each course: OUT/<course>/report.json (every problem: clip, frame, where), bad-*.png (each marked), sheet-<course>.png.'].join('\n'));
  await b.close(); srv.close();
  process.exitCode = fail ? 1 : 0;
})();
