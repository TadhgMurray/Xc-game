// The side view drawn on a worker (viewWorker.js) is the picture the page draws: here the page's own scene and one whose picture a worker
// draws are held against each other, pixel by pixel, at a few places in a race. What is left is the soft edge of a clip (softClip.js): a
// speck here and there along the far side of the field, a shade off. The colors kept from the palette as sprites turn up are left out of
// it, on both sides: they go by all that was drawn before, so the page's own picture isn't the same from one run to the next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const ROOT = new URL('..', import.meta.url);
/** @type {any} */ let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* (none here) */ }
/** (SAME=1 CASES='[{"course":"hayward","dist":5000,"teams":3,"view":"chase"}]' node --test tests/viewSame.test.js: others, and what each came to; from behind a
 * runner may be a stride apart, their picture still being made, on a busy machine) */
/** the most pixels of 640 x 400 that may differ, and the most any may (of 255): nobody sees it. (SPECKS: so few, two of the picture's own
 * 2 x 2 pixels, may by more: where what is on either side of the clip's edge is far apart in shade) */
const MOST = 60, FAR = 40, SPECKS = 8;

/** (in the page) how the two differ at each place @param {any} o */
async function compare(o) {
  const get = (/** @type {string} */ p) => import(/** @type {any} */ (p));
  const [{ COURSES, TRACKS, raceDistance }, { makeField, scoringFor }, { Race }, { RNG }, { Scene }, { Quantizer }, { viewHand, FarView, splitHand }, { sameRace }, { CutRace }] = await Promise.all(['/js/data/courses.js', '/js/game/fields.js', '/js/sim/race.js',
    '/js/util.js', '/js/render/scene.js', '/js/render/pixel.js', '/js/ui/viewHand.js', '/js/game/ghost.js', '/js/sim/guillotine.js'].map(get));
  Quantizer.prototype.keep = () => {}; Math.random = () => 0.999; // (no mud, no leaves: each would have its own)
  // (every building painted at the first frame: one done after the gun keeps out of sight till it is off the screen, and on a busy machine one of the two had one more)
  const { PACE } = await get('/js/render/sideBuilt.js'); PACE.line = PACE.race = 1e9;
  const W = Worker, nap = () => new Promise((r) => { requestAnimationFrame(r); });
  globalThis.Worker = /** @type {any} */ (class extends W {
    constructor(/** @type {any} */ u, /** @type {any} */ w) {
      if (!/viewWorker/.test(String(u))) { super(u, w); return; }
      // (what it is told before its program is there is kept for it)
      super(URL.createObjectURL(new Blob([`const q = []; globalThis.onmessage = (e) => { q.push(e); };
        const { Quantizer } = await import('${location.origin}/js/render/pixel.js'); Quantizer.prototype.keep = () => {}; Math.random = () => 0.999;
        const { PACE } = await import('${location.origin}/js/render/sideBuilt.js'); PACE.line = PACE.race = 1e9;
        await import('${u}'); for (const e of q) globalThis.onmessage(e);`], { type: 'text/javascript' })), w);
    }
  });
  const course = { ...[...COURSES, ...TRACKS].find((/** @type {any} */ c) => c.id === o.course), ...o.day }, div = 'colM', f = makeField(new RNG(3), { divKey: div, nTeams: o.teams ?? 8 });
  const race = new (o.cuts ? CutRace : Race)({ cuts: o.cuts, course, divKey: div, distance: o.dist ?? raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 9 });
  const read = (/** @type {HTMLCanvasElement} */ c) => {
    const x = /** @type {any} */ (Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }).getContext('2d')); x.drawImage(c, 0, 0);
    return new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer);
  };
  const apart = (/** @type {number} */ at, /** @type {Uint32Array} */ p, /** @type {Uint32Array} */ q) => {
    let bad = 0, far = 0;
    for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) { bad++; for (const k of [0, 8, 16]) far = Math.max(far, Math.abs(((p[i] >> k) & 255) - ((q[i] >> k) & 255))); }
    return { at, bad, far, drawn: new Set(q).size };
  };
  /** both drawn till the camera has come to rest, and on till both have all there is to draw: the side view has the lawns and buildings of the
   * course's map once the view from behind is made, between its frames, and on a busy machine one of the two was a while later with that
   * @param {any} h @param {(dt: number) => void} page @param {() => ReturnType<typeof apart>[]} look */
  const still = async (h, page, look) => {
    for (let k = 0; ; k++) {
      for (let i = k ? 40 : 0; i < 70 && !h.gone; i++) { const dt = i < 40 ? 0.1 : 0; page(dt); h.draw(dt); await h.settled(); await nap(); }
      const got = look();
      if (k > 30 || h.gone || got.every((x) => x.bad <= o.most)) return got;
    }
  };
  if (o.split) { // (a split screen's views, each as given, of two runners a way apart: splitScreen.js)
    const set = (/** @type {any} */ opts) => o.split.map((/** @type {string} */ view, /** @type {number} */ i) => {
      const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:480px;height:300px'; document.body.append(cv);
      const s = new Scene(cv, opts); s.view = view; s.follow = race.runners[5 + i * 14]; s.insetBottom = s.hideBottom = 40; s.setRace(race); return s;
    });
    const shared = { tick: 0 }, more = { artW: () => 960, ...(o.split.length > 2 ? { reach: 230, near: 1.3 } : {}) }, own = set({ shared, ...more }), given = set({ shared: { tick: 0 }, ...more });
    const h = splitHand(given, more.artW); if (!h) return { none: true };
    for (let i = 0; i < 9000 && !(own.every((/** @type {any} */ s) => s.warmUp()) && h.ready()) && !h.gone; i++) await nap();
    const out = [];
    for (const at of o.at ?? [0, 25, 300]) {
      if (at === o.turn) for (const s of [...own, ...given]) s.view = s.view === 'side' ? 'chase' : 'side';
      while (race.t < at) race.step(0.1);
      out.push(...await still(h, (dt) => { shared.tick++; for (const s of own) s.frame(dt); }, () => own.map((/** @type {any} */ s, /** @type {number} */ i) => apart(at, read(s.cv), read(h.cvs[i])))));
    }
    return { gone: h.gone, out };
  }
  const [a, b] = [0, 1].map(() => {
    const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:640px;height:400px'; document.body.append(cv);
    const s = new Scene(cv); s.view = o.view ?? 'side'; s.follow = race.runners[5]; s.insetBottom = 60; s.setRace(race); return s;
  });
  /** @type {any} */ let far = null;
  if (o.before) { // (another race over that land first, on the same worker, seen from the side: left at once, or once all of it is made)
    const one = sameRace(race), all = o.before === 'made';
    if (all) { far = new FarView(one, { W: 640, H: 400, bar: 60, early: true }); for (let i = 0; i < 9000 && !far.warm && !far.gone; i++) await nap(); }
    const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:640px;height:400px'; document.body.append(cv);
    const s = new Scene(cv); s.view = 'side'; s.follow = one.runners[5]; s.insetBottom = 60; s.setRace(one);
    const h = viewHand(s, true, far);
    for (let i = 0; i < 9000 && !h.ready() && !h.gone; i++) await nap();
    for (let i = 0; i < 5; i++) { h.draw(0.1); await h.settled(); }
    far = h.leave(); if (!far) return { none: true };
    cv.remove(); far.rest(); far.again(race);
  }
  const h = viewHand(b, true, far); if (!h) return { none: true };
  for (let i = 0; i < 9000 && !(a.warmUp() && h.ready()) && !h.gone; i++) await nap();
  const out = [];
  for (const at of o.at ?? [0, 25, 300]) {
    while (race.t < at) race.step(0.1);
    out.push(...await still(h, (dt) => { a.frame(dt); }, () => [apart(at, read(a.cv), read(h.cv))]));
  }
  return { gone: h.gone, out };
}

