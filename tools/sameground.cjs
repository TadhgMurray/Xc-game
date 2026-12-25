// Is the ground a race is given the same whichever way it was come to? node tools/sameground.cjs ROOT COURSE PICK...: a race begun
// through the page PICK ms after its course is picked: the ground's tint (GroundGL.photoTint), and a hash of the meshes sent to
// the GPU, to compare between waits and between checkouts (the race's own draws seeded).
const root = process.argv[2], course = process.argv[3], picks = process.argv.slice(4).map(Number);
const { serve, patch, find } = require('./pagekit.cjs'), { chromium } = require('playwright');
(async () => {
  const s = await serve(root), b = await chromium.launch();
  await Promise.all(picks.map(async (pick) => {
    const pg = await (await b.newContext({ viewport: { width: 844, height: 390 } })).newPage(); pg.on('pageerror', (e) => console.log('ERR', e.message));
    await pg.route(/googleapis|gstatic/, (x) => x.abort());
    await pg.addInitScript(patch, [1, true]);
    await pg.addInitScript(() => {
      for (const [k, x] of Object.entries({ viewPick: 'chase', view: 'chase', quick: { kind: 'xc', course: 'none', div: 'hsB', field: 'inv' } })) localStorage.setItem(`harrier.${k}`, JSON.stringify(x));
      const G = WebGL2RenderingContext.prototype, H = (globalThis.__H = { buf: [], tex: [] }), f = G.bufferData, on = () => globalThis.__on && !performance.getEntriesByName('harrier-warm').length;
      const h = (d) => { const u = new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength); let a = 2166136261; for (let i = 0; i < u.length; i++) a = Math.imul(a ^ u[i], 16777619); return `${u.length}:${(a >>> 0).toString(16)}`; };
      G.bufferData = function (t, d, ...r) { if (on() && d && typeof d === 'object' && d.byteLength > 20000) H.buf.push(h(d)); return f.call(this, t, d, ...r); };
      const ts = G.texSubImage2D; G.texSubImage2D = function (...v) { const d = v.at(-1); if (on() && ArrayBuffer.isView(d) && d.byteLength > 20000) H.tex.push(h(d)); return ts.apply(this, v); };
    });
    await pg.goto(s.url); await pg.waitForSelector('[data-go=quick]'); await pg.waitForTimeout(600);
    await pg.evaluate(async () => { const { GroundGL } = await import('/js/render/chaseGL.js'), P = GroundGL.prototype, o = P.photoTintSteps; globalThis.__t = [];
      P.photoTintSteps = function* () { const r = yield* o.call(this); globalThis.__t.push((this.gl ? 'race ' : 'early ') + r.map((x) => x.toFixed(9)).join(' ')); return r; }; });
    await pg.click('[data-go=quick]'); await find(pg, course); await pg.click(`[data-course=${course}]`); await pg.waitForTimeout(1 + pick);
    await pg.evaluate(() => { globalThis.__on = 1; globalThis.__reseed(5); document.querySelector('#q-go').click(); });  await pg.click('#scr-race [data-o=go]');
    await pg.waitForFunction(() => performance.getEntriesByName('harrier-warm').length, null, { timeout: 60000 });
    const r = await pg.evaluate(() => ({ t: globalThis.__t, b: globalThis.__H.buf.sort(), x: globalThis.__H.tex.sort() }));
    if (process.env.LIST) console.log(pick, r.b.join(' '));
    const id = (l) => require('crypto').createHash('sha1').update(l.join()).digest('hex').slice(0, 10);
    console.log(course, 'pick', pick, '| tint', [...new Set(r.t)].join(' ; '), '|', r.b.length, 'buffers', id(r.b), '|', r.x.length, 'textures', id(r.x));
  }));
  await b.close(); s.close();
})();
