// The buildings behind the course in the side view (sideBuilt.js, sidePaint.js): the behind view's own faces, seen square on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Solids } from '../js/render/solids.js';
import { bldSolids } from '../js/render/chaseRoads.js';
import { acrossFrom, alike, bank, clearOf, paintSide, shows, tiltOf, treesBefore, unlike } from '../js/render/sidePaint.js';
import { builtOf, farBuildings, farScale, fieldBuildings, inPlace } from '../js/render/sideBuilt.js';
import { pxBank } from '../js/render/pixelGround.js';
import { TALL, across, drawLetters, fitting, lettersOf, plain, wordsOf } from '../js/render/pixelLetters.js';

/** a course along x, so its far side is toward y below 0 */ const F = { x: 0, y: 0, tx: 1, ty: 0, edge: 2 };
/** @param {import('../js/render/solids.js').Face[]} faces @param {object} [o] */
function paint(faces, o) {
  const g = paintSide(faces, F, { k: 8, z: 0, l: 20, tilt: 0, deep: 0, fine: true, air: [200, 210, 220], haze: 0, ...o });
  for (;;) { const r = g.next(); if (r.done) return /** @type {import('../js/render/sidePaint.js').Pic} */ (r.value); }
}
/** a pixel's color, u m along the course and h up @param {import('../js/render/sidePaint.js').Pic} p @param {number} u @param {number} h */
const at = (p, u, h) => { const v = p.px[(p.oy - 1 - Math.floor(h * 8)) * p.w + p.ox + Math.floor(u * 8)]; return [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24]; };
/** @param {number[]} c @returns {boolean} */ const red = (c) => c[3] > 0 && c[0] > 2 * c[1];
/** @param {number[]} c @returns {boolean} */ const blue = (c) => c[3] > 0 && c[2] > 2 * c[0];

test('a building shows the wall toward the course, with what is on it, and hides what is behind', () => {
  const S = new Solids(); S.begin('house', 'one');
  S.prism([[0, -26], [10, -26], [10, -20], [0, -20]], -0.5, 5, '#c02020');
  S.face([[2, -19.95, 1], [4, -19.95, 1], [4, -19.95, 3], [2, -19.95, 3]].reverse().map((p) => /** @type {any} */ (p)), '#2020c0'); // a window toward the course
  S.face([[6, -26.05, 1], [8, -26.05, 1], [8, -26.05, 3], [6, -26.05, 3]].map((p) => /** @type {any} */ (p)), '#2020c0'); // and one at its back
  S.prism([[8, -40], [14, -40], [14, -34], [8, -34]], 0, 8, '#2020c0'); // another, behind it
  // (whichever way the window was wound, one of the two is seen)
  const faces = S.list[0].faces, win = faces.find((f) => f.decal && f.p[0][1] > -20);
  if (win && win.n[1] < 0) { win.p.reverse(); win.n = [0, 1, 0]; }
  for (const list of [faces, [...faces].reverse()]) {
    const p = paint(list);
    assert.ok(red(at(p, 1, 2)), 'its wall'); assert.ok(blue(at(p, 3, 2)), 'its window'); assert.ok(red(at(p, 7, 2)), 'not the back one');
    assert.ok(red(at(p, 9, 4)), 'nearer than the other'); assert.ok(blue(at(p, 9, 7)), 'which shows over it'); assert.ok(blue(at(p, 12, 3)));
    assert.equal(at(p, 3, 6)[3], 0, 'and nothing where there is nothing');
  }
  assert.ok(at(paint(faces, { haze: 0.5 }), 1, 2)[2] > at(paint(faces), 1, 2)[2] + 60, 'paler far off');
});

test('a house of the map has its windows, its door and its roof', () => {
  const p = paint(bldSolids([[6, 0, -30, 12, -30, 12, -20, 0, -20]], () => 0)[0].faces), C = new Set(p.px.filter((v) => v >>> 24));
  assert.ok(p.h > 5.5 * 8 && p.h < 7.5 * 8, `${p.h}`);
  assert.ok(C.size >= 4, `${C.size} colors`);
});

