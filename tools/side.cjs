// Time the page's own work a frame in the side view (tools/perf.cjs does the behind view; what is real here is as there:
// the page is told it has a GPU, whose drawing isn't made).
//
//   node tools/side.cjs [--course vcp] [--n 84,200] [--split 0,1] [--only 1,8,16,32,start] [--frames 180] [--runs 1]
//                       [--root .] [--vs DIR] [--cpu 1] [--profile 12] [--seed 1] [--view side|chase]
//
// The race is the same every run (Math.random seeded), a sixtieth of a second a frame. --runs N: each frame its quickest
// of N runs. --vs DIR: that checkout timed too, turn and turn about. sim: the race's steps, of each frame's time.
const { chromium } = require('playwright');
const { opt, serve, patch, q, sums, find } = require('./pagekit.cjs');
const N = +opt('frames', 180), runs = +opt('runs', 1), top = +opt('profile', 0), seed = +opt('seed', 1), cpu = +opt('cpu', 1);
const roots = [opt('vs', ''), opt('root', '.')].filter(Boolean), only = opt('only', 'start,1,8,16,32').split(',');
(async () => {
  const b = await chromium.launch(), srv = await Promise.all(roots.map((r) => serve(r)));
  console.log(`${roots.join(' (A) against ')}${roots.length > 1 ? ' (B)' : ''}, ${opt('view', 'side')} view, ${cpu}x slower, ${N} frames, best of ${runs}\ncourse     field     speed |   p50    p95    p99    max   >8ms | sim p50   p99 | mean ms: sim  draw   hud | same race`);
  for (const course of opt('course', 'vcp').split(',')) for (const n of opt('n', '84,200').split(',').map(Number)) for (const split of opt('split', '0').split(',').map(Number)) {
    const got = new Map();
    for (let i = 0; i < runs * roots.length; i++) {
      const side = (i + Math.floor(i / roots.length)) % roots.length, last = i >= (runs - 1) * roots.length;
      const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(), errs = [];
      pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/ERR_|404/.test(m.text())) errs.push(m.text()); });
      await pg.route(/googleapis|gstatic/, (x) => x.abort());
      await pg.addInitScript(patch, [seed, false]);
      await pg.addInitScript(([v, qk]) => { for (const [k, x] of Object.entries({ steer: 'assist', viewPick: v, view: v, quick: qk })) localStorage.setItem(`harrier.${k}`, JSON.stringify(x)); },
        [opt('view', 'side'), { kind: 'xc', course, ...(n > 100 ? { div: 'colM', field: 'champ' } : { div: 'hsB', field: 'inv' }), ...(split ? { players: 2, screen: 'split' } : {}) }]);
      await pg.goto(`${srv[side].url}?film&worker`); await pg.waitForSelector('[data-go=quick]'); await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`);
      const click = (s) => pg.evaluate(([s, n]) => { globalThis.__reseed(n); document.querySelector(s).click(); }, [s, seed]);
      await click('#q-go'); await pg.waitForSelector('#scr-race [data-o=go]'); await click('#scr-race [data-o=go]');
      await pg.waitForFunction(() => globalThis.__film?.screen);
      const field = await pg.evaluate(async (seed) => {
        const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => requestAnimationFrame(r)); let k = 0;
        S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
        S.hud(0); for (let i = 0; i < 3000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
        globalThis.__K.stub = true; // (and the other view, made in the background, done with first)
        for (let i = 0; i < 600 && (i < 20 || !S.scenes().every((s) => s.pwDone || s.opts.noPrewarm)); i++) { S.draw(0); S.hud(1 / 60); await nap(); }
        k = 0; return S.race.runners.length;
      }, seed);
      const cdp = await pg.context().newCDPSession(pg);
      if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      for (const sp of only) {
        const run = (N, arm) => pg.evaluate(async ([sp, N, arm]) => {
          const S = globalThis.__film.screen, nap = () => new Promise((r) => requestAnimationFrame(r)), T = { sim: 0, draw: 0, hud: 0 };
          if (arm) { // to 100 s in, then at its speed a while, so the sprites that speed wants are mostly made
            S.state.speed = 1; S.state.autoSlowed = true; if (sp !== 'start') while (S.race.t < 100) S.filmStep(0.1, true);
            S.state.speed = sp === 'start' ? 1 : +sp; if (sp !== 'start') for (let i = 0; i < 45; i++) { S.filmStep(1 / 60); await nap(); }
            return null;
          }
          const w = {}, R = [];
          for (const [k, m] of [['sim', 'advance'], ['draw', 'draw'], ['hud', 'hud']]) { w[m] = S[m]; S[m] = function (...a) { const t = performance.now(); w[m].apply(S, a); T[k] += performance.now() - t; }; }
          for (let i = 0; i < N && !S.race.done; i++) { await nap(); T.sim = T.draw = T.hud = 0; const t = performance.now(); S.filmStep(1 / 60); R.push({ ms: performance.now() - t, ...T }); }
          Object.assign(S, w);
          return { R, at: S.race.runners.reduce((t, r) => t + r.s, 0) };
        }, [sp, N, arm]);
        await run(N, true);
        if (top && last) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 150 }); await cdp.send('Profiler.start'); }
        const r = await run(N, false);
        if (top && last) { const s = sums((await cdp.send('Profiler.stop')).profile, (x) => x.some((y) => y.startsWith('S.filmStep')) || x[0].startsWith('(garbage')); r.prof = s; }
        const k = `${side} ${sp}`; got.set(k, [...(got.get(k) ?? []), r]);
      }
      if (errs.length) console.log('PAGE ERRORS: ' + [...new Set(errs)].slice(0, 4).join(' | '));
      await pg.context().close(); globalThis.field = field;
    }
    for (const sp of only) for (const side of roots.keys()) {
      const rs = got.get(`${side} ${sp}`), F = rs[0].R.map((_, i) => rs.map((r) => r.R[i]).sort((x, y) => x.ms - y.ms)[0]);
      const same = new Set(roots.flatMap((_, o) => got.get(`${o} ${sp}`).map((r) => r.at))).size === 1, ms = F.map((x) => x.ms), sim = F.map((x) => x.sim), p = (x, n = 6, d = 2) => x.toFixed(d).padStart(n), avg = (k) => F.reduce((t, x) => t + x[k], 0) / F.length;
      console.log(`${(roots.length > 1 ? `${course} ${'AB'[side]}` : course).padEnd(10)} ${String(globalThis.field).padStart(3)}${split ? ' split' : '      '} ${sp.padStart(5)}${sp === 'start' ? '' : 'x'} | ${p(q(ms, 0.5))} ${p(q(ms, 0.95))} ${p(q(ms, 0.99))} ${p(Math.max(...ms))} ${String(ms.filter((x) => x > 8).length).padStart(6)} | ${p(q(sim, 0.5))} ${p(q(sim, 0.99))} | ${p(avg('sim'), 13)} ${p(avg('draw'), 5)} ${p(avg('hud'), 5)} | ${same ? 'yes' : 'NO'}`);
      const pr = rs.at(-1).prof;
      if (pr) for (const k of ['self', 'tot']) console.log(`-- ${k}, ms a frame\n` + [...pr[k]].sort((x, y) => y[1] - x[1]).slice(0, k === 'tot' ? top * 2 : top).map(([f, v]) => `  ${(v / F.length).toFixed(3).padStart(7)}  ${f}`).join('\n'));
    }
  }
  await b.close(); srv.forEach((s) => s.close());
})().catch((e) => { console.error(e); process.exit(1); });
