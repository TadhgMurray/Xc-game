// A career in a real state (js/game/homeState.js): the numbers made from the state associations' own (js/data/stateMeets.js), a season
// that can be run in every state, who goes on from a round, the field from the state's schools, and careers from before states.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { waysText, OUT } from '../tools/stateways.mjs';
import { RNG } from '../js/util.js';
import { courseById } from '../js/data/courses.js';

const draw = new RNG(9);
Math.random = () => draw.next();
const H = await import('../js/game/homeState.js');
const HL = await import('../js/game/hsLeague.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const D = await import('../js/game/manager.js');
const O = await import('../js/game/oldSchool.js');

/** @param {string} state */
function start(state, n = 3, o = {}) {
  const s = H.schoolsIn(state)[n];
  return K.newCareer({ sex: 'M', talent: 'prospect', archetype: 'balanced', region: s.region, state, school: [s.name, s.short, ...s.colors], schoolId: s.id, seed: 11, ...o });
}
/** @param {any[]} sched */
const meets = (sched) => sched.flatMap((e) => (e.type === 'meet' ? [e] : []));
/** @param {any[]} sched @param {string} key */
const meet = (sched, key) => meets(sched).find((e) => e.meet.key === key)?.meet;

test("states: the game's numbers are the ones in stateMeets.js (node tools/stateways.mjs makes them again)", () => {
  assert.equal(readFileSync(OUT, 'utf8'), waysText());
});

test('states: every state has a season on courses there are, each round after the one it needs, and State in its own week', () => {
  for (const [k] of H.ALL_STATES) {
    const c = start(k);
    assert.equal(c.state, k);
    for (const sched of [c.sched, T.trackSchedule(c)]) {
      const track = sched !== c.sched, all = meets(sched), seen = new Set();
      sched.forEach((/** @type {any} */ e, /** @type {number} */ i) => assert.equal(e.week, i + 1, `${k}: week ${i + 1}`));
      for (const { meet: m } of all) {
        assert.ok(courseById(m.course), `${k} ${m.name}: ${m.course}`);
        assert.ok(!seen.has(m.key), `${k}: ${m.key} twice`);
        // (hsFall.js: Brooks' final is reached from Nationals too, and California's State sends its best there itself)
        if (m.needs && m.key !== 'brooks' && m.needs !== 'cif') assert.ok(seen.has(m.needs) && meet(sched, m.needs).qualify, `${k}: ${m.name} needs ${m.needs}`);
        seen.add(m.key);
      }
      assert.equal(all.find((e) => e.meet.key === (track ? 'tstate' : 'state'))?.week, track ? 12 : 9, k);
      for (const { meet: m } of all.filter((e) => e.meet.st && e.meet.qualify && !e.meet.qualify.std)) {
        const line = track ? H.wayLine(m, 1600) : H.wayLine(m);
        assert.match(line, /^[A-Z0-9][^—]*\.$/, `${k} ${m.name}: ${line}`);
        assert.ok(!/undefined|NaN|null/.test(line), line);
      }
    }
  }
});

test('states: Texas goes District, Area, Regional; Colorado by the season; Alabama asks for a place and a time', () => {
  const tx = T.trackSchedule(start('TX'));
  assert.deepEqual(meets(tx).slice(4, 8).map((e) => e.meet.name), ['District meet', 'Area meet', 'Regional meet', 'State championship']);
  assert.equal(meet(tx, 'tsect').qualify.top, 2);
  assert.deepEqual([meet(tx, 'tstate').st, H.stateClass('TX', true)], ['TX', '6A']);
  assert.equal(H.wayLine(meet(tx, 'tconf'), 1600), 'The top 4 go on.');
  const co = meet(T.trackSchedule(start('CO')), 'tconf').qualify;
  assert.equal(T.qualifiedBy({ place: 1, time: 300 }, co, 1600, undefined), null, 'a win is not enough: it is by time');
  assert.equal(T.qualifiedBy({ time: co.times[1600] }, co, 1600, undefined), 'time');
  const al = meet(T.trackSchedule(start('AL')), 'tsect').qualify;
  assert.equal(T.qualifiedBy({ place: 5, time: 284 }, al, 1600, undefined), 'place');
  assert.equal(T.qualifiedBy({ place: 5, time: 286 }, al, 1600, undefined), null, '4:45 is the state standard');
});

test('states: New York has schools of its own, and no coaching league, name or field that was there changes', () => {
  assert.equal(H.regionOfState('NY'), 'Northeast');
  assert.equal(H.schoolsIn('NY').filter((s) => s.named).length, 8);
  assert.ok(!HL.schools().some((s) => s.state === 'NY'));
  assert.ok(!HL.circles(H.schoolsIn('PA')[0].id, 'Northeast').region.some((id) => HL.schoolById(id)?.state === 'NY'));
  const c = start('NY'), m = meet(T.trackSchedule(c), 'tsect');
  assert.equal(meet(c.sched, 'state').course, 'queensbury');
  assert.equal(H.wayLine(m, 1600), 'The winner goes on. So does 2nd place with 4:15.87 or faster.');
  assert.equal(T.qualifiedBy({ place: 2, time: 255 }, m.qualify, 1600, undefined), 'time');
  assert.equal(T.qualifiedBy({ place: 3, time: 255 }, m.qualify, 1600, undefined), null);
  const d = D.newDynasty({ tier: 'hs', sex: 'M', region: 'Northeast', team: O.oldSchool(c)?.team ?? [], build: 'contender' });
  assert.equal(HL.stateOf(d.team.id, 'Northeast'), 'NY');
  assert.equal(HL.circles(d.team.id, 'Northeast').state.filter((id) => id in d.strength).length, 47, 'a coach there has the rest of the state to race');
});

test("states: a runner who misses State is told, with the place and time it took, and again in State's week", () => {
  const c = start('NY', 3, { talent: 'walkon' }), i = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'state');
  const e = c.sched.find((x) => x.type === 'meet' && x.meet.key === meet(c.sched, 'state').needs);
  assert.ok(e?.type === 'meet');
  for (const a of Object.keys(c.ath.a)) /** @type {any} */ (c.ath.a)[a] = 5; // (last)
  for (const m of c.mates) for (const a of Object.keys(m.a)) /** @type {any} */ (m.a)[a] = 5;
  c.wi = c.sched.indexOf(e);
  assert.ok(!K.squadFor(c, e.meet).jv, 'a round of State has no JV race');
  const race = K.buildMeet(c, e.meet);
  if (race.player?.ctrl) race.player.ctrl.auto = true;
  race.simulateToEnd(0.5);
  const said = K.recordMeet(c, race, e.meet).lines.find((t) => t.startsWith("You didn't make State."));
  assert.match(said ?? '', /^You didn't make State\. At the Section championship you were \d+\w\w in [\d:.]+ and the team was \d+\w\w\. It took \d+\w\w place in [\d:.]+, or a team win\.$/);
  c.wi = i;
  const st = c.sched[i];
  assert.ok(st.type === 'meet' && K.meetSkipped(c, st));
  assert.equal(H.whyNotState(c, st.meet), said);
});

test('states: a season by the best times counts one from an earlier meet, even from a meet missed hurt', () => {
  const c = start('CO');
  c.wi = c.sched.length;
  assert.ok(T.startTrack(c, [1600]));
  const i = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'tconf'), m = meet(c.sched, 'tconf');
  c.wi = i;
  c.history.push(/** @type {any} */ ({ s: c.season, tier: 'hs', year: 1, week: 4, meet: 'Early', key: 'tinvite', track: true, course: 'drake', venue: 'x', dist: 1600, event: 1600, place: 1, time: 250, of: 10 }));
  c.ath.injury = 3; c.weekInjured = true;
  assert.match(T.simMeet(c, m).join(' '), /Your 1600 m this season gets you to the State championship\./);
  assert.ok(c.qual['tconf:1600']);
});

