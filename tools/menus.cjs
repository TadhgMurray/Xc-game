// How long the menus and result screens hold the page up: each click, to the page drawn after it, and its longest task.
//   node tools/menus.cjs [--root .] [--cpu 4] [--field 200] [--profile 12]
const { chromium } = require('playwright');
const { opt, serve, patch, sums } = require('./pagekit.cjs');
(async () => {
  const S = await serve(opt('root', '.')), b = await chromium.launch(), cpu = +opt('cpu', 4), top = +opt('profile', 0);
  const pg = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
  await pg.route(/googleapis|gstatic/, (x) => x.abort());
  await pg.addInitScript(patch, [1, true]);
  await pg.addInitScript((q) => { localStorage.setItem('harrier.quick', JSON.stringify(q)); localStorage.setItem('harrier.viewPick', '"side"'); const L = (globalThis.__T = []); new PerformanceObserver((l) => { for (const e of l.getEntries()) L.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); },
    { kind: 'xc', course: 'vcp', ...(+opt('field', 200) > 100 ? { div: 'colM', field: 'champ' } : { div: 'hsB', field: 'inv' }) });
  const cdp = await pg.context().newCDPSession(pg);
  await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  console.log(`${cpu}x slower: click                 handler  drawn | longest task  all long tasks, 2 s after`);
  const act = async (name, sel, until, ms = 2000) => {
    if (top) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
    const r = await pg.evaluate(async ([sel, until, ms]) => {
      const nap = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = performance.now(), n = globalThis.__T.length;
      document.querySelector(sel).click(); const h = performance.now() - t0;
      while (!document.querySelector(until) && performance.now() - t0 < 15000) await nap(5);
      const ok = !!document.querySelector(until);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); const d = performance.now() - t0;
      await nap(ms); const T = globalThis.__T.slice(n).map((x) => x[1]); return { h, d, ok, max: Math.max(0, ...T), sum: T.reduce((a, x) => a + x, 0) };
    }, [sel, until, ms]);
    console.log(`${name.padEnd(30)} ${r.h.toFixed(0).padStart(7)} ${r.d.toFixed(0).padStart(6)} | ${r.max.toFixed(0).padStart(12)} ${r.sum.toFixed(0).padStart(6)}${r.ok ? '' : '   NEVER CAME'}`);
    if (top) { const s = sums((await cdp.send('Profiler.stop')).profile, (x) => !/^\((idle|program)/.test(x[0])); for (const k of ['self', 'tot']) console.log(`   ${k}: ` + [...s[k]].sort((x, y) => y[1] - x[1]).slice(0, top).map(([f, v]) => `${f} ${v.toFixed(0)}`).join(', ')); }
  };
  await act('quick race page', '[data-go=quick]', '#q-go');
  await act('the list of courses', '[data-pick]', '[data-fold=west]');
  await act('a region opened', '[data-fold=west]', '[data-course=mtsac]');
  await act('a course picked', '[data-course=mtsac]', '#q-go');
  await act('to the start sheet', '#q-go', '#scr-race [data-o=go]', 4000);
  await act('simulate / skip to the end', '#scr-race [data-o=sim], #scr-race [data-o=go]', '.countdown, #scr-page.on', 3000);
  await pg.evaluate(() => { const b = document.createElement('button'); b.dataset.o2 = 'res'; b.id = 'x-res'; document.querySelector('#scr-race').append(b); });
  await act('race run to its end, results', '#x-res', '#scr-page.on', 2000);
  const tabs = await pg.evaluate(() => [...document.querySelectorAll('#scr-page button')].map((x) => [x.textContent.trim().slice(0, 24), JSON.stringify({ ...x.dataset }), x.id]).slice(0, 24));
  if (+opt('list', 0)) console.log(tabs.map((t) => t.join(' ')).join('\n'));
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
