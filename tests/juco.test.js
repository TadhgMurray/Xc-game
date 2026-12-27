// The junior colleges, writing to colleges and the school picker: two seasons at most, a place there for everyone, their own meets,
// a four-year school after them with two seasons left, and coaching one.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const P = await import('../js/game/programs.js'), K = await import('../js/game/career.js'), R = await import('../js/game/recruiting.js');
const M = await import('../js/game/manager.js'), TC = await import('../js/game/teamCareer.js'), T = await import('../js/game/track.js'), I = await import('../js/game/indoor.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { collegeCareerSchedule, shortMeet } = await import('../js/game/schedule.js');
const { honorsAt } = await import('../js/game/awards.js'), { goalsOf } = await import('../js/game/goal.js'), { findSchools } = await import('../js/ui/schoolPick.js');

const runner = (o = {}) => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'M', region: 'Heartland', state: 'IA', school: HS_TEAMS.Heartland[0], archetype: 'balanced', talent: 'walkon', tactic: 'pack', seed: 12, ...o });
const finish = (c) => { c.wi = c.sched.length; return K.endSeason(c); };
const signing = (o) => { const c = runner(o); c.year = 4; finish(c); return c; };
const atJuco = (id = 'cIWCC', o = {}) => { const c = signing(o); K.goToCollege(c, { progId: id, schol: 'partial' }); return c; };
const JUCO = P.DIVS.filter((d) => P.DIVISIONS[d].juco);

test('288 junior colleges in five kinds, each with its own distances and meets', () => {
  const all = P.PROGRAMS.filter((p) => P.isJuco(p));
  assert.equal(all.length, 288); assert.deepEqual(JUCO, ['J1', 'J2', 'J3', 'CA', 'NW']);
  for (const p of all) {
    assert.ok(P.CONFERENCES[p.conf], p.name); assert.match(p.state, /^[A-Z]{2}$/, p.name); assert.equal(P.yearsAt(p), 2);
    for (const sex of ['M', 'F']) {
      if (!p.pr[sex]) continue;
      const D = P.DIVISIONS[p.div], meets = collegeCareerSchedule(p, 3, sex).flatMap((e) => (e.type === 'meet' ? [e.meet] : [])), conf = meets.find((m) => m.key === 'conf'), last = meets.at(-1);
      assert.equal(last.name, D.champ, p.name); assert.equal(last.key, 'nationals');
      assert.ok(conf && P.confMembers(p, sex).includes(p.id) && P.confMembers(p, sex).length >= 5, `${p.name} ${sex}: ${P.confMembers(p, sex).length} at ${conf?.name}`);
      assert.ok(meets.every((m) => m.dists[sex] === D.dists[sex] && !m.champDist), `${p.name}: one distance all season`);
      assert.ok(P.NATIONALS[p.div].teams * 7 + P.NATIONALS[p.div].indiv <= 300, 'no field too big for a phone');
    }
  }
  assert.deepEqual([P.DIVISIONS.J1.dists.M, P.DIVISIONS.J1.dists.F, P.DIVISIONS.CA.dists.M, P.DIVISIONS.NW.dists.F], [8000, 5000, 6437, 6000]);
});

test('the four-year schools and their recruiting are as they were', () => {
  assert.ok(P.programsFor('M', null).every((p) => !P.isJuco(p)) && P.programsFor('M', 'juco').every((p) => P.isJuco(p)));
  const c = signing();
  assert.ok(R.radar(c).every((p) => !P.isJuco(p)));
  assert.ok(R.signingOptions(c).every((o) => !P.isJuco(P.programById(o.pid))));
  assert.ok(TC.collegeChoices({ w: 2 }).every((p) => !P.isJuco(p)), 'a team career goes to one college for four years');
});

test('signing day: junior colleges near home for everyone, offers or none', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const o = R.jucoOptions(signing({ seed }));
    assert.ok(o.length >= 3 && o.length <= 6); assert.equal(new Set(o.map((x) => x.pid)).size, o.length);
    assert.ok(o.slice(0, 3).every((x) => P.programById(x.pid).state === 'IA'), 'the nearest first');
    for (const x of o) if (['J3', 'CA'].includes(P.programById(x.pid).div)) assert.equal(x.schol, 'none');
  }
});

