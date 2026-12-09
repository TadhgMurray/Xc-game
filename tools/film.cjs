// Film the race a frame at a time, so a look at it is the same every run and shows what moves.
//
//   node tools/film.cjs [--course mtsac] [--view chase|side] [--at 170] [--frames 24] [--fps 30]
//                       [--every 0] [--speed 1] [--out film] [--root .] [--seed 1]
//
// --at: race seconds to seek to; --frames at --fps from there (consecutive frames: flicker, popping,
// stepping); --every N: instead one still every N race seconds to the finish (a whole-race sweep).
// Writes out/f-000.png..., then runs tools/filmcheck.py over them (contact sheet, flicker map, crops).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v]; }));
const opt = (k, d) => (A[k] ? A[k][0] : d);
const root = path.resolve(opt('root', path.join(__dirname, '..'))), out = path.resolve(opt('out', 'film'));
const course = opt('course', 'mtsac'), view = opt('view', 'chase'), at = +opt('at', 170), frames = +opt('frames', 24);
const fps = +opt('fps', 30), every = +opt('every', 0), speed = +opt('speed', 1), W = +opt('w', 1280), H = +opt('h', 720);
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (/^f-\d+\.png$/.test(f)) fs.unlinkSync(path.join(out, f));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

(async () => {
  await new Promise((r) => (srv.listening ? r() : srv.once('listening', r)));
  const port = srv.address().port, b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
  // the same race every run: Math.random seeded (--seed), so two films can be compared
  await pg.addInitScript((seed) => { let a = seed >>> 0; globalThis.__reseed = (n) => { a = n >>> 0; }; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +opt('seed', 1));
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?film`); await pg.waitForTimeout(500);
  await pg.evaluate((v) => { localStorage.setItem('harrier.viewPick', JSON.stringify(v)); localStorage.setItem('harrier.view', JSON.stringify(v)); localStorage.removeItem('harrier.quick'); }, view);
  await pg.click('[data-go=quick]'); await pg.waitForTimeout(300);
  await pg.click(`[data-course=${course}]`);
  await pg.evaluate((n) => globalThis.__reseed(n), +opt('seed', 1)); // the menu's own race used up a varying share
  await pg.click('#q-go'); await pg.waitForTimeout(400);
  await pg.click('[data-o=go]');
  await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
  // the race moves only when filmStep says (the page holds it from the start), so each run is the same
  await pg.evaluate((sp) => { const S = globalThis.__film.screen; S.state.speed = sp; for (let k = 0; k < 40; k++) S.filmStep(0); }, speed);
  // seek: the race run on at 0.1 s steps without drawing
  const seek = (t) => pg.evaluate((t) => { const S = globalThis.__film.screen, sp = S.state.speed; S.state.speed = 1;
    let n = 0; while (S.race.t < t && !S.race.done && n++ < 200000) S.filmStep(0.1, true); S.state.speed = sp; return S.race.t; }, t);
  // after a seek: drawn until everything the view needs is made, then two seconds for the camera to catch up
  const settle = () => pg.evaluate(() => { const S = globalThis.__film.screen;
    for (let k = 0; k < 600 && !S.state.warm; k++) S.filmStep(0);
    for (let k = 0; k < 60; k++) S.filmStep(1 / 30); });
  const camOf = () => pg.evaluate(() => { const S = globalThis.__film.screen.scene, c = S.chase, f = S.follow ?? S.race.player;
    return c ? { yaw: +c.yaw.toFixed(5), pitch: +c.pitch.toFixed(5), roll: +c.roll.toFixed(5), cs: +(c.cs ?? 0).toFixed(2), lat: +c.lat.toFixed(3), fs: +(f?.s ?? 0).toFixed(2), fl: +(f?.vl ?? 0).toFixed(3) } : { camS: S.camS }; });
  const shot = async (i) => pg.screenshot({ path: path.join(out, `f-${String(i).padStart(3, '0')}.png`) });
  const meta = [];
  // --probe FILE: a function body run in the page once the race is under way (S: the race screen); what it
  // returns is written to probe.json
  if (opt('probe', '')) {
    const body = fs.readFileSync(opt('probe', ''), 'utf8');
    if (at) { await seek(at); await settle(); }
    const r = await pg.evaluate((b) => new Function('S', b)(globalThis.__film.screen), body);
    fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'probe.json'), JSON.stringify(r));
    console.log(`probe -> ${out}/probe.json`);
    // --shoot: then film as usual from here (the probe can switch parts of the view off, to see what draws what)
    if (!opt('shoot', '')) { await b.close(); srv.close(); return; }
  }
  // --s a,b,c: one still as the runner followed reaches each of these metres of course (to set beside a
  // film of the real course at the same places); written f-000.png... in that order
  if (opt('s', '')) {
    const list = opt('s', '').split(',').map(Number);
    for (let i = 0; i < list.length; i++) {
      const rt = await pg.evaluate((m) => { const S = globalThis.__film.screen, sp = S.state.speed; S.state.speed = 1;
        const f = () => S.scene.follow ?? S.race.player; let n = 0;
        while (f().s < m && !S.race.done && n++ < 200000) S.filmStep(0.1, true); S.state.speed = sp; return S.race.t; }, list[i]);
      await settle();
      await shot(i); meta.push({ i, t: rt, s: list[i] });
    }
  } else if (every > 0) {
    for (let t = every, i = 0; ; t += every, i++) {
      const rt = await seek(t);
      await settle();
      await shot(i); meta.push({ i, t: rt });
      if (await pg.evaluate(() => globalThis.__film.screen.race.done)) break;
      if (i > 200) break;
    }
  } else {
    const rt = opt('probe', '') ? at : await seek(at);
    if (!opt('probe', '')) await settle();
    for (let i = 0; i < frames; i++) {
      await pg.evaluate((dt) => globalThis.__film.screen.filmStep(dt), 1 / fps);
      await shot(i); meta.push({ i, t: rt + (i + 1) / fps, cam: await camOf() });
    }
  }
  fs.writeFileSync(path.join(out, 'meta.json'), JSON.stringify({ course, view, at, fps, every, frames: meta, errors: errs }, null, 1));
  await b.close(); srv.close();
  console.log(`${meta.length} frames -> ${out}${errs.length ? `\nPAGE ERRORS:\n${[...new Set(errs)].join('\n')}` : ''}`);
  try { console.log(execFileSync('python3', [path.join(__dirname, 'filmcheck.py'), out], { encoding: 'utf8' })); }
  catch (e) { console.log('filmcheck failed', e.message); }
})();
