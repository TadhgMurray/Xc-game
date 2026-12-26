// A whole race, timed by the pictures shown: drawn by the page as ever, and by a worker (?viewworker=1), whose own drawing
// perf.cjs can't see. The gun at 1x, then the speed put up five seconds in, as people play it. No GPU here: its calls are not made once
// the race is warm, so this is the processor's side only.
//
//   node tools/viewtime.cjs [--root .] [--course lavern,mtsac] [--n 200] [--speed 32] [--secs 60] [--cpu 4] [--seeds 1,2,3] [--ways page,worker] [--size 1366x768] [--view chase|side|turn] [--json file]
//
// --view turn: from behind, and 13 s in, the field still packed, turned to the side as with the V key, and back again 8 s after that, twice.
// --n 84: a normal field, over 5 km. --secs: so many seconds of it at that speed, not all of the race (which at 2x takes a quarter of an hour).
// --cpu slows the page alone (Chrome slows no worker), so the worker's drawing is slowed here: its clock runs as many times faster while it
// draws, so what is held to so many milliseconds a picture (sprites) stops when it would on such a machine, and it is then held as long.
// Handing the picture over costs a worker about a millisecond at full speed, slowed as well. Each line: between one picture and the next (ms),
// how many gaps were over 50 and 100, the longest and when they came, and the page's own longest frames.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { serve, opt } = require('./pagekit.cjs');
const src = fs.readFileSync(path.join(__dirname, 'perf.cjs'), 'utf8'), at = src.indexOf('function patch(seed)');
const patch = eval('(' + src.slice(at, src.indexOf('\n}\n', at) + 2) + ')'); // (the GPU's calls, and the random numbers seeded)
const root = path.resolve(opt('root', path.join(__dirname, '..'))), cpu = +opt('cpu', 4), speed = +opt('speed', 32), secs = +opt('secs', 0), few = +opt('n', 200) < 100, view = opt('view', 'chase'), [W, H] = opt('size', '1366x768').split('x').map(Number);
/** how much slower than here a page slowed cpu times really runs (measured at 4: 4.24), and the handing over, ms */
const SLOW = cpu > 1 ? cpu * 1.06 : 1, HAND = 1.1 * (SLOW - 1);
const DRAW = 'inDepth(); scene.frame(A[1]);';

