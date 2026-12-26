// What a whole career's screens said wrong or twice, found by playing one to the end.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const { eventIn, eventName } = await import('../js/data/courses.js'), { topCauses } = await import('../js/game/training.js');
const { RNG } = await import('../js/util.js'), { makeAthlete } = await import('../js/sim/athlete.js');
const { buildCareerRelay } = await import('../js/game/careerRelay.js'), T = await import('../js/game/track.js');
const { PROGRAMS, programById, confMembers, divOf } = await import('../js/game/programs.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { MILE } = await import('../js/data/events.js'), { divFor } = await import('../js/game/career.js');
const { courseById } = await import('../js/data/courses.js');

test('an event inside a sentence is in lower case', () => {
  assert.equal(eventIn(MILE), 'mile'); assert.equal(eventIn('dmr'), 'distance medley relay');
  assert.equal(eventIn(5000), eventName(5000)); assert.equal(eventIn('4x800'), eventName('4x800'));
});

test('a championship name in capitals stays so, and no sentence has the Mile in it', () => {
  const read = (f) => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
  for (const f of ['ui/career.js', 'ui/recruiting.js', 'ui/careerTrack.js', 'game/track.js', 'game/indoor.js', 'game/records.js', 'game/recruiting.js', 'game/workouts.js']) assert.ok(!/the \$\{(esc\()?eventName/.test(read(f)), f);
  assert.match(read('game/careerMeet.js'), /NCAA.*label : label.toLowerCase/);
});

test('racing is said once among the reasons for a sore spot', () => {
  const at = (cause) => topCauses({ body: { cause: { shin: cause } } }, 'shin');
  assert.deepEqual(at({ race: 1, downhill: 0.9, volume: 0.5 }), ['downhill', 'volume']);
  assert.deepEqual(at({ downhill: 1, race: 0.9 }), ['downhill']);
  assert.deepEqual(at({ race: 1, volume: 0.9, downhill: 0.5 }), ['race', 'volume']); assert.deepEqual(at({ race: 1 }), ['race']);
});

test("a college relay is run by the schools of its division, the conference's own first", () => {
  const p = PROGRAMS.find((x) => /Western Colorado/.test(x.name)), rng = new RNG(3), four = Array.from({ length: 4 }, () => makeAthlete(rng, { sex: 'F', level: 70 }));
  assert.equal(divOf(p), 'D2');
  for (const pool of ['conf', 'best']) {
    const meet = { name: 'x', pool, relayLvl: 2, relays: ['dmr'] };
    const race = buildCareerRelay({ tier: 'college', sex: 'F', team: { id: p.id, name: p.name, abbr: p.abbr, colors: p.colors }, ath: four[0], mates: four.slice(1) }, meet,
      { key: 'dmr', leg: 3, mates: [four[1].id, four[2].id, four[3].id, four[0].id] },
      { course: courseById('hayward'), divKey: divFor('college', 'F'), seed: 5, pool: T.relayPool(meet, 'F', p) });
    const ids = race.runners.map((r) => r.teamId), own = confMembers(p, 'F').filter((id) => ids.includes(id));
    assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 8);
    for (const id of ids) assert.equal(programById(id).div, 'D2', id);
    if (pool === 'conf') assert.ok(own.length >= Math.min(ids.length, confMembers(p, 'F').length), `${own.length} of the conference's`);
  }
});

test("making the US team isn't a title, and a finished career's lists speak of the career", async () => {
  const src = (f) => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
  assert.ok(!/under History/.test(src('ui/oldSchool.js')));
  const { newCareer } = await import('../js/game/career.js'), { pastOf } = await import('../js/game/pastRunners.js');
  const c = newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 4 }), t = (label) => ({ s: 1, tier: 'pro', title: 'x', place: 1, label });
  c.trophies = [t('National champion'), t('US team, 10,000 m'), t('US team for the World Indoors, 1500 m'), t('Team title, National trials')];
  assert.equal(pastOf(c).titles, 2);
});

test("the diary keeps what changed at your school, and not the off-season page's lines over again", async () => {
  const K = await import('../js/game/career.js');
  const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 4 });
  K.goToCollege(c, { progId: PROGRAMS.find((p) => p.div === 'D1' && p.prestige > 60 && p.prestige < 80 && p.facilities < 4).id, schol: 'full' });
  const year = (r) => { c.log = []; c.results[`${c.season}:nationals`] = r; const said = K.schoolYear(c); return [said.join(' '), c.log.map((x) => x.text).join(' ')]; };
  let [page, diary] = year({ place: 60, teamPlace: 20 });
  assert.match(page, /prestige holds at/); assert.match(page, /Facilities fund/); assert.doesNotMatch(diary, /holds at|Facilities fund/);
  [page, diary] = year({ place: 1, teamPlace: 1 });
  assert.match(page, /prestige rose from \d+ to \d+: the team title/); assert.match(diary, /prestige rose from \d+ to \d+\./); assert.doesNotMatch(diary, /the team title/);
});

test('on the bus home nobody is a guy: the lines are said by the men and the women', async () => {
  const B = await import('../js/data/busWords.js');
  assert.doesNotMatch(JSON.stringify(B), /\b(guys?|girls?|him|his|he|she|her|hers)\b/i);
});
