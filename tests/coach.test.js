// Coach mode: a small group of athletes, each a career driven from the coach's save.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const C = await import('../js/game/coach.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');

// a coach with two athletes signed at the start of the year
function twoAthletes(seed = 11) {
  const g = C.newCoach({ name: 'Coach Test', region: 'Midwest', seed });
  assert.equal(g.prospects.length, 3, 'three prospects to pick from');
  assert.ok(C.signProspect(g, g.prospects[0].id));
  assert.equal(C.signProspect(g, g.prospects[0].id), null, 'room for one at the start');
  g.rep = C.REP_STEPS[0]; // as if the name had grown
  C.refreshProspects(g);
  assert.ok(C.signProspect(g, g.prospects[1].id));
  return g;
}

test('coach: a cross country season for two athletes, week by week', () => {
  const g = twoAthletes();
  assert.equal(g.squad.length, 2);
  assert.ok(g.squad.every((e) => e.c.coached && C.stage(e.c) === 'season'), 'both start racing this season');
  // skip one athlete's first meet
  const a = g.squad[0], wi = a.c.sched.findIndex((x) => x.type === 'meet');
  assert.ok(C.setSkip(g, a.id, wi));
  assert.ok(C.isSkipped(a.c, a.c.sched[wi]));
  let weeks = 0, races = 0, plans = 0, calls = 0;
  while (C.active(g).length && weeks < 30) {
    const p = C.startWeek(g);
    assert.equal(Object.keys(p.reports).length, C.active(g).length, 'a report for each athlete racing');
    let job;
    while ((job = C.nextJob(g))) {
      const race = C.buildJob(g, job);
      const pv = C.fieldPreview(race);
      assert.ok(pv.exp >= 1 && pv.exp <= pv.of && pv.watch.length > 0);
      const rc = C.prepRace(g, race, { k: ['kick', 'front', 'even', 'follow'][races % 4], who: pv.watch[0].id });
      const R = race.runners.find((r) => r.ath.id === 'me');
      assert.equal(R.isPlayer, false, 'the coach watches; nobody steers');
      if (rc.followed) { plans++; if (rc.plan.k === 'follow') assert.equal(R.packLeader, pv.watch[0].id); }
      // a call from the side half way
      while (!race.done && race.t < 300) race.step(0.6);
      if (C.callOrder(g, race, 'push').ok) calls++;
      race.simulateToEnd(0.6);
      const lines = C.finishJob(g, race);
      assert.ok(lines.some((l) => /expected about/.test(l.t)), 'the result against what was expected');
      assert.ok(!lines.some((l) => /^You\b|\byou (are|were|ran|beat)\b/.test(l.t)), `written about the athlete: ${lines.map((l) => l.t).join(' | ')}`);
      races++;
    }
    C.endWeek(g);
    weeks++;
  }
  assert.ok(weeks >= 8 && weeks < 30, `weeks: ${weeks}`);
  assert.ok(races >= 8, `races: ${races}`);
  assert.ok(plans > 0, 'race plans are followed some of the time');
  assert.ok(calls >= 0);
  assert.equal(a.races.filter((r) => r.meet === a.c.sched[wi].meet.name).length, 0, 'the skipped meet was not raced');
  for (const e of g.squad) {
    assert.equal(C.stage(e.c), 'winter', 'cross country over: indoors, track or rest');
    assert.ok(e.races.length >= 3);
    assert.ok(e.trust >= 0 && e.trust <= 100);
  }
  assert.ok(g.rep > C.START_REP, `results grow the coach's name: ${g.rep}`);
});

test('coach: trust falls with overtraining', () => {
  const g = C.newCoach({ seed: 3 });
  const e = C.signProspect(g, g.prospects[0].id);
  // far too much: the hardest week at the top of the high school range, every week
  e.c.plan.auto = false; e.c.plan.focus = 'threshold'; e.c.plan.miles = 75;
  const t0 = e.trust;
  let hurt = false;
  for (let k = 0; k < 6; k++) {
    const rep = C.simWeek(g)[e.id];
    hurt ||= (rep?.lines || []).some((l) => /legs are dead|tired|got hurt/.test(l.t));
  }
  assert.ok(hurt, 'they say so');
  assert.ok(e.trust < t0 - 3, `trust ${t0} -> ${e.trust}`);
  assert.ok(C.callChance({ trust: 90 }) > C.callChance({ trust: 30 }), 'calls are answered more by those who trust you');
  assert.ok(C.planChance({ trust: 50, follow: 0.9 }) > C.planChance({ trust: 50, follow: 0.3 }), 'some stick to plans more than others');
});

// race one week with the plan, set what was expected, and return the trust change
function planRace(g, e, expFrom) {
  while (K.current(e.c).type !== 'meet' || K.meetSkipped(e.c, K.current(e.c))) C.simWeek(g);
  C.startWeek(g);
  const race = C.buildJob(g, C.nextJob(g));
  C.prepRace(g, race, { k: 'even' });
  race.simulateToEnd(0.6);
  const R = race.runners.find((r) => r.ath.id === 'me');
  race.coach.followed = true; race.coach.exp = expFrom(R);
  const t = e.trust;
  C.finishJob(g, race);
  C.endWeek(g);
  return e.trust - t;
}
test('coach: a plan that works earns trust; one that flops costs it', () => {
  const g = C.newCoach({ seed: 4 });
  const e = C.signProspect(g, g.prospects[0].id);
  e.c.plan.auto = true;
  e.trust = 50;
  assert.ok(planRace(g, e, (R) => Math.round(R.place * 1.6) + 4) > 1, 'well ahead of expectations');
  assert.ok(planRace(g, e, (R) => { R.place = Math.max(R.place, 12); return Math.round(R.place * 0.6); }) < -1, 'well behind');
  assert.equal(e.races.length, 2);
  assert.ok(e.races.every((r) => r.plan === 'even' && r.followed));
});

