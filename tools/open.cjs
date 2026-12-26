// From the page opened to the menu in use: how long till something shows, till the menu is there, and till a press on it is answered.
//
//   node tools/open.cjs [--root dist] [--cpu 4,1] [--runs 3] [--mbps 0] [--rtt 0] [--w 844 --h 390 --dpr 3] [--again 1] [--profile 25] [--files 1]
//
// --root dist: the built game (npm run build first), its files the size the real server sends. --again 1: a second visit too, its files
// in the browser's cache. first: the first words or picture; menu: its buttons there; answer: "Quick race" pressed as soon as it is there,
// to the page it opens drawn; busy: the page's long tasks till then, and the longest. --cpu slows the page's own thread only.
const { chromium } = require('playwright');
const { opt, serve, patch, sums, q } = require('./pagekit.cjs');
(async () => {
  const S = await serve(opt('root', 'dist'), { mbps: +opt('mbps', 0), rtt: +opt('rtt', 0) }), b = await chromium.launch(), top = +opt('profile', 0);
  console.log(`${opt('root', 'dist')}, ${+opt('mbps', 0) ? `${opt('mbps')} Mbit/s, ${opt('rtt', 0)} ms` : 'no limit on the link'}, ${opt('w', 844)}x${opt('h', 390)}\n cpu  visit  | first   menu  answer | busy  longest | files   KB`);
  for (const cpu of opt('cpu', '4,1').split(',').map(Number)) {
    /** @type {Record<string, number[][]>} */ const all = {};
    for (let r = 0; r < +opt('runs', 3); r++) {
      const cx = await b.newContext({ viewport: { width: +opt('w', 844), height: +opt('h', 390) }, deviceScaleFactor: +opt('dpr', 3), hasTouch: true, isMobile: true });
      await cx.route(/googleapis|gstatic/, (x) => x.abort());
      for (const visit of +opt('again', 0) ? ['first', 'again'] : ['first']) {
        const pg = await cx.newPage(), cdp = await cx.newCDPSession(pg), n0 = S.log.length;
        await pg.addInitScript(patch, [1, true]);
        await pg.addInitScript(() => {
          const L = (globalThis.__L = { task: [], menu: 0, answer: 0 });
          new PerformanceObserver((l) => { for (const e of l.getEntries()) L.task.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
          const look = () => {
            const go = /** @type {HTMLElement | null} */ (document.querySelector('[data-go=quick]')), at = performance.now();
            if (!L.menu && go?.offsetParent) { L.menu = at; go.click(); }
            if (L.menu && !document.querySelector('#scr-page.on')) document.querySelector('[data-go=quick]')?.click(); // (pressed till it is heard)
            if (document.querySelector('#scr-page.on #q-go')) { requestAnimationFrame(() => setTimeout(() => { L.answer = performance.now(); }, 0)); return; }
            requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        });
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        if (top) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
        await pg.goto(S.url, { waitUntil: 'commit' });
        await pg.waitForFunction(() => globalThis.__L?.answer, null, { timeout: 60000, polling: 50 });
        const s = top ? sums((await cdp.send('Profiler.stop')).profile, (x) => !/^\((idle|program)/.test(x[0])) : null;
        const L = await pg.evaluate(() => ({ ...globalThis.__L, first: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0 }));
        const T = L.task.filter(([t]) => t < L.answer).map((x) => x[1]), F = S.log.slice(n0);
        (all[visit] ??= []).push([L.first, L.menu, L.answer - L.menu, T.reduce((t, x) => t + x, 0), Math.max(0, ...T), F.length, F.reduce((t, f) => t + f.n, 0) / 1024]);
        if (+opt('files', 0) && !r) console.log(F.map((f) => `  ${String(f.t - F[0].t).padStart(5)} ms  ${(f.n / 1024).toFixed(0).padStart(5)} KB  ${f.p}`).join('\n'));
        if (s && !r) for (const k of ['self', 'tot']) console.log(`-- ${visit}, ${cpu}x, ${k} (ms)\n` + [...s[k]].sort((x, y) => y[1] - x[1]).slice(0, top).map(([f, v]) => `  ${v.toFixed(0).padStart(6)}  ${f}`).join('\n'));
        await pg.close();
      }
      await cx.close();
    }
    for (const [visit, R] of Object.entries(all)) { const m = R[0].map((_, i) => q(R.map((x) => x[i]), 0.5).toFixed(0)); console.log(`${String(cpu).padStart(3)}x  ${visit.padEnd(6)} | ${m[0].padStart(5)} ${m[1].padStart(6)} ${m[2].padStart(7)} | ${m[3].padStart(4)} ${m[4].padStart(8)} | ${m[5].padStart(5)} ${m[6].padStart(5)}`); }
  }
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
