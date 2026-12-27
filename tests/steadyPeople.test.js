// The one you follow stands still on the screen, and those near them don't go to and fro (steadyPeople.js); and after a
// long frame the race makes up its time gently, the picture moving on with it (raceScreen.paced).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SteadyPeople, outline } from '../js/render/steadyPeople.js';
import { PixelImage } from '../js/render/pixelImage.js';
import { paced } from '../js/ui/raceScreen.js';

const A = 3, a = 1 / A; // screen pixels an art pixel, a laptop's

globalThis.ImageData ??= /** @type {any} */ (class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } });
// (a canvas here knows only which of the picture's pixels it has: those of it where the mask is)
globalThis.document ??= /** @type {any} */ ({ createElement: () => {
  /** @type {any} */ const cv = { width: 0, height: 0, own: null, mask: null, getContext: () => ({ putImageData(/** @type {ImageData} */ d) { cv.mask = new Uint32Array(d.data.slice().buffer); },
    drawImage(/** @type {any} */ img, /** @type {number[]} */ ...[x, y, w, h, X, Y]) {
      cv.own = new Int32Array(cv.width * cv.height).fill(-1);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = (Y + j) * cv.width + X + i; if (cv.mask[q]) cv.own[q] = img.own ? img.own[(y + j) * cv.width + x + i] : 1; }
    } }) };
  return cv;
} });

/** where on the screen someone truly at x is put, the camera's fraction of an art pixel being sub (screen pixels) */
const put = (st, r, x, sub) => st.place(r, x - sub, 100)[0] + Math.round(sub + st.x * A);

test('the one you follow stays within half a screen pixel of their place as the camera turns', () => {
  const st = new SteadyPeople(), me = {};
  let was = NaN;
  for (let i = 0; i < 400; i++) {
    const sub = ((i * 0.37) % 3) - 1.5, x = 640 + i * 0.002; // the camera turning, the runner all but still
    st.hold({ x: x - sub, y: 100 }, a);
    const at = put(st, me, x, sub);
    assert.ok(Math.abs(at - x) <= 0.51, `${at} for ${x}`);
    if (i) assert.ok(Math.abs(at - was) <= 1, `from ${was} to ${at}`);
    was = at;
  }
});

test('one running level with you, right between two art pixels, does not go to and fro', () => {
  const st = new SteadyPeople(), me = {}, other = {};
  const gaps = new Set();
  for (let i = 0; i < 400; i++) {
    const sub = ((i * 0.37) % 3) - 1.5, x = 640, o = 640 + 4.5 + Math.sin(i) * 0.3;
    st.hold({ x: x - sub, y: 100 }, a);
    gaps.add(Math.round(put(st, other, o, sub) - put(st, me, x, sub)));
  }
  assert.equal(gaps.size, 1);
});

test('nobody held: everyone where they are', () => {
  const st = new SteadyPeople();
  st.hold(null, a);
  assert.deepEqual([...st.place({}, 10.4, 20.7)], [10.4, 20.7]);
  st.add(10, 20, 100);
  assert.equal(st.n, 0);
});

test('the rectangles put on again cover everyone, never overlap, and take whole art pixels to whole screen pixels', () => {
  const st = new SteadyPeople(), W = 427, H = 240;
  let a1 = 5; const rnd = () => (a1 = (a1 * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 60; round++) {
    const drawn = [], out = { drawImage: (cv, ...r) => { if (cv === st.parts.them.cv) drawn.push(r); } }, sub = [rnd() * 3 - 1.5, rnd() * 3 - 1.5];
    st.hold({ x: 640 + rnd(), y: 300 + rnd() }, a);
    for (let i = 0; i < (round % 3 ? 84 : 210); i++) st.add(rnd() * 1400 - 60, rnd() * 800 - 40, 20 + rnd() * 90, rnd() * 80 - 40, rnd() * 20);
    const px = Math.round(sub[0] + st.x * A), py = Math.round(sub[1] + st.y * A), boxes = st.boxes.slice(0, st.n);
    const on = { dx: Math.round(sub[0]), dy: Math.round(sub[1]), w: W * A, h: H * A, A, sub, css: 1 };
    st.blit(/** @type {any} */ (out), /** @type {any} */ ({ width: W }), on);
    if (px === on.dx && py === on.dy) { assert.equal(drawn.length, 0); continue; }
    const seen = new Uint8Array(W * H);
    for (const [x, y, w, h, X, Y, WW, HH] of drawn) {
      assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= W && y + h <= H);
      for (const v of [x, y, w, h, X, Y, WW, HH]) assert.ok(Number.isInteger(v));
      assert.deepEqual([X, Y, WW, HH], [px + x * A, py + y * A, w * A, h * A]);
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) assert.equal(seen[j * W + i]++, 0, 'drawn twice');
    }
    for (let k = 0; k < boxes.length; k += 4) {
      for (let y = Math.max(0, Math.floor((boxes[k + 1] - py) / A)); y < Math.min(H, (boxes[k + 3] - py) / A); y++) {
        for (let x = Math.max(0, Math.floor((boxes[k] - px) / A)); x < Math.min(W, (boxes[k + 2] - px) / A); x++) assert.equal(seen[y * W + x], 1, 'someone left out');
      }
    }
  }
});

