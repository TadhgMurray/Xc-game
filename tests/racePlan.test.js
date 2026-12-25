// Planning a race (js/game/racePlan.js): where flags go, the reminder, what the results say, and the race left alone.
import test from 'node:test';
import assert from 'node:assert/strict';
const { RacePlan, placeFor, offersPlan } = await import('../js/game/racePlan.js');
const { RNG } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');

/** @param {number} seed */
function makeRace(seed) {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 6 });
  const race = new Race({ course: COURSES.find((c) => c.id === 'vcp'), divKey: 'hsB', distance: 5000, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[12].ath.id], raceDay: true });
  race.player.ctrl.auto = true;
  return race;
}
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.time}`).join('\n');
/** @param {any} race @param {any} plan @param {(P: any) => void} [drive] */
function run(race, plan, drive) {
  const seen = [];
  while (!race.done) { drive?.(race.player); race.step(0.1); plan?.note(); if (plan?.text && plan.text !== seen.at(-1)) seen.push(plan.text); }
  return seen;
}

test('plan: flags stay off the start, the line and each other', () => {
  assert.equal(placeFor([], 0, 5000), 200); assert.equal(placeFor([], 5000, 5000), 4900); assert.equal(placeFor([], 2503, 5000), 2500);
  assert.equal(placeFor([{ k: 'surge', s: 2500 }], 2600, 5000), null);
  assert.equal(offersPlan(makeRace(1)), true);
});

test('plan: each flag is called once, and the race is the same with it', () => {
  const a = makeRace(5), b = makeRace(5), plan = new RacePlan(b, [{ k: 'home', s: 4200 }, { k: 'surge', s: 2000 }]);
  run(a, null); const seen = run(b, plan);
  assert.equal(table(a), table(b));
  assert.equal(seen.length, 2); assert.match(seen[0], /^Surge here/); assert.match(seen[1], /^Go for home/);
});

test('plan: the results say whether you did it', () => {
  const race = makeRace(6), plan = new RacePlan(race, [{ k: 'surge', s: 1500 }, { k: 'home', s: 4300 }]);
  run(race, plan, (P) => { P.ctrl.auto = !(P.s > 1500 && P.s < 1560); P.ctrl.surge = !P.ctrl.auto; });
  const L = plan.lines(); assert.equal(L.length, 2);
  assert.match(L[0].t, /^You planned to surge at 1\.5 km, and did: \d+\w\w there and (still )?\d+\w\w 400 m on/);
  assert.match(L[1].t, /at the line/);
  if (process.env.SHOW) console.log(L);
});

test('plan: skipped to the results, only flags you came to are spoken of', () => {
  const race = makeRace(7), plan = new RacePlan(race, [{ k: 'surge', s: 1500 }, { k: 'home', s: 4300 }]);
  while (race.player.s < 1600) { race.step(0.1); plan.note(); }
  race.simulateToEnd(0.25);
  const L = plan.lines(); assert.equal(L.length, 1); assert.match(L[0].t, /at the line/);
  assert.equal(new RacePlan(race, []).lines().length, 0);
});
