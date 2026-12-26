// The slowest 1% of the pictures the view worker draws (viewWorker.js), at a course's sharpest turns and in the pack: what is in them that the
// middle ones don't have, by function. Every picture of every run counts, as a player has each once; the same races are run several times to
// tell what is slow every time from what comes once (a collection, code not run before, a sprite come late).
//
//   node tools/lowview.cjs [--course mtsac] [--speed 1] [--cpu 4] [--turns 6] [--frames 260] [--seeds 1,2] [--runs 3] [--json prefix]
//
// Chrome slows no worker: as in viewtime.cjs its clock runs faster while it draws and it then sleeps, and ms here are as on the slowed machine.
// The GPU's calls are not made, but what is sent up is really copied.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { serve, opt, find } = require('./pagekit.cjs');
const src = fs.readFileSync(path.join(__dirname, 'perf.cjs'), 'utf8'), at = src.indexOf('function patch(seed)'), patch = eval('(' + src.slice(at, src.indexOf('\n}\n', at) + 2) + ')');
const root = path.resolve(opt('root', path.join(__dirname, '..'))), cpu = +opt('cpu', 4), N = +opt('frames', 260), SLOW = cpu > 1 ? cpu * 1.06 : 1, HAND = 1.1 * (SLOW - 1), DRAW = 'inDepth(); scene.frame(A[1]);';
function timed(t) {
  if (!t.includes(DRAW)) throw new Error('viewWorker.js draws another way now: DRAW');
  return t.replace(/standIn\(m\.page,.*\n/, (m) => `${m}(${patch})(1);\n`).replace(DRAW, `inDepth(); {
    globalThis.__scene = scene; const now = Performance.prototype.now.bind(performance), K = globalThis.__K, slow = globalThis.__slow ?? 1, pp = scene.pp, n = pp?.n ?? 0, h = pp?.hits ?? 0; K.tex = K.texB = K.buf = K.newTex = K.draws = 0;
    let own = 0; const PX = pp && Object.getPrototypeOf(pp).pixels; if (PX) pp.pixels = function (...a) { own++; return PX.apply(this, a); };
    const t0 = now(); if (slow > 1) performance.now = () => t0 + (now() - t0) * slow;
    try { scene.frame(A[1]); } finally { delete performance.now; if (PX) delete pp.pixels; }
    const t1 = now(), end = t0 + (t1 - t0) * slow + (slow > 1 ? ${HAND} : 0);
    if (end > now()) Atomics.wait((globalThis.__nap ??= new Int32Array(new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true }).buffer)), 0, 0, end - now());
    globalThis.__log?.push([t0, t1, race.t, own, (pp?.hits ?? 0) - h, K.tex, K.texB / 1024, K.buf / 1024, K.newTex, K.draws, performance.memory?.usedJSHeapSize ?? 0]);
  }`);
}
/** the profiler of a worker, through the page's own session */
async function profiler(pg) {
  const c = await pg.context().newCDPSession(pg), wait = new Map(); let id = 0, ses = '';
  c.on('Target.receivedMessageFromTarget', (e) => { const m = JSON.parse(e.message); if (m.id && wait.has(m.id)) { const [ok, no] = wait.get(m.id); wait.delete(m.id); if (m.error) no(new Error(m.error.message)); else ok(m.result); } });
  c.on('Target.attachedToTarget', (e) => { if (/viewWorker/.test(e.targetInfo.url)) ses = e.sessionId; });
  await c.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  for (let i = 0; i < 50 && !ses; i++) await pg.waitForTimeout(100);
  if (!ses) throw new Error('no session with the view worker');
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); c.send('Target.sendMessageToTarget', { sessionId: ses, message: JSON.stringify({ id, method, params }) }).catch(no); });
  await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 100 });
  return send;
}
async function race(course, speed, seed) {
  const sv = await serve(root), b = await chromium.launch();
  try {
    const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    pg.on('pageerror', (e) => console.log('ERROR', e.message)); pg.on('console', (m) => { if (/view worker/.test(m.text())) console.log(m.text().slice(0, 300)); });
    await pg.route('**/viewWorker.js*', async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: timed(await x.text()) }); });
    await pg.addInitScript(patch, seed);
    await pg.addInitScript((q) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', sound: { on: false, vol: 0 }, quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, { kind: 'xc', course, div: 'colM', field: 'champ' });
    await pg.goto(`${sv.url}?film&worker&viewworker=1`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300); await pg.click('[data-go=quick]'); await find(pg, course); await pg.click(`[data-course=${course}]`);
    const click = (sel) => pg.evaluate(([s, n]) => { globalThis.__reseed(n); document.querySelector(s).click(); }, [sel, seed]);
    await click('#q-go'); await pg.waitForSelector('[data-o=go]', { timeout: 60000 }); await pg.waitForTimeout(300); await click('[data-o=go]'); await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
    const D = await pg.evaluate(async ([seed]) => {
      const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => requestAnimationFrame(r)); let k = 0;
      S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
      for (let i = 0; i < 4000 && !S.state.warm; i++) { S.draw(0); await nap(); }
      for (let i = 0; i < 400 && (i < 60 || !S.scene.pwDone); i++) { S.hud(0); S.draw(0); await nap(); }
      if (!S.hand) throw new Error('no view worker'); await S.hand.settled(); globalThis.__K.stub = true; k = 0;
      return S.race.track.D;
    }, [seed]);
    const w = pg.workers().find((x) => /viewWorker/.test(x.url())), send = await profiler(pg), out = []; let off = null;
    // (the sharpest turns, as low.cjs finds them)
    const places = await w.evaluate(([D, turns]) => {
      const v = globalThis.__scene.chase, hd = (s) => { const a = v.at(s); return Math.atan2(a.ty, a.tx); }, L = [];
      for (let s = 150; s < D - 400; s += 5) { let t = 0; for (let j = 0; j < 40; j += 5) { const d = hd(s + j + 5) - hd(s + j); t += Math.atan2(Math.sin(d), Math.cos(d)); } L.push([Math.abs(t), s]); }
      L.sort((x, y) => y[0] - x[0]); const P = []; for (const [t, s] of L) { if (P.length >= turns) break; if (P.every((p) => Math.abs(p[0] - s) > 250)) P.push([s, Math.round(t * 57.3)]); }
      return P.sort((x, y) => x[0] - y[0]);
    }, [D, +opt('turns', 6)]);
    await w.evaluate(() => { globalThis.__K.stub = true; });
    for (const [s, deg] of places) {
      await w.evaluate(() => { globalThis.__slow = 1; globalThis.__log = null; });
      await pg.evaluate(async ([s, speed]) => { const S = globalThis.__film.screen, f = () => S.scene.follow ?? S.race.player; let n = 0; S.state.speed = 1; while (f().s < s - 20 - 6 * 2 * speed && !S.race.done && n++ < 40000) S.filmStep(0.1, true); S.state.speed = speed; S.state.autoSlowed = true;
        for (let i = 0; i < 90; i++) { S.filmStep(1 / 60); await S.hand.settled(); } }, [s, speed]);
      await w.evaluate((k) => { globalThis.__slow = k; globalThis.__log = []; }, SLOW); await send('Profiler.start');
      const cal = await w.evaluate(() => { const a = performance.now(); (function calibrate() { while (performance.now() - a < 40); })(); return a; });
      const pos = await pg.evaluate(async (N) => { const S = globalThis.__film.screen, f = () => S.scene.follow ?? S.race.player, R = []; for (let i = 0; i < N && !S.race.done; i++) { S.filmStep(1 / 60); await S.hand.settled(); R.push(f().s); } return R; }, N);
      const { profile: P } = await send('Profiler.stop'), R = await w.evaluate(() => globalThis.__log), G = stacks(P, R, cal, off); off = G.off;
      if (R.length !== pos.length) throw new Error(`${R.length} pictures for ${pos.length} steps`);
      R.forEach((r, i) => out.push({ key: `${seed}:${s}#${i}`, i, pos: pos[i], ms: (r[1] - r[0]) * SLOW, r, s: G.f[i].s, between: G.f[i].b }));
    }
    return out;
  } finally { await b.close(); sv.close(); }
}
/** each frame's samples: [stack (innermost first), ms on the slowed machine] */
function stacks(P, R, cal, off) {
  const by = new Map(P.nodes.map((x) => [x.id, x])), up = new Map(), M = new Map(); for (const x of P.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const name = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop().split('?')[0]}:${x.callFrame.lineNumber + 1}`;
  const of = (id) => { let r = M.get(id); if (!r) { r = []; for (let k = id; k != null; k = up.get(k)) r.push(name(by.get(k))); M.set(id, r); } return r; };
  let t = P.startTime / 1000, c0 = 0, k = 0; const T = P.samples.map((_, i) => (t += P.timeDeltas[i] / 1000));
  P.samples.forEach((id, i) => { if (!c0 && of(id).some((x) => x.startsWith('calibrate'))) c0 = T[i]; });
  if (c0) off = c0 - cal; if (off === null) throw new Error('clocks not matched');
  const f = R.map(() => ({ s: [], b: 0 }));
  P.samples.forEach((id, i) => { const at = T[i] - off, d = ((P.timeDeltas[i + 1] ?? 0) / 1000) * SLOW, st = of(id); while (k < R.length && at > R[k][1]) k++; if (k >= R.length) return; if (at >= R[k][0]) f[k].s.push([st, d]); else if (st[0].startsWith('(garbage')) f[k].b += d; });
  return { f, off };
}
const mean = (L, g) => L.reduce((t, x) => t + g(x), 0) / Math.max(1, L.length), mid = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const sums = (L) => { const self = new Map(), tot = new Map(); for (const x of L) for (const [st, d] of x.s) { self.set(st[0], (self.get(st[0]) ?? 0) + d / L.length); for (const k of new Set(st)) tot.set(k, (tot.get(k) ?? 0) + d / L.length); } return { self, tot }; };
(async () => {
  for (const course of opt('course', 'mtsac').split(',')) for (const speed of opt('speed', '1').split(',').map(Number)) {
    const runs = +opt('runs', 3), by = new Map(), all = []; let mix = 0;
    for (let q = 0; q < runs; q++) for (const seed of opt('seeds', '1,2').split(',').map(Number)) for (const x of await race(course, speed, seed)) { if (x.i < 10) continue; x.run = q; let g = by.get(x.key); if (!g) by.set(x.key, g = []); if (g.length && Math.abs(g[0].pos - x.pos) > 1e-6) mix++; g.push(x); all.push(x); }
    for (const g of by.values()) { const m = mid(g.map((x) => x.ms)); for (const x of g) { x.mid = m; x.low = Math.min(...g.map((y) => y.ms)); } }
    const L = [...all].sort((a, b) => b.ms - a.ms), W = L.slice(0, Math.ceil(L.length / 100)), M = L.slice(Math.floor(L.length * 0.4), Math.floor(L.length * 0.6)), q = (p) => L[Math.floor((L.length - 1) * (1 - p))].ms, p95 = q(0.95), always = W.filter((x) => x.mid >= p95), once = W.filter((x) => x.mid < p95);
    console.log(`\n## ${course} ${speed}x cpu ${cpu}, worker: ${L.length} pictures (${by.size} places x ${runs} runs)${mix ? ` NOT THE SAME RACE ${mix}` : ''}; ms p50 ${q(0.5).toFixed(1)} p95 ${p95.toFixed(1)} p99 ${q(0.99).toFixed(1)} max ${q(1).toFixed(1)}; slowest 1% ${mean(W, (x) => x.ms).toFixed(1)}, of its ${W.length}: ${always.length} slow in most runs (${mean(always, (x) => x.ms).toFixed(1)}), ${once.length} in that run only (${mean(once, (x) => x.ms).toFixed(1)}, else ${mean(once, (x) => x.mid).toFixed(1)}); collections between pictures ${mean(L, (x) => x.between).toFixed(2)} ms`);
    const what = ['sprites drawn here', 'taken from the workers', 'pictures sent', 'KB of them', 'KB of numbers', 'new textures', 'draws'], row = (n, Q) => `${n.padEnd(22)}${what.map((k, i) => `${k} ${mean(Q, (x) => x.r[i + 3]).toFixed(1)}`).join(', ')}`;
    console.log([row('slow, most runs', always), row('slow, that run only', once), row('middle fifth', M)].join('\n'));
    console.log('slowest: ' + W.slice(0, 20).map((x) => `${x.key} ${by.get(x.key).map((y) => y.ms.toFixed(0)).join('/')}`).join('; '));
    // (one long sample is a standstill, not work: the thread wasn't run, or something the profiler can't see into)
    const gc = (x) => x.s.reduce((t, [st, d]) => t + (st[0].startsWith('(garbage') ? d : 0), 0), still = (x) => x.s.reduce((m, y) => (y[1] > m[1] ? y : m), [['-'], 0]);
    for (const [n, Q] of [['most runs', always], ['once', once], ['middle', M]]) console.log(`${n.padEnd(10)} collections ${mean(Q, gc).toFixed(2)} ms in ${Q.filter((x) => gc(x) > 0.5).length} of ${Q.length}; longest standstill ${mean(Q, (x) => still(x)[1]).toFixed(1)} ms, over 10 ms in ${Q.filter((x) => still(x)[1] > 10).length}`);
    for (const x of W.slice(0, 12)) { const t = sums([x]).self, top = [...t].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v.toFixed(1)}`); console.log(`  ${x.key} run ${x.run}: ${x.ms.toFixed(0)} ms (middle run ${x.mid.toFixed(0)}), collections ${gc(x).toFixed(1)}, standstill ${still(x)[1].toFixed(1)} in ${still(x)[0][0]}, sprites here ${x.r[3]}, taken ${x.r[4]}; ${top.join(', ')}`); }
    if (opt('raw', '')) fs.writeFileSync(`${opt('raw', '')}-${course}-${speed}.json`, JSON.stringify(all.map((x) => [x.key, x.run, +x.ms.toFixed(2), +gc(x).toFixed(2), +still(x)[1].toFixed(2), ...x.r.slice(3, 11)])));
    const A = { always: sums(always), once: sums(once), mid: sums(M), all: sums(L), others: sums(once.flatMap((x) => by.get(x.key).filter((y) => y !== x))) };
    if (opt('json', '')) fs.writeFileSync(`${opt('json', '')}-${course}-${speed}.json`, JSON.stringify({ ms: { always: mean(always, (x) => x.ms), once: mean(once, (x) => x.ms), mid: mean(M, (x) => x.ms) }, n: [always.length, once.length], ...Object.fromEntries(Object.entries(A).map(([k, v]) => [k, { self: [...v.self], tot: [...v.tot] }])) }));
    for (const kind of ['self', 'tot']) { console.log(`-- ${kind} ms: slow in most runs | slow once (the same places' other runs) | middle fifth`);
      const g = (k, n) => A[k][kind].get(n) ?? 0, names = new Set([...A.always[kind].keys(), ...A.once[kind].keys()]), more = (n) => (always.length * g('always', n) + once.length * g('once', n)) / W.length - g('mid', n);
      console.log([...names].sort((a, b) => more(b) - more(a)).slice(0, kind === 'self' ? 30 : 60).map((n) => `${g('always', n).toFixed(2).padStart(6)} | ${g('once', n).toFixed(2).padStart(6)} (${g('others', n).toFixed(2)}) | ${g('mid', n).toFixed(2).padStart(5)}  +${more(n).toFixed(2)} ${n}`).join('\n')); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
