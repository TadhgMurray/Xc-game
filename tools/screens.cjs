// Everything outside a race, timed as it's used: each click to the picture changed, and the longest stop while a page is scrolled or typed on.
//
//   node tools/screens.cjs [--root .] [--cpu 4] [--on desk,phone] [--only home,course,atlas,records,results,career,coach] [--runs 1] [--weeks 6]
//                          [--profile 6] [--json file]
//
// Worst first: what was pressed, ms to the first picture with something new in it, the longest stop in the 2.5 s from the click (that press's own
// work, and what it leaves for after), and, with --profile, the functions it went to. A click over 100 ms or a stop over 50 while moving is marked.
// A career and a team are started new and taken on some weeks; then every button of their week and of the pages it opens is pressed, each from the
// same save. The page's own thread is what's slowed and timed: what the graphics card does isn't.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { opt, serve, patch, sums } = require('./pagekit.cjs');
const cpu = +opt('cpu', 4), top = +opt('profile', 0), out = [];
const VP = { desk: { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
/** in the page: a press, a scroll or a word typed, and how long each kept the picture waiting */
function kit() {
  const nap = (ms) => new Promise((r) => { setTimeout(r, ms); }), drawn = () => new Promise((r) => { requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); });
  /** the longest time between two frames while fn runs */
  const gaps = async (fn) => { let on = true, last = performance.now(), most = 0, sum = 0; const L = (t) => { const g = performance.now() - last; last = performance.now(); if (g > most) most = g; if (g > 50) sum += g; if (on) requestAnimationFrame(L); }; requestAnimationFrame(L); const r = await fn(); on = false; return { r, stop: Math.max(most, performance.now() - last), sum }; };
  globalThis.__do = {
    async press(e) {
      if (!e) return null;
      let hit = 0; const mo = new MutationObserver((l) => { if (!hit && l.some((m) => !(m.target.closest?.('#attract, #toast')))) hit = performance.now(); });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
      let first = 0, own = 0;
      const g = await gaps(async () => {
        const t0 = performance.now(); e.click(); own = performance.now() - t0;
        while (!hit && performance.now() - t0 < 4000) await nap(0);
        await drawn(); first = performance.now() - t0; await nap(Math.max(300, 2500 - first));
      });
      mo.disconnect(); return { first, own, stop: g.stop, sum: g.sum, none: !hit };
    },
    async scroll() {
      const p = document.querySelector('#scr-page'); let n = 0;
      const g = await gaps(async () => { p.scrollTop = 0; for (let was = -1; p.scrollTop !== was && n < 240; n++) { was = p.scrollTop; p.scrollTop += 90; await drawn(); } });
      p.scrollTop = 0; return { first: 0, stop: g.stop, sum: g.sum, n };
    },
    async type([sel, text]) {
      const i = document.querySelector(sel); let first = 0; i.focus();
      const g = await gaps(async () => { for (let k = 1; k <= text.length + 1; k++) { const t0 = performance.now(); i.value = k > text.length ? '' : text.slice(0, k); i.dispatchEvent(new Event('input', { bubbles: true })); await drawn(); first = Math.max(first, performance.now() - t0); await nap(120); } });
      return { first, stop: g.stop, sum: g.sum };
    },
  };
}
(async () => {
  const S = await serve(path.resolve(opt('root', path.join(__dirname, '..')))), b = await chromium.launch(), only = opt('only', 'home,course,atlas,records,results,career,coach').split(',');
  for (const on of opt('on', 'desk,phone').split(',')) for (let run = 0; run < +opt('runs', 1); run++) {
    const open = async (/** @type {Record<string, string>} */ keep = {}) => {
      const cx = await b.newContext(VP[on]), pg = await cx.newPage(); await pg.route(/googleapis|gstatic/, (x) => x.abort()); pg.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); pg.on('dialog', (d) => d.dismiss());
      await pg.addInitScript(patch, [run + 1, true]); await pg.addInitScript(kit); await pg.addInitScript((k) => { if (!sessionStorage.getItem('put')) { sessionStorage.setItem('put', '1'); for (const x in k) localStorage.setItem(x, k[x]); } }, keep);
      const cdp = await cx.newCDPSession(pg);
      await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(2500);
      const slow = (/** @type {number} */ r) => cdp.send('Emulation.setCPUThrottlingRate', { rate: r }); await slow(cpu);
      const take = async (area, what, how, arg) => {
        if (top) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
        const r = how === 'press' ? await pg.evaluate((s) => globalThis.__do.press([...document.querySelectorAll(s)].find((e) => e.offsetParent && !e.disabled)), arg) : await pg.evaluate(([h, a]) => globalThis.__do[h](a), [how, arg]);
        let fn = ''; if (top) { const s = sums((await cdp.send('Profiler.stop')).profile, (x) => !/^\((idle|program)/.test(x[0])); fn = ['self', 'tot'].map((k) => `${k}: ${[...s[k]].sort((x, y) => y[1] - x[1]).slice(0, k === 'tot' ? top * 2 : top).map(([f, v]) => `${f} ${v.toFixed(0)}`).join(', ')}`).join('\n      '); }
        if (r) { out.push({ on, area, what, how, ...r, fn }); if (opt('json', '')) fs.writeFileSync(opt('json', ''), JSON.stringify(out)); } else console.log(`  not there: ${area}: ${what}`);
        return r;
      };
      return { cx, pg, take, slow };
    };
    const has = (pg, s) => pg.evaluate((x) => [...document.querySelectorAll(x)].some((e) => e.offsetParent && !e.disabled), s);
    if (only.includes('home')) {
      for (const k of ['quick', 'atlas', 'records', 'daily', 'multi', 'career', 'manager', 'report']) { const o = await open(); await o.take('home', k, 'press', `[data-go=${k}]`); if (await has(o.pg, '#scr-page [data-nav=home]')) await o.take('home', `${k}, back to the menu`, 'press', '#scr-page [data-nav=home]'); await o.cx.close(); }
      const o = await open(); await o.take('home', 'profile (who)', 'press', '#who button'); await o.cx.close();
    }
    if (only.includes('course')) {
      const { cx, pg, take } = await open(); await take('quick race', 'open', 'press', '[data-go=quick]'); await take('quick race', 'the list of courses', 'press', '[data-pick]');
      for (const f of await pg.evaluate(() => [...document.querySelectorAll('[data-fold]')].map((e) => e.dataset.fold))) { await take('quick race', `region ${f} opened`, 'press', `[data-fold=${f}]`); }
      await take('quick race', 'all regions open, scrolled', 'scroll'); await take('quick race', 'scrolled again', 'scroll');
      await take('quick race', 'typing "terre haute"', 'type', ['#c-find', 'terre haute']); await take('quick race', 'typing "california"', 'type', ['#c-find', 'california']);
      for (const c of ['west', 'midwest']) await take('quick race', `region ${c}`, 'press', `[data-fold=${c}]`);
      for (const c of ['mtsac', 'lavern', 'woodward', 'vcp']) { if (!await has(pg, `[data-course=${c}]`)) { await pg.evaluate(() => document.querySelector('[data-pick]')?.click()); await pg.waitForSelector('#c-find'); await take('quick race', `finding ${c}`, 'type', ['#c-find', c]); await pg.evaluate((x) => { const i = document.querySelector('#c-find'); i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })); }, c); } await take('quick race', `course ${c}`, 'press', `[data-course=${c}]`); }
      for (const [k, v] of [['div', 'colM'], ['div', 'hsG'], ['field', 'champ'], ['level', 'star'], ['rules', 'cuts'], ['role', 'watch'], ['role', 'race'], ['str', 'kicker'], ['players', '2'], ['players', '1'], ['kind', 'track'], ['kind', 'xc']]) { if (!await has(pg, `[data-k=${k}] [data-v="${v}"]`)) await take('quick race', `row ${k}`, 'press', `[data-row=${k}]`); await take('quick race', `${k}: ${v}`, 'press', `[data-k=${k}] [data-v="${v}"]`); }
      await cx.close();
    }
    if (only.includes('atlas')) {
      const { cx, take } = await open(); await take('atlas', 'open', 'press', '[data-go=atlas]'); await take('atlas', 'scrolled', 'scroll'); await take('atlas', 'scrolled again', 'scroll');
      await take('atlas', 'typing "terre haute"', 'type', ['#c-find', 'terre haute']);
      for (const c of ['mtsac', 'lavern', 'crystal']) await take('atlas', `course ${c}`, 'press', `[data-course=${c}]`); await take('atlas', 'another distance', 'press', '[data-dist]:not(.on)'); await cx.close();
    }
    /** every button of the page up, pressed; where one leads elsewhere, that page scrolled and its own pressed too, from `back` */
    const all = async (area, from, deep, skip = /^$/) => {
      let o = await from(); const list = () => o.pg.evaluate(() => { const n = new Set(), L = []; for (const e of document.querySelectorAll('#scr-page :is(button, summary), #modal:not([hidden]) button')) { if (!e.offsetParent || e.disabled) continue; const d = Object.entries(e.dataset).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${CSS.escape(v)}"]`).join(''), grp = Object.keys(e.dataset).join() + e.className.replace(/\bon\b/, ''); const s = e.id ? `#${e.id}` : d ? `${e.closest('[data-k]') && e.closest('[data-k]') !== e ? `[data-k="${e.closest('[data-k]').dataset.k}"] ` : ''}${e.tagName.toLowerCase()}${d}` : ''; if (!s || n.has(s)) continue; n.add(s); L.push([s, (e.textContent.trim().replace(/\s+/g, ' ') || e.title || s).slice(0, 34), grp]); } return L; });
      const title = () => o.pg.evaluate(() => document.querySelector('#scr-page')?.dataset.screen + (document.querySelector('#scr-page h2')?.textContent ?? '') + document.querySelectorAll('#scr-page h3')[0]?.textContent);
      await o.take(area, 'scrolled', 'scroll');
      const L = await list(), t0 = await title(), many = {}; let fresh = true;
      for (const [s, name, grp] of L) {
        if (skip.test(s) || skip.test(name) || (many[grp] = (many[grp] ?? 0) + 1) > 4) continue;
        if (!fresh) { await o.cx.close(); o = await from(); } fresh = false;
        await o.take(area, name, 'press', s);
        if (deep && (await title() !== t0 || await has(o.pg, '#modal:not([hidden]) button'))) {
          const at = `${area} > ${name}`; await o.take(at, 'scrolled', 'scroll'); const M = await list(), seen = {};
          for (const [s2, n2, g2] of M) { if (skip.test(s2) || skip.test(n2) || /data-nav|←|race|watch|x="yes"/i.test(s2 + n2) || (seen[g2] = (seen[g2] ?? 0) + 1) > 3) continue; if (await has(o.pg, s2)) await o.take(at, n2, 'press', s2); }
        }
      }
      await o.cx.close();
    };
    if (only.includes('records')) await all('records', async () => { const o = await open(); await o.pg.click('[data-go=records]'); await o.pg.waitForTimeout(1500); return o; }, true);
    if (only.includes('results')) {
      const o = await open({ 'harrier.quick': JSON.stringify({ kind: 'xc', course: 'mtsac', div: 'colM', field: 'champ', role: 'race' }) }), { pg, take, slow } = o; await slow(1);
      await pg.click('[data-go=quick]'); await pg.waitForSelector('#q-go'); await pg.click('#q-go'); const go = pg.locator('#scr-race .overlay [data-o=go]'); await go.waitFor({ timeout: 60000 }); await go.click(); await pg.waitForTimeout(6000);
      await pg.click('#h-pause'); await slow(cpu); await take('race', 'simulate to the end', 'press', '#scr-race .overlay [data-o=sim]');
      await pg.waitForFunction(() => document.querySelector('#scr-race.on .overlay [data-o=res]') || document.querySelector('#scr-page.on #res-go'), null, { timeout: 300000, polling: 300 });
      if (await has(pg, '#scr-race.on .overlay [data-o=res]')) await take('results', 'open', 'press', '#scr-race.on .overlay [data-o=res]'); await pg.waitForSelector('#scr-page.on #res-go'); await pg.waitForTimeout(3000);
      await take('results', 'scrolled', 'scroll');
      for (let n = 0; n < 40; n++) {
        const l = await pg.evaluate(() => { const e = [...document.querySelectorAll('#scr-page :is(button, summary):not([data-seen]):not([data-again]):not(#res-go):not(#res-replay):not(#res-next)')].find((x) => x.offsetParent && !x.disabled); if (!e) return ''; e.dataset.seen = '1'; document.querySelectorAll('[data-now]').forEach((x) => delete x.dataset.now); e.dataset.now = '1'; return e.textContent.trim().replace(/\s+/g, ' ').slice(0, 34) || e.id; });
        if (!l) break; await take('results', l, 'press', '[data-now]');
      }
      await take('results', 'all open, scrolled', 'scroll'); await take('results', 'replay', 'press', '#res-replay'); await pg.waitForTimeout(1500); await take('results', 'replay closed', 'press', '.replay [data-rp=close]'); await take('results', 'back to setup', 'press', '#res-go'); await o.cx.close();
    }
    for (const [area, go, start, last] of [['career', 'career', '#c-go', 'careerLast'], ['coach', 'manager', '#m-go', 'managerLast']]) {
      if (!only.includes(area)) continue;
      const o = await open(), { pg, slow, take } = o; await slow(cpu); await take(area, 'new: page', 'press', `[data-go=${go}]`); await pg.waitForSelector(start); await take(area, 'new: scrolled', 'scroll'); await take(area, 'new: started', 'press', start); await slow(1);
      const ON = ['[data-tut-x=skip]', '#modal .btn.go', '#modal button', '#trial [data-act=trial-coach]', '[data-act=train]', '[data-act=summer]', '[data-act=simmeet]', '[data-act=sim]', '.decide button:not(.on)', '#res-go', '#res-go', '#s-next', '[data-goal]', '#scr-page .btn.go', '#scr-page [data-stay]'];
      for (let i = 0, w = 0; i < 160 && w < +opt('weeks', 6); i++) { await pg.waitForTimeout(350); for (const s of ON) if (await has(pg, s)) { if (/train\]|sim\]|summer|simmeet/.test(s)) { w++; if (w === +opt('weeks', 6)) break; } await pg.evaluate((x) => [...document.querySelectorAll(x)].find((e) => e.offsetParent && !e.disabled).click(), s); break; } }
      await pg.waitForTimeout(1500); const save = await pg.evaluate(() => ({ ...localStorage })); await o.cx.close();
      await all(area, async () => { const n = await open(save); await n.take(area, 'continued from the menu', 'press', `[data-go=${last}]`); await n.pg.waitForTimeout(800); if (await has(n.pg, '[data-tut-x=skip]')) await n.pg.evaluate(() => document.querySelector('[data-tut-x=skip]').click()); return n; }, true);
    }
  }
  const worst = new Map(); for (const r of out) { const k = `${r.on} ${r.area}: ${r.what}`, bad = r.how === 'scroll' ? r.stop * 2 : Math.max(r.first, r.how === 'type' ? r.stop * 2 : r.stop), was = worst.get(k); if (!was || bad > was.bad) worst.set(k, { ...r, bad, k }); }
  console.log(`cpu ${cpu}x: first picture | longest stop | all stops over 50`);
  for (const r of [...worst.values()].sort((x, y) => y.bad - x.bad)) { const mark = r.how === 'press' ? r.first > 100 || r.stop > 100 : r.stop > 50; console.log(`${mark ? '*' : ' '} ${r.k.padEnd(76)} ${r.how === 'scroll' ? '     -' : r.first.toFixed(0).padStart(6)} ${r.stop.toFixed(0).padStart(6)} ${r.sum.toFixed(0).padStart(6)}${r.none ? '  nothing changed' : ''}`); if (top && mark) console.log(`      ${r.fn}`); }
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