/** what a frame looks like on the screen: a picture of numbers, each art pixel its own, drawn by blit as a canvas would @param {number} W @param {number} H */
function screen(W, H) {
  const at = new Int32Array(W * A * H * A).fill(-1), img = { width: W, own: Int32Array.from({ length: W * H }, (_, i) => i) };
  /** @param {any} cv @param {number[]} r */
  const drawImage = (cv, ...r) => {
    const [x, y, w, h, X, Y] = r;
    for (let j = 0; j < h * A; j++) for (let i = 0; i < w * A; i++) {
      const v = cv.own[(y + Math.floor(j / A)) * W + x + Math.floor(i / A)], q = X + i, k = Y + j;
      if (v >= 0 && q >= 0 && k >= 0 && q < W * A && k < H * A) at[k * W * A + q] = v;
    }
  };
  return { at, img, drawImage };
}
test('nothing moves but them: every pixel past a runner and their shadow is where the picture has it, and what they leave is covered with the ground by it', () => {
  const W = 60, H = 40, w = 9, h = 20, px = new Uint32Array(w * h);
  for (let y = 2; y < 18; y++) for (let x = 2; x < 7; x++) if ((x * 5 + y * 3) % 7) px[y * w + x] = 0xff112233;
  const im = new PixelImage(w, h, px), body = (/** @type {number} */ x, /** @type {number} */ y) => x >= 20 && x < 20 + w && y >= 10 && y < 10 + h && !!px[(y - 10) * w + x - 20];
  let moved = 0;
  for (let i = 0; i < 80; i++) {
    const st = new SteadyPeople(), sub = [((i * 0.37) % 3) - 1.5, ((i * 0.23) % 3) - 1.5], { at, img, drawImage } = screen(W, H), dx = Math.round(sub[0]), dy = Math.round(sub[1]);
    st.hold({ x: 24 / a + ((i * 7) % 10) / 10 + 0.01, y: 30 / a + ((i * 3) % 10) / 10 }, a);
    st.place({}, 24 / a, 30 / a); st.figure(im, 20, 10, 1);
    if (i & 1) st.shade(24 / a, 30 / a, 20, 6);
    st.add(24 / a, 30 / a, 30);
    drawImage(img, 0, 0, W, H, dx, dy);
    st.blit(/** @type {any} */ ({ drawImage }), /** @type {any} */ (img), { dx, dy, w: W * A, h: H * A, A, sub, css: 1 });
    const px1 = Math.round(sub[0] + st.x * A), py1 = Math.round(sub[1] + st.y * A);
    if (px1 === dx && py1 === dy) continue;
    moved++;
    const dark = (/** @type {number} */ x, /** @type {number} */ y) => (i & 1) && ((x + 0.5 - 24) / (20 * a)) ** 2 + ((y + 0.5 - 30) / (6 * a)) ** 2 <= 1;
    for (let Y = 6; Y < H * A - 6; Y++) for (let X = 6; X < W * A - 6; X++) {
      const v = at[Y * W * A + X], x = v % W, y = Math.floor(v / W), bx = Math.floor((X - dx) / A), by = Math.floor((Y - dy) / A), hx = Math.floor((X - px1) / A), hy = Math.floor((Y - py1) / A);
      if (body(hx, hy)) assert.equal(v, hy * W + hx, 'them, where they are');
      else if (dark(bx, by) || dark(hx, hy)) assert.ok(Math.abs(x - bx) <= 1 && Math.abs(y - by) <= 1);
      else if (body(bx, by)) assert.ok(v === by * W + bx || (!body(x, y) && Math.abs(x - bx) + Math.abs(y - by) === 1), 'the ground next to it');
      else assert.equal(v, by * W + bx, `the ground at ${X}, ${Y}`);
    }
  }
  assert.ok(moved > 50);
});
test('a rope in front of a runner stays where the rest of the picture is, and one behind them does not come over them', () => {
  const W = 60, H = 40, w = 9, h = 20, px = new Uint32Array(w * h).fill(0xff112233), im = new PixelImage(w, h, px);
  for (let i = 0; i < 60; i++) {
    const st = new SteadyPeople(), sub = [((i * 0.37) % 3) - 1.5, ((i * 0.23) % 3) - 1.5], { at, img, drawImage } = screen(W, H), dx = Math.round(sub[0]), dy = Math.round(sub[1]);
    st.hold({ x: 24 / a + ((i * 7) % 10) / 10 + 0.01, y: 30 / a + ((i * 3) % 10) / 10 }, a);
    st.line(0, 14, 59, 14, 1); st.place({}, 24 / a, 30 / a); st.figure(im, 20, 10, 1); st.add(24 / a, 30 / a, 30); st.line(0, 24, 59, 24, 1);
    drawImage(img, 0, 0, W, H, dx, dy);
    st.blit(/** @type {any} */ ({ drawImage }), /** @type {any} */ (img), { dx, dy, w: W * A, h: H * A, A, sub, css: 1 });
    const px1 = Math.round(sub[0] + st.x * A), py1 = Math.round(sub[1] + st.y * A);
    for (let X = 6; X < W * A - 6; X++) {
      for (let k = 0; k < A; k++) assert.equal(Math.floor(at[(24 * A + dy + k) * W * A + X] / W), 24, 'the one in front, all along');
      const hx = Math.floor((X - px1) / A), Y = 14 * A + dy + 1, hy = Math.floor((Y - py1) / A);
      if (hx >= 20 && hx < 29) assert.equal(at[Y * W * A + X], hy * W + hx, 'them, before the one behind');
    }
  }
});

