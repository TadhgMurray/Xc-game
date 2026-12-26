// Small wordings and layouts in a race: a goal in words, a gap behind the winner, and the small map's framing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goalText, fmtGap, closeGap, gapS } from '../js/util.js';
import { overPhoto } from '../js/render/overview.js';

test('a goal of first is a win, not a top 1', () => {
  assert.equal(goalText(1), 'win'); assert.equal(goalText(7), 'top 7');
});

test('a gap under a minute is its seconds alone, and rounds over into minutes', () => {
  assert.deepEqual([0, 5.94, 59.94, 59.96, 65.9].map((t) => fmtGap(t)), ['0.0', '5.9', '59.9', '1:00.0', '1:05.9']);
  assert.deepEqual([0.0004, 0.04, 0.094, 0.097, 2.34].map(closeGap), ['0.01', '0.04', '0.1', '0.1', '2.3']); // yours to the next: never none
  assert.deepEqual([3.21, 59.94, 59.96, 74.3].map((x) => gapS(x)), ['3.2 s', '59.9 s', '1:00.0', '1:14.3']); assert.equal(gapS(84, 0), '1:24');
  assert.deepEqual([0.31, 59.994, 59.996].map((t) => fmtGap(t, 2)), ['0.31', '59.99', '1:00.00']); // a relay's, in hundredths
});

test('the small map moves to keep the photo over it, and the course in it', () => {
  // a photo from -50 for 200 units, a course 0..100, a box of 100 px at 1 px a unit
  assert.equal(overPhoto(0, 1, [-50, 200], 100, [0, 100, 0]), 0); // covered: left alone
  assert.equal(overPhoto(20, 0.5, [0, 400], 100, [0, 100, 5]), 5); // moved to the photo's edge, the course 5 px in
  assert.equal(overPhoto(20, 0.5, [-20, 400], 100, [0, 100, 5]), 10); // just to the photo's edge
  const o = overPhoto(25, 0.5, [0, 120], 100, [0, 100, 5]); // a photo smaller than the box: the course still in it
  assert.ok(o >= 5 && o + 50 <= 95, `offset ${o}`);
});
