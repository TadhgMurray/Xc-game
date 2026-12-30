// Career mode: recruiting, signing, college seasons, the transfer portal and old saves.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const R = await import('../js/game/recruiting.js');
const { programById, PROGRAMS, programsFor, CONFERENCES, NCAA_REGIONS, confMembers, LEGACY_IDS, hasTeam, regionPrefer, drawOn } = await import('../js/game/programs.js');
const { makeField } = await import('../js/game/fields.js');
const { RNG } = await import('../js/util.js');
const M = await import('../js/game/manager.js');
const SCHED = await import('../js/game/schedule.js');
const { seasonSchedule } = SCHED;
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

const DT = 0.6; // coarse steps keep the suite quick
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });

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

// a senior with a given level of ability and a given set of results
function senior(level, results) {
  const c = make();
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = level;
  c.year = 4;
  for (const [key, place, time] of results) c.history.push({ s: c.season, tier: 'hs', year: 4, week: 9, meet: key, key, course: 'lavern', dist: 5000, of: 150, place, time });
  return c;
}

test('recruiting: offers scale with results', () => {
  const star = senior(76, [['state', 1, 880], ['regional', 2, 890], ['nationals', 4, 900], ['big', 2, 895]]);
  const mid = senior(60, [['state', 14, 960], ['big', 20, 975]]);
  const weak = senior(44, [['state', 120, 1150]]);
  assert.ok(R.recruitScore(star) > R.recruitScore(mid) && R.recruitScore(mid) > R.recruitScore(weak));
  // a season of interest building, then signing day
  for (const c of [star, mid, weak]) { for (let w = 0; w < 8; w++) R.recruitWeek(c); R.signingDay(c); }
  const real = (c) => R.signingOptions(c).filter((o) => !o.walkOn);
  const full = (c) => real(c).filter((o) => o.schol === 'full').length;
  assert.ok(real(star).length >= 8, `a star gets many offers (${real(star).length})`);
  assert.ok(real(star).length > real(mid).length, 'more offers for better results');
  assert.ok(full(star) > full(mid), 'and more full scholarships');
  // (Division II, III and NAIA schools recruit further down: a weak senior hears from them, and from few in Division I)
  const d1 = (c) => real(c).filter((o) => programById(o.pid).div === 'D1');
  assert.ok(d1(weak).length <= 1, `a weak senior gets few Division I offers or none (${d1(weak).length})`);
  const wk = R.signingOptions(weak);
  assert.ok(wk.length >= 2 && (wk.some((o) => o.walkOn) || real(weak).length >= 3), 'but always has somewhere to go (a walk-on spot if few offers)');
  assert.ok(Math.max(...real(star).map((o) => programById(o.pid).prestige)) > Math.max(0, ...real(mid).map((o) => programById(o.pid).prestige)), 'the best programmes want the star');
  assert.ok(star.recruit.inbox.some((m) => m.kind === 'letter') && star.recruit.inbox.some((m) => m.kind === 'offer'), 'letters and offers land in the inbox');
});

test('recruiting: official visits, commitment and signing', () => {
  const c = senior(70, [['state', 3, 900], ['regional', 6, 905]]);
  for (let w = 0; w < 8; w++) R.recruitWeek(c);
  const offered = Object.keys(c.recruit.offers);
  assert.ok(offered.length > 0, 'a good senior has offers during the season');
  const pid = offered[0];
  const card0 = R.programCard(c, pid);
  assert.equal(card0.roster, null, 'the roster is hidden before a visit');
  const left = c.recruit.visitsLeft;
  const rep = R.takeVisit(c, pid);
  assert.ok(rep && rep.spot >= 1, 'the visit reports where you would sit on the roster');
  assert.equal(c.recruit.visitsLeft, left - 1);
  assert.equal(R.takeVisit(c, pid), null, 'one official visit per school');
  const card = R.programCard(c, pid);
  assert.ok(card.roster.length >= 10 && card.visit);
  assert.ok(R.commit(c, pid));
  assert.equal(c.recruit.committed, pid);
  // signing day at the end of senior year
  c.wi = c.sched.length;
  assert.equal(K.endSeason(c), 'recruit');
  const opts = K.collegeOffers(c);
  assert.equal(opts[0].progId, pid, 'the commitment comes first on signing day');
  K.goToCollege(c, opts[0]);
  assert.equal(c.tier, 'college');
  assert.equal(c.prog, pid);
  assert.equal(c.team.id, pid);
  assert.equal(c.phase, null);
  assert.equal(c.mates.length, 13);
  assert.equal(c.recruit.signed, pid);
  // the roster you saw on the visit is the one you join
  assert.deepEqual(c.mates.map((m) => m.last).sort(), card.roster.map((m) => m.last).sort());
  const meets = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  assert.ok(meets.some((m) => m.key === 'conf' && m.champ) && meets.some((m) => m.key === 'regional' && m.qualify) && meets.some((m) => m.key === 'nationals' && m.course === 'lavern' && m.needs === 'regional'));
  assert.ok(meets.some((m) => m.course === 'zimmer' && m.big));
  assert.equal(c.rivals.filter((rv) => rv.team.id === pid).length, 0, 'rivals are never your teammates');
});

