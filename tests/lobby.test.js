// Online lobbies: nothing waits for ever (hosts leaving, connections dropping, lost and late
// messages, two hosts on one code), the lobby handed on when the host goes, public races and
// the list of open races, quick join's pick, taking a player out, chat, connection dots, and
// races with only the people in them. Timers are driven by hand: every session runs with
// `manual: true` and a clock the test moves.
import test from 'node:test';
import assert from 'node:assert/strict';

const { buildMpRace, raceCheck, CHECKS, onlineFields } = await import('../js/ui/quickMulti.js');
const P = await import('../js/net/protocol.js');
const S = await import('../js/net/session.js');
const { HostSession, GuestSession } = S;
const D = await import('../js/net/directory.js');
const { openRoom, wsTransport } = await import('../js/net/transport.js');
const { KIT_KEYS } = await import('../js/game/multi.js');
const { startRelay } = await import('../server/relay.mjs');
// the fast relay too, where uWebSockets.js is installed
const RELAYS = [['relay', startRelay]];
try { await import('uWebSockets.js'); RELAYS.push(['fast relay', (await import('../server/fast.mjs')).startFastRelay]); } catch { /* not installed */ }
const { raceReport } = await import('../js/ui/results.js');

const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 4242 };

// An in-memory room. Every channel hears every other one, and sees everyone's presence.
// net.lose(fn): messages for which fn(topic, data, from, to) is true are lost.
// net.hold(fn): such messages are kept back until net.flush(), to arrive late and out of order.
function memNet() {
  const chans = [];
  let lose = () => false, hold = () => false;
  const held = [];
  const peersOf = () => chans.filter((c) => c.up && c.state).map((c) => c.state);
  const tellPeers = () => { const l = peersOf(); for (const c of chans) if (c.up) for (const fn of c.peerFns) fn(l); };
  const deliver = (to, topic, data) => { if (to.up) for (const fn of to.hs[topic] || []) fn(JSON.parse(JSON.stringify(data))); };
  const net = {
    chans,
    lose(fn) { lose = fn || (() => false); }, hold(fn) { hold = fn || (() => false); },
    flush(order = (a) => a.reverse()) { const l = order(held.splice(0)); for (const [to, topic, data] of l) deliver(to, topic, data); },
    chan() {
      const ch = {
        up: true, hs: {}, peerFns: [], state: null,
        emit(topic, data) { if (!ch.up) return; for (const o of chans) if (o !== ch && o.up) { if (lose(topic, data, ch, o)) continue; if (hold(topic, data, ch, o)) held.push([o, topic, data]); else deliver(o, topic, data); } },
        on(topic, fn) { (ch.hs[topic] ||= []).push(fn); },
        presence(s) { ch.state = s; tellPeers(); },
        onPeers(fn) { ch.peerFns.push(fn); fn(peersOf()); },
        leave() { ch.up = false; tellPeers(); },
      };
      chans.push(ch);
      return ch;
    },
  };
  return net;
}
let now = 1000;
const clock = () => now;
const base = (code = 'ABCD') => ({ kits: KIT_KEYS, ok: CHECKS, now: clock, manual: true, code });
const host = (net, pid = 'host1', extra = {}) => new HostSession(net.chan(), { ...base(), pid, me: { name: 'Hana ' + pid, kit: 'red' }, setup: SETUP, ...extra });
const guest = (net, pid, extra = {}) => new GuestSession(net.chan(), { ...base(), pid, me: { name: 'Guest ' + pid, kit: 'blue' }, handoff: true, ...extra });
const tickAll = (...ss) => { for (const s of ss) s.live().tick(); };
// time passing a second at a time, each session ticking as its timer would
const pass = (ms, ...ss) => { for (let t = 0; t < ms; t += 1000) { now += Math.min(1000, ms - t); tickAll(...ss); } };
const events = (s, names) => { const got = []; for (const n of names) s.on(n, (...a) => got.push([n, ...a])); return got; };

test('joining a code nobody hosts gives up, with a message, after a few seconds', () => {
  const net = memNet(); now = 1000;
  const G = guest(net, 'g1');
  const got = events(G, ['noHost', 'hostGone', 'handoff']);
  pass(5000, G);
  assert.equal(got.length, 0);
  pass(S.NO_HOST_MS, G);
  assert.deepEqual(got, [['noHost']]);
});

