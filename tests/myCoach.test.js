// Your coach on the course (js/game/myCoach.js): off unless picked, a few calls a race, and nothing of the race changes.
import test from 'node:test';
import assert from 'node:assert/strict';

const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const C = await import('../js/game/myCoach.js');
const { courseSpots } = await import('../js/sim/coachSpot.js');
const { RNG } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');

/** @param {number} seed @param {string} [course] */
function makeRace(seed, course = 'vcp') {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 6 });
  const race = new Race({ course: COURSES.find((c) => c.id === course), divKey: 'hsB', distance: 5000, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[12].ath.id], raceDay: true });
  race.player.ctrl.auto = true;
  return race;
}
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.time}`).join('\n');

test('my coach: nobody there unless you pick, and the pick is kept', () => {
  localStorage.removeItem('harrier.myCoach');
  assert.equal(C.coachPick(), ''); C.setCoachPick('Hilltop'); assert.equal(C.coachPick(), 'Hilltop'); localStorage.removeItem('harrier.myCoach');
  assert.equal(C.offersCoach(makeRace(1)), true); assert.equal(C.offersCoach(/** @type {any} */ ({ player: {}, humans: [1], runners: [], course: { track: true }, D: 5000, track: {} })), false, 'a track has nowhere to stand');
});

test('my coach: a few calls, and the race is the same to the thousandth', () => {
  for (const course of ['vcp', 'mtsac']) {
    const plain = makeRace(7, course); plain.simulateToEnd(0.1);
    for (const spot of courseSpots(plain)) {
      const race = makeRace(7, course), K = new C.CourseCoach(race, spot.label), heard = [];
      let was = '';
      while (!race.done) { race.step(0.1); K.note(2); if (K.text && K.text !== was) heard.push(K.text); was = K.text; }
      assert.equal(table(race), table(plain));
      assert.ok(heard.length >= 1 && heard.length <= 6, `${course} ${spot.label}: ${heard.length}`);
      for (const t of heard) assert.ok(!/undefined|NaN|null/.test(t) && t.length < 110, t);
      if (process.env.SHOW) console.log(course, spot.label, heard);
      assert.equal(race.onCourse.shouts.length, 0);
    }
  }
});

test('my coach: a pick this course has no place for is somewhere all the same, and can be sent away', () => {
  const race = makeRace(3), K = new C.CourseCoach(race, 'Nowhere here');
  assert.ok(race.onCourse); K.leave(); assert.equal(race.onCourse, null);
});