test('a senior high school season, signing day and a full college season simulate', () => {
  const c = make({ sex: 'F', talent: 'phenom' });
  c.year = 4; c.ath.a.end += 12;
  assert.equal(playSeason(c), 'season-end');
  assert.equal(K.endSeason(c), 'recruit');
  const opts = K.collegeOffers(c);
  assert.ok(opts.length >= 1);
  K.goToCollege(c, opts[0]);
  assert.equal(c.sched.length, 14);
  assert.ok(K.mySpot(c) >= 1);
  assert.ok(K.collegePoll(c).length === programsFor('F', programById(c.prog).div).length, 'the poll is the division\'s');
  assert.equal(playSeason(c), 'season-end');
  const rows = K.seasonSummary(c);
  assert.ok(rows.length >= 6, `college meets recorded (${rows.length})`);
  for (const h of rows) assert.ok(h.place ? h.time > 0 : ['injured', 'resting', 'not-selected', 'redshirt'].includes(h.why), JSON.stringify(h));
  const w6k = rows.find((h) => h.place && h.key === 'conf');
  if (w6k) assert.equal(w6k.dist, 6000, 'college women race 6K');
  assert.ok(c.formHist.length > 0 && c.formHist.every((f) => Number.isFinite(f.f)), 'form is tracked every week');
  assert.ok(rows.filter((h) => h.place).every((h) => h.form != null), 'race-day form is recorded with each result');
  assert.equal(K.endSeason(c), 'offseason');
  assert.equal(K.classLabel(c).startsWith('Sophomore'), true);
  assert.ok(K.stayInSchool(c));
  assert.equal(c.phase, null);
  assert.equal(c.wi, 0);
});

test('college: redshirting keeps a year of eligibility', () => {
  const c = make();
  c.year = 4; c.wi = c.sched.length;
  K.endSeason(c);
  K.goToCollege(c, K.collegeOffers(c)[0]);
  assert.ok(K.canRedshirt(c));
  assert.ok(K.redshirt(c));
  const e = c.sched.find((x) => x.type === 'meet' && !x.meet.open).meet;
  assert.equal(K.squadFor(c, e).runs, false, 'redshirts sit out the varsity meets');
  const o = c.sched.find((x) => x.type === 'meet' && x.meet.open).meet;
  assert.ok(K.squadFor(c, o).unattached, 'and race the open meets unattached');
  c.wi = c.sched.length;
  assert.equal(K.endSeason(c), 'offseason');
  assert.equal(c.colSeasons, 0);
  assert.match(K.classLabel(c), /^Redshirt freshman/);
});

test('the transfer portal moves you to a new programme', () => {
  const c = make({ region: 'Southwest', school: HS_TEAMS.Southwest[0] });
  c.year = 4; c.wi = c.sched.length;
  K.endSeason(c);
  const low = [...PROGRAMS].sort((a, b) => a.prestige - b.prestige)[0];
  K.goToCollege(c, { progId: low.id, schol: 'partial' });
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 80; // a breakout season
  c.history.push({ s: c.season, tier: 'college', year: 1, key: 'nationals', meet: 'NCAA Championships', course: 'lavern', dist: 10000, place: 6, time: 1750, of: 200 });
  c.wi = c.sched.length;
  assert.equal(K.endSeason(c), 'offseason');
  const shown = R.portalOffers(c); // (the stay-or-go page's list)
  const portal = K.enterPortal(c);
  assert.deepEqual(portal.offers, shown, 'the schools on the stay-or-go page are the ones the portal gives');
  assert.equal(c.phase, 'portal');
  assert.ok(portal.offers.length >= 3, 'other programs want a breakout runner');
  assert.ok(!portal.offers.some((o) => o.pid === low.id));
  const target = portal.offers.map((o) => programById(o.pid)).find((p) => p.region !== low.region && p.phil !== low.phil) || programById(portal.offers[0].pid);
  const oldMates = c.mates.map((m) => m.last).join();
  assert.ok(K.transferTo(c, target.id));
  assert.equal(c.prog, target.id);
  assert.equal(c.team.name, target.name);
  assert.equal(c.phase, null);
  assert.equal(c.transfers, 1);
  assert.notEqual(c.mates.map((m) => m.last).join(), oldMates, 'new teammates');
  assert.equal(c.sched.find((e) => e.type === 'meet').meet.course, target.home, 'the home opener is at the new school');
  assert.equal(c.colSeasons, 1, 'eligibility carries over');
  // the season after a transfer plays normally
  const e = c.sched.find((x) => x.type === 'meet');
  c.wi = c.sched.indexOf(e);
  K.advanceWeek(c);
  const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT);
  K.recordMeet(c, r, e.meet);
  assert.ok(r.teams[target.id], 'racing for the new team');
});

