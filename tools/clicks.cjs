// Every click outside a race, and how long the page stands still after it: from the first screen on, each button of each screen it can
// get to is pressed once, on a page loaded afresh with the same saves, --cpu times slower; its longest task in the --ms after the
// click is kept (tools/menus.cjs times a known few; tools/waits.cjs the engine alone).
//   node tools/clicks.cjs [--root .] [--cpu 4] [--save save.json] [--depth 5] [--max 400] [--over 100] [--ms 1500] [--phone 1] [--only text] [--profile 1]
// --save: a browser's storage as JSON (tools/careerplay.cjs writes one). --only: from the first screen, only by the buttons with this text. --profile: what
// each over --over spends it on: js/sim and js/game, the screens' own js, or the browser (layout, paint). A race isn't gone into.
const { chromium } = require('playwright'), fs = require('fs'), { opt, serve, patch } = require('./pagekit.cjs');
const cpu = +opt('cpu', 4), depth = +opt('depth', 5), max = +opt('max', 400), over = +opt('over', 100), ms = +opt('ms', 1500), only = opt('only', ''), prof = !!opt('profile', '');

/** in the page: what can be pressed, each by a name that finds it again; of a list of the same, the first and the last */
const buttons = () => {
  const on = [...document.querySelectorAll('#modal:not([hidden])')].find((m) => m.innerHTML) ?? document.querySelector('.screen.on');
  if (!on || on.id === 'scr-race' || document.querySelector('#scr-race.on')) return { page: 'race', list: [] };
  const seen = new Map();
  for (const b of on.querySelectorAll('button, summary, [role=tab], select')) {
    if (b.disabled || !b.offsetParent) continue;
    const d = Object.entries(b.dataset).map(([k, v]) => [k, v]), id = b.id ? `#${b.id}` : d.length ? d.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${v.replace(/["\\]/g, '\\$&')}"]`).join('') : '';
    const kind = b.id || (d.length ? d.map(([k, v]) => (/^(act|nav|go|o|x|tab|fold)$/.test(k) ? `${k}=${v}` : k)).join() : `t:${b.textContent.trim().replace(/\d+/g, '#').slice(0, 30)}`);
    const all = id ? [...on.querySelectorAll(b.tagName + id)] : [...on.querySelectorAll(b.tagName)], x = { sel: b.tagName.toLowerCase() + id, i: all.indexOf(b), kind, t: b.textContent.trim().replace(/\s+/g, ' ').slice(0, 40) };
    const had = seen.get(kind); if (had) had[1] = x; else seen.set(kind, [x]);
  }
  const h = on.querySelector('h1, h2, h3')?.textContent.trim().replace(/\d+/g, '#') ?? '', kinds = [...seen.keys()].sort().join('|');
  return { page: `${on.id === 'modal' ? 'card' : on.firstElementChild?.dataset?.screen ?? document.querySelector('[data-screen]')?.dataset.screen ?? ''} ${h}`.trim(), sig: kinds, list: [...seen.values()].flatMap((v) => v.filter(Boolean)) };
};
const press = async ([b, ms]) => {
  const on = [...document.querySelectorAll('#modal:not([hidden])')].find((m) => m.innerHTML) ?? document.querySelector('.screen.on'), e = on?.querySelectorAll(b.sel)[b.i];
  if (!e) return null;
  const n = globalThis.__T.length, t0 = performance.now(); let at = 0;
  if (e.tagName === 'SELECT') { e.selectedIndex = e.options.length - 1; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } else e.click();
  const h = performance.now() - t0; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); at = performance.now() - t0;
  await new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 300 && document.querySelector('#modal.running'); i++) await new Promise((r) => setTimeout(r, 100)); // (a race run behind the card)
  const T = globalThis.__T.slice(n); return { h, d: at, max: Math.max(0, ...T.map((x) => x[1])), when: T.length ? T.reduce((a, x) => (x[1] > a[1] ? x : a))[0] - t0 : 0, sum: T.reduce((a, x) => a + x[1], 0) };
};
(async () => {
  const S = await serve(opt('root', '.')), b = await chromium.launch(), save = opt('save', '') ? JSON.parse(fs.readFileSync(opt('save'), 'utf8')) : {};
  const phone = !!opt('phone', ''), rows = [], seen = new Set(), Q = [{ path: [], back: 0 }], errs = new Set(); let n = 0;
  /** a page with the saves, brought to where path leads */
  const open = async (path) => {
    const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } }), pg = await ctx.newPage();
    pg.on('pageerror', (e) => errs.add(`${e.message} (after ${path.map((x) => x.t).join(' > ')})`));
    await pg.route(/^https?:\/\/(?!127)/, (x) => x.abort()); await pg.addInitScript(patch, [1, true]);
    await pg.addInitScript((s) => { if (!localStorage.length) for (const k in s) localStorage.setItem(k, s[k]); const L = (globalThis.__T = []); new PerformanceObserver((l) => { for (const e of l.getEntries()) L.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); }, save);
    await pg.goto(S.url); await pg.waitForSelector('.screen.on button'); await pg.waitForTimeout(500);
    const is = async () => { const x = await pg.evaluate(buttons); return x.page + x.sig; };
    for (const x of path) { // (a page can be a second and more in coming: its code is fetched)
      const was = await is();
      if (!(await pg.evaluate(press, [x, 50]))) { await ctx.close(); return null; }
      for (let i = 0; i < 40 && (await is()) === was; i++) await pg.waitForTimeout(100);
      await pg.waitForTimeout(200);
    }
    return { ctx, pg, cdp: await ctx.newCDPSession(pg) };
  };
  while (Q.length && n < max) {
    const { path } = Q.shift(), o = await open(path); if (!o) continue;
    const here = await o.pg.evaluate(buttons); await o.ctx.close();
    if (here.page === 'race' || seen.has(here.page + here.sig)) continue;
    seen.add(here.page + here.sig);
    for (const x of here.list) {
      if (n >= max) break;
      const name = `${here.page}: ${x.t || x.kind}`; if (rows.some((r) => r.key === `${here.page}|${x.kind}` && r.n > 1)) continue;
      if (only && !path.length && !name.includes(only)) continue;
      const p = await open(path); if (!p) break;
      n++; await p.pg.waitForTimeout(400); await p.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu }); await p.pg.waitForTimeout(300);
      if (prof) { await p.cdp.send('Profiler.enable'); await p.cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await p.cdp.send('Profiler.start'); }
      const r = await p.pg.evaluate(press, [x, ms]).catch(() => null); let what = '';
      if (r && prof) { const P = (await p.cdp.send('Profiler.stop')).profile, by = new Map(P.nodes.map((q) => [q.id, q])), s = { game: 0, screens: 0, browser: 0 }, top = new Map(), up = new Map(); for (const q of P.nodes) for (const c of q.children ?? []) up.set(c, q.id);
        P.samples.forEach((id, i) => { const c = by.get(id).callFrame, d = (P.timeDeltas[i + 1] ?? 0) / 1000; if (c.functionName === '(idle)') return; let u = c.url, k = id; while (!/\/js\//.test(u) && (k = up.get(k)) != null) u = by.get(k).callFrame.url; const g = /\/js\/(sim|game|data)\//.test(u) ? 'game' : /\/js\//.test(u) ? 'screens' : 'browser'; s[g] += d; const f = `${c.functionName || '(anon)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}`; top.set(f, (top.get(f) ?? 0) + d); });
        what = `game ${s.game.toFixed(0)}, screens ${s.screens.toFixed(0)}, browser ${s.browser.toFixed(0)}; ${[...top].sort((a, c) => c[1] - a[1]).slice(0, 5).map(([f, v]) => `${f} ${v.toFixed(0)}`).join(', ')}`; }
      if (r) { const had = rows.find((q) => q.key === `${here.page}|${x.kind}`); if (had) { had.n++; if (r.max > had.max) Object.assign(had, r, { what, name }); } else rows.push({ key: `${here.page}|${x.kind}`, n: 1, name, path: path.map((y) => y.t).join(' > '), what, ...r });
        const to = await p.pg.evaluate(buttons).catch(() => null); if (to && to.page !== 'race' && !seen.has(to.page + to.sig) && path.length < depth) Q.push({ path: [...path, x] }); }
      await p.ctx.close(); if (n % 25 === 0) console.error(`${n} clicks, ${seen.size} screens, ${Q.length} to go to`);
    }
  }
  rows.sort((x, y) => y.max - x.max);
  console.log(`${n} clicks on ${seen.size} screens${Q.length ? ` (${Q.length} more not gone to)` : ''}, ${cpu}x slower. longest task, when it began after the click, all long tasks; to the frame after\n   max    at    sum  drawn`);
  for (const r of rows) if (r.max >= over) console.log(`${r.max.toFixed(0).padStart(6)} ${r.when.toFixed(0).padStart(5)} ${r.sum.toFixed(0).padStart(6)} ${r.d.toFixed(0).padStart(6)}  ${r.name}${r.path ? `   [${r.path}]` : ''}${r.what ? `\n${' '.repeat(28)}${r.what}` : ''}`);
  console.log(`${rows.filter((r) => r.max < over).length} kinds of click under ${over} ms`); for (const e of errs) console.log('PAGE ERROR', e);
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
