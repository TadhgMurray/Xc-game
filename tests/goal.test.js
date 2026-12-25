// A goal of your own for the season, and the goodbye to the seniors (js/game/goal.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), G = await import('../js/game/goal.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed = 3, o = {}) => seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed, ...o }));
const ran = (c, o) => c.history.push(/** @type {any} */ ({ s: c.season, tier: c.tier, key: 'invite', meet: 'Belmont Plateau Invitational', dist: 5000, place: 20, of: 80, time: 1200, ...o }));

test('three goals that fit, the same all season, until the first championship', () => {
  const c = make(), S = G.goalsOf(c);
  assert.deepEqual(S.opts.map((o) => o.k), ['time', 'rival', 'place']);
  assert.equal(S.pick, null);
  const was = JSON.stringify(S.opts);
  assert.ok(G.pickGoal(c, 'time') && !G.pickGoal(c, 'nonsense'));
  c.wi = 5; ran(c, {});
  assert.equal(JSON.stringify(G.goalsOf(c).opts), was);
  assert.ok(G.pickGoal(c, 'none') && G.myGoal(c) === null && G.goalEnd(c) === null && G.goalNow(c) === '');
  G.pickGoal(c, 'place'); ran(c, { key: 'conf', meet: 'League championship', place: 12 });
  assert.equal(G.canPick(c), false);
  assert.equal(G.pickGoal(c, 'none'), false);
});
test('a time is quicker than last year', () => {
  const c = make(); c.season = 2; c.year = 2;
  ran(c, { s: 1, time: 1100 });
  const g = G.goalsOf(c).opts[0];
  assert.ok(g.k === 'time' && g.v < 1100 && g.v % 10 === 0, String(g.v));
});
test('how it went', () => {
  const c = make(), [t, r, p] = G.goalsOf(c).opts;
  G.pickGoal(c, 'time');
  assert.equal(G.goalEnd(c).k, '', 'never raced');
  ran(c, { time: t.v + 3.2 });
  assert.match(G.goalEnd(c).t, /3\.2 s short\.$/); assert.equal(G.goalEnd(c).k, 'bad');
  ran(c, { time: t.v - 0.5, meet: 'State championship', key: 'big' });
  assert.match(G.goalEnd(c).t, /at State, in the last race you had\.$/); assert.equal(G.goalEnd(c).k, 'good');
  G.pickGoal(c, 'rival');
  assert.match(G.goalEnd(c).t, /never met/);
  c.h2h[r.id] = { w: r.w + 2, l: r.l + 1 };
  assert.match(G.goalEnd(c).t, /You did, 2 of the 3 times you met/);
  G.pickGoal(c, 'place'); ran(c, { key: p.key, place: p.v, meet: p.meet });
  assert.equal(G.goalEnd(c).k, 'good');
});
test('old saves, track and shared careers', () => {
  const c = make(); delete c.goal; delete c.byes;
  const o = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  assert.equal(G.goalsOf(o).pick, null);
  assert.equal(G.goalNow(o), '');
  o.part = 'track'; assert.equal(G.goalsOf(o), null);
  o.part = 'xc'; o.mp = /** @type {any} */ ({ id: 'x' }); assert.equal(G.goalsOf(o), null);
});
test('seniors get a goodbye, those you raced most first', () => {
  const c = make();
  c.mates[0].yr = 4; c.mates[1].yr = 4; c.mates.slice(2).forEach((m) => { m.yr = 1; });
  c.h2h[c.mates[1].id] = { w: 3, l: 11, last: /** @type {any} */ ({ won: true }) };
  const [b, a] = [c.mates[1], c.mates[0]].map((m) => `${m.first} ${m.last}`);
  c.wi = c.sched.length; K.endSeason(c);
  assert.equal(c.byes.s, c.season);
  assert.deepEqual(c.byes.list.map((x) => x.nm), [b, a]);
  assert.match(c.byes.list[0].t, /^She beat you 11 times in 14, but not the last time\./);
});
