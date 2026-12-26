// What stands still in the behind view, drawn by the graphics card: the same picture as drawn a piece at a time on the page.
// (The pictures themselves, whole: tools/gpucount.cjs --ways 9 --off kept, which needs a browser.)
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() { /* */ }, removeItem() { /* */ } };
const { drawShrub, shrubOf } = await import('../js/render/mtsacProps.js');
const { hexInt, mix, shade } = await import('../js/util.js');
const { ALL0, ALL1, SPR } = await import('../js/render/spriteCorner.js');
const { GroundGL, RecCtx } = await import('../js/render/chaseGL.js');
const { ChaseView } = await import('../js/render/chase.js');
const { VEIL, darker, drawKept, keep, veil } = await import('../js/render/kept.js');
const { PROJ } = await import('../js/render/sceneryShared.js');
const { edgeQuick, rope, stake } = await import('../js/render/chaseProps.js');

const SKY = '#c9d8e6', D = 850, K = 0.26;
const fog = Object.assign((c, d) => mix(c, SKY, Math.min(1, d / D) * K), { D, K });
/** the 3D picture's list of shapes, with no graphics card */
function shapes() {
  const g = Object.create(GroundGL.prototype), sv = new Float32Array(1024);
  return Object.assign(g, { sv, sc: new Uint32Array(sv.buffer), sn: 0, runs: [], dirty: [1e9, 1e9, -1e9, -1e9], boxes: new Float64Array(64), bn: 0, bm: 0, profs: [],
    atlasTex: 'white', whiteEntry: { t: null, b0: ALL0, b1: ALL1, u0: 0.25, v0: 0.5, su: 0, sv: 0 }, cv: { width: 1280, height: 720 }, kept: { sky: hexInt(SKY) } });
}

test('a thing kept as its faces goes into the picture as drawing it does, to the last bit', () => {
  const M = [1.5, 0, 0, 1.5, 0.25, 0.5];
  // a post of four sides, each drawn only from in front, two of them darker; and a see-through net behind it
  const thing = (/** @type {any} */ w, /** @type {any} */ ctx, /** @type {any} */ fg) => {
    const kept = w.keeps ? w : null, d = kept ? 0 : Math.hypot(30 - w.cam.x, 4 - w.cam.y), col = fg('#8a6b4a', d);
    if (kept) kept.ref = [30, 4];
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2, nx = Math.cos(a), ny = Math.sin(a), x = 30 + nx * 0.1, y = 4 + ny * 0.1, tx = -ny * 0.1, ty = nx * 0.1;
      if (kept) kept.cull = [nx, ny, x, y]; else if (nx * (w.cam.x - x) + ny * (w.cam.y - y) <= 0) continue;
      w.poly(ctx, [[x - tx, y - ty, 1], [x + tx, y + ty, 1], [x + tx, y + ty, 2.4], [x - tx, y - ty, 2.4]], i % 2 ? (kept ? darker(col, -0.12) : shade(col, -0.12)) : col);
    }
    if (kept) kept.cull = null;
    ctx.globalAlpha = kept ? VEIL : veil(d);
    w.poly(ctx, [[30, 4, 1], [34, 5, 1], [34, 5, 2.4], [30, 4, 2.4]], fg('#5c6470', d));
    ctx.globalAlpha = 1;
  };
  let drawn = 0, cut = 0;
  const base = Object.create(ChaseView.prototype), K = keep(Object.assign(base, { cam: { x: 0, y: 0, z: 2 } }), thing);
  assert.ok(K, 'it can be kept');
  for (let n = 0; n < 600; n++) {
    const yaw = (n * 0.7548) % 6.28, pitch = 0.05 + ((n * 0.31) % 1) * 0.3, r = 0.3 + (n % 60) * 3.1, cam = { x: 30 - Math.cos(n) * r, y: 4 - Math.sin(n) * r, z: 1.2 + (n % 7) };
    const v = Object.assign(Object.create(ChaseView.prototype), { cam, cy_: Math.cos(n % 3 ? n : yaw), sy_: Math.sin(n % 3 ? n : yaw), cp_: Math.cos(pitch), sp_: Math.sin(pitch), F: 610.5, cx: 426.5, cyS: 190.25 });
    const A = shapes(), B = shapes(), ctx = new RecCtx(A, /** @type {any} */ ({ canvas: A.cv, globalAlpha: 1 }));
    ctx.base = M; ctx.begin(r); thing(v, ctx, fog);
    if (!drawKept(B, v, K, fog, M)) { cut++; assert.equal(B.sn, 0, 'nothing of it is left behind when it has to be drawn'); continue; }
    assert.equal(B.sn, A.sn, `as many corners (${n})`);
    assert.deepEqual([...B.sc.subarray(0, B.sn)], [...A.sc.subarray(0, A.sn)], `the same corners (${n})`);
    assert.deepEqual([B.runs, B.dirty], [A.runs, A.dirty]);
    if (B.sn) drawn++;
  }
  assert.ok(drawn > 250 && cut > 0, `${drawn} drawn, ${cut} too near`);
});

