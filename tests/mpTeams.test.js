// Online teams: the host makes teams, everyone is on one (picked, put on the smallest, or moved by
// the host), the teams survive the trip in the lobby and hello messages, late joiners, drops and
// a new host keep them, and races score them the cross country way (top five, the sixth and
// seventh displacing), short teams filled with computer runners or scored on what they have,
// and the track's points. Timers are driven by hand as in lobby.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { buildMpRace, raceCheck, CHECKS } = await import('../js/ui/quickMulti.js');
const P = await import('../js/net/protocol.js');
const { HostSession, GuestSession, GONE_MS } = await import('../js/net/session.js');
const { KIT_KEYS, shortScoring, teamStandings, hostTeam, TRACK_POINTS } = await import('../js/game/multi.js');
const { editTeams, teamsFact } = await import('../js/ui/lobbyTeams.js');
const { raceReport } = await import('../js/ui/results.js');

const TEAMS = [
  { id: 'a', name: 'Alder Harriers', c: ['#e2231a', '#ffffff'], st: 'sash' },
  { id: 'b', name: 'Birch Athletic', c: ['#1f55c8', '#f2d13a'], st: 'band' },
  { id: 'c', name: 'Cedar Striders', c: ['#1d7a3a', '#ffffff'], st: 'plain' },
];
const SETUP = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 77 };
const TSETUP = { ...SETUP, teams: TEAMS };

// an in-memory room: every channel hears every other one (JSON on the way, as a real relay)
function memNet() {
  const chans = [];
  const deliver = (to, topic, data) => { if (to.up) for (const fn of to.hs[topic] || []) fn(JSON.parse(JSON.stringify(data))); };
  return {
    chan() {
      const ch = {
        up: true, hs: {}, peerFns: [], state: null,
        emit(topic, data) { if (ch.up) for (const o of chans) if (o !== ch && o.up) deliver(o, topic, data); },
        on(topic, fn) { (ch.hs[topic] ||= []).push(fn); },
        presence(s) { ch.state = s; },
        onPeers(fn) { ch.peerFns.push(fn); },
        leave() { ch.up = false; },
      };
      chans.push(ch);
      return ch;
    },
  };
}
let now = 1000;
const base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'TEAM' };
const host = (net, setup = TSETUP) => new HostSession(net.chan(), { ...base, pid: 'host1', me: { name: 'Hana Host', kit: 'red' }, setup });
const guest = (net, pid, me = {}) => new GuestSession(net.chan(), { ...base, pid, me: { name: 'Guest ' + pid, kit: 'blue', ...me }, handoff: true });
const tickAll = (...ss) => { for (const s of ss) s.live().tick(); };
const teamOf = (H, pid) => H.list().find((p) => p.pid === pid)?.tm;
const people = (n, tms) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'Runner ' + i, kit: 'red', level: 'star', str: 'allround', tm: tms[i] }));

test('teams survive the trip: settings, players and the lobby, with anything odd dropped', () => {
  const s = P.cleanSetup(TSETUP, CHECKS);
  assert.deepEqual(s, TSETUP);
  assert.deepEqual(P.cleanSetup(JSON.parse(JSON.stringify(s)), CHECKS), s);
  // short teams left short
  assert.equal(P.cleanSetup({ ...TSETUP, fill: false }, CHECKS).fill, false);
  assert.ok(!('fill' in P.cleanSetup({ ...TSETUP, fill: 'yes' }, CHECKS)));
  // bad teams: no id, a repeated id, odd colors, a long name with markup, too many
  const odd = P.cleanTeams([
    { id: 'x', name: '<b>Xylophone Running Club of the North</b>', c: ['red', '#12345G'], st: 'zigzag' },
    { id: 'x', name: 'Again', c: ['#000000', '#ffffff'] }, { name: 'No id' }, null, 'team',
    ...Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, name: 'T' + i, c: ['#ABCDEF', '#000000'], st: 'hoops' })),
  ]);
  assert.equal(odd[0].name.includes('<'), false); assert.ok(odd[0].name.length <= 24);
  assert.deepEqual(odd[0].c, ['#888888', '#ffffff']); assert.equal(odd[0].st, 'plain');
  assert.equal(odd.length, 4, 'the first eight entries, of which four are teams');
  assert.ok(odd.every((t, i) => odd.findIndex((x) => x.id === t.id) === i));
  assert.equal(odd[1].c[0], '#abcdef');
  // a player's team and its count
  const pl = P.cleanPlayer({ pid: 'g1', name: 'Gil', kit: 'blue', tm: 'b', tv: 3 }, KIT_KEYS);
  assert.equal(pl.tm, 'b'); assert.equal(pl.tv, 3);
  const bad = P.cleanPlayer({ pid: 'g1', name: 'Gil', kit: 'blue', tm: 'B<script>', tv: 'x' }, KIT_KEYS);
  assert.ok(!('tm' in bad) && !('tv' in bad));
  // a lobby with teams
  const L = P.cleanLobby({ v: P.PROTO, ph: 'lobby', setup: TSETUP, rid: 0, pl: [pl] }, KIT_KEYS, CHECKS);
  assert.deepEqual(L.setup.teams, TEAMS); assert.equal(L.pl[0].tm, 'b');
  // an older game (no teams in its settings) still reads the lobby and its players
  const older = { ...CHECKS };
  assert.ok(P.cleanLobby({ v: P.PROTO, ph: 'lobby', setup: TSETUP, rid: 0, pl: [{ pid: 'g1', name: 'Gil', tm: 'b' }] }, KIT_KEYS, older));
});

