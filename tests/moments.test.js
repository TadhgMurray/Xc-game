// Moments in a race (sim/moments.js): go with a move, bring a teammate, kick for home, and the
// breakdown afterward; a coach's Go call; and coach mode's questions between weeks (coachEvents.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race, GO_M } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const MO = await import('../js/sim/moments.js');
const M = await import('../js/game/manager.js');
const CE = await import('../js/game/coachEvents.js');
const { shape5k } = await import('../js/game/workouts.js');
const { HS_TEAMS } = await import('../js/data/names.js');

/** a 5K at LaVern Gibson with the player one of the field, everyone fresh */
function playerRace(seed, moments = true) {
  const rng = new RNG(seed), course = COURSES.find((c) => c.id === 'lavern');
  const f = makeField(rng, { divKey: 'hsB', nTeams: 12 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[5].ath.id], raceDay: true });
  race.moments = moments;
  return race;
}
/** run it, answering each moment with policy(moment) (null: leave it) */
function runWith(race, policy) {
  const P = race.player, seen = { move: 0, pack: 0, kick: 0 };
  for (let g = 0; !race.done && g < 20000; g++) {
    if (P.moment) {
      const m = P.moment, y = policy(m);
      if (!m.seen) { m.seen = true; seen[m.k]++; }
      if (y != null) MO.answerMoment(race, P, y);
    }
    race.step(0.25);
  }
  return seen;
}

test('moments: none unless the race offers them, and few enough not to nag', () => {
  const off = playerRace(1, false);
  runWith(off, () => true);
  assert.ok(off.player.tally, 'the player keeps a tally');
  assert.equal(off.player.tally.moves.length, 0);
  const on = playerRace(2);
  const seen = runWith(on, () => null);
  assert.ok(seen.move >= 1 && seen.move <= 8, `moves offered: ${seen.move}`);
  assert.equal(seen.kick, 1, 'one kick offer');
  // a move left alone is let go
  assert.ok(on.player.tally.moves.every((x) => !x.went));
});

test('moments: kicking when offered beats not kicking, through the race model', () => {
  let gain = 0, paid = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const a = playerRace(seed), b = playerRace(seed);
    runWith(a, (m) => (m.k === 'kick' ? true : null));
    runWith(b, (m) => (m.k === 'kick' ? false : null));
    assert.ok(a.player.tally.kickAt != null, 'the kick is tallied');
    assert.equal(b.player.tally.kickAt, null);
    gain += (b.player.time - a.player.time) / 20; if (a.player.time < b.player.time) paid++;
  }
  assert.ok(gain > 15 && paid >= 18, `${gain.toFixed(1)} s on average, better in ${paid} of 20`);
});

test('moments: going with a move holds his pace, bringing a teammate makes you their pack leader', () => {
  let went = 0, closed = 0;
  for (let seed = 1; seed <= 20; seed++) { // (one race in four or so has no move to go with, and a few you're on them already)
    const race = playerRace(seed), P = race.player;
    let covered = false, packed = null, closing = 0;
    for (let g = 0; !race.done && g < 20000; g++) {
      const m = P.moment;
      if (m?.k === 'move' && !covered) {
        MO.answerMoment(race, P, true);
        assert.ok(P.cover && P.cover.who === m.who, 'covering him');
        covered = true;
      } else if (m?.k === 'pack' && !packed) { packed = m.who; MO.answerMoment(race, P, true); }
      else if (m) MO.answerMoment(race, P, false);
      if (P.cover && !P.done && P.cover.who.s - P.s > 3 && !P.ctrl.surge) {
        // closing on him: never slower than the dial asks, and quicker when he's getting away
        const t = race.playerTarget(P), dial = race.effortRef(P) * P.ctrl.effort;
        assert.ok(t >= dial - 1e-9, 'not slower than the dial');
        if (t > dial + 1e-6) closing++;
      }
      race.step(0.25);
    }
    if (covered) went++;
    if (closing) closed++;
    if (packed) assert.equal(packed.packLeader, P.ath.id);
    const lines = MO.breakdown(race, P).map((x) => x.t).join('\n');
    if (covered) assert.match(lines, /You went with [1-9]\d* moves? and let/);
  }
  assert.ok(went >= 10, `a move came in ${went} of 20`);
  assert.ok(closed >= went * 0.7, `went after them in ${closed} of ${went}`);
});

test('moments: the dial takes back over from a covered move or the kick', async () => {
  const { takeDial } = await import('../js/sim/race.js');
  const race = playerRace(2), P = race.player;
  for (let g = 0; g < 1200; g++) race.step(0.25);
  P.ctrl.kick = true;
  P.cover = { who: race.order[0], until: race.t + 40 };
  takeDial(race, P);
  assert.equal(P.ctrl.kick, false);
  assert.equal(P.cover, null);
});