test('two seasons there, then a four-year school with two left', () => {
  const c = atJuco();
  assert.equal(K.classLabel(c), 'Freshman (junior college)'); assert.equal(K.canRedshirt(c), false);
  assert.ok(c.mates.every((m) => m.yr <= 2));
  c.history.push({ s: c.season, tier: 'college', year: 1, week: 12, meet: 'NJCAA Division I Championships', key: 'nationals', course: 'ames', dist: 8000, of: 260, place: 2, time: 1500 });
  assert.equal(finish(c), 'offseason'); assert.equal(K.mustMove(c), false);
  assert.ok(K.stayInSchool(c)); assert.equal(K.classLabel(c), 'Sophomore (junior college)'); assert.ok(c.mates.every((m) => m.yr <= 2));
  assert.equal(finish(c), 'portal'); assert.ok(K.mustMove(c));
  assert.equal(K.stayInSchool(c), false); assert.equal(K.returnFromPortal(c), false);
  assert.ok(c.portal.offers.length >= 3 && c.portal.offers.every((o) => !P.isJuco(P.programById(o.pid))));
  assert.ok(K.transferTo(c, c.portal.offers[0].pid));
  assert.equal(K.classLabel(c), 'Junior (college)'); assert.equal(c.colSeasons, 2);
  assert.ok(c.rivals.filter((r) => !r.out).every((r) => !P.isJuco(P.programById(r.team.id))), 'the rivals move on too');
  assert.equal(finish(c), 'offseason'); K.stayInSchool(c);
  assert.equal(finish(c), 'pro-decision'); assert.equal(c.colSeasons, 4);
  assert.equal(K.proOffer(c).best, 99, 'a junior college place is not an NCAA one');
});

test('leaving after one year keeps three', () => {
  const c = atJuco('cIWCC', { talent: 'prospect' });
  finish(c); K.enterPortal(c);
  c.portal.offers = [{ pid: 'cISU', schol: 'partial' }];
  assert.ok(K.transferTo(c, 'cISU')); assert.equal(K.classLabel(c), 'Sophomore (college)'); assert.equal(c.colSeasons, 1);
  assert.ok(goalsOf(c).opts.every((g) => g.k !== 'place' || !g.was), 'last year’s place was at another championship');
});

test('nobody is left with nowhere to go, and a higher place brings more coaches', () => {
  let few = 0, many = 0;
  for (let seed = 1; seed <= 10; seed++) for (const place of [180, 1]) {
    const c = atJuco('cIWCC', { seed });
    for (const k in c.ath.a) if (typeof c.ath.a[k] === 'number') c.ath.a[k] = place === 1 ? 62 : 30;
    c.history.push({ s: c.season, tier: 'college', year: 1, week: 12, meet: 'NJCAA Division I Championships', key: 'nationals', course: 'ames', dist: 8000, of: 260, place, time: 1500 });
    c.colSeasons = 2;
    const n = R.moveOn(c).length;
    assert.ok(n >= 3 && n <= 10, `${n}`);
    if (place === 1) many += n; else few += n;
  }
  assert.ok(many > few * 1.5, `${many} and ${few}`);
});

test('track: no indoor season in California or the Northwest', () => {
  for (const d of JUCO) {
    const c = atJuco(P.programsFor('M', d)[0].id); c.wi = c.sched.length;
    assert.equal(T.canStartIndoor(c), !P.DIVISIONS[d].noIndoor, d);
    if (P.DIVISIONS[d].noIndoor) assert.match(I.noIndoorWhy(c), /no indoor season/);
    T.startTrack(c);
    assert.ok(c.sched.some((e) => e.meet?.name === `${P.DIVISIONS[d].label} Outdoor Championships`), d);
  }
});

test('honors and short names', () => {
  const at = (meet, key = 'nationals') => honorsAt('college', key, meet)[0];
  assert.deepEqual([at('NJCAA Division I Championships').to, at('NJCAA Division II Championships').to, at('CCCAA State Championships').to, at('NWAC Championships').to], [15, 25, 14, 7]);
  assert.equal(at('NJCAA Division I Championships').label, 'NJCAA All-American'); assert.equal(at('NCAA Championships').label, 'NCAA All-American'); assert.equal(at('NCAA Championships').to, 40);
  assert.equal(shortMeet('NJCAA Division I Championships'), 'Nationals'); assert.equal(shortMeet('Region 11 Championship'), 'the regional'); assert.equal(shortMeet('NCAA Championships'), 'NCAAs');
});

