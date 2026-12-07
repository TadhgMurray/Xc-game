// The pixel graphics style (js/render/pixel.js, pixelArt.js): the style setting and how saved
// choices carry over, the art-pixel size, the palette, the palette pass, sprite baking and the
// run cycle's frames. Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const P = await import('../js/render/pixel.js');
const { treePlan, treeBand, trunkRects } = await import('../js/render/pixelArt.js');
const { computePose, shoulderOf } = await import('../js/render/runner.js');
const { COURSES, TRACKS } = await import('../js/data/courses.js');
const { hexToRgb } = await import('../js/util.js');

const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

test('pixel style: the default for new players, saved choices kept', () => {
  assert.equal(P.styleFrom(null), 'pixel');
  assert.equal(P.styleFrom(undefined), 'pixel');
  assert.equal(P.styleFrom('pixel'), 'pixel');
  assert.equal(P.styleFrom('real'), 'real');
  assert.equal(P.styleFrom('cartoon'), 'cartoon');
  assert.equal(P.styleFrom('something old'), 'pixel');
  // G cycles through all three and comes back
  let s = 'pixel'; const seen = new Set();
  for (let i = 0; i < 3; i++) { seen.add(s); s = P.nextStyle(s); }
  assert.equal(s, 'pixel'); assert.equal(seen.size, 3);
});

test('pixel style: the scene picks up the saved choice', async () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const { Scene } = await import('../js/render/scene.js');
  const cv = () => ({ style: {}, getContext: () => ({}) });
  assert.equal(new Scene(cv()).style, 'pixel', 'nothing saved: pixel');
  for (const g of ['real', 'cartoon', 'pixel']) {
    store['harrier.gfx'] = JSON.stringify(g);
    const sc = new Scene(cv());
    assert.equal(sc.style, g);
    assert.equal(sc.pixel, g === 'pixel');
    assert.equal(sc.gfx, g === 'cartoon' ? 'cartoon' : 'real', 'the pixel style draws the realistic detail');
  }
  store['harrier.gfx'] = JSON.stringify('sepia');
  assert.equal(new Scene(cv()).style, 'pixel');
  const sc = new Scene(cv()); sc.setGfx('cartoon');
  assert.equal(JSON.parse(store['harrier.gfx']), 'cartoon', 'a change is saved');
});

test('pixel style: art pixels are whole device pixels, about 300-480 across', () => {
  for (const [w, dpr] of [[1280, 1], [1920, 1], [1440, 2], [390, 2], [390, 3], [664, 2], [800, 1.5], [360, 2.625]]) {
    const A = P.artScale(w, dpr);
    assert.ok(Number.isInteger(A) && A >= 1, `${w}@${dpr}: ${A}`);
    const across = (w * dpr) / A;
    assert.ok(across >= 130 && across <= 500, `${w}@${dpr}: ${across} art pixels across`);
  }
  assert.equal(P.artScale(1280, 1), 3);
});

test('pixel style: ramps darken towards blue and lighten towards warm', () => {
  for (const hex of ['#6f8f3f', '#8a6a48', '#b5523b', '#7fa9d6']) {
    const r = P.ramp(hex, 9);
    assert.equal(r.length, 9);
    for (let i = 1; i < r.length; i++) assert.ok(lum(r[i]) > lum(r[i - 1]), `${hex} gets lighter step by step`);
    // against plain darkening and lightening (towards black and white) by the same amount
    const mid = hexToRgb(hex), dark = r[0], light = r[8];
    const black = mid.map((v) => v * 0.2), white = mid.map((v) => v + (255 - v) * 0.6);
    assert.ok(dark[2] - dark[0] > black[2] - black[0], `${hex}: the shadow leans blue`);
    assert.ok(light[0] - light[2] > white[0] - white[2], `${hex}: the light leans warm`);
  }
});

