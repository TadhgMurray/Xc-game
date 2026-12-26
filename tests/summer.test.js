// The three summers of a coaching career, and the one button for everyone who is sore (js/game/coaching.js). Imported by
// sim.test.js; also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const M = await import('../js/game/manager.js'), CO = await import('../js/game/coaching.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { RNG } = await import('../js/util.js');

const made = new Map();
/** a team, a copy of the same one every time for a seed (runners made again get other ids, and traits from them) */
const team = (seed) => { if (!made.has(seed)) made.set(seed, make(seed)); return structuredClone(made.get(seed)); };
function make(seed) {
  const k = Math.random, r = new RNG(seed); Math.random = () => r.next();
  try { return M.newDynasty({ tier: 'hs', sex: seed % 2 ? 'M' : 'F', region: 'Northeast', team: HS_TEAMS.Northeast[seed % 5], build: 'contender', coach: 'T' }); } finally { Math.random = k; }
}
/** the summer run through; the share sore or hurt as the season starts */
function through(d) {
  while (M.inSummer(d)) { M.advanceWeek(d); M.nextWeek(d); }
  return d.roster.filter((a) => a.sore || a.injury).length / d.roster.length;
}
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

test('a sensible summer brings most of the team to the start line, and big miles do not', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8], on = (k) => mean(seeds.map((s) => { const d = team(s); if (k) assert.ok(CO.pickSummer(d, k)); return through(d); }));
  const none = on(null), slow = on('slow'), caps = on('caps'), big = on('big');
  assert.equal(none, slow, 'nobody picked: the slow one');
  assert.ok(slow < 0.15 && caps < 0.18, `${slow} ${caps}`);
  assert.ok(big > 0.3, String(big));
});
test('the numbers on the cards are what the summers come to, and working them out changes nothing', () => {
  for (const k of ['slow', 'big']) {
    // (enough teams that who is on them hardly matters: their ids, and traits from those, hang on how many runners were made before)
    const seeds = Array.from({ length: 24 }, (_, i) => 11 + i), said = mean(seeds.map((s) => { const d = team(s), was = JSON.stringify(d), g = CO.summerGuess(d, k); assert.equal(JSON.stringify(d), was); return g / d.roster.length; }));
    const did = mean(seeds.map((s) => { const d = team(s); CO.pickSummer(d, k); return through(d); }));
    assert.ok(Math.abs(said - did) < 0.12, `${k}: said ${said}, did ${did}`);
  }
});
test('a summer can only be picked in the summer, and the captains\' brings more buy-in', () => {
  const a = team(3), b = team(3);
  CO.pickSummer(a, 'slow'); CO.pickSummer(b, 'caps'); through(a); through(b);
  const buy = (d) => mean(d.roster.map((x) => x.buy));
  assert.ok(buy(b) > buy(a) + 0.03);
  assert.equal(CO.pickSummer(a, 'big'), false); assert.equal(CO.summerOf(a), null);
  a.auto = false; assert.equal(CO.summerOf(a), null);
});
test('ease off everyone who is sore: one easy week, then back on what they were on', () => {
  const d = team(4); through(d);
  for (const [i, a] of d.roster.entries()) { a.injury = 0; a.sore = i < 5 ? 'shin' : null; a.load = i === 1 ? 'push' : 'normal'; }
  d.roster[5].load = 'easy'; // (the coach's own choice, and nothing to do with being sore)
  assert.equal(CO.easeSore(d), 5); assert.equal(CO.easeSore(d), 0, 'nobody twice');
  assert.ok(d.roster.slice(0, 5).every((a) => a.load === 'easy'));
  const ids = d.roster.slice(0, 6).map((a) => a.id);
  M.advanceWeek(d);
  const load = ids.map((id) => M.byId(d, id)?.load);
  assert.deepEqual(load, ['normal', 'push', 'normal', 'normal', 'normal', 'easy']);
});
test('a save from before: mid-summer or with its own plan, it loads and goes on', () => {
  const d = team(5); M.advanceWeek(d); M.nextWeek(d); delete d.summer; M.saveDynasty(d);
  const back = M.loadDynasty();
  assert.equal(CO.summerOf(back), 'slow'); through(back);
  const own = team(6); own.auto = false; own.plan.miles = 40; M.advanceWeek(own); M.nextWeek(own);
  assert.equal(own.plan.miles, 40, 'the coach\'s own miles are left alone');
});
