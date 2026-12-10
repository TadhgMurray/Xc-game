// Every cross-country course's ground in the behind view (tools/groundcheck.mjs): where the course runs over
// itself its stretches meet, the course keeps no crease its profile doesn't have, and the land stays within the
// course's own heights.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../js/data/courses.js';
import { check } from '../tools/groundcheck.mjs';

for (const c of COURSES.filter((x) => !x.track && !x.indoor)) {
  test(`ground: ${c.id}`, () => {
    const r = check(c);
    assert.ok(r.meet <= 0.05, `stretches drawn ${r.meet.toFixed(2)} m apart where they meet (${r.top.join(' ')})`);
    assert.ok(r.kink <= Math.max(0.05, r.own * 1.1), `a crease of ${r.kink.toFixed(3)} (profile's sharpest ${r.own.toFixed(3)})`);
    assert.ok(r.wild <= 2, `the land ${r.wild.toFixed(1)} m outside the course's heights`);
  });
}
