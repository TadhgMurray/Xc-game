// Every button of the results page, pressed: a race of each kind run to the end, then each row, the full tables, the replay
// (both views, slow, again, and closed by its button and by Escape), putting the time up among all players' (over a relay
// started here), copying the result, and each way on. A button it doesn't know is pressed too. A career and a
// program are started new and taken to a meet, and on until the bar under the results asks the week's question. The program then
// goes on to its next year: every meet left, on the track too (one race watched, one simulated, the rest at once), the season's
// end, the offers and the new runners. It stops with an error if
// the page threw, a replay stayed up, a button led nowhere, or no race had a replay.
//
//   node tools/results.cjs [--root .] [--w 1280 --h 800] [--only xc,track,cut,watch,daily,relay,career,coach] [--shots dir]
const path = require('path'), fs = require('fs'), os = require('os');
const { chromium } = require('playwright'), { opt, serve, patch } = require('./pagekit.cjs');

/** the ways on, pressed last: each opens this */
const AWAY = { '[data-again=same]': '#scr-race.on', '[data-again=fresh]': '#scr-race.on', '#res-go': '#scr-page.on, #scr-title.on', '#res-go2': '#scr-page.on, #scr-title.on', '#res-next': '#scr-page.on', '#res-go3': '#scr-page.on' };
const RACES = {
  xc: { quick: { kind: 'xc', course: 'vcp', div: 'hsB', field: 'inv', role: 'race' } },
  track: { quick: { kind: 'track', track: 'hayward', div: 'hsB', field: 'inv', role: 'race' } },
  cut: { quick: { kind: 'xc', course: 'vcp', div: 'hsB', field: 'inv', role: 'race', rules: 'cuts' } },
  watch: { quick: { kind: 'xc', course: 'vcp', div: 'hsB', field: 'inv', role: 'watch' } },
  daily: { daily: true },
  relay: { quick: { kind: 'track', track: 'hayward', div: 'hsB', field: 'inv', role: 'race', ev: { hs: '4x400' } } },
  career: { save: 'career' }, coach: { save: 'manager' },
};
/** what takes a career on to its next meet, over the end of a season too, most pressing first, and what starts that meet */
const ON = ['[data-tut-x=skip]', '#modal .btn.go', '#modal button', '#trial [data-act=trial-coach]', '[data-act=train-to]', '[data-act=train]', '[data-act=summer]', '[data-act=simmeet]', '.decide button:not(.on)', '[data-niggle]', '[data-rehab]:not(.on)', '#s-next', '[data-goal]', '#scr-page .btn.go', '#scr-page [data-stay]'], MEET = '[data-act=race], [data-act=watch]';
(async () => {
  const S = await serve(path.resolve(opt('root', path.join(__dirname, '..')))), shots = opt('shots', ''), data = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-'));
  const { startRelay } = await import(path.resolve(__dirname, '../server/relay.mjs')), relay = await startRelay({ port: 0, host: '127.0.0.1', data, origins: [S.url.replace(/\/$/, '')] });
  const b = await chromium.launch();
  let bad = 0, replays = 0; const pressed = new Set();
  const fault = (/** @type {string} */ m) => { bad++; console.log(`  FAULT ${m}`); };
  for (const kind of opt('only', Object.keys(RACES).join()).split(',')) {
    const cx = await b.newContext({ viewport: { width: +opt('w', 1280), height: +opt('h', 800) }, permissions: ['clipboard-write'] }), pg = await cx.newPage(), R = RACES[kind];
    pg.on('pageerror', (e) => fault(`${kind}: ${e.message}`)); pg.on('dialog', (d) => d.accept());
    await pg.addInitScript(patch, [3, !shots]);
    await pg.addInitScript(([url, q]) => { localStorage.setItem('harrier.relay', JSON.stringify(url)); if (q) localStorage.setItem('harrier.quick', JSON.stringify(q)); }, [`ws://127.0.0.1:${relay.port}/`, R.quick]);
    /** @type {Record<string, string> | null} */ let saved = null; // the career on the morning of its meet
    /** a career to its next meet, from wherever it is */
    const toMeet = async () => {
      for (let i = 0; i < 80; i++) {
        await pg.waitForTimeout(250);
        const busy = await pg.locator('[data-tut-x=skip], #modal:not([hidden]) button').first().isVisible();
        if (!busy && await pg.locator(MEET).first().isVisible()) return;
        let done = false;
        // (the page can come up between the two looks: what starts the meet is never pressed here)
        for (const s of ON) { const l = pg.locator(s).first(); if (await l.isVisible() && await l.isEnabled() && !await l.evaluate((e, m) => e.matches(m), MEET)) { await l.click(); done = true; break; } }
        // (a busy computer takes longer than that to open a career: only a page that stays without a way on is stuck)
        if (!done && await pg.waitForFunction((all) => all.some((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility() && !/** @type {HTMLButtonElement} */ (e).disabled)), [...ON, ...MEET.split(', ')], { timeout: 15000 }).then(() => true, () => false)) continue;
        if (!done) throw new Error(`stuck on the way to a meet: ${(await pg.innerText('#scr-page')).slice(0, 80)}`);
      }
      throw new Error(`no meet in 80 presses: ${(await pg.innerText('#scr-page')).replace(/\s+/g, ' ').slice(0, 160)}`);
    };
    /** the career's meet, the same one each time; first from a new save */
    const meet = async () => {
      if (saved) await pg.evaluate((x) => { localStorage.clear(); for (const k in x) localStorage.setItem(k, x[k]); }, saved);
      await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(500);
      await pg.click(`[data-go=${R.save}${saved ? 'Last' : ''}]`);
      if (!saved) await pg.click(R.save === 'career' ? '#c-go' : '#m-go');
      await toMeet(); saved ??= await pg.evaluate(() => ({ ...localStorage })); await pg.locator(MEET).first().click();
    };
    /** the program on to its next season, a race watched on its first track meets indoors and out; what it went through, counted */
    const year = async () => {
      const n = { meets: 0, track: 0, watched: 0 }, page = pg.locator('#scr-page'), on = (/** @type {string} */ s) => pg.locator(s).first();
      const now = async () => +((await page.locator('.crumbs, .tag').allInnerTexts()).join(' ').match(/season (\d+)/i)?.[1] ?? 0), from = await now() || 1;
      for (let i = 0; i < 400; i++) {
        await pg.waitForTimeout(250);
        if (await on('#modal.running').isVisible()) continue; // (a race being run: the buttons behind its card can't be pressed)
        if (await on('#scr-page [data-act=summer]').isVisible() && await now() > from) return n;
        if (await on('.mt-races').isVisible()) { // the meet's page: its races, then on
          const k = n.track++; let ran = 0;
          for (; ran < 2 && await on('[data-watch]').isVisible(); ran++) {
            const watch = !ran && k % 5 === 0; await on(watch ? '[data-watch]' : '[data-sim]').click();
            if (watch) { await finish(); n.watched++; } else await pg.waitForSelector('#scr-page.on .res-hero', { timeout: 120000 });
            await page.locator(':is(#res-go3, #res-go):visible').first().click(); await pg.locator('.mt-races').waitFor({ timeout: 60000 });
          }
          if (await on('[data-x=rest]').isVisible()) await on('[data-x=rest]').click();
          await on('[data-x=finish]').click({ timeout: 120000 }); await pg.waitForFunction(() => !document.querySelector('.mt-races'), null, { timeout: 60000 }); continue;
        }
        if (await on('#scr-page.on .res-hero').isVisible()) { n.meets++; await page.locator(':is(#res-go3, #res-go):visible').first().click(); continue; }
        let done = false;
        for (const s of [...ON.slice(0, 4), '#scr-page [data-stay]', '#sign', '[data-act=meet]', '[data-act=sim]', ...ON.slice(4)]) { const l = on(s); if (await l.isVisible() && await l.isEnabled()) { await l.click(); done = true; break; } }
        if (!done) await pg.waitForTimeout(1500);
      }
      throw new Error(`no next season in 400 presses: ${(await page.innerText()).replace(/\s+/g, ' ').slice(0, 160)}`);
    };
    /** a race to its results */
    const race = async (/** @type {number} */ seed, run = false) => {
      if (R.save) { await meet(); await finish(); return; }
      await pg.goto(S.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(500);
      if (R.daily) { await pg.click('[data-go=daily]'); await pg.click('[data-o=race]'); } else { await pg.click('[data-go=quick]'); await pg.waitForSelector('#q-go'); await pg.evaluate((n) => globalThis.__reseed(n), seed); await pg.click('#q-go'); }
      await finish(true, run);
    };
    const finish = async (card = true, run = false) => { // run: every meter of it, as a time of your own is only offered then; (run again, it goes straight to the gun)
      await pg.waitForSelector('#scr-race.on', { timeout: 60000 }); const go = pg.locator('#scr-race .overlay [data-o=go]');
      if (card) { await go.waitFor({ timeout: 60000 }); await go.click(); }
      await pg.waitForTimeout(5000); if (run) await pg.keyboard.press('Digit6'); else { const sim = pg.locator('#scr-race .overlay [data-o=sim]'); for (let i = 0; i < 60 && !await sim.isVisible(); i++) { await pg.click('#h-pause'); await sim.waitFor({ timeout: 1000 }).catch(() => {}); } await sim.click(); } // (before the gun the pause button does nothing, and a busy machine takes longer to get there)
      await pg.waitForFunction(() => { /** @type {HTMLElement | null} */ (document.querySelector('#scr-race.on .overlay [data-o=res]'))?.click(); return document.querySelector('#scr-page.on #res-go'); }, null, { timeout: 240000, polling: 500 }); await pg.waitForTimeout(2500);
    };
    const replay = async () => {
      const R = '.replay [data-rp=', up = () => pg.locator('.replay').count(), pic = (/** @type {string} */ k) => (shots ? pg.screenshot({ path: path.join(shots, `replay-${kind}-${k}.png`) }) : null);
      await pg.click('#res-replay'); await pg.waitForSelector('.replay'); await pg.waitForTimeout(2500); await pic('behind');
      for (const k of ['view', 'slow', 'again', 'view']) { await pg.click(`${R}${k}]`); pressed.add(`replay ${k}`); await pg.waitForTimeout(1500); if (k === 'slow') await pic('side'); }
      await pg.click(`${R}close]`); await pg.waitForTimeout(400); if (await up()) fault(`${kind}: ← Results left the replay up`);
      await pg.click('#res-replay'); await pg.waitForTimeout(1500); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); if (await up()) fault(`${kind}: Escape left the replay up`);
      if (!await pg.locator('#scr-page.on #res-go').count()) fault(`${kind}: no results after the replay`);
      replays++;
    };
    /** Share: its panel over the page, the picture drawn, each button of it, and away again */
    const share = async () => {
      const B = '.modal.share [data-sh=', up = () => pg.locator('.modal.share').count(), drawn = () => pg.waitForSelector(`.modal.share canvas`, { timeout: 60000 });
      await pg.click('#res-share'); await drawn(); if (shots) await pg.screenshot({ path: path.join(shots, `share-${kind}.png`) });
      const wide = await pg.locator('.modal.share canvas').evaluate((c) => c.width > c.height); await pg.click(`${B}tall]`);
      await pg.waitForFunction((w) => { const c = document.querySelector('.modal.share canvas'); return c && (c.width > c.height) !== w; }, wide, { timeout: 60000 });
      const got = pg.waitForEvent('download', { timeout: 30000 }); await pg.click(`${B}save]`); await (await got).delete(); await pg.click(`${B}copy]`);
      await pg.click(`${B}close]`); if (await up()) fault(`${kind}: Close left the share panel up`);
      await pg.click('#res-share'); await pg.waitForSelector('.modal.share'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(200); if (await up()) fault(`${kind}: Escape left the share panel up`);
      if (!await pg.locator('#scr-page.on #res-go').count()) fault(`${kind}: no results after sharing`);
    };
    try {
      await race(3, kind === 'xc'); let n = 0;
      const nameOf = (/** @type {import('playwright').ElementHandle} */ l) => l.evaluate((e) => e.id || (e.dataset.again ? `again ${e.dataset.again}` : (e.querySelector('b') ?? e).textContent.replace(/\s+/g, ' ').trim().slice(0, 30)));
      // everything that stays on the page: what's pressed is marked, as a table opened or an answer given takes its button away
      for (; n < 60; n++) {
        const l = await pg.locator(`#scr-page :is(button, summary):not([data-seen])${Object.keys(AWAY).map((s) => `:not(${s})`).join('')}:visible`).first().elementHandle({ timeout: 1000 }).catch(() => null);
        if (!l) break;
        const name = await nameOf(l); await l.evaluate((e) => { e.dataset.seen = '1'; });
        if (await l.isDisabled()) continue;
        if (name === 'Put it up') await pg.fill('#mk-name', 'Ana Ortiz');
        if (name === 'res-replay') await replay(); else if (name === 'res-share') await share(); else await l.click({ timeout: 5000 });
        pressed.add(name); await pg.waitForTimeout(250);
        // (the server runs the race again before it lists the time)
        if (name === 'Put it up' && !await pg.waitForFunction(() => /of all players\b.*\.$/.test(document.querySelector('#res-mark')?.textContent ?? ''), null, { timeout: 90000 }).then(() => true, () => false)) fault(`${kind}: the time wasn't listed: ${await pg.textContent('#res-mark')}`);
        if (!await pg.locator('#scr-page.on .res-hero').count()) { fault(`${kind}: "${name}" left the results`); await race(3); }
      }
      if (shots) await pg.screenshot({ path: path.join(shots, `results-${kind}.png`), fullPage: true });
      // the ways on
      const ways = []; for (const s of Object.keys(AWAY)) if (await pg.locator(`#scr-page ${s}`).first().isVisible()) ways.push(s); // (#res-go2: on a phone)
      for (const s of ways) {
        const l = await pg.waitForSelector(`#scr-page ${s}`), name = await nameOf(l); await l.click(); pressed.add(name);
        const there = await pg.waitForFunction((to) => document.querySelector(to) && !document.querySelector('#scr-page.on .res-hero'), AWAY[s], { timeout: 60000 }).then(() => true, () => false);
        if (!there) fault(`${kind}: "${name}" led nowhere`);
        if (s === ways.at(-1)) break;
        if (/^#res/.test(s)) await race(3); else await finish(!/same/.test(s));
      }
      // a career's bar asks the week's question, some weeks: on from meet to meet until it has
      for (let i = 0, asked = false; R.save && !asked; i++) {
        if (i === 14) { fault(`${kind}: no question in the bar in ${i} meets`); break; }
        await toMeet(); await pg.locator('[data-act=sim]').first().click(); await pg.waitForSelector('#scr-page.on .res-hero', { timeout: 120000 }); await pg.waitForTimeout(500);
        const q = pg.locator('.foot-ask button').first(); asked = await q.count() > 0;
        if (asked) {
          const open = pg.locator('#res-ask'); if (await open.isVisible()) { await open.click(); pressed.add('res-ask'); }
          if (shots) await pg.screenshot({ path: path.join(shots, `results-${kind}-question.png`) });
          await q.click(); pressed.add('a question'); await pg.waitForTimeout(400);
          if (!await pg.locator(':is(#res-next, #res-go3, #res-go):visible').count()) fault(`${kind}: no way on after the question`);
        }
        await pg.locator('#scr-page :is(#res-go3, #res-go):visible').first().click(); await pg.waitForTimeout(500);
      }
      if (kind === 'coach') { const y = await year(); console.log(`coach: on to the next season, ${y.meets} more meets, ${y.track} on the track, ${y.watched} of their races watched`); if (!y.track || !y.watched) fault('coach: no track meet in the year'); }
      console.log(`${kind}: ${n} on the page, ${ways.length} ways on`);
    } catch (e) { if (shots) await pg.screenshot({ path: path.join(shots, `fault-${kind}.png`) }); fault(`${kind}: ${/** @type {Error} */ (e).message.split('\n').slice(0, 3).join(' ')}`); }
    await cx.close();
  }
  if (!replays) fault('no race had a replay');
  if (opt('only', 'xc').includes('xc') && !pressed.has('Put it up')) fault('no time was offered for the boards');
  console.log(`pressed: ${[...pressed].join(', ')}`); console.log(bad ? `${bad} faults` : 'no faults');
  await b.close(); S.close(); await relay.close(); fs.rmSync(data, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
