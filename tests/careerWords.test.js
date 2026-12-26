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

test('small faults from two careers read through: the laps, the visits, whose mark, and what is asked when', async () => {
  const [K, R, W, U, res] = await Promise.all(['game/career', 'game/recruiting', 'game/workouts', 'util', 'ui/results'].map((f) => import(`../js/${f}.js`)));
  // a form change has a real minus, and nothing is "-0.0%"
  assert.equal(U.signPct(-0.012), '−1.2%'); assert.equal(U.signPct(0.013), '+1.3%'); assert.equal(U.signPct(-0.0002), '±0.0%');
  const { secBit } = await import('../js/ui/careerPanels.js');
  assert.deepEqual([4, 0, -2].map(secBit), ['−4 s', 'under 1 s', '+2 s']);
  // laps: the quickest and the slowest, and a negative split is a quicker half and not only a quick last lap
  const { buildMpRace } = await import('../js/ui/quickMulti.js');
  const race = buildMpRace({ kind: 'track', place: 'hayward', div: 'hsG', ev: 3200, field: 'inv', weather: 'live', seed: 7 }, [{ name: 'Jo Reyes', sex: 'F' }]);
  race.simulateToEnd(0.6);
  const P = race.humans[0], legs = [79, 82, 83, 84, 84, 84, 84, 78];
  P.splits = legs.map((_, i) => legs.slice(0, i + 1).reduce((a, b) => a + b, 0));
  const you = () => res.raceReport(race, null).find((x) => /Laps/.test(x)) ?? '';
  assert.match(you(), /Laps 78\.0 to 84\.0\.$/);
  P.splits = [82, 82, 82, 82, 80, 80, 80, 80].map((_, i, a) => a.slice(0, i + 1).reduce((x, y) => x + y, 0));
  assert.match(you(), /Laps 80\.0 to 82\.0, negative split\.$/);
  // recruiting: "an easygoing team", and nobody comes to watch you at a meet you're not in
  const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: 4 });
  c.year = 4; c.season = 4;
  const r = R.ensureRecruit(c), p = PROGRAMS.find((x) => x.culture === 'easygoing' || /easygoing/i.test(JSON.stringify(x.culture)));
  if (p) { r.interest[p.id] = 90; assert.match(R.takeVisit(c, p.id).lines.join(' '), /An easygoing team/); }
  const at = (key) => c.sched.findIndex((e) => e.meet?.key === key), told = () => R.recruitWeek(c).filter((t) => /will watch you/.test(t));
  for (const q of PROGRAMS) r.interest[q.id] = 80;
  r.offers = {}; c.wi = at('nationals') - 1; c.qual = {};
  assert.deepEqual(told(), []);
  c.year = 3; c.qual = { regional: true };
  assert.equal(told().length, 1);
  // homecoming is in the fall season's first two months, and the late bus home is from a trip
  const D = W.DECISIONS, raceWk = { raceWeek: true, days: [0, 0, 0, 0, 0, 0, { s: 'long' }] };
  c.wi = c.sched.findIndex((e) => e.week === 5); assert.ok(D.dance.when(c, raceWk));
  c.wi = c.sched.findIndex((e) => e.week === 11); assert.ok(!D.dance.when(c, raceWk));
  c.wi = at('conf'); assert.ok(!D.late.when(c, raceWk)); c.wi = at('nationals'); assert.ok(D.late.when(c, raceWk));
});

test('a hurt right shin heals as a right shin, and is hurt again "from coming back too early" only if you did', async () => {
  const K = await import('../js/game/career.js'), B = await import('../js/game/training.js'), { SRC_LABEL } = await import('../js/game/workouts.js');
  const { RNG: Rng } = await import('../js/util.js');
  const make = () => {
    const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: 4 });
    c.wi = 1; c.ath.body.side.shin = 'right'; c.ath.body.load.shin = 5; c.ath.body.cause.shin = { volume: 1 };
    return c;
  };
  for (const early of [0, 2]) {
    const c = make(), inj = K.injure(c, 'shin', new Rng(1), { site: 'shin', sev: 0, cause: 'volume', re: false });
    assert.equal(inj.side, 'right');
    for (let i = 0; i < 12; i++) B.rehabWeek(c.ath, { tier: 'hs', miles: 40 });
    assert.equal(B.siteName(c.ath, 'shin'), 'right shin');
    K.endInjury(c, { early });
    assert.equal(B.siteName(c.ath, 'shin'), 'right shin');
    if (early) assert.match(K.hurtPenalty(c).why.join(' and '), /the shin splints you came back from \d weeks? early/);
    let again = null;
    for (let seed = 1; seed < 40 && !again; seed++) {
      const d = JSON.parse(JSON.stringify(c)); d.seed = seed; d.ath.body.load.shin = 5; d.ath.body.asked.shin = 5; d.plan.miles = 70;
      K.advanceWeek(d); again = d.ath.body.inj?.site === 'shin' ? d.ath.body.inj : null;
    }
    assert.ok(again?.re); assert.equal(again.side, 'right');
    assert.equal(again.cause === 'early', early > 0);
  }
  assert.ok(Object.values(SRC_LABEL).some((x) => /5K-pace/.test(x))); assert.ok(!Object.values(SRC_LABEL).some((x) => /\dk/.test(x)));
});

test("a record that beats the holder's own says so, and the season page and the board fit the case", async () => {
  const { recordRace } = await import('../js/game/records.js'), { buildMpRace } = await import('../js/ui/quickMulti.js');
  const run = () => { const R = buildMpRace({ kind: 'track', place: 'hayward', div: 'hsG', ev: 3200, field: 'inv', weather: 'live', seed: 7 }, [{ name: 'Jo Reyes', sex: 'F' }]); R.simulateToEnd(0.6); return R; };
  const had = globalThis.localStorage, mem = {};
  globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
  const a = run(), b = run(), w = b.results()[0].r;
  recordRace(a, { meet: 'Spring Opener' });
  w.time -= 5;
  const line = recordRace(b, { meet: 'City Final' }).lines.map((x) => x.t).find((t) => /^Stadium record/.test(t)) ?? '';
  assert.match(line, / s under (their own|your) mark\.$/);
  if (had) globalThis.localStorage = had; else delete globalThis.localStorage;
  const read = (f) => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');
  for (const f of ['ui/careerTrack.js', 'ui/coach.js']) assert.doesNotMatch(read(f), /replace\(' m', ''\)/); // ("2 mile" read as "2ile")
  assert.match(read('ui/recruiting.js'), /visitsLeft > 0\) return 'Make your visits/);
});

test('a ranking from after track says so, and one from an older save is as it was', async () => {
  const { ranked } = await import('../js/ui/manager.js');
  const h = { s: 2, rank: 10, goal: 'Top 10', met: true, rows: [] };
  assert.deepEqual([{ ...h, trk: true }, h, { ...h, rank: 0, trk: true }].map(ranked), ['ranked 10th after track', 'ranked 10th', 'unranked after track']);
});

test('a ranking from after track says so, and one from an older save is as it was', async () => {
  const { ranked } = await import('../js/ui/manager.js');
  const h = { s: 2, rank: 10, goal: 'Top 10', met: true, rows: [] };
  assert.deepEqual([{ ...h, trk: true }, h, { ...h, rank: 0, trk: true }].map(ranked), ['ranked 10th after track', 'ranked 10th', 'unranked after track']);
});
