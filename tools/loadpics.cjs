// The loading screen's picture of each track (js/ui/loadCard.js): the field on its line, from behind.
//   NODE_PATH=$(npm root -g) node tools/loadpics.cjs [id,id]      img/load/<id>.webp, 960 x 600; without ids, those missing
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { serve } = require('./pagekit.cjs');
const root = path.join(__dirname, '..'), dir = path.join(root, 'img/load');
(async () => {
  const { TRACKS } = await import('../js/data/courses.js'), ids = process.argv[2]?.split(',') ?? TRACKS.map((c) => c.id).filter((c) => !fs.existsSync(path.join(dir, `${c}.webp`)));
  fs.mkdirSync(dir, { recursive: true });
  const S = await serve(root), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 960, height: 600 } });
  await p.route(/\/api\/|google/, (x) => x.abort()); await p.addInitScript(() => localStorage.setItem('harrier.nocount', 'true'));
  for (const id of ids) {
    await p.goto(S.url); await p.waitForSelector('[data-go=quick]');
    await p.evaluate(async (track) => {
      const at = (f) => import(new URL(f, document.baseURI).href), [Q, { RNG }, { Scene }, { showView }] = await Promise.all(['js/ui/quick.js', 'js/util.js', 'js/render/scene.js', 'js/render/viewOpts.js'].map(at));
      const race = Q.soloRace(new RNG(7), Q.quickState({ kind: 'track', track, div: 'colM', ev: { college: 1500 }, hour: 'day', wx: 'clear' }, {}));
      document.body.innerHTML = '<canvas id="zz" style="position:fixed;inset:0;width:100vw;height:100vh"></canvas>';
      const s = window.sc = new Scene(document.querySelector('#zz'), { noPrewarm: true }); s.drawLabels = () => {};
      for (const r of race.runners) r.isPlayer = false; // (no ring, no tag)
      s.follow = race.runners.find((r) => r === race.player) ?? race.runners[0]; s.setRace(race); showView(s, 'chase');
    }, id);
    await p.waitForFunction(() => { const t = performance.now(); let w; while (!(w = window.sc.warmUp()) && performance.now() - t < 200); return w; }, null, { timeout: 60000, polling: 20 });
    await p.evaluate(() => { for (let i = 0; i < 6; i++) window.sc.frame(0.03); }); await p.waitForTimeout(400);
    const png = await p.evaluate(() => { for (let i = 0; i < 3; i++) window.sc.frame(0.03); const c = document.createElement('canvas'); c.width = 960; c.height = 600; c.getContext('2d').drawImage(document.querySelector('#zz'), 0, 0, 960, 600); return c.toDataURL('image/webp', 0.8); });
    fs.writeFileSync(path.join(dir, `${id}.webp`), Buffer.from(png.split(',')[1], 'base64')); console.log(id);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
