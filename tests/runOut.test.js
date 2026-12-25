// A race run to its end in slices behind a card (js/ui/runOut.js): the same race as run in one go, the page given its
// turns, the card locked while it runs and gone after, and after an error too.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { courseById, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField } = await import('../js/game/fields.js');
const { runOut, runOutAll, runShare } = await import('../js/ui/runOut.js');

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
