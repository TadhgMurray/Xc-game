// Timing jumps (js/sim/jumpTiming.js): untouched the race is the same; tapped, a little won or lost, and capped.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const J = await import('../js/sim/jumpTiming.js');
const { packCtrl } = await import('../js/net/lockstep.js');

const HAY = COURSES.find((c) => c.features.some((f) => f.type === 'hay'));
/** @param {boolean} steeple @param {number} seed */
function makeRace(steeple, seed) {
  const course = steeple ? TRACKS.find((c) => !c.indoor && c.lap === 400) : HAY, div = steeple ? 'colM' : 'hsB';
  const f = makeField(new RNG(seed), { divKey: div, nTeams: 4 }), entrants = steeple ? f.entrants.slice(0, 12) : f.entrants;
  // (a runner's hurdling goes by their id, which is new each time a field is made: the same field needs the same ids)
  entrants.forEach((e, i) => { e.ath.id = `t${i}`; });
  return new Race({ course, divKey: div, distance: steeple ? 3001 : raceDistance(course, div), entrants, teams: f.teams,
    scoring: scoringFor(steeple ? 'college' : 'hs'), seed, playerIds: [entrants[3].ath.id], raceDay: true });
}
/** @param {(d: number) => boolean} [when] tap this far from the jump, if ever */
function run(steeple, seed, when) {
  const race = makeRace(steeple, seed), P = race.player;
  while (!race.done && race.t < 5000) {
    const a = when && J.jumpAhead(race, P, J.REACH);
    if (a && when(a.at - P.s)) P.ctrl.jump = true;
    race.step(1 / 60);
  }
  return { race, P, table: race.results().map((x) => `${x.r.idx} ${x.r.time} ${x.r.falls}`).join('\n') };
}
const at = (off) => (d) => d <= J.TAKEOFF + off;

test('jumps are there to time in both kinds of race', () => {
  assert.ok(J.jumpsOf(makeRace(false, 1)).length >= 1);
  assert.equal(J.jumpsOf(makeRace(true, 1)).length, 35);
});
for (const steeple of [false, true]) {
  test(`${steeple ? 'steeplechase' : 'hay bales'}: a control never used, or offered and not taken, leaves the race the same`, () => {
    const a = run(steeple, 4), b = run(steeple, 4, () => false);
    assert.equal(a.table, b.table);
    assert.equal(a.P.tap ?? null, null);
  });
  test(`${steeple ? 'steeplechase' : 'hay bales'}: clean taps win a little, early ones lose a little`, () => {
    const c = run(steeple, 4, at(0)), e = run(steeple, 4, at(4));
    assert.equal(c.P.taps.clean, c.P.taps.n);
    assert.ok(c.P.taps.n > 0 && c.P.taps.dt < 0 && c.P.taps.dt >= -J.RACE_CAP - 1e-9);
    assert.ok(e.P.taps.clean === 0 && e.P.taps.dt > 0 && e.P.taps.dt <= J.RACE_CAP + 1e-9);
    assert.match(J.tapLine(c.P).t, /clean/);
  });
}
test('off for auto pace, relays and online, and never sent', () => {
  const race = makeRace(false, 1), P = race.player, first = J.jumpsOf(race)[0];
  P.s = first.at - 5;
  assert.equal(J.jumpAhead(race, P, 20), first);
  P.ctrl.auto = true; assert.equal(J.jumpAhead(race, P, 20), null); P.ctrl.auto = false;
  race.online = true; assert.equal(J.jumpAhead(race, P, 20), null);
  assert.deepEqual(packCtrl({ ...P.ctrl, jump: true }), packCtrl({ ...P.ctrl, jump: false }));
});
if (process.argv.includes('--table')) {
  for (const steeple of [false, true]) {
    const n = 40, sum = [0, 0, 0], falls = [0, 0, 0];
    for (let s = 1; s <= n; s++) [undefined, at(0), at(4)].forEach((w, i) => { const x = run(steeple, s, w); sum[i] += x.P.time / n; falls[i] += x.P.falls ?? 0; });
    console.log(steeple ? 'steeple 3000' : `hay ${HAY.id}`, 'untouched', sum[0].toFixed(2), 'clean', (sum[1] - sum[0]).toFixed(2), 'early', (sum[2] - sum[0]).toFixed(2), 'falls', falls.join('/'));
  }
}
