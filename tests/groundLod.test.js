// The land drawn coarser far off (js/render/groundLod.js): each level strays from the full grid by no more than it
// says, never stands over the ground where something lies on it, and whatever levels the blocks are drawn at, the
// land has no cracks (every side of every triangle is met by another, but around the grid's own edge).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridLodSteps, packLod, GridIndex, LV } from '../js/render/groundLod.js';
import { drive } from '../js/render/ground.js';

/** a grid of corners, nx by ny, 13 numbers each, rolling with bumps @param {number} nx @param {number} ny @param {number} seed */
function grid(nx, ny, seed) {
  let a = seed;
  const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  const V = new Float32Array(nx * ny * 13);
  for (let b = 0; b < ny; b++) for (let i = 0; i < nx; i++) {
    const o = (b * nx + i) * 13, x = i * 4, y = b * 4;
    V[o] = x; V[o + 1] = y; V[o + 2] = 3 * Math.sin(x / 70) + 2 * Math.cos(y / 50) + (rnd() < 0.05 ? rnd() * 0.8 : rnd() * 0.04);
    V[o + 6] = 1; V[o + 12] = 1;
  }
  return V;
}

/** the full grid's height at (a, b) in cells, split as the grid is @param {Float32Array} V @param {number} nx @param {number} ny
 * @param {number} a @param {number} b */
function fullZ(V, nx, ny, a, b) {
  const i = Math.min(Math.floor(a), nx - 2), j = Math.min(Math.floor(b), ny - 2), u = a - i, w = b - j, z = (/** @type {number} */ p, /** @type {number} */ q) => V[(q * nx + p) * 13 + 2];
  return u + w <= 1 ? z(i, j) + u * (z(i + 1, j) - z(i, j)) + w * (z(i, j + 1) - z(i, j)) : z(i + 1, j + 1) + (1 - u) * (z(i, j + 1) - z(i + 1, j + 1)) + (1 - w) * (z(i + 1, j) - z(i + 1, j + 1));
}

test('each level strays from the full grid no more than it says, and never over it where something lies', () => {
  const nx = 61, ny = 45, V = grid(nx, ny, 7), mark = new Uint8Array((nx - 1) * (ny - 1));
  for (let b = 10; b < 14; b++) for (let a = 0; a < nx - 1; a++) mark[b * (nx - 1) + a] = 1; // (a road across)
  const L = drive(gridLodSteps(V, { nx, ny, even: [0, 0, nx - 1, ny - 1], draw: () => true, mark, B: 16 }));
  let coarse = 0;
  for (let bi = 0; bi < L.kind.length; bi++) for (let k = 1; k < L.nv[bi]; k++) {
    const j = (bi * LV + k) * 2, I = L.I.subarray(L.at[j], L.at[j] + L.at[j + 1]);
    coarse++;
    // (each triangle's corners' heights, against the full grid at the full grid's corners inside it)
    let worst = 0, over = 0;
    for (let t = 0; t < I.length; t += 3) {
      const P = [0, 1, 2].map((c) => [I[t + c] % nx, Math.floor(I[t + c] / nx), V[I[t + c] * 13 + 2]]);
      const det = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
      if (!det) continue; // (an upright filler)
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      for (let b = Math.min(...ys); b <= Math.max(...ys); b++) for (let a = Math.min(...xs); a <= Math.max(...xs); a++) {
        const l1 = ((P[1][0] - a) * (P[2][1] - b) - (P[2][0] - a) * (P[1][1] - b)) / det, l2 = ((P[2][0] - a) * (P[0][1] - b) - (P[0][0] - a) * (P[2][1] - b)) / det;
        const l3 = 1 - l1 - l2;
        if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
        const d = l1 * P[0][2] + l2 * P[1][2] + l3 * P[2][2] - fullZ(V, nx, ny, a, b);
        worst = Math.max(worst, Math.abs(d));
        const lies = [[a, b], [a - 1, b], [a, b - 1], [a - 1, b - 1]].some(([i, q]) => i >= 0 && q >= 0 && i < nx - 1 && q < ny - 1 && mark[q * (nx - 1) + i]);
        if (lies) over = Math.max(over, d);
      }
    }
    assert.ok(worst <= L.err[bi * LV + k] + 1e-4, `block ${bi} level ${k}: strays ${worst.toFixed(4)}, says ${L.err[bi * LV + k].toFixed(4)}`);
    assert.ok(over <= 2e-4, `block ${bi} level ${k}: ${over.toFixed(4)} over the road`);
  }
  assert.ok(coarse > 10, 'coarser levels made');
});

/** the indices a GridIndex would have drawn @param {GridIndex} ix @returns {number[]} */
const drawn = (ix) => { const I = []; for (let k = 0; k < ix.nGroups; k += 4) I.push(...ix.buf.subarray(ix.groups[k], ix.groups[k] + ix.groups[k + 1])); return I; };

