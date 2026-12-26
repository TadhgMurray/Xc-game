// The season's race for the last places on the team (js/game/trial.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const { ovr } = await import('../js/sim/athlete.js');
const K = await import('../js/game/career.js'), TL = await import('../js/game/trial.js'), CA = await import('../js/game/carryOn.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { PROGRAMS } = await import('../js/game/programs.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
/** a college runner the week before the conference meet, `spot` on the depth chart */
function make(spot, seed = 4) {
  const c = seeded(seed, () => { const x = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed });
    K.goToCollege(x, { progId: PROGRAMS[0].id, schol: 'full' }); return x; });
  c.wi = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'conf') - 1;
  const order = c.mates.slice().sort((x, y) => ovr(y.a) - ovr(x.a));
  order.forEach((m, i) => { m.injury = 0; m.fitness = 0.6; m.fatigue = 0.4; for (const k of Object.keys(m.a)) m.a[k] = 80 - i * 1.5; });
  c.ath.fitness = 0.6; c.ath.fatigue = 0.4;
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80 - (spot - 1) * 1.5 + 0.75;
  return c;
}
const run = (c) => { const o = TL.trialNow(c), r = TL.buildTrial(c, o); r.player.ctrl.auto = true; r.simulateToEnd(0.6); return { o, r }; };

test('only near the line, once a season, in the week before the conference meet', () => {
  for (const [spot, yes] of [[3, false], [5, false], [7, true], [8, true], [14, false]]) assert.equal(!!TL.trialNow(make(spot)), yes, `spot ${spot}`);
  const strong = make(8); strong.ath.a.end += 15; strong.ran = { s: strong.season, by: { [strong.ath.id]: [18, 18, 18] } };
  assert.ok(K.mySpot(strong) > 5 && TL.trialNow(strong) === null, 'no race for someone far better than the chart says');
  const c = make(8), at = (f) => { const x = structuredClone(c); f(x); return TL.trialNow(x); };
  assert.equal(at((x) => { x.wi -= 2; }), null);
  assert.equal(at((x) => { x.redshirt = true; }), null);
  assert.equal(at((x) => { x.ath.injury = 2; }), null);
  assert.equal(at((x) => { x.mp = { id: 'x' }; }), null);
  assert.equal(CA.stopAt(c, /** @type {any} */ ({ body: [] }), 'ok'), 'question', 'and carrying on stops for it');
  const was = K.mySpot(c); TL.coachPicks(c);
  assert.equal(TL.trialNow(c), null);
  assert.equal(K.mySpot(c), was, 'the coach\'s order stands');
});
test('the first two are in, for the championships and no longer', () => {
  const seen = new Set(), conf = (c) => c.sched.find((e) => e.meet?.key === 'conf').meet;
  for (let s = 1; s < 14 && seen.size < 2; s++) {
    const c = make(8, s), tired = c.ath.fatigue, { o, r } = run(c), l = TL.recordTrial(c, o, r, 'sim');
    seen.add(c.trial.made);
    assert.equal(c.trial.seven.length, 7);
    assert.ok(o.safe.every((a) => c.trial.seven.includes(a.id)));
    assert.equal(K.mySpot(c) <= 7, c.trial.made);
    assert.equal(K.squadFor(c, conf(c)).runs, c.trial.made);
    assert.match(l.t, c.trial.made ? /You're in the seven/ : /took the last place/);
    assert.ok(c.ath.fatigue > tired);
    const b = K.migrateCareer(JSON.parse(JSON.stringify(c)));
    assert.equal(K.squadFor(b, conf(b)).runs, c.trial.made, 'the same after a reload');
    b.season++; assert.ok(K.mySpot(b) > 7, 'next year it starts over');
  }
  assert.equal(seen.size, 2, 'it can go either way');
});
