// In the side view a runner is about as many art pixels tall on every wide screen: on a big one the art's pixels grew with the
// screen and the runners didn't, so somebody 23 of them tall on a laptop was 12 on a 2560 px screen and 8 on a 4K one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { basePpm } from '../js/render/scene.js';
import { artScale } from '../js/render/pixel.js';

/** art pixels to the meter */
const size = (track, W, H, dpr = 1) => basePpm(track, true, W, H, artScale(W, dpr) / dpr) / (artScale(W, dpr) / dpr);

test('a runner from the side is as many art pixels tall on every wide screen', () => {
  for (const track of [false, true]) {
    const laptop = size(track, 1366, 768);
    for (const [W, H] of [[1280, 720], [1536, 864], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]]) for (const dpr of [1, 2]) {
      const k = size(track, W, H, dpr) / laptop;
      assert.ok(k > 0.8 && k < 1.25, `${W} x ${H} at ${dpr}: ${k.toFixed(2)} of a laptop's`);
    }
  }
});

test('and all the race is still high enough on the screen: 15 m of it or more in a cross country race', () => {
  for (const [W, H] of [[844, 390], [1366, 768], [2560, 1440], [3440, 1440], [3840, 2160]]) assert.ok(H / basePpm(false, true, W, H, artScale(W)) >= 14.9, `${W} x ${H}`);
});

test('on a laptop and an upright phone nothing changed', () => {
  assert.equal(basePpm(false, true, 1366, 768, artScale(1366)).toFixed(2), '41.39');
  assert.equal(basePpm(false, true, 390, 844, artScale(390)).toFixed(2), '24.38');
});
