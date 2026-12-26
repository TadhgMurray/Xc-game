// The sprite workers as the page sees them (js/render/spriteCrew.js), with workers of the test's own: how many, who gets an
// order, and what happens when one fails or never answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { lotSize, packLot } = await import('../js/render/spriteLot.js');

let n = 0, now = 1000;
/** a crew of its own on a machine of so many cores @param {number | undefined} cores @param {string} [search] */
async function crew(cores, search = '') {
  /** @type {any[]} */ const W = [];
  const G = /** @type {any} */ (globalThis);
  G.Worker = class { constructor() { this.got = []; this.off = false; W.push(this); } postMessage(/** @type {any[]} */ Q) { if (Q.some((m) => m.bad)) throw new Error('not cloneable'); this.sent = (this.sent ?? 0) + 1; this.got.push(...Q.filter((m) => !m.back)); } terminate() { this.off = true; } };
  G.OffscreenCanvas = class {};
  G.location = { search, href: 'http://x/' };
  Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: cores }, configurable: true });
  Date.now = () => now;
  console.warn = () => {};
  return { W, ...await import(`../js/render/spriteCrew.js?${++n}`) };
}
/** @param {any[]} L @param {number} [took] */
const lot = (L, took) => { const buf = new ArrayBuffer(lotSize(L) * 4); packLot(L, buf); return { data: { buf, took, pics: null, cols: null } }; };
const answer = (/** @type {any} */ w, k = 1) => w.onmessage(lot(w.got.splice(0, k).map((/** @type {any} */ m) => ({ id: m.id, px: Uint32Array.of(m.v) }))));
/** what was asked for is sent once whoever asked is done */
const sent = () => Promise.resolve();

test('one worker from 4 cores, two only when asked for and from 6, none below 4, where the browser does not say, or in a film', async () => {
  for (const [cores, want, search] of /** @type {[number | undefined, number, string?][]} */ ([[2, 0], [undefined, 0], [4, 1], [16, 1], [5, 1, '?twocrew=1'], [6, 2, '?twocrew=1'], [16, 2, '?twocrew=1'], [16, 0, '?noworker'], [16, 0, '?film'], [16, 1, '?film&worker']])) {
    const c = await crew(cores, search);
    assert.equal(c.W.length, 0, 'none before one is asked for');
    assert.equal(c.crewOn(), want > 0); assert.equal(c.W.length, want, `${cores} cores ${search ?? ''}`);
    assert.equal(c.crewRoom(), 96 * want);
  }
});

test('an order goes to the worker with the least to do, and each is answered once', async () => {
  const c = await crew(8, '?twocrew=1'), out = /** @type {number[]} */ ([]);
  for (let v = 0; v < 6; v++) assert.ok(c.crewMake({ v }, (/** @type {any} */ a) => out.push(a.px[0])));
  await sent();
  assert.deepEqual(c.W.map((w) => w.got.length), [3, 3]);
  answer(c.W[1], 2);
  c.crewMake({ v: 6 }, () => {}); c.crewMake({ v: 7 }, () => {});
  await sent();
  assert.deepEqual(c.W.map((w) => w.got.length), [3, 3], 'to the one that had sent two back');
  assert.deepEqual(out, [1, 3]);
});

test("what is asked for together goes in one message; one that can't be sent is given back, and the rest go", async () => {
  const c = await crew(8), out = /** @type {any[]} */ ([]), ask = (/** @type {any} */ m) => c.crewMake(m, (/** @type {any} */ a) => out.push(a && a.px[0]));
  for (let v = 0; v < 40; v++) ask({ v });
  assert.equal(c.W[0].got.length, 0, 'not one by one');
  await sent(); assert.equal(c.W[0].sent, 1); assert.equal(c.W[0].got.length, 40);
  answer(c.W[0], 40); assert.deepEqual(out, [...Array(40).keys()]);
  ask({ v: 40 }); await sent(); assert.equal(c.W[0].sent, 2); answer(c.W[0]); out.length = 0;
  ask({ v: 1 }); ask({ v: 2, bad: true }); ask({ v: 3 });
  await sent(); assert.deepEqual(out, [null]);
  answer(c.W[0], 2); assert.deepEqual(out, [null, 1, 3]);
});

test('one fails: what it had is given back and the other carries on; both fail: none, and none started again', async () => {
  const c = await crew(8, '?twocrew=1'), back = /** @type {any[]} */ ([]);
  for (let v = 0; v < 4; v++) c.crewMake({ v }, (/** @type {any} */ a) => back.push([v, a && a.px[0]]));
  await sent();
  c.W[0].onerror({ message: 'broken' });
  assert.deepEqual(back, [[0, null], [2, null]]); assert.ok(c.W[0].off && !c.W[1].off);
  assert.ok(c.crewOn()); assert.equal(c.crewRoom(), 96);
  answer(c.W[1]); assert.deepEqual(back[2], [1, 1]);
  c.crewMake({ v: 9 }, () => {}); await sent(); assert.equal(c.W[1].got.length, 2);
  c.crewMake({ v: 10 }, (/** @type {any} */ a) => back.push([10, a])); // (asked for, and not sent yet)
  c.W[1].onerror({ message: 'broken' });
  assert.deepEqual(back.slice(3), [[3, null], [10, null]]); await sent(); assert.equal(c.W[1].got.length, 2, 'nothing more to one let go');
  assert.equal(c.crewOn(), false); assert.equal(c.crewRoom(), 0); assert.equal(c.crewMake({ v: 1 }, () => {}), false);
  assert.equal(c.W.length, 2);
});

test('one that never answers is let go after 8 seconds of frames; one that is only slow, idle or in the background is not', async () => {
  const c = await crew(8, '?twocrew=1'), back = /** @type {any[]} */ ([]);
  c.crewMake({ v: 0 }, (/** @type {any} */ a) => back.push(a)); c.crewMake({ v: 1 }, () => {}); await sent();
  const frames = (/** @type {number} */ k, ms = 16) => { for (let i = 0; i < k; i++) { now += ms; c.crewLook(); } };
  now += 60000; frames(10); assert.equal(c.crewRoom(), 192, 'a minute in the background, then drawn again');
  answer(c.W[1]); frames(300); // (the second has nothing to do from here)
  assert.deepEqual(back, [null]); assert.ok(c.W[0].off); assert.equal(c.crewRoom(), 96);
  frames(2000); assert.equal(c.crewRoom(), 96, 'idle is not silent');
  c.crewMake({ v: 2 }, () => {}); c.crewMake({ v: 3 }, () => {}); await sent();
  frames(400); answer(c.W[1]); frames(400);
  assert.equal(c.crewRoom(), 96, 'slow, but it answers');
});

test('room for two frames of what a worker makes: more on a slow page, never under 96 nor over 400', async () => {
  const c = await crew(8), room = () => c.crewRoom();
  assert.deepEqual([c.roomFor(17, 0.36), c.roomFor(50, 0.25), c.roomFor(200, 0.2), c.roomFor(17, 0)], [96, 400, 400, 400]);
  c.crewOn(); assert.equal(room(), 96);
  for (let i = 0; i < 60; i++) { now += 50; c.crewLook(); } // (20 frames a second)
  const slow = room(); assert.ok(slow > 250 && slow < 300, `${slow}`);
  now += 60000; c.crewLook(); assert.equal(room(), slow, 'away for a minute: not a slow frame');
  for (let i = 0; i < 60; i++) c.W[0].onmessage(lot([{ id: 1e9 }, { id: 1e9 + 1 }], 2)); // (1 ms each)
  assert.ok(room() < 110, 'a slow worker is given less');
});
