import test from 'node:test';
import assert from 'node:assert/strict';
import { carried, chance, firstRest, restAt, restSide } from '../js/sim/afterLine.js';
import { Race } from '../js/sim/race.js';
import { makeField, scoringFor } from '../js/game/fields.js';
import { courseById, raceDistance } from '../js/data/courses.js';
import { dayFor } from '../js/sim/forecast.js';
import { mireOf } from '../js/sim/weather.js';
import { RNG } from '../js/util.js';

const people = Array.from({ length: 4000 }, (_, i) => ({ idx: i % 100, time: 900 + i * 0.37 }));

test('past the line some lie down, some sit, some walk it off, and nobody stays down for good', () => {
  const n = {}; for (const r of people) n[firstRest(r)] = (n[firstRest(r)] ?? 0) + 1;
  for (const k of ['lie', 'sit', 'fours', 'knees', 'hips', 'walk']) assert.ok(n[k] > 200, `${k} ${n[k]}`);
  for (const r of people.slice(0, 200)) {
    assert.deepEqual(restAt(r, 31), restAt(r, 31));
    assert.ok(['walk', 'hips'].includes(restAt(r, 120).what));
  }
  assert.ok(people.slice(0, 400).every((r) => ['lie', 'fours', 'sit', 'knees'].includes(firstRest({ ...r, bonk: {} }))), 'someone who came apart is down');
});

test('someone is carried off in about one race in eight, and never you', () => {
  let races = 0; for (let g = 0; g < 2000; g++) if (Array.from({ length: 80 }, (_, i) => ({ idx: i, time: 900 + g * 1.7 + i * 0.9 })).some((r) => carried(r, 80))) races++;
  assert.ok(races > 120 && races < 420, `${races} of 2000`);
  assert.ok(people.every((r) => !carried({ ...r, isPlayer: true }, 1)));
});

test('those who go down are out of the way, at the sides', () => {
  for (const r of people.slice(0, 300)) if (firstRest(r) === 'lie') for (const u of [0, 0.3, 0.49, 0.51, 0.8, 1]) assert.ok(Math.abs(restSide(r, u) - 0.5) > 0.3);
  assert.ok(chance(people[0], 1) >= 0 && chance(people[0], 1) < 1);
});

const falls = (/** @type {string} */ wx, seeds = [1, 2, 3]) => {
  const course = courseById('haywardhs'); let n = 0, slips = 0, down = 0, most = 0;
  for (const seed of seeds) {
    const F = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 8 }), r = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), seed, entrants: F.entrants, teams: F.teams, scoring: scoringFor('hs'), ...dayFor(course, seed, wx, 'midday') });
    const was = r.fallDown; r.fallDown = function (x, why) { n++; if (why === 'slip') slips++; return was.call(this, x, why); };
    while (r.finishers.length < r.runners.length && r.t < 2400) r.step(0.05);
    for (const x of r.runners) { if (x.falls) down++; most = Math.max(most, x.falls ?? 0); }
  }
  return { n, slips, down, most };
};
test('nobody slips on dry ground; in heavy rain many more go down', () => {
  const dry = falls('clear'), wet = falls('heavy');
  assert.equal(dry.slips, 0); assert.ok(wet.slips >= 4, `${wet.slips} slips`); assert.ok(wet.n > dry.n + 4, `${wet.n} against ${dry.n}`);
});

test('after days of rain most of a high school field goes down, some of them again and again', () => {
  const course = courseById('haywardhs'), bog = Array.from({ length: 200 }, (_, i) => i + 1).filter((s) => mireOf(/** @type {any} */ (dayFor(course, s, 'heavy', 'midday').forecast)) > 0.85).slice(0, 1), f = falls('heavy', bog);
  assert.ok(f.down > 25 && f.down <= 56, `${f.down} of 56 down`); assert.ok(f.most >= 3 && f.most <= 9, `${f.most} by one`);
});

test('on a track with the inside free they are in the first lane', () => {
  const course = courseById('hayward'), F = makeField(new RNG(4), { divKey: 'colM', nTeams: 2 });
  const r = new Race({ course, divKey: 'colM', distance: 5000, seed: 4, entrants: F.entrants.slice(0, 12), teams: F.teams, scoring: scoringFor('d1') });
  let wide = 0, n = 0;
  while (r.t < 500 && r.finishers.length === 0) {
    r.step(0.05);
    if (Math.round(r.t * 20) % 40 || r.t < 60) continue;
    for (const a of r.runners) { if (a.done) continue; n++; if (a.l > 1.6 && !r.runners.some((b) => b !== a && Math.abs(b.s - a.s) < 3 && b.l < a.l)) wide++; }
  }
  assert.ok(n > 500); assert.ok(wide / n < 0.04, `${(100 * wide / n).toFixed(1)}% out wide with nobody inside them`);
});
