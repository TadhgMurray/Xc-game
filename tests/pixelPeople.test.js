// People on the finer pixel grid (js/render/pixelFine.js): the fine factor, the coarse stand-in
// each sprite leaves in the art frame, and how the fine pixels are put back over the finished
// frame only where the person still shows. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { PixelImage } = await import('../js/render/pixelImage.js');
const { fineFactor, proxyOf, FineLayer, blend, shadeSprite, shadeInto } = await import('../js/render/pixelFine.js');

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
  art[4 * 6 + 2] = TAPE; // something drawn over one cell afterward
  L.look(art); L.compose(art);
  const at = (x, y) => L.buf[y * 12 + x];
  assert.equal(at(4, 6), blend(RED, GRASS, 0.5), 'the body, half and half with the grass');
  assert.equal(at(4, 2), GRASS, 'beside the head: the grass that was there');
  assert.equal(at(4, 8), 0, 'the covered cell is left to the art frame');
});

test('pixel people: shading lights the edge toward the sun and shades the far one', () => {
  // a 4 x 3 block of red on clear, light from the right
  const w = 6, h = 5, px = new Uint32Array(w * h);
  for (let y = 1; y < 4; y++) for (let x = 1; x < 5; x++) px[y * w + x] = RED;
  const out = shadeSprite(px, w, h, 1);
  const lum = (v) => (v & 255) * 0.3 + ((v >>> 8) & 255) * 0.59 + ((v >>> 16) & 255) * 0.11;
  assert.ok(lum(out[1 * w + 4]) > lum(RED), 'the top right corner is lit');
  assert.ok(lum(out[3 * w + 1]) < lum(RED), 'the bottom left corner is shaded');
  assert.equal(out[2 * w + 2], RED, 'the middle keeps its color');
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

test('pixel people: the quick sprite passes give exactly what the plain ones gave', async () => {
  const P = await import('../js/render/pixel.js');
  // the passes as they were first written (one block, pixel or cell at a time, with lists and a Map), to hold the
  // quick ones to
  const modeRef = (src, w, h, ss, cover) => {
    const W = w * ss, out = new Uint32Array(w * h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const cols = [], cnt = []; let n = 0;
      for (let dy = 0; dy < ss; dy++) for (let dx = 0; dx < ss; dx++) {
        const v = src[(py * ss + dy) * W + px * ss + dx];
        if (v >>> 24 < 128) continue;
        n++; const o = (v | 0xff000000) >>> 0, f = cols.indexOf(o);
        if (f >= 0) cnt[f]++; else { cols.push(o); cnt.push(1); }
      }
      if (n < cover) continue;
      let bi = 0; for (let f = 1; f < cols.length; f++) if (cnt[f] > cnt[bi]) bi = f;
      out[py * w + px] = cols[bi];
    }
    return out;
  };
  const ch = [(v) => v & 255, (v) => (v >>> 8) & 255, (v) => (v >>> 16) & 255];
  const tint = (v, to, k) => { const c = ch.map((f) => Math.round(f(v) + (f(to) - f(v)) * k));
    return ((v & 0xff000000) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; };
  const shadeRef = (px, w, h, lx) => {
    const out = px.slice();
    const edge = (v, x, y) => { const u = x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x];
      if (!(u >>> 24)) return true; const d = ch.map((f) => f(v) - f(u)); return 2 * d[0] ** 2 + 4 * d[1] ** 2 + 3 * d[2] ** 2 > 3000; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = px[y * w + x]; if (!(v >>> 24)) continue;
      const lit = edge(v, x + lx, y) || edge(v, x, y - 1), sh = edge(v, x - lx, y) || edge(v, x, y + 1);
      if (lit !== sh) out[y * w + x] = lit ? tint(v, 0xffd6f6ff, 0.2) : tint(v, 0xff341a18, 0.2);
    }
    return out;
  };
  const outlineRef = (px, w, h, k = 0.62) => {
    const out = px.slice(), ink = [26, 20, 28];
    const dk = (v, s, c) => Math.round(((v >> s) & 255) + (c - ((v >> s) & 255)) * k) << s;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (px[i] >>> 24) continue;
      const nb = [x > 0 ? px[i - 1] : 0, x < w - 1 ? px[i + 1] : 0, y < h - 1 ? px[i + w] : 0, y > 0 ? px[i - w] : 0];
      const v = nb.find((u) => u >>> 24) ?? 0; if (!v) continue;
      out[i] = (0xff000000 | dk(v, 16, ink[2]) | dk(v, 8, ink[1]) | dk(v, 0, ink[0])) >>> 0;
    }
    return out;
  };
  const proxyRef = (px, w, h, f) => {
    const pw = w / f, ph = h / f, out = new Uint32Array(pw * ph), cnt = new Map();
    for (let cy = 0; cy < ph; cy++) for (let cx = 0; cx < pw; cx++) {
      cnt.clear();
      for (let k = 0; k < f * f; k++) { const v = px[(cy * f + ((k / f) | 0)) * w + cx * f + (k % f)]; if (v >>> 24) cnt.set(v, (cnt.get(v) ?? 0) + 1); }
      let best = 0, bn = 0; for (const [v, n] of cnt) if (n > bn) { best = v; bn = n; }
      out[cy * pw + cx] = best;
    }
    return out;
  };
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  // a few colors, near and far apart, some see-through: blocks with ties, blends and edges
  const pal = [0, 0, 0xff2020e0, 0xff2222e0, 0xffe02020, 0x80e02020, 0x7f202020, 0xff808080, 0x40ffffff, 0xff10f0a0];
  const pick = () => pal[Math.floor(rnd() * pal.length)];
  for (let t = 0; t < 60; t++) {
    const w = 1 + Math.floor(rnd() * 13), h = 1 + Math.floor(rnd() * 11);
    for (const ss of [1, 2, 3]) for (const cover of [1, 2, 3]) {
      const src = Uint32Array.from({ length: w * h * ss * ss }, pick);
      const want = modeRef(src, w, h, ss, cover);
      assert.deepEqual(P.modeDown(src, w, h, ss, cover), want, `modeDown ${w}x${h} ss ${ss} cover ${cover}`);
      const into = P.modeDownInto(src, [w, h, ss, cover], new Uint32Array(w * h + 5).fill(9));
      assert.deepEqual(into.subarray(0, w * h), want);
    }
    const px = Uint32Array.from({ length: w * h }, () => (rnd() < 0.3 ? 0 : (pick() | 0xff000000) >>> 0));
    for (const lx of [1, -1]) assert.deepEqual(shadeSprite(px, w, h, lx), shadeRef(px, w, h, lx), `shade ${w}x${h} ${lx}`);
    assert.deepEqual(P.outlineInto(new Uint32Array([...px, 5, 6]), w, h, new Uint32Array(w * h).fill(3)), outlineRef(px, w, h));
    assert.deepEqual(P.outline(px, w, h), outlineRef(px, w, h));
    // (in only the box round what is drawn, as the sprites are made: the same there, in an array of the box alone)
    const xs = [], ys = [];
    for (let i = 0; i < px.length; i++) if (px[i]) { xs.push(i % w); ys.push(Math.floor(i / w)); }
    if (xs.length) {
      const grow = (/** @type {number} */ m) => [Math.max(0, Math.min(...xs) - m), Math.max(0, Math.min(...ys) - m), Math.min(w, Math.max(...xs) + 1 + m), Math.min(h, Math.max(...ys) + 1 + m)];
      const [x0, y0, x1, y1] = grow(1), full = outlineRef(shadeRef(px, w, h, 1), w, h);
      const lit = shadeInto(px, w, h, 1, new Uint32Array(w * h).fill(0xff123456), grow(2));
      const cut = P.outlineInto(lit, w, h, new Uint32Array((x1 - x0) * (y1 - y0)), undefined, [x0, y0, x1, y1]);
      const im = new PixelImage(w, h, cut, [x0, y0, x1, y1]), whole = new PixelImage(w, h, full);
      const back = new Uint32Array(w * h);
      for (let y = im.by0; y < im.by1; y++) for (let x = im.bx0; x < im.bx1; x++) back[y * w + x] = im.px[im.at(x, y)];
      assert.deepEqual(back, full); assert.deepEqual(im.prof, whole.prof);
      assert.deepEqual([im.bx0, im.by0, im.bx1, im.by1], [whole.bx0, whole.by0, whole.bx1, whole.by1]);
    }
    for (const f of [2, 3]) {
      const fx = Uint32Array.from({ length: w * f * h * f }, pick);
      assert.deepEqual(proxyOf(fx, w * f, h * f, f), proxyRef(fx, w * f, h * f, f));
    }
  }
});
