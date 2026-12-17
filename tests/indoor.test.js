// The winter indoor season: 200 m banked and flat ovals, the venues, times, relays on six
// lanes, and the career season where there is one. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { TRACKS, courseById, eventName } = await import('../js/data/courses.js');
const { ovalOf, OUTDOOR_OVAL, ovalSections, mapOval, ovalPoint, bendAmount, bankLift, turnCost } = await import('../js/data/oval.js');
const { INDOOR_TRACKS, INDOOR_EVENTS, localIndoor, MILE, TWO_MILE } = await import('../js/data/indoor.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, BASE_LEVEL, scoringFor } = await import('../js/game/fields.js');
const { makeRelayRace, relayTeamCount, lanesToOn, relayEventsFor } = await import('../js/sim/relay.js');
const { realRecord } = await import('../js/game/records.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const I = await import('../js/game/indoor.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { PROGRAMS } = await import('../js/game/programs.js');

const tierOf = (d) => (d.startsWith('hs') ? 'hs' : d.startsWith('col') ? 'college' : 'pro');
// the winner of a championship-strength field, averaged over a few seeds
function win(course, div, D, seeds = 4) {
  let sum = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const t = tierOf(div), f = makeField(new RNG(seed * 97 + D), { divKey: div, nTeams: t === 'hs' ? 14 : 16, perTeam: 1, level: BASE_LEVEL[t] + { hs: 17, college: 13, pro: 3 }[t] });
    const r = new Race({ course, divKey: div, distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor(t), raceDay: true, seed, wind: { speed: 0, to: 0 } });
    r.simulateToEnd(0.25);
    sum += r.results()[0].r.time;
  }
  return sum / seeds;
}

test('indoor: the 200 m ovals and the 400 m track', () => {
  // a course without oval data is the 400 m track the game has always raced
  assert.equal(ovalOf(courseById('hayward')), OUTDOOR_OVAL);
  assert.deepEqual(mapOval(OUTDOOR_OVAL), { k: 48.08 / 84.39, r: 20.96, cx0: 25.96, cx1: 74.04, cy: 50, bend: 115.61, str: 84.39, lap: 400 });
  assert.equal(TRACKS.filter((t) => !t.indoor).length, 11);
  for (const c of INDOOR_TRACKS) {
    const g = ovalOf(c);
    assert.ok(courseById(c.id) === c && c.track && c.indoor && c.lap === 200, c.id);
    assert.equal(g.lanes, 6);
    assert.ok(Math.abs(2 * g.str + 2 * g.bend - 200) < 1e-9, `${c.id}: the parts make a 200 m lap`);
    assert.ok(g.R > 19 && g.R < 22, `${c.id}: bend radius ${g.R.toFixed(1)} m`);
    assert.ok(g.bank >= 10, `${c.id} is banked`);
    const s = ovalSections(g);
    assert.equal(s[3][1], 200); assert.equal(c.s.length, 4);
    assert.ok(c.stands.every((x) => x[0] >= 0 && x[1] <= 200 && x[0] < x[1]));
  }
  // the World Athletics standard: 35.368 m straights and six 0.915 m lanes; Albuquerque's
  // lanes are 42 inches with 12-degree banking
  const arm = ovalOf(courseById('armory')), abq = ovalOf(courseById('abq'));
  assert.equal(arm.str, 35.368); assert.equal(arm.laneW, 0.915);
  assert.equal(abq.bank, 12); assert.ok(Math.abs(abq.laneW - 1.067) < 1e-9);
  // the bank rises out of the straights and is level along them
  assert.equal(bendAmount(arm, 30), 1); assert.equal(bendAmount(arm, 82), 0); assert.equal(bendAmount(arm, 190), 0);
  assert.equal(bankLift(arm, 82, 5), 0);
  assert.ok(Math.abs(bankLift(arm, 30, 5.49) - 5.49 * Math.tan(Math.PI / 18)) < 1e-6, 'a 10-degree bank lifts the outside lane about a meter');
  assert.equal(turnCost(OUTDOOR_OVAL, 30), 1, 'no turn cost on a 400 m track');
  const flat = localIndoor(courseById('armory'), { name: 'Fieldhouse' });
  assert.equal(ovalOf(flat).bank, 0);
  assert.ok(turnCost(ovalOf(flat), 30) > turnCost(arm, 30), 'a flat turn costs more than a banked one');
  // the map oval: the finish line at the end of the home straight, counterclockwise
  const ov = mapOval(arm), [x0, y0] = ovalPoint(ov, 0), [x1, y1] = ovalPoint(ov, arm.bend);
  assert.ok(Math.abs(x0 - ov.cx1) < 1e-9 && y0 > 50 && Math.abs(x1 - ov.cx1) < 1e-9 && y1 < 50);
});

test('indoor: a race on 200 m laps', () => {
  const course = courseById('armory');
  const f = makeField(new RNG(3), { divKey: 'proM', nTeams: 10, perTeam: 1, level: BASE_LEVEL.pro + 2 });
  const r = new Race({ course, divKey: 'proM', distance: 3000, entrants: f.entrants, teams: f.teams, scoring: scoringFor('pro'), raceDay: true, seed: 3 });
  assert.equal(r.track.lap, 200);
  assert.equal(r.splitAt.length, 15, '15 laps');
  assert.ok(r.splitAt.every((x, i) => Math.abs(x - 200 * (i + 1)) < 1e-6));
  assert.equal(r.wind.speed, 0, 'no wind indoors');
  // the plan is the oval itself: straight on the straights, the bend's radius on the bends
  const p = r.plan, g = ovalOf(course);
  assert.ok(Math.abs(p.K[Math.round(g.bend + g.str / 2)]) < 0.003, 'straight');
  assert.ok(Math.abs(p.K[Math.round(g.bend / 2)] - 1 / g.R) < 0.006, `bend curvature ${p.K[Math.round(g.bend / 2)]}`);
  r.simulateToEnd(0.25);
  assert.ok(r.done);
  // the mile: eight laps and 9 m, the first split after 209 m
  const m = new Race({ course, divKey: 'proM', distance: MILE, entrants: f.entrants, teams: f.teams, scoring: scoringFor('pro'), raceDay: true, seed: 4 });
  assert.equal(m.splitAt.length, 8);
  assert.ok(Math.abs(m.splitAt[0] - 209) < 1e-6);
  assert.equal(eventName(MILE), 'Mile'); assert.equal(eventName(TWO_MILE), '2 mile');
});

test('indoor: believable times; banked tracks are a little slower than outdoors, flat and high ones slower still', () => {
  const out = win(courseById('hayward'), 'proM', MILE), bu = win(courseById('bu'), 'proM', MILE);
  const flat = win(localIndoor(courseById('bu'), { name: 'Fieldhouse' }), 'proM', MILE);
  assert.ok(bu > 3 * 60 + 44 && bu < 3 * 60 + 58, `pro men's mile, banked: ${bu.toFixed(1)}`);
  assert.ok(bu / out > 1.002 && bu / out < 1.025, `banked vs outdoors: ${((bu / out - 1) * 100).toFixed(2)}%`);
  assert.ok(flat > bu, `flat ${flat.toFixed(1)} slower than banked ${bu.toFixed(1)}`);
  const col = win(courseById('tyson'), 'colM', 5000), high = win(courseById('abq'), 'colM', 5000);
  assert.ok(col > 13 * 60 + 30 && col < 14 * 60 + 25, `NCAA men's 5000 at Fayetteville: ${col.toFixed(1)}`);
  assert.ok(high / col > 1.008 && high / col < 1.035, `altitude: ${((high / col - 1) * 100).toFixed(2)}% slower over 5000`);
  const hs = win(courseById('tracknb'), 'hsG', TWO_MILE, 3);
  assert.ok(hs > 10 * 60 + 15 && hs < 11 * 60 + 15, `HS girls two mile: ${hs.toFixed(1)}`);
});

test('indoor: relays on six lanes', () => {
  const arm = courseById('armory');
  assert.equal(lanesToOn('4x400', arm), 200 + ovalOf(arm).bend, 'three turns in lanes');
  assert.equal(lanesToOn('4x800', arm), 0); assert.equal(lanesToOn('dmr', arm), 0);
  assert.equal(lanesToOn('4x400', courseById('hayward')), 515.6, 'outdoors unchanged');
  assert.equal(relayTeamCount('4x400', 'champ', arm), 6);
  assert.equal(relayTeamCount('4x400', 'champ', courseById('hayward')), 8);
  assert.deepEqual(relayEventsFor('college', arm), ['4x400', '4x800', 'dmr']);
  const r = makeRelayRace({ course: arm, divKey: 'colM', relay: '4x400', nTeams: 6, level: BASE_LEVEL.college + 6, seed: 2 });
  const G = r.geo();
  assert.equal(G.lanes, 6);
  assert.ok(G.st.every((s, j) => (j ? s > G.st[j - 1] : s === 0)), 'staggered: each lane out starts further round');
  assert.ok(new Set(r.runners.map((x) => x.relay.lane)).size === 6, 'one team per lane');
  r.simulateToEnd(0.15);
  assert.ok(r.done && r.results()[0].r.time > 175 && r.results()[0].r.time < 200, `NCAA men's 4x400 indoors: ${r.results()[0].r.time.toFixed(2)}`);
  const d = makeRelayRace({ course: arm, divKey: 'colW', relay: 'dmr', nTeams: 10, level: BASE_LEVEL.college + 6, seed: 5 });
  assert.equal(d.geo().lanes, 0, 'the DMR starts on a waterfall');
  d.simulateToEnd(0.15);
  assert.ok(d.done);
});

test('indoor: records at the venues are the real ones', () => {
  assert.equal(realRecord('armory', 'proM', MILE).t, 3 * 60 + 46.63);
  assert.equal(realRecord('bu', 'proM', 5000).t, 12 * 60 + 44.09);
  assert.ok(INDOOR_EVENTS.college.includes(5000) && INDOOR_EVENTS.hs.includes(MILE));
});

// --- the career -------------------------------------------------------------------------
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const boost = (c, d) => { for (const k of Object.keys(c.ath.a)) c.ath.a[k] = Math.min(99, c.ath.a[k] + d); };
function play(c) {
  let st = 'ok', meets = 0;
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) { T.simMeet(c, e.meet, 0.6); meets++; }
    st = K.nextWeek(c);
  }
  return { st, meets };
}

