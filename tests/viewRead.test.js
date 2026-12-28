// What the drawing, from behind and from the side, reads off a race is sent to the worker that draws it (viewPack.js), whatever is added to either: here
// the race as the worker has it is drawn in a browser, with a trap on each thing the page's own race has. Read what wasn't sent, or what
// was sent once and has changed since, and this fails, saying what: it goes in viewPack.js, pictureOf and raceFrom if it stays the same all
// race, pack and unpack if it doesn't. (Without it the worker stopped, and the page drew the race as if nobody had asked for one.)
import { courseById } from '../js/data/courses.js';
import { dayFor } from '../js/sim/forecast.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const ROOT = new URL('..', import.meta.url);
/** @type {any} */ let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* (none here) */ }

/** a page of the repository's own in a browser, with nothing on it @param {string} q its query @param {(pg: any) => Promise<void>} use */
async function onPage(q, use) {
  const srv = http.createServer(async (rq, r) => {
    const p = (rq.url ?? '/').split('?')[0];
    if (p === '/') { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><body></body>'); return; }
    try {
      const b = await readFile(new URL('.' + p, ROOT));
      r.setHeader('content-type', { js: 'text/javascript', html: 'text/html', css: 'text/css' }[p.split('.').pop() ?? ''] ?? 'application/octet-stream'); r.end(b);
    } catch { r.statusCode = 404; r.end(); }
  });
  await new Promise((r) => { srv.listen(0, '127.0.0.1', () => r(null)); });
  const b = await chromium.launch();
  try {
    const pg = await b.newPage({ viewport: { width: 640, height: 400 } });
    await pg.goto(`http://127.0.0.1:${/** @type {any} */ (srv.address()).port}/${q}`);
    await use(pg);
  } finally { await b.close(); srv.close(); }
}

/** (in the page) a race of a small field, and a canvas @param {any} o */
async function setUp(o) {
  const get = (/** @type {string} */ p) => import(/** @type {any} */ (p));
  const [{ COURSES, TRACKS, raceDistance }, { makeField, scoringFor }, { Race }, { CutRace }, { setupCoach }, { RNG }, pk, { Scene }, { quickRelay }] = await Promise.all(['/js/data/courses.js', '/js/game/fields.js',
    '/js/sim/race.js', '/js/sim/guillotine.js', '/js/sim/coachSpot.js', '/js/util.js', '/js/render/viewPack.js', '/js/render/scene.js', '/js/sim/relay.js'].map(get));
  const course = { ...[...COURSES, ...TRACKS].find((/** @type {any} */ c) => c.id === o.course), ...o.day }, div = 'colM', f = makeField(new RNG(3), { divKey: div, nTeams: 4 });
  const humans = (o.online ? [5, 9, 14, 20, 26] : [5]).map((i) => f.entrants[i].ath.id);
  const race = o.relay ? quickRelay({ course, divKey: div, relay: o.relay, me: f.entrants[5].ath, team: Object.values(f.teams)[0], seed: 5 }) : new (o.cfg?.cuts ? CutRace : Race)({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: o.seed ?? 9, playerIds: humans, ...o.cfg });
  if (!race.player) throw new Error('nobody plays it');
  // (each player's own color, as online: ui/quickMulti.js)
  if (o.online) { race.online = true; race.humans.forEach((/** @type {any} */ r, /** @type {number} */ i) => { Object.assign(r, { pid: 'p' + i, pname: 'Player ' + i, tag: ['#e2231a', '#2a6fdb', '#f2c230', '#2e9e5b', '#8a4fd0'][i] }); }); }
  if (o.coach) setupCoach(race, race.runners[5].teamId);
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:640px;height:400px'; document.body.append(cv);
  return { race, pk, Scene, cv, nap: () => new Promise((r) => { setTimeout(r, 4); }) };
}

/** (in the page) the race as sent, drawn at a few places in it: what was read of it that wasn't there, or wasn't so any more @param {any} o */
async function reads(o) {
  const { race, pk, Scene, cv, nap } = await /** @type {any} */ (globalThis).setUp(o);
  if (!pk.drawable(race)) return { drawable: false, bad: [], frames: 0 };
  const far = pk.raceFrom(structuredClone(pk.pictureOf(race))), bad = new Set(), seen = new Set();
  let on = false, sending = false; // (on: the drawing's own reads, not the sending's)
  const plain = (/** @type {any} */ v) => v === null || /^(number|string|boolean)$/.test(typeof v);
  const same = (/** @type {any} */ a, /** @type {any} */ b) => Object.is(a, b) || (!a && !b);
  /** a trap on each thing of real's, on what was sent of it @param {any} sent @param {() => any} real @param {string} name */
  const watch = (sent, real, name) => {
    if (seen.has(sent)) return;
    seen.add(sent);
    const keys = new Set(Object.keys(sent));
    for (let p = real(); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) for (const k of Object.getOwnPropertyNames(p)) keys.add(k);
    keys.delete('constructor');
    for (const k of keys) {
      const had = k in sent, d = Object.getOwnPropertyDescriptor(sent, k);
      if (d?.get || (had && !d)) continue; // (worked out there as here)
      let v = sent[k], own = false;
      Object.defineProperty(sent, k, { configurable: true, enumerable: d?.enumerable ?? false,
        get() {
          if (on && !own) {
            const r = real()?.[k];
            if (!had && r !== undefined && r !== null) bad.add(`${name}.${k} was not sent`);
            else if (had && plain(v) && plain(r) && !same(v, r)) bad.add(`${name}.${k} has changed since it was sent`);
          }
          return v;
        },
        set(x) { v = x; if (!sending) own = true; } }); // (the drawing's own to keep there)
    }
  };
  watch(far, () => race, 'race'); watch(far.track, () => race.track, 'race.track'); watch(far.cfg, () => race.cfg, 'race.cfg');
  far.runners.forEach((/** @type {any} */ r, /** @type {number} */ i) => {
    const { ath } = race.runners[i]; // (a relay's first: who has the baton after, tests/viewPack.test.js)
    watch(r, () => race.runners[i], 'runner'); watch(r.ath, () => ath, 'runner.ath'); if (r.team) watch(r.team, () => race.runners[i].team, 'runner.team');
  });
  far.cuts?.forEach((/** @type {any} */ c, /** @type {number} */ i) => { watch(c, () => race.cuts[i], 'race.cuts'); });
  if (far.weather) { watch(far.weather, () => race.weather, 'race.weather'); watch(far.sky, () => race.weather.state(), 'race.weather.state()'); }
  const s = new Scene(cv, { hardClip: true }), A = new Float64Array(pk.roomFor(race)), look = { see: false, high: false };
  s.view = o.view; s.eyes = !!o.eyes; s.follow = race.runners[5]; on = true; s.setRace(far);
  for (let i = 0; i < 6000 && !s.warmUp(); i++) await nap();
  let frames = 0;
  const page = { timeScale: 1, zoomTarget: 1, insetBottom: 60, hideBottom: 0, follow: race.runners[5], ghost: null, fixedS: null, eyes: !!o.eyes };
  for (const at of o.at ?? [0, 20, 400, 900, Infinity]) {
    on = false;
    while (race.t < at && !race.done) race.step(0.1);
    if (at === 400) page.follow = race.runners[20 % race.runners.length];
    // (online: one leaves and one is put back in it, where the host's race has them)
    if (at === 400 && o.online) { race.humans[1].ctrl.auto = true; race.t -= 2; for (const r of race.runners) if (!r.done) r.s = Math.max(0, r.s - 8); }
    for (let i = 0; i < 6; i++) {
      on = false; for (let j = 0; j < 3 && at; j++) race.step(1 / 60);
      pk.pack(A, race, page, 1 / 20, { see: at === 400, high: at === 900 });
      sending = true; pk.unpack(A, far, s, look); sending = false;
      on = true; s.frame(1 / 20); frames++; await nap();
    }
  }
  return { drawable: true, bad: [...bad], frames, ground: !!s.chase?.glv, track: !!race.course.track, t: race.t };
}

// (the last is the page's to draw as yet: looked at once viewPack.js drawable lets them through)
const DAYS = [
  ['a dry day', { course: 'shelby', day: { weather: 'clear' } }], ['rain', { course: 'mtsac', day: { weather: 'rain', temp: 9 }, seed: 4 }], ['snow', { course: 'lavern', day: { weather: 'overcast', temp: -3 }, seed: 11 }],
  ['a track race', { course: 'hayward', cfg: { distance: 5000 } }],
  ['rain on a track', { course: 'hayward', cfg: { distance: 5000, ...dayFor(/** @type {any} */ (courseById('hayward')), 5, 'heavy') } }], ['a day of snow', { course: 'griak', cfg: dayFor(/** @type {any} */ (courseById('griak')), 5, 'snow') }], ['an online race on an indoor track', { course: 'armory', cfg: { distance: 3000 }, online: true }],
  // (at the water jump and after it)
  ['a steeplechase', { course: 'hayward', cfg: { distance: 3001 }, at: [0, 60, 105, 180, Infinity] }], ['one with the water outside the bend', { course: 'franklinfield', cfg: { distance: 3001 }, at: [0, 60, 105, 180, Infinity] }],
  // (as the first three hand over)
  ['a relay', { course: 'hayward', relay: '4x400', at: [0, 46, 48, 50, Infinity] }],
  ['an online race', { course: 'shelby', online: true, seed: 6 }], ['a hot day', { course: 'crystal', day: { weather: 'clear', temp: 34 } }], ['weather that stays', { course: 'shelby', cfg: { weather: false } }], ['a guillotine race', { course: 'shelby', cfg: { cuts: 'standard' } }], ['a coach on the course', { course: 'shelby', coach: true }],
];

test('the drawing reads nothing of a race that the worker is not sent', { skip: !chromium && 'no browser here', timeout: 400000 }, async () => {
  // (through the runner's eyes: a course, a track, one with jumps and a relay)
  const EYES = DAYS.filter(([d]) => ['a dry day', 'a track race', 'a steeplechase', 'a relay'].includes(/** @type {string} */ (d))).map(([d, o]) => [`${d}, first person`, { .../** @type {any} */ (o), eyes: true }]);
  for (const view of ['chase', 'side']) for (const [day, o] of view === 'chase' ? [...DAYS, ...EYES] : DAYS) {
    const name = `${day}, ${view}`;
    await onPage('', async (pg) => {
      await pg.evaluate(`globalThis.setUp = ${setUp}`);
      const r = await pg.evaluate(reads, { ...o, view });
      // (a relay's runner first seen after a handover, as from the eyes one behind them is: where their stride begins is the drawing's own, and the handover set the page's)
      const own = o.relay && /** @type {any} */ (o).eyes ? ['runner.phase has changed since it was sent'] : [];
      assert.deepEqual(r.bad.filter((/** @type {string} */ q) => !own.includes(q)), [], `${name}: to be sent in js/render/viewPack.js`);
      if (r.drawable) { assert.equal(r.frames, 30); assert.equal(r.ground, view === 'chase' && !r.track, `${name}: from behind, drawn on the 3D ground`); }
    });
  }
});

test('the worker draws a race without being asked to, and has nothing to say against it', { skip: !chromium && 'no browser here', timeout: 120000 }, async () => {
  await onPage('', async (pg) => {
    /** @type {string[]} */ const said = [];
    pg.on('console', (/** @type {any} */ m) => { if (/view worker/.test(m.text())) said.push(m.text()); });
    await pg.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 }); });
    await pg.reload();
    await pg.evaluate(`globalThis.setUp = ${setUp}`);
    const r = await pg.evaluate(async () => {
      const { race, Scene, cv, nap } = await /** @type {any} */ (globalThis).setUp({ course: 'shelby' }), { viewHand, viewAhead } = await import(/** @type {any} */ ('/js/ui/viewHand.js'));
      // (begun on before it, as the page it is set up on does: the race takes that very worker)
      let made = 0; const W = Worker; globalThis.Worker = /** @type {any} */ (class extends W { constructor(/** @type {any} */ u, /** @type {any} */ o) { super(u, o); if (/viewWorker/.test(String(u))) made++; } });
      const early = viewAhead(race.course, race.D, race.runners.length, () => true);
      for (let i = 0; i < 200; i++) await nap();
      const s = new Scene(cv); s.view = 'chase'; s.setRace(race);
      const h = viewHand(s, true);
      for (let i = 0; i < 9000 && h && !h.gone && h.n < 12; i++) { if (h.ready()) { race.step(1 / 60); h.draw(1 / 60); } await nap(); }
      return { early, workers: made, made: !!h, gone: h?.gone, n: h?.n, shown: h?.shown };
    });
    assert.deepEqual(said, []); assert.ok(r.early); assert.equal(r.workers, 1); assert.ok(r.made && !r.gone && r.shown && r.n >= 12, JSON.stringify(r));
  });
});