test('the host leaving the lobby hands it to the next player, with the settings, players and chat', () => {
  const net = memNet(); now = 1000;
  const H = host(net);
  H.setSetup({ ...SETUP, place: 'lavern', field: 'people' });
  const [g1, g2, g3] = ['g1', 'g2', 'g3'].map((p) => guest(net, p));
  g2.setMe({ ready: true });
  assert.ok(g1.say('see you at the line'));
  tickAll(H, g1, g2, g3);
  const e2 = events(g2, ['handoff', 'newHost', 'hostGone']), e1 = events(g1, ['host', 'hostGone']);
  H.close(); // says goodbye
  // g1 is first in the list: it takes over at once
  assert.equal(e1[0][0], 'host');
  const H2 = g1.live();
  H2.tick();
  assert.ok(H2 instanceof HostSession && H2.pid === 'g1' && H2.prev === 'host1');
  assert.equal(H2.lobby.setup.place, 'lavern'); assert.equal(H2.lobby.setup.field, 'people');
  assert.deepEqual(H2.list().map((p) => p.pid).sort(), ['g1', 'g2', 'g3']);
  assert.ok(H2.list().find((p) => p.pid === 'g2').ready, 'ready switches carry over in the lobby');
  assert.equal(H2.chat.at(-1).t, 'see you at the line');
  // the others hear the new host and follow it
  assert.equal(e2[0][0], 'handoff'); assert.equal(e2[0][1].name, 'Hana host1');
  assert.deepEqual(e2.at(-1), ['newHost', 'g1', 'host1']);
  assert.equal(g2.hostPid, 'g1'); assert.equal(g3.hostPid, 'g1');
  assert.ok(!e2.some((e) => e[0] === 'hostGone'));
  // and the new lobby works: start a race, a guest's controls reach the new host
  tickAll(H2, g2, g3); g3.setMe({ ready: true });
  assert.ok(H2.allReady());
  const info = H2.start(5, { later: true });
  const race = buildMpRace(info.setup, info.players);
  H2.lobby.ck = raceCheck(race); H2.broadcast();
  assert.equal(g2.lobby.ph, 'race'); assert.equal(g2.lobby.ck, raceCheck(buildMpRace(g2.lobby.setup, g2.lobby.pl)), 'the check goes out with the start');
  const inputs = []; H2.on('input', (pid) => inputs.push(pid));
  g2.sendInput(P.encodeInput(g2.lobby.rid, { surge: true }));
  assert.deepEqual(inputs, ['g2']);
});

test('a host whose goodbye is lost is handed over after a few seconds of silence', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g1 = guest(net, 'g1'), g2 = guest(net, 'g2');
  tickAll(H, g1, g2);
  H.chan.up = false; // gone without a word
  pass(3000, g1, g2);
  assert.ok(!g1.successor);
  pass(S.HOST_GONE_MS, g1, g2);
  assert.ok(g1.live().isHost);
  g1.live().tick(); g2.tick();
  assert.equal(g2.hostPid, 'g1');
});

test('if the next in line has gone too, the one after takes over a little later; with nobody, the lobby ends', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g1 = guest(net, 'g1'), g2 = guest(net, 'g2');
  tickAll(H, g1, g2);
  H.chan.up = false; g1.chan.up = false;
  pass(S.HOST_GONE_MS + 1000, g2);
  assert.ok(g2.handing && !g2.successor, 'waits for g1 first');
  pass(S.HANDOFF_STEP_MS - 1000, g2);
  assert.ok(!g2.successor);
  pass(1000, g2);
  assert.ok(g2.live().isHost, 'then takes over');
  // someone who came in during a race isn't in the list: they wait, then are told it's over
  const net2 = memNet(); now = 1000;
  const A = host(net2), b = guest(net2, 'bb'); tickAll(A, b);
  b.setMe({ ready: true }); A.start(9);
  const late = guest(net2, 'late'); tickAll(A, late);
  assert.ok(!A.list().some((p) => p.pid === 'late'), 'a newcomer waits for the next race');
  const got = events(late, ['handoff', 'hostGone']);
  A.chan.up = false; b.chan.up = false;
  pass(S.HOST_GONE_MS + 1000, late);
  assert.equal(got[0][0], 'handoff');
  pass(S.HANDOFF_GIVEUP_MS, late);
  assert.deepEqual(got.map((e) => e[0]), ['handoff', 'hostGone']);
  // a league's live race doesn't hand over: the guest hears at once that the host has gone
  const net3 = memNet(); now = 1000;
  const L = host(net3), lg = new GuestSession(net3.chan(), { ...base(), pid: 'lg', me: { name: 'G' } });
  tickAll(L, lg);
  const g3 = events(lg, ['hostGone', 'handoff']);
  L.close();
  assert.deepEqual(g3, [['hostGone', 'left']]);
});