test('everyone is on a team: newcomers go on the smallest, players pick, the host moves them, and neither undoes the other', () => {
  const net = memNet(); now = 1000;
  const H = host(net);
  assert.equal(H.me.tm, 'a', 'the host is on the first team');
  const g = ['g1', 'g2', 'g3', 'g4'].map((pid) => guest(net, pid));
  tickAll(H, ...g); tickAll(H, ...g);
  const tms = H.list().map((p) => p.tm);
  for (const t of ['a', 'b', 'c']) assert.ok(tms.filter((x) => x === t).length >= 1, 'spread over the teams');
  assert.ok(Math.max(...['a', 'b', 'c'].map((t) => tms.filter((x) => x === t).length)) <= 2);
  // each guest learns the team it was put on
  for (const s of g) assert.equal(s.me.tm, teamOf(H, s.pid));
  // a guest picks a team
  assert.ok(g[0].pickTeam('c'));
  tickAll(H, ...g);
  assert.equal(teamOf(H, 'g1'), 'c');
  assert.ok(!g[0].pickTeam('zz'), 'only one of the host\'s teams');
  // the host moves them; the guest's next hellos (with its older count) don't move them back
  assert.ok(H.moveTo('g1', 'a'));
  tickAll(H, ...g); tickAll(H, ...g);
  assert.equal(teamOf(H, 'g1'), 'a'); assert.equal(g[0].me.tm, 'a');
  // and the guest can pick again after that
  g[0].pickTeam('b'); tickAll(H, ...g);
  assert.equal(teamOf(H, 'g1'), 'b');
  // the host's own pick
  H.pickTeam('c'); assert.equal(H.me.tm, 'c'); assert.equal(teamOf(H, 'host1'), 'c');
  // the host removes a team: its people go on the others
  H.setSetup(editTeams(H.lobby.setup, 'hs', { k: 'del', id: 'c' }));
  tickAll(H, ...g);
  assert.ok(H.list().every((p) => p.tm === 'a' || p.tm === 'b'));
  assert.equal(H.me.tm, teamOf(H, 'host1'));
  for (const s of g) assert.equal(s.me.tm, teamOf(H, s.pid));
  // back to teams by uniform: nobody is moved, the team is just not used
  H.setSetup(editTeams(H.lobby.setup, 'hs', { k: 'mode', on: false }));
  assert.ok(!H.lobby.setup.teams);
});

test('an older game that knows nothing of teams is put on one and stays there', () => {
  const net = memNet(); now = 1000;
  const H = host(net);
  const old = net.chan();
  const hello = () => old.emit('hello', { v: P.PROTO, from: 'old1', name: 'Olive Old', kit: 'gold', level: 'star', str: 'allround', ready: true });
  hello(); H.tick(); hello(); H.tick();
  const tm = teamOf(H, 'old1');
  assert.ok(['a', 'b', 'c'].includes(tm));
  for (let i = 0; i < 4; i++) { hello(); now += 1000; H.tick(); }
  assert.equal(teamOf(H, 'old1'), tm);
  assert.ok(H.moveTo('old1', 'b')); hello(); H.tick();
  assert.equal(teamOf(H, 'old1'), 'b');
});