test('kept from frame to frame, what is drawn is what a fresh list has', () => {
  const nx = 161, ny = 145, V = grid(nx, ny, 5), L = drive(gridLodSteps(V, { nx, ny, even: [0, 0, nx - 1, ny - 1], draw: () => true, mark: null, B: 16 }));
  const NB = L.kind.length, use = Uint8Array.from({ length: NB }, (_, k) => 1 + (k % 3));
  let a = 11;
  const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  const ix = new GridIndex(L, use, 16), lev = new Int8Array(NB), see = new Uint8Array(NB), gpu = new Uint32Array(ix.buf.length);
  /** the triangles with any size, by group, in order @param {GridIndex} x @param {Uint32Array} b */
  const tris = (x, b) => {
    const T = [];
    for (let k = 0; k < x.nGroups; k += 4) for (let i = x.groups[k]; i < x.groups[k] + x.groups[k + 1]; i += 3) {
      if (b[i] !== b[i + 1] || b[i] !== b[i + 2]) T.push([x.groups[k + 2], x.groups[k + 3], b[i], b[i + 1], b[i + 2]].join());
    }
    return T.sort();
  };
  let part = 0;
  for (let f = 0; f < 400; f++) {
    const many = f % 90 === 0; // (now and then a cut to somewhere else)
    for (let bi = 0; bi < NB; bi++) {
      if (many || rnd() < 0.02) lev[bi] = Math.floor(rnd() * L.nv[bi]);
      if (many || rnd() < 0.02) see[bi] = rnd() < 0.7 ? 1 : 0;
    }
    ix.update(lev, see);
    for (let k = 0; k < ix.nUp; k += 2) gpu.set(ix.buf.subarray(ix.up[k], ix.up[k + 1]), ix.up[k]);
    if (ix.nUp > 8) part++;
    const y = new GridIndex(L, use, 16); y.update(lev, see);
    assert.deepEqual(tris(ix, gpu), tris(y, y.buf), `frame ${f}`);
  }
  assert.ok(part > 50, 'most frames change a part of it');
});

test('no cracks, whatever level each block is drawn at', () => {
  const nx = 57, ny = 50, V = grid(nx, ny, 3);
  for (const even of [[0, 0, nx - 1, ny - 1], [1, 1, nx - 2, ny - 2]]) {
    const L = drive(gridLodSteps(V, { nx, ny, even, draw: () => true, mark: null, B: 16 }));
    const use = new Uint8Array(L.kind.length).fill(1);
    for (let trial = 0; trial < 20; trial++) {
      const lev = Int8Array.from(L.kind, (k, bi) => (k === 1 ? Math.floor(((bi * 7 + trial * 13) % 11) / 11 * L.nv[bi]) : 0));
      const ix = new GridIndex(L, use, 16); ix.update(lev, new Uint8Array(L.kind.length).fill(1));
      const buf = drawn(ix), n = buf.length;
      // (each side of each triangle, how many triangles have it: two, or one round the grid's edge)
      /** @type {Map<number, number>} */ const sides = new Map();
      for (let t = 0; t < n; t += 3) for (let c = 0; c < 3; c++) {
        const p = buf[t + c], q = buf[t + ((c + 1) % 3)], k = Math.min(p, q) * 1e6 + Math.max(p, q);
        sides.set(k, (sides.get(k) ?? 0) + 1);
      }
      for (const [k, c] of sides) {
        if (c % 2 === 0) continue;
        const p = Math.floor(k / 1e6), q = k % 1e6, ap = p % nx, bp = Math.floor(p / nx), aq = q % nx, bq = Math.floor(q / nx);
        const rim = (ap === aq && (ap === 0 || ap === nx - 1)) || (bp === bq && (bp === 0 || bp === ny - 1));
        assert.ok(rim, `a crack: side ${ap},${bp} to ${aq},${bq} met ${c} times (trial ${trial})`);
      }
    }
  }
});

test("kept in 16 bits, every block's levels give the same triangles", () => {
  const nx = 150, ny = 131, V = grid(nx, ny, 5), even = [3, 2, nx - 4, ny - 3], o = { nx, ny, even, draw: (/** @type {number} */ a, /** @type {number} */ b) => (a * 7 + b) % 31 !== 0, mark: null, B: 16 };
  const L = drive(gridLodSteps(V, o)), M = { ...L }, NB = L.kind.length, use = new Uint8Array(NB); packLod(M);
  assert.ok(L.I instanceof Uint32Array && M.I instanceof Uint16Array); assert.equal(M.I.byteLength * 2, L.I.byteLength);
  const a = new GridIndex(L, use, 16), b = new GridIndex(M, use, 16), lev = new Int8Array(NB), x = new Uint32Array(a.tmp.length), y = new Uint32Array(b.tmp.length); let n = 0;
  for (let k = 0; k < LV; k++) {
    for (let i = 0; i < NB; i++) lev[i] = Math.max(0, Math.min(k, L.nv[i] - 1));
    for (let i = 0; i < NB; i++) { if (L.kind[i] < 0) continue; const e = a.write(lev, i, x, 0); assert.equal(b.write(lev, i, y, 0), e); assert.deepEqual(y.subarray(0, e), x.subarray(0, e)); n += e; }
  }
  assert.ok(n > 1e5);
});

test('a grid with a block too large for that is left as it was', () => {
  const nx = 320, ny = 240, V = grid(nx, ny, 5), L = drive(gridLodSteps(V, { nx, ny, even: [0, 220, nx - 1, ny - 1], draw: () => true, mark: null, B: 16 })), I = L.I;
  packLod(L); assert.equal(L.I, I);
});