test('old saves load: missing fields are filled in and nothing crashes', () => {
  // a high school save from before recruiting existed
  const hs = make();
  for (const k of ['recruit', 'formHist', 'news']) delete hs[k];
  hs.v = 1; hs.year = 3; hs.wi = 3;
  localStorage.setItem('harrier.career', JSON.stringify(hs));
  const a = K.loadCareer();
  assert.ok(a.recruit && a.recruit.visitsLeft === R.VISITS && Array.isArray(a.formHist));
  assert.equal(a.v, 2);
  K.advanceWeek(a); K.nextWeek(a);

  // a college save in the old shape: team carries the scholarship label, old 12-week schedule
  const col = make();
  // (Cascade State was one of the fictional schools of earlier versions: it maps to Oregon)
  const t = ['Cascade State', 'CSU', '#14532d', '#facc15', 92, 'Northwest'];
  Object.assign(col, { tier: 'college', year: 2, season: 6, wi: 0, phase: null, team: { id: 'cCSU', name: t[0], short: t[1], colors: [t[2], t[3]], prestige: t[4], region: t[5], scholarship: 'Full scholarship', kitStyle: 'stripe' } });
  col.sched = seasonSchedule('college', 'Northwest', 6);
  col.plan = { focus: 'base', miles: 65 };
  for (const k of ['recruit', 'formHist', 'news', 'prog', 'schol', 'colSeasons', 'col']) delete col[k];
  col.v = 1;
  localStorage.setItem('harrier.career', JSON.stringify(col));
  const b = K.loadCareer();
  assert.equal(b.prog, 'cORE');
  assert.equal(b.team.name, 'Oregon');
  assert.equal(b.team.conf, 'b1g');
  assert.equal(b.schol, 'full');
  assert.equal(b.colSeasons, 1);
  assert.match(K.classLabel(b), /^Sophomore/);
  // its old-format meets still race
  const meets = b.sched.filter((e) => e.type === 'meet');
  for (const e of [meets[0], meets.find((x) => x.meet.key === 'conf'), meets.find((x) => x.meet.key === 'regional')]) {
    b.wi = b.sched.indexOf(e);
    K.advanceWeek(b);
    const r = K.buildMeet(b, e.meet); r.simulateToEnd(DT);
    K.recordMeet(b, r, e.meet);
  }
  b.wi = b.sched.length; b.colSeasons = 3;
  assert.equal(K.endSeason(b), 'pro-decision');
  K.turnPro(b);
  assert.equal(b.tier, 'pro');

  // a save from the college-program version, mid-season at a fictional school
  const v2 = make();
  v2.year = 4; v2.wi = v2.sched.length; K.endSeason(v2);
  K.goToCollege(v2, K.collegeOffers(v2)[0]);
  Object.assign(v2, { prog: 'cMAU', wi: 4, team: { ...v2.team, id: 'cMAU', name: 'Mesa Alta', short: 'MAU', region: 'West', conf: 'desert' } });
  v2.col.str = { cMAU: 2, cCSU: 1 };
  v2.recruit.offers = { cMAU: { schol: 'full' }, cWSU: { schol: 'partial' } };
  v2.recruit.committed = v2.recruit.signed = 'cMAU';
  v2.rivals[0].team = { id: 'cCSU', name: 'Cascade State', short: 'CSU', colors: ['#14532d', '#facc15'], region: 'Northwest', conf: 'cascadia' };
  for (const e of v2.sched) if (e.meet?.pool === 'region') e.meet.region = 'West';
  localStorage.setItem('harrier.career', JSON.stringify(v2));
  const g = K.loadCareer();
  assert.equal(g.prog, 'cNAU');
  assert.equal(g.team.name, 'Northern Arizona');
  assert.equal(g.recruit.committed, 'cNAU');
  assert.deepEqual(Object.keys(g.recruit.offers).sort(), ['cBYU', 'cNAU']);
  assert.equal(g.rivals[0].team.name, 'Oregon');
  assert.equal(g.wi, 4);
  assert.ok(g.sched.filter((e) => e.meet?.pool === 'region').every((e) => e.meet.region === 'Mountain'), 'the calendar is rebuilt for the real program');
  assert.ok(g.sched.some((e) => e.meet?.name === 'Big Sky Championship'));
  assert.ok(K.collegePoll(g).some((r) => r.me && Number.isFinite(r.pts)));
  const ge = g.sched.find((x) => x.type === 'meet' && x.meet.key === 'conf');
  g.wi = g.sched.indexOf(ge); K.advanceWeek(g);
  const gr = K.buildMeet(g, ge.meet); gr.simulateToEnd(DT); K.recordMeet(g, gr, ge.meet);

  // an old save waiting on signing day
  const sd = make();
  delete sd.recruit; sd.year = 4; sd.wi = sd.sched.length; sd.phase = 'recruit';
  for (const k of Object.keys(sd.ath.a)) sd.ath.a[k] = 66;
  localStorage.setItem('harrier.career', JSON.stringify(sd));
  const s = K.loadCareer();
  const offers = K.collegeOffers(s);
  assert.ok(offers.length >= 1 && offers.every((o) => o.name && o.scholarship));
  K.goToCollege(s, offers[0]);
  assert.equal(s.tier, 'college');

  // junk never throws
  localStorage.setItem('harrier.career', JSON.stringify({ hello: 1 }));
  assert.equal(K.loadCareer(), null);
  localStorage.setItem('harrier.career', '{not json');
  assert.equal(K.loadCareer(), null);
  localStorage.removeItem('harrier.career');
});

