// Which of two versions of the game is the quicker a frame in the behind view, told finely: the same race in a page of each, a frame of
// one and then the same frame of the other, all the way. tools/perf.cjs --vs runs one race after the other, and the machine's own
// speed drifts more between two runs than most changes are worth; here both have the same moment. What is timed is as there: the
// page's own work, no GPU time.
//
//   node tools/pairs.cjs --vs checkout [--root .] [--course mtsac] [--at start84] [--seeds 8] [--seed 1] [--frames 240] [--cpu 1]
//
// --at: start84, bend84, fast84x16, start200, bend200, fast200x16. For each race the second (--root, B) less the first (--vs, A), ms: all
// frames / the slowest twentieth / the middle one / the first hundred; then those averaged over the races (each run twice, --seeds 8 is
// 16), with the error. Two copies of one version, at --cpu 1: all +0.05 (0.05) and +0.04 (0.05), slowest twentieth +0.03 (0.12) and +0.12 (0.22).
// buf, tex: KB a frame sent to the GPU as numbers and as pictures' pixels.
const { chromium } = require('playwright'), path = require('path'), { serve, patch, find, opt, q } = require('./pagekit.cjs');

const roots = [opt('vs', ''), opt('root', path.join(__dirname, '..'))].map((r) => path.resolve(r)), seed0 = +opt('seed', 1), seeds = +opt('seeds', 8), N = +opt('frames', 240);
const course = opt('course', 'mtsac'), s = { start84: { n: 84, at: 'start', speed: 1 }, bend84: { n: 84, at: 'bend', speed: 2 }, fast84x16: { n: 84, at: 100, speed: 16 },
  start200: { n: 200, at: 'start', speed: 1 }, bend200: { n: 200, at: 'bend', speed: 2 }, fast200x16: { n: 200, at: 100, speed: 16 } }[opt('at', 'start84')];
s.k = opt('at', 'start84');
/** in the page: what is sent to the GPU, counted */
function sent() {
  const G = WebGL2RenderingContext.prototype, K = globalThis.__K; K.buf = 0; K.texB = 0;
  for (const k of ['bufferData', 'bufferSubData']) { const f = G[k]; G[k] = function (...v) { const x = v.find((y) => ArrayBuffer.isView(y)); if (x) K.buf += v[4] ? v[4] * x.BYTES_PER_ELEMENT : x.byteLength; return f.apply(this, v); }; }
  const f = G.texSubImage2D; G.texSubImage2D = function (...v) { if (v.length === 9 && ArrayBuffer.isView(v[8])) K.texB += v[4] * v[5] * (v[7] === 5126 ? 16 : 4); return f.apply(this, v); };
}

