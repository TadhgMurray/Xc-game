// Regions, divisions and schools: the Nike Cross Regionals regions (without New York), Division II, III
// and NAIA programs in recruiting and their own seasons, school attributes that move with success,
// college rosters that follow prestige, and saves from before all of it.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const R = await import('../js/game/recruiting.js');
const P = await import('../js/game/programs.js');
const S = await import('../js/game/schools.js');
const G = await import('../js/game/regions.js');
const HL = await import('../js/game/hsLeague.js');
const M = await import('../js/game/manager.js');
const TC = await import('../js/game/teamCareer.js');
const SH = await import('../js/game/mpCareer.js');
const { seasonSchedule, REGIONS } = await import('../js/game/schedule.js');
const { courseById } = await import('../js/data/courses.js');
const { HS_TEAMS, SMALL_COLLEGES } = await import('../js/data/names.js');
const { RNG } = await import('../js/util.js');

const DT = 0.6;
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Heartland', school: HS_TEAMS.Heartland[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
function playSeason(c) {
  let st = 'ok';
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) { const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT); K.recordMeet(c, r, e.meet); }
    st = K.nextWeek(c);
  }
  return st;
}

test('regions: the Nike Cross Regionals regions, without New York', () => {
  assert.deepEqual([...G.HS_REGIONS].sort(), ['California', 'Heartland', 'Midwest', 'Northeast', 'Northwest', 'South', 'Southeast', 'Southwest']);
  assert.deepEqual(Object.keys(HS_TEAMS).sort(), [...G.HS_REGIONS].sort(), 'a list of schools for each region');
  assert.deepEqual(Object.keys(REGIONS).sort(), [...G.HS_REGIONS].sort(), 'a calendar for each region');
  const seen = new Map();
  for (const [r, sts] of Object.entries(G.REGION_STATES)) for (const [code] of sts) {
    assert.ok(!seen.has(code), `${code} is in one region (${seen.get(code)} and ${r})`);
    seen.set(code, r);
  }
  assert.equal(seen.size, 50, 'the 49 states other than New York, and DC');
  assert.ok(!seen.has('NY'), 'no New York');
  for (const [code, r] of [['TX', 'South'], ['OK', 'South'], ['CO', 'Southwest'], ['AZ', 'Southwest'], ['MN', 'Heartland'], ['WI', 'Heartland'],
    ['MI', 'Midwest'], ['MO', 'Midwest'], ['PA', 'Northeast'], ['NJ', 'Northeast'], ['VA', 'Southeast'], ['KY', 'Southeast'], ['WA', 'Northwest'],
    ['HI', 'Northwest'], ['CA', 'California']]) assert.equal(seen.get(code), r, code);
  // every region: 20 named schools, unique names and short names, a full league, a season ending at Nationals
  const names = new Set(), shorts = new Set();
  for (const r of G.HS_REGIONS) {
    assert.equal(HS_TEAMS[r].length, 20, r);
    for (const t of HS_TEAMS[r]) { assert.ok(!names.has(t[0]) && !shorts.has(t[1]), t[0]); names.add(t[0]); shorts.add(t[1]); }
    const sched = seasonSchedule('hs', r, 1, { teamMode: true }).filter((e) => e.meet);
    for (const e of sched) assert.ok(courseById(e.meet.course), `${r}: ${e.meet.name} on a real course`);
    assert.ok(sched.some((e) => e.meet.key === 'regional') && sched.at(-1).meet.key === 'nationals', r);
    assert.ok(HL.schools().filter((s) => s.region === r).length >= 70, `${r} has a full league`);
    const adv = HL.stateAdvance(r);
    assert.ok(adv >= 2 && adv * G.REGION_STATES[r].length >= 16, `${r}: ${adv} a state on to the regional`);
  }
  assert.match(G.statesLine('South'), /Texas/);
});

test('regions: an old West is California or the Southwest', () => {
  assert.equal(G.hsRegion('West', 'Mesa Verde'), 'Southwest');
  assert.equal(G.hsRegion('West', 'Canyon Crest'), 'California');
  assert.equal(G.hsRegion('West'), 'California');
  assert.equal(G.hsRegion('Midwest'), 'Midwest');
  assert.equal(G.hsRegion('Mountain'), null);
  // a team career saved a school as an index into the old West's list
  for (let i = 0; i < 20; i++) {
    const m = G.migrateHsSchool('West', i);
    assert.ok(m && HS_TEAMS[m.region][m.idx], `old West #${i}`);
  }
  const m = G.migrateHsSchool('West', 2); // Sierra Vista
  assert.equal(HS_TEAMS[m.region][m.idx][0], 'Sierra Vista');
  assert.equal(m.region, 'Southwest');
});

