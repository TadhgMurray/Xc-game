// What was measured under the trees (js/data/brush, tools/lidar/brush.py): each course's is on the ground it has now, by its own routes, and
// the packed copy the browser loads says the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { OPEN, viewOf } from '../tools/structures.mjs';
import { guessBrush } from '../js/render/undergrowth.js';
import { brushOf, decodeBrushBin, lidarOf } from '../js/render/lidar.js';

const at = (/** @type {string} */ f) => new URL(`../${f}`, import.meta.url), ids = readdirSync(at('js/data/brush/')).map((f) => f.slice(0, -3));

test('every course with brush measured is on the list, and what the browser loads is the same', async () => {
  const src = readFileSync(at('js/render/lidar.js'), 'utf8');
  assert.ok(ids.length > 60, `${ids.length} courses`);
  for (const id of ids) {
    assert.ok(src.includes(`${id}: () => import('../data/brush/${id}.js')`), `${id} is on the list (BRUSH_HAS)`);
    const B = brushOf((await import(at(`js/data/brush/${id}.js`).href)).BRUSH), f = at(`data/brush/${id}.bin.gz`);
    assert.ok(existsSync(f), `${id}: node tools/lidar/pack.mjs ${id}`);
    assert.deepEqual(decodeBrushBin(new Uint8Array(gunzipSync(readFileSync(f)))), B, `${id}: packed again since it was measured`);
    assert.ok(B.q.length === B.nx * B.ny, id);
  }
  assert.equal(src.match(/data\/brush\/\w+\.js'\)/g)?.length, ids.length, 'and nothing else is');
});

test('it was measured on the ground the course has now', async () => {
  for (const id of ids) {
    const { fit } = (await import(at(`js/data/brush/${id}.js`).href)).BRUSH, F = JSON.parse(readFileSync(at(`tools/lidar/fits/${id}.json`), 'utf8')), now = [...F.A.flat(), F.lat, F.lon];
    assert.equal(fit.length, now.length, id);
    fit.forEach((/** @type {number} */ v, /** @type {number} */ i) => assert.ok(Math.abs(v - now[i]) < 2e-4, `${id}: its ground was moved since: measure it again (tools/lidar/brush.py)`));
  }
});

test('it loads with the land, and lies by the course', async () => {
  for (const id of ['wingate', 'franklin', 'bartlett']) {
    const v = await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { teams: 2 }), B = lidarOf(id)?.brush, { X, Y, n } = v.ways();
    assert.ok(B, id);
    let on = 0;
    for (let p = 0; p < n; p += 5) {
      const i = Math.floor((X[p] - B.x0) / 8), j = Math.floor((Y[p] - B.y0) / 8);
      assert.ok(i >= 0 && j >= 0 && i < B.nx && j < B.ny, `${id}: ${p} m is off it`);
      on++;
    }
    assert.ok(on > 100);
  }
});

test('where no points are kept, a closed wood is given light brush and a park or an open field none', () => {
  const X = Array.from({ length: 200 }, (_, p) => p), Y = X.map(() => 0);
  const trees = (/** @type {number} */ apart, /** @type {number} */ r) => { const T = []; for (let x = 0; x < 100; x += apart) for (let y = -40; y < 40; y += apart) T.push(x, y, 15, r); return Float32Array.from(T); };
  const guess = (/** @type {Float32Array} */ T, leafy = true) => { const g = guessBrush({ X, Y, n: 200 }, T, leafy); for (;;) { const r = g.next(); if (r.done) return r.value; } };
  const at2 = (/** @type {ReturnType<typeof guess>} */ B, /** @type {number} */ x, /** @type {number} */ y) => B.q[Math.floor((y - B.y0) / 8) * B.nx + Math.floor((x - B.x0) / 8)];
  const wood = guess(trees(6, 5));
  for (let x = 12; x < 84; x += 8) for (const y of [-20, 0, 20]) assert.ok(at2(wood, x, y) >= 1 && at2(wood, x, y) <= 2, `${x}, ${y}`);
  for (let x = 116; x < 200; x += 8) assert.equal(at2(wood, x, 0), 0, 'none past the last tree');
  assert.ok(guess(trees(20, 5)).q.every((v) => !v), 'none in a park');
  assert.ok(guess(new Float32Array(0)).q.every((v) => !v), 'none in a field');
  assert.ok(guess(trees(6, 5), false).q.every((v) => v < 2), 'least under needles');
});
