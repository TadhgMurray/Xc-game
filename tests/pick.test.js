// The coach's pick in college: rating and form for half, the last three races for half (K.depthChart).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const { ovr } = await import('../js/sim/athlete.js');
const K = await import('../js/game/career.js'), { selectionLine } = await import('../js/ui/careerPanels.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { PROGRAMS } = await import('../js/game/programs.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
/** a college runner `spot` on the team by rating, all of it equally fresh */
function make(spot, seed = 4) {
  const c = seeded(seed, () => { const x = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed });
    K.goToCollege(x, { progId: PROGRAMS[0].id, schol: 'full' }); return x; });
  c.mates.slice().sort((x, y) => ovr(y.a) - ovr(x.a)).forEach((m, i) => { m.injury = 0; m.fitness = 0.6; m.fatigue = 0.4; for (const k of Object.keys(m.a)) m.a[k] = 80 - i * 1.5; });
  c.ath.fitness = 0.6; c.ath.fatigue = 0.4;
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80 - (spot - 1) * 1.5 + 0.75;
  return c;
}
const ran = (c, places) => { c.ran = { s: c.season, by: { me: places } }; return c; };
const conf = (c) => c.sched.find((e) => e.meet?.key === 'conf').meet;
const line = (c) => selectionLine(c, K.squadFor(c, conf(c)), conf(c));

test('good races move you up, bad ones down, and one race says nothing yet', () => {
  assert.equal(K.mySpot(make(9)), 9);
  assert.equal(K.squadFor(make(9), conf(make(9))).runs, false);
  assert.equal(K.mySpot(ran(make(9), [1])), 9, 'one race');
  const up = ran(make(9), [1, 4, 2]);
  assert.ok(K.mySpot(up) >= 4 && K.mySpot(up) <= 7, `9th by rating, 1st, 4th and 2nd on the team: #${K.mySpot(up)}`);
  assert.equal(K.squadFor(up, conf(up)).runs, true);
  assert.ok(K.mySpot(ran(make(3), [7, 8])) > 3);
  assert.equal(K.mySpot(ran(make(5), [5, 5, 5])), 5);
  assert.ok(K.mySpot(ran(make(14), [6, 7])) > 7, 'half is not all of it');
  const old = ran(make(9), [1, 1, 1]); old.ran.s--; assert.equal(K.mySpot(old), 9, 'last season\'s are gone');
});
test('the page says why, in or out, with the coach\'s list', () => {
  const up = ran(make(9), [1, 4, 2]), n = K.mySpot(up);
  assert.match(line(up), new RegExp(`You&#39;re in, #${n} of 7\\. Rating and form alone would have you #9\\. Your last three races moved you up: 1st, 4th and 2nd on the team\\.|You're in, #${n} of 7\\. Rating and form alone would have you #9\\. Your last three races moved you up: 1st, 4th and 2nd on the team\\.`));
  assert.match(line(up), /<td>You<\/td><td>\d+<\/td><td>1st, 4th, 2nd<\/td>/);
  const down = ran(make(5), [8, 8]), five = K.depthChart(make(5)).find((x) => x.me).rank;
  assert.match(line(down), new RegExp(`Rating and form alone would have you #${five}\\. Your last two races moved you down: 8th and 8th on the team`));
  assert.match(line(make(12)), /re out: #12, and seven run\.<\/p>$/, 'nothing about races before there are any');
  const tried = make(9), seven = K.depthChart(tried).slice(0, 7).map((x) => x.ath.id); ran(tried, [1, 4, 2]); tried.trial = { s: tried.season, how: 'sim', seven };
  assert.equal(K.squadFor(tried, conf(tried)).runs, false); assert.match(line(tried), /The time trial settled it\.<\/p>$/);
});
test('races are kept for the whole team, three each, and a save without them is picked as before', () => {
  const c = make(5);
  for (let i = 0; i < 4; i++) K.noteRan(c, ['a', 'me', 'b']);
  assert.deepEqual(c.ran.by, { a: [1, 1, 1], me: [2, 2, 2], b: [3, 3, 3] });
  c.season++; K.noteRan(c, ['me']); assert.deepEqual(c.ran.by, { me: [1] });
  const b = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.deepEqual(b.ran, c.ran);
  for (const odd of [undefined, null, 7, { s: c.season }, { s: c.season, by: { me: 'x' } }]) { const d = make(8); d.ran = odd; assert.equal(K.mySpot(d), K.mySpot(make(8))); K.noteRan(d, ['me']); assert.deepEqual(d.ran.by.me, [1]); }
  // and a real race writes them
  const r = make(5); r.wi = r.sched.findIndex((e) => e.type === 'meet');
  const meet = r.sched[r.wi].meet, race = seeded(9, () => K.buildMeet(r, meet)); race.simulateToEnd?.(0.6); K.recordMeet(r, race, meet);
  assert.ok(Object.keys(r.ran.by).length >= 7 && r.ran.by.me?.length === 1);
});
