// Memory given back (js/render/buildPool.js restWorkers, corners.js): the workers a race's view is made on are let go once
// it is made, never one that still owes an answer, and started again when next wanted; and a mesh's arrays that grow keep
// every number while the ones outgrown are let go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Corners, Indices, letGo } from '../js/render/corners.js';

/** @type {any[]} */ const W = [];
const G = /** @type {any} */ (globalThis);
G.Worker = class { constructor() { this.got = []; this.off = false; W.push(this); } postMessage(/** @type {any} */ m) { this.got.push(m); } terminate() { this.off = true; } };
G.location = { search: '', href: 'http://x/' };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8 }, configurable: true });
const { cutWork, job, restWorkers, wait, warmWorkers } = await import('../js/render/buildPool.js');
const answer = (/** @type {any} */ w, /** @type {any} */ r) => w.onmessage({ data: { id: w.got.shift().id, r } });

test('the workers are let go once the view is made, each only when it owes nothing, and started again when wanted', () => {
  warmWorkers();
  assert.equal(W.length, 2);
  const a = job('parts', [1]);
  assert.equal(W[0].got.length + W[1].got.length, 1);
  const busy = W.find((w) => w.got.length), idle = W.find((w) => !w.got.length);
  restWorkers();
  assert.ok(idle.off && !busy.off, 'the one at work goes on');
  answer(busy, 'made');
  assert.ok(busy.off, 'and is let go once it has answered');
  assert.equal(wait(a).next().value, 'made');
  const b = job('parts', [2]);
  assert.equal(W.length, 3, 'a job later: a new one');
  answer(W[2], 'again'); assert.equal(wait(b).next().value, 'again');
  assert.ok(!W[2].off, 'kept till the next view is made');
  warmWorkers(); assert.equal(W.length, 4);
  restWorkers(); assert.ok(W.every((w) => w.off));
});

test('a worker has one job at a time: of those held, what is waited on goes first, then as they came; cut off, they are made here', () => {
  W.length = 0; warmWorkers();
  const names = () => W.map((w) => w.got.map((/** @type {any} */ m) => m.args[0]).join());
  const [, , c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((k) => job('parts', [k]));
  assert.deepEqual(names(), ['a', 'b'], 'the rest held');
  const g = wait(e); g.next(); // (waited on)
  answer(W[1], 'B'); assert.deepEqual(names(), ['a', 'e']);
  answer(W[1], 'E'); assert.deepEqual(names(), ['a', 'c']);
  assert.equal(g.next().value, 'E');
  restWorkers(); answer(W[0], 'A');
  assert.deepEqual(names(), ['d', 'c'], 'let go only once nothing is held');
  assert.ok(!W[0].off);
  answer(W[0], 'D'); assert.ok(W[0].off);
  answer(W[1], 'C'); assert.ok(W[1].off);
  assert.ok(c.done && d.done);
  // and what nobody wants any more isn't sent
  W.length = 0; warmWorkers();
  const L = [1, 2, 3].map((k) => job('photoBytes', [k]));
  cutWork();
  assert.ok(W.every((w) => w.off) && L.every((j) => !j.sent && !j.done));
  assert.equal(wait(L[2]).next().value, null, 'made here');
});

test('corners and indices keep every number as they grow, and end in an array of just their size', () => {
  const V = new Corners(1), I = new Indices(1), v = [], x = [];
  for (let i = 0; i < 1000; i++) {
    const c = Array.from({ length: 13 }, (_, k) => i * 13 + k + 0.5);
    V.push(.../** @type {any} */ (c)); v.push(...c);
    if (i % 3) { I.three(i, i + 1, 70000 + i); x.push(i, i + 1, 70000 + i); } else { I.two(i, 7); x.push(i, 7); }
  }
  assert.equal(I.length, x.length);
  assert.deepEqual([...V.done()], v); assert.deepEqual([...I.done()], x);
  letGo(null); // (nothing to let go of)
});