test('indoor: only some places have a winter season', () => {
  const ne = make(), west = make({ region: 'Southwest', school: HS_TEAMS.Southwest[0] }), mw = make({ region: 'Midwest', school: HS_TEAMS.Midwest[0] });
  for (const c of [ne, west, mw]) c.wi = c.sched.length;
  assert.ok(T.canStartIndoor(ne) && T.canStartIndoor(mw));
  assert.ok(!T.canStartIndoor(west), 'California schools take a winter break');
  assert.ok(T.canStartTrack(west), 'and go straight to outdoor track');
  assert.ok(!T.startIndoor(west, [MILE]));
  // college: by conference
  const col = make();
  const pac = PROGRAMS.find((p) => p.conf === 'pac12'), b1g = PROGRAMS.find((p) => p.conf === 'b1g');
  col.tier = 'college'; col.prog = pac.id; assert.ok(!I.hasIndoor(col));
  col.prog = b1g.id; assert.ok(I.hasIndoor(col));
  col.tier = 'pro'; assert.ok(I.hasIndoor(col), 'pros can always opt in');
});

test('indoor: a high school winter season, then outdoors', () => {
  const c = make();
  c.year = 3; boost(c, 14);
  c.wi = c.sched.length;
  assert.ok(T.startIndoor(c, [MILE, TWO_MILE]));
  assert.ok(T.inTrack(c) && T.isIndoorSeason(c));
  assert.deepEqual(T.seasonEvents(c), [MILE, TWO_MILE]);
  assert.ok(!T.canStartTrack(c) && !T.canStartIndoor(c), 'not while the indoor season runs');
  const meets = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  assert.ok(meets.every((m) => m.indoor && courseById(m.course)?.indoor && T.venueCourse(m).indoor), 'every meet is indoors');
  assert.ok(meets.some((m) => m.key === 'imillrose' && m.course === 'armory'), 'the Millrose high school mile');
  assert.ok(meets.some((m) => m.key === 'inbni' && m.course === 'tracknb' && m.needs === 'istate'), 'New Balance Nationals Indoor');
  assert.equal(T.venueCourse(meets[0]).oval.bank, 0, 'the opener is in a flat fieldhouse');
  // the Millrose high school mile is invitation only
  const mill = meets.find((m) => m.key === 'imillrose');
  assert.equal(T.trackEntry(c, mill, { injured: false }).why, 'notinvited');
  c.track.prs[1600] = { time: 258, s: 0, tier: 'hs' };
  assert.deepEqual(T.trackEntry(c, mill, { injured: false }).events, [MILE], 'a 4:18 1600 gets you in, for the mile');
  delete c.track.prs[1600];
  const { st, meets: raced } = play(c);
  assert.equal(st, 'season-end');
  assert.ok(raced >= 3);
  const rows = K.seasonSummary(c);
  assert.ok(rows.length >= raced && rows.every((h) => h.track && h.indoor && (h.relay ? ['4x800', 'dmr'].includes(h.event) : [MILE, TWO_MILE, 1600, 3200].includes(h.event))), 'the summary is the indoor season');
  assert.ok(rows.filter((h) => ['iopen', 'iconf', 'istate'].includes(h.key) && !h.relay).every((h) => [1600, 3200].includes(h.event)), 'meets near home run the 1600 and 3200');
  assert.ok(rows.filter((h) => h.key === 'imillrose').every((h) => h.event === MILE), 'Millrose is a mile');
  for (const h of rows) if (h.place && !h.relay) assert.ok(h.time > 230 && h.time < 760, JSON.stringify(h));
  const sb = T.seasonBest(c, MILE) || T.seasonBest(c, 1600); // the 1600 near home, the mile at nationals
  assert.ok(sb && sb.indoor && c.track.prs[sb.event]);
  // then the outdoor season, with its own events and season bests
  assert.ok(T.canStartTrack(c));
  assert.ok(T.startTrack(c, [1600]));
  assert.ok(!T.isIndoorSeason(c));
  assert.deepEqual(T.seasonEvents(c), [1600]);
  assert.equal(T.seasonBest(c, MILE), null, 'indoor marks are not outdoor season bests');
  assert.ok(c.sched.some((e) => e.meet?.key === 'tstate'));
  assert.equal(K.seasonSummary(c).length, 0, 'a fresh season summary');
  play(c);
  assert.equal(K.endSeason(c), 'next');
  assert.equal(c.part, 'xc');
  assert.ok(c.track.prs[sb.event] && c.track.prs[1600], 'PRs from both seasons carry over');
});

