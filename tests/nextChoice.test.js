// The "Next choice" button (js/ui/nextChoice.js), the national champions' place in the last poll, the time that gets a track runner to
// nationals, and what a first race says (js/ui/firstRace.js).
import test from 'node:test';
import assert from 'node:assert/strict';

/** @type {Record<string, string>} */ const kept = {};
Object.assign(globalThis, { localStorage: { getItem: (/** @type {string} */ k) => kept[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept[k] = String(v); }, removeItem: () => {} } });
const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { answerMoment } = await import('../js/sim/moments.js');
const { NextChoice } = await import('../js/ui/nextChoice.js');
const F = await import('../js/ui/firstRace.js');
const M = await import('../js/game/manager.js');
const T = await import('../js/game/track.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const K = await import('../js/game/career.js');

/** a race of yours on a screen of nothing but its speed @param {number} seed */
function screen(seed) {
  const course = COURSES.find((c) => c.id === 'lavern'), f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 12 });
  const race = new Race(/** @type {any} */ ({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed, playerIds: [f.entrants[5].ath.id], raceDay: true }));
  race.moments = true;
  const v = { race, root: /** @type {any} */ ({ querySelectorAll: () => [] }), state: { speed: 2 }, rival: null, setSpeed: (/** @type {number} */ s) => { v.state.speed = s; } };
  return { race, v: /** @type {any} */ (v), n: new NextChoice(/** @type {any} */ (v)) };
}

test('next choice: fast until the race asks, then the speed you had, and never into the finish', () => {
  const { race, v, n } = screen(3), P = race.player;
  let stops = 0, asked = 0;
  for (let i = 0; i < 40000 && !race.done; i++) {
    if (P.moment && !P.moment.held) { assert.equal(n.on, false, 'still running on with a question up'); asked++; answerMoment(race, P, false); }
    if (!n.on && !n.over(P)) { n.press(); if (n.on) assert.equal(v.state.speed, 8); }
    race.step(0.1);
    if (n.on && n.note()) { stops++; assert.equal(v.state.speed, 2); }
    if (n.on) assert.ok(race.D - P.s >= 330, 'on past where the finish is yours');
  }
  assert.ok(stops > 0 && asked > 0, `stopped ${stops} times, asked ${asked}`);
});
test('next choice: a speed picked stays; a press of anything else goes back to yours', () => {
  const { v, n } = screen(4);
  n.press(); n.stop(); assert.equal(v.state.speed, 2);
  n.press(); v.state.speed = 16; n.stop(true); assert.equal(v.state.speed, 16);
});

test('a first race: told apart from anyone who has run one', () => {
  assert.equal(F.firstRace(), true);
  assert.match(F.helpWith('steer'), /← →/);
  F.ranOne(); assert.equal(F.firstRace(), false);
  delete kept['harrier.raced']; kept['harrier.records'] = JSON.stringify({ v: 1, best: { a: 1 } });
  assert.equal(F.firstRace(), false, 'an older player told how to run');
});

test('the national champions are first in the last poll, and in their state', () => {
  const d = M.newDynasty({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[2], build: 'contender', coach: 'T' }), last = M.poll(d).at(-1);
  d.natl = { s: d.season, id: last.id };
  const p = M.poll(d);
  assert.equal(p[0].id, last.id); assert.equal(p.length, 25);
  assert.ok(p.every((x, i) => !i || p[i - 1].r >= x.r), 'the ratings go up somewhere');
  assert.equal(new Set(p.map((x) => x.id)).size, 25);
  d.natl = { s: d.season, id: d.team.id };
  assert.equal(M.poll(d)[0].me, true); assert.equal(M.stateRank(d), 1); assert.equal(M.seasonReview(d).rank, 1);
  d.natl = { s: d.season - 1, id: d.team.id };
  assert.equal(M.poll(d).findIndex((x) => x.me) === 0, M.poll({ ...d, natl: undefined }).findIndex((x) => x.me) === 0, "last year's still count");
});

test('the time for nationals: in each race week until it is run, and what it was after the last chance', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 9 });
  c.wi = c.sched.length; T.startTrack(c, [1600]);
  const st = c.sched.findIndex((x) => x.type === 'meet' && x.meet.key === 'tstate'), state = K.meetOf(c.sched[st]);
  c.wi = st - 1; assert.equal(T.needLine(c, K.meetOf(c.sched[st - 1])), '', 'a high schooler told of nationals before State');
  c.wi = st; assert.equal(T.needLine(c, state), 'For Outdoor Nationals: top 3, or under 4:16.00, no time yet.');
  c.year = 4; c.wi = c.sched.length; c.part = 'xc'; K.endSeason(c); K.goToCollege(c, K.collegeOffers(c)[0]);
  c.wi = c.sched.length; T.startTrack(c, [5000]);
  const at = c.sched.findIndex((x) => x.type === 'meet' && x.meet.key === 'tconf'), meet = K.meetOf(c.sched[at]), first = c.sched.findIndex((x) => x.type === 'meet');
  c.wi = first; assert.match(T.needLine(c, K.meetOf(c.sched[first])), /^For the (First Round|Qualifier): under 1\d:\d\d\.\d\d, no time yet\.$/);
  c.wi = first - 1; assert.equal(T.needLine(c, null), '');
  c.wi = at; assert.match(T.needLine(c, meet), /^Last chance for the (First Round|Qualifier)/);
  c.wi = at + 1; assert.match(T.needLine(c, null), /^The (First Round|Qualifier) took 1\d:\d\d\.\d\d\.$/);
  c.qual.tlist = true; assert.equal(T.needLine(c, null), '');
});