test('one worker has the view before its race, in it, and for the next over that land; another course\'s is begun on it too', { skip: !chromium && 'no browser here', timeout: 200000 }, async () => {
  await onPage('', async (pg) => {
    /** @type {string[]} */ const said = [];
    pg.on('console', (/** @type {any} */ m) => { if (/view worker|view not begun/.test(m.text())) said.push(m.text()); });
    await pg.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 }); });
    await pg.reload();
    await pg.evaluate(`globalThis.setUp = ${setUp}`);
    const up = () => pg.workers().filter((/** @type {any} */ w) => /viewWorker/.test(w.url())).length;
    const r = await pg.evaluate(async () => {
      const { race, Scene, cv, nap } = await /** @type {any} */ (globalThis).setUp({ course: 'shelby' });
      const [{ viewHand, FarView }, { sameRace }, { Race }] = await Promise.all(['/js/ui/viewHand.js', '/js/game/ghost.js', '/js/sim/race.js'].map((p) => import(/** @type {any} */ (p))));
      const /** @type {any} */ out = {}, till = async (/** @type {() => boolean} */ f) => { for (let i = 0; i < 9000 && !f(); i++) await nap(); return f(); };
      const drawn = async (/** @type {any} */ of, /** @type {any} */ far) => {
        const s = new Scene(cv); s.view = 'chase'; s.setRace(of);
        const h = viewHand(s, true, far);
        await till(() => h.gone || h.ready());
        h.draw(1 / 60); await h.settled();
        return h;
      };
      const far = new FarView(sameRace(race), { W: 800, H: 450, bar: 40, early: true });
      out.early = await till(() => far.warm || far.gone); out.like = far.looksLike(race);
      far.swapRace(race);
      let h = await drawn(race, far);
      out.first = h.n > 0 && h.shown && h.w === far.w;
      const kept = h.leave(); out.kept = kept === far && !far.cv.isConnected;
      far.rest();
      // (another field: the same land, though it looks otherwise)
      const c = race.cfg, ids = Object.keys(c.teams).slice(0, 5), next = new Race({ ...c, seed: 77, teams: Object.fromEntries(ids.map((k) => [k, c.teams[k]])), entrants: c.entrants.filter((/** @type {any} */ e) => ids.includes(e.teamId)), playerIds: [] });
      out.land = far.sameLand(next) && !far.looksLike(next);
      far.again(next); h = await drawn(next, far);
      out.again = h.n > 0 && !h.gone;
      const w = far.w; h.leave()?.giveBack();
      const other = new FarView(sameRace(race), { W: 800, H: 450 });
      out.same = other.w === w && far.gone; out.other = await till(() => other.warm || other.gone) && !other.gone;
      other.giveBack();
      return out;
    });
    assert.deepEqual(said, []);
    for (const k of ['early', 'like', 'first', 'kept', 'land', 'again', 'same', 'other']) assert.ok(r[k], `${k}: ${JSON.stringify(r)}`);
    // (given back with nothing to come: it goes)
    assert.equal(up(), 1);
    for (let i = 0; i < 90 && up(); i++) await pg.waitForTimeout(100);
    assert.equal(up(), 0);
  });
});

