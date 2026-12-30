// Harrier's own courses among everyone's: each can be read back, raced and shared as it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTERS } from '../js/data/starterCourses.js';
import { decodeCourse } from '../js/game/ownCode.js';
import { raceOf } from '../js/game/ownCourse.js';
import { canRace, troubles } from '../js/game/ownCheck.js';

test('every one of ours can be raced, has nothing wrong with it and a name of its own', async () => {
  const names = new Set();
  assert.ok(STARTERS.length >= 26);
  for (const s of STARTERS) {
    const r = await decodeCourse(s.code), d = r?.doc ?? r;
    assert.ok(d, s.id); assert.deepEqual(troubles(d), [], s.id); assert.ok(canRace(d), s.id); assert.ok(raceOf(d).D >= 1000, s.id); assert.equal(s.maker, 'Harrier');
    assert.ok(!names.has(d.name), d.name); names.add(d.name);
  }
});
