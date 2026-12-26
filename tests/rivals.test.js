// Career mode: rivals who grow up with you, head-to-head records and season honors.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const RV = await import('../js/game/rivals.js');
const AW = await import('../js/game/awards.js');
const { programById, confMembers, hasTeam } = await import('../js/game/programs.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const DT = 0.6;
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const ids = (list) => list.map((rv) => rv.ath.id);

test('rivals: a cast of five near your level, in your league, region and beyond', () => {
  const c = make();
  assert.equal(c.rivals.length, RV.CAST);
  const scopes = c.rivals.map((rv) => RV.scopeOf(c, rv)).sort();
  assert.deepEqual(scopes, ['league', 'national', 'national', 'region', 'region']);
  for (const rv of c.rivals) {
    assert.ok(RV.STYLES[rv.style], 'every rival has a style');
    assert.equal(rv.ath.tactic, RV.STYLES[rv.style].tactic, 'and races to it');
    assert.ok(Math.abs(rv.ath.a.end - c.ath.a.end) <= 4.5, 'a level near yours');
    assert.equal(rv.ath.age, c.ath.age);
    assert.notEqual(rv.team.id, c.team.id);
  }
  const league = c.rivals.find((rv) => rv.league);
  assert.equal(league.team.region, 'Northeast');
});

test('rivals: they persist across seasons, age, stay near your level, and move on with you', () => {
  const c = make({ sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0] });
  const first = ids(c.rivals);
  const end0 = Object.fromEntries(c.rivals.map((rv) => [rv.ath.id, rv.ath.a.end]));
  const age0 = c.ath.age;
  for (let y = 0; y < 3; y++) {
    c.ath.a.end += 4; // you get much better over the summer
    c.wi = c.sched.length;
    assert.equal(K.endSeason(c), 'next');
  }
  const all = [...c.rivals, ...c.exRivals];
  for (const id of first) assert.ok(all.some((rv) => rv.ath.id === id), 'every rival is still on file, racing or retired');
  for (const rv of c.rivals.filter((x) => first.includes(x.ath.id))) {
    assert.equal(rv.ath.age, age0 + 3, 'rivals age with you');
    assert.ok(rv.ath.a.end > end0[rv.ath.id] + 4, 'they improve');
    assert.ok(Math.abs(rv.ath.a.end - (c.ath.a.end + rv.off)) < 12, 'and are pulled along with you');
  }
  assert.ok(c.rivals.length >= RV.CAST, 'the cast is kept full');
  // signing day: off to college together
  c.wi = c.sched.length;
  assert.equal(K.endSeason(c), 'recruit');
  K.goToCollege(c, K.collegeOffers(c)[0]);
  const p = programById(c.prog);
  assert.ok(c.rivals.length >= RV.CAST && c.rivals.length <= RV.CAST + 1);
  assert.ok(c.rivals.every((rv) => rv.team.id !== c.team.id && hasTeam(programById(rv.team.id), 'M')), 'never on your team, always at a school with a men\'s team');
  assert.ok(c.rivals.some((rv) => confMembers(p, 'M').includes(rv.team.id)), 'at least one rival in your conference');
  assert.ok(c.exRivals.every((rv) => rv.gone && rv.gone.why), 'former rivals say why they stopped');
  // and on to the pros
  c.wi = c.sched.length; c.colSeasons = 3;
  assert.equal(K.endSeason(c), 'pro-decision');
  K.turnPro(c);
  assert.ok(c.rivals.filter((rv) => RV.scopeOf(c, rv) === 'intl').length >= 2, 'runners from abroad');
  assert.ok(c.rivals.filter((rv) => RV.scopeOf(c, rv) === 'usa').every((rv) => rv.team.id.startsWith('p') && rv.team.id !== c.team.id), 'Americans race for other clubs');
  assert.ok(c.rivals.filter((rv) => RV.scopeOf(c, rv) === 'usa').length <= 3);
});

