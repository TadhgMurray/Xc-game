// Meets a coach picks and a home meet (js/game/meetBook.js), a runner's say (js/game/myMeets.js), and where made courses are.
const mem = new Map();
globalThis.localStorage ??= /** @type {any} */ ({ getItem: (/** @type {string} */ k) => mem.get(k) ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => mem.set(k, v), removeItem: (/** @type {string} */ k) => mem.delete(k), key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../js/game/manager.js'), MB = await import('../js/game/meetBook.js'), MM = await import('../js/game/myMeets.js'), CH = await import('../js/game/chemistry.js');
const K = await import('../js/game/career.js'), P = await import('../js/game/proLife.js'), R = await import('../js/game/records.js');
const { COLLEGE_ROWS } = await import('../js/game/programs.js'), { HS_TEAMS, PRO_CLUBS } = await import('../js/data/names.js'), { REAL_MEETS } = await import('../js/data/meets.js');
const { STARTERS } = await import('../js/data/starterCourses.js'), { decodeCourse, encodeCourse } = await import('../js/game/ownCode.js'), { courseById } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
/** @param {number} s @param {() => any} f */
const seeded = (s, f) => { const k = Math.random; let r = s; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647; try { return f(); } finally { Math.random = k; } };
const copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
/** @param {string} tier @param {any} team @param {string} [region] @returns {any} */
const coach = (tier, team, region = '') => seeded(7, () => { const d = D.newDynasty(/** @type {any} */ ({ tier, sex: 'M', region, team, build: 'contender', coach: 'Coach' })); d.seed = 77; return d; });
const row = (/** @type {string} */ id) => COLLEGE_ROWS.find((x) => x[1] === id);
const TEAMS = [coach('hs', HS_TEAMS.Northeast[3], 'Northeast'), coach('hs', HS_TEAMS.Midwest[0], 'Midwest'), coach('college', row('PSU')), coach('college', row('NAU')), coach('college', row('CONN')), coach('pro', PRO_CLUBS[8])];
const dates = (/** @type {any} */ d) => d.sched.filter((/** @type {any} */ e) => e.meet).map((/** @type {any} */ e) => [e.week, e.meet.key, e.meet.course, e.meet.nTeams, e.meet.lvl]);

test('the usual schedule is the one there was, and anyone can pay for it', () => {
  for (const d0 of TEAMS) {
    const d = copy(d0), was = dates(d), o = D.bookCtx(d), list = MB.offers(d, o), plan = { picks: Object.fromEntries(MB.openWeeks(d).map((w) => [String(w), list[w].some((x) => x.def) ? 'usual' : 'train'])), home: null };
    const bill = MB.billOf(d, list, plan.picks, o);
    assert.ok(bill.ok && bill.own <= 0, d.team.name);
    for (const w of MB.openWeeks(d)) { assert.ok(list[w].length >= 3 && list[w].length <= 5, `${d.team.name} week ${w}: ${list[w].length}`); for (const x of list[w]) assert.ok(x.stars >= 1 && x.stars <= 5 && x.fee > 0 && x.trip >= 0 && courseById(x.meet.course)); }
    assert.ok(MB.settle(d, plan, o));
    assert.deepEqual(dates(d), was, 'the same meets, as strong as ever');
  }
});
test('an old save goes on mid-season with the meets it has', () => {
  for (const d0 of TEAMS) {
    const d = copy(d0); delete d.book;
    while (D.inSummer(d)) d.wi++;
    d.wi += 2; const was = dates(d);
    const back = /** @type {any} */ (D.migrateDynasty(copy(d)));
    assert.deepEqual(dates(back), was); assert.equal(MB.canBook(back), false); assert.equal(back.book, undefined);
    assert.equal(MB.settle(back, { picks: {}, home: null }, D.bookCtx(back)), false);
  }
});
test('too much can\'t be spent, and big meets only take good teams', () => {
  const d = copy(TEAMS[0]), o = D.bookCtx(d), list = MB.offers(d, o), dear = Object.fromEntries(MB.openWeeks(d).map((w) => [String(w), [...list[w]].sort((a, b) => b.fee + b.trip - a.fee - a.trip)[0].id]));
  assert.equal(MB.billOf(d, list, dear, o).ok, false); assert.equal(MB.settle(copy(d), { picks: dear, home: null }, o), false);
  const last = MB.offers(copy(TEAMS[3]), { ...D.bookCtx(TEAMS[3]), rank: 999 }), top = Object.values(last).flat().filter((x) => !x.def && x.stars > 3);
  assert.ok(top.length && top.every((x) => !x.in), 'not invited');
});
test('a meet held again and again grows, sooner with a strong host, and skipping a year costs it', () => {
  /** @param {number} p @param {number} host @param {number} n */
  const after = (p, host, n) => { for (let i = 0; i < n; i++) p = MB.grown(p, host); return p; };
  const start = MB.newWorth(50), ten = after(start, 50, 10);
  assert.equal(MB.starsOf(start), 1); assert.ok(ten > start + 20 && MB.starsOf(ten) >= 2, `${ten}`);
  assert.ok(after(start, 90, 10) > ten + 15, 'a strong team at home'); assert.ok(MB.teamsOf(ten, 'hs') > MB.teamsOf(start, 'hs'));
  const d = copy(TEAMS[0]), course = MB.coursesNear(MB.homeSt(d), 'hs')[0];
  const host = (/** @type {any} */ x) => MB.settle(x, { picks: {}, home: { n: 'Our Invitational', c: course, w: 5 } }, D.bookCtx(x));
  assert.ok(host(d)); const p1 = d.book.home.p;
  assert.equal(d.sched.find((/** @type {any} */ e) => !e.summer && e.week === 5).meet.name, 'Our Invitational');
  const kept = copy(d); kept.season++; MB.bookOf(kept, 0); assert.ok(kept.book.home.p > p1);
  const left = copy(d); left.season += 2; MB.bookOf(left, 0); assert.ok(left.book.home.p < kept.book.home.p, 'a year off');
});
test('the big meets are almost always held; small ones start and stop', () => {
  assert.ok(MB.offOdds(90) < 0.003 && MB.offOdds(86) < 0.003 && MB.offOdds(10) > 0.1);
  let big = 0, off = 0, small = 0, came = 0;
  for (const s of [1, 2, 3]) {
    const d = copy(TEAMS[2]); d.seed = s; MB.bookOf(d, 0);
    for (let y = 0; y < 20; y++) {
      d.season++; const b = MB.bookOf(d, 0);
      for (const [id, , , p] of REAL_MEETS) if (p >= 85 && b.real[id]) { big++; if (b.real[id][1]) off++; }
      small += (b.news?.off.length ?? 0); came += (b.news?.new.length ?? 0);
    }
  }
  assert.ok(big > 200 && off / big < 0.02, `${off} of ${big}`); assert.ok(small > 5 && came > 5, `${small} stopped, ${came} started`);
});
test('a made course: kept in the save, raced, and no record of a real course', () => {
  const d = copy(TEAMS[0]), o = D.bookCtx(d); MB.offers(d, o);
  const made = d.book.small.find((/** @type {any} */ m) => String(m.c).startsWith('own_')) ?? null, c = made?.c;
  assert.ok(c, 'some meets are on made courses');
  assert.ok(MB.settle(d, { picks: {}, home: { n: 'Our Invitational', c, w: 5 } }, o));
  assert.ok(d.book.codes[c] && 'doc' in decodeCourse(d.book.codes[c]));
  const back = /** @type {any} */ (D.migrateDynasty(copy(d))), e = back.sched.find((/** @type {any} */ x) => x.meet?.key === 'home');
  assert.equal(courseById(e.meet.course).id, c);
  back.wi = back.sched.indexOf(e);
  const race = /** @type {any} */ (D.buildMeet(back, e.meet)); assert.ok(race instanceof Race);
  for (let i = 0; i < 200000 && !race.finished; i++) race.step(0.1);
  D.recordMeet(back, race, e.meet);
  assert.ok(!Object.keys(back.recs ?? {}).some((k) => k.includes('own_')), 'no program record on it');
  assert.ok(back.history.some((/** @type {any} */ h) => h.course === c), 'it counts for the season');
  mem.clear(); R.recordRace(race); assert.ok(![...mem].some(([k, v]) => /records/.test(k) && !/own/.test(k) && v.includes(c)), 'nor in the record book');
});
test('made courses have a place, and codes from before there were any read the same', () => {
  for (const s of STARTERS) assert.ok(s.at, s.id);
  const got = decodeCourse(STARTERS[0].code); assert.ok('doc' in got);
  assert.equal(got.doc.loc, undefined); assert.equal(encodeCourse(got.doc), STARTERS[0].code);
  const set = decodeCourse(encodeCourse({ ...got.doc, loc: 'VT' })); assert.ok('doc' in set); assert.equal(set.doc.loc, 'VT');
});
test('no captain is a choice, and the one who was takes it hard', () => {
  const d = copy(TEAMS[2]), a = d.roster[0]; CH.nameCaptain(d, a.id); const was = a.morale;
  CH.noCaptain(d); assert.equal(CH.chemOf(d).cap, null); assert.ok(a.morale < was);
  CH.noCaptain(d); assert.equal(CH.chemOf(d).cap, null);
});
/** @param {number} seed @param {any} [o] @returns {any} */
const runner = (seed, o = {}) => seeded(seed, () => K.newCareer(/** @type {any} */ ({ sex: 'F', first: 'Ana', last: 'Ruiz', region: 'Northeast', state: 'CT', archetype: 'balanced', talent: 'prospect', tactic: 'pack', school: HS_TEAMS.Northeast[3], seed, ...o })));
test('a runner suggests one meet a season, and Coach decides', () => {
  let yes = 0;
  for (let s = 1; s <= 40; s++) {
    const c = runner(s), S = MM.suggestions(c); assert.ok(S && S.list.length >= 3 && S.list.length <= 4);
    const near = S.list.findIndex((m) => m.mi <= 150), was = copy(c.sched), a = MM.suggest(c, near); assert.ok(a);
    const e = c.sched.find((/** @type {any} */ x) => x.week === S.w);
    if (a.yes) { yes++; assert.equal(e.meet.name, S.list[near].n); assert.equal(e.meet.key, S.now.key); assert.ok(K.buildMeet(c, e.meet).runners.length > 20); } else assert.deepEqual(c.sched, was);
    assert.equal(MM.suggestions(c), null); assert.equal(MM.suggest(c, 0), null, 'once');
  }
  assert.ok(yes > 8 && yes < 38, `${yes} of 40`);
  const c = runner(3), far = { mi: 2000, stars: 5 }, by = { mi: 60, stars: 2 };
  assert.ok(MM.yesOdds(c, /** @type {any} */ (by)) > MM.yesOdds(c, /** @type {any} */ (far)) + 0.3);
  c.wi = 1; assert.equal(MM.suggestions(c), null, 'only before the season');
  assert.equal(MM.suggestions(runner(3, { coached: true })), null);
});
test('a pro picks every week, and pays for the smaller races', () => {
  const c = runner(5); c.season = 8; c.year = 4; c.tier = 'college'; seeded(5, () => K.turnPro(c)); assert.ok(P.newWinter(c));
  c.pro.lvl = 2; c.pro.pay = 35000; delete c.pro.job; c.pro.picks = { 2: 'strong', 3: 'off', 4: 'strong', 5: 'off' }; c.pro.trips = 0; c.pro.buy = [];
  const have = P.left(c), all = P.choices(c);
  for (const w of [2, 3, 4, 5]) assert.equal(Object.keys(all[w]).length, 4);
  assert.ok(P.pickRace(c, '3', 'a')); assert.equal(P.left(c), have - Number(all[3].a?.cost)); assert.ok(!P.pickRace(c, '3', 'strong'));
  assert.ok(K.buildMeet(c, /** @type {any} */ (all[3].a).e.meet).runners.length > 20);
  P.startWinter(c); assert.equal(c.sched[2].meet.key, 'open3a');
  c.pro.set = false; c.pro.saved = -23000; assert.equal(P.pickRace(c, '5', 'a'), false, 'no money for it');
});