test('pixel style: every course gets a limited natural palette that covers its own colours', () => {
  for (const c of [...COURSES, ...(TRACKS || [])]) {
    const pal = P.scenePalette(c.theme, c);
    assert.ok(pal.length >= 40 && pal.length <= 200, `${c.id}: ${pal.length} colours`);
    for (const k of ['grass', 'rough', 'dirt']) {
      const want = hexToRgb(c.theme[k]);
      const best = Math.min(...pal.map((q) => P.dist2(q, want)));
      assert.ok(best < 9 * 12 * 12, `${c.id}: ${k} is in the palette (${best})`);
    }
    for (const q of pal) assert.ok(q.every((v) => Number.isInteger(v) && v >= 0 && v <= 255));
  }
});

test('pixel style: the palette pass snaps, leaves kit colours alone and is the same every time', () => {
  const c = COURSES[0];
  const Q = new P.Quantizer(P.scenePalette(c.theme, c));
  const img = (px) => ({ width: px.length, height: 1, data: Uint8ClampedArray.from(px.flatMap((p) => [...p, 255])) });
  const grass = hexToRgb(c.theme.grass);
  const near = grass.map((v) => v + 3);
  const a = Q.apply(img([near, [250, 10, 200], [12, 200, 30]]));
  const out = [...a.data];
  // a near-grass colour lands on a palette colour
  const got = out.slice(0, 3);
  assert.ok(Q.pal.some((q) => q[0] === got[0] && q[1] === got[1] && q[2] === got[2]), 'snapped to the palette');
  // a loud colour far from anything natural is left as it is
  assert.deepEqual(out.slice(4, 7), [250, 10, 200]);
  // kept (sprite) colours are never touched
  Q.keep((12 << 16) | (200 << 8) | 30);
  const b = Q.apply(img([near, [250, 10, 200], [12, 200, 30]]));
  assert.deepEqual([...b.data].slice(8, 11), [12, 200, 30]);
  assert.deepEqual([...b.data].slice(0, 3), got, 'the same answer every time');
  // palette colours map to themselves
  for (const q of Q.pal.slice(0, 40)) assert.deepEqual([...Q.apply(img([q])).data].slice(0, 3), q.map((v) => v), `${q}`);
});

test('pixel style: sprite baking keeps thin limbs, picks the commonest colour and outlines', () => {
  const ss = 3, w = 6, h = 4, W = w * ss;
  const src = new Uint32Array(W * h * ss);
  const RED = 0xff2020e0, BLUE = 0xffe02020, BLEND = 0xff808080;
  // a limb one subpixel wider than a third of a pixel, down column 2
  for (let y = 0; y < h * ss; y++) { src[y * W + 2 * ss + 1] = RED; src[y * W + 2 * ss + 2] = RED; }
  // a block of blue in pixel (4, 1) with one blended subpixel
  for (let y = ss; y < 2 * ss; y++) for (let x = 4 * ss; x < 5 * ss; x++) src[y * W + x] = BLUE;
  src[ss * W + 4 * ss] = BLEND;
  const px = P.modeDown(src, w, h, ss, 3);
  for (let y = 0; y < h; y++) assert.equal(px[y * w + 2], RED, 'the thin limb stays solid');
  assert.equal(px[1 * w + 4], BLUE, 'the commonest colour wins over a blend');
  assert.equal(px[0], 0, 'empty stays empty');
  const o = P.outline(px, w, h);
  assert.ok(o[1] >>> 24 && o[1] !== RED, 'a darker edge beside the limb');
  const r = o[1] & 255, rr = RED & 255;
  assert.ok(r < rr, 'the edge is darker than the limb');
  assert.equal(P.spriteColours(px).size, 2);
});

