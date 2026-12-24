// Calling your team (js/sim/packCall.js): unused the race is the same; used, only your own computer teammates answer.
import test from 'node:test';
import assert from 'node:assert/strict';

const { makeRace } = await import('./targets.test.js');
const { answers, callPack, callTo, callLine, hasCalls, CALLS, NEEDS } = await import('../js/sim/packCall.js');

/** @param {{ ask?: boolean, plan?: ['up' | 'go', number][] }} o ask: look, without calling; plan: calls, each from a share of the race on */
function run(id, seed, k, { ask = false, plan = [] } = {}) {
  const race = makeRace(id, seed, k), P = race.player, todo = [...plan];
  race.moments = false; P.ctrl.auto = false;
  while (!race.done && race.t < 4000) {
    if (P.s > 200) { P.ctrl.touched = true; P.ctrl.effort = Math.min(1.4, Math.max(0.7, (race.sustainable(P) * 0.99) / race.effortRef(P))); }
    if (ask) { answers(race, P, 'up'); answers(race, P, 'go'); }
    if (todo.length && P.s / race.D > todo[0][1] && callPack(race, P, todo[0][0])) todo.shift();
    if (P.calls?.length) callTo(race, P, P.calls.at(-1));
    race.step(0.1);
  }
  const team = race.teamScores().find((t) => t.teamId === P.teamId);
  return { race, P, team, table: race.results().map((x) => `${x.r.idx} ${x.r.time} ${x.r.falls}`).join('\n') };
}
export { run };

if (process.argv.includes('--calls')) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
  const [a, b] = arg('--seeds', '1-20').split('-').map(Number);
  /** @type {Record<string, ['up' | 'go', number][]>} */
  const plans = { early: [['go', 0.25], ['go', 0.6]], 'up, go': [['up', 0.25], ['go', 0.6]], late: [['go', 0.6], ['go', 0.85]] };
  for (const id of arg('--on', 'vcp').split(',')) for (let seed = a; seed <= b; seed++) {
    const base = run(id, seed, (seed * 7) % 40);
    for (const [name, plan] of Object.entries(plans)) {
      const x = run(id, seed, (seed * 7) % 40, { plan });
      console.log('ROW', id, seed, name, base.team.score, x.team.score, x.P.calls?.length ?? 0, x.P.calls?.reduce((n, c) => n + c.n, 0) ?? 0, base.P.time.toFixed(1), x.P.time.toFixed(1));
    }
  }
  process.exit(0);
}

test('no call made, or only looked at: the race is the same', () => {
  assert.equal(run('vcp', 3, 5).table, run('vcp', 3, 5, { ask: true }).table);
});
test('two calls at most, answered only by your own computer teammates with the reserve', () => {
  const race = makeRace('vcp', 3, 5), P = race.player;
  let made = 0;
  while (P.s < race.D - 100 && race.t < 4000) {
    P.ctrl.touched = true;
    const who = answers(race, P, 'go'), before = new Map(race.runners.map((q) => [q, q.order]));
    for (const q of who) assert.ok(q.teamId === P.teamId && !q.isPlayer && q.w > NEEDS * q.ph.dprime);
    if (who.length && callPack(race, P, 'go')) {
      made++;
      for (const q of race.runners) assert.equal(q.order !== before.get(q), who.includes(q));
      assert.equal(answers(race, P, 'up').length, 0, 'not while one is on');
    }
    race.step(0.1);
  }
  assert.ok(made >= 1 && made <= CALLS);
  while (!race.done && race.t < 4000) race.step(0.1);
  for (const c of P.calls) callTo(race, P, c);
  assert.match(callLine(P).t, /^You called your team (once|twice): go, \d answered, \d+ points to \d+/);
});
test('off for auto pace and online', () => {
  const race = makeRace('vcp', 3, 5), P = race.player;
  while (!answers(race, P, 'go').length && race.t < 900) race.step(0.1);
  assert.ok(answers(race, P, 'go').length);
  P.ctrl.auto = true; assert.equal(answers(race, P, 'go').length, 0); P.ctrl.auto = false;
  race.online = true; assert.equal(hasCalls(race, P), false); assert.equal(callPack(race, P, 'go'), false);
});