test('a career\'s race: its whole view is begun on the worker while the week is read, and the race takes that one', { skip: !chromium && 'no browser here', timeout: 200000 }, async () => {
  await onPage('', async (pg) => {
    await pg.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      const told = /** @type {any} */ (globalThis).told = /** @type {any[]} */ ([]), post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (/** @type {any} */ m, /** @type {any} */ ...a) { if (['open', 'start', 'race', 'on', 'draw'].includes(m?.k) && told.length < 40) told.push(m.k + (m.early ? ' early' : '')); return post.call(this, m, ...a); };
    });
    await pg.reload();
    await pg.evaluate(async () => {
      const [K, { HS_TEAMS }] = await Promise.all(['/js/game/career.js', '/js/data/names.js'].map((p) => import(/** @type {any} */ (p))));
      K.saveCareer(K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 4 }));
    });
    await pg.goto(new URL('index.html', pg.url()).href);
    await pg.click('#menu [data-go=career]');
    // (weeks gone by till there is a race)
    await pg.waitForFunction(() => {
      const on = (/** @type {any} */ e) => e?.offsetParent && !e.disabled;
      if (on(document.querySelector('[data-act=race]'))) return true;
      const B = [...document.querySelectorAll('button')].filter(on), b = B.find((x) => /^(continue|next week|no thanks|close|ok)/i.test(x.innerText.trim())) ?? B.find((x) => x.dataset.act === 'train');
      b?.click();
      return false;
    }, null, { polling: 80, timeout: 60000 });
    const told = () => pg.evaluate(() => /** @type {any} */ (globalThis).told);
    await pg.waitForFunction(() => /** @type {any} */ (globalThis).told.includes('start early'), null, { timeout: 30000 });
    await pg.click('[data-act=race]'); await pg.click('#scr-race [data-o=go]');
    await pg.waitForFunction(() => /** @type {any} */ (globalThis).told.includes('draw'), null, { timeout: 90000 });
    const T = (await told()).filter((/** @type {string} */ k) => k !== 'draw');
    assert.deepEqual(T, ['open', 'start early', 'race', 'on'], 'one view, taken by its race');
  });
});

