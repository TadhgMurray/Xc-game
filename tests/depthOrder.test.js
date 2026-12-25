// What stands in the behind view, in order far to near, kept from frame to frame (render/depthOrder.js): the same as sorted
// afresh. And the fans, stakes and rope listed once a meter (chase.js alongItems): the same as listed every frame.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() { /* */ }, removeItem() { /* */ } };
const { DepthOrder } = await import('../js/render/depthOrder.js');
const { ChaseView } = await import('../js/render/chase.js');
const { SIDE } = await import('../js/render/sceneryShared.js');

/** a straight course along x, the camera on it */
const view = () => ({ gnd: {}, terrain: null, cam: { x: 0, y: 0, z: 2 }, cy_: 1, sy_: 0, cp_: 1, sp_: 0, at: (/** @type {number} */ s) => ({ x: s, y: 0 }), z: () => 0,
  laneOf: (/** @type {any} */ r) => r.l, sideTo(/** @type {any} */ a, /** @type {number} */ off) { SIDE[0] = a.x; SIDE[1] = off; } });

test('kept from frame to frame, the order is the one a sort of the whole list gives', () => {
  const v = view(), O = new DepthOrder(), D = new Float64Array(2000), still = Array.from({ length: 900 }, (_, i) => ({ k: i % 3 ? 'stake' : 'fan', kept: true, s: Math.floor(i / 2) * 1.5, d: 0.5 }));
  const run = Array.from({ length: 60 }, (_, i) => ({ k: 'runner', s: 0, r: { l: i % 5, s0: 10 + (i * 7) % 23, v: 5 + ((i * 13) % 17) / 40, _ord: undefined } }));
  let seen = 0;
  for (let f = 0; f < 900; f++) {
    const cs = f < 600 ? f * 0.1 : 300 + f * 0.7; // (and once somewhere else at once)
    v.cam.x = cs; const turn = Math.sin(f / 90) * 0.4; v.cy_ = Math.cos(turn); v.sy_ = Math.sin(turn);
    if (f === 450) { v.gnd = {}; v.z = () => 0.5; } // (the ground made again)
    for (const it of run) it.s = it.r.s0 + f * 0.1 * it.r.v / 5;
    const list = [...still.filter((it) => it.s > cs - 3 && it.s < cs + 220), { k: 'km', s: cs + 40.2 }, { k: 'tree', s: 3, d: 30 + (f % 50) }, ...run];
    // the old way: a stable sort by how far, runners within 0.35 m as they were
    const far = (/** @type {any} */ it) => { if (it.k === 'tree') return it.d; const y = it.k === 'runner' ? it.r.l : 0; return ((it.s - cs) * v.cy_ + y * v.sy_) * v.cp_ - (v.z() - 2) * v.sp_; };
    const was = new Map(run.map((it) => [it, it.r._ord ?? -1])), d = new Map(list.map((it) => [it, far(it)]));
    const got = [...list]; O.sort(/** @type {any} */ (v), /** @type {any} */ (got), D);
    assert.equal(new Set(got).size, list.length, 'each once');
    got.forEach((it, k) => { assert.equal(D[k], d.get(it), `how far (${f})`); if (it.k === 'runner') assert.equal(/** @type {any} */ (it).r._ord, k); });
    const place = new Map(list.map((it, i) => [it, i]));
    const R = got.filter((it) => it.k === 'runner');
    for (let k = 1; k < R.length; k++) { // (no two runners next to each other the wrong way around)
      const a = R[k - 1], b = R[k], dd = d.get(b) - d.get(a), oa = was.get(/** @type {any} */ (a)) ?? -1, ob = was.get(/** @type {any} */ (b)) ?? -1;
      if (oa >= 0 && ob >= 0 && Math.abs(dd) < 0.35) { assert.ok(oa < ob, `runners as they were (${f})`); seen++; }
      else assert.ok(dd < 0 || (dd === 0 && place.get(a) < place.get(b)), `far to near (${f}, ${k})`);
    }
    // (and all the rest, the very list a sort gives)
    const S = list.filter((it) => it.k !== 'runner').sort((a, b) => d.get(b) - d.get(a));
    assert.deepEqual(got.filter((it) => it.k !== 'runner').map((it) => place.get(it)), S.map((it) => place.get(it)));
  }
  assert.ok(seen > 1000, `${seen} pairs of runners side by side`);
  assert.ok(O.L.length + O.free.length < 1000, 'notes are used again');
});

test('a thing listed twice is there twice', () => {
  const v = view(), O = new DepthOrder(), D = new Float64Array(9), a = { k: 'fan', kept: true, s: 5 }, b = { k: 'fan', kept: true, s: 9 };
  for (let i = 0; i < 3; i++) { const L = /** @type {any[]} */ ([a, b, a]); O.sort(/** @type {any} */ (v), L, D); assert.deepEqual(L, [b, a, a]); }
  const L = /** @type {any[]} */ ([a, b]); O.sort(/** @type {any} */ (v), L, D); assert.deepEqual(L, [b, a]);
});

test('fans, stakes and rope listed once a meter are the ones listed every frame', () => {
  const D = 5000, lap = 2000, terr = { length: D }, v = Object.assign(Object.create(ChaseView.prototype), { glv: {}, lap, _stakeI: [], _ropeI: [], _fanI: [], scn: null, cs: 0,
    sc: { theme: {}, course: { id: 'x' }, track: { D, terr, offset: 0.3, idx: (/** @type {number} */ s) => Math.floor(s) } },
    stakeOff: () => false, fanNew(/** @type {any[]} */ L, /** @type {number} */ mm) { if (mm % 7 === 0) L.push({ k: 'fan', s: mm + 0.4 }); },
    // (the course crosses itself: at some meters the rope is across its later way)
    ropeCrosses: (/** @type {number} */ mm, /** @type {number} */ side) => (mm % 400 < 30 ? [(mm + 700) % lap, (mm + 1100.5) % lap] : side > 0 && mm % 500 < 8 ? Object.assign([3], { inside: true }) : []) });
  let same = 0, made = 0, last = null;
  for (let cs = -5; cs < D; cs += cs > 2000 && cs < 2100 ? 0.013 : 0.31) {
    v.cs = cs; const sMax = Math.min(cs + 650, D + 70);
    const L = v.alongItems(cs, sMax, [], D - 150); if (L === last) same++; else made++; last = L;
    const till = v._cutTill, A = /** @type {any[]} */ ([]); v.along(A, cs, sMax, [], D - 150); v._cutTill = till;
    assert.equal(L.length, A.length, `at ${cs}`);
    L.forEach((/** @type {any} */ it, /** @type {number} */ i) => assert.ok(it === A[i] || (it.k === 'km' && it.s === A[i].s), `at ${cs}, ${i}`));
  }
  assert.ok(same > made, `${same} times kept, ${made} listed`);
});
