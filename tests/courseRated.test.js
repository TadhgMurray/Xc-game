// The courses' ratings worked out ahead (js/data/ratings.js, js/sim/courseRated.js) are what rating.js makes of them, to the second.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
const { COURSES, DIVISIONS, raceDistance } = await import('../js/data/courses.js'), { ratedAhead, ratingShown } = await import('../js/sim/courseRated.js');
const { courseRating, courseParts } = await import('../js/sim/rating.js');

test('each says what working it out here says; one for a course changed since isn\'t used', () => {
  let had = 0, all = 0;
  for (const c of COURSES) for (const D of new Set(Object.keys(DIVISIONS).map((d) => raceDistance(c, /** @type {any} */ (d))))) {
    all++; const a = ratedAhead(c, D); if (!a) continue;
    had++; const r = courseRating(c, D);
    assert.equal(a.sec5k, r.sec5k, `${c.id} ${D}: run node scripts/ratings.mjs`); assert.equal(a.D, r.D);
    assert.deepEqual(courseParts(/** @type {any} */ (a)), courseParts(r), `${c.id} ${D}: run node scripts/ratings.mjs`);
  }
  // (courses changed without it made again are only slower: said, not failed, as the build makes it itself)
  if (had < all) console.log(`${all - had} of ${all} ratings are behind their courses: node scripts/ratings.mjs`);
  assert.ok(had > all / 2, `only ${had} of ${all} used: node scripts/ratings.mjs`);
});
test('a course in other weather, or changed, is worked out afresh', () => {
  const c = COURSES[0], D = raceDistance(c, 'hsB'), wet = { ...c, mud: 0.9 };
  assert.ok(ratedAhead(c, D)); assert.equal(ratedAhead(wet, D), null); assert.equal(ratingShown(wet, D).sec5k, courseRating(wet, D).sec5k);
  assert.equal(ratedAhead(c, D + 7), null);
});