test('a replay opened over the results lets the next race\'s worker go, and closed, has it begun again', { skip: !chromium && 'no browser here', timeout: 120000 }, async () => {
  await onPage('', async (pg) => {
    await pg.addInitScript(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 }); });
    await pg.reload();
    const up = () => pg.workers().filter((/** @type {any} */ w) => /viewWorker/.test(w.url())).length, till = async (/** @type {number} */ n) => { for (let i = 0; i < 200 && up() !== n; i++) await pg.waitForTimeout(100); return up(); };
    await pg.evaluate(async () => {
      document.body.innerHTML = '<div class="screen on"><div>Results</div></div>';
      const [A, { COURSES }] = await Promise.all(['/js/ui/aheadMeet.js', '/js/data/courses.js'].map((p) => import(/** @type {any} */ (p))));
      /** @type {any} */ (globalThis).A = A;
      A.aheadSoon(() => ({ course: COURSES.find((/** @type {any} */ c) => c.id === 'shelby'), distance: 5000, n: 84, solo: true }));
    });
    assert.equal(await till(1), 1);
    await pg.evaluate(() => { const g = /** @type {any} */ (globalThis); g.again = g.A.holdAhead(); });
    assert.equal(await till(0), 0); await pg.waitForTimeout(1500); assert.equal(up(), 0);
    await pg.evaluate(() => { /** @type {any} */ (globalThis).again(); });
    assert.equal(await till(1), 1);
    // the same meet to be run with a friend after all: made on the page, which draws it, and by no worker of the view's
    await pg.evaluate(async () => {
      const { COURSES } = await import(/** @type {any} */ ('/js/data/courses.js'));
      /** @type {any} */ (globalThis).A.aheadSoon(() => ({ course: COURSES.find((/** @type {any} */ c) => c.id === 'shelby'), distance: 5000, n: 84 }));
    });
    assert.equal(await till(0), 0); await pg.waitForTimeout(1500); assert.equal(up(), 0);
  });
});

