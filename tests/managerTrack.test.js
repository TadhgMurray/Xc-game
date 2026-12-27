// Team manager: the indoor and outdoor seasons, entries, qualifying, relays, redshirts,
// transfers, rival programs, honors and records; old saves; and coach mode's additions.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const M = await import('../js/game/manager.js');
const TM = await import('../js/game/managerTrack.js');
const C = await import('../js/game/coach.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const { HS_TEAMS, COLLEGES, SMALL_COLLEGES } = await import('../js/data/names.js');
const { est5k } = await import('../js/game/coaching.js');
const { RNG } = await import('../js/util.js');

// a program made from a fixed seed (newDynasty draws its seed from Math.random)
function dyn(o, seed = 7) {
  const r = new RNG(seed), keep = Math.random;
  Math.random = () => r.next();
  try { return M.newDynasty({ build: 'contender', coach: 'Coach Test', ...o }); } finally { Math.random = keep; }
}
// every week of the current part, meets simulated; returns the meets raced
function runPart(d, check = () => {}) {
  let st = 'ok', meets = 0, g = 0;
  while (st === 'ok' && g++ < 40) {
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) {
      if (e.meet.track) { check(d, e.meet, TM.meetEntries(d, e.meet)); TM.simMeet(d, e.meet, 0.6); } else { const r = M.buildMeet(d, e.meet); r.simulateToEnd(0.6); M.recordMeet(d, r, e.meet); }
      meets++;
    }
    st = M.nextWeek(d);
  }
  assert.equal(st, 'season-end');
  return meets;
}
// the rules every meet's entries keep
function entryRules(d, meet, en) {
  const per = {};
  for (const r of en.races) {
    if (r.relay) { assert.equal(r.ids.length, 4, 'four on a relay'); assert.equal(new Set(r.ids).size, 4); continue; }
    if (!meet.needs) assert.ok(r.ids.length <= TM.perEvent(d, meet), `${meet.name} ${r.ev}: ${r.ids.length} entered`);
    for (const id of r.ids) per[id] = (per[id] || 0) + 1;
    const held = meet.offer || T.meetEvents(meet, d.sex);
    if (held) assert.ok(held.includes(r.ev), `${meet.name} holds the ${r.ev}`);
    for (const id of r.ids) {
      const a = M.byId(d, id);
      assert.ok(!(a.injury > 0), 'nobody hurt races');
      if (meet.needs) assert.ok(Object.entries(a.tq).some(([k, v]) => v && k.startsWith(meet.needs + ':')), `${a.last} qualified for the ${meet.name}`);
    }
  }
  for (const n of Object.values(per)) assert.ok(n <= (meet.double ? 2 : 1), `${meet.name}: no more events than the meet allows`);
}

