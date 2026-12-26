// From a course clicked to the gun, and the first 20 seconds after it: how long, what is sent for, what stalls.
//
//   node tools/load.cjs [--course vcp] [--view chase|side] [--cpu 4] [--mbps 0] [--rtt 0] [--root dist] [--runs 1]
//                       [--jobs 1: what the build worker was asked for, when, and how long the answers took]
//                       [--w 844 --h 390 --dpr 3] [--field 84|200] [--after 20] [--profile 25] [--read 0] [--files 1]
//
// --root dist: the built game (npm run build first), its files the size the real server sends; or a checkout (--root .).
// The player is in a hurry: course, "To the start line" and "To the line" each clicked as soon as they're there
// (--read N: reads the start sheet N ms first; --pick N: N ms on the page after the course is clicked, and timed from there). --cpu slows the page's own thread only: Chrome has no way to slow a
// worker, so what the workers make comes sooner here than on a phone that slow. The GPU's drawing isn't made (perf.cjs).
// course>sheet: the click to the start sheet up; >warm: to the view ready; >gun: to the race off (the 3, 2, 1 is 1.95 s of it).
const { chromium } = require('playwright');
const { opt, serve, patch, q, sums, find } = require('./pagekit.cjs');
(async () => {
  const S = await serve(opt('root', 'dist'), { mbps: +opt('mbps', 0), rtt: +opt('rtt', 0) }), b = await chromium.launch();
  const cpus = opt('cpu', '4').split(',').map(Number), views = opt('view', 'chase').split(','), runs = +opt('runs', 1), after = +opt('after', 20) * 1000, top = +opt('profile', 0);
  console.log(`${opt('root', 'dist')}, ${opt('mbps', 0) === 0 ? 'no limit on the link' : `${opt('mbps')} Mbit/s`}\ncourse     view  cpu | title KB  menu KB  race KB | sheet   warm    gun | page busy to the gun, longest task | first ${after / 1000} s: frames p50  p95  p99  max  >33ms  >100ms | long tasks n, sum`);
  for (const course of opt('course', 'vcp').split(',')) for (const view of views) for (const cpu of cpus) for (let r = 0; r < runs; r++) {
    const pg = await (await b.newContext({ viewport: { width: +opt('w', 844), height: +opt('h', 390) }, deviceScaleFactor: +opt('dpr', 3), hasTouch: true, isMobile: true })).newPage();
    const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if ((m.type() === 'error' && !/ERR_|404/.test(m.text())) || /^build /.test(m.text())) errs.push(m.text()); });
    await pg.route(/googleapis|gstatic/, (x) => x.abort());
    await pg.addInitScript(patch, [1, true]);
    await pg.addInitScript(([v, f, o]) => {
      for (const [k, x] of Object.entries({ viewPick: v, view: v, quick: { kind: 'xc', course: o, ...f } })) localStorage.setItem(`harrier.${k}`, JSON.stringify(x));
      const L = (globalThis.__L = { task: [], fr: [], gun: 0 });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) L.task.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
      const W = globalThis.Worker, J = (L.jobs = []);
      globalThis.Worker = class extends W {
        constructor(u, o) { super(u, o); this.b = /build/.test(String(u)); if (this.b) { J.push(['a worker started', performance.now(), 0]); this.addEventListener('message', (e) => { const j = J.find((x) => x[3] === e.data.id); if (j) j[2] = performance.now(); }); } }
        postMessage(m, ...r) { if (this.b) J.push([m.name, performance.now(), 0, m.id]); const t = performance.now(); super.postMessage(m, ...r); if (this.b) J.at(-1)[4] = performance.now() - t; }
      };
      const raf = globalThis.requestAnimationFrame.bind(globalThis); let cd = false;
      globalThis.requestAnimationFrame = (f) => raf((t) => { const t0 = performance.now(); f(t); L.fr.push([t0, performance.now() - t0]); });
      const look = () => { const c = !!document.querySelector('.countdown'); if (cd && !c && !L.gun) L.gun = performance.now(); cd = c; raf(look); }; raf(look);
    }, [view, +opt('field', 84) === 200 ? { div: 'colM', field: 'champ' } : { div: 'hsB', field: 'inv' }, course === 'holmdel' ? 'vcp' : 'holmdel'] /* (another course picked last, so none of this one is there yet) */);
    S.log.length = 0;
    await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(1200);
    const n0 = S.log.length;
    await pg.click('[data-go=quick]'); await find(pg, course, { code: false }); await pg.waitForSelector(`[data-course=${course}]`); await pg.waitForTimeout(1500);
    const n1 = S.log.length;
    const cdp = await pg.context().newCDPSession(pg);
    if (top) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const T = await pg.evaluate(async ([course, read, pick]) => {
      const nap = (ms) => new Promise((r) => setTimeout(r, ms)), get = async (s) => { let e; while (!(e = document.querySelector(s))) await nap(4); return e; };
      (await get(`[data-course=${course}]`)).click(); await nap(1 + pick); const t0 = performance.now();
      (await get('#q-go')).click(); const go = await get('#scr-race [data-o=go]'), sheet = performance.now() - t0;
      await nap(1 + read); go.click();
      while (!globalThis.__L.gun) await nap(50);
      return { t0, sheet, warm: performance.getEntriesByName('harrier-warm')[0].startTime - t0, gun: globalThis.__L.gun - t0 };
    }, [course, +opt('read', 0), +opt('pick', 0)]);
    if (top) { const { profile } = await cdp.send('Profiler.stop'), s = sums(profile, (x) => !/^\((idle|program)/.test(x[0])); globalThis.prof = s; if (after) { await cdp.send('Profiler.start'); } }
    await pg.waitForTimeout(after);
    const s2 = top && after ? sums((await cdp.send('Profiler.stop')).profile, (x) => !/^\((idle|program)/.test(x[0])) : null;
    const L = await pg.evaluate(() => globalThis.__L), g = T.t0 + T.gun, sum = (v) => v.reduce((t, x) => t + x, 0);
    const pre = L.task.filter(([t]) => t >= T.t0 && t < g).map((x) => x[1]), post = L.task.filter(([t]) => t >= g).map((x) => x[1]), fr = L.fr.filter(([t]) => t >= g).map((x) => x[1]);
    const kb = (a, z) => (sum(S.log.slice(a, z).map((x) => x.n)) / 1024).toFixed(0), p = (x, n = 6, d = 0) => x.toFixed(d).padStart(n);
    console.log(`${course.padEnd(10)} ${view.padEnd(5)} ${String(cpu).padStart(2)}x | ${kb(0, n0).padStart(8)} ${kb(n0, n1).padStart(8)} ${kb(n1).padStart(8)} | ${p(T.sheet, 5)} ${p(T.warm)} ${p(T.gun)} | ${p(sum(pre), 8)} ${p(Math.max(0, ...pre), 8)} | ${String(fr.length).padStart(5)} ${p(q(fr, 0.5), 5, 1)} ${p(q(fr, 0.95), 5, 1)} ${p(q(fr, 0.99), 5, 1)} ${p(Math.max(0, ...fr), 5)} ${p(fr.filter((x) => x > 33).length, 5)} ${p(fr.filter((x) => x > 100).length, 5)} | ${p(post.length, 4)} ${p(sum(post))}`);
    if (+opt('files', 0)) for (const [nm, x, y] of [['title', 0, n0], ['menu', n0, n1], ['race', n1, undefined]]) console.log(`  ${nm}: ` + S.log.slice(x, y).sort((a, c) => c.n - a.n).slice(0, 12).map((f) => `${f.p.slice(1)} ${(f.n / 1024).toFixed(0)}`).join(', '));
    if (+opt('jobs', 0)) console.log(L.jobs.filter((j) => j[1] >= T.t0 - 5000).map(([n, a, z, , c = 0]) => `  ${(a - T.t0).toFixed(0).padStart(6)} ${z ? `+${(z - a).toFixed(0)}`.padStart(6) : '      '}  ${n}${c ? `, ${c.toFixed(1)} ms to send` : ''}`).join('\n'));
    if (+opt('pick', 0)) { const m = L.task.filter(([t]) => t >= T.t0 - opt('pick', 0) && t < T.t0).map((x) => x[1]); console.log(`  the page being set up: ${m.length} long tasks (over 50 ms), ${sum(m).toFixed(0)} ms in all, the longest ${Math.max(0, ...m).toFixed(0)}`); }
    if (top) for (const [nm, s] of [['to the gun', globalThis.prof], ['after it', s2]]) if (s) for (const k of ['self', 'tot']) console.log(`-- ${nm}, ${k} (ms)\n` + [...s[k]].sort((x, y) => y[1] - x[1]).slice(0, k === 'tot' ? top * 2 : top).map(([f, v]) => `  ${v.toFixed(0).padStart(6)}  ${f}`).join('\n'));
    if (errs.length) console.log('PAGE ERRORS: ' + [...new Set(errs)].slice(0, 5).join(' | '));
    await pg.context().close();
  }
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
