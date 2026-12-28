// The buildings OpenStreetMap hasn't got (js/data/built, tools/lidar/outlines.py): whole outlines of a house's or a hall's size, none
// where the map has one already or on the course, and the browser's packed copy the same as the module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeOsmBin } from '../js/render/lidar.js';
import { bldSolids, BLD_NEAR } from '../js/render/chaseRoads.js';
import { OPEN, viewOf } from '../tools/structures.mjs';

const at = (/** @type {number[]} */ b) => Array.from({ length: (b.length - 1) / 2 }, (_, k) => [b[1 + 2 * k], b[2 + 2 * k]]);
const inside = (/** @type {number[][]} */ p, /** @type {number} */ x, /** @type {number} */ y) => p.reduce((o, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
const middle = (/** @type {number[][]} */ p) => [0, 1].map((k) => p.reduce((a, q) => a + q[k], 0) / p.length);

for (const f of readdirSync(new URL('../js/data/built/', import.meta.url))) {
  const id = f.slice(0, -3), { BUILT } = await import(`../js/data/built/${f}`);
  test(`${id}: its added buildings are whole, new and off the course`, async () => {
    const { OSM } = await import(`../js/data/osm/${f}`), map = OSM.blds.map(at), v = await viewOf(OPEN.find((c) => c.id === id));
    assert.ok(BUILT.length > 0, `${BUILT.length}`);
    for (const b of BUILT) {
      const p = at(b), m = middle(p);
      assert.ok(p.length > 2 && b.every(Number.isFinite) && b[0] >= 2.3 && b[0] < 40, `${b}`);
      assert.ok(!map.some((/** @type {number[][]} */ q) => inside(q, m[0], m[1])), `on a mapped one: ${m}`);
      for (let k = 0; k < v.lap; k += 4) assert.ok(!inside(p, v.X[k], v.Y[k]), `on the course at ${k} m: ${m}`);
    }
    const bin = new URL(`../data/built/${id}.bin.gz`, import.meta.url);
    assert.ok(existsSync(bin));
    const u = new Uint8Array(gunzipSync(readFileSync(bin)));
    assert.deepEqual(decodeOsmBin(u).blds.map((q) => q.map((x) => +x.toFixed(1) + 0)), BUILT.map((/** @type {number[]} */ q) => q.map((x) => x + 0)));
  });
}

test('houses as the race draws them: all a runner can see, and nothing else', () => {
  // a course round a square of 200 m, one house inside it, one beside it, one at the drawing distance's far side
  const way = []; for (let i = 0; i < 200; i += 8) way.push(i, 0, 200, i, 200 - i, 200, 0, 200 - i);
  const box = (x, y) => [6, x, y, x + 12, y, x + 12, y + 9, x, y + 9], blds = [box(90, 90), box(290, 90), box(200 + BLD_NEAR + 60, 90)], flat = () => 0;
  const all = bldSolids(blds, flat), seen = bldSolids(blds, flat, 0, way), walls = (s) => s.faces.filter((f) => Math.abs(f.n[2]) < 0.1 && !f.decal && f.p.some((q) => q[2] < 0));
  assert.equal(all.length, 3);
  assert.equal(seen.length, 2, 'one past where houses are drawn is not made');
  assert.equal(walls(seen[0]).length, 4, 'inside the course: every wall is seen from somewhere');
  assert.deepEqual(walls(seen[1]).map((f) => f.n.map((v) => Math.round(v))).filter((n) => n[0] === 1), [], 'beside it: not its far wall');
  assert.equal(walls(seen[1]).length, 3);
  // what is left is as it was: each face one of the whole house's, its corners and color the same (its eaves' underside aside)
  const key = (f) => JSON.stringify([f.p, f.c].map((L) => L.flat().map((v) => Math.round(v * 1000) / 1000)).map((L, i) => (i ? L : L.slice().sort((a, b) => a - b))));
  const had = new Set(all.flatMap((s) => s.faces.map(key)));
  assert.deepEqual(seen[0].faces.filter((f) => !had.has(key(f))), []);
});

test('a house by the course has windows one by one and one door, far off a band', () => {
  const way = []; for (let i = 0; i < 200; i += 8) way.push(i, 0, 200, i, 200 - i, 200, 0, 200 - i);
  const box = (x, w, l) => [6, x, 90, x + w, 90, x + w, 90 + l, x, 90 + l], flat = () => 0;
  const wide = (f) => Math.hypot(f.p[1][0] - f.p[0][0], f.p[1][1] - f.p[0][1]), on = (b) => { const F = bldSolids([b], flat, 0, way, 275)[0].faces, top = Math.max(...F.filter((f) => Math.abs(f.n[2]) < 0.1 && !f.decal).flatMap((f) => f.p.map((q) => q[2]))); return F.filter((f) => f.decal && f.p[2][2] > 1 && f.p[2][2] < top - 0.01); }; // (not a flat roof's edge)
  const doors = (L) => L.filter((f) => Math.abs(f.p[0][2]) < 0.01 && Math.abs(f.p[2][2] - 2.1) < 0.01), house = on(box(230, 10, 14)), hall = on(box(230, 20, 40)), far = on(box(420, 10, 14));
  assert.equal(doors(house).length, 1); assert.equal(doors(hall).length, 1);
  assert.ok(house.length > 6 && house.every((f) => wide(f) < 1.2), 'a house: narrow windows');
  assert.ok(hall.filter((f) => wide(f) < 2.6).length === hall.length && hall.length > house.length, 'a hall: rows of them');
  assert.equal(doors(far).length, 0); assert.ok(far.length && far.every((f) => wide(f) > 8), 'far off: a band a wall');
});

test('how a building looks: its roof and walls as known, a barn with its door alone; packed and read again', () => {
  const way = []; for (let i = 0; i < 200; i += 8) way.push(i, 0, 200, i, 200 - i, 200, 0, 200 - i);
  const box = [6, 240, 90, 250, 90, 250, 104, 240, 104], flat = () => 0, on = (look) => bldSolids([look ? [...box, look] : box], flat, 0, way, 275)[0];
  const cols = (s) => new Set(s.faces.map((f) => JSON.stringify(f.c))), plain = on(0), known = on(5 + 32), barn = on(5 + 32 + 256), decals = (s) => s.faces.filter((f) => f.decal && f.p[2][2] > 1).length;
  assert.deepEqual(known.foot, plain.foot); assert.equal(known.faces.length, plain.faces.length);
  assert.notDeepEqual(cols(known), cols(plain)); assert.equal(decals(barn), 1); assert.ok(decals(known) > 6);
});

test('a building looks like what the map says it is', () => {
  const way = []; for (let i = 0; i < 200; i += 8) way.push(i, 0, 200, i, 200 - i, 200, 0, 200 - i);
  const on = (use, levels = 0, shape = 0, high = 8) => bldSolids([[high, 240, 90, 252, 90, 252, 110, 240, 110, 5 + 32 + use * 256 + levels * 4096 + shape * 131072]], () => 0, 0, way, 275)[0].faces;
  const lying = (F) => F.filter((f) => f.decal && f.p[2][2] > 1).length, top = (F) => Math.max(...F.flatMap((f) => f.p.map((q) => q[2])));
  const [house, church, works, open] = [0, 4, 7, 8].map((u) => on(u));
  assert.ok(lying(house) > lying(works), 'a works: no rows of windows'); assert.ok(lying(church) > 1);
  assert.equal(lying(open), 0, 'a roof on posts: nothing to put a window in');
  assert.ok(open.filter((f) => Math.abs(f.n[2]) < 0.1).every((f) => Math.max(...f.p.map((q) => Math.hypot(q[0] - f.p[0][0], q[1] - f.p[0][1]))) < 1 || Math.min(...f.p.map((q) => q[2])) > 2.4 || Math.max(...f.p.map((q) => q[2])) < 1), 'and no walls: its roof over a head, its slab and tables under a shoulder');
  assert.ok(lying(on(2, 2, 1, 12)) < lying(on(2, 4, 1, 12)), 'its stories as many as mapped');
  assert.ok(top(on(0, 0, 1)) < top(on(0, 0, 2)) + 0.01, 'flat no higher than its ridge');
});
