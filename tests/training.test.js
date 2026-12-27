// Training weeks, workouts, the season plan and team coaching.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const W = await import('../js/game/workouts.js');
const CO = await import('../js/game/coaching.js');
const M = await import('../js/game/manager.js');
const { freshness, trainWeek } = await import('../js/game/training.js');
const { RNG } = await import('../js/util.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

const DT = 0.6;
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const ensure = (c) => W.ensureWk(c);
const copy = (x) => JSON.parse(JSON.stringify(x));
// a new career draws its seed (and its races theirs) from Math.random: seed it, so a test runs the same every time
const seeded = (seed, fn) => {
  const g = new RNG(seed), r0 = Math.random;
  Math.random = () => g.next();
  try { return fn(); } finally { Math.random = r0; }
};
function playWeek(c) {
  const e = K.current(c);
  K.advanceWeek(c);
  if (e.type === 'meet' && !K.meetSkipped(c, e)) { const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT); K.recordMeet(c, r, e.meet); }
  return K.nextWeek(c);
}

test('training week: presets become seven days, and race weeks cut back', () => {
  const wk = W.buildWeek({ focus: 'intervals', miles: 50 });
  assert.equal(wk.days.length, 7);
  assert.deepEqual(wk.days.map((d) => d.s), ['easy', 'vo2', 'easy', 'tempo', 'strides', 'easy', 'long']);
  assert.ok(Math.abs(wk.days.reduce((s, d) => s + d.mi, 0) - 50) <= 3, 'the days add up to the week');
  assert.equal(wk.focus, 'intervals');
  // two key sessions weigh about as much as one old-style focus week
  assert.ok(wk.parts.every((p) => p.w > 0 && p.w <= 1));
  // swaps replace a session; anything not allowed in that slot is ignored
  const sw = W.buildWeek({ focus: 'intervals', miles: 50, swaps: { k2: 'hills', long: 'trail' } });
  assert.equal(sw.days[3].s, 'hills'); assert.equal(sw.days[6].s, 'trail');
  assert.equal(W.buildWeek({ focus: 'intervals', miles: 50, swaps: { k1: 'nonsense' } }).days[1].s, 'vo2');
  // race week: Saturday races, Friday jogs, Thursday goes light and the miles drop a fifth
  const rw = W.buildWeek({ focus: 'intervals', miles: 50 }, { raceWeek: true });
  assert.equal(rw.days[5].s, 'race'); assert.equal(rw.days[4].s, 'jog'); assert.equal(rw.days[3].s, 'strides');
  assert.equal(rw.miles, 40);
  // training through it keeps the session and the miles
  const tw = W.buildWeek({ focus: 'intervals', miles: 50 }, { raceWeek: true, through: true });
  assert.equal(tw.days[3].s, 'tempo'); assert.equal(tw.miles, 50);
  // a recovery week is light; doubles spread the load
  assert.ok(W.buildWeek({ focus: 'recovery', miles: 30 }).k < 0.75);
  assert.ok(W.buildWeek({ focus: 'threshold', miles: 30 }).k > 1);
  assert.equal(W.buildWeek({ focus: 'base', miles: 60, doubles: true }).vol, 0.85);
  assert.equal(W.buildWeek({ focus: 'base', miles: 60, doubles: true }, { raceWeek: true }).vol, 1);
});

test('training week: gains are credited to the sessions that made them', () => {
  const c = make();
  const a = copy(c.ath);
  const wk = W.buildWeek({ focus: 'hills', miles: 35 });
  const r = trainWeek(a, { focus: 'hills', miles: 35, tier: 'hs', rng: new RNG(4), week: wk, riskMul: 0 });
  assert.ok(r.src, 'gains carry their sources');
  const srcs = Object.keys(r.src);
  assert.ok(srcs.includes('hills') || srcs.includes('miles'), `sources: ${srcs}`);
  for (const s of srcs) assert.ok(s === 'miles' || s === 'race' || W.SESSIONS[s], s);
});

