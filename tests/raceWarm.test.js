// The race nobody sees that is run before the gun (ui/raceWarm.js): it must leave the race to come exactly as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { kinds, fingerprint } from './raceKinds.mjs';
import { raceWarmer, likeRace, warmAgain } from '../js/ui/raceWarm.js';
import { Race } from '../js/sim/race.js';

const all = await kinds('');

test('a race warmed up for is the race it would have been', () => {
  for (const k of ['dual', 'moments', 't1500', 'r4x400', 'dmr']) {
    const was = fingerprint(all[k](5), 0.1), race = all[k](5), warm = raceWarmer(race);
    let n = 0;
    while (!warm(8)) assert.ok(++n < 5000, `${k} never ends`);
    assert.equal(race.t, 0);
    assert.equal(fingerprint(race, 0.1), was, k);
  }
});

test('it is run in short pieces, once for the course and once for the track', () => {
  const race = all.oval(5);
  assert.equal(raceWarmer(race)(8), true); // (the track has been run on above)
  const w = likeRace(race);
  assert.ok(w.runners.length <= 32);
  assert.notEqual(w.runners[0], race.runners[0]);
});

test('the end of a race is run before the gun too: falls, leans and the line', () => {
  const race = all.shelby210(5), seen = { fall: 0, lean: 0, in: 0 }, step = Race.prototype.step;
  Race.prototype.step = function (dt) {
    step.call(this, dt);
    for (const r of this.runners) { if (r.fall) seen.fall++; if (r.lean) seen.lean++; if (r.done) seen.in++; }
  };
  try {
    warmAgain();
    const warm = raceWarmer(race);
    for (let n = 0; !warm(8); n++) assert.ok(n < 5000, 'it never ends');
  } finally { Race.prototype.step = step; }
  assert.ok(seen.fall && seen.lean && seen.in, JSON.stringify(seen));
});

/** the names of what is kept on each part of a race @param {any} race */
const names = (race) => [race, race.track, ...race.runners, ...race.humans.map((/** @type {any} */ r) => r.ctrl)].map((o) => Object.keys(o).join());

test('a race and its runners are made with all they will ever keep: code made fast before the gun stays so', () => {
  for (const k of ['dual', 'moments', 'shelby210', 't1500', 'steeple']) {
    const race = all[k](5), was = names(race);
    assert.equal(new Set(race.runners.map((/** @type {any} */ r) => Object.keys(r).join())).size, 1, `${k}: runners alike`);
    fingerprint(race, 0.1); // (run to the end, every control used)
    assert.deepEqual(names(race), was, k);
    const again = all[k](5); // (its course kept from the first)
    assert.equal(Object.keys(again.track).join(), Object.keys(race.track).join(), `${k}: the track, new or kept`);
  }
});

test('the pictures keep nothing on a runner that a runner is not made with', async () => {
  const has = new Set(Object.keys(all.dual(5).runners[0])), dir = new URL('../js/render/', import.meta.url);
  for (const f of ['scene.js', 'chase.js', 'chaseRunner.js', 'sideView.js', 'pixelPeople.js', 'steadyPeople.js', 'spectators.js']) {
    const src = await readFile(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/\b(?:r|\(it\.r\))\.(_\w+|vl|dep) (?:\?\?|\+|-)?= /g)) assert.ok(has.has(m[1]), `${f}: ${m[1]} belongs in race.js makeRunner`);
  }
});
