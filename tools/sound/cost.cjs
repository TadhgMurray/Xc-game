// What the race's sound costs the page's own thread, in the real race screen with its audio running: two versions, a frame of one
// and then the same frame of the other (as tools/pairs.cjs, which has no sound: its pages are never tapped).
//
//   node tools/sound/cost.cjs [--vs checkout] [--root .] [--lab start] [--on start,pack] [--course mtsac] [--n 84,210] [--speed 1,8] [--at 0] [--frames 300] [--skip 0]
//
// A is --vs (or this checkout), B is --root, with an idea of labs.js in it if --lab names one and those of js/raceSounds.js that --on names switched on. sound: ms a frame in sound.update, and the
// mean of its slowest hundredth; first: its first frame, where a draft at the gun does what it does once (--skip leaves the first frames out of the rest); frame: the whole frame's page time, the sound's in it. No GPU time.
const { chromium } = require('playwright'), path = require('path'), { serve, patch, find, opt } = require('../pagekit.cjs');
const here = path.join(__dirname, '../..'), roots = [opt('vs', here), opt('root', here)].map((r) => path.resolve(r)), N = +opt('frames', 300), course = opt('course', 'mtsac'), at = +opt('at', 0), skip = +opt('skip', 0);

(async () => {
  const sv = await Promise.all(roots.map((r) => serve(r))), b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const av = (v) => v.reduce((t, x) => t + x, 0) / v.length, top = (v) => av([...v].sort((x, y) => y - x).slice(0, Math.ceil(v.length / 100)));
  for (const n of opt('n', '84,210').split(',').map(Number)) for (const speed of opt('speed', '1,8').split(',').map(Number)) {
    const P = await Promise.all([0, 1].map(async (k) => {
      const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); pg.on('pageerror', (e) => console.log('ERR', 'AB'[k], e.message));
      await pg.addInitScript(patch, [1, false]);
      await pg.addInitScript((q) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, { kind: 'xc', course, ...(n < 100 ? { div: 'hsB', field: 'inv' } : { div: 'colM', field: 'champ' }) });
      await pg.goto(`${sv[k].url}?film&worker`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300);
      await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`, { timeout: 20000 }); await pg.click(`[data-course=${course}]`);
      const click = (sel) => pg.evaluate((sel) => { globalThis.__reseed(1); document.querySelector(sel).click(); }, sel);
      await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(300); await click('[data-o=go]');
      await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
      await pg.evaluate(async ({ speed, at, lab, on }) => {
        const I = on ? await import('/js/raceSounds.js') : null; for (const k of on ? on.split(',') : []) I.ON[k] = true;
        const S = globalThis.__film.screen, nap = () => new Promise((r) => requestAnimationFrame(r)), { sound } = await import('/js/audio.js'), { race, scene } = S, P = race.player;
        for (let i = 0; i < 3000 && !S.state.warm; i++) { S.draw(0); await nap(); }
        globalThis.__K.stub = true;
        const u = () => ({ race, focus: scene.follow ?? P, P, speed, paused: false, view: scene.view, dt: 1 / 60 });
        S.state.speed = 1; while (race.t < at) S.filmStep(0.1, true);
        sound.unlock(); sound.update(u());
        const D = sound._debug(), B = D.sess.beds; for (let i = 0; i < 400 && B.srcs.length < 10; i++) await new Promise((r) => setTimeout(r, 25));
        for (let i = 0; I && i < 400 && (i < 2 || !I.settled()); i++) { sound.update({ ...u(), dt: 0.0001 }); await new Promise((r) => setTimeout(r, 25)); }
        const L = lab ? await (await import('/tools/sound/labs.js')).labs[lab]({ race, ac: D.ac, sound, B, D, P, opts: { lead: 0 } }) : null;
        S.state.speed = speed; S.state.autoSlowed = true; let k = 0;
        globalThis.__one = async () => { await nap(); globalThis.__reseed(k++); const t0 = performance.now(); S.filmStep(1 / 60); const t1 = performance.now(); const x = u(); sound.update(x); L?.(x, k / 60); const t2 = performance.now(); return [t2 - t1, t2 - t0, race.runners.reduce((t, r) => t + r.s, 0), D.ac.state, race.runners.length]; };
      }, { speed, at, lab: k ? opt('lab', '') : '', on: k ? opt('on', '') : '' });
      return pg;
    }));
    const R = [[], []]; let off = 0;
    for (let i = 0; i < N; i++) { const g = []; for (const k of i & 1 ? [1, 0] : [0, 1]) R[k].push(g[k] = await P[k].evaluate(() => globalThis.__one())); if (g[0][2] !== g[1][2]) off++; }
    const f = (k, j) => { const v = R[k].slice(skip).map((x) => x[j]); return `${av(v).toFixed(3)} (slowest 1% ${top(v).toFixed(2)})`; };
    console.log(`${R[0][0][4]} runners ${speed}x, audio ${R[0][N - 1][3]}/${R[1][N - 1][3]}${off ? `, NOT THE SAME RACE in ${off}` : ''}\n   sound: A ${f(0, 0)}  B ${f(1, 0)}  first frame A ${R[0][0][0].toFixed(2)}  B ${R[1][0][0].toFixed(2)}\n   frame: A ${f(0, 1)}  B ${f(1, 1)}`);
    for (const p of P) await p.context().close();
  }
  await b.close(); sv.forEach((v) => v.close());
})().catch((e) => { console.error(e); process.exit(1); });
