// The buildings OpenStreetMap hasn't got (js/data/built, tools/lidar/outlines.py): whole outlines of a house's or a hall's size, none
// where the map has one already or on the course, and the browser's packed copy the same as the module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeOsmBin } from '../js/render/lidar.js';
import { OPEN, viewOf } from '../tools/structures.mjs';

const at = (/** @type {number[]} */ b) => Array.from({ length: (b.length - 1) / 2 }, (_, k) => [b[1 + 2 * k], b[2 + 2 * k]]);
const inside = (/** @type {number[][]} */ p, /** @type {number} */ x, /** @type {number} */ y) => p.reduce((o, a, i) => { const b = p[(i + 1) % p.length]; return (a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !o : o; }, false);
const middle = (/** @type {number[][]} */ p) => [0, 1].map((k) => p.reduce((a, q) => a + q[k], 0) / p.length);

for (const f of readdirSync(new URL('../js/data/built/', import.meta.url))) {
  const id = f.slice(0, -3), { BUILT } = await import(`../js/data/built/${f}`);
  test(`${id}: its added buildings are whole, new and off the course`, async () => {
    const { OSM } = await import(`../js/data/osm/${f}`), map = OSM.blds.map(at), v = await viewOf(OPEN.find((c) => c.id === id));
    assert.ok(BUILT.length > 20, `${BUILT.length}`);
    for (const b of BUILT) {
      const p = at(b), m = middle(p);
      assert.ok(b.length % 2 === 1 && p.length > 2 && b.every(Number.isFinite) && b[0] >= 2.3 && b[0] < 40, `${b}`);
      assert.ok(!map.some((/** @type {number[][]} */ q) => inside(q, m[0], m[1])), `on a mapped one: ${m}`);
      for (let k = 0; k < v.lap; k += 4) assert.ok(!inside(p, v.X[k], v.Y[k]), `on the course at ${k} m: ${m}`);
    }
    const bin = new URL(`../data/built/${id}.bin.gz`, import.meta.url);
    assert.ok(existsSync(bin));
    const u = new Uint8Array(gunzipSync(readFileSync(bin)));
    assert.deepEqual(decodeOsmBin(u).blds.map((q) => q.map((x) => +x.toFixed(1) + 0)), BUILT.map((/** @type {number[]} */ q) => q.map((x) => x + 0)));
  });
}
