// Team careers with track seasons, rivals and redshirts (js/game/teamCareer.js): a season on the
// team's calendar through cross country, indoor and outdoor track, one sheet per event raced the
// same by every member, relays with members on their legs, rivals in the team's races, a
// redshirt who still turns pro with the team, and teams and rows from an older game.
import test from 'node:test';
import assert from 'node:assert/strict';

const TC = await import('../js/game/teamCareer.js');
const K = await import('../js/game/career.js');
const CR = await import('../js/game/careerRelay.js');
const { RNG } = await import('../js/util.js');
const { raceCheck } = await import('../js/ui/quickMulti.js');

// the same seasons every time (a career's own draws come from Math.random)
const draw = new RNG(5);
Math.random = () => draw.next();
const H = 3600e3;
const T0 = Date.UTC(2026, 0, 5, 9);
const wire = (x) => JSON.parse(JSON.stringify(x));
const { cleanPast } = await import('../js/game/teamPast.js');
const runner = (first, sex, talent = 'prospect') => ({ first, last: 'Test', sex, talent, archetype: 'balanced', tactic: 'pack' });

function makeTeam({ track = true, people = [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F'], ['uc', 'Cal', 'M']], region = 'Northeast' } = {}) {
  const def = TC.newTeamDef({ code: 'TRK234', name: 'Track Club', region, school: 1, rule: { kind: 'manual' }, seed: 7, now: T0, track });
  const Ts = people.map(([uid, first, sex]) => {
    const T = { code: def.code, uid, owner: 'ua', def: wire(def), c: TC.startCareer(def, runner(first, sex, 'phenom'), { uid, g: 0, now: T0 }), row: null, rows: {} };
    T.row = TC.newRow(T, { now: T0 });
    return T;
  });
  const share = () => { for (const T of Ts) T.rows = Object.fromEntries(Ts.filter((o) => o !== T).map((o) => [o.uid, TC.cleanRow(wire(o.row), def.code)])); };
  share();
  return { def, Ts, share };
}
// Catch a member up, running (simulating) any race the team still needs, then set the open week.
function play(T, Ts, share, now, { setIt = true } = {}) {
  for (let n = 0; n < 40; n++) {
    const st = TC.teamState(T, now);
    const r = TC.catchUp(T.c, st.def, { g: st.clk.g, sheets: st.sheets, rows: st.rows, uid: T.uid, now });
    if (!r.need) {
      if (setIt && !T.c.over && TC.careerStep(T.c) === st.clk.g) { assert.ok(TC.setWeek(T.c, st.clk.g)); TC.noteSet(T, st.clk.g, now); }
      return r;
    }
    const inp = TC.newInputs(st.def, st.rows, r.need.g, r.need.div, { ev: r.need.ev, by: T.uid, now, sheets: st.sheets });
    assert.ok(inp, 'the race the team needs can be made');
    const sheet = TC.sheetFrom(st.def, inp, TC.simulate(st.def, inp));
    assert.ok(sheet, 'and run');
    TC.addSheet(T, sheet); share();
  }
  throw new Error('stuck');
}
// everyone plays the open week, then the creator moves it on
function week(m, now) {
  const g = TC.teamState(m.Ts[0], now).clk.g;
  for (const T of m.Ts) play(T, m.Ts, m.share, now);
  m.share();
  if (TC.teamState(m.Ts[0], now).clk.g === g) { TC.goNow(m.Ts[0], g, now); m.share(); }
  for (const T of m.Ts) T.def = TC.defOf(T);
  return g;
}

test('team careers with track: one calendar for everyone, cross country then indoor then outdoor', () => {
  const m = makeTeam();
  const def = m.def;
  assert.deepEqual(TC.partsOf(def, 1), ['xc', 'indoor', 'outdoor']);
  assert.deepEqual(TC.partsOf(TC.newTeamDef({ ...def, track: false, code: 'XCX234' }), 1), ['xc']);
  // a team made without track keeps the old calendar (steps line up with an older game's)
  const xc = TC.newTeamDef({ code: 'OLD234', name: 'Old', region: 'Northeast', school: 0, rule: { kind: 'manual' }, seed: 3, now: T0 });
  assert.equal(TC.stepOf(2, 0, 'xc', xc), TC.stepOf(2, 0));
  const pos = TC.stepPos(def, TC.stepOf(1, 0, 'indoor', def));
  assert.deepEqual([pos.season, pos.wi, pos.part], [1, 0, 'indoor']);
  assert.equal(TC.stepOf(1, 3, 'outdoor', def), TC.stepOf(1, 0, 'outdoor', def) + 3);
  // a region with no high school indoor season goes straight to outdoor
  const west = TC.newTeamDef({ code: 'WST234', name: 'W', region: 'Southwest', school: 0, rule: { kind: 'manual' }, seed: 3, now: T0, track: true });
  assert.deepEqual(TC.partsOf(west, 1), ['xc', 'outdoor']);
});

test('team careers with track: each member runs their own events, one sheet per event, the same on every phone', () => {
  const m = makeTeam();
  const [A, B, C] = m.Ts;
  let now = T0;
  const end = TC.stepOf(2, 0, 'xc', m.def);
  const run = new Set(), out = new Set(); // the meets run, and those it was said nobody got to
  let trackSheets = 0, relays = 0; // eslint-disable-line prefer-const
  for (let g = 0; g < end; g++) {
    now += 2 * H;
    TC.keepSeasons(A, TC.teamState(A, now));
    assert.equal(week(m, now), g);
    const s = TC.teamState(A, now);
    for (const k of Object.keys(s.sheets)) run.add(k.split('|').slice(0, 2).join('|'));
    for (const x of TC.seasonResults(s.def, s.sheets, 1, s.rows)) for (const d of x.out) if (x.part !== 'xc') out.add(`${x.g}|${d}`);
  }
  for (const T of m.Ts) play(T, m.Ts, m.share, now += H, { setIt: false });
  m.share();
  const st = TC.teamState(A, now);
  for (const k of Object.keys(st.sheets)) run.add(k.split('|').slice(0, 2).join('|')); // (the last week's race is run on the way to the next season)
  for (const s of Object.values(st.sheets)) { if (s.ev != null) trackSheets++; if (CR.isRelayKey(s.ev)) relays++; }
  TC.keepSeasons(A, st);
  assert.ok(trackSheets >= 6, `track meets have a sheet per event (${trackSheets})`);
  for (const k of out) assert.ok(!run.has(k), `nobody at ${k}, and it was run`);
  for (const x of TC.seasonResults(st.def, {}, 1)) if (x.needs && x.part !== 'xc' && TC.meetAt(st.def, x.g, 'F')?.needs !== 'tlist') for (const d of ['hsG', 'hsB']) assert.ok(run.has(`${x.g}|${d}`) !== out.has(`${x.g}|${d}`), `${x.name}, ${d}: run, or nobody got there`);
  // everyone moved through the parts together and is in season 2's cross country
  for (const T of m.Ts) { assert.equal(T.c.season, 2); assert.equal(T.c.part, 'xc'); assert.equal(TC.careerStep(T.c), end); }
  // every race anyone ran is kept with the save, long after its sheet has gone from the rows
  const kept = A.past.find((x) => x.s === 1);
  for (const T of m.Ts) assert.deepEqual(kept.res.flatMap((r) => r[6].filter((q) => kept.who[q[0]][0] === T.uid).map((q) => q[2])).sort(), T.c.history.filter((h) => h.s === 1 && h.time).map((h) => Math.round(h.time * 100)).sort(), T.uid);
  assert.deepEqual(cleanPast(wire(A.past)), A.past); assert.ok(JSON.stringify(kept).length < 6000, 'a few kilobytes a season');
  // each member's history has their track races, and the times are the sheet's
  for (const T of [A, B, C]) {
    const tr = T.c.history.filter((h) => h.s === 1 && h.track && h.time && !h.relay);
    assert.ok(tr.length >= 3, `${T.c.ath.first} raced on the track (${tr.length})`);
    assert.ok(T.c.history.some((h) => h.s === 1 && h.indoor && h.time), 'indoors too');
    for (const h of tr) {
      const s = Object.values(st.sheets).find((x) => x.ev === h.event && x.meet === h.meet && x.m[T.uid]);
      if (!s) continue; // a sheet trimmed from the rows long ago
      assert.equal(h.place, s.m[T.uid][0]);
      assert.equal(Math.round(h.time * 100), s.m[T.uid][1]);
    }
  }
  // Ana and Bea ran some of the same races: they agree on who was ahead
  const both = Object.values(st.sheets).filter((s) => s.ev != null && !CR.isRelayKey(s.ev) && s.m.ua && s.m.ub);
  for (const s of both) {
    const ha = A.c.history.find((h) => h.meet === s.meet && h.event === s.ev), hb = B.c.history.find((h) => h.meet === s.meet && h.event === s.ev);
    if (ha && hb) assert.equal(ha.place < hb.place, s.m.ua[0] < s.m.ub[0]);
  }
  // a relay is run the same on every phone, from its sheet
  for (const s of Object.values(st.sheets).filter((x) => CR.isRelayKey(x.ev))) {
    const r1 = TC.raceFromSheet(st.def, s), r2 = TC.raceFromSheet(st.def, TC.cleanSheet(wire(s)));
    assert.deepEqual(r1.runners.map((r) => Math.round(r.time * 100)), s.t);
    assert.deepEqual(r2.runners.map((r) => r.place), s.p);
  }
  assert.ok(relays >= 1, 'relays with members on their legs');
  // the team page lists the track meets with each member's races
  const res = TC.seasonResults(st.def, st.sheets, 1);
  const tm = res.filter((x) => x.part !== 'xc');
  assert.ok(tm.length >= 4, 'track meets on the team page');
  assert.ok(tm.some((x) => Object.values(x.divs).some((d) => d.races?.length)));
});

test('team careers: rivals come with the runner, and the race is the same wherever it is built', () => {
  const m = makeTeam({ track: false, people: [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F']] });
  const [A] = m.Ts;
  // play on until Ana's rivals turn up at one of the team's meets
  let now = T0, found = null;
  for (let n = 0; n < 12 && !found; n++) {
    const g = week(m, (now += 2 * H));
    const st = TC.teamState(A, now);
    const ent = st.rows.ua.ents[g];
    if (ent?.rv?.length && TC.meetAt(st.def, g, 'F')) found = { g, ent, st };
  }
  assert.ok(found, 'a rival turned up at a meet');
  const { g, ent } = found;
  for (const T of m.Ts) play(T, m.Ts, m.share, (now += H), { setIt: false }); // the meet is run
  m.share();
  const st = TC.teamState(A, now);
  const sheet = Object.values(st.sheets).find((s) => s.g === g && s.div === 'hsG');
  const race = TC.raceFromSheet(st.def, sheet);
  for (const r of ent.rv) assert.ok(race.runners.some((x) => x.ath.id === r.id), 'the rival is in the race');
  // and in Ana's head to head
  assert.ok(ent.rv.some((r) => A.c.h2h?.[r.id]), 'the head to head counts it');
  const again = TC.buildTeamRace(st.def, TC.cleanInputs(wire(sheet)));
  assert.equal(raceCheck(again), raceCheck(TC.buildTeamRace(st.def, sheet)));
  // an entry without rivals (an older game) builds the race it always did
  const plain = TC.cleanEntry({ ...wire(TC.entryOf(A.c, 0)), rv: undefined });
  assert.equal(plain.rv, undefined);
});

test('team careers: a redshirt runs open meets unattached, sits out the rest, and still turns pro with the team', () => {
  const m = makeTeam({ track: false, people: [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F']] });
  const [A, B] = m.Ts;
  const def = m.def;
  // a college season: Bea redshirts
  const g0 = TC.stepOf(6, 0, 'xc', def);
  const sched = TC.teamSchedule(def, 6, 'F');
  const open = sched.findIndex((e) => e.type === 'meet' && e.meet.open);
  const shut = sched.findIndex((e) => e.type === 'meet' && !e.meet.open && !e.meet.needs);
  const ent = (rs) => ({ ...wire(TC.entryOf(A.c, 0)), tier: 'college', g: g0, ...(rs ? { rs: 1 } : {}) });
  const rows = {
    ua: TC.cleanRow({ v: 1, ver: 2, joined: T0, from: 0, owner: 'ua', ath: ent(false), ents: {}, set: {}, sheets: {} }, def.code),
    ub: TC.cleanRow({ v: 1, ver: 2, joined: T0, from: 0, owner: 'ua', ath: ent(true), ents: {}, set: {}, sheets: {} }, def.code),
  };
  assert.ok(open >= 0 && shut >= 0);
  {
    const ents = TC.raceEntries(def, rows, g0 + open, 'colW', {});
    assert.ok(ents.ub?.un, 'unattached at an open meet');
    const race = TC.buildTeamRace(def, { v: 1, g: g0 + open, div: 'colW', seed: 5, ents, players: [] });
    assert.equal(race.runners.find((r) => r.ath.tm === 'ub').teamId, 'open');
  }
  assert.ok(!TC.raceEntries(def, rows, g0 + shut, 'colW', {}).ub, 'out of the rest');
  // the summer after the fourth college season: the redshirt goes pro with everyone
  const c = B.c;
  Object.assign(c, { tier: 'college', season: 8, year: 4, colSeasons: 2, redshirt: true, rsUsed: true, wi: c.sched.length });
  TC.seasonBreak(c, def);
  assert.equal(c.tier, 'pro');
  void A;
});

test('team careers: rows and teams from an older game still load; track waits for everyone to have a newer game', () => {
  const m = makeTeam({ track: false, people: [['ua', 'Ana', 'F'], ['ub', 'Bea', 'F']] });
  const [A, B] = m.Ts;
  // an older row: no ver, an XC sheet keyed g|div
  const old = wire(B.row); delete old.ver;
  const cl = TC.cleanRow(old, m.def.code);
  assert.equal(cl.ver, 1);
  A.rows = { ub: cl };
  assert.deepEqual(TC.oldMembers(TC.rowsOf(A)), ['ub']);
  assert.ok(!TC.setTrack(A, true, 0), 'not while a member has an older game');
  A.rows = { ub: TC.cleanRow(wire(B.row), m.def.code) };
  assert.ok(!TC.setTrack(B, true, 0), 'only the creator');
  assert.ok(TC.setTrack(A, true, 0));
  assert.equal(A.def.tk.from, 2, 'from the next season');
  assert.deepEqual(TC.partsOf(A.def, 1), ['xc']);
  // a track sheet means nothing to an older game: it is a v2 sheet, which it drops
  const inp = { v: 2, g: 3, div: 'hsG', ev: 1600, seed: 1, ents: {}, players: [], live: false, at: 1, by: 'ua', t: [1, 2], p: [1, 2] };
  assert.ok(TC.cleanSheet(inp));
  assert.equal(TC.sheetKey(3, 'hsG', 1600), '3|hsG|1600');
  assert.equal(TC.sheetKey(3, 'hsG'), '3|hsG');
  assert.equal(TC.cleanSheet({ ...inp, ev: 1234 }), null);
  assert.equal(TC.cleanSheet({ ...inp, ev: 'dmr' }), null, 'a relay sheet needs its legs');
  // an older saved career (no calendar in c.mp) still finds its step
  const c = K.migrateCareer(wire(A.c));
  delete c.mp.cal;
  assert.equal(TC.careerStep(c), TC.careerStep(A.c));
});