test('rivals: they race where they really would, and fields keep their size', () => {
  const c = make(); c.ath.a.end = 85; // (varsity, not the JV race)
  const meet = (key) => c.sched.find((e) => e.type === 'meet' && e.meet.key === key).meet;
  const league = c.rivals.find((rv) => rv.league), away = c.rivals.filter((rv) => RV.scopeOf(c, rv) === 'national');
  assert.deepEqual(ids(RV.attending(c, meet('conf'))), [league.ath.id], 'only the league rival at the league meet');
  assert.ok(RV.attending(c, meet('state')).every((rv) => RV.scopeOf(c, rv) !== 'national'), 'state is for your region');
  assert.equal(RV.attending(c, meet('dual')).length, 0);
  // the regional is qualifiers only: a rival who was 40th at state isn't there, one who was 3rd is
  const reg = meet('regional');
  league.res = { [`${c.season}:state`]: { place: 40, tp: 9 } };
  assert.ok(!RV.attending(c, reg).includes(league));
  league.res = { [`${c.season}:state`]: { place: 3, tp: 9 } };
  assert.ok(RV.attending(c, reg).includes(league));
  // nationals: an out-of-region rival qualifies on level when you didn't see them race
  for (const rv of away) rv.ath.a.end = 20;
  assert.ok(away.every((rv) => !RV.attending(c, meet('nationals')).includes(rv)), 'a weak rival does not make nationals');
  for (const rv of away) rv.ath.a.end = 95;
  assert.ok(away.every((rv) => RV.attending(c, meet('nationals')).includes(rv)), 'a strong one does');
  // the league meet: the same number of teams, all scoring, with the rival in it
  c.wi = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'conf');
  const r = K.buildMeet(c, meet('conf'));
  assert.ok(r.runners.some((x) => x.ath.id === league.ath.id));
  assert.equal(Object.keys(r.teams).length, meet('conf').nTeams);
  assert.equal(r.runners.length, meet('conf').nTeams * 7);
  assert.deepEqual(r.watch.map((x) => x.id), [league.ath.id], 'the race preview names the rival');
});

test('head to head: counts, last meeting, best margin and the lines after the race', () => {
  const c = make();
  const rv = c.rivals[0];
  const meet = { key: 'test', name: 'Test Invitational' };
  const race = (mine, theirs) => {
    const runners = [{ ath: c.ath, place: mine < theirs ? 1 : 2, time: mine, teamId: c.team.id }, { ath: rv.ath, place: mine < theirs ? 2 : 1, time: theirs, teamId: rv.team.id }, { ath: c.mates[0], place: 3, time: Math.max(mine, theirs) + 5, teamId: c.team.id }];
    return { runners, teamScores: () => [], course: {}, _ratings: { by: new Map() } };
  };
  const seq = [[900, 896], [900, 902.5], [900, 910], [900, 899], [900, 901]];
  const lines = seq.map(([a, b]) => RV.afterRace(c, race(a, b), meet));
  const h = c.h2h[rv.ath.id];
  assert.equal(h.w, 3); assert.equal(h.l, 2);
  assert.equal(h.k, 'rival'); assert.equal(h.nm, `${rv.ath.first} ${rv.ath.last}`);
  assert.ok(h.last.won && Math.abs(h.last.d - 1) < 1e-9);
  assert.ok(Math.abs(h.best.d - 10) < 1e-9, 'the best margin is the biggest win');
  assert.match(lines[0][0], /beat you by 4\.0 s the first time you met/);
  assert.match(lines[1][0], /You beat .* for the first time, by 2\.5 s\. 1–1 against her now\./);
  assert.match(lines[2][0], /2–1 against her now/);
  assert.match(lines[3][0], /beat you by 1\.0 s.*2–2/);
  // teammates count too, silently
  const m = c.h2h[c.mates[0].id];
  assert.equal(m.w, 5); assert.equal(m.k, 'mate');
  assert.deepEqual(RV.h2hRows(c).map((x) => x.k), ['rival', 'mate'], 'rivals first');
});

test('head to head: a simulated season adds up', () => {
  const c = make({ region: 'Midwest', school: HS_TEAMS.Midwest[1], talent: 'phenom' });
  const want = {};
  let st = 'ok', met = 0, raced = 0;
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) {
      const r = K.buildMeet(c, e.meet);
      r.simulateToEnd(DT);
      const P = r.runners.find((x) => x.ath.id === 'me');
      if (P && ['conf', 'state'].includes(e.meet.key)) raced++;
      if (P) for (const x of r.runners) if (x !== P && (c.rivals.some((rv) => rv.ath.id === x.ath.id) || c.mates.some((m) => m.id === x.ath.id))) { const w = (want[x.ath.id] ||= { w: 0, l: 0 }); if (P.place < x.place) w.w++; else w.l++; if (c.rivals.some((rv) => rv.ath.id === x.ath.id)) met++; }
      K.recordMeet(c, r, e.meet);
    }
    st = K.nextWeek(c);
  }
  assert.ok(met >= raced, `you met your rivals (${met} times)`);
  for (const [id, w] of Object.entries(want)) { assert.equal(c.h2h[id].w, w.w, id); assert.equal(c.h2h[id].l, w.l, id); }
  assert.equal(Object.keys(c.h2h).length, Object.keys(want).length, 'only runners you really raced');
});

