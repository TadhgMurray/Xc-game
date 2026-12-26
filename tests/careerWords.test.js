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

test('a question about the week keeps its words once it is answered, and "easy run" takes "an"', async () => {
  const W = await import('../js/game/workouts.js'), K = await import('../js/game/career.js'), { HS_TEAMS } = await import('../js/data/names.js'), { decisionCard } = await import('../js/ui/training.js');
  const c = /** @type {any} */ (K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 5 }));
  Object.assign(c.plan, { auto: false, focus: 'threshold' });
  K.thisWeek(c);
  const w = W.ensureWk(c);
  w.ev = /** @type {any} */ ({ ...w.ev, id: 'heavy', choice: null });
  const asked = (/** @type {any} */ wk) => /<p>(.*?)<\/p>/.exec(decisionCard(c, wk))?.[1];
  const before = asked(K.thisWeek(c));
  assert.match(before ?? '', /cruise intervals on Thursday/);
  assert.ok(W.choose(c, 'ease'));
  const wk = K.thisWeek(c);
  assert.equal(wk.days[3].s, 'easy', 'the week itself changes');
  assert.equal(asked(wk), before);
  assert.match(asked({ ...wk, asked: undefined }) ?? '', /an easy run on Thursday/);
});

test('form next to nothing has no minus', async () => {
  const { signedPct } = await import('../js/util.js');
  assert.deepEqual([0.012, -0.0004, 0.0004, -0.008].map(signedPct), ['+1.2%', '±0.0%', '±0.0%', '−0.8%']);
});

test('the track summary leaves out cross country\'s titles from a meet of the same name', async () => {
  const { seasonLine } = await import('../js/ui/career.js');
  const c = /** @type {any} */ ({ season: 3, part: 'track', track: { season: 'outdoor' },
    history: [{ s: 3, meet: 'State championship', key: 'state', place: 1 }, { s: 3, meet: 'State championship', key: 'tstate', track: true, place: 1 }],
    trophies: [{ s: 3, title: 'State championship', place: 1, label: 'State champion' }, { s: 3, title: 'State championship', track: true, place: 1, label: 'State champion, 3200 m' }] });
  assert.equal(seasonLine(c, 'outdoor'), 'State champion, 3200 m.');
  assert.equal(seasonLine(c, 'xc'), 'State champion.');
});

test('the last indoor meet isn\'t the last track meet, and a meet named for its course says it once', async () => {
  const { lastRace } = await import('../js/game/pastRunners.js'), { nextMeetLine } = await import('../js/ui/careerPanels.js');
  const c = /** @type {any} */ ({ tier: 'pro', season: 9, last: 9, ath: { age: 30 }, part: 'track', track: { season: 'indoor' } }), meet = { key: 'iusa' };
  assert.equal(lastRace(c, meet, false), 'Your last indoor meet');
  c.track.season = 'outdoor'; assert.equal(lastRace(c, meet, false), 'Your last track meet');
  const to = (/** @type {string} */ name, /** @type {string} */ course) => nextMeetLine(/** @type {any} */ ({ wi: 0, qual: {}, sched: [{ week: 1, type: 'train' }, { week: 2, type: 'meet', meet: { name, course } }] }));
  assert.equal(to('Cinque Mulini', 'cinque'), 'Next meet: Cinque Mulini, week 2.');
  assert.match(to('National trials', 'franklin'), /^Next meet: National trials at Franklin Park, week 2\.$/);
});

test('names in a sentence are a sentence', async () => {
  const { list } = await import('../js/util.js');
  assert.deepEqual([['A'], ['A', 'B'], ['A', 'B', 'C']].map(list), ['A', 'A and B', 'A, B and C']);
});

test('a college race is "College Women" on its own page: NAIA and junior college races aren\'t NCAA ones', async () => {
  const { DIVISIONS, raceDiv } = await import('../js/data/courses.js');
  assert.deepEqual(['colW', 'colM', 'hsG', 'proM'].map((k) => raceDiv(DIVISIONS[k])), ['College Women', 'College Men', 'HS Girls', 'Senior Men']);
});
