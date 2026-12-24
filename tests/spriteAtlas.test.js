// The sprites' atlas (js/render/chaseGL.js atlasRoom): goes around a shelf at a time, never over a sprite still on it,
// nor over one waiting to be drawn, and never empties all at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GroundGL } from '../js/render/chaseGL.js';

const SZ = 256;
const atlas = () => ({ atlasSz: SZ, atlasH: SZ, clean: SZ, cleanTop: 0, ax: 4, ay: 0, sn: 0, fno: 0, shelves: [{ y0: 0, y1: 0, on: /** @type {any[]} */ ([]) }], stex: new Map(),
  atlasRoom: GroundGL.prototype.atlasRoom, dropShelves: GroundGL.prototype.dropShelves, atlasAhead: GroundGL.prototype.atlasAhead, wipe() {} });
/** a sprite put on it, as spriteEntry does: false if there was no room @param {any} A @param {number} w @param {number} h */
function put(A, w, h) {
  if (!A.atlasRoom(w + 1, h + 1)) return false;
  const c = { w, h };
  A.stex.set(c, { x: A.ax, y: A.ay, w, h, f: A.fno, atlas: true });
  A.ax += w + 1; A.shelves[A.shelves.length - 1].on.push(c); A.sn += 54;
  return true;
}
const clash = (/** @type {any} */ a, /** @type {any} */ b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('sprites on the atlas never overlap, whatever sizes come, and go a few at a time', () => {
  const A = atlas(); let r = 5, most = 0;
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 4000; k++) {
    A.fno++; A.sn = 0; // (a frame each, so all of them may go)
    const had = A.stex.size;
    assert.ok(put(A, 3 + Math.floor(rnd() * 24), 5 + Math.floor(rnd() * 50)));
    most = Math.max(most, had + 1 - A.stex.size);
    const E = [...A.stex.values()], e = E[E.length - 1];
    assert.ok(e.x >= 0 && e.y >= 0 && e.x + e.w <= SZ && e.y + e.h <= SZ, 'inside it');
    assert.ok(!(e.x < 2 && e.y < 2), 'not over the white square');
    for (const o of E) if (o !== e) assert.ok(!clash(e, o), `sprite ${k} over another`);
  }
  assert.ok(most < 40, `${most} went at once`);
});

test('a sprite waiting to be drawn is never written over', () => {
  const A = atlas(); let n = 0;
  while (put(A, 20, 40)) assert.ok(++n < 1000);
  assert.ok(n > 40, `${n} fitted`);
  assert.equal(A.stex.size, n, 'none let go');
  A.sn = 0; // (drawn)
  assert.ok(put(A, 20, 40));
});

test('with rows let go ahead each frame, a frame\'s new sprites always find room', () => {
  const A = atlas(); A.atlasH = 1536; // (384 rows ahead of 1536)
  for (let fr = 0; fr < 400; fr++) {
    A.atlasAhead(); A.fno++; A.sn = 0;
    // (what is in view: every sprite on it seen again before the new ones come)
    for (const e of A.stex.values()) e.f = A.fno;
    A.sn = 54;
    for (let k = 0; k < 40; k++) assert.ok(put(A, 20 + (k * 7 + fr) % 12, 30 + (k * 5 + fr) % 20), `frame ${fr}, sprite ${k}`);
  }
  assert.ok(A.stex.size > 200, `only ${A.stex.size} kept`);
});