test('divisions: Division II, III and NAIA programs, each with its own season', () => {
  const by = (d) => P.PROGRAMS.filter((p) => p.div === d).length;
  assert.ok(by('D2') >= 20 && by('D3') >= 20 && by('NAIA') >= 10, `D2 ${by('D2')}, D3 ${by('D3')}, NAIA ${by('NAIA')}`);
  assert.ok(SMALL_COLLEGES.length <= by('D2') + by('D3') + by('NAIA') + 1);
  assert.equal(P.programsFor('M').every((p) => p.div === 'D1'), true, 'Division I unless asked');
  for (const p of P.PROGRAMS) {
    assert.ok(P.CONFERENCES[p.conf], `${p.name}: conference`);
    assert.ok(p.acad >= 1 && p.acad <= 99 && p.life >= 1 && p.life <= 99, `${p.name}: academics and campus life`);
    assert.ok(p.facilities >= 1 && p.facilities <= 3, `${p.name}: facilities`);
    if (p.div !== 'D1') assert.ok(P.confMembers(p, null).every((id) => P.programById(id).div === p.div), `${p.name}: a conference in its own division`);
  }
  for (const short of ['ADST', 'MIDD', 'WMS']) {
    const p = P.programById('c' + short);
    const sched = seasonSchedule('college', p.region, 1, {}).length; // (Division I's)
    assert.ok(sched > 0);
  }
  // a Division II career: its conference, its regional and the Division II championship, against Division II teams
  const c = make({ talent: 'phenom' });
  c.year = 4; c.wi = c.sched.length; K.endSeason(c);
  K.goToCollege(c, { progId: 'cGVSU', schol: 'partial' });
  assert.equal(P.divOf(K.program(c)), 'D2');
  const champ = c.sched.find((e) => e.meet?.key === 'nationals');
  assert.equal(champ.meet.name, 'NCAA Division II Championships');
  assert.ok(c.sched.some((e) => /Division II .*Regional/.test(e.meet?.name ?? '')), 'a Division II regional');
  const e = c.sched.find((x) => x.meet?.key === 'conf');
  const race = K.buildMeet(c, e.meet);
  const teams = new Set(race.runners.map((r) => r.teamId).filter((id) => id && id !== c.team.id));
  for (const id of teams) assert.equal(P.programById(id)?.div, 'D2', `${id} at the GLIAC championship`);
  assert.ok(K.collegePoll(c).every((x) => x.me || P.programById(x.id)?.div === 'D2'), 'a Division II poll');
});

test('recruiting: Division II, III and NAIA schools recruit the runners Division I passes over', () => {
  const senior = (level, results) => {
    const c = make({ seed: 5 });
    for (const k of Object.keys(c.ath.a)) c.ath.a[k] = level;
    c.year = 4;
    for (const [key, place, time] of results) c.history.push({ s: c.season, tier: 'hs', year: 4, week: 9, meet: key, key, course: 'lavern', dist: 5000, of: 150, place, time });
    for (let w = 0; w < 8; w++) R.recruitWeek(c);
    R.signingDay(c);
    return R.signingOptions(c).filter((o) => !o.walkOn).map((o) => P.programById(o.pid));
  };
  const star = senior(76, [['state', 1, 880], ['regional', 2, 890], ['nationals', 4, 900], ['big', 2, 895]]);
  const mid = senior(52, [['state', 40, 1010], ['big', 60, 1030]]);
  assert.ok(star.filter((p) => p.div === 'D1').length >= star.length / 2, 'a star hears mostly from Division I');
  assert.ok(mid.some((p) => p.div !== 'D1'), `a mid-pack senior hears from smaller schools (${mid.map((p) => p.short).join(' ')})`);
  // the recruiting card says what the school is like
  const card = R.programCard(make(), 'cMIDD');
  assert.equal(card.p.div, 'D3');
  assert.equal(card.div.label, 'NCAA Division III');
  assert.match(card.attrs.academics, /^(Elite|Excellent) \(\d+\)$/, 'academics on the card');
});