test('states: the league meet is the school\'s own league, State is schools of the state, and the rivals nearby are too', () => {
  const c = start('OH'), mine = HL.schoolById(c.team.id);
  assert.ok(mine);
  for (const rv of c.rivals.filter((r) => r.team.region === c.region)) assert.equal(HL.stateOf(rv.team.id, c.region), 'OH');
  for (const key of ['conf', 'state']) {
    c.wi = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === key);
    const race = K.buildMeet(c, meet(c.sched, key)), ids = [...new Set(race.runners.map((r) => r.teamId))];
    for (const id of ids) {
      const s = HL.schoolById(id);
      assert.equal(s?.state, 'OH', `${key}: ${id}`);
      if (key === 'conf') assert.equal(s?.conf, mine.conf);
    }
    assert.ok(ids.length >= (key === 'conf' ? 7 : 18), `${key}: ${ids.length} teams`);
  }
});

test('states: a save keeps its state, a made-up school can be coached later, and a career from before states is as it was', () => {
  const c = start('WY', 0, { seed: 4 });
  const back = K.migrateCareer(JSON.parse(JSON.stringify(K.packCareer(c))));
  assert.equal(back?.state, 'WY');
  assert.deepEqual(back?.sched, c.sched);
  const made = start('WY', H.schoolsIn('WY').findIndex((s) => !s.named)), old = O.oldSchool(made);
  assert.ok(old?.yours);
  assert.equal(old.team[0], made.team.name);
  assert.equal(D.newDynasty({ tier: 'hs', sex: 'M', region: old.region, team: old.team, build: 'contender' }).team.id, made.team.id);
  const before = K.newCareer({ sex: 'F', talent: 'prospect', archetype: 'balanced', region: 'South', school: ['Brazos', 'BRAZ', '#111111', '#eeeeee'], seed: 3 });
  assert.equal(before.state, undefined);
  for (const e of [...meets(before.sched), ...meets(T.trackSchedule(before))]) assert.equal(e.meet.st, undefined);
  assert.equal(meet(before.sched, 'state').needs, undefined);
  assert.deepEqual(meet(T.trackSchedule(before), 'tsect').qualify, { top: 4, std: 'state' });
});
