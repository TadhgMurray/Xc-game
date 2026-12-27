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
const { routed } = await import('../js/sim/route.js');
const { ROUTES } = await import('../js/data/routes.js');
const { PROGRAMS } = await import('../js/game/programs.js');
const { buildPlan } = await import('../js/sim/plan.js');
const { Track } = await import('../js/sim/track.js');

test('course data: sections, heights, map, landmarks, theme and source are complete', () => {
  const ids = new Set();
  for (const c of COURSES) {
    assert.ok(!ids.has(c.id), `duplicate id ${c.id}`); ids.add(c.id);
    for (const k of ['name', 'place', 'country', 'region', 'blurb', 'meets', 'weather']) assert.equal(typeof c[k], 'string', `${c.id}.${k}`);
    assert.ok(c.lap > 300 && c.lap < 13000, `${c.id} lap`); // (Lehigh's 8 km is one open route; Rim Rock's and Watts's 10K routes and Hardwick's 12.4K are one lap each)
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
    // no course is dead level: all at one height is a profile that was never filled in
    if (!c.track) assert.ok(new Set(c.elev.map((p) => p[1])).size > 3, `${c.id} heights filled in`);
    // a lap ends where it starts, unless the course finishes on a track away from its start (Mt. SAC)
    // (or on a course whose finish is away from its start: its map's ends apart, Crystal Springs; Parliament Hill's is 13 m up from it)
    const m0 = c.map[0], m1 = c.map[c.map.length - 1];
    const offStart = c.s[c.s.length - 1][3] === 'track' || Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) > 1.5;
    assert.ok(Math.abs(c.elev[0][1] - c.elev[c.elev.length - 1][1]) < (offStart ? 14 : 1), `${c.id} closed lap`);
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
  assert.equal(D('panorama', 'colW'), 6000); assert.equal(D('tomsawyer', 'colM'), 8000);
  assert.equal(D('woodward', 'hsB'), 5000); assert.equal(D('detweiller', 'hsG'), 4828); // 3 miles
  assert.equal(D('kololo', 'proM'), 9858); assert.equal(D('kololo', 'proW'), 9858);
  assert.equal(D('fukuoka', 'proM'), 12000); assert.equal(D('fukuoka', 'proW'), 8000);
  assert.equal(D('bydgoszcz', 'proM'), 11148); assert.equal(D('bydgoszcz', 'proW'), 7488);
  assert.equal(D('mandria', 'proM'), 9572); assert.equal(D('mandria', 'proW'), 7662);
  assert.equal(courseById('kololo').alt, 1200);
  for (const id of ['crystal', 'ganscreek', 'lehigh', 'italica', 'elgoibar', 'panorama', 'detweiller', 'woodward', 'tomsawyer', 'abbotstown', 'kololo']) assert.ok(courseById(id).source && !courseById(id).source.approx, `${id} is traced`);
  for (const id of ['fukuoka', 'bydgoszcz', 'mandria']) assert.ok(courseById(id).source?.approx, `${id} is marked as a hand-laid loop`);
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
  for (const id of ['crystal', 'lehigh', 'ganscreek', 'italica', 'elgoibar', 'abbotstown', 'panorama', 'tomsawyer', 'woodward', 'detweiller', 'kololo', 'fukuoka', 'bydgoszcz', 'mandria', 'belmont', 'mcalpine', 'dannehl', 'hershey', 'obetz', 'rimrock', 'westwindsor', 'watts']) assert.ok(used.has(id), `${id} is on a career calendar`);
  assert.ok([1, 2, 3, 4, 5].some((s) => ncaaCourse(s) === 'ganscreek'), 'Gans Creek hosts the NCAA final in the rotation');
  for (const id of ['panorama', 'tomsawyer']) assert.ok([1, 2, 3, 4, 5, 6, 7].some((s) => ncaaCourse(s) === id), `${id} hosts the NCAA final in the rotation`);
  assert.equal(REGIONS.California.state, 'woodward', 'California state meet at Woodward Park');
  const penn = PROGRAMS.find((p) => p.region === 'Mid-Atlantic');
  assert.equal(collegeCareerSchedule(penn, 1).find((e) => e.meet?.key === 'early').meet.course, 'lehigh', 'Mid-Atlantic colleges open at the Paul Short Run');
});

// Championship-strength fields, as the table in docs/times.md, with the weather held fixed.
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
  near(champWinner('elgoibar', 'proM', null, 88), 29 * 60 + 33, 0.035, 'Elgoibar men 9.707 km (29:33 in 2026)');
  near(champWinner('crystal', 'hsB', null, 63), 14 * 60 + 30, 0.04, 'Crystal Springs boys 2.95 mi (about 14:30 for a top state field)');
  near(champWinner('panorama', 'colM', 10000, 79), 28 * 60 + 37.7, 0.03, 'Panorama Farms NCAA men 10K (28:37.7 in 2023)');
  near(champWinner('panorama', 'colW', null, 79), 18 * 60 + 55.2, 0.03, 'Panorama Farms NCAA women 6K (18:55.2 in 2023)');
  near(champWinner('tomsawyer', 'colM', 10000, 79), 28 * 60 + 31.3, 0.03, 'Tom Sawyer NCAA men 10K (28:31.3 in 2012)');
  near(champWinner('woodward', 'hsB', null, 63), 14 * 60 + 24, 0.04, 'Woodward Park boys 5K (state meet record 14:24.0)');
  near(champWinner('detweiller', 'hsB', null, 63), 13 * 60 + 49.9, 0.03, 'Detweiller boys 3 mi (state meet record 13:49.86)');
  near(champWinner('kololo', 'proM', null, 88), 28 * 60 + 24, 0.03, 'Kampala men 9.858 km (28:24 in 2017)');
  near(champWinner('fukuoka', 'proW', null, 88), 25 * 60 + 21, 0.03, 'Fukuoka women 8 km (25:21 in 2006)');
  near(champWinner('bydgoszcz', 'proM', null, 88), 32 * 60 + 45, 0.03, 'Bydgoszcz men 11.148 km (32:45 in 2013)');
  near(champWinner('mandria', 'proW', null, 88), 26 * 60 + 25, 0.03, 'La Mandria women 7.662 km (26:25 in 2022)');
});

// The traced Lehigh, Itálica and Elgoibar loops (and the Abbotstown and Gans Creek ones) turn where their paths
// do: no bend so tight that the course's edges fold back on themselves or jump from one meter
// to the next, which would make runners there skip across the screen.
test('the re-traced courses have no folds or jumps in their plans', () => {
  for (const id of ['lehigh', 'cabell', 'parkhurst', 'natchitoches', 'spokane', 'choctaw', 'amend', 'abbey', 'cottonwood', 'timpanogos', 'blueriver', 'ascot', 'agrodome', 'saxton', 'halswell', 'ungxc', 'deerfield', 'rvxc', 'silvercreek', 'massey', 'spa', 'hagley', 'barge', 'highland', 'gcsu', 'bourbon', 'belfast', 'harlow', 'ggp', 'monu', 'pierce', 'gardner', 'goddard', 'masterson', 'polegreen', 'toka', 'ashton', 'reno', 'oaklawn', 'killens', 'ponaganset', 'oakville', 'queensbury', 'stanfordgc', 'eagle', 'mciver', 'pocatello', 'cedarville', 'calvin', 'pennstate', 'thetford', 'casper', 'lisbon', 'wood', 'toro', 'nrc', 'cave', 'albufeira', 'bartlett', 'lane', 'sunwillows', 'penrose', 'oldsettlers', 'italica', 'elgoibar', 'abbotstown', 'ganscreek', 'panorama', 'tomsawyer', 'woodward', 'detweiller', 'kololo', 'fukuoka', 'bydgoszcz', 'mandria', 'belmont', 'mcalpine', 'dannehl', 'hershey', 'obetz', 'rimrock', 'westwindsor', 'watts', 'agripark', 'mis', 'griak', 'bowdoin', 'wakemed', 'chamberscreek', 'capdecouverte', 'wickham', 'plouay', 'trentham', 'johnhunt', 'angelmounds', 'oatlands', 'iveyredmon', 'sunkenmeadow', 'laeken', 'wollaton', 'yankton', 'forestakers', 'hopkinton', 'stlawrence', 'whitetail', 'riverside', 'pomona', 'wartburg', 'lubbock', 'houghton', 'slcrac', 'rutledge', 'dreampark', 'kearney', 'hartranch', 'ohiontr', 'colfax', 'salem', 'lockhaven', 'fortdodge', 'wingate', 'bostick', 'hereford', 'walkingstick', 'shelby', 'ashcreek', 'arcade', 'milliken', 'oahu', 'carleton', 'stolaf', 'saukie', 'bigspring', 'ames', 'unm', 'genesee', 'fredonia', 'fortvan', 'harkness', 'sandersferry', 'ridges', 'hardwick', 'stromlo', 'falkirk', 'atapuerca', 'principia', 'devens', 'stjames', 'bethpage', 'hpa']) {
    const course = courseById(id), div = ['lehigh', 'ascot', 'agrodome', 'saxton', 'halswell', 'ungxc', 'silvercreek', 'deerfield', 'rvxc', 'gcsu', 'highland', 'bourbon', 'belfast', 'masterson', 'polegreen', 'gardner', 'goddard', 'killens', 'ponaganset', 'oakville', 'queensbury', 'mciver', 'stanfordgc', 'eagle', 'pocatello', 'cedarville', 'calvin', 'pennstate', 'thetford', 'casper', 'wood', 'toro', 'panorama', 'tomsawyer', 'rimrock', 'westwindsor', 'watts', 'agripark', 'griak', 'chamberscreek', 'stromlo', 'harkness', 'fortvan', 'fredonia', 'genesee', 'unm', 'ames', 'bigspring', 'saukie', 'stolaf', 'carleton', 'milliken', 'arcade', 'ashcreek', 'shelby', 'walkingstick', 'bostick', 'wingate', 'lockhaven', 'salem', 'colfax', 'dreampark', 'rutledge', 'slcrac', 'houghton', 'lubbock', 'wartburg', 'pomona', 'riverside', 'whitetail', 'stlawrence', 'hopkinton', 'forestakers', 'yankton', 'angelmounds', 'johnhunt', 'principia', 'stjames', 'bethpage'].includes(id) ? 'colM' : ['woodward', 'cabell', 'parkhurst', 'natchitoches', 'spokane', 'choctaw', 'cottonwood', 'blueriver', 'massey', 'barge', 'harlow', 'ggp', 'monu', 'pierce', 'toka', 'reno', 'oaklawn', 'nrc', 'cave', 'bartlett', 'lane', 'sunwillows', 'penrose', 'oldsettlers', 'detweiller', 'belmont', 'mcalpine', 'dannehl', 'hershey', 'obetz', 'mis', 'bowdoin', 'wakemed', 'wickham', 'ridges', 'sandersferry', 'oahu', 'hereford', 'fortdodge', 'ohiontr', 'hartranch', 'kearney', 'sunkenmeadow', 'iveyredmon', 'oatlands', 'devens', 'hpa'].includes(id) ? 'hsB' : 'proM';
    const f = makeField(new RNG(3), { divKey: div, nTeams: 5, level: 60 });
    const P = new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('pro'), seed: 1, weather: false }).plan;
    let kmax = 0;
    for (let p = 0; p < P.lap; p++) {
      kmax = Math.max(kmax, Math.abs(P.K[p]));
      if (P.open && p === P.lap - 1) break; // an open course: its finish is not joined to its start
      const q = (p + 1) % P.lap;
      // the center line advances a meter at a time
      const step = Math.hypot(P.X[q] - P.X[p], P.Y[q] - P.Y[p]);
      assert.ok(step > 0.5 && step < 1.6, `${id} center line step ${step.toFixed(2)} m at ${p}`);
      // the edges, squeezed on the inside of a bend as the chase camera does, keep moving forward
      for (const s of [-1, 1]) {
        const at = (i) => {
          let off = s * P.hwL[p];
          const k = P.K[i];
          if (off * k < 0) { const lim = 0.75 / Math.abs(k), u = Math.abs(off), knee = lim * 0.5; if (u > knee) off = Math.sign(off) * (knee + (lim - knee) * Math.tanh((u - knee) / (lim - knee))); }
          return [P.X[i] + P.TY[i] * off, P.Y[i] - P.TX[i] * off];
        };
        const a = at(p), b = at(q), dx = b[0] - a[0], dy = b[1] - a[1];
        assert.ok(Math.hypot(dx, dy) < 2.5, `${id} edge jumps ${Math.hypot(dx, dy).toFixed(2)} m at ${p}`);
        assert.ok(dx * P.TX[p] + dy * P.TY[p] > -0.01, `${id} edge folds back at ${p}`);
      }
    }
    assert.ok(1 / kmax > 6, `${id} tightest bend ${(1 / kmax).toFixed(1)} m`);
  }
});

