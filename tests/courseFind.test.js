// The search for a course (js/ui/courseFind.js). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { findCourses, foundLine } = await import('../js/ui/courseFind.js');
const { COURSES } = await import('../js/data/courses.js');
/** @param {string} q */
const ids = (q) => [...findCourses(q) ?? []];

test('course search: every course is found by its own name, however its accents and stops are typed', () => {
  for (const c of COURSES) {
    assert.ok(ids(c.name).includes(c.id), c.name);
    assert.ok(ids(c.name.normalize('NFD').replace(/[^A-Za-z0-9ł ]/g, '').replace(/ł/g, 'l')).includes(c.id), `${c.name}, plain`);
    assert.ok(ids(c.place).includes(c.id), c.place);
  }
});

test('course search: a state by its two letters, a country by its name, a meet where no place fits', () => {
  for (const q of ['mt sac', 'MTSAC', 'mount sac']) assert.deepEqual(ids(q), ['mtsac'], q);
  assert.deepEqual(ids('iowa state').length, 1);
  assert.deepEqual(new Set(ids('NY')), new Set(COURSES.filter((c) => c.place.endsWith('New York')).map((c) => c.id)));
  assert.deepEqual(ids('usa'), COURSES.filter((c) => c.country === 'USA').map((c) => c.id));
  assert.deepEqual(ids('united states'), ids('usa'));
  assert.deepEqual(ids('spain'), COURSES.filter((c) => c.country === 'ESP').map((c) => c.id));
  assert.ok(ids('foot locker').length && ids('worlds').length > 3 && ids('ncaa d3').length > 5);
  // ("in" is Indiana, not every invitational)
  assert.ok(ids('in').length < 10);
});

test('course search: nothing typed is every course, and nothing found says so', () => {
  for (const q of ['', '  ', '.']) assert.equal(findCourses(q), null);
  assert.equal(foundLine('', null), `${COURSES.length} courses`);
  assert.equal(findCourses('zzz')?.size, 0);
  assert.match(foundLine(' zzz ', new Set()), /“zzz”/);
});
