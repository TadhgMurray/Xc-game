// People on the finer pixel grid (js/render/pixelFine.js): the fine factor, the coarse stand-in
// each sprite leaves in the art frame, and how the fine pixels are put back over the finished
// frame only where the person still shows. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { fineFactor, proxyOf, FineLayer, blend, shadeSprite } = await import('../js/render/pixelFine.js');

const OP = (r, g, b) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
const RED = OP(200, 30, 30), SKIN = OP(220, 170, 130), GRASS = OP(60, 120, 50), TAPE = OP(240, 240, 240), BLUE = OP(30, 40, 200);

test('pixel people: the fine grid sits on whole device pixels, about a CSS pixel each', () => {
  assert.equal(fineFactor(3, 1), 3, 'a laptop: 3 device pixels to an art pixel, people at 1');
  assert.equal(fineFactor(4, 2), 2, 'a phone at 2x: people at one CSS pixel (two device pixels)');
  assert.equal(fineFactor(6, 2), 3);
  assert.equal(fineFactor(2, 1), 2);
  assert.equal(fineFactor(1, 1), 1, 'no room for a finer grid');
  for (const [A, dpr] of [[2, 1], [3, 1], [4, 2], [5, 1.5], [6, 2], [8, 2]]) {
    const f = fineFactor(A, dpr);
    assert.ok(A % f === 0, `${A}@${dpr}: ${f} divides ${A}`);
    assert.ok(f >= 2, `${A}@${dpr}: a finer grid`);
  }
});

// a 2 x 4 art-pixel sprite at f = 2: a red body (fine 4 x 6) with a skin head (fine 2 x 2)
function sprite() {
  const f = 2, w = 4, h = 8, px = new Uint32Array(w * h);
  for (let y = 2; y < 8; y++) for (let x = 0; x < 4; x++) px[y * w + x] = RED;
  px[0 * w + 1] = SKIN; px[0 * w + 2] = SKIN; px[1 * w + 1] = SKIN; px[1 * w + 2] = SKIN;
  const pp = proxyOf(px, w, h, f);
  return { px, w, h, pp, pw: 2, ph: 4 };
}

test('pixel people: the stand-in covers every art pixel the fine sprite touches', () => {
  const s = sprite();
  assert.equal(s.pp.length, 8);
  // the head's fine pixels sit across both top art pixels: both are covered, in skin
  assert.equal(s.pp[0], SKIN); assert.equal(s.pp[1], SKIN);
  for (let i = 2; i < 8; i++) assert.equal(s.pp[i], RED);
  // a single fine pixel in an art pixel still covers it
  const px = new Uint32Array(16); px[15] = BLUE;
  const pp = proxyOf(px, 4, 4, 2);
  assert.deepEqual([...pp], [0, 0, 0, BLUE]);
});

// an art frame: grass everywhere, with the proxy put at (cx, cy)
function frame(L, s, cx, cy) {
  const art = new Uint32Array(L.w * L.h).fill(GRASS);
  for (let y = 0; y < s.ph; y++) for (let x = 0; x < s.pw; x++) if (s.pp[y * s.pw + x]) art[(cy + y) * L.w + cx + x] = s.pp[y * s.pw + x];
  return art;
}

test('pixel people: fine pixels go back where the person shows, the ground fills their gaps', () => {
  const L = new FineLayer(6, 6, 2), s = sprite();
  L.add({ spr: s, cx: 2, cy: 1, fx: 4, fy: 2 });
  const art = frame(L, s, 2, 1);
  L.look(art);
  const box = L.compose(art);
  assert.deepEqual(box, [4, 2, 8, 10]);
  const at = (x, y) => L.buf[y * 12 + x];
  assert.equal(at(5, 2), SKIN, 'the head');
  assert.equal(at(4, 2), GRASS, 'beside the head: the grass to its left, not a skin block');
  assert.equal(at(7, 3), GRASS);
  assert.equal(at(4, 6), RED, 'the body');
  assert.equal(at(0, 0), 0, 'nothing drawn away from the person');
  L.clear();
  assert.ok(L.buf.every((v) => v === 0), 'cleared after use');
});

test('pixel people: something drawn over a person covers their fine pixels too', () => {
  const L = new FineLayer(6, 6, 2), s = sprite();
  L.add({ spr: s, cx: 2, cy: 1, fx: 4, fy: 2 });
  const art = frame(L, s, 2, 1);
  for (let x = 0; x < 6; x++) art[3 * 6 + x] = TAPE; // the front tape across the body, drawn after
  L.look(art); L.compose(art);
  const at = (x, y) => L.buf[y * 12 + x];
  assert.equal(at(5, 6), 0, 'under the tape: left to the art frame (the tape)');
  assert.equal(at(5, 7), 0);
  assert.equal(at(5, 4), RED, 'above the tape: the body');
  assert.equal(at(5, 8), RED, 'below it');
});

