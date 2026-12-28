// The rope along a cross country course (render/ropes.js): on both sides of the way, and never across it, whichever
// stretch is being run. (Every course at every distance: node tools/ropecheck.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() { /* */ }, removeItem() { /* */ } };
const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { kinks, ropesOf } = await import('../tools/ropecheck.mjs');
const { byWall, PTS } = await import('../js/render/ropes.js');
const { meshZ } = await import('../js/render/ground.js');

// a road crossed twice a lap; a figure of eight; a start as wide as the first lap's turn; fences, a track and a wall; laps on the same ground
for (const [id, div, meters] of /** @type {[string, string, number][]} */ ([['wakemed', 'proM', 10000], ['elgoibar', 'proM', 9707], ['harlow', 'colM', 8000], ['mtsac', 'colM', 8000], ['rimrock', 'proM', 10000]])) {
  test(`${id}: roped on both sides, both ways open where it crosses itself`, async () => {
    const v = await viewOf(OPEN.find((c) => c.id === id), { div, meters }), r = ropesOf(v), R = v.ropes;
    const say = (/** @type {any[]} */ L) => L.map((q) => `${q.what} at ${Math.round(q.from ?? q.s)}`).join(', ');
    assert.equal(r.inWay.length, 0, say(r.inWay));
    assert.ok(r.gaps.reduce((a, q) => a + q.n * 2, 0) <= 6, say(r.gaps));
    assert.ok(r.loose.length <= 1, say(r.loose));
    assert.equal(r.fans.length + r.fence.length + r.things.length, 0, say([...r.fans, ...r.fence, ...r.things]));
    // each length ends where the next begins, on one stake; no stake is far from the next
    for (let i = 0, Q = (PTS + 1) * 3; i < R.n; i++) {
      const o = i * Q, e = o + PTS * 3, d = Math.hypot(R.P[e] - R.P[o], R.P[e + 1] - R.P[o + 1]);
      assert.ok(d < 9.1, `${d.toFixed(1)} m between stakes at ${R.S[i * 2]}`);
      if (!R.last[i]) assert.deepEqual([...R.P.subarray(e, e + 3)], [...R.P.subarray(o + Q, o + Q + 3)]);
    }
  });
}

test('where two passes run side by side the rope goes on evenly, clear of the house there, and the fans stand behind it', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'cabell'), { div: 'colM', meters: 5000 }), r = ropesOf(v), R = v.ropes;
  assert.deepEqual(kinks(R).map((k) => Math.round(k.s)), []);
  assert.equal(r.inWay.length + r.fans.length, 0);
  let by = 0;
  for (let i = 0; i < R.n * (PTS + 1); i++) if (R.S[Math.floor(i / (PTS + 1)) * 2] > 3000 && byWall(v, R.P[i * 3], R.P[i * 3 + 1], 0.4)) by++;
  assert.equal(by, 0, 'the house at 3070 m');
  for (let mm = 3040; mm < 3110; mm++) { const f = v._fanI[mm]; if (f) assert.ok(!R.within(...v.side(v.at(f.s), f.side * (v.hw(f.s) + f.off))), `a fan in the rope at ${mm}`); }
});

test('the rope over the ground the field started on goes up once everyone is through, and unseen', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'mtsac'), { div: 'hsB', meters: 4828 });
  ropesOf(v);
  const R = v.ropes, up = (/** @type {number} */ cs, /** @type {number[]} */ at, /** @type {boolean} */ seen) => {
    Object.assign(v, { cs, glv: { out: () => !seen } }); v.sc.race = { runners: at.map((s) => ({ s, done: false })) };
    return v.ropesUp(R);
  };
  v.cam = { x: 0, y: 0, z: 2 };
  assert.ok(R.n > R.n0 && R.after > 100, 'some go up later');
  // both sides of the Airstrip, run across the start's ground after the footbridge
  for (const side of [-1, 1]) assert.ok([...Array(R.n).keys()].some((i) => i >= R.n0 && R.side[i] === side && R.S[i * 2] > 2590 && R.S[i * 2] < 2690), `side ${side}`);
  assert.equal(up(0, [0, 0], false), false, 'at the gun');
  assert.equal(up(R.after + 50, [R.after + 60, R.after - 20], false), false, 'someone is still on it');
  assert.equal(up(R.after + 50, [R.after + 60, R.after + 20], true), false, 'in the picture');
  assert.equal(up(R.after + 50, [R.after + 60, R.after + 20], false), true);
  assert.equal(up(2600, [2600], true), true, 'and stays');
});