test("what can't be kept as faces isn't", () => {
  const v = Object.assign(Object.create(ChaseView.prototype), { cam: { x: 0, y: 0, z: 2 } }), Q = [[1, 0, 0], [2, 0, 0], [2, 0, 1], [1, 0, 1]];
  const at = (/** @type {any} */ w) => { w.ref = [1, 0]; };
  assert.ok(keep(v, (w, c) => { at(w); w.poly(c, Q, '#102030'); }));
  assert.equal(keep(v, (w, c) => { at(w); w.poly(c, Q.slice(1), '#102030'); }), null, 'three corners');
  assert.equal(keep(v, (w, c) => { w.poly(c, Q, '#102030'); }), null, 'no place to measure its haze from');
  assert.equal(keep(v, () => { /* */ }), null, 'nothing');
});

test('a stake, its flag and a length of rope go in as drawing them does, to the last bit', () => {
  let drawn = 0, flags = 0;
  for (let n = 0; n < 1200; n++) {
    const s = (n % 40) * 2, side = n % 2 ? 1 : -1, r = 0.2 + (n % 50) * 2.3, dpr = [1, 1.5, 2][n % 3], M = [dpr, 0, 0, dpr, 0, 0], turn = 0.02 * (n % 23) - 0.2;
    const v = Object.assign(Object.create(ChaseView.prototype), { cam: { x: s - r, y: Math.sin(n), z: 2.1 + (n % 5) * 0.4 }, cy_: Math.cos(turn), sy_: Math.sin(turn), cp_: Math.cos(0.12), sp_: Math.sin(0.12),
      F: 610.5, cx: 426.5, cyS: 190.25, gnd: {}, terrain: null, sc: { pp: {}, time: n * 0.13 }, hw: () => 3.2, z: (/** @type {number} */ q) => Math.sin(q / 9), xslope: () => 0.05,
      at: (/** @type {number} */ q) => ({ x: q, y: 0, tx: 1, ty: 0, k: 0 }) });
    for (const it of [{ k: 'stake', s, side }, { k: 'rope', s, side }]) {
      const A = shapes(), B = shapes(), ctx = new RecCtx(A, /** @type {any} */ ({ canvas: A.cv, globalAlpha: 1 }));
      ctx.base = M; ctx.begin(r); (it.k === 'stake' ? stake : rope)(v, /** @type {any} */ (ctx), /** @type {any} */ (it), fog);
      assert.ok(edgeQuick(B, v, it, r, fog, M), 'it goes straight in');
      assert.deepEqual([...B.sc.subarray(0, B.sn)], [...A.sc.subarray(0, A.sn)], `${it.k} ${n}`);
      assert.deepEqual([B.runs, B.dirty], [A.runs, A.dirty], `${it.k} ${n}`);
      if (B.sn) drawn++;
      if (it.k === 'stake' && B.sn > SPR * 4) flags++;
    }
  }
  assert.ok(drawn > 1500 && flags > 100, `${drawn} drawn, ${flags} flags`);
});

test('a shrub goes in as drawing it a cell at a time does, to the last bit', () => {
  for (let n = 0; n < 400; n++) {
    const d = 11 + (n % 40) * 9.37, dpr = n % 3 ? 1 : 2, x = -20 + n * 3.37, y = 250.7 + n * 0.21, args = /** @type {[number, number, number, number, number]} */ ([n, n % 2 ? 1 : -1, 2, 0.4 + (n % 17) * 0.1, (n * 0.6180339) % 1]);
    const [A, B] = [false, true].map((kept) => {
      const g = shapes(), ctx = new RecCtx(g, /** @type {any} */ ({ canvas: g.cv, globalAlpha: 1 })), o = shrubOf(args);
      if (!kept) g.kept = null; else g.out = () => false;
      const v = { spot: () => ({}), hw: () => 3, edge: () => [0, 0, 0], projTo: () => { PROJ[0] = x; PROJ[1] = y; PROJ[2] = d; PROJ[3] = 900 / d; return true; }, sc: { sunDir: n % 5 ? 1 : -1 }, glv: g };
      ctx.base = [dpr, 0, 0, dpr, 0, 0]; ctx.begin(d - 0.6); drawShrub(/** @type {any} */ (v), /** @type {any} */ (ctx), o, fog); drawShrub(/** @type {any} */ (v), /** @type {any} */ (ctx), o, fog);
      return g;
    });
    assert.deepEqual([...B.sc.subarray(0, B.sn)], [...A.sc.subarray(0, A.sn)], `shrub ${n}`);
    assert.deepEqual([B.runs, B.dirty], [A.runs, A.dirty], `shrub ${n}`);
  }
});

