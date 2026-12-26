// A view made before its race (js/ui/aheadView.js) goes only to a race that looks the same: Scene.looksLike and swapRace.
import assert from 'node:assert/strict';

globalThis.localStorage = /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
const { Scene } = await import('../js/render/scene.js');
const { Race } = await import('../js/sim/race.js');
const { Track } = await import('../js/sim/track.js');
const { buildPlan, planSteps } = await import('../js/sim/plan.js');
const { routeSteps, routed } = await import('../js/sim/route.js');
const { ROUTES } = await import('../js/data/routes.js');
const { courseFor } = await import('../js/data/courses.js');
const { makeField } = await import('../js/game/fields.js');
const { RNG } = await import('../js/util.js');

let n = 0;
const ok = (/** @type {unknown} */ v, /** @type {string} */ m) => { assert.ok(v, m); n++; };
/** @param {{ course?: string, seed?: number, field?: number, D?: number, teams?: number }} o */
function raceOf({ course = 'vcp', seed = 5, field = 5, D = 5000, teams = 6 } = {}) {
  const f = makeField(new RNG(field), { divKey: 'hsB', nTeams: teams, level: 60, include: [] });
  return new Race({ course: courseFor(course), divKey: 'hsB', distance: D, entrants: f.entrants, teams: f.teams, playerIds: [], seed });
}
/** a scene with only what the two read @param {any} race */
function sceneOf(race) {
  const s = Object.create(Scene.prototype);
  s.useStyle.call(Object.assign(s, { cv: { style: {} } }), null);
  s.race = race; s.track = race.track; s.course = race.course; s.theme = race.course.theme;
  s.lying = Scene.lyingOf(race); s.wetAt0 = race.track.wet;
  let again = 0;
  s.chase = { forRunners() { again++; } };
  return { s, again: () => again };
}
const a = raceOf(), { s, again } = sceneOf(a);
ok(s.looksLike(a), 'the race it was made for');
const twin = raceOf();
ok(s.looksLike(twin), 'the same race made again (a career: made on a copy first)');
s.swapRace(twin);
ok(s.race === twin && s.track === twin.track && again() === 1, 'it takes the other in its place, its runners to be made ready again');
ok(!s.looksLike(raceOf({ course: 'mtsac' })), 'not another course');
ok(!s.looksLike(raceOf({ D: 4000 })), 'nor another distance');
ok(!s.looksLike(raceOf({ field: 6 })), 'nor other teams: their tents stand by the course');
ok(!s.looksLike(raceOf({ teams: 7 })), 'nor one more of them');
const lying = new Set(Array.from({ length: 12 }, (_, k) => Scene.lyingOf(raceOf({ seed: k + 1 }))));
ok(lying.size > 1, 'water lies there on some days');
const wet = Array.from({ length: 12 }, (_, k) => raceOf({ seed: k + 1 })).find((r) => Scene.lyingOf(r) !== s.lying);
ok(wet && !s.looksLike(wet), 'nor a day with other water lying');
// (after a race the scene does for more than that: Scene.again makes the tents and the water again)
ok(s.sameLand(wet) && s.sameLand(raceOf({ field: 6 })), 'the same land whoever runs, and wet or dry');
ok(!s.sameLand(raceOf({ course: 'mtsac' })) && !s.sameLand(raceOf({ D: 4000 })), 'but not another course or distance');
ok(!s.sameLand(raceOf({ teams: 24 })), 'nor a start wide enough for many more');
{
  const damp = raceOf(); damp.track.wet = s.wetAt0 + 0.3;
  ok(!s.looksLike(damp) && s.sameLand(damp), 'a course wet at the gun: the same land, looking another way');
}

// where a course goes, made a piece at a time, is what is made at once, and is kept
for (const [id, D] of /** @type {[string, number][]} */ ([['holmdel', 5000], ['mtsac', 8000]])) {
  const c = courseFor(id), tr = new Track(c, D, { startWidth: 40 }), g = planSteps(c, tr);
  let k = 0, r = g.next();
  while (!r.done) { k++; r = g.next(); }
  ok(k > 3, `${id}: in pieces`);
  ok(buildPlan(c, tr) === r.value, `${id}: kept for the race`);
}
// and with a real route of its own (js/sim/route.js), that route's: the race made after has the very same
let own = 0;
for (const [id, r] of Object.entries(ROUTES)) for (const D of Object.keys(r.races).map(Number)) {
  const c = courseFor(id);
  if (own >= 3) break;
  let k = 0;
  for (const _ of routeSteps(c, D, 40)) k++;
  const way = routed(c, D);
  if (!way.route) continue;
  own++;
  ok(k > (own === 1 ? 5 : 0), `${id} ${D}: its own way, in pieces`);
  const g = planSteps(way, new Track(way, D, { startWidth: 40 }));
  ok(g.next().done, `${id} ${D}: its plan kept for the race`);
}
ok(own === 3, 'some courses have their own ways');
console.log(`aheadView: ${n} checks passed`);
