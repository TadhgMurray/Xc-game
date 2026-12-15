// Online races through the claude.ai room as it is now: room names in lower case only, each moment handed over as
// { topic, data, peer, ... }, who is here as { peers, joined, left, updated }, and nothing over 4 KiB.
import test from 'node:test';
import assert from 'node:assert/strict';

const T = await import('../js/net/transport.js');
const { HostSession, GuestSession } = await import('../js/net/session.js');
const { KIT_KEYS } = await import('../js/game/multi.js');
const { CHECKS } = await import('../js/ui/quickMulti.js');
const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 4242 };

// a room that behaves like the platform's: everyone in a named room hears everyone's moments, their own included
function platform() {
  const rooms = new Map(); let peerNo = 0;
  const page = () => {
    const peer = 'p' + peerNo++;
    return {
      async join(name) {
        if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(name)) throw Object.assign(new Error('bad name'), { code: 'invalid_argument' });
        const R = rooms.get(name) ?? { subs: [], peerFns: [], here: [] }; rooms.set(name, R);
        const me = { peer, presence: {} }; R.here.push(me);
        return {
          name,
          async emit(topic, data) {
            if (JSON.stringify(data ?? null).length > 4096) throw Object.assign(new Error('too big'), { code: 'invalid_argument' });
            for (const s of R.subs) if (s.topic === topic) s.fn({ topic, data: JSON.parse(JSON.stringify(data ?? null)), peer, by: null, isMe: s.peer === peer, sameTab: s.peer === peer, kind: 'viewer', guest: false });
          },
          on(topic, fn) { const s = { topic, fn, peer }; R.subs.push(s); return () => { R.subs = R.subs.filter((x) => x !== s); }; },
          async presence(patch) { Object.assign(me.presence, patch); for (const f of R.peerFns) f({ peers: R.here.map((p) => ({ ...p })), joined: [], left: [], updated: [] }); },
          onPeers(fn) { R.peerFns.push(fn); return () => {}; },
          async leave() { R.here = R.here.filter((p) => p !== me); },
        };
      },
    };
  };
  return page;
}

test('room names are what the room takes, whatever the race code', () => {
  for (const c of ['ABCD', 'X7Q2', 'league:Ab_9', 'dir']) assert.match(T.roomName(c), /^[a-z0-9][a-z0-9_.-]{0,47}$/);
  assert.notEqual(T.roomName('ABCD'), T.roomName('ABCE'));
});

test('a message too big for one moment goes in parts and comes back whole', () => {
  const big = { pl: Array.from({ length: 64 }, (_, i) => ({ pid: 'guest' + i, name: 'Guest Person ' + i, ready: true })) };
  let k = 0; const parts = T.splitMsg(big, () => 'm' + k++);
  assert.ok(parts.length > 1);
  for (const p of parts) assert.ok(JSON.stringify(p).length <= 4096);
  const join = T.joiner(); let out = null;
  for (const p of [...parts].reverse()) out = join(p, 'peer1') ?? out; // (in any order)
  assert.deepEqual(out, big);
  assert.deepEqual(T.splitMsg({ a: 1 }, () => 'x'), [{ a: 1 }]);
  assert.equal(T.joiner()(parts[0], 'p'), null); // (one part alone: nothing yet)
});

test('a lobby of 40 over the room as it is now: everyone joins, sees everyone, and the race starts for all', async () => {
  const page = platform(); let now = 1000;
  const open = async (code) => { const ch = await page().join(T.roomName(code)); return ch; };
  // the transport the game uses, over this room
  const tr = { kind: 'room', open: async (code) => T.wrapRoomForTest(await open(code)) };
  const base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'ABCD' };
  const H = new HostSession(await tr.open('ABCD'), { ...base, pid: 'host1', me: { name: 'Hana', kit: 'red' }, setup: SETUP });
  const G = [];
  for (let i = 0; i < 39; i++) G.push(new GuestSession(await tr.open('ABCD'), { ...base, pid: 'guest' + i, me: { name: 'Guest Person ' + i, kit: KIT_KEYS[i % KIT_KEYS.length] } }));
  await new Promise((r) => setTimeout(r, 0));
  let lobby = null; G[38].on('lobby', (L) => (lobby = L));
  H.tick(); for (const g of G) g.tick();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(H.list().length, 40);
  G.forEach((g) => g.setMe({ ready: true }));
  await new Promise((r) => setTimeout(r, 0));
  H.tick(); await new Promise((r) => setTimeout(r, 0));
  assert.ok(lobby && lobby.pl.length === 40, 'the last guest sees all 40: ' + (lobby ? lobby.pl.length : 'none'));
  assert.ok(H.allReady());
  H.start(5); await new Promise((r) => setTimeout(r, 0));
  assert.equal(lobby.ph, 'race');
});
