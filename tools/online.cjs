// An online race between real tabs, over the local relay with a slow link put in its way, or straight from tab to tab with messages lost:
// the same results in every tab, and how evenly each is shown it.
//
//   node tools/online.cjs [--speed 8] [--delay 100] [--jitter 40] [--lose 0.02] [--net relay|local] [--tabs 3] [--ev 0] [--place vcp] [--slow 0]
//                         [--full 1] [--shots dir] [--w 1280 --h 720] [--ask 0]
//
// delay: ms one way. lose: over the relay (TCP) a lost piece comes late and holds up those after it; tab to tab it is gone.
// ev: a track event in meters (with --place hayward). slow: the last tab's thread this many times slower. ask: an open race where the
// second tab asks for this speed on the way, and the others agree. No GPU here: what is drawn is counted, not made (tools/perf.cjs).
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
      x.on('close', () => y.destroy()); x.on('error', () => y.destroy());
    }
  });
  srv.listen(0, '127.0.0.1', () => res(srv));
});
(async () => {
  const speed = N('speed', 8), tabs = N('tabs', 3), delay = N('delay', 100), jitter = N('jitter', 40), lose = N('lose', 0), local = opt('net', 'relay') === 'local', ask = N('ask', 0), shots = opt('shots', '');
  const { startRelay } = await import(path.resolve(__dirname, '../server/relay.mjs'));
  const relay = await startRelay({ port: 0, host: '127.0.0.1' }), pipe = await slowPipe(relay.port, delay, jitter, lose), S = await serve(opt('root', '.'));
  const b = await chromium.launch(), cx = await b.newContext({ viewport: { width: N('w', 1280), height: N('h', 720) } });
  await cx.route(/googleapis|gstatic/, (x) => x.abort());
  const ev = N('ev', 0), setup = { kind: ev ? 'track' : 'xc', place: opt('place', ev ? 'hayward' : 'vcp'), div: 'hsB', ev, field: opt('field', 'inv'), weather: 'live', seed: 1, speed, ...(N('full', 1) ? { full: true } : {}) };
  await cx.addInitScript(patch, [1, !shots]);
  await cx.addInitScript(({ url, setup, local, delay, jitter, lose }) => {
    if (local) {
      const P = BroadcastChannel.prototype, post = P.postMessage;
      P.postMessage = function (m) { if (m.k === 'm' && crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 < lose) return; setTimeout(() => { try { post.call(this, m); } catch { /* closed */ } }, delay + Math.random() * jitter); };
    } else localStorage.setItem('harrier.relay', JSON.stringify(url));
    if (!localStorage.getItem('harrier.mp')) localStorage.setItem('harrier.mp', JSON.stringify({ setup, name: 'Tab' }));
  }, { url: `ws://127.0.0.1:${/** @type {any} */ (pipe.address()).port}/`, setup, local, delay, jitter, lose });
  const pages = [];
  for (let i = 0; i < tabs; i++) {
    const p = await cx.newPage(); pages.push(p);
    p.on('pageerror', (e) => console.log(`tab ${i}:`, e.message));
    await p.goto(S.url + (local ? '?net=local' : ''));
    await p.evaluate(async () => {
      const { Race } = await import('/js/sim/race.js'), st = Race.prototype.step, T = (globalThis.__T = { race: null, steps: 0, t: [], sp: [] });
      Race.prototype.step = function (dt) { if (this.online) { T.race = this; T.steps++; } return st.call(this, dt); };
      let last = 0; const see = (now) => { if (T.race && !T.race.done) { T.t.push([now, T.race.t]); } last = now; requestAnimationFrame(see); }; requestAnimationFrame(see); void last;
    });
  }
  if (N('slow', 0) > 1) await (await cx.newCDPSession(pages[tabs - 1])).send('Emulation.setCPUThrottlingRate', { rate: N('slow', 0) });
  const name = async (p, n) => { await p.click('[data-go=mp], [data-go=multi]').catch(() => {}); await p.waitForSelector('#lb-name', { timeout: 15000 }); await p.fill('#lb-name', n); };
  await name(pages[0], 'Ana'); await pages[0].click('[data-go=host]'); await pages[0].waitForSelector('#lb-codeval', { timeout: 15000 });
  const code = await pages[0].textContent('#lb-codeval');
  if (ask) await pages[0].click('[data-s=pub] [data-v="1"]');
  for (let i = 1; i < tabs; i++) { await name(pages[i], ['Ben', 'Cleo', 'Dee'][i - 1]); await pages[i].fill('#lb-code', code); await pages[i].click('[data-go=join]'); await pages[i].waitForSelector('#lb-ready', { timeout: 15000 }); }
  await pages[0].waitForTimeout(1500 + delay * 2);
  const shot = async (k) => { if (shots) for (const i of [0, 1]) await pages[i].screenshot({ path: path.join(shots, `${k}-${i ? 'guest' : 'host'}-${N('w', 1280)}.png`), fullPage: k === 'lobby' }); };
  await shot('lobby');
  for (let i = 1; i < tabs; i++) await pages[i].click('#lb-ready');
  await pages[0].waitForSelector('#lb-start:not([disabled])', { timeout: 15000 }); await pages[0].click('#lb-start');
  await pages[0].click('.overlay [data-o=go]', { timeout: 60000 });
  await pages[0].waitForFunction(() => globalThis.__T.race?.t > 20, null, { timeout: 90000 });
  if (ask) {
    const sel = `#speed [data-sp="${ask}"]`;
    await pages[1].click(sel); await pages[0].waitForSelector('.mp-ask', { timeout: 5000 }); await shot('ask');
    console.log('asked:', await pages[0].textContent('.mp-ask'));
    await pages[0].click('.mp-ask'); if (tabs > 2) await pages[2].click('.mp-ask');
    await pages[1].waitForSelector(`${sel}.on`, { timeout: 5000 }); console.log('agreed: every tab at', await Promise.all(pages.map((p) => p.textContent('#speed .on'))));
  } else await shot('race');
  const t0 = Date.now();
  for (const p of pages) await p.waitForFunction(() => globalThis.__T.race?.done || document.querySelector('.res, #scr-results.on, #scr-page.on'), null, { timeout: 20 * 60000, polling: 500 });
  const out = await Promise.all(pages.map((p) => p.evaluate(() => {
    const { race, steps, t } = globalThis.__T, d = [];
    for (let i = 30; i + 1 < t.length; i++) { let j = i; while (j > 0 && t[i][0] - t[j][0] < 400) j--; d.push((t[i][1] - t[j][1]) / ((t[i][0] - t[j][0]) / 1000)); }
    d.sort((a, b) => a - b); const at = (q) => +(d[Math.floor((d.length - 1) * q)] ?? 0).toFixed(1);
    return { table: race.runners.map((r) => [r.time == null ? null : Math.round(r.time * 1000), r.place]).join(' '), steps, ticks: Math.round(race.t * 10), fps: Math.round(t.length / ((t[t.length - 1][0] - t[0][0]) / 1000)), pace: [0.01, 0.1, 0.5, 0.9, 0.99].map(at), pc: localStorage.getItem('harrier.pace') };
  })));
  console.log(`${speed}x, ${local ? 'tab to tab' : 'relay'}, ${delay} ms + ${jitter}, ${lose * 100}% ${local ? 'lost' : 'held up'}${N('slow', 0) > 1 ? `, the last tab ${N('slow', 0)} times slower` : ''}: ${out.every((o) => o.table === out[0].table) ? 'the same results in every tab' : 'RESULTS DIFFER'} (${Math.round((Date.now() - t0) / 1000)} s)`);
  out.forEach((o, i) => console.log(`  tab ${i}: ran ${o.steps} of ${o.ticks} steps itself, ${o.fps} frames a second; race seconds a second, 1/10/50/90/99%: ${o.pace.join(' ')}; step ${o.pc} us`));
  await b.close(); S.close(); pipe.close(); await relay.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
