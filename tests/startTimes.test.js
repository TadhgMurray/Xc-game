// The list of real start times: every course is one of the game's, every time a time, every entry with its source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { START_TIMES, USUAL_TIMES } from '../js/data/startTimes.js';
import { courseById } from '../js/data/courses.js';

test('start times: known courses, real times, a source for each', () => {
  assert.equal(new Set(START_TIMES.map((m) => m.name)).size, START_TIMES.length);
  for (const m of START_TIMES) {
    if (m.course) assert.equal(courseById(m.course)?.id, m.course, m.name);
    assert.match(m.from, /^https:\/\//, m.name);
    assert.ok(m.races.length, m.name);
    for (const r of m.races) {
      assert.match(r.t, /^([01]\d|2[0-3]):[0-5]\d$/, m.name);
      assert.ok(!Number.isNaN(Date.parse(r.date)) && Math.abs(r.sun) <= 90, m.name);
      if (r.sun < -6) assert.ok(r.t > '18:00' || r.t < '07:00', `${m.name}: dark by day`);
    }
  }
});

test('usual times: from before to', () => {
  for (const [k, u] of Object.entries(USUAL_TIMES)) assert.ok(/^\d\d:\d\d$/.test(u.from) && /^\d\d:\d\d$/.test(u.to) && u.from < u.to, k);
});