// The three US high-school courses from lidar: Belmont Plateau (traced from its OpenStreetMap
// route), McAlpine and Dannehl (traced in the order of their official course maps).
test('Belmont Plateau, McAlpine and Dannehl: 5K courses, sources, calendars and times', () => {
  for (const id of ['belmont', 'mcalpine', 'dannehl']) {
    const c = courseById(id);
    for (const div of ['hsB', 'hsG']) assert.equal(raceDistance(c, div), 5000, `${id} ${div}`);
    assert.equal(c.source?.elev, 'USGS 3DEP LiDAR', `${id} heights from lidar`);
    assert.ok(c.elev.length >= 240, `${id} heights every 20 m`);
  }
  assert.ok(!courseById('belmont').source.approx, 'Belmont is traced');
  for (const id of ['mcalpine', 'dannehl']) assert.ok(!courseById(id).source.approx, `${id} is traced from its course map`);
  assert.equal(REGIONS.Northeast.invite, 'belmont');
  assert.deepEqual(['Heartland', 'Northwest', 'Southwest', 'South', 'Southeast'].map((r) => REGIONS[r].regional), ['yankton', 'spokane', 'toka', 'watts', 'wakemed'], 'where Nike Cross holds them');
  assert.equal(REGIONS.Midwest.regional, 'lavern', 'the Midwest regional at LaVern Gibson, as Nike Cross Midwest');
  const se = PROGRAMS.find((p) => p.region === 'Southeast');
  assert.equal(collegeCareerSchedule(se, 1).find((e) => e.meet?.key === 'early').meet.course, 'mcalpine');
  // a top state field: the hilly Plateau and Dannehl run slower than flat McAlpine (Foot Locker
  // South winners run 14:30 to 15:00 there)
  const t = Object.fromEntries(['belmont', 'mcalpine', 'dannehl'].map((id) => [id, champWinner(id, 'hsB', null, 63)]));
  assert.ok(t.mcalpine > 14 * 60 + 15 && t.mcalpine < 15 * 60, `McAlpine ${t.mcalpine.toFixed(1)} s`);
  for (const id of ['belmont', 'dannehl']) assert.ok(t[id] > t.mcalpine && t[id] < 15 * 60 + 40, `${id} ${t[id].toFixed(1)} s`);
});

// Five more US courses from lidar: the Pennsylvania and Ohio state meet courses (Hershey traced from
// its mapped course paths, Obetz traced from the state meet map) and three NCAA regional
// courses traced from their official course maps (Rim Rock Farm, West Windsor, Dale Watts).
test('Hershey, Obetz, Rim Rock, West Windsor and Watts: distances, sources, calendars and times', () => {
  const D = (id, div) => raceDistance(courseById(id), div);
  for (const id of ['hershey', 'obetz', 'rimrock', 'westwindsor', 'watts']) {
    const c = courseById(id);
    assert.equal(D(id, 'hsB'), 5000, `${id} hsB`);
    assert.equal(c.source?.elev, 'USGS 3DEP LiDAR', `${id} heights from lidar`);
    assert.ok(c.elev.length * 20 >= c.lap * 0.95, `${id} heights every 20 m`);
  }
  for (const id of ['rimrock', 'watts']) { assert.equal(D(id, 'colM'), 10000); assert.equal(D(id, 'colW'), 6000); }
  assert.equal(D('westwindsor', 'colM'), 8000);
  assert.ok(!courseById('hershey').source.approx, 'Hershey follows its mapped course paths');
  assert.ok(!courseById('obetz').source.approx, 'Obetz is traced from the state meet course map');
  for (const id of ['rimrock', 'watts', 'westwindsor']) assert.ok(!courseById(id).source.approx, `${id} follows its official course map`);
  assert.equal(REGIONS.Northeast.state, 'hershey', 'the PIAA championships at Hershey');
  assert.equal(REGIONS.Midwest.state, 'obetz', 'the OHSAA championships at Fortress Obetz');
  const reg = (region) => collegeCareerSchedule(PROGRAMS.find((p) => p.div === 'D1' && p.dreg === region), 1).find((e) => e.meet?.key === 'regional')?.meet.course;
  assert.equal(reg('Midwest'), 'rimrock', 'NCAA Midwest regional at Rim Rock Farm');
  assert.equal(reg('Mid-Atlantic'), 'westwindsor', 'NCAA Mid-Atlantic regional at West Windsor');
  assert.equal(reg('South Central'), 'watts', 'NCAA South Central regional at the Dale Watts course');
  // a top state field: the hilly Hershey course runs slower than flat Obetz
  const h = champWinner('hershey', 'hsB', null, 63), o = champWinner('obetz', 'hsB', null, 63);
  assert.ok(o > 14 * 60 + 35 && o < 15 * 60 + 20, `Obetz ${o.toFixed(1)} s`);
  assert.ok(h > o && h < 15 * 60 + 40, `Hershey ${h.toFixed(1)} s`);
});

// Courses added after those, each traced from its official course map: heights from lidar,
// the distances of their championships, a place in the calendars and times near the real ones.
test('Agri Park: distances, source, calendar and times', () => {
  const c = courseById('agripark');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(REGIONS.South.invite, 'agripark');
  assert.ok(Math.abs(champWinner('agripark', 'colM', null, 76) / 1718.8 - 1) < 0.03, 'men 10K (28:38.8 in 2023)');
  assert.ok(Math.abs(champWinner('agripark', 'colW', null, 76) / 1173.6 - 1) < 0.03, 'women 6K (19:33.6 in 2025)');
});

test('Michigan International Speedway: distances, source, calendar and times', () => {
  const c = courseById('mis');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(REGIONS.Midwest.invite, 'mis');
  assert.ok(Math.abs(champWinner('mis', 'hsB', null, 63) / 850.4 - 1) < 0.04, 'boys 5K (finals record 14:10.4)');
  assert.ok(Math.abs(champWinner('mis', 'hsG', null, 63) / 969.5 - 1) < 0.04, 'girls 5K (finals record 16:09.5)');
});

test('Les Bolstad (Griak): distances, source, calendar and times', () => {
  const c = courseById('griak');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(REGIONS.Heartland.big, 'griak');
  assert.ok(Math.abs(champWinner('griak', 'colM', null, 76) / 1416.4 - 1) < 0.03, 'men 8K (23:36.4 in 2023)');
  assert.ok(Math.abs(champWinner('griak', 'colW', null, 73) / 1227.6 - 1) < 0.03, 'women 6K (20:27.6 in 2023)');
});

test('Bowdoin Park: distances, source, calendar and times', () => {
  const c = courseById('bowdoin');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  const z = c.elev.map((e) => e[1]), climb = Math.max(...z) - Math.min(...z);
  assert.ok(climb > 60 && climb < 72, `the county map's profile climbs from about 10 to 230 feet: ${climb.toFixed(1)} m`);
  assert.equal(REGIONS.Northeast.regional, 'bowdoin');
  assert.ok(Math.abs(champWinner('bowdoin', 'hsB', null, 63) / 909.6 - 1) < 0.03, 'boys 5K (15:09.6 in 2026)');
  assert.ok(Math.abs(champWinner('bowdoin', 'hsG', null, 63) / 1020.6 - 1) < 0.03, 'girls 5K (17:00.6 in 2025)');
});

test('Atapuerca: distances, source, calendar and times', () => {
  const c = courseById('atapuerca');
  assert.equal(c.lap, 2034, 'Circuito B');
  assert.deepEqual(['proM', 'proW'].map((d) => raceDistance(c, d)), [6821, 6821]);
  assert.ok(!c.source.approx && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('atapuerca', 'proM', null, 88) / 1205 - 1) < 0.03, 'men (20:05 in 2025)');
  assert.ok(Math.abs(champWinner('atapuerca', 'proW', null, 88) / 1341 - 1) < 0.04, 'women (22:21 in 2025)');
});

test('WakeMed: distances, source and times', () => {
  const c = courseById('wakemed');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'NC OneMap LiDAR DEM' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('wakemed', 'hsB', null, 63) / 878 - 1) < 0.03, 'boys 5K (14:38 in 2026)');
  assert.ok(Math.abs(champWinner('wakemed', 'hsG', null, 63) / 1011 - 1) < 0.03, 'girls 5K (16:51 in 2026)');
});