test('pixel style: an 8-frame run cycle that shows both legs forward', () => {
  assert.equal(P.FRAMES, 8);
  const seen = new Set();
  for (let f = 0; f < P.FRAMES; f++) { assert.equal(P.frameOf(P.phaseOf(f)), f); assert.equal(P.frameOf(P.phaseOf(f) + Math.PI * 2 * 3), f); seen.add(f); }
  assert.equal(P.frameOf(-0.1), 7);
  const o = { height: 1.75, gait: 1, arm: 1, intensity: 1, lean: 0.12 };
  const front = [];
  for (let f = 0; f < P.FRAMES; f++) { const p = computePose(P.phaseOf(f), o); front.push(p.legs[0].fx > p.legs[1].fx ? 0 : 1); }
  assert.ok(front.includes(0) && front.includes(1), 'each leg leads in some frames');
  // neighbouring frames differ: the cycle moves every frame
  for (let f = 0; f < P.FRAMES; f++) {
    const a = computePose(P.phaseOf(f), o), b = computePose(P.phaseOf((f + 1) % P.FRAMES), o);
    let d = 0;
    for (const k of [0, 1]) d += Math.abs(a.legs[k].kx - b.legs[k].kx) + Math.abs(a.legs[k].ax - b.legs[k].ax) + Math.abs(a.legs[k].ay - b.legs[k].ay) + Math.abs(a.arms[k].hx - b.arms[k].hx);
    assert.ok(d > 0.05, `frame ${f} to ${f + 1}: ${d}`);
  }
});

test('side-view arms: eight different poses, back past the hip, the elbow open behind and bent in front', () => {
  const deg = 180 / Math.PI;
  for (const o of [{ height: 1.75, gait: 1, arm: 1, intensity: 1, lean: 0.12 }, { height: 1.62, gait: 1.05, arm: 1.1, intensity: 1.45, lean: 0.07 }, { height: 1.85, gait: 0.95, arm: 0.9, intensity: 1, lean: 0.14 }]) {
    const poses = [];
    for (let f = 0; f < P.FRAMES; f++) poses.push(computePose(P.phaseOf(f), o));
    for (const side of [0, 1]) {
      const hands = poses.map((p) => [p.arms[side].hx, p.arms[side].hy, p.arms[side].ex, p.arms[side].ey]);
      // no frame repeats another's arm (the old swing held four poses for two frames each)
      for (let a = 0; a < hands.length; a++) for (let b = a + 1; b < hands.length; b++) {
        const d = Math.hypot(hands[a][0] - hands[b][0], hands[a][1] - hands[b][1]) + Math.hypot(hands[a][2] - hands[b][2], hands[a][3] - hands[b][3]);
        assert.ok(d > 0.015, `${JSON.stringify(o)} arm ${side}: frames ${a} and ${b} look the same (${d.toFixed(3)})`);
      }
      // the hand, from where the arm hangs on the body, in the figure's metres (the hip at x = 0)
      const at = poses.map((p) => { const S = shoulderOf(p, p.k); return { x: S.x + p.arms[side].hx, y: S.y + p.arms[side].hy, ex: S.x + p.arms[side].ex, sx: S.x, k: p.k, hipY: p.hipY, top: p.hipY + p.sy, ef: p.arms[side].ef, sa: p.arms[side].sa }; });
      const back = at.reduce((m, h) => (h.x < m.x ? h : m)), front = at.reduce((m, h) => (h.x > m.x ? h : m));
      // the elbow where the upper arm is furthest back and furthest forward
      const aB = at.reduce((m, h) => (h.sa < m.sa ? h : m)), aF = at.reduce((m, h) => (h.sa > m.sa ? h : m));
      // the hand swings back past the front of the hip (half its width ahead of the middle), at
      // hip height, and the elbow goes behind the back
      assert.ok(back.x < 0.06 * back.k && Math.abs(back.y - back.hipY) < 0.1, `the hand comes back to the hip: ${back.x.toFixed(3)}, ${(back.y - back.hipY).toFixed(3)}`);
      assert.ok(Math.min(...at.map((h) => h.ex - h.sx)) < -0.12 * back.k, 'the elbow goes behind the back');
      assert.ok(front.x > 0.24, 'the hand comes forward in front of the body');
      for (const h of at) assert.ok(h.y < h.top - 0.08, 'the hand never comes up to the chin');
      const open = (h) => (Math.PI - h.ef) * deg;
      assert.ok(open(aB) > open(aF) + 25, `elbow ${open(aB).toFixed(0)} deg at the back, ${open(aF).toFixed(0)} in front`);
      assert.ok(open(aB) > 95 && open(aB) < 125 && open(aF) > 55 && open(aF) < 80, `elbow ${open(aB).toFixed(0)} / ${open(aF).toFixed(0)}`);
    }
  }
});

