// The rope, its stakes and Mt. SAC's fences go into the 3D picture from kept numbers (js/render/stillProps.js): what
// goes in must be what their drawing functions put there through the stand-in canvas, number for number.
import test from 'node:test';
import assert from 'node:assert/strict';

const { hexInt, mix, clamp } = await import('../js/util.js');
const { record, drawStill, drawRope, drawStake, stakeAt } = await import('../js/render/stillProps.js');
const { GroundGL, RecCtx } = await import('../js/render/chaseGL.js');
const { ChaseView } = await import('../js/render/chase.js');
const { ropeWorld, ROPE, rope, stake } = await import('../js/render/chaseProps.js');
const { SIDE } = await import('../js/render/sceneryShared.js');

/** a batch with nothing behind it: GroundGL's own push, fan and solid, no graphics card */
function batch() {
  const g = Object.create(GroundGL.prototype), sv = new Float32Array(7 * 4 * 64);
  Object.assign(g, { cv: { width: 1280, height: 720 }, white: {}, sv, sc: new Uint32Array(sv.buffer), sn: 0, runs: [], bn: 0, bm: 0, boxes: new Float64Array(64), profs: [],
    dirty: [Infinity, Infinity, -Infinity, -Infinity], out: () => false });
  g.whiteEntry = { t: g.white, u0: 0.25 / 2048, v0: 0.5 / 4096, su: 0, sv: 0, f: 0, px: 0, atlas: true };
  return g;
}
const AIR = { sky: hexInt('#b9cfe0'), fogD: 850, fogK: 0.26 };
const fog = (/** @type {string} */ c, /** @type {number} */ d) => mix(c, '#b9cfe0', clamp(d / AIR.fogD, 0, 1) * AIR.fogK);
/** the view from (x, y), z up, looking along yaw, down by pitch, on a course that runs east on rolling ground */
function view(x = 0, y = 0, z = 2.3, yaw = 0.1, pitch = 0.12) {
  const v = Object.create(ChaseView.prototype);
  Object.assign(v, { cam: { x, y, z }, cy_: Math.cos(yaw), sy_: Math.sin(yaw), cp_: Math.cos(pitch), sp_: Math.sin(pitch), F: 890, cx: 640, cyS: 300, gnd: {}, terrain: null,
    sc: { pp: {}, time: 3.7, W: 1280, sunDir: 1 }, glv: {} });
  v.at = (/** @type {number} */ s) => ({ x: s, y: 0, tx: 1, ty: 0, k: 0 }); v.hw = () => 3.1;
  v.z = (/** @type {number} */ s) => Math.sin(s / 9) * 0.6; v.xslope = (/** @type {any} */ _a, /** @type {number} */ off) => off * 0.05; v.bank = v.xslope;
  return v;
}
const same = (/** @type {any} */ a, /** @type {any} */ b, /** @type {string} */ what) => {
  assert.equal(b.sn, a.sn, `${what}: as many vertices`);
  assert.deepEqual([...b.sc.subarray(0, b.sn)], [...a.sc.subarray(0, a.sn)], `${what}: the same numbers, bit for bit`);
  assert.deepEqual(b.runs.map((/** @type {any} */ r) => r.slice(1)), a.runs.map((/** @type {any} */ r) => r.slice(1)), `${what}: the same run`);
  if (a.sn) assert.deepEqual(b.dirty, a.dirty, `${what}: the same part of the picture`);
};
/** @param {any} v @param {number[]} M @param {number} d @param {(ctx: any) => void} draw */
const through = (v, M, d, draw) => {
  const g = batch(), r = /** @type {any} */ (new RecCtx(g, /** @type {any} */ ({ canvas: g.cv, globalAlpha: 1 })));
  r.base = M; r.begin(d); draw(r); assert.ok(r.end()); return g;
};
const MATS = [[1, 0, 0, 1, 0, 0], [2, 0, 0, 2, 0, 0], [1.5 * Math.cos(0.03), 1.5 * Math.sin(0.03), -1.5 * Math.sin(0.03), 1.5 * Math.cos(0.03), 4, -7]];

