// Room for sprites' pixels that is used again (js/render/pixelStore.js): nobody is given what another still has, whatever is asked for and
// given back in whatever order, and what it holds stops growing; and a lot of sprites comes out of its buffer as it went in (spriteLot.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { PixelStore, bytesOf, giveBack } = await import('../js/render/pixelStore.js'), { lotSize, openLot, packLot } = await import('../js/render/spriteLot.js');

let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

test('sprites of every size come and go: each keeps its own pixels till it is given back, and the room held stops growing', () => {
  const S = new PixelStore(); /** @type {[Uint32Array, number][]} */ const L = [];
  let half = 0;
  for (let i = 0; i < 60000; i++) {
    // (as a race goes: small ones, then big, then small again; one in 500 too big for a block)
    const most = i % 20000 < 10000 ? 900 : 9000, n = i % 500 === 7 ? 150000 + (i % 13) : Math.floor(rnd() * most);
    const p = S.take(n); assert.equal(p.length, n);
    if (n) { p[0] = i; p[n - 1] = i; p[n >> 1] = i; }
    L.push([p, i]);
    while (L.length > 1500) {
      const [q, v] = L.splice(Math.floor(rnd() * L.length), 1)[0], m = q.length;
      if (!m) continue;
      assert.ok(q[0] === v && q[m - 1] === v && q[m >> 1] === v, 'nobody else wrote in it');
      assert.equal(giveBack(q), m < 130000);
    }
    if (i === 19999) half = S.held;
  }
  assert.ok(S.held <= half * 1.25, `${half} then ${S.held}`);
  for (const [q] of L) giveBack(q);
  assert.equal(S.lent, 0); assert.ok(S.held < half / 1.5, `${S.held} of ${half} kept with nobody in it`);
});

test('a place is seen by the GPU through one view of its block, at its own offset; an array of its own is not in one', () => {
  const S = new PixelStore(), a = S.copy(Uint32Array.of(1, 2, 3)), b = S.copy(Uint32Array.of(9, 8));
  assert.deepEqual([...a, ...b], [1, 2, 3, 9, 8]);
  assert.equal(bytesOf(a.buffer), bytesOf(b.buffer)); assert.equal(bytesOf(b.buffer)?.[b.byteOffset], 9);
  assert.equal(bytesOf(new Uint32Array(3).buffer), undefined); assert.equal(giveBack(new Uint32Array(3)), false);
  const T = new PixelStore(), c = T.copy(a); giveBack(c); assert.deepEqual([S.lent > 0, T.lent], [true, 0], 'back to the store it is from');
});

test('a lot of sprites comes out as it went in, over whatever the buffer had in it', () => {
  const px = Uint32Array.of(5, 6, 7), pp = Uint32Array.of(8);
  const L = [{ id: 3, px, pp: px, cut: [1, 2, 4, 3], prof: Int16Array.of(-1, -1, 2, 7), cols: [0xffeedd, 1, 2] }, { id: 4, err: 'no' }, { id: 2 ** 31 + 5, px: pp, pp: px }, { id: 6, px: new Uint32Array(0), cut: [0, 0, 0, 0] }];
  const buf = new Uint32Array(lotSize(L) + 9).fill(0xffffffff).buffer, out = /** @type {any[]} */ ([]);
  packLot(L, buf); openLot(buf, (i, id, a) => out.push([i, id, a && [...a.px], a && a.pp !== a.px && [...a.pp], a?.cut, a && [[...a.prof], [...a.cols]]]));
  assert.deepEqual(out, [[0, 3, [5, 6, 7], false, [1, 2, 4, 3], [[-1, -1, 2, 7], [0xffeedd, 1, 2]]], [1, 4, null, null, undefined, null],
    [2, 2 ** 31 + 5, [8], [5, 6, 7], undefined, [[], []]], [3, 6, [], false, [0, 0, 0, 0], [[], []]]]);
});