test('the host leaving mid-race ends the race for the guests, and the lobby carries on under the next player', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g1 = guest(net, 'g1'), g2 = guest(net, 'g2');
  g1.setMe({ ready: true }); g2.setMe({ ready: true });
  tickAll(H, g1, g2);
  H.start(11); g1.setMe({ ready: false }); g2.setMe({ ready: false }); // (as the race screen does)
  const got = events(g2, ['handoff']);
  H.close();
  assert.equal(got[0][1].ph, 'race', 'the race screen is told, and shows the standings');
  assert.ok(!g1.live().isHost, 'a race would be gone on with first, if anyone here ran it (takeover.test.js)');
  pass(S.TAKE_NONE_MS + 1500, g1);
  const H2 = g1.live();
  assert.equal(H2.lobby.ph, 'lobby'); assert.equal(H2.lobby.rid, 1);
  assert.ok(H2.list().filter((p) => !p.host).every((p) => !p.ready), 'everyone readies up again');
  H2.tick();
  assert.equal(g2.lobby.ph, 'lobby'); assert.equal(g2.hostPid, 'g1');
});

test('a host who comes back to find the lobby moved on joins it as a guest; a guest who only lost its own connection hands it back', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g1 = guest(net, 'g1'), g2 = guest(net, 'g2');
  tickAll(H, g1, g2);
  H.chan.up = false; // the host's tab sleeps
  pass(S.HOST_GONE_MS + 1000, g1, g2);
  const H2 = g1.live(); tickAll(H2, g2);
  const got = events(H, ['yield']);
  H.chan.up = true; now += 1000; // and wakes up
  tickAll(H, H2, g2);
  assert.equal(got.length, 1, 'the old host gives way');
  const G = H.live();
  assert.ok(G instanceof GuestSession && G.hostPid === 'g1');
  tickAll(H2, G, g2);
  assert.ok(H2.list().some((p) => p.pid === 'host1'), 'and is in the new lobby');
  assert.ok(H2.live() === H2 && H2.isHost);

  // the other way around: g1's own connection drops, so it thinks the host has gone
  const n2 = memNet(); now = 1000;
  const A = host(n2, 'hostA'), a1 = guest(n2, 'a1'), a2 = guest(n2, 'a2');
  tickAll(A, a1, a2);
  a1.chan.up = false;
  pass(S.HOST_GONE_MS + 1000, A, a1, a2);
  const A2 = a1.live(); assert.ok(A2.isHost, 'a1 took over in its own little world');
  a1.chan.up = true; now += 1000;
  tickAll(A, A2, a2); tickAll(A, A2, a2);
  assert.ok(A.live() === A && A.isHost, 'the real host keeps the lobby');
  assert.ok(!A2.live().isHost && A2.live().hostPid === 'hostA', 'a1 hands it back');
  tickAll(A, A2, a2);
  assert.ok(A.list().some((p) => p.pid === 'a1') && a2.hostPid === 'hostA');
});

test('a game that was asleep gives everyone a fresh few seconds; a guest whose own connection is down waits for it, then gives up', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1'), g2 = guest(net, 'g2');
  tickAll(H, g, g2);
  const got = events(g, ['handoff', 'hostGone', 'host']);
  now += 20000; // every tab in the background, timers stopped
  H.tick();
  assert.equal(H.list().length, 3);
  assert.equal(H.list().find((p) => p.pid === 'g1').ping, -1, 'though their dot says they have not been heard yet');
  g.tick(); g2.tick();
  assert.deepEqual(got, [], 'nobody is given up on just for having slept');
  pass(S.HOST_GONE_MS + 1000, H, g, g2);
  assert.deepEqual(got, []); assert.ok(H.live() === H && g.hostPid === 'host1');
  // after waking, a host that really has gone is still noticed
  H.chan.up = false;
  pass(S.HOST_GONE_MS + 1000, g, g2);
  assert.equal(got[0][0], 'handoff'); assert.ok(g.live().isHost);

  // the relay knows when its own connection is down: no handing on meanwhile
  const n2 = memNet(); now = 1000;
  const A = host(n2, 'hostA'), raw = n2.chan();
  const ch = { emit: (t, d) => raw.emit(t, d), on: (t, f) => raw.on(t, f), presence: (s) => raw.presence(s), onPeers: (f) => raw.onPeers(f), leave: () => raw.leave(), up: () => raw.up };
  const a1 = new GuestSession(ch, { ...base(), pid: 'a1', me: { name: 'A1' }, handoff: true });
  tickAll(A, a1);
  const e1 = events(a1, ['handoff', 'hostGone', 'host']);
  raw.up = false;
  pass(S.HOST_GONE_MS + 5000, A, a1);
  assert.deepEqual(e1, [], 'waits for its connection');
  raw.up = true;
  pass(2000, A, a1);
  assert.ok(A.list().some((p) => p.pid === 'a1') && a1.hostPid === 'hostA', 'back in the same lobby');
  raw.up = false;
  pass(S.OFFLINE_MS + 2000, A, a1);
  assert.deepEqual(e1, [['hostGone', 'offline']], 'and in the end gives up, saying why');
});

