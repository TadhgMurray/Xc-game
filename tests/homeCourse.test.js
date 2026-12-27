// Home courses: a college's own course where the game has it, else the nearest, and seasons under way left as they were.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const K = await import('../js/game/career.js'), { PROGRAMS, programById, isFirst, isJuco } = await import('../js/game/programs.js');
const { COURSES, courseById, meetDistance, raceDistance } = await import('../js/data/courses.js'), { collegeCareerSchedule, seasonSchedule } = await import('../js/game/schedule.js');
const { meetDist } = await import('../js/ui/careerPanels.js'), { HS_TEAMS } = await import('../js/data/names.js'), { readFileSync } = await import('node:fs');
const home = (s) => programById('c' + s).home;

test('every college is listed once, with an American course, and its own where the game has it', () => {
  const src = readFileSync(new URL('../js/game/programs.js', import.meta.url), 'utf8').match(/const HOME = [\s\S]*?\n\}\)/)[0];
  const listed = [...src.matchAll(/\w+: '([A-Z ]+)'/g)].flatMap((m) => m[1].split(' '));
  assert.deepEqual([...listed].sort(), PROGRAMS.filter((p) => isFirst(p.id)).map((p) => p.short).sort());
  for (const p of PROGRAMS) assert.equal(COURSES.find((c) => c.id === p.home)?.country, 'USA', p.name);
  const own = { PSU: 'pennstate', CEDV: 'cedarville', CALV: 'calvin', WIS: 'zimmer', MSU: 'forestakers', ISU: 'ames', OKST: 'osu',
    UNM: 'unm', IOWA: 'ashton', TAMU: 'watts', ARK: 'agripark', FLA: 'bostick', FSU: 'apalachee', UVA: 'panorama', CARL: 'carleton', STO: 'stolaf', WART: 'wartburg',
    CSUP: 'walkingstick', PP: 'pomona', CPP: 'mtsac', MINN: 'griak', MOSO: 'rutledge' };
  for (const [s, id] of Object.entries(own)) assert.equal(home(s), id, s);
});

const opener = (sched) => sched.find((e) => e.type === 'meet' && ['opener', 'dual'].includes(e.meet.key)).meet;
test('every four-year college opens over 8K for men and 6K for women, in both modes, on a course a college race is run on', () => {
  for (const p of PROGRAMS) {
    if (isJuco(p)) continue; // (theirs are over their own distances: juco.test.js)
    const k = courseById(p.home), coach = opener(seasonSchedule('college', p.region, 5, { teamMode: true, div: p.div, dreg: p.dreg, own: p.home }));
    assert.ok(raceDistance(k, 'colM') >= 8000 && raceDistance(k, 'colW') === 6000, `${p.name}: ${k.name}`);
    for (const [sex, D] of [['M', 8000], ['F', 6000]]) for (const m of [opener(collegeCareerSchedule(p, 5, sex)), coach]) assert.equal(meetDistance(m, courseById(m.course), K.divFor('college', sex), sex), D, `${p.name}, ${sex}`);
  }
});

test('the race itself is that long, and the course keeps its own 10K for everything else', () => {
  const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Northwest', school: HS_TEAMS.Northwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 8 });
  c.season = 4; c.phase = 'recruit'; K.goToCollege(c, { progId: 'cISU', schol: 0.5 });
  const m = opener(c.sched), k = courseById('ames');
  assert.equal(m.course, 'ames'); assert.equal(K.buildMeet(c, m).D, 8000); assert.equal(meetDist(c, m), 8000);
  assert.equal(raceDistance(k, 'colM'), 10000); assert.equal(meetDistance({ champDist: true }, k, 'colM', 'M'), 10000); assert.equal(meetDistance({}, k, 'colM', 'M'), 10000);
  const old = { ...m }; delete old.dists; assert.equal(K.buildMeet(c, old).D, 10000, 'a season under way in an older save keeps its race');
});

test('the opener is at home, in a runner\'s career and in coach mode', () => {
  const p = programById('cPSU');
  assert.equal(collegeCareerSchedule(p, 5, 'F').find((e) => e.meet?.key === 'opener').meet.course, 'pennstate');
  const s = seasonSchedule('college', p.region, 5, { teamMode: true, div: p.div, dreg: p.dreg, own: p.home });
  assert.equal(s.find((e) => e.meet?.key === 'dual').meet.course, 'pennstate');
});

test('a save from before keeps this season\'s courses and its results, and is at the new home next season', () => {
  const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Northwest', school: HS_TEAMS.Northwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 8 });
  c.season = 4; c.phase = 'recruit'; K.goToCollege(c, { progId: 'cUAA', schol: 0.5 });
  const at = (x) => x.sched.find((e) => e.meet?.key === 'opener').meet;
  at(c).course = 'balboa'; c.history.push({ s: 5, tier: 'college', key: 'opener', meet: 'Opener', course: 'balboa', place: 3, of: 40, time: 1300 });
  const x = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  assert.equal(at(x).course, 'balboa'); assert.equal(x.history.at(-1).course, 'balboa'); assert.equal(x.history.at(-1).time, 1300);
  K.endSeason(x); if (x.phase === 'offseason') K.stayInSchool(x);
  if (x.part === 'track') K.endSeason(x);
  assert.equal(x.part, 'xc'); assert.equal(at(x).course, 'chamberscreek');
});
