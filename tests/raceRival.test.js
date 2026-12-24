// Your rival in a race (js/game/raceRival.js): picked the same way every time, and the race none the wiser.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { Rival, offersRival, pickRival } = await import('../js/game/raceRival.js');

/** @param {number} seed */
function makeRace(seed, k = 5) {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 4 });
  return new Race({ course: COURSES.find((c) => c.id === 'vcp'), divKey: 'hsB', distance: 2500, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[k].ath.id], raceDay: true });
}
function run(race, rival) {
  Object.assign(race.player.ctrl, { touched: true, effort: 1.02 });
  while (!race.done) { race.step(0.1); rival?.note(); }
  return race.results().map((x) => `${x.r.idx} ${x.r.time}`).join('\n');
}

test('the rival is near your level and from another team', () => {
  for (let k = 0; k < 20; k++) {
    const race = makeRace(3, k), P = race.player, R = pickRival(race);
    assert.ok(R && R !== P && R.teamId !== P.teamId);
    const better = race.runners.filter((r) => r !== P && r.teamId !== P.teamId && Math.abs(r.ph.cs - P.ph.cs * 1.003) < Math.abs(R.ph.cs - P.ph.cs * 1.003));
    assert.equal(better.length, 0);
    assert.equal(pickRival(race), R, 'the same one asked again');
  }
});
test('a career rival in the field comes first; a team race against only your own team still has one', () => {
  const race = makeRace(3), far = race.runners.find((r) => r.teamId !== race.player.teamId && r !== pickRival(race));
  race.watch = [{ id: far.ath.id, w: 1, l: 0 }];
  assert.equal(pickRival(race), far);
  race.watch = [{ id: 'not here' }];
  assert.notEqual(pickRival(race), null);
  const own = { player: race.player, runners: race.runners.filter((r) => r.teamId === race.player.teamId) };
  assert.equal(pickRival(own).teamId, race.player.teamId);
});
test('a rival changes nothing in the race: the same seed, the same results', () => {
  const plain = run(makeRace(5)), race = makeRace(5), R = new Rival(race, pickRival(race));
  assert.equal(run(race, R), plain);
  const [line] = R.lines(), won = race.player.time < R.r.time;
  assert.match(line.t, won ? /^You beat your rival, .+ by [\d.:]+/ : /^Your rival, .+, beat you by [\d.:]+/);
  assert.equal(R.settled, true);
  assert.equal(R.ahead, won);
});
test('one in a race of your own only', () => {
  const race = makeRace(3);
  assert.equal(offersRival(race), true);
  assert.equal(offersRival({ player: race.player, humans: [1, 2], runners: race.runners }), false);
  assert.equal(offersRival({ player: race.player, humans: [1], runners: race.runners, online: true }), false);
  assert.equal(offersRival({ player: race.player, humans: [1], runners: race.runners, relay: {} }), false);
});
