// The behind view's picture drawn by the page and by the view worker, from the same start and at the same places: how many pixels differ.
//
//   node tools/viewstill.cjs [--root .] [--course mtsac] [--at gun,300,5735] [--size 1365x768] [--rnd 0.37] [--ways page,worker] [--out dir]
//
// at: meters run, in order; gun: the race's clock at 0. ways page,page: how much two runs of one differ (nothing, if all is held).
// Two things are held that the worker would otherwise change, as runners' looks and the grain hang on them: Math.random gives rnd from Start on,
// and each runner's id is their number. The last few columns can differ at a width that isn't a multiple of 3. --out keeps the pictures.
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { serve, opt } = require('./pagekit.cjs');
const root = path.resolve(opt('root', path.join(__dirname, '..'))), course = opt('course', 'mtsac'), at = opt('at', 'gun,300').split(','), rnd = +opt('rnd', 0.37);
const [W, H] = opt('size', '1365x768').split('x').map(Number), out = opt('out', ''), ways = opt('ways', 'page,worker').split(',');
const src = fs.readFileSync(path.join(__dirname, 'perf.cjs'), 'utf8'), from = src.indexOf('function patch(seed)');
const patch = eval('(' + src.slice(from, src.indexOf('\n}\n', from) + 2) + ')');
const HAND = 'this.hand = viewHand(', OPEN = /standIn\(m\.page,.*\n/;

/** @param {any} b @param {string} url @param {string} way @returns {Promise<Buffer[]>} a picture for each place */
async function shots(b, url, way) {
  const p = await b.newPage({ viewport: { width: W, height: H } });
  p.on('pageerror', (e) => console.log('page error', e.message));
  await p.route('**/raceScreen.js*', async (r) => {
    const x = await r.fetch(), t = await x.text();
    if (!t.includes(HAND)) throw new Error('raceScreen.js makes its hand another way now: tools/viewstill.cjs HAND');
    await r.fulfill({ response: x, body: t.replace(HAND, `this.race.runners.forEach((r, i) => { r.ath.id = 't' + i; }); ${HAND}`) });
  });
  // the menu's random numbers held too, and a GPU claimed, there and here: without one the picture is drawn another way
  await p.addInitScript(patch, 1);
  await p.route('**/viewWorker.js*', async (r) => {
    const x = await r.fetch(), t = await x.text();
    if (!OPEN.test(t)) throw new Error('viewWorker.js opens another way now: tools/viewstill.cjs OPEN');
    await r.fulfill({ response: x, body: t.replace(OPEN, (m) => `${m}(${patch})(1); Math.random = () => ${rnd};\n`) });
  });
  await p.addInitScript((c) => { localStorage.setItem('harrier.viewPick', '"chase"'); localStorage.setItem('harrier.quick', JSON.stringify({ kind: 'xc', course: c, div: 'colM', field: 'champ' })); }, course);
  await p.goto(`${url}?film&worker${way === 'worker' ? '&viewworker=1' : ''}`);
  await p.click('#menu [data-go=quick]'); await p.waitForSelector('#q-go');
  await p.evaluate((x) => { Math.random = () => x; document.querySelector('#q-go').click(); }, rnd);
  await p.waitForSelector('[data-o=go]', { timeout: 60000 });
  await p.addStyleTag({ content: '.overlay{display:none!important}' }); // (not pressed: that alone can move the race on)
  const hand = await p.evaluate(async () => {
    const s = globalThis.__film.screen;
    for (let i = 0; i < 4000 && !s.state.warm; i++) { s.draw(0); await new Promise((r) => { setTimeout(r, 16); }); }
    return !!s.hand;
  });
  if (hand !== (way === 'worker')) throw new Error(`the ${way} was to draw it, and doesn't`);
  const got = [];
  for (const a of at) {
    await p.evaluate(async (to) => {
      const s = globalThis.__film.screen, P = s.race.player, nap = () => new Promise((r) => { setTimeout(r, 8); });
      s.state.speed = 1; s.state.autoSlowed = true;
      if (to !== null) {
        while (P.s < to && !P.done) { s.filmStep(0.1, true); await s.hand?.settled(); }
        for (let k = 0; k < 90; k++) { s.filmStep(1 / 60); await s.hand?.settled(); await nap(); }
      }
      for (let k = 0; k < 100; k++) { s.draw(0); await s.hand?.settled(); await nap(); } // (what is made a piece a frame, made)
    }, a === 'gun' ? null : +a);
    got.push(await p.screenshot());
  }
  await p.close();
  return got;
}
(async () => {
  const S = await serve(root), b = await chromium.launch(), [one, two] = [await shots(b, S.url, ways[0]), await shots(b, S.url, ways[1])], p = await b.newPage();
  for (let i = 0; i < at.length; i++) {
    const d = await p.evaluate(async (two64) => {
      const [x, y] = await Promise.all(two64.map(async (s) => {
        const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob()), c = new OffscreenCanvas(im.width, im.height).getContext('2d');
        c.drawImage(im, 0, 0); return c.getImageData(0, 0, im.width, im.height);
      }));
      let n = 0, most = 0; const box = [1e9, 1e9, -1, -1];
      for (let k = 0; k < x.data.length; k += 4) {
        const m = Math.max(...[0, 1, 2].map((c) => Math.abs(x.data[k + c] - y.data[k + c]))), u = (k / 4) % x.width, v = Math.floor(k / 4 / x.width);
        if (m) { n++; most = Math.max(most, m); box[0] = Math.min(box[0], u); box[1] = Math.min(box[1], v); box[2] = Math.max(box[2], u); box[3] = Math.max(box[3], v); }
      }
      return n ? `${n} px differ, by ${most} of 255 at most, within ${box.join(' ')}` : '0 px differ';
    }, [one[i], two[i]].map((z) => z.toString('base64')));
    console.log(`${course} ${W}x${H} at ${at[i]}: ${d}`);
    if (out) { fs.mkdirSync(out, { recursive: true }); [one, two].forEach((z, k) => { fs.writeFileSync(path.join(out, `${course}-${at[i]}-${k ? 'b' : 'a'}-${ways[k]}.png`), z[i]); }); }
  }
  await b.close(); S.close();
})().catch((e) => { console.error(e); process.exit(1); });
