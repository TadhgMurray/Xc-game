// Mt. SAC's fences, wall, road lines, stands and crowd are placed by course meter. The 3-mile race starts at course meter 0;
// the longer ones start partway around the lap to finish on the track, and must have every one of them in the same place.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, courseById } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { tracksOf, trackPieces, trackMarks } = await import('../js/render/xcTracks.js');
const { mtsacMeter, mtsacEdge, mtsacFenced, mtsacItems, coursePaint } = await import('../js/render/mtsacProps.js');

const { chasePlan } = await import('../js/render/chasePlan.js');
const { buildPlan, onOval, ovalAround } = await import('../js/sim/plan.js');

const course = /** @type {any} */ (COURSES.find((c) => c.id === 'mtsac')), LAP = 4828, RACES = [4828, 5000, 6000, 8000, 10000];
const trackOf = (/** @type {number} */ D) => new Track(course, D, { startWidth: 50 });

test('a race meter\'s course meter is the lap\'s own, the line the end of the lap', () => {
  for (const D of RACES) {
    const tr = trackOf(D);
    // (but on the way from one lap to the next, which is none of the lap's)
    for (let s = 0; s < D; s += 7) assert.equal(mtsacMeter(tr, s), tr.linkAt(s) >= 0 ? -1 : tr.lapPos(s), `${D} m at ${s}`);
    assert.equal(mtsacMeter(tr, D), LAP); assert.equal(mtsacMeter(tr, D + 5), LAP + 5); assert.equal(mtsacMeter(tr, -5), -5);
  }
});

test('the fences, the wall and the track\'s edge stand at the same place on the course in every race', () => {
  const hs = trackOf(LAP);
  for (const D of RACES) {
    const tr = trackOf(D);
    for (let s = 0; s < D; s++) {
      if (tr.linkAt(s) >= 0) { for (const side of [-1, 1]) assert.equal(mtsacEdge(tr, s, side), null, `${D} m, between laps, at ${s}`); continue; }
      const p = tr.lapPos(s);
      for (const side of [-1, 1]) assert.equal(mtsacEdge(tr, s, side), mtsacEdge(hs, p, side), `${D} m at ${s}`);
      assert.equal(mtsacFenced(tr, s), mtsacFenced(hs, p));
      assert.equal(mtsacEdge(tr, s, 1) === 'track', tr.terr[tr.idx(s)] === 'track', `the track's edge on the track, ${D} m at ${s}`);
    }
  }
});

test('the road\'s lines are painted on the road, each time around', () => {
  for (const D of RACES) {
    const tr = trackOf(D), v = /** @type {any} */ ({ sc: { track: tr, course }, hw: () => 5 });
    let on = 0, road = 0;
    const lines = coursePaint(v).filter((q) => q[4] === '#e2b430');
    for (const [a, b] of lines) for (let s = Math.ceil(a) + 1; s < b - 1; s++) { on++; assert.equal(tr.terr[tr.idx(s)], 'paved', `${D} m at ${s}`); }
    for (let s = 0; s < D; s++) if (tr.terr[tr.idx(s)] === 'paved') road++;
    // (raced for more than a lap, the link goes in place of some of the road with two)
    assert.ok(on > road * (tr.link ? 0.8 : 1), `${D} m: ${on} m of the two center lines on ${road} m of road`); // (two lines, but on the way back up the Airstrip)
  }
});

test('the bridge over Lot L, the tower and the stands come at their course meters, however far into the race', () => {
  const at = (/** @type {number} */ D, glv = false) => {
    const tr = trackOf(D), v = /** @type {any} */ ({ sc: { track: tr, course }, lap: LAP, X: new Float32Array(LAP).fill(1e6), Y: new Float32Array(LAP), hwL: new Float32Array(LAP),
      cam: { x: 0, y: 0 }, at: () => ({ x: 0, y: 0, tx: 1, ty: 0 }), glv, side: () => [0, 0], sideTo: (/** @type {any} */ _a, /** @type {any} */ _o, /** @type {number[]} */ out) => { if (out) out[0] = out[1] = 0; return out ?? [0, 0]; }, hw: () => 5 });
    /** @type {Map<number, number>} */ const n = new Map();
    /** @type {any[]} */ const items = [];
    mtsacItems(v, items, -1, D);
    for (const q of items) { const p = Math.round(mtsacMeter(tr, q.s) * 100) / 100; n.set(p, (n.get(p) ?? 0) + 1); }
    return n;
  };
  const hs = at(LAP);
  for (const D of RACES.slice(2)) {
    const n = at(D);
    assert.deepEqual([...at(D, true)].sort(), [...n].sort(), 'the same kept from frame to frame as made afresh');
    // (the last lap is whole in every race: everything of the 3-mile's is there, and nothing anywhere else)
    for (const p of [2596, 3634, 3652, 4251, 4494]) { assert.ok(hs.has(p)); assert.ok(n.has(p), `${D} m: nothing at ${p}`); }
    const extra = [...n.keys()].filter((p) => p > 2 && !hs.has(p));
    assert.deepEqual(extra.slice(0, 5), [], `${D} m: things where the 3-mile has none`);
  }
});

