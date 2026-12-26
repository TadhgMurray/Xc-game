// No road, bridge or paving by a cross country course ends in nothing (tools/looseends.mjs finds them): not a road the map
// tool cut away beside the course, nor a bridge that comes down on a lawn. Those that do so in the real place are listed
// there by name, and those still to mend; a new course is held to it too, and a mended one comes off the list.
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { OPEN, viewOf } = await import('../tools/structures.mjs');
const { KNOWN, TO_MEND, known, looseEnds } = await import('../tools/looseends.mjs');
const { lidarOf } = await import('../js/render/lidar.js');
const TOOL = fileURLToPath(new URL('../tools/looseends.mjs', import.meta.url));

test('no road, bridge or paving by a course ends in nothing, but those listed', async () => {
  const n = Math.max(1, Math.min(4, availableParallelism())), dir = mkdtempSync(path.join(tmpdir(), 'looseends-'));
  /** @type {Record<string, any[]>} */ const res = {};
  try {
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
      const f = path.join(dir, `${i}.json`), p = spawn(process.execPath, [TOOL, ...OPEN.filter((_c, k) => k % n === i).map((c) => c.id), '--json', f], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => { err += d; });
      p.on('close', () => { try { Object.assign(res, JSON.parse(readFileSync(f, 'utf8'))); done(null); } catch { fail(new Error(err || 'no answer')); } });
    })));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(Object.keys(res).sort(), OPEN.map((c) => c.id).sort(), 'every course looked over');
  const bad = Object.entries(res).flatMap(([id, L]) => L.filter((l) => !l.why).map((l) => `${id}: a ${l.what} ends in nothing at ${l.x}, ${l.y}`));
  assert.deepEqual(bad, []);
  for (const [name, list] of Object.entries({ KNOWN, TO_MEND })) {
    for (const [id, L] of Object.entries(list)) for (const [x, y, why] of L) {
      assert.ok(why && res[id]?.some((l) => Math.hypot(l.x - x, l.y - y) < 8), `${name}: ${id} has none at ${x}, ${y} any more`);
    }
  }
});

test('a road cut short by a course, and a bridge that leads nowhere, are found', async () => {
  const v = await viewOf(OPEN.find((c) => c.id === 'plouay'), { teams: 8 }), all = v.roads ?? lidarOf('plouay')?.osm?.roads ?? [], x = v.X[500], y = v.Y[500], o = v.hwL[500] + 20;
  const at = (/** @type {number} */ m) => [x + v.TY[500] * m, y - v.TX[500] * m, x + v.TY[500] * (m + 8), y - v.TX[500] * (m + 8)].map(Math.round);
  const was = looseEnds(v).length;
  for (const [flag, what] of /** @type {[number, string][]} */ ([[0, 'road'], [2, 'bridge']])) {
    v.roads = [...all, ['s', 7, flag, ...at(o)]];
    const L = looseEnds(v).filter((l) => l.what === what && !known('plouay', l));
    assert.ok(looseEnds(v).length > was && L.length >= 1, `the ${what} is found`);
  }
});