test('two hosts on one code keep their own players apart', () => {
  const net = memNet(); now = 1000;
  const A = host(net, 'hostA'), B = host(net, 'hostB');
  tickAll(A); // A speaks first
  const g = guest(net, 'g1');
  tickAll(A, B, g); tickAll(A, B, g);
  assert.equal(g.hostPid, 'hostA');
  assert.ok(A.list().some((p) => p.pid === 'g1'));
  assert.ok(!B.list().some((p) => p.pid === 'g1'), 'the other host lets go of them');
  assert.ok(A.live() === A && B.live() === B, 'neither gives up its lobby');
});

test('lost and late messages: a guest never goes backwards, and results still arrive after the lobby reopens', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1');
  g.setMe({ ready: true }); tickAll(H, g);
  // the next two lobbies arrive late and the wrong way around
  net.hold((topic) => topic === 'lobby');
  H.broadcast(); H.start(3);
  net.hold(null); net.flush(); // the start, then the older lobby
  assert.equal(g.lobby.ph, 'race', 'the older lobby changes nothing');
  // the results are lost, and the host goes back to the lobby
  net.lose((topic) => topic === 'lobby');
  H.finish([0, 60000, 1]); H.reopen();
  net.lose(null);
  H.tick();
  assert.equal(g.lobby.ph, 'lobby');
  assert.deepEqual(g.lobby.res, { rid: 1, fin: [0, 60000, 1] }, 'the last results are still in the lobby');
  // a host left on the results opens the lobby by itself
  g.setMe({ ready: true }); H.start(4); H.finish([0, 61000, 1]);
  pass(10000, H, g);
  assert.equal(H.lobby.ph, 'done');
  pass(S.RESULTS_MS, H, g);
  assert.equal(H.lobby.ph, 'lobby'); assert.equal(g.lobby.ph, 'lobby');
  // a guest's connection drops in the lobby and comes back
  g.chan.up = false; pass(S.LOBBY_DROP_MS + 1000, H);
  assert.ok(!H.list().some((p) => p.pid === 'g1'));
  g.chan.up = true; g.tick();
  assert.ok(H.list().some((p) => p.pid === 'g1'), 'back in');
});

test('the host can take a player out; they are told and stay out', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1', { me: { name: 'Pest', prof: 'prof-pest' } }), g2 = guest(net, 'g2');
  tickAll(H, g, g2);
  const got = events(g, ['kicked']);
  assert.ok(!H.kick('host1'), 'not the host');
  assert.ok(H.kick('g1'));
  assert.deepEqual(got, [['kicked']]);
  tickAll(g, H);
  assert.ok(!H.list().some((p) => p.pid === 'g1'));
  assert.ok(H.list().some((p) => p.pid === 'g2'));
  // joining again (a new id, the same profile) doesn't get them back in
  const again = guest(net, 'g1b', { me: { name: 'Pest', prof: 'prof-pest' } }), g3 = guest(net, 'g3');
  tickAll(H, again, g3, H);
  assert.ok(!H.list().some((p) => p.pid === 'g1b')); assert.ok(again.saidKicked, 'and are told');
  // and if the lobby is handed on, they stay out of it
  H.close(); const H2 = g2.live();
  assert.ok(H2.isHost && H2.out.has('g1') && H2.out.has('g1b'));
  H2.start(1);
  assert.ok(!H2.kick('g3'), 'not during a race');
});

test('lobby chat: one short clean line at a time, never during a race, and a lost line still gets there once', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1');
  tickAll(H, g);
  assert.ok(g.say(`<b>hi</b>\u0007 there ${'x'.repeat(200)}`));
  const line = H.chat.at(-1);
  assert.equal(line.p, 'g1'); assert.ok(!/[<>\u0007]/.test(line.t)); assert.ok(line.t.length <= P.CHAT_LEN);
  assert.ok(!g.say('again'), 'too soon');
  now += S.CHAT_GAP_MS;
  net.lose((topic, d) => topic === 'hello' && d.say); // the line is lost
  assert.ok(g.say('second'));
  net.lose(null);
  assert.equal(H.chat.length, 1);
  g.tick(); g.tick(); g.tick();
  assert.deepEqual(H.chat.map((c) => c.t.slice(0, 8)), ['hi there', 'second'], 'repeated until it gets there, and kept once');
  H.tick();
  assert.equal(g.pending, null, 'the guest stops repeating once the host has it');
  assert.equal(g.lobby.chat.length, 2);
  // a forged line from someone with a markup name is cleaned on the way in
  const bad = P.cleanLobby({ v: P.PROTO, ph: 'lobby', setup: SETUP, pl: [], chat: [{ i: 1, p: 'zz', nm: '<img src=x>', t: '<script>x</script>' }, { i: 'x' }] }, KIT_KEYS, CHECKS);
  assert.equal(bad.chat.length, 1); assert.ok(!/[<>]/.test(bad.chat[0].nm + bad.chat[0].t));
  g.setMe({ ready: true }); H.start(2);
  now += 5000;
  assert.ok(!g.say('mid race') && !H.say('mid race'));
  // (but in a guillotine race those out of it have the rest to watch, and can talk)
  H.reopen(); H.setSetup({ ...SETUP, cuts: 'standard' }); g.setMe({ ready: true }); H.start(3);
  now += 5000;
  assert.ok(g.say('good luck')); assert.equal(H.chat.at(-1).t, 'good luck'); assert.equal(g.lobby.chat.at(-1).t, 'good luck');
  now += 5000;
  assert.ok(H.say('and you')); assert.equal(g.lobby.chat.at(-1).t, 'and you');
});