test('the course drawing\'s surface at a course meter is the one run on there, in every race', () => {
  // (tools/cad.cjs: venueModel.js once looked it up by race meter, wrong for a third of the lap of the longer races)
  for (const D of RACES) {
    const tr = trackOf(D), plan = buildPlan(course, tr);
    for (let p = 0; p < LAP; p++) if (D - LAP + p >= 0 && tr.linkAt(D - LAP + p) < 0) assert.equal(plan.terrL[p], tr.terr[tr.idx(D - LAP + p)], `${D} m at course meter ${p}`);
  }
});

test('the stadium\'s track is a whole 400 m oval, and the course runs on it, in every race', () => {
  // (only the stretch raced was drawn: 371 m of it, its ends 52 m apart)
  for (const [c, races] of /** @type {const} */ ([[course, RACES], [courseById('elgoibar'), [2086, 7620, 9707]]])) for (const D of races) {
    const tr = new Track(c, D), P = buildPlan(c, tr), v = /** @type {any} */ ({ sc: { track: tr, course: c, race: { plan: P } } });
    const [o] = tracksOf(v), L = ovalAround(o), near = (/** @type {number[]} */ a, /** @type {number[]} */ b, e = 0.01) => Math.hypot(a[0] - b[0], a[1] - b[1]) < e;
    assert.equal(tracksOf(v).length, 1);
    assert.ok(Math.abs(L - Math.PI * o.w - 400) < 1.5, `400 m around at the curb: ${L - Math.PI * o.w}`);
    const ring = trackPieces(v, o).pop()?.rows ?? [];
    assert.ok(near(ring[0][0], ring[ring.length - 1][0]) && near(ring[0][4], ring[ring.length - 1][4]), 'its surface closes');
    for (const [pts] of trackMarks(v, o).slice(0, (c.oval400?.lanes ?? 8) + 1)) assert.ok(near(pts[0], pts[pts.length - 1]), 'each lane line closes');
    const last = o.b >= tr.lap - 1 ? o.b : o.b - 60;
    for (let p = o.a + 20; p < last; p++) assert.ok(near(onOval(o, o.t0 + o.dir * (p - o.a)), [P.X[p], P.Y[p]], 0.05), `${c.id} ${D} m: off its track at ${p}`);
  }
});

test('the runners keep to the lanes of a running track, in every race, as the behind view draws them', () => {
  for (const [id, races] of /** @type {[string, number[]][]} */ ([['mtsac', [4828, 5000, 6000, 8000, 10000]], ['elgoibar', [2086, 3000, 4000, 5000, 6000, 8000, 10000]]])) {
    const c = courseById(id);
    for (const D of races) for (const w of [30, 90]) {
      const tr = new Track(c, D, { startWidth: w }), P = buildPlan(c, tr), V = chasePlan(P, true), [o] = P.ovals ?? [], last = o.b >= tr.lap - 1 ? tr.lap - 1 : o.b - 60; // (from there it turns for the woods)
      const ring = Array.from({ length: 4000 }, (_, i) => onOval(o, (i / 4000) * ovalAround(o)));
      for (let p = Math.ceil(o.a) + 20; p < last; p += 5) {
        const d = Math.min(...ring.map(([x, y]) => Math.hypot(x - V.X[p], y - V.Y[p])));
        assert.ok(d < 0.3, `${id} ${D} m: ${d.toFixed(1)} m off its lanes at ${p}`);
      }
    }
  }
});
