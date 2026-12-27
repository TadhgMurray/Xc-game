// Team careers (js/game/teamCareer.js): the team's clock, weeks set by each member, meets run on
// one device and recorded the same by everyone, a member who was away catching up, data from
// others cleaned, moving up to college together. Then where teams are kept (js/net/teamStore.js
// against a stand-in for the claude.ai page database, and the relay's account server) and a live
// race's inputs going from the host's game to a guest's.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TC = await import('../js/game/teamCareer.js');
const K = await import('../js/game/career.js');
const { raceCheck, CHECKS } = await import('../js/ui/quickMulti.js');
const { HostSession, GuestSession } = await import('../js/net/session.js');
const { KIT_KEYS } = await import('../js/game/multi.js');

const H = 3600e3;
const T0 = Date.UTC(2026, 0, 5, 9);
const runner = (first, sex) => ({ first, last: 'Test', sex, talent: 'prospect', archetype: 'balanced', tactic: 'pack' });
const wire = (x) => JSON.parse(JSON.stringify(x));
function makeTeam({ rule = { kind: 'daily', at: 20 * 60 }, people = [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F'], ['uc', 'Cal', 'M']] } = {}) {
  const def = TC.newTeamDef({ code: 'ABC234', name: 'Hill Harriers', region: 'Southwest', school: 2, rule, seed: 99, now: T0 });
  const Ts = people.map(([uid, first, sex]) => {
    const T = { code: def.code, uid, owner: 'ua', def: wire(def), c: TC.startCareer(def, runner(first, sex), { uid, g: 0, now: T0 }), row: null, rows: {} };
    T.row = TC.newRow(T, { now: T0 });
    return T;
  });
  // what each device reads back from the others: their rows, cleaned
  const share = () => { for (const T of Ts) T.rows = Object.fromEntries(Ts.filter((o) => o !== T).map((o) => [o.uid, TC.cleanRow(wire(o.row), def.code)])); };
  share();
  return { def, Ts, share };
}
// a member sets the open week (after catching their career up to it, as the team page does)
const set = (T, now) => {
  const s = TC.teamState(T, now);
  TC.catchUp(T.c, s.def, { g: s.clk.g, sheets: s.sheets, uid: T.uid, now });
  assert.ok(TC.setWeek(T.c, s.clk.g));
  TC.noteSet(T, s.clk.g, now);
};

test('team careers: the week moves on when everyone has set it, at the daily time, or when the creator says go', () => {
  const { Ts, share } = makeTeam();
  const [A, B, C] = Ts;
  let st = TC.teamState(A, T0 + H);
  assert.equal(st.clk.g, 0);
  assert.deepEqual(st.clk.waiting.sort(), ['ua', 'ub', 'uc']);
  // the deadline: 8 pm UTC, at least three hours after the week opened
  assert.equal(new Date(st.clk.due).getUTCHours(), 20);
  set(A, T0 + H); set(B, T0 + 2 * H); share();
  st = TC.teamState(C, T0 + 2 * H);
  assert.equal(st.clk.g, 0);
  assert.deepEqual(st.clk.set.sort(), ['ua', 'ub']);
  assert.deepEqual(st.clk.waiting, ['uc']);
  // the last one sets theirs: every device sees the next week open
  set(C, T0 + 3 * H); share();
  for (const T of Ts) assert.equal(TC.teamState(T, T0 + 3 * H).clk.g, 1);
  // nobody sets week 2: the daily time moves it on, and again a day later
  assert.equal(TC.teamState(A, T0 + 12 * H).clk.g, 2);
  assert.equal(TC.teamState(B, T0 + 36 * H).clk.g, 3);
  // a team that moves on when the creator says go waits for them
  const m = makeTeam({ rule: { kind: 'manual' } });
  set(m.Ts[0], T0 + H); m.share();
  assert.equal(TC.teamState(m.Ts[1], T0 + 100 * H).clk.g, 0);
  assert.ok(!TC.goNow(m.Ts[1], 0, T0 + 101 * H), 'only the creator');
  assert.ok(TC.goNow(m.Ts[0], 0, T0 + 101 * H)); m.share();
  m.Ts[1].def = TC.defOf(m.Ts[1]);
  assert.equal(TC.teamState(m.Ts[1], T0 + 102 * H).clk.g, 1);
});

test('team careers: a meet run on one device is recorded the same by every member; one who was away catches up', () => {
  const { Ts, share } = makeTeam();
  const [A, B, C] = Ts;
  let now = T0;
  // week 1 (training), then the opener: Ana and Bea set both weeks, Cal is away
  for (const T of [A, B, C]) set(T, now += H);
  share();
  for (const T of [A, B]) set(T, now += H);
  share();
  now += 20 * H; // 8 pm passes: Cal's week is set by the computer when he's back
  let st = TC.teamState(A, now);
  assert.equal(st.clk.g, 2);
  const upA = TC.catchUp(A.c, st.def, { g: st.clk.g, sheets: st.sheets, uid: A.uid, now });
  assert.deepEqual(upA.need && [upA.need.g, upA.need.div], [1, 'hsG']);
  // Ana's device runs the girls' race
  const inp = TC.newInputs(st.def, st.rows, 1, 'hsG', { by: A.uid, now, sheets: st.sheets });
  assert.deepEqual(Object.keys(inp.ents).sort(), ['ua', 'ub']);
  const race = TC.simulate(st.def, inp);
  const sheet = TC.sheetFrom(st.def, inp, race);
  assert.equal(sheet.of, race.runners.length);
  // run a slice at a time, as the race day page does (js/ui/teamLive.js simulateNow), it is the same race
  const cut = TC.computerRace(st.def, inp);
  for (const g = cut.endSteps(0.25); !g.next().done;);
  assert.deepEqual(TC.sheetFrom(st.def, inp, cut), sheet);
  assert.deepEqual(cut.runners.map((r) => [r.time, r.place, r.s, r.l]), race.runners.map((r) => [r.time, r.place, r.s, r.l]));
  assert.ok(sheet.m.ua && sheet.m.ub && sheet.tp >= 1);
  // the same inputs make the same race on any device
  assert.equal(raceCheck(TC.buildTeamRace(st.def, TC.cleanInputs(wire(inp)))), raceCheck(race));
  TC.addSheet(A, sheet); share();
  const hist = {};
  for (const T of [A, B]) {
    st = TC.teamState(T, now);
    const r = TC.catchUp(T.c, st.def, { g: st.clk.g, sheets: st.sheets, uid: T.uid, now });
    assert.equal(r.need, null);
    assert.equal(r.lines.length, 1);
    assert.ok(!r.lines[0].local, 'the sheet fits');
    hist[T.uid] = T.c.history.at(-1);
    TC.refreshRow(T);
  }
  for (const u of ['ua', 'ub']) {
    assert.equal(hist[u].place, sheet.m[u][0]);
    assert.equal(Math.round(hist[u].time * 100), sheet.m[u][1]);
    assert.equal(hist[u].teamPlace, sheet.tp);
    assert.equal(hist[u].teamScore, sheet.ts);
  }
  // Cal comes back: the computer sets his week, and his own race (the boys') still needs running
  share();
  st = TC.teamState(C, now);
  const r = TC.catchUp(C.c, st.def, { g: st.clk.g, sheets: st.sheets, uid: C.uid, now });
  assert.deepEqual(r.auto, [1]);
  assert.deepEqual(r.need && [r.need.g, r.need.div], [1, 'hsB']);
  // the team page: results and the season so far
  const res = TC.seasonResults(st.def, st.sheets, 1);
  assert.equal(res.find((x) => x.g === 1).divs.hsG.tp, sheet.tp);
  const table = TC.standings(st.def, st.sheets, st.rows, 1);
  assert.equal(table.find((x) => x.uid === 'ua').races, 1);
  assert.equal(table.find((x) => x.uid === 'uc').races, 0);
  const a = table.find((x) => x.uid === 'ua'), b = table.find((x) => x.uid === 'ub');
  assert.equal(a.w + b.w, 1, 'one of them finished ahead of the other');
});

test('team careers: a championship nobody got through to is known as soon as the round before is run', () => {
  const { Ts, share } = makeTeam(); set(Ts[0], T0 + H); share();
  const st = TC.teamState(Ts[0], T0 + 2 * H), rows = TC.seasonResults(st.def, {}, 1), need = rows.filter((x) => x.needs);
  assert.ok(need.length >= 2 && rows.every((x) => !x.out.length), 'not known before');
  const wk = (key) => rows.find((x) => TC.meetAt(st.def, x.g, 'F')?.key === key).g, first = wk(need[0].needs);
  const with_ = (q) => ({ [TC.sheetKey(first, 'hsG')]: { m: {}, q } });
  assert.ok(need.every((x) => TC.nobodyIn(st.def, with_({}), x.g, 'hsG')), 'nor the one after it');
  assert.ok(need.every((x) => !TC.nobodyIn(st.def, with_({}), x.g, 'hsB')), "the boys' isn't run yet");
  assert.ok(need.every((x) => !TC.nobodyIn(st.def, with_({ ua: 'team' }), x.g, 'hsG')));
  assert.equal(TC.nobodyIn(st.def, with_({}), first, 'hsG'), false);
});

test('team careers: data from other members is cleaned, and a result that does not fit is run again here', () => {
  assert.equal(TC.cleanRow(null, 'ABC234'), null);
  assert.equal(TC.cleanRow('x', 'ABC234'), null);
  const junk = TC.cleanRow({ joined: 'soon', from: -4, set: { 0: 'x', 1: 5, __proto__: 1 }, sheets: { bad: { v: 1 } }, ath: { first: '<b>' + 'x'.repeat(500), a: { end: 1e9 } }, team: { code: 'NOPE' } }, 'ABC234');
  assert.equal(junk.from, 0);
  assert.deepEqual(junk.set, { 1: 5 });
  assert.deepEqual(junk.sheets, {});
  assert.ok(!junk.team, 'a team for another code is dropped');
  assert.ok(!junk.ath || junk.ath.first.length <= 40);
  assert.equal(TC.cleanSheet({ v: 1, g: 1, div: 'nope', t: [1, 2], p: [1, 2] }), null);
  assert.equal(TC.cleanSheet({ v: 1, g: 1, div: 'hsG', t: [1], p: [1] }), null, 'too short');
  const s = TC.cleanSheet({ v: 1, g: 1, div: 'hsG', t: [1e12, -5, 'x'], p: [1, 2, 3], seed: 2 ** 40, m: { ua: [1, 2] }, q: { ua: 'gold' }, tp: 9999 });
  assert.deepEqual(s.t, [2e6, 0, 0]);
  assert.equal(s.seed, 2 ** 32 - 1);
  assert.deepEqual(s.m, {}, 'only members in the race');
  assert.equal(s.tp, 400);
  assert.equal(TC.cleanInputs({ v: 1, div: 'hsG', g: 'x' }), null);
  assert.equal(TC.cleanTeamCode(' abc-2o4 '), 'ABC204');
  assert.equal(TC.cleanTeamCode('ab'), null);

  // a host's sheet with Bea's runner much better than she is: her device runs the meet itself
  const { Ts, share } = makeTeam({ people: [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F']] });
  const [A, B] = Ts;
  let now = T0;
  for (const T of Ts) set(T, now += H);
  share();
  for (const T of Ts) set(T, now += H);
  share();
  const st = TC.teamState(A, now);
  const inp = TC.newInputs(st.def, st.rows, 1, 'hsG', { by: A.uid, now, sheets: st.sheets });
  inp.ents.ub = { ...inp.ents.ub, a: Object.fromEntries(Object.keys(inp.ents.ub.a).map((k) => [k, 99])) };
  const sheet = TC.sheetFrom(st.def, inp, TC.simulate(st.def, inp));
  assert.ok(!TC.sheetFits(B.c, sheet, B.uid));
  TC.addSheet(A, sheet); share();
  const sb = TC.teamState(B, now);
  // a step at a time (js/ui/runOut.js) it is the same meet; and with the page closed in the middle of it, begun again from the save
  const plain = (c) => { const { rivals, ...x } = wire(K.packCareer(K.migrateCareer(wire(K.packCareer(c))))); return [x, rivals.map((v) => ({ ...v, ath: { ...v.ath, id: '' } }))]; };
  const stepped = K.migrateCareer(wire(K.packCareer(B.c))), o = { g: sb.clk.g, sheets: sb.sheets, uid: B.uid, now };
  let n = 0, half = null; const it = TC.catchUpSteps(stepped, sb.def, o); let q = it.next();
  while (!q.done) { if (++n === 300) half = K.migrateCareer(wire(K.packCareer(stepped))); q = it.next(); }
  assert.ok(half && n > 600, `${n} steps`); assert.equal(half.history.length, 0);
  TC.catchUp(half, sb.def, o);
  const r = TC.catchUp(B.c, sb.def, o);
  assert.deepEqual(q.value.lines.map((x) => x.lines), r.lines.map((x) => x.lines));
  assert.deepEqual(plain(stepped), plain(B.c)); assert.deepEqual(plain(half), plain(B.c));
  assert.ok(r.lines[0].local);
  assert.ok(r.lines[0].lines.some((t) => /didn't match/.test(t)));
  assert.equal(B.c.history.length, 1);
});

test('team careers: a friend who joins later starts where the team is; the team goes to college together', () => {
  const def = TC.newTeamDef({ code: 'XYZ789', name: 'Late Club', region: 'Midwest', school: 1, rule: { kind: 'daily', at: 0 }, seed: 7, now: T0 });
  assert.ok(TC.canPickCollege(def, 0));
  const pick = TC.collegeChoices(def)[3];
  def.college = pick.id;
  const g = TC.stepOf(5, 0);
  assert.equal(TC.stepPos(def, g).tier, 'college');
  assert.ok(!TC.canPickCollege(def, g));
  const c = TC.startCareer(def, runner('Dee', 'F'), { uid: 'ud', g, now: T0 });
  assert.equal(TC.careerStep(c), g);
  assert.equal(c.season, 5);
  assert.equal(c.tier, 'college');
  assert.equal(c.team.name, TC.teamFor(def, 'college', 'F').name);
  assert.equal(c.history.length, 0, 'no meets made up for the weeks before');
  // the team's college meets are the same schedule for everyone in a division
  assert.deepEqual(TC.teamSchedule(def, 5, 'F').map((e) => e.type), c.sched.map((e) => e.type));
});

// --- where teams are kept ---------------------------------------------------------------------------------
const docs = new Map();
const segs = (p) => p.split('/');
function fakeDb() {
  const snap = (p) => ({ id: segs(p).pop(), exists: docs.has(p), data: () => (docs.has(p) ? structuredClone(docs.get(p)) : undefined) });
  const doc = (p) => {
    // the rules: teams/{self} is written only by its owner
    if (segs(p).length % 2) throw new TypeError('odd path for a doc: ' + p);
    return { id: segs(p).pop(), path: p, get: async () => snap(p), set: async (d) => { if (p.startsWith('teams/') && segs(p)[1] !== uid) throw { code: 'permission_denied' }; docs.set(p, structuredClone(d)); } };
  };
  const query = (c, filters = [], n = 1000) => ({
    where: (f, op, v) => { assert.equal(op, 'array-contains'); return query(c, [...filters, [f, v]], n); },
    limit: (k) => query(c, filters, k),
    get: async () => {
      const out = [...docs.keys()].filter((k) => k.startsWith(c + '/') && segs(k).length === 2).filter((k) => filters.every(([f, v]) => docs.get(k)[f]?.includes(v))).sort().slice(0, n).map(snap);
      return { docs: out, size: out.length, empty: !out.length };
    },
  });
  return { doc, collection: (c) => ({ ...query(c), path: c, doc: (id) => doc(c + '/' + id) }) };
}
let uid = 'u_ana';
const db = fakeDb();
const user = { id: async () => uid, profiles: async (ids) => Object.fromEntries([].concat(ids).map((id) => [id, { id, name: id.slice(2) }])) };

test('team careers on claude.ai: each member writes only their own document; the team is read by its code', async () => {
  const A = await import('../js/net/account.js');
  const TS = await import('../js/net/teamStore.js');
  const before = globalThis.window;
  // (the full run loads other pages' scripts meanwhile: without the listener one of them stops the run, and the rest never runs)
  globalThis.window = { addEventListener() {}, claude: { use: async (n) => (n === 'db' ? db : n === 'user' ? user : null) } };
  try {
    uid = 'u_ana'; A.resetBackend();
    const code = await TS.newTeamCode(() => 'TEAM22');
    assert.equal(code, 'TEAM22');
    await TS.putRow(code, { v: 1, from: 0, team: { code } });
    assert.deepEqual(docs.get('teams/u_ana').codes, ['TEAM22']);
    // another code, if this one is taken
    let k = 0;
    assert.equal(await TS.newTeamCode(() => (k++ ? 'TEAM33' : 'TEAM22')), 'TEAM33');
    uid = 'u_bea'; A.resetBackend();
    await assert.rejects(TS.joinTeam('NOTEAM'), /No team/);
    assert.ok(await TS.joinTeam('TEAM22'));
    await TS.putRow('TEAM22', { v: 1, from: 3 });
    const t = await TS.getTeam('TEAM22');
    assert.deepEqual(Object.keys(t.rows).sort(), ['u_ana', 'u_bea']);
    assert.equal(t.rows.u_bea.from, 3);
    assert.ok(t.rows.u_ana.team);
    // nobody can write another member's document
    await assert.rejects(db.doc('teams/u_ana').set({ codes: [] }));
    await TS.leaveTeam('TEAM22');
    assert.deepEqual(Object.keys((await TS.getTeam('TEAM22')).rows), ['u_ana']);
  } finally { globalThis.window = before; uid = 'u_ana'; A.resetBackend(); }
});

test('team careers on the relay: members only, one row each, only the creator\'s row holds the team', async () => {
  const { startRelay } = await import('../server/relay.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harrier-teams-'));
  const R = await startRelay({ port: 0, host: '127.0.0.1', data: dir, authPerMin: 50 });
  const base = `http://127.0.0.1:${R.port}/api/`;
  const call = async (method, p, body, token) => { const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  try {
    const tok = {};
    for (const u of ['ana', 'bea', 'cal']) tok[u] = (await call('POST', 'signup', { user: u, pass: 'long enough' })).body.token;
    const made = await call('POST', 'teams', {}, tok.ana);
    assert.equal(made.status, 201);
    const code = made.body.code;
    assert.match(code, /^[A-Z0-9]{6}$/);
    // a look before joining is allowed (the code is the key), and doesn't make you a member
    const look = await call('GET', `teams/${code}`, null, tok.bea);
    assert.equal(look.status, 200);
    assert.ok(!look.body.members.includes('u_bea') && look.body.members.length === 1, 'looking is not joining');
    assert.equal((await call('PUT', `teams/${code}/row`, { row: { v: 1 } }, tok.bea)).status, 403);
    assert.equal((await call('POST', 'teams/ZZZZZZ/join', {}, tok.bea)).status, 404);
    assert.equal((await call('POST', `teams/${code}/join`, {}, tok.bea)).status, 200);
    assert.equal((await call('PUT', `teams/${code}/row`, { row: { v: 1, team: { code } } }, tok.ana)).status, 200);
    assert.equal((await call('PUT', `teams/${code}/row`, { row: { v: 1, from: 2, team: { code, name: 'Mine now' } } }, tok.bea)).status, 200);
    assert.equal((await call('PUT', `teams/${code}/row`, { row: { big: 'x'.repeat(250 * 1024) } }, tok.bea)).status, 400);
    const t = (await call('GET', `teams/${code}`, null, tok.bea)).body;
    assert.equal(t.owner, Object.keys(t.rows).find((u) => t.rows[u].team));
    assert.equal(Object.keys(t.rows).length, 2);
    assert.ok(!Object.values(t.rows).find((r) => r.from === 2).team, 'only the creator\'s row keeps a team');
    assert.equal((await call('POST', `teams/${code}/leave`, {}, tok.bea)).status, 200);
    assert.equal(Object.keys((await call('GET', `teams/${code}`, null, tok.ana)).body.rows).length, 1);
  } finally { await R.close(); }
});

// --- a live race ----------------------------------------------------------------------------------------
function memRoom() {
  const chans = [];
  return () => {
    const hs = {};
    const ch = {
      up: true,
      emit: (topic, data) => { if (!ch.up) return; for (const o of chans) if (o !== ch && o.up) for (const fn of o.hs[topic] || []) fn(wire(data)); },
      on: (topic, fn) => (hs[topic] ||= []).push(fn), presence() {}, onPeers() {}, leave() { ch.up = false; }, hs,
    };
    chans.push(ch);
    return ch;
  };
}
test('team careers: the host sends the race in pieces and a guest builds the same race from them', () => {
  const { Ts, share } = makeTeam({ people: [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F']] });
  let now = T0;
  for (let i = 0; i < 2; i++) { for (const T of Ts) set(T, now += H); share(); }
  const st = TC.teamState(Ts[0], now);
  const inp = TC.newInputs(st.def, st.rows, 1, 'hsG', { by: 'ua', live: true, players: ['ua', 'ub'], now, sheets: st.sheets });
  const race = TC.buildTeamRace(st.def, inp);
  assert.equal(race.humans.length, 2);
  const room = memRoom(), base = { kits: KIT_KEYS, ok: CHECKS, now: () => now, manual: true, code: 'TRABC2341hsG' };
  const S = new HostSession(room(), { ...base, pid: 'host1', me: { name: 'Ana', prof: TC.memberId('ua') }, setup: { kind: 'xc', place: TC.meetAt(st.def, 1, 'F').course, div: 'hsG', ev: 0, field: 'inv', weather: 'live', seed: 1 } });
  const G = new GuestSession(room(), { ...base, pid: 'guest1', me: { name: 'Bea', prof: TC.memberId('ub') } });
  assert.equal(S.list().find((p) => p.pid === 'guest1').prof, TC.memberId('ub'));
  let got = null;
  TC.hearChunks(G, 'field', (m) => { got = TC.cleanInputs(m.inp); });
  // someone who isn't the host can't send a race
  TC.sendChunks(G, 'field', { v: 1, inp: { ...inp, seed: 5 } });
  assert.equal(got, null);
  // pad it out so it goes in several pieces
  TC.sendChunks(S, 'field', { v: 1, inp, pad: 'x'.repeat(30000) });
  assert.ok(got);
  assert.equal(raceCheck(TC.buildTeamRace(st.def, got)), raceCheck(race));
  S.close(); G.close();
});