test('someone who comes to watch once a race is on can ask the host for it, and do nothing else', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1');
  tickAll(H, g); g.setMe({ ready: true });
  const { rid } = H.start(5), heard = [];
  H.on('input', (pid, inp) => heard.push([pid, inp.resync]));
  const w = guest(net, 'late'); tickAll(H, w);
  w.sendInput(P.encodeInput(rid, { surge: true }));
  assert.deepEqual(heard, []);
  w.sendInput(P.encodeInput(rid, { resync: true }));
  assert.deepEqual(heard, [['late', true]]);
  assert.ok(!H.list().some((p) => p.pid === 'late'), 'and is not in the race');
});

test('a page loaded again in a race is the same player: told of the race at once, with their runner back and their words heard', () => {
  for (const bye of [true, false]) { // (closed as a page is, or gone without a word)
    const net = memNet(); now = 1000;
    const H = host(net), g = guest(net, 'g1'), o = guest(net, 'g2');
    tickAll(H, g, o); g.setMe({ ready: true }); o.setMe({ ready: true });
    assert.ok(g.say('first')); H.start(5);
    const got = events(H, ['gone', 'back', 'input']);
    if (bye) g.close(); else g.chan.leave();
    const back = guest(net, 'g1', { again: true }); tickAll(H, back);
    assert.equal(back.lobby?.ph, 'race', 'it knows the race'); assert.ok(back.lobby.pl.some((p) => p.pid === 'g1'), 'and is in it');
    back.sendInput(P.encodeInput(back.lobby.rid, { surge: true }));
    assert.deepEqual(got.map((x) => x.slice(0, 2)), [...(bye ? [['gone', 'g1'], ['back', 'g1']] : []), ['input', 'g1']]);
    H.reopen(); now += 5000; tickAll(H, back, o);
    assert.ok(back.say('second')); tickAll(H, back);
    assert.equal(H.chat.at(-1).t, 'second');
    // and the lobby is not told in full again and again
    let n = 0; H.start(6); tickAll(H, back, o); net.lose((t, d) => { if (t === 'lobby' && d.pl) n++; return false; });
    pass(10000, H, back, o); assert.ok(n <= 1, `told ${n} times in 10 s`);
  }
});
test('a seat is kept only while the page is away, once, and not for long', async () => {
  const mem = new Map(), on = {}, had = [globalThis.sessionStorage, globalThis.document];
  const put = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  put('sessionStorage', { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) });
  put('document', { visibilityState: 'visible', addEventListener: (t, f) => { on[t] = f; }, removeEventListener: (t) => { delete on[t]; } });
  try {
    const { holdSeat, takeSeat } = await import('../js/net/seat.js');
    let racing = true; const h = holdSeat(() => (racing ? { code: 'ABCD', pid: 'pabc123' } : null)), see = (v) => { document.visibilityState = v; on.visibilitychange(); };
    assert.equal(takeSeat(), null);
    see('hidden'); see('visible'); assert.equal(takeSeat(), null, 'back in sight: a copied tab finds nothing');
    see('hidden'); assert.deepEqual(takeSeat(), { code: 'ABCD', pid: 'pabc123' }); assert.equal(takeSeat(), null, 'once');
    h.put(); assert.equal(takeSeat(Date.now() + 3600000), null, 'an hour on it is another day');
    racing = false; h.put(); assert.equal(takeSeat(), null, 'the race is over');
    h.stop(); assert.ok(!on.visibilitychange);
    holdSeat(() => ({ code: 'TRX', pid: 'pabc123', kind: 'team', more: { team: 'ABC', g: 3 } })).put();
    assert.deepEqual(takeSeat(), { code: 'TRX', pid: 'pabc123', kind: 'team', more: { team: 'ABC', g: 3 } });
    mem.set('harrier.seat', '{"code":"ABCD","pid":"<b>","at":9e15}'); assert.equal(takeSeat(), null);
  } finally { put('sessionStorage', had[0]); put('document', had[1]); }
});
test('each player has a connection dot: a round trip, or quiet', () => {
  const net = memNet(); now = 1000;
  const H = host(net), g = guest(net, 'g1');
  H.tick(); // the lobby goes out at 1000; the guest replies 300 ms later, heard 40 ms after that
  now += 300; net.hold((topic) => topic === 'hello'); g.tick(); net.hold(null);
  now += 40; net.flush();
  const ping = H.list().find((p) => p.pid === 'g1').ping;
  assert.ok(ping >= 0 && ping < 100, 'about 40 ms: ' + ping);
  now += S.QUIET_MS + 100;
  assert.equal(H.list().find((p) => p.pid === 'g1').ping, -1);
  assert.equal(H.list().find((p) => p.pid === 'host1').ping, undefined, 'the host has none');
  H.tick();
  assert.equal(g.lobby.pl.find((p) => p.pid === 'g1').ping, -1, 'and everyone sees it');
});

