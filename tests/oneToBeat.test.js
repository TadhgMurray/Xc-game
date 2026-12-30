// The one to beat (sim/moments.js): now and then, in a close team race, the race's question is who decides it. It takes a
// question's place and never adds one. Imported by sim.test.js; also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { scoreTeams } = await import('../js/sim/scoring.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const MO = await import('../js/sim/moments.js');

/** a 5K run until the one to beat is asked, or to the end: the race, and the questions put */
function until(seed) {
  const course = COURSES.find((c) => c.id === 'lavern'), f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 12 }), t = f.entrants[(seed * 7) % f.entrants.length].teamId;
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed,
    playerIds: [f.entrants.filter((e) => e.teamId === t)[seed % 5].ath.id], raceDay: true });
  race.moments = true;
  const P = race.player, asked = [];
  while (!race.done) {
    race.step(0.25);
    if (P.moment && !P.moment.held && !asked.includes(P.moment)) { asked.push(P.moment); if (P.moment.k === 'one') break; }
  }
  return { race, P, asked, seed };
}
const found = [];
// (about one race in ten over 160 of them, in streaks: 2 in the first 80, 14 in the next)
for (let seed = 81; seed <= 120 && found.length < 4; seed++) { const x = until(seed); if (x.P.moment?.k === 'one') found.push(x); }

test('the one to beat: asked now and then, and passing them does put the team up', () => {
  assert.ok(found.length >= 3, `${found.length} in 40 races`);
  for (const { race, P } of found) {
    const m = P.moment, now = race.standings(), S = scoreTeams(now, race.scoring), mine = S.findIndex((t) => t.teamId === P.teamId);
    assert.ok(m.who.s > P.s && m.who.teamId !== P.teamId && m.one.gap <= 60);
    const then = now.filter((r) => r !== P); then.splice(then.indexOf(m.who), 0, P);
    const to = scoreTeams(then, race.scoring).findIndex((t) => t.teamId === P.teamId);
    assert.ok(to < mine); assert.equal(m.one.to, to + 1); assert.equal(m.one.over, S[mine - 1].teamId);
    // (a teammate of theirs can have gone by them since it was asked, in the same step)
    assert.ok(Math.abs(now.filter((r) => r.teamId === m.who.teamId && r.s >= m.who.s).length - m.one.n) <= 1);
  }
});
test('the one to beat: going closes the gap and gives up with something left; the results say how the team race went', () => {
  let closed = 0;
  for (const { race, P } of found) {
    const { who, one } = P.moment;
    MO.answerMoment(race, P, true);
    assert.equal(P.cover?.who, who);
    let best = one.gap;
    while (P.cover) { race.step(0.25); best = Math.min(best, who.s - P.s); if (P.done) break; }
    assert.ok(P.done || P.w >= P.ph.dprime * 0.1, 'not run dry by the chase');
    if (best < one.gap - 5) closed++;
    let again = 0;
    while (!race.done) { race.step(0.25); if (P.moment?.k === 'one') again++; }
    assert.equal(again, 0, 'once a race');
    assert.ok(MO.breakdown(race, P).some((l) => /^You went after /.test(l.t)));
  }
  assert.ok(closed >= found.length - 1, `${closed} of ${found.length}`);
});
test('the one to beat: left alone, nothing changes for you, and it is your own race', () => {
  const { race, P } = until(found[0].seed);
  assert.equal(P.moment?.k, 'one', 'the same race asks the same again');
  while (!race.done) race.step(0.25);
  assert.equal(P.tally.one.went, false);
  assert.ok(MO.breakdown(race, P).some((l) => /^You ran your own race/.test(l.t)));
});
