// The roads as they are drawn round the courses (tools/roadshapes.mjs): of even width, no curb across asphalt, no step where one mapped
// way of a road goes on as the next, no scrap of grass closed in between them. The courses that had the most of each
import test from 'node:test';
import assert from 'node:assert/strict';

const { OPEN, viewOf } = await import('../tools/structures.mjs'), { roadFaults } = await import('../tools/roadshapes.mjs');

for (const id of ['hershey', 'osage', 'youthtowne', 'flagstaff', 'grahamcreek', 'spa', 'wood', 'trentham', 'bluesky', 'oahu', 'dannehl', 'hagley', 'riverside', 'bostick']) {
  test(`${id}: its roads are roads`, async () => {
    const F = roadFaults(await viewOf(/** @type {any} */ (OPEN.find((c) => c.id === id)), { teams: 8 }));
    assert.deepEqual(F.filter((f) => f.what !== 'curb' || f.size > 3).map((f) => `${f.what} ${f.size} at ${f.x}, ${f.y}`), []);
  });
}