test('public races are listed, cleaned, kept fresh and dropped when stale; quick join picks the fullest open one', () => {
  const net = memNet(); now = 1000;
  const mk = (pid, n, ph = 'lobby', extra = {}) => ({ pid, v: P.PROTO, code: 'AB' + pid.slice(-2).toUpperCase().replace(/[^A-Z2-9]/g, 'Q'), nm: '', host: 'Host ' + pid, kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', n, max: P.MAX_ONLINE, ph, ...extra });
  const seen = [];
  const B = new D.Browser(net.chan(), { ok: CHECKS, now: clock, manual: true, onChange: (l) => seen.push(l) });
  const H = host(net, 'hostP', { pub: true });
  const pubA = new D.Publisher(net.chan(), () => H.listing(), { manual: true });
  let n2 = 9;
  const pubB = new D.Publisher(net.chan(), () => mk('pb22', n2), { manual: true });
  const pubC = new D.Publisher(net.chan(), () => mk('pc33', 64), { manual: true }); // full
  const pubE = new D.Publisher(net.chan(), () => mk('pe44', 30, 'race'), { manual: true }); // racing
  const pubX = new D.Publisher(net.chan(), () => ({ ...mk('px55', 3), nm: '<img src=x onerror=alert(1)>', host: '"Bob"<b>', place: 'nowhere' }), { manual: true }); // not a course
  const pubY = new D.Publisher(net.chan(), () => ({ ...mk('py66', 3), nm: 'Fun <b>run</b>', host: '<i>Al</i>' }), { manual: true });
  let list = B.list();
  assert.deepEqual(list.map((x) => x.pid).sort(), ['hostP', 'pb22', 'pc33', 'pe44', 'py66']);
  const y = list.find((x) => x.pid === 'py66');
  assert.ok(!/[<>"]/.test(y.nm + y.host), 'names cleaned');
  assert.equal(D.bestOpen(list).pid, 'pb22', 'the fullest that is open and not full');
  assert.equal(D.bestOpen(list, [D.bestOpen(list).code]).pid, 'py66', 'skipping one already tried');
  assert.ok(D.isOpen(list.find((x) => x.pid === 'hostP')) && !D.isOpen(list.find((x) => x.pid === 'pc33')) && !D.isOpen(list.find((x) => x.pid === 'pe44')));
  // fresh listings stay; one whose game has stopped refreshing goes
  for (let k = 0; k < 4; k++) { now += D.LIST_MS; for (const p of [pubA, pubC, pubE, pubX, pubY]) p.tick(); B.tick(); }
  list = B.list();
  assert.ok(!list.some((x) => x.pid === 'pb22'), 'stale listing dropped');
  assert.ok(list.some((x) => x.pid === 'hostP'));
  // a listing taken down goes at once
  pubY.stop(); assert.ok(!B.list().some((x) => x.pid === 'py66'));
  // the host's own listing follows its lobby
  H.setSetup({ ...SETUP, kind: 'track', place: 'hayward', ev: 1600, field: 'people' }); H.start(1); pubA.tick();
  const h = B.list().find((x) => x.pid === 'hostP');
  assert.equal(h.ph, 'race'); assert.equal(h.kind, 'track'); assert.equal(h.field, 'people');
  assert.ok(seen.length > 3);
  void n2;
});

test('opening a room gives up when the transport never answers', async () => {
  let left = 0;
  const never = { open: () => new Promise(() => {}) };
  await assert.rejects(openRoom(never, 'ABCD', 40), /timeout/);
  let res; const late = { open: () => new Promise((r) => (res = r)) };
  await assert.rejects(openRoom(late, 'ABCD', 30), /timeout/);
  res({ leave: () => left++ }); await new Promise((r) => setTimeout(r, 10));
  assert.equal(left, 1, 'a room that turns up too late is left');
  const bad = { open: async () => { throw new Error('no relay'); } };
  await assert.rejects(openRoom(bad, 'ABCD', 1000), /no relay/);
  const ok = { open: async () => ({ id: 1 }) };
  assert.deepEqual(await openRoom(ok, 'ABCD', 1000), { id: 1 });
});

test('races with only the people in them: no computer runners, team scores by uniform, any size', () => {
  const H = (n, kits) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'Runner ' + i, kit: kits[i % kits.length], level: 'star', str: 'allround' }));
  const people = { ...SETUP, field: 'people' };
  assert.deepEqual(P.cleanSetup(people, CHECKS), people);
  assert.ok(onlineFields('hs', false, null).some((f) => f.k === 'people'));
  // two people
  const two = buildMpRace(people, H(2, ['red', 'blue']));
  assert.equal(two.runners.length, 2); assert.ok(two.runners.every((r) => r.isPlayer));
  assert.equal(raceCheck(two), raceCheck(buildMpRace(people, H(2, ['red', 'blue']))));
  two.simulateToEnd(0.25);
  assert.ok(two.done); assert.equal(two.teamScores().length, 0, 'a uniform of one has no team score');
  assert.ok(raceReport(two).some((l) => /No team scores/.test(l)));
  assert.match(two.events[0].text, /2 starters/);
  // one person on their own
  const one = buildMpRace(people, H(1, ['red'])); one.simulateToEnd(0.25);
  assert.ok(one.done); assert.match(one.events[0].text, /1 starter\./);
  assert.match(raceReport(one)[0], /running alone/);
  // twelve in two uniforms of six: both teams score, five each
  const twelve = buildMpRace(people, H(12, ['red', 'blue']));
  assert.equal(twelve.runners.length, 12);
  twelve.simulateToEnd(0.25);
  const ts = twelve.teamScores();
  assert.equal(ts.length, 2);
  for (const t of ts) { assert.equal(t.runners.length, 6); assert.equal(t.score, t.runners.slice(0, 5).reduce((a, r) => a + r.place, 0), 'five score, the sixth displaces'); }
  // the track: two of them, and twenty in an 800 (two or more to a lane)
  const t2 = buildMpRace({ ...people, kind: 'track', place: 'hayward', ev: 1600 }, H(2, ['red']));
  assert.equal(t2.runners.length, 2); t2.simulateToEnd(0.25); assert.ok(t2.done);
  const t20 = buildMpRace({ ...people, kind: 'track', place: 'hayward', ev: 800 }, H(20, KIT_KEYS));
  assert.equal(t20.runners.length, 20); t20.simulateToEnd(0.25); assert.ok(t20.done);
  // an older game that doesn't know the field builds another race, and the check says so
  const old = buildMpRace({ ...SETUP, field: 'inv' }, H(2, ['red', 'blue']));
  assert.notEqual(raceCheck(old), raceCheck(two));
});

test('several called Player 1: told apart, and the same on every device', () => {
  const net = memNet(), P1 = (/** @type {string} */ name = 'Player 1') => ({ me: { name, kit: 'blue' } });
  const H = host(net, 'hhhh', P1()), a = guest(net, 'aaaa', P1()), b = guest(net, 'bbbb', P1('Player 2')), c = guest(net, 'cccc', P1());
  pass(4000, H, a, b, c);
  const names = (/** @type {{ pid: string, name: string }[]} */ l) => l.map((p) => p.pid + ' ' + p.name).sort();
  const want = ['aaaa Player 3', 'bbbb Player 2', 'cccc Player 4', 'hhhh Player 1'];
  assert.deepEqual(names(H.list()), want);
  for (const g of [a, b, c]) assert.deepEqual(names(g.lobby.pl), want);
  let sent = 0; const say = H.changed.bind(H); H.changed = () => { sent++; say(); };
  pass(4000, H, a, b, c); assert.equal(sent, 0, 'nothing said again while nobody changes');
  c.say('hello'); pass(2000, H, a, b, c); assert.equal(H.chat.at(-1).nm, 'Player 4');
  c.setMe({ name: 'Cara' }); a.setMe({ ready: true }); b.setMe({ ready: true }); c.setMe({ ready: true }); pass(3000, H, a, b, c);
  assert.deepEqual(names(H.start(7).players), ['aaaa Player 3', 'bbbb Player 2', 'cccc Cara', 'hhhh Player 1']);
});

for (const [kind, start] of RELAYS) test(`${kind}: the relay: a directory room takes more people than a race room, and lists only those with a listing`, { skip: typeof WebSocket !== 'function' && 'no WebSocket in this Node' }, async () => {
  const relay = await start({ port: 0, host: '127.0.0.1', maxRoom: 3, dirEveryMs: 50 });
  const url = `ws://127.0.0.1:${relay.port}`;
  const until = async (fn, ms = 3000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 15)); } };
  const tr = wsTransport(url), open = [], hosts = [];
  try {
    // a race room is capped
    for (let i = 0; i < 3; i++) open.push(await tr.open('CAPD'));
    await assert.rejects(tr.open('CAPD'), /full/);
    // the directory isn't, at this size
    const lists = [];
    for (let i = 0; i < 5; i++) open.push(await tr.open(D.DIR_CODE));
    const B = new D.Browser(open.at(-1), { ok: CHECKS, onChange: (l) => lists.push(l) });
    const pubs = [];
    for (let i = 0; i < 4; i++) {
      const H = new HostSession(await tr.open('HST' + i), { kits: KIT_KEYS, ok: CHECKS, code: 'HST' + i, pid: 'hd' + i, me: { name: 'Host ' + i }, setup: SETUP, pub: true });
      hosts.push(H);
      pubs.push(new D.Publisher(open[3 + i], () => H.listing()));
    }
    await until(() => B.list().length === 4);
    assert.deepEqual(B.list().map((x) => x.code).sort(), ['HST0', 'HST1', 'HST2', 'HST3']);
    pubs[0].stop();
    await until(() => B.list().length === 3);
    for (const p of pubs) p.stop();
    B.stop();
  } finally {
    for (const H of hosts) H.close();
    for (const c of open) try { c.leave(); } catch { /* gone */ }
    await relay.close();
  }
});

