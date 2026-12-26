// What a pro works on for the year (game/yearWork.js).
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), Y = await import('../js/game/yearWork.js'), PL = await import('../js/game/proLife.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
function pro(age = 27, seed = 5) {
  const c = seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed }));
  c.season = 4; c.year = 4; c.phase = 'recruit'; seeded(seed, () => K.goToCollege(c, { progId: 'cUAA', schol: 0.5 }));
  c.season = 8; seeded(seed, () => K.turnPro(c)); PL.newWinter(c);
  c.ath.age = age; for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80;
  return c;
}

test('asked once a winter from 26, and the trade is made once', () => {
  assert.ok(!Y.askWork(pro(25))); const c = pro(26); assert.ok(Y.askWork(c));
  assert.deepEqual(Y.worksOf(c), ['lap', 'hills', 'soft', 'none']); assert.ok(!Y.startWork(c, 'hold'), 'not at 26');
  assert.ok(Y.startWork(c, 'lap')); assert.deepEqual([c.ath.a.kck, c.ath.a.spd, c.ath.a.hil, c.ath.a.end], [83, 83, 78.1, 80]);
  assert.ok(!Y.startWork(c, 'hills') && !Y.askWork(c)); assert.equal(c.ath.a.hil, 78.1);
  const x = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.ok(!Y.askWork(x), 'kept in the save'); x.season++; assert.ok(Y.askWork(x));
});

test('near the top there is less to gain, so less is given up', () => {
  const c = pro(); c.ath.a.hil = 98; Y.startWork(c, 'hills'); assert.equal(c.ath.a.hil, 99); assert.equal(c.ath.a.mud, 79);
  const d = pro(); d.ath.a.hil = 99; Y.startWork(d, 'hills'); assert.equal(d.ath.a.mud, 80);
});

test('from 30 you can hold on: some of a year\'s endurance kept, and never a gain', () => {
  const run = (k, age) => { const c = pro(age); assert.ok(Y.startWork(c, k)); K.endSeason(c); return c.ath.a.end; };
  assert.deepEqual(Y.worksOf(pro(30)), ['lap', 'hills', 'hold', 'none']);
  assert.ok(Math.abs(run('hold', 32) - run('none', 32) - Y.HOLD) < 1e-9); assert.ok(run('hold', 30) <= 80 && run('hold', 30) > run('none', 30));
  const last = pro(35); assert.ok(!Y.worksOf(last).includes('hold'), 'nothing to hold on for in the last year');
  const said = pro(31); said.last = said.season; assert.ok(!Y.worksOf(said).includes('hold'));
});

test('what each course asks for, and every race of the winter is on the page', () => {
  assert.deepEqual(['parliament', 'moesgaard', 'italica', 'kololo', 'franklin', 'belgrade', 'cinque', 'elgoibar', 'nowhere'].map(Y.suits), ['soft', 'soft', 'hills', 'hills', 'lap', 'lap', 'none', 'none', 'none']);
  const l = Y.winterCourses(pro()); assert.equal(l.filter((x) => x.week === 2).length, 3); assert.equal(l.filter((x) => x.week === 4).length, 2);
  assert.ok(['National trials', 'World Championships'].every((n) => l.some((x) => x.meet === n)));
});

test('a shared career, a track season and a season under way are not asked', () => {
  const c = pro(); c.mp = /** @type {any} */ ({ id: 'x' }); assert.ok(!Y.askWork(c)); delete c.mp;
  c.wi = 2; assert.ok(!Y.askWork(c)); c.wi = 0; c.part = 'track'; assert.ok(!Y.askWork(c));
});