test('a distance board on the ground the field started on goes up with that rope, before it is reached', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'saukie'), { div: 'colW', meters: 6000 });
  const r = ropesOf(v), R = v.ropes;
  assert.equal(r.things.length, 0, 'no board where anyone runs');
  assert.equal(v.kmPlace(1000)[2], true);
  Object.assign(v, { cam: { x: 0, y: 0, z: 2 }, glv: { out: () => false }, _laid: false, cs: R.after + 20 });
  v.sc.race = { runners: [{ s: R.after + 20, done: false }] };
  assert.equal(v.ropesUp(R), false, 'in the picture and still far');
  v.cs = 800;
  assert.equal(v.ropesUp(R), true);
});

test('the rope by a lake runs on as level as if its bank were not let down, on stakes that reach the ground', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'mcalpine'), {});
  ropesOf(v);
  const R = v.ropes, Q = (PTS + 1) * 3;
  let low = 0;
  for (let i = 0; i < R.n; i++) {
    for (let c = 0; c <= PTS; c++) {
      const o = i * Q + c * 3, z = meshZ(v.dry, R.P[o], R.P[o + 1]) + 0.86 - 0.09 * Math.sin((Math.PI * c) / PTS);
      assert.ok(R.P[o + 2] > z - 0.02 && R.P[o + 2] < z + 0.02 + Math.max(0, v.landZ(R.P[o], R.P[o + 1]) - meshZ(v.dry, R.P[o], R.P[o + 1])), `${(R.P[o + 2] - z).toFixed(2)} m off at ${R.S[i * 2]}`);
    }
    const { A } = v.ropeNew(R, i, 4).pl;
    assert.ok(Math.abs(A[5] - A[7] - v.landZ(A[3], A[4])) < 0.02, `a stake off the ground at ${R.S[i * 2]}`);
    if (A[7] > 0.05) low++;
  }
  assert.ok(low > 5, 'some stand where the bank is let down');
});

test('a rope or a barrier along the run-in, never both, and no barrier in anyone\'s way at any time of the race', async () => {
  for (const id of ['elgoibar', 'vcp', 'balboa', 'stromlo']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id))), r = ropesOf(v);
    assert.ok(v.ropes.bars.length > 80, `${id}: ${v.ropes.bars.length} panels`);
    assert.deepEqual(r.fence, [], id);
    // (where a rope ends at one, the last meter of it is near: along the run-in, and around the pen past the line)
    assert.ok(r.both <= 18, `${id}: both along ${r.both} m`);
  }
});

test('a branch not being run is closed with a rope, and open while anyone comes through it', async () => {
  const { gateUp } = await import('../js/render/ropes.js'), { passes, pathOf } = await import('../tools/ropecheck.mjs');
  for (const id of ['hopkinton', 'haywardhs', 'holmdel']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)));
    ropesOf(v);
    const R = v.ropes, W = pathOf(v), Q = PTS + 1;
    assert.ok(R.gates.length >= 3, `${id}: ${R.gates.length} branches`);
    for (const { from, to, use } of R.gates) for (let i = from; i < to; i++) for (let q = 0; q < Q; q++) {
      const o = (i * Q + q) * 3, s = R.S[i * 2];
      // whoever runs through it does so while it is open: a field from the leader to 200 m behind, each of them right there
      for (const { t, deep } of passes(W, R.P[o], R.P[o + 1])) {
        if (deep < 0.6) continue;
        assert.ok(Math.abs(t - s) < 40 || use.some((/** @type {number} */ a, /** @type {number} */ k) => k % 2 === 0 && t >= a - 3 && t <= use[k + 1] + 3), `${id}: at ${s} m, in the way at ${t} m`);
        for (const back of [0, 200]) if (Math.abs(t - s) >= 40) for (const was of [true, false]) assert.equal(gateUp(use, was, t + back, t, true), false);
      }
    }
    // closed while the race goes by it, on at least one of the times it does
    for (const { from, use } of R.gates) assert.ok(passes(W, R.P[from * Q * 3 + 18], R.P[from * Q * 3 + 19], 2).some(({ t }) => gateUp(use, undefined, t, t, false)), `${id} ${R.S[from * 2]} m: never closed`);
  }
});
