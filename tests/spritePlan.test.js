// What a runner from behind is about to want, asked of the sprite worker in time (js/render/pixelPeople.js planNext, send):
// the way they're about to be turned, the size as they come nearer, asked for again where there was no room, and those
// with nothing to stand in for them first.
import { test } from 'node:test';
import assert from 'node:assert/strict';

/** @type {any[]} */ const got = [];
const G = /** @type {any} */ (globalThis);
G.Worker = class { postMessage(/** @type {any[]} */ Q) { got.push(...Q); } terminate() {} };
G.OffscreenCanvas = class {};
G.location = { search: '', href: 'http://x/' };
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 8 }, configurable: true });
const { PixelPeople } = await import('../js/render/pixelPeople.js');
const { turnOf } = await import('../js/render/runner.js');

const people = (timeScale = 4) => new PixelPeople(/** @type {any} */ ({ timeScale, dpr: 1, fine: 1, art: { width: 800, height: 600 } }));
/** a frame of one runner drawn: size k, true size t, angle a; what was asked for by it @param {any} pp @param {any} r @param {{ k: number, t: number, a?: number, fr?: number, bonk?: number }} o */
function draw(pp, r, { k, t, a = 0, fr = 0, bonk = 0 }) {
  pp.tick();
  const keyAt = (/** @type {number} */ at, /** @type {number} */ kk, /** @type {number} */ tn) => `b${r.id}|${kk}|${at}|${tn}`;
  pp.planNext(r, [k, fr, t, turnOf(a, t), a, bonk], keyAt, (/** @type {number} */ at, /** @type {number} */ kk) => ({ kind: 'b', k: kk, at }));
  const keys = pp.sends.map((/** @type {any} */ p) => p.key); pp.send();
  return keys;
}
const runner = (id = 1) => ({ id, phase: 0 });

test('how a runner is turned: a third each way, and not at all when small', () => {
  assert.deepEqual([-0.6, -0.2, 0, 0.2, 0.24, 2].map((a) => turnOf(a, 40) + 0), [-1, 0, 0, 0, 1, 1]);
  assert.equal(turnOf(2, 23.9), 0);
});

test('coming round a bend: asked for turned before they are, and the rest of the stride once they are', () => {
  const pp = people(), r = runner(), first = [];
  for (let i = 0, a = 0; i < 14; i++, a += 0.012) first.push(...draw(pp, r, { k: 40, t: 40, a }));
  assert.ok(turnOf(0.012 * 13, 40) === 0 && first.includes('b1|40|0|1') && first.includes('b1|40|1|1'), 'turned, while still straight');
  const s = people(), q = runner(2);
  draw(s, q, { k: 40, t: 40, a: 0 });
  assert.deepEqual(draw(s, q, { k: 40, t: 40, a: 0 }), [], 'nothing new: nothing asked');
  assert.ok(draw(s, q, { k: 40, t: 40, a: 1 }).includes('b2|40|1|1'), 'a turn all at once is planned from, too');
});

test('no room at the worker: asked for again the next frame, not taken as asked', () => {
  const pp = people(), r = runner(3);
  for (let i = 0; i < 96; i++) pp.going.add(`x${i}`);
  pp.planning = () => true; // (there was room when it was planned; others took it)
  const want = draw(pp, r, { k: 40, t: 40 });
  assert.ok(want.length && !want.some((/** @type {string} */ k) => pp.going.has(k)));
  pp.going.clear();
  assert.deepEqual(draw(pp, r, { k: 40, t: 40 }), want);
  assert.ok(want.every((/** @type {string} */ k) => pp.going.has(k)));
});

test('the worker is asked first for those with nothing to stand in', async () => {
  const pp = people(), n = got.length, spec = (/** @type {number} */ id) => ({ kind: 'b', id });
  pp.sends.push(.../** @type {any[]} */ ([
    { key: 'a', k: 90, spec: spec(1), guess: 0, held: true }, { key: 'b', k: 50, spec: spec(2), guess: 1 },
    { key: 'c', k: 20, spec: spec(3), guess: 0, held: false }, { key: 'd', k: 70, spec: { kind: 'f', id: 4 }, near: true },
    { key: 'e', k: 95, spec: spec(5), guess: 1, held: true }]));
  pp.send(); await Promise.resolve(); // (sent together, once all are asked for)
  assert.deepEqual(got.slice(n).map((m) => m.spec.id), [3, 4, 1, 2, 5]);
});

test('from behind the soonest wanted goes first, however small, then those with another to stand in', async () => {
  const pp = people(), n = got.length;
  pp.sends.push(.../** @type {any[]} */ ([{ key: 'a', k: 90, spec: { kind: 'b', id: 1 }, due: 5 }, { key: 'b', k: 20, spec: { kind: 'b', id: 2 }, due: 1 },
    { key: 'c', k: 95, spec: { kind: 'b', id: 3 }, due: 1, held: true }, { key: 'd', k: 60, spec: { kind: 'f', id: 4 }, near: true }]));
  pp.send(); await Promise.resolve();
  assert.deepEqual(got.slice(n).map((m) => m.spec.id), [2, 1, 4, 3]);
});

