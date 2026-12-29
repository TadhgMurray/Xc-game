// The coach's job: stars for ratings, the time trial, race plans, talks, progress and season stats.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
const M = await import('../js/game/manager.js'), C = await import('../js/game/tfCoach.js'), S = await import('../js/game/seen.js');
const TT = await import('../js/game/timeTrial.js'), TC = await import('../js/game/tactics.js'), RT = await import('../js/game/runnerTalk.js'), MW = await import('../js/game/meetTalk.js');
const { TALKS } = await import('../js/data/runnerTalks.js'), { progress, read } = await import('../js/game/progress.js'), { Race } = await import('../js/sim/race.js');
const TM = await import('../js/game/managerTrack.js'), P = await import('../js/game/programs.js'), { HS_TEAMS } = await import('../js/data/names.js'), { RNG } = await import('../js/util.js');

function dyn(o = {}, seed = 7) {
  const r = new RNG(seed), keep = Math.random; Math.random = () => r.next();
  try { return M.newDynasty({ tier: 'college', sex: 'M', region: 'Midwest', team: P.COLLEGE_ROWS.find((c) => c[0] === 'Michigan'), build: 'contender', coach: 'Test', ...o }); } finally { Math.random = keep; }
}
const head = (o = {}) => C.newJob({ job: 'head', tier: 'college', sex: 'M', region: P.programById('cMICH').region, team: P.programTeam(P.programById('cMICH'), 'M'), coach: 'Test', seed: 5, ...o });
const toMeet = (d) => { for (let i = 0; i < 20 && (M.current(d).type !== 'meet' || M.meetSkipped(d, M.current(d))); i++) { M.advanceWeek(d); M.nextWeek(d); } return M.current(d).meet; };
const clean = (x) => assert.ok(!/[{}]|undefined/.test([x.lead, x.q, x.facts.flat(), x.says.map((s) => s.say + s.sub)].flat().join(' ')), JSON.stringify(x.says));
const race = (d, m) => { M.advanceWeek(d); const r = M.buildMeet(d, m); r.simulateToEnd(0.5); M.recordMeet(d, r, m); return r; };

test('stars: an estimate, surer with more races and a better assistant, and never the number', () => {
  const d = dyn(), miss = (n, eye) => { let t = 0; for (const a of d.roster) { a.nr = n; t += Math.abs(S.guess(d, a, M.ovr(a.a), 'ovr', eye ? { eye } : {}) - M.ovr(a.a)); } return t / d.roster.length; };
  const few = miss(0), many = miss(15);
  assert.ok(few > many * 1.4 && many > 0, `${few} ${many}`);
  assert.ok(miss(1, 5) < miss(1, 1), 'the assistant helps');
  for (const a of d.roster) { a.nr = 2; const s = S.starsOf(d, a); assert.ok(s.now * 2 === Math.round(s.now * 2) && s.now >= 0.5 && s.now <= 5 && s.pot >= s.now, JSON.stringify(s)); }
  const by = Object.groupBy(d.roster, (a) => S.starsOf(d, a).now), gap = Object.values(by).map((L) => Math.max(...L.map((a) => M.ovr(a.a))) - Math.min(...L.map((a) => M.ovr(a.a))));
  assert.ok(Math.max(...gap) > 2, 'two who look the same are not');
});

test('the time trial: costs something, tells you something, once a week', () => {
  const d = dyn(); toMeet(d);
  const b = TT.bubble(d), ids = [...b.in, ...b.out].map((a) => a.id), a = d.roster.find((x) => x.id === ids[0]), f = a.fatigue, seen = S.watched(a);
  const t = TT.runTrial(d, ids);
  assert.ok(t && t.rows.length === ids.length && t.rows.every((r, i) => !i || r.v >= t.rows[i - 1].v));
  assert.ok(a.fatigue > f && S.watched(a) > seen);
  assert.equal(TT.runTrial(d, ids), null);
  TT.takeFirst(d);
  assert.equal(d.lineup.length, 7); assert.equal(new Set(d.lineup).size, 7);
  for (const r of t.rows.slice(0, t.spots)) assert.ok(d.lineup.includes(r.id));
});

test('race plans: they change how your seven run, the same watched or simulated, and nobody else\'s plan is touched', () => {
  const d = dyn({}, 11), m = toMeet(d), cfg = { ...M.meetSetup(d, m), seed: 99 }, at = (r) => r.runners.filter((x) => x.teamId === d.team.id).map((x) => x.time);
  const run = (plan, watch) => { const r = new Race({ ...structuredClone(cfg), plan }); if (watch) { for (let i = 0; i < 4e5 && !r.done; i++) r.step(0.25); } else r.simulateToEnd(0.25); return at(r); };
  const none = run(null), T = (k, jobs = {}, shout = null) => ({ teamId: d.team.id, k, rival: cfg.entrants.find((x) => x.teamId !== d.team.id).teamId, jobs, shout });
  assert.deepEqual(run(T('own')), none, 'their own race is the race it always was'); assert.deepEqual(run({ teamId: d.team.id, k: 'own', live: true }), none, 'and so it is when you could still shout');
  for (const k of ['pack', 'out', 'sit', 'mark']) assert.notDeepEqual(run(T(k)), none, k);
  assert.deepEqual(run(T('pack'), true), run(T('pack')));
  const id = d.lineup[0];
  assert.notDeepEqual(run(T('own', { [id]: { k: 'front' } })), none);
  assert.notDeepEqual(run(T('own', {}, { k: 'go', at: cfg.distance * 0.5, always: true })), none);
});