test('where the course is straight across from a place, on its far side only', () => {
  // out 200 m, a turn, and back 60 m to the left of that
  const way = [];
  for (let m = 0; m <= 200; m += 4) way.push({ m, x: m, y: 0, tx: 1, ty: 0 });
  for (let m = 0; m <= 200; m += 4) way.push({ m: 264 + m, x: 200 - m, y: 60, tx: -1, ty: 0 });
  assert.deepEqual(acrossFrom(way, 101, -30).map((q) => [Math.round(q.m), q.d]), [[101, 30]]);
  assert.deepEqual(acrossFrom(way, 101, 90).map((q) => [Math.round(q.m), q.d]), [[363, 30]]);
  assert.deepEqual(acrossFrom(way, 101, 30), [], 'between the two, on the near side of both');
  assert.equal(Math.round(acrossFrom(way, -40, -30)[0].m), -40, 'and behind the start');
  assert.equal(acrossFrom(way, -140, -30).length, 0);
});

test('the farther off, the smaller', () => {
  assert.ok(farScale(20) > farScale(80) && farScale(80) > farScale(300));
});

test('what stands near is before the drawn tree line, and one tall enough is seen from far off', () => {
  const ppm = 34;
  assert.equal(shows(30, 6, ppm, false, false), 'before');
  assert.equal(shows(100, 8, ppm, false, true), 'before', 'the trees in front of it are known, and are painted there');
  assert.equal(shows(100, 8, ppm, false, false), 'behind', 'where they are not, it is behind the drawn ones');
  assert.equal(shows(100, 8, ppm, true, false), 'before', 'a landmark, wherever');
  assert.equal(shows(160, 8, ppm, false, true), 'behind');
  assert.equal(shows(240, 10, ppm, false, true), null, 'a house past where one is told from another');
  assert.equal(shows(240, 49, ppm, false, true), 'behind', 'and a tower as far off');
  assert.equal(shows(900, 300, ppm, true, true), null);
  assert.equal(shows(180, 3, ppm, false, true), null, 'lower than the trees');
});

test('a deep flat roof is an edge from the ground, and a house shows its roof', () => {
  const t = stood(), big = stood({ tall: 8, foot: [[[0, -28], [150, -28], [150, -228], [0, -228]]] });
  assert.equal(tiltOf(t, true), 0.1); assert.equal(tiltOf(t, false), 0.22);
  assert.ok(tiltOf(big, true) * 200 < 0.3 * big.tall, 'no more of it than a quarter of the building');
});

test('a building passed again on the next lap is the one picture', () => {
  assert.ok(alike(stood({ s: 100 }), stood({ s: 1700 })));
  assert.ok(!alike(stood(), stood({ l: 34 })), 'from farther off it is smaller');
  assert.ok(!alike(stood(), stood({ F: { ...F, tx: Math.cos(0.1), ty: Math.sin(0.1) } })), 'and from another side it is another');
});

test('one ready with the race on comes in once it is out of the picture', () => {
  const v = { ready: true }, sc = /** @type {any} */ ({ chase: v, track: {}, course: {}, basePpm: 10, dpr: 1, H: 600, W: 400, insetBottom: 0, camS: 100, sx: (/** @type {number} */ s) => 200 + (s - sc.camS) * 10 });
  const B = /** @type {import('../js/render/sideBuilt.js').Built} */ (builtOf(sc)), t = { name: '', s: 100, l: 12, a: -5, b: 5, tall: 6, up: 6, F, foot: [], before: true, mark: false, faces: () => [], z: 0, cv: /** @type {any} */ ({}), k: 8, ox: 0, oy: 0, wait: true };
  B.list = [t];
  assert.equal(fieldBuildings(sc).length, 0, 'in the picture: not yet');
  sc.camS = 160; assert.equal(fieldBuildings(sc).length, 0);
  sc.camS = 100; assert.equal(fieldBuildings(sc).length, 1);
  t.name = 'balloon'; assert.equal(inPlace(sc, 'balloon'), false); B.real = true; assert.equal(inPlace(sc, 'balloon'), true, 'and is not drawn a second time as a landmark'); assert.equal(inPlace(sc, 'mill'), false);
  assert.equal(builtOf(/** @type {any} */ ({ ...sc, chase: { ready: false } })), null);
});

/** a building 20 m long, its front 30 m off (y -28) @param {object} [o] @returns {import('../js/render/sideBuilt.js').Stood} */
const stood = (o) => ({ name: '', s: 0, l: 30, a: 0, b: 20, tall: 6, up: 6, F, foot: [[[0, -28], [20, -28], [20, -40], [0, -40]]], before: true, mark: false, faces: () => [], z: 0, cv: /** @type {any} */ ({}), k: 8, ox: 0, oy: 0, wait: false, ...o });