test('the results of an online race lead with your own place, not the best of everyone\'s', async () => {
  const { sheetOf, hero, whereHtml } = await import('../js/ui/results.js'), { makeField, scoringFor } = await import('../js/game/fields.js');
  const { Race } = await import('../js/sim/race.js'), { courseById } = await import('../js/data/courses.js'), { RNG } = await import('../js/util.js');
  const f = makeField(new RNG(4), { divKey: 'hsB', nTeams: 2, level: 60 }), ids = [f.entrants[0], f.entrants[3]].map((e) => e.ath.id);
  const race = new Race({ course: courseById('vcp'), divKey: 'hsB', distance: 4000, entrants: f.entrants, teams: f.teams, scoring: scoringFor(2), playerIds: ids, seed: 5 });
  for (const r of race.humans) r.ctrl.auto = true;
  while (!race.done) race.step(0.5);
  const [a, b] = [...race.humans].sort((x, y) => x.place - y.place), top = () => Number(/class="place">(\d+)/.exec(hero(sheetOf(race, {})))?.[1]);
  assert.equal(top(), a.place, 'on one screen, the best of you');
  race.online = true;
  for (const me of [a, b]) {
    race.localId = me.ath.id;
    assert.equal(top(), me.place);
    assert.ok(!/Your runners/.test(whereHtml(sheetOf(race, { myTeam: me.teamId }))));
  }
});