test('the side view drawn on a worker is the page\'s own picture', { skip: !chromium && 'no browser here', timeout: 400000 }, async () => {
  const srv = http.createServer(async (rq, r) => {
    const p = (rq.url ?? '/').split('?')[0];
    if (p === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><body></body>'); return; }
    try {
      const b = await readFile(new URL('.' + p, ROOT));
      r.setHeader('content-type', { js: 'text/javascript', css: 'text/css' }[p.split('.').pop() ?? ''] ?? 'application/octet-stream'); r.end(b);
    } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise((r) => { srv.listen(0, '127.0.0.1', () => r(null)); });
  const b = await chromium.launch();
  try {
    // (a clear sky, whose clouds are cut at their feet; hills, where the far side of the field slants)
    for (const o of process.env.CASES ? JSON.parse(process.env.CASES) : [{ course: 'shelby', day: { weather: 'clear' } }, { course: 'mtsac', day: { weather: 'overcast' } },
      { course: 'shelby', day: { weather: 'clear' }, before: 'made' }, { course: 'shelby', day: { weather: 'clear' }, before: 'begun' },
      // (not as one of the trees beside the lens is first seen: it is planted for good by where the camera is just then, and put straight there each of the two has its own moment)
      { course: 'shelby', day: { weather: 'clear' }, cuts: 'standard', at: [0, 460, 1200] },
      // (a track from behind, its lines cut off where nearer ground hides them)
      { course: 'hayward', dist: 5000, teams: 3, view: 'chase' }, { course: 'hayward', dist: 3001, teams: 3, view: 'chase', at: [0, 62, 105] },
      // (two on one screen: one from behind and one from the side, then the other way round)
      { course: 'hayward', dist: 3001, teams: 3, split: ['chase', 'side'], at: [0, 62, 105], turn: 105 }]) {
      const pg = await b.newPage({ viewport: { width: 640, height: 820 } });
      /** @type {string[]} */ const said = [];
      pg.on('console', (/** @type {any} */ m) => { if (/view worker/.test(m.text())) said.push(m.text()); });
      await pg.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 }); });
      await pg.goto(`http://127.0.0.1:${/** @type {any} */ (srv.address()).port}/`);
      const r = await pg.evaluate(compare, { ...o, most: MOST });
      assert.deepEqual(said, []); assert.ok(!r.none && !r.gone);
      for (const { at, bad, far, drawn } of r.out) {
        if (process.env.CASES) continue;
        assert.ok(drawn > 40, `${o.course} at ${at} s: nothing drawn`);
        assert.ok(bad <= MOST && (far <= FAR || bad <= SPECKS), `${o.course}${o.before ? ` after a race (${o.before})` : ''} at ${at} s: ${bad} pixels differ, by as much as ${far}`);
      }
      if (process.env.SAME) console.log(o.course, o.split?.join(' + ') ?? o.view ?? 'side', o.before ?? '', JSON.stringify(r.out));
      await pg.close();
    }
  } finally { await b.close(); srv.close(); }
});
