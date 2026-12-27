// The seats and boards of a stadium, from behind: each is drawn where it is in the world, whichever way the camera has gone, and the strips
// they are drawn in are cut at places on the track.
import test from 'node:test';
import assert from 'node:assert/strict';

const { PlaneLayer } = await import('../js/render/planeLayer.js');
const { trackStep } = await import('../js/render/trackScenery.js');
const { TRACKS } = await import('../js/data/courses.js');
const { INDOOR_TRACKS } = await import('../js/data/indoor.js');
const { ovalOf } = await import('../js/data/oval.js');

const W = 427, H = 240, TW = 960, TH = 288;
/** a texture whose every pixel says which one it is */
const tex = { px: new Uint32Array(TW * TH).map((_, i) => i + 1), w: TW, h: TH };
const layer = (m = [1, 0, 0, 1, 0, 0]) => {
  const L = new PlaneLayer(), [a, b, c, d, e, f] = m;
  Object.assign(L, { w: W, h: H, x: {}, buf: new Uint32Array(W * H), lo: new Float64Array(H), hi: new Float64Array(H) });
  L.begin(/** @type {any} */ ({ canvas: { width: W, height: H }, getTransform: () => ({ a, b, c, d, e, f }) }));
  return L;
};
/** a stand beside a straight, 22 m deep and 15 m high, from a camera 2.6 m up */
const proj = (x, y, z) => ({ x: W / 2 + (x / y) * 260, y: 85 - ((z - 2.6) / y) * 260, d: y, k: 260 / y });

/** how far off each pixel of a strip's seats is, at most and on average */
function offBy(near, len, at, x0 = 7, m = [1, 0, 0, 1, 0, 0]) {
  const L = layer(m), P = (x, z) => [proj(x, near, z), proj(x, near + len, z)], [A0, B0] = P(x0, 1), [A1, B1] = P(x0 + 22, 16);
  assert.ok(L.plane(A0, B0, A1, B1, { tex, u: [at, at + len * 24], v: [TH, 0], w: [len, len] }));
  const own = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : L.buf[y * W + x]);
  let n = 0, sum = 0, most = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (![0, 2, -2].every((d) => own(x + d, y) && own(x, y + d))) continue; // (what is past an edge is what is at it)
    const i = own(x, y) - 1, t = 1 - (Math.floor(i / TW) + 0.5) / TH, p = proj(x0 + 22 * t, near + ((i % TW) + 0.5 - at) / 24, 1 + 15 * t);
    const e = Math.hypot(m[0] * p.x + m[2] * p.y + m[4] - x - 0.5, m[1] * p.x + m[3] * p.y + m[5] - y - 0.5);
    n++; sum += e; most = Math.max(most, e);
  }
  return { n, mean: sum / n, most };
}

test('every pixel of a stand is what is there in the world, near and far', () => {
  for (const [near, len] of [[11, 5 / 3], [14, 5 / 3], [18, 10 / 3], [30, 10 / 3]]) {
    const { n, mean, most } = offBy(near, len, 100);
    assert.ok(n > 100, `${near} m: ${n}`);
    // (a seat there is up to three pixels of the picture across)
    assert.ok(mean < 1.5 && most < 5, `${near} m: ${mean.toFixed(2)} on average, ${most.toFixed(2)} at most`);
  }
});
test('it is so with the camera leaning too', () => {
  const c = Math.cos(0.12), s = Math.sin(0.12), m = [c, s, -s, c, 20, -30];
  assert.ok(offBy(12, 5 / 3, 100, 7, m).mean < 1.5);
});
test('one strip and the same stretch in two show the same people in the same places', () => {
  const one = layer(), two = layer(), P = (s, x, z) => proj(x, s, z);
  const put = (L, s, len) => L.plane(P(s, 7, 1), P(s + len, 7, 1), P(s, 29, 16), P(s + len, 29, 16), { tex, u: [s * 24, (s + len) * 24], v: [TH, 0], w: [len, len] });
  put(one, 12, 6); put(two, 15, 3); put(two, 12, 3);
  let n = 0, off = 0;
  for (let i = 0; i < W * H; i++) if (one.buf[i] && two.buf[i]) {
    const a = one.buf[i] - 1, b = two.buf[i] - 1;
    n++; if (Math.abs((a % TW) - (b % TW)) > 3 || Math.abs(Math.floor(a / TW) - Math.floor(b / TW)) > 3) off++;
  }
  assert.ok(n > 2000 && off / n < 0.02, `${off} of ${n}`);
});
test('a plane edge on, or out of the picture, is nothing to draw', () => {
  const L = layer(), p = proj(0, 10, 1), lay = { tex, u: [0, 40], v: [TH, 0], w: [2, 2] };
  assert.equal(L.plane(p, p, p, p, /** @type {any} */ (lay)), false);
  L.plane(proj(90, 10, 1), proj(90, 12, 1), proj(99, 10, 9), proj(99, 12, 9), /** @type {any} */ (lay));
  assert.ok(L.buf.every((v) => v === 0));
});

test('a track is cut in the same places wherever the camera is, a stand beginning at one', () => {
  for (const course of [...TRACKS, ...INDOOR_TRACKS]) {
    const lap = ovalOf(course).lap, view = /** @type {any} */ ({ lap, lapPos: (s) => ((s % lap) + lap) % lap, sc: { course } });
    const cuts = (from) => { const o = []; for (let s = from, i = 0; s < from + lap && i < 2000; i++) { s += trackStep(view, s, 3); o.push(view.lapPos(s + 1e-6).toFixed(2)); } return o; };
    const all = new Set(cuts(0));
    for (const from of [0.6, 1.234, 47.9, lap - 0.3]) for (const p of cuts(from)) assert.ok(all.has(p), `${course.id}: ${p} from ${from}`);
    for (const [p0] of course.stands ?? []) assert.ok(all.has(view.lapPos(p0 + 1e-6).toFixed(2)), `${course.id}: a stand at ${p0}`);
    for (const far of [1.5, 2, 3, 6, 10, 18]) for (let s = 0; s < lap; s += 0.37) {
      const d = trackStep(view, s, far);
      assert.ok(d >= 0.02 && d <= far * 1.26 + 0.02, `${course.id}: ${d} for ${far} at ${s}`);
    }
  }
});