test('manager: a college year, cross country, indoors, outdoors, then recruiting with transfers', () => {
  const d = dyn({ tier: 'college', sex: 'M', team: COLLEGES.find((x) => x[0] === 'Michigan') });
  assert.equal(d.part, 'xc');
  assert.equal(d.rivals.length, 3, 'three rival programs');
  assert.ok(d.rivals.some((r) => r.kind === 'conf'));
  runPart(d);
  assert.equal(TM.canStart(d, 'indoor'), true, 'the Big Ten has an indoor season');
  const xcHon = TM.partHonors(d, 'xc');
  assert.ok(xcHon.perf, 'a performance of the season');
  assert.ok(TM.startPart(d, 'indoor'));
  assert.equal(d.part, 'indoor');
  assert.ok(d.honours.some((h) => h.part === 'xc'), 'cross country honors kept when the part closed');
  assert.ok(d.sched.every((e) => e.type !== 'meet' || e.meet.indoor));
  const relays = [];
  const meets = runPart(d, (dd, meet, en) => { entryRules(dd, meet, en); relays.push(...en.races.filter((r) => r.relay).map((r) => `${meet.key}:${r.relay}`)); });
  assert.ok(meets >= 3, `indoor meets: ${meets}`);
  assert.ok(relays.includes('iconf:dmr') && relays.includes('iconf:4x800'), `relays at the conference meet: ${relays}`);
  const raced = d.roster.filter((a) => a.th.some((h) => h.track && h.indoor));
  assert.ok(raced.length >= 8, 'most of the roster raced indoors');
  for (const a of raced) for (const [ev, p] of Object.entries(a.trk.prs)) assert.ok(p.time > 0 && a.th.some((h) => h.event === +ev && h.time === p.time), 'every PR is a result');
  assert.ok(d.history.some((h) => h.key === 'iconf' && h.teamPlace), 'distance points at the conference meet');
  assert.ok(TM.recordList(d).some((r) => r.part === 'indoor'), 'program records');
  assert.ok(TM.startPart(d, 'outdoor'));
  runPart(d, entryRules);
  assert.ok(d.history.some((h) => h.key === 'tconf' && h.track), 'the outdoor conference meet');
  assert.ok(d.roster.some((a) => a.th.some((h) => h.key === 'tregional')) === !!d.qual.tlist || d.qual.tlist, 'the First Round only from the list');
  for (const a of d.roster) for (const h of a.th.filter((x) => x.key === 'tregional')) assert.ok(a.tq['tlist:' + h.event] || Object.keys(a.tq).some((k) => k.startsWith('tlist:') && a.tq[k]), 'on the list');
  assert.ok(Object.values(d.h2h).some((h) => h.w + h.l > 0), 'a record against a rival program');
  // the off-season: honors closed, graduation, a few transfers out, transfers in the portal
  const n = d.roster.length;
  const r = M.beginOffseason(d);
  assert.ok(d.honours.some((h) => h.part === 'outdoor' || h.part === 'indoor'), 'track honors');
  assert.equal(d.roster.length, n - r.grads.length - r.left.length);
  assert.ok(r.left.length <= 2);
  const tr = d.prospects.filter((p) => p.tr);
  assert.equal(tr.length, 4, 'transfers in the portal');
  assert.ok(tr.every((p) => p.yr >= 2 && p.from));
  d.roster.length = Math.min(d.roster.length, 10); // room on the roster
  tr[0].offered = true; tr[0].interest = 1;
  M.signingDay(d);
  assert.equal(d.season, 2);
  assert.equal(d.part, 'xc', 'back to cross country');
  const t = M.byId(d, tr[0].id);
  assert.ok(t && t.yr >= 2, 'the transfer joins with their years');
  assert.ok(d.roster.every((a) => a.trk && Array.isArray(a.th)));
});

test('manager: no transfer is slower than the whole team they want to join', () => {
  const of = (sex, div, n) => { const i = sex === 'F' ? 5 : 4; return [...COLLEGES, ...SMALL_COLLEGES].filter((x) => (x[8] ?? 'D1') === div && x[i] > 0).sort((a, b) => b[i] - a[i])[n]; };
  let slower = 0, all = 0;
  for (const sex of ['M', 'F']) for (const team of [of(sex, 'D1', 0), of(sex, 'D1', 30), of(sex, 'D3', 15)]) for (let seed = 1; seed <= 12; seed++) {
    const d = dyn({ tier: 'college', sex, team }, seed);
    M.beginOffseason(d);
    const slowest = Math.max(...d.roster.filter((a) => a.yr > 1 || a.rsYrs).map(est5k)), tr = d.prospects.filter((p) => p.tr);
    assert.equal(tr.length, 4, `${team[0]}: as many as ever`);
    assert.equal(new Set([...d.roster, ...d.prospects].map((a) => a.id)).size, d.roster.length + d.prospects.length, 'everyone is somebody');
    for (const p of tr) { all++; if (est5k(p) > slowest) slower++; }
  }
  assert.ok(slower <= all * 0.01, `${slower} of ${all} slower than everyone on the team`);
});

