// The middle of a track, from behind and in first person (js/render/trackChase.js): no runway, pit, mat or throwing circle on the lanes, at any stadium.
// (Only the steeplechase's water jump leaves the lanes and comes back to them, as it does on a real track; it isn't counted here.)
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { TRACKS } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { ChaseView } = await import('../js/render/chase.js');
const { ovalOf } = await import('../js/data/oval.js');
const { chaseInfield, infieldOf } = await import('../js/render/trackChase.js');

/** how far inside a closed line a point is, below 0 outside it @param {number[][]} C @param {number} x @param {number} y */
function within(C, x, y) {
  let far = Infinity, inside = false;
  C.forEach(([bx, by], i) => {
    const [ax, ay] = C.at(i - 1) ?? [0, 0], L = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L));
    far = Math.min(far, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
  });
  return inside ? far : -far;
}
test('nothing laid in the infield reaches the lanes, whatever the race', () => {
  for (const course of /** @type {any[]} */ (TRACKS)) for (const D of [1500, 5000]) {
    const f = makeField(new RNG(7), { divKey: 'colM', nTeams: 2 });
    const race = /** @type {any} */ (new Race(/** @type {any} */ ({ course, divKey: 'colM', distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 7, weather: false })));
    /** @type {number[][][]} */ const laid = [];
    const v = Object.assign(Object.create(ChaseView.prototype), race.plan, { sc: { race: { steeple: true, weather: null }, track: race.track, course, theme: course.theme, W: 1280, H: 720 },
      geom: ovalOf(course), indoor: !!course.indoor, cam: { x: 0, y: 0, z: 2 }, proj: () => null, poly: (/** @type {any} */ _, /** @type {number[][]} */ q) => { laid.push(q); return true; } });
    chaseInfield(v, /** @type {any} */ (new Proxy({}, { get: () => () => {}, set: () => true })), (/** @type {string} */ c) => c);
    const { curb, z } = infieldOf(v), things = laid.slice(1).filter((q) => q.some((p) => p[2] > z + 0.007)); // (the grass itself and its stripes: up to the curb)
    assert.ok(things.length > 12, `${course.id}: ${things.length} things`);
    for (const q of things) for (const [x, y] of q) { const d = within(curb, x, y); assert.ok(d > 0.9, `${course.id} ${D} m: ${d.toFixed(2)} m from the lanes`); }
  }
});
