// Turning pro straight from high school, and going to college after all (game/early.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), E = await import('../js/game/early.js'), R = await import('../js/game/recruiting.js');
const PL = await import('../js/game/proLife.js'), { proPage } = await import('../js/ui/proLife.js');
const { HS_TEAMS } = await import('../js/data/names.js');
/** a senior on signing day, with a mile like that */
const senior = (mile, sex = 'M', seed = 5) => {
  const r = new RNG(seed), k = Math.random; Math.random = () => r.next();
  try {
    const c = K.newCareer({ first: 'Ana', last: 'Ruiz', sex, region: 'Midwest', school: HS_TEAMS.Midwest[2], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed });
    c.year = 4; c.season = 4; c.ath.age = 17; c.wi = c.sched.length;
    if (mile) (c.track ??= { prs: {} }).prs = { 1609: { time: mile, s: 4, tier: 'hs', year: 4, meet: 'New Balance Nationals', venue: 'Penn' } };
    assert.equal(K.endSeason(c), 'recruit'); R.signingDay(c); return c;
  } finally { Math.random = k; }
};
const yearOn = (c) => { c.wi = c.sched.length; return K.endSeason(c); };

test('early: only a time like the real ones, or a national title, gets a contract', () => {
  assert.ok(!E.canSkip(senior(243))); assert.ok(E.canSkip(senior(241)));
  assert.ok(!E.canSkip(senior(277, 'F'))); assert.ok(E.canSkip(senior(275, 'F')));
  const c = senior(0); assert.ok(!E.canSkip(c));
  c.history.push({ s: 4, tier: 'hs', key: 'nationals', place: 2, meet: 'Nike Cross Nationals', time: 900 }); assert.ok(!E.canSkip(c));
  c.history.push({ s: 4, tier: 'hs', key: 'nationals', place: 1, meet: 'Nike Cross Nationals', time: 900 }); assert.ok(E.canSkip(c));
  c.mp = { id: 'x' }; assert.ok(!E.canSkip(c));
});

test('early: signed, a pro of 18 with a contract, new rivals, and the high school kept', () => {
  const c = senior(239), was = c.rivals.map((x) => x.ath.id), team = c.team.name;
  const P = proPage(c); assert.match(P.right + P.foot, /3:59|Sign and turn pro/); assert.match(P.foot, /Back to the colleges/);
  K.turnPro(c); PL.newWinter(c);
  assert.equal(c.tier, 'pro'); assert.equal(c.pro.lvl, E.STEP); assert.equal(c.from.name, team); assert.equal(c.phase, null);
  assert.ok(c.rivals.length && c.rivals.every((x) => !was.includes(x.ath.id))); assert.ok(c.log.some((x) => /straight from high school/.test(x.text)));
  assert.ok(E.canStudy(c)); assert.ok(!E.canStudy(senior(239)));
  const back = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.deepEqual(back.early, c.early); assert.equal(back.tier, 'pro');
});

test('early: college after all, with offers, four seasons, then pro again', () => {
  let c = senior(239); K.turnPro(c); PL.newWinter(c); assert.equal(yearOn(c), 'next'); PL.newWinter(c);
  c.study = c.season; assert.equal(yearOn(c), 'recruit'); assert.equal(yearOn(c), 'recruit', 'asked twice, a year older once');
  const age = c.ath.age; c = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.equal(c.phase, 'recruit'); assert.equal(c.ath.age, age);
  const o = R.signingOptions(c)[0]; assert.ok(!o.walkOn, 'a coach wants a pro');
  K.goToCollege(c, { progId: o.pid, schol: o.schol, walkOn: o.walkOn });
  assert.equal(c.tier, 'college'); assert.equal(c.year, 1); assert.equal(c.early.back, 6); assert.ok(!c.pro && !c.study); assert.ok(!E.canStudy(c));
  assert.ok(c.rivals.every((x) => !x.ath.nation || x.ath.nation === 'USA') && c.rivals.length);
  let n = 0; for (let st = ''; st !== 'pro-decision' && n < 9; n++) { st = yearOn(c); if (st === 'offseason') K.stayInSchool(c); }
  assert.equal(n, 4); K.turnPro(c); assert.ok(PL.newWinter(c)); assert.equal(c.tier, 'pro'); assert.ok(!E.canStudy(c));
});

test('early: three seasons to change your mind, and an old pro save has none', () => {
  const c = senior(239); K.turnPro(c);
  for (let y = 1; y <= 3; y++) { assert.ok(E.canStudy(c), `year ${y}`); yearOn(c); }
  assert.ok(!E.canStudy(c));
  const old = JSON.parse(JSON.stringify(c)); delete old.early; const o = K.migrateCareer(old); assert.ok(!E.canStudy(o)); assert.equal(yearOn(o), 'next');
});