test('school attributes: success raises them, failure lets prestige slip, and every change says why', () => {
  const adj = {};
  const title = S.schoolSeason(adj, { name: 'Test U', prestige: 70, facilities: 1, season: { team: 1, conf: 1, best: 3, aa: 3 } });
  assert.ok(title.dp >= 2, 'a national title: prestige up two or three');
  assert.ok(title.lines.some((t) => /prestige rose from 70/.test(t) && /the team title at the NCAA Championships/.test(t)), title.lines.join(' | '));
  assert.equal(title.da, 1); assert.equal(title.dl, 1);
  assert.ok(title.lines.some((t) => /academics and campus life up/.test(t)));
  // success banked toward facilities: an upgrade once there's enough
  S.schoolSeason(adj, { name: 'Test U', prestige: 73, facilities: 1, season: { team: 3 } });
  assert.equal(adj.f, 1, 'better facilities');
  const a = P.adjusted(P.programById('cGVSU'), { cGVSU: { p: 5, a: 1, l: 1, f: 1 } }, 'M');
  const b = P.programById('cGVSU');
  assert.equal(a.pr.M, b.pr.M + 5); assert.equal(a.acad, b.acad + 1); assert.equal(a.facilities, b.facilities + 1);
  // harder from the top
  const top = S.schoolSeason({}, { name: 'Big U', prestige: 97, facilities: 3, season: { team: 3 } });
  assert.equal(top.dp, 0, 'a third place does not move a 97');
  // two lean seasons and prestige slips a point, with the reason
  const lean = {};
  assert.equal(S.schoolSeason(lean, { name: 'Lean U', prestige: 60, facilities: 1, season: {} }).dp, 0);
  const slip = S.schoolSeason(lean, { name: 'Lean U', prestige: 60, facilities: 1, season: {} });
  assert.equal(slip.dp, -1);
  assert.match(slip.lines[0], /slipped from 60 to 59: 2 seasons in a row/);
  // campus life lifts morale, facilities cut injury risk
  assert.ok(P.lifeMorale({ life: 90 }) > 0 && P.lifeMorale({ life: 50 }) < 0);
  assert.ok(S.FAC_RISK[4] < S.FAC_RISK[3] && S.FAC_RISK[3] < S.FAC_RISK[1]);
});

