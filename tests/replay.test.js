// The replay's tape (js/game/replay.js): it reads the race and changes nothing, and plays back what happened.
import test from 'node:test';
import assert from 'node:assert/strict';

const own = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (k) => own.get(k) ?? null, setItem: (k, v) => own.set(k, String(v)), removeItem: (k) => own.delete(k) });
const { Tape, Replay, decided, decidedText, settled } = await import('../js/game/replay.js');
const { RNG } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');

/** @param {number} seed */
function makeRace(seed) {
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 6 });
  const race = new Race({ course: COURSES.find((c) => c.id === 'vcp'), divKey: 'hsB', distance: 2500, entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[12].ath.id], raceDay: true });
  race.player.ctrl.auto = true;
  return race;
}
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.time}`).join('\n');
const mine = (r) => r.isPlayer;

test('replay: the tape changes nothing in the race, run through or finished early', () => {
  const plain = makeRace(3), taped = makeRace(3), T = new Tape(taped, mine);
  plain.simulateToEnd(0.1);
  while (!taped.done) { taped.step(0.1); T.note(); }
  assert.equal(table(taped), table(plain));
  const a = makeRace(4), b = makeRace(4), T2 = new Tape(b, mine);
  a.simulateToEnd(0.25); T2.runOn(0.25); b.simulateToEnd(0.25);
  assert.equal(table(b), table(a)); assert.ok(decided(T2));
});

test('replay: it plays back the race as it was, and leaves it as it finished', () => {
  for (const seed of [3, 5]) {
    const race = makeRace(seed), T = new Tape(race, mine), log = [];
    while (!race.done) { race.step(0.1); T.note(); if (T.on && !T.over) log.push([race.t, race.runners.map((r) => [r.s, r.l, !!r.fall])]); }
    const W = decided(T), R = new Replay(T, W), was = table(race), P = race.player.s;
    assert.ok(log.length > 100); assert.ok(R.t1 - R.t0 > 15 && R.t1 - R.t0 < 90);
    let sum = 0, n = 0;
    for (const [t, rs] of log) {
      R.to(t);
      rs.forEach(([s, l, down], i) => {
        const q = R.race.runners[i], e = Math.abs(q.s - s);
        // (on the line itself the race sets a finisher down on it, and the replay runs them through: a little more there)
        assert.ok(e < (s > race.D - 3 ? 0.8 : 0.5), `runner ${i} at ${t}: ${e}`); assert.ok(Math.abs(q.l - l) < 0.3); sum += e; n++;
        if (down && t > q.fall?.t0 + 0.3) assert.ok(q.fall, 'down when they were down');
      });
    }
    assert.ok(sum / n < 0.01, `on average ${sum / n} m out`);
    assert.equal(table(race), was); assert.equal(race.player.s, P);
  }
});

test('replay: everyone crosses the line in the order they were given, at the time they were given', () => {
  const race = makeRace(5), T = new Tape(race, mine);
  while (!race.done) { race.step(0.1); T.note(); }
  const R = new Replay(T, decided(T)), end = T.t[T.n - 1];
  for (const { r } of race.results()) {
    if (r.time <= T.t[0] + 1 || r.time >= end - 1) continue;
    const q = R.race.runners[race.runners.indexOf(r)];
    R.to(r.time - 0.001); assert.equal(q.done, false); assert.ok(Math.abs(q.s + q.lean - race.D) < 0.06, `${q.s + q.lean}`);
    R.to(r.time + 0.001); assert.equal(q.done, true); assert.equal(R.race.order.indexOf(q) + 1, r.place);
  }
});

test('replay: the last 200 m, unless clearly more was settled in another', () => {
  const N = 6, D = 1000, runners = Array.from({ length: N }, (_, i) => ({ time: 300 + i, place: i + 1, isPlayer: i === 0 }));
  /** you pass runner i for good at at[i] m (null: always ahead) @param {(number | null)[]} at */
  const tape = (at) => ({ race: { D, runners }, F: runners[0], n: 300, t: Array.from({ length: 300 }, (_, k) => k + 1),
    sAt: (/** @type {number} */ i, /** @type {number} */ k) => { const s = ((k + 1) * D) / 300; return i && at[i] != null && s < at[i] ? s + 1 : i ? s - 1 : s; } });
  const few = /** @type {any} */ (tape([null, 500, 510, 950, null, null]));
  assert.equal(settled(few).length, 3);
  assert.equal(decided(few).last, true); assert.equal(decidedText(few, decided(few)), 'You gained 1 place in the last 200 m.');
  const many = /** @type {any} */ (tape([null, 500, 510, 520, 530, 540])), W = decided(many);
  assert.deepEqual([W.last, W.won, W.lost], [false, 5, 0]); assert.equal(decidedText(many, W), 'You gained 5 places with 500 m to go.');
  const none = /** @type {any} */ (tape([null, null, null, null, null, null]));
  assert.equal(decidedText(none, decided(none)), 'You held 1st over the last 200 m.');
});

test('replay: the race it plays has the day\'s weather, for the sky to be painted from', () => {
  const race = makeRace(3), T = new Tape(race, mine); race.weather ??= null;
  while (!race.done) { race.step(0.1); T.note(); }
  const W = decided(T), R = new Replay(T, W);
  assert.ok(race.weather, 'a race day has weather');
  assert.equal(R.race.weather.fc, race.weather.fc); assert.equal(R.race.weather.events, race.weather.events);
  R.to(R.t0); assert.ok(R.race.weather.state().wind);
});

/** a whole race run with its tape, and where everyone was @param {any} race */
function runTaped(race, dt = 0.1) {
  const T = new Tape(race, mine), log = [];
  while (!race.done) {
    race.step(dt); T.note();
    log.push({ t: race.t, at: race.runners.map((r) => ({ s: r.s, l: r.l, ath: r.ath, baton: !!r.baton, out: !!r.out, nj: r.nj ?? 0 })), figs: (race.figures ?? []).map((f) => [f.idx, f.state === 'spent', f.s, f.ath.id]) });
  }
  return { T, log };
}
const { soloRace, quickState } = await import('../js/ui/quick.js');
const { makeRelayRace } = await import('../js/sim/relay.js');
const { courseById } = await import('../js/data/courses.js');

test('replay: the whole race, from the gun, and everyone until the last is in', () => {
  const race = makeRace(3), { T, log } = runTaped(race), R = new Replay(T, null);
  assert.ok(R.t0 < 1); assert.equal(R.t1, T.t[T.n - 1]); assert.ok(R.t1 >= Math.max(...race.runners.map((r) => r.time ?? 0)) - 0.3);
  let worst = 0;
  for (let i = 0; i < log.length; i += 7) { R.to(log[i].t); log[i].at.forEach((a, j) => { if (a.s < race.D - 3) worst = Math.max(worst, Math.abs(R.race.runners[j].s - a.s)); }); }
  assert.ok(worst < 1, `${worst}`);
  R.to(R.t1); R.to(5); assert.ok(R.race.runners.every((r) => !r.done && r.s < 60), 'and back again');
});
test('replay: a guillotine race: those cut drop out when they did', () => {
  const race = soloRace(new RNG(7), quickState({ kind: 'xc', course: 'vcp', div: 'hsB', field: 'inv', rules: 'cuts' }, {})); race.player.ctrl.auto = true;
  const { T, log } = runTaped(race, 0.2), R = new Replay(T, null);
  assert.ok(log.at(-1).at.filter((a) => a.out).length > 20);
  for (let i = 0; i < log.length; i += 40) { R.to(log[i].t + 0.001); const n = R.race.runners.filter((r) => r.out).length, m = log[i].at.filter((a) => a.out).length; assert.equal(n, m, `at ${log[i].t}`); assert.ok(!R.race.order[0].out || m === 0 || log[i].at.every((a, j) => a.out || race.runners[j].time != null)); }
});
test('replay: the steeplechase: the same jumps', () => {
  const race = soloRace(new RNG(7), quickState({ kind: 'track', track: 'hayward', div: 'colM', ev: { college: 3001 } }, {})); assert.ok(race.steeple, 'over barriers'); race.player.ctrl.auto = true;
  const { T, log } = runTaped(race), R = new Replay(T, null);
  for (let i = 5; i < log.length; i += 31) { R.to(log[i].t); log[i].at.forEach((a, j) => assert.ok(Math.abs(R.race.runners[j].nj - a.nj) <= 1)); }
});
test('replay: a relay: whose leg it is, who waits in the zone and who eases off', () => {
  for (const relay of ['4x400', 'dmr']) {
    const race = makeRelayRace({ course: courseById('hayward'), divKey: 'colM', relay, nTeams: 8, level: 74, seed: 4 }), { T, log } = runTaped(race, 0.05), R = new Replay(T, null);
    let same = 0, n = 0, waits = 0;
    for (let i = 3; i < log.length; i += 9) {
      R.to(log[i].t);
      log[i].at.forEach((a, j) => { const q = R.race.runners[j]; n++; same += Number(q.ath === a.ath && !!q.baton === a.baton); assert.ok(Math.abs(q.s - a.s) < 2.2, `${q.s} ${a.s}`); });
      for (const [idx, spent, s, id] of log[i].figs) { const f = R.race.figures.find((x) => x.idx === idx && (x.state === 'spent') === spent && x.ath.id === id); if (f) { waits++; assert.ok(Math.abs(f.s - s) < 2.5, `${relay} ${f.s} ${s}`); } }
    }
    assert.ok(same / n > 0.985, `${same / n}`); assert.ok(waits > 500, String(waits)); assert.ok(decided(T)); assert.match(decidedText(T, decided(T)), /gained|lost|held/);
    R.to(R.t0); assert.deepEqual(R.race.runners.map((q) => q.ath.id), race.runners.map((r) => r.relay.legs[0].ath.id));
  }
});
