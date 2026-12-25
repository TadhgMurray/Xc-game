// Run it again (ui/quick.js): the same race made again, your last run its ghost. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const { RNG } = await import('../js/util.js');
const { courseById } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeAthlete } = await import('../js/sim/athlete.js');
const { quickRelay } = await import('../js/sim/relay.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const G = await import('../js/game/ghost.js');
const { localRace, localPlayers } = await import('../js/ui/quickMulti.js');
const { goHtml, showResults } = await import('../js/ui/results.js');
const { RaceView } = await import('../js/ui/raceScreen.js');

/** the race run to the end with your dial at one effort @param {any} race @param {number} effort */
function run(race, effort) {
  const R = new G.Recorder(race);
  for (const r of race.humans) Object.assign(r.ctrl, { touched: true, auto: false, effort });
  while (!race.done && race.t < 4000) { race.step(0.1); if (R.note()) R.kept = true; }
  return R;
}
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.ath.last} ${x.r.time}`).join('\n');

function solo(seed) {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 3 });
  return new Race({ course: courseById('holmdel') ?? courseById('vcp'), divKey: 'hsB', distance: 2000, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[3].ath.id], raceDay: true, goal: 5 });
}

test('again: the same runners, weather and luck; run the same way it ends the same, run another way it needn\'t', () => {
  const a = solo(11), fc = JSON.stringify(a.forecast), wind = JSON.stringify(a.wind);
  run(a, 1);
  const b = G.sameRace(a);
  assert.notEqual(b, a); assert.equal(b.t, 0); assert.equal(b.goal, 5);
  assert.equal(JSON.stringify(b.forecast), fc); assert.equal(JSON.stringify(b.wind), wind);
  assert.deepEqual(b.runners.map((r) => r.ath.id), a.runners.map((r) => r.ath.id));
  run(b, 1);
  assert.equal(table(b), table(a));
  const c = G.sameRace(b); run(c, 0.9);
  assert.ok(c.player.time > b.player.time, 'your run is your own');
});

test('again: a relay, and players on one screen', () => {
  const me = makeAthlete(new RNG(3), { level: 60 });
  const a = quickRelay({ course: courseById('hayward'), divKey: 'hsB', relay: '4x400', me, team: { id: 'tYOU', name: 'You', short: 'YOU', colors: ['#e2231a', '#ffffff'] }, leg: 3, seed: 5 });
  a.simulateToEnd(0.25);
  const b = G.sameRace(a);
  assert.equal(b.relay?.key, a.relay.key); assert.equal(b.t, 0);
  b.simulateToEnd(0.25);
  assert.equal(table(b), table(a));
  const st = { kind: 'xc', course: 'vcp', div: 'hsB', field: 'dual', level: 'star', str: 'allround', name: 'Sam', players: 2, ev: {}, mp: localPlayers(undefined) };
  const x = localRace(st).race, y = localRace(st, x.cfg.seed).race;
  assert.equal(y.humans.length, 2);
  assert.deepEqual(y.runners.map((r) => r.ath.last), x.runners.map((r) => r.ath.last));
  assert.equal(JSON.stringify(y.forecast), JSON.stringify(x.forecast));
});

test('again: the ghost is your last run, not your best, and leaves the Ghost setting alone', () => {
  localStorage.removeItem('harrier.ghost'); localStorage.removeItem('harrier.ghosts');
  const a = solo(12), fast = run(a, 1).run; G.keepRun(a, fast);
  const b = G.sameRace(a), slow = run(b, 0.9).run;
  /** @param {any} last */
  const view = (last) => {
    const race = G.sameRace(b), v = Object.create(RaceView.prototype);
    Object.assign(v, { race, mode: 'player', mp: null, opts: { last }, scene: {}, root: { querySelectorAll: () => [] } });
    v.setupGhost(); return v;
  };
  const v = view({ run: slow, on: true });
  assert.equal(v.ghost.run, slow); assert.equal(v.scene.ghost.says, 'LAST RUN');
  v.pickGhost('off');
  assert.equal(v.ghost, null); assert.equal(G.ghostOn(), false); assert.equal(v.lastRun().on, false, 'off stays off for the next one');
  v.pickGhost('on');
  assert.equal(v.ghost.run, slow); assert.equal(G.ghostOn(), false, 'the setting is for other races');
  // left before the line: the run before is still the one to race
  assert.equal(v.lastRun().run, slow);
  assert.equal(view(null).ghost, null, 'no last run: the usual setting');
  assert.equal(G.ghostLine(slow, slow.T - 1.2, true).t, 'You beat your last run by 1.2 s.');
});

test('again: the buttons are only there when a race offers them', () => {
  assert.equal(goHtml('res-go', 'Continue'), '<button class="btn go" id="res-go">Continue</button>');
  const h = goHtml('res-go', 'Back to setup', { same() {}, fresh() {}, ghost: true });
  assert.ok(h.indexOf('Run it again') < h.indexOf('New field') && h.indexOf('New field') < h.indexOf('Back to setup'));
  assert.equal((h.match(/btn go/g) ?? []).length, 1);
  assert.equal(typeof showResults, 'function');
});
