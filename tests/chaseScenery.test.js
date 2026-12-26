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
    teams: Object.values(r.teams || {}), seed: hashStr(course.id), usa: course.country === 'USA', ends: !!r.course.route,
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

test('the tufts kept as seen are those looking at each would draw, coming nearer, going back and jumping', async () => {
  const { tuftsSeen } = await import('../js/render/chaseScenery.js'), n = 300;
  /** @type {number[]} */ const V = new Array(n * 15).fill(0);
  let r = 7; const R = () => (r = (r * 48271) % 2147483647) / 2147483647;
  for (let q = 0; q < n; q++) { V[q * 15] = q % 9 === 0 ? -1 : q % 50 === 0 ? 0 : R(); V[q * 15 + 1] = q % 3 ? R() * 150 : 0; }
  const T = { m: 1, V, B: [], n, nb: 0, L: [], at: NaN, keep: 0, nextK: 0, nextKeep: 0 };
  let k = 1.2, kept = 0;
  for (let i = 0; i < 4000; i++) {
    k = i % 97 === 0 ? 1 + R() * 200 : Math.max(0.5, k + (R() - 0.4) * 0.15);
    const keep = Math.max(0, Math.min(1, (k - 4) / 45)), at = T.at;
    const L = tuftsSeen(T, k, keep), want = [];
    if (T.at === at) kept++;
    for (let o = 0; o < n * 15; o += 15) if (!(V[o] > keep || (V[o] >= 0 && keep <= 0) || k < V[o + 1])) want.push(o);
    assert.deepEqual(L, want, `seen ${k} big`);
  }
  assert.ok(kept > 400, `${kept} of 4000 kept`);
});

test('scrubNear says no only where hidByScrub would', async () => {
  const { ChaseScenery } = await import('../js/render/chaseScenery.js'), nx = 90, ny = 70, H = new Uint8Array(nx * ny);
  for (const [i, j] of [[3, 3], [40, 20], [41, 21], [89, 69], [60, 50]]) H[j * nx + i] = 30;
  /** @type {any} */ const s = Object.create(ChaseScenery.prototype);
  s.cv = { scrub: { x0: -20.3, y0: 11.7, nx, ny, H }, cam: { x: 20, y: 40, z: 2.5 },
    scrubAt(/** @type {number} */ x, /** @type {number} */ y) { const i = Math.floor(x + 20.3), j = Math.floor(y - 11.7); return i < 0 || j < 0 || i >= nx || j >= ny ? 0 : H[j * nx + i] / 10; } };
  let hid = 0, no = 0;
  for (let x = -26; x < 76; x += 0.37) for (let y = 6; y < 88; y += 0.41) {
    const near = s.scrubNear(x, y);
    if (!near) no++;
    if (s.hidByScrub(x, y, 0, 0.3)) { hid++; assert.ok(near, `${x}, ${y}`); }
  }
  assert.ok(hid > 50 && no > 1000);
});
