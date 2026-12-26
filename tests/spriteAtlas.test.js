// The sprites' atlas (js/render/chaseGL.js atlasRoom): goes around a shelf at a time, never over a sprite still on it,
// nor over one waiting to be drawn, and never empties all at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GroundGL } from '../js/render/chaseGL.js';
import { PixelImage } from '../js/render/pixelImage.js';
import { modeDown, outline } from '../js/render/pixel.js';
import { shadeInto } from '../js/render/pixelFine.js';
import { ROWS, SPR } from '../js/render/spriteCorner.js';

const SZ = 256;
const atlas = () => ({ atlasSz: SZ, atlasH: SZ, clean: SZ, cleanTop: 0, ax: 4, ay: 1, cols: [], sn: 0, fno: 0, shelves: [{ y0: 1, y1: 1, on: /** @type {any[]} */ ([]) }], 
  /** those still on it */ get here() { return this.shelves.flatMap((s) => s.on.filter((e) => e.live)); },
  atlasRoom: GroundGL.prototype.atlasRoom, dropShelves: GroundGL.prototype.dropShelves, atlasAhead: GroundGL.prototype.atlasAhead, wipe() {} });
/** a sprite put on it, as spriteEntry does: false if there was no room @param {any} A @param {number} w @param {number} h */
function put(A, w, h) {
  if (!A.atlasRoom(w + 1, h + 1)) return false;
  A.shelves[A.shelves.length - 1].on.push({ x: A.px, y: A.py, w, h, f: A.fno, live: true });
  A.sn += 54;
  return true;
}
const clash = (/** @type {any} */ a, /** @type {any} */ b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('sprites on the atlas never overlap, whatever sizes come, and go a few at a time', () => {
  const A = atlas(); let r = 5, most = 0;
  const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let k = 0; k < 4000; k++) {
    A.fno++; A.sn = 0; // (a frame each, so all of them may go)
    const had = A.here.length;
    assert.ok(put(A, 3 + Math.floor(rnd() * 24), 5 + Math.floor(rnd() * 50)));
    most = Math.max(most, had + 1 - A.here.length);
    const E = [...A.here], e = E[E.length - 1];
    assert.ok(e.x >= 1 && e.y >= 1 && e.x + e.w < SZ && e.y + e.h < SZ, 'inside it, a pixel left free all around');
    assert.ok(!(e.x < 2 && e.y < 2), 'not over the white square');
    for (const o of E) if (o !== e) assert.ok(!clash(e, o), `sprite ${k} over another`);
  }
  assert.ok(most < 70, `${most} went at once`);
});

test('a sprite waiting to be drawn is never written over', () => {
  const A = atlas(); let n = 0;
  while (put(A, 20, 40)) assert.ok(++n < 1000);
  assert.ok(n > 40, `${n} fitted`);
  assert.equal(A.here.length, n, 'none let go');
  A.sn = 0; // (drawn)
  assert.ok(put(A, 20, 40));
});

test('with rows let go ahead each frame, a frame\'s new sprites always find room', () => {
  const A = atlas(); A.atlasH = 1536; // (384 rows ahead of 1536)
  for (let fr = 0; fr < 400; fr++) {
    A.atlasAhead(); A.fno++; A.sn = 0;
    // (what is in view: every sprite on it seen again before the new ones come)
    for (const e of A.here) e.f = A.fno;
    A.sn = 54;
    for (let k = 0; k < 40; k++) assert.ok(put(A, 20 + (k * 7 + fr) % 12, 30 + (k * 5 + fr) % 20), `frame ${fr}, sprite ${k}`);
  }
  assert.ok(A.here.length > 200, `only ${A.here.length} kept`);
});

/** a GroundGL with nothing but its atlas, its WebGL calls written down @param {number} id */
function bare(id) {
  const sent = /** @type {any[][]} */ ([]);
  const gl = new Proxy({}, { get: (_, k) => (k === 'texSubImage2D' ? (/** @type {any[]} */ ...a) => sent.push(a) : k === 'createTexture' ? () => ({}) : typeof k === 'string' && /^[A-Z]/.test(k) ? 1 : () => {}) });
  const g = Object.assign(Object.create(GroundGL.prototype), { gl, id, lost: true, atlasSz: 512, atlasH: 512, clean: 512, cleanTop: 0, ax: 4, ay: 1, cols: [], sn: 0, fno: 0, spx: 0,
    shelves: [{ y0: 1, y1: 1, on: [] }], own: new Map(), atlasTex: {} });
  return { g, sent };
}
/** a sprite 40 by 60, drawn on only in the 10 by 20 box at 12, 30 */
function sprite() {
  const px = new Uint32Array(40 * 60);
  for (let y = 30; y < 50; y++) px.fill(0xff112233, y * 40 + 12, y * 40 + 22);
  return new PixelImage(40, 60, px);
}

test('a sprite takes only the room of what is drawn in it, and is found where its whole picture would be', () => {
  const { g, sent } = bare(1), c = sprite(), e = g.spriteEntry(c);
  assert.deepEqual(sent[0].slice(2, 6), [4, 1, 10, 20], 'its box, at the first free place');
  assert.equal(g.ax, 4 + 11, 'a pixel left after it');
  assert.deepEqual([e.u0 * 512, e.v0 * 512, e.su * 512, e.sv * 512], [4 - 12, 1 - 30, 40, 60]);
  assert.deepEqual([e.b0 & 0xffff, e.b0 >>> 16, e.b1 & 0xffff, e.b1 >>> 16], [4, 1, 14, 21]);
  assert.equal(g.spriteEntry(c), e); assert.equal(sent.length, 1, 'sent once');
});