test('coach: reputation grows with results and opens room for more athletes', () => {
  const g = C.newCoach({ seed: 9 });
  assert.equal(C.capacity(g), 1);
  const hs = { tier: 'hs' }, pro = { tier: 'pro' };
  // results are worth more at championships and higher up
  assert.ok(C.raceRep(hs, { champ: 'State' }, 1, 40, 5) > C.raceRep(hs, { name: 'x' }, 1, 40, 5));
  assert.ok(C.raceRep(pro, { big: true }, 3, 20, 6) > C.raceRep(hs, { big: true }, 3, 20, 6));
  assert.equal(C.raceRep(hs, {}, 30, 40, 30), 0, 'a quiet run does nothing for your name');
  // better prospects come with a bigger name
  const low = C.makeProspects(g).map((p) => p.talent);
  g.rep = 60;
  const high = C.makeProspects(g).map((p) => p.talent);
  assert.ok(low.includes('walkon') && high.includes('phenom'), `${low} / ${high}`);
  g.rep = C.REP_STEPS[0]; assert.equal(C.capacity(g), 2);
  g.rep = C.REP_STEPS[2]; assert.equal(C.capacity(g), 4);
  g.rep = 100; assert.equal(C.capacity(g), C.MAX_ATHLETES);
});

test('coach: the year ends, a new one starts, and a second athlete joins', () => {
  const g = C.newCoach({ seed: 21 });
  const e = C.signProspect(g, g.prospects[0].id);
  let guard = 0;
  while (!C.yearOver(g) && guard++ < 60) {
    for (const x of g.squad) {
      const st = C.stage(x.c);
      if (st === 'winter') { if (!C.startTrack(g, x.id)) C.restYear(g, x.id); } else if (st === 'spring') C.restYear(g, x.id);
    }
    if (C.active(g).length) C.simWeek(g);
  }
  assert.ok(C.yearOver(g), 'everyone is done for the year');
  assert.ok(e.c.part === 'track', 'they ran a track season');
  g.rep = Math.max(g.rep, C.REP_STEPS[0] + 4); // room for a second, after the new-year dip
  const ye = C.endYear(g);
  assert.ok(ye && Array.isArray(ye.lines));
  assert.equal(C.yearDecisionsDone(g), true, 'no decisions for a sophomore-to-be');
  C.startYear(g);
  assert.equal(g.year, 2);
  assert.equal(e.c.year, 2, 'a school year on');
  assert.equal(C.stage(e.c), 'season');
  assert.ok(g.prospects.length > 0, 'new prospects for the new year');
  const two = C.signProspect(g, g.prospects[0].id);
  assert.ok(two && g.squad.length === 2);
  assert.notEqual(two.c.team.name, e.c.team.name, 'from another school');
  assert.equal(C.stage(two.c), 'season', 'signed before the season starts, they race this year');
  C.simWeek(g);
  assert.equal(two.c.wi, 1);
});

test('coach: saves load back, old and odd saves are mended, and the career save is untouched', () => {
  localStorage.removeItem('harrier.career');
  const g = twoAthletes(5);
  C.simWeek(g);
  C.saveCoach(g);
  assert.equal(localStorage.getItem('harrier.career'), null, "a coached athlete never writes over the player's career");
  const back = C.loadCoach();
  assert.equal(back.squad.length, 2);
  assert.deepEqual(back.squad.map((e) => e.c.ath.first), g.squad.map((e) => e.c.ath.first));
  assert.equal(back.squad[0].c.wi, g.squad[0].c.wi);
  assert.equal(back.rep, g.rep);
  // the loaded game carries on
  C.simWeek(back);
  assert.equal(back.squad[0].c.wi, g.squad[0].c.wi + 1);
  // a broken or older save
  const odd = C.migrateCoach({ region: 'Nowhere', rep: 'x', squad: [null, { c: null }, { c: back.squad[0].c }], pending: { jobs: 'x' } });
  assert.equal(odd.region, 'Northeast');
  assert.equal(odd.rep, C.START_REP);
  assert.equal(odd.squad.length, 1);
  assert.ok(odd.squad[0].id && odd.squad[0].trust >= 0 && odd.squad[0].c.coached);
  assert.equal(odd.pending, null);
  assert.ok(Array.isArray(odd.prospects) && Array.isArray(odd.alumni) && Array.isArray(odd.log));
  assert.equal(C.migrateCoach(null), null);
  C.deleteCoach();
  assert.equal(C.loadCoach(), null);
});

test('coach: a week a step at a time, a hurt runner\'s team racing without them, is the week in one go', () => {
  const g = twoAthletes();
  while (!C.active(g).some((e) => K.weekNow(e.c).type === 'meet')) C.simWeek(g);
  for (const e of C.active(g)) e.c.ath.injury = 3;
  // (such a race draws its seed: the same draws for both)
  const h = structuredClone(g), at = [], was = Math.random; let k = 0; Math.random = () => (k = (k * 16807 + 11) % 2147483647) / 2147483647;
  C.startWeek(g); k = 0;
  const it = C.startWeekSteps(h); let r = it.next();
  while (!r.done) { at.push(r.value.i / r.value.n); assert.ok(!h.pending, 'not said to be done before it is'); r = it.next(); }
  assert.ok(at.length > 100 && at.every((x, i) => x < 1 && x >= (at[i - 1] ?? 0)), `${at.length} steps`);
  Math.random = was;
  assert.equal(r.value, h.pending); assert.deepEqual(h, g);
});
