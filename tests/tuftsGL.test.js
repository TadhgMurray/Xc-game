// The tufts as the graphics card is sent them (tuftsGL.js, chaseScenery.js tuftsTo) are the ones the canvas draws (tufts()): the
// same ones at every distance, each blade where and as it was. The card is a stand-in that writes down what it is told.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChaseScenery, tuftList, tuftOrder, tuftsSeen } from '../js/render/chaseScenery.js';
import { THING, TuftsGL } from '../js/render/tuftsGL.js';

const TUFT = 15;
/** a row of n tufts, all kinds @param {number} n @param {number} seed @returns {any} */
function rowOf(n, seed) {
  let r = seed; const R = () => (r = (r * 48271) % 2147483647) / 2147483647;
  /** @type {number[]} */ const V = [], B = [];
  for (let q = 0; q < n; q++) {
    const kind = q % 9, nb = kind < 4 ? 3 + (q % 4) : 0, b0 = B.length;
    for (let j = 0; j < nb; j++) B.push(R() - 0.5, R() - 0.5, 0.75 + R() * 0.25);
    if (kind >= 4 && kind < 7) B.push(R() - 0.5, R() - 0.5);
    V.push(q % 7 === 0 ? -1 : R(), q % 3 ? R() * 150 : 0, 5000 + R() * 9, 3000 + R() * 9, 40 + R(), kind, 0.05 + R() * 0.4, 0.8 + R() * 0.4, 0, 0, q % 3, 40, 0, b0, nb);
  }
  return { m: 1, gen: seed, V, B, n, nb: 0, L: [], at: NaN, keep: 0, nextK: 0, nextKeep: 0 };
}
const sorted = () => ({ gen: 0, K: [], N: [], order: [], n: 0, flat: 0, scrub: false, x: 0, y: 0, z: 0 });

test('the first so many of a row are the tufts the canvas would draw, however near it is', () => {
  for (const Q of [30, 45]) {
    const T = rowOf(300, 11 + Q), /** @type {any} */ S = sorted();
    tuftOrder(T, S, Q);
    for (let k = 1.3; k < 220; k *= 1.013) {
      const lo = S.K.filter((/** @type {number} */ x) => x <= k).length, keep = Math.max(0, Math.min(1, (k - 4) / Q));
      assert.deepEqual(S.order.slice(0, lo).sort((/** @type {number} */ a, /** @type {number} */ b) => a - b), tuftsSeen(T, k, keep), `seen ${k} big`);
    }
  }
});

test('those first seen at the same size stay in the order they were made', () => {
  for (const n of [0, 1, 300, 1200]) {
    const T = rowOf(n, 7), /** @type {any} */ S = sorted();
    for (let o = 0; o < n * TUFT; o += TUFT) { T.V[o + 1] = Math.round(T.V[o + 1] / 40) * 40; if (T.V[o] > 0) T.V[o] = Math.round(T.V[o] * 5) / 5; }
    const at = (/** @type {number} */ o) => (T.V[o] < 0 ? T.V[o + 1] : Math.max(T.V[o + 1], 4 + 45 * T.V[o]));
    tuftOrder(T, S, 45);
    const want = Array.from({ length: n }, (_, i) => i * TUFT).sort((a, b) => at(a) - at(b));
    assert.deepEqual(S.order, want); assert.deepEqual(S.K, want.map(at));
  }
});