test('fitness shows up on race day', () => {
  const c = make();
  while (K.current(c).type !== 'meet') { K.advanceWeek(c); K.nextWeek(c); }
  const fresh = K.projectForm(c);
  c.ath.fatigue = 1.4; c.ath.fitness = 0.3;
  const tired = K.projectForm(c);
  assert.ok(fresh.f > tired.f, 'a tired, unfit runner races worse');
  assert.notEqual(fresh.label, tired.label);
  const e = K.current(c);
  K.advanceWeek(c);
  const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT);
  const out = K.recordMeet(c, r, e.meet);
  assert.ok(out.form && Number.isFinite(out.form.sec), 'the result says what form was worth');
  assert.ok(out.lines.some((l) => /Race-day form/.test(l)));
});

test('college programs are real: every school has a real conference and NCAA region', () => {
  assert.ok(COLLEGES.length >= 40 && COLLEGES.length <= 70, `${COLLEGES.length} programs`);
  const shorts = new Set(), names = new Set();
  for (const t of COLLEGES) {
    const [name, short, c1, c2, prM, prF, region, conf] = t;
    assert.ok(!shorts.has(short) && !names.has(name), `unique: ${name}`);
    shorts.add(short); names.add(name);
    assert.match(c1, /^#[0-9a-f]{6}$/i); assert.match(c2, /^#[0-9a-f]{6}$/i);
    assert.ok(NCAA_REGIONS.includes(region), `${name}: region ${region}`);
    assert.ok(CONFERENCES[conf], `${name}: conference ${conf}`);
    assert.ok(prM > 0 || prF > 0, `${name} has a team`);
    for (const pr of [prM, prF]) assert.ok(pr === 0 || (pr >= 55 && pr <= 99), `${name}: prestige ${pr}`);
    assert.ok(!LEGACY_IDS['c' + short], `${short} does not collide with an old fictional id`);
  }
  assert.ok(!names.has('Mesa Alta') && !names.has('Cascade State'), 'the fictional schools are gone');
  for (const r of NCAA_REGIONS) assert.ok(PROGRAMS.some((p) => p.region === r), `someone in the ${r} region`);
  // (a Division II, III or NAIA conference is here with three or four of its members, a junior college one with a team or more: the region's meet stands in for a small one's)
  for (const [k, conf] of Object.entries(CONFERENCES)) if (!k.startsWith('ind-')) assert.ok(conf.members.length >= ({ D1: 5, J1: 1, J2: 1, J3: 1, CA: 1, NW: 1 }[programById('c' + conf.members[0]).div] ?? 3), `${k} has members`);
  // every old fictional id maps to a real programme with men's and women's teams
  for (const [old, id] of Object.entries(LEGACY_IDS)) { const p = programById(id); assert.ok(p && hasTeam(p, 'M') && hasTeam(p, 'F'), old); assert.equal(programById(old), p); }
  // the altitude programs
  for (const s of ['NAU', 'BYU', 'COLO', 'AFA', 'UNM', 'UTAH', 'CLST', 'MTST', 'WYO']) assert.ok(programById('c' + s).altitude, s);
  assert.ok(!programById('cSTAN').altitude);
  // strength reflects real results, separately for men and women
  const pr = (s, sex) => programById('c' + s).pr[sex];
  assert.ok(pr('NAU', 'M') >= 90 && pr('BYU', 'M') >= 90 && pr('NCST', 'F') >= 90 && pr('WVU', 'F') >= 90);
  assert.ok(pr('NCST', 'F') > pr('NCST', 'M') && pr('NAU', 'M') > pr('NAU', 'F'));
  assert.equal(pr('WVU', 'M'), 0, 'West Virginia has no men\'s team');
});

test('conference meets have enough teams, for men and for women', () => {
  for (const sex of ['M', 'F']) {
    for (const [k, conf] of Object.entries(CONFERENCES)) {
      if (k.startsWith('ind-')) continue; // (in no conference)
      const p = programById('c' + conf.members[0]);
      const ids = confMembers(p, sex);
      assert.ok(ids.length >= (p.div === 'D1' ? 5 : 3), `${k} ${sex}: ${ids.length} teams`);
      // the field a conference championship draws is exactly the conference
      const f = makeField(new RNG(3), { divKey: sex === 'F' ? 'colW' : 'colM', nTeams: ids.length, only: ids, perTeam: 7, ...drawOn(sex, p.div, null, null) });
      assert.deepEqual(Object.keys(f.teams).sort(), [...ids].sort());
    }
    // and every program's career calendar has a real conference meet and regional
    for (const p of programsFor(sex)) {
      const { collegeCareerSchedule } = SCHED;
      const sched = collegeCareerSchedule(p, 3, sex).filter((e) => e.type === 'meet').map((e) => e.meet);
      const conf = sched.find((m) => m.key === 'conf');
      assert.ok(conf.nTeams >= 5 && programsFor(sex).some((q) => q.name === conf.host && q.conf === p.conf), `${p.name}: ${conf.name}`);
      assert.equal(sched.find((m) => m.key === 'regional').name, `${p.dreg} Regional`);
    }
  }
  // regionals fill from the region first, then its neighbors
  const { prefer, near } = regionPrefer('Southeast', 'M');
  const f = makeField(new RNG(5), { divKey: 'colM', nTeams: prefer.length + 4, prefer, near, ...drawOn('M', 'D1', null, null) });
  const ids = Object.keys(f.teams);
  assert.ok(prefer.every((id) => ids.includes(id)), 'the whole region runs');
  assert.ok(ids.every((id) => prefer.includes(id) || near.includes(id)), 'topped up from next door');
  // a men's race never has a women-only program in it
  for (let s = 1; s < 6; s++) assert.ok(!Object.keys(makeField(new RNG(s), { divKey: 'colM', nTeams: 40 }).teams).some((id) => ['cWVU', 'cUTAH', 'cORST'].includes(id)));
});

test('men and women see their own programs', () => {
  const m = make({ sex: 'M' }), w = make({ sex: 'F' });
  // (to a Division I school: the poll is the division's)
  for (const c of [m, w]) { c.year = 4; c.wi = c.sched.length; K.endSeason(c); K.goToCollege(c, K.collegeOffers(c).find((o) => programById(o.progId).div === 'D1') ?? { progId: 'cMICH', schol: 'none' }); }
  assert.ok(!K.collegePoll(m).some((r) => r.id === 'cWVU'));
  assert.ok(K.collegePoll(w).some((r) => r.id === 'cWVU'));
  assert.ok(hasTeam(programById(m.prog), 'M'));
  assert.ok(m.rivals.every((rv) => hasTeam(programById(rv.team.id), 'M')), 'rivals go to schools with a men\'s team');
});

test('an old team-manager save with a fictional college loads as a real program', () => {
  const d = M.newDynasty({ tier: 'college', sex: 'F', team: COLLEGES.find((x) => x[1] === 'WICH'), build: 'contender', coach: 'T' });
  // make it look like an old save at Mesa Alta
  d.team = { id: 'cMAU', name: 'Mesa Alta', short: 'MAU', colors: ['#7c2d12', '#fde68a'], prestige: 94, region: 'West', kitStyle: 'stripe' };
  d.region = 'West';
  d.strength = { cCSU: 3, cBRU: 2.5, cFRU: 1 };
  d.wi = 3;
  localStorage.setItem('harrier.dynasty', JSON.stringify(d));
  const b = M.loadDynasty();
  assert.equal(b.team.id, 'cNAU');
  assert.equal(b.team.name, 'Northern Arizona');
  assert.equal(b.region, 'Mountain');
  assert.equal(b.wi, 3);
  assert.equal(b.strength.cORE, 3, 'old league strengths carry over to the mapped programs');
  assert.ok(Object.keys(b.strength).every((id) => programById(id) && hasTeam(programById(id), 'F')));
  assert.ok(M.teamName(b, 'cCSU').name === 'Oregon');
  const conf = b.sched.find((e) => e.type === 'meet' && e.meet.key === 'conf').meet;
  assert.equal(conf.name, 'Big Sky Championship');
  const e = b.sched.find((x) => x.type === 'meet' && x.meet.key === 'conf');
  const r = M.buildMeet(b, e.meet); r.simulateToEnd(0.6);
  assert.deepEqual(Object.keys(r.teams).sort(), confMembers(programById('cNAU'), 'F').sort(), 'the conference meet is the Big Sky');
  localStorage.removeItem('harrier.dynasty');
});

// --- the body: niggles that build up, injuries, rehab -------------------------------------
const B = await import('../js/game/training.js');
const { courseById } = await import('../js/data/courses.js');
const loads = (c) => ({ ...c.ath.body.load });
// a week of training without the race (the body only; quick)
function trainOnly(c, n = 1) { for (let i = 0; i < n; i++) { K.advanceWeek(c); c.wi = Math.min(c.wi + 1, c.sched.length - 1); } }

// a new career draws its seed (and its races theirs) from Math.random: seed it, so a test runs the same every time
const seeded = (seed, fn) => {
  const g = new RNG(seed), r0 = Math.random;
  Math.random = () => g.next();
  try { return fn(); } finally { Math.random = r0; }
};
test('body: niggles build up from mileage jumps and intensity, and warn before they injure', () => seeded(1, () => {
  // a sensible plan stays quiet
  const calm = make();
  trainOnly(calm, 6);
  assert.ok(Object.values(loads(calm)).every((v) => v < 3), `steady mileage keeps every site below 3: ${JSON.stringify(loads(calm))}`);
  assert.equal(calm.ath.injury, 0);
  // jumping from 35 to 60 miles of intervals: the shin goes first
  const c = make();
  c.plan.miles = 60; c.plan.focus = 'intervals';
  K.advanceWeek(c);
  const b = c.ath.body;
  assert.ok(b.load.shin > 1.5, `a big jump makes the shin sore (${b.load.shin.toFixed(2)})`);
  assert.ok(B.topCauses(c.ath, 'shin').includes('ramp'), 'and says why: jumping your mileage');
  assert.ok(b.load.hamstring > calm.ath.body.load.hamstring, 'fast intervals load the hamstrings');
  // keep going, ignoring it: a flare (a decision) always comes before the injury
  let flareAt = null, injAt = null;
  for (let w = 1; w < 10 && injAt == null; w++) {
    if (b.flare && flareAt == null) flareAt = w;
    if (b.flare) K.setNiggleMode(c, 'train');
    K.advanceWeek(c); c.wi++;
    if (c.ath.injury > 0) injAt = w;
  }
  assert.ok(flareAt != null, 'the niggle flared');
  assert.ok(injAt != null && injAt >= flareAt, `training through it ends in an injury, after the warning (flare raised before week ${flareAt}, injury in week ${injAt})`);
  const inj = b.inj;
  const I = B.INJURIES[inj.type];
  assert.ok(inj.total >= I.min && inj.total <= I.max, `${inj.type}: ${inj.total} weeks is within ${I.min}-${I.max}`);
  assert.ok(b.hist.some((h) => h.kind === 'niggle' && h.choice === 'train') && b.hist.some((h) => h.kind === 'injury'), 'history keeps the flare, the choice and the injury');
}));

test('body: racing loads it too: downhills, hard ground, spikes and back-to-back weeks', () => seeded(1, () => {
  const g = (id) => K.courseGround(courseById(id));
  assert.ok(g('mtsac').hard > g('glendoveer').hard + 0.4, 'dry Mt. SAC is harder ground than muddy Glendoveer');
  assert.ok(g('moesgaard').downhill > g('lavern').downhill, 'Moesgaard has more downhill than LaVern Gibson');
  const down = B.raceInputs({ downhill: g('moesgaard').downhill }), flat = B.raceInputs({ downhill: g('lavern').downhill });
  const sum = (x) => Object.values(x || {}).reduce((s, v) => s + v, 0);
  assert.ok(sum(down.knee) > sum(flat.knee), 'downhills load the knee (ITB)');
  assert.ok(sum(B.raceInputs({ hard: 1 }).shin) > sum(B.raceInputs({ hard: 0 }).shin), 'hard ground loads the shins');
  assert.ok(sum(B.raceInputs({ track: true, event: 1500 }).achilles) > sum(B.raceInputs({}).achilles), 'spikes load the Achilles');
  assert.ok(sum(B.raceInputs({ b2b: true }).shin) > sum(B.raceInputs({}).shin), 'back-to-back races add more');
  assert.ok(B.raceInputs({ falls: 1 }).hip?.fall > 0, 'a fall bangs up the hip');
  // through the career: a race week leaves more on the body than a training week
  const c = make();
  while (K.current(c).type !== 'meet') { K.advanceWeek(c); K.nextWeek(c); }
  const e = K.current(c);
  K.advanceWeek(c);
  const before = Object.values(loads(c)).reduce((s, v) => s + v, 0);
  const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT); K.recordMeet(c, r, e.meet);
  K.nextWeek(c);
  assert.ok(Object.values(loads(c)).reduce((s, v) => s + v, 0) > before + 0.5, 'the race added load');
}));

