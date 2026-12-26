// Still to do: what a pro nearly did, and the one they chase (game/stillToDo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), S = await import('../js/game/stillToDo.js'), PL = await import('../js/game/proLife.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { todoPanel } = await import('../js/ui/stillToDo.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
function pro(year = 4, seed = 5) {
  const c = seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed }));
  c.season = 4; c.year = 4; c.phase = 'recruit'; seeded(seed, () => K.goToCollege(c, { progId: 'cUAA', schol: 0.5 }));
  c.season = 8; seeded(seed, () => K.turnPro(c)); PL.newWinter(c); PL.startWinter(c);
  c.year = year; c.season = 7 + year; c.ath.age = 22 + year;
  return c;
}
const NAMES = { worlds: 'World Championships', trials: 'National trials', atapuerca: 'Cross de Atapuerca' };
const ran = (c, key, place, s = c.season - 1) => c.history.push({ s, tier: 'pro', year: c.year - (c.season - s), week: 10, key, meet: NAMES[key], course: 'franklin', dist: 10000, place, of: 88, time: 1800, win: 1790 });

test('only what you nearly did, from your own races', () => {
  const c = pro();
  assert.deepEqual(S.nearMisses(c), [], 'nothing raced, nothing nearly done'); assert.ok(!S.askNow(c)); assert.equal(todoPanel(c), '');
  ran(c, 'worlds', 60); ran(c, 'trials', 40); assert.deepEqual(S.nearMisses(c), [], '60th is not near');
  ran(c, 'worlds', 5); ran(c, 'trials', 8);
  const g = S.nearMisses(c); assert.ok(g.length >= 2 && g.length <= 3);
  assert.deepEqual(g.find((x) => x.k === 'win' && x.key === 'worlds'), { k: 'win', key: 'worlds', meet: 'World Championships', v: 3 });
  assert.ok(g.some((x) => x.k === 'team'), '8th at the trials, with six going');
  assert.match(S.todoText(c, g[0]).sub, /5th in year 3/); assert.ok(S.askNow(c));
  ran(c, 'trials', 3); assert.ok(!S.nearMisses(c).some((x) => x.k === 'team'), 'made it since');
});

test('you chase one for years, it is said once when it is done, and then it is on the list', () => {
  const c = pro(); ran(c, 'worlds', 2);
  const g = S.nearMisses(c)[0]; assert.equal(g.k === 'win' && g.v, 1); S.chase(c, g);
  assert.ok(!S.askNow(c)); assert.match(todoPanel(c), /Win the World Championships/); assert.equal(S.chaseWeek(c), '');
  c.season++; c.year++; c.ath.age++; assert.ok(!S.askNow(c), 'still chasing it');
  const x = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.deepEqual(S.chasing(x), g, 'it is kept in the save');
  ran(x, 'worlds', 1, x.season);
  assert.equal(S.chaseWeek(x), 'You did it: you won the World Championships. It took you 2 winters.'); assert.equal(S.chaseWeek(x), '');
  assert.equal(S.chasing(x), null); assert.deepEqual(S.doneList(x), [{ t: 'You won the World Championships', s: [5] }], 'once, not twice');
});

test('none is an answer, a rival can go, and only a career of your own is asked', () => {
  const c = pro(); ran(c, 'worlds', 2); S.chase(c, null); c.season++; assert.ok(!S.askNow(c)); c.season += 2; assert.ok(S.askNow(c));
  c.year = 1; assert.ok(!S.askNow(c)); c.year = 7; c.mp = /** @type {any} */ ({ id: 'x' }); assert.ok(!S.askNow(c)); assert.deepEqual(S.nearMisses(c), []); delete c.mp;
  const rv = c.rivals?.[0];
  assert.ok(rv); c.h2h[rv.ath.id] = { w: 3, l: 5 };
  const g = S.nearMisses(c).find((x) => x.k === 'rival'); assert.ok(g); S.chase(c, g); assert.ok(S.chasing(c));
  c.h2h[rv.ath.id].w = 6; assert.match(S.chaseWeek(c), /more often than not/);
  const d = pro(); const r2 = d.rivals[0]; d.h2h[r2.ath.id] = { w: 3, l: 5 }; S.chase(d, { k: 'rival', id: r2.ath.id, nm: 'X' }); d.rivals = []; assert.equal(S.chasing(d), null, 'gone, so no longer there to chase');
});

test('a round number is near when you are within half a percent of it', () => {
  const c = pro(); K.ensureCareer?.(c);
  c.track = /** @type {any} */ ({ ...c.track, prs: { 5000: { time: 802.4, meet: 'US Championships' } } });
  c.history.push({ s: c.season - 1, tier: 'pro', year: 3, week: 9, key: 'tusa', meet: 'US Championships', track: true, event: 5000, place: 9, of: 14, time: 802.4 });
  const g = S.nearMisses(c).find((x) => x.k === 'time'); assert.deepEqual(g, { k: 'time', ev: 5000, v: 800 });
  assert.match(S.todoText(c, g).t, /Break 13:20/); c.track.prs[5000].time = 807; assert.ok(!S.nearMisses(c).some((x) => x.k === 'time'));
});

test('on the last winter a meet that is not on again is left out', () => {
  const c = pro(); ran(c, 'worlds', 2); c.ath.age = 35; c.wi = c.sched.length; assert.deepEqual(S.nearMisses(c), []);
});
