// Multiplayer: several people in one race, the wire format, the session, and the relay server.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { shortName } = await import('../js/sim/athlete.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { buildMpRace, raceCheck, CHECKS } = await import('../js/ui/quickMulti.js');
const P = await import('../js/net/protocol.js');
const { HostSession, GuestSession } = await import('../js/net/session.js');
const { wsTransport } = await import('../js/net/transport.js');
const { KIT_KEYS } = await import('../js/game/multi.js');
const { startRelay } = await import('../server/relay.mjs');
// the fast relay too, where uWebSockets.js is installed
const RELAYS = [['relay', startRelay]];
try { await import('uWebSockets.js'); RELAYS.push(['fast relay', (await import('../server/fast.mjs')).startFastRelay]); } catch { /* not installed */ }

// One person, scripted controls, fixed seeds: the finishing times recorded before the race
// learned to hold several people. If the race model is changed on purpose, update these.
function scripted(cid, div, seed) {
  const rng = new RNG(seed);
  const course = COURSES.find((c) => c.id === cid);
  const f = makeField(rng, { divKey: div, nTeams: 10 });
  f.entrants.forEach((e, i) => (e.ath.id = 'n' + i));
  const race = new Race({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed, playerIds: [f.entrants[3].ath.id], raceDay: true });
  const me = race.player;
  while (!race.done && race.t < 10000) {
    const t = race.t;
    if (t > 60 && t < 61) { me.ctrl.touched = true; me.ctrl.dialSet = true; me.ctrl.effort = 1.04; }
    if (t > 100 && t < 103) me.ctrl.steer = -1; else if (me.ctrl.steer) { me.ctrl.steer = 0; me.lt = me.l; }
    me.ctrl.surge = t > 200 && t < 206;
    if (t > 300 && t < 301) me.ctrl.follow = true;
    if (t > 500 && t < 501) { me.ctrl.follow = false; me.ctrl.auto = true; }
    race.step(0.25);
  }
  return { sum: +race.runners.reduce((s, r) => s + r.time, 0).toFixed(3), pt: +me.time.toFixed(3), pp: me.place };
}

test('a one-person race runs exactly as it did before multiplayer', () => {
  // (re-recorded when runners spread wider across the course and the player's own line was chosen for them while
  // they weren't steering)
  // (and when auto pace, which the player goes on at 500 s, began to keep a little back)
  // (muddy courses: as raced once the ground churned across its width as well as along it)
  // (high school fields re-recorded when the schools became the eight Nike regions' 160: a field draws on all of them)
  assert.deepEqual(scripted('vcp', 'hsB', 11), { sum: 60881.852, pt: 938.015, pp: 66 });
  // (LaVern Gibson as re-laid on its mapped course path, with its real heights; the 6K on its real route)
  assert.deepEqual(scripted('lavern', 'colW', 12), { sum: 90917.728, pt: 1317.508, pp: 53 });
  // dry courses (Mt. SAC as re-laid with its start and finish apart, Balboa as two laps of the Foot Locker nationals loop, Mt. SAC's stadium a true oval,
  // its Valley Loop and Saddle trails as narrow as they are, its line laid on the 2022 NAIP aerial photo, the stadium flat,
  // the Valley Loop run twice on the one path and the way back up the Airstrip a narrow lane down its side, the start
  // funnelled to the Valley Loop's width by the Airstrip's end, its stadium's track moved 16 m north to where it is,
  // its line on the real road by Lot L, and the rest of it on the mapped trails)
  assert.deepEqual(scripted('mtsac', 'hsG', 13), { sum: 87617.948, pt: 1267.465, pp: 45 });
  assert.deepEqual(scripted('balboa', 'colM', 14), { sum: 108928.473, pt: 1562.618, pp: 36 });
});

const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 4242 };
const HUM = [{ pid: 'pa', name: 'Ana Ortiz', kit: 'red', level: 'star', str: 'allround' }, { pid: 'pb', name: 'Ben', kit: 'blue', level: 'star', str: 'allround' }];

