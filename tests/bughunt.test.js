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

test('recruiting: one more letter is "one more program", not "1 more programs"', () => {
  const c = make({ seed: 5 });
  for (const k of Object.keys(c.ath.a)) c.ath.a[k] = 75;
  c.year = 3;
  for (const [key, place] of [['state', 1], ['nationals', 2], ['big', 1]]) c.history.push({ s: c.season, tier: 'hs', year: 3, week: 9, meet: key, key, course: 'lavern', dist: 5000, of: 150, place, time: 900 });
  const r = R.ensureRecruit(c);
  // every program but four has written already; the four are about to (interest just under 25)
  const all = R.radar(c).filter((p) => p.div === 'D1');
  const four = all.slice(-4).map((p) => p.id);
  for (const p of all) { if (four.includes(p.id)) r.interest[p.id] = 24.99; else r.letters[p.id] = true; }
  const news = R.recruitWeek(c);
  const fresh = four.filter((id) => r.letters[id]).length;
  assert.equal(fresh, 4, 'four new letters this week');
  assert.ok(news.includes('A letter from one more program.'), news.join(' / '));
  assert.ok(r.inbox.some((m) => m.title === 'One more program wrote'));
  assert.ok(!news.some((t) => /\b1 more programs\b/.test(t)) && !r.inbox.some((m) => /\b1 more programs\b/.test(m.title)));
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

// --- design and data fixes after the bug hunt --------------------------------------------------------

test('records: a career runner\'s ceiling is reached by age, so a phenom isn\'t a world-class miler in high school', async () => {
  const Tr = await import('../js/game/training.js');
  const { estimate } = await import('../js/game/trackEstimate.js');
  const { RNG } = await import('../js/util.js');
  // near the most a phenom can be: a 96 ceiling (the real world-record holders sit at about 94 to 97)
  assert.deepEqual(K.TALENT.phenom.pot, [89, 96]);
  for (let s = 1; s <= 40; s++) { const c = make({ talent: 'phenom', seed: s }); assert.ok(c.ath.pot >= 89 && c.ath.pot <= 96, `pot ${c.ath.pot}`); }
  assert.equal(Tr.reachAt(96, 25), 96);
  assert.ok(Tr.reachAt(96, 17) <= 90 && Tr.reachAt(96, 14) < Tr.reachAt(96, 16) && Tr.reachAt(96, 20) < 96);
  // growing up takes a career runner no further than their age reaches (it used to go past the ceiling)
  const a = { a: { end: 85.5, spd: 80, hil: 80, mud: 80, kck: 80, iq: 80, con: 80 }, pot: 96, age: 16, fitness: 0.6, fatigue: 0.2 };
  Tr.offseasonGrowth(/** @type {any} */ (a), new RNG(3), true);
  assert.ok(a.a.end <= Tr.reachAt(96, 17) + 1e-9, `end ${a.a.end}`);
  const b = { a: { end: 95.5, spd: 90, hil: 90, mud: 90, kck: 90, iq: 90, con: 90 }, pot: 96, age: 21, fitness: 0.6, fatigue: 0.2 };
  Tr.offseasonGrowth(/** @type {any} */ (b), new RNG(3), true);
  assert.equal(b.a.end, 95.5, 'already past what a 22-year-old reaches: no more');
  // a week's one-off lift (altitude) stops at the reach too
  const w = { a: { end: Tr.reachAt(96, 17) }, pot: 96, age: 17 };
  Tr.liftEnd(w, 0.5);
  assert.equal(w.a.end, Tr.reachAt(96, 17));
  // a typical phenom (a 92 ceiling) at 17, as fast as they can be, rested and alone: not under 3:58 for
  // 1600 m (about the real high school record) nor 8:40 for 3200 m; the rarest (96), not under 3:52 or 8:30
  const hsTimes = (pot) => {
    const e = Tr.reachAt(pot, 17), me = { first: 'Max', last: 'Phenom', sex: 'M', look: {}, a: { end: e, spd: e + 4, hil: e, mud: e, kck: e + 4, iq: e, con: e } };
    return [1600, 3200].map((ev) => estimate({ sex: 'M', tier: 'hs', ath: /** @type {any} */ (me) }, ev));
  };
  const [m16, m32] = hsTimes(92), [x16, x32] = hsTimes(96);
  assert.ok(m16 > 238 && m32 > 520, `typical: ${m16} ${m32}`);
  assert.ok(x16 > 232 && x32 > 510 && x16 < m16, `the rarest: ${x16} ${x32}`);
});

test('weather: a meet\'s temperature follows the time of year at its venue, and the same seed gives the same day', async () => {
  const S = await import('../js/game/schedule.js');
  const { meetForecast } = await import('../js/sim/race.js');
  const { courseById } = await import('../js/data/courses.js');
  const WX = await import('../js/sim/weather.js');
  // Belmont Plateau's September invitationals are warm; the same course in late November is cold
  const ne = make({ region: 'Northeast', school: HS_TEAMS.Northeast[0] });
  const opener = ne.sched.find((e) => e.meet?.key === 'dual');
  assert.equal(opener.meet.course, 'belmont');
  const m = S.meetMonth('hs', ne.sched, opener.meet);
  assert.ok(m > 9 && m < 9.5, `the opener is in early September (${m})`);
  const belmont = courseById('belmont');
  const temps = (month) => Array.from({ length: 60 }, (_, i) => meetForecast(belmont, i * 977, 'x', month).temp);
  const avg = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const sep = temps(9.2), nov = temps(11.7);
  assert.ok(avg(sep) > 19 && avg(sep) < 26, `September ${avg(sep)}`);
  assert.ok(Math.min(...sep) >= 12, `never near freezing in September (${Math.min(...sep)})`);
  assert.ok(avg(nov) < avg(sep) - 8, `November ${avg(nov)}`);
  // the career preview gives the race's own forecast, by the meet's week; and it is the same every time
  assert.deepEqual(K.meetForecastFor(ne, opener.meet), K.meetForecastFor(ne, opener.meet));
  assert.ok(K.meetForecastFor(ne, opener.meet).temp >= 12);
  // a meet in a venue's own month keeps the course's usual temperature; no month: the course's usual day
  for (const [id, [, month]] of Object.entries(WX.SEASON)) assert.ok(Math.abs(WX.seasonTemp(courseById(id), month) - courseById(id).temp) < 1e-9, id);
  assert.deepEqual(meetForecast(belmont, 5, 'k'), meetForecast(belmont, 5, 'k', null));
  // only the temperature moves with the month: the rest of the day is rolled the same
  const a = meetForecast(belmont, 5, 'k', 9.2), b = meetForecast(belmont, 5, 'k', 11.7);
  assert.deepEqual({ ...a, temp: 0, kind0: 0, pFrozen: 0, month: 0 }, { ...b, temp: 0, kind0: 0, pFrozen: 0, month: 0 });
  // the pros race in winter, college finishes before Thanksgiving
  const pro = S.meetMonth('pro', [{ week: 1, type: 'train' }, { week: 2, type: 'meet', meet: { key: 'a' } }, { week: 10, type: 'meet', meet: { key: 'w' } }], { key: 'w' });
  assert.ok(pro > 3 && pro < 4, `the World Championships in March (${pro})`);
});

test('programs: real NCAA regions, First Round halves and home courses near home', async () => {
  const T = await import('../js/game/track.js');
  const { PROGRAMS, programById } = await import('../js/game/programs.js');
  const { courseById } = await import('../js/data/courses.js');
  const okst = programById('cOKST');
  assert.equal(okst.region, 'South Central');
  assert.equal(okst.home, 'osu');
  assert.equal(T.ncaaRegion(okst.region), 'West', 'Oklahoma State runs the West First Round');
  for (const r of ['Midwest', 'Mountain', 'South Central', 'West']) assert.equal(T.ncaaRegion(r), 'West', r);
  for (const r of ['Great Lakes', 'Mid-Atlantic', 'Northeast', 'South', 'Southeast']) assert.equal(T.ncaaRegion(r), 'East', r);
  for (const [id, region] of [['cTLSA', 'South Central'], ['cTTU', 'South Central'], ['cBOIS', 'Mountain'], ['cISU', 'Midwest']]) assert.equal(programById(id).region, region, id);
  assert.notEqual(programById('cALA').home, 'holmdel', 'Alabama doesn\'t run at home in New Jersey');
  // every home course is a real course, and none is across the country from the school
  const far = { West: ['vcp', 'franklin', 'holmdel', 'belmont', 'lehigh', 'apalachee'], South: ['glendoveer', 'mtsac', 'holmdel', 'vcp', 'franklin'],
    Southeast: ['glendoveer', 'mtsac', 'balboa'], 'South Central': ['glendoveer', 'vcp', 'franklin', 'holmdel'], Northeast: ['glendoveer', 'mtsac', 'osu', 'apalachee'] };
  for (const p of PROGRAMS) {
    assert.ok(courseById(p.home) && !courseById(p.home).track, `${p.name}: ${p.home}`);
    assert.ok(!(far[p.region] ?? []).includes(p.home), `${p.name} (${p.region}) at ${p.home}`);
  }
  // a college career's First Round is in its own half
  const c = make();
  K.goToCollege(c, { progId: 'cOKST', schol: 'full' });
  c.wi = c.sched.length; T.startTrack(c, [5000]);
  const fr = c.sched.find((e) => e.meet?.key === 'tregional');
  assert.match(fr.meet.name, /West First Round/);
});

test('the week\'s report: "Rested, you\'d run" names every distance with its unit', async () => {
  const { workoutPanel } = await import('../js/ui/training.js');
  const c = make({ seed: 12 });
  K.goToCollege(c, { progId: programsFor('M')[0].id, schol: 'full' });
  const h = workoutPanel(c);
  const line = h.slice(h.indexOf("Rested, you'd run"));
  assert.match(line, /10,000 m/);
  assert.match(line, /1500 m/);
  assert.ok(!/<\/b> 10000\b/.test(line), line.slice(0, 300));
});

test('coach mode: the summer\'s report says a line once, with how often, not ten times over', async () => {
  const { summerLines } = await import('../js/ui/manager.js');
  const free = { t: 'Ana Ruiz ran the easy days too fast again.', k: 'bad' }, sore = { t: 'Bo Li has a sore shin.', k: 'bad' };
  const out = summerLines([free, free, sore, free, free, free, free, free], 10);
  assert.equal(out.length, 2);
  assert.ok(out.some((l) => l.t === 'Ana Ruiz ran the easy days too fast most weeks.'), JSON.stringify(out));
  assert.ok(out.some((l) => l.t === 'Bo Li has a sore shin.'));
  assert.deepEqual(summerLines([free, free], 10).map((l) => l.t), ['Ana Ruiz ran the easy days too fast in 2 of the 10 weeks.']);
});

test('coach mode: a name is made over years, not four seasons, and calls wear thin', async () => {
  const M = await import('../js/game/manager.js');
  const { RNG } = await import('../js/util.js');
  const { COLLEGES } = await import('../js/data/names.js');
  const r = new RNG(11), keep = Math.random;
  Math.random = () => r.next();
  let d;
  try { d = M.newDynasty({ tier: 'college', sex: 'M', region: 'West', team: COLLEGES[20], build: 'rebuild', coach: 'T' }); } finally { Math.random = keep; }
  const rep0 = d.rep, seasons = (rank, n, titles = false) => {
    const reps = [];
    for (let i = 0; i < n; i++) {
      if (titles) d.trophies.push({ s: d.season, label: 'NCAA Championships', place: 1 });
      M.jobMarket(d, { goal: d.goal, met: true, rank, srank: 0, rows: [] }, new RNG(i));
      d.prestige = Math.min(99, d.prestige + (rank <= 5 ? 2 : 1) + (titles ? 1 : 0));
      d.season++; reps.push(d.rep);
    }
    return reps;
  };
  // goals met and a top-ten finish every year: a better name, but no legend after four seasons
  const mid = seasons(8, 4);
  assert.ok(mid[3] > rep0 && mid[3] < 90, `after four good seasons: ${rep0} -> ${mid}`);
  // national titles every year from there: the best name in the sport, in time
  const top = seasons(1, 8, true);
  assert.ok(top.at(-1) >= 94, `after the titles: ${top}`);
  assert.ok(top[0] < 94, `not at once: ${top}`);

  // calls: each one adds less interest than the last
  const p = { id: 'x', interest: 0.2 };
  d.prospects = [/** @type {any} */ (p)]; d.points = 99;
  const gains = [];
  for (let w = 0; w < 6; w++) { const was = p.interest; d.wi = w; M.call(d, 'x'); gains.push(p.interest - was); }
  assert.ok(gains[0] > 0 && gains.every((g, i) => i === 0 || g < gains[i - 1]), `call gains ${gains}`);
  assert.ok(p.interest < 0.4, `six calls: ${p.interest}`);
});

test('coach mode: a runner who quits in a workout week is left out of its notes, and the week moves on', async () => {
  const CO = await import('../js/game/coaching.js');
  const row = (id, o) => ({ id, avg: 70, target: 70, feel: '', fs: '', tone: '', faded: 0, shape: null, trend: null, ...o });
  const rows = [row('a', { tone: 'good' }), row('gone', { tone: 'good' }), row('b', { faded: 1 }), row('gone2', { faded: 1 })];
  const d = /** @type {any} */ ({ roster: [{ id: 'a' }, { id: 'b' }], tw: { s: 1, w: 2, groups: { v: { key: 'vo2', rows } } } });
  // the page's own lookup: a name not on the roster throws
  const name = (id) => { assert.ok(d.roster.some((x) => x.id === id), `${id} is not on the roster`); return id; };
  const out = CO.workoutNotes(d, name).map((l) => l.t);
  assert.equal(out.length, 2);
  assert.match(out[0], /: a was flying\.$/);
  assert.equal(out[1], 'b faded on Tuesday.');
});