test('late joiners, drops, coming back and a new host all keep the teams', () => {
  const net = memNet(); now = 1000;
  const H = host(net);
  const [g1, g2] = ['g1', 'g2'].map((pid) => guest(net, pid));
  tickAll(H, g1, g2);
  g1.pickTeam('b'); g2.pickTeam('b'); tickAll(H, g1, g2);
  g1.setMe({ ready: true }); g2.setMe({ ready: true }); tickAll(H, g1, g2);
  assert.equal(teamOf(H, 'g1'), 'b'); assert.equal(g1.me.ready, true);
  assert.equal(g1.me.tm, 'b', 'setMe leaves the team alone');
  // the race: the guests build the same race from the lobby, teams and all
  const info = H.start(123, { later: true });
  const race = buildMpRace(info.setup, info.players);
  H.lobby.ck = raceCheck(race); H.broadcast();
  assert.equal(g1.lobby.ck, raceCheck(buildMpRace(g1.lobby.setup, g1.lobby.pl)));
  const runner = (pid) => race.runners.find((r) => r.pid === pid);
  assert.equal(runner('g1').teamId, 't-b'); assert.equal(runner('g1').team.name, 'Birch Athletic');
  assert.deepEqual(runner('g1').team.colors, TEAMS[1].c); assert.equal(runner('g1').tag, TEAMS[1].c[0]);
  assert.equal(runner('host1').teamId, 't-a');
  // someone joins mid-race: they wait, and go on a team for the next one
  const g3 = guest(net, 'g3'); tickAll(H, g1, g2, g3);
  assert.ok(!H.list().some((p) => p.pid === 'g3'));
  // g2 drops mid-race and comes back: same team
  g2.chan.up = false;
  for (let i = 0; i < GONE_MS / 1000 + 2; i++) { now += 1000; tickAll(H, g1); }
  assert.ok(H.gone.has('g2'));
  g2.chan.up = true; tickAll(H, g1, g2);
  assert.ok(!H.gone.has('g2')); assert.equal(teamOf(H, 'g2'), 'b');
  // the race ends, the lobby reopens: g3 is in, on the smallest team (c)
  H.finish([]); H.reopen(); tickAll(H, g1, g2, g3); tickAll(H, g1, g2, g3);
  assert.equal(teamOf(H, 'g3'), 'c');
  // g1 drops out of the lobby altogether and comes back later: its own pick comes with it
  g1.chan.up = false;
  for (let i = 0; i < 11; i++) { now += 1000; tickAll(H, g2, g3); }
  assert.ok(!H.list().some((p) => p.pid === 'g1'));
  g1.chan.up = true; tickAll(g1, H);
  assert.equal(teamOf(H, 'g1'), 'b');
  // the host goes: the next player takes the lobby over with the teams and everyone on them
  H.close();
  const H2 = [g1, g2, g3].map((x) => x.live()).find((x) => x.isHost);
  assert.ok(H2 instanceof HostSession);
  tickAll(g1, g2, g3); tickAll(g1, g2, g3);
  assert.deepEqual(H2.lobby.setup.teams, TEAMS);
  assert.equal(teamOf(H2, 'g1'), 'b'); assert.equal(teamOf(H2, 'g2'), 'b'); assert.equal(teamOf(H2, 'g3'), 'c');
});

test('scoring short teams: the smallest team of two or more sets how many score, the next two displace', () => {
  const base = { scorers: 5, max: 7 };
  assert.deepEqual(shortScoring([7, 9], base), base);
  assert.deepEqual(shortScoring([3, 5], base), { scorers: 3, max: 5 });
  assert.deepEqual(shortScoring([1, 4, 6], base), { scorers: 4, max: 6 }, 'a team of one doesn\'t set it');
  assert.deepEqual(shortScoring([1, 1], base), base, 'nobody has a team');
  assert.deepEqual(shortScoring([2, 3], { scorers: 4, max: 6 }), { scorers: 2, max: 4 }, 'the pros');
});

