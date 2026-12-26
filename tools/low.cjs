// The slowest 1% of ordinary frames in the behind view, at a course's sharpest turns: how long they took, and by function. Each frame is the
// middle one of several runs of the same race, so a hiccup of the machine doesn't count. The page's own work, no GPU time.
//
//   node tools/low.cjs --course mtsac --speed 1 --cpu 4 [--turns 8] [--frames 300] [--seeds 1,2] [--runs 3] [--top 25] [--json f] [--noprof 1]
//
// --vs a,b,c: versions side by side instead (checkouts), a race of each in turn; with --noprof 1, or the profiler's own cost is in it.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { serve, opt, find } = require('./pagekit.cjs');
const src = fs.readFileSync(path.join(__dirname, 'perf.cjs'), 'utf8'), at = src.indexOf('function patch(seed)'), patch = eval('(' + src.slice(at, src.indexOf('\n}\n', at) + 2) + ')');
let root = path.resolve(opt('root', path.join(__dirname, '..'))), N = +opt('frames', 300), top = +opt('top', 25), cpu = +opt('cpu', 4), ALL = [];
let OFF = 0;
async function race(course, speed, seed) {
  const sv = await serve(root), b = await chromium.launch(), pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  pg.on('pageerror', (e) => console.log('ERROR', e.message));
  await pg.addInitScript(patch, seed);
  await pg.addInitScript((q) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', sound: { on: false, vol: 0 }, quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, { kind: 'xc', course, div: 'colM', field: 'champ' });
  await pg.goto(`${sv.url}?film&worker`); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300); await pg.click('[data-go=quick]'); await find(pg, course); await pg.click(`[data-course=${course}]`);
  const click = (sel) => pg.evaluate(([s, n]) => { globalThis.__reseed(n); document.querySelector(s).click(); }, [sel, seed]);
  await click('#q-go'); await pg.waitForSelector('[data-o=go]', { timeout: 60000 }); await pg.waitForTimeout(300); await click('[data-o=go]'); await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
  const places = await pg.evaluate(async ([seed, turns]) => {
    const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => requestAnimationFrame(r)); let k = 0;
    S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
    S.hud(0); for (let i = 0; i < 4000 && !(S.state.warm && S.scene.pwDone); i++) { S.draw(0); await nap(); }
    globalThis.__K.stub = true; k = 0; for (let i = 0; i < 40; i++) { S.filmStep(0); await nap(); }
    const v = S.scene.chase, D = S.race.track.D, hd = (s) => { const a = v.at(s); return Math.atan2(a.ty, a.tx); }, L = [];
    for (let s = 150; s < D - 400; s += 5) { let t = 0; for (let j = 0; j < 40; j += 5) { const d = hd(s + j + 5) - hd(s + j); t += Math.atan2(Math.sin(d), Math.cos(d)); } L.push([Math.abs(t), s]); }
    L.sort((x, y) => y[0] - x[0]); const P = []; for (const [t, s] of L) { if (P.length >= turns) break; if (P.every((p) => Math.abs(p[0] - s) > 250)) P.push([s, Math.round(t * 57.3)]); }
    return P.sort((x, y) => x[0] - y[0]);
  }, [seed, +opt('turns', 8)]);
  const c = await pg.context().newCDPSession(pg); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 200 });
  const out = [];
  for (const [s, deg] of places) {
    await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await pg.evaluate(async ([s, speed]) => { const S = globalThis.__film.screen, nap = () => new Promise((r) => requestAnimationFrame(r)), f = () => S.scene.follow ?? S.race.player; let n = 0; S.state.speed = 1; while (f().s < s - 20 - 6 * 2 * speed && !S.race.done && n++ < 40000) S.filmStep(0.1, true); S.state.speed = speed; S.state.autoSlowed = true; for (let i = 0; i < 90; i++) { S.filmStep(1 / 60); await nap(); } }, [s, speed]);
    await c.send('Emulation.setCPUThrottlingRate', { rate: cpu }); if (opt('noprof', null) === null) await c.send('Profiler.start');
    const R = await pg.evaluate(async (N) => { const S = globalThis.__film.screen, nap = () => new Promise((r) => requestAnimationFrame(r)), cal = [performance.now(), 0], w = {}, T = { sim: 0, draw: 0, hud: 0 }, f = () => S.scene.follow ?? S.race.player, R = [];
      (function calibrate() { while (performance.now() - cal[0] < 60); })(); cal[1] = performance.now();
      for (const [k, m] of [['sim', 'advance'], ['draw', 'draw'], ['hud', 'hud']]) { w[m] = S[m]; S[m] = function (...a) { const t = performance.now(); w[m].apply(S, a); T[k] += performance.now() - t; }; }
      for (let i = 0; i < N && !S.race.done; i++) { await nap(); T.sim = T.draw = T.hud = 0; const n = S.scene.pp.n, h = S.scene.pp.hits, t = performance.now(); S.filmStep(1 / 60); const e = performance.now(); R.push([e - t, T.sim, T.draw, T.hud, S.scene.pp.n - n, f().s, t, e]); }
      for (const m of Object.keys(w)) S[m] = w[m]; return { R, cal }; }, N).then((x) => Object.assign(x.R, { cal: x.cal }));
    const P = opt('noprof', null) !== null ? null : (await c.send('Profiler.stop')).profile; out.push({ course, speed, seed, s, deg, R, F: P && frames(P, R) });
  }
  await b.close(); sv.close(); return out;
}
function frames(P, R) {
  const by = new Map(P.nodes.map((x) => [x.id, x])), up = new Map(); for (const x of P.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const name = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop()}:${x.callFrame.lineNumber + 1}`, M = new Map();
  const of = (id) => { let r = M.get(id); if (!r) { r = []; for (let k = id; k != null; k = up.get(k)) r.push(name(by.get(k))); M.set(id, r); } return r; };
  // (the page's clock and the profile's put together by a loop that both saw; then each sample goes to the frame it fell in)
  let t = P.startTime / 1000, c0 = 0, k = 0; const T = P.samples.map((id, i) => (t += P.timeDeltas[i] / 1000)); P.samples.forEach((id, i) => { if (!c0 && of(id).some((x) => x.startsWith('calibrate'))) c0 = T[i]; });
  if (c0) OFF = c0 - R.cal[0]; // (the same all the page's life; the loop is not named again once it has been made fast)
  const off = OFF, fr = R.map((r) => ({ t: r[7] - r[6], out: 0, s: [], o: [] }));
  P.samples.forEach((id, i) => { const at = T[i] - off, d = (P.timeDeltas[i + 1] ?? 0) / 1000, st = of(id); while (k < R.length && at > R[k][7]) k++; if (k >= R.length) return; if (at >= R[k][6]) fr[k].s.push([st, d]); else if (k && !st[0].startsWith('(idle')) { fr[k - 1].out += d; fr[k - 1].o.push([st.length > 1 ? st[st.length - 2] : st[0], d]); } });
  if (process.env.DBG) console.log('covered', (fr.reduce((t, f) => t + f.s.reduce((a, x) => a + x[1], 0), 0) / fr.reduce((t, f) => t + f.t, 0)).toFixed(2), 'profile s', (T[T.length - 1] - T[0]) / 1000, 'page s', (R[R.length - 1][7] - R.cal[0]) / 1000, 'c0 after start ms', c0 - T[0]);
  return fr;
}
/** versions side by side (--vs a,b,c): the same races of each in turn, so the machine's own drift is shared; each frame's middle run */
async function sideBySide(course, speed) {
  const V = opt('vs', '').split(','), by = V.map(() => new Map()), runs = +opt('runs', 3), mid = (x) => { const v = [...x].sort((a, b) => a - b); return v[v.length >> 1]; }; let mix = 0;
  for (let q = 0; q < runs; q++) for (const seed of opt('seeds', '1').split(',').map(Number)) for (let j = 0; j < V.length; j++) {
    const v = (j + q) % V.length; root = path.resolve(V[v]);
    for (const g of await race(course, speed, seed)) g.R.forEach((r, i) => { if (i < 10) return; const k = `${seed}:${g.s}#${i}`; let x = by[v].get(k); if (!x) by[v].set(k, x = { r: [], at: r[5] }); x.r.push(r); if (Math.abs(r[5] - (by[0].get(k) ?? x).at) > 1e-6) mix++; });
  }
  console.log(`\n## ${course} ${speed}x cpu ${cpu}: ${by[0].size} frames, each the middle of ${runs} runs${mix ? ` NOT THE SAME RACE ${mix}` : ''}`);
  by.forEach((M, v) => { const L = [...M.values()].map((x) => [0, 1, 2, 3].map((k) => mid(x.r.map((r) => r[k])))).sort((a, b) => b[0] - a[0]), av = (n) => [0, 1, 2, 3].map((k) => (L.slice(0, n).reduce((t, x) => t + x[k], 0) / n).toFixed(2)).join(' ');
    // (and the same a run at a time, for how sure it is)
    const one = Array.from({ length: runs }, (_, q) => { const A = [...M.values()].map((x) => x.r[q]?.[0] ?? 0).sort((a, b) => b - a), n = Math.ceil(A.length / 100); return (A.slice(0, n).reduce((t, x) => t + x, 0) / n).toFixed(1); });
    console.log(`${path.basename(V[v]).padEnd(10)} (ms: frame sim draw hud) slowest 1% ${av(Math.ceil(L.length / 100))} | slowest 5% ${av(Math.ceil(L.length / 20))} | all ${av(L.length)} | slowest 1% of each run ${one.join(' ')}`); });
}
(async () => {
  if (opt('vs', '')) { for (const course of opt('course', 'mtsac').split(',')) for (const speed of opt('speed', '1').split(',').map(Number)) await sideBySide(course, speed); return; }
  for (const course of opt('course', 'mtsac').split(',')) for (const speed of opt('speed', '1').split(',').map(Number)) {
    const runs = +opt('runs', 3), by = new Map(); let mix = 0;
    for (let q = 0; q < runs; q++) for (const seed of opt('seeds', '1').split(',').map(Number)) for (const g of await race(course, speed, seed)) g.R.forEach((r, i) => { if (i < 10) return; const k = `${seed}:${g.s}#${i}`; let x = by.get(k); if (!x) by.set(k, x = { k, r: [], f: [] }); x.r.push(r); if (g.F) x.f.push(g.F[i]); if (Math.abs(x.r[0][5] - r[5]) > 1e-6) mix++; });
    const L = [...by.values()], mid = (x) => { const v = [...x].sort((a, b) => a - b); return v[v.length >> 1]; }; for (const x of L) { x.ms = mid(x.r.map((r) => r[0])); x.p = [1, 2, 3].map((k) => mid(x.r.map((r) => r[k]))); }
    L.sort((a, b) => b.ms - a.ms); const W = L.slice(0, Math.ceil(L.length / 100)), q = (p) => L[Math.floor((L.length - 1) * (1 - p))].ms.toFixed(1), av = (Q, f) => (Q.reduce((t, x) => t + f(x), 0) / Q.length).toFixed(1);
    console.log(`\n## ${course} ${speed}x cpu ${cpu}: ${L.length} frames, each the middle of ${runs} runs${mix ? ` NOT THE SAME RACE ${mix}` : ''}; p50 ${q(0.5)} p95 ${q(0.95)} p99 ${q(0.99)} max ${q(1)}; slowest 1% ${av(W, (x) => x.ms)} (sim ${av(W, (x) => x.p[0])} draw ${av(W, (x) => x.p[1])} hud ${av(W, (x) => x.p[2])}), all ${av(L, (x) => x.ms)} (${[0, 1, 2].map((k) => av(L, (x) => x.p[k])).join(' ')})`);
    console.log('slowest: ' + W.slice(0, 24).map((x) => `${x.k} ${x.r.map((r) => r[0].toFixed(0)).join('/')}`).join('; '));
    if (!L[0].f.length) continue;
    const pick = (x) => x.f[x.r.findIndex((r) => r[0] === x.ms)], F = L.map(pick), sl = W.map(pick);
    const sum = (L) => { const self = new Map(), tot = new Map(); for (const f of L) for (const [st, d] of f.s) { self.set(st[0], (self.get(st[0]) ?? 0) + d / L.length); for (const k of new Set(st)) tot.set(k, (tot.get(k) ?? 0) + d / L.length); } return { self, tot }; };
    const a = sum(sl), z = sum(F);
    const mean = (L) => (L.reduce((t, f) => t + f.t, 0) / L.length).toFixed(1);
    console.log(`profile: ${F.length} frames; busy ms, slowest ${sl.length}: ${mean(sl)}, all: ${mean(F)}; each of them: ${sl.map((f) => f.t.toFixed(0)).join(' ')}`);
    const oo = (L) => { const m = new Map(); for (const f of L) for (const [n, d] of f.o) m.set(n, (m.get(n) ?? 0) + d / L.length); return m; }, o1 = oo(sl), o2 = oo(F);
    console.log('between frames: ' + [...o2].sort((x, y) => y[1] - x[1]).slice(0, 6).map(([n, v]) => `${n} ${(o1.get(n) ?? 0).toFixed(1)} | ${v.toFixed(1)}`).join('; '));
    if (opt('json', '')) fs.writeFileSync(`${opt('json', '')}-${course}-${speed}.json`, JSON.stringify({ sl: sl.length, all: F.length, a: { self: [...a.self], tot: [...a.tot] }, z: { self: [...z.self], tot: [...z.tot] } }));
    for (const k of ['self', 'tot']) console.log(`-- ${k}: slowest 1% | all\n` + [...a[k]].sort((x, y) => y[1] - x[1]).slice(0, k === 'tot' ? top * 2 : top).map(([n, v]) => `${v.toFixed(2).padStart(7)} | ${(z[k].get(n) ?? 0).toFixed(2).padStart(6)}  ${n}`).join('\n'));
  }
})().catch((e) => { console.error(e); process.exit(1); });