test('Chambers Creek: distances, loops, source and times', () => {
  const c = courseById('chamberscreek');
  assert.deepEqual(['proM', 'colM', 'colW'].map((d) => raceDistance(c, d)), [10000, 8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.features.filter((f) => f.type === 'hay').length, 2, 'the hay bale, once in each 3 km loop');
  assert.ok(Math.abs(champWinner('chamberscreek', 'colM', null, 76) / 1360.2 - 1) < 0.03, 'men 8K (22:40.2 in 2023)');
  assert.ok(Math.abs(champWinner('chamberscreek', 'colW', null, 76) / 1149.7 - 1) < 0.03, 'women 6K (19:09.7 in 2023)');
});

test("Cap'Découverte: the 2024 French championships' distances, loops and source", () => {
  const c = courseById('capdecouverte');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW'].map((d) => raceDistance(c, d)), [9920, 9190, 7690, 5960]);
  assert.ok(!c.source.approx && c.source.elev.startsWith('IGN LiDAR HD') && c.elev.length * 20 >= c.lap * 0.95);
  const z = c.elev.map((e) => e[1]);
  assert.ok(Math.max(...z) - Math.min(...z) > 22, 'down toward the pit and back up');
  assert.equal(c.s.filter((q) => q[2] === 'Down to the Excavator').length, 3, 'the large loop three times');
  // the 2024 races (32:33 and 34:20) came after days of rain, in sticky clay, with a national field; the course is set
  // for an ordinary day, so a world-class field wins faster than that, but not by more than about a tenth
  for (const [div, real] of /** @type {[string, number][]} */ ([['proM', 1953], ['proW', 2060]])) {
    const k = champWinner('capdecouverte', div, null, 88) / real;
    assert.ok(k > 0.89 && k < 0.97, `${div}: ${k.toFixed(3)} of the 2024 winning time`);
  }
});

test('Wickham Park: distances, source and times', () => {
  const c = courseById('wickham');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('wickham', 'hsB', null, 63) / 921 - 1) < 0.03, 'boys 5K (15:29 in 2019, 15:13 in 2024)');
  assert.ok(Math.abs(champWinner('wickham', 'hsG', null, 63) / 1072 - 1) < 0.03, 'girls 5K (17:52 in 2019)');
});

test("Plouay: the 2018 French championships' distances, loops and source", () => {
  const c = courseById('plouay');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10010, 9010, 7680, 5970, 5970]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2] === 'The Lake Shore').length, 5, 'the small loop, the middle one and three large ones');
  // the 2018 race (33:38) was run in steady rain and mud; the course is set for an ordinary day
  const k = champWinner('plouay', 'proM', null, 88) / 2018;
  assert.ok(k > 0.89 && k < 0.97, `${k.toFixed(3)} of the 2018 winning time`);
});

test("Trentham: the 2026 New Zealand Secondary Schools loop, whole laps only", () => {
  const c = courseById('trentham');
  assert.equal(c.lap, 2000);
  for (const d of ['hsB', 'hsG', 'colM', 'colW', 'proM', 'proW']) assert.equal(raceDistance(c, d) % 2000, 0, `${d} starts on the start line`);
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [6000, 4000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2021');
  for (const [d, t] of [['hsB', 1187], ['hsG', 898]]) { // the 2026 winners, 19:47 and 14:58
    const k = champWinner('trentham', d, null, 63) / t;
    assert.ok(k > 0.93 && k < 1.02, `${d}: ${k.toFixed(3)} of the 2026 winning time`);
  }
});

test('John Hunt Park: distances, source and times', () => {
  const c = courseById('johnhunt');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('johnhunt', 'colM', null, 73) / 1749.1 - 1) < 0.03, 'men 10K (29:09.1 in 2025)');
  // the 2025 women's race (18:43.8) was won by a runner far ahead of a regional field
  assert.ok(Math.abs(champWinner('johnhunt', 'colW', null, 73) / 1123.8 - 1) < 0.06, 'women 6K (18:43.8 in 2025)');
});

test('Angel Mounds: distances, source and times', () => {
  const c = courseById('angelmounds');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.deepEqual(c.s.filter((q) => q[2] === 'Start Straight').length, 4, 'four loops: 2, 2, 3 and 3 km');
  assert.ok(Math.abs(champWinner('angelmounds', 'colM', null, 73) / 1782.8 - 1) < 0.03, 'men 10K (29:42.8 in 2025)');
  assert.ok(Math.abs(champWinner('angelmounds', 'colW', null, 73) / 1177.97 - 1) < 0.03, 'women 6K (19:37.97 in 2025)');
});

test('Oatlands: distances, source and times', () => {
  const c = courseById('oatlands');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('oatlands', 'hsB', null, 63) / 941 - 1) < 0.03, 'boys 5K (15:16 in 2013, 16:06 in 2019)');
  assert.ok(Math.abs(champWinner('oatlands', 'hsG', null, 63) / 1077 - 1) < 0.03, 'girls 5K (17:57 in 2019)');
});

test('Ivey Redmon Park: distances, source and times', () => {
  const c = courseById('iveyredmon');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('iveyredmon', 'hsB', null, 63) / 905.45 - 1) < 0.03, 'boys 5K (15:05.45 in 2023)');
  assert.ok(Math.abs(champWinner('iveyredmon', 'hsG', null, 63) / 1014.06 - 1) < 0.04, 'girls 5K (16:54.06 in 2023)');
});

test('Sunken Meadow: distances, source and times', () => {
  const c = courseById('sunkenmeadow');
  for (const d of ['hsB', 'hsG']) assert.equal(raceDistance(c, d), 5000);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('sunkenmeadow', 'hsB', null, 63) / 932.3 - 1) < 0.03, 'boys 5K (15:32.3, the record)');
  assert.ok(Math.abs(champWinner('sunkenmeadow', 'hsG', null, 63) / 1065.9 - 1) < 0.03, 'girls 5K (17:45.9 in 2009; the record is 16:52.97)');
});

test('Laeken: distances, source and times', () => {
  const c = courseById('laeken');
  assert.deepEqual(['proM', 'proW', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9000, 9000, 6000, 4500]);
  assert.ok(!c.source.approx && c.source.elev === 'Digitaal Hoogtemodel Vlaanderen II' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('laeken', 'proM', null, 88) / 1817 - 1) < 0.05, 'men 9 km (30:17 in 2023, in deep mud)');
  assert.ok(Math.abs(champWinner('laeken', 'proW', null, 88) / 2020 - 1) < 0.05, 'women 9 km (33:40 in 2023)');
});

test('Wollaton Park: distances, source and times', () => {
  const c = courseById('wollaton');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 8000, 8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'Environment Agency LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2] === 'Digby Avenue').length, 2, 'two 2 km laps, then two of 3 km');
});

test('Yankton Trail Park: distances, source and times', () => {
  const c = courseById('yankton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('yankton', 'colM', null, 68) / 1806.8 - 1) < 0.03, 'men 10K (30:06.8 in 2026)');
  // each race as its own official map has it: the 6K cuts the west loop short every lap, the 5K and the 8K go other ways
  const names = (/** @type {number} */ D) => routed(c, D).s.map((q) => q[2]), count = (/** @type {number} */ D, /** @type {string} */ n) => names(D).filter((x, i, a) => x === n && a[i - 1] !== n).length;
  assert.equal(routed(c, 10000), c, 'the 10K is the end of the lap');
  assert.equal(count(6000, 'The Short Turn'), 3);
  assert.ok(names(5000).every((n) => n.startsWith('The Twilight')));
  assert.equal(count(8000, 'The East Loop'), 3); assert.equal(count(8000, 'The Big Loop'), 1);
});

test('Forest Akers East: distances, source and times', () => {
  const c = courseById('forestakers');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('forestakers', 'colM', null, 74) / 1391.6 - 1) < 0.03, 'men 8K (23:11.6 at the 2025 Big Ten)');
  assert.ok(Math.abs(champWinner('forestakers', 'colW', null, 76) / 1171.3 - 1) < 0.03, 'women 6K (19:31.3 at the 2025 Big Ten)');
});

test('Hopkinton Fairgrounds: distances, source and times', () => {
  const c = courseById('hopkinton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('hopkinton', 'colM', null, 67) / 1475.2 - 1) < 0.04, 'men 8K (24:35.2 in 2024)');
  assert.ok(Math.abs(champWinner('hopkinton', 'colW', null, 67) / 1303.4 - 1) < 0.04, 'women 6K (21:43.4 in 2024)');
});

test("Hopkinton: every full lap goes through the barn's doors", () => {
  const c = courseById('hopkinton'), [A, B, C] = [[357.6, -335.8], [366.6, -345], [373.1, -318.8]]; // (its corners: js/render/barn.js)
  const l = Math.hypot(C[0] - A[0], C[1] - A[1]), ux = (C[0] - A[0]) / l, uy = (C[1] - A[1]) / l, mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  for (const [D, times] of [[8000, 3], [6000, 2], [5000, 2]]) {
    const r = new Race({ course: c, divKey: 'colM', distance: D, entrants: makeField(new RNG(1), { divKey: 'colM', nTeams: 4 }).entrants, seed: 1 }), T = r.track, barns = T.features.filter((f) => f.type === 'barn' && f.at > 0 && f.at < T.D);
    assert.equal(barns.length, times, `${D} m`);
    for (const f of barns) for (let k = 0; k <= 23; k++) {
      const p = Math.round((T.offset + f.at + k) % T.lap), x = r.plan.X[p] - mx, y = r.plan.Y[p] - my, along = x * ux + y * uy, off = Math.abs(x * uy - y * ux);
      assert.ok(Math.abs(along - k) < 1.5 && off + T.widthAt(f.at + k) / 2 < 1.95, `${D} m, ${k} m in: ${along.toFixed(1)} along, ${off.toFixed(2)} off`);
    }
  }
});

test('St. Lawrence: distances, source and times', () => {
  const c = courseById('stlawrence');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('stlawrence', 'colM', null, 67) / 1505.5 - 1) < 0.04, 'men 8K (25:05.5 in 2025)');
  assert.ok(Math.abs(champWinner('stlawrence', 'colW', null, 67) / 1281.6 - 1) < 0.04, 'women 6K (21:21.6 in 2025)');
  const z = (/** @type {number} */ m) => c.elev[Math.round((c.lap - 8000 + m) / 20)][1];
  assert.ok(z(2850) - z(2700) > 7, 'the climb from the river, 9 m on the map\'s own profile');
});

test('Whitetail: distances, source and times', () => {
  const c = courseById('whitetail');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('whitetail', 'colW', null, 67) / 1242.2 - 1) < 0.03, 'women 6K (20:42.2 in 2023)');
});

test('Riverside City Course: distances, source and times', () => {
  const c = courseById('riverside');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('riverside', 'colM', null, 67) / 1463 - 1) < 0.03, 'men 8K (24:23.0 in 2023)');
  assert.ok(Math.abs(champWinner('riverside', 'colW', null, 67) / 1292.8 - 1) < 0.05, 'women 6K (21:32.8 in 2023)');
});