test('a multiplayer race is the same race on every machine', () => {
  const a = buildMpRace(SETUP, HUM), b = buildMpRace(SETUP, HUM);
  assert.equal(raceCheck(a), raceCheck(b));
  assert.equal(a.runners.length, b.runners.length);
  assert.deepEqual(a.runners.map((r) => r.ath.id), b.runners.map((r) => r.ath.id));
  assert.deepEqual(a.humans.map((r) => r.ath.id), ['h0', 'h1']);
  assert.deepEqual(a.humans.map((r) => r.pid), ['pa', 'pb']);
  assert.equal(shortName(a.humans[1].ath), 'Ben', 'a one-word name is shown as that word');
  assert.ok(a.humans.every((r) => r.tag && r.ctrl), 'each person has a tag color and controls');
  // same uniform, same team, made up to seven
  const c = buildMpRace(SETUP, [HUM[0], { ...HUM[1], kit: 'red' }]);
  assert.equal(c.humans[0].teamId, c.humans[1].teamId);
  assert.equal(c.runners.filter((r) => r.teamId === c.humans[0].teamId).length, 7);
  // a track race: one runner a school, and the players are in it
  const t = buildMpRace({ ...SETUP, kind: 'track', place: 'hayward', ev: 1600, field: 'inv' }, HUM);
  assert.equal(t.humans.length, 2);
  assert.ok(raceCheck(t) !== raceCheck(a));
});

