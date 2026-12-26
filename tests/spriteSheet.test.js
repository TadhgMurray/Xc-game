// Where the sprites go on the card's one big texture (chaseGL.js atlasRoom): none over another still in use, each on rows wiped since what was
// there before, and never a texture of its own made in the race.
import test from 'node:test';
import assert from 'node:assert/strict';

/** @type {any} */ (globalThis).document ??= { createElement: () => ({ getContext: () => null }) };
const { GroundGL } = await import('../js/render/chaseGL.js');

test('a pack near the lens: every sprite on a clean place of its own, and few sent twice', () => {
  const W = 2048, H = 4096, own = /** @type {number[]} */ ([]);
  // (what is on each pixel of every fourth row and column: -1 wiped)
  const Q = 4, on = new Int32Array((W / Q) * (H / Q)).fill(-1);
  let box = [0, 0, 0, 0], at = 0;
  const each = (/** @type {number[]} */ [x0, y0, x1, y1], /** @type {(i: number) => void} */ f) => {
    for (let y = Math.ceil(y0 / Q); y * Q < y1; y++) for (let x = Math.ceil(x0 / Q); x * Q < x1; x++) f(y * (W / Q) + x);
  };
  const gl = new Proxy({}, { get: (_, k) => (k === 'scissor' ? (/** @type {number[]} */ ...b) => { box = [b[0], b[1], b[0] + b[2], b[1] + b[3]]; }
    : k === 'clear' ? () => each(box, (i) => { on[i] = -1; }) : k === 'createTexture' ? () => { own.push(at); return {}; } : () => {}) });
  const g = Object.assign(Object.create(GroundGL.prototype), { gl, id: 1, atlasSz: W, atlasH: H, fno: 0, spx: 0, sn: 0, ax: 4, ay: 1, cols: [],
    shelves: [{ y0: 1, y1: 1, on: [] }], own: new Map(), clean: H, cleanTop: 0 });
  // 45 runners of all sizes, the nearest 330 high, each a picture for each of 8 frames of the stride, now and then of another size
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = /** @type {any[]} */ ([]), size = () => { const h = 24 + Math.round(306 * rnd() ** 3); return Array.from({ length: 8 }, () => { const c = { width: Math.round(h * (0.35 + 0.2 * rnd())), height: h, n: all.length }; all.push(c); return c; }); };
  const R = Array.from({ length: 45 }, () => ({ L: size(), p: rnd() * 8, w: 0.1 + rnd() * 0.05 }));
  let sent = 0; const seen = new Set();
  for (at = 0; at < 3000; at++) {
    g.fno++; g.sn = 0; g.atlasAhead();
    const now = [];
    for (const r of R) {
      r.p += r.w; if (rnd() < 0.004) r.L = size();
      const c = r.L[Math.floor(r.p) % 8], live = c._gpu?.live, e = g.spriteEntry(c);
      g.sn = 1; now.push([c, e]);
      if (live) continue;
      sent++; seen.add(c);
      assert.equal(e.t, null, `frame ${at}: a texture of its own`);
      const x = Math.round(e.u0 * W), y = Math.round(e.v0 * H);
      assert.ok(x >= 0 && y >= 1 && x + c.width <= W && y + c.height <= H, 'on the texture');
      each([x, y, x + c.width + 1, y + c.height + 1], (i) => { assert.equal(on[i], -1, `frame ${at}: a place not wiped`); on[i] = c.n; });
    }
    if (at % 50 === 0) for (const [c, e] of now) each([Math.round(e.u0 * W), Math.round(e.v0 * H), Math.round(e.u0 * W) + c.width, Math.round(e.v0 * H) + c.height], (i) => assert.equal(on[i], c.n, `frame ${at}: another over it`));
  }
  assert.deepEqual(own, [], 'textures made in the race');
  assert.ok(sent < seen.size * 1.5, `${sent} sent of ${seen.size} sprites`);
});