test('Pomona College: distances, source and times', () => {
  const c = courseById('pomona');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('pomona', 'colM', null, 67) / 1490 - 1) < 0.03, 'men 8K (24:50.0 in 2025)');
  assert.ok(Math.abs(champWinner('pomona', 'colW', null, 67) / 1288 - 1) < 0.04, 'women 6K (21:28.0 in 2025)');
});

test('Max Cross Country Course: distances, source and times', () => {
  const c = courseById('wartburg');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('wartburg', 'colM', null, 67) / 1449.7 - 1) < 0.03, 'men 8K (24:09.7 in 2023)');
  assert.ok(Math.abs(champWinner('wartburg', 'colW', null, 67) / 1251.6 - 1) < 0.03, 'women 6K (20:51.6 in 2023)');
});

test('LCU Cross Country Course: distances, source and times', () => {
  const c = courseById('lubbock');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('lubbock', 'colM', null, 70) / 1770.1 - 1) < 0.03, 'men 10K (29:30.1 in 2026)');
});

test('Field of Dreams: distances, source and times', () => {
  const c = courseById('houghton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
});

test('Regional Athletic Complex: distances, source and times', () => {
  const c = courseById('slcrac');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('slcrac', 'colM', null, 76) / 1785.3 - 1) < 0.045, 'men 10K (29:45.3 in 2025)');
  assert.ok(Math.abs(champWinner('slcrac', 'colW', null, 76) / 1146.6 - 1) < 0.03, 'women 6K (19:06.6 in 2025)');
});

test('Tom Rutledge Course: distances, source and times', () => {
  const c = courseById('rutledge');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('rutledge', 'colM', null, 78) / 1744.3 - 1) < 0.03, 'men 10K (29:04.3 in 2023)');
  assert.ok(Math.abs(champWinner('rutledge', 'colW', null, 78) / 1170.1 - 1) < 0.03, 'women 6K (19:30.1 in 2023)');
});

test('DREAM Park: distances, source and times', () => {
  const c = courseById('dreampark');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('dreampark', 'colM', null, 67) / 1485.1 - 1) < 0.03, 'men 8K (24:45.1 in 2023)');
  assert.ok(Math.abs(champWinner('dreampark', 'colW', null, 67) / 1301.9 - 1) < 0.05, 'women 6K (21:41.9 in 2023)');
});

test('Kearney Country Club: distances, source and times', () => {
  const c = courseById('kearney');
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('kearney', 'hsB', null, 63) / 892.01 - 1) < 0.04, 'boys 5K (14:52.0 in 2024)');
});

test('Hart Ranch: distances, source and times', () => {
  const c = courseById('hartranch');
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('hartranch', 'hsB', null, 63) / 893.9 - 1) < 0.05, 'boys 5K (14:53.9 in 2026)');
  assert.ok(Math.abs(champWinner('hartranch', 'hsG', null, 63) / 1026.5 - 1) < 0.05, 'girls 5K (17:06.5 in 2026)');
});

test('National Trail Raceway: distances, source and times', () => {
  const c = courseById('ohiontr');
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ohiontr', 'hsB', null, 63) / 934.53 - 1) < 0.05, 'boys 5K (15:34.5 in 2014)');
  assert.ok(Math.abs(champWinner('ohiontr', 'hsG', null, 63) / 1089.43 - 1) < 0.06, 'girls 5K (18:09.4 in 2014)');
});

test('Colfax Golf Club: distances, source and times', () => {
  const c = courseById('colfax');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('colfax', 'colM', null, 76) / 1733.7 - 1) < 0.03, 'men 10K (28:53.7 in 2024)');
  assert.ok(Math.abs(champWinner('colfax', 'colW', null, 76) / 1157.1 - 1) < 0.035, 'women 6K (19:17.1 in 2024)');
});

test('Green Hill Park: distances, source and times', () => {
  const c = courseById('salem');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('salem', 'colM', null, 67) / 1455.2 - 1) < 0.03, 'men 8K (24:15.2 in 2025)');
  assert.ok(Math.abs(champWinner('salem', 'colW', null, 67) / 1260.7 - 1) < 0.035, 'women 6K (21:00.7 in 2025)');
});

test('West Branch: distances, source and times', () => {
  const c = courseById('lockhaven');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('lockhaven', 'colM', null, 67) / 1480.0 - 1) < 0.03, 'men 8K (24:40.0 in 2023)');
  assert.ok(Math.abs(champWinner('lockhaven', 'colW', null, 67) / 1252.2 - 1) < 0.03, 'women 6K (20:52.2 in 2023)');
});

test('Lakeside Golf Course: distances, source and times', () => {
  const c = courseById('fortdodge');
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('fortdodge', 'hsB', null, 63) / 894.6 - 1) < 0.03, 'boys 5K (14:54.6 in 2025)');
  assert.ok(Math.abs(champWinner('fortdodge', 'hsG', null, 63) / 1061 - 1) < 0.04, 'girls 5K (17:41 in 2025)');
});

test('Wingate University: distances, source and times', () => {
  const c = courseById('wingate');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('wingate', 'colM', null, 70) / 1848.4 - 1) < 0.03, 'men 10K (30:48.4 in 2025)');
  assert.ok(Math.abs(champWinner('wingate', 'colW', null, 70) / 1277.1 - 1) < 0.05, 'women 6K (21:17.1 in 2025)');
});

test('Mark Bostick Golf Course: distances, source and times', () => {
  const c = courseById('bostick');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bostick', 'colM', null, 86) / 1706.8 - 1) < 0.04, 'men 10K (28:26.8 in 2023)');
  assert.ok(Math.abs(champWinner('bostick', 'colW', null, 86) / 1079.6 - 1) < 0.03, 'women 6K (17:59.6 in 2023)');
});

test('Hereford High School: distances, source and times', () => {
  const c = courseById('hereford');
  assert.deepEqual(['hsB', 'hsG'].map((d) => raceDistance(c, d)), [4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('hereford', 'hsB', null, 63) / 969.3 - 1) < 0.07, 'boys 3 miles (16:09.3 in 2025)');
  assert.ok(Math.abs(champWinner('hereford', 'hsG', null, 63) / 1131.1 - 1) < 0.07, 'girls 3 miles (18:51.1 in 2025)');
});

test('Walking Stick: distances, source and times', () => {
  const c = courseById('walkingstick');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('walkingstick', 'colM', null, 70) / 1784.9 - 1) < 0.03, 'men 10K (29:44.9 in 2025)');
  assert.ok(Math.abs(champWinner('walkingstick', 'colW', null, 70) / 1206.2 - 1) < 0.03, 'women 6K (20:06.2 in 2025)');
});

test('Shelby Farms Park: distances, source and times', () => {
  const c = courseById('shelby');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('shelby', 'colM', null, 70) / 1409.4 - 1) < 0.04, 'men 8K (23:29.4 in 2025)');
  assert.ok(Math.abs(champWinner('shelby', 'colW', null, 70) / 1223.2 - 1) < 0.03, 'women 6K (20:23.2 in 2025)');
});

test('Ash Creek Preserve: distances, source and times', () => {
  const c = courseById('ashcreek');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ashcreek', 'colM', null, 70) / 1766.3 - 1) < 0.05, 'men 10K (29:26.3 in 2025)');
  assert.ok(Math.abs(champWinner('ashcreek', 'colW', null, 70) / 1229.3 - 1) < 0.03, 'women 6K (20:29.3 in 2025)');
});

test('Arcade Creek: distances, source and times', () => {
  const c = courseById('arcade');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('arcade', 'colM', null, 80) / 1717.6 - 1) < 0.03, 'men 10K (28:37.6 in 2026)');
  assert.ok(Math.abs(champWinner('arcade', 'colW', null, 80) / 1135.6 - 1) < 0.03, 'women 6K (18:55.6 in 2026)');
});

test('Roger Milliken Center: distances, source and times', () => {
  const c = courseById('milliken');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 4023]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('milliken', 'colM', null, 70) / 1415 - 1) < 0.04, 'men 8K (23:35.0 in 2025)');
  assert.ok(Math.abs(champWinner('milliken', 'colW', null, 70) / 1216.8 - 1) < 0.03, 'women 6K (20:16.8 in 2025)');
});

test('Central Oahu Regional Park: distances, source and times', () => {
  const c = courseById('oahu');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('oahu', 'hsB', null, 63) / 960 - 1) < 0.04, 'boys 5K (16:00 in 2025)');
  assert.ok(Math.abs(champWinner('oahu', 'hsG', null, 63) / 1083 - 1) < 0.03, 'girls 5K (18:03 in 2025)');
});

test('Bill Huyck Course: distances, source and times', () => {
  const c = courseById('carleton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('carleton', 'colM', null, 70) / 1417 - 1) < 0.03, 'men 8K (23:37.0 in 2026)');
  assert.ok(Math.abs(champWinner('carleton', 'colW', null, 70) / 1204.8 - 1) < 0.03, 'women 6K (20:04.8 in 2026)');
});

test('St. Olaf College: distances, source and times', () => {
  const c = courseById('stolaf');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5300]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('stolaf', 'colM', null, 67) / 1467.5 - 1) < 0.03, 'men 8K (24:27.5 in 2026)');
  assert.ok(Math.abs(champWinner('stolaf', 'colW', null, 67) / 1296.4 - 1) < 0.03, 'women 6K (21:36.4 in 2026)');
});

test('Saukie Golf Course: distances, source and times', () => {
  const c = courseById('saukie');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('saukie', 'colM', null, 67) / 1454.2 - 1) < 0.03, 'men 8K (24:14.2 in 2024)');
  assert.ok(Math.abs(champWinner('saukie', 'colW', null, 67) / 1264.6 - 1) < 0.03, 'women 6K (21:04.6 in 2026)');
});

test('Big Spring High School: distances, source and times', () => {
  const c = courseById('bigspring');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bigspring', 'colM', null, 67) / 1516.8 - 1) < 0.04, 'men 8K (25:16.8 in 2025)');
  assert.ok(Math.abs(champWinner('bigspring', 'colW', null, 67) / 1284.5 - 1) < 0.03, 'women 6K (21:24.5 in 2025)');
});

test('Iowa State: distances, source and times', () => {
  const c = courseById('ames');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ames', 'colM', null, 80) / 1727.1 - 1) < 0.03, 'men 10K (28:47.1 in 2026)');
  assert.ok(Math.abs(champWinner('ames', 'colW', null, 80) / 1158.9 - 1) < 0.03, 'women 6K (19:18.9 in 2026)');
});

test('UNM North Golf Course: distances, source and times', () => {
  const c = courseById('unm');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('unm', 'colM', null, 80) / 1721.9 - 1) < 0.03, 'men 10K (28:41.9 in 2026)');
  assert.ok(Math.abs(champWinner('unm', 'colW', null, 80) / 1148.3 - 1) < 0.03, 'women 6K (19:08.3 in 2026)');
});

