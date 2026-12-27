// The stills on the field events trial page, from the trial itself: node tools/fieldstills.cjs
const { chromium } = require('playwright'), { serve } = require('./pagekit.cjs'), fs = require('fs'), path = require('path'), OUT = path.join(__dirname, '../trial/field/stills/'); fs.mkdirSync(OUT, { recursive: true });
const L = [
  ['long', 'long-empty', '1', 'The long jump: runway, board and pit, in front of the home stand', { empty: true, at: 's.gap<3' }], ['long', 'long-run', 's.gap<10.3', 'The run-up'], ['long', 'long-takeoff', "s.phase=='hold'&&s.since>.34", 'Holding for the angle. Green means let go'], ['long', 'long-flight', "s.phase=='fly'&&s.since>.4", 'In the air'], ['long', 'long-reach', "s.phase=='fly'&&s.since>.82", 'Legs out for the sand'], ['long', 'long-landing', "s.phase=='sand'&&s.since>.16", 'Landing. The white flag means it counts'],
  ['high', 'high-empty', '1', 'The high jump: the fan, the bar and the mat', { empty: true, at: 's.s<.1' }], ['high', 'high-curve', 's.s<4.2', 'Leaning into the curve'], ['high', 'high-over', "s.phase=='fly'&&s.air>.48", 'Over the bar'], ['high', 'high-snap', "s.phase=='fly'&&s.air>.62", 'Let go, and the legs snap clear'],
  ['discus', 'discus-empty', '1', 'The ring and the cage, and the lines out to 80 m', { empty: true, at: 's.a>-9' }], ['discus', 'discus-turn', 's.a>-5.1', 'Turning. The dashes show where it would go'], ['discus', 'discus-release', "s.phase!='run'&&s.since>.09", 'The release'], ['discus', 'discus-landing', "s.phase=='down'&&s.since>.5", 'Where it came down'],
];
(async () => {
  const S = await serve(path.join(__dirname, '..')), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 690 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); let last = null;
  for (const [ev, name, when, , o = {}] of L) {
    await p.goto(S.url + 'trial/field/index.html'); await p.evaluate((e) => { trial.opts.ev = e; trial.opts.level = 2; trial.opts.sex = e === 'high' ? 'F' : 'M'; }, ev); await p.click('#start'); await p.waitForSelector('#panel:not([hidden])'); await p.locator('.pick').nth(1).click(); await p.click('#panel .go');
    const url = await p.evaluate(([when, o]) => {
      const T = trial, sc = T.G.sc, st = sc.step.bind(sc), f = new Function('s', 'return ' + (o.at ?? when)); sc.step = () => {}; let tap = false, on = false; for (let i = 0; i < 4000 && !f(sc); i++) { const L = sc.lane(); if (L && !o.empty) { if (L.tap != null && !tap && L.tap <= 0.001) { sc.press(); tap = true; } else if (!L.held && !on && L.tap == null && L.hold[0] <= 0.001) on = sc.press(); else if (L.held && L.hold[0] + L.hold[1] <= 0.001) sc.release(); } st(1 / 120); }
      if (o.empty) { const P = T.S.person.bind(T.S); T.S.person = (po, at, who, x) => (who === sc.me ? null : P(po, at, who, x)); } T.S.fit(); if (o.empty && sc.aim) sc.aim = () => {}; for (let i = 0; i < 60; i++) sc.draw(T.S); T.S.flash = []; T.S.shake = 0; T.S.end(); return T.S.cv.toDataURL();
    }, [when, o]); fs.writeFileSync(`${OUT}${name}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(name);
  }
  await b.close(); fs.writeFileSync(path.join(OUT, 'list.js'), `export const STILLS = ${JSON.stringify(L.map(([, n, , t]) => [n, t]), null, 1)};\n`); process.exit();
})();
