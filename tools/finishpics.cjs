// The finish of every course as a shared result's picture has it behind the bib, for where the race's own can't be had: the link's preview, which
// the server draws (server/sharePic.mjs), and a browser that couldn't draw it. A small PNG a course, at the size of the game's own pixels, and
// where its arch stands (arch.json). Nobody's race: a made-up runner, dry, no names.
//   node tools/finishpics.cjs            the ones there are none of        node tools/finishpics.cjs vcp,holmdel    these, again
//   node tools/finishpics.cjs all        every one, again (about 20 minutes; each old one stays till its new one is drawn)
// Add --to <folder> to draw into another folder. It ends by saying which could not be drawn, if any, and then not with 0.
const { chromium } = require('playwright'), { serve } = require('./pagekit.cjs'), path = require('path'), fs = require('fs'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..'), TO = process.argv.indexOf('--to'), OUT = TO > 0 ? path.resolve(process.argv[TO + 1]) : path.join(ROOT, 'img/finish'), ART = 3, W = 1200, H = 630;
/** the course whose finish stands for any: a race of the day not over, and a course with no picture yet */ const ANY = 'griak';

/** the colors of a picture, 256 at most, and which each pixel is: the box with the most in it is cut in two till there are enough */
function palette(px) {
  const count = new Map();
  for (let i = 0; i < px.length; i += 3) { const k = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; count.set(k, (count.get(k) ?? 0) + 1); }
  const box = (L) => { let at = 0, r = -1; for (const s of [16, 8, 0]) { let a = 255, b = 0; for (const [k] of L) { const v = (k >> s) & 255; if (v < a) a = v; if (v > b) b = v; } if (b - a > r) { r = b - a; at = s; } } return { L, at, r, w: r * Math.sqrt(L.reduce((n, [, c]) => n + c, 0)) }; };
  const B = [box([...count])];
  while (B.length < 256) {
    B.sort((a, b) => b.w - a.w); if (B[0].r <= 0) break;
    const { L, at } = B.shift(); L.sort((p, q) => ((p[0] >> at) & 255) - ((q[0] >> at) & 255));
    const all = L.reduce((n, [, c]) => n + c, 0); let n = 0, k = 0; while (k < L.length - 1 && n < all / 2) n += L[k++][1];
    B.push(box(L.slice(0, Math.max(1, k))), box(L.slice(Math.max(1, k))));
  }
  const pal = Buffer.alloc(B.length * 3), of = new Map();
  B.forEach(({ L }, i) => { const n = L.reduce((a, [, c]) => a + c, 0); [16, 8, 0].forEach((s, j) => { pal[i * 3 + j] = Math.round(L.reduce((a, [k, c]) => a + ((k >> s) & 255) * c, 0) / n); }); for (const [k] of L) of.set(k, i); });
  const at = Buffer.alloc(px.length / 3);
  for (let i = 0; i < at.length; i++) at[i] = of.get((px[i * 3] << 16) | (px[i * 3 + 1] << 8) | px[i * 3 + 2]);
  return { pal, at };
}
(async () => {
  const { chunk } = await import('../server/sharePic.mjs'), { COURSES, TRACKS } = await import('../js/data/courses.js'), arches = fs.existsSync(`${OUT}/arch.json`) ? JSON.parse(fs.readFileSync(`${OUT}/arch.json`, 'utf8')) : {};
  fs.mkdirSync(OUT, { recursive: true });
  const every = [...COURSES, ...TRACKS].map((c) => c.id), asked = TO === 2 ? undefined : process.argv[2];
  const ids = asked === 'all' ? every : asked?.split(',') ?? every.filter((id) => !fs.existsSync(`${OUT}/${id}.png`)), none = /** @type {string[]} */ ([]);
  const S = await serve(ROOT);
  let b = /** @type {any} */ (null), pg = /** @type {any} */ (null);
  for (const [i, id] of ids.entries()) {
    if (i % 12 === 0 || !b.isConnected() || pg.isClosed()) { // (a browser afresh now and then: it keeps some of every course)
      await b?.close().catch(() => {}); b = await chromium.launch(); pg = await (await b.newContext({ viewport: { width: W, height: H } })).newPage();
      pg.on('pageerror', (e) => { console.log('ERR', e.message); });
      await pg.goto(`${S.url}?film`); await pg.waitForSelector('[data-go=quick]');
    }
    const r = await pg.evaluate(async ([id, W, H, ART]) => {
      const [{ soloRace }, { RNG }, { FinishCamera }, { courseById, DIVISIONS }, { WIDE }] = await Promise.all(['ui/quick', 'util', 'ui/finishPic', 'data/courses', 'game/shareCard'].map((m) => import(`/js/${m}.js`)));
      const c = courseById(id), seed = [...id].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7), div = ['hsB', 'hsG'][seed % 2]; let n = seed;
      Math.random = () => { n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff; return n / 0x7fffffff; };
      const race = soloRace(new RNG(seed), { kind: c.track ? 'track' : 'xc', course: c.id, track: c.id, ev: { [DIVISIONS[div].tier]: c.indoor ? 3000 : 5000 }, div, field: 'inv', role: 'race', level: 'star', str: 'allround', name: 'A Runner', players: 1, mp: {} });
      race.weather = null;
      const P = race.runners[seed % race.runners.length]; // (alone: it may stand for a race that was won, or for the last one home)
      race.runners.forEach((q, i) => { q.time = q === P ? 900 : 1500 + i; q.place = q === P ? 1 : i + 2; q.done = true; q.l = race.track.widthAt(race.D - 10) * 0.5; });
      const cam = new FinishCamera(race, P, null), p = await cam.take({ ...WIDE }); if (!p) return null;
      const cv = document.createElement('canvas'), w = W / ART, h = H / ART; cv.width = W; cv.height = H;
      const x = cv.getContext('2d'); x.drawImage(p.im, 0, 0); cam.close();
      const d = x.getImageData(0, 0, W, H).data, edge = [0, 0, 0]; // (the game's pixels are three across, from wherever the first one starts)
      for (let i = 1; i < W; i++) for (let j = 0; j < H; j += 7) { const o = (j * W + i) * 4; if (d[o] !== d[o - 4] || d[o + 1] !== d[o - 3]) edge[i % ART]++; }
      const at = (edge.indexOf(Math.max(...edge)) + 1) % ART, out = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = ((j * ART + 1) * W + i * ART + at) * 4; out.push(d[o], d[o + 1], d[o + 2]); }
      return { px: out, arch: p.arch };
    }, [id, W, H, ART]).catch((e) => { console.log(id, e.message); return null; });
    if (!r) { console.log(id, 'none'); none.push(id); continue; }
    const w = W / ART, h = H / ART, { pal, at } = palette(r.px), raw = Buffer.alloc((w + 1) * h), head = Buffer.alloc(13);
    for (let y = 0; y < h; y++) at.copy(raw, y * (w + 1) + 1, y * w, (y + 1) * w);
    head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', pal), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
    for (const k of id === ANY ? [id, 'any'] : [id]) { fs.writeFileSync(`${OUT}/${k}.png`, png); if (r.arch) arches[k] = r.arch; else delete arches[k]; }
    fs.writeFileSync(`${OUT}/arch.json`, `{\n${Object.keys(arches).sort().map((k) => `  "${k}": ${JSON.stringify(arches[k])}`).join(',\n')}\n}\n`);
    console.log(id, png.length, JSON.stringify(r.arch));
  }
  await b?.close(); S.close();
  console.log(none.length ? `not drawn: ${none.join(',')}` : `all ${ids.length} drawn`); process.exit(none.length ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