test('body: the coach\'s philosophy changes how fast niggles build', () => {
  const at = (phil) => {
    const c = make();
    c.year = 4; c.wi = c.sched.length; K.endSeason(c);
    const p = PROGRAMS.find((x) => x.phil === phil && !x.altitude && hasTeam(x, 'M'));
    K.goToCollege(c, { progId: p.id, schol: 'full' });
    c.plan.miles = 95; c.plan.focus = 'base';
    trainOnly(c, 3);
    return Object.values(loads(c)).reduce((s, v) => s + v, 0);
  };
  // averaged over a few athletes: one runner's random make-up can blur the difference
  const mean = (phil) => { let s = 0; for (let i = 0; i < 6; i++) s += at(phil); return s / 6; };
  const big = mean('mileage'), careful = mean('development');
  assert.ok(big > careful * 1.3, `same plan, more load under a high-mileage coach (${big.toFixed(1)}) than a patient one (${careful.toFixed(1)})`);
  assert.ok(K.PHIL_NIGGLE.mileage.siteMul.shin > 1 && K.PHIL_NIGGLE.development.rec > 0);
});

test('body: rest clears a niggle and costs fitness; cross-training keeps more of it', () => {
  const flare = () => {
    const c = make();
    c.ath.fitness = 0.8;
    c.ath.body.load.shin = 3.4; c.ath.body.side.shin = 'left'; c.ath.body.flare = { site: 'shin', level: 3 }; c.ath.body.asked.shin = 3;
    return c;
  };
  const rest = flare(), cross = flare(), through = flare();
  K.setNiggleMode(rest, 'rest'); K.setNiggleMode(cross, 'cross'); K.setNiggleMode(through, 'train');
  assert.equal(K.outThisWeek(rest), 'resting', 'resting means sitting out the meet');
  assert.equal(K.outThisWeek(cross), null, 'you can race while cross-training');
  let restWeeks = 0, crossWeeks = 0;
  for (let w = 0; w < 8; w++) {
    if (rest.ath.body.mode === 'rest') { restWeeks++; trainOnly(rest); }
    if (cross.ath.body.mode === 'cross') { crossWeeks++; trainOnly(cross); }
  }
  assert.equal(rest.ath.body.mode, 'train', 'rest ends once it has settled');
  assert.ok(rest.ath.body.load.shin < 1 && cross.ath.body.load.shin < 1, 'both clear it');
  assert.ok(restWeeks < crossWeeks, `rest clears it faster (${restWeeks} wk) than cross-training (${crossWeeks} wk)`);
  // a week of each, from the same start: rest loses more fitness than cross-training
  const r1 = flare(), c1 = flare();
  K.setNiggleMode(r1, 'rest'); K.setNiggleMode(c1, 'cross');
  K.advanceWeek(r1); K.advanceWeek(c1);
  assert.ok(c1.ath.fitness > r1.ath.fitness, `cross-training keeps more fitness (${c1.ath.fitness.toFixed(3)} vs ${r1.ath.fitness.toFixed(3)})`);
  // training through it: racing on it is slower
  const h = K.hurtPenalty(through);
  assert.ok(h && h.pen > 0 && /shin/.test(h.why[0]), 'racing on a sore shin costs speed, and says so');
  while (K.current(through).type !== 'meet') { through.wi++; }
  through.weekInjured = false; through.weekOut = null;
  const r = K.buildMeet(through, K.current(through).meet);
  assert.ok(r.player.csPen >= h.pen - 1e-9, 'the race gets the CS penalty');
  assert.ok(r.events.some((ev) => /racing on a sore left shin/.test(ev.text)), 'and the race log says why');
});

