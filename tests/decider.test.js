// Who decides a close team race (sim/moments.js decider): worked out by numbers, the answer scoring.js scoreTeams' own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decider } from '../js/sim/moments.js';
import { scoreTeams } from '../js/sim/scoring.js';
import { RNG } from '../js/util.js';

/** the same asked of scoreTeams, every team scored in full for each runner ahead @param {any} race @param {any} r @param {number} dRem */
function inFull(race, r, dRem) {
  const now = race.standings(), at = now.indexOf(r), S = scoreTeams(now, race.scoring), i = S.findIndex((t) => t.teamId === r.teamId);
  if (i < 1 || at < 1) return null;
  const up = S[i - 1].teamId;
  for (let j = at - 1; j >= 0; j--) {
    const o = now[j], gap = o.s - r.s;
    if (o.done || gap > 60 || gap > dRem / 28) return null;
    if (gap < 6 || o.teamId === r.teamId || o.fall) continue;
    const P = scoreTeams([...now.slice(0, j), r, ...now.slice(j, at), ...now.slice(at + 1)], race.scoring), to = P.findIndex((t) => t.teamId === r.teamId);
    if (to >= i || P.findIndex((t) => t.teamId === up) < to) continue;
    return { who: o, one: { n: now.slice(0, j + 1).filter((/** @type {any} */ q) => q.teamId === o.teamId).length, gap, over: up, to: to + 1 } };
  }
  return null;
}

test('who decides the team race is who scoring every team in full says', () => {
  const rng = new RNG(11);
  let found = 0, none = 0;
  for (let n = 0; n < 4000; n++) {
    const teams = 2 + Math.floor(rng.next() * 9), scorers = [5, 5, 4, 3, 6][n % 5], max = scorers + n % 3, R = [];
    for (let t = 0; t < teams; t++) for (let k = Math.floor(3 + rng.next() * 6); k > 0; k--) R.push({ teamId: t === 1 && n % 4 === 0 ? 'open' : `${t}`, s: rng.next() * 160, splits: [], v: 5, done: false, fall: rng.next() < 0.03 ? {} : null });
    R.sort((a, b) => b.s - a.s);
    const race = { standings: () => R, scoring: n % 7 ? { scorers, max } : {} }, dRem = 600 + rng.next() * 2500;
    for (let q = 0; q < 5; q++) {
      const r = R[Math.floor(rng.next() * R.length)], a = decider(/** @type {any} */ (race), /** @type {any} */ (r), dRem), b = inFull(race, r, dRem);
      if (b) found++; else none++;
      assert.equal(a?.who, b?.who); assert.deepEqual(a?.one, b?.one);
    }
  }
  assert.ok(found > 1000 && none > 1000, `${found} ${none}`);
});