test('each blade is sent where it stands, as tall and leaning as the canvas has it', () => {
  const T = rowOf(120, 5), /** @type {any} */ S = sorted();
  tuftOrder(T, S, 45);
  const A = new Float32Array(S.n * THING), { V, B } = T;
  assert.equal(tuftList(T, S, A), S.n);
  let w = 0;
  const near = (/** @type {number} */ a, /** @type {number} */ b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} for ${b}`);
  S.order.forEach((/** @type {number} */ o, /** @type {number} */ i) => {
    const blades = V[o + 5] < 4 ? V[o + 14] : 1, H = V[o + 6] * V[o + 7];
    for (let j = 0; j < blades; j++, w += THING) {
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(A[w + c] + [S.x, S.y, S.z][c] - V[o + 2 + c]) < 1e-4);
      assert.deepEqual([A[w + 8], A[w + 9], A[w + 10]], [o / TUFT, V[o + 5], V[o + 10]]);
      if (V[o + 5] >= 4) continue;
      const e = V[o + 13] + j * 3;
      near(A[w + 4], (j - blades / 2) * 0.012 * V[o + 7]); near(A[w + 5], B[e] * H * 0.7 + B[e + 1] * H * 0.3); near(A[w + 6], H); near(A[w + 7], H * B[e + 2]);
    }
    assert.equal(S.N[i], w / THING);
  });
});

/** a stand-in for a WebGL2 context: every call answers */
const card = () => new Proxy({}, { get: (_, k) => (k === 'getExtension' ? () => null : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) });

test('a row with more than there is room for: the list made longer, and every row of the frame sent again', () => {
  const G = new TuftsGL(/** @type {any} */ (card())), /** @type {any} */ s = Object.create(ChaseScenery.prototype);
  const rows = Array.from({ length: 256 }, (_, m) => Object.assign(rowOf(m === 40 ? 700 : 60, m + 3), { m, gen: m + 1 }));
  s.cv = { cs: 2, cam: { x: 5000, y: 3000, z: 42 }, tall: [], hw: () => 3 }; s.th = { dry: true };
  s.sc = { track: { D: 1000, idx: (/** @type {number} */ m) => m, terr: new Array(1001).fill('grass') } };
  s.rowBasis = (/** @type {number} */ m) => ({ k: 300 / (m + 1), vy: 20 });
  s.tuftRow = (/** @type {number} */ m) => rows[m];
  const L0 = G.L;
  s.tuftsTo(G, () => 400);
  assert.ok(G.L > L0, 'longer');
  assert.equal(G.n, 82, 'each row once');
  for (let m = 0; m < 82; m++) assert.ok(G.has(m, m + 1), `row ${m} is up`);
  for (let i = 0; i < G.n; i++) assert.equal(G.first[i] % (G.L * 256 * 6), 0);
  const { L } = G; s.tuftsTo(G, () => 400);
  assert.equal(G.L, L); assert.equal(G.n, 82);
});

test('a tuft hidden stays so until it is shown again, and not in the row that comes after', () => {
  const G = new TuftsGL(/** @type {any} */ (card()));
  G.put(5, 1, 3); assert.equal(G.hides(5), false);
  G.hide(5, 2, true); G.hide(5, 2, true); assert.equal(G.hides(5), true);
  G.hide(5, 2, false); assert.equal(G.hides(5), false);
  G.hide(5, 1, true); G.put(5 + 128, 2, 3);
  assert.equal(G.hides(5 + 128), false); assert.equal(G.hid.reduce((a, b) => a + b, 0), 0);
  G.hide(5, 5000, true); assert.equal(G.hides(5), false);
});

test('rows are made ready ahead of the lens, before the gun and as they go by, each once and none in the place of one in view', () => {
  const G = new TuftsGL(/** @type {any} */ (card())), /** @type {any} */ s = Object.create(ChaseScenery.prototype), R = new Array(256), /** @type {number[]} */ made = [];
  s.cv = { cs: 2, cam: { x: 5000, y: 3000, z: 42 }, tall: [], hw: () => 3 }; s.th = { dry: true }; s._rows = { on: [], R };
  s.sc = { race: { t: 0 }, track: { D: 1000, idx: (/** @type {number} */ m) => m, terr: new Array(1001).fill('grass') } };
  s.rowBasis = (/** @type {number} */ m) => ({ k: 300 / (Math.abs(m - s.cv.cs) + 1), vy: 20 });
  s.tuftRow = (/** @type {number} */ m) => {
    if (R[m & 255]?.m === m) return R[m & 255];
    made.push(m); return (R[m & 255] = { ...rowOf(20, m + 3), m, gen: made.length });
  };
  const ready = (/** @type {number} */ m0) => { for (let i = 0; i < 400; i++) s.tuftsTo(G, () => 400); for (let m = m0; m < m0 + 250; m++) assert.equal(R[m & 255].m, m); };
  ready(0);
  s.sc.race.t = 1;
  for (const m of [30, 60, 160]) { s.cv.cs = m + 2; const n = made.length; s.tuftsTo(G, () => 400); assert.ok(made.slice(n).every((x) => x >= m + 82), 'those in view were ready'); ready(m); }
  assert.equal(new Set(made).size, made.length);
  s.cv.cs = 602; ready(600); s.cv.cs = 12; ready(10); // (the lens somewhere else)
});

test('rows to come go up a few a frame, so a late frame finds those it needs already there', () => {
  const G = new TuftsGL(/** @type {any} */ (card())), /** @type {any} */ s = Object.create(ChaseScenery.prototype), R = new Array(256);
  s.cv = { cs: 2, cam: { x: 5000, y: 3000, z: 42 }, tall: [], hw: () => 3 }; s.th = { dry: true }; s._rows = { on: [], R };
  s.sc = { race: { t: 0 }, track: { D: 1000, idx: (/** @type {number} */ m) => m, terr: new Array(1001).fill('grass') } };
  s.rowBasis = (/** @type {number} */ m) => ({ k: 300 / (Math.abs(m - s.cv.cs) + 1), vy: 20 });
  s.tuftRow = (/** @type {number} */ m) => (R[m & 255]?.m === m ? R[m & 255] : (R[m & 255] = { ...rowOf(20, m + 3), m, gen: m + 1 }));
  for (let i = 0; i < 400; i++) s.tuftsTo(G, () => 400);
  for (let m = 0; m < 128; m++) assert.ok(G.has(m, m + 1), `row ${m} there before the gun`);
  s.cv.cs = 42; s.tuftsTo(G, () => 400); // (40 m on in one frame)
  assert.ok(G.sent <= 6, `${G.sent} rows sent in it`);
  for (let i = 0; i < 20; i++) { s.tuftsTo(G, () => 400); assert.ok(G.sent <= 6); }
  for (let m = 40; m < 168; m++) assert.ok(G.has(m, m + 1), `row ${m} there`);
  s.tuftsTo(G, () => 400); assert.equal(G.sent, 0, 'each once');
});

test('of the tufts hidden, the rows changed go up and no more than a few others, all of them right', () => {
  const up = new Uint8Array(1024 * 128); let sent = 0;
  const gl = new Proxy(card(), { get: (g, k) => (k === 'RED_INTEGER' ? 77 : k !== 'texSubImage2D' ? g[k] : (/** @type {any[]} */ ...a) => {
    if (a[6] !== 77) return;
    assert.ok(a[2] === 0 && a[4] === 1024); sent += a[5]; up.set(a[8].subarray(a[9], a[9] + 1024 * a[5]), a[3] * 1024);
  }) });
  const G = new TuftsGL(/** @type {any} */ (gl)), lens = { cx: 0, cyS: 0, F: 1, cy_: 1, sy_: 0, cp_: 1, sp_: 0 };
  let r = 9; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  for (let f = 0; f < 300; f++) {
    G.begin(); sent = 0; const on = new Set();
    // (rows on both sides of the last one, as when those in view go around past it)
    for (let i = 0; i < 6; i++) { const m = 120 + Math.floor(rnd() * 20); on.add(m & 127); G.hide(m, Math.floor(rnd() * 200), rnd() < 0.6); }
    if (f % 9 === 0) { G.put(125, f, 0); on.add(125); }
    G.row(120, 1, 0, 0, 0, 0, new Float64Array(3)); G.masks(lens, { w: 8, h: 8, dpr: 1, W: 8 });
    assert.deepEqual(up, G.hid, `frame ${f}`); assert.ok(sent <= on.size * 4, `${sent} rows for ${on.size}`);
  }
});