test('honors: the rules for each level', () => {
  const c = make();
  const H = (tier, key, place, o = {}) => ({ s: 1, tier, key, meet: key, place, time: 900, of: 100, ...o });
  const labels = (s, part) => AW.partHonors(c, s, part).map((x) => x.label);
  c.history = [H('hs', 'conf', 7), H('hs', 'state', 15), H('hs', 'nationals', 16)];
  assert.deepEqual(labels(1, 'xc'), ['All-League, first team', 'All-State']);
  c.history = [H('hs', 'conf', 8), H('hs', 'state', 16), H('hs', 'nationals', 15)];
  assert.deepEqual(labels(1, 'xc'), ['All-League, second team', 'All-American']);
  c.history = [H('hs', 'tconf', 3, { track: true, event: 1600 }), H('hs', 'tstate', 7, { track: true, event: 1600 }), H('hs', 'istate', 6, { track: true, indoor: true, event: 1609 })];
  assert.deepEqual(labels(1, 'outdoor'), ['All-League']);
  assert.deepEqual(labels(1, 'indoor'), ['All-State']);
  assert.equal(AW.honorText(AW.partHonors(c, 1, 'indoor')[0]), 'All-State, Mile (6th, istate)');
  c.history = [H('college', 'conf', 14), H('college', 'regional', 25), H('college', 'nationals', 40), H('college', 'tncaa', 8, { track: true, event: 5000 }), H('college', 'incaa', 9, { track: true, indoor: true, event: 3000 })];
  assert.deepEqual(labels(1, 'xc'), ['All-Conference, second team', 'All-Region', 'NCAA All-American']);
  assert.deepEqual(labels(1, 'outdoor'), ['NCAA All-American, first team']);
  assert.deepEqual(labels(1, 'indoor'), ['NCAA All-American, second team']);
  c.history = [H('college', 'nationals', 41), H('college', 'tncaa', 17, { track: true, event: 5000 })];
  assert.equal(AW.careerHonors(c).length, 0, '41st and 17th miss out');
  c.history = [H('pro', 'trials', 6), H('pro', 'worlds', 2), H('pro', 'tpre', 1, { track: true, event: 5000 }), H('pro', 'tbislett', 8, { track: true, event: 5000 }), H('pro', 'tzurich', 1, { track: true, event: 5000 }), H('pro', 'tusa', 4, { track: true, event: 5000 })];
  assert.deepEqual(labels(1, 'xc'), ['US team for the World Cross Country Championships', 'World Cross Country silver medal']);
  assert.deepEqual(labels(1, 'outdoor'), ['Diamond League podium', 'Diamond League podium', 'Diamond League champion', 'Diamond League points: 9 from 2 meetings']);
  // the performance of the season is the best-rated race
  c.history = [H('hs', 'state', 3, { rating: { pts: 700 } }), H('hs', 'conf', 1, { rating: { pts: 640 } })];
  assert.equal(AW.performanceOf(c, 1, 'xc').pts, 700);
});

test('honors and rivals: a season part ends with honors in the diary; old saves get rivals on load', () => {
  const c = make();
  c.history.push({ s: c.season, tier: 'hs', key: 'state', meet: 'State championship', place: 4, time: 1000, of: 150 });
  c.wi = c.sched.length - 1;
  assert.equal(K.nextWeek(c), 'season-end');
  assert.ok(c.log.some((l) => /Honors: All-State \(4th, State championship\)/.test(l.text)));
  // a save from before the cast: three rivals with no style, and a bare head-to-head
  const old = JSON.parse(JSON.stringify(make()));
  old.rivals = old.rivals.slice(0, 3).map((rv) => ({ ath: rv.ath, team: rv.team }));
  old.h2h = { [old.rivals[1].ath.id]: { w: 2, l: 3 } };
  delete old.exRivals;
  localStorage.setItem('harrier.career', JSON.stringify(old));
  const g = K.loadCareer();
  assert.equal(g.rivals.length, RV.CAST, 'rivals are made on load');
  assert.deepEqual(ids(g.rivals.slice(0, 3)), ids(old.rivals), 'the old ones are kept');
  assert.ok(g.rivals.every((rv) => RV.STYLES[rv.style] && typeof rv.off === 'number' && rv.prs && rv.res));
  const h = g.h2h[old.rivals[1].ath.id];
  assert.equal(h.w, 2); assert.equal(h.l, 3); assert.equal(h.k, 'rival'); assert.ok(h.nm);
  assert.ok(Array.isArray(g.exRivals));
});
