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
const root = path.resolve(opt('root', '/home/user/Xc-game')), out = path.resolve(opt('out', 'film'));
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
  const pg = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: +opt('dsf', 1) })).newPage();
  // the same race every run: Math.random seeded (--seed), so two films can be compared
  await pg.addInitScript((seed) => { let a = seed >>> 0; globalThis.__reseed = (n) => { a = n >>> 0; }; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, +opt('seed', 1));
  await pg.addInitScript(() => { try { localStorage.setItem("harrier.steer", JSON.stringify("assist")); } catch { /* */ } }); // films: the steering assist, as before the setting
  if (opt('gl1', '')) await pg.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { if (k === 'webgl2' && a && a.alpha === false && a.depth === false) return null; if (k === 'webgl') globalThis.__gl1 = 1; return g.call(this, k, a); }; });
  if (opt('px', '')) await pg.addInitScript(([X, Y]) => { globalThis.__px = []; const g = WebGL2RenderingContext.prototype.texSubImage2D;
    WebGL2RenderingContext.prototype.texSubImage2D = function (...a) { const c = a[6]; if (c instanceof HTMLCanvasElement && c.width > 200) { const t = document.createElement('canvas'); t.width = 9; t.height = 3; const x = t.getContext('2d'); x.drawImage(c, -X + 2, -Y + 1); globalThis.__px.push([...x.getImageData(0, 0, 9, 3).data].join(' ')); } return g.apply(this, a); }; }, opt('px', '').split(',').map(Number));
  if (opt('first', '')) await pg.addInitScript(() => { const F = globalThis.__first = {}; const T = () => globalThis.__film?.screen?.race?.t ?? -1;
    const note = (n, extra) => { const t = T(); if (!(t > 0)) return; const st = new Error().stack.split('\n').slice(3, 6).map((l) => l.replace(/^\s*at /, '').replace(/\(?http.*\/([^/]+?):(\d+):\d+\)?/, '$1:$2')).join(' < '); const key = n + ' ' + st; const e = (F[key] ??= { n: 0, t: +t.toFixed(1), big: 0 }); e.n++; e.big = Math.max(e.big, extra || 0); };
    for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) for (const m of ['createProgram', 'createShader', 'createTexture', 'createBuffer', 'createFramebuffer', 'createVertexArray', 'getProgramParameter', 'getError', 'bufferData', 'getUniformLocation', 'finish', 'clientWaitSync']) { const o = P[m]; if (o) P[m] = function (...a) { note(m, typeof a[1] === 'number' ? a[1] : a[1]?.byteLength); return o.apply(this, a); }; }
    const gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { if (!this.__c) { this.__c = 1; note('canvas ' + k, this.width * this.height); } return gc.call(this, k, a); };
    const W = globalThis.Worker; if (W) globalThis.Worker = class extends W { constructor(...a) { super(...a); note('Worker'); } };
  });
  // --forcegq 1: the browser says it has a hardware GPU, so the GPU palette pass runs (gpuQuantOk), WebGL1 with --gl1 1
  if (opt('forcegq', '')) await pg.addInitScript(() => { for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) { const g = P.getParameter;
    P.getParameter = function (k) { const r = g.call(this, k); return k === 37446 || k === 7937 ? 'ANGLE (Some GPU)' : r; }; }
    globalThis.__cells = 0; const da = WebGL2RenderingContext.prototype.drawArrays; WebGL2RenderingContext.prototype.drawArrays = function (m, f, n) { if (m === 0) { globalThis.__cells += n; } return da.call(this, m, f, n); }; });
  if (opt('nophoto', '')) await pg.addInitScript(() => { globalThis.__noPhoto = 1; });
  // --detclock 1: the page's clock counts its own reads (a fiftieth of a microsecond each), not time: whatever is done
  // within a time budget (sprites baked a frame, the view made a few milliseconds at a time) is then the same every run,
  // so two films of the same seed can be compared pixel for pixel
  if (opt('detclock', '')) await pg.addInitScript(() => { let c = 0; performance.now = () => (c += 0.02); });
  const errs = [];
  pg.on('pageerror', (e) => errs.push(e.message));
  pg.on('console', (m) => { /*MESHLOG*/ if (m.text().startsWith('MESH')) return console.log(m.text()); if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(`http://127.0.0.1:${port}/?film`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(500);
  await pg.evaluate((v) => { localStorage.setItem('harrier.viewPick', JSON.stringify(v)); localStorage.setItem('harrier.view', JSON.stringify(v)); localStorage.removeItem('harrier.quick'); }, view);
  if (opt('field', '') === '200') await pg.evaluate((c) => localStorage.setItem('harrier.quick', JSON.stringify({ kind: 'xc', course: c, div: 'colM', field: 'champ' })), course);
  await pg.click('[data-go=quick]'); await require('/home/user/Xc-game/tools/pagekit.cjs').find(pg, course); await pg.waitForTimeout(300);
  if (await pg.locator(`[data-course=${course}]`).count()) await pg.click(`[data-course=${course}]`);
  else { await pg.click('[data-k=kind] [data-v=track]'); await pg.waitForTimeout(200); await pg.click(`[data-track=${course}]`); }
  if (opt('div', '')) { await pg.click(`[data-k=div] [data-v=${opt('div', '')}]`); await pg.waitForTimeout(200); }
  // (reseeded in the same task as each click: the menu's own race, running behind it, uses up a varying share between)
  const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); /** @type {HTMLElement} */ (document.querySelector(sel)).click(); }, [sel, +opt('seed', 1)]);
  await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(400);
  await click('[data-o=go]');
  await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
  // each step of the race from its own seed: what the page does between steps (the view made a piece at a time, as
  // much as fits a few milliseconds) takes varying numbers from Math.random, and the race after it differed run to run
  await pg.evaluate((seed) => { const S = globalThis.__film.screen, f = S.filmStep.bind(S); let k = 0;
    S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); }; }, +opt('seed', 1));
  // the race moves only when filmStep says (the page holds it from the start), so each run is the same
  await pg.evaluate((sp) => { const S = globalThis.__film.screen; S.state.speed = sp; for (let k = 0; k < 40; k++) S.filmStep(0); }, speed);
  // seek: the race run on at 0.1 s steps without drawing
  const seek = (t) => pg.evaluate((t) => { const S = globalThis.__film.screen, sp = S.state.speed; S.state.speed = 1;
    let n = 0; while (S.race.t < t && !S.race.done && n++ < 200000) S.filmStep(0.1, true); S.state.speed = sp; return S.race.t; }, t);
  // after a seek: drawn until everything the view needs is made, then two seconds for the camera to catch up
  const settle = () => pg.evaluate(() => { const S = globalThis.__film.screen;
    for (let k = 0; k < 600 && !S.state.warm; k++) S.filmStep(0);
    for (let k = 0; k < 60; k++) S.filmStep(1 / 30); });
  if (opt('tiles', '')) for (const k of ['backTile', 'backTileChase']) { // --tiles dir/prefix: the backdrop pictures themselves
    const u = await pg.evaluate((k) => globalThis.__film.screen.scene[k]?.toDataURL('image/png') ?? null, k);
    if (u) require('fs').writeFileSync(`${opt('tiles', '')}-${k}.png`, Buffer.from(u.split(',')[1], 'base64')); }
  const dumpItems = () => pg.evaluate(() => { const c = globalThis.__film.screen.scene.chase, C = c.cam, L = c.itemsFrom(c._S[0]?.s ?? c.s0, c.s1);
    const pl = (o) => { const r = {}; for (const k in o) { const v = o[k]; if (['number','string','boolean'].includes(typeof v)) r[k] = typeof v === 'number' ? +v.toFixed(2) : v; } return r; };
    const SCN = L.filter((i) => i.k === 'scn' && Math.abs((i.s ?? 0) - c.cs) < 40).map((i) => JSON.stringify(i, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > 40) || v instanceof HTMLElement ? '[obj]' : v).slice(0, 700));
    return { SCN, cam: pl(C), it: L.map((i) => ({ ...pl(i), D: i.wx != null ? +Math.hypot(i.wx - C.x, i.wy - C.y).toFixed(1) : i.t ? +Math.hypot(i.t.x - C.x, i.t.y - C.y).toFixed(1) : null })).filter((i) => i.k !== 'runner' && (i.D == null ? Math.abs((i.s ?? 0) - c.cs) < 15 : i.D < 15)).slice(0, 40) }; });
  const camOf = () => pg.evaluate(() => { const S = globalThis.__film.screen.scene, c = S.chase, f = S.follow ?? S.race.player;
    return c ? { yaw: +c.yaw.toFixed(5), pitch: +c.pitch.toFixed(5), roll: +c.roll.toFixed(5), cs: +(c.cs ?? 0).toFixed(2), lat: +c.lat.toFixed(3), fs: +(f?.s ?? 0).toFixed(2), fl: +(f?.vl ?? 0).toFixed(3) } : { camS: S.camS }; });
  // --bare 1: the picture alone, no HUD over it (for the share card and the thumbnail)
  // --noticker 1: the race's news lines hidden (each goes after 9 real seconds, so which show differs run to run), and
  // the page's transitions off (they run on the real clock)
  if (opt('noticker', '')) await pg.addStyleTag({ content: '#ticker{visibility:hidden!important} *,*::before,*::after{transition:none!important;animation:none!important}' });
  const shot = async (i) => {
    if (opt('items', '')) console.log(JSON.stringify(await dumpItems()));
    const file = path.join(out, `f-${String(i).padStart(3, '0')}.png`);
    if (!opt('bare', '')) return pg.screenshot({ path: file });
    await pg.addStyleTag({ content: 'body *{visibility:hidden!important} .race-cv{visibility:visible!important}' });
    return pg.locator('.race-cv').screenshot({ path: file });
  };
  const meta = [];
  if (opt('arch', '')) { // --arch 1: the camera's way past the start arch, a line each tenth of a second, and stills at --archt
    const T = (A.archt ?? []).map(Number); let k = 0;
    for (let i = 0; i < 60; i++) {
      const o = await pg.evaluate(() => { const S = globalThis.__film.screen, v = S.scene.chase, q = v.spot(0), hw = v.hw(-0.5) + 0.7, c = v.cam;
        const g = (off) => { const e = v.edge(q, off, 0); return Math.hypot(e[0] - c.x, e[1] - c.y).toFixed(1); };
        const d = v.cs3(...v.edge(q, 0, 4.6))[2]; return [S.race.t.toFixed(2), 'cs', v.cs.toFixed(1), 'L', g(-hw), 'R', g(hw), 'plane', d.toFixed(1)].join(' '); });
      const t = +o.split(' ')[0]; if (i % 5 === 0) console.log(o);
      if (k < T.length && t >= T[k] - 0.01) { await shot(k); k++; }
      await pg.evaluate(() => globalThis.__film.screen.filmStep(1 / 20)); }
    console.log('errors', errs.length); await b.close(); srv.close(); return; }
  if (opt('atm', '')) {
    let i = 0;
    for (const m of A.atm.map(Number)) {
      await pg.evaluate((m) => { const S = globalThis.__film.screen, f = () => (S.scene.follow ?? S.race.player ?? S.race.order[0]).s; S.state.speed = 1; let n = 0; while (f() < m - 8 && !S.race.done && n++ < 200000) S.filmStep(0.1, true); }, m);
      await settle();
      console.log(course, JSON.stringify(await pg.evaluate(() => { const S = globalThis.__film.screen; return [S.race.D, S.race.runners.length, S.race.t.toFixed(1), S.scene.follow?.s]; })));
      const nf = +opt('clip', 1);
      for (let k = 0; k < nf; k++) { if (k) await pg.evaluate((d) => { globalThis.__film.screen.filmStep(d); }, 1 / fps); await shot(i++); }
    }
    console.log('errors', errs.length, errs[0] ?? ''); await b.close(); srv.close(); return;
  }
  // --profile N: a CPU profile of N frames drawn from --at; prints the functions taking the most time (self and total)
  if (opt('profile', '')) {
    await seek(at); await settle();
    // --nogl 1: the GL draw calls made to do nothing, so what is left is the page's own work
    if (opt('nogl', '')) await pg.evaluate(() => { const ch = globalThis.__film.screen.scene.chase;
      for (const k of Object.keys(ch)) { const o = ch[k]; if (o && o.meshes && o.gl) { o.gl.drawElements = () => {}; o.gl.drawArrays = () => {}; } } });
    const cdp = await pg.context().newCDPSession(pg);
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
    await pg.evaluate((n) => { const S = globalThis.__film.screen; for (let k = 0; k < n; k++) S.filmStep(1 / 30); }, +opt('profile', 30));
    const { profile } = await cdp.send('Profiler.stop');
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(), parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const cnt = new Map(); for (const s of profile.samples) cnt.set(s, (cnt.get(s) ?? 0) + 1);
    const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0]}:${n.callFrame.lineNumber + 1}`;
    const tot = new Map(); let all = 0;
    for (const [id, c] of cnt) {
      all += c; const n = byId.get(id); self.set(name(n), (self.get(name(n)) ?? 0) + c);
      const seen = new Set(); for (let q = id; q != null; q = parent.get(q)) { const nm = name(byId.get(q)); if (!seen.has(nm)) { seen.add(nm); tot.set(nm, (tot.get(nm) ?? 0) + c); } }
    }
    const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, +(opt("top", 30))).map(([k, v]) => `${(100 * v / all).toFixed(1).padStart(5)}%  ${k}`).join('\n');
    console.log('SELF\n' + top(self) + '\n\nTOTAL\n' + top(tot));
    // --callers NAME: who calls the native or page function NAME, by its own samples
    if (opt('callers', '')) {
      const by = new Map();
      for (const [id, c] of cnt) { const n = byId.get(id); if ((n.callFrame.functionName || '') !== opt('callers', '')) continue;
        const p = byId.get(parent.get(id)); const k = p ? name(p) : '?'; by.set(k, (by.get(k) ?? 0) + c); }
      console.log('\nCALLERS of ' + opt('callers', '') + '\n' + top(by));
    }
    await b.close(); srv.close(); return;
  }
  // --alloc N: what N frames drawn from --at allocate, by the function allocating (sampled: a sample each 16 KB)
  if (opt('alloc', '')) {
    await seek(at); await settle();
    const cdp = await pg.context().newCDPSession(pg);
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 16384, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    await pg.evaluate((n) => { const S = globalThis.__film.screen; for (let k = 0; k < n; k++) S.filmStep(1 / 30); }, +opt('alloc', ''));
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    const by = new Map(); let all = 0;
    const walk = (n) => { const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0]}:${n.callFrame.lineNumber + 1}`;
      by.set(k, (by.get(k) ?? 0) + n.selfSize); all += n.selfSize; for (const c of n.children) walk(c); };
    walk(profile.head);
    console.log(`${(all / 1e6 / +opt('alloc', '')).toFixed(2)} MB a frame\n` + [...by].sort((a, b) => b[1] - a[1]).slice(0, +opt('top', 30))
      .map(([k, v]) => `${(v / 1e3 / +opt('alloc', '')).toFixed(0).padStart(7)} KB  ${k}`).join('\n'));
    await b.close(); srv.close(); return;
  }
  // --heap N: the race run on from --at, drawn, N times 300 frames at --speed; the heap after a collection each time
  // (does anything grow as a long race goes on?)
  if (opt('heap', '')) {
    await seek(at); await settle();
    const cdp = await pg.context().newCDPSession(pg);
    await cdp.send('HeapProfiler.enable');
    for (let i = 0; i <= +opt('heap', ''); i++) {
      if (i) await pg.evaluate(() => { const S = globalThis.__film.screen; for (let k = 0; k < 300 && !S.race.done; k++) S.filmStep(1 / 30); });
      await cdp.send('HeapProfiler.collectGarbage');
      const { usedSize } = await cdp.send('Runtime.getHeapUsage');
      const info = await pg.evaluate(() => { const S = globalThis.__film.screen, sc = S.scene, g = sc.chase?.glv;
        return { t: Math.round(S.race.t), sprites: sc.pp?.cache.size, spritePx: Math.round((sc.pp?.mem.px ?? 0) / 1e6),
          tex: g?.stex?.size, texPx: Math.round((g?.spx ?? 0) / 1e6), dom: document.getElementsByTagName('*').length }; });
      console.log(`heap ${(usedSize / 1e6).toFixed(1)} MB`, JSON.stringify(info));
    }
    await b.close(); srv.close(); return;
  }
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
  // --s a,b,c: one still as the runner followed reaches each of these meters of course (to set beside a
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
      if (i > 200 || (opt('until', '') && rt >= +opt('until', ''))) break;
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
  if (opt('first', '')) for (const [k, e] of Object.entries(await pg.evaluate(() => globalThis.__first)).sort((a, b) => a[1].t - b[1].t)) console.log('FIRST', JSON.stringify(e), k);
  console.log('cells drawn', await pg.evaluate(() => [globalThis.__px?.slice(-4), globalThis.__cells, globalThis.__gl1, globalThis.__frac ? [globalThis.__frac.size, [...globalThis.__frac].slice(0,3)] : 0]));
  await b.close(); srv.close();
  console.log(`${meta.length} frames -> ${out}${errs.length ? `\nPAGE ERRORS:\n${[...new Set(errs)].join('\n')}` : ''}`);
  try { console.log(execFileSync('python3', ['/dev/null', out], { encoding: 'utf8' })); }
  catch (e) { console.log('filmcheck failed', e.message); }
})();