test('Genesee Valley Park: distances, source and times', () => {
  const c = courseById('genesee');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('genesee', 'colM', null, 67) / 1451.7 - 1) < 0.03, 'men 8K (24:11.7 in 2025)');
  assert.ok(Math.abs(champWinner('genesee', 'colW', null, 67) / 1298.2 - 1) < 0.04, 'women 6K (21:38.2 in 2025)');
});

test('SUNY Fredonia: distances, source and times', () => {
  const c = courseById('fredonia');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 4023]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('fredonia', 'colM', null, 67) / 1473.8 - 1) < 0.03, 'men 8K (24:33.8 in 2026)');
  assert.ok(Math.abs(champWinner('fredonia', 'colW', null, 67) / 1262.8 - 1) < 0.03, 'women 6K (21:02.8 in 2026)');
});

test('Fort Vancouver: distances, source and times', () => {
  const c = courseById('fortvan');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev.startsWith('NOAA Digital Coast lidar') && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('fortvan', 'colM', null, 70) / 1431.2 - 1) < 0.03, 'men 8K (23:51.2 in 2026)');
  assert.ok(Math.abs(champWinner('fortvan', 'colW', null, 70) / 1258.1 - 1) < 0.03, 'women 6K (20:58.1 in 2026)');
});

test('Harkness Memorial State Park: distances, source and times', () => {
  const c = courseById('harkness');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('harkness', 'colM', null, 68) / 1443.4 - 1) < 0.03, 'men 8K (24:03.4 in 2024)');
  assert.ok(Math.abs(champWinner('harkness', 'colW', null, 68) / 1247.3 - 1) < 0.03, 'women 6K (20:47.3 in 2024)');
});

test('Sanders Ferry Park: distances, source and times', () => {
  const c = courseById('sandersferry');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('sandersferry', 'hsB', null, 63) / 891.5 - 1) < 0.04, 'boys 5K (14:51.5 in 2023)');
  assert.ok(Math.abs(champWinner('sandersferry', 'hsG', null, 63) / 1004.1 - 1) < 0.05, 'girls 5K (16:44.1 in 2023)');
});

test('The Ridges: distances, source and times', () => {
  const c = courseById('ridges');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ridges', 'hsB', null, 63) / 903.2 - 1) < 0.03, 'boys 5K (15:03.2 in 2025)');
  assert.ok(Math.abs(champWinner('ridges', 'hsG', null, 63) / 1021.6 - 1) < 0.04, 'girls 5K (17:01.6 in 2026)');
});

test('Old Settlers Park: distances, source and times', () => {
  const c = courseById('oldsettlers');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('oldsettlers', 'hsB', null, 63) / 876.3 - 1) < 0.03, 'boys 5K (14:36.3 in 2026)');
  assert.ok(Math.abs(champWinner('oldsettlers', 'hsG', null, 63) / 1005.7 - 1) < 0.03, 'girls 5K (16:45.7 in 2025)');
});

test('Norris Penrose Event Center: distances, source and times', () => {
  const c = courseById('penrose');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('penrose', 'hsB', null, 63) / 902.1 - 1) < 0.03, 'boys 5K (15:02.1 in 2024)');
  assert.ok(Math.abs(champWinner('penrose', 'hsG', null, 63) / 1014.7 - 1) < 0.03, 'girls 5K (16:54.7 in 2024)');
});

test('Sun Willows: distances, source and times', () => {
  const c = courseById('sunwillows');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('sunwillows', 'hsB', null, 63) / 887.9 - 1) < 0.03, 'boys 5K (14:47.9 in 2025)');
  assert.ok(Math.abs(champWinner('sunwillows', 'hsG', null, 63) / 1086.4 - 1) < 0.07, 'girls 5K (18:06.4 in 2025)');
});

test('Lane Community College: distances, source and times', () => {
  const c = courseById('lane');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('lane', 'hsB', null, 63) / 893.3 - 1) < 0.02, 'boys 5K (14:53.3 in 2026)');
  assert.ok(Math.abs(champWinner('lane', 'hsG', null, 63) / 1017.6 - 1) < 0.03, 'girls 5K (16:57.6 in 2026)');
});

test('Bartlett High School: distances, source and times', () => {
  const c = courseById('bartlett');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bartlett', 'hsB', null, 63) / 934 - 1) < 0.03, 'boys 5K (15:34.0 in 2026)');
  assert.ok(Math.abs(champWinner('bartlett', 'hsG', null, 63) / 1112.1 - 1) < 0.05, 'girls 5K (18:32.1 in 2026)');
});

test('Albufeira: distances, source and times', () => {
  const c = courseById('albufeira');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9280, 5620, 5620]);
  assert.ok(!c.source.approx && c.source.elev === 'Direção-Geral do Território lidar DTM' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('albufeira', 'proM', null, 88) / 1639 - 1) < 0.03, 'men 9.28K (27:19.0 in 2026)');
  assert.ok(Math.abs(champWinner('albufeira', 'proW', null, 88) / 1896 - 1) < 0.04, 'women 9.28K (31:36.0 in 2026)');
});

test('Cave Creek Golf Course: distances, source and times', () => {
  const c = courseById('cave');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('cave', 'hsB', null, 63) / 896.2 - 1) < 0.06, 'boys 5K (14:56.2 in 2025)');
  assert.ok(Math.abs(champWinner('cave', 'hsG', null, 63) / 1085.8 - 1) < 0.04, 'girls 5K (18:05.8 in 2025)');
});

test('North Rock Creek: distances, source and times', () => {
  const c = courseById('nrc');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('nrc', 'hsB', null, 63) / 949.57 - 1) < 0.03, 'boys 5K (15:49.6 in 2025)');
});

test('Hardwick Park: distances, source and times', () => {
  const c = courseById('hardwick');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [12400, 8300, 8300, 6100, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'Environment Agency LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Switchback')).length, 3, 'three long laps');
  assert.ok(Math.abs(champWinner('hardwick', 'proM', null, 83) / 2227 - 1) < 0.03, 'senior men 12.4K (37:07 in 2026)');
});

test('Stromlo Forest Park: distances, source and times', () => {
  const c = courseById('stromlo');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 10000, 10000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev.startsWith('Geoscience Australia 5 m LiDAR') && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.lap, 2500, 'every race is whole laps from the start line, clear of the dam');
  assert.ok(Math.abs(champWinner('stromlo', 'colM', null, 79) / 1766 - 1) < 0.03, 'men 10K (29:26, the course best, 2023)');
  assert.ok(Math.abs(champWinner('stromlo', 'proW', null, 79) / 2016 - 1) < 0.05, 'women 10K (33:36 in 2025)');
});

test('Callendar Park: distances, source and times', () => {
  const c = courseById('falkirk');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 10000, 10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'Scottish Government LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Wood Edge')).length, 3, 'three long laps');
  assert.ok(Math.abs(champWinner('falkirk', 'proM', null, 83) / 1841 - 1) < 0.03, 'senior men 10K (30:41 in 2026)');
  assert.ok(Math.abs(champWinner('falkirk', 'proW', null, 83) / 2100 - 1) < 0.03, 'senior women 10K (35:00 in 2026)');
});

test('Toro Park: distances, source and times', () => {
  const c = courseById('toro');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('toro', 'hsB', null, 63) / 921 - 1) < 0.04, 'boys 4.828K (15:21.0 in 2017)');
  assert.ok(Math.abs(champWinner('toro', 'hsG', null, 63) / 1067.3 - 1) < 0.04, 'girls 4.828K (17:47.3 in 2017)');
});

test('Great Park: distances, source and times', () => {
  const c = courseById('wood');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('wood', 'hsB', null, 70) / 815.5 - 1) < 0.05, 'boys 4.828K (13:35.5 in 2026)');
  assert.ok(Math.abs(champWinner('wood', 'hsG', null, 70) / 947.6 - 1) < 0.04, 'girls 4.828K (15:47.6 in 2026)');
});

test('Bela Vista: distances, source and times', () => {
  const c = courseById('lisbon');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10225, 6225, 6225]);
  assert.ok(!c.source.approx && c.source.elev === 'Direção-Geral do Território lidar DTM' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('lisbon', 'proM', null, 88) / 1810 - 1) < 0.04, 'men 10.225K (30:10.0 in 2019)');
  assert.ok(Math.abs(champWinner('lisbon', 'proW', null, 88) / 1612 - 1) < 0.04, 'women 8.225K (26:52.0 in 2019)');
});

test('Paradise Valley: distances, source and times', () => {
  const c = courseById('casper');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('casper', 'hsB', null, 63) / 955.2 - 1) < 0.05, 'boys 5K (15:55.2 in 2020)');
  assert.ok(Math.abs(champWinner('casper', 'hsG', null, 63) / 1118.5 - 1) < 0.05, 'girls 5K (18:38.5 in 2020)');
});

test('Elvin R. King Course: distances, source and times', () => {
  const c = courseById('cedarville');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('cedarville', 'colM', null, 68) / 1451.8 - 1) < 0.03, 'men 8K (24:11.8 in 2010)');
  assert.ok(Math.abs(champWinner('cedarville', 'colW', null, 68) / 1267.9 - 1) < 0.03, 'women 6K (21:07.9 in 2015)');
  assert.ok(Math.abs(champWinner('cedarville', 'hsB', null, 60) / 943.2 - 1) < 0.03, 'boys 5K (15:43.2 in 2015)');
});

test('Calvin University: distances, source and times', () => {
  const c = courseById('calvin');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('calvin', 'colM', null, 66) / 1493.4 - 1) < 0.03, 'men 8K (24:53.4 in 2018)');
  assert.ok(Math.abs(champWinner('calvin', 'colM', null, 66) / 1505.1 - 1) < 0.03, 'men 8K (25:05.1 in 2021)');
});

test('Penn State Blue & White: distances, source and times', () => {
  const c = courseById('pennstate');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8369, 6000, 4023]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('pennstate', 'colM', null, 70) / 1526.9 - 1) < 0.03, 'men 5.2 miles (25:26.9 in 2021)');
  assert.ok(Math.abs(champWinner('pennstate', 'colW', null, 80) / 1151.2 - 1) < 0.03, 'women 6K (19:11.2 in 2024)');
});

test('Thetford Academy: distances, source and times', () => {
  const c = courseById('thetford');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5020, 5020, 5020]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('thetford', 'hsB', null, 63) / 953.1 - 1) < 0.03, 'boys (15:53.1 in 2025)');
  assert.ok(Math.abs(champWinner('thetford', 'hsG', null, 62) / 1109.3 - 1) < 0.03, 'girls (18:29.3 in 2025)');
});

