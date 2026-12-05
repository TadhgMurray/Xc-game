// Course data checks (every cross country course) and the calibration of the newer courses
// against their real winning times. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TERRAIN, raceDistance, courseById } = await import('../js/data/courses.js');
const { Race, VENUE_WIND } = await import('../js/sim/race.js');
const { CLIMATE } = await import('../js/sim/weather.js');
const { LANDMARKS } = await import('../js/render/landmarks.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { REAL_RECORDS } = await import('../js/game/records.js');
const { seasonSchedule, collegeCareerSchedule, REGIONS, ncaaCourse } = await import('../js/game/schedule.js');
const { PROGRAMS } = await import('../js/game/programs.js');

test('course data: sections, heights, map, landmarks, theme and source are complete', () => {
  const ids = new Set();
  for (const c of COURSES) {
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`); ids.add(c.id);
    for (const k of ['name', 'place', 'country', 'region', 'blurb', 'meets', 'weather']) assert.equal(typeof c[k], 'string', `${c.id}.${k}`);
    assert.ok(c.lap > 300 && c.lap < 6000, `${c.id} lap`);
    assert.ok(c.mud >= 0 && c.mud <= 1 && Number.isFinite(c.temp), `${c.id} mud/temp`);
    // sections run end to end from 0 to the lap
    assert.equal(c.s[0][0], 0, `${c.id} first section starts at 0`);
    assert.equal(c.s[c.s.length - 1][1], c.lap, `${c.id} last section ends at the lap`);
    for (let i = 0; i < c.s.length; i++) {
      const [a, b, name, terr, w] = c.s[i];
      assert.ok(b > a, `${c.id} section ${name}`);
      if (i) assert.equal(a, c.s[i - 1][1], `${c.id} sections contiguous at ${name}`);
      assert.ok(TERRAIN[terr], `${c.id} terrain ${terr}`);
      assert.ok(w > 1 && w <= 150, `${c.id} width ${name}`);
    }
    // heights cover the lap in order, and a lap ends where it starts
    assert.equal(c.elev[0][0], 0); assert.equal(c.elev[c.elev.length - 1][0], c.lap, `${c.id} elev covers the lap`);
    for (let i = 1; i < c.elev.length; i++) assert.ok(c.elev[i][0] > c.elev[i - 1][0], `${c.id} elev in order`);
    assert.ok(Math.abs(c.elev[0][1] - c.elev[c.elev.length - 1][1]) < 1, `${c.id} closed lap`);
    assert.ok(c.map.length >= 10 && c.map.every((p) => p.length === 2 && p.every(Number.isFinite)), `${c.id} map`);
    for (const f of c.features || []) assert.ok(f.at >= 0 && f.at <= c.lap && f.type, `${c.id} feature`);
    for (const lm of c.landmarks || []) assert.ok(LANDMARKS[lm.kind], `${c.id} landmark ${lm.kind} is drawn`);
    const th = c.theme;
    assert.ok(th.sky.length === 2 && th.sun.length === 3 && th.backdrop && th.trees && th.grass && th.rough && th.dirt, `${c.id} theme`);
    if (c.source) assert.ok(c.source.map && c.source.elev, `${c.id} source`);
    // weather and wind for every venue
    assert.ok(CLIMATE[c.id], `${c.id} has a climate`);
    assert.ok(VENUE_WIND[c.id] != null, `${c.id} has a usual wind`);
  }
});

test('the newer courses: real distances, sources and records', () => {
  const D = (id, div) => raceDistance(courseById(id), div);
  assert.equal(D('crystal', 'hsB'), 4748); // 2.95 miles
  assert.equal(D('lehigh', 'colM'), 8000); assert.equal(D('lehigh', 'colW'), 6000);
  assert.equal(D('ganscreek', 'colW'), 6000);
  assert.equal(D('abbotstown', 'proM'), 10000); assert.equal(D('abbotstown', 'proW'), 8000);
  assert.equal(D('italica', 'proM'), 9550); assert.equal(D('italica', 'proW'), 9550);
  assert.equal(D('elgoibar', 'proM'), 9707); assert.equal(D('elgoibar', 'proW'), 7620);
  for (const id of ['crystal', 'ganscreek']) assert.ok(courseById(id).source && !courseById(id).source.approx, `${id} is traced`);
  for (const id of ['lehigh', 'abbotstown', 'italica', 'elgoibar']) assert.ok(courseById(id).source?.approx, `${id} is marked as a hand-laid loop`);
  // every real-world mark is on a course and distance the game races
  for (const r of REAL_RECORDS) {
    const c = courseById(r.venue);
    assert.ok(c, r.venue);
    if (!c.track) assert.ok(r.D === raceDistance(c, r.div) || r.D === 10000, `${r.venue} ${r.div} ${r.D}`);
  }
});

test('career schedules only use real courses, and the new ones appear', () => {
  const used = new Set();
  for (let season = 1; season <= 6; season++) {
    for (const region of Object.keys(REGIONS)) for (const m of seasonSchedule('hs', region, season).filter((e) => e.meet)) used.add(m.meet.course);
    for (const region of ['Northeast', 'Mid-Atlantic', 'Midwest', 'West', 'South']) for (const m of seasonSchedule('college', region, season).filter((e) => e.meet)) used.add(m.meet.course);
    for (const m of seasonSchedule('pro', null, season).filter((e) => e.meet)) used.add(m.meet.course);
    for (const p of PROGRAMS) for (const m of collegeCareerSchedule(p, season).filter((e) => e.meet)) used.add(m.meet.course);
  }
  for (const id of used) assert.ok(courseById(id), `scheduled course ${id} exists`);
  for (const id of ['crystal', 'lehigh', 'ganscreek', 'italica', 'elgoibar', 'abbotstown']) assert.ok(used.has(id), `${id} is on a career calendar`);
  assert.ok([1, 2, 3, 4, 5].some((s) => ncaaCourse(s) === 'ganscreek'), 'Gans Creek hosts the NCAA final in the rotation');
  const penn = PROGRAMS.find((p) => p.region === 'Mid-Atlantic');
  assert.equal(collegeCareerSchedule(penn, 1).find((e) => e.meet?.key === 'early').meet.course, 'lehigh', 'Mid-Atlantic colleges open at the Paul Short Run');
});

// Championship-strength fields, as the README calibration table, with the weather held fixed.
function champWinner(id, div, D, level, seed = 1) {
  const course = courseById(id);
  const rng = new RNG(seed * 7 + 1);
  const tier = div.startsWith('pro') ? 'pro' : div.startsWith('hs') ? 'hs' : 'college';
  const f = makeField(rng, { divKey: div, nTeams: 20, level });
  const r = new Race({ course, divKey: div, distance: D ?? raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor(tier === 'pro' ? 'pro' : 'hs'), seed, weather: false });
  while (!r.done) r.step(0.4);
  return r.results()[0].r.time;
}

test('the newer courses are calibrated to real winning times', () => {
  const near = (t, real, tol, what) => assert.ok(Math.abs(t / real - 1) < tol, `${what}: ${t.toFixed(1)} s against ${real} s`);
  near(champWinner('ganscreek', 'colM', 10000, 79), 28 * 60 + 34, 0.03, 'Gans Creek NCAA men 10K (28:33.9 in 2025)');
  near(champWinner('lehigh', 'colM', null, 76), 23 * 60 + 2, 0.03, 'Paul Short men 8K (record 23:02.4)');
  near(champWinner('abbotstown', 'proW', null, 88), 26 * 60 + 34, 0.03, 'Abbotstown women 8 km (26:34, Europeans 2021)');
  near(champWinner('italica', 'proM', null, 88), 27 * 60 + 36, 0.03, 'Itálica men 9.55 km (27:36 in 2026)');
  near(champWinner('elgoibar', 'proM', null, 88), 29 * 60 + 33, 0.03, 'Elgoibar men 9.707 km (29:33 in 2026)');
  near(champWinner('crystal', 'hsB', null, 63), 14 * 60 + 30, 0.04, 'Crystal Springs boys 2.95 mi (about 14:30 for a top state field)');
});