test('on a slope a building stands on its ground, and the bank cuts no window in two', () => {
  const t = stood(), land = (/** @type {number} */ x) => x * 0.2, own = bank(t, land, 0.3);
  assert.ok(Math.abs(t.z) < 0.05, 'its foot at the lowest of its front');
  for (const f of own) for (const q of [f.p[2], f.p[3]]) assert.ok(q[0] < 0 || q[0] > 20 ? q[2] < Math.max(0, land(q[0])) + 0.01 : Math.abs(q[2] - land(q[0])) < 0.01, 'and the land up to its wall all along');
  const ends = own.flatMap((f) => f.p.map((q) => q[0])); assert.ok(Math.min(...ends) < -8 && Math.max(...ends) > 28, 'and on past both its ends, lower and lower'); assert.ok(own[0].p[3][2] < 0.01 && own[own.length - 1].p[2][2] < 0.8);
  assert.ok(bank(t, (x) => (x > 9 && x < 12 ? 5 : 1), 0.3).every((f) => f.p[2][2] < 1.01), 'but no spike of it');
  assert.ok(bank(t, (x) => (x > 9 && x < 11 ? 0 : 1), 0.3).filter((f) => f.p[3][0] > 0 && f.p[2][0] < 20).every((f) => f.p[2][2] > 0.99), 'and no slit'); assert.ok(Math.abs(t.z) < 0.01);
  const S = new Solids(); S.begin('house', 'one'); S.prism([[0, -40], [20, -40], [20, -28], [0, -28]], -0.5, 6, '#c02020');
  const window = (/** @type {number} */ x, /** @type {number} */ z) => S.face([[x, -27.95, z], [x, -27.95, z + 1.2], [x + 2, -27.95, z + 1.2], [x + 2, -27.95, z]].map((p) => /** @type {any} */ (p)), '#2020c0');
  window(1, 1); window(9, 1.5); window(9, 4.4); window(16, 4.4);
  const all = S.list[0].faces, left = clearOf(all, own, t, 0);
  assert.deepEqual(left.filter((f) => f.decal).map((f) => [Math.min(...f.p.map((q) => q[0])), f.p[0][2]]), [[1, 1], [9, 4.4], [16, 4.4]]);
  assert.equal(left.length, all.length - 1, 'and its walls are left');
  assert.deepEqual(bank(t, land, 0), []); assert.ok(Math.abs(t.z - 2) < 0.05, 'on the field beside the course: halfway up');
});

test('the scanned trees between the course and a building stand before it, the far ones first', () => {
  const tree = (/** @type {number} */ x, /** @type {number} */ y, /** @type {object} */ o) => ({ x, y, h: 10, kind: 'oak', v: 0, ...o });
  const trees = [tree(10, -20, {}), tree(8, -26, {}), tree(10, -60, {}), tree(10, -3, {}), tree(200, -20, {}), tree(9, -22, { L: { shrub: true } })];
  assert.deepEqual(treesBefore(trees, stood(), 17).map((g) => trees.indexOf(g.t)), [1, 0]);
  const [far, near] = treesBefore(trees, stood(), 17);
  assert.ok(near.h > far.h && far.h > 80, 'the nearer the bigger');
  assert.equal(treesBefore(trees, stood({ mark: true }), 17).length, 0, 'a landmark has its front clear');
  assert.equal(treesBefore([tree(-3, -20, {})], stood(), 17).length, 1, 'one past its end whose leaves reach it');
  const back = stood({ l: 62, foot: [[[0, -60], [20, -60], [20, -70], [0, -70]]] });
  assert.equal(treesBefore([trees[0], trees[2]], back, 17).length, 2); assert.deepEqual(treesBefore([trees[0], trees[2]], back, 17, [stood()]).map((g) => g.t), [trees[2]], 'and each before the nearest it stands before alone');
});

test('no two trees near each other before the buildings have the same crown', () => {
  const T = Array.from({ length: 24 }, (_, i) => ({ x: (i * 7) % 24, kind: i % 4 ? 'oak' : 'pine', shapes: 3, own: 7 })), look = unlike(T);
  for (const kind of ['oak', 'pine']) {
    const row = T.map((t, i) => ({ ...t, ...look[i] })).filter((t) => t.kind === kind).sort((a, b) => a.x - b.x);
    assert.equal(row[0].v, 1, 'the first as it is in the behind view');
    for (let i = 1; i < row.length; i++) { assert.notEqual(row[i].v, row[i - 1].v); if (i > 1) assert.notEqual(row[i].v, row[i - 2].v); for (let j = Math.max(0, i - 3); j < i; j++) assert.ok(row[i].v !== row[j].v || row[i].turned !== row[j].turned); }
  }
  assert.deepEqual(unlike([0, 1, 2].map((x) => ({ x, kind: 'oak', shapes: 1, own: 0 }))).map((q) => q.turned), [false, true, false], 'of one shape: every other one turned around');
});

