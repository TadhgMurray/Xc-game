// What brings on the browser's long collections in a whole race. V8 starts one when all the page holds (its objects, the buffers of
// its typed arrays, the browser's own objects) has grown to a limit it sets after the last, some 110 MB over what was left; there are
// only 2 to 6 of them a race, so how many there were says little from one run: how fast each kind of memory grows says more.
//
//   node tools/heap.cjs [--root .] [--course mtsac] [--div colM] [--field champ] [--speed 32] [--seeds 1] [--seed 1] [--cpu 1] [--view chase] [--who 30]
//
// growth: MB a second, of the page's objects and of everything. moved: objects that outlived two small collections, MB a second (the
// steadiest number here). --who n: instead, the n makers of what outlived a small collection (sampled), MB in the race.
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { serve, patch, find, opt } = require('./pagekit.cjs');
const root = path.resolve(opt('root', path.join(__dirname, '..'))), course = opt('course', 'mtsac'), speed = opt('speed', '32'), cpu = +opt('cpu', 1), who = +opt('who', 0), MB = 1048576;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'heap-')), log = path.join(dir, 'gc.log'), run = path.join(dir, 'chrome.sh');
// (V8 writes its account of each collection to the browser's own output, which playwright doesn't hand on)
fs.writeFileSync(run, `#!/bin/bash\nexec stdbuf -oL "${chromium.executablePath()}" "$@" >> "${log}"\n`, { mode: 0o755 });

