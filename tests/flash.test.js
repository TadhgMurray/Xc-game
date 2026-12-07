// Things that made the race picture flash: the pixel palette pass must give the same colours
// for the same picture every frame; the sun dims as the weather turns instead of switching
// off; and in the behind view, ground marks next to the camera stay on the ground instead of
// being thrown across the sky. Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';

const P = await import('../js/render/pixel.js');
const { sunIn, sunGlow, easeTo } = await import('../js/render/skyEase.js');
const { ChaseView } = await import('../js/render/chase.js');
const { ChaseScenery, NEAR_BASIS } = await import('../js/render/chaseScenery.js');
const { COURSES, TRACKS } = await import('../js/data/courses.js');
const { RNG } = await import('../js/util.js');

// a frame's worth of colours: the palette's own, ones between them, and some far from all of them
function picture(pal, seed, n = 4000) {
  const R = new RNG(seed), d = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const a = pal[R.int(0, pal.length - 1)], b = pal[R.int(0, pal.length - 1)], t = R.next();
    const c = R.chance(0.1) ? [R.int(0, 255), R.int(0, 255), R.int(0, 255)] : a.map((v, k) => Math.round(v + (b[k] - v) * t));
    d.set([...c, 255], i * 4);
  }
  return { data: d, width: n, height: 1 };
}

test('pixel palette: fixed for a course, and the same picture always comes out the same', () => {
  for (const c of [...COURSES.slice(0, 6), ...TRACKS.slice(0, 3)]) {
    const p1 = P.scenePalette(c.theme, c), p2 = P.scenePalette(c.theme, c);
    assert.deepEqual(p1, p2, `${c.id}: palette rebuilt the same`);
    const q = new P.Quantizer(p1), fresh = new P.Quantizer(p2);
    const A = picture(p1, 7), B = picture(p1, 8);
    const once = q.apply({ ...A, data: A.data.slice() }).data;
    q.apply({ ...B, data: B.data.slice() }); // another frame in between fills the look-up cache
    const again = q.apply({ ...A, data: A.data.slice() }).data;
    assert.deepEqual(again, once, `${c.id}: a frame's colours don't depend on the frames before it`);
    assert.deepEqual(fresh.apply({ ...A, data: A.data.slice() }).data, once, `${c.id}: nor on the quantizer's history`);
  }
});

test('sky: the sun goes in gradually as rain darkens a clear sky', () => {
  assert.equal(sunIn('clear', 0), 0);
  assert.equal(sunIn('overcast', 0), 1);
  assert.equal(sunIn('clear', 0.5), 1);
  // no step bigger than a small fraction as the sky darkens a little at a time
  let prev = sunIn('clear', 0), worst = 0;
  for (let d = 0; d <= 0.6; d += 0.005) { const v = sunIn('clear', d); worst = Math.max(worst, Math.abs(v - prev)); prev = v; }
  assert.ok(worst < 0.06, `largest step ${worst}`);
  // the behind view's glow likewise
  let g0 = sunGlow({ dark: 0, fog: 0 }), gw = 0;
  for (let d = 0; d <= 0.6; d += 0.005) { const v = sunGlow({ dark: d, fog: 0 }); gw = Math.max(gw, Math.abs(v - g0)); g0 = v; }
  assert.ok(gw < 0.06, `largest glow step ${gw}`);
  assert.equal(sunGlow(null, 'fog'), 0);
  // and on screen it eases: a full switch takes more than a second at 60 frames a second
  let v = 0, frames = 0;
  while (v < 0.9 && frames < 1000) { v = easeTo(v, 1, 1 / 60); frames++; }
  assert.ok(frames > 60, `${frames} frames`);
  assert.ok(easeTo(0, 1, 1 / 60) < 0.05, 'one frame moves it only a little');
  assert.equal(easeTo(null, 0.7, 1 / 60), 0.7, 'the first frame starts where it is');
});

// A behind-view camera on a straight, flat course along x, 2.35 m up, looking a little down,
// with the real projection (chase.js) and ground placement (chaseScenery.js).
function camera() {
  const cv = Object.create(ChaseView.prototype);
  const pitch = 0.06;
  Object.assign(cv, {
    cam: { x: 0, y: 0, z: 2.35 }, cy_: 1, sy_: 0, cp_: Math.cos(pitch), sp_: Math.sin(pitch), F: 800, cx: 640, cyS: 317, cs: 0,
    at: (s) => ({ x: s, y: 0, tx: 1, ty: 0, k: 0 }), side: (a, off) => [a.x + a.ty * off, a.y - a.tx * off], z: () => 0,
  });
  const scn = Object.create(ChaseScenery.prototype);
  scn.cv = cv;
  return { cv, scn, horizon: cv.cyS - cv.F * Math.tan(pitch) };
}
const recorder = () => { const pts = []; return { pts, moveTo: (x, y) => pts.push([x, y]), lineTo: (x, y) => pts.push([x, y]), closePath() {} }; };

test('behind view: ground patches by the camera stay below the horizon', () => {
  const { scn, horizon } = camera();
  let drawn = 0;
  for (let s = 0.4; s < 40; s += 0.37) for (const off of [-30, -8, -2, 0, 3, 12, 35]) {
    const B = scn.basis(s, off, 0.35);
    if (!B) continue;
    for (const r of [0.5, 1.5, 4, 8]) {
      const ctx = recorder();
      scn.blob(ctx, B, [0, 0, r], Math.round(s * 100) + off);
      if (!ctx.pts.length) continue;
      drawn++;
      for (const [, y] of ctx.pts) assert.ok(y > horizon, `patch r ${r} at ${s.toFixed(2)} m, ${off} m across, reaches y ${Math.round(y)} above the horizon ${Math.round(horizon)}`);
    }
  }
  assert.ok(drawn > 500, `${drawn} patches checked`);
  // marks laid with the straight-line map start where the picture does, not under the camera
  assert.equal(scn.basis(1, 0), null);
  assert.ok(scn.basis(NEAR_BASIS + 0.5, 0));
});