test('a rope and a stake go in as their drawing puts them, near and far, the picture turned or not', () => {
  for (const M of MATS) for (let s = -2; s < 220; s += 2) for (const side of [-1, 1]) {
    const v = view(), it = { s, side }, d = Math.max(0.4, s - 0.6), g = batch(), q = batch();
    const R = ropeWorld(v, s, side), o = (((s >> 1) & 255) << 1 | (side > 0 ? 1 : 0)) * 15;
    drawRope(v, g, R, o, hexInt(ROPE), d, M, AIR);
    same(through(v, M, d, (c) => rope(v, c, it, fog)), g, `rope at ${s}`);
    drawStake(v, q, stakeAt(v, s, side), it, d, M, AIR);
    same(through(v, M, d, (c) => stake(v, c, it, fog)), q, `stake at ${s}`);
  }
});

test('a kept fence goes in as its drawing puts it, the lens ahead of it, beside it and past its near end', () => {
  // (faces in one color, darkened, see-through, and a column's four, two of them drawn)
  const fence = (/** @type {number} */ x) => (/** @type {any} */ v, /** @type {any} */ ctx, /** @type {any} */ f) => {
    const K = v.keeping, d = Math.hypot(x - v.cam.x, 4 - v.cam.y); K?.from(x, 4); K?.ball(x + 1, 4, 1, 3);
    const c = f('#9aa2a8', d), up = (/** @type {number} */ h) => /** @type {any} */ ([[x, 4, h], [x + 2, 4.1, h], [x + 2, 4.1, h + 0.1], [x, 4, h + 0.1]]);
    ctx.globalAlpha = 0.35; v.poly(ctx, up(0.4), f('#5f686e', d)); ctx.globalAlpha = 1;
    v.poly(ctx, up(1.9), c); v.poly(ctx, up(1.2), mix(c, '#000000', 0.12));
    for (const [mx, my] of [[0, -0.1], [0, 0.1]]) {
      if (K) K.facing([x, 4, mx, my]); else if (mx * (v.cam.x - x) + my * (v.cam.y - 4) <= 0) continue;
      v.poly(ctx, up(1.5 + my), c); K?.facing(null);
    }
  };
  for (const M of MATS) for (let x = -3; x < 90; x += 0.7) {
    const v = view(), g = batch(), S = record(v, fence(x));
    assert.ok(S);
    drawStill(v, g, S, M, AIR);
    same(through(v, M, 5, (c) => fence(x)(v, c, fog)), g, `fence from ${x.toFixed(1)}`);
  }
  assert.ok(SIDE);
});

test('Mt. SAC\'s brush goes in as its drawing puts it, at every size it is seen at', async () => {
  const { mtsacItems } = await import('../js/render/mtsacProps.js'), { courseById } = await import('../js/data/courses.js'), { Track } = await import('../js/sim/track.js');
  const course = courseById('mtsac'), track = new Track(course, 4828), v = view(0, 0, 2.3, 0.02, 0.05), n = track.lap;
  Object.assign(v, { lap: n, X: new Float32Array(n).fill(1e6), Y: new Float32Array(n), hwL: new Float32Array(n), ahead: () => 0, landZ: () => 0, spot: (/** @type {number} */ s) => ({ a: v.at(s), z: v.z(s), s }) });
  Object.assign(v.sc, { track, course, race: { plan: { ovals: [] } } });
  /** @type {any[]} */ const items = [];
  mtsacItems(v, items, 1200, 1500);
  const L = items.filter((q) => q.quick);
  assert.ok(L.length > 20, `${L.length} shrubs`);
  for (const M of MATS.slice(0, 2)) for (const q of L) for (const far of [9, 14, 30, 31, 80, 260]) {
    v.cam.x = q.s - far;
    const g = batch(); q.quick(g, far - 0.6, M, AIR);
    same(through(v, M, far - 0.6, (c) => q.draw(c, fog)), g, `shrub at ${q.s.toFixed(1)} from ${far} m`);
  }
});
