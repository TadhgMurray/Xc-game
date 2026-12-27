// Snow on the ground (js/render/snow.js): nothing under a roof, the rope shows against it; and what lies when a race begins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roofsOf, ropeHex, sheltered, underOwn } from '../js/render/snow.js';
import { Solids } from '../js/render/solids.js';
import { lying, paintSide } from '../js/render/sidePaint.js';
import { snowOn } from '../js/render/sideBuilt.js';
import { LiveWeather } from '../js/sim/weather.js';
import { RNG } from '../js/util.js';

/** a flat square at height z, looking up @param {number} x0 @param {number} y0 @param {number} w @param {number} z */
const square = (x0, y0, w, z) => ({ p: [[x0, y0, z], [x0 + w, y0, z], [x0 + w, y0 + w, z], [x0, y0 + w, z]], n: [0, 0, 1] });
/** as chaseGL.js has solids: 13 numbers a corner, its normal last @param {ReturnType<typeof square>[]} fs */
function mesh(fs) {
  /** @type {number[]} */ const V = [], /** @type {number[]} */ I = [];
  for (const f of fs) { const b = V.length / 13; for (const p of f.p) V.push(...p, 0, 0, 0, 0, 0, 0, 0, ...f.n); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  return { V: Float32Array.from(V), I: Uint32Array.from(I) };
}

test('a tent keeps the snow off the ground under it, a closed building and what is low do not count', () => {
  const S = (/** @type {string} */ kind, /** @type {number} */ z) => /** @type {any} */ ({ kind, name: '', faces: [square(10, 20, 6, z)], ends: [], foot: [] });
  const [r, ...more] = roofsOf([S('tent', 3), S('building', 3), S('tent', 1)], () => 0);
  assert.equal(more.length, 0);
  assert.deepEqual(r.slice(0, 2), [13, 23]); assert.deepEqual(r.slice(4, 6), [3, 3]);
  assert.ok(r[6] > 2 && r[6] < 3, 'from under its roof down');
});

test('a floor under a roof is left bare, the roof and the ground beside it are not', () => {
  const { V, I } = mesh([square(0, 0, 8, 4), square(2, 2, 2, 0.5), square(20, 2, 2, 0.5)]);
  sheltered(V, I, V, I);
  const up = (/** @type {number} */ f) => V[f * 4 * 13 + 12];
  assert.equal(up(0), 1); assert.ok(up(1) < 0.6, 'under it'); assert.equal(up(2), 1);
});

test('the rope is itself without snow and darker on it', () => {
  assert.equal(ropeHex('#f0ece0', 0), '#f0ece0');
  const lum = (/** @type {string} */ c) => parseInt(c.slice(1, 3), 16);
  assert.ok(lum(ropeHex('#f0ece0', 0.2)) < 0xf0 && lum(ropeHex('#f0ece0', 1)) < 0x80);
});

test('some snow lies at the gun on a day of snow, it is only seen, and a dry day has none to draw', () => {
  const fc = (/** @type {any} */ o) => /** @type {any} */ ({ v: 1, course: 'griak', temp: -1, sky: 'overcast', rain0: 0, kind0: null, ground: 0, pFrozen: 0, base: 0, pRain: 0, window: [0.3, 0.8], peak: 0.3, tempDrop: 0, wind: { speed: 2, to: 1 }, pWind: 0, windKind: 'up', ...o });
  const at = (/** @type {any} */ o) => new LiveWeather(/** @type {any} */ ({ D: 5000, cfg: {}, course: { id: 'griak' }, track: { setWind() {} } }), fc(o), new RNG(3));
  const snow = at({ type: 'snow', rain0: 0.4, kind0: 'snow' }), dry = at({});
  assert.ok(snow.canSnow && snow.lain > 0.35 && snow.state().snow >= snow.lain);
  assert.equal(snow.snow, 0, 'the race goes by what falls in it');
  assert.ok(!dry.canSnow); assert.equal(dry.state().snow, 0);
});

/** a house with a pitched roof over a flat step under its eaves, seen from the side @returns {{ faces: import('../js/render/solids.js').Face[], step: import('../js/render/solids.js').Face[] }} */
function housed() {
  const S = new Solids(); S.begin('house', 'one');
  S.prism([[0, -26], [10, -26], [10, -20], [0, -20]], 0, 4, '#803020');
  const n0 = S.list[0].faces.length;
  S.prism([[2, -20], [8, -20], [8, -18], [2, -18]], 0, 0.5, '#803020');
  const step = S.list[0].faces.slice(n0);
  S.prism([[-1, -27], [11, -27], [11, -17], [-1, -17]], 4, 4.4, '#803020');
  return { faces: S.list[0].faces, step };
}
const sideOf = (/** @type {boolean} */ snowy, /** @type {any[]} */ faces) => { const g = paintSide(faces, { x: 0, y: 0, tx: 1, ty: 0, edge: 2 }, { k: 8, z: 0, l: 15, tilt: 0.2, deep: 0, fine: true, air: [200, 210, 220], haze: 0, snowy }); for (;;) { const r = g.next(); if (r.done) return /** @type {import('../js/render/sidePaint.js').Pic} */ (r.value); } };

test('from the side snow can lie on a roof, not on a wall or on what is under the roof; with none about nothing is kept for it', () => {
  const { faces, step } = housed(), bare = underOwn(faces);
  assert.ok(step.filter((f) => f.n[2] > 0.9).every((f) => bare.has(f)) && ![...bare].some((f) => f.p.some((p) => p[2] > 4.2)));
  const dry = sideOf(false, faces), p = sideOf(true, faces), white = /** @type {Uint32Array} */ (p.white);
  assert.equal(dry.white, undefined); assert.deepEqual(p.px, dry.px, 'the picture itself is the same');
  const rows = new Set(); white.forEach((v, i) => { if (v) rows.add(p.oy - Math.floor(i / p.w)); });
  const land = /** @type {any} */ ({ p: [[0, -17, 0], [10, -17, 0], [10, -17, 1], [0, -17, 1]], n: [0, 1, 0], c: [0, 0, 0], fine: false, decal: true, ground: true }), g = sideOf(true, [...faces, land]);
  assert.ok(g.white?.[(g.oy - 9) * g.w + g.ox + 40], 'and the land before it');
  assert.ok(rows.size > 8 && Math.min(...rows) > 5.1 * 8, 'only the top of it'); // (4.4 m up, and what 4 m back is up the picture)
});

test('as more falls more of a roof is white, the picture is touched only then, and it goes as it came', () => {
  const p = sideOf(true, housed().faces), buf = new Uint32Array(p.px), was = p.px.slice();
  let reads = 0;
  const x = /** @type {any} */ ({ getImageData: () => { reads++; return { data: new Uint8ClampedArray(buf.slice().buffer) }; }, putImageData: (/** @type {any} */ im) => buf.set(new Uint32Array(im.data.buffer)) });
  buf[p.white?.findIndex(Boolean) ?? 0] = 0xff112233; // (a tree before it)
  const tree = p.white?.findIndex(Boolean) ?? 0, L = lying(p, x, 0, 0, 8); reads = 0;
  let snow = 0;
  const sc = /** @type {any} */ ({ frameNo: 0, race: { weather: { state: () => ({ snow }) } } }), t = /** @type {any} */ ({ s: 0, snow: L, cv: { getContext: () => x } }), n = () => buf.filter((v, i) => v !== was[i] && i !== tree).length;
  let last = 0;
  for (snow = 0; snow < 0.9; snow += 0.01) { sc.frameNo++; const r0 = reads; snowOn(sc, t); assert.equal(reads, r0, 'not every frame'); sc.frameNo += 15; snowOn(sc, t); const now = n(); assert.ok(now >= last); last = now; }
  assert.ok(last > (L?.at.length ?? 0) * 0.9 && reads <= 30, `${reads} times`);
  assert.equal(buf[tree], 0xff112233, 'the tree is left as it is');
  snow = 0; sc.frameNo += 16; snowOn(sc, t); assert.equal(n(), 0);
});