test('a race begun from the side tells the view worker how high the bar is, before it is asked for a picture', { skip: !chromium && 'no browser here', timeout: 120000 }, async () => {
  await onPage('', async (pg) => {
    await pg.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      localStorage.setItem('harrier.viewPick', '"side"');
      localStorage.setItem('harrier.quick', JSON.stringify({ kind: 'xc', course: 'shelby', div: 'hsB', field: 'inv' }));
      const told = /** @type {any} */ (globalThis).told = /** @type {any[]} */ ([]), post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (/** @type {any} */ m, /** @type {any} */ ...a) { if (m?.k === 'bar' || m?.k === 'draw') told.push(m.k === 'bar' ? m.b : m.k); return post.call(this, m, ...a); };
    });
    await pg.goto(new URL('index.html', pg.url()).href);
    await pg.click('#menu [data-go=quick]'); await pg.click('#q-go');
    await pg.waitForFunction(() => /** @type {any} */ (globalThis).told.some((/** @type {any} */ b) => b > 0), null, { timeout: 60000 });
    assert.ok(!(await pg.evaluate(() => /** @type {any} */ (globalThis).told.includes('draw'))));
  });
});

test('a sign lettered before its type has come is lettered again once it has', { skip: !chromium && 'no browser here', timeout: 120000 }, async () => {
  await onPage('', async (pg) => {
    /** @type {() => void} */ let go = () => {}; const held = new Promise((r) => { go = () => r(null); });
    await pg.route('**/barlow-condensed-800-latin.woff2', async (/** @type {any} */ r) => { await held; await r.continue(); });
    const wide = () => pg.evaluate(async () => (await import(/** @type {any} */ ('/js/render/chaseProps.js'))).labelSprite('START', '#1a4b7a', 64, 1e4).width);
    await pg.addStyleTag({ content: '@font-face{font-family:"Barlow Condensed";font-weight:800;src:url(/fonts/barlow-condensed-800-latin.woff2) format("woff2")}' });
    const before = await wide(); go();
    await pg.evaluate(() => document.fonts.load('800 64px "Barlow Condensed"', 'START')); await pg.waitForTimeout(50);
    const after = await wide(), own = await pg.evaluate(() => { const c = /** @type {any} */ (document.createElement('canvas').getContext('2d')); c.font = '800 64px "Barlow Condensed"'; return Math.ceil(c.measureText('START').width) + 4; });
    assert.notEqual(before, after); assert.equal(after, own);
  });
});

test('a quick race to come, the side view picked, has its course begun on the view\'s worker while it is set up', { skip: !chromium && 'no browser here', timeout: 120000 }, async () => {
  await onPage('', async (pg) => {
    await pg.addInitScript(() => {
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
      localStorage.setItem('harrier.viewPick', '"side"');
      localStorage.setItem('harrier.quick', JSON.stringify({ kind: 'xc', course: 'shelby', div: 'colM', field: 'champ' }));
      const /** @type {any} */ g = globalThis, P = Worker.prototype.postMessage;
      g.told = [];
      Worker.prototype.postMessage = function (/** @type {any[]} */ ...a) { if (a[0]?.k) g.told.push(a[0].k); return P.apply(this, /** @type {any} */ (a)); };
    });
    await pg.goto(new URL('/index.html', pg.url()).href);
    await pg.click('#menu [data-go=quick]');
    await pg.waitForFunction(() => /** @type {any} */ (globalThis).told.includes('ahead'), null, { timeout: 20000 });
    assert.ok(!(await pg.evaluate(() => /** @type {any} */ (globalThis).told)).includes('start'), 'no behind view of it is made');
  });
});