test('workouts: a fresh runner hits the targets, a tired one fades; shape comes out near the truth', () => {
  const c = make();
  const est = W.shape5k(c.ath);
  const fresh = { ...copy(c.ath), fatigue: 0.2 };
  const tired = { ...copy(c.ath), fatigue: 1.3 };
  const rf = W.runWorkout(fresh, 'vo2', { est, f: freshness(fresh), rng: new RNG(3) });
  const rt = W.runWorkout(tired, 'vo2', { est, f: freshness(tired), rng: new RNG(3) });
  assert.equal(rf.reps.length, rf.n);
  assert.ok(Math.abs(rf.avg - rf.target) < 1.5, `fresh ${rf.avg} vs ${rf.target}`);
  assert.equal(rf.faded, 0);
  assert.ok(rt.avg > rf.avg + 1, 'tired legs run slower reps');
  assert.ok(rt.faded > 0 && rt.tone === 'bad');
  // the shape a workout reveals is a rested read: fatigue doesn't hide fitness
  for (const r of [rf, rt]) assert.ok(Math.abs(r.shape - est) < 20, `${r.shape} vs ${est}`);
  // every session that has a workout gives a result with a feel line
  for (const k of ['tempo', 'cruise', 'fast', 'hills', 'fartlek', 'racepace', 'long', 'prog']) {
    const r = W.runWorkout(fresh, k, { est, f: 0, rng: new RNG(5), event: 1500, miles: 8 });
    assert.ok(r && r.avg > 0 && r.feel, k);
  }
  assert.ok(W.workoutLine(rf).length > 0);
});

test('sharpening: race-pace work sharpens, too much of it goes stale, an easy week clears it', () => {
  const a = { fatigue: 0.3 };
  const sharp = W.buildWeek({ focus: 'track', miles: 40 });
  const easy = W.buildWeek({ focus: 'base', miles: 40 });
  assert.ok(sharp.sharp >= 0.6 && easy.sharp < 0.6);
  W.sharpenWeek(a, sharp);
  assert.ok(a.sharp > 0 && !a.stale);
  let line = null;
  for (let i = 0; i < 6; i++) line = W.sharpenWeek(a, sharp) || line;
  assert.ok(a.stale > 0, 'six straight weeks of it go stale');
  assert.equal(line.k, 'bad');
  const was = a.stale;
  W.sharpenWeek(a, easy);
  assert.ok(a.stale < was && a.sharpRun === 0);
  // staleness costs race-day freshness; sharpness adds a little
  const base = { fatigue: 0.4, fitness: 1 };
  assert.ok(freshness({ ...base, sharp: 0.8 }) > freshness(base));
  assert.ok(freshness({ ...base, stale: 0.5 }) < freshness(base));
});

test('season plan: phases count down to the target championship', () => {
  const c = make();
  const T = W.targetMeet(c);
  assert.ok(T && T.meet.champ);
  const plan = W.seasonPlan(c);
  assert.equal(plan.weeks.length, c.sched.length);
  const ti = plan.weeks.findIndex((w) => w.target);
  assert.equal(plan.weeks[ti].phase, 'taper');
  assert.equal(plan.weeks[ti - 1].phase, 'sharpen');
  assert.equal(plan.weeks[0].phase, 'base');
  assert.ok(plan.weeks.slice(ti + 1).every((w) => w.phase === 'hold'));
  // peak for an earlier championship instead
  const champs = c.sched.filter((e) => e.type === 'meet' && e.meet.champ);
  W.setTarget(c, champs[0].meet.key);
  assert.equal(W.targetMeet(c), champs[0]);
  assert.equal(W.phaseAt(c, champs[0].week), 'taper');
});

test("coach's plan: follows the phase, backs off when tired, and is kept up week to week", () => {
  const c = make();
  assert.equal(c.plan.auto, true, 'a new career starts on the coach\'s plan');
  assert.equal(W.coachWeek(c).phase, 'base');
  c.ath.fatigue = 1.3;
  assert.equal(W.coachWeek(c).focus, 'recovery');
  c.ath.fatigue = 0.4;
  c.ath.stale = 0.5;
  assert.equal(W.coachWeek(c).focus, 'base');
  c.ath.stale = 0;
  // play to the target: the plan changes as the phases do, with no hand on it
  const seen = new Set();
  const T = W.targetMeet(c);
  while (K.current(c).week < T.week) { seen.add(c.plan.focus); assert.equal(playWeek(c), 'ok'); }
  assert.ok(seen.size >= 2, `focuses: ${[...seen]}`);
  assert.ok(c.wk.log.length > 0, 'workouts are logged');
  assert.ok(c.wk.hist.length > 0, 'mileage history is kept');
  // switching off the coach's plan keeps your own choice
  c.plan.auto = false; c.plan.focus = 'hills';
  K.autoPlan(c);
  assert.equal(c.plan.focus, 'hills');
});

