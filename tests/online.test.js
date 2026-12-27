// No race runs through a building, a pond or a tree: every course's line, at every distance it is raced over (tools/online.mjs
// finds what is on it). The behind view hides a house or a tree that stands on the course, so a line a few meters off shows
// nothing wrong but a race where there is no room for one. Where the real race goes through or over the thing itself, it is in
// the tool's KNOWN, with why.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { OPEN } from '../tools/structures.mjs';
import { KNOWN, known } from '../tools/online.mjs';

const TOOL = fileURLToPath(new URL('../tools/online.mjs', import.meta.url));

test('no course runs through a building, water or a trunk, at any distance', async () => {
  const ids = OPEN.map((c) => c.id), n = Math.max(1, Math.min(4, availableParallelism())), dir = mkdtempSync(path.join(tmpdir(), 'online-'));
  /** @type {Record<string, import('../tools/online.mjs').OnLine[]>} */ const out = {};
  try {
    await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done, fail) => {
      const f = path.join(dir, `${i}.json`), p = spawn(process.execPath, [TOOL, ...ids.filter((_id, k) => k % n === i), '--json', f], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      p.stderr.on('data', (d) => { err += d; });
      p.on('error', fail);
      p.on('close', () => { try { Object.assign(out, JSON.parse(readFileSync(f, 'utf8'))); done(null); } catch { fail(new Error(err || 'no answer from tools/online.mjs')); } });
    })));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(Object.keys(out).sort(), [...ids].sort());
  const bad = Object.entries(out).flatMap(([id, l]) => l.filter((o) => !known(id, o)).map((o) => `${id}: ${o.what} at ${o.x}, ${o.y}, ${o.from} to ${o.to} m of ${o.meters.join(', ')}`));
  assert.deepEqual(bad, []);
  // (and none is excused that isn't there any more)
  for (const [id, l] of Object.entries(KNOWN)) for (const [x, y, why] of l) assert.ok(out[id]?.some((o) => Math.hypot(o.x - x, o.y - y) < 12), `${id}: nothing on the line now at ${x}, ${y} (${why})`);
});