test('school attributes: a career at a college moves its school, and the save keeps it', () => {
  const c = make({ talent: 'phenom' });
  c.year = 4; c.wi = c.sched.length; K.endSeason(c);
  K.goToCollege(c, { progId: 'cMIDD', schol: 'need' });
  // a dominant season: the team and the runner far above Division III
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 85;
  for (const m of c.mates) for (const k of Object.keys(m.a)) m.a[k] = 80;
  const before = K.program(c).pr.M;
  playSeason(c);
  c.wi = c.sched.length; K.endSeason(c); // the year's end
  const after = K.program(c);
  assert.ok(c.schools.cMIDD, 'the school changed');
  assert.ok(after.pr.M > before, `prestige ${before} → ${after.pr.M}`);
  assert.ok(c.news.some((t) => /Middlebury's prestige rose/.test(typeof t === 'string' ? t : t.t ?? '')), 'and the news says why');
  const back = K.migrateCareer(JSON.parse(JSON.stringify(K.packCareer(c))));
  assert.equal(K.program(back).pr.M, after.pr.M, 'kept in the save');
});

test('rosters follow prestige, as it is in the save', () => {
  const str = (p) => { const r = P.programRoster(1, p, 'M', 1); return r.map((a) => a.a.end).sort((x, y) => y - x).slice(0, 7).reduce((s, x) => s + x, 0) / 7; };
  const lo = P.programById('cGVSU'), hi = P.adjusted(lo, { cGVSU: { p: 12 } }, 'M');
  assert.ok(str(hi) > str(lo) + 1.5, `a roster at prestige ${hi.pr.M} (${str(hi).toFixed(1)}) beats one at ${lo.pr.M} (${str(lo).toFixed(1)})`);
  const s0 = P.seasonStrengths(3, 1, 'M'), s1 = P.seasonStrengths(3, 1, 'M', { cGVSU: { p: 12 } });
  assert.ok(Math.abs(s1.cGVSU - s0.cGVSU - 3) < 0.01, 'twelve points of prestige: three points of strength');
  assert.equal(s1.cORE, s0.cORE, 'the rest as they were');
  // across the divisions, the order follows prestige
  const avg = (d) => { const ps = P.programsFor('M', d); return ps.reduce((s, p) => s + p.pr.M, 0) / ps.length; };
  assert.ok(avg('D1') > avg('D2') && avg('D2') > avg('NAIA'), 'Division I is the strongest');
});

test('coach mode: a Division III program, its season and its school', () => {
  const team = SMALL_COLLEGES.find((x) => x[1] === 'WMS');
  const r = new RNG(11), keep = Math.random;
  Math.random = () => r.next();
  let d;
  try { d = M.newDynasty({ tier: 'college', sex: 'F', region: team[6], team, build: 'power', coach: 'T' }); } finally { Math.random = keep; }
  assert.equal(M.divNow(d), 'D3');
  assert.match(d.goal.text, /Division III|conference/);
  assert.ok(Object.keys(d.strength).every((id) => P.programById(id)?.div === 'D3'), 'a Division III league');
  let st = 'ok', g = 0;
  while (st === 'ok' && g++ < 40) {
    const e = M.current(d);
    M.advanceWeek(d);
    if (e.type === 'meet' && !M.meetSkipped(d, e)) {
      const race = M.buildMeet(d, e.meet);
      for (const x of race.runners) if (x.teamId && x.teamId !== d.team.id && P.programById(x.teamId)) assert.equal(P.programById(x.teamId).div, 'D3', `${e.meet.name}: ${x.teamId}`);
      race.simulateToEnd(DT); M.recordMeet(d, race, e.meet);
    }
    st = M.nextWeek(d);
  }
  assert.equal(st, 'season-end');
  assert.ok(d.history.some((h) => h.meet === 'NCAA Division III Championships'));
  const was = d.prestige;
  M.beginOffseason(d);
  assert.ok(d.schoolNews.length, 'the off-season says what changed at the school');
  if (d.prestige !== was) assert.ok(d.schoolNews.some((t) => /prestige (rose|slipped)/.test(t)));
  const s = M.schoolNow(d);
  assert.ok(s.acad > 80 && s.facilities >= 1 && s.div === 'D3');
  assert.ok(d.jobs === null || d.jobs.offers.every((o) => o.id !== d.team.id));
});

test('old saves: the West, and no school attributes yet', () => {
  // a career at a school in the old West
  const c = make({ region: 'Southwest', school: HS_TEAMS.Southwest[0] });
  const raw = JSON.parse(JSON.stringify(K.packCareer(c)));
  raw.region = 'West'; raw.team.region = 'West'; delete raw.schools;
  const back = K.migrateCareer(raw);
  assert.equal(back.region, 'Southwest', 'Mesa Verde is in the Southwest');
  assert.deepEqual(back.schools, {});
  playSeason(back);
  const ca = make({ region: 'California', school: HS_TEAMS.California[0] });
  const r2 = JSON.parse(JSON.stringify(K.packCareer(ca)));
  r2.region = 'West'; r2.team.region = 'West';
  assert.equal(K.migrateCareer(r2).region, 'California');
  // a coaching save at a West high school, its league with schools no longer in it
  const team = HS_TEAMS.California[3];
  const r = new RNG(4), keep = Math.random;
  Math.random = () => r.next();
  let d;
  try { d = M.newDynasty({ tier: 'hs', sex: 'M', region: 'California', team, build: 'contender', coach: 'T' }); } finally { Math.random = keep; }
  const old = JSON.parse(JSON.stringify(d));
  old.region = 'West'; old.team.region = 'West'; delete old.school;
  old.strength.hgZZ9 = 2; old.lbase.hgZZ9 = 0;
  localStorage.setItem('harrier.dynasty', JSON.stringify(old));
  const L = M.loadDynasty();
  assert.equal(L.region, 'California');
  assert.ok(!('hgZZ9' in L.strength), 'schools gone from the league are dropped');
  assert.deepEqual(L.school, {});
  assert.ok(M.stateRank(L) >= 1);
  localStorage.removeItem('harrier.dynasty');
  // a team career saved as the old West and an index
  const def = TC.newTeamDef({ code: 'WST567', name: 'W', region: 'West', school: 2, rule: { kind: 'manual' }, seed: 3, now: 1 });
  assert.equal(def.region, 'Southwest');
  assert.equal(HS_TEAMS[def.region][def.school][0], 'Sierra Vista');
  // a shared career from before
  const ath = (first) => ({ first, last: 'T', sex: 'F', talent: 'prospect', archetype: 'balanced', tactic: 'pack', school: HS_TEAMS.California[1], prof: 'p' + first, kit: 'red' });
  const g = SH.newShared({ mode: 'team', region: 'California', seed: 5, players: [ath('Ana'), ath('Bea')] });
  const gs = JSON.parse(JSON.stringify(g));
  gs.region = 'West';
  for (const p of gs.players) { p.c.region = 'West'; p.c.team.region = 'West'; }
  const gb = SH.migrateShared(gs);
  assert.equal(gb.region, 'California');
  assert.ok(gb.players.every((p) => p.c.region === 'California'));
  SH.deleteShared();
});
