// From behind, a runner is made of about as many art pixels on every screen, and your own is never stretched (js/render/pixel.js artScale,
// pixelPeople.js sizeFor): by the width alone somebody just ahead was 57 of them tall in one window, 71 in another and 52 on a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { artScale, fineScale, peopleBlocks, thingBlocks } from '../js/render/pixel.js';
const { PixelPeople } = await import('../js/render/pixelPeople.js');

/** how many art pixels tall the runner just ahead comes out (ChaseView.lens; an upright phone's panel covers nearly half of its height)
 * @param {number} W @param {number} H @param {number} dpr @param {number} [A] */
const tall = (W, H, dpr, A = artScale(W, dpr, H)) => (Math.max(W * 0.62, (W < H ? 0.544 : 0.6) * H * 0.95) * dpr) / A * 0.2385;

test('the runner just ahead is some 70 art pixels tall on every screen, never fewer than there were', () => {
  for (const [W, H, dpr] of [[1920, 1080, 1], [2560, 1440, 1], [3840, 2160, 1], [1920, 1080, 2], [3440, 1440, 1], [1540, 860, 1], [1280, 720, 1.5], [1536, 864, 1.25], [390, 844, 2], [430, 932, 2]]) {
    const n = tall(W, H, dpr); assert.ok(n > 66 && n < 78, `${W} x ${H} at ${dpr}: ${n.toFixed(0)}`);
  }
  // (whole ones only: a small laptop's have to be 3 of its own pixels, 2 would be half as many again)
  for (let W = 1000; W <= 4000; W += 20) { const n = tall(W, W * 0.5625, 1); assert.ok(n > 57 && n < 87, `${W}: ${n.toFixed(0)}`); }
  for (let W = 320; W <= 4000; W += 10) for (const dpr of [1, 1.25, 1.5, 2]) for (const s of [0.5, 0.6, 1.4, 2.1]) {
    const A = artScale(W, dpr, W * s); assert.ok(Number.isInteger(A) && A >= 1 && A <= artScale(W, dpr), `${W} at ${dpr}`);
  }
});

test('and a phone has no more of them to paint than its card can do with', () => {
  for (const [W, H] of [[320, 568], [360, 640], [360, 800], [390, 844], [430, 932]]) { const A = artScale(W, 2, H); assert.ok((W * 2 / A) * (H * 2 / A) <= 191000, `${W} x ${H}`); }
});

test('your own runner is baked at the size they are, so close to it that none of their pixels is doubled; the field in steps; all in steps at speed', () => {
  const sc = /** @type {any} */ ({ timeScale: 1, dpr: 1, fine: 1, art: { width: 480, height: 270 } }), pp = new PixelPeople(sc), you = /** @type {any} */ ({ isPlayer: true }), them = /** @type {any} */ ({});
  let steps = 0;
  for (let k = 20; k < 80; k += 0.13) {
    const own = pp.sizeFor(you, k); assert.ok(Math.abs(k / own - 1) <= 0.03, `${k}`); // (put: within 3 in a hundred it is drawn as baked)
    if (Math.abs(k / pp.sizeFor(them, k) - 1) > 0.03) steps++;
  }
  assert.ok(steps > 100);
  sc.follow = them; assert.equal(pp.sizeFor(them, 41.2), 41); sc.follow = null;
  sc.timeScale = 8; assert.equal(pp.sizeFor(you, 41.2), pp.sizeFor(them, 41.2));
});

test('on a graphics card the picture is as sharp as the screen, and people are made of the big dots it had', () => {
  for (const [W, H, dpr, A, b] of [[1920, 1080, 1, 1, 2], [2560, 1440, 1, 1, 3], [3840, 2160, 1, 2, 2], [1440, 900, 2, 2, 2], [1366, 768, 1, 1, 2], [390, 844, 3, 3, 1]]) {
    assert.equal(fineScale(W, dpr, H), A, `${W} at ${dpr}`); assert.equal(thingBlocks(W, dpr, H, A), b, `${W} at ${dpr}`);
    const p = peopleBlocks(artScale(W, dpr, H), A); assert.ok(Math.abs(p * A - artScale(W, dpr, H)) <= A / 2 && p >= b, `${W} at ${dpr}: ${p}`); // (people: the old big dots)
    assert.ok(fineScale(W, dpr, H) <= artScale(W, dpr, H));
  }
});

test('someone far off is made of smaller squares, never so few that they are nobody; your own size goes by whole ones', () => {
  const sc = /** @type {any} */ ({ timeScale: 1, dpr: 1, fine: 1, blocks: 4, art: { width: 1920, height: 1080 } }), pp = new PixelPeople(sc), you = /** @type {any} */ ({ isPlayer: true });
  let was = 1;
  for (let k = 4; k < 200; k++) {
    const b = pp.square(k); assert.ok(b >= was && b <= 4 && (b === 1 || (k * 1.75) / b > 15), `${k}: ${b}`); was = b;
    if (k >= 48) assert.equal(pp.sizeFor(you, k) % b, 0);
  }
  assert.equal(was, 4);
});
