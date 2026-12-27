// What the behind view shows far off (standers.js, farFans.js, grassGL.js): everybody by the course there from the moment they are in
// sight, small ones by the graphics card from the same pictures the page's own are made of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { standSteps } from '../js/render/standers.js';
import { bakeSteps, blocksTo } from '../js/render/farFans.js';
import { wait } from '../js/render/buildPool.js';
import { hexInt } from '../js/util.js';

/** @template T @param {Generator<unknown, T>} g @returns {T} */
const all = (g) => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };

test('everybody by the course stands somewhere, one on a lap run again giving way to the next only once the lens is by', async () => {
  const { OPEN, viewOf } = await import('../tools/structures.mjs');
  for (const id of ['montauban', 'elgoibar']) {
    const c = OPEN.find((q) => q.id === id);
    if (!c) continue;
    const v = /** @type {any} */ (await viewOf(/** @type {any} */ (c), { teams: 8 })); v.sc.fan ??= (/** @type {number} */ m) => ({ h: 1.7, coat: '#c03030', pants: '#223', skin: '#8d5a3b', hat: null, umbrella: null, seed: m, cheer: 0 });
    const W = all(standSteps(v)), fans = W.L.filter((i) => i.k === 'fan');
    /** @type {any[]} */ const want = [];
    for (let m = 0; m <= v.sc.track.D + 40; m++) v.alongAt(want, m, v.sc.track.features.filter((/** @type {any} */ f) => f.type === 'bridge'));
    assert.ok(fans.length > 200 && fans.length >= want.filter((i) => i.k === 'fan').length, `${id}: ${fans.length}`);
    assert.ok(W.X.every(Number.isFinite)); assert.ok(all(/** @type {Generator<unknown, any>} */ (wait(W.baking))).n >= fans.length);
    for (let i = 0; i < W.L.length; i++) assert.ok(W.A[i * 2] < W.A[i * 2 + 1], `${id}: ${W.L[i].k} at ${W.L[i].s} is there at some time`);
    // (where each stands is one person's at a time, whatever lap it is)
    const at = new Map();
    W.L.forEach((it, i) => { if (it.k === 'fan') { const k = [0, 1, 2].map((j) => W.X[i * 4 + j].toFixed(3)).join(); (at.get(k) ?? at.set(k, []).get(k)).push([W.A[i * 2], W.A[i * 2 + 1]]); } });
    for (const L of at.values()) { L.sort((/** @type {number[]} */ a, /** @type {number[]} */ b) => a[0] - b[0]); for (let i = 1; i < L.length; i++) assert.ok(L[i][0] >= L[i - 1][1]); }
  }
});

test('a far fan is in their own colors at every size, however the color is written, and in nobody else\'s place', () => {
  const who = (/** @type {string} */ shirt) => /** @type {any} */ ({ h: 1.7, coat: shirt, pants: '#222233', skin: '#8d5a3b', hat: null, umbrella: null, seed: 5, cheer: 0 });
  const mk = (/** @type {string} */ shirt) => ({ x: 1, y: 2, z: 3, from: -Infinity, to: Infinity, who: who(shirt) });
  const dark = all(bakeSteps([mk('#111')], 1)), same = all(bakeSteps([mk('#111111')], 1));
  assert.deepEqual(dark.px, same.px); assert.deepEqual(dark.cols, same.cols);
  assert.ok(dark.cols.every((c) => (c >> 16) + ((c >> 8) & 255) + (c & 255) < 700), 'no white in black clothes');
  const red = all(bakeSteps([mk('#d01010'), mk('#1010d0')], 1)), is = (/** @type {number} */ r, /** @type {number} */ b) => red.cols.some((c) => (c >> 16) > r && (c & 255) > b);
  assert.ok(red.cols.some((c) => (c >> 16) > 150 && (c & 255) < 60) && is(-1, 150));
  assert.equal(red.V.length, 16); assert.equal(red.V[8 + 6], 1);
  assert.ok(blocksTo(who('#fff')) > 3); assert.equal(blocksTo(/** @type {any} */ ({ h: 1.7, sign: 'GO' })), 0, 'a sign is the page\'s to letter');
  assert.equal(hexInt('#ffffff'), 0xffffff);
});

test('more colors than there is room for: the nearest there is', () => {
  const L = Array.from({ length: 400 }, (_, i) => ({ x: 0, y: 0, z: 0, from: 0, to: 1, who: /** @type {any} */ ({ h: 1.7, coat: `#${((i * 40503) & 0xffffff).toString(16).padStart(6, '0')}`, pants: '#223', skin: '#8d5a3b', hat: null, umbrella: null, seed: i, cheer: 0 }) }));
  const K = all(bakeSteps(L, -1));
  assert.ok(K.cols.length <= 255); assert.ok(K.px.every((p) => p <= K.cols.length));
});

test('a lap run three times has one lap\'s people by it, not all three\'s at once', async () => {
  const { OPEN, viewOf } = await import('../tools/structures.mjs'), { sameGround } = await import('../js/render/standers.js');
  const v = /** @type {any} */ (await viewOf(/** @type {any} */ (OPEN.find((q) => q.id === 'wingate')), { teams: 8 })), { was, next } = sameGround(v);
  assert.ok(Math.abs(next[500] - 3507) < 12 && Math.abs(was[3507] - 500) < 12 && Math.abs(next[3507] - 6514) < 24 && was[500] === -1, `${next[500]} ${was[3507]} ${next[3507]}`);
  v.sc.fan ??= (/** @type {number} */ m) => ({ h: 1.7, coat: '#c03030', pants: '#223', skin: '#8d5a3b', hat: null, umbrella: null, seed: m, cheer: 0 });
  const W = all(standSteps(v)), p = v.at(1030);
  let own = 0, others = 0;
  W.L.forEach((it, i) => {
    if (it.k !== 'fan' || W.A[i * 2] >= 980 || W.A[i * 2 + 1] < 980 || Math.hypot(W.X[i * 4] - p.x, W.X[i * 4 + 1] - p.y) > 40) return;
    if (Math.abs(it.s - 1030) < 60) own++; else others++;
  });
  assert.ok(own > 10 && others * 5 < own, `${own} and ${others} of other laps`);
});