(async () => {
  const sv = await Promise.all(roots.map((r) => serve(r)));
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] }), all = [];
  const st = (v) => { const m = v.reduce((t, x) => t + x, 0) / v.length; return [m, Math.sqrt(v.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(1, v.length - 1) / v.length)]; }, f2 = ([m, e]) => `${m >= 0 ? '+' : ''}${m.toFixed(2)} (${all.length > 1 ? e.toFixed(2) : '?'})`;
  // (each race twice, the pages opened one way around and then the other; whose frame goes first shuffled, two and two: taken in turns of
  // four, they kept step with the HUD, which writes a panel a frame of its four, so one version had the dearer frames second every time)
  for (let run = 0; run < seeds * 2; run++) {
    const seed = seed0 + (run >> 1);
    let z = run * 7919 + 17, side = 0; const rnd = () => ((z = (Math.imul(z, 1103515245) + 12345) >>> 0) >>> 16) & 1;
    const P = [];
    for (const k of run % 2 ? [0, 1] : [1, 0]) {
      const pg = P[k] = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); pg.on('pageerror', (e) => console.log('ERR', e.message));
      await pg.addInitScript(patch, [seed, false]); await pg.addInitScript(sent);
      await pg.addInitScript(([q]) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, [{ kind: 'xc', course, ...(s.n === 84 ? { div: 'hsB', field: 'inv' } : { div: 'colM', field: 'champ' }) }]);
      await pg.goto(`${sv[k].url}?film&worker`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300);
      await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`, { timeout: 20000 }); await pg.click(`[data-course=${course}]`);
      const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); document.querySelector(sel).click(); }, [sel, seed]);
      await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(300); await click('[data-o=go]');
      await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
      await pg.evaluate(async ({ seed, at, speed }) => {
        const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => requestAnimationFrame(r));
        let k = 0; S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
        S.hud(0); for (let i = 0; i < 3000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
        if (!S.state.warm) throw new Error('never warm');
        globalThis.__K.stub = true; k = 0; for (let i = 0; i < 40; i++) { S.filmStep(0); await nap(); }
        const race = S.race, tr = race.track, sc = S.scene, fo = () => sc.follow ?? race.player, seek = (ok) => { S.state.speed = 1; let n = 0; while (!ok() && !race.done && n++ < 40000) S.filmStep(0.1, true); };
        if (at === 'bend') { const v = sc.chase; let best = 0, bs = 0; const hd = (s) => { const a = v.at(s); return Math.atan2(a.ty, a.tx); };
          for (let s = Math.max(500, fo().s + 60); s < tr.D - 500; s += 5) { let t = 0; for (let k = 0; k < 40; k += 5) { let d = hd(s + k + 5) - hd(s + k); d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } if (Math.abs(t) > best) { best = Math.abs(t); bs = s; } } seek(() => fo().s >= bs - 15);
        } else if (at !== 'start') seek(() => race.t >= at);
        S.state.speed = speed; S.state.autoSlowed = true; if (at !== 'start') for (let i = 0; i < 45; i++) { S.filmStep(1 / 60); await nap(); }
        globalThis.__one = async () => { await nap(); const K = globalThis.__K; K.buf = 0; K.texB = 0; const t0 = performance.now(); S.filmStep(1 / 60); return [performance.now() - t0, race.runners.reduce((t, r) => t + r.s, 0), K.buf, K.texB]; };
      }, { seed, at: s.at, speed: s.speed });
      if (+opt('cpu', 1) > 1) await (await pg.context().newCDPSession(pg)).send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
    }
    const R = [[], []]; let off = 0;
    for (let i = 0; i < N; i++) { side = i & 1 ? 1 - side : rnd(); const o = side ? [1, 0] : [0, 1], g = []; for (const k of o) R[k].push(g[k] = await P[k].evaluate(() => globalThis.__one())); if (g[0][1] !== g[1][1]) off++; }
    const ms = R.map((x) => x.map((y) => y[0])), av = (v) => v.reduce((t, x) => t + x, 0) / v.length, top = (v, p) => av([...v].sort((a, b) => b - a).slice(0, Math.ceil(v.length * p)));
    const row = [av(ms[1]) - av(ms[0]), top(ms[1], 0.05) - top(ms[0], 0.05), q(ms[1], 0.5) - q(ms[0], 0.5), av(ms[1].slice(0, 100)) - av(ms[0].slice(0, 100))]; all.push(row);
    console.log(`${course} ${s.k} seed ${seed}${run & 1 ? 'b' : 'a'}: A ${av(ms[0]).toFixed(2)} B-A ${row.map((x) => x.toFixed(2)).join(' / ')}  buf KB ${R.map((x) => (av(x.map((y) => y[2])) / 1024).toFixed(0)).join(' > ')} tex KB ${R.map((x) => (av(x.map((y) => y[3])) / 1024).toFixed(0)).join(' > ')}${off ? ` NOT THE SAME RACE ${off}` : ''}`);
    for (const p of P) await p.context().close();
  }
  console.log(`= ${course} ${s.k} cpu ${opt('cpu', 1)}: all ${f2(st(all.map((r) => r[0])))}, slowest 5% ${f2(st(all.map((r) => r[1])))}, middle ${f2(st(all.map((r) => r[2])))}, first 100 ${f2(st(all.map((r) => r[3])))}`);
  await b.close(); sv.forEach((v) => v.close());
})().catch((e) => { console.error(e); process.exit(1); });