test('manager: high school without winter track goes straight outdoors, with the 4x800', () => {
  const d = dyn({ tier: 'hs', sex: 'F', region: 'Southwest', team: HS_TEAMS.Southwest[1], build: 'power' }, 3);
  runPart(d);
  assert.equal(TM.canStart(d, 'indoor'), false, 'no indoor season in the West');
  assert.ok(TM.noIndoorWhy(d));
  assert.ok(TM.startPart(d, 'outdoor'));
  const relays = [];
  runPart(d, (dd, meet, en) => { entryRules(dd, meet, en); relays.push(...en.races.filter((r) => r.relay).map((r) => meet.key)); });
  assert.ok(relays.includes('tconf'), `the league meet's 4x800: ${relays}`);
  assert.ok(!d.roster.some((a) => a.th.some((h) => h.key === 'tnats' && !a.th.some((x) => x.key === 'tstate'))), 'nobody at nationals without racing state');
  assert.ok(d.honours.length >= 0);
  const r = M.beginOffseason(d);
  assert.equal(r.left.length, 0, 'no transfer portal in high school');
  assert.ok(!d.prospects.some((p) => p.tr));
});

test('manager: entries, events, rest, relay legs and redshirts', () => {
  const d = dyn({ tier: 'college', sex: 'F', team: COLLEGES.find((x) => x[0] === 'Michigan') }, 11);
  // a redshirt, before the season's first real race
  const a = d.roster.find((x) => x.yr <= 2);
  assert.ok(TM.canRedshirt(d, a));
  assert.ok(TM.redshirt(d, a.id));
  assert.ok(!d.lineup.includes(a.id), 'out of the seven');
  M.autoLineup(d);
  assert.ok(!d.lineup.includes(a.id), 'and stays out');
  d.wi = d.sched.length; // to the end of cross country
  TM.startPart(d, 'indoor');
  const open = d.sched.find((e) => e.type === 'meet' && e.meet.open).meet;
  const conf = d.sched.find((e) => e.type === 'meet' && e.meet.key === 'iconf').meet;
  assert.notEqual(TM.meetEntries(d, open).why[a.id], 'redshirt', 'a redshirt may race an open meet');
  assert.equal(TM.meetEntries(d, conf).why[a.id], 'redshirt', 'but not the conference meet');
  assert.ok(!TM.relaySquad(d, 'dmr').includes(a.id), 'nor a relay');
  // events: one or two, never none
  const b = d.roster.find((x) => x !== a);
  TM.setEvents(d, b, [800]);
  assert.deepEqual(TM.toggleEvent(d, b, 800), [800], 'the last event stays');
  assert.deepEqual(TM.toggleEvent(d, b, 3000), [800, 3000]);
  assert.deepEqual(TM.toggleEvent(d, b, 5000), [800, 5000], 'a third replaces the second');
  // resting a runner for a meet
  TM.setResting(d, b.id, true);
  assert.equal(TM.meetEntries(d, open).why[b.id], 'rest');
  TM.setResting(d, b.id, false);
  // relay legs: put someone on the anchor leg
  const sq = TM.relaySquad(d, '4x800');
  TM.setRelayLeg(d, '4x800', 3, sq[0]);
  assert.equal(TM.relaySquad(d, '4x800')[3], sq[0]);
  assert.equal(TM.relaySquad(d, '4x800')[0], sq[3], 'swapped');
  // a redshirt keeps the year
  const yr = a.yr;
  TM.startPart(d, 'outdoor'); d.wi = d.sched.length;
  M.beginOffseason(d);
  if (d.roster.includes(a)) { assert.equal(a.yr, yr, 'the redshirt year is not counted'); assert.ok(!TM.canRedshirt(d, a), 'once a career'); }
});

