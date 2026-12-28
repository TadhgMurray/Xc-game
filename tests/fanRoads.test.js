// Fans stand beside a mapped road, not on it (at Van Cortlandt some stood on the parkway's edge), and none is lost for it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { onRoad } from '../js/render/xcTracks.js';

test('no fan on a mapped road, and as many as without the roads', async () => {
  for (const id of ['vcp', 'calvin', 'hershey']) {
    const v = /** @type {any} */ (await viewOf(/** @type {any} */ (OPEN.find((/** @type {any} */ c) => c.id === id)), { teams: 8 })), roads = v.roads;
    v.sc.race.crowd = 1; // (a championship's crowd)
    assert.ok(roads.length, `${id} has roads`);
    const fans = (/** @type {any[][]} */ r) => {
      v.roads = r; v._fanM = undefined;
      /** @type {any[]} */ const L = [];
      for (let m = 0; m < v.sc.track.D; m++) { v.fanNew(L, m, []); L.push(...v.scn.crowdAt(m)); }
      v.roads = roads;
      return L;
    };
    const on = (/** @type {any[]} */ L) => L.filter((f) => onRoad(v, .../** @type {[number, number]} */ (v.side(v.at(f.s), f.side * (v.hw(f.s) + f.off))))).length;
    const was = fans([]), now = fans(roads);
    assert.ok(on(was) > 0, `${id}: some would stand on a road`);
    assert.equal(on(now), 0, `${id}: fans on a road`);
    assert.equal(now.length, was.length, `${id}: as many fans`);
  }
});
