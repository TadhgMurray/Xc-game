// Time the page's own work a frame in the behind view, and count what it sends the GPU: the worst frames above all.
//
//   node tools/perf.cjs [--course vcp,mtsac,crystal] [--only bend84,fast200x32] [--frames 240] [--root .] [--seed 1]
//                       [--runs 1] [--vs checkout] [--json out.json] [--worst 3] [--cpu 1] [--profile 12]
//                       [--seeds 1] [--pace 33] [--step 50]
//
// --profile N --lines chaseGL.js,chase.js: and the N lines of those files that took most.
// --worst N: the N longest frames of each, taken apart; --profile N: the N functions taking most of the slowest twentieth of
// the frames (and of all of them); --cpu N: the page's processor slowed N times (Chrome's own throttling). That slows the page's
// own thread and nothing else: the workers (sprites, builds) go on at full speed, so what they make comes sooner than it
// would on a slow machine (the same loop: 120 ms on the page at --cpu 4, 28 in a worker).
//
// For each course and field (84 and 200-odd runners): the start crush, the sharpest bend, and 8x, 16x and 32x. The race
// is the same every run (Math.random seeded), driven a sixtieth of a second a frame, a frame each time the page is asked
// for one. --vs DIR times the game in that folder too (a git worktree of main, say), the two taking turns run by run: the
// machine's own speed drifts by half over some minutes, so two versions timed one after the other can't be compared.
//
// --vs also gives the second folder's frames less the first's as differences between the two runs of each pair, with the error
// of their mean: a median of runs hides a pause, so for that use --runs 1 and more seeds.
//
// --pace MS: a frame every MS at the soonest (0: each time the page is asked for one; with --vs it is 33, or 67 with --cpu, unless
// said). The race goes on a sixtieth of a second a frame however long a frame took, so without it a build with quicker frames gives its
// sprite workers less time for the same stretch of race, and more of its sprites come late: that looked like a fault in the quicker one
// (split screen, 8x), and at one pace it was the better of the two. Each run says the pace, and how many frames weren't ready for it: many,
// and it wants a longer one.
//
// --step MS: how much of its own time the race goes on a frame, at 1x: 16.7, but 50 at 8x and over with --cpu 4 or more, unless said. In
// play a frame that took longer moves the race on by more, 50 at most (raceScreen.js paced), so that is what a slow computer shows: three
// times as much moved between frames, and as many more new sprites. (It was 16.7 for all: most of what is slow at 32x never came up.
// Times from before can't be set beside these: --step 16.7 for that.) Each run says which was used.
//
// --swap DIR [--places 6]: only js/render/chaseGL.js of the two compared, DIR's and this folder's, in one page: at some places along the
// race the same still frame is drawn over and over, the two files' methods in turns. Nothing is stepped or baked, so it tells a
// tenth of a millisecond where two runs of a race can't, but says nothing of pauses or of the sprites made.
// (Two that lay a corner out differently, spriteCorner.js, can't be swapped: tools/pairs.cjs.) It also says whether the two hand the card the very same numbers. globalThis.__here is true while this folder's are in: to see what
// anything costs at most, in any file, put 'if (globalThis.__here) return;' at its top for a while and run --swap . (a function's own
// time in --profile can be several times what doing away with it saves: 1.3 ms of push and colorOf cut there were 0.02 ms here).
//
// --seeds N: N races (seeds --seed and up), --runs of each, their frames taken together. A bend with the pack bunched makes
// three times the sprites of one with it strung out, so one race says little about bends. Every run of a seed is the same
// race, and a line says so if one wasn't (the two checkouts' races then differ: their sim does).
//
// What is real here and what isn't. A machine with no GPU draws WebGL in software, tens of times slower than any phone,
// and the game takes another way round there. So the page is told it has a GPU (the way players' machines go), and every
// call that would draw or copy a picture on the GPU is counted and not made. What is left is the page's own time: the
// race, the sprites baked, the lists made, garbage collected. GPU time is NOT measured; draw calls, triangles and bytes
// sent up stand in for it. The page's own time varies from run to run: --runs N keeps each frame's median (--best 1:
// its quickest, which leaves out most of what the machine itself was doing). late: sprites made on the page because the worker's
// weren't back; MB: arrays held outside the page's heap at the end of the frames (one run's, no collection forced);
// MB/f: what the script makes on the heap a frame, on average (the frames a collection came in left out). On a shared machine a
// sum that always takes 12 ms had a p99 of 15 to 17, so for a change to the slowest frames use --runs 3 --best 1; a pause for
// garbage that comes in another frame each run is left out by that, too.
// The first 100 frames have a row of their own (1st), and the row after it is the rest's; under 200 frames there is one row.
const { chromium } = require('playwright'), { find } = require('./pagekit.cjs');
const http = require('http'), fs = require('fs'), path = require('path');