test('race plans: what the coach picks reaches the race, and old saves have none', () => {
  const d = dyn({}, 11), m = toMeet(d);
  assert.equal(M.meetSetup(d, m).plan?.k ?? 'own', 'own');
  TC.setPlanKey(d, 'pack'); TC.setJob(d, d.lineup[1], { k: 'late' }); TC.setShout(d, { k: 'group', at: 0.5 });
  const p = M.meetSetup(d, m).plan;
  assert.equal(p.k, 'pack'); assert.equal(p.jobs[d.lineup[1]].k, 'late'); assert.equal(p.shout.k, 'group');
  const R = TC.reads(d, m, M.meetSetup(structuredClone(d), m), null);
  for (const x of TC.PLANS) assert.ok(R[x.k].t.length > 5);
});

test('talks: every situation has 4 to 6 answers, and what\'s right depends on who it is', () => {
  assert.ok(Object.keys(TALKS).length >= 25);
  for (const [k, t] of Object.entries(TALKS)) { assert.ok(t.says.length >= 4 && t.says.length <= 6, k); assert.ok(t.q.length >= 2 && t.why.length, k); }
  const d = dyn({}, 3), kinds = new Set(), seen = new Set(); let talks = 0;
  for (let i = 0; i < 14; i++) {
    const x = RT.talkPage(d);
    if (x) {
      talks++; seen.add(x.title); clean(x);
      const ask = x.says.find((s) => /You find out/.test(s.sub));
      if (ask) { const r = RT.answer(d, ask.i); assert.ok(r.open); assert.ok(RT.talkPage(d).says.length === x.says.length - 1); }
      const r = RT.answer(d, RT.talkPage(d).says[i % 3].i); kinds.add(r.k); assert.ok(r.t && !r.open); assert.equal(RT.talkPage(d), null, 'one a week');
      for (const a of d.roster) assert.ok(a.morale >= 0.1 && a.morale <= 1);
    }
    const e = M.current(d); if (e.type === 'meet' && !M.meetSkipped(d, e)) race(d, e.meet); else M.advanceWeek(d);
    if (M.nextWeek(d) !== 'ok') break;
  }
  assert.ok(talks >= 6 && seen.size >= 4, `${talks} ${[...seen]}`);
});

test('a season: races, workouts and lists are kept, small, and progress reads them; old saves load', () => {
  const d = dyn({}, 5);
  let n = 0;
  for (let i = 0; i < 16; i++) { const e = M.current(d); if (e.type === 'meet' && !M.meetSkipped(d, e)) { race(d, e.meet); n++; } else M.advanceWeek(d); if (M.nextWeek(d) !== 'ok') break; }
  const a = d.roster.find((x) => x.ys?.[0]?.r > 1);
  assert.ok(n > 2 && a && a.wl.length && a.snap.length && Object.keys(d.top).length);
  assert.ok(Object.values(d.top).every((L) => L.length <= 8 && L.every((r, i) => !i || r[0] >= L[i - 1][0])));
  for (const x of d.roster) { for (const l of progress(d, x, ['xc', 5000])) assert.ok(l.why && l.bar >= 0 && l.bar <= 1 && l.could >= l.bar); assert.ok(read(d, x).length >= 6); }
  const mine = JSON.stringify([d.top, d.tac, d.rt, d.tt, d.roster.map((x) => [x.ys, x.wl, x.snap, x.nr])]).length;
  assert.ok(mine < 30000, `${mine}`);
  const old = JSON.parse(JSON.stringify(M.packDynasty(d))); for (const k of ['top', 'tac', 'rt', 'tt']) delete old[k]; for (const x of old.roster) for (const k of ['ys', 'wl', 'snap', 'nr', 'tried']) delete x[k];
  const o = M.migrateDynasty(old); assert.ok(o);
  for (const x of o.roster) { S.starsOf(o, x); assert.ok(progress(o, x, ['xc'])[0].why); }
  RT.talkPage(o); M.advanceWeek(o); M.nextWeek(o);
});

test('the other jobs: stars, talks after an event of every kind, trials and lists', () => {
  const d = head(), kinds = new Set(); let said = 0;
  for (let part = 0; part < 3; part++) {
    while (d.wi < d.sched.length) {
      const m = C.meetNow(d), x = RT.talkPage(d);
      if (x) { clean(x); RT.answer(d, x.says[0].i); }
      C.train(d);
      if (m) {
        const w = MW.newWords(), got = C.runMeet(d), evs = [...new Set(got.result.rows.map((r) => r.ev))];
        for (const e of evs.map((ev) => ({ ev, rows: got.result.rows.filter((r) => r.ev === ev), out: [] }))) { MW.afterEvent(d, w, e, m.key); const y = MW.wordNow(d, w); if (y) { kinds.add(y.one.kind); assert.ok(y.says.length >= 4 && y.says.length <= 6); assert.ok(MW.sayIt(d, w, y.says[said++ % y.says.length].k)); w.now = null; } }
      }
      C.nextWeek(d);
    }
    if (!C.startPart(d)) break;
  }
  assert.ok(Object.keys(d.top).length > 10, Object.keys(d.top).join());
  for (const k of d.roster) { for (const l of progress(d, k, k.evs)) assert.ok(l.why); assert.ok(k.morale > 0.1 && k.morale <= 1); }
  assert.deepEqual([...kinds].filter((k) => typeof k === 'string').length >= 5, true, [...kinds].join());
});
