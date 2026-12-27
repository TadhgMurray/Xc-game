// Every kind of event's code and mark (docs/events-plan.md): js/data/events.js, js/data/marks.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../js/data/events.js';
import * as M from '../js/data/marks.js';
import { COURSES, raceDistance, DIVISIONS } from '../js/data/courses.js';

const NEW = Object.keys(E.EVENTS).map(Number).filter((ev) => E.kindOf(ev));

test('codes: each a number an old save, a board and an online room can hold, and none a cross country distance', () => {
  const xc = new Set(COURSES.flatMap((c) => Object.keys(DIVISIONS).map((d) => Math.round(raceDistance(c, d)))));
  for (const ev of NEW) {
    assert.ok(Number.isInteger(ev) && ev > 0 && ev <= 20000, `${ev}`);
    assert.ok(!xc.has(ev), `${ev} is a distance some course is run at`);
    assert.equal(E.evMeters(ev) === 0, E.biggerWins(ev), `${ev}: only what isn't run has no distance`);
  }
  for (const ev of [800, 1500, 1609, 3001, 10000]) assert.equal(E.kindOf(ev), undefined);
  assert.equal(E.runAs(E.LJ, [800, 1600]), null); // (nobody is put in the 800 for the long jump)
});

test('feet and inches: every quarter of an inch comes back itself, and its meters are the rule books\'', () => {
  for (let q = 1; q < 12000; q++) { const mm = M.mmOf(0, q / 4); assert.equal(Math.floor(mm / 6.35 + 1e-9), q); }
  assert.equal(M.feetText(M.mmOf(6, 2)), '6\' 2"');
  assert.equal(M.feetText(M.mmOf(48, 7.25)), '48\' 7¼"');
  assert.equal(M.meterText(M.mmOf(6, 2)), '1.88 m');
  assert.equal(M.meterText(M.mmOf(50, 0)), '15.24 m');
  assert.equal(M.feetText(1870), '6\' 1½"');
  assert.equal(M.meterText(8950), '8.95 m');
});

test('the better mark: less time, more meters, more points, and any mark over none', () => {
  assert.ok(M.isBetter(100, 10.1, 10.2) && !M.isBetter(100, 10.2, 10.2));
  assert.ok(M.isBetter(E.LJ, 7100, 7000) && M.isBetter(E.DEC, 8000, 7900));
  assert.ok(M.isBetter(E.SP, 1, null) && !M.isBetter(E.SP, null, 1) && !M.isBetter(E.SP, null, null));
  assert.deepEqual([7000, null, 7300, 7100].sort((a, b) => M.compareMarks(E.LJ, a, b)), [7300, 7100, 7000, null]);
});

test('a jump is never read as a time, nor a time as a jump', () => {
  assert.equal(M.markOf(E.LJ, { time: 7.1 }), null);
  assert.equal(M.markOf(100, { mark: 7100 }), null);
  assert.deepEqual(M.asMark(E.LJ, 7100), { mark: 7100 });
  assert.deepEqual(M.asMark(200, 21.3), { time: 21.3 });
});

test('as written', () => {
  assert.equal(M.markText(E.LJ, 7100, { tier: 'pro', wind: 1.3 }), '7.10 m (+1.3)');
  assert.equal(M.markText(E.HJ, M.mmOf(6, 2), { tier: 'hs', both: true }), '6\' 2" (1.88 m)');
  assert.equal(M.markText(E.SP, 18000, { tier: 'college', both: true }), '18.00 m (59\' 0½")');
  assert.equal(M.markText(E.DEC, 8123), '8,123');
  assert.equal(M.markText(100, 10.05, { wind: -0.4 }), '10.05 (−0.4)');
  assert.ok(M.isWindy(2.1) && !M.isWindy(2) && !M.isWindy(null));
});