test('several people race at once, each on their own controls', () => {
  const run = (ea, eb) => {
    const race = buildMpRace(SETUP, HUM);
    const [A, B] = race.humans;
    for (const [r, e] of [[A, ea], [B, eb]]) { r.ctrl.touched = true; r.ctrl.dialSet = true; r.ctrl.effort = e; }
    race.simulateToEnd(0.25);
    // each hears about their own finish
    // (a photo finish is announced as that instead)
    for (const r of [A, B]) assert.ok(r.photo || race.events.some((e) => e.type === 'player' && e.who === r.ath.id && /^You're \d+(st|nd|rd|th), /.test(e.text)), 'finish line for ' + r.ath.id);
    return { race, A, B };
  };
  const x = run(0.9, 1.0), y = run(1.0, 0.9);
  assert.ok(x.race.done && y.race.done);
  assert.ok(x.A.time > y.A.time + 5, `easing off costs A time: ${x.A.time} vs ${y.A.time}`);
  assert.ok(x.B.time + 5 < y.B.time, `and B the other way around: ${x.B.time} vs ${y.B.time}`);
  // the local player is whoever the screen says
  x.race.localId = 'h1';
  assert.equal(x.race.player, x.B);
});

test('snapshots and controls survive the trip and are checked on arrival', () => {
  const race = buildMpRace(SETUP, HUM);
  for (let i = 0; i < 400; i++) race.step(0.25);
  race.humans[0].ctrl.follow = true;
  const ev = race.events.slice(-3).map((e, k) => [k + 1, Math.round(e.t * 1000), e.type, e.who || '', e.text]);
  const bin = P.encodeSnapBin(race, { rid: 3, q: 7, sp: 2, fin: P.finOf(race), ev });
  const s = P.decodeWireFrame(bin, race.runners.length);
  assert.ok(s && s.kind === 'snap' && s.rid === 3 && s.q === 7 && Math.abs(s.t - race.t) < 0.002);
  for (const r of race.runners) {
    const k = r.idx * P.PER;
    assert.ok(Math.abs(s.r[k] - r.s) < 0.006 && Math.abs(s.r[k + 1] - r.l) < 0.006 && Math.abs(s.r[k + 2] - r.v) < 0.006);
    assert.equal(P.readFlags(s.r[k + 4]).bonk, !!r.bonk);
  }
  assert.equal(s.h.length, 2);
  assert.ok(s.h[0].follow && !s.h[1].follow);
  assert.equal(s.ev.length, ev.length);
  // wrong shapes and truncated frames
  assert.equal(P.decodeWireFrame(bin.subarray(0, 10), race.runners.length), null);
  assert.equal(P.decodeWireFrame(new Uint8Array([0x00, 1, 2, 3, 4, 5, 6]), race.runners.length), null);
  assert.equal(P.decodeWireFrame('nope', race.runners.length), null);
  // controls: only what a runner may change, clamped
  const inp = P.decodeInput(JSON.parse(JSON.stringify(P.encodeInput(3, { effortSet: true, effort: 1.23, surge: true, steer: -1, touched: true }))));
  assert.deepEqual(inp, { rid: 3, effort: 1.23, surge: true, follow: false, auto: false, touched: true, dip: false, steer: -1, resync: false, steerAssist: true });
  assert.equal(P.decodeInput(P.encodeInput(3, { resync: true })).resync, true, 'a guest that has drifted asks for snapshots');
  assert.equal('rs' in P.encodeInput(3, { surge: true }), false, 'and only then: no extra bytes otherwise');
  // over the relay: controls and a racing guest's hello as a few bytes, read back the same
  for (const c of [{ effortSet: true, effort: 0.95, follow: true, steer: -1 }, { resync: true }, { dip: true, touched: true }]) {
    const m = P.encodeInput(9, c);
    assert.deepEqual(P.unpackInput(P.packInput(m)), m);
    assert.ok(P.packInput(m).length <= 6);
  }
  assert.deepEqual(P.unpackHello(P.packHello({ to: 'p1x2y3', e: 1765000000123, ed: 40 })), { to: 'p1x2y3', e: 1765000000123, ed: 40 });
  assert.deepEqual(P.unpackHello(P.packHello({ to: 'p1x2y3' })), { to: 'p1x2y3' });
  assert.equal(P.decodeInput({ v: P.PROTO, rid: 3, e: 99999, b: 0, st: 7 }).effort, 1.4);
  assert.equal(P.decodeInput({ v: P.PROTO, rid: 3, e: -1, b: 0 }).effort, null);
  const B = race.humans[1], before = { s: B.s, w: B.w, v: B.v };
  P.applyInput(race, B, { ...inp, effort: 1.1 });
  assert.equal(B.ctrl.effort, 1.1); assert.equal(B.ctrl.steer, -1);
  assert.deepEqual({ s: B.s, w: B.w, v: B.v }, before);
});

test('names, codes and settings from other players are cleaned', () => {
  assert.equal(P.cleanName('<b>Sam</b> "O\'Neil"'), 'bSam/b O\u2019Neil');
  assert.equal(P.cleanName('   '), 'Runner');
  assert.ok(P.cleanName('x'.repeat(100)).length <= 24);
  assert.equal(P.cleanCode(' ab-c d '), 'ABCD');
  assert.equal(P.cleanCode('abc'), null);
  assert.ok(/^[A-Z0-9]{4}$/.test(P.makeCode()));
  assert.equal(P.cleanSetup({ ...SETUP, place: 'nowhere' }, CHECKS), null);
  assert.equal(P.cleanSetup({ ...SETUP, div: '__proto__' }, CHECKS), null);
  assert.equal(P.cleanSetup({ ...SETUP, kind: 'track', place: 'hayward', ev: 123 }, CHECKS), null);
  assert.deepEqual(P.cleanSetup({ ...SETUP, field: 'huge', weather: 1 }, CHECKS), { ...SETUP, field: 'inv' });
  assert.equal(P.cleanPlayer({ pid: 'p1', name: 'A', kit: 'neon' }, KIT_KEYS).kit, KIT_KEYS[0]);
  assert.equal(P.cleanPlayer({ pid: 'bad pid!' }, KIT_KEYS), null);
});

// an in-memory room: every channel hears every other one
function memRoom() {
  const chans = [];
  return () => {
    const hs = {}, peerFns = [];
    const ch = {
      up: true,
      emit: (topic, data) => { if (!ch.up) return; for (const o of chans) if (o !== ch && o.up) for (const fn of o.hs[topic] || []) fn(JSON.parse(JSON.stringify(data))); },
      on: (topic, fn) => (hs[topic] ||= []).push(fn), presence() {}, onPeers: (fn) => peerFns.push(fn), leave() { ch.up = false; }, hs,
    };
    chans.push(ch);
    return ch;
  };
}

test('the session: join, ready, start, controls, a guest dropping out, the host leaving', () => {
  let now = 1000;
  const room = memRoom(), base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'ABCD' };
  const H = new HostSession(room(), { ...base, pid: 'host1', me: { name: 'Hana', kit: 'red' }, setup: SETUP });
  const G = new GuestSession(room(), { ...base, pid: 'guest1', me: { name: 'Gus <b>', kit: 'blue' } });
  let lobby = null; G.on('lobby', (L) => (lobby = L));
  assert.deepEqual(H.list().map((p) => p.name), ['Hana', 'Gus b']);
  assert.ok(!H.allReady());
  G.setMe({ ready: true });
  assert.ok(H.allReady());
  H.tick();
  assert.equal(lobby.pl.length, 2); assert.equal(lobby.ph, 'lobby');
  const info = H.start(77);
  assert.equal(lobby.ph, 'race'); assert.equal(lobby.setup.seed, 77);
  // both sides build the same race from what was sent
  assert.equal(raceCheck(buildMpRace(info.setup, info.players)), raceCheck(buildMpRace(lobby.setup, lobby.pl)));
  const inputs = []; H.on('input', (pid, inp) => inputs.push([pid, inp]));
  G.sendInput(P.encodeInput(lobby.rid, { surge: true, steer: 1 }));
  G.sendInput(P.encodeInput(lobby.rid + 5, { surge: true })); // an old race's controls: ignored
  assert.equal(inputs.length, 1); assert.equal(inputs[0][0], 'guest1'); assert.ok(inputs[0][1].surge);
  // a guest goes quiet: after five seconds the host is told
  const gone = []; H.on('gone', (pid) => gone.push(pid));
  for (let k = 0; k < 6; k++) { now += 1000; H.tick(); } // a second at a time, as its timer would
  assert.deepEqual(gone, ['guest1']);
  const back = []; H.on('back', (pid) => back.push(pid));
  G.sendInput(P.encodeInput(lobby.rid, {}));
  assert.deepEqual(back, ['guest1']);
  // results, then back to the lobby: guests ready up again
  H.finish([0, 60000, 1]);
  assert.equal(lobby.ph, 'done'); assert.deepEqual(lobby.res.fin, [0, 60000, 1]);
  H.reopen();
  assert.ok(!H.list().find((p) => p.pid === 'guest1').ready);
  // the host leaves: the guest hears it at once
  let why = null; G.on('hostGone', (w) => (why = w));
  H.close();
  assert.equal(why, 'left');
  // or, if the goodbye is lost, after a few seconds of silence
  const H2 = new HostSession(room(), { ...base, pid: 'host2', me: { name: 'H' }, setup: SETUP });
  const G2 = new GuestSession(room(), { ...base, pid: 'guest2', me: { name: 'G' } });
  let why2 = null; G2.on('hostGone', (w) => (why2 = w));
  H2.tick(); G2.tick();
  assert.equal(why2, null);
  H2.chan.up = false; for (let k = 0; k < 8; k++) { now += 1000; G2.tick(); }
  assert.equal(why2, 'quiet');
});

for (const [kind, start] of RELAYS) test(`${kind}: the relay passes messages between players in a room, and only there`, { skip: typeof WebSocket !== 'function' && 'no WebSocket in this Node' }, async () => {
  const relay = await start({ port: 0, host: '127.0.0.1' });
  const url = `ws://127.0.0.1:${relay.port}`;
  try {
    const open = (room) => new Promise((res, rej) => {
      const ws = new WebSocket(url), got = [];
      ws.onmessage = (e) => { const m = JSON.parse(e.data); got.push(m); if (m.t === 'joined') res({ ws, got }); };
      ws.onerror = rej;
      ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room }));
    });
    const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 15)); } };
    const a = await open('r1'), b = await open('r1'), c = await open('r2');
    a.ws.send(JSON.stringify({ t: 'presence', data: { pid: 'pa' } }));
    await until(() => b.got.some((m) => m.t === 'peers' && m.peers.some((p) => p.data?.pid === 'pa')));
    const big = 'x'.repeat(30000); // a long frame (16-bit length)
    a.ws.send(JSON.stringify({ t: 'msg', topic: 'snap', data: { n: 1, big } }));
    await until(() => b.got.some((m) => m.t === 'msg' && m.topic === 'snap'));
    const m = b.got.find((x) => x.t === 'msg');
    assert.equal(m.data.n, 1); assert.equal(m.data.big.length, 30000); assert.ok(m.from);
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(!a.got.some((x) => x.t === 'msg'), 'not echoed to the sender');
    assert.ok(!c.got.some((x) => x.t === 'msg'), 'not heard in another room');
    // someone leaves: the others get the new list
    b.ws.close();
    await until(() => a.got.filter((x) => x.t === 'peers').at(-1).peers.length === 1);
    // a whole session over the relay
    const tr = wsTransport(url), base = { kits: KIT_KEYS, ok: CHECKS, code: 'WXYZ' };
    const H = new HostSession(await tr.open('WXYZ'), { ...base, pid: 'hostw', me: { name: 'Host' }, setup: SETUP });
    const G = new GuestSession(await tr.open('WXYZ'), { ...base, pid: 'guestw', me: { name: 'Guest' } });
    await until(() => H.list().length === 2);
    let lobby = null; G.on('lobby', (L) => (lobby = L));
    H.broadcast();
    await until(() => lobby && lobby.pl.length === 2);
    // a race: frames and controls go as bytes, and arrive whole
    // a bystander in the room: hears the host's frames, but not what the guest says to the host
    const spy = await open('harrier-WXYZ'), spyBin = [];
    spy.ws.binaryType = 'arraybuffer';
    const spyText = spy.ws.onmessage;
    spy.ws.onmessage = (e) => { if (e.data instanceof ArrayBuffer) spyBin.push(new Uint8Array(e.data)); else spyText(e); };
    spy.ws.send(JSON.stringify({ t: 'presence', data: { pid: 'spyw' } }));
    await until(() => spy.got.some((m) => m.t === 'peers' && m.peers.length === 3));
    const info = H.start(5);
    await until(() => lobby.ph === 'race');
    const frames = [], inputs = [];
    G.on('snap', (m) => frames.push(P.decodeLockstepFrame(m, 84)));
    H.on('input', (pid, inp) => inputs.push(inp));
    H.sendSnap(P.encodeLockstepFrame({ rid: info.rid ?? lobby.rid, tick: 42, cd: 0, sp: 2, ck: 0xbeef, changes: [{ tick: 41, idx: 3, effort: 1025, sw: 9, steer: -1 }] }));
    G.sendInput(P.encodeInput(lobby.rid, { effortSet: true, effort: 1.02, surge: true, steer: 1, resync: true }));
    await until(() => frames.length && inputs.length);
    assert.deepEqual(frames[0], { rid: lobby.rid, tick: 42, cd: 0, sp: 2, ck: 0xbeef, changes: [{ tick: 41, idx: 3, effort: 1025, sw: 9, steer: -1 }] });
    assert.deepEqual(inputs[0], { rid: lobby.rid, effort: 1.02, surge: true, follow: false, auto: false, touched: false, dip: false, steer: 1, resync: true, steerAssist: true });
    G.sendInput(P.encodeInput(lobby.rid, { fill: true })); await until(() => inputs.length > 1);
    assert.ok(inputs[1].fill && !inputs[1].resync, 'what it missed asked for, not where everyone is');
    for (let i = 0; i < 4; i++) G.hello();
    await until(() => spyBin.some((u) => u[0] === 0x80));
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(spyBin.every((u) => u[0] === 0x80), 'only the host frame: the guest spoke to the host alone');
    const hostSlot = spy.got.findLast((m) => m.t === 'peers').peers.find((p) => p.data?.pid === 'hostw').s;
    assert.equal(spyBin[0][1], hostSlot, 'the relay names the sender, not the sender itself');
    H.close(); G.close(); a.ws.close(); c.ws.close(); spy.ws.close();
  } finally { await relay.close(); }
});

