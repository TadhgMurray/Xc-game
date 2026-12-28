// What the map has by a course, in the side view (sideMapped.js): laid out along the course, on its far side and its near one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layBeside, placesOf } from '../js/render/sideMapped.js';
import { groundPieces } from '../js/render/mapped.js';

/** a course of 2 half circles, 40 m across, so 125.7 m a turn */ const R = 20, way = [];
for (let i = 0; i <= 64; i++) { const a = (i / 64) * 2 * Math.PI; way.push({ m: a * R, x: R * Math.sin(a), y: -R + R * Math.cos(a), tx: Math.cos(a), ty: -Math.sin(a), edge: 2 }); }

test('a place is as far along as the lines square to the course say, all around a bend', () => {
  for (let i = 1; i < 90; i++) {
    const a = (i / 90) * 2 * Math.PI, r = R - 6, P = placesOf(way, r * Math.sin(a), -R + r * Math.cos(a), 0, 12); // (6 m in from the middle of it: to its right)
    assert.ok(P.some((p) => Math.abs(p.m - a * R) < 0.1 && Math.abs(p.l - 8) < 0.1), JSON.stringify([a * R, P])); // (from its near edge, which is to its left)
  }
  assert.equal(placesOf(way, 0, 60, 16, 12).length, 0);
});

test('a path, a lot and a fence lie where they are by a straight course, and nothing far away is kept', () => {
  const st = []; for (let m = 0; m <= 200; m += 4) st.push({ m, x: m, y: 0, tx: 1, ty: 0, edge: 2 });
  const mapped = /** @type {any} */ ( { WAYS: [[0, '#888888', 2, 0, 50, -40, 50, 40], [3, '#335577', 2, 0, 90, -40, 90, 40], [0, '#888888', 2, 0, 0, 400, 200, 400]], AREAS: [[0, '#777777', 0, 100, -5, 130, -5, 130, -30, 100, -30]], LINES: [], THINGS: [] });
  const osm = { mapped, fences: [['c', 1.8, 20, -6, 80, -6], ['s', 4, 100, -40, 160, -40], ['c', 1.2, 100, -80, 160, -80]] };
  const g = layBeside(osm, st, 13); let r; do r = g.next(); while (!r.done);
  const B = r.value, all = (/** @type {Map<number, any[]>} */ G) => [...new Set([...G.values()].flat())];
  const path = all(B.ground).filter((p) => p.c === '#888888'), lot = all(B.ground).filter((p) => p.c === '#777777');
  assert.ok(path.length > 5 && path.every((p) => p.m0 > 48.5 && p.m1 < 51.5));
  assert.ok(path.some((p) => p.l < 0) && path.some((p) => p.l > 5), 'on both sides of the course');
  assert.ok(lot.length > 10 && lot.every((p) => p.m0 > 99 && p.m1 < 131 && p.l > 6));
  assert.ok(!all(B.ground).some((p) => p.c === '#335577'), 'no water');
  assert.ok(all(B.near).length >= 20 && all(B.near).every((p) => Math.abs(p.l - 8) < 0.1));
  assert.ok(B.far.length === 12 && B.far.every((p) => p.kind === 's'), 'a high wall shows past the field, a low fence far off does not');
  assert.equal([...groundPieces(null, () => true)].length, 0);
});