test('body: injury types and their time out', () => {
  const spec = { shin: [1, 3], achilles: [2, 6], plantar: [2, 6], itb: [1, 4], hamstring: [1, 3], stress: [6, 10], ankle: [1, 3] };
  for (const [type, [lo, hi]] of Object.entries(spec)) {
    assert.deepEqual([B.INJURIES[type].min, B.INJURIES[type].max], [lo, hi], type);
    const seen = new Set();
    for (let s = 1; s < 300; s++) { const w = B.injuryWeeks(type, (s % 11) / 10, new RNG(s)); assert.ok(w >= lo && w <= hi, `${type} ${w}`); seen.add(w); }
    assert.ok(seen.has(lo) && seen.has(hi), `${type} spans its whole range`);
  }
  assert.ok(B.injuryWeeks('achilles', 1, new RNG(3)) > B.injuryWeeks('achilles', 0, new RNG(3)), 'a worse niggle is a longer injury');
  // each site turns into its own injury; only bones crack, and only when loaded up and tired
  const a = make().ath;
  for (const [site, type] of [['achilles', 'achilles'], ['knee', 'itb'], ['hamstring', 'hamstring']]) assert.equal(B.injuryType(a, site, new RNG(1)), type);
  const tired = make().ath;
  for (const s of Object.keys(tired.body.load)) tired.body.load[s] = 3;
  tired.fatigue = 1.4; tired.fitness = 0.3;
  let stress = 0, calm = 0;
  for (let s = 0; s < 400; s++) { if (B.injuryType(tired, 'shin', new RNG(s)) === 'stress') stress++; if (B.injuryType(a, 'shin', new RNG(s)) === 'stress') calm++; }
  assert.ok(stress > 100 && calm < 25, `stress fractures come from high load and low freshness (${stress}/400 vs ${calm}/400)`);
  // rehab: physical therapy gets you back sooner, cross-training later
  const back = (plan) => {
    const c = make();
    c.seed = 42; c.ath.morale = 0.6; c.ath.fitness = 0.7;
    K.injure(c, 'achilles', new RNG(2), { site: 'achilles', sev: 1 });
    K.setRehab(c, plan);
    let w = 0; while (c.ath.injury > 0 && w < 20) { trainOnly(c); w++; }
    return { w, c };
  };
  const rest = back('rest'), physio = back('physio'), cross = back('cross');
  assert.equal(rest.w, 6, 'six weeks of rest for a bad Achilles');
  assert.ok(physio.w < rest.w && cross.w > rest.w, `physio ${physio.w}, rest ${rest.w}, cross ${cross.w}`);
  assert.ok(physio.c.ath.morale < rest.c.ath.morale, 'physical therapy costs campus-job (or part-time job) pay');
  assert.ok(cross.c.ath.fitness > rest.c.ath.fitness, 'cross-training keeps fitness');
  assert.equal(rest.c.ath.body.hist.at(-1).out, 6);
  // a fall: an ankle sprain, 1-3 weeks
  const f = make();
  const inj = K.injure(f, 'ankle', new RNG(9), { cause: 'fall' });
  assert.ok(inj.total >= 1 && inj.total <= 3 && f.ath.injury === inj.total && /ankle/.test(B.siteName(f.ath, 'ankle')));
});

