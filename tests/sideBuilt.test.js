// The buildings behind the course in the side view (sideBuilt.js, sidePaint.js): the behind view's own faces, seen square on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Solids } from '../js/render/solids.js';
import { bldSolids } from '../js/render/chaseRoads.js';
import { acrossFrom, paintSide } from '../js/render/sidePaint.js';
import { BEFORE_TREES, builtOf, farScale, fieldBuildings } from '../js/render/sideBuilt.js';

/** a course along x, so its far side is toward y below 0 */ const F = { x: 0, y: 0, tx: 1, ty: 0, edge: 2 };
/** @param {import('../js/render/solids.js').Face[]} faces @param {object} [o] */
function paint(faces, o) {
  const g = paintSide(faces, F, { k: 8, z: 0, l: 20, tilt: 0, deep: 0, fine: true, air: [200, 210, 220], haze: 0, ...o });
  for (;;) { const r = g.next(); if (r.done) return /** @type {import('../js/render/sidePaint.js').Pic} */ (r.value); }
}
/** a pixel's color, u m along the course and h up @param {import('../js/render/sidePaint.js').Pic} p @param {number} u @param {number} h */
const at = (p, u, h) => { const v = p.px[(p.oy - 1 - Math.floor(h * 8)) * p.w + p.ox + Math.floor(u * 8)]; return [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24]; };
/** @param {number[]} c @returns {boolean} */ const red = (c) => c[3] > 0 && c[0] > 2 * c[1];
/** @param {number[]} c @returns {boolean} */ const blue = (c) => c[3] > 0 && c[2] > 2 * c[0];

test('a building shows the wall toward the course, with what is on it, and hides what is behind', () => {
  const S = new Solids(); S.begin('house', 'one');
  S.prism([[0, -26], [10, -26], [10, -20], [0, -20]], -0.5, 5, '#c02020');
  S.face([[2, -19.95, 1], [4, -19.95, 1], [4, -19.95, 3], [2, -19.95, 3]].reverse().map((p) => /** @type {any} */ (p)), '#2020c0'); // a window toward the course
  S.face([[6, -26.05, 1], [8, -26.05, 1], [8, -26.05, 3], [6, -26.05, 3]].map((p) => /** @type {any} */ (p)), '#2020c0'); // and one at its back
  S.prism([[8, -40], [14, -40], [14, -34], [8, -34]], 0, 8, '#2020c0'); // another, behind it
  // (whichever way the window was wound, one of the two is seen)
  const faces = S.list[0].faces, win = faces.find((f) => f.decal && f.p[0][1] > -20);
  if (win && win.n[1] < 0) { win.p.reverse(); win.n = [0, 1, 0]; }
  for (const list of [faces, [...faces].reverse()]) {
    const p = paint(list);
    assert.ok(red(at(p, 1, 2)), 'its wall'); assert.ok(blue(at(p, 3, 2)), 'its window'); assert.ok(red(at(p, 7, 2)), 'not the back one');
    assert.ok(red(at(p, 9, 4)), 'nearer than the other'); assert.ok(blue(at(p, 9, 7)), 'which shows over it'); assert.ok(blue(at(p, 12, 3)));
    assert.equal(at(p, 3, 6)[3], 0, 'and nothing where there is nothing');
  }
  assert.ok(at(paint(faces, { haze: 0.5 }), 1, 2)[2] > at(paint(faces), 1, 2)[2] + 60, 'paler far off');
});

test('a house of the map has its windows, its door and its roof', () => {
  const p = paint(bldSolids([[6, 0, -30, 12, -30, 12, -20, 0, -20]], () => 0)[0].faces), C = new Set(p.px.filter((v) => v >>> 24));
  assert.ok(p.h > 5.5 * 8 && p.h < 7.5 * 8, `${p.h}`);
  assert.ok(C.size >= 4, `${C.size} colors`);
});

test('where the course is straight across from a place, on its far side only', () => {
  // out 200 m, a turn, and back 60 m to the left of that
  const way = [];
  for (let m = 0; m <= 200; m += 4) way.push({ m, x: m, y: 0, tx: 1, ty: 0 });
  for (let m = 0; m <= 200; m += 4) way.push({ m: 264 + m, x: 200 - m, y: 60, tx: -1, ty: 0 });
  assert.deepEqual(acrossFrom(way, 101, -30).map((q) => [Math.round(q.m), q.d]), [[101, 30]]);
  assert.deepEqual(acrossFrom(way, 101, 90).map((q) => [Math.round(q.m), q.d]), [[363, 30]]);
  assert.deepEqual(acrossFrom(way, 101, 30), [], 'between the two, on the near side of both');
  assert.equal(Math.round(acrossFrom(way, -40, -30)[0].m), -40, 'and behind the start');
  assert.equal(acrossFrom(way, -140, -30).length, 0);
});

test('the farther off, the smaller, and the first trees stand between', () => {
  assert.ok(farScale(20) > farScale(80) && farScale(80) > farScale(300));
  assert.ok(farScale(30) > BEFORE_TREES && farScale(150) < BEFORE_TREES);
});

test('one ready with the race on comes in once it is out of the picture', () => {
  const v = { ready: true }, sc = /** @type {any} */ ({ chase: v, track: {}, course: {}, basePpm: 10, dpr: 1, H: 600, W: 400, insetBottom: 0, camS: 100, sx: (/** @type {number} */ s) => 200 + (s - sc.camS) * 10 });
  const B = /** @type {import('../js/render/sideBuilt.js').Built} */ (builtOf(sc)), t = { name: '', s: 100, l: 12, a: -5, b: 5, tall: 6, F, faces: () => [], z: 0, cv: /** @type {any} */ ({}), k: 8, ox: 0, oy: 0, wait: true };
  B.list = [t];
  assert.equal(fieldBuildings(sc).length, 0, 'in the picture: not yet');
  sc.camS = 160; assert.equal(fieldBuildings(sc).length, 0);
  sc.camS = 100; assert.equal(fieldBuildings(sc).length, 1);
  assert.equal(builtOf(/** @type {any} */ ({ ...sc, chase: { ready: false } })), null);
});
