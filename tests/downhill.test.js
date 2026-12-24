// Letting go on the downhills (js/sim/downhill.js): untouched the race is the same; in bursts it wins a little, and
// held all the way down the falls take it back.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { canLetGo, rollLine, SAFE } = await import('../js/sim/downhill.js');

function makeRace(id, seed) {
  const course = COURSES.find((c) => c.id === id), f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 9 });
  return new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[(seed * 7) % 40].ath.id], raceDay: true });
}
/** a player's hand on it: @type {Record<string, (race: any, P: any, held: boolean) => boolean>} */
const PLAY = {
  unused: () => false,
  offered: (race, P) => { canLetGo(race, P); return false; },
  // off it as the balance goes, on again once it's back
  bursts: (race, P, held) => canLetGo(race, P) && (held ? (P.roll?.b ?? 0) < SAFE : (P.roll?.b ?? 0) < 0.1),
  held: () => true,
};
function run(id, seed, play, set = null) {
  const race = makeRace(id, seed), P = race.player, c = P.ctrl;
  race.moments = false; c.auto = false; set?.(race, P);
  let on = 0;
  while (!P.done && race.t < 4000) {
    if (P.s > 200) { c.touched = true; c.effort = Math.min(1.4, Math.max(0.7, (race.sustainable(P) * 0.99) / race.effortRef(P))); }
    const go = PLAY[play](race, P, !!c.letgo);
    if (go || c.letgo) c.letgo = go;
    if (go && canLetGo(race, P)) on += 0.1;
    race.step(0.1);
  }
  const time = P.time, falls = P.falls ?? 0;
  if (id === 'vcp' && seed < 9) while (!race.done && race.t < 4000) race.step(0.1);
  return { race, P, time, falls, on, table: race.results().map((x) => `${x.r.idx} ${x.r.time} ${x.r.falls}`).join('\n') };
}

if (process.argv.includes('--table')) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
  const [a, b] = arg('--seeds', '1-20').split('-').map(Number);
  for (const id of arg('--on', 'vcp').split(',')) for (let seed = a; seed <= b; seed++) {
    const r = ['unused', 'bursts', 'held'].map((p) => run(id, seed, p));
    console.log('ROW', id, seed, ...r.map((x) => `${x.time?.toFixed(2)}/${x.falls}/${x.P.roll?.falls ?? 0}/${(x.P.roll?.s ?? 0).toFixed(2)}/${x.on.toFixed(1)}`));
  }
  process.exit(0);
}

test('never used, or only offered, the race is the same', () => {
  assert.equal(run('vcp', 3, 'unused').table, run('vcp', 3, 'offered').table);
});
test('in bursts it wins a few seconds, with no fall of its own', () => {
  const { P } = run('vcp', 3, 'bursts');
  assert.ok(P.roll.s > 0.3 && P.roll.s < 8, `${P.roll.s}`);
  assert.equal(P.roll.falls, 0);
  assert.match(rollLine(P).t, /^Letting go on the downhills won you \d+\.\d s\.$/);
});
test('not on auto pace, nor online', () => {
  for (const set of [(r, P) => { P.ctrl.auto = true; }, (r) => { r.online = true; }]) assert.equal(run('vcp', 4, 'held', set).P.roll?.s ?? 0, 0);
});
