// Cross country for a coach with the distance runners and other groups too (js/game/coachFall.js): the season is a real one, the
// runners are the team's, the others train beside it, and it all reads back.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };

const D = await import('../js/game/manager.js');
const C = await import('../js/game/tfCoach.js');
const F = await import('../js/game/coachFall.js');
const { pastCoach } = await import('../js/game/pastCoach.js');
const { programById, programTeam } = await import('../js/game/programs.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const h0 = HS_TEAMS.Northeast[0];
const make = (job, tier, sex = 'M', seed = 5) => (tier === 'hs' ? C.newJob({ job, tier, sex, region: 'Northeast', team: { id: `h${h0[1]}`, name: h0[0], short: h0[1], colors: [h0[2], h0[3]], region: 'Northeast' }, coach: 'Coach Reyes', seed })
  : C.newJob({ job, tier, sex, region: programById('cMICH').region, team: programTeam(programById('cMICH'), sex), coach: 'Coach Reyes', seed }));
/** A cross country season, every race run (only the first few where `races` says). */
function season(x, races = 99) {
  let n = 0;
  while (x.wi < x.sched.length) {
    const e = D.current(x), go = e.type === 'meet' && !D.meetSkipped(x, e);
    D.advanceWeek(x);
    if (go && n < races) { n++; const race = D.buildMeet(x, e.meet); race.simulateToEnd(0.8); D.recordMeet(x, race, e.meet); }
    D.nextWeek(x);
  }
  return n;
}
function track(h) {
  while (true) {
    while (h.wi < h.sched.length) { C.train(h); if (C.meetNow(h)) C.runMeet(h); C.nextWeek(h); }
    if (!C.startPart(h)) return;
  }
}
const dist = (h) => h.roster.filter((k) => k.g === 'dist');

test('a fall of races, then the track, twice over, saved in the middle', () => {
  for (const [job, tier, sex] of [['thr+dist', 'hs', 'M'], ['head', 'college', 'F']]) {
    let h = make(job, tier, sex); store.clear();
    assert.ok(C.inXc(h) && !F.started(h));
    assert.ok(!C.units(h).some((u) => u.g === 'dist'), 'the distance runners are not in the others\' fall');
    let x = F.startFall(h);
    assert.equal(F.startFall(h), x);
    assert.deepEqual(x.roster.map((a) => a.id), dist(h).map((k) => k.id));
    const before = new Map(dist(h).map((k) => [k.id, k.a.end])), thr = h.roster.find((k) => k.g === 'thr'), pow = thr.tf.pow;
    for (let i = 0; i < 12; i++) { D.advanceWeek(x); D.nextWeek(x); }
    // closed and opened again: the same week, still one save
    D.saveDynasty(x);
    h = D.loadDynasty(); assert.equal(h.job, job); assert.ok(F.started(h)); assert.equal(h.xc.wi, 12); assert.equal(D.dynastySlots.list().length, 1);
    x = F.startFall(h); assert.equal(D.hostOf(x), h);
    assert.ok(season(x, tier === 'hs' ? 3 : 2) >= 2, 'races were run');
    const at = h.history.length;
    F.endFall(h);
    assert.ok(h.part !== 'fall' && h.wi === 0);
    assert.ok(h.history.length > at && h.history.every((r) => r.part === 'xc' && !r.track && Array.isArray(r.rows)));
    assert.ok(dist(h).some((k) => before.get(k.id) !== k.a.end), 'the fall is in their legs');
    assert.notEqual(h.roster.find((k) => k.id === thr.id)?.tf.pow, pow, 'the throwers trained too');
    track(h);
    assert.ok(C.review(h).pts >= 0);
    C.endYear(h); if (h.phase === 'jobs') C.answerJob(h, -1); C.closeClass(h);
    assert.equal(h.season, 2); assert.equal(h.hist.length, 2);
    x = F.startFall(h);
    assert.equal(x.season, 2); assert.equal(x.wi, 0); assert.deepEqual(x.roster.map((a) => a.id).sort(), dist(h).map((k) => k.id).sort());
    assert.ok(x.roster.every((a) => a.yr === dist(h).find((k) => k.id === a.id).yr));
    assert.equal(x.history.filter((r) => r.s === 2).length, 0);
    const p = pastCoach(h); assert.ok(p.res.some((r) => r[1] === 0) && p.res.some((r) => r[1] > 0), 'both kinds of season are kept');
  }
});

test('a coach without the distance runners has none of it, and a save from before gets it the next fall', () => {
  const t = make('thr', 'college');
  assert.ok(!C.inXc(t)); assert.ok(C.units(t).length);
  // made before cross country, saved in the track season
  const h = make('spr+dist', 'college');
  while (h.wi < h.sched.length) C.nextWeek(h);
  C.startPart(h);
  D.saveDynasty(h); const b = D.loadDynasty();
  assert.ok(!b.xc && !F.started(b) && !C.inXc(b));
  track(b); C.endYear(b); if (b.phase === 'jobs') C.answerJob(b, -1); C.closeClass(b);
  assert.ok(C.inXc(b)); assert.equal(F.startFall(b).season, 2);
  // and one from the middle of the fall
  const m = make('spr+dist', 'college'); C.train(m); C.nextWeek(m);
  const x = F.startFall(m); season(x, 0); F.endFall(m); assert.equal(m.part, 'indoor');
});

test('too few runners to race: some come out for the team; a new job has a new season', () => {
  const h = make('head', 'college'); h.spots.dist = 7; h.roster = h.roster.filter((k) => k.g !== 'dist' || dist(h).indexOf(k) < 4);
  const x = F.startFall(h); assert.equal(x.roster.length, 7); assert.equal(dist(h).length, 7);
  assert.equal(C.setSpots(h, 'dist', -1), false);
  h.offers = [{ job: 'thr', tier: 'college', id: 'cIOWA', name: 'Iowa', colors: ['#000', '#fff'], strength: 50, region: 'Midwest' }];
  C.answerJob(h, 0); assert.ok(!h.xc && !C.inXc(h));
});
