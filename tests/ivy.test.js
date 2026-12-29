// What a flooded meet brings home (js/game/ivy.js): only in heavy rain, now and then, where it grows; then its story, week by week.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { ivyRace, ivyWeek } = await import('../js/game/ivy.js');
const race = (type = 'heavy') => ({ weather: { fc: { type, temp: 9 } }, runners: ['a', 'b', 'c'].flatMap((t) => Array.from({ length: 7 }, (_, i) => ({ teamId: t, ath: { id: t === 'a' && !i ? 'me' : `${t}${i}` } }))) });
const meet = (course = 'harkness') => ({ key: 'conf', name: 'NESCAC Championships', course });
const save = (seed = 1, more = {}) => ({ seed, season: 2, wi: 5, ...more });
const often = (/** @type {() => any} */ r, /** @type {any} */ m, more = {}) => { let n = 0; for (let i = 0; i < 400; i++) if (ivyRace(save(i, more), r(), m, 'a')) n++; return n / 400; };

test('only in heavy rain, only where it grows, and not every time', () => {
  assert.ok(often(race, meet()) > 0.5 && often(race, meet()) < 0.7);
  assert.ok(often(race, meet('franklin')) > 0.17 && often(race, meet('franklin')) < 0.33);
  assert.equal(often(() => race('rain'), meet()), 0);
  assert.equal(often(race, meet('parliament')), 0);
  assert.equal(often(race, meet(), { mp: {} }), 0, 'never in a shared career');
});
test('the story comes out over three weeks, then is over', () => {
  let seed = 0, s = save(seed);
  while (!ivyRace(s, race(), meet(), 'a') || !s.ivy?.me) s = save(++seed);
  const tired = /** @type {string[]} */ ([]), w = (/** @type {number} */ wi) => ivyWeek(s, { wi, tired: (id) => tired.push(id) });
  assert.deepEqual(w(5), []);
  assert.match(w(6)[0], /^You woke up with an itchy red rash/);
  assert.deepEqual(tired, s.ivy?.ids);
  assert.match(w(7)[0], /in 10 who ran the NESCAC Championships/);
  assert.match(w(8)[0], /poison ivy/);
  assert.equal(s.ivy, undefined);
  assert.deepEqual(w(9), []);
});
test('at the end of a season it is all told at once, and never carried into the next', () => {
  let s = save(0);
  for (let i = 1; !ivyRace(s, race(), meet(), 'a'); i++) s = save(i);
  const t = structuredClone(s);
  assert.equal(ivyWeek(s, { wi: 6, last: true, coach: true }).length, 5);
  assert.deepEqual(ivyWeek({ ...t, season: 3 }, { wi: 1 }), []);
});

test('a runner reads it in the week\'s news, and a coach in the week\'s lines', async () => {
  const K = await import('../js/game/career.js'), D = await import('../js/game/manager.js'), { HS_TEAMS } = await import('../js/data/names.js'), school = HS_TEAMS.Midwest[0];
  const c = K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school, archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: 4 });
  c.wi = 1; c.ivy = { s: c.season, at: 0, meet: 'Early Bird|harkness', share: 60, ids: ['me', 'x'], me: true, teams: 9 };
  const was = c.ath.fatigue; K.nextWeek(c);
  assert.match(c.news.join(' '), /You woke up with an itchy red rash.* So did 1 teammate\./); assert.ok(c.ath.fatigue > was);
  const d = D.newDynasty({ tier: 'hs', sex: 'F', region: 'Midwest', team: school, build: 'contender' });
  d.wi = 1; d.ivy = { s: d.season, at: 0, meet: 'Early Bird|harkness', share: 60, ids: [d.roster[0].id], me: false, teams: 9 };
  assert.match(D.advanceWeek(d).news.map((l) => l.t).join(' '), /1 runner woke up/);
});