test('indoor: college list and the pros\' events', () => {
  const c = make();
  c.tier = 'college'; c.prog = PROGRAMS.find((p) => p.conf === 'sec').id; c.sex = 'M';
  c.wi = c.sched.length; c.part = 'xc'; c.phase = null;
  const sched = I.indoorSchedule(c), ncaa = sched.find((e) => e.meet?.key === 'incaa').meet;
  assert.equal(ncaa.course, 'tyson'); assert.equal(ncaa.needs, 'ilist');
  // the pros: the US championships run a 1500 and a 3000, Millrose a two mile
  c.tier = 'pro';
  const pro = I.indoorSchedule(c).filter((e) => e.type === 'meet').map((e) => e.meet);
  const usa = pro.find((m) => m.key === 'iusa'), mill = pro.find((m) => m.key === 'imillrose');
  assert.equal(usa.course, 'abq');
  assert.equal(I.offered(usa, MILE), 1500); assert.equal(I.offered(usa, 5000), 3000);
  assert.equal(I.offered(mill, 5000), TWO_MILE);
  assert.deepEqual(pro.map((m) => m.course), ['tracknb', 'armory', 'bu', 'abq']);
});

test('indoor: saves from before the indoor season still load', () => {
  const c = make();
  c.wi = c.sched.length;
  T.startTrack(c, [1600]);
  delete c.track.season; delete c.track.ievents;
  const t = T.ensureTrack(c);
  assert.equal(t.season, 'outdoor');
  assert.deepEqual(t.ievents, [MILE]);
  assert.ok(T.inTrack(c) && !T.isIndoorSeason(c));
  assert.deepEqual(T.seasonEvents(c), [1600]);
});

