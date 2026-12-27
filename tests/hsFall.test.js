// The weeks after State in a high school fall: Nike's regionals and Nationals, Brooks' regionals and final (game/hsFall.js).
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), F = await import('../js/game/hsFall.js'), W = await import('../js/game/workouts.js');
const { seasonSchedule, shortMeet, meetMonth } = await import('../js/game/schedule.js');
const { partHonors } = await import('../js/game/awards.js');
const { schoolsIn } = await import('../js/game/homeState.js');
const { reasons } = await import('../js/game/early.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const make = (region = 'Midwest', o = {}) => {
  const r = new RNG(5), k = Math.random; Math.random = () => r.next();
  try {
    const c = K.newCareer({ first: 'Ben', last: 'Ruiz', sex: 'M', region, school: HS_TEAMS[region][2], archetype: 'balanced', talent: 'phenom', tactic: 'pack', seed: 5, ...o });
    return c;
  } finally { Math.random = k; }
};
const list = (c) => c.sched.filter((e) => e.week >= 10).map((e) => `${e.week} ${e.type === 'meet' ? e.meet.key : '-'}`).join(', ');
/** a race already run, by the places given: you, and your team @param {any} c @param {string} key @param {number} place @param {number} [team] */
const raced = (c, key, place, team = 9) => {
  c.wi = c.sched.findIndex((e) => e.meet?.key === key); const meet = c.sched[c.wi].meet, lines = [];
  c.results[`${c.season}:${key}`] = { place };
  // (nobody ahead of you is on a team that got through)
  const how = (q) => (team <= (q.teams ?? 0) ? 'team' : place <= (q.indiv ?? 0) ? 'indiv' : null);
  if (meet.qualify) K.noteQual(c, meet, how(meet.qualify), lines);
  F.afterFall(c, meet, how, lines); c.wi++; return lines.join('\n');
};

test('the fall by region: the real meets, where they are held', () => {
  const at = (region, state) => F.lateFall({ region, label: region, course: 'x', state, solo: true }).filter((e) => e.type === 'meet').map((e) => `${e.week} ${e.meet.name}, ${e.meet.course}`);
  assert.deepEqual(at('Northeast'), ['10 Nike Cross Northeast Regional, x', '11 Brooks XC Northeast Championships, holmdel', '12 Nike Cross Nationals, glendoveer', '13 Brooks XC Championships, balboa']);
  assert.deepEqual(at('Northwest'), ['10 Nike Cross Northwest Regional, x', '12 Nike Cross Nationals, glendoveer', '13 Brooks XC Championships, balboa'], 'Brooks West is the day of Nationals');
  assert.deepEqual(at('California'), ['12 Nike Cross Nationals, glendoveer', '13 Brooks XC Championships, balboa'], 'California goes by its State meet');
  assert.equal(F.brooksRegion('Southwest', 'CO'), 'Midwest'); assert.equal(F.brooksRegion('Southeast', 'MD'), 'Northeast'); assert.equal(F.brooksRegion('South'), 'South'); assert.equal(F.brooksRegion('Southeast'), 'South');
  for (const team of [seasonSchedule('hs', 'Midwest', 1, { teamMode: true }), seasonSchedule('hs', 'Midwest', 1)]) {
    const m = team.filter((e) => e.type === 'meet').map((e) => e.meet);
    assert.ok(!m.some((x) => F.isBrooks(x)), 'a team has no Brooks'); assert.equal(m.at(-1).name, 'Nike Cross Nationals'); assert.equal(m.at(-2).name, 'Nike Cross Midwest Regional');
  }
});

test('good at State: in both, and through to both finals', () => {
  const c = make(); assert.equal(list(c), '10 regional, 11 breg, 12 nationals, 13 brooks');
  raced(c, 'state', 4); assert.equal(c.enter, 'both'); assert.equal(list(c), '10 regional, 11 breg, 12 nationals, 13 brooks');
  assert.match(raced(c, 'regional', 5), /You qualified for Nike Cross Nationals on your own/);
  assert.match(raced(c, 'breg', 10), /qualified for the Brooks XC Championships on your own/);
  assert.ok(!c.sched.slice(9).some((e) => K.meetSkipped(c, e)));
  assert.deepEqual(K.squadFor(c, c.sched[11].meet, { injured: false }).athletes.map((a) => a.id), ['me'], 'you qualified alone, so you go alone');
  c.qual.regionalHow = 'team'; assert.ok(K.squadFor(c, c.sched[11].meet, { injured: false }).athletes.length > 4);
  assert.equal(K.squadFor(c, c.sched[12].meet, { injured: false }).athletes.length, 1, 'no teams at Brooks');
});

