// The race of the day (game/daily.js): the same for everyone, days gone by never change, the first try counts.
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const D = await import('../js/game/daily.js');
const { courseById } = await import('../js/data/courses.js');
const { dailyRace } = await import('../js/ui/daily.js');
const { hashStr } = await import('../js/util.js');
const FIRST = D.POOL[0][0], range = (n) => Array.from({ length: n }, (_, i) => FIRST + i);

test('daily: the day is the one in UTC', () => {
  const at = Date.UTC(2026, 11, 25);
  assert.equal(D.dayOf(at), FIRST); assert.equal(D.dayOf(at - 1), FIRST - 1); assert.equal(D.dayOf(at + 864e5 - 1), FIRST);
  assert.equal(D.dayName(FIRST), 'Friday, December 25'); assert.equal(D.dailyOn(FIRST + 1).field, 'champ', 'Saturday');
});

test('daily: every course comes around, none soon again, and all are real', () => {
  const days = range(400).map((d) => D.courseOn(d));
  for (const id of D.POOL.flatMap((p) => p[1])) { assert.ok(courseById(id), id); assert.ok(days.slice(0, 150).includes(id), id); }
  days.forEach((id, i) => assert.ok(!days.slice(Math.max(0, i - 10), i).includes(id), `${id} back too soon on day ${i}`));
});

test('daily: a course that joins later changes no day before it', () => {
  const more = /** @type {any} */ ([...D.POOL, [FIRST + 90, ['newone', 'newtwo']]]);
  for (const d of range(90)) assert.equal(D.courseOn(d, more), D.courseOn(d));
  const after = range(200).slice(90).map((d) => D.courseOn(d, more));
  assert.ok(after.includes('newone') && after.includes('newtwo'));
  // the first hundred days, as they went out: if this fails, a day people have raced (or will) has moved
  assert.equal(hashStr(range(28).map((d) => D.courseOn(d)).join()), 2819369139, 'to January 21, 2027');
  assert.equal(hashStr(range(40).map((d) => D.courseOn(d)).join()), 2609991053, 'with the three that joined on January 22, to February 2');
  assert.equal(hashStr(range(100).map((d) => D.courseOn(d)).join()), 2396679409, 'with the fifteen that joined on February 3');
});

test('daily: the same race whatever your name is, and the same result run the same way', () => {
  const d = D.dailyOn(FIRST + 2), rows = (r) => r.runners.map((x) => (x.isPlayer ? 'you' : `${x.ath.first} ${x.ath.last}`) + JSON.stringify(x.ath.a));
  const a = dailyRace(d, 'Sam'), b = dailyRace(d, `${a.runners[0].ath.first} ${a.runners[0].ath.last}`);
  assert.deepEqual(rows(b), rows(a)); assert.equal(JSON.stringify(b.forecast), JSON.stringify(a.forecast));
  assert.equal(a.player.ath.first, 'Sam'); assert.equal(a.player.ath.mono, true);
  for (const r of [a, b]) { r.player.ctrl.auto = true; r.simulateToEnd(0.25); }
  assert.deepEqual(b.results().map((x) => [x.r.idx, x.r.time]), a.results().map((x) => [x.r.idx, x.r.time]));
});

test('daily: the first try counts, days in a row, and the line to send', () => {
  localStorage.setItem('harrier.daily', '{"by":7}');
  assert.deepEqual(D.tries(), { days: [], run: 0, best: 0 });
  assert.equal(D.countTry(100, { place: 9, of: 84, time: 1124.1 }), true);
  assert.equal(D.countTry(100, { place: 1, of: 84, time: 900 }), false, 'only the first');
  assert.deepEqual(D.tryOn(100), [100, 9, 84, 112410]);
  D.countTry(101, { place: 0, of: 84, time: null });
  assert.equal(D.tryText(D.tryOn(101)), 'Did not finish');
  assert.equal(D.streak(101), 0, 'left: not a day, and the run is over'); assert.equal(D.tries().best, 1);
  D.countTry(102, { place: 3, of: 84, time: 1000 }); assert.equal(D.streak(102), 1, 'from one again');
  D.countTry(103, { place: 3, of: 84, time: 1000 });
  assert.equal(D.streak(103), 2); assert.equal(D.streak(104), 2, 'still on, today not run yet'); assert.equal(D.streak(105), 0);
  D.countTry(105, { place: 2, of: 84, time: 1000 });
  assert.equal(D.streak(105), 1); assert.equal(D.tries().best, 2);
  for (let i = 0; i < 60; i++) D.countTry(106 + i, { place: 2, of: 84, time: 1000 });
  assert.equal(D.streak(165), 61, 'longer than the days kept'); assert.equal(D.tries().days.length, 40);
  assert.equal(D.shareText([FIRST, 9, 84, 112410], 'Parliament Hill, HS Boys 5K', 4), 'Harrier race of the day, Dec 25: Parliament Hill, HS Boys 5K. 9th of 84, 18:44.1. 4 days in a row.');
  // days counted before a race had to be finished stay
  const id = Object.keys(JSON.parse(localStorage.getItem('harrier.daily')).by)[0];
  localStorage.setItem('harrier.daily', JSON.stringify({ v: 1, by: { [id]: { days: [[101, 0, 84, 0], [100, 9, 84, 112410]], run: 2, best: 2 } } }));
  assert.equal(D.streak(101), 2);
  D.countTry(102, { place: 3, of: 84, time: 1000 }); assert.equal(D.streak(102), 3);
  localStorage.removeItem('harrier.daily');
});