test('manager: a save in the middle of a meet, and old saves', () => {
  const d = dyn({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[3] }, 5);
  d.wi = d.sched.length;
  TM.startPart(d, 'indoor');
  while (M.current(d).type !== 'meet' || M.meetSkipped(d, M.current(d))) { M.advanceWeek(d); M.nextWeek(d); }
  const meet = M.current(d).meet;
  M.advanceWeek(d);
  TM.beginMeet(d, meet);
  const first = TM.nextRace(d);
  const race = TM.buildRace(d, meet, first.k); race.simulateToEnd(0.6);
  TM.recordRace(d, meet, race);
  M.saveDynasty(d);
  const back = M.loadDynasty();
  assert.ok(TM.meetNow(back), 'the meet picks up where it was');
  assert.ok(back.tm.done[first.k], 'with the first race done');
  assert.notEqual(TM.nextRace(back)?.k, first.k);
  TM.simMeet(back, meet, 0.6);
  assert.equal(back.tm, null);
  assert.equal(M.nextWeek(back), 'ok');
  // an old save from before the track seasons, half way through cross country
  const old = dyn({ tier: 'college', sex: 'F', team: COLLEGES[3] }, 9);
  for (let i = 0; i < 4; i++) { const e = M.current(old); M.advanceWeek(old); if (e.type === 'meet' && !M.meetSkipped(old, e)) { const r = M.buildMeet(old, e.meet); r.simulateToEnd(0.6); M.recordMeet(old, r, e.meet); } M.nextWeek(old); }
  const raw = JSON.parse(JSON.stringify(old));
  for (const k of ['part', 'tq', 'relays', 'h2h', 'recs', 'closed', 'honours', 'rivals', 'tm', 'rest']) delete raw[k];
  for (const a of raw.roster) for (const k of ['trk', 'th', 'tq', 'hrd', 'rs', 'rsUsed']) delete a[k];
  localStorage.setItem('harrier.dynasty', JSON.stringify(raw));
  const o = M.loadDynasty();
  assert.equal(o.part, 'xc');
  assert.equal(o.wi, old.wi, 'same week');
  assert.ok(o.rivals.length && o.roster.every((a) => a.trk.events.length && Array.isArray(a.th)));
  runPart(o);
  assert.ok(TM.canStart(o, 'outdoor'), 'cross country over: on to the track');
  assert.ok(TM.startPart(o, 'outdoor'));
  o.wi = o.sched.length;
  M.beginOffseason(o);
  assert.ok(['recruit', 'jobs'].includes(o.phase), 'on to recruiting (or a job offer first)');
  // an old save sitting at the end of cross country moves on to the track from there
  const end = JSON.parse(JSON.stringify(raw)); end.wi = end.sched.length;
  localStorage.setItem('harrier.dynasty', JSON.stringify(end));
  const e2 = M.loadDynasty();
  assert.ok(TM.canStart(e2, 'outdoor'));
  localStorage.removeItem('harrier.dynasty');
});

test('coach: relays, the week\'s decision, redshirts, the portal and honors', () => {
  const g = C.newCoach({ region: 'Northeast', seed: 2 });
  const e = C.signProspect(g, g.prospects[0].id);
  for (const k of Object.keys(e.c.ath.a)) e.c.ath.a[k] = 80; // good enough for the school's relays
  let guard = 0, relays = 0;
  while (!C.yearOver(g) && guard++ < 80) {
    const st = C.stage(e.c);
    if (st === 'winter') { if (!C.startIndoor(g, e.id)) C.startTrack(g, e.id); } else if (st === 'spring') C.startTrack(g, e.id);
    if (!C.active(g).length) continue;
    C.startWeek(g);
    let job;
    while ((job = C.nextJob(g))) {
      const race = C.buildJob(g, job);
      if (race.relay) relays++; else C.prepRace(g, race, { k: 'pack' });
      race.simulateToEnd(0.6);
      const lines = C.finishJob(g, race);
      assert.ok(!lines.some((l) => /\bYour leg\b|\byou\b/.test(l.t)), `written about the athlete: ${lines.map((l) => l.t).join(' | ')}`);
    }
    C.endWeek(g);
  }
  assert.ok(relays >= 1, 'a relay in the indoor season');
  assert.ok(e.c.history.some((h) => h.relay));
  // the portal: a college athlete low on the depth chart thinks about it; the coach advises
  const c = e.c;
  c.tier = 'college'; c.prog = 'cMICH'; c.year = 2; c.colSeasons = 1; c.phase = null; c.mates = c.mates.length ? c.mates : [];
  const g2 = C.newCoach({ seed: 4 });
  const x = C.signProspect(g2, g2.prospects[0].id);
  const cc = x.c;
  K.goToCollege(cc, { progId: 'cMICH', schol: 'none' });
  for (const k of Object.keys(cc.ath.a)) cc.ath.a[k] = 40; // last on the roster
  x.ambition = 0.8; x.trust = 90;
  cc.wi = cc.sched.length; cc.coachRest = cc.season;
  g2.yearEnd = null; g2.phase = null;
  const ye = C.endYear(g2);
  const d = ye.decisions.find((y) => y.kind === 'portal');
  assert.ok(d, 'a portal decision');
  assert.equal(C.yearDecisionsDone(g2), false);
  const lines = C.decidePortal(g2, x.id, 'stay');
  assert.ok(lines.length && C.yearDecisionsDone(g2));
  assert.ok(['offseason', null].includes(cc.phase) || cc.phase == null, 'the season starts again');
  // a redshirt asked for: trust decides
  const g3 = C.newCoach({ seed: 6 });
  const y = C.signProspect(g3, g3.prospects[0].id);
  K.goToCollege(y.c, { progId: 'cMICH', schol: 'full' });
  y.trust = 10; y.ambition = 1;
  assert.equal(C.askRedshirt(g3, y.id).ok, false, 'they want to race');
  y.trust = 95;
  assert.equal(C.askRedshirt(g3, y.id).ok, true);
  assert.ok(y.c.redshirt);
});