test('an upright rectangle or picture goes in as its two triangles do, to the last bit', async () => {
  const { PixelImage } = await import('../js/render/pixelImage.js');
  const px = new Uint32Array(12 * 20).fill(0xff336699), img = new PixelImage(12, 20, px);
  const with_ = (/** @type {boolean} */ quick, /** @type {number[]} */ M, /** @type {(c: any) => void} */ draw, /** @type {number} */ d) => {
    const g = shapes(), c = new RecCtx(g, /** @type {any} */ ({ canvas: g.cv, globalAlpha: 1 }));
    g.spriteEntry = () => ({ t: null, u0: 341 / 2048, v0: 77 / 4096, su: 12 / 2048, sv: 20 / 4096, b0: 5, b1: 9 });
    g.rows = new Float32Array(64); g.rn = 1;
    if (!quick) g.upright = (/** @type {any[]} */ ...a) => { // (as it went: two triangles)
      const [im, x0, y0, x1, y1, col, al, dd, prof] = a, e = im ? 1 : 0;
      g.push(im, [x0, y0, 0, 0, x1, y0, e, 0, x1, y1, e, e, x0, y0, 0, 0, x1, y1, e, e, x0, y1, 0, e], col, al, dd, prof);
    };
    c.base = M; c.begin(d); draw(c); assert.ok(c.end());
    return g;
  };
  let some = 0;
  for (let i = 0; i < 400; i++) {
    const M = i % 2 ? [1, 0, 0, 1, 0, 0] : [1.5, 0, 0, 1.5, 0.3, -7.2], x = (i * 37.31) % 1000 - 60, y = (i * 53.7) % 560 - 40, w = 0.2 + (i % 13) * 3.3, h = 0.4 + (i % 7) * 9.1;
    const draw = (/** @type {any} */ c) => { c.fillStyle = '#4a7d2c'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(10,20,30,0.4)'; c.fillRect(x + 2, y, h, w); c.globalAlpha = 0.7; c.drawImage(img, x, y); c.drawImage(img, y, x, w, h); };
    const A = with_(false, M, draw, 0.1 + i), B = with_(true, M, draw, 0.1 + i);
    assert.equal(B.sn, A.sn); if (B.sn) some++;
    assert.deepEqual([...B.sc.subarray(0, B.sn)], [...A.sc.subarray(0, A.sn)]);
    assert.deepEqual([B.rn, [...B.rows]], [A.rn, [...A.rows]]);
    assert.deepEqual([B.runs, B.dirty, B.bn, [...B.boxes.subarray(0, B.bn)]], [A.runs, A.dirty, A.bn, [...A.boxes.subarray(0, A.bn)]]);
  }
  assert.ok(some > 200);
});

test('a round shape is the same whatever was drawn before it in the list it is given', () => {
  /** @param {(c: any) => void} before */
  const drawn = (before) => {
    const g = shapes(), c = new RecCtx(g, /** @type {any} */ ({ canvas: g.cv, globalAlpha: 1 }));
    c.base = [1, 0, 0, 1, 0, 0];
    c.begin(20); c.fillStyle = '#336699'; before(c);
    const from = g.sn;
    for (const r of [2, 9, 30, 9]) { c.beginPath(); c.ellipse(300, 200, r, r / 3, 0.2, 0, Math.PI * 2); c.ellipse(320, 210, r, r, 0, 0, Math.PI); c.fill(); }
    assert.ok(c.end());
    return [...g.sv.subarray(from, g.sn)];
  };
  const fresh = drawn(() => {});
  assert.ok(fresh.length > 100);
  assert.deepEqual(drawn((c) => { // (each list used, one drawn on from, one closed)
    for (const r of [2, 9, 30]) { c.beginPath(); c.ellipse(100, 90, r, r, 0, 0, 5); c.lineTo(9, 9); c.lineTo(50, 20); c.closePath(); c.ellipse(1, 2, r, r, 0, 0, 5); c.closePath(); c.fill(); }
  }), fresh);
});
