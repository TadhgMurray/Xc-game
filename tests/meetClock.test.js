import test from 'node:test';
import assert from 'node:assert/strict';
import { startOf, timetable, costOf, tired, restText, clockAt, daysOf, DAY } from '../js/game/meetClock.js';
import { MILE, TWO_MILE, SC3000 } from '../js/data/events.js';

const inv = { key: 'tinvite', teams: 11, local: true }, open = { key: 'topen', teams: 3, local: true };
test('meet clock: a high school meet runs in the usual order', () => {
  assert.deepEqual(timetable(inv, 'hs', [3200, 800, 1600, '4x800']).map((x) => x.ev), ['4x800', 1600, 800, 3200]);
  assert.ok(startOf(open, 'hs', 3200) < startOf(inv, 'hs', 3200), 'a small meet is over sooner');
  assert.equal(startOf(inv, 'hs', MILE), startOf(inv, 'hs', 1600));
  assert.equal(startOf(inv, 'hs', TWO_MILE), startOf(inv, 'hs', 3200));
});
test('meet clock: big meets take days', () => {
  const n = { key: 'tncaa', champ: 'NCAA' };
  assert.equal(daysOf(n, 'college'), 3);
  assert.ok(startOf(n, 'college', 5000) - startOf(n, 'college', 10000) > DAY);
  assert.equal(startOf(n, 'college', 5000) - startOf(n, 'college', 1500), 103); // 5:12 and 6:55 pm in Eugene
  assert.equal(clockAt(n, 'college', startOf(n, 'college', 1500)), 'Saturday 5:15 pm');
  assert.equal(startOf({ key: 'tconf', champ: 'Conference' }, 'college', SC3000) > DAY, true);
});
test('meet clock: the closer the first race, the worse the second', () => {
  let last = 1;
  for (const g of [15, 30, 60, 120, 180, 360, DAY]) { const c = costOf(1600, g); assert.ok(c < last, `${g}`); last = c; }
  assert.ok(Math.abs(costOf(1600, 120) - 0.0115) < 0.002, 'about 1% after two hours');
  assert.ok(costOf(1600, 30) > 0.028 && costOf(1600, 30) < 0.04);
  assert.ok(costOf(1600, DAY) < 0.001 && costOf(10000, DAY) > 0.002);
  const one = tired([{ ev: 1600, at: 0 }], 60), two = tired([{ ev: '4x800', at: 0 }, { ev: 1600, at: 60 }], 120);
  assert.ok(two > one, 'a third race costs more than a second');
  assert.ok(tired([{ ev: 1600, at: 0, eased: 1 }], 60) < one * 0.5);
  assert.equal(tired([], 60), 0);
  assert.ok(tired([{ ev: 1600, at: 0 }], 60, 90) < tired([{ ev: 1600, at: 0 }], 60, 50));
});
test('meet clock: words', () => {
  assert.deepEqual([35, 120, 140, DAY, 2 * DAY].map(restText), ['35 min', '2 h', '2 h 20 min', 'a day', 'two days']);
});
