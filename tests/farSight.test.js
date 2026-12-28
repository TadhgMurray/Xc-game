// What the behind view shows far off (standers.js, farFans.js, grassGL.js): everybody by the course there from the moment they are in
// sight, small ones by the graphics card from the same pictures the page's own are made of.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { farSteps, standSteps } from '../js/render/standers.js';
import { bakeSteps, blocksTo } from '../js/render/farFans.js';
import { hexInt } from '../js/util.js';
import { pieces } from '../js/render/buildJobs.js';
import { GroundGL } from '../js/render/chaseGL.js';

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
    assert.ok(W.X.every(Number.isFinite)); all(farSteps(W)); assert.ok((W.far?.n ?? 0) >= fans.length);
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
  const v = /** @type {any} */ (await viewOf(/** @type {any} */ (OPEN.find((q) => q.id === 'wingate')), { teams: 8 })), { was, next } = all(sameGround(v));
  assert.ok(Math.abs(next[500] - 3507) < 12 && Math.abs(was[3507] - 500) < 12 && Math.abs(next[3507] - 6514) < 24 && was[500] === -1, `${next[500]} ${was[3507]} ${next[3507]}`);
  v.sc.fan ??= (/** @type {number} */ m) => ({ h: 1.7, coat: '#c03030', pants: '#223', skin: '#8d5a3b', hat: null, umbrella: null, seed: m, cheer: 0 });
  const W = all(standSteps(v)), p = v.at(3140);
  let own = 0, others = 0;
  W.L.forEach((it, i) => {
    if (it.k !== 'fan' || W.A[i * 2] >= 3090 || W.A[i * 2 + 1] < 3090 || Math.hypot(W.X[i * 4] - p.x, W.X[i * 4 + 1] - p.y) > 40) return;
    if (Math.abs(it.s - 3140) < 60) own++; else others++;
  });
  assert.ok(own > 10 && others * 5 < own, `${own} and ${others} of other laps`);
});

test('a stand\'s faces are left out only where every one of them looks away from the lens, or is a bar gone too close to the next', () => {
  // (two hundred boxes turned every way, some of them bars with a gap)
  const V = [], I = [], rnd = (() => { let s = 7; return () => (s = (s * 48271) % 2147483647) / 2147483647; })();
  for (let b = 0; b < 200; b++) {
    const a = rnd() * 6.3, c = [rnd() * 60, rnd() * 60, rnd() * 8], gap = b % 3 ? 0 : 0.2 + rnd() * 2, h = [1, 0.4, 0.2];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const o = V.length / 13, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) => { const p = [0, 0, 0]; p[ax] = s * h[ax]; p[(ax + 1) % 3] = u * h[(ax + 1) % 3] * s; p[(ax + 2) % 3] = w * h[(ax + 2) % 3]; return p; });
      for (const [x, y, z] of q) V.push(c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), c[2] + z, 0, 0, 0, 0, 0, z, gap, 0, 0, 1);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const v = Float32Array.from(V), was = pieces(v, Uint32Array.from(I), 3, true), r = pieces(v, Uint32Array.from(I), 3, true, null, true), F = /** @type {Float32Array} */ (r.F);
  const tris = (/** @type {Uint32Array} */ J) => Array.from({ length: J.length / 3 }, (_, i) => J.slice(i * 3, i * 3 + 3).join()).sort();
  assert.deepEqual(tris(r.I), tris(was.I), 'all there still'); assert.equal(was.F, null); assert.equal(F.length, (r.P.length / 8) * 5);
  let cut = 0, all = 0;
  for (let k = 0; k < 40; k++) {
    const an = rnd() * 6.3, d = 40 + rnd() * 300, cam = { x: 30 + Math.cos(an) * d, y: 30 + Math.sin(an) * d, z: rnd() * 30 }, g = { v: { cam, cy_: -Math.cos(an), sy_: -Math.sin(an), F: 280 }, dpr: 1 };
    for (let i = 0; i < r.P.length; i += 8) {
      all++;
      if (!GroundGL.prototype.away.call(/** @type {any} */ (g), r.P, i, F)) continue;
      cut++;
      for (let t = r.P[i]; t < r.P[i] + r.P[i + 1]; t += 3) {
        const [p, q, w] = [0, 1, 2].map((e) => V.slice(r.I[t + e] * 13, r.I[t + e] * 13 + 10)), u = [0, 1, 2].map((e) => q[e] - p[e]), n = [0, 1, 2].map((e) => w[e] - p[e]);
        const see = (u[1] * n[2] - u[2] * n[1]) * (cam.x - p[0]) + (u[2] * n[0] - u[0] * n[2]) * (cam.y - p[1]) + (u[0] * n[1] - u[1] * n[0]) * (cam.z - p[2]);
        const gone = [p, q, w].every((c) => c[9] > 0 && c[9] * 280 < 4 * ((c[0] - cam.x) * g.v.cy_ + (c[1] - cam.y) * g.v.sy_));
        assert.ok(see < 0 || gone, 'nothing that shows is left out');
      }
    }
  }
  assert.ok(cut > all * 0.3, `${cut} of ${all}`);
});