test('breakdown: places, the kick and the reserve, and a coach debrief per runner', () => {
  const race = playerRace(4);
  runWith(race, (m) => (m.k === 'kick'));
  const L = MO.breakdown(race, race.player);
  assert.ok(L.length >= 2);
  assert.ok(L.some((x) => /kick/i.test(x.t)), L.map((x) => x.t).join(' / '));
  const team = race.runners[10].teamId;
  const r2 = playerRace(4, false);
  r2.tallyTeam(team);
  r2.simulateToEnd(0.25);
  for (const r of r2.runners.filter((x) => x.teamId === team)) assert.match(MO.debrief(r2, r), /, \d+(st|nd|rd|th)/);
});

test("a coach's Go: top speed from 1200 m out, and it costs a runner sent too soon", () => {
  const race = playerRace(5, false);
  const r = race.runners[20];
  while (race.legEnd(r) - r.s > GO_M - 100) race.step(0.25);
  race.call(r, 'go');
  race.decide(r);
  assert.ok(r.target > r.ph.vmax * 0.95, `going: ${r.target} of ${r.ph.vmax}`);
  // sent at 3 km out it's a push, not the kick
  const b = playerRace(5, false), q = b.runners[20];
  while (b.legEnd(q) - q.s > 3000) b.step(0.25);
  q.cover = null; q.coverSeen = null; // (going with somebody's move is theirs to do)
  for (const r of b.runners) r.es = r.vEq;
  b.call(q, 'go');
  b.decide(q);
  assert.ok(q.target < q.ph.vmax * 0.95);
});

// a program made from a fixed seed (newDynasty draws its seed from Math.random)
function dyn(seed = 7) {
  const r = new RNG(seed), keep = Math.random;
  Math.random = () => r.next();
  try { return M.newDynasty({ tier: 'hs', sex: 'M', region: 'Southwest', team: HS_TEAMS.Southwest[0], build: 'contender', coach: 'Coach Test' }); } finally { Math.random = keep; }
}

test('coach events: now and then, never two weeks running, and the answers count', () => {
  const d = dyn();
  // heavy legs: cutting the session freshens the seven at a little fitness
  d.ev = { k: 'flat', key: `${d.season}:${d.part ?? 'xc'}:${d.wi}` };
  const a = d.roster.find((x) => d.lineup.includes(x.id) && !x.injury);
  a.fatigue = 0.9;
  const fit = a.fitness;
  CE.answerEvent(d, true);
  assert.ok(Math.abs(a.fatigue - 0.75) < 1e-9 && a.fitness < fit);
  // left alone, a question is a no when the week is trained
  d.ev = { k: 'teamRun', key: `${d.season}:${d.part ?? 'xc'}:${d.wi}` };
  const lead = d.roster.find((x) => x.pers === 'leader');
  M.advanceWeek(d);
  assert.equal(CE.eventOf(d), null);
  if (lead) assert.ok(d.log.some((l) => /stayed on the roads/.test(l.text)));
  M.nextWeek(d);
  const kinds = new Set();
  let n = 0, prev = false, raceUp = null;
  for (let g = 0; g < 40 && M.current(d); g++) {
    const ev = CE.eventOf(d);
    if (ev) {
      assert.ok(!prev, 'not two weeks running');
      kinds.add(ev.k); n++;
      assert.ok(CE.eventCard(d, ev), 'a card for it');
      if (ev.k === 'raceUp' && !raceUp) {
        raceUp = ev;
        const a = d.roster.find((x) => x.id === ev.id), buy = a.buy;
        CE.answerEvent(d, true);
        assert.ok(d.lineup.includes(ev.id) && !d.lineup.includes(ev.out), 'in the seven, in for the weakest');
        assert.ok(a.buy > buy);
        assert.equal(CE.eventOf(d), null, 'answered');
      }
    }
    prev = !!ev;
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) { const r = M.buildMeet(d, e.meet); r.simulateToEnd(0.5); M.recordMeet(d, r, e.meet); }
    if (M.nextWeek(d) !== 'ok') break;
  }
  assert.ok(n >= 2, `events in a season: ${n}`);
});

