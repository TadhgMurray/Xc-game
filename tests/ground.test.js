// Every cross-country course's ground in the behind view (tools/groundcheck.mjs): where the course runs over
// itself its stretches meet, the course keeps no crease its profile doesn't have, and the land stays within the
// course's own heights. And what lies and stands on it near the lens (grass tufts, stones and leaves drawn over the 3D
// picture; stakes, rope, fans, barriers and arches at the course's edge) sits on the ground drawn under it: none in the
// air over a hillside's downhill side, none sunk into it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSES } from '../js/data/courses.js';
import { check, details } from '../tools/groundcheck.mjs';

for (const c of COURSES.filter((x) => !x.track && !x.indoor)) {
  test(`ground: ${c.id}`, () => {
    const r = check(c);
    assert.ok(r.meet <= 0.05, `stretches drawn ${r.meet.toFixed(2)} m apart where they meet (${r.top.join(' ')})`);
    assert.ok(r.kink <= Math.max(0.05, r.own * 1.1), `a crease of ${r.kink.toFixed(3)} (profile's sharpest ${r.own.toFixed(3)})`);
    assert.ok(r.wild <= 2, `the land ${r.wild.toFixed(1)} m outside the course's heights`);
    const g = details(c, 100);
    assert.ok(g.n > 1000, `only ${g.n} grass tufts drawn`);
    assert.ok(Math.abs(g.worst) <= 0.05, `a grass tuft ${g.worst.toFixed(2)} m ${g.worst > 0 ? 'above' : 'into'} the ground drawn there (${g.worstAt})`);
    assert.ok(g.edge <= 0.05, `something at the course's edge stands ${g.edge.toFixed(2)} m off the ground drawn there`);
  });
}
