// Every course lies where the map has it in every race: raced for more than a lap, each lap goes over the line it does raced once,
// and a course that ends away from its start has a link over open ground from each lap to the next. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan } = await import('../js/sim/plan.js');
const { chasePlan } = await import('../js/render/chasePlan.js');

const XC = COURSES.filter((c) => !c.track);
/** @param {any} c @param {number} D @param {number} [startWidth] */
const made = (c, D, startWidth = 50) => { const tr = new Track(c, D, { startWidth }); return { tr, P: buildPlan(c, tr) }; };
const lengths = (/** @type {any} */ c) => [...new Set([5000, 6000, 8000, 10000, ...['colW', 'colM', 'proM'].map((d) => raceDistance(c, d))])].filter((D) => D > c.lap);
/** where race meter s is @param {any} tr @param {any} P @param {number} s */
const place = (tr, P, s) => {
  const q = tr.linkAt(s), p = tr.lapPos(s) | 0;
  return q >= 0 ? [P.link.X[q | 0], P.link.Y[q | 0]] : [P.X[p], P.Y[p]];
};

test('in every race a course lies within 3 m of where it is raced once around', () => {
  for (const c of XC) for (const D of lengths(c)) for (const w of [24, 90]) {
    const one = made(c, Math.floor(c.lap), w).P, { P } = made(c, D, w);
    let far = 0;
    for (let p = 0; p < Math.floor(c.lap); p++) far = Math.max(far, Math.hypot(P.X[p] - one.X[p], P.Y[p] - one.Y[p]));
    assert.ok(far < 3, `${c.id} ${D} m: ${far.toFixed(1)} m off`);
  }
});

test('no race jumps from the end of a lap to the start of the next, and the last lap runs on to the finish', () => {
  let linked = 0;
  for (const c of XC) for (const D of lengths(c)) {
    const { tr, P } = made(c, D), last = Math.floor(c.lap) - 1;
    if (P.link) linked++;
    for (let s = 1; s < D; s++) {
      const [a, b] = place(tr, P, s - 1), [x, y] = place(tr, P, s), d = Math.hypot(x - a, y - b);
      assert.ok(d < 1.5, `${c.id} ${D} m: ${d.toFixed(1)} m in one at ${s}`);
    }
    const [x, y] = place(tr, P, D - 1);
    assert.ok(Math.hypot(x - P.X[last], y - P.Y[last]) < 0.01, `${c.id} ${D} m: ends at its finish`);
    // and drawn from behind too, its tight bends opened
    const V = chasePlan(P, !!c.exact), l = V.link;
    if (!l) continue;
    for (const [i, p] of [[0, l.a], [l.m - 1, l.b]]) assert.ok(Math.hypot(l.X[i] - V.X[p], l.Y[i] - V.Y[p]) < 0.01, `${c.id} ${D} m: the link drawn joins the lap at ${p}`);
  }
  assert.ok(linked >= 20, `${linked} races with a link`);
});

// water by the links that no map here has: Glendoveer's pond, McAlpine's lake (world meters, off the aerial photographs)
const WATER = /** @type {Record<string, [number, number][]>} */ ({
  glendoveer: [[475, -745], [500, -752], [530, -755], [532, -765], [505, -775], [480, -775], [472, -760]],
  mcalpine: [[60, -975], [180, -862], [255, -910], [258, -930], [130, -1035], [70, -1020]],
});
const inside = (/** @type {number[][]} */ Q, /** @type {number} */ x, /** @type {number} */ y) => {
  let o = false;
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > y) !== (Q[j][1] > y) && x < ((Q[j][0] - Q[i][0]) * (y - Q[i][1])) / (Q[j][1] - Q[i][1]) + Q[i][0]) o = !o;
  return o;
};

test('the way from one lap to the next is over open ground: no wood, building or water, and no bend too tight to run', async () => {
  for (const c of XC) {
    const D = Math.floor(c.lap) * 2, { P } = made(c, D), l = P.link;
    if (!l) { assert.ok(!P.open, `${c.id} ends away from its start and has no way back`); continue; }
    const L = (await import(`../js/data/lidar/${c.id}.js`)).LIDAR, O = c.id === 'mtsac' ? { blds: [] } : (await import(`../js/data/osm/${c.id}.js`)).OSM;
    const T = new Int16Array(new Uint8Array(Buffer.from(L.trees, 'base64')).buffer);
    const wet = [...(O.water ?? []).map((/** @type {number[]} */ q) => q.slice(q.length % 2)), ...(WATER[c.id] ? [WATER[c.id].flat()] : [])];
    const pairs = (/** @type {number[]} */ q) => Array.from({ length: q.length >> 1 }, (_, i) => [q[2 * i], q[2 * i + 1]]);
    const solid = [...O.blds.map((/** @type {number[]} */ q) => pairs(q.slice(1))), ...wet.map(pairs)];
    let stems = 0;
    for (let k = 0; k + 8 < T.length; k += 9) {
      if (!T[k + 4]) continue; // (scrub, waist high: cleared from the way)
      for (let i = 15; i < l.m - 15; i++) if (Math.hypot(T[k] / 10 - l.X[i], T[k + 1] / 10 - l.Y[i]) < l.of.w / 2) { stems++; break; }
    }
    assert.ok(stems <= 3, `${c.id}: ${stems} trees in the way`);
    for (let i = 0; i < l.m; i++) {
      assert.ok(Math.abs(l.K[i]) < 1 / 14, `${c.id}: a bend of ${(1 / Math.abs(l.K[i])).toFixed(0)} m at ${i}`);
      for (const Q of solid) assert.ok(!inside(Q, l.X[i], l.Y[i]), `${c.id}: into a building or water at ${i}`);
    }
  }
});
