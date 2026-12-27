// What was measured under the trees (js/data/brush, tools/lidar/brush.py): each course's is on the ground it has now, by its own routes, and
// the packed copy the browser loads says the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { OPEN, viewOf } from '../tools/structures.mjs';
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
    assert.ok(B.q.length === B.nx * B.ny && B.q.some((v) => v), id);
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