/** the worker's program, its drawing slowed and noted @param {string} t */
function timed(t) {
  if (!t.includes(DRAW)) throw new Error('viewWorker.js draws another way now: tools/viewtime.cjs DRAW');
  return t.replace(/standIn\(m\.page,.*\n/, (m) => `${m}(${patch})(1);\n`).replace(DRAW, `inDepth(); {
    const now = Performance.prototype.now.bind(performance), t0 = now(), slow = globalThis.__slow ?? 1;
    if (slow > 1) performance.now = () => t0 + (now() - t0) * slow;
    try { scene.frame(A[1]); } finally { delete performance.now; }
    const end = t0 + (now() - t0) * slow + (slow > 1 ? ${HAND} : 0);
    // (asleep, not busy: the memory's collections that fell in a busy wait cost nothing here, and it made garbage of its own)
    if (end > now()) Atomics.wait((globalThis.__nap ??= new Int32Array(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer)), 0, 0, end - now());
    (globalThis.__log ??= []).push([performance.timeOrigin + now(), race.t]);
  }`);
}
/** @param {string} course @param {string} way page or worker, and what else is asked for in the address @param {number} seed */
async function race(course, way, seed) {
  const S = await serve(root), b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: W, height: H } });
    p.on('pageerror', (e) => console.log('page error', e.message));
    p.on('console', (m) => { if (/view worker/.test(m.text())) console.log(m.text().slice(0, 300)); });
    await p.route('**/viewWorker.js*', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: timed(await x.text()) }); });
    await p.addInitScript(patch, 1);
    await p.addInitScript(([c, d, v]) => { localStorage.setItem('harrier.viewPick', JSON.stringify(v)); localStorage.setItem('harrier.quick', JSON.stringify({ kind: 'xc', course: c, div: d, field: d === 'hsB' ? 'inv' : 'champ' })); }, [course, few ? 'hsB' : 'colM', view === 'side' ? 'side' : 'chase']);
    await p.goto(`${S.url}?film&worker${way.replace('page', '').replace('worker', '&viewworker=1')}`);
    await p.click('#menu [data-go=quick]'); await p.waitForSelector('#q-go');
    await p.evaluate((s) => { globalThis.__reseed(s); document.querySelector('#q-go').click(); }, seed);
    await p.waitForSelector('[data-o=go]', { timeout: 60000 }); await p.waitForTimeout(500); await p.click('[data-o=go]');
    // made ready, all of it, before the gun, as it is in the seconds a race is waited for
    await p.evaluate(async () => {
      const s = globalThis.__film.screen, nap = () => new Promise((r) => { requestAnimationFrame(r); });
      for (let i = 0; i < 4000 && !s.state.warm; i++) { s.draw(0); await nap(); }
      for (let i = 0; i < 400 && (i < 60 || !s.scene.pwDone); i++) { s.hud(); s.draw(0); await nap(); }
      await s.hand?.settled();
    });
    const w = p.workers().find((x) => /viewWorker/.test(x.url()));
    if (way.startsWith('worker') !== !!w) throw new Error(`the ${way} was to draw it, and doesn't`);
    if (w) await w.evaluate((k) => { globalThis.__K.stub = true; globalThis.__slow = k; globalThis.__log = []; }, SLOW);
    const runners = await p.evaluate(([v, turns]) => {
      const s = globalThis.__film.screen, F = (globalThis.__frames = []), tick = s.tick;
      globalThis.__K.stub = true; s.state.speed = 1; s.filmStep(1 / 60); s.state.autoSlowed = true;
      setTimeout(() => { s.setSpeed(v, true); }, 5000);
      s.tick = function (now) { tick.call(s, now); F.push([performance.timeOrigin + performance.now(), s.race.t, now, s.race.D - s.race.player.s]); };
      if (turns) for (const t of [13, 21, 29, 37]) setTimeout(() => { s.flipView(); (globalThis.__turns ??= []).push(performance.timeOrigin + performance.now()); }, t * 1000);
      globalThis.__film.hold = false;
      return s.race.runners.length;
    }, [speed, view === 'turn']);
    const c = await p.context().newCDPSession(p);
    if (cpu > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (secs) await p.waitForTimeout(5000 + secs * 1000);
    else await p.waitForFunction(() => { const r = globalThis.__film.screen.race; return r.player.done || r.done; }, null, { timeout: 280000, polling: 1000 });
    // (up to here: reading the results out holds the page up, and the worker's picture that waits on it)
    const end = Date.now(), upTo = (/** @type {number[][]} */ l) => l.filter((x) => x[0] < end);
    const F = upTo(await p.evaluate(() => globalThis.__frames)), L = w ? upTo(await w.evaluate(() => globalThis.__log)) : F;
    return { course, way, seed, runners, L, F, turns: await p.evaluate(() => globalThis.__turns ?? []) };
  } finally { await b.close(); S.close(); }
}
const q = (/** @type {number[]} */ v, /** @type {number} */ f) => v[Math.min(v.length - 1, Math.floor(v.length * f))].toFixed(1);
/** @param {Awaited<ReturnType<typeof race>>} r */
function say({ course, way, seed, runners, L, F, turns }) {
  // (your own finish apart: the page has its card to put up there, and little is drawn)
  const line = F.find((x) => x[3] < 25)?.[1] ?? Infinity, all = L.slice(1).map((x, i) => [x[0] - L[i][0], x[1]]), home = Math.max(0, ...all.filter((x) => x[1] >= line).map((x) => x[0]));
  const g = all.filter((x) => x[1] < line).sort((a, b) => a[0] - b[0]), v = g.map((x) => x[0]), P = F.slice(1).map((x, i) => x[2] - F[i][2]).sort((a, b) => b - a);
  console.log(`${course.padEnd(8)} ${way.padEnd(17)} seed ${seed}, ${runners} runners: ${L.length} pictures, apart p50 ${q(v, 0.5)} p95 ${q(v, 0.95)} p99 ${q(v, 0.99)}; over 50: ${v.filter((x) => x > 50).length}, over 100: ${
    v.filter((x) => x > 100).length}; longest ${g.slice(-3).reverse().map((x) => `${x[0].toFixed(0)} at ${x[1].toFixed(0)} s`).join(', ')}; at the line ${home.toFixed(0)}; the page's frames ${P.slice(0, 2).map((x) => x.toFixed(0)).join(', ')}`);
  /** the page's frames, and the pictures, from a to b (ms) @param {number} a @param {number} b */
  const part = (a, b) => [F, L].map((X) => X.slice(1).map((x, i) => [x[0], x[0] - X[i][0]]).filter((x) => x[0] >= a && x[0] < b).map((x) => x[1]).sort((m, n) => m - n))
    .map((v) => (v.length ? `p50 ${q(v, 0.5)} p95 ${q(v, 0.95)} longest ${v[v.length - 1].toFixed(0)}` : 'none')).join(' | ');
  console.log(`    the page's frames | the pictures, apart: all ${part(-Infinity, Infinity)}`);
  turns.forEach((t, i) => { console.log(`    turned ${i % 2 ? 'back' : 'to the side'}: first second ${part(t, t + 1000)}; after ${part(t + 1000, turns[i + 1] ?? t + 8000)}`); });
}
(async () => {
  const all = [], list = opt('course', 'lavern,mtsac').split(',').flatMap((c) => opt('ways', 'page,worker').split(',').map((w) => [c, w]));
  for (const seed of opt('seeds', '1,2,3').split(',').map(Number)) {
    for (const [c, w] of list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) { // (in no order, so a busy machine is held against neither)
      const r = await race(c, w, seed); say(r); all.push(r);
      if (opt('json', '')) fs.writeFileSync(opt('json', ''), JSON.stringify(all));
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