test('body: coming back too early re-injures, and the first races back are slower', () => {
  let early = 0, healed = 0;
  for (let s = 0; s < 30; s++) {
    for (const go of ['early', 'healed']) {
      const c = make(); c.seed = 500 + s;
      K.injure(c, 'shin', new RNG(s), { site: 'shin', sev: 1 });
      K.setRehab(c, 'rest');
      if (go === 'early') { assert.ok(K.returnEarly(c) >= 2); assert.ok(c.ath.body.load.shin >= 2.5, 'the shin is still sore'); assert.ok(K.hurtPenalty(c).pen >= 0.01, 'and racing on it now costs over 1%'); }
      else while (c.ath.injury > 0) trainOnly(c);
      for (let w = 0; w < 5; w++) { trainOnly(c); if (c.ath.injury > 0) { if (go === 'early') early++; else healed++; break; } if (c.ath.body.flare) K.setNiggleMode(c, 'train'); }
    }
  }
  assert.ok(early > healed + 8, `coming back early goes again far more often (${early}/30 vs ${healed}/30)`);
  const c = make();
  K.injure(c, 'hamstring', new RNG(1), { site: 'hamstring' });
  while (c.ath.injury > 0) trainOnly(c);
  const h = K.hurtPenalty(c);
  assert.ok(h && /just back from hamstring strain/.test(h.why.join(' ')), 'the first races back carry a small penalty');
});

