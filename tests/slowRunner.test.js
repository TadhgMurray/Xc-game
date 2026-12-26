// A runner who starts at the back: what the game tells them has to be true of them.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), { breakdown } = await import('../js/sim/moments.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const race = (seed, slow) => seeded(seed, () => {
  const c = K.newCareer({ first: 'Ben', last: 'Ruiz', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[2], archetype: 'balanced', talent: 'walkon', tactic: 'pack', seed });
  if (slow) c.mates = []; // (varsity, not the JV race: game/varsity.js)
  if (slow) for (const k of Object.keys(c.ath.a)) c.ath.a[k] = Math.max(1, c.ath.a[k] - 23);
  c.wi = c.sched.findIndex((e) => e.type === 'meet');
  const r = K.buildMeet(c, c.sched[c.wi].meet); r.player.ctrl.auto = true; r.simulateToEnd(0.6); return r;
});
test('running alone at the back, nobody tells you to tuck in', () => {
  for (const s of [3, 5, 8]) {
    const r = race(s, true); assert.equal(r.player.place, r.results().length);
    assert.ok(!breakdown(r, r.player).some((x) => /hardly drafted/.test(x.t)), `seed ${s}`);
  }
});
test('with runners just ahead and no shelter taken, they do', () => {
  const r = race(3, false), P = r.player; P.tally.draft = 0;
  const q = r.runners.find((x) => x !== P); P.splits[0] = q.splits[0] + 1.5;
  assert.ok(breakdown(r, P).some((x) => /hardly drafted/.test(x.t)));
});
test('a PR by over a minute is said in minutes', async () => {
  const { gapS } = await import('../js/util.js');
  assert.equal(gapS(41.52), '41.5 s'); assert.equal(gapS(107.3), '1:47.3'); assert.equal(gapS(59.97), '1:00.0'); assert.equal(gapS(3.456, 2), '3.46 s'); assert.equal(gapS(74.2, 0), '1:14');
});