test('the first press of Ease is a small step down from the pace being run', async () => {
  const { takeDial } = await import('../js/sim/race.js');
  const rng = new RNG(5);
  const course = COURSES.find((c) => c.id === 'vcp');
  const f = makeField(rng, { divKey: 'hsB', nTeams: 10 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed: 5, playerIds: [f.entrants[3].ath.id], raceDay: true });
  const me = race.player;
  const press = () => { const before = me.target; takeDial(race, me); me.ctrl.effort = +(me.ctrl.effort - 0.005).toFixed(3); race.step(0.25); return me.target / before; };
  while (race.t < 4) race.step(0.25);
  me.ctrl.steer = 1; race.step(0.25); me.ctrl.steer = 0;
  assert.ok(!me.ctrl.touched, 'steering keeps the start sprint going');
  let k = press();
  assert.ok(k < 1 && k > 0.985, 'in the start sprint: ' + k);
  // after the start the pace settles to the usual one, less that one step
  const base = me.ctrl.base;
  assert.ok(base > 0.8 && base < 1.25);
  while (me.s < 160) race.step(0.25);
  assert.equal(me.ctrl.effort, +(base - 0.005).toFixed(3));
  assert.ok(Math.abs(me.target / race.effortRef(me) - me.ctrl.effort) < 0.01, "runs at the dial after the start");
  while (race.t < 200) race.step(0.25);
  me.ctrl.auto = true; race.step(0.25); race.step(0.5);
  k = press();
  assert.ok(k < 1.01 && k > 0.98, 'from auto-pace: ' + k);
  assert.equal(me.ctrl.auto, false);
});

