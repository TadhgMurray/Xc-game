// A field's runners further apart than usual (fields.js `wide`): the English National and the Europeans.
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const { makeField } = await import('../js/game/fields.js'), { seasonSchedule, fixFields } = await import('../js/game/schedule.js');

test('a wide field has a stronger front and a weaker back, and the same runners by name', () => {
  const make = (wide) => makeField(new RNG(7), { divKey: 'proM', nTeams: 9, from: 'england', clubs: true, stars: false, wide }).entrants.map((e) => e.ath);
  const mean = (l) => l.reduce((s, a) => s + a.a.end, 0) / l.length, sorted = (l) => [...l].sort((a, b) => b.a.end - a.a.end);
  const a = make(undefined), b = make(1.8);
  assert.deepEqual(a.map((x) => x.last), b.map((x) => x.last)); assert.deepEqual(make(1).map((x) => x.a.end), a.map((x) => x.a.end));
  assert.ok(mean(sorted(b).slice(0, 4)) > mean(sorted(a).slice(0, 4)), 'the front'); assert.ok(mean(sorted(b).slice(-10)) < mean(sorted(a).slice(-10)) - 3, 'the back');
});

test('both meets have it, in a new season and in one under way in an older save', () => {
  const at = (key) => [7, 8, 9].flatMap((s) => seasonSchedule('pro', 'Northeast', s)).find((e) => e.meet?.key === key);
  for (const key of ['euro', 'parliament']) {
    const e = at(key), old = { ...e, meet: { ...e.meet, lvl: 0 } }; delete old.meet.wide;
    assert.ok(e.meet.wide > 1.2); fixFields([old]); assert.equal(old.meet.wide, e.meet.wide); assert.equal(old.meet.lvl, e.meet.lvl);
  }
});
