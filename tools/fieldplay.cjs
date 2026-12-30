// Plays the field events in a browser, as a person would: picks the event on the setup page, presses at the moments the strip shows, and says
// what each try came to and what each frame took. For looking at them, and for tests/field.test.js's numbers on a real page.
//
//   node tools/fieldplay.cjs [--root .] [--ev long,discus] [--on desk|phone] [--in] [--div hsB] [--push 1] [--miss 0.02] [--cpu 1] [--pics dir] [--tries 2]
//
// --whole: right through to the results, a multi too. --miss: how far off each press is, seconds; --pics: a picture every fifth of a second of the first try; --in: at an indoor track.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { opt, serve } = require('./pagekit.cjs');
const CODE = { long: 15003, triple: 15004, high: 15001, vault: 15002, shot: 15011, discus: 15012, hammer: 15013, weight: 15014, javelin: 15015, pent: 15021, hepi: 15022, hep: 15023, dec: 15024, peno: 15025 };
const VP = { desk: { viewport: { width: 1280, height: 720 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, side: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } };
/** in the page: a hand on the button */
async function hand([miss, stepped]) {
  const { FieldPlay } = await import('/js/ui/fieldPlay.js'), old = FieldPlay.prototype.frame; globalThis.__f = { slow: stepped };
  let off = 0, seen = null;
  FieldPlay.prototype.frame = function frame(now) {
    globalThis.__f.P = this; const { act } = this;
    if (this.playing && act && !this.paused) {
      const L = act.lane(), d = L?.due?.[0], t = performance.now(); if (act.phase === 'run' && t - (this.tapped ?? 0) > 130) { this.tapped = t; act.untap(this.side); this.side = Number(!this.side); act.tap(this.side); }
      if (d && seen !== d.text + act.t0) { seen = d.text + act.t0; off = (Math.random() * 2 - 1) * miss; }
      if (d && d.t + off <= 0.009) { if (d.k === 'go') { act.release(); this.down = false; } else { act.press(); this.down = true; if (d.k === 'tap') { act.release(); this.down = false; } } seen = null; }
    }
    return old.call(this, now);
  };
}
(async () => {
  const S = await serve(path.resolve(opt('root', path.join(__dirname, '..')))), b = await chromium.launch(), on = opt('on', 'desk'), pics = opt('pics', ''), indoor = process.argv.includes('--in');
  for (const ev of opt('ev', Object.keys(CODE).slice(0, 9).join(',')).split(',')) {
    const cx = await b.newContext(VP[on]), pg = await cx.newPage(); pg.on('pageerror', (e) => console.log('PAGE ERROR', ev, e.message)); pg.on('console', (m) => { if (/warn|error/.test(m.type()) && !/WebGL|GPU|net::/.test(m.text())) console.log('CONSOLE', ev, m.text().slice(0, 300)); });
    await pg.route(/googleapis|gstatic/, (x) => x.abort());
    await pg.addInitScript((o) => { localStorage.setItem('harrier.field', JSON.stringify(o)); localStorage.setItem('harrier.fieldpush', String(o.push)); }, { ev: CODE[ev], track: opt('track', indoor ? 'armory' : 'hayward'), div: opt('div', ev === 'hammer' || ev === 'weight' ? 'colM' : 'hsB'), field: 'inv', level: 'star', name: 'Jordan Reyes', push: +opt('push', 1) });
    await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); const cdp = await cx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
    await pg.evaluate(hand, [+opt('miss', 0), !!pics]); await pg.click('[data-go=quick]'); await pg.click('[data-v=field]'); await pg.waitForSelector('[data-k=ev]', { state: 'attached' }); let n = 0; const shot = async (k) => { if (pics) { fs.mkdirSync(pics, { recursive: true }); await pg.screenshot({ path: path.join(pics, `${ev}-${String(n++).padStart(2, '0')}-${k}.png`) }); } };
    if (ev === opt('ev', 'long').split(',')[0]) { await pg.waitForTimeout(500); await shot('setup'); } const t0 = Date.now(); await pg.click('#q-go'); await pg.waitForSelector('.fld-card .btn.go', { timeout: 60000 }); console.log(`${ev}: ready in ${Date.now() - t0} ms`); await pg.waitForTimeout(200); await shot('card');
    if (process.argv.includes('--whole')) {
      for (let i = 0, last = '', ran = 0; i < 9000; i++) {
        // (a multi's runs: the sprints run by a rival's hand on your button, the longer ones run out from the pause)
        const run = await pg.evaluate(async (go) => { const vis = (e) => e && e.offsetParent, q = (s) => [...document.querySelectorAll(s)].find(vis), { live } = await import('/js/ui/sprintScreen.js'); if (live.view) { const v = live.view; if (v.state === 'sheet') { q('.overlay [data-o=go]')?.click(); return 'sprint'; } if (v.state === 'race' && !v.botted) { v.botted = true; v.race.auto(); } return 'on'; }
          const rs = document.querySelector('#scr-race .race-cv'), up = q('.overlay'); if (vis(rs) && !up && !q('.fld')) { q('#h-pause')?.click(); return 'pause'; } const s = q('.overlay [data-o=sim]') ?? q('.overlay [data-o=go]') ?? q('.overlay [data-o=res]') ?? q('#r-cont') ?? [...document.querySelectorAll('#scr-page button, .res-foot button')].find((b) => vis(b) && b.textContent.trim() === 'Continue'); if (s && go) { s.click(); return s.textContent; } return ''; }, true);
        if (run && run !== 'on') { console.log(`  run: ${run}`); await shot('run'); } if (run) { if (run === 'on' && ++ran % 12 === 0) await shot('running'); await pg.waitForTimeout(400); continue; }
        const r = await pg.evaluate(() => { const vis = (e) => e && e.offsetParent, q = (s) => [...document.querySelectorAll(s)].find(vis); if (q('.res-hero')) return { over: document.querySelector('#scr-page').innerText }; const st = q('[data-alt=start]') ?? q('.fld-card [data-c]') ?? q('.fld-card [data-go]'), t = q('.fld-card')?.innerText ?? ''; if (!st || globalThis.__f.P.playing) return {}; st.click(); return { t }; });
        if (r.over) { console.log(r.over); await shot('results'); break; } if (r.t && r.t !== last) { last = r.t; console.log(`  > ${r.t.replace(/\n+/g, ' | ').slice(0, 260)}`); if (i % 7 === 0) await shot('mid'); } await pg.waitForTimeout(60);
      }
      const rec = await pg.evaluate(() => Object.keys(localStorage).filter((k) => /harrier/.test(k)).map((k) => `${k}:${(localStorage[k] ?? '').length}`)); console.log(rec.join(' ')); await cx.close(); continue;
    }
    if (opt('tries', '2') !== '0') for (let k = 0; k < +opt('tries', 2); k++) {
      if (k === 1) { await pg.click('[data-alt=start]'); } if (k) { await pg.waitForSelector('.fld-card [data-go]', { timeout: 60000 }); await shot('turn'); } await pg.click('.fld-card [data-go]');
      for (let i = 0; i < 120; i++) { await pg.waitForTimeout(k || !pics ? 100 : 200); const st = await pg.evaluate(() => ({ p: globalThis.__f.P.playing, r: globalThis.__f.P.act.result })); if (!k) await shot('go'); if (!st.p) break; }
      await pg.waitForTimeout(60); console.log(`  ${await pg.evaluate(() => document.querySelector('.said')?.textContent ?? '')} ${JSON.stringify(await pg.evaluate(() => globalThis.__f.P.act.result))}`);
    }
    const cost = await pg.evaluate(() => { const c = [...globalThis.__f.P.cost].sort((x, y) => x - y); return [c[c.length >> 1], c[Math.floor(c.length * 0.98)], c.at(-1)]; }); console.log(`  frames: ${cost.map((x) => x?.toFixed(1)).join(' / ')} ms (middle, 98%, worst)`); await cx.close();
  }
  await b.close(); S.close?.(); process.exit(0);
})();
