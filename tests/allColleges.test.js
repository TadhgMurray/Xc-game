// Every college with a cross country team: the lists, the real ways to nationals, who recruits you, and seasons and team careers from
// before they were all in the game, which keep the schools they had.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const P = await import('../js/game/programs.js'), K = await import('../js/game/career.js'), R = await import('../js/game/recruiting.js');
const M = await import('../js/game/manager.js'), TC = await import('../js/game/teamCareer.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');
const { natsField, collegeCareerSchedule } = await import('../js/game/schedule.js');

const runner = (o = {}) => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 12, ...o });
const toCollege = (c, id) => { c.year = 4; c.wi = c.sched.length; K.endSeason(c); K.goToCollege(c, { progId: id, schol: 'partial' }); return c; };
const FULL = { D1: [325, 355], D2: [255, 280], D3: [375, 390], NAIA: [175, 180] }; // men's and women's teams at least
const DIVS = [...P.ALL_HERE].filter((d) => !P.DIVISIONS[d].juco); // (the junior colleges: juco.test.js)

test('every college: as many teams as there are, each with its own code, a conference, a state and a coach', () => {
  for (const d of DIVS) {
    assert.ok(P.programsFor('M', d).length >= FULL[d][0] && P.programsFor('F', d).length >= FULL[d][1], `${d}: ${P.programsFor('M', d).length} and ${P.programsFor('F', d).length}`);
  }
  assert.equal(new Set(P.PROGRAMS.map((p) => p.id)).size, P.PROGRAMS.length);
  assert.equal(new Set(P.PROGRAMS.map((p) => p.name)).size, P.PROGRAMS.length);
  for (const p of P.PROGRAMS) {
    if (!P.ALL_HERE.has(p.div)) continue;
    assert.match(p.state, /^[A-Z]{2}$/, p.name); assert.ok(P.CONFERENCES[p.conf], p.name); assert.match(p.coach, /^\S+ \S/, p.name);
    assert.match(p.colors.join(), /^#[0-9a-f]{6},#[0-9a-f]{6}$/i, p.name);
    for (const v of [p.pr.M, p.pr.F]) assert.ok(v === 0 || (v >= 28 && v <= 97), `${p.name}: ${v}`);
    assert.ok(P.isFirst(p.id) || !P.LEGACY_IDS[p.id], `${p.name}: not the code of a made-up school in old saves`);
  }
});

test('nationals: the real number of teams, the first of each region and the best of the rest', () => {
  for (const d of DIVS) for (const sex of ['M', 'F']) {
    const F = P.NATIONALS[d], all = P.programsFor(sex, d).sort((a, b) => b.pr[sex] - a.pr[sex]), me = all[Math.floor(all.length / 2)], key = me[F.by];
    const first = all.filter((p) => p[F.by] === key).slice(-F.auto).map((p) => p.id); // (a race that went to the worst of them)
    const thru = P.throughTo(d, all.map((p) => p.id), { key, ids: first });
    assert.equal(thru.length, F.teams); assert.equal(new Set(thru).size, F.teams);
    assert.ok(first.every((id) => thru.includes(id)), 'who won their way in at your regional is in');
    if (F.by === 'dreg') for (const r of new Set(all.map((p) => p.dreg))) assert.ok(thru.filter((id) => P.programById(id).dreg === r).length >= F.auto, `${d} ${r}`);
    const n = natsField(me, sex), meets = collegeCareerSchedule(me, 3, sex).flatMap((e) => (e.type === 'meet' ? [e.meet] : []));
    assert.equal(meets.find((m) => m.key === 'nationals').nTeams, F.teams);
    if (F.by === 'dreg') assert.equal(meets.find((m) => m.key === 'regional').nTeams, n.region);
    assert.ok(n.region <= P.MOST_TEAMS && F.teams * 7 + F.indiv <= 300, 'no field too big for a phone');
  }
});

test('a college career: the regional and nationals have the teams that are really there', () => {
  if (!P.ALL_HERE.has('D1')) return;
  const c = toCollege(runner(), 'cNAU');
  assert.equal(c.col.str, undefined, 'a season\'s strengths are worked out, not saved');
  const reg = c.sched.find((e) => e.meet?.key === 'regional'), nat = c.sched.find((e) => e.meet?.key === 'nationals');
  c.wi = c.sched.indexOf(reg);
  const race = K.buildMeet(c, reg.meet), teams = new Set(race.runners.map((r) => r.teamId));
  for (const id of teams) assert.equal(P.programById(id)?.dreg, 'Mountain', id);
  race.simulateToEnd(1); K.recordMeet(c, race, reg.meet);
  const thru = String(c.qual.regionalIn).split(',');
  assert.equal(thru.length, 32);
  c.wi = c.sched.indexOf(nat); c.qual.regional = true; c.qual.regionalHow = thru.includes('cNAU') ? 'team' : 'indiv';
  const last = K.buildMeet(c, nat.meet), by = {};
  for (const r of last.runners) by[r.teamId] = (by[r.teamId] ?? 0) + 1;
  for (const [id, n] of Object.entries(by)) if (n >= 5) assert.ok(thru.includes(id), `${id} runs as a team because it got through`);
  assert.ok(last.runners.length <= 300, `${last.runners.length} runners`);
});

test('recruiting: a hundred and some schools have you on their list, more of them near home', () => {
  const near = { all: 0, list: 0, n: 0, m: 0 };
  for (let seed = 1; seed < 8; seed++) {
    const c = runner({ seed, region: 'Northeast', school: HS_TEAMS.Northeast[0] }), l = R.radar(c);
    assert.ok(l.length <= 140 && l.length >= 90, `${l.length} schools`);
    assert.deepEqual(R.radar(c).map((p) => p.id), l.map((p) => p.id), 'the same ones every week');
    const isNear = (p) => P.isLocal('Northeast', p.region);
    const d1 = l.filter((p) => p.div === 'D1'), all = P.programsFor('M', 'D1');
    near.list += d1.filter(isNear).length; near.m += d1.length; near.all += all.filter(isNear).length; near.n += all.length;
  }
  if (P.ALL_HERE.has('D1')) assert.ok(near.list / near.m > near.all / near.n, 'more than its share from near home');
  // a runner the coaches are already writing to keeps the schools of then
  const c = runner(), r = R.ensureRecruit(c);
  delete r.w; r.interest.cNAU = 30; c.year = 3;
  assert.ok(R.radar(c).every((p) => P.isFirst(p.id)));
});

test('a season begun before the other schools came is finished with the ones there were; the next has them all', () => {
  const c = toCollege(runner(), 'cGVSU');
  // as an old save has it: every school's strength, for the first ones only
  const str = P.seasonStrengths(c.seed, c.season, c.sex);
  c.col = { season: c.season, adj: {}, str: Object.fromEntries(Object.entries(str).filter(([id]) => P.isFirst(id))) };
  const b = K.migrateCareer(JSON.parse(JSON.stringify(c)));
  assert.ok(K.collegePoll(b).every((x) => P.isFirst(x.id)));
  const conf = b.sched.find((e) => e.meet?.key === 'conf');
  for (const r of K.buildMeet(b, conf.meet).runners) if (r.teamId !== b.team.id) assert.ok(P.isFirst(r.teamId), r.teamId);
  b.wi = b.sched.length; K.endSeason(b); K.stayInSchool(b);
  assert.equal(K.collegePoll(b).length, P.programsFor('M', 'D2').length);
  // a coach's: the league grows when the next season starts
  const d = M.newDynasty({ tier: 'college', sex: 'F', team: COLLEGES.find((x) => x[1] === 'NAU'), build: 'contender', coach: 'C' });
  for (const id of Object.keys(d.strength)) if (!P.isFirst(id)) { delete d.strength[id]; delete d.lbase[id]; }
  assert.ok(M.poll(d).every((x) => P.isFirst(x.id)));
  d.wi = d.sched.length; M.beginOffseason(d); if (d.phase === 'jobs') M.stayPut(d);
  M.signingDay(d);
  assert.equal(Object.keys(d.strength).length + 1, P.programsFor('F', 'D1').length);
});

test('a team career made before keeps the schools it had, on every phone; a new one has them all', () => {
  const T0 = Date.UTC(2026, 8, 1), def = TC.newTeamDef({ code: 'XYZ789', name: 'Late Club', region: 'Midwest', school: 1, rule: { kind: 'daily', at: 0 }, seed: 7, now: T0 });
  assert.equal(def.w, 2);
  const old = { ...def }; delete old.w;
  assert.ok(TC.collegeChoices(old).every((p) => P.isFirst(p.id)));
  assert.equal(TC.collegeOf(old), TC.collegeOf(def), 'the college nobody picked is the same one');
  assert.ok(TC.collegeChoices(def).length >= TC.collegeChoices(old).length);
});

test('a coach\'s goal in a big conference is one place better than the team is ranked there, never tighter than top three', () => {
  const { COLLEGE_ROWS } = P;
  for (const sex of ['M', 'F']) for (const t of COLLEGE_ROWS.filter((x, i) => i % 40 === 0 && x[sex === 'F' ? 5 : 4] > 0)) {
    const d = M.newDynasty({ tier: 'college', sex, team: t, build: 'rebuild', coach: 'C' });
    if (d.goal.key !== 'conf') continue;
    const n = P.confMembers(P.programById(d.team.id), sex).length + 1;
    assert.ok(d.goal.place >= 3 && d.goal.place <= Math.max(3, n), `${t[0]}: ${d.goal.text} (${n} teams)`);
  }
});
