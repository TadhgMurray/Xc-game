// The sprints, jumps, throws and head coach's jobs (js/game/tfCoach.js), years of each by the usual plans.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
const C = await import('../js/game/tfCoach.js');
const { programById, programTeam } = await import('../js/game/programs.js');
const { schoolsIn } = await import('../js/game/homeState.js');
const { markOf, markText } = await import('../js/data/marks.js');

const s0 = schoolsIn('PA')[0], hsTeam = { id: s0.id, name: s0.name, short: s0.short, colors: s0.colors, region: s0.region };
const make = (job, tier, sex = 'M', seed = 5) => (tier === 'hs' ? C.newJob({ job, tier, sex, region: s0.region, state: 'PA', team: hsTeam, coach: 'Coach Reyes', seed })
  : C.newJob({ job, tier, sex, region: programById('cMICH').region, team: programTeam(programById('cMICH'), sex), coach: 'Coach Reyes', seed }));
const copy = (d) => C.mend(JSON.parse(JSON.stringify(C.pack(d))));
function year(d) {
  let worst = 0;
  while (true) {
    while (d.wi < d.sched.length) {
      C.train(d);
      if (C.meetNow(d)) { const t = performance.now(); C.runMeet(d); worst = Math.max(worst, performance.now() - t); }
      C.nextWeek(d);
    }
    if (!C.startPart(d)) break;
  }
  return worst;
}

/** one group each, some together, and all of them */
const JOBS = { hs: ['spr', 'jmp+mul', 'thr', 'spr+jmp+mul', 'thr+dist', 'head'], college: ['spr', 'jmp', 'mul', 'thr', 'jmp+mul', 'thr+mul', 'spr+dist', 'dist+jmp+mul+thr', 'head'] };
test('every job at every level, three years, saved and read back', () => {
  for (const tier of ['hs', 'college']) for (const job of JOBS[/** @type {'hs' | 'college'} */ (tier)]) for (const sex of ['M', 'F']) {
    let d = make(job, tier, sex);
    for (let y = 0; y < 3; y++) {
      const worst = year(d);
      assert.ok(worst < 2500, `${worst} ms for a meet`);
      const main = d.results[`${d.season}:${C.mainMeet(d)}`];
      assert.ok(main, 'the main meet was held');
      const rev = C.review(d);
      if (process.env.SHOW) { const k = d.roster.filter((x) => x.g !== 'dist').sort((a, b) => C.kidOvr(b) - C.kidOvr(a))[0]; console.log(tier, job, sex, d.season, `${d.roster.length} athletes`, `${main.own} pts, goal ${rev.goal}`, `team ${main.score}, ${main.teamPlace} of ${main.of}`, `best ${k.first} ${k.ev} ${markText(k.ev, markOf(k.ev, k.prs[k.ev]), { tier })} ${C.kidOvr(k)}`, `rep ${d.rep}`, `${worst.toFixed(0)} ms`, `${(JSON.stringify(C.pack(d)).length / 1000).toFixed(0)} KB`); }
      C.endYear(d);
      d = copy(d);
      if (d.phase === 'jobs') C.answerJob(d, -1);
      assert.equal(d.phase, 'recruit');
      for (const p of [...d.prospects]) if (C.openIn(d, p.g)) C.offer(d, p.id);
      C.closeClass(d);
      assert.equal(d.phase, 'season');
      for (const g of C.groupsOf(job)) assert.equal(C.openIn(d, g), 0);
      assert.ok(C.spotsUsed(d) <= C.spotLimit(d));
    }
  }
});

test('entries: nobody in too many, a relay of four, and you can change them', () => {
  const d = make('head', 'college');
  while (d.part !== 'outdoor') { while (d.wi < d.sched.length) { C.train(d); C.nextWeek(d); } C.startPart(d); }
  d.wi = d.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'tconf');
  const meet = C.meetNow(d), e = C.entriesNow(d, meet), n = {};
  for (const ids of Object.values(e)) for (const id of ids) n[id] = (n[id] ?? 0) + 1;
  assert.ok(Math.max(...Object.values(n)) <= C.PER_MEET);
  assert.equal(e['4x100'].length, 4);
  const id = e['100'][0];
  assert.equal(C.toggle(d, meet, '100', id), null);
  assert.ok(!C.entriesNow(d, meet)['100'].includes(id));
  assert.equal(C.toggle(d, meet, '4x100', d.roster.find((k) => !e['4x100'].includes(k.id)).id), 'A relay has four.');
});

test('a move to another job keeps your name and your seasons', () => {
  const d = make('thr', 'college');
  year(d); d.rep = 90; C.endYear(d);
  assert.ok(d.offers.length, 'offers for a good name');
  const o = d.offers[0], was = d.history.length;
  C.answerJob(d, 0);
  assert.equal(d.team.id, o.id); assert.equal(d.history.length, was); assert.equal(d.career.length, 2);
  C.closeClass(d);
  assert.ok(d.roster.length >= 6);
});