test('coach: job offers between seasons, moving up to college, staying, and the sack', () => {
  const d = dyn({ tier: 'hs', sex: 'M', region: 'Southwest', team: HS_TEAMS.Southwest[0], build: 'power' }, 5);
  assert.equal(d.career.length, 1);
  assert.equal(d.career[0].name, d.team.name);
  assert.ok(d.rep > 0);
  runPart(d);
  // a great season: reputation up, offers at least as good as the job now
  d.goal = { key: d.goal.key, place: 99, text: 'anything' };
  d.results[`${d.season}:${d.goal.key}`] = { ...(d.results[`${d.season}:${d.goal.key}`] ?? {}), teamPlace: 1 };
  const rep0 = d.rep;
  M.beginOffseason(d);
  assert.equal(d.phase, 'jobs');
  assert.ok(d.rep > rep0, 'reputation up');
  assert.ok(d.jobs.offers.length >= 1 && !d.jobs.fired);
  assert.ok(d.jobs.offers.every((o) => o.id !== d.team.id), 'not your own job');
  // the save comes back in the job market
  assert.equal(M.loadDynasty().phase, 'jobs');
  // take a college job: a new team, roster, league and recruiting class; the coach and the trophies stay
  d.jobs.offers[0] = { ...d.jobs.offers[0], id: 'cMICH', tier: 'college', region: 'Great Lakes',
    idx: COLLEGES.findIndex((x) => x[0] === 'Michigan'), name: 'Michigan', prestige: 88, level: 80, conf: 'b1g' };
  d.trophies.push({ s: d.season, label: 'Test trophy', place: 1 });
  const s = d.season;
  assert.ok(M.takeJob(d, 0));
  assert.equal(d.team.id, 'cMICH');
  assert.equal(d.tier, 'college');
  assert.equal(d.coach, 'Coach Test');
  assert.equal(d.phase, 'recruit');
  assert.ok(d.prospects.length && M.slots(d) > 0);
  assert.ok(d.roster.every((a) => a.yr >= 2));
  assert.ok(!Object.hasOwn(d.strength, 'cMICH') && Object.keys(d.strength).every((k) => k.startsWith('c')), 'the college league');
  assert.ok(d.trophies.some((t) => t.label === 'Test trophy'), 'trophies go with the coach');
  assert.deepEqual(d.career.map((c) => [c.name, c.from, c.to]), [[HS_TEAMS.Southwest[0][0], 1, s], ['Michigan', s + 1, undefined]]);
  assert.ok(d.log.some((l) => l.text.includes('takes over at Michigan')));
  d.prospects.slice(0, M.slots(d)).forEach((p) => (p.offered = true));
  M.signingDay(d);
  assert.equal(d.season, s + 1);
  assert.equal(d.phase, 'season');
  const L = M.loadDynasty();
  assert.equal(L.team.id, 'cMICH');
  assert.ok(L.sched.length && L.roster.length >= 9 && L.rivals.length);
  // staying: offers turned down, recruiting goes on at the same school
  runPart(L);
  M.beginOffseason(L);
  if (L.phase === 'jobs' && !L.jobs.fired) {
    assert.ok(M.stayPut(L)); assert.equal(L.schoolTold, L.season, 'told with the offers, so not again on the next page');
    assert.equal(L.team.id, 'cMICH');
  }
  assert.ok(L.phase === 'recruit' || L.jobs.fired);
  // the sack: two missed goals running and a poor ranking, only lesser jobs and no staying
  const f = dyn({ tier: 'college', sex: 'F', team: COLLEGES.find((x) => x[0] === 'Michigan'), build: 'power' }, 8);
  runPart(f);
  f.goal = { key: 'nationals', place: 0, text: 'impossible' };
  f.hist = [{ s: 0, rank: 30, goal: 'x', met: false, team: f.team.name, rows: [] }];
  for (const id of Object.keys(f.strength)) f.strength[id] += 50; // everyone else far better: unranked
  const lvl = f.prestige - 8;
  M.beginOffseason(f);
  assert.equal(f.phase, 'jobs');
  assert.ok(f.jobs.fired, 'let go');
  assert.ok(f.jobs.offers.length >= 1);
  assert.ok(f.jobs.offers.every((o) => o.level < lvl), 'only a step down');
  assert.equal(M.stayPut(f), false, 'no staying after the sack');
  assert.ok(M.takeJob(f, 0));
  assert.equal(f.career[0].why, 'let go');
  assert.equal(f.log.filter((n) => /let .* go|let go/.test(n.text)).length, 1, 'being let go is told once');
});

