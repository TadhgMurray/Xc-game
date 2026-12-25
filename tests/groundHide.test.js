// What a hill hides in the behind view (js/render/groundHide.js): a box is called hidden only if every line from the lens
// to it is stopped by the ground in front of it, checked against the ground marched finely, over many lenses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GroundHide } from '../js/render/groundHide.js';
import { drive, meshZ } from '../js/render/ground.js';

const nx = 220, ny = 200, C = 4;
let a = 11;
const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
const Z = new Float32Array((nx + 1) * (ny + 1));
for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) Z[j * (nx + 1) + i] = 14 * Math.sin(i / 17) * Math.cos(j / 21) + 5 * Math.sin((i + j) / 9) + rnd() * 0.5;
const G = { x0: -100, y0: 50, C, nx, ny, Z };

test('a box called hidden is behind the ground all over, and many behind hills are called so', () => {
  const H = new GroundHide(G, 5);
  assert.equal(H.hidden([0, 0, 0, 1, 1, 1], 0, 0, 0), false, 'nothing is hidden before it is made');
  drive(H.steps());
  let hid = 0, all = 0;
  for (let t = 0; t < 60; t++) {
    const x = G.x0 + 60 + rnd() * (nx * C - 120), y = G.y0 + 60 + rnd() * (ny * C - 120), cam = { x, y, z: meshZ(G, x, y) + 2.4 }, yaw = rnd() * 7;
    H.frame(cam, Math.cos(yaw), Math.sin(yaw), 0.9, 330, 2.4);
    for (let k = 0; k < 60; k++) {
      const d = 30 + rnd() * 500, an = yaw + (rnd() - 0.5) * 1.3, bx = x + Math.cos(an) * d, by = y + Math.sin(an) * d;
      if (bx < G.x0 || by < G.y0 || bx > G.x0 + nx * C - 40 || by > G.y0 + ny * C - 40) continue;
      const s = 5 + rnd() * 35, z0 = meshZ(G, bx, by) - 1, B = [bx, by, z0, bx + s, by + s, z0 + 3 + rnd() * 15];
      all++;
      if (!H.hidden(B, 0, 0, 0)) continue;
      hid++;
      for (let q = 0; q < 60; q++) { // (lines to points of its top, all over, those the picture has)
        const px = B[0] + rnd() * s, py = B[1] + rnd() * s, dx = px - x, dy = py - y, L = Math.hypot(dx, dy);
        const f = dx * Math.cos(yaw) + dy * Math.sin(yaw), u = (dx * Math.sin(yaw) - dy * Math.cos(yaw)) / f;
        if (Math.abs(u) > 0.9) continue;
        let stop = false;
        for (let m = 2; m < L && !stop; m += 0.5) stop = meshZ(G, x + (dx * m) / L, y + (dy * m) / L) > cam.z + ((B[5] - cam.z) * m) / L;
        assert.ok(stop, `lens ${t}, box ${k}: a line to its top is clear`);
      }
    }
  }
  assert.ok(hid > all * 0.2, `${hid} of ${all} boxes found hidden`);
});

test('nothing is hidden by ground that is not drawn, past the grid or inside its cut edge', () => {
  const flat = { x0: 0, y0: 0, C, nx: 100, ny: 100, Z: new Float32Array(101 * 101) };
  for (let j = 0; j <= 100; j++) for (let i = 85; i <= 100; i++) flat.Z[j * 101 + i] = 50; // (a wall along one edge)
  const box = [380, 180, 0, 390, 220, 5];
  for (const [cut, want] of /** @type {[number, boolean][]} */ ([[0, true], [15, false]])) {
    const H = new GroundHide(flat, cut);
    drive(H.steps());
    H.frame({ x: 200, y: 200, z: 2 }, 1, 0, 0.9, 330, 2.4);
    assert.equal(H.hidden(box, 0, 0, 0), want);
  }
});
