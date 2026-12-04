// Headless checks for the simulation and the two long-form modes. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race, scoreTeams } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const K = await import('../js/game/career.js');
const M = await import('../js/game/manager.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

function race(courseId, divKey, seed = 1) {
  const rng = new RNG(seed);
  const course = COURSES.find((c) => c.id === courseId);
  const f = makeField(rng, { divKey, nTeams: 12 });
  const r = new Race({ course, divKey, distance: raceDistance(course, divKey), entrants: f.entrants, teams: f.teams, scoring: scoringFor(divKey.startsWith('pro') ? 'pro' : divKey.startsWith('hs') ? 'hs' : 'college'), seed });
  r.simulateToEnd(0.25);
  return r;
}

test('every course runs to completion for its divisions', () => {
  for (const c of COURSES) {
    const r = race(c.id, c.id === 'parliament' || c.id === 'bathurst' || c.id === 'cinque' || c.id === 'holyrood' || c.id === 'moesgaard' ? 'proM' : 'hsB');
    assert.ok(r.done, c.id);
    assert.equal(r.results().length, r.runners.length);
  }
});

test('winning times are in a believable range', () => {
  const hs = race('vcp', 'hsB', 3).results()[0].r.time;
  assert.ok(hs > 14 * 60 && hs < 17.5 * 60, `HS 5K at VCP: ${hs}`);
  const col = race('lavern', 'colM', 4).results()[0].r.time;
  assert.ok(col > 22 * 60 && col < 25.5 * 60, `college 8K: ${col}`);
});

test('cross country team scoring: five score, six and seven displace, tiebreak on the sixth', () => {
  const R = (teamId) => ({ teamId });
  const order = ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'A', 'B', 'C'].map(R);
  const s = scoreTeams(order, { scorers: 5, max: 7 });
  assert.equal(s[0].teamId, 'A');
  assert.equal(s[0].score, 1 + 3 + 5 + 7 + 9);
  assert.equal(s[1].score, 2 + 4 + 6 + 8 + 10);
  assert.ok(!s.some((x) => x.teamId === 'C'), 'a one-runner team does not score');
});

test('a career season plays from week 1 to the off-season', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'West', school: HS_TEAMS.West[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
  let st = 'ok', meets = 0;
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) { const r = K.buildMeet(c, e.meet); r.simulateToEnd(0.25); K.recordMeet(c, r, e.meet); meets++; }
    st = K.nextWeek(c);
  }
  assert.equal(st, 'season-end');
  assert.ok(meets >= 5);
  assert.equal(K.endSeason(c), 'next');
  assert.equal(c.year, 2);
});

test('a manager season, then graduation and recruiting', () => {
  const d = M.newDynasty({ tier: 'college', sex: 'M', team: COLLEGES[0], build: 'contender', coach: 'T' });
  assert.equal(d.lineup.length, 7);
  let st = 'ok';
  while (st === 'ok') {
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) { const r = M.buildMeet(d, e.meet); r.simulateToEnd(0.25); M.recordMeet(d, r, e.meet); }
    st = M.nextWeek(d);
  }
  const before = d.roster.length;
  const { grads } = M.beginOffseason(d);
  assert.equal(d.roster.length, before - grads.length);
  d.prospects.slice(0, M.slots(d)).forEach((p) => (p.offered = true));
  M.signingDay(d);
  assert.equal(d.season, 2);
  assert.ok(d.roster.length >= 9);
  assert.equal(d.wi, 0);
});