test('races with the host\'s teams: uneven, short, filled and on the track', () => {
  const people = (n, tms) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'Runner ' + i, kit: 'red', level: 'star', str: 'allround', tm: tms[i] }));
  // only people, three on one team, five on another, one on the third
  const tms = ['a', 'a', 'a', 'b', 'b', 'b', 'b', 'b', 'c'];
  const r = buildMpRace({ ...TSETUP, field: 'people' }, people(9, tms));
  assert.equal(r.runners.length, 9);
  assert.deepEqual(r.scoring, { scorers: 3, max: 5 });
  r.simulateToEnd(0.25);
  const sc = r.teamScores();
  assert.deepEqual(sc.map((t) => t.teamId).sort(), ['t-a', 't-b'], 'the team of one doesn\'t score');
  for (const t of sc) {
    assert.equal(t.score, t.runners.slice(0, 3).reduce((s, x) => s + x.place, 0), 'three score');
    assert.ok(t.runners.length <= 5, 'two more displace');
  }
  // the places count only runners of scoring teams
  const places = sc.flatMap((t) => t.runners.map((x) => x.place)).sort((a, b) => a - b);
  assert.deepEqual(places, places.map((_, i) => i + 1));
  const rep = raceReport(r);
  assert.ok(rep.some((l) => /scored its first three, as the smallest team had three\. Cedar Striders had too few to score\./.test(l)), rep.join('\n'));
  const st = teamStandings(r);
  assert.deepEqual(st.map((x) => x.team.name).slice(0, 2).sort(), ['Alder Harriers', 'Birch Athletic']);
  assert.equal(st[2].team.name, 'Cedar Striders'); assert.equal(st[2].scored, false);
  assert.equal(st.reduce((s, x) => s + x.people.length, 0), 9);
  // the same, with computer teams, filled: every team made up to seven, five score
  const f = buildMpRace(TSETUP, people(9, tms));
  assert.deepEqual(f.scoring, { scorers: 5, max: 7 });
  for (const id of ['t-a', 't-b', 't-c']) assert.equal(f.runners.filter((x) => x.teamId === id).length, 7, id);
  assert.equal(f.teamNote, null);
  // not filled: the teams race as they are, scored on three
  const s = buildMpRace({ ...TSETUP, fill: false }, people(9, tms));
  assert.equal(s.runners.filter((x) => x.teamId === 't-a').length, 3);
  assert.deepEqual(s.scoring, { scorers: 3, max: 5 });
  assert.ok(s.runners.some((x) => !x.isPlayer), 'the other teams are still there');
  assert.notEqual(raceCheck(s), raceCheck(f));
  // even teams of six score as usual, five and a displacer
  const e = buildMpRace({ ...TSETUP, field: 'people' }, people(12, Array.from({ length: 12 }, (_, i) => (i % 2 ? 'a' : 'b'))));
  assert.deepEqual(e.scoring, { scorers: 5, max: 7 }); assert.equal(e.teamNote, null);
  // the track: points for the first eight places
  const t = buildMpRace({ ...TSETUP, kind: 'track', place: 'hayward', ev: 1600, field: 'people' }, people(9, tms));
  t.simulateToEnd(0.25);
  const ts = teamStandings(t);
  assert.equal(ts.length, 3);
  const want = (id) => t.runners.filter((x) => x.teamId === id).reduce((a, x) => a + (TRACK_POINTS[x.place - 1] ?? 0), 0);
  for (const x of ts) assert.equal(x.score, want(x.teamId));
  assert.equal(ts.reduce((a, x) => a + x.score, 0), TRACK_POINTS.reduce((a, b) => a + b, 0));
  assert.ok(ts[0].score >= ts[1].score && ts[1].score >= ts[2].score);
  // with no teams made, the uniforms are the teams, as before
  const u = buildMpRace(SETUP, people(2, []).map((p, i) => ({ ...p, kit: i ? 'blue' : 'red' })));
  assert.deepEqual([...new Set(u.runners.filter((x) => x.isPlayer).map((x) => x.teamId))].sort(), ['k-blue', 'k-red']);
  assert.equal(hostTeam(TEAMS[0]).short, 'ALD');
});

test('the host\'s team editor: presets, their own, names, colors, patterns and how the guests see it', () => {
  let s = editTeams(SETUP, 'hs', { k: 'mode', on: true });
  assert.equal(s.teams.length, 2);
  s = editTeams(s, 'hs', { k: 'add', preset: 'green' });
  s = editTeams(s, 'hs', { k: 'add', preset: 'custom' });
  assert.equal(s.teams.length, 4); assert.equal(s.teams[3].name, 'Team 4');
  s = editTeams(s, 'hs', { k: 'name', id: s.teams[3].id, name: 'Night <Owls>' });
  s = editTeams(s, 'hs', { k: 'color', id: s.teams[3].id, i: 1, c: '#FF00AA' });
  s = editTeams(s, 'hs', { k: 'color', id: s.teams[3].id, i: 0, c: 'pink' });
  s = editTeams(s, 'hs', { k: 'style', id: s.teams[3].id, st: 'hoops' });
  assert.equal(s.teams[3].name, 'Night Owls'); assert.deepEqual(s.teams[3].c, ['#2a9d8f', '#ff00aa']); assert.equal(s.teams[3].st, 'hoops');
  for (let i = 0; i < 10; i++) s = editTeams(s, 'hs', { k: 'add', preset: 'custom' });
  assert.equal(s.teams.length, P.MAX_TEAMS);
  assert.deepEqual(P.cleanSetup(s, CHECKS).teams, s.teams, 'what the editor makes, the protocol keeps');
  assert.equal(teamsFact(s), 'Eight teams, filled to seven');
  assert.equal(teamsFact(editTeams(s, 'hs', { k: 'fill', on: false })), 'Eight teams, short teams as they are');
  assert.equal(teamsFact(SETUP), 'By uniform');
  let one = { ...SETUP, teams: [TEAMS[0]] };
  one = editTeams(one, 'hs', { k: 'del', id: 'a' });
  assert.equal(one.teams.length, 1, 'the last team stays');
  void people;
});