test('Principia North Farm: distances, source and times', () => {
  const c = courseById('principia');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('principia', 'colM', null, 68) / 1443.6 - 1) < 0.03, 'men 8K (24:03.6 in 2017)');
  assert.ok(Math.abs(champWinner('principia', 'colW', null, 68) / 1239.2 - 1) < 0.03, 'women 6K (20:39.2 in 2017)');
});

test('Fort Devens: distances, source and times', () => {
  const c = courseById('devens');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('devens', 'hsB', null, 60) / 933.3 - 1) < 0.03, 'boys (15:33.3 in 2025)');
  assert.ok(Math.abs(champWinner('devens', 'hsG', null, 62) / 1035.1 - 1) < 0.03, 'girls (17:15.1 in 2025)');
});

test('St. James Farm: distances, source and times', () => {
  const c = courseById('stjames');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 4023]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('stjames', 'colM', null, 66) / 1506 - 1) < 0.03, 'men 8K (25:06.0 in 2017)');
});

test('Bethpage State Park: distances, source and times', () => {
  const c = courseById('bethpage');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bethpage', 'colM', null, 76) / 1811 - 1) < 0.03, 'men 10K (30:11.0 in 2026)');
  assert.ok(Math.abs(champWinner('bethpage', 'colW', null, 80) / 1186.9 - 1) < 0.03, 'women 6K (19:46.9 in 2026)');
});

test('Portneuf Wellness Complex: distances, source and times', () => {
  const c = courseById('pocatello');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('pocatello', 'hsB', null, 64) / 910.8 - 1) < 0.05, 'boys 5K (15:10.8 in 2026)');
  assert.ok(Math.abs(champWinner('pocatello', 'hsG', null, 64) / 1115.5 - 1) < 0.05, 'girls 5K (18:35.5 in 2026)');
});

test('Milo McIver: distances, source and times', () => {
  const c = courseById('mciver');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('mciver', 'colM', null, 74) / 1441.1 - 1) < 0.05, 'men 8K (24:01.1 in 2024)');
  assert.ok(Math.abs(champWinner('mciver', 'colW', null, 74) / 1254.1 - 1) < 0.05, 'women 6K (20:54.1 in 2024)');
});

test('Eagle Island: distances, source and times', () => {
  const c = courseById('eagle');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('eagle', 'hsB', null, 70) / 893.3 - 1) < 0.05, 'boys 5K (14:53.3 in 2024)');
  assert.ok(Math.abs(champWinner('eagle', 'hsG', null, 70) / 1020 - 1) < 0.05, 'girls 5K (17:00.0 in 2024)');
});

test('Stanford Golf Course: distances, source and times', () => {
  const c = courseById('stanfordgc');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('stanfordgc', 'colM', null, 66) / 1426.4 - 1) < 0.05, 'men 8K (23:46.4 in 2018)');
  assert.ok(Math.abs(champWinner('stanfordgc', 'colW', null, 66) / 1232.5 - 1) < 0.05, 'women 6K (20:32.5 in 2018)');
});

test('Killens Pond State Park: distances, source and times', () => {
  const c = courseById('killens');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('killens', 'hsB', null, 60) / 937.9 - 1) < 0.03, 'boys (15:37.9 in 2025)');
  assert.ok(Math.abs(champWinner('killens', 'hsG', null, 62) / 1054.4 - 1) < 0.03, 'girls (17:34.4 in 2025)');
});

test('Ponaganset: distances, source and times', () => {
  const c = courseById('ponaganset');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ponaganset', 'hsB', null, 66) / 896.09 - 1) < 0.03, 'boys (14:56.1 in 2016)');
  assert.ok(Math.abs(champWinner('ponaganset', 'hsG', null, 62) / 1049.28 - 1) < 0.03, 'girls (17:29.3 in 2015)');
});

test('Oakville Indian Mounds: distances, source and times', () => {
  const c = courseById('oakville');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('oakville', 'hsB', null, 66) / 874.29 - 1) < 0.03, 'boys (14:34.3 in 2023)');
  assert.ok(Math.abs(champWinner('oakville', 'hsG', null, 62) / 1023.04 - 1) < 0.03, 'girls (17:03.0 in 2014)');
});

test('Queensbury: distances, source and times', () => {
  const c = courseById('queensbury');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('queensbury', 'hsB', null, 66) / 897.6 - 1) < 0.03, 'boys (14:57.6 in 2026)');
  assert.ok(Math.abs(champWinner('queensbury', 'hsG', null, 68) / 1026.2 - 1) < 0.03, 'girls (17:06.2 in 2025)');
});

test('Hippodrome de Challans: distances, source and times', () => {
  const c = courseById('challans');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9840, 8990, 7560, 6130, 4430]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Pond Loop')).length, 2, 'two large loops');
  assert.ok(Math.abs(champWinner('challans', 'proM', null, 88) / 1727 - 1) < 0.03, 'men 9.84 km (28:47 in 2025)');
  assert.ok(Math.abs(champWinner('challans', 'proW', null, 88) / 1864 - 1) < 0.05, 'women 8.99 km (31:04 in 2025)');
});

test('Hunaudières: distances, source and times', () => {
  const c = courseById('lemans');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [11645, 7385, 7385, 5255, 5775]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Back Fence')).length, 5, 'five large loops');
  // the 2016 races (37:58 and 27:25) were run in deep mud; the course is set for an ordinary wet spring day
  const k = champWinner('lemans', 'proM', null, 88) / 2278, q = champWinner('lemans', 'proW', null, 88) / 1645;
  assert.ok(k > 0.94 && k < 1 && q > 0.93 && q < 1, `${k.toFixed(3)} and ${q.toFixed(3)} of the 2016 winning times`);
});

test('Hippodrome des Allègres: distances, source and times', () => {
  const c = courseById('montauban');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9823, 8623, 7573, 5323, 5825]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('Out to the Golf Course')).length, 3, 'three large loops');
});

test('Hippodrome de Vittel: distances, source and times', () => {
  const c = courseById('vittel');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10200, 9100, 7800, 5700, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Stable Yard')).length, 3, 'three large loops');
});

test('Oaklawn: distances, source and times', () => {
  const c = courseById('oaklawn');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('oaklawn', 'hsB', null, 62) / 931.5 - 1) < 0.04, 'boys 5K (15:31.5 in 2025)');
  assert.ok(Math.abs(champWinner('oaklawn', 'hsG', null, 62) / 1049.5 - 1) < 0.04, 'girls 5K (17:29.5 in 2025)');
});

test('Rancho San Rafael: distances, source and times', () => {
  const c = courseById('reno');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('reno', 'hsB', null, 63) / 942 - 1) < 0.045, 'boys 5K (15:42.0 in 2025)');
  assert.ok(Math.abs(champWinner('reno', 'hsG', null, 63) / 1074 - 1) < 0.045, 'girls 5K (17:54.0 in 2025)');
});

test('Ashton Cross Country Course: distances, source and times', () => {
  const c = courseById('ashton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ashton', 'colM', null, 70) / 1415 - 1) < 0.05, 'men 8K (23:35.0 in 2014)');
  assert.ok(Math.abs(champWinner('ashton', 'colW', null, 70) / 1166.3 - 1) < 0.05, 'women 6K (19:26.3 in 2014)');
});

test('Toka Sticks Golf Club: distances, source and times', () => {
  const c = courseById('toka');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('toka', 'hsB', null, 67) / 864.4 - 1) < 0.05, 'boys 5K (14:24.4 in 2024)');
  assert.ok(Math.abs(champWinner('toka', 'hsG', null, 67) / 950 - 1) < 0.05, 'girls 5K (15:50.0 in 2024)');
});

test('Gardner Municipal Golf Course: distances, source and times', () => {
  const c = courseById('gardner');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('gardner', 'hsB', null, 62) / 938 - 1) < 0.03, 'boys (15:38 in 2016)');
  assert.ok(Math.abs(champWinner('gardner', 'hsG', null, 57) / 1107 - 1) < 0.03, 'girls (18:27 in 2016)');
});

test('Goddard Memorial State Park: distances, source and times', () => {
  const c = courseById('goddard');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('goddard', 'hsB', null, 66) / 897.7 - 1) < 0.03, 'boys (14:57.7 in 2022)');
  assert.ok(Math.abs(champWinner('goddard', 'hsG', null, 77) / 966.87 - 1) < 0.03, 'girls (16:06.9 in 2018)');
});

test('Masterson Station Park: distances, source and times', () => {
  const c = courseById('masterson');
  assert.deepEqual(['hsB', 'colM', 'colW', 'proM'].map((d) => raceDistance(c, d)), [5000, 8000, 5000, 8000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('masterson', 'colM', null, 75) / 1422.1 - 1) < 0.03, 'men (23:42.1 in 2017)');
  assert.ok(Math.abs(champWinner('masterson', 'colW', null, 75) / 1002.1 - 1) < 0.03, 'women (16:42.1 in 2017)');
});

test('Pole Green Park: distances, source and times', () => {
  const c = courseById('polegreen');
  assert.deepEqual(['hsB', 'colM', 'colW', 'proM'].map((d) => raceDistance(c, d)), [4000, 8000, 6000, 8000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('polegreen', 'colM', null, 70) / 1447.1 - 1) < 0.03, 'men (24:07.1, under 20, in 2024)');
  assert.ok(Math.abs(champWinner('polegreen', 'colW', null, 66) / 1231 - 1) < 0.03, 'women (20:31.0, under 20, in 2024)');
});

test('Pierce College: distances, source and times', () => {
  const c = courseById('pierce');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('pierce', 'hsB', null, 50) / 936.5 - 1) < 0.05, 'boys 4.828K (15:36.5 in 2019)');
  assert.ok(Math.abs(champWinner('pierce', 'hsG', null, 50) / 1083.5 - 1) < 0.05, 'girls 4.828K (18:03.5 in 2019)');
});

test('Monument Valley Park: distances, source and times', () => {
  const c = courseById('monu');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('monu', 'hsB', null, 66) / 896.7 - 1) < 0.05, 'boys 5K (14:56.7 in 2026)');
  assert.ok(Math.abs(champWinner('monu', 'hsG', null, 66) / 1067.1 - 1) < 0.05, 'girls 5K (17:47.1 in 2026)');
});

test('Golden Gate Park: distances, source and times', () => {
  const c = courseById('ggp');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 4715]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ggp', 'proM', null, 76) / 1746 - 1) < 0.05, 'men 10K (29:06.0 in 2015)');
  assert.ok(Math.abs(champWinner('ggp', 'proW', null, 76) / 1191 - 1) < 0.05, 'women 6K (19:51.0 in 2015)');
});

test('Harlow Platts: distances, source and times', () => {
  const c = courseById('harlow');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('harlow', 'hsB', null, 58) / 930 - 1) < 0.04, 'men 5K (15:30.0 in 2024)');
  assert.ok(Math.abs(champWinner('harlow', 'hsG', null, 58) / 1073 - 1) < 0.04, 'women 5K (17:53.0 in 2024)');
});

