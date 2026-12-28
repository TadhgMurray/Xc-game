// The leaves' pictures ship painted (data/leaves.bin.gz, tools/leaves.mjs): the very ones brushArt.js paints, for whoever has to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { AW, CROWNS, SH, brushSteps, halfArt } from '../js/render/brushArt.js';
import { drive } from '../js/render/ground.js';
import { unpack } from '../js/render/leafFile.js';
import { artSteps } from '../js/render/undergrowth.js';

const file = unpack(new Uint8Array(gunzipSync(readFileSync(new URL('../data/leaves.bin.gz', import.meta.url)))));
const same = (/** @type {Uint8Array} */ a, /** @type {Uint8Array} */ b) => Buffer.compare(a, b) === 0;
test('the file is what is painted, at every size (else: node tools/leaves.mjs)', () => {
  const { art } = drive(artSteps());
  assert.equal(file.length, art.length);
  art.forEach((a, k) => assert.ok(same(a, file[k]), `size ${k}`));
});
test('and the side view finds its own in it', () => {
  let a = drive(brushSteps(false)).subarray(0, AW * CROWNS * SH * 4);
  for (let k = 0, w = AW, h = CROWNS * SH; k < 4; k++, w >>= 1, h >>= 1) {
    assert.ok(same(a, file[k].subarray(0, w * h * 4)), `size ${k}`);
    a = halfArt(a, w, h, k);
  }
});