test("a fan's next size is asked for the frame after they first are seen, not only once they have changed size", () => {
  const pp = people(), sp = { seed: 5, h: 1.8, cheer: 0 }, q = { k: 20, at: 0, cold: false, key: '', z: 0, no: -2, last: 0, dir: 0, code: -1, touched: -1 };
  const asked = (/** @type {number} */ t) => {
    pp.tick(); pp.sends.length = 0; pp.planFan(/** @type {any} */ (sp), q, 0, t);
    return pp.sends.map((/** @type {any} */ p) => p.k);
  };
  assert.deepEqual(asked(20), [], 'which way they go is not known yet');
  const next = asked(20.2); assert.ok(next.length && next.every((k) => k > 20), 'nearer: bigger');
  assert.deepEqual(asked(20.4), [], 'once');
});

test('a runner whose own sprite is late: one of theirs made already, theirs shrunk, or a teammate\'s, never blown up; and their next ones asked for', () => {
  const look = { height: 1.75, skin: '#855', hair: '#222', hairStyle: 'short', shoes: '#fff' }, team = { colors: ['#c00', '#fff'] };
  const who = (/** @type {string} */ id, t = team) => /** @type {any} */ ({ id, phase: 0, team: t, ath: { id, look }, isPlayer: false });
  /** @type {any[]} */ const put = [];
  const pp = /** @type {any} */ (people()), ctx = /** @type {any} */ ({}), px = 1.75;
  pp.put = (/** @type {any} */ _c, /** @type {any} */ s) => { put.push(s); };
  pp.sprite = (/** @type {number[]} */ _b, /** @type {any} */ _d, /** @type {any} */ _o, /** @type {string} */ key) => { pp.ahead.delete(key); return { key, size: 1 }; };
  const spent = () => { pp.tick(); pp.n = 9; pp.bt = 99; put.length = 0; pp.sends.length = 0; };
  const a = who('a'), b = who('b'), c = who('c', { colors: ['#00c', '#ff0'] });
  spent();
  assert.equal(pp.back(ctx, c, 0, 0, 40 / px, {}), false, 'nothing at all to show: drawn as before');
  assert.ok(pp.sends.length > 1, 'and the rest of their stride is on order, not this pose only');
  // (one of c's comes back, for a pose gone by)
  const late = pp.sends.find((/** @type {any} */ p) => p.key !== pp.sends[0].key);
  pp.ahead.set(late.key, { px: [], pp: [], at: 0 });
  spent();
  assert.ok(pp.back(ctx, c, 0, 0, 40 / px, {}) && put[0].key === late.key, 'theirs, a step off in the stride');
  // (a drawn big; then small, with no time to make another)
  pp.tick(); pp.n = 0;
  assert.ok(pp.back(ctx, a, 0, 0, 90 / px, {}));
  const big = put.at(-1);
  spent();
  assert.ok(pp.back(ctx, a, 0, 0, 40 / px, {}) && put[0] === big, 'their own, shrunk');
  spent();
  assert.ok(pp.back(ctx, b, 0, 0, 45 / px, {}) && put[0].k > 45 / px, 'a teammate\'s, shrunk');
  spent();
  assert.equal(pp.back(ctx, who('d'), 0, 0, 300 / px, {}), false, 'but none blown up past 1.6 times');
});

test("a fan about to come into view: the very picture they'll be drawn with, asked for once, and again only if there was no room", () => {
  const pp = /** @type {any} */ (people(32)), sp = /** @type {any} */ ({ seed: 9, h: 1.8, cheer: 0.9, coat: '#a00', hat: null, umbrella: null });
  pp.tick(); pp.fanSoon(sp, 20.5, 3, 3);
  const want = pp.sends.map((/** @type {any} */ p) => p.key), k = pp.sends[0].k;
  pp.sends.length = 0; pp.fanSoon(sp, 20.5, 3, 3);
  assert.deepEqual([want.length, pp.sends.length], [1, 0]);
  // (then they are seen: that picture and no other is looked for)
  /** @type {any[]} */ const drawn = [];
  pp.cache.set(want[0], { k, size: 1 }); pp.put = (/** @type {any} */ _c, /** @type {any} */ s) => { drawn.push(s); };
  pp.sprite = () => { throw new Error('made on the page'); };
  assert.ok(pp.fan({}, 0, 0, 20.5, sp, 3, { cold: false }) && drawn[0] === pp.cache.get(want[0]));
  // (just short of the next size: that one too, after the sure one)
  let s = 20.5; while (pp.fanBand(s) === k) s *= 1.002;
  pp.sends.length = 0; pp.cache.clear(); pp.fanSoon(sp, s / 1.01, 3, 3);
  assert.deepEqual(pp.sends.map((/** @type {any} */ p) => [p.k > k, p.due]), [[false, 3], [true, 5]]);
  // (no room: not taken as asked)
  const full = /** @type {any} */ (people(32)); for (let i = 0; i < 500; i++) full.going.add(`x${i}`);
  full.tick(); full.fanSoon(sp, 20.5, 3, 3); assert.equal(full.sends.length, 0);
  full.going.clear(); full.fanSoon(sp, 20.5, 3, 3); assert.equal(full.sends.length, 1);
  full.sends.length = 0; full.fanSoon({ ...sp, seed: 10, sign: true }, 20.5, 3, 3); assert.equal(full.sends.length, 0, "the man with the sign is the page's");
});