test('not good enough for Brooks: no thirteenth week', () => {
  const a = make(); raced(a, 'state', 40); assert.equal(list(a), '10 regional, 11 -, 12 nationals');
  const b = make(); raced(b, 'state', 25); assert.equal(b.enter, 'nike'); assert.equal(list(b), '10 regional, 11 -, 12 nationals');
  const c = make(); raced(c, 'state', 4); raced(c, 'regional', 30); raced(c, 'breg', 30); assert.equal(list(c), '10 regional, 11 breg, 12 nationals');
  const g = make(); raced(g, 'state', 4); raced(g, 'regional', 3); raced(g, 'breg', 11); assert.match(raced(g, 'nationals', 20), /golden ticket/); assert.equal(list(g), '10 regional, 11 breg, 12 nationals, 13 brooks'); assert.ok(!K.meetSkipped(g, g.sched[12]));
});

test('Coach asks once, the week after State, and the answer can be changed that week', () => {
  const c = make(); raced(c, 'state', 4); const ev = W.weekDecision(c, K.thisWeek(c));
  assert.equal(ev.id, 'enter'); assert.equal(W.decisionChoice(ev), 'both'); assert.equal(ev.choice, null, 'a question for you, until you answer'); assert.match(W.DECISIONS.enter.text(c), /Nike's regional is this Saturday.*Brooks' is next Saturday/);
  W.choose(c, 'brooks'); assert.equal(list(c), '10 -, 11 breg, 12 nationals, 13 brooks'); assert.equal(K.weekNow(c).type, 'train'); assert.ok(K.meetSkipped(c, c.sched[11]));
  W.choose(c, 'none'); assert.equal(list(c), '10 -, 11 -, 12 nationals'); W.choose(c, 'nike'); assert.equal(list(c), '10 regional, 11 -, 12 nationals');
  W.choose(c, 'both'); assert.equal(list(c), '10 regional, 11 breg, 12 nationals, 13 brooks');
  c.wi++; assert.notEqual(W.weekDecision(c, K.thisWeek(c))?.id, 'enter');
  const no = make(); raced(no, 'state', 60); assert.notEqual(W.weekDecision(no, K.thisWeek(no))?.id, 'enter', 'not through from State: nothing to ask');
});

test('the West: Nationals or the Brooks regional, never both', () => {
  const a = make('Northwest'); raced(a, 'state', 4); raced(a, 'regional', 2); assert.equal(list(a), '10 regional, 11 -, 12 nationals, 13 brooks');
  assert.match(raced(a, 'nationals', 12), /golden ticket/); assert.equal(list(a), '10 regional, 11 -, 12 nationals, 13 brooks');
  const s = make('Northwest'); raced(s, 'state', 4); raced(s, 'regional', 2); assert.doesNotMatch(raced(s, 'nationals', 60), /ticket/); assert.equal(list(s), '10 regional, 11 -, 12 nationals');
  const b = make('Southwest'); raced(b, 'state', 4); raced(b, 'regional', 20); assert.equal(list(b), '10 regional, 11 -, 12 breg, 13 brooks'); raced(b, 'breg', 3); assert.ok(!K.meetSkipped(b, b.sched[12]));
  const c = make('California'); assert.match(raced(c, 'state', 3), /You qualified for Nike Cross Nationals on your own/); assert.equal(list(c), '10 -, 11 -, 12 nationals, 13 brooks'); assert.ok(!K.meetSkipped(c, c.sched[11]));
  assert.notEqual(W.weekDecision(c, K.thisWeek(c))?.id, 'enterWest');
  const d = make('California'); raced(d, 'state', 8); assert.equal(W.weekDecision(d, K.thisWeek(d)).id, 'enterWest'); assert.equal(list(d), '10 -, 11 -, 12 breg, 13 brooks'); W.choose(d, 'none'); assert.equal(list(d), '10 -, 11 -, 12 nationals');
});

test('fields: Nationals is 22 teams and 45 runners, Brooks 50 runners from everywhere, 120 in a regional', () => {
  const c = make(); for (const k of ['state', 'regional', 'breg']) c.qual[k] = true; c.qual.regionalHow = 'indiv';
  const build = (key) => { c.wi = c.sched.findIndex((e) => e.meet?.key === key); return K.buildMeet(c, c.sched[c.wi].meet); };
  const n = build('nationals'), b = build('brooks'), g = build('breg');
  assert.ok(Math.abs(n.runners.length - 199) <= 7, `${n.runners.length}`); assert.ok(Math.abs(b.runners.length - 50) <= 1, `${b.runners.length}`); assert.ok(Math.abs(g.runners.length - 121) <= 1, `${g.runners.length}`);
  assert.deepEqual(['nationals', 'brooks', 'regional'].map((k) => F.fieldLine(c.sched.find((e) => e.meet?.key === k).meet)), ['22 teams and 45 runners on their own', '50 runners, no teams', '20 teams']);
  assert.equal(new Set(b.runners.map((r) => r.teamId)).size, b.runners.length, 'a school each'); assert.equal(b.teamScores().length, 0);
  assert.ok(new Set(g.runners.filter((r) => r.ath.id !== 'me').map((r) => r.team?.region ?? g.teams[r.teamId].region)).size <= 3);
});

