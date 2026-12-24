// Your ghost (js/game/ghost.js): your fastest run kept and run again, without the race knowing.
import test from 'node:test';
import assert from 'node:assert/strict';

// (one storage for every test in the process, whoever made it first: npm test runs them all in one)
const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const mem = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v), delete: (k) => localStorage.removeItem(k) };
const G = await import('../js/game/ghost.js');
const { RNG } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');

/** @param {number} seed */
function makeRace(seed) {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 4 });
  return new Race({ course: COURSES.find((c) => c.id === 'vcp'), divKey: 'hsB', distance: 2500, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[5].ath.id], raceDay: true });
}

/** the race run as the screen runs it, with a ghost on it and a recorder, or neither */
function run(seed, { ghost = null, rec = false, effort = 1 } = {}) {
  const race = makeRace(seed), P = race.player, R = rec ? new G.Recorder(race) : null, g = ghost && new G.Ghost(race, ghost);
  Object.assign(P.ctrl, { touched: true, auto: false, effort });
  let max = 0;
  while (!race.done && race.t < 4000) {
    race.step(0.1);
    R?.note();
    if (g) { const was = g.r.s; g.to(race.t); assert.ok(g.r.s >= was - 1e-6, 'a ghost never goes back'); max = Math.max(max, g.r.s); }
  }
  return { race, R, g, max };
}
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.time}`).join('\n');

test('a ghost changes nothing in the race: the same seed, the same results', () => {
  const plain = run(5), first = run(5, { rec: true });
  assert.ok(first.R.run, 'your run is kept');
  assert.equal(table(first.race), table(plain.race));
  const other = run(5, { ghost: first.R.run, rec: true });
  assert.equal(table(other.race), table(plain.race));
  assert.equal(other.race.runners.length, plain.race.runners.length);
});

test('a ghost runs the run it was kept from', () => {
  const race = makeRace(7), P = race.player, R = new G.Recorder(race), log = [];
  Object.assign(P.ctrl, { touched: true, auto: false, effort: 1 });
  while (!race.done) { race.step(0.1); R.note(); if (!P.done) log.push([race.t, P.s, P.l]); }
  const g = new G.Ghost(makeRace(7), R.run);
  let worst = 0, side = 0;
  for (const [t, s, l] of log) { g.to(t); worst = Math.max(worst, Math.abs(g.r.s - s)); side = Math.max(side, Math.abs(g.r.l - l)); }
  assert.ok(worst < 12, `never more than a few meters out (${worst.toFixed(1)})`);
  assert.ok(Math.abs(R.run.T - P.time) < 1e-9);
  g.to(P.time + 0.1); assert.equal(g.done, true);
  assert.ok(JSON.stringify(R.run).length < 1000, `small in the save (${JSON.stringify(R.run).length})`);
});

test('only the fastest is kept, old and broken saves are passed over', () => {
  mem.set('harrier.ghosts', '{"list":[{"k":3},null,7]}');
  const race = makeRace(7);
  assert.equal(G.bestRun(race), null);
  const { R } = run(7, { rec: true });
  const slow = { ...R.run, T: R.run.T + 5 }, fast = { ...R.run, T: R.run.T - 5 };
  assert.equal(G.keepRun(race, R.run), true);
  assert.equal(G.keepRun(race, slow), false);
  assert.equal(G.bestRun(race).T, R.run.T);
  assert.equal(G.keepRun(race, fast), true);
  assert.equal(G.bestRun(race).T, fast.T);
  assert.equal(JSON.parse(mem.get('harrier.ghosts')).list.length, 1);
  mem.set('harrier.ghosts', JSON.stringify({ v: 1, list: [{ ...fast, D: fast.D + 40 }] }));
  assert.equal(G.bestRun(race), null, 'a course measured again is not that course');
});

test('off unless picked, and only in a race of your own', () => {
  mem.delete('harrier.ghost');
  assert.equal(G.ghostOn(), false);
  const race = makeRace(7);
  assert.equal(G.offersGhost(race), true);
  assert.equal(G.offersGhost({ ...race, player: race.player, humans: [1, 2] }), false);
  assert.equal(G.offersGhost({ player: race.player, humans: [1], online: true }), false);
  assert.equal(G.offersGhost({ player: race.player, humans: [1], relay: {} }), false);
});
