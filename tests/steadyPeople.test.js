// The one you follow stands still on the screen, and those near them don't go to and fro (steadyPeople.js); and after a
// long frame the race makes up its time gently, the picture moving on with it (raceScreen.paced).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SteadyPeople } from '../js/render/steadyPeople.js';
import { paced } from '../js/ui/raceScreen.js';

const A = 3, a = 1 / A; // screen pixels an art pixel, a laptop's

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
  assert.equal(st.boxes.length, 0);
});

test('the rectangles put on again cover everyone, never overlap, and take whole art pixels to whole screen pixels', () => {
  const st = new SteadyPeople(), W = 427, H = 240;
  let a1 = 5; const rnd = () => (a1 = (a1 * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 60; round++) {
    const drawn = [], out = { drawImage: (_, ...r) => drawn.push(r) }, sub = [rnd() * 3 - 1.5, rnd() * 3 - 1.5];
    st.hold({ x: 640 + rnd(), y: 300 + rnd() }, a);
    for (let i = 0; i < (round % 3 ? 84 : 210); i++) st.add(rnd() * 1400 - 60, rnd() * 800 - 40, 20 + rnd() * 90, rnd() * 80 - 40, rnd() * 20);
    const px = Math.round(sub[0] + st.x * A), py = Math.round(sub[1] + st.y * A), boxes = st.boxes.slice();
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
    st.blit(/** @type {any} */ ({ drawImage: (_, ...r) => drawn.push(r) }), /** @type {any} */ ({ width: W }), { dx: Math.round(sub[0]), dy: Math.round(sub[1]), w: W * A, h: H * A, A, sub, css: 1 });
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
