// Races on their real routes (js/data/routes.js, js/sim/route.js): each one whole, smooth and where its course's own line
// lies, and a race with no route on the course as it was. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, courseById } = await import('../js/data/courses.js');
const { ROUTES } = await import('../js/data/routes.js');
const { routed } = await import('../js/sim/route.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan } = await import('../js/sim/plan.js');

for (const [id, R] of Object.entries(ROUTES)) test(`the real routes at ${id}`, () => {
  const c = courseById(id), base = buildPlan(c, new Track(c, Math.floor(c.lap)));
  // (no step: 0.3 m in one, or what the lap's own steepest bank has)
  const steep = Math.max(0.3, ...c.elev.map((e, i) => (i ? 1.05 * Math.abs((e[1] - c.elev[i - 1][1]) / (e[0] - c.elev[i - 1][0])) : 0)));
  for (const [key, race] of Object.entries(R.races)) {
    const D = Number(key), q = routed(c, D), at = `${id} ${D} m`, whole = race.run[0];
    if (q === c) { assert.deepEqual(race.run, [[c.lap - D, c.lap]], `${at}: as it was only where it is the end of the lap`); continue; }
    const r = q.route, tr = new Track(q, D), P = buildPlan(q, tr);
    assert.ok(q.lap === D && P.n === D + 1 && tr.offset === 0 && !tr.link, `${at}: its lap is the race`);
    assert.ok(Math.abs(r.m / D - 1) < 0.08, `${at}: ${Math.round(r.m)} m on the map`);
    for (let i = 1; i <= D; i++) {
      const d = Math.hypot(P.X[i] - P.X[i - 1], P.Y[i] - P.Y[i - 1]);
      assert.ok(Math.abs(d - r.m / D) < 0.1, `${at}: ${d.toFixed(2)} m from ${i - 1} to ${i}`);
      assert.ok(Math.abs(tr.elev[i] - tr.elev[i - 1]) < steep, `${at}: a step up of ${(tr.elev[i] - tr.elev[i - 1]).toFixed(2)} m at ${i}`);
      assert.ok(Math.abs(P.K[i]) < 1 / 6.5, `${at}: a bend of ${(1 / Math.abs(P.K[i])).toFixed(1)} m at ${i}`);
    }
    // (a step to the side at a join is shared between the two stretches: no more than half the widest, 11 m)
    let off = 0;
    for (let i = 0; i <= D; i++) { const p = Math.round(r.of[i]); if (p < c.lap) off = Math.max(off, Math.hypot(P.X[i] - base.X[p], P.Y[i] - base.Y[p])); }
    assert.ok(off < 9, `${at}: ${off.toFixed(1)} m off the course's own line`);
    if (typeof whole !== 'number') assert.ok(Math.hypot(P.X[0] - base.X[whole[0]], P.Y[0] - base.Y[whole[0]]) < 1, `${at}: it starts where its map has it`);
    assert.ok(q.s[0][0] === 0 && q.s.at(-1)[1] === D && q.s.every((s, i) => s[1] > s[0] && (!i || s[0] === q.s[i - 1][1])), `${at}: its stretches one after another`);
    for (let i = 0; i <= D; i++) {
      const s = r.same[i];
      assert.ok(s <= i && Math.hypot(P.X[i] - P.X[s], P.Y[i] - P.Y[s]) < 13, `${at}: ${i} and ${s} aren't the same ground`);
      if (r.again[i] >= 0) assert.ok(r.again[i] > i && r.same[r.again[i]] === s, `${at}: the next time at ${i}`);
    }
  }
});

test("hay bales and water lie on their own ground whichever way a race's route comes at them, each time it does", () => {
  let n = 0;
  for (const [id, R] of Object.entries(ROUTES)) {
    const c = courseById(id);
    if (!c.features.length) continue;
    const base = buildPlan(c, new Track(c, Math.floor(c.lap)));
    for (const D of Object.keys(R.races).map(Number)) {
      const q = routed(c, D);
      if (q === c) continue;
      const P = buildPlan(q, new Track(q, D)), r = q.route;
      for (const f of c.features) {
        const mine = q.features.filter((x) => x.type === f.type && (Math.abs(r.of[x.at] - f.at) < 4 || Math.abs(r.of[x.at] - f.at - (f.len ?? 0)) < 4)), t = Math.round(f.at + (f.type === 'bridge' ? 0 : (f.len ?? 0) / 2));
        let by = 0;
        for (let i = 1; i <= D; i++) if (r.of[i] <= c.lap && (r.of[i] - t) * (r.of[i - 1] - t) <= 0 && Math.abs(r.of[i] - r.of[i - 1]) < 4 && r.of[i - 1] !== t) by++;
        assert.equal(mine.length, by, `${id} ${D} m: the ${f.type} at ${f.at}`);
        for (const x of mine) {
          const m = Math.min(D, Math.round(x.at + (f.type === 'bridge' ? 0 : (f.len ?? 0) / 2)));
          assert.ok(Math.hypot(P.X[m] - base.X[t], P.Y[m] - base.Y[t]) < 10, `${id} ${D} m: the ${f.type} at ${x.at}`); n++;
        }
      }
    }
  }
  assert.ok(n > 5);
});

test('a course with no route for a race is the very same course', () => {
  for (const c of COURSES) for (const D of [3000, 4000, 5000, 8000, 10000]) if (!ROUTES[c.id]?.races[D]) assert.equal(routed(c, D), c);
});

test('a course in other weather runs the same route, and a race at another length its own', () => {
  const c = courseById('griak'), a = routed(c, 5000), wet = routed({ ...c, mud: 0.9 }, 5000);
  assert.ok(wet.mud === 0.9 && wet.route.X === a.route.X && wet.map === a.map && wet.s === a.s);
  assert.equal(routed(a, 5000), a);
  assert.equal(routed(a, 8000), c);
  assert.equal(routed(a, 6000), routed(c, 6000));
});

test('a time from before a race had its real route is kept, and not set against those on it', async (t) => {
  const mem = new Map();
  const had = globalThis.localStorage; t.after(() => { globalThis.localStorage = had; }); // (the tests after it, run in one go, keep theirs)
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, String(v)), removeItem: (k) => void mem.delete(k) };
  const { recordRace, topList, oldList, hasOld, loadBook, meetRecords } = await import('../js/game/records.js');
  const { Race } = await import('../js/sim/race.js'), { makeField, scoringFor } = await import('../js/game/fields.js'), { RNG, store } = await import('../js/util.js');
  const race = (id, D) => {
    const f = makeField(new RNG(2), { divKey: 'hsB', nTeams: 2, level: 60 }), r = new Race({ course: courseById(id), divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed: 1, meetName: 'Test' });
    while (!r.done) r.step(0.5);
    return r;
  };
  const was = { t: 600, n: 'Old Hand', tm: '', d: '2026-01-01', m: 'quick', mt: 'Test', y: '', pl: 1, me: 1, r: 900 };
  store.set('harrier.records', { ...loadBook(), marks: { 'griak|hsB|5000': [was], 'belmont|hsB|5000': [was] }, meets: { 'Test|griak|hsB|5000': { ...was, venue: 'griak', div: 'hsB', D: 5000, meet: 'Test' } } });
  assert.ok(hasOld('griak', 5000) && !hasOld('griak', 8000) && !hasOld('belmont', 5000));
  const a = recordRace(race('griak', 5000), { mode: 'quick', career: null });
  assert.ok(a.record && /first one in the book/.test(a.lines[0].t), a.lines[0].t);
  assert.ok(topList('griak', 'hsB', 5000).every((e) => e.n !== was.n) && topList('griak', 'hsB', 5000).length);
  assert.deepEqual(oldList('griak', 'hsB', 5000), [was]);
  assert.deepEqual(meetRecords('griak', 'hsB', 5000).map((m) => !!m.old), [true, false]);
  const b = recordRace(race('belmont', 5000), { mode: 'quick', career: null });
  assert.ok(!b.record && topList('belmont', 'hsB', 5000)[0].n === was.n);
  delete globalThis.localStorage;
});

test('a route has a version: its own per race, none for the end of the lap, the same asked of the race itself', async () => {
  const { routeVersion, routed } = await import('../js/sim/route.js'), z = courseById('zimmer');
  const v = [6000, 8000, 10000].map((D) => routeVersion(z, D));
  assert.ok(v.every((x) => /^[0-9a-z]{4,8}$/.test(x)) || v[0] === '', String(v));
  assert.equal(new Set(v).size, 3);
  assert.equal(routeVersion(routed(z, 10000), 10000), v[2]);
  assert.equal(routeVersion(courseById('vcp'), 6000), '');
  assert.equal(routeVersion(courseById('griak'), 8000), '');
  // a lap traced again: its own version where the race has no route too, so old times there aren't today's
  const { wayKey } = await import('../js/sim/route.js'), { hasOld } = await import('../js/game/records.js');
  assert.equal(routeVersion(courseById('panorama'), 4000), 'lap2');
  assert.ok(wayKey(courseById('panorama'), 5000) === '|r' && hasOld('panorama', 5000) && !hasOld('vcp', 5000));
});