test('Hippodrome Joseph Desjoyaux: distances, source and times', () => {
  const c = courseById('galmier');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10220, 8420, 7490, 5780, 4430]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Pond Bends')).length, 2, 'two large loops');
  assert.equal(c.s.filter((q) => q[2].startsWith('Around the Circle')).length, 2, 'two middle loops');
});

test('Hippodrome Roberty: distances, source and times', () => {
  const c = courseById('pontet');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [11900, 6900, 6900, 5500, 5800]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The East Side')).length, 4, 'the middle loop and three large ones');
});

test('Hippodrome de la Plage: distances, source and times', () => {
  const c = courseById('hyeres');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10117, 8087, 8087, 5947, 4157]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN LiDAR HD' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((q) => q[2].startsWith('The Pinewood')).length, 4, 'four long loops');
  assert.ok(Math.abs(champWinner('hyeres', 'proM', null, 88) / 1760 - 1) < 0.03, 'men 10.117 km (29:20 in 2015)');
  assert.ok(Math.abs(champWinner('hyeres', 'proW', null, 88) / 1547 - 1) < 0.03, 'women 8.087 km (25:47 in 2015)');
});

test('Fanshawe Golf Course: distances, source and times', () => {
  const c = courseById('fanshawe');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 10000, 8000, 8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'Ontario lidar ground and surface models, 0.5 m' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('fanshawe', 'proM', null, 78) / 1771 - 1) < 0.03, 'men 10K (29:31 in 2025)');
  assert.ok(Math.abs(champWinner('fanshawe', 'proW', null, 78) / 1978 - 1) < 0.03, 'women 10K (32:58 in 2025)');
});

test('Circuito El Pinillo: distances, source and times', () => {
  const c = courseById('almodovar');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8739, 8739, 5219, 5219, 4628]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN MDT05 lidar DTM 5 m (CC BY 4.0 scne.es)' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('almodovar', 'hsB', null, 53) / 931 - 1) < 0.03, 'under-18 boys 4.628 km (15:31 in 2026)');
  assert.ok(Math.abs(champWinner('almodovar', 'hsG', null, 44) / 1121 - 1) < 0.03, 'under-18 girls 4.628 km (18:41 in 2026)');
});

test('Cerro de los Ángeles: distances, source and times', () => {
  const c = courseById('getafe');
  assert.deepEqual(['proM', 'proW', 'colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9860, 9860, 5916, 5916, 4820]);
  assert.ok(!c.source.approx && c.source.elev === 'IGN MDT05 lidar DTM 5 m (CC BY 4.0 scne.es)' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('getafe', 'proM', null, 78) / 1842 - 1) < 0.05, 'men 9.86 km (30:42 in 2025, a national field)');
  assert.ok(Math.abs(champWinner('getafe', 'proW', null, 78) / 2170 - 1) < 0.085, 'women 9.86 km (36:10 in 2025, a national field)');
  assert.ok(Math.abs(champWinner('getafe', 'colM', null, 60) / 1167 - 1) < 0.03, 'under-20 men 5.916 km (19:27 in 2025)');
  assert.ok(Math.abs(champWinner('getafe', 'colW', null, 60) / 1363 - 1) < 0.03, 'under-20 women 5.916 km (22:43 in 2025)');
});

test('Kenyon College: distances, source and times', () => {
  const c = courseById('kenyon');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5300]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('kenyon', 'colM', null, 64) / 1520.3 - 1) < 0.03, 'men 8K (25:20.3 in 2025)');
  assert.ok(Math.abs(champWinner('kenyon', 'colW', null, 64) / 1330.9 - 1) < 0.03, 'women 6K (22:10.9 in 2025)');
});

test('Buffalo Park, Flagstaff: distances, source, thin air and times', () => {
  const c = courseById('flagstaff');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 4735]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.alt, 2165);
  assert.ok(Math.abs(champWinner('flagstaff', 'colM', null, 76) / 1430.9 - 1) < 0.03, 'men 8K (23:50.9 in 2026)');
  assert.ok(Math.abs(champWinner('flagstaff', 'colW', null, 76) / 935.1 - 1) < 0.03, 'women (15:35.1 in 2026)');
});

test('Graham Creek: distances, source and times', () => {
  const c = courseById('grahamcreek');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('grahamcreek', 'colM', null, 68) / 1437.2 - 1) < 0.03, 'men 8K (23:57.2 in 2023)');
  assert.ok(Math.abs(champWinner('grahamcreek', 'colW', null, 68) / 997.9 - 1) < 0.03, 'women 5K (16:37.9 in 2023)');
});

test('Osage Centre: distances, source and times', () => {
  const c = courseById('osage');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('osage', 'colM', null, 71) / 1445.4 - 1) < 0.03, 'men 8K (24:05.4 in 2026)');
  assert.ok(Math.abs(champWinner('osage', 'colW', null, 71) / 1236.8 - 1) < 0.03, 'women 6K (20:36.8 in 2026)');
});

test('Blue Sky: distances, source and times', () => {
  const c = courseById('bluesky');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bluesky', 'colM', null, 65) / 1495.3 - 1) < 0.03, 'men 8K (24:55.3 in 2026)');
  assert.ok(Math.abs(champWinner('bluesky', 'colW', null, 65) / 1285.2 - 1) < 0.03, 'women 6K (21:25.2 in 2026)');
});

test('Youthtowne: distances, source and times', () => {
  const c = courseById('youthtowne');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('youthtowne', 'colM', null, 70) / 1424.7 - 1) < 0.03, 'men 8K (23:44.7 in 2026)');
  assert.ok(Math.abs(champWinner('youthtowne', 'colW', null, 70) / 1219.98 - 1) < 0.03, 'women 6K (20:19.98 in 2026)');
});

test('LIU Post: distances, source and times', () => {
  const c = courseById('liu');
  assert.deepEqual(['colM', 'colW'].map((d) => raceDistance(c, d)), [8000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('liu', 'colM', null, 70) / 1427.2 - 1) < 0.03, 'men 8K (23:47.2 in 2026)');
  assert.ok(Math.abs(champWinner('liu', 'colW', null, 60) / 1277.8 - 1) < 0.03, 'women 6K (21:17.8 in 2026, a smaller field of leagues)');
});

test('Bucknell: distances, source, laps and times', () => {
  const c = courseById('bucknell');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((s) => s[2].startsWith('Beside the Fairway')).length, 4, 'four laps');
  assert.ok(Math.abs(champWinner('bucknell', 'colM', null, 70) / 1428.3 - 1) < 0.03, 'men 8K (23:48.3 in 2026)');
  assert.ok(Math.abs(champWinner('bucknell', 'colW', null, 70) / 1181.6 - 1) < 0.05, 'women 6K (19:41.6 in 2026)');
});

test('Brookside: distances, source, loops and times', () => {
  const c = courseById('brookside');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((s) => s[2].startsWith('The Long Fairway')).length, 2, 'two loops');
  assert.ok(Math.abs(champWinner('brookside', 'hsB', null, 65) / 866.7 - 1) < 0.03, 'boys (14:26.7 in 2018)');
  assert.ok(Math.abs(champWinner('brookside', 'hsG', null, 65) / 992.2 - 1) < 0.03, 'girls (16:32.2 in 2018)');
});

test('Hayward High School: distances, source, laps and times', () => {
  const c = courseById('haywardhs');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.equal(c.s.filter((s) => s[2].startsWith('The Blacktop')).length, 2, 'twice over the blacktop');
  assert.ok(Math.abs(champWinner('haywardhs', 'hsB', null, 58) / 914.7 - 1) < 0.03, 'boys (15:14.7 in 2025)');
  assert.ok(Math.abs(champWinner('haywardhs', 'hsG', null, 58) / 1038.8 - 1) < 0.03, 'girls (17:18.8 in 2025)');
});

test('Newhall Park: distances, source, both real routes and times', () => {
  const c = courseById('newhall');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.deepEqual(Object.keys(ROUTES.newhall.races), ['3219', '4828'], '2 miles and 3 miles');
  assert.ok(Math.abs(champWinner('newhall', 'hsB', null, 62) / 895.7 - 1) < 0.03, 'boys (14:55.7 in 2026)');
  assert.ok(Math.abs(champWinner('newhall', 'hsG', null, 62) / 1033.7 - 1) < 0.03, 'girls (17:13.7 in 2026)');
});
test('Newhall Park: the race crosses the creek on both footbridges', () => {
  const c = routed(/** @type {any} */ (courseById('newhall')), 4828), p = buildPlan(c, new Track(c, 4828));
  // (the ends of each, from OpenStreetMap)
  for (const [a, b, c, d] of [[1029.9, -976.8, 1044.4, -978.8], [1142.1, -901.2, 1131.6, -891.2]]) for (const t of [0, 0.5, 1]) {
    const x = a + (c - a) * t, y = b + (d - b) * t;
    assert.ok(p.X.some((/** @type {number} */ X, /** @type {number} */ j) => Math.hypot(X - x, p.Y[j] - y) < 1.5), `not over ${x}, ${y}`);
  }
});

test('Galway Downs: distances, source and times', () => {
  const c = courseById('galway');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('galway', 'hsB', null, 64) / 861.5 - 1) < 0.03, 'boys (14:21.5 in 2026)');
  assert.ok(Math.abs(champWinner('galway', 'hsG', null, 64) / 1026.6 - 1) < 0.03, 'girls (17:06.6 in 2026)');
});

test('Highland Park: distances, source and times', () => {
  const c = courseById('highland');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('highland', 'hsB', null, 57) / 957.1 - 1) < 0.03, 'boys (15:57.1 in 2021)');
  assert.ok(Math.abs(champWinner('highland', 'hsG', null, 60) / 1070.9 - 1) < 0.03, 'girls (17:50.9 in 2021)');
});

test('Georgia College West Campus: distances, source and times', () => {
  const c = courseById('gcsu');
  assert.deepEqual(['hsB', 'colM', 'colW', 'proM'].map((d) => raceDistance(c, d)), [5000, 8000, 5000, 8000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('gcsu', 'colM', null, 67) / 1490.6 - 1) < 0.03, 'men (24:50.6 in 2025)');
  assert.ok(Math.abs(champWinner('gcsu', 'colW', null, 57) / 1122.9 - 1) < 0.03, 'women (18:42.9 in 2025)');
});

test('Bourbon County Park: distances, source and times', () => {
  const c = courseById('bourbon');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('bourbon', 'hsB', null, 63) / 928.2 - 1) < 0.03, 'boys (15:28.2 in 2022)');
  assert.ok(Math.abs(champWinner('bourbon', 'hsG', null, 69) / 1027.6 - 1) < 0.03, 'girls (17:07.6 in 2022)');
});

