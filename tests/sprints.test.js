// The sprints, the hurdles and the 4x100 as they are run (js/sim/sprint.js, sprintRace.js, js/game/sprintMeet.js): times that land where the
// quick results do, the same rules for everyone, false starts, heats and finals, and a finished event the records book takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DIVISIONS, TRACKS, courseFor } from '../js/data/courses.js';
import { kindOf } from '../js/data/events.js';
import { sprintsFor, isSprint } from '../js/data/sprints.js';
import { SPRINT_FIELDS, SprintMeet } from '../js/game/sprintMeet.js';
import { recordEvent } from '../js/game/eventBook.js';
import { quickEvent } from '../js/sim/meetEvent.js';
import { DT } from '../js/sim/sprint.js';
import { SprintRace, sprintTrack } from '../js/sim/sprintRace.js';
import { specOf } from '../js/sim/sprintSpec.js';

const IN = /** @type {any} */ (TRACKS.find((t) => t.indoor)).id;
/** @typedef {import('../js/sim/types.js').DivKey} DivKey */
const DIVS = /** @type {DivKey[]} */ (Object.keys(DIVISIONS));
/** @param {any} o @returns {SprintMeet} */
const meet = ({ ev, divKey = 'colM', indoor = false, field = 'inv', heats, seed = 5, way = 'tap', me = false }) => {
  const F = SPRINT_FIELDS[DIVISIONS[/** @type {DivKey} */ (divKey)].tier][field];
  return new SprintMeet({ course: courseFor(indoor ? IN : 'hayward'), ev, divKey, way, heats: heats ?? F.heats, field: F.level, seed, meetName: 'Test',
    me: me ? { first: 'Jordan', last: 'Reyes', up: 0, team: /** @type {any} */ ({ id: 'me', name: 'Harrier TC', short: 'HTC', colors: ['#a00', '#fff'] }) } : null });
};
const mean = (/** @type {number[]} */ a) => a.reduce((x, y) => x + y, 0) / a.length;
/** the race run on with the button left as it is @param {SprintRace} R @param {number} s */
const run = (R, s) => { for (let k = 0; k < s / DT && !R.over; k++) R.step(DT); };

test('every level has its events, and none of them is a distance race', () => {
  for (const d of DIVS) for (const indoor of [false, true]) {
    const L = sprintsFor(d, indoor);
    assert.ok(L.every(isSprint) && new Set(L).size === L.length);
    assert.equal(L.includes('4x100'), !indoor);
  }
  assert.ok(!isSprint(800) && !isSprint('4x400'));
  assert.ok(sprintsFor('hsG').includes(101) && sprintsFor('proM').includes(111));
});

test('real hurdles: how many, how high and how far apart', () => {
  const at = (/** @type {number} */ ev, /** @type {DivKey} */ d) => { const s = /** @type {any} */ (specOf(ev, d, false)); return [s.hurdles.n, s.hurdles.first, s.hurdles.space, s.hurdles.H]; };
  assert.deepEqual(at(111, 'proM'), [10, 13.72, 9.14, 1.067]);
  assert.deepEqual(at(101, 'proW'), [10, 13, 8.5, 0.838]);
  assert.deepEqual(at(401, 'colM').slice(0, 3), [10, 45, 35]);
});

test('played times land where the quick results do, at every level, both ways', () => {
  for (const way of ['tap', 'hold']) for (const divKey of DIVS) for (const indoor of [false, true]) for (const ev of sprintsFor(divKey, indoor)) {
    const ours = [], quick = [];
    for (let k = 0; k < 6; k++) {
      const M = meet({ ev, divKey, indoor, heats: 0, seed: k * 37 + 3, way }), w = M.winds[0] ?? 0, f = M.runOut();
      assert.ok(f.rows.every((r) => r.time), `${divKey} ${ev}`);
      ours.push(/** @type {number} */ (f.rows[0].time) * (1 + 0.0052 * w * (M.o.ev === 200 ? 0.55 : 1)));
      for (let s = 0; s < 5; s++) quick.push(/** @type {number} */ (quickEvent({ ev, divKey, indoor, seed: k * 5 + s, rounds: 1, wind: 0,
        entrants: M.who.map((e) => (e.legs ? { teamId: e.teamId, legs: e.legs.map((l) => l.ath) } : { ath: e.ath, teamId: e.teamId })) }).rows[0].time));
    }
    const d = mean(ours) / mean(quick) - 1;
    assert.ok(Math.abs(d) < 0.03, `${way} ${divKey} ${indoor ? 'in' : 'out'} ${ev}: ${(d * 100).toFixed(2)}%`);
  }
});