test('pixel style: size bands step evenly and trees keep their shape at every size', () => {
  let last = 0;
  for (let k = 1; k < 120; k += 0.5) { const b = P.band(k); assert.ok(b >= last, 'bands never shrink as size grows'); assert.ok(Math.abs(b - k) <= 0.5 + k * 0.035, `${k} → ${b}`); last = b; }
  for (const h of [8, 20, 60, 150, 239, 300, 700]) { const b = treeBand(h); assert.ok(b >= 6 && Math.abs(b - h) / h < 0.45, `tree ${h} → ${b}`); }
  for (const kind of ['autumn', 'conifer', 'eucalyptus', 'bare', 'poplar', 'palm']) {
    const a = treePlan(kind, 1234, true), b = treePlan(kind, 1234, true);
    assert.deepEqual(a, b, `${kind}: the same seed gives the same tree`);
    for (const q of a.clumps || []) {
      assert.ok(q[0] - q[2] >= 0.5 - a.wk / 2 - 1e-9 && q[0] + q[2] <= 0.5 + a.wk / 2 + 1e-9, `${kind}: clumps inside the sprite`);
      assert.ok(q[1] + q[2] <= 1 + 1e-9, `${kind}: under the top`);
    }
  }
});

test('pixel style: posterizing gives a few flat tones and snaps alpha to set levels', () => {
  const d = new Uint8ClampedArray([40, 40, 40, 255, 44, 42, 40, 255, 200, 200, 200, 255, 196, 198, 206, 255, 120, 120, 120, 40]);
  const cs = P.posterizeData(d, 2, { alpha: [0, 1] });
  assert.equal(cs.length, 2);
  const px = (i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]].join();
  assert.equal(px(0), px(1), 'the dark pair share a tone');
  assert.equal(px(2), px(3), 'the light pair share a tone');
  assert.notEqual(px(0), px(2));
  assert.deepEqual([d[3], d[7], d[19]], [255, 255, 0], 'alpha snapped to 0 or 1');
});

test('pixel style: a near trunk is drawn the same each time, inside its outline, lit on the sun side', () => {
  const P0 = treePlan('autumn', 4321, true);
  const a = trunkRects(P0, 200, 400, 360, 1), b = trunkRects(P0, 200, 400, 360, 1);
  assert.deepEqual(a, b, 'seeded: no shimmer');
  assert.ok(a.length > 20);
  const half = (360 * 0.045) / 2;
  for (const [x, y, w, h] of a) {
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && w === 1 && h >= 1, 'whole art pixels');
    assert.ok(Math.abs(x + 0.5 - 200) < half * 1.7 + 2 && y + h <= 400 && y >= 400 - 360, 'inside the trunk');
  }
  const col = (x) => a.find((r) => r[0] === x && r[1] + r[3] === 400 && r[3] > 50)?.[4];
  const lumH = (h) => lum(hexToRgb(h));
  assert.ok(lumH(col(Math.round(200 + half * 0.85))) > lumH(col(Math.round(200 - half * 0.85))), 'brighter on the sun side');
  assert.deepEqual(trunkRects(treePlan('palm', 1, true), 200, 400, 360, 1), []);
});