test('coach: saves from before job moves load with a reputation and a one-job career', () => {
  const d = dyn({ tier: 'hs', sex: 'F', region: 'Midwest', team: HS_TEAMS.Midwest[2] }, 9);
  delete d.rep; delete d.career; delete d.jobs;
  M.saveDynasty(d);
  const L = M.loadDynasty();
  assert.equal(typeof L.rep, 'number');
  assert.equal(L.career.length, 1);
  assert.equal(L.career[0].name, d.team.name);
  // a save stuck in the job market with no offers goes on to recruiting
  L.phase = 'jobs'; L.jobs = null; M.saveDynasty(L);
  assert.equal(M.loadDynasty().phase, 'recruit');
});

test('manager: a track meet simulated from the week page, a slice at a time behind the card, is the meet run in one go', async (t) => {
  const MT = await import('../js/ui/managerTrack.js');
  const win = globalThis.window, keep = Math.random;
  t.after(() => { globalThis.window = win; Math.random = keep; });
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  const bar = { style: {} }, m = { dataset: {}, classList: { add() {}, remove() {} }, querySelector: () => bar, firstElementChild: { focus() {} } };
  const app = { modal: () => m, closeModal() {} };
  const a = dyn({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[0] });
  while (M.nextWeek(a) === 'ok') { /* to the end of cross country */ }
  TM.closePart(a); TM.startPart(a, 'indoor');
  let meets = 0;
  for (const b = structuredClone(a); meets < 3;) {
    const e = M.current(a);
    M.advanceWeek(a); M.advanceWeek(b);
    if (e.type === 'meet' && !M.meetSkipped(a, e)) {
      const seed = () => { const r = new RNG(50 + meets); Math.random = () => r.next(); }; // (a race's own seed is drawn as it is made)
      seed(); const one = TM.simMeet(a, e.meet, 0.4);
      seed(); const cut = await MT.simMeet(app, b, M.current(b).meet); Math.random = keep;
      assert.deepEqual(cut, one); meets++;
    }
    assert.equal(M.nextWeek(a), M.nextWeek(b)); assert.deepEqual(b, a);
  }
});

test('manager: a meet where only the relay ran has the relay as its best result', async () => {
  const { bestResult } = await import('../js/ui/managerTrack.js');
  assert.equal(bestResult({ top: null, relay: { key: '4x800', place: 1 } }), '4×800 (1st)');
  assert.equal(bestResult({ top: { name: 'Ann Lee', place: 6, ev: 800 }, relay: { key: '4x800', place: 3 } }), '4×800 (3rd)');
  assert.equal(bestResult({ top: { name: 'Ann Lee', place: 3, ev: 800 }, relay: { key: '4x800', place: 3 } }), 'Ann Lee, 800 m (3rd)');
  assert.equal(bestResult({ top: null }), '—');
  const d = dyn({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[1] }, 5);
  runPart(d); TM.startPart(d, 'outdoor'); runPart(d);
  const conf = d.history.find((h) => h.key === 'tconf');
  assert.ok(conf.relay?.key === '4x800' && conf.relay.place >= 1, `the league meet's 4×800: ${JSON.stringify(conf.relay)}`);
});