test('distance coaches and runners: team titles from every event from the next season on', async () => {
  const D = await import('../js/game/manager.js'), K = await import('../js/game/career.js'), TF = await import('../js/game/tfCareer.js'), { COLLEGES } = await import('../js/data/names.js'), P = await import('../js/game/pastCoach.js');
  const d = D.newDynasty({ tier: 'college', sex: 'M', region: 'Midwest', team: COLLEGES.find((c) => c[0] === 'Michigan'), build: 'contender', coach: 'Coach Reyes' });
  assert.equal(d.allEv, 1);
  const raw = JSON.parse(JSON.stringify(D.packDynasty(d))); delete raw.allEv; raw.season = 4;
  const old = D.migrateDynasty(raw);
  assert.equal(old.allEv, 5); assert.equal(D.migrateDynasty(JSON.parse(JSON.stringify(old))).allEv, 5);
  // a distance coach with a name, up to head coach: everything won goes along
  d.trophies.push({ s: 1, label: 'Big Ten, distance points', place: 1 }); d.season = 5; d.rep = 90;
  assert.ok(C.headOffer(d, { next: () => 0, shuffle: (a) => a }));
  assert.equal(C.headOffer({ ...d, rep: 40 }, { next: () => 0, shuffle: (a) => a }), null);
  const h = copy(C.fromDistance(d, 'cIOWA') ?? C.fromDistance(d, C.headOffer(d, { next: () => 0, shuffle: (a) => a })));
  assert.equal(h.job, 'head'); assert.equal(h.season, 6); assert.equal(h.trophies.length, 1); assert.equal(h.career.length, 2);
  C.closeClass(h); year(h);
  assert.ok(P.pastCoach(h).res.length);
  const meet = { key: 'tstate', name: 'State', champ: 'State' }, c = K.newCareer({ first: 'A', last: 'B', sex: 'M', region: 'Northeast', state: 'PA', school: [s0.name, s0.short, ...s0.colors], schoolId: s0.id, talent: 'prospect', archetype: 'balanced', tactic: 'pack', seed: 3 });
  assert.equal(c.allEv, 1);
  const r = TF.teamAt(c, meet, [1, 1], 'dist');
  assert.ok(r.line.t.includes('20 of them yours'));
});

test('the head coach: hiring, coaching a group and the places', () => {
  const d = make('head', 'college');
  assert.equal(C.spotsUsed(d), 45);
  assert.ok(!C.setSpots(d, 'thr', 1), 'no 46th');
  assert.ok(C.setSpots(d, 'dist', -1) && C.setSpots(d, 'thr', 1));
  C.coachSelf(d, 'thr'); assert.equal(d.focus, 'thr'); assert.ok(C.myUnits(d).every((u) => u.g === 'thr'));
  const h = d.market.thr[0]; C.hire(d, 'thr', 0); assert.equal(d.staff.thr, h); assert.equal(d.focus, null);
});

test('saves from before the jobs could be joined keep the same groups', () => {
  for (const [tier, was, now] of [['hs', 'spr', 'spr+jmp+mul'], ['college', 'jmp', 'jmp+mul'], ['college', 'spr', 'spr'], ['hs', 'thr', 'thr'], ['college', 'head', 'head']]) {
    const raw = JSON.parse(JSON.stringify(C.packTf ? C.packTf(make(now, tier)) : make(now, tier)));
    raw.v = 1; raw.job = was; raw.career[0].job = was;
    const d = C.mend(raw);
    assert.equal(d.job, now); assert.equal(d.career[0].job, now);
    assert.equal(C.mend(JSON.parse(JSON.stringify(d))).job, now);
  }
  assert.equal(C.isJob({ job: 'spr+nope' }), false); assert.equal(C.isJob({ job: 'dist' }), false);
});

test('a relay leg by someone who has no 100 m time yet: what they should run', () => {
  const d = make('head', 'college'), four = C.relayFour(d, '4x100').map((id) => C.byId(d, id));
  for (const k of four) { const t = C.legTime(d, k, 100); assert.ok(t > 9.8 && t < 12.5, `${t}`); }
  assert.ok(Math.abs(four.reduce((s, k) => s + C.legTime(d, k, 100), 0) - 2.35 + C.handoffs(d, four.map((k) => k.id)) - C.relayTime(d, '4x100', four.map((k) => k.id))) < 0.01);
});
test('a junior college: two years there, half the team new every year, and it stays as good as it was', async () => {
  const { programsFor, isJuco, yearsAt } = await import('../js/game/programs.js');
  const p = programsFor('M', 'juco').filter((x) => !x.shut).sort((a, b) => b.prestige - a.prestige)[3];
  assert.ok(isJuco(p) && yearsAt(p) === 2);
  const d = C.newJob({ job: 'jmp+mul', tier: 'college', sex: 'M', region: p.region, team: programTeam(p, 'M'), coach: 'Coach Reyes', seed: 7 }), first = [];
  for (let y = 0; y < 4; y++) {
    const n = d.roster.length;
    assert.ok(n >= 8 && d.roster.every((k) => k.yr === 1 || k.yr === 2));
    year(d);
    first.push(C.review(d).pts);
    assert.ok(d.history.some((h) => h.s === d.season && h.key === 'tncaa'), 'nationals');
    C.endYear(d);
    assert.ok(d.roster.length >= 0.3 * n && d.roster.length <= 0.7 * n, `${d.roster.length} of ${n} stay`);
    if (d.phase === 'jobs') C.answerJob(d, -1);
    for (const x of [...d.prospects ?? []]) if (C.openIn(d, x.g)) C.offer(d, x.id);
    C.closeClass(d);
  }
  assert.ok(first[3] >= first[0] * 0.6, `points by year ${first.join(', ')}`);
});