test('indoor: the form chart keeps indoor races off the outdoor weeks with the same numbers', async () => {
  const { formChart } = await import('../js/ui/careerPanels.js');
  const c = make({ seed: 3 });
  c.wi = c.sched.length;
  const week = () => { const e = K.current(c); K.advanceWeek(c); if (e.type === 'meet' && !K.meetSkipped(c, e)) T.simMeet(c, e.meet, 1); return K.nextWeek(c); };
  assert.ok(T.startIndoor(c, null));
  while (week() === 'ok');
  assert.ok(c.formHist.some((p) => p.i), 'indoor weeks are marked');
  assert.ok(T.startTrack(c, null));
  for (let i = 0; i < 2; i++) week(); // outdoor weeks 1 and 2: no races
  assert.ok(c.history.some((h) => h.indoor && h.place && h.week === 2), 'an indoor race in week 2');
  const titles = [...formChart(c).matchAll(/<title>([^<]*)<\/title>/g)].map((m) => m[1]);
  const indoorRaces = c.formHist.filter((p) => p.i && c.history.some((h) => h.indoor && h.place && h.s === p.s && h.week === p.w)).length;
  assert.equal(titles.length, indoorRaces, `one dot per race raced: ${titles}`);
});

test("indoor: outdoor week 1's workouts are only that week's, not indoor week 1's as well", async () => {
  const { workoutPanel } = await import('../js/ui/training.js');
  const c = make({ seed: 3 });
  c.wi = c.sched.length;
  const week = () => { const e = K.current(c); K.advanceWeek(c); if (e.type === 'meet' && !K.meetSkipped(c, e)) T.simMeet(c, e.meet, 1); return K.nextWeek(c); };
  assert.ok(T.startIndoor(c, null));
  while (week() === 'ok');
  assert.ok(T.startTrack(c, null));
  week();
  const lw = c.wk.last;
  assert.ok(lw.n > 0 && c.wk.log.filter((x) => x.s === lw.s && x.part === lw.part && x.w === lw.w).length > lw.n, 'indoor week 1 is still in the log');
  assert.equal((workoutPanel(c).match(/class="wo-feel"/g) ?? []).length, lw.n);
});
