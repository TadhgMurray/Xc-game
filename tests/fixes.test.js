// Fixes for bugs a player hit: the controls doing what the console says, online guests'
// first press, two games hosting the same league race, and simming the rest of a race.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race, takeDial, DIP_M } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { buildMpRace, CHECKS } = await import('../js/ui/quickMulti.js');
const P = await import('../js/net/protocol.js');
const { HostSession } = await import('../js/net/session.js');
const { KIT_KEYS } = await import('../js/game/multi.js');
const { netHooks } = await import('../js/ui/multi.js');
const { autoRest } = await import('../js/ui/raceScreen.js');

const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 99 };
const HUM = [{ pid: 'pa', name: 'Ana Ortiz', kit: 'red', level: 'star', str: 'allround' }, { pid: 'pb', name: 'Ben Cole', kit: 'blue', level: 'star', str: 'allround' }];

function memRoom() {
  const chans = [];
  return () => {
    const hs = {};
    const ch = {
      up: true,
      emit: (topic, data) => { if (!ch.up) return; for (const o of chans) if (o !== ch && o.up) for (const fn of o.hs[topic] || []) fn(JSON.parse(JSON.stringify(data))); },
      on: (topic, fn) => (hs[topic] ||= []).push(fn), presence() {}, onPeers() {}, leave() { ch.up = false; }, hs,
    };
    chans.push(ch);
    return ch;
  };
}

test('an online guest\'s first press of the dial is not undone by the next snapshot', () => {
  const host = buildMpRace(SETUP, HUM), guest = buildMpRace(SETUP, HUM);
  while (host.t < 60) host.step(0.25); // past the start sprint: the host has set a default dial
  const fns = {}, sent = [];
  const session = { pid: 'pb', lobby: { rid: 1 }, on: (ev, fn) => { fns[ev] = fn; return () => {}; }, sendInput: (inp) => sent.push(inp) };
  const H = netHooks(guest, session, { host: false });
  const api = { root: { classList: { add() {}, remove() {} } }, setSpeed() {}, state: {}, overlay: () => ({ style: {} }), closeOverlay() {}, app: { toast() {} } };
  H.attach(api);
  let q = 0;
  const snap = () => fns.snap(JSON.parse(JSON.stringify(P.encodeSnap(host, { rid: 1, q: ++q, cd: 0, sp: 2, fin: [], ev: [] }))));
  snap();
  const me = guest.humans.find((r) => r.pid === 'pb'), hostDial = host.humans.find((r) => r.pid === 'pb').ctrl.effort;
  assert.ok(Math.abs(me.ctrl.effort - hostDial) < 0.002, 'the guest sees the host\'s dial for them');
  takeDial(guest, me); me.ctrl.effort -= 0.005;
  const mine = me.ctrl.effort;
  host.step(0.1); snap(); // a snapshot lands before the guest's controls go out
  assert.equal(me.ctrl.effort, mine, 'the press stands');
  H.advance(0.2);
  const inp = P.decodeInput(JSON.parse(JSON.stringify(sent.at(-1))));
  assert.ok(Math.abs(inp.effort - mine) < 0.002, `the host is told: ${inp.effort} vs ${mine}`);
  // and the host takes it
  const B = host.humans.find((r) => r.pid === 'pb');
  P.applyInput(host, B, inp);
  assert.ok(Math.abs(B.ctrl.effort - mine) < 0.002);
  H.cleanup(); // as the race screen does: its timers stop
});

test('two games hosting the same live race: one of them hands over', () => {
  let now = 1000;
  const room = memRoom(), base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'LVX' };
  const A = new HostSession(room(), { ...base, pid: 'paaa', me: { name: 'A' }, setup: SETUP });
  const B = new HostSession(room(), { ...base, pid: 'pzzz', me: { name: 'B' }, setup: SETUP });
  const yielded = [];
  A.onRivalHost(() => yielded.push('A')); B.onRivalHost(() => yielded.push('B'));
  A.tick(); B.tick(); A.tick(); B.tick();
  assert.deepEqual(yielded, ['B'], 'only the higher pid yields, once');
  // a host whose race is on never yields
  const C = new HostSession(room(), { ...base, pid: 'pzzzz', me: { name: 'C' }, setup: SETUP });
  let cy = 0; C.onRivalHost(() => cy++);
  C.start(5); A.tick();
  assert.equal(cy, 0);
});

test('the dip button works wherever it reads Dip, and only there', () => {
  const race = buildMpRace(SETUP, HUM), B = race.humans[1];
  B.s = race.D - (DIP_M + 3);
  P.applyInput(race, B, { rid: 1, effort: null, surge: true, follow: false, auto: false, touched: true, dip: true, steer: 0 });
  assert.ok(!B.ctrl.dip, 'a surge a little way out stays a surge');
  B.s = race.D - (DIP_M - 1);
  P.applyInput(race, B, { rid: 1, effort: null, surge: true, follow: false, auto: false, touched: true, dip: true, steer: 0 });
  assert.ok(B.ctrl.dip);
});

test('simming the rest of a race paces you to the line, whatever the dial said', () => {
  const run = (rest) => {
    const rng = new RNG(8), course = COURSES.find((c) => c.id === 'vcp');
    const f = makeField(rng, { divKey: 'hsB', nTeams: 10 });
    const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed: 8, playerIds: [f.entrants[2].ath.id], raceDay: true });
    const me = race.player;
    while (race.t < 120) race.step(0.25);
    takeDial(race, me); me.ctrl.effort = 0.7; me.ctrl.surge = true; // eased right off, a surge held
    if (rest) autoRest(race);
    race.simulateToEnd(0.25);
    return { me, race };
  };
  const a = run(false), b = run(true);
  assert.ok(b.me.ctrl.auto && !b.me.ctrl.surge);
  assert.ok(b.me.time < a.me.time, `${b.me.time} vs ${a.me.time}`);
  assert.ok(b.me.place <= a.me.place);
});

test('an online guest in step with the host: a press of the dial goes to the host', () => {
  const guest = buildMpRace(SETUP, HUM);
  const fns = {}, sent = [];
  const session = { pid: 'pb', lobby: { rid: 1 }, on: (ev, fn) => { fns[ev] = fn; return () => {}; }, sendInput: (inp) => sent.push(inp) };
  const H = netHooks(guest, session, { host: false });
  const api = { root: { classList: { add() {}, remove() {} } }, setSpeed() {}, state: {}, overlay: () => ({ style: {} }), closeOverlay() {}, app: { toast() {} } };
  H.attach(api);
  fns.snap(P.encodeLockstepFrame({ rid: 1, tick: 5, cd: 0, sp: 2, ck: 0, changes: [] })); // lockstep, no snapshots
  const me = guest.humans.find((r) => r.pid === 'pb');
  takeDial(guest, me); me.ctrl.effort += 0.02;
  H.advance(0.2);
  const inp = P.decodeInput(sent.at(-1));
  assert.ok(inp.effort != null && Math.abs(inp.effort - me.ctrl.effort) < 0.002, `the host is told the dial: ${inp.effort}`);
  H.cleanup();
});