test('decisions: at most one a week, the same one each time, and it changes the week', () => {
  const c = seeded(7, make);
  let found = 0;
  for (let i = 0; i < 40 && found < 3; i++) {
    c.wi = i % c.sched.length; c.season = 1 + Math.floor(i / c.sched.length);
    c.wk.ev = null;
    const wk = K.thisWeek(c);
    const ev = c.wk.ev;
    if (!ev?.id) continue;
    found++;
    // asking again this week gives the same question
    K.thisWeek(c);
    assert.equal(c.wk.ev, ev);
    assert.ok(W.DECISIONS[ev.id].opts[W.decisionChoice(ev)], 'there is always a default');
    assert.equal(W.choose(c, 'not-an-option'), false);
    assert.ok(wk.days.length === 7);
  }
  assert.ok(found > 0, 'some weeks bring a decision');
  // the heavy-legs question: easing off turns Thursday into an easy run
  c.wi = 2; c.season = 1; c.plan.auto = false; c.plan.focus = 'intervals';
  const wk = W.buildWeek(c.plan);
  c.wk.ev = { key: `${c.season}:xc:${c.wi}`, id: 'heavy', choice: null };
  assert.equal(W.decidedWeek(c, wk).days[3].s, 'tempo');
  assert.ok(W.choose(c, 'ease'));
  assert.equal(W.decidedWeek(c, wk).days[3].s, 'easy');
});

test('race-day warm-up: a long one helps in the cold, a short one in the heat', () => {
  assert.ok(W.warmupEffect('long', 4) > 0);
  assert.ok(W.warmupEffect('long', 28) < 0);
  assert.ok(W.warmupEffect('short', 28) > 0);
  assert.ok(W.warmupEffect('short', 4) < 0);
  assert.equal(W.warmupEffect('std', 4), 0);
  const c = make();
  let e = K.current(c);
  while (e.type !== 'meet') { playWeek(c); e = K.current(c); }
  c.wk.warm = 'long';
  K.advanceWeek(c);
  const race = K.buildMeet(c, e.meet);
  assert.equal(c.raceWarm.k, 'long');
  assert.equal(c.raceWarm.eff, W.warmupEffect('long', race.forecast?.temp ?? race.course?.temp ?? 12)); // (the day's, where there's a forecast)
});

test('old career saves without the new training fields load and play', () => {
  const c = make();
  delete c.wk; delete c.plan.auto; delete c.plan.swaps; delete c.ath.sharp; delete c.ath.stale;
  localStorage.setItem('harrier.career', JSON.stringify(c));
  const b = K.loadCareer();
  assert.equal(b.plan.auto, false, 'an old save keeps its own plan');
  assert.deepEqual(b.plan.swaps, {});
  assert.ok(b.wk && Array.isArray(b.wk.log) && b.wk.est > 0);
  for (let i = 0; i < 4; i++) assert.equal(playWeek(b), 'ok');
  // and a mangled plan is repaired
  const m = make(); m.plan.swaps = { k1: 'bogus', long: 'trail' }; m.wk = 'x';
  const mm = K.migrateCareer(copy(m));
  assert.deepEqual(mm.plan.swaps, { long: 'trail' });
  assert.ok(Array.isArray(mm.wk.hist));
});

test("coach's plan over a season: gains stay realistic and nothing breaks", () => {
  const c = make();
  const t0 = W.shape5k(c.ath);
  let st = 'ok', n = 0;
  while (st === 'ok' && n++ < 30) st = playWeek(c);
  assert.equal(st, 'season-end');
  const t1 = W.shape5k(c.ath);
  // a season of high school training: better, but by seconds, not minutes
  assert.ok(t1 < t0, `${t1} vs ${t0}`);
  assert.ok(t0 - t1 < 45, `improved ${(t0 - t1).toFixed(1)} s in a season`);
  const g = W.seasonGains(c, 1, 'xc');
  assert.ok(g && typeof g === 'object');
});

test('peaking: the race you peaked for gets a verdict', () => seeded(1, () => {
  const c = make();
  const T = W.targetMeet(c);
  let line = null, other = null;
  for (let n = 0; n < 30; n++) {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) {
      const r = K.buildMeet(c, e.meet); r.simulateToEnd(DT); K.recordMeet(c, r, e.meet);
      if (e === T) line = W.peakLine(c, e.meet); else other = other || W.peakLine(c, e.meet);
    }
    if (K.nextWeek(c) !== 'ok') break;
  }
  assert.equal(other, null, 'only the target race is reviewed');
  assert.ok(line && /peak/.test(line.t), line?.t);
}));

