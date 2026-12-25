// The race nobody sees that is run before the gun (ui/raceWarm.js): it must leave the race to come exactly as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kinds, fingerprint } from './raceKinds.mjs';
import { raceWarmer, likeRace } from '../js/ui/raceWarm.js';

const all = await kinds('');

test('a race warmed up for is the race it would have been', () => {
  for (const k of ['dual', 'moments', 't1500']) {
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
