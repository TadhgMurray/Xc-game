// A pro's winter (js/game/proLife.js): the races you accept, a contract that asks for something, and the money.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), P = await import('../js/game/proLife.js'), RV = await import('../js/game/rivals.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { DECISIONS } = await import('../js/game/workouts.js');
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok', name); };
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const copy = (s) => JSON.parse(JSON.stringify(s));
/** a new pro, with no winter of their own yet (as in a save from before) @param {number} s */
const pro = (s) => {
  const c = seeded(s, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: s }));
  c.tier = 'college'; K.turnPro(c);
  return c;
};
/** a winter under way at a step, on the step's own terms (the clubs' are in careerRoads.test.js) @param {number} s @param {number} lvl @param {Partial<P.Winter>} [o] */
const at = (s, lvl, o = {}) => { const c = pro(s); assert.ok(P.newWinter(c)); for (const k of ['pay', 'kind', 'till', 'free', 'job', 'show', 'trips']) delete c.pro[k]; Object.assign(c.pro, { lvl, buy: [], picks: { 2: 'strong', 4: 'strong' }, ...o }); return c; };
/** a race run, without running it @param {any} c @param {string} key @param {number} place */
const ran = (c, key, place) => {
  const e = c.sched.find((x) => x.meet?.key === key);
  c.history.push({ s: c.season, tier: 'pro', year: c.year, week: e.week, meet: e.meet.name, key, course: e.meet.course, dist: 8000, of: 50, place });
  if (key === 'trials') c.qual.trials = place <= 6;
};
const strong = (c) => c.sched.find((e) => e.week === 2).meet.key;