/** the page's collections, from V8's log: [ms, its account] each */
function collections() {
  const by = new Map();
  for (const l of fs.readFileSync(log, 'utf8').split('\n')) {
    const m = /^\[(\d+:0x\w+)(?::\w+)?\]\s+([\d.]+) ms: GC: (\{.*\})/.exec(l); if (!m) continue;
    try { const g = JSON.parse(m[3]); if (!by.has(m[1])) by.set(m[1], []); by.get(m[1]).push([+m[2], g]); } catch { /* a line cut short */ }
  }
  const top = (L) => Math.max(...L.map(([, g]) => g.start_object_size));
  return [...by.values()].sort((a, b) => top(b) - top(a))[0]; // (the others are workers and the empty page)
}
const nm = (f) => `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`;
async function race(seed) {
  fs.writeFileSync(log, '');
  const b = await chromium.launch({ executablePath: run, args: ['--no-sandbox', '--js-flags=--trace-gc --trace-gc-nvp'] }), sv = await serve(root), pg = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  pg.on('pageerror', (e) => console.log('ERROR', e.message));
  await pg.addInitScript(patch, [seed, true]);
  await pg.addInitScript((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(`harrier.${k}`, JSON.stringify(v)); }, { viewPick: opt('view', 'chase'), view: opt('view', 'chase'), sound: { on: false, vol: 0 },
    quick: { kind: 'xc', course, div: opt('div', 'colM'), field: opt('field', 'champ') } });
  await pg.goto(sv.url); await pg.waitForSelector('[data-go=quick]');
  // (one frame in 30 is really drawn: never drawn from, what is sent up piles up in the browser)
  await pg.evaluate(async () => { const { sound } = await import('/js/audio.js'); let k = 0, was = 0; const F = (globalThis.__F = []); sound.update = (u) => { const t = performance.now(); F.push(t - was); was = t; globalThis.__K.stub = k++ % 30 !== 0; globalThis.__at = [k, u.race.t, u.P?.done, u.race.runners.length]; }; });
  await pg.waitForTimeout(400); await pg.click('[data-go=quick]'); await find(pg, course); await pg.click(`[data-course=${course}]`); await pg.click('#q-go'); await pg.waitForSelector('[data-o=go]', { timeout: 60000 }); await pg.waitForTimeout(2000);
  await pg.click('[data-o=go]'); await pg.waitForSelector('.countdown', { timeout: 60000 }); await pg.waitForSelector('.countdown', { state: 'detached', timeout: 60000 });
  await pg.click(`[data-sp="${speed}"]`); await pg.waitForFunction(() => globalThis.__at[1] > 60, null, { timeout: 120000 });
  const c = await pg.context().newCDPSession(pg), n0 = collections().length, a0 = await pg.evaluate(() => globalThis.__at);
  await pg.evaluate(() => { globalThis.__F.length = 0; });
  if (cpu > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (who) { await c.send('HeapProfiler.enable'); await c.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: false }); }
  let up = [0, 0], last = null; const t0 = Date.now();
  while (Date.now() - t0 < 600000 && !(await pg.evaluate(() => globalThis.__at[2]))) {
    await pg.waitForTimeout(400); const u = await c.send('Runtime.getHeapUsage'), now = [u.backingStorageSize ?? 0, u.embedderHeapUsedSize ?? 0];
    if (last) up = up.map((x, i) => x + Math.max(0, now[i] - last[i]) / MB); last = now;
  }
  const secs = (Date.now() - t0) / 1000, a1 = await pg.evaluate(() => globalThis.__at), F = (await pg.evaluate(() => globalThis.__F)).slice(5).sort((x, y) => y - x);
  console.log(`${course} ${speed}x seed ${seed}, ${a1[3]} runners, race ${a0[1].toFixed(0)} to ${a1[1].toFixed(0)} s, ${a1[0] - a0[0]} frames in ${secs.toFixed(0)} s${cpu > 1 ? `, ${cpu} times slower` : ''}`);
  if (who) {
    const by = new Map(); let all = 0;
    const walk = (x, up1) => { const k = nm(x.callFrame); if (x.selfSize) { const q = `${k} < ${up1}`; by.set(q, (by.get(q) ?? 0) + x.selfSize / MB); all += x.selfSize / MB; } for (const y of x.children) walk(y, k); };
    walk((await c.send('HeapProfiler.stopSampling')).profile.head, '');
    console.log(`  outlived a small collection: ${all.toFixed(0)} MB`); for (const [k, v] of [...by].sort((x, y) => y[1] - x[1]).slice(0, who)) console.log(`${v.toFixed(1).padStart(8)}  ${k}`);
  } else {
    const L = collections().slice(n0), long = L.filter(([, g]) => g.gc === 'mc'), small = L.filter(([, g]) => g.gc === 's'); let js = 0, all = 0, was = null;
    for (const [i, [, g]] of L.entries()) {
      was ??= [g.start_old_gen_consumed_size, g.start_global_consumed_size];
      if (g.gc !== 'mc' && i < L.length - 1) continue;
      js += Math.max(0, g.start_old_gen_consumed_size - was[0]); all += Math.max(0, g.start_global_consumed_size - was[1]); was = [g.end_old_gen_consumed_size, g.end_global_consumed_size];
    }
    const rate = (x) => (x / secs).toFixed(2), most = (Q) => Math.max(0, ...Q.map(([, g]) => g.pause)).toFixed(1);
    console.log(`  growth MB/s: objects ${rate(js / MB)}, everything ${rate(all / MB)} (buffers up ${rate(up[0])}, the browser's own up ${rate(up[1])}); moved ${rate(small.reduce((a, [, g]) => a + g.promoted, 0) / MB)}`);
    console.log(`  small ${small.length}, longest ${most(small)} ms; long ${long.length}, longest ${most(long)} ms: ${long.map(([, g]) => `${g.pause.toFixed(1)} ms (objects ${(g.start_old_gen_consumed_size / MB).toFixed(0)} of ${(g.old_gen_allocation_limit / MB).toFixed(0)} MB, everything ${(g.start_global_consumed_size / MB).toFixed(0)} of ${(g.global_allocation_limit / MB).toFixed(0)})`).join(', ')}`);
  }
  console.log(`  frames, ms from one to the next: longest ${F.slice(0, 5).map((x) => x.toFixed(0)).join(' ')}; slowest hundredth ${(F.slice(0, Math.ceil(F.length / 100)).reduce((x, y) => x + y, 0) / Math.ceil(F.length / 100)).toFixed(1)}, all ${(F.reduce((x, y) => x + y, 0) / F.length).toFixed(1)}`);
  await b.close(); sv.close();
}
(async () => { const s0 = +opt('seed', 1); for (let s = s0; s < s0 + +opt('seeds', 1); s++) await race(s); fs.rmSync(dir, { recursive: true }); })().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
