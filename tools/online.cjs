// An online race between real tabs, over the local relay with a slow link put in its way, or straight from tab to tab with messages lost:
// the same results in every tab, and how evenly each is shown it.
//
//   node tools/online.cjs [--speed 8] [--delay 100] [--jitter 40] [--lose 0.02] [--net relay|local] [--tabs 3] [--ev 0] [--place vcp] [--made chapel-hill] [--slow 0]
//                         [--full 1] [--cuts standard] [--wx random|rain|snow] [--shots dir] [--w 1280 --h 720] [--ask 0]
//                         [--then leave|hide|late|host|alone|hostalone|reload|hostreload]
//
// delay: ms one way. lose: over the relay (TCP) a lost piece comes late and holds up those after it; tab to tab it is gone.
// made: one of the game's own made courses, its code sent to the room. ev: a track event in meters (with --place hayward). slow: the last tab's thread this many times slower. ask: an open race where the
// second tab asks for this speed on the way, and the others agree. then, once it is on: the last tab is
// closed, or put in the background for 6 s, or one more comes in late, or the host's tab is closed,
// or every tab but the last (or but the host's) is closed, or the last tab's (or the host's) page is loaded again and has its runner back. No GPU here: what is drawn is counted, not made (tools/perf.cjs).
const { chromium } = require('playwright');
const net = require('net'), path = require('path');
const { opt, serve, patch } = require('./pagekit.cjs');
const N = (k, d) => +opt(k, d);
/** a pipe to the relay with a wait in it, each way */
const slowPipe = (to, delay, jitter, lose) => new Promise((res) => {
  const srv = net.createServer((a) => {
    const b = net.connect(to, '127.0.0.1');
    for (const [x, y] of [[a, b], [b, a]]) {
      let last = 0;
      x.setNoDelay(true);
      x.on('data', (d) => { const now = Date.now(); last = Math.max(last, now + delay + Math.random() * jitter + (Math.random() < lose ? 200 + delay * 2 : 0)); setTimeout(() => { if (!y.destroyed) y.write(d); }, last - now); });
      const end = () => { setTimeout(() => y.destroy(), Math.max(0, last - Date.now()) + 20); }; // (what is on its way still gets there)
      x.on('close', end); x.on('error', end);
    }
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
(async () => {
  const speed = N('speed', 8), tabs = N('tabs', 3), delay = N('delay', 100), jitter = N('jitter', 40), lose = N('lose', 0), local = opt('net', 'relay') === 'local', ask = N('ask', 0), shots = opt('shots', ''), then = opt('then', '');
  const { startRelay } = await import(path.resolve(__dirname, '../server/relay.mjs'));
  const relay = await startRelay({ port: 0, host: '127.0.0.1' }), pipe = await slowPipe(relay.port, delay, jitter, lose), S = await serve(opt('root', '.'));
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: N('w', 1280), height: N('h', 720) } });
  await cx.route(/googleapis|gstatic/, (x) => x.abort());
  const made = opt('made', '') && (await import(path.resolve(__dirname, '../js/data/starterCourses.js'))).STARTERS.find((x) => x.id === opt('made')).code;
  const ev = N('ev', 0), setup = { ...(made ? { own: made } : {}), kind: ev ? 'track' : 'xc', place: opt('place', ev ? 'hayward' : 'vcp'), div: 'hsB', ev, field: opt('field', 'inv'), weather: 'live', ...(opt('wx', '') ? { wx: opt('wx') } : {}), seed: 1, speed, ...(opt('cuts', '') ? { cuts: opt('cuts', '') } : {}), ...(N('full', 1) ? { full: true } : {}) };
  await cx.addInitScript(patch, [1, !shots]);
  // (a tab put away gets no frames, and its timers once a second)
  await cx.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window), st = window.setTimeout.bind(window), si = window.setInterval.bind(window), wait = [];
    let hid = false;
    window.requestAnimationFrame = (f) => (hid ? wait.push(f) : raf((t) => { if (hid) wait.push(f); else f(t); }));
    window.setTimeout = (f, ms, ...a) => st(f, hid ? Math.max(1000, ms || 0) : ms, ...a);
    window.setInterval = (f, ms, ...a) => { let last = 0; return si(() => { const t = performance.now(); if (hid && t - last < 990) return; last = t; f(...a); }, ms); };
    Object.defineProperty(document, 'hidden', { get: () => hid }); Object.defineProperty(document, 'visibilityState', { get: () => (hid ? 'hidden' : 'visible') });
    globalThis.__hide = (on) => { hid = on; document.dispatchEvent(new Event('visibilitychange')); if (!on) for (const f of wait.splice(0)) raf(f); };
  });
  await cx.addInitScript(({ url, setup, local, delay, jitter, lose }) => {
    if (local) {
      const P = BroadcastChannel.prototype, post = P.postMessage;
      P.postMessage = function (m) { if (m.k === 'm' && crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 < lose) return; setTimeout(() => { try { post.call(this, m); } catch { /* closed */ } }, delay + Math.random() * jitter); };
    } else localStorage.setItem('harrier.relay', JSON.stringify(url));
    if (!localStorage.getItem('harrier.mp')) localStorage.setItem('harrier.mp', JSON.stringify({ setup, name: 'Tab' }));
  }, { url: `ws://127.0.0.1:${/** @type {any} */ (pipe.address()).port}/`, setup, local, delay, jitter, lose });
  const pages = [];
  const watchSteps = async (p) => {
    await p.evaluate(async () => {
      import('/js/ui/multiNet.js').then((m) => { globalThis.__fell = m.fell; }); const { Race } = await import('/js/sim/race.js'), st = Race.prototype.step, T = (globalThis.__T = { race: null, steps: 0, t: [], sp: [] });
      Race.prototype.step = function (dt) { if (this.online) { T.race = this; T.steps++; } return st.call(this, dt); };
for (const K of [Race, (await import('/js/sim/guillotine.js')).CutRace]) { const od = K.prototype.standings; K.prototype.standings = function (...a) { if (this.online) T.race = this; return od.apply(this, a); }; } // (one only shown is not stepped)
      let last = 0; const see = (now) => { if (T.race && T.race.t > 0 && !T.race.done) { T.t.push([now, T.race.t]); } last = now; requestAnimationFrame(see); }; requestAnimationFrame(see); void last;
    });
  };
  const tab = async (i) => {
    const p = await cx.newPage(); pages.push(p);
    p.on('pageerror', (e) => console.log(`tab ${i}:`, e.message));
    await p.goto(S.url + (local ? '?net=local' : ''));
    await watchSteps(p);
    return p;
  };
  for (let i = 0; i < tabs; i++) await tab(i);
  if (N('slow', 0) > 1) await (await cx.newCDPSession(pages[tabs - 1])).send('Emulation.setCPUThrottlingRate', { rate: N('slow', 0) });
  const name = async (p, n) => { await p.click('[data-go=mp], [data-go=multi]').catch(() => {}); await p.click('[data-go=online]').catch(() => {}); await p.waitForSelector('#lb-name', { timeout: 15000, state: 'attached' }); await p.click('#lb-me [data-row=name]'); await p.fill('#lb-name', n); };
  await name(pages[0], 'Ana'); await pages[0].click('[data-go=host]'); await pages[0].waitForSelector('#lb-codeval', { timeout: 15000 });
  const code = await pages[0].textContent('#lb-codeval');
  if (ask) { await pages[0].click('[data-row=pub]'); await pages[0].click('[data-s=pub] [data-v="1"]'); }
  for (let i = 1; i < tabs; i++) { await name(pages[i], ['Ben', 'Cleo', 'Dee'][i - 1]); await pages[i].fill('#lb-code', code); await pages[i].click('[data-go=join]'); await pages[i].waitForSelector('#lb-ready', { timeout: 15000 }); }
  await pages[0].waitForTimeout(1500 + delay * 2);
  const shot = async (k) => { if (shots) for (const i of [0, 1]) await pages[i].screenshot({ path: path.join(shots, `${k}-${i ? 'guest' : 'host'}-${N('w', 1280)}.png`), fullPage: k === 'lobby' }); };
  await shot('lobby');
  for (let i = 1; i < tabs; i++) await pages[i].click('#lb-ready');
  await pages[0].waitForSelector('#lb-start:not([disabled])', { timeout: 15000 }); await pages[0].click('#lb-start');
  await pages[0].click('.overlay [data-o=go]', { timeout: 60000 });
  for (const p of pages) await p.waitForFunction(() => globalThis.__T.race?.t > 20, null, { timeout: 90000 });
  if (ask) {
    const sel = `#speed [data-sp="${ask}"]`;
    await pages[1].click(sel); await pages[0].waitForSelector('.mp-ask', { timeout: 5000 }); await shot('ask');
    console.log('asked:', await pages[0].textContent('.mp-ask'));
    await pages[0].click('.mp-ask'); if (tabs > 2) await pages[2].click('.mp-ask');
    await pages[1].waitForSelector(`${sel}.on`, { timeout: 5000 }); console.log('agreed: every tab at', await Promise.all(pages.map((p) => p.textContent('#speed .on'))));
  } else await shot('race');
  const t0 = Date.now(), last = pages[tabs - 1], at = () => pages[1].evaluate(() => Math.round(globalThis.__T.race.t));
  if (then) console.log(`${then} at ${await at()} s`);
  if (then === 'leave') { await last.close(); pages.pop(); }
  if (then === 'host') {
    await pages[0].close({ runBeforeUnload: true }); pages.shift(); // (as a person closes it: the page is told)
    await last.waitForFunction(() => /has left/.test(document.querySelector('.toast')?.textContent ?? ''), null, { timeout: 9000 }).then(async () => { console.log('told:', await last.textContent('.toast')); }, () => { console.log('nothing told'); });
  }
  if (then === 'reload' || then === 'hostreload') {
    const p = then === 'reload' ? last : pages[0], who = then === 'reload' ? ['Ben', 'Cleo', 'Dee'][tabs - 2] : 'Ana', t = Date.now();
    await p.reload(); await watchSteps(p);
    await p.waitForFunction(() => globalThis.__T.race?.player && globalThis.__T.race.t > 1, null, { timeout: 20000 });
    const me = () => p.evaluate(() => { const r = globalThis.__T.race?.player; return r && { name: r.ath.last ?? r.ath.name, pid: r.pid, auto: r.ctrl.auto, s: Math.round(r.s) }; });
    console.log(`${who} is back after ${Date.now() - t} ms, at ${await at()} s:`, JSON.stringify(await me())); await shot('back');
    await p.keyboard.down('KeyW'); await p.waitForTimeout(700); await p.keyboard.up('KeyW');
    await p.waitForTimeout(1500 + delay * 2);
    const id = (await me())?.pid;
    const host = pages[then === 'reload' ? 0 : 1]; // (the game that runs it now)
    console.log('and at the host their runner is', JSON.stringify(await host.evaluate((id) => { const r = globalThis.__T.race.humans.find((h) => h.pid === id); return r && { auto: r.ctrl.auto, dial: !!r.ctrl.dialSet, effort: +r.ctrl.effort.toFixed(3) }; }, id)));
  }
  if (then === 'alone' || then === 'hostalone') {
    const keep = then === 'alone' ? last : pages[0];
    for (const p of pages.filter((x) => x !== keep)) { await p.close({ runBeforeUnload: true }); await keep.waitForTimeout(700); }
    pages.splice(0, tabs, keep); await keep.waitForTimeout(3000);
    console.log('alone at', await keep.evaluate(() => Math.round(globalThis.__T.race.t)), 's:', JSON.stringify(await keep.evaluate(() => [document.querySelector('.toast')?.textContent, document.querySelector('.overlay')?.innerText, globalThis.__T.race.events.slice(-5).map((e) => e.text)])));
    if (shots) await keep.screenshot({ path: path.join(shots, `${then}.png`) });
  }
  if (then === 'hide') { await last.evaluate(() => globalThis.__hide(true)); await pages[0].waitForTimeout(6000); await last.evaluate(() => globalThis.__hide(false)); console.log(`back at ${await at()} s`); }
  if (then === 'late') {
    const p = await tab(tabs), t = Date.now(); await name(p, 'Late'); await p.fill('#lb-code', code); await p.click('[data-go=join]');
    await p.waitForSelector('[data-o=watch]', { timeout: 15000 }); await p.click('[data-o=watch]');
    const clock = () => p.evaluate(() => (document.querySelector('#h-clock')?.textContent ?? '0:00').split(':').reduce((m, x) => m * 60 + +x, 0));
    while (Date.now() - t < 40000 && await clock() < await at() - 32) await p.waitForTimeout(100);
    console.log(`the late one is level after ${Date.now() - t} ms, at ${await clock()} of ${await at()} s`); pages.pop();
  }
  for (const p of pages) await p.waitForFunction(() => globalThis.__T.race?.done || document.querySelector('.res, #scr-results.on, #scr-page.on'), null, { timeout: 20 * 60000, polling: 500 });
  const out = await Promise.all(pages.map((p) => p.evaluate(() => {
    const { race, steps, t } = globalThis.__T, d = [];
    for (let i = 30; i + 1 < t.length; i++) { let j = i; while (j > 0 && t[i][0] - t[j][0] < 400) j--; d.push((t[i][1] - t[j][1]) / ((t[i][0] - t[j][0]) / 1000)); }
    let still = 0; for (let i = 1, k = 0; i < t.length; i++) { still = Math.max(still, t[i][0] - t[k][0]); if (t[i][1] > t[k][1]) k = i; }
    d.sort((a, b) => a - b); const at = (q) => +(d[Math.floor((d.length - 1) * q)] ?? 0).toFixed(1);
    return { still: Math.round(still), table: race.runners.map((r) => [r.time == null ? null : Math.round(r.time * 1000), r.place]).join(' '), steps, ticks: Math.round(race.t * 10), fps: Math.round(t.length / ((t[t.length - 1][0] - t[0][0]) / 1000)), pace: [0.01, 0.1, 0.5, 0.9, 0.99].map(at), fell: globalThis.__fell?.why, pc: localStorage.getItem('harrier.pace') };
  })));
  console.log(`${speed}x, ${local ? 'tab to tab' : 'relay'}, ${delay} ms + ${jitter}, ${lose * 100}% ${local ? 'lost' : 'held up'}${N('slow', 0) > 1 ? `, the last tab ${N('slow', 0)} times slower` : ''}: ${out.every((o) => o.table === out[0].table) ? 'the same results in every tab' : 'RESULTS DIFFER'} (${Math.round((Date.now() - t0) / 1000)} s)`);
  out.forEach((o, i) => console.log(`  tab ${i}: ran ${o.steps} of ${o.ticks} steps itself, ${o.fps} frames a second; race seconds a second, 1/10/50/90/99%: ${o.pace.join(' ')}; stood still ${o.still} ms at most; step ${o.pc} us${o.fell ? `; TOLD WHERE EVERYONE IS, not running it: ${o.fell}` : ''}`));
  await b.close(); S.close(); pipe.close(); await relay.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