const A = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/\s+/); return [k, v.join(' ')]; }));
const opt = (k, d) => (k in A ? A[k] : d);
const roots = [opt('vs', ''), opt('root', path.join(__dirname, '..'))].filter(Boolean).map((r) => path.resolve(r)), seed0 = +opt('seed', 1), seeds = +opt('seeds', 1), N = +opt('frames', 240), runs = +opt('runs', 1);
const courses = opt('course', 'vcp,mtsac,crystal').split(','), only = opt('only', '').split(',').filter(Boolean), nWorst = +opt('worst', 0);
/** ms from one frame to the next, at the least */ const PACE = +opt('pace', roots.length > 1 ? (+opt('cpu', 1) > 1 ? 67 : 33) : 0);
/** ms of its own time the race goes on a frame, at that speed @param {number} speed */
const stepOf = (speed) => +opt('step', +opt('cpu', 1) >= 4 && speed >= 8 && !('swap' in A) ? 50 : 1000 / 60);
/** frames that weren't ready for the pace, and all, by checkout */ const behind = new Map();
/** field: the quick race's division and field; at: 'start', 'bend' or race seconds; speed */
const SCEN = [
  { k: 'start84', n: 84, at: 'start', speed: 1 }, { k: 'fast84x8', n: 84, at: 100, speed: 8 }, { k: 'fast84x16', n: 84, at: 100, speed: 16 },
  { k: 'fast84x32', n: 84, at: 100, speed: 32 }, { k: 'bend84', n: 84, at: 'bend', speed: 2 },
  { k: 'start200', n: 200, at: 'start', speed: 1 }, { k: 'fast200x8', n: 200, at: 100, speed: 8 }, { k: 'fast200x16', n: 200, at: 100, speed: 16 },
  { k: 'fast200x32', n: 200, at: 100, speed: 32 }, { k: 'bend200', n: 200, at: 'bend', speed: 2 },
].filter((s) => !only.length || only.includes(s.k));
/** so many frames are shown apart */ const FIRST = 100;
const FIELD = { 84: { div: 'hsB', field: 'inv' }, 200: { div: opt('div', 'colM'), field: 'champ' } };

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webp': 'image/webp' };
let root = roots[0]; // (what the server hands out now)
const srv = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  const from = /\?swap/.test(q.url) ? path.resolve(opt('swap', '.')) : root, f = path.join(from, p);
  if (!f.startsWith(from) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

/** in the page before anything else: the random numbers seeded, the GPU's calls counted and (once K.stub) not made */
function patch(seed) {
  let a = seed >>> 0; globalThis.__reseed = (n) => { a = n >>> 0; };
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { localStorage.setItem('harrier.steer', JSON.stringify('assist')); } catch { /* */ }
  const K = (globalThis.__K = { stub: false, draws: 0, tris: 0, tex: 0, texB: 0, lut: 0, newTex: 0, buf: 0, blits: 0 });
  const G = WebGL2RenderingContext.prototype, o = {};
  for (const k of ['getParameter', 'getExtension', 'drawElements', 'drawElementsInstanced', 'drawArrays', 'texImage2D', 'texSubImage2D', 'bufferData', 'bufferSubData', 'clear', 'readPixels', 'createTexture', 'flush']) o[k] = G[k];
  G.getParameter = function (p) { return p === 0x9246 || p === 0x1f01 ? 'A GPU (tools/perf.cjs)' : o.getParameter.call(this, p); };
  const count = (mode, n) => { K.draws++; K.tris += mode === 4 ? n / 3 : 0; };
  G.drawElements = function (m, n, t, f) { count(m, n); if (!K.stub) o.drawElements.call(this, m, n, t, f); };
  G.drawElementsInstanced = function (m, n, t, f, c) { count(m, n * c); if (!K.stub) o.drawElementsInstanced.call(this, m, n, t, f, c); };
  G.drawArrays = function (m, f, n) { count(m, n); if (!K.stub) o.drawArrays.call(this, m, f, n); };
  G.clear = function (b) { if (!K.stub) o.clear.call(this, b); };
  G.flush = function () { if (!K.stub) o.flush.call(this); };
  G.createTexture = function () { K.newTex++; return o.createTexture.call(this); };
  G.getExtension = function (n) {
    const e = o.getExtension.call(this, n);
    if (n !== 'WEBGL_multi_draw' || !e || e.__c) return e;
    const f = e.multiDrawElementsWEBGL.bind(e);
    return { __c: 1, multiDrawElementsWEBGL: (m, c, co, t, of, oo, n) => { K.draws++; if (m === 4) for (let i = 0; i < n; i++) K.tris += c[co + i] / 3; if (!K.stub) f(m, c, co, t, of, oo, n); } };
  };
  // (numbers sent up are really sent: copying them is the page's own time; a canvas sent up is the GPU's)
  const size = (x) => (x?.byteLength ?? (x?.width ? x.width * x.height * 4 : 0));
  const canvas = (x) => x instanceof HTMLCanvasElement;
  for (const k of ['texImage2D', 'texSubImage2D']) G[k] = function (...v) { const x = v[v.length - 1]; if (k === 'texSubImage2D' && v[4] === 512 && v[2] === 0) K.lut += size(x); K.tex++; K.texB += canvas(x) ? 0 : v.length === 9 && k === 'texSubImage2D' && v[6] === 6408 ? v[4] * v[5] * 4 : size(x); if (!(K.stub && canvas(x))) o[k].apply(this, v); };
  for (const k of ['bufferData', 'bufferSubData']) G[k] = function (...v) { const x = v.find((y) => ArrayBuffer.isView(y)); if (x) K.buf += v[4] ? v[4] * x.BYTES_PER_ELEMENT : x.byteLength; o[k].apply(this, v); };
  const C = CanvasRenderingContext2D.prototype, di = C.drawImage, isGL = new WeakSet(), gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (/webgl/.test(t)) isGL.add(this); return gc.call(this, t, ...r); };
  C.drawImage = function (i, ...r) { if (isGL.has(i)) { K.blits++; if (K.stub) return; } di.call(this, i, ...r); };
}

