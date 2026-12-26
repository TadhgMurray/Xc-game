// Where a frame of the behind view goes, part by part, and why a moving one takes longer than the same one drawn again.
// One frame in three is drawn four times: as the race has it (moved on: the race stepped, new sprites sent, the HUD); again at once,
// nothing moved (what the drawing itself takes with everything at hand); once more after 32 MB of something else has been
// read through (its memory gone cold); and last after a wait for the next frame, as every real one comes (rested). So for a part:
// again is its own work, cold and rested less that what the memory and the wait bring, and moving - rested what moving on itself does.
//
//   node tools/split.cjs [--root .] [--course shelby] [--at bend200] [--seeds 4] [--seed 1] [--frames 360] [--cpu 1]
//
// A part's time leaves out the parts within it. "untimed" are the frames in between with the timers off: what a frame really takes.
// No GPU time, as in tools/perf.cjs.
const { chromium } = require('playwright'), path = require('path'), { serve, patch, find, opt } = require('./pagekit.cjs');
const root = path.resolve(opt('root', path.join(__dirname, '..'))), course = opt('course', 'shelby'), at = opt('at', 'bend200'), N = +opt('frames', 360);
const s = { start84: { n: 84, at: 'start', speed: 1 }, bend84: { n: 84, at: 'bend', speed: 2 }, start200: { n: 200, at: 'start', speed: 1 }, bend200: { n: 200, at: 'bend', speed: 2 }, fast84x8: { n: 84, at: 100, speed: 8 }, fast200x16: { n: 200, at: 100, speed: 16 } }[at];
(async () => {
  const sv = await serve(root), b = await chromium.launch(), all = [];
  for (let seed = +opt('seed', 1), end = seed + +opt('seeds', 4); seed < end; seed++) {
    const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); pg.on('pageerror', (e) => console.log('ERR', e.message));
    await pg.addInitScript(patch, [seed, false]);
    await pg.addInitScript(([q]) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, [{ kind: 'xc', course, ...(s.n === 84 ? { div: 'hsB', field: 'inv' } : { div: 'colM', field: 'champ' }) }]);
    await pg.goto(`${sv.url}?film&worker`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300);
    await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`, { timeout: 20000 }); await pg.click(`[data-course=${course}]`);
    const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); document.querySelector(sel).click(); }, [sel, seed]);
    await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(300); await click('[data-o=go]');
    await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
    if (+opt('cpu', 1) > 1) await (await pg.context().newCDPSession(pg)).send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
    all.push(await pg.evaluate(async ({ at, speed, N }) => {
      const S = globalThis.__film.screen, nap = () => new Promise((r) => requestAnimationFrame(r));
      S.hud(0); for (let i = 0; i < 3000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
      if (!S.state.warm) throw new Error('never warm');
      globalThis.__K.stub = true; for (let i = 0; i < 40; i++) { S.filmStep(0); await nap(); }
      const race = S.race, tr = race.track, sc = S.scene, fo = () => sc.follow ?? race.player, seek = (ok) => { S.state.speed = 1; let n = 0; while (!ok() && !race.done && n++ < 40000) S.filmStep(0.1, true); };
      if (at === 'bend') { const v = sc.chase; let best = 0, bs = 0; const hd = (x) => { const a = v.at(x); return Math.atan2(a.ty, a.tx); };
        for (let x = Math.max(500, fo().s + 60); x < tr.D - 500; x += 5) { let t = 0; for (let k = 0; k < 40; k += 5) { let d = hd(x + k + 5) - hd(x + k); d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } if (Math.abs(t) > best) { best = Math.abs(t); bs = x; } } seek(() => fo().s >= bs - 15);
      } else if (at !== 'start') seek(() => race.t >= at);
      S.state.speed = speed; S.state.autoSlowed = true; if (at !== 'start') for (let i = 0; i < 45; i++) { S.filmStep(1 / 60); await nap(); }
      const ch = sc.chase, gl = ch.glv, T = [{}, {}, {}, {}], stack = []; let on = null;
      /** o[k] timed as name's (or name(args)'s), less what is timed within it */
      const wrap = (o, k, name) => { if (!o || typeof o[k] !== 'function') { console.log('no', k); return; } const f = o[k]; o[k] = function (...v) {
        if (!on) return f.apply(this, v);
        const n = typeof name === 'function' ? name(v) : name, e = [n, 0], t0 = performance.now(); stack.push(e);
        try { return f.apply(this, v); } finally { const t = performance.now() - t0; stack.pop(); on[n] = (on[n] ?? 0) + t - e[1]; if (stack.length) stack[stack.length - 1][1] += t; } }; };
      wrap(S, 'advance', 'race step'); wrap(S, 'hud', 'HUD'); wrap(S, 'draw', 'draw, other');
      wrap(sc, 'prewarm', 'sprites made ahead'); wrap(sc, 'finish', 'finish (labels, palette)'); wrap(sc, 'drawWeather', 'weather'); wrap(sc, 'easeLanes', 'lanes eased');
      wrap(ch, 'setCamera', 'camera, sight lines'); wrap(ch, 'samples', 'camera, sight lines'); wrap(ch, 'crests', 'camera, sight lines'); wrap(ch, 'itemsFrom', 'what is in view'); wrap(ch, 'othersOn', 'what is in view');
      wrap(ch, 'frame', 'behind view, other'); wrap(ch, 'glItems', 'sort, still things'); wrap(ch, 'item', (v) => ({ runner: 'runners', fan: 'fans', tree: 'trees' })[v[0].k] ?? 'other props');
      if (gl) { wrap(gl, 'draw', '3D ground'); wrap(gl, 'flush', 'sprites sent, copied'); wrap(gl, 'sendBox', 'new sprites up'); wrap(gl, 'atlasAhead', 'new sprites up'); } if (ch.scn) { wrap(ch.scn, 'tufts', 'tufts, shadows'); wrap(ch.scn, 'shadows', 'tufts, shadows'); }
      const pp = sc.pp, out = { sent: 0, got: 0, made: 0, taken: 0 };
      if (pp) {
        wrap(pp, 'pixels', 'sprites made on the page'); wrap(pp, 'keepPx', 'new sprites: colors'); wrap(pp, 'sprite', 'new sprites: taken in');
        for (const k of ['planSide', 'planNext', 'planThese', 'planFast', 'planFan', 'plan']) wrap(pp, k, 'sprites planned');
        for (const [k, q] of [['send', 'sent'], ['got', 'got']]) { const f = pp[k]; pp[k] = function (...v) { const t0 = performance.now(); try { return f.apply(this, v); } finally { out[q] += performance.now() - t0; } }; }
        for (const [k, q] of [['pixels', 'made'], ['sprite', 'taken']]) { const f = pp[k]; pp[k] = function (...v) { out[q]++; return f.apply(this, v); }; }
      }
      const junk = new Float64Array(4 << 20); let plain = 0, np = 0, sum = 0; const tot = [0, 0, 0, 0]; let n = 0;
      for (let i = 0; i < N; i++) {
        await nap();
        if (i % 3) { const t0 = performance.now(); S.filmStep(1 / 60); if (i % 3 === 2) { plain += performance.now() - t0; np++; } continue; }
        n++;
        for (const k of [0, 1, 2, 3]) {
          if (k === 3) await nap();
          if (k === 2) for (let j = 0; j < junk.length; j += 8) sum += junk[j]++;
          on = T[k]; const t0 = performance.now(); if (k) S.draw(0); else S.filmStep(1 / 60); tot[k] += performance.now() - t0; on = null;
        }
      }
      return { T: T.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, v / n]))), tot: tot.map((v) => v / n), plain: plain / np, sum, out: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v / N])) };
    }, { at: s.at, speed: s.speed, N }));
    await pg.context().close();
  }
  const av = (f) => all.reduce((t, r) => t + (f(r) ?? 0), 0) / all.length, er = (f) => Math.sqrt(all.reduce((t, r) => t + ((f(r) ?? 0) - av(f)) ** 2, 0) / Math.max(1, all.length - 1) / all.length), p = (x) => x.toFixed(2).padStart(7);
  const names = [...new Set(all.flatMap((r) => r.T.flatMap((t) => Object.keys(t))))].sort((x, y) => av((r) => r.T[0][y]) - av((r) => r.T[0][x]));
  console.log(`${course} ${at} cpu ${opt('cpu', 1)}, ${all.length} races, ms a frame; untimed ${av((r) => r.plain).toFixed(2)}\n${'part'.padEnd(26)}  moving  again   cold rested  moving-rested (error)`);
  const line = (n, f) => console.log(`${n.padEnd(26)}${[0, 1, 2, 3].map((k) => p(av((r) => f(r, k)))).join('')}      ${p(av((r) => (f(r, 0) ?? 0) - (f(r, 3) ?? 0)))} (${er((r) => (f(r, 0) ?? 0) - (f(r, 3) ?? 0)).toFixed(2)})`);
  for (const n of names) line(n, (r, k) => r.T[k][n]);
  line('all', (r, k) => r.tot[k]);
  const o = (k) => av((r) => r.out[k]).toFixed(2);
  console.log(`outside those, ms a frame: sprites asked of the workers ${o('sent')}, taken from them ${o('got')}. Sprites a frame: ${o('taken')} new, ${o('made')} of them made on the page`);
  await b.close(); sv.close();
})().catch((e) => { console.error(e); process.exit(1); });