test('fans are looked for where the lens will be, and it and the runner it follows are put back', async () => {
  const { ChaseView } = await import('../js/render/chase.js'), f = { s: 100 };
  /** @type {any[]} */ const at = [];
  const v = /** @type {any} */ ({ _fanS: null, cs: 92, cam: 'now', sc: { time: 0, timeScale: 32, opts: {}, W: 800, H: 600, insetBottom: 0, track: { D: 8000, features: [] }, course: {}, pp: { frameNo: 1, toWorker: () => true } },
    setCamera(/** @type {number} */ dt) { at.push([f.s, dt]); this.cs = f.s - 8; this.cam = 'then'; }, lens() {}, fanOf: () => null,
    scn: { fansAhead(/** @type {number} */ cs, /** @type {number} */ to, /** @type {number} */ due) { at.push([cs, to, due]); } } });
  v.asIf = ChaseView.prototype.asIf;
  const go = () => { at.length = 0; ChaseView.prototype.fansAhead.call(v, f, 0.02); return at.slice(); };
  assert.deepEqual(go(), [], 'how fast it goes is not known yet');
  f.s = 106; assert.deepEqual(go(), [[124, 0.06], [116, 766, 3]]);
  assert.deepEqual([f.s, v.cs, v.cam], [106, 92, 'now']);
  f.s = 106.4; assert.deepEqual(go(), [], 'slowly: not looked for');
});

test('at speed, one so near the next size or pose that it may be that one: both are asked for, the likelier first', () => {
  const pp = people(8), r = runner(9), q = /** @type {any[]} */ ([]);
  const plan = pp.plan.bind(pp); pp.plan = (/** @type {any} */ p) => { q.push(p); plan(p); };
  for (let i = 0; i < 6; i++) { r.phase = 0.2 + i * 0.5; q.length = 0; draw(pp, r, { k: 40, t: 40 }); } // (a pose is 0.785)
  const near = q.filter((p) => p.due > 4), sure = q.filter((p) => p.due <= 4);
  assert.ok(near.every((p) => !sure.some((o) => o.key === p.key)));
  const poses = (/** @type {number} */ phase) => { const p1 = people(8), r1 = runner(10); for (let i = 0; i < 6; i++) { r1.phase = phase - (5 - i) * 0.5; draw(p1, r1, { k: 40, t: 40 }); } return new Set([...p1.going].map((k) => k.split('|')[2])); };
  assert.ok(poses(Math.PI / 4 * 5 - 0.5 - 0.01).has('5') && poses(Math.PI / 4 * 5 - 0.5 - 0.01).has('4'), 'a hair short of pose 5 a frame on: 4, and 5');
});

test('one coming into the picture is asked for as they will be then', () => {
  const r = /** @type {any} */ ({ phase: 1, ath: { id: 'z', look: { hairStyle: 'cap', height: 1.8 } }, team: { colors: ['#111111', '#222222'], id: 't' } });
  const s = people(8), L = [{ j: 1, k: 100, turn: 1 }, { j: 2, k: 90, turn: 1 }, { j: 3, k: 80, turn: 0 }]; s.tick();
  s.soon(r, {}, 0.5, L, 2);
  assert.deepEqual(s.sends.map((/** @type {any} */ p) => [p.back.at, p.back.tn, p.due]), [[1, 1, 1], [2, 1, 2]]);
  s.sends.length = 0; s.soon(r, {}, -3, L, 2); assert.equal(s.sends.length, 0, 'a jump of the stride: not known');
});

test('with no worker, nothing is asked for beyond what a runner in the picture will surely want', () => {
  const pp = people(8), r = runner(11), q = /** @type {any[]} */ ([]); pp.toWorker = () => false; pp.planning = () => true; pp.plan = (/** @type {any} */ p) => { q.push(p); };
  // (from the second frame on: how fast the stride goes isn't known in the first)
  for (let i = 0; i < 6; i++) { r.phase = 0.2 + i * 0.5; if (i < 2) q.length = 0; draw(pp, r, { k: 40, t: 40 }); }
  assert.ok(q.length > 0); assert.ok(q.every((p) => !(p.due > 4)));
  q.length = 0; pp.soon(/** @type {any} */ ({ phase: 1, ath: { id: 'z', look: { hairStyle: 'cap', height: 1.8 } }, team: { colors: ['#111111', '#222222'], id: 't' } }), {}, 0.5, [{ j: 1, k: 100, turn: 1 }], 1);
  assert.equal(q.length, 0);
});
