// Leagues: a friend's published athlete turns up in your career's meets, the results are kept,
// and the table counts each meeting once. Entries from the network are checked.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const G = await import('../js/game/league.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 41, ...o });

// the first cross country meet in the schedule, with the weeks before it played
function toFirstMeet(c) {
  for (let i = 0; i < 30; i++) {
    const e = K.current(c);
    if (e.type === 'meet' && !e.meet.track && !K.meetSkipped(c, e)) return e;
    K.advanceWeek(c); K.nextWeek(c);
  }
  throw new Error('no meet');
}

test('league: entries are checked, a friend is in the field, results and the table', () => {
  globalThis.localStorage.removeItem('harrier.leagues');
  const mine = make(), theirs = make({ first: 'Fran', last: 'Friend', school: HS_TEAMS.Southwest[1], seed: 42 });
  const e = G.entryFromCareer(theirs);
  // an entry survives the trip through JSON and the checks; bad ones are refused
  const clean = G.cleanEntry(JSON.parse(JSON.stringify(e)));
  assert.ok(clean && clean.first === 'Fran' && clean.team.id === theirs.team.id);
  assert.equal(G.cleanEntry({ ...e, a: { ...e.a, end: 'x' } }), null);
  assert.equal(G.cleanEntry({ ...e, team: { ...e.team, id: '<b>' } }), null);
  assert.equal(G.cleanEntry(null), null);
  const odd = G.cleanEntry({ ...e, first: '<img src=x onerror=1>', a: { ...e.a, end: 500 } });
  assert.ok(!/[<>]/.test(odd.first) && odd.a.end === 99, 'names stripped, ratings clamped');
  assert.equal(G.cleanCode('ab-c2'), null);
  assert.equal(G.cleanCode(' abc-23x '), 'ABC23X');

  // the league as this device has it cached
  G.addLeague('ABC234', 'Club night', 'me1');
  const s = G.loadLeagues();
  s.list[0].cache = G.cleanLeague({ name: 'Club night', members: ['me1', 'you2'], entries: { me1: G.entryFromCareer(mine), you2: e }, results: {} }, 'ABC234');
  G.saveLeagues(s);
  assert.deepEqual([...G.leagueFriends().keys()], ['you2'], 'only the other member is a friend');

  // a regional meet in the same region: the friend is in the field, once, raced by the computer
  const ev = toFirstMeet(mine);
  K.advanceWeek(mine);
  const race = K.buildMeet(mine, ev.meet);
  const id = G.leagueId('you2');
  const them = race.runners.filter((r) => r.ath.id === id);
  assert.equal(them.length, 1, 'the friend runs');
  assert.ok(!them[0].isPlayer && them[0].ath.league === 'you2');
  assert.equal(them[0].ath.a.end, clean.a.end, 'on their real ratings');
  // another sex or level is not at the meet
  assert.ok(!G.plausible(mine, ev.meet, { ...clean, sex: 'M' }));
  assert.ok(!G.plausible(mine, ev.meet, { ...clean, tier: 'college' }));

  race.simulateToEnd(0.25);
  K.recordMeet(mine, race, ev.meet);
  const L = G.loadLeagues().list[0];
  assert.equal(L.results.length, 1, 'one result against the friend');
  const r = L.results[0];
  assert.equal(r.vs, 'you2');
  assert.notEqual(r.me, r.th);

  // the table: both sides recorded the same meeting; it counts once
  const flip = { ...r, me: r.th, th: r.me, vs: 'me1' };
  const lg = G.cleanLeague({ name: 'x', members: ['me1', 'you2'], entries: {}, results: { me1: [r, r], you2: [flip] } }, 'ABC234');
  const t = G.leagueTable(lg);
  const win = r.me < r.th ? 'me1' : 'you2', lose = win === 'me1' ? 'you2' : 'me1';
  assert.equal(t.rows[0].uid, win);
  assert.deepEqual([t.rows[0].w, t.rows[0].l, t.rows[1].w, t.rows[1].l], [1, 0, 0, 1]);
  assert.equal(t.h2h[win][lose], 1);
  // when the two results differ: the one run first, whoever's it is, and both see that one; a live race before either
  const league = (me1, you2) => G.cleanLeague({ name: 'x', members: ['you2', 'me1'], entries: {}, results: { me1, you2 } }, 'ABC234');
  const own = { ...r, me: 2, th: 5, at: 200 }, first = { ...r, me: 4, th: 9, vs: 'me1', at: 100 }, live = { ...r, me: 3, th: 1, live: true, at: 300 };
  const two = league([own], [first]);
  assert.equal(G.leagueTable(two).h2h.you2.me1, 1); assert.equal(G.leagueTable(two).h2h.me1, undefined);
  assert.deepEqual(['me1', 'you2'].map((u) => G.resultsOf(two, u).map((x) => [x.vs, x.me, x.th, x.by])), [[['you2', 9, 4, 'you2']], [['me1', 4, 9, 'you2']]]);
  assert.equal(G.leagueTable(league([{ ...own, at: 50 }], [first])).h2h.me1.you2, 1);
  assert.deepEqual(G.resultsOf(league([own, live], [first]), 'you2').map((x) => [x.me, x.th, x.live]), [[1, 3, true]]);
  // a friend who has run the meet already: said before my own race there
  const at = { season: r.s }, was = { list: [{ code: 'ABC234', name: 'x', uid: 'me1', at: 0, results: [], cache: { ...league([], [first]), entries: { you2: clean } } }] };
  assert.deepEqual(G.alreadyIn(at, { key: r.k }, was).map((x) => [x.n, x.r.me, x.r.th]), [['Fran Friend', 9, 4]]);
  assert.equal(G.alreadyIn(at, { key: 'another' }, was).length, 0); assert.equal(G.alreadyIn({ season: r.s + 1 }, { key: r.k }, was).length, 0);
  // results from the network are checked too
  assert.equal(G.cleanLeague({ members: ['me1', 'bad uid!'], results: { me1: [{ vs: 'x', k: 'y', me: 3, th: 3 }] } }, 'ABC234').results.me1.length, 0);
  assert.deepEqual(G.cleanLeague({ members: ['me1', 'bad uid!'] }, 'ABC234').members, ['me1']);

  // a shared or coached career never takes league friends
  const add = []; mine.mp = 'x';
  assert.deepEqual(G.includeFriends(mine, ev.meet, add), []);
  delete mine.mp;
  globalThis.localStorage.removeItem('harrier.leagues');
});

