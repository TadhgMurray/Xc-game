// The injury risk on a coach's page is the week's own: what it says is about how many get hurt, and asking changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
let roll = 7; Math.random = () => (roll = (roll * 16807) % 2147483647) / 2147483647; // the same teams each time
const M = await import('../js/game/manager.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

// How many get hurt is chance: of about 200 it is some 14 more or less (the square root), and four times that is a miss that
// comes about once in 16,000 other starts. So it takes this many teams to tell a risk that is a third off from bad luck.
const ENOUGH = 190, OFF = 4;
for (const [tier, team, teams] of /** @type {const} */ ([['hs', HS_TEAMS.Northeast[0], 130], ['college', COLLEGES[0], 370]])) test(`injury risk, ${tier}: what the page says is about how many are hurt`, () => {
  let said = 0, hurt = 0, n = 0;
  for (let i = 0; i < teams; i++) {
    const d = M.newDynasty({ tier, sex: 'M', region: 'Northeast', team, build: 'contender', coach: 'T' });
    d.seed = 1000 + i * 77;
    for (let w = 0; w < 9; w++) {
      const well = d.roster.filter((a) => !(a.injury > 0)).length, before = i < 20 ? JSON.stringify(d) : '', r = M.weekRisk(d);
      if (before) {
        assert.equal(JSON.stringify(d), before, 'asking leaves the team as it was');
        assert.equal(M.weekRisk(d), r, 'and says the same twice');
      }
      said += r * well; n += well;
      hurt += M.advanceWeek(d).injuries.length; M.nextWeek(d);
    }
  }
  assert.ok(said > ENOUGH, `${said.toFixed(0)} hurt by what it says: too few to tell`);
  assert.ok(Math.abs(hurt - said) < OFF * Math.sqrt(said), `said ${(said / n * 100).toFixed(2)}% a runner, hurt ${(hurt / n * 100).toFixed(2)}%`);
});