test('a full online room (64 people) races; one more is told it is full', () => {
  let now = 1000;
  const room = memRoom(), base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'BIGR' };
  const H = new HostSession(room(), { ...base, pid: 'host1', me: { name: 'Host', kit: 'red' }, setup: SETUP });
  const G = Array.from({ length: P.MAX_ONLINE }, (_, i) => new GuestSession(room(), { ...base, pid: 'g' + i, me: { name: 'Guest ' + i, kit: KIT_KEYS[i % KIT_KEYS.length] } }));
  assert.equal(P.MAX_ONLINE, 64);
  assert.equal(H.list().length, 64);
  let full = false; G.at(-1).on('full', () => (full = true));
  H.tick(); now += 5000; for (const g of G) g.tick();
  assert.ok(full);
  G.slice(0, -1).forEach((g) => g.setMe({ ready: true }));
  const info = H.start(9);
  const race = buildMpRace(info.setup, info.players);
  assert.equal(race.runners.filter((r) => r.isPlayer).length, 64);
  let k = 0; while (!race.done && k++ < 40000) race.step(0.25);
  assert.ok(race.done);
});

/** a game on a relay: what it hears, and as whom it speaks */
async function relayGame(url, pid, { key, room = 'SEAT' } = {}) {
  const c = await wsTransport(url).open(room, key), got = [];
  c.on('hello', (d) => got.push(d)); c.presence({ pid });
  return { c, got, key: c.key, say: (n) => c.emit('hello', { v: P.PROTO, from: pid, n }), heard: (from) => got.filter((d) => d.from === from).map((d) => d.n) };
}
const soon = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [kind, start] of RELAYS) test(`${kind}: nobody speaks for another player, here or on their way back; they themselves do`, { skip: typeof WebSocket !== 'function' }, async () => {
  const relay = await start({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`;
  try {
    const host = await relayGame(url, 'phost'), ana = await relayGame(url, 'pana');
    await soon(350); ana.say(1);
    const rogue = await relayGame(url, 'pana'); await soon(350); rogue.say('rogue'); await soon(100);
    assert.deepEqual(host.heard('pana'), [1], 'while they are here');
    // a player's own words under another's name
    rogue.c.presence({ pid: 'prog' }); await soon(350); rogue.c.emit('hello', { v: P.PROTO, from: 'pana', n: 'rogue' }); rogue.c.emit('hello', { v: P.PROTO, from: 'prog', n: 'own' }); await soon(100);
    assert.deepEqual([host.heard('pana'), host.heard('prog')], [[1], ['own']]);
    // their page is loaded again: gone for a moment
    ana.c.leave(); await soon(100);
    const again = await relayGame(url, 'pana'); await soon(350); again.say('rogue'); rogue.c.presence({ pid: 'pana' }); await soon(350); rogue.c.emit('hello', { v: P.PROTO, from: 'pana', n: 'rogue' }); await soon(100);
    assert.deepEqual(host.heard('pana'), [1], 'while they are away');
    const back = await relayGame(url, 'pana', { key: ana.key }); await soon(350); back.say(2); await soon(100);
    assert.deepEqual(host.heard('pana'), [1, 2], 'with the token of before they are themselves');
    // and with the old connection still open (a network changed): the new one is heard at once
    const twice = await relayGame(url, 'pana', { key: ana.key }); await soon(350); twice.say(3); await soon(100);
    assert.deepEqual(host.heard('pana'), [1, 2, 3]);
    for (const g of [host, rogue, again, twice]) g.c.leave(); back.c.leave();
  } finally { await relay.close(); }
});
test('the relay with an older game, and an older relay with this one', { skip: typeof WebSocket !== 'function' }, async () => {
  const { createRoomCore } = await import('../server/roomCore.mjs');
  // an older game: a token of 12 letters, or none; back after a cut on a new connection
  for (const resume of ['abcdefghijkl', undefined]) {
    const out = [], core = createRoomCore({ sendJson() {}, broadcastJson: (room, m) => { if (m.t === 'peers') out.push(m.peers.map((p) => p.data?.pid ?? null)); }, sendBin() {}, broadcastBin() {} });
    const peer = (id) => ({ id, room: null, slot: 0, presence: null, tokens: 200, last: Date.now() }), join = (p, pid) => { core.onText(p, JSON.stringify({ t: 'join', room: 'R', resume })); core.onText(p, JSON.stringify({ t: 'presence', data: { pid } })); };
    const a = peer('a'), h = peer('h'); core.join(h, 'R', 'h'.repeat(24)); core.onText(h, '{"t":"presence","data":{"pid":"ph"}}'); join(a, 'pa');
    assert.deepEqual(out.at(-1), ['ph', 'pa']);
    const b = peer('b'); join(b, 'pa'); // (the first one's end not noticed yet)
    if (resume) assert.deepEqual(out.at(-1), ['ph', 'pa'], 'the old connection is gone at once'); else { core.leave(a, true); assert.deepEqual(out.at(-1), ['ph', 'pa']); }
    core.leave(b, true); core.leave(h, true); assert.equal(core.seats.size, 0, 'nothing is kept of a room that is over'); core.close();
  }
  // an older relay: takes no token, keeps no ids, and stamps each message all the same
  const relay = await startRelay({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`, { seated } = Object.getPrototypeOf(createRoomCore({}));
  const proto = Object.getPrototypeOf(createRoomCore({})), join = proto.join;
  proto.seated = () => true; proto.join = function (p, room) { return join.call(this, p, room, null); };
  try {
    const host = await relayGame(url, 'phost'), ana = await relayGame(url, 'pana'); await soon(350); ana.say(1); await soon(50); ana.c.leave(); await soon(100);
    const back = await relayGame(url, 'pana', { key: ana.key }); await soon(350); back.say(2); await soon(100);
    assert.deepEqual(host.heard('pana'), [1, 2]); host.c.leave(); back.c.leave();
  } finally { proto.seated = seated; proto.join = join; await relay.close(); }
});
