// A race run to its end in slices behind a card (js/ui/runOut.js): the same race as run in one go, the page given its
// turns, the card locked while it runs and gone after, and after an error too.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { courseById, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { runOut, runOutAll, runShare, runSteps } = await import('../js/ui/runOut.js');

const race = (id, div, nTeams, seed) => {
  const c = courseById(id), f = makeField(new RNG(seed), { divKey: div, nTeams });
  return new Race({ course: c, divKey: div, distance: raceDistance(c, div), entrants: f.entrants, teams: f.teams, seed });
};
const out = (r) => r.results().map((x) => [x.place, x.r.idx, x.r.time, x.r.s, x.r.v, x.r.l]);
/** a page with just enough of one for the card */
const page = () => {
  const on = new Map(), cl = new Set(), bar = { style: {} }, shown = [];
  globalThis.window = { addEventListener: (k, f) => on.set(k, f), removeEventListener: (k, f) => { if (on.get(k) === f) on.delete(k); } };
  const m = { dataset: {}, onclick: 1, classList: { add: (c) => cl.add(c), remove: (c) => cl.delete(c) }, querySelector: () => bar, firstElementChild: { focus() {} } };
  return { m, on, cl, bar, shown, open: false, modal() { this.open = true; return m; }, closeModal() { if (!m.dataset.lock) this.open = false; } };
};

test('in slices, the race it would have been', async () => {
  for (const [id, div, n, seed] of [['vcp', 'hsB', 26, 4], ['mtsac', 'colW', 26, 9]]) {
    const a = race(id, div, n, seed), b = race(id, div, n, seed), app = page();
    a.simulateToEnd(0.25);
    let turns = 0, going = true;
    const tick = () => { turns++; assert.ok(!app.m.dataset.lock || app.on.has('keydown')); if (going) setImmediate(tick); };
    setImmediate(tick);
    await runOut(app, b); going = false;
    assert.deepEqual(out(b), out(a)); assert.equal(b.t, a.t); assert.ok(turns > 1, `${turns} turns`);
    assert.equal(runShare(b), 1); assert.equal(app.bar.style.width, '100.0%');
    assert.ok(!app.open && !app.m.dataset.lock && !app.on.size && !app.cl.size);
  }
});

test('several, each made when its turn comes, and one that fails lets go of the page', async () => {
  const app = page(), log = [];
  await runOutAll(app, [1, 2, 3].map((k) => () => { log.push(`make ${k}`); return k === 2 ? null : race('vcp', 'hsB', 2, k); }), 0.5, (r, i) => log.push(`done ${i} ${r.done}`));
  assert.deepEqual(log, ['make 1', 'done 0 true', 'make 2', 'make 3', 'done 2 true']);
  await assert.rejects(runOutAll(app, [() => { throw new Error('no'); }], 0.5), /no/);
  assert.ok(!app.open && !app.m.dataset.lock && !app.on.size);
});

test('the tape of a race run on in slices is the one run on in one go', async () => {
  const { Tape } = await import('../js/game/replay.js');
  const a = race('vcp', 'hsB', 12, 6), b = race('vcp', 'hsB', 12, 6), of = (r) => new Tape(r, (x) => x === r.runners[5]), A = of(a), B = of(b);
  for (let i = 0; i < 40; i++) { a.step(0.25); A.note(); b.step(0.25); B.note(); }
  A.runOn(0.25); a.simulateToEnd(0.25);
  await runOut(page(), b, 0.25, () => { if (!B.over) B.note(); });
  assert.ok(A.over && B.over && A.n > 100);
  for (const k of ['t', 'n', 'p', 'wx']) assert.deepEqual(B[k], A[k], k);
  assert.deepEqual(out(b), out(a));
});

test('the results made ahead, a little a frame, are the ones they would have been', async () => {
  const { Tape, decided, decidedOnce } = await import('../js/game/replay.js'), { rateRace } = await import('../js/sim/rating.js'), { resultsAhead } = await import('../js/ui/runOut.js');
  const r = race('mtsac', 'hsB', 12, 6), T = new Tape(r, (x) => x === r.runners[5]); T.runOn(0.25); r.simulateToEnd(0.25);
  const go = resultsAhead(r, T); let n = 0;
  while (!r._ratings) { go(0.01); assert.ok(++n < 5000); }
  assert.ok(n > 5, `${n} frames`); for (let i = 0; i < 3; i++) go(1);
  assert.deepEqual(r._ratings, rateRace(r)); assert.ok(decided(T)); assert.deepEqual(decidedOnce(T), decided(T));
});

test('the full results\' rows go in some a frame, all of them in order, and none on a page left', async () => {
  const { lateRows } = await import('../js/ui/results.js'), was = globalThis.requestAnimationFrame;
  /** @type {(() => void)[]} */ const Q = []; globalThis.requestAnimationFrame = /** @type {any} */ ((f) => Q.push(f));
  try {
    const box = { isConnected: true, html: '', insertAdjacentHTML(_w, h) { this.html += h; } }, late = Array.from({ length: 210 }, (_, i) => () => `${i},`);
    lateRows(/** @type {any} */ ({ late }), /** @type {any} */ (box));
    assert.equal(box.html, '');
    let n = 0; while (Q.length) { Q.shift()(); n++; }
    assert.equal(box.html, late.map((f) => f()).join('')); assert.ok(n > 5 && n < 15, `${n} frames`);
    box.html = ''; lateRows(/** @type {any} */ ({ late }), /** @type {any} */ (box)); Q.shift()(); box.isConnected = false; const had = box.html;
    while (Q.length) Q.shift()();
    assert.equal(box.html, had);
  } finally { globalThis.requestAnimationFrame = was; }
});

test('what the results need is made after the race is run and rated, a piece a turn, before the card goes', async () => {
  const r = race('mtsac', 'hsB', 12, 6), app = page(), close = app.closeModal, did = []; let n = 0;
  app.closeModal = () => { did.push('closed'); close?.call(app); };
  await runOut(app, r, 0.25, undefined, () => { did.push(r.done && r._ratings ? 'piece' : 'too soon'); return ++n < 4; });
  assert.deepEqual(did, ['piece', 'piece', 'piece', 'piece', 'closed']);
});

test('the game\'s own work: at once with no card if it is short, else behind one, its bar by what the work says', async () => {
  const app = page(), said = [];
  function* work(ms) { for (let i = 0; i < 10; i++) { for (const t = performance.now(); performance.now() - t < ms;); yield i; } return 'done'; }
  runSteps(app, 'Work', work(0), (i) => i / 10, (v, waited) => said.push([v, waited]));
  assert.deepEqual(said, [['done', false]]); assert.ok(!app.open);
  await new Promise((ok) => { runSteps(app, 'Work', work(20), (i) => { said.push(i); return i / 10; }, (v, waited) => { assert.ok(!app.open); ok(said.push([v, waited])); }); assert.ok(app.open && app.m.dataset.lock); });
  assert.deepEqual(said.at(-1), ['done', true]); assert.equal(app.bar.style.width, '100.0%'); assert.ok(said.slice(1, -1).every((i) => i > 0 && i < 10));
});