test('every track event is the same race on every machine, field and all, to the finish', async () => {
  const { DIVISIONS } = await import('../js/data/courses.js'), { eventsFor, trackEntrants } = await import('../js/game/track.js');
  const who = ['Ana', 'Ben'].map((name, i) => ({ name, pid: `p${i}`, kit: 'red', level: 'star', str: 'allround' }));
  for (const div of ['hsB', 'colW', 'colM', 'proM', 'proW']) {
    for (const ev of eventsFor({ tier: DIVISIONS[div].tier }, false)) {
      const make = () => buildMpRace({ kind: 'track', place: 'hayward', div, ev, field: 'inv', weather: 'live', seed: 77 }, who), a = make(), b = make();
      assert.equal(raceCheck(a), raceCheck(b), `${div} ${ev}`);
      if (ev !== 3001 || div !== 'colM') continue;
      for (let i = 0; i < 9000 && !a.done; i++) { a.step(0.1); b.step(0.1); assert.equal(P.raceChecksum(a), P.raceChecksum(b), `${ev} at ${a.t.toFixed(1)} s`); }
      assert.ok(a.done);
    }
  }
  // (and a team career's steeplechase, built on each one's phone)
  const { RNG } = await import('../js/util.js');
  const field = () => trackEntrants(new RNG(5), { tier: 'hs', sex: 'M', meet: { key: 'x', name: 'x', lvl: 4, teams: 12, depth: 3 }, ev: 2001, include: [], myTeam: { id: 'none' } }).entrants.map((e) => `${e.ath.first} ${e.ath.last} ${e.ath.hrd}`);
  assert.deepEqual(field(), field());
});
