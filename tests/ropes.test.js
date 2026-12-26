// The rope along a cross country course (render/ropes.js): on both sides of the way, and never across it, whichever
// stretch is being run. (Every course at every distance: node tools/ropecheck.mjs.)
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() { /* */ }, removeItem() { /* */ } };
const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { ropesOf } = await import('../tools/ropecheck.mjs');
const { PTS } = await import('../js/render/ropes.js');

// a road crossed twice a lap; a figure of eight; a start as wide as the first lap's turn; fences, a track and a wall; laps on the same ground
for (const [id, div, meters] of /** @type {[string, string, number][]} */ ([['wakemed', 'proM', 10000], ['elgoibar', 'proM', 9707], ['harlow', 'colM', 8000], ['mtsac', 'colM', 8000], ['rimrock', 'proM', 10000]])) {
  test(`${id}: roped on both sides, both ways open where it crosses itself`, async () => {
    const v = await viewOf(OPEN.find((c) => c.id === id), { div, meters }), r = ropesOf(v), R = v.ropes;
    const say = (/** @type {any[]} */ L) => L.map((q) => `${q.what} at ${Math.round(q.from ?? q.s)}`).join(', ');
    assert.equal(r.inWay.length, 0, say(r.inWay));
    assert.ok(r.gaps.reduce((a, q) => a + q.n * 2, 0) <= 6, say(r.gaps));
    assert.equal(r.fans.length + r.fence.length + r.things.length, 0, say([...r.fans, ...r.fence, ...r.things]));
    // each length ends where the next begins, on one stake; no stake is far from the next
    for (let i = 0, Q = (PTS + 1) * 3; i < R.n; i++) {
      const o = i * Q, e = o + PTS * 3, d = Math.hypot(R.P[e] - R.P[o], R.P[e + 1] - R.P[o + 1]);
      assert.ok(d < 9.1, `${d.toFixed(1)} m between stakes at ${R.S[i * 2]}`);
      if (!R.last[i]) assert.deepEqual([...R.P.subarray(e, e + 3)], [...R.P.subarray(o + Q, o + Q + 3)]);
    }
  });
}