test('a live league race is the same in the friend\'s game, step by step, so that it can go on there', async () => {
  const { packField, unpackField } = await import('../js/ui/leagueLive.js');
  const { raceChecksum } = await import('../js/net/protocol.js');
  for (const seed of [3, 11, 28]) {
    const c = make({ seed }), theirs = make({ first: 'Fran', last: 'Friend', school: HS_TEAMS.Southwest[1], seed: seed + 40 }), ev = toFirstMeet(c);
    K.advanceWeek(c);
    const gid = G.leagueId('you2');
    G.setLive('you2', G.entryFromCareer(theirs));
    let race; try { race = K.buildMeet(c, ev.meet, { players: [gid] }); } finally { G.setLive(null); }
    assert.ok(race.runners.some((r) => r.ath.id === gid));
    race.runners.find((r) => r.ath.id === 'me').csPen = 0.0123;
    const f = JSON.parse(JSON.stringify(packField(race, { hostUid: 'me1', guestUid: 'you2' })));
    const there = unpackField(f, { meUid: 'you2', course: ev.meet.course, div: race.divKey });
    assert.ok(there, 'it is taken');
    // the one who built it, back from a page loaded again, builds the same one from it; nobody else has it
    const o = { course: ev.meet.course, div: race.divKey }, again = unpackField(JSON.parse(JSON.stringify(f)), { meUid: 'me1', again: true, ...o });
    assert.deepEqual(again.humans.map((r) => r.ath.id).sort(), ['me', gid].sort()); assert.equal(again.runners.find((r) => r.ath.id === 'me').ath.last, race.runners.find((r) => r.ath.id === 'me').ath.last);
    assert.equal(unpackField(f, { meUid: 'me1', ...o }), null); assert.equal(unpackField(f, { meUid: 'who3', again: true, ...o }), null);
    for (const x of [race, there, again]) for (const r of x.humans ?? x.runners.filter((q) => q.isPlayer)) Object.assign(r.ctrl, { auto: true });
    for (let i = 0; i < 20000 && !race.done; i++) { race.step(0.1); there.step(0.1); again.step(0.1); assert.equal(raceChecksum(again), raceChecksum(race)); assert.equal(raceChecksum(there), raceChecksum(race), `seed ${seed}, at ${race.t}`); }
    assert.deepEqual(there.runners.map((r) => r.time), race.runners.map((r) => r.time));
  }
});

test('two devices, or leaving a league and coming back: no result is lost, and none counts twice', () => {
  const r = (k, at, me = 1) => ({ s: 1, w: 2, k, m: 'Meet', vs: 'you2', me, th: 5, d: 3, live: false, at });
  const a = [r('1|2', 100), r('1|3', 300)], b = [r('1|2', 100), r('1|4', 200, 9)];
  assert.deepEqual(G.mergeResults(a, b).map((x) => x.at), [100, 200, 300]);
  assert.deepEqual(G.mergeResults([], b), [b[0], b[1]], 'a device that has none keeps what is there');
  assert.equal(G.mergeResults(a, Array.from({ length: 130 }, (_, i) => r('2|' + i, 1000 + i))).length, 120);
});