test('only a runner\'s own career, and not in the middle of a winter', () => {
  const c = pro(1);
  assert.equal(P.winter(c), null); assert.equal(P.settle(c), undefined);
  c.wi = 3; const old = K.migrateCareer(copy(c));
  assert.ok(old && !old.pro && !P.pending(old), 'an old save goes on as it was');
  K.advanceWeek(old); K.nextWeek(old);
  assert.equal(P.newWinter({ ...c, mp: {} }), false);
  assert.equal(P.newWinter({ ...c, tier: 'college' }), false);
  while (old.wi < old.sched.length) { K.advanceWeek(old); K.nextWeek(old); }
  assert.equal(K.endSeason(old), 'next');
  assert.ok(P.newWinter(old) && P.pending(old), 'its next winter has the two pages');
  assert.ok(P.pending(K.migrateCareer(copy(old))), 'and still has after a reload');
});
test('the races you accept are the ones on the calendar', () => {
  for (let s = 1; s <= 12; s++) {
    const c = at(s, 1); c.season = s; c.pro.s = s; const all = P.choices(c);
    for (const w of [2, 4]) assert.equal(new Set(['strong', 'weak', 'home'].map((k) => all[w][k].e.meet?.name ?? 'home')).size, 3);
    P.pickRace(c, '2', 'home'); P.pickRace(c, '4', 'weak'); assert.equal(P.pickRace(c, '6', 'weak'), false);
    P.startWinter(c);
    assert.equal(c.sched.length, 10);
    assert.equal(c.sched[1].meet.key, 'clubs'); assert.equal(c.sched[3].meet.name, all[4].weak.e.meet.name);
    assert.equal(P.pickRace(c, '2', 'strong'), false, 'no changes once it starts');
    for (const w of [2, 4]) {
      const a = new Set(RV.attending(c, all[w].strong.e.meet).map((r) => r.ath.id));
      for (const k of ['weak', 'home']) if (all[w][k].e.meet) assert.ok(RV.attending(c, all[w][k].e.meet).every((r) => !a.has(r.ath.id)), 'nobody is at both');
    }
  }
  const c = at(2, 1); P.pickRace(c, '4', 'home'); P.startWinter(c);
  assert.equal(c.sched[3].type, 'train');
  assert.ok(K.buildMeet(c, P.choices(c)[2].home.e.meet).runners.length > 30, 'club nationals has a field');
});
test('the money adds up, and you can\'t spend what you don\'t have', () => {
  const c = at(3, 2, { saved: 1000 });
  assert.equal(P.toSpend(c), 24000);
  assert.ok(P.toggleBuy(c, 'camp') && P.toggleBuy(c, 'early'));
  assert.equal(P.left(c), 4000);
  assert.equal(P.toggleBuy(c, 'therapy'), false, 'two of the three on this contract');
  P.toggleBuy(c, 'early');
  const two = at(3, 2); assert.ok(P.toggleBuy(two, 'camp') && P.toggleBuy(two, 'therapy'), 'any two, with nothing saved'); assert.equal(P.left(two), 500);
  P.startWinter(c);
  ran(c, strong(c), 1); ran(c, 'trials', 2); P.settle(c);
  assert.equal(c.pro.end.left, 1000 + 35000 - 12000 - 15000 + 5000 + 2000);
  const left = c.pro.end.left; P.settle(c); assert.equal(c.pro.end.left, left, 'once');
  const poor = at(4, 1); assert.equal(P.toSpend(poor), 3000);
  assert.equal(P.toggleBuy(poor, 'camp'), false); assert.equal(P.toggleBuy(poor, 'early'), false, 'the smallest contract alone pays for none');
  assert.equal(P.toSpend(at(5, 0)), 0, 'a job pays for your living, and no more');
});
test('do what they ask and it grows, miss it and it goes down a step', () => {
  /** @param {number} lvl @param {[string, number][]} rows */
  const end = (lvl, rows) => { const c = at(6, lvl); P.startWinter(c); for (const [k, p] of rows) ran(c, k === 'abroad' ? strong(c) : k, p); P.settle(c); return c; };
  assert.equal(end(0, [['abroad', 10]]).pro.end.lvl, 1); assert.equal(end(0, [['abroad', 11]]).pro.end.lvl, 0);
  assert.equal(end(1, [['abroad', 20]]).pro.end.lvl, 2); assert.equal(end(1, [['trials', 7]]).pro.end.lvl, 0);
  assert.equal(end(2, [['abroad', 11], ['trials', 6]]).pro.end.lvl, 3); assert.equal(end(2, [['abroad', 11]]).pro.end.lvl, 1);
  assert.equal(end(3, [['trials', 1], ['worlds', 21]]).pro.end.lvl, 2); assert.equal(end(3, [['trials', 1], ['worlds', 20]]).pro.end.lvl, 3);
  assert.equal(end(2, []).pro.end.met, false);
  const c = end(1, [['trials', 1]]);
  assert.ok(P.answerOffer(c, 'stay')); const left = c.pro.end.left;
  c.wi = 0; c.season++; P.newWinter(c);
  assert.equal(c.pro.lvl, 1); assert.equal(c.pro.saved, left);
  const d = end(1, [['trials', 1]]); d.wi = 0; d.season++; P.newWinter(d); assert.equal(d.pro.lvl, 2);
  assert.equal(P.answerOffer(end(2, []), 'stay'), false, 'nothing to stay on when it shrank');
});
test('a job and a flight tire you, therapy and early flights help, and the camp lifts Endurance', () => {
  /** @param {number} lvl @param {P.Buy[]} buy @param {P.Pick} [pick] */
  const run = (lvl, buy, pick = 'strong') => { const c = at(7, lvl, { buy, picks: { 2: pick, 4: 'strong' } }); c.ath.pot = 99; P.startWinter(c); const e0 = c.ath.a.end; for (let i = 0; i < 2; i++) { K.advanceWeek(c); if (i < 1) K.nextWeek(c); } return { f: c.ath.fatigue, e0 }; };
  const base = run(2, []);
  assert.ok(run(0, []).f > base.f); assert.ok(run(2, ['therapy']).f < base.f); assert.ok(run(2, ['early']).f < base.f);
  assert.ok(run(2, [], 'home').f < base.f, 'no flight');
  assert.ok(run(2, ['camp']).e0 > base.e0);
  const c = at(7, 2), wk = /** @type {any} */ ({});
  assert.equal(DECISIONS.altitude.when(c, wk), false, 'the free trip to altitude is gone');
});
test('physical therapy for an injury comes out of the same money', () => {
  const c = at(8, 2); P.startWinter(c);
  const before = P.left(c); P.pay(c, K.physioCost(c).cash); assert.equal(P.left(c), before - 225);
  const d = at(8, 2, { buy: ['therapy'] }); P.startWinter(d); assert.equal(K.physioCost(d).cash, 0);
  const e = at(8, 0); P.startWinter(e); assert.equal(K.physioCost(e).cash, 0); assert.ok(K.physioCost(e).fat > 0);
});
console.log(`${n} pro winter tests passed`);