test('body: a race run on an injury is slower, even when the week before it puts you out again', () => {
  const slow = (n) => {
    const c = make(); while (!K.meetOf(K.weekNow(c))) { trainOnly(c); }
    if (n) { K.injure(c, 'achilles', new RNG(1), { site: 'achilles', sev: 0.6 }); c.ath.injury = n; assert.equal(K.returnEarly(c), n); }
    const meet = K.meetOf(K.weekNow(c)); K.advanceWeek(c);
    return { pen: K.buildMeet(c, meet).player.csPen ?? 0, again: c.ath.injury };
  };
  const six = slow(6), one = slow(1);
  assert.ok(six.again >= 6, `it goes again, for all the weeks skipped and more: ${six.again}`);
  assert.ok(six.pen >= 0.04 && six.pen <= 0.051, `${six.pen}`); assert.ok(one.pen >= 0.018 && one.pen < six.pen, `${one.pen}`);
});

test('body: what coming back early is said to mean is what happens', () => {
  for (const [type, n] of [['shin', 2], ['achilles', 3], ['achilles', 6], ['ankle', 3]]) {
    let said = 0, was = 0;
    for (let s = 1; s <= 60; s++) {
      const c = make(); c.seed = s * 7919; K.injure(c, type, new RNG(s), { sev: 0.5 }); c.ath.injury = c.ath.body.inj.left = n;
      const then = JSON.stringify(c), q = K.backNow(c); assert.equal(JSON.stringify(c), then, 'asking changes nothing');
      K.returnEarly(c); K.autoPlan(c); assert.equal(K.hurtPenalty(c).pen, q.pen); said += q.p;
      K.advanceWeek(c); if (c.ath.injury > 0) { was++; assert.ok(c.ath.injury >= q.out, `${type} ${n}: out ${c.ath.injury}, said ${q.out}`); }
    }
    assert.ok(Math.abs(said - was) / 60 < 0.15, `${type} ${n}: said ${said / 60}, was ${was / 60}`);
  }
});

test('coach: the order goes by how fast they race, not the overall rating', () => {
  const c = make(), a = c.mates[0], b = c.mates[1], even = Object.fromEntries(Object.keys(a.a).map((k) => [k, 50]));
  c.ran = undefined; for (const m of [a, b]) { m.fitness = 0.8; m.fatigue = 0.2; m.injury = 0; }
  a.a = { ...even, end: 56, kck: 35, iq: 35, con: 35 }; b.a = { ...even, end: 50, kck: 75, iq: 75, con: 75 };
  const at = (m) => K.depthChart(c).findIndex((x) => x.ath.id === m.id);
  assert.ok(at(a) < at(b), 'more endurance is ahead of the better rated');
});

test('body: old saves with injury as a number of weeks migrate', () => {
  const c = make();
  const old = JSON.parse(JSON.stringify(c));
  delete old.ath.body;
  old.ath.injury = 3;
  localStorage.setItem('harrier.career', JSON.stringify(old));
  const m = K.loadCareer();
  assert.equal(m.ath.injury, 3, 'still out three weeks');
  assert.equal(m.ath.body.inj.type, 'knock');
  assert.equal(m.ath.body.inj.left, 3);
  assert.deepEqual(Object.keys(m.ath.body.load).sort(), Object.keys(B.SITES).sort());
  assert.equal(K.outThisWeek(m), 'injured');
  trainOnly(m, 3);
  assert.equal(m.ath.injury, 0, 'heals on schedule');
  assert.equal(m.ath.body.inj, null);
  // a healthy old save, and a mangled one
  const ok = JSON.parse(JSON.stringify(c)); delete ok.ath.body; ok.ath.injury = 0;
  const okm = K.migrateCareer(ok);
  assert.equal(okm.ath.body.inj, null);
  assert.ok(Object.values(okm.ath.body.load).every((v) => v === 0));
  const bad = JSON.parse(JSON.stringify(c)); bad.ath.body = { load: { shin: 'x', foot: null }, hist: 'nope', inj: 7, mode: 'sprint' }; bad.ath.injury = '2';
  const bm = K.migrateCareer(bad);
  assert.equal(bm.ath.injury, 2);
  assert.equal(bm.ath.body.load.shin, 0);
  assert.equal(bm.ath.body.mode, 'train');
  assert.ok(Array.isArray(bm.ath.body.hist));
  assert.equal(bm.ath.body.inj.left, 2);
  trainOnly(bm, 2);
  assert.equal(bm.ath.injury, 0);
  // tests and other code still set ath.injury directly: the body keeps up
  const d = make();
  K.injure(d, 'itb', new RNG(4), { site: 'knee' });
  d.ath.injury = 0;
  K.syncBody(d);
  assert.equal(d.ath.body.inj, null);
  localStorage.removeItem('harrier.career');
});
