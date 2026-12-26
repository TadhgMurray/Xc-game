// The start sheet's words on the course and the day, worked out ahead a piece at a time (js/sim/rating.js ratingSteps): the
// same numbers as worked out at once, and nothing left of it for the press of the button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conditions, courseRating, ratingSteps, usualDay } from '../js/sim/rating.js';
import { courseById } from '../js/data/courses.js';

/** the same code with nothing kept yet @type {typeof import('../js/sim/rating.js')} */ const fresh = await import(/** @type {any} */ ('../js/sim/rating.js?fresh'));

test('a course rated ahead, a piece at a time: the same as at once, and kept', () => {
  for (const id of ['crystal', 'mtsac']) {
    const c = /** @type {any} */ (courseById(id)), D = 5000, day = { ...usualDay(c), temp: 27 };
    let n = 0;
    for (const _ of ratingSteps(c, D, day)) n++;
    assert.ok(n > 5, `${id}: in pieces (${n})`);
    assert.deepEqual([courseRating(c, D), conditions(c, D, day)], [fresh.courseRating(c, D), fresh.conditions(c, D, { ...day })]);
  }
});