test('peaking: qualify, and the plan and its one verdict move on to the next race', () => {
  const c = make({ seed: 1 });
  const at = (key) => K.current({ ...c, wi: c.sched.findIndex((e) => e.meet?.key === key) }).meet;
  c.history = [['conf', 0.004], ['state', 0.009], ['regional', 0.012], ['breg', 0.01]].map(([key, form]) => ({ s: c.season, key, form, meet: at(key).name }));
  const got = () => ['conf', 'state', 'regional', 'breg'].filter((k) => W.peakLine(c, at(k)));
  c.qual = { state: false };
  assert.deepEqual(got(), ['state'], 'out at State: State was the one');
  c.qual = { state: true };
  assert.deepEqual(got(), ['breg'], 'through to the regionals: the last of them is the race now');
  W.setTarget(c, 'state');
  assert.deepEqual(got(), ['state'], 'your own pick stays');
});

test('peaking: through at State, and it says how State went, once', () => {
  const c = make({ seed: 1 }), at = (key) => K.current({ ...c, wi: c.sched.findIndex((e) => e.meet?.key === key) }).meet;
  const season = (state) => { c.history = [['conf', 0.004], ['state', state]].map(([key, form]) => ({ s: c.season, key, form, meet: at(key).name })); };
  c.qual = {}; season(0.009);
  const aim = W.aimOf(c);
  assert.equal(aim, 'state');
  c.qual = { state: true };
  assert.equal(W.peakLine(c, at('state')), null);
  assert.match(W.throughLine(c, at('state'), aim)?.t ?? '', /^You were ready for State, \+0\.9% on the day/);
  season(-0.004);
  assert.match(W.throughLine(c, at('state'), aim)?.t ?? '', /^You weren't at your sharpest for State/);
  assert.equal(W.throughLine(c, at('conf'), aim), null, 'only the race you peaked for');
  c.qual = { state: false };
  assert.equal(W.throughLine(c, at('state'), aim), null, 'out at State: the season\'s own verdict says it');
});

// --- team coaching ----------------------------------------------------------------------
const dyn = (o = {}) => M.newDynasty({ tier: 'college', sex: 'F', team: COLLEGES[3], build: 'contender', coach: 'Coach Test', ...o });

test('manager: old saves get groups, personalities and buy-in', () => {
  const d = dyn();
  delete d.jv; delete d.auto; delete d.tw; d.plan = { focus: 'threshold', miles: 60 };
  for (const a of d.roster) { delete a.pers; delete a.buy; delete a.est; }
  localStorage.setItem('harrier.dynasty', JSON.stringify(d));
  const b = M.loadDynasty();
  assert.ok(b.jv && CO.planOf(b, 'jv') === b.jv);
  assert.equal(b.jv.focus, 'threshold');
  assert.equal(b.auto, false, 'an old save keeps its own plan');
  for (const a of b.roster) { assert.ok(CO.PERS[a.pers]); assert.ok(a.buy > 0 && a.buy <= 1); assert.ok(a.est > 0); }
  // the same runner gets the same personality each load
  const again = M.loadDynasty();
  assert.deepEqual(again.roster.map((a) => a.pers), b.roster.map((a) => a.pers));
});

test('manager: varsity and JV train on their own plans and run a team workout', () => {
  const d = dyn();
  assert.equal(d.auto, true);
  d.auto = false;
  d.plan = { ...d.plan, focus: 'intervals', swaps: {} };
  d.jv = { ...d.jv, focus: 'threshold', swaps: {} };
  while (M.current(d).type === 'meet') M.nextWeek(d);
  const seven = [...d.lineup]; // (as they trained: one hurt or gone by the week's end is replaced after it)
  const rep = M.advanceWeek(d);
  const tw = d.tw;
  assert.equal(rep.tw, tw);
  assert.equal(tw.groups.v.key, 'vo2');
  assert.equal(tw.groups.jv.key, 'tempo');
  const vIds = new Set(tw.groups.v.rows.map((r) => r.id));
  for (const id of vIds) assert.ok(seven.includes(id), 'the varsity sheet is the seven');
  for (const r of tw.groups.v.rows) { assert.ok(r.avg > 150 && r.avg < 260, `1 km in ${r.avg}`); assert.ok(r.fs); assert.ok(r.shape > 800); }
  assert.ok(Array.isArray(CO.workoutNotes(d, (id) => id)));
});

test("manager: coach's plan backs a tired group off", () => {
  const d = dyn();
  for (const a of d.roster) if (CO.groupOf(d, a) === 'v') a.fatigue = 1.3;
  CO.applyTeamAuto(d);
  assert.equal(d.plan.focus, 'recovery');
  assert.notEqual(d.jv.focus, 'recovery');
});

test('manager: sore runners settle on an easy load; buy-in follows selection', () => {
  const d = dyn();
  const sore = d.roster.find((a) => !a.injury);
  sore.sore = 'shin'; sore.load = 'easy';
  // a racer left out of the seven in a race week loses buy-in; picked, they gain it
  const out = d.roster.find((a) => !d.lineup.includes(a.id) && !a.injury);
  const inn = d.roster.find((a) => d.lineup.includes(a.id) && !a.injury && a !== sore);
  out.pers = 'racer'; out.buy = 0.6; inn.pers = 'racer'; inn.buy = 0.6;
  let e = M.current(d);
  while (e.type !== 'meet' || M.meetSkipped(d, e)) { M.nextWeek(d); e = M.current(d); }
  const rep = M.advanceWeek(d);
  assert.ok(rep.settled.includes(sore));
  assert.equal(sore.sore, null);
  // (a runner hurt during the week is left alone, so the chance of an injury can't fail this)
  assert.ok(out.injury || out.buy < 0.6, `benched racer ${out.buy}`);
  assert.ok(inn.injury || inn.buy > 0.6, `picked racer ${inn.buy}`);
  // buy-in changes how much a runner gets out of training
  assert.ok(CO.buyMul({ buy: 1 }) > CO.buyMul({ buy: 0.2 }));
});

test('manager: the team talk moves race-day form by personality', () => {
  const d = dyn();
  CO.setTalk(d, 'fired');
  assert.equal(CO.talkFor(d), 'fired');
  assert.ok(CO.talkFx(d, { pers: 'racer' }) > 0);
  assert.ok(CO.talkFx(d, { pers: 'worrier' }) < 0);
  CO.setTalk(d, 'calm');
  assert.ok(CO.talkFx(d, { pers: 'worrier' }) > 0);
  // a talk is for this meet only
  M.nextWeek(d);
  assert.equal(CO.talkFor(d), null);
  assert.equal(CO.talkFx(d, { pers: 'worrier' }), 0);
});

test('manager: walk-ons are keen, and some are late bloomers', () => {
  const rng = new RNG(11);
  let bloom = 0;
  for (let i = 0; i < 40; i++) {
    const a = { id: `w${i}`, first: 'W', last: `${i}`, pot: 60, a: {} };
    CO.walkOn(a, rng);
    assert.ok(a.walk && a.buy >= 0.7 && CO.PERS[a.pers]);
    if (a.pot > 60) bloom++;
  }
  assert.ok(bloom > 2 && bloom < 25, `${bloom} of 40 late bloomers`);
});

test('peaking: the best race of the season is never called a miss', () => {
  const c = make({ seed: 1 }), at = (key) => K.current({ ...c, wi: c.sched.findIndex((e) => e.meet?.key === key) }).meet;
  const say = (conf, state) => {
    c.history = [['conf', 0.012, conf], ['state', 0.004, state]].map(([key, form, pts]) => ({ s: c.season, key, form, meet: at(key).name, rating: pts ? { pts } : null }));
    return W.peakLine(c, at('state'));
  };
  c.qual = { state: false };
  assert.match(say(600, 650).t, /^Your best race of the season, .* sharper at /);
  assert.equal(say(600, 650).k, 'good');
  assert.match(say(650, 600).t, /^That wasn't your peak/);
  assert.match(say(null, null).t, /^That wasn't your peak/, 'races with no rating (old saves) read as before');
});

test('shape: a workout that reads slow is only told as slower when you really are', () => {
  let slow = 0, held = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const c = make({ seed });
    for (let n = 0; n < 12; n++) {
      K.autoPlan(c);
      const prev = ensure(c).log.find((x) => x.shape), was = prev && c.wk.hist.find((h) => h.w === prev.w && h.s === prev.s)?.sh;
      const main = K.advanceWeek(c).workouts?.find((x) => x.shape), now = c.wk.hist.at(-1).sh;
      if (main && was) {
        if (main.trend < 0) { slow++; assert.ok(now - was >= 2.4, `seed ${seed} week ${n + 1}: said ${main.trend}, was ${was}, now ${now}`); }
        else if (main.shape > prev.shape) held++;
      }
      if (K.nextWeek(c) !== 'ok') break;
    }
  }
  assert.ok(held > 10, `${held} slow readings left unsaid, ${slow} said`);
});

test('swapping a session: what it builds can be read on the chosen one too', async () => {
  const css = (await import('node:fs')).readFileSync(new URL('../css/training.css', import.meta.url), 'utf8');
  assert.match(css, /\.plan\.on \.sw-meta \{ color: #fff; \}/);
  assert.doesNotMatch(css, /\.sw-meta \{[^}]*!important/, 'nothing there to beat the chosen one\'s color');
});
