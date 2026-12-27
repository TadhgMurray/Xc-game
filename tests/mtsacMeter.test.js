// Mt. SAC's fences, wall, road lines, stands and crowd are placed by course meter. The 3-mile race starts at course meter 0;
// the longer ones start partway around the lap to finish on the track, and must have every one of them in the same place.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, courseById } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { tracksOf, trackPieces, trackMarks } = await import('../js/render/xcTracks.js');
const { SIDE } = await import('../js/render/sceneryShared.js');
const { onGround } = await import('../js/render/xcTracks.js');
const { mtsacMeter, mtsacEdge, mtsacFenced, mtsacItems, coursePaint } = await import('../js/render/mtsacProps.js');

const { chasePlan } = await import('../js/render/chasePlan.js');
const { buildPlan, onOval, ovalAround } = await import('../js/sim/plan.js');

await (await import('../js/data/paved.js')).moreGround('mtsac');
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

test('the road\'s lines are painted along the road itself, once, and never off it', () => {
  const v = /** @type {any} */ ({ sc: { course } }), all = coursePaint(v), lines = all.filter((q) => q[2] !== '#e9ebe4'), two = lines.filter((q) => q[2] === '#e2b430');
  assert.equal(two.length, 2, 'one double line, however many times the course is on the road');
  assert.equal(new Set(lines.map(([P]) => P[0].join())).size, lines.length, 'no line twice');
  for (const [P, w, col] of lines) {
    P.forEach(([x, y], i) => {
      assert.ok(onGround(v, x, y, 0.5), `${col}: on the road at ${x}, ${y}`);
      if (i) assert.ok(Math.hypot(x - P[i - 1][0], y - P[i - 1][1]) < 1.1, `${col}: no gap at ${x}, ${y}`);
    });
    assert.ok(P.length > 300 && w < 0.5);
  }
  // the training track's field: its two sides, two ends and 21 lines across it, all on its turf
  const field = all.filter((q) => q[2] === '#e9ebe4');
  assert.equal(field.length, 25);
  for (const [P] of field) for (const [x, y] of P) assert.ok(onGround(v, x, y, 0.5), `the field's lines on the field at ${x}, ${y}`);
  two[0][0].forEach(([x, y], i) => { const [p, q] = two[1][0][i]; assert.ok(Math.abs(Math.hypot(x - p, y - q) - 0.28) < 0.05, `side by side at ${x}, ${y}`); });
  assert.deepEqual(coursePaint(/** @type {any} */ ({ sc: { course: { id: 'vcp' } } })), []);
});

test('what is drawn beside the course comes at its course meters, however far into the race', () => {
  const at = (/** @type {number} */ D, glv = false) => {
    const tr = trackOf(D), v = /** @type {any} */ ({ sc: { track: tr, course }, lap: LAP, X: new Float32Array(LAP).fill(1e6), Y: new Float32Array(LAP), hwL: new Float32Array(LAP),
      cam: { x: 0, y: 0 }, at: () => ({ x: 0, y: 0, tx: 1, ty: 0 }), glv, side: () => [0, 0], sideTo: (/** @type {any} */ _a, /** @type {any} */ _o, /** @type {number[]} */ out) => { out ??= SIDE; out[0] = out[1] = 0; return out; }, hw: () => 5 });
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
    // (the stands, the bridge over Lot L and the tower are solids of their own: structures.test.js)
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
