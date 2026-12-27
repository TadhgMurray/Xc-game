// What the map had wrong, put right (tools/lidar/heights.py, heights.json): every height looked up in a laser scan is in the course's
// file, what was left out hasn't come back, and no road is wider than twelve lanes and its edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const DIR = new URL('../js/data/osm/', import.meta.url), TABLE = JSON.parse(fs.readFileSync(new URL('../tools/lidar/heights.json', import.meta.url), 'utf8'));

test('buildings stand as tall as the laser scan says, and roads are no wider than roads are', async () => {
  for (const f of fs.readdirSync(DIR).filter((q) => q.endsWith('.js'))) {
    const id = f.slice(0, -3), { OSM } = await import(new URL(f, DIR).href), { h = [], not = [] } = TABLE[id] ?? {};
    for (const [kind, w] of OSM.roads) assert.ok(w < 60, `${id}: a road (${kind}) ${w} m wide`);
    /** @type {Map<string, number>} */ const at = new Map();
    for (const b of OSM.blds) { let x = 0, y = 0; const n = (b.length - 1) >> 1; for (let k = 1; k < 1 + 2 * n; k += 2) { x += b[k] / n; y += b[k + 1] / n; } for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) at.set(`${Math.round(x * 10) + dx},${Math.round(y * 10) + dy}`, b[0]);
      for (const q of not) assert.ok(Math.hypot(x - q[0], y - q[1]) > 1, `${id}: ${q} is back`); }
    for (let k = 0; k < h.length; k += 3) assert.equal(at.get(`${Math.round(h[k] * 10)},${Math.round(h[k + 1] * 10)}`), h[k + 2], `${id}: the building at ${h[k]}, ${h[k + 1]}: run tools/lidar/heights.py apply ${id}, then pack.mjs`);
  }
});
