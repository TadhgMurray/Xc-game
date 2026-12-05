// Venue names, the season's best result and landmark heights. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const I = await import('../js/game/indoor.js');
const { bestResult } = await import('../js/game/bests.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { REGIONS } = await import('../js/game/schedule.js');
const { COURSES } = await import('../js/data/courses.js');
const { LANDMARKS } = await import('../js/render/landmarks.js');

test('polish: no placeholder venue names in the high school track and indoor seasons', () => {
  for (const region of Object.keys(REGIONS)) {
    if (!HS_TEAMS[region]) continue;
    const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region, school: HS_TEAMS[region][0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
    const meets = [...T.trackSchedule(c), ...(I.indoorSchedule(c) || [])].filter((e) => e.type === 'meet').map((e) => e.meet);
    for (const m of meets) {
      const v = m.venue?.name || '';
      assert.ok(!/state (meet|indoor meet)|meet stadium/i.test(v), `${region} ${m.name}: ${v}`);
    }
  }
});

test('polish: the season\'s best result weighs the meet, not just the place', () => {
  const opener = { place: 4, of: 20, rating: { pts: 640 } }, state = { place: 12, of: 160, rating: { pts: 760 } };
  assert.equal(bestResult([opener, state]), state);
  // without ratings, the place against the field size
  assert.equal(bestResult([{ place: 4, of: 20 }, { place: 12, of: 160 }]).place, 12);
  assert.equal(bestResult([{ place: null, of: 10 }]), null);
});

test('polish: landmarks stand on the ground near them', () => {
  for (const c of COURSES) for (const lm of c.landmarks || []) {
    if (lm.base == null || !LANDMARKS[lm.kind]) continue;
    const e = c.elev.map((p) => p[1]), lo = Math.min(...e), hi = Math.max(...e);
    // within 60 m of the course's own heights (Arthur's Seat rises from its foot, not its top)
    assert.ok(lm.base > lo - 60 && lm.base < hi + 60, `${c.id} ${lm.kind}: base ${lm.base}, course ${lo}-${hi}`);
  }
});