test("a runner's outline is every pixel of them", () => {
  let a1 = 7; const rnd = () => (a1 = (a1 * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 40; k++) {
    const w = 12, h = 14, px = Uint32Array.from({ length: w * h }, () => (rnd() < 0.25 ? 0xff000001 : 0)), S = outline(new PixelImage(w, h, px)), seen = new Set();
    for (let i = 0; i < S.length; i += 3) for (let x = S[i + 1]; x < S[i + 2]; x++) seen.add(`${x},${S[i]}`);
    for (let y = -2; y < h + 2; y++) for (let x = -2; x < w + 2; x++) assert.equal(seen.has(`${x},${y}`), x >= 0 && y >= 0 && x < w && y < h && !!px[y * w + x], `${x}, ${y}`);
  }
});

test('on a banked track, the picture turned, the one you follow is still where they should be, and in a box put on again', () => {
  const st = new SteadyPeople(), me = {}, W = 427, H = 240;
  let on = 0;
  for (let i = 0; i < 300; i++) {
    const roll = 0.12 * Math.sin(i / 40), v = { roll, cx: 640, cyS: 300 }, c = Math.cos(roll), s = Math.sin(roll);
    const sub = [((i * 0.37) % 3) - 1.5, ((i * 0.23) % 3) - 1.5], x = 700 + Math.sin(i / 9) * 20, y = 520 + i * 0.01;
    const turn = (/** @type {number} */ X, /** @type {number} */ Y) => [640 + (X - 640) * c - (Y - 300) * s, 300 + (X - 640) * s + (Y - 300) * c];
    st.hold({ x, y }, a, v);
    const [px, py] = [...st.place(me, x, y)], drawn = [], [tx, ty] = turn(x, y), [ax, ay] = turn(px, py);
    st.add(px, py, 90);
    st.blit(/** @type {any} */ ({ drawImage: (cv, ...r) => { if (cv === st.parts.them.cv) drawn.push(r); } }), /** @type {any} */ ({ width: W }), { dx: Math.round(sub[0]), dy: Math.round(sub[1]), w: W * A, h: H * A, A, sub, css: 1 });
    const at = drawn.find(([X, Y, w, h]) => ax >= X * A && ax < (X + w) * A && ay >= Y * A && ay < (Y + h) * A);
    const [sx, sy] = at ? [at[4] - at[0] * A, at[5] - at[1] * A] : [Math.round(sub[0]), Math.round(sub[1])];
    if (at) on++; else assert.equal(drawn.length, 0);
    assert.ok(Math.abs(ax + sx - tx - sub[0]) < 0.51 && Math.abs(ay + sy - ty - sub[1]) < 0.51, `${ax + sx - tx - sub[0]}, ${ay + sy - ty - sub[1]}`);
  }
  assert.ok(on > 150);
});

test('after a long frame the race makes up its time at half as fast again, and loses none of it', () => {
  const S = { acc: 0 };
  for (let i = 0; i < 5; i++) assert.equal(paced(S, 1 / 60), 1 / 60);
  let ran = paced(S, 0.1), real = 0.1;
  assert.ok(ran <= 0.05);
  for (let i = 0; i < 30; i++) {
    const take = paced(S, 1 / 60);
    assert.ok(take <= 1.5 / 60 + 1e-9, `${take}`);
    ran += take; real += 1 / 60;
  }
  assert.ok(Math.abs(ran - real) < 1e-9);
});