test('Troy Howard Middle School: distances, source and times', () => {
  const c = courseById('belfast');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('belfast', 'hsB', null, 68) / 903.74 - 1) < 0.03, 'boys (15:03.7 in 2026)');
  assert.ok(Math.abs(champWinner('belfast', 'hsG', null, 74) / 1002.1 - 1) < 0.03, 'girls (16:42.1 in 2026)');
});

test('Barge Park: distances, source and times', () => {
  const c = courseById('barge');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2024' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('barge', 'hsB', null, 70) / 1148 - 1) < 0.05, 'boys 6K (19:08.0 in 2025)');
  assert.ok(Math.abs(champWinner('barge', 'hsG', null, 70) / 874 - 1) < 0.05, 'girls 4K (14:34.0 in 2025)');
});

test('Hagley Park: distances, source and times', () => {
  const c = courseById('hagley');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2020' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('hagley', 'proM', null, 70) / 1877 - 1) < 0.05, 'men 10K (31:17.0 in 2025)');
  assert.ok(Math.abs(champWinner('hagley', 'proW', null, 70) / 2139 - 1) < 0.05, 'women 10K (35:39.0 in 2025)');
});

test('Spa Thermal Park: distances, source and times', () => {
  const c = courseById('spa');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [9000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2021' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('spa', 'proM', null, 66) / 1694.2 - 1) < 0.05, 'men 9K (28:14.2 in 2026)');
});

test('Massey University: distances, source and times', () => {
  const c = courseById('massey');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2018' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('massey', 'hsB', null, 69) / 1142 - 1) < 0.05, 'boys 6K (19:02.0 in 2023)');
  assert.ok(Math.abs(champWinner('massey', 'hsG', null, 69) / 851 - 1) < 0.05, 'girls 4K (14:11.0 in 2023)');
});

test('North Georgia, Gainesville Campus: distances, source and times', () => {
  const c = courseById('ungxc');
  assert.deepEqual(['hsB', 'colM', 'colW', 'proM'].map((d) => raceDistance(c, d)), [5000, 8000, 5000, 8000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ungxc', 'colM', null, 68) / 1491.6 - 1) < 0.03, 'men (24:51.6 in 2024)');
  assert.ok(Math.abs(champWinner('ungxc', 'colW', null, 69) / 1042.5 - 1) < 0.03, 'women (17:22.5 in 2024)');
});

test('Deerfield Park: distances, source and times', () => {
  const c = courseById('deerfield');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('deerfield', 'hsB', null, 62) / 960.21 - 1) < 0.03, 'boys (16:00.2 in 2026)');
  assert.ok(Math.abs(champWinner('deerfield', 'hsG', null, 57) / 1126.12 - 1) < 0.03, 'girls (18:46.1 in 2026)');
});

test('Rancocas Valley Sports Complex: distances, source and times', () => {
  const c = courseById('rvxc');
  assert.deepEqual(['hsB', 'hsG', 'colM'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('rvxc', 'hsB', null, 49) / 985.99 - 1) < 0.03, 'boys (16:26.0 in 2021)');
  assert.ok(Math.abs(champWinner('rvxc', 'hsG', null, 50) / 1117.07 - 1) < 0.03, 'girls (18:37.1 in 2021)');
});

test('Silver Creek Metro Park: distances, source and times', () => {
  const c = courseById('silvercreek');
  assert.deepEqual(['hsB', 'colM', 'colW'].map((d) => raceDistance(c, d)), [5000, 10000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('silvercreek', 'colM', null, 80) / 1752.7 - 1) < 0.03, 'men (29:12.7 in 2024)');
  assert.ok(Math.abs(champWinner('silvercreek', 'colW', null, 83) / 1169.7 - 1) < 0.03, 'women (19:29.7 in 2024)');
});

test('Halswell Quarry: distances, source and times', () => {
  const c = courseById('halswell');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2020' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('halswell', 'hsB', null, 73) / 1089 - 1) < 0.05, 'boys 6K (18:09.0 in 2013)');
  assert.ok(Math.abs(champWinner('halswell', 'hsG', null, 73) / 786 - 1) < 0.09, 'girls 4K (13:06.0 in 2013)');
});

test('Saxton Field: distances, source and times', () => {
  const c = courseById('saxton');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2020-22' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('saxton', 'hsB', null, 70) / 1126 - 1) < 0.05, 'boys 6K (18:46.0 in 2022)');
  assert.ok(Math.abs(champWinner('saxton', 'hsG', null, 70) / 860 - 1) < 0.05, 'girls 4K (14:20.0 in 2022)');
});

test('The Agrodome: distances, source and times', () => {
  const c = courseById('agrodome');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2020' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('agrodome', 'hsB', null, 69) / 1162 - 1) < 0.05, 'boys 6K (19:22.0 in 2016)');
  assert.ok(Math.abs(champWinner('agrodome', 'hsG', null, 69) / 883 - 1) < 0.05, 'girls 4K (14:43.0 in 2016)');
});

test('Ascot Park: distances, source and times', () => {
  const c = courseById('ascot');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [7500, 6000, 6000]);
  assert.ok(!c.source.approx && c.source.elev === 'LINZ lidar 2020' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('ascot', 'hsB', null, 73) / 1077 - 1) < 0.05, 'boys 6K (17:57.0 in 2024)');
});

test('Blue River: distances, source and times', () => {
  const c = courseById('blueriver');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('blueriver', 'hsB', null, 58) / 930 - 1) < 0.05, 'boys 5K (15:30.0 in 2025)');
  assert.ok(Math.abs(champWinner('blueriver', 'hsG', null, 58) / 1035.1 - 1) < 0.05, 'girls 5K (17:15.1 in 2025)');
});

test('Timpanogos Golf Club: distances, source and times', () => {
  const c = courseById('timpanogos');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('timpanogos', 'colM', null, 69) / 1779.6 - 1) < 0.05, 'men 10K (29:39.6 in 2021)');
  assert.ok(Math.abs(champWinner('timpanogos', 'colW', null, 69) / 1217.9 - 1) < 0.05, 'women 6K (20:17.9 in 2021)');
});

test('Cottonwood Creek: distances, source and times', () => {
  const c = courseById('cottonwood');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('cottonwood', 'colM', null, 64) / 1810.4 - 1) < 0.05, 'men 10K (30:10.4 in 2021)');
  assert.ok(Math.abs(champWinner('cottonwood', 'colW', null, 64) / 1199.3 - 1) < 0.05, 'women 6K (19:59.3 in 2021)');
  assert.ok(Math.abs(champWinner('cottonwood', 'hsB', null, 64) / 966.3 - 1) < 0.09, 'boys 5K (16:06.3 in 2024)');
});

test('The Abbey: distances, source and times', () => {
  const c = courseById('abbey');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('abbey', 'colM', null, 69) / 1798.3 - 1) < 0.05, 'men 10K (29:58.3 in 2021)');
  assert.ok(Math.abs(champWinner('abbey', 'colW', null, 69) / 1222 - 1) < 0.05, 'women 6K (20:22.0 in 2021)');
});

test('Amend Park: distances, source and times', () => {
  const c = courseById('amend');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [10000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('amend', 'colM', null, 66) / 1825.5 - 1) < 0.05, 'men 10K (30:25.5 in 2024)');
  assert.ok(Math.abs(champWinner('amend', 'colW', null, 66) / 1192.7 - 1) < 0.05, 'women 6K (19:52.7 in 2024)');
});

test('The Course Spokane Valley: distances, source and times', () => {
  const c = courseById('spokane');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('spokane', 'colM', null, 78) / 1352.6 - 1) < 0.05, 'men 8K (22:32.6 in 2025)');
  assert.ok(Math.abs(champWinner('spokane', 'colW', null, 73) / 1175 - 1) < 0.05, 'women 6K (19:35.0 in 2025)');
  assert.ok(Math.abs(champWinner('spokane', 'hsB', null, 68) / 862.7 - 1) < 0.05, 'boys 5K (14:22.7 in 2026)');
});

test('Choctaw Trails: distances, source and times', () => {
  const c = courseById('choctaw');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [8000, 6000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('choctaw', 'colM', null, 69) / 1469.6 - 1) < 0.05, 'men 8K (24:29.6 in 2024)');
  assert.ok(Math.abs(champWinner('choctaw', 'colW', null, 62) / 1294.7 - 1) < 0.05, 'women 6K (21:34.7 in 2024)');
  assert.ok(Math.abs(champWinner('choctaw', 'hsB', null, 62) / 920.2 - 1) < 0.05, 'boys 5K (15:20.2 in 2026)');
  assert.ok(Math.abs(champWinner('choctaw', 'hsG', null, 54) / 1133.1 - 1) < 0.07, 'girls 5K (18:53.1 in 2026)');
});

test('Northwestern State: distances, source and times', () => {
  const c = courseById('natchitoches');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [4828, 4828, 4828]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('natchitoches', 'hsB', null, 54) / 892.3 - 1) < 0.05, 'boys 4.828K (14:52.3 in 2026)');
  assert.ok(Math.abs(champWinner('natchitoches', 'hsG', null, 45) / 1072.2 - 1) < 0.05, 'girls 4.828K (17:52.2 in 2026)');
});

test('Parkhurst: distances, source and times', () => {
  const c = courseById('parkhurst');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('parkhurst', 'hsB', null, 63) / 913.6 - 1) < 0.05, 'boys 5K (15:13.6 in 2026)');
  assert.ok(Math.abs(champWinner('parkhurst', 'hsG', null, 70) / 1010 - 1) < 0.06, 'girls 5K (16:50.0 in 2026)');
});

test('Cabell Midland: distances, source and times', () => {
  const c = courseById('cabell');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('cabell', 'hsB', null, 61) / 939.7 - 1) < 0.05, 'boys 5K (15:39.7 in 2026)');
  assert.ok(Math.abs(champWinner('cabell', 'hsG', null, 60) / 1074 - 1) < 0.05, 'girls 5K (17:54.0 in 2026)');
});

test('Hawaii Preparatory Academy: distances, source and times', () => {
  const c = courseById('hpa');
  assert.deepEqual(['colM', 'colW', 'hsB'].map((d) => raceDistance(c, d)), [5000, 5000, 5000]);
  assert.ok(!c.source.approx && c.source.elev === 'USGS 3DEP LiDAR' && c.elev.length * 20 >= c.lap * 0.95);
  assert.ok(Math.abs(champWinner('hpa', 'hsB', null, 55) / 1043.1 - 1) < 0.05, 'boys 5K (17:23.1 in 2026)');
  assert.ok(Math.abs(champWinner('hpa', 'hsG', null, 55) / 1188.9 - 1) < 0.05, 'girls 5K (19:48.9 in 2026)');
});
