import test from 'node:test';
import assert from 'node:assert/strict';
import { sunClear } from '../js/render/chaseRunner.js';
import { GroundGL } from '../js/render/chaseGL.js';

/** @param {any} st @param {string} [weather] @param {boolean} [indoor] */
const sc = (st, weather = 'clear', indoor = false) => /** @type {any} */ ({ course: { weather, indoor }, race: { weather: st && { state: () => st } } });
test('runners throw a shadow from the sun only when it is out', () => {
  assert.equal(sunClear(sc({ dark: 0, fog: 0 })), 1);
  assert.equal(sunClear(sc({ dark: 0.15, fog: 0 })), 0); // cloud
  assert.equal(sunClear(sc({ dark: 0, fog: 0.6 })), 0);
  const drizzle = sunClear(sc({ dark: 0.055, fog: 0 }));
  assert.ok(drizzle > 0 && drizzle < 1);
  assert.equal(sunClear(sc(null)), 1); // a track, with no weather of its own
  assert.equal(sunClear(sc(null, 'overcast')), 0);
  assert.equal(sunClear(sc(null, 'clear', true)), 0);
});
test('a shadow is put in the list of what the card draws to the bit as its triangles would be', () => {
  const list = () => Object.assign(Object.create(GroundGL.prototype), { sn: 0, rn: 1, sv: new Float32Array(48), sc: new Uint32Array(48), runs: [], dirty: [Infinity, Infinity, -Infinity, -Infinity], boxes: new Float64Array(8),
    profs: [], bn: 0, bm: 0, cv: { width: 800, height: 600 }, atlasTex: 'atlas', whiteEntry: { t: null } });
  const a = list(), b = list(); a.sc = new Uint32Array(a.sv.buffer); b.sc = new Uint32Array(b.sv.buffer);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let run = 0; run < 60; run++) {
    // (as chaseRunner.js has them: two legs of four corners, and a trunk of 13, or of 6 and 4)
    const parts = run & 1 ? [4, 4, 13] : [4, 4, 6, 4], n = parts.reduce((x, y) => x + y), P = Array.from({ length: n * 2 }, () => rnd() * 1000 - 100), T = [], Q = [];
    let at = 0;
    for (const m of parts) {
      for (let i = 1; i + 1 < m; i++) for (const k of [0, i, i + 1]) T.push(P[(at + k) * 2], P[(at + k) * 2 + 1], 0, 0);
      for (let i = 1; i + 1 < m; i += 2) Q.push(at, at + i, at + i + 1, at + Math.min(i + 2, m - 1));
      at += m;
    }
    a.push(null, T, [14 / 255, 20 / 255, 34 / 255], 0.8 * 0.34, 5 + run);
    b.shade(P, n * 2, Q, 'rgba(14,20,34,0.340)', 0.8, 5 + run);
  }
  assert.ok(a.sn > 1000);
  for (const k of ['sn', 'rn', 'runs', 'dirty', 'bn', 'bm']) assert.deepEqual(b[k], a[k], k);
  assert.deepEqual(b.sc.subarray(0, b.sn), a.sc.subarray(0, a.sn)); assert.deepEqual(b.boxes.subarray(0, b.bn), a.boxes.subarray(0, a.bn));
});