test('the same seed is the same race', () => {
  for (const ev of [100, 111, '4x100']) assert.deepEqual(meet({ ev }).runOut().rows, meet({ ev }).runOut().rows);
});

test('heats: the first of each and the fastest of the rest go on, the best to the middle lanes', () => {
  const M = meet({ ev: 200, field: 'champ' }), f = M.runOut(), [heats, final] = f.rounds;
  assert.equal(heats.groups.length, 3); assert.equal(final.groups[0].rows.length, 8);
  const on = new Set(heats.through);
  for (const g of heats.groups) assert.ok(g.rows.slice(0, 2).every((r) => on.has(r.i)));
  const rest = heats.groups.flatMap((g) => g.rows.slice(2)).sort((a, b) => /** @type {number} */ (a.time) - /** @type {number} */ (b.time));
  assert.ok(rest.slice(0, 2).every((r) => on.has(r.i)));
  assert.deepEqual(final.groups[0].rows.map((r) => r.lane).sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
  const quickest = /** @type {number[]} */ (heats.through)[0];
  assert.ok([4, 5].includes(/** @type {any} */ (final.groups[0].rows.find((r) => r.i === quickest)).lane));
  assert.equal(new Set(f.rows.map((r) => r.i)).size, f.rows.length);
  assert.equal(f.rows.length, M.who.length);
});

test('false starts: before the gun at every level, and inside 0.1 s where blocks have sensors', () => {
  /** @param {DivKey} divKey @param {number} after */
  const go = (divKey, after) => { const R = meet({ ev: 100, divKey, field: 'dual', me: true }).race(), me = R.me; if (after > 0) run(R, after); R.press(true); run(R, 0.02); return me; };
  assert.equal(go('hsB', 0.06).falseStart, false);
  assert.equal(go('colM', 0.06).falseStart, true);
  assert.equal(go('proW', 0.06).falseStart, true);
  assert.equal(go('proW', 0.14).falseStart, false);
});

test('your own race goes by the same rules: left alone it does nothing for you, and played as a rival plays it is as good', () => {
  const idle = meet({ ev: 100, me: true, heats: 0 }), R = idle.race();
  run(R, 40);
  const row = idle.rowsOf(R, 0).find((r) => r.i === 0);
  assert.ok(row && (row.out || row.time === null || row.place === 8));
  const M = meet({ ev: 100, me: true, heats: 0 }), A = M.race(); A.auto(); run(A, 40);
  const mine = /** @type {any} */ (M.rowsOf(A, 0).find((r) => r.i === 0));
  assert.ok(Math.abs(mine.time / M.who[0].worth - 1) < 0.025, `${mine.time} for ${M.who[0].worth}`);
});

test('a finished sprint goes into the records book; a windy one is told apart', () => {
  const M = meet({ ev: 100, heats: 0 }), f = M.runOut();
  assert.equal(kindOf(f.ev), 'sprint'); assert.equal(typeof f.rounds[0].groups[0].wind, 'number');
  const lines = recordEvent(f, { course: courseFor('hayward'), entrants: M.who, me: null, meetName: 'Test' });
  assert.ok(lines);
});

test('a race on the straight has the room for it, and the track it is made from is left as it was', () => {
  for (const id of ['hayward', IN]) { const c = courseFor(id), was = JSON.stringify(c), t = sprintTrack(c, id === IN ? 60 : 111); assert.notEqual(t, c); assert.equal(JSON.stringify(c), was); }
});
