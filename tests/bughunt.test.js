// Bugs found by playing long careers and coaching saves headless and on screen: each test is the
// repro of one. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const R = await import('../js/game/recruiting.js');
const { programsFor } = await import('../js/game/programs.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const week = (c) => { const e = K.current(c); K.advanceWeek(c); if (e.type === 'meet' && !K.meetSkipped(c, e)) { const r = K.buildMeet(c, e.meet); r.simulateToEnd(0.6); K.recordMeet(c, r, e.meet); } return K.nextWeek(c); };

test('workouts panel: after a week without workouts it shows the last week that had them, and nothing from last season', async () => {
  const { workoutPanel } = await import('../js/ui/training.js');
  const c = make({ seed: 11 });
  week(c); week(c); // a training week, then the first meet
  const w = c.wk;
  const ran = w.log.filter((x) => x.s === c.season && x.part === 'xc');
  assert.ok(ran.length > 0, 'workouts this season');
  // a week that had none (a race week, or out injured): before, "Week N" over "Nothing yet this season"
  w.last = { ...w.last, w: 99, n: 0 };
  const h = workoutPanel(c);
  assert.ok(!/Nothing yet this season/.test(h), 'this season\'s workouts are still shown');
  assert.ok(!/Week 99/.test(h));
  assert.match(h, new RegExp(`Week ${ran[0].w}<`));
  // a new season: last season's workouts and week number are gone
  c.season++;
  const h2 = workoutPanel(c);
  assert.match(h2, /Nothing yet this season/);
  assert.ok(!/>Week \d+</.test(h2), 'no week number over an empty panel');
});

test('recruiting: one more letter is "one more programme", not "1 more programmes"', () => {
  const c = make({ seed: 5 });
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 75;
  c.year = 3;
  for (const [key, place] of [['state', 1], ['nationals', 2], ['big', 1]]) c.history.push({ s: c.season, tier: 'hs', year: 3, week: 9, meet: key, key, course: 'lavern', dist: 5000, of: 150, place, time: 900 });
  const r = R.ensureRecruit(c);
  // every programme but four has written already; the four are about to (interest just under 25)
  const all = programsFor(c.sex);
  const four = all.slice(-4).map((p) => p.id);
  for (const p of all) { if (four.includes(p.id)) r.interest[p.id] = 24.99; else r.letters[p.id] = true; }
  const news = R.recruitWeek(c);
  const fresh = four.filter((id) => r.letters[id]).length;
  assert.equal(fresh, 4, 'four new letters this week');
  assert.ok(news.includes('A letter from one more programme.'), news.join(' / '));
  assert.ok(r.inbox.some((m) => m.title === 'One more programme wrote'));
  assert.ok(!news.some((t) => /\b1 more programmes\b/.test(t)) && !r.inbox.some((m) => /\b1 more programmes\b/.test(m.title)));
});

test('turning pro without an offer: the diary says unsponsored, not "signed a professional contract"', () => {
  const weak = make({ seed: 21 });
  for (const k of Object.keys(weak.ath.a)) weak.ath.a[k] = 55;
  K.goToCollege(weak, { progId: programsFor('M').at(-1).id, schol: 'none' });
  assert.equal(K.proOffer(weak).sponsored, false);
  K.turnPro(weak);
  const said = (c) => c.log.map((x) => x.text ?? x.t ?? '').join(' / ');
  assert.match(said(weak), /unsponsored/);
  assert.ok(!/signed a professional contract/.test(said(weak)), said(weak));
  const star = make({ seed: 22 });
  for (const k of Object.keys(star.ath.a)) star.ath.a[k] = 80;
  K.goToCollege(star, { progId: programsFor('M')[0].id, schol: 'full' });
  assert.equal(K.proOffer(star).sponsored, true);
  K.turnPro(star);
  assert.match(said(star), /signed a professional contract/);
});

test('coach: a runner building up to the group\'s miles is on whole miles (was "25.04235839008765 mi")', async () => {
  const M = await import('../js/game/manager.js');
  const { RNG } = await import('../js/util.js');
  let bad = [], ramps = 0;
  for (const seed of [5, 6, 7]) {
    const r = new RNG(seed), keep = Math.random;
    Math.random = () => r.next();
    let d;
    try { d = M.newDynasty({ tier: 'hs', sex: 'F', region: 'Northeast', team: HS_TEAMS.Northeast[2], build: 'contender', coach: 'T' }); } finally { Math.random = keep; }
    for (let w = 0; w < 14; w++) {
      const e = M.current(d);
      M.advanceWeek(d);
      if (e.type === 'meet' && !M.meetSkipped(d, e)) { const race = M.buildMeet(d, e.meet); race.simulateToEnd(0.8); M.recordMeet(d, race, e.meet); }
      M.nextWeek(d);
      for (const a of d.roster) if (a.plan?.ramp) { ramps++; if (!Number.isInteger(a.plan.miles)) bad.push(a.plan.miles); }
    }
  }
  assert.ok(ramps > 0, 'some runners were building up');
  assert.deepEqual(bad, []);
});