test('honors, a national title, short names and the date', () => {
  const h = (key, meet, place) => ({ s: 1, tier: 'hs', key, meet, place, time: 900, dist: 5000 });
  const aa = (...a) => partHonors({ history: [h(...a)] }, 1, 'xc').some((x) => x.kind === 'aa');
  assert.ok(aa('nationals', 'Nike Cross Nationals', 21) && !aa('nationals', 'Nike Cross Nationals', 22)); assert.ok(aa('brooks', 'Brooks XC Championships', 15) && !aa('brooks', 'Brooks XC Championships', 16));
  const third = (n) => partHonors({ history: [h('brooks', 'Brooks XC Championships', n)] }, 1, 'xc')[0]?.label;
  assert.deepEqual([5, 6, 11].map(third), ['All-American, first team', 'All-American, second team', 'All-American, third team']);
  assert.ok(aa('nationals', 'National championship', 15) && !aa('nationals', 'National championship', 16), 'an older save\'s stay as they were');
  const c = make(); c.history = [h('brooks', 'Brooks XC Championships', 1)]; assert.equal(reasons(c).length, 1);
  assert.deepEqual(['Nike Cross Nationals', 'Nike Cross South Regional', 'Brooks XC West Championships', 'Brooks XC Championships'].map((x) => shortMeet(x)), ['Nationals', 'the regional', 'the Brooks regional', 'the Brooks final']);
  assert.equal(Math.floor(meetMonth('hs', c.sched, { key: 'nationals' })), 12); assert.equal(Math.floor(meetMonth('hs', c.sched, { key: 'brooks' })), 12);
});

test('a fall under way in an older save ends as it began, and its results stay', () => {
  const c = make(), old = JSON.parse(JSON.stringify(c));
  old.sched = [...old.sched.slice(0, 9), { week: 10, type: 'meet', meet: { key: 'regional', name: 'Midwest regional', course: 'lavern', nTeams: 20, lvl: 9, champ: 'Regional', needs: 'state', qualify: { indiv: 8, teams: 2 } } }, { week: 11, type: 'train' },
    { week: 12, type: 'meet', meet: { key: 'nationals', name: 'National championship', course: 'balboa', nTeams: 16, lvl: 15, champ: 'National', needs: 'regional' } }];
  const x = K.migrateCareer(old), was = JSON.stringify(x.sched); raced(x, 'state', 2); assert.equal(JSON.stringify(x.sched), was); assert.equal(x.enter, undefined);
  assert.notEqual(W.weekDecision(x, K.thisWeek(x))?.id, 'enter'); raced(x, 'regional', 2); assert.ok(!K.meetSkipped(x, x.sched[11])); assert.equal(x.sched.length, 12);
});

test('a career in a real state: its own rounds to State, then these', () => {
  const breg = (state, region) => {
    const s = schoolsIn(state)[0], c = make(region, { state, school: [s.name, s.short, ...s.colors], schoolId: s.id }), i = c.sched.findIndex((e) => e.meet?.key === 'state');
    assert.ok(c.sched.slice(0, i + 1).every((e) => e.type !== 'meet' || e.meet.st === state || e.meet.key === 'big')); assert.equal(c.sched.at(-1).meet.key, 'brooks');
    raced(c, 'state', 4); const next = W.weekDecision(c, K.thisWeek(c)).id;
    return `${next}: ${c.sched.find((e) => e.meet?.key === 'breg')?.meet.name}`;
  };
  assert.equal(breg('OH', 'Midwest'), 'enter: Brooks XC Midwest Championships');
  assert.equal(breg('CO', 'Southwest'), 'enter: Brooks XC Midwest Championships');
  assert.equal(breg('MD', 'Southeast'), 'enter: Brooks XC Northeast Championships');
  assert.ok(!seasonSchedule('hs', 'Midwest', 1, { state: 'OH', school: '' }).some((e) => e.meet?.key === 'brooks'), 'a team career has no Brooks');
});