test('two views side by side each keep a sprite\'s place; one let go of is sent again, and not remembered', () => {
  const a = bare(1), b = bare(2), c = sprite();
  const ea = a.g.spriteEntry(c), eb = b.g.spriteEntry(c);
  assert.equal(a.g.spriteEntry(c), ea); assert.equal(b.g.spriteEntry(c), eb);
  assert.deepEqual([a.sent.length, b.sent.length], [1, 1]);
  a.g.dropShelves(1); a.g.shelves.push({ y0: 1, y1: 1, on: [] });
  assert.notEqual(a.g.spriteEntry(c), ea); assert.equal(b.g.spriteEntry(c), eb);
  for (let k = 3; k < 40; k++) { const v = bare(k); v.g.spriteEntry(c); v.g.dispose(); } // (races one after another)
  let n = 0; for (let e = /** @type {any} */ (c)._gpu; e; e = e.next) n++;
  assert.ok(n <= 4, `${n} places kept`);
});

test('each corner sent says which row of the list its sprite has, and a flat shape has the white one', () => {
  const { g } = bare(1), c = sprite(), W = 1 / 1024;
  Object.assign(g, { cv: { width: 300, height: 300 }, sv: new Float32Array(SPR * 4 * 2), rows: new Float32Array(ROWS * 8), rn: 1, runs: [], dirty: [0, 0, 0, 0], boxes: new Float64Array(4), bn: 0, bm: 0, profs: [],
    whiteEntry: { t: null, u0: W, v0: W, su: 0, sv: 0 } });
  g.sc = new Uint32Array(g.sv.buffer);
  const box = [10, 20, 0, 0, 50, 20, 1, 0, 50, 80, 1, 1, 10, 20, 0, 0, 50, 80, 1, 1, 10, 80, 0, 1];
  g.push(null, box, [1, 0, 0], 1, 5); g.push(/** @type {any} */ (c), box, [1, 1, 1], 0.5, 5); g.fan([10, 20, 5, 50, 20, 5, 50, 80, 5], 9, [1, 0, 0], 1);
  assert.equal(g.sn, 3 * 4 * SPR); assert.deepEqual(g.runs.map((/** @type {any[]} */ r) => r.slice(1)), [[0, 3]], 'one run: flat shapes and sprites together');
  const at = Array.from({ length: 12 }, (_, k) => g.sc[k * SPR + 5]);
  assert.deepEqual(at, [0, 0, 0, 0, 4, 5, 6, 7, 0, 0, 0, 0]);
  assert.deepEqual([...g.rows.slice(8, 12)].map((x) => x * 512), [4 - 12, 1 - 30, 44 - 12, 61 - 30], 'where its whole picture would be');
  assert.deepEqual([...g.rows.slice(12, 16)], [4, 1, 14, 21], 'its box');
  for (let k = 0; k < ROWS; k++) g.row(g.spriteEntry(c), 0, 0, 1, 1); // (more than there is room for: made longer, what is there kept)
  assert.deepEqual([...g.rows.slice(12, 16)], [4, 1, 14, 21]); assert.equal(g.rows.length, ROWS * 16);
});

test('a baked sprite\'s pixels are all there or not at all, so it may go to the GPU as it is (PixelImage.solid)', () => {
  let r = 9; const rnd = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const [ss, cover] of [[1, 1], [2, 2], [3, 3]]) {
    const w = 24, h = 30, src = Uint32Array.from({ length: w * h * ss * ss }, () => (rnd() < 0.4 ? 0 : Math.floor(rnd() * 2 ** 32)));
    const px = outline(shadeInto(modeDown(src, w, h, ss, cover), w, h, 1, new Uint32Array(w * h)), w, h);
    assert.ok(px.some((v) => v) && px.every((v) => v === 0 || v >>> 24 === 255), `${ss} subpixels a pixel`);
  }
});

test('a card that can\'t make the sprites\' program or textures: the 3D picture is let go of, with no error thrown', () => {
  const { warn } = console; console.warn = () => {};
  try {
    for (const [how, err, throws] of /** @type {[string, number, boolean][]} */ ([['program', 0, true], ['texture', 1281, false], ['neither', 0, false]])) {
      let asked = 0, let_go = 0;
      const g = Object.assign(Object.create(GroundGL.prototype), { lost: false, shelves: [], sprites() { if (throws) throw new Error('link'); }, sendRows() {},
        gl: { getError: () => (asked++ ? err : 0), getExtension: () => ({ loseContext() { let_go++; } }) } });
      g.spritesOr();
      assert.equal(g.lost, how !== 'neither', how); assert.equal(let_go, how === 'neither' ? 0 : 1, how);
    }
  } finally { console.warn = warn; }
});

test('a sprite from the worker, its outline already found, is the picture the page would have made of it', () => {
  const w = 20, h = 16, cut = [3, 2, 12, 11], px = new Uint32Array(9 * 9).fill(0xff102030); px[0] = 0; px.fill(0, 72);
  const a = new PixelImage(w, h, px, cut), b = new PixelImage(w, h, px, cut, new Int16Array(a.prof));
  assert.deepEqual(b, a);
});