const q = (v, p) => { const s = [...v].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };

/** the functions a profile's slowest frames spent their time in: a frame is a stretch of samples with filmStep under them */
function slowest(P, title, n) {
  const by = new Map(P.nodes.map((x) => [x.id, x])), up = new Map(); for (const x of P.nodes) for (const c of x.children ?? []) up.set(c, x.id);
  const name = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop()}:${x.callFrame.lineNumber + 1}`;
  const stack = new Map(), of = (id) => { let r = stack.get(id); if (!r) { r = []; for (let k = id; k != null; k = up.get(k)) r.push(name(by.get(k))); stack.set(id, r); } return r; };
  const fr = []; let cur = null;
  P.samples.forEach((id, i) => { const st = of(id), gc = st[0].startsWith('(garbage'), on = st.some((x) => x.startsWith('S.filmStep ')); if (!on && !(gc && cur)) { cur = null; return; } if (!cur) fr.push(cur = { t: 0, s: [] }); const d = (P.timeDeltas[i + 1] ?? 0) / 1000; cur.t += d; cur.s.push([st, d]); });
  const F = fr.slice(-n), top = +opt('profile', 0), sl = [...F].sort((a, b) => b.t - a.t).slice(0, Math.ceil(F.length / 20));
  const sum = (L) => { const self = new Map(), tot = new Map(); for (const f of L) for (const [st, d] of f.s) { self.set(st[0], (self.get(st[0]) ?? 0) + d / L.length); for (const k of new Set(st)) tot.set(k, (tot.get(k) ?? 0) + d / L.length); } return { self, tot }; };
  const a = sum(sl), z = sum(F);
  // --lines chaseGL.js,chase.js: which lines of those files the samples fell on (all frames), ms a frame
  if (opt('lines', '')) {
    const want = opt('lines', '').split(','), L = new Map(), per = P.timeDeltas.reduce((t, d) => t + d, 0) / 1000 / P.samples.length;
    for (const x of P.nodes) { const f = x.callFrame.url.split('/').pop(); if (want.includes(f)) for (const t of x.positionTicks ?? []) { const k = `${f}:${t.line}`; L.set(k, (L.get(k) ?? 0) + (t.ticks * per) / fr.length); } }
    const src = {}, text = (k) => { const [f, n] = k.split(':'); src[f] ??= (() => { const u = P.nodes.find((x) => x.callFrame.url.endsWith('/' + f)).callFrame.url; return fs.readFileSync(path.join(root, new URL(u).pathname), 'utf8').split('\n'); })(); return (src[f][n - 1] ?? '').trim().slice(0, 130); };
    console.log(`-- ${title}, lines: ms a frame\n` + [...L].sort((x, y) => y[1] - x[1]).slice(0, top).map(([k, v]) => `   ${v.toFixed(3)}  ${k}  ${text(k)}`).join('\n'));
  }
  for (const k of ['self', 'tot']) console.log(`-- ${title}, ${k}: ms a frame, slowest ${sl.length} | all ${F.length}\n` + [...a[k]].sort((x, y) => y[1] - x[1]).slice(0, k === 'tot' ? top * 2 : top).map(([nm, v]) => `   ${v.toFixed(2).padStart(6)} | ${(z[k].get(nm) ?? 0).toFixed(2).padStart(6)}  ${nm}`).join('\n'));
}

(async () => {
  await new Promise((r) => (srv.listening ? r() : srv.once('listening', r)));
  const url = `http://127.0.0.1:${srv.address().port}/?film&worker`, all = [], pairs = new Map(), T0 = Date.now();
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  console.log(`${roots.map((r, i) => `${roots.length > 1 ? `${'AB'[i]}: ` : ''}${r}`).join('\n')}\n${N} frames each${runs > 1 ? `, each frame the ${+opt('best', 0) ? 'best' : 'median'} of ${runs} runs` : ''}. Page time only (ms); no GPU time.\n`);
  console.log('course    scenario      runners    p50    p95    p99    max   >8ms  | worst: sim  draw   hud  | bakes/f max  tex KB/f max   newTex  draws  tris k  late/f    MB  MB/f');
  for (const course of courses) for (const n of [84, 200]) {
    const S = SCEN.filter((s) => s.n === n); if (!S.length) continue;
    const got = new Map(roots.flatMap((r) => S.map((s) => [r + s.k, []]))); let field = 0;
    for (let i = 0; i < seeds * runs * roots.length; i++) {
      // (each race in turn, run by run, the two checkouts swapping which goes first)
      const turn = Math.floor(i / roots.length), side = (i + turn) % roots.length, seed = seed0 + Math.floor(turn / runs);
      root = roots[side];
      const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
      const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await pg.addInitScript(patch, seed);
      await pg.addInitScript(([q]) => { for (const [k, v] of Object.entries({ viewPick: 'chase', view: 'chase', quick: q })) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, [{ kind: 'xc', course, ...FIELD[n] }]);
      await pg.goto(url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(300);
      await pg.click('[data-go=quick]'); await find(pg, course); await pg.waitForSelector(`[data-course=${course}]`, { timeout: 20000 });
      await pg.click(`[data-course=${course}]`);
      const click = (sel) => pg.evaluate(([sel, n]) => { globalThis.__reseed(n); document.querySelector(sel).click(); }, [sel, seed]);
      await click('#q-go'); await pg.waitForSelector('[data-o=go]'); await pg.waitForTimeout(300); await click('[data-o=go]');
      await pg.waitForFunction(() => globalThis.__film?.screen, null, { timeout: 20000 });
      const cdp = Number(opt('cpu', 1)) > 1 ? await pg.context().newCDPSession(pg) : null;
      field = await pg.evaluate(async (seed) => {
        const S = globalThis.__film.screen, f = S.filmStep.bind(S), nap = () => new Promise((r) => requestAnimationFrame(r));
        let k = 0; S.filmStep = (dt, seek) => { globalThis.__reseed((Math.imul(seed, 1000003) + k++) >>> 0); return f(dt, seek); };
        // (drawn only, the race not stepped: a step of no time still takes from the race's own random numbers, and warming takes
        // a varying number of them, so every run was another race: a bend with the pack bunched or strung out)
        S.hud(0); for (let i = 0; i < 3000 && !S.state.warm; i++) { S.draw(0); S.hud(1 / 60); await nap(); }
        if (!S.state.warm) throw new Error('never warm');
        globalThis.__K.stub = true;
        k = 0;
        for (let i = 0; i < 40; i++) { S.filmStep(0); await nap(); }
        return S.race.runners.length;
      }, seed);
      if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
      // (in the order they come in the race: the start, 100 s, the bend, wherever it is after that)
      for (const s of S) {
        const pc = +opt('profile', 0) ? await pg.context().newCDPSession(pg) : null;
        if (pc) { await pc.send('Profiler.enable'); await pc.send('Profiler.setSamplingInterval', { interval: 100 }); await pc.send('Profiler.start'); }
        const fr = await pg.evaluate(async ({ at, speed, N, swap, places, pace, step }) => {
          const S = globalThis.__film.screen, K = globalThis.__K, sc = S.scene, race = S.race, tr = race.track; let last = 0, behind = 0;
          // (the next frame, or the first one the pace allows: half a screen's frame early is on time)
          const nap = async () => { let t; do t = await new Promise((r) => requestAnimationFrame(() => r(performance.now()))); while (t - last < pace - 8); if (pace && last && t - last > pace + 9) behind++; last = t; };
          const f = () => sc.follow ?? race.player, seek = (ok) => { S.state.speed = 1; let n = 0; while (!ok() && !race.done && n++ < 40000) S.filmStep(0.1, true); };
          if (at === 'bend') { // the most the course turns within 40 m, somewhere ahead
            const v = sc.chase; let best = 0, bs = 0;
            const hd = (s) => { const a = v.at(s); return Math.atan2(a.ty, a.tx); };
            for (let s = Math.max(500, f().s + 60); s < tr.D - 500; s += 5) { let t = 0; for (let k = 0; k < 40; k += 5) { let d = hd(s + k + 5) - hd(s + k); d = Math.atan2(Math.sin(d), Math.cos(d)); t += d; } if (Math.abs(t) > best) { best = Math.abs(t); bs = s; } }
            seek(() => f().s >= bs - 15); globalThis.__bend = [Math.round(bs), Math.round(best * 57.3)];
          } else if (at !== 'start') seek(() => race.t >= at);
          S.state.speed = speed; S.state.autoSlowed = true;
          if (at !== 'start') for (let i = 0; i < 45; i++) { S.filmStep(step); await nap(); }
          if (swap) {
            const old = await import('/js/render/chaseGL.js?swap'), now = await import('/js/render/chaseGL.js'), C = ['RecCtx', 'GroundGL'], out = []; let corners = 0, differ = 0, unsteady = 0;
            const of = (M) => C.map((k) => Object.getOwnPropertyDescriptors(M[k].prototype)), D = [of(old), of(now)], put = (d) => { globalThis.__here = d === D[1]; C.forEach((k, i) => Object.defineProperties(now[k].prototype, d[i])); };
            for (let p = 0; p < places; p++) {
              if (p) for (let i = 0; i < 45; i++) { S.filmStep(1 / 60); await nap(); }
              const got = [[], []], sent = [[], []], g = sc.chase.glv;
              for (let i = 0; i < 30; i++) { S.draw(0); await nap(); } // (till the sprites asked for have come)
              const again = [];
              for (const [which, to] of [[0, sent[0]], [1, sent[1]], [0, again]]) { // (what each hands the card for the frame: every corner's numbers, and the runs and the box they are drawn in)
                put(D[which]); for (let i = 0; i < 4; i++) { globalThis.__reseed(i); S.draw(0); }
                g.flush = function (...a) { if (this.sn) to.push(new Uint8Array(this.sv.buffer.slice(this.sv.byteOffset, this.sv.byteOffset + this.sn * 4)), JSON.stringify([this.runs.map((x) => x.slice(1)), [...this.dirty]])); return now.GroundGL.prototype.flush.apply(this, a); };
                globalThis.__reseed(9); S.draw(0); delete g.flush;
              }
              const [x, y] = sent, eq = (a, b) => (typeof a === 'string' ? a === b : a.length === b?.length && a.every((v, i) => v === b[i]));
              corners += x.reduce((t, v) => t + (typeof v === 'string' ? 0 : v.length / 24), 0); const same = (p, q) => p.length === q.length && p.every((v, i) => eq(v, q[i]));
              if (!same(x, again)) unsteady++; else if (!same(x, y)) differ++;
              for (let r = 0; r < 24; r++) {
                const which = (r + (r >> 1)) & 1; put(D[which]);
                const L = []; for (let i = 0; i < 36; i++) { if (i % 6 === 0) await nap(); const t = performance.now(); S.draw(0); if (i >= 12) L.push(performance.now() - t); }
                L.sort((a, b) => a - b); got[which].push(L[L.length >> 1]);
              }
              out.push(got);
            }
            put(D[1]);
            return { swap: out, corners, differ, unsteady };
          }
          const T = { sim: 0, draw: 0, hud: 0 }, w = {};
          for (const [k, m] of [['sim', 'advance'], ['draw', 'draw'], ['hud', 'hud']]) { w[m] = S[m]; S[m] = function (...a) { const t = performance.now(); w[m].apply(S, a); T[k] += performance.now() - t; }; }
          const R = []; let hits = sc.pp.hits; behind = 0;
          for (let i = 0; i < N && !race.done; i++) {
            await nap();
            T.sim = T.draw = T.hud = 0; for (const k of ['draws', 'tris', 'tex', 'texB', 'lut', 'newTex', 'buf', 'blits']) K[k] = 0;
            const g = sc.chase?.glv, ay = g ? g.ay * 4096 + g.ax : 0, heap = performance.memory.usedJSHeapSize, t0 = performance.now();
            S.filmStep(step);
            const ms = performance.now() - t0, made = performance.memory.usedJSHeapSize - heap;
            R.push({ pack: race.runners.reduce((t, r) => t + r.s, 0), ms, made, ...T, bakes: sc.pp.n, bt: sc.pp.bt, late: sc.pp.n - (sc.pp.hits - hits), draws: K.draws, tris: K.tris, tex: K.tex, texB: K.texB, lut: K.lut, newTex: K.newTex, buf: K.buf, blits: K.blits, reset: g && g.ay * 4096 + g.ax < ay ? 1 : 0, s: Math.round(f().s), t: +race.t.toFixed(1) });
            hits = sc.pp.hits;
          }
          for (const m of Object.keys(w)) S[m] = w[m];
          return { R, behind, bend: at === 'bend' ? globalThis.__bend : null };
        }, { at: s.at, speed: s.speed, N, swap: 'swap' in A, places: +opt('places', 6), pace: 'swap' in A ? 0 : PACE, step: stepOf(s.speed) / 1000 });
        if (fr.swap) {
          const M = (v) => v.reduce((t, x) => t + x, 0) / v.length, d = fr.swap.flatMap(([a, b]) => a.map((x, i) => b[i] - x)), m = M(d), e = Math.sqrt(M(d.map((x) => (x - m) ** 2)) / (d.length - 1));
          console.log(`${course} ${s.k}, a still frame drawn, ms, ${fr.swap.length} places: ${fr.swap.map(([a, b]) => `${M(a).toFixed(2)} > ${M(b).toFixed(2)}`).join(', ')}\n  here less ${opt('swap', '')}: ${m >= 0 ? '+' : ''}${m.toFixed(3)} (error ${e.toFixed(3)}). ${fr.corners} corners sent, ${fr.differ ? `NOT THE SAME at ${fr.differ} places` : 'the same in both to the bit'}${fr.unsteady ? ` (${fr.unsteady} places not counted: the frame didn\'t repeat itself)` : ''}`);
          continue;
        }
        if (pc) { slowest((await pc.send('Profiler.stop')).profile, `${course} ${s.k}`, fr.R.length); await pc.detach(); }
        const hp = await pg.context().newCDPSession(pg), use = await hp.send('Runtime.getHeapUsage'); await hp.detach();
        const bh = behind.get(root) ?? [0, 0]; behind.set(root, [bh[0] + fr.behind, bh[1] + fr.R.length]);
        got.get(root + s.k).push({ seed, R: fr.R, mb: (use.backingStorageSize ?? 0) / 1048576 }); s.bend = fr.bend;
      }
      if (errs.length) console.log(`PAGE ERRORS (${course}): ${[...new Set(errs)].slice(0, 5).join(' | ')}`);
      await pg.context().close();
    }
    if ('swap' in A) continue;
    if (roots.length > 1) for (const s of S) { const [A1, B1] = roots.map((x) => got.get(x + s.k)); pairs.set(`${course} ${s.k}`, A1.map((x, i) => [x, B1[i]].map((y) => Object.assign(y.R, { mb: y.mb })))); }
    for (const s of S) for (const [ri, from] of roots.entries()) {
      const ALL = []; // (each race's frames, each the median of its runs, one race after another; i: which of its race's)
      for (let sd = seed0; sd < seed0 + seeds; sd++) {
        const rs = got.get(from + s.k).filter((r) => r.seed === sd).map((r) => r.R), n1 = Math.min(...rs.map((r) => r.length));
        for (let i = 0; i < n1; i++) { const x = rs.map((r) => r[i]).sort((p, q) => p.ms - q.ms); ALL.push(Object.assign(x[+opt('best', 0) ? 0 : (x.length - 1) >> 1], { i })); }
        // the same race in every run, or the times can't be compared: where all the runners are at the last frame
        const all1 = roots.flatMap((q) => got.get(q + s.k)).filter((r) => r.seed === sd).map((r) => r.R[r.R.length - 1].pack);
        if (ri === 0 && new Set(all1).size > 1) console.log(`NOT THE SAME RACE in every run: ${course} ${s.k}, seed ${sd}`);
      }
      // (the first frames in a row of their own: new sprites are made for everyone at once in them, at the gun and wherever
      // the tool has skipped on to, and they were most of a short run's slowest)
      const split = ALL.length / seeds >= FIRST * 2;
      for (const part of split ? ['first', 'rest'] : ['all']) {
        const F = ALL.filter((x) => part === 'all' || (x.i < FIRST) === (part === 'first'));
        const len = F.length;
        const ms = F.map((x) => x.ms), avg = (k) => F.reduce((t, x) => t + x[k], 0) / len, max = (k) => Math.max(...F.map((x) => x[k]));
        const M = F.filter((x) => x.made > 0), made = M.reduce((t, x) => t + x.made, 0) / Math.max(1, M.length) / 1048576;
        const W = [...F].sort((x, y) => y.ms - x.ms), slow = W.slice(0, Math.max(3, Math.ceil(len / 100))), wa = (k) => slow.reduce((t, x) => t + x[k], 0) / slow.length;
        const r = { course, root: from, scenario: s.k, runners: field, frames: len, p50: q(ms, 0.5), p95: q(ms, 0.95), p99: q(ms, 0.99), max: W[0].ms, over8: ms.filter((x) => x > 8).length, bend: s.bend, bakes: avg('bakes'), bakesMax: max('bakes'), late: avg('late'), mb: got.get(from + s.k).reduce((t, x) => t + x.mb, 0) / got.get(from + s.k).length, texB: avg('texB'), texBMax: max('texB'), newTex: F.reduce((t, x) => t + x.newTex, 0), draws: avg('draws'), tris: avg('tris'), made, part, frames_: ALL };
        all.push(r);
        const p = (x, n = 6, d = 1) => x.toFixed(d).padStart(n);
        console.log(`${(roots.length > 1 ? `${course} ${'AB'[ri]}` : course).padEnd(9)} ${(s.k + (part === 'first' ? ' 1st' : '')).padEnd(13)} ${String(field).padStart(6)} ${p(r.p50, 7)} ${p(r.p95)} ${p(r.p99)} ${p(r.max)} ${String(r.over8).padStart(6)}  | ${p(wa('sim'), 9)} ${p(wa('draw'), 5)} ${p(wa('hud'), 5)}  | ${p(r.bakes, 5)} ${p(r.bakesMax, 4, 0)}   ${p(r.texB / 1024, 6, 0)} ${p(r.texBMax / 1024, 6, 0)}   ${String(r.newTex).padStart(6)} ${p(r.draws, 6, 0)} ${p(r.tris / 1000, 6, 0)} ${p(r.late, 7)} ${p(r.mb, 5, 0)} ${p(r.made, 5, 2)}${s.bend ? `   (${s.bend[1]} degrees at ${s.bend[0]} m)` : ''}`);
        for (const x of W.slice(0, nWorst)) console.log(`      ${x.ms.toFixed(1)} ms: sim ${x.sim.toFixed(1)}, draw ${x.draw.toFixed(1)} (sprites ${x.bt.toFixed(1)}), hud ${x.hud.toFixed(1)}; ${x.bakes} bakes, ${x.tex} uploads ${(x.texB / 1024).toFixed(0)} KB (palette ${(x.lut / 1024).toFixed(0)}), ${x.newTex} new textures${x.reset ? ', atlas emptied' : ''}, ${x.draws} draws; frame ${x.i}, ${x.t} s, ${x.s} m`);
      }
    }
  }
  // --vs: the second less the first, race by race (the first run of each two, then the next): the mean of those, and its error
  if ('swap' in A) { await b.close(); srv.close(); return; }
  if (roots.length > 1) for (const [k, P] of pairs) {
    const st = (f) => { const d = P.map(([a, b]) => f(b) - f(a)), m = d.reduce((x, y) => x + y, 0) / d.length, v = d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1); return `${m >= 0 ? '+' : ''}${m.toFixed(2)} (error ${d.length > 1 ? Math.sqrt(v / d.length).toFixed(2) : '?'})`; };
    const mean = (R) => R.reduce((x, y) => x + y.ms, 0) / R.length, top = (R, p) => mean([...R].sort((x, y) => y.ms - x.ms).slice(0, Math.ceil(R.length * p)));
    console.log(`B less A, ${k}, ${P.length} pairs, ms: all frames ${st(mean)}, slowest 5% ${st((R) => top(R, 0.05))}, slowest 1% ${st((R) => top(R, 0.01))}, middle frame ${st((R) => q(R.map((x) => x.ms), 0.5))}, frames over 8 ms ${st((R) => R.filter((x) => x.ms > 8).length)}; MB ${st((R) => R.mb)}`);
  }
  console.log(PACE ? `Pace: a frame every ${PACE} ms${roots.length > 1 ? ', both alike' : ''}; not ready for it: ${roots.map((x, i) => { const [n, of] = behind.get(x) ?? [0, 1]; return `${roots.length > 1 ? `${'AB'[i]} ` : ''}${(100 * n / of).toFixed(1)}%`; }).join(', ')} of frames`
    : `Pace: none, a frame each time the page is asked for one${roots.length > 1 ? ': the one with quicker frames gives its sprite workers less time, so don\'t compare late sprites' : ''}`);
  console.log(`Step: a frame moves the race on by ${SCEN.map((s) => `${stepOf(s.speed).toFixed(1)} ms x ${s.speed} (${s.k})`).join(', ')}`);
  if (opt('json', '')) fs.writeFileSync(opt('json', ''), JSON.stringify(all));
  console.log(`\n${((Date.now() - T0) / 1000).toFixed(0)} s`);
  await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