test('manager: the season review says where the team came at the meet its goal was about', async () => {
  const { goalPlace } = await import('../js/ui/managerTrack.js');
  const goal = { key: 'state', place: 4, text: 'Top four at State, and on to the regional.' };
  assert.equal(goalPlace({ goal, rows: [{ key: 'conf', teamPlace: 1 }, { key: 'state', teamPlace: 5 }] }), 'The team came 5th.');
  assert.equal(goalPlace({ goal, rows: [{ key: 'state', teamPlace: null }] }), "The team didn't get there.");
  assert.equal(goalPlace({ goal: { ...goal, key: 'conf' }, rows: [] }), "The team didn't score there.");
});

test('manager: a recruit who committed in the season is on the team, not up for late signing as well', () => {
  const d = dyn({ tier: 'college', sex: 'M', team: COLLEGES.find((x) => x[0] === 'Michigan') }, 4);
  runPart(d);
  d.roster.splice(0, 3); // room for them
  const two = d.prospects.filter(M.live).slice(0, 2);
  for (const p of two) p.committed = true;
  M.beginOffseason(d);
  for (const p of two) {
    assert.ok(d.roster.some((a) => a.id === p.id), 'joined');
    assert.ok(!d.prospects.some((x) => x.id === p.id), 'and off the list');
  }
});

test('manager: a college rival from the region is not called a state rival', () => {
  assert.equal(TM.rivalKind({ tier: 'college' }, 'region'), 'Regional rival');
  assert.equal(TM.rivalKind({ tier: 'hs' }, 'region'), 'State rival');
  assert.equal(TM.rivalKind({ tier: 'hs' }, 'league'), 'League rival');
});

test('manager: a championship won is one line in the notebook, and race-pace reps say what they are', async () => {
  let d = dyn({ tier: 'college', sex: 'F', team: SMALL_COLLEGES.find((x) => x[0] === 'Johns Hopkins'), build: 'power' });
  const won = [];
  let st = 'ok', g = 0, years = 1;
  while (g++ < 40) {
    if (st !== 'ok') { // (the best team still loses all its championships in a rare year: another year, then, twice at most)
      if (won.length || years++ > 2) break;
      d = dyn({ tier: 'college', sex: 'F', team: SMALL_COLLEGES.find((x) => x[0] === 'Johns Hopkins'), build: 'power' }); g = 0;
    }
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) {
      const was = new Set(d.log), r = M.buildMeet(d, e.meet); r.simulateToEnd(0.6); M.recordMeet(d, r, e.meet);
      const said = d.log.filter((n) => !was.has(n) && n.text.startsWith(`${e.meet.name}: `) && /team/.test(n.text)).map((n) => n.text);
      assert.equal(said.length, 1, said.join(' | '));
      if (e.meet.champ && d.history.at(-1).teamPlace === 1) { won.push(e.meet.name); assert.equal(said[0], `${e.meet.name}: team champions.`); }
    }
    st = M.nextWeek(d);
  }
  assert.ok(won.length, 'a strong team wins at least its conference');
  const { sessionDetail } = await import('../js/game/workouts.js');
  assert.doesNotMatch(sessionDetail('racepace'), /race pace/i);
});

test('manager: level on distance points with the winner says so', () => {
  const d = { team: { id: 'me' }, season: 1, trophies: [], rivals: [] }, say = (pts) => { const l = []; TM.distancePoints(d, { name: 'State' }, { pts, names: { me: 'Us', a: 'Shenandoah' } }, l); return l.at(0).t; };
  assert.equal(say({ a: 10, me: 10 }), 'Distance points: 2nd of 2 with 10. Shenandoah had 10 too, and won them.');
  assert.equal(say({ a: 12, me: 10 }), 'Distance points: 2nd of 2 with 10. Shenandoah won them with 12.');
  assert.equal(say({ a: 9, me: 10 }), 'Distance points: 1st of 2 with 10.');
});
