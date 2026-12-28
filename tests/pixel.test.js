// The pixel graphics style (js/render/pixel.js, pixelArt.js): the style setting and how saved
// choices carry over, the art-pixel size, the palette, the palette pass, sprite baking and the
// run cycle's frames. Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const P = await import('../js/render/pixel.js');
const { treePlan, treeBand, trunkRects } = await import('../js/render/pixelArt.js');
const { computePose, shoulderOf } = await import('../js/render/runner.js');
const { COURSES, TRACKS } = await import('../js/data/courses.js');
const { hexToRgb, mix } = await import('../js/util.js');

const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

test('pixel style: pixel is the sole graphics style', () => {
  assert.equal(P.styleFrom(null), 'pixel');
  assert.equal(P.styleFrom(undefined), 'pixel');
  assert.equal(P.styleFrom('pixel'), 'pixel');
  assert.equal(P.styleFrom('cartoon'), 'pixel');
  assert.equal(P.styleFrom('real'), 'pixel');
  assert.equal(P.styleFrom('something old'), 'pixel');
  assert.equal(P.nextStyle('pixel'), 'pixel');
});

test('pixel style: the scene always uses pixel art', async (t) => {
  const store = {};
  const had = globalThis.localStorage; t.after(() => { globalThis.localStorage = had; }); // (the tests after it, run in one go, keep theirs)
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const { Scene } = await import('../js/render/scene.js');
  const cv = () => ({ style: {}, getContext: () => ({}) });
  assert.equal(new Scene(cv()).style, 'pixel', 'nothing saved: pixel');
  for (const g of ['cartoon', 'real', 'pixel', 'sepia']) {
    store['harrier.gfx'] = JSON.stringify(g);
    const sc = new Scene(cv());
    assert.equal(sc.style, 'pixel');
    assert.equal(sc.pixel, true);
    assert.equal(sc.gfx, 'real', 'the pixel style draws the detailed pass');
  }
  const sc = new Scene(cv()); sc.setGfx('cartoon');
  assert.equal(JSON.parse(store['harrier.gfx']), 'pixel', 'always saves pixel');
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

test('pixel style: ramps darken toward blue and lighten toward warm', () => {
  for (const hex of ['#6f8f3f', '#8a6a48', '#b5523b', '#7fa9d6']) {
    const r = P.ramp(hex, 9);
    assert.equal(r.length, 9);
    for (let i = 1; i < r.length; i++) assert.ok(lum(r[i]) > lum(r[i - 1]), `${hex} gets lighter step by step`);
    // against plain darkening and lightening (toward black and white) by the same amount
    const mid = hexToRgb(hex), dark = r[0], light = r[8];
    const black = mid.map((v) => v * 0.2), white = mid.map((v) => v + (255 - v) * 0.6);
    assert.ok(dark[2] - dark[0] > black[2] - black[0], `${hex}: the shadow leans blue`);
    assert.ok(light[0] - light[2] > white[0] - white[2], `${hex}: the light leans warm`);
  }
});

test('pixel style: every course gets a limited natural palette that covers its own colors', () => {
  for (const c of [...COURSES, ...(TRACKS || [])]) {
    const pal = P.scenePalette(c.theme, c), gray = !!c.weather && c.weather !== 'clear'; // (a gray sky's shades besides)
    assert.ok(pal.length >= 40 && pal.length <= (c.weather === 'fog' ? 990 : gray ? 700 : 560), `${c.id}: ${pal.length} colors`);
    for (const k of ['grass', 'rough', 'dirt']) {
      const want = hexToRgb(c.theme[k]);
      const best = Math.min(...pal.map((q) => P.dist2(q, want)));
      assert.ok(best < 9 * 12 * 12, `${c.id}: ${k} is in the palette (${best})`);
    }
    for (const q of pal) assert.ok(q.every((v) => Number.isInteger(v) && v >= 0 && v <= 255));
  }
});

test('pixel style: the palette pass snaps, leaves uniform colors alone and is the same every time', () => {
  const c = COURSES[0];
  const Q = new P.Quantizer(P.scenePalette(c.theme, c));
  const img = (px) => ({ width: px.length, height: 1, data: Uint8ClampedArray.from(px.flatMap((p) => [...p, 255])) });
  const grass = hexToRgb(c.theme.grass);
  const near = grass.map((v) => v + 3);
  const a = Q.apply(img([near, [250, 10, 200], [12, 200, 30]]));
  const out = [...a.data];
  // a near-grass color lands on a palette color
  const got = out.slice(0, 3);
  assert.ok(Q.pal.some((q) => q[0] === got[0] && q[1] === got[1] && q[2] === got[2]), 'snapped to the palette');
  // a loud color far from anything natural is left as it is
  assert.deepEqual(out.slice(4, 7), [250, 10, 200]);
  // kept (sprite) colors are never touched
  Q.keep((12 << 16) | (200 << 8) | 30);
  const b = Q.apply(img([near, [250, 10, 200], [12, 200, 30]]));
  assert.deepEqual([...b.data].slice(8, 11), [12, 200, 30]);
  assert.deepEqual([...b.data].slice(0, 3), got, 'the same answer every time');
  // palette colors map to themselves, or to one so near it shares their place in the table (4 levels a side)
  for (const q of Q.pal) [...Q.apply(img([q])).data].slice(0, 3).forEach((v, i) => assert.ok(Math.abs(v - q[i]) <= 4, `${q}`));
});

test('pixel style: sprite baking keeps thin limbs, picks the commonest color and outlines', () => {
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
  assert.equal(px[1 * w + 4], BLUE, 'the commonest color wins over a blend');
  assert.equal(px[0], 0, 'empty stays empty');
  const o = P.outline(px, w, h);
  assert.ok(o[1] >>> 24 && o[1] !== RED, 'a darker edge beside the limb');
  const r = o[1] & 255, rr = RED & 255;
  assert.ok(r < rr, 'the edge is darker than the limb');
  assert.equal(P.spriteColors(px).size, 2);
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
  // neighboring frames differ: the cycle moves every frame
  for (let f = 0; f < P.FRAMES; f++) {
    const a = computePose(P.phaseOf(f), o), b = computePose(P.phaseOf((f + 1) % P.FRAMES), o);
    let d = 0;
    for (const k of [0, 1]) d += Math.abs(a.legs[k].kx - b.legs[k].kx) + Math.abs(a.legs[k].ax - b.legs[k].ax) + Math.abs(a.legs[k].ay - b.legs[k].ay) + Math.abs(a.arms[k].hx - b.arms[k].hx);
    assert.ok(d > 0.05, `frame ${f} to ${f + 1}: ${d}`);
  }
});

test('side-view arms: a pendulum swing, hand forward of the body, never up at the chin, elbow open behind', () => {
  for (const o of [{ height: 1.75, gait: 1, arm: 1, intensity: 1, lean: 0.12 }, { height: 1.62, gait: 1.05, arm: 1.1, intensity: 1.45, lean: 0.07 }, { height: 1.85, gait: 0.95, arm: 0.9, intensity: 1, lean: 0.14 }]) {
    const poses = [];
    for (let f = 0; f < P.FRAMES; f++) poses.push(computePose(P.phaseOf(f), o));
    for (const side of [0, 1]) {
      const at = poses.map((p) => { const S = shoulderOf(p, p.k); return { x: S.x + p.arms[side].hx, y: S.y + p.arms[side].hy, top: p.hipY + p.sy, ef: p.arms[side].ef, sa: p.arms[side].sa }; });
      const xs = at.map((h) => h.x);
      assert.ok(Math.max(...xs) - Math.min(...xs) > 0.2, 'the hand swings');
      assert.ok(Math.max(...xs) > 0.2, 'the hand comes forward in front of the body');
      if (o.intensity <= 1) for (const h of at) assert.ok(h.y < h.top - 0.08, 'the hand never comes up to the chin at a steady pace');
      const aB = at.reduce((m, h) => (h.sa < m.sa ? h : m)), aF = at.reduce((m, h) => (h.sa > m.sa ? h : m));
      assert.ok(aB.ef < aF.ef, 'the elbow is more open at the back than in front');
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

test('pixel style: no band of a gray sky goes to a shade of its own', () => {
  for (const c of COURSES) {
    if (c.indoor || c.track) continue;
    const Q = new P.Quantizer(P.scenePalette(c.theme, c, true)), [s0, s1] = c.theme.sky;
    for (const dark of [0.15, 0.3, 0.45, 0.6]) {
      const a = mix(s0, '#3c4a5c', 0.12 + dark * 0.4), b = mix(mix(mix(s0, '#ffffff', 0.4), s1, 0.3), '#9aa0a6', dark * 0.35); // (as chaseBaked.js sky() has them)
      const e = mix(mix(mix(s1, s0, 0.18), '#ffffff', 0.08), '#c8ccd0', dark * 0.3);
      for (let k = 0; k <= 18; k++) {
        const t = k / 18, rgb = hexToRgb(mix(t < 0.62 ? mix(a, b, t / 0.62) : mix(b, e, (t - 0.62) / 0.38), '#4a525c', dark * 0.45));
        const got = Q.nearest(...rgb), d = P.dist2(rgb, [got >> 16, (got >> 8) & 255, got & 255]);
        assert.ok(got >= 0 && d < 40, `${c.id}: band ${k} at ${dark} is ${d} off`);
      }
    }
  }
});

test("fall's leaves keep their reds from light to shade, and nothing else is made one of them", () => {
  const c = /** @type {any} */ (COURSES.find((q) => q.theme.trees === 'autumn')), leaf = P.leafShades(), pal = P.scenePalette(c.theme, c);
  const Q = new P.Quantizer(pal, [], leaf), old = new P.Quantizer(pal), hex = (/** @type {number[]} */ q) => (q[0] << 16) | (q[1] << 8) | q[2];
  assert.ok(leaf.length > 12);
  for (const q of leaf) assert.ok([hex(q), old.nearest(q[0], q[1], q[2])].includes(Q.nearest(q[0], q[1], q[2])));
  for (const [r, g, b] of [[226, 35, 26], [213, 35, 27], [90, 120, 60], [120, 96, 70], [245, 196, 0], [31, 95, 191]]) assert.equal(Q.nearest(r, g, b), old.nearest(r, g, b), `${r}, ${g}, ${b}`);
});

test('palette: dull grass stays grass, not the gray of a stone', () => {
  for (const c of COURSES.filter((_, i) => i % 5 === 0)) {
    const Q = new P.Quantizer(P.scenePalette(c.theme, c));
    for (const h of [c.theme.grass, c.theme.rough]) for (const lit of P.ramp(h, 7, 0.4, 0.3)) for (let k = 0; k <= 0.6; k += 0.05) {
      const was = lit, l = was[0] * 0.3 + was[1] * 0.59 + was[2] * 0.11;
      const [r, g, b] = was.map((v) => Math.round(v + (l - v) * k)), q = Q.nearest(r, g, b), at = [q >> 16, (q >> 8) & 255, q & 255];
      assert.ok(q >= 0 && P.dist2(at, [r, g, b]) < 330, `${c.id} ${h}, ${k.toFixed(2)} gray: ${at} for ${[r, g, b]}`);
    }
  }
});

test('palette: in fog the ground fades into it evenly, with no line across the path where it changes color', () => {
  for (const c of COURSES.filter((_, i) => i % 9 === 0)) {
    const Q = new P.Quantizer(P.scenePalette(c.theme, c, 'fog')), air = hexToRgb(c.theme.sky[1]);
    for (const h of [c.theme.dirt, c.theme.grass, c.theme.rough]) {
      const was = hexToRgb(h); let last = -1;
      for (let f = 0; f <= 0.8; f += 0.01) {
        const [r, g, b] = was.map((v, i) => Math.round(v + (air[i] - v) * f)), q = Q.nearest(r, g, b), at = [q >> 16, (q >> 8) & 255, q & 255];
        assert.ok(q >= 0 && P.dist2(at, [r, g, b]) < 160, `${c.id} ${h} at ${f.toFixed(2)}: ${at} for ${[r, g, b]}`);
        if (last >= 0) assert.ok(P.dist2(at, [last >> 16, (last >> 8) & 255, last & 255]) < 420, `${c.id} ${h} jumps at ${f.toFixed(2)}`);
        last = q;
      }
    }
  }
});