test('a low sun behind a building does not shine on its wall', () => {
  const sun = { x: 260, y: 130, clear: 1, hid: 0 }, sc = /** @type {any} */ ({ chase: { ready: true }, track: {}, course: {}, basePpm: 10, ppm: 10, dpr: 1, H: 600, W: 400, insetBottom: 0, camS: 0, frameNo: 1, sun, sx: (/** @type {number} */ s) => 200 + s * 10 });
  const B = /** @type {import('../js/render/sideBuilt.js').Built} */ (builtOf(sc)), t = stood({ up: 20, k: 10 * farScale(30), before: false, wait: false });
  B.list = [t]; B.top = 17; B.real = true;
  const ctx = /** @type {any} */ ({ drawImage() {} });
  farBuildings(sc, ctx, 200, true); assert.equal(sun.hid, 1);
  sun.hid = 0; sun.x = 100; farBuildings(sc, ctx, 200, true); assert.equal(sun.hid, 0, 'beside it: as ever');
  sun.hid = 0; sun.x = 260; sun.y = 20; farBuildings(sc, ctx, 200, true); assert.equal(sun.hid, 0, 'and over its roof');
});

test('a sign has its letters on whole pixels, and as many of its words as fit', () => {
  assert.equal(plain('Parc Lafontaine à Montréal!'), 'PARC LAFONTAINE A MONTREAL');
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-&') {
    const [L] = lettersOf(c); assert.ok(L.ink.length && L.w >= 1 && L.ink.every(([x, y]) => x < L.w && y < TALL), c);
    assert.equal(across(c), L.w); assert.ok(L.ink.some(([x]) => x === L.w - 1) && (c === '-' || L.ink.some(([, y]) => y === TALL - 1)), c);
  }
  assert.equal(new Set([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map((c) => JSON.stringify(lettersOf(c)[0].ink))).size, 36, 'no two alike');
  assert.equal(fitting('Van Cortlandt Park', 200), 'VAN CORTLANDT PARK');
  assert.equal(fitting('Park of the Lakes', across('PARK OF THE')), 'PARK');
  assert.equal(fitting('Hopkinton', 10), '');
});

test('and each word of a sloping sign lands on whole pixels, level and once', () => {
  const g = globalThis, had = /** @type {any} */ (g).document, /** @type {number[][]} */ put = [];
  /** @type {any} */ (g).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillRect() {} }) }) };
  try {
    const ctx = /** @type {any} */ ({ imageSmoothingEnabled: true, drawImage: (/** @type {any[]} */ ...a) => put.push(a.slice(-4)) }), W = wordsOf('MT. SAC');
    assert.deepEqual(W, [{ x: 0, w: across('MT.') }, { x: across('MT. S') - across('S'), w: across('SAC') }]);
    drawLetters(ctx, 'MT. SAC', { x: 40, top: (i) => 20 - i, col: '#ffffff', dpr: 1.5, k: 2 });
    assert.equal(put.length, 2); assert.ok(put.flat().every((v) => Math.abs(v * 1.5 - Math.round(v * 1.5)) < 1e-9));
    assert.ok(put[0][1] > put[1][1] && put[1][0] >= put[0][0] + put[0][2]); assert.equal(ctx.imageSmoothingEnabled, true);
  } finally { /** @type {any} */ (g).document = had; }
});

test('the ground before a far building has the tones and tufts of the field, and nothing else is touched', () => {
  const w = 80, h = 40, px = new Uint32Array(w * h).fill(0xff00ff00), theme = /** @type {any} */ ({ rough: '#6f8a48', grass: '#5c8a3a', dirt: '#8a6a44', sky: ['#88aadd', '#b8c8d8'] });
  for (let i = 10 * w; i < px.length; i++) px[i] = 0xff030201;
  pxBank(px, w, 0xff030201, { theme, air: '#b8c8d8', foot: 39, k: 8, s: 100, l: 40, haze: 0.1 });
  assert.ok(!px.includes(0xff030201)); assert.ok(new Set(px.subarray(10 * w)).size > 8); assert.ok(px.subarray(0, 9 * w).every((c) => c === 0xff00ff00));
  const edge = px.subarray(9 * w, 10 * w).filter((c) => c !== 0xff00ff00).length; assert.ok(edge > w * 0.2 && edge < w * 0.8, 'its upper edge in blades');
});
