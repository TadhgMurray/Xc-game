// The highways' cars (js/render/chaseRoads.js Traffic): those the lens can't see are left out a stretch of road at a
// time, and that leaves out none that looking at each car would have kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Traffic, BOX } from '../js/render/chaseRoads.js';

/** a lane along a winding line, a point every 2 m @param {number} seed @param {object} o */
function lane(seed, o) {
  const x = [], y = [], z = [], nx = [], ny = [], L = [0];
  for (let k = 0, a = seed, px = seed * 300, py = seed * -200; k < 900; k++) {
    x.push(px); y.push(py); z.push(10 * Math.sin(k / 80 + seed)); nx.push(-Math.sin(a)); ny.push(Math.cos(a));
    px += 2 * Math.cos(a); py += 2 * Math.sin(a); a += 0.02 * Math.sin(k / 60 + seed); if (k) L.push(L[k - 1] + 2);
  }
  return /** @type {any} */ ({ q: { x, y, z, nx, ny, L }, off: 4, fast: false, i: 0, ...o });
}

test('no car in view is left out with its stretch of road', () => {
  const T = new Traffic([lane(0, {}), lane(1, { fast: true, off: -4 }), lane(2, { off: 0, train: true })]);
  let kept = 0, fewer = 0;
  for (let k = 0; k < 400; k++) {
    const yaw = k * 0.7, p = -0.2 + (k % 5) * 0.08, F = 700, cam = { x: 900 * Math.sin(k), y: 700 * Math.cos(k * 1.3), z: 5 + (k % 40) };
    // (the planes as GroundGL.prepFrustum has them: ahead, left, right)
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(p), sp = Math.sin(p), w = 640, fx = cy * cp, fy = sy * cp, fz = -sp;
    const pl = Float64Array.from([cam.x, cam.y, cam.z, fx, fy, fz, sy * F + w * fx, -cy * F + w * fy, w * fz, w * fx - sy * F, w * fy + cy * F, w * fz, 0, 0, 0]);
    const px = k % 3 ? F : 20, n = T.update(k * 3, cam, px, pl), V = T.V.slice(0, n * BOX);
    const W = T.where.slice();
    fewer += T.see.filter((v) => !v).length;
    T.where.fill(0); // (each car looked at itself)
    const m = T.update(k * 3, cam, px, pl);
    assert.equal(n, m, `view ${k}`); assert.deepEqual(V, T.V.slice(0, m * BOX));
    T.where.set(W);
    kept += n;
  }
  assert.ok(kept > 1000 && fewer > 1000, 'some in view, and some stretches not');
});
