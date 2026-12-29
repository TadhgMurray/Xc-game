// A career's events played (js/ui/eventPlay.js): the people and the track they get, and that the career keeps what was seen on the field.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } });

const K = await import('../js/game/career.js');
const T = await import('../js/game/tfCareer.js');
const { fallsFor, groupEvents, TYPES } = await import('../js/game/tfGroups.js');
const { schoolsIn } = await import('../js/game/homeState.js');
const { givenOf, meetFor } = await import('../js/ui/eventPlay.js');
const { sprintAlone } = await import('../js/ui/fieldRuns.js');
const { FieldEvent, multiResult, partsOf, quickPart } = await import('../js/sim/meetEvent.js');
const { isMulti, isField } = await import('../js/data/events.js');
const { markOf } = await import('../js/data/marks.js');
const { usualOf } = await import('../js/game/fieldMeet.js');
const { venueCourse } = await import('../js/game/track.js');
const { courseById } = await import('../js/data/courses.js');

const s0 = schoolsIn('PA')[0];
const make = (grp, sex) => T.begin(K.newCareer({ sex, talent: 'prospect', archetype: 'balanced', first: 'A', last: 'B', region: s0.region, state: 'PA', school: [s0.name, s0.short, ...s0.colors], schoolId: s0.id, seed: 5 }), { grp, type: Object.keys(TYPES[grp])[0], events: groupEvents(grp, 'hs', sex).slice(0, 3) });
/** as the page plays it, with nobody at the button */
function played(s) {
  const meet = meetFor(s), { setup } = meet;
  if (isMulti(s.ev)) return multiResult(setup, partsOf(setup).map((_, p) => quickPart(setup, p))).rows;
  if (isField(s.ev)) { const F = new FieldEvent(setup); while (F.next()) F.work(); return F.result().rows; }
  const c = venueCourse(s.meet); return Object.values(sprintAlone({ meet, ev: s.ev, seed: setup.seed, slow: 0, course: c.track && !!c.indoor === s.indoor ? c : courseById(s.indoor ? 'armory' : 'hayward'), name: 'x' }));
}
test('a year of a career in every group, every event played: the results are the ones that were seen', () => {
  for (const [grp, sex] of [['spr', 'F'], ['jmp', 'M'], ['thr', 'F'], ['mul', 'M']]) {
    const c = make(grp, sex); let n = 0; T.playFall(c, fallsFor(grp, sex)[1]);
    while (T.startPart(c)) while (c.wi < c.sched.length) {
      const m = T.thisMeet(c); T.trainWeekTf(c);
      if (m) {
        T.beginMeet(c);
        for (let ev = T.nextEvent(c); ev != null; ev = T.nextEvent(c)) {
          const s = T.eventSetup(c, ev), M = meetFor(s), people = M.setup.entrants; assert.equal(people[0].ath.last, 'B'); assert.deepEqual(people[0].ath.look, c.ath.look);
          assert.ok(people.every((e) => e.ath.look && e.ath.tactic && e.team?.colors?.length > 1 && e.teamId), 'everyone can be drawn'); assert.ok(isMulti(ev) || usualOf(M, 0, ev) > 0, String(ev));
          const rows = played(s), before = structuredClone(rows), { res } = T.doEvent(c, ev, givenOf(rows)); n++;
          for (const r of before) assert.equal(markOf(ev, res.rows.find((x) => x.i === r.i)), markOf(ev, r), `${ev} ${r.i}`);
          if (before.length === res.rows.length && isField(ev)) assert.deepEqual(res.rows.map((r) => r.i), before.map((r) => r.i));
          const h = c.history.at(-1); assert.equal(h.event, ev); assert.equal(markOf(ev, h), markOf(ev, before.find((r) => r.i === 0))); assert.ok(!('rest' in h));
        }
        T.finishMeet(c);
      }
      T.nextWeek(c);
    }
    assert.ok(n >= 5, `${grp} ${n}`);
  }
});
