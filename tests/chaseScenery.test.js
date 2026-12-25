// The behind view's race-day scenery on every cross country course: tents, buses and cars stand
// clear of the course (all of it, not just the leg they line), and the layout is the same every
// time for the same course. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG, hashStr } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { raceDayLayout } = await import('../js/render/chaseScenery.js');

function layoutFor(course) {
  const f = makeField(new RNG(5), { divKey: 'hsB', nTeams: 8 });
  const r = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed: 5 });
  const tr = r.track, p = r.plan, lap = tr.lap;
  const lapPos = (s) => (((tr.offset + s) % lap) + lap) % lap;
  const g = {
    X: p.X, Y: p.Y, TX: p.TX, TY: p.TY, hw: p.hwL, lap,
    finish: lapPos(tr.D), start: lapPos(0),
    teams: Object.values(r.teams || {}), seed: hashStr(course.id), usa: course.country === 'USA',
  };
  return { g, things: raceDayLayout(g) };
}

test('behind view: race-day tents and vehicles stand clear of the whole course', () => {
  let tents = 0, courses = 0;
  for (const c of COURSES) {
    if (c.track) continue;
    courses++;
    const { g, things } = layoutFor(c);
    for (const t of things) {
      assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y), `${c.id} ${t.kind} position`);
      let near = Infinity;
      for (let q = 0; q < g.lap; q++) near = Math.min(near, Math.hypot(g.X[q] - t.x, g.Y[q] - t.y) - g.hw[q]);
      assert.ok(near > t.margin - 1, `${c.id}: ${t.kind} ${near.toFixed(1)} m from the course edge`);
      if (t.kind === 'tent') tents++;
      if (t.kind === 'bus') assert.equal(c.country, 'USA', `${c.id}: school buses only at American courses`);
    }
  }
  assert.ok(courses > 5 && tents > courses * 4, `${tents} tents over ${courses} courses`);
});

test('behind view: the race-day layout is the same every time', () => {
  const c = COURSES.find((x) => x.id === 'vcp');
  const a = layoutFor(c).things, b = layoutFor(c).things;
  assert.ok(a.length > 0);
  assert.deepEqual(a.map((t) => [t.kind, t.x.toFixed(2), t.y.toFixed(2)]), b.map((t) => [t.kind, t.x.toFixed(2), t.y.toFixed(2)]));
});