test('writing: ten colleges, as a junior or senior; a coach looks, and never offers for it', () => {
  const c = runner({ talent: 'prospect', seed: 5 });
  assert.equal(R.canWrite(c), false, 'not as a freshman'); c.year = 3;
  const far = R.radar(c), list = P.programsFor('M', null).filter((p) => !far.includes(p)).slice(0, 11), offers = Object.keys(c.recruit.offers).length;
  assert.equal(R.writeTo(c, 'cIWCC'), null, 'a junior college has a place anyway');
  for (const p of list.slice(0, 10)) assert.ok(R.writeTo(c, p.id), p.name);
  assert.equal(R.writeTo(c, list[0].id), null, 'once each'); assert.equal(R.writeTo(c, list[10].id), null, 'ten in all'); assert.equal(R.canWrite(c), false);
  assert.ok(list.slice(0, 10).every((p) => R.radar(c).includes(p)));
  assert.equal(Object.keys(c.recruit.offers).length, offers);
  assert.equal(c.recruit.inbox.filter((m) => /answered$/.test(m.title)).length, 10);
});

test('coaching one: everyone leaves after two years', () => {
  const team = P.COLLEGE_ROWS.find((t) => t[1] === 'IWCC'), d = M.newDynasty({ tier: 'college', sex: 'M', team, build: 'contender', coach: 'C' });
  assert.equal(M.yearsOf(d), 2); assert.ok(d.roster.every((a) => a.yr <= 2));
  const second = d.roster.filter((a) => a.yr === 2).map((a) => a.id);
  d.wi = d.sched.length; M.beginOffseason(d);
  assert.ok(d.roster.every((a) => a.yr === 2 && !second.includes(a.id)));
  assert.ok(d.log.some((l) => /done here after two years/.test(l.text)));
});

test('the picker: by name, state, conference and division, the strongest first', () => {
  const ask = (o) => findSchools(P.PROGRAMS, { q: '', state: '', conf: '', div: '', sex: 'M', ...o });
  assert.equal(ask({ q: 'mines', div: 'D2' })[0].name, 'Colorado Mines');
  assert.ok(ask({ q: 'saint thomas' }).some((p) => p.name.startsWith('St. Thomas'))); assert.deepEqual(ask({ q: 'st. thomas' }), ask({ q: 'saint thomas' }));
  assert.ok(ask({ div: 'juco', state: 'KS' }).every((p) => P.isJuco(p) && p.state === 'KS'));
  assert.equal(ask({ div: 'juco' }).length, P.programsFor('M', 'juco').length);
  const all = ask({}); assert.ok(all.every((p, i) => !i || all[i - 1].pr.M >= p.pr.M)); assert.equal(ask({ q: 'zzzz' }).length, 0);
});

test('from a junior college the best teams call as they would any transfer, not more', () => {
  let paid = 0;
  for (let seed = 1; seed <= 12; seed++) for (const ovr of [66, 70, 74]) {
    const c = atJuco('cIWCC', { seed });
    for (const k in c.ath.a) if (typeof c.ath.a[k] === 'number') c.ath.a[k] = ovr;
    c.history.push({ s: c.season, tier: 'college', year: 1, week: 12, meet: 'NJCAA Division I Championships', key: 'nationals', course: 'ames', dist: 8000, of: 260, place: 3, time: 1500 });
    const best = R.portalOffers(c).filter((o) => P.prestigeOf(P.programById(o.pid), 'M') >= 85);
    assert.ok(best.length <= 6, `${best.length} of them`); paid += R.portalOffers(c).filter((o) => o.schol === 'full').length;
  }
  assert.ok(paid > 36, 'the ones that pay still call');
});

test('coaching a small four-year school: a season moves its prestige a point or two', () => {
  for (const name of ['Earlham', 'Caltech', 'Penn State Altoona']) {
    const d = M.newDynasty({ tier: 'college', sex: 'M', team: P.COLLEGE_ROWS.find((t) => t[0] === name), build: 'contender', coach: 'C' }), was = d.prestige;
    d.wi = d.sched.length; M.beginOffseason(d);
    assert.ok(was < 53 && Math.abs(d.prestige - was) <= 3, `${name}: ${was} to ${d.prestige}`);
  }
  const d = M.newDynasty({ tier: 'college', sex: 'M', team: P.COLLEGE_ROWS.find((t) => t[0] === 'Earlham'), build: 'contender', coach: 'C' });
  d.prestige = 50; d.wi = d.sched.length; M.beginOffseason(d);
  assert.ok(d.prestige >= 50, 'one already lifted stays where it is');
});