test('coach: a workout only says slower when the runner really is', () => {
  let read = 0, down = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const d = dyn(seed), was = new Map();
    for (let w = 0; w < 30; w++) {
      M.advanceWeek(d);
      for (const g of Object.values(d.tw?.groups ?? {})) for (const r of g?.rows ?? []) {
        const a = M.byId(d, r.id);
        if (!a || !r.shape) continue;
        const t = shape5k(a);
        if (was.has(a.id)) { read++; if (r.trend < 0) { down++; assert.ok(t - was.get(a.id) > 2.3, `${r.trend} s, and really ${(was.get(a.id) - t).toFixed(1)}`); } }
        was.set(a.id, t);
      }
      if (M.nextWeek(d) === 'season-end') break;
    }
  }
  assert.ok(read > 100 && down < read * 0.1, `${down} of ${read}`);
  // a save from before the runners' real shapes were kept
  const d = dyn(3);
  M.advanceWeek(d);
  for (const a of d.roster) { delete a.est1; if (a.est0) delete a.est0.t; }
  assert.doesNotThrow(() => { M.nextWeek(d); M.advanceWeek(d); });
});

test("coach: the week report gives the seven's 5K shape, and the race keeps each runner's tally", () => {
  const d = dyn(9);
  let line = null;
  for (let g = 0; g < 30 && !line; g++) {
    const e = M.current(d);
    const rep = M.advanceWeek(d);
    line = rep.news.find((l) => /5K shape/.test(l.t)) ?? null;
    if (e.type === 'meet' && !M.meetSkipped(d, e)) {
      const r = M.buildMeet(d, e.meet);
      assert.ok(r.runners.filter((x) => x.teamId === d.team.id).every((x) => x.tally));
      r.simulateToEnd(0.5); M.recordMeet(d, r, e.meet);
    }
    M.nextWeek(d);
  }
  assert.ok(line, 'a shape line in season');
  assert.match(line.t, /5K shape: \d+:\d\d on average(, .* since the season began)?\.$/);
});

test('moments: "not yet" to an early kick is asked again in the last 200 m', () => {
  let again = 0;
  for (const seed of [1, 2, 3]) {
    const race = playerRace(seed), P = race.player, asked = [];
    runWith(race, (m) => { if (m.k !== 'kick') return null; asked.push(race.legEnd(P) - P.s); return asked.length > 1; });
    if (asked.length && asked[0] >= MO.KICK_LATE) { assert.ok(asked.length >= 2, `asked once at ${asked[0]} m`); assert.ok(asked[1] < MO.KICK_LATE); again++; }
  }
  assert.ok(again >= 1, 'an early kick was offered');
});

test('breakdown: a steady slide is not "still in your place"', () => {
  const race = { course: { track: false }, D: 8000, splitAt: [1000, 2000, 3000, 4000, 5000, 6000, 7000], csNow: () => 5 };
  const r = { kmPlace: [10, 12, 14, 16, 18, 20, 22], place: 24, time: 1500, ph: { vmax: 7, kickEff: 1, dprime: 300 }, bonks: 0,
    tally: MO.newTally(), ath: { id: 'x' } };
  const L = MO.breakdown(race, r).map((x) => x.t).join(' ');
  assert.ok(!/and still /.test(L), L);
  assert.ok(/slipped back/.test(L), L);
});

test('moments: a question waits for a jump or a hill, keeps its whole time, and is never lost', () => {
  // hay bales every so often, the player leaving everything alone or letting go wherever they can
  let held = 0;
  for (const letgo of [false, true]) for (const seed of [1, 2, 3]) {
    const race = playerRace(seed), P = race.player;
    race.track.features = [...race.track.features, ...Array.from({ length: 30 }, (_, i) => ({ type: 'hay', at: 700 + i * 130, s0: 0, s1: 0 }))].filter((f, i, a) => f.type !== 'hay' || a.indexOf(f) === i);
    let m0 = null, was = false;
    for (let g = 0; !race.done && g < 20000; g++) {
      if (P.s > 150) P.ctrl.letgo = letgo;
      race.step(0.25);
      const m = P.moment;
      if (m && m !== m0) { m0 = m; was = !!m.held; if (was) { held++; m.at0 = race.t; m.len = m.until - m.t; MO.answerMoment(race, P, true); assert.equal(P.moment, m, 'no answer before it is asked'); } }
      if (m && was && !m.held) {
        was = false;
        assert.ok(race.t - m.at0 <= 10.5, `held ${race.t - m.at0} s`);
        if (isFinite(m.until)) assert.ok(Math.abs(m.until - m.t - m.len) < 0.01 && Math.abs(m.t - race.t) < 0.3, 'its whole time to answer');
      }
    }
  }
  assert.ok(held >= 3, `${held} waited`);
});
test('moments: with nothing pressed the race is the same to the last hundredth, questions or none', () => {
  for (const seed of [1, 2, 3]) {
    const t = [false, true].map((on) => { const race = playerRace(seed, on); runWith(race, () => null); return race.results().map((x) => `${x.r.idx} ${x.r.time}`).join(); });
    assert.equal(t[1], t[0]);
  }
});
