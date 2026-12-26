// Which button the stick goes to from the one it's on (js/ui/padMenu.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const { nearest } = await import('../js/ui/padMenu.js');
const box = (left, top, w = 80, h = 40) => ({ left, right: left + w, top, bottom: top + h });

test('pad: along a row, then down to the one below', () => {
  const row = [box(0, 0), box(100, 0), box(200, 0)], under = [box(0, 60, 280), box(100, 120)];
  const all = [...row, ...under];
  assert.equal(nearest(row[0], all, 'right'), 1);
  assert.equal(nearest(row[2], all, 'left'), 1);
  assert.equal(nearest(row[1], all, 'down'), 3);
  assert.equal(nearest(under[0], all, 'down'), 4);
  assert.equal(nearest(under[1], all, 'up'), 3);
});

test('pad: left and right keep to the row first, then to whatever is off it', () => {
  const all = [box(0, 0), box(100, 200), box(600, 0)];
  assert.equal(nearest(all[0], all, 'right'), 2);
  assert.equal(nearest(all[0], all.slice(0, 2), 'right'), 1);
  assert.equal(nearest(all[0], all, 'left'), -1);
  assert.equal(nearest(all[0], all, 'up'), -1);
  assert.equal(nearest(all[0], all, 'down'), 1);
});

test('pad: straight below beats nearer but well to the side', () => {
  const from = box(0, 0), all = [box(400, 60), box(0, 110)];
  assert.equal(nearest(from, all, 'down'), 1);
});
