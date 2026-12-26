// Steering: Manual (the setting's default) holds the player's line until they steer; Assist hands the line to the AI
// a few seconds after they let go (js/sim/race.js stepRunner, chooseLine; the setting is ctrl.steerAssist)
import test from 'node:test';
import assert from 'node:assert/strict';

const { COURSES, TRACKS, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { RNG } = await import('../js/util.js');
const P = await import('../js/net/protocol.js');
const { packCtrl, applyLockChanges } = await import('../js/net/lockstep.js');

/** @param {string} id @param {string} divKey @param {boolean | undefined} assist */
function field(id, divKey, assist, distance = 0) {
  const course = [...COURSES, ...TRACKS].find((c) => c.id === id);
  const f = makeField(new RNG(5), { divKey, nTeams: 10 });
  const race = new Race({ course, divKey, distance: distance || raceDistance(course, divKey), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed: 5, playerIds: [f.entrants[3].ath.id] });
  const Pl = race.player;
  if (assist !== undefined) Pl.ctrl.steerAssist = assist;
  return { race, Pl };
}

/**
 * From t0, the player's line (from the middle of the course, so a wider or narrower stretch doesn't count) over the next
 * `secs` of a race through bends (past the start, where the course narrows to its usual width and the line with it),
 * with a slow runner put right in front of them: how far it wandered, and how long they were held up (on Manual
 * only shoulders and heels move them, and the line they drift back to stays put). @param {boolean | undefined} assist
 */
function stretch(assist, { id = 'vcp', div = 'hsB', t0 = 155, secs = 60 } = {}) {
  const { race, Pl } = field(id, div, assist);
  while (race.t < t0) race.step(0.1);
  // a slower runner right on the player's line, a stride ahead
  const slow = race.runners.find((r) => r !== Pl && !r.isPlayer && r.s < Pl.s - 20) ?? race.runners.find((r) => r !== Pl);
  slow.ph = { ...slow.ph, vmax: Pl.v * 0.8 };
  slow.s = Pl.s + 0.9; slow.l = slow.lt = Pl.l; slow.lv = 0;
  slow.v = slow.vEq = Pl.v * 0.8; const line = slow.l;
  let bends = 0, wander = 0, blocked = 0;
  const mid = (/** @type {number} */ l) => l - race.track.widthAt(Pl.s) * 0.5;
  const lt0 = mid(Pl.lt);
  for (let k = 0; k < secs * 10; k++) {
    if (k < 30 && slow.s > Pl.s) { slow.l = slow.lt = line; slow.lv = 0; } // (they don't step aside)
    race.step(0.1);
    if (Math.abs(race.track.bendAhead[race.track.idx(Pl.s)]) > 0.003) bends++;
    wander = Math.max(wander, Math.abs(mid(Pl.lt) - lt0));
    if (Pl.blocked) blocked++;
  }
  return { bends, wander, blocked };
}

test('steering on Manual: the player holds the line, through bends and stuck behind a slower runner', () => {
  const m = stretch(false);
  assert.ok(m.bends > 50, `the stretch has bends: ${m.bends}`);
  assert.ok(m.wander < 0.15, `the line held: wandered ${m.wander.toFixed(2)} m`);
  assert.ok(m.blocked >= 3, `held up behind the slower runner: ${m.blocked} steps`);
});

test('steering on Assist (and a ctrl without the setting): the AI picks the line, as before', () => {
  const m = stretch(false);
  for (const a of [true, undefined]) {
    const s = stretch(a);
    assert.ok(s.wander > 0.5, `the AI moved the line: ${s.wander.toFixed(2)} m`);
    assert.ok(s.blocked < m.blocked, `went around the slower runner: ${s.blocked} steps held up, ${m.blocked} on Manual`);
  }
  // the same race on Assist and with no setting at all
  const x = field('vcp', 'hsB', true), y = field('vcp', 'hsB', undefined);
  x.race.simulateToEnd(0.25); y.race.simulateToEnd(0.25);
  assert.equal(x.Pl.time, y.Pl.time);
});

test('steering on Manual on the track: no drift in to the curb', () => {
  const track = TRACKS[0];
  const run = (/** @type {boolean} */ a) => {
    const { race, Pl } = field(track.id, 'hsB', a, 3200);
    while (race.t < 40) race.step(0.1);
    Pl.lt = Pl.l = race.track.widthAt(Pl.s) * 0.5 + 1; Pl.lv = 0; // out in lane three or so
    const l0 = Pl.lt;
    for (let k = 0; k < 200; k++) race.step(0.1);
    return Pl.lt - l0;
  };
  assert.ok(Math.abs(run(false)) < 0.15, 'manual holds the lane');
  assert.ok(run(true) < -0.5, 'the assist drifts in');
});

test('steering: the setting rides on an online player\'s inputs and lockstep changes', () => {
  const man = P.decodeInput(P.unpackInput(P.packInput(P.encodeInput(4, { steerAssist: false, steer: 1 }))));
  assert.equal(man?.steerAssist, false);
  assert.equal(man?.steer, 1);
  const as = P.decodeInput(P.encodeInput(4, { steerAssist: true }));
  assert.equal(as?.steerAssist, true);
  // a client a version older sends no setting: the assist, as it had
  assert.equal(P.decodeInput({ v: P.PROTO, rid: 4, e: -1, b: 0, st: 0 })?.steerAssist, true);
  const c = packCtrl({ steerAssist: false, surge: true, effort: 1, auto: false, follow: false });
  assert.equal(c.sw & 32, 32);
  const fr = P.decodeLockstepFrame(P.encodeLockstepFrame({ rid: 1, tick: 5, changes: [{ tick: 5, idx: 0, effort: -1, sw: c.sw, steer: -1 }] }), 4);
  assert.equal(fr?.changes[0].sw, c.sw);
  assert.equal(fr?.changes[0].steer, -1);
  const r = { idx: 0, l: 2, lt: 2, done: false, ctrl: /** @type {any} */ ({ auto: false, effort: 1, surge: false, follow: false }) };
  applyLockChanges(/** @type {any} */ ({ runners: [r], humans: [r], D: 5000, step() {}, defaultEffort: () => 1 }), 1, fr?.changes ?? []);
  assert.equal(r.ctrl.steerAssist, false);
  assert.equal(r.ctrl.surge, true);
});