test('pixel people: a runner in front covers one behind, and spills a little past their stand-in', () => {
  const L = new FineLayer(8, 6, 2), back = sprite(), front = sprite();
  // the one behind first, at art (2, 1); the one in front one art pixel right, and half an art
  // pixel (one fine pixel) further right than its proxy
  L.add({ spr: back, cx: 2, cy: 1, fx: 4, fy: 2 });
  L.add({ spr: front, cx: 3, cy: 1, fx: 7, fy: 2 });
  const art = frame(L, back, 2, 1);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) if (front.pp[y * 2 + x]) art[(1 + y) * 8 + 3 + x] = front.pp[y * 2 + x];
  L.look(art); L.compose(art);
  const at = (x, y) => L.buf[y * 16 + x];
  assert.equal(at(4, 6), RED, 'the back runner shows where the front one is not');
  assert.equal(at(7, 2), GRASS, 'the front runner\'s gap beside its head shows the ground');
  assert.equal(at(8, 2), SKIN, 'the front runner\'s head');
  assert.equal(at(10, 6), RED, 'the front runner spills one fine pixel into the art pixel beside its stand-in');
  L.reset();
  assert.ok(L.id.every((v) => v === -1), 'a new frame starts empty');
});

test('pixel people: a faded runner is mixed with what is behind them, and still hides under what comes after', () => {
  const L = new FineLayer(6, 6, 2), s = sprite();
  const under = new Uint32Array(8).fill(GRASS);
  L.add({ spr: s, cx: 2, cy: 1, fx: 4, fy: 2, alpha: 0.5 }, under);
  // the art frame as the canvas would have it: the proxy laid over the grass at half strength
  const art = new Uint32Array(36).fill(GRASS);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) art[(1 + y) * 6 + 2 + x] = blend(s.pp[y * 2 + x], GRASS, 0.5);
  art[4 * 6 + 2] = TAPE; // something drawn over one cell afterwards
  L.look(art); L.compose(art);
  const at = (x, y) => L.buf[y * 12 + x];
  assert.equal(at(4, 6), blend(RED, GRASS, 0.5), 'the body, half and half with the grass');
  assert.equal(at(4, 2), GRASS, 'beside the head: the grass that was there');
  assert.equal(at(4, 8), 0, 'the covered cell is left to the art frame');
});

test('pixel people: shading lights the edge towards the sun and shades the far one', () => {
  // a 4 x 3 block of red on clear, light from the right
  const w = 6, h = 5, px = new Uint32Array(w * h);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 5; x++) px[y * w + x] = RED;
  const out = shadeSprite(px, w, h, 1);
  const lum = (v) => (v & 255) * 0.3 + ((v >>> 8) & 255) * 0.59 + ((v >>> 16) & 255) * 0.11;
  assert.ok(lum(out[1 * w + 4]) > lum(RED), 'the top right corner is lit');
  assert.ok(lum(out[3 * w + 1]) < lum(RED), 'the bottom left corner is shaded');
  assert.equal(out[2 * w + 2], RED, 'the middle keeps its colour');
  assert.equal(out[0], 0, 'clear stays clear');
  // a limb two pixels wide: a lit side and a shaded side
  const thin = new Uint32Array(4 * 5); for (let y = 0; y < 5; y++) { thin[y * 4 + 1] = RED; thin[y * 4 + 2] = RED; }
  const o2 = shadeSprite(thin, 4, 5, 1);
  assert.ok(lum(o2[2 * 4 + 2]) > lum(RED) && lum(o2[2 * 4 + 1]) < lum(RED));
});

test('pixel people: baking keeps to its time budget, the followed runner first', async () => {
  const { PixelPeople } = await import('../js/render/pixelPeople.js');
  const pp = new PixelPeople({ art: { width: 40, height: 30 }, fine: 1 });
  const make = () => { pp.n++; return { size: 1 }; }; // as sprite() counts its bakes
  pp.tick();
  assert.ok(pp.get('a', make), 'the first bake of a frame always goes ahead');
  pp.bt = 1.3; // as if the frame's baking time were spent
  assert.equal(pp.get('b', make), null, 'the next waits its turn');
  assert.ok(pp.get('a', make), 'a sprite already baked is always there');
  assert.ok(pp.get('c', make, true), 'the runner followed never waits');
  pp.tick();
  assert.equal(pp.waited, 1, 'next frame knows a runner waited, so fans hold back');
  assert.ok(pp.get('b', make), 'and the one that waited gets its turn');
});
