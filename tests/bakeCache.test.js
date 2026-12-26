// Pictures baked for a course (js/render/bakeCache.js): those of a view only looked at go when another course is begun; those of a race stay.
import test from 'node:test';
import assert from 'node:assert/strict';

const { cached, cachedSteps, dropBaked, lookedAt, raced, bakedNow } = await import('../js/render/bakeCache.js');
const all = () => bakedNow().all.join(' ');

test('one course looked at after another: only the last is kept', () => {
  lookedAt('a', () => { cached('sky|a', () => 1); cached('trees|a', () => 1); cached('sky|a', () => 2); });
  dropBaked('b');
  assert.equal(all(), '', 'asked for again by its own view it is still only looked at');
  lookedAt('b', () => [...cachedSteps('sky|b', function* () { yield 1; return 3; })]);
  dropBaked('b');
  assert.equal(all(), 'sky|b', 'the same course begun again keeps its own');
});
test('taken by a race, they stay for the next race there', () => {
  raced('b'); dropBaked('c');
  assert.equal(all(), 'sky|b');
  lookedAt('b', () => cached('sky|b', () => assert.fail('made twice')));
  dropBaked('c');
  assert.equal(all(), 'sky|b', 'looked at later, a race\'s own is still the race\'s');
});
test('one made ahead and then asked for by a race is the race\'s', () => {
  lookedAt('d', () => cached('sky|d', () => 4));
  assert.equal(cached('sky|d', () => 5), 4);
  dropBaked('e');
  assert.equal(all(), 'sky|b sky|d');
});
test('a view that throws leaves nothing marked after it', () => {
  assert.throws(() => lookedAt('f', () => { throw new Error('x'); }));
  cached('sky|g', () => 6); dropBaked('h');
  assert.match(all(), /sky\|g/);
});
