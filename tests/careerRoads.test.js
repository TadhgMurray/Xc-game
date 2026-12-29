// The roads of a runner's career: who calls when you turn pro and how you go on if nobody does, college visits, the coach who came
// to watch, a new rival after five straight wins, and the easier week on the track.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), P = await import('../js/game/proLife.js'), O = await import('../js/game/offers.js');
const R = await import('../js/game/recruiting.js'), V = await import('../js/game/visit.js'), RV = await import('../js/game/rivals.js');
const { coachSaw, seen } = await import('../js/game/coachSaw.js'), { startFame, fame } = await import('../js/game/followers.js'), W = await import('../js/game/workouts.js');
const { HOSTS, SCENES, ASKS } = await import('../js/data/visitScenes.js'), { HS_TEAMS } = await import('../js/data/names.js'), { clubPlace } = await import('../js/game/clubs.js');
const { proPage, proEndHtml } = await import('../js/ui/proLife.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed, talent = 'prospect') => seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent, tactic: 'pack', seed }));
/** a graduate as good as this, with so many followers */
const grad = (seed, end, n = null) => { const c = make(seed); c.tier = 'college'; for (const k of Object.keys(c.ath.a)) c.ath.a[k] = end; if (n != null) { startFame(c); fame(c).n = n; } return c; };
const copy = (x) => JSON.parse(JSON.stringify(x));

test('the better you are, the more clubs call, and the more they pay', () => {
  const at = (end) => { let n = 0, pay = 0; for (let s = 1; s <= 20; s++) { const l = O.offers(grad(s, end)); n += l.length; pay += l[0]?.pay ?? 0; } return [n / 20, pay / 20]; };
  const [weak, ok, good, star] = [60, 74, 81, 93].map(at);
  assert.deepEqual(weak, [0, 0]); assert.equal(ok[0], 1); assert.ok(good[0] > 1 && star[0] >= 4, `${good[0]}, ${star[0]}`);
  assert.ok(ok[1] < good[1] && good[1] < star[1]);
  for (let s = 1; s <= 20; s++) {
    const l = O.offers(grad(s, 93));
    assert.equal(new Set(l.map((d) => d.club)).size, l.length, 'each from another club'); assert.equal(new Set(l.map((d) => d.kind)).size, l.length, 'and of another kind');
    assert.ok(l.every((d) => clubPlace(d.club) && d.pay >= 12000) && l.every((d, i) => !i || d.pay <= l[i - 1].pay));
    assert.deepEqual(l, O.offers(grad(s, 93)), 'the same when asked again');
  }
});
test('your following counts: too few for how good you are and nobody calls, more brings another club', () => {
  const usual = O.usual(74);
  assert.equal(O.offers(grad(3, 74, usual)).length, 1);
  assert.equal(O.offers(grad(3, 74, usual / 6)).length, 0); assert.match(O.whyNone(grad(3, 74, usual / 6)), /too few people follow you/);
  assert.ok(O.offers(grad(3, 74, usual * 8)).length > 1);
  assert.equal(O.canSemi(grad(3, 55, 1000)), false); assert.equal(O.canSemi(grad(3, 55, 80000)), true, 'a big following gets you a semi-pro\'s place');
});
test('every kind of deal does what it says', () => {
  const sign = (kind, seed = 0) => { for (let s = seed + 1; s < 200; s++) { const c = grad(s, 88), d = O.offers(c).find((x) => x.kind === kind); if (d) { seeded(s, () => K.turnPro(c, { deal: d })); P.newWinter(c); return { c, d, w: c.pro }; } } throw new Error(kind); };
  for (const k of ['money', 'care', 'group', 'two', 'bonus']) { const { c, d, w } = sign(k); assert.equal(P.payOf(w), d.pay); assert.equal(c.team.id, d.club); assert.equal(c.signed, undefined); assert.equal(w.job, undefined); }
  const care = sign('care'); assert.deepEqual(care.w.buy, O.covers(care.d)); assert.equal(P.left(care.c), P.toSpend(care.c), 'the club pays'); assert.equal(P.toggleBuy(care.c, 'early'), false);
  const two = sign('two'); P.startWinter(two.c); P.settle(two.c); assert.equal(two.w.end.kept, true); assert.match(proEndHtml(two.c), /another winter with/);
  two.c.wi = 0; two.c.season++; P.newWinter(two.c); assert.equal(P.payOf(two.c.pro), two.d.pay, 'the second winter');
  P.startWinter(two.c); P.settle(two.c); assert.ok(!two.c.pro.end.kept && two.c.pro.end.lvl === two.d.lvl - 1, 'and no third');
  const win = (x) => { P.startWinter(x.c); const m = x.c.sched[1].meet; x.c.history.push({ s: x.c.season, tier: 'pro', key: m.key, meet: m.name, place: 1 }); return P.prizes(x.c)[0].d; };
  assert.equal(win(sign('bonus')), 2 * win(sign('money')));
  care.c.wi = 0; care.c.season++; P.newWinter(care.c); assert.ok(!care.c.pro.free, 'only the first winter');
});
test('nobody calls: semi-pro, amateur or on savings, and up from there and down to it', () => {
  const c = grad(5, 60); assert.match(proPage(c).title, /No contract yet/); assert.equal(O.canSemi(c), false);
  seeded(5, () => K.turnPro(c)); P.newWinter(c); assert.equal(c.pro.job, 'full'); assert.equal(c.pro.picks[2], 'weak');
  assert.equal(P.pickRace(c, '2', 'strong'), false, 'not invited'); assert.equal(P.takeJob(c, 'none'), false); assert.equal(P.takeJob(c, 'part'), false);
  assert.equal(P.toSpend(c), 6000); P.startWinter(c); c.plan.miles = 100; c.plan.auto = false; c.wi = 0;
  assert.ok(K.thisWeek(c).miles <= 72, `${K.thisWeek(c).miles}`);
  const s = grad(6, 68); seeded(6, () => K.turnPro(s)); P.newWinter(s); assert.equal(s.pro.job, 'part'); s.pro.saved = 20000; assert.ok(P.takeJob(s, 'none')); assert.equal(P.toSpend(s), 8000); assert.ok(P.takeJob(s, 'part'));
  P.startWinter(s); s.qual.trials = true; P.settle(s); const e = s.pro.end;
  assert.ok(e.met && e.lvl === 1 && e.deals.length >= 2); assert.match(proEndHtml(s), /clubs want you/);
  assert.ok(P.answerOffer(s, '1')); assert.equal(P.answerOffer(s, 'stay'), false); const want = e.deals[1];
  s.wi = 0; s.season++; s.qual = {}; P.newWinter(s); assert.equal(s.team.id, want.club); assert.equal(P.payOf(s.pro), want.pay); assert.equal(s.pro.job, undefined);
  s.pro.till = 0; P.startWinter(s); P.settle(s); assert.equal(s.pro.end.lvl, 0); s.wi = 0; s.season++; P.newWinter(s); assert.equal(s.pro.lvl, 0); assert.ok(s.pro.job, 'dropped, and going on');
  assert.ok(K.migrateCareer(copy(s)).pro.job);
});
test('a shared or coached career, and one in another event, have no such offers', () => {
  assert.equal(O.own({ ...grad(7, 90), mp: {} }), false); assert.equal(O.own({ ...grad(7, 90), coached: true }), false);
  const c = { ...grad(7, 90), mp: {} }; assert.equal(K.proOffer(c).step, 2);
});

const senior = (seed, end = 78) => { const c = make(seed); c.year = 4; for (const k of Object.keys(c.ath.a)) c.ath.a[k] = end; const r = R.ensureRecruit(c); for (const p of R.radar(c).slice(0, 40)) r.interest[p.id] = 70; return c; };
const go = (c, pid, pick) => { assert.ok(V.setOff(c, pid)); for (let s = V.stop(c), i = 0; s.kind !== 'end'; s = V.stop(c), i++) { let k = pick(s, i) % s.a.length; while (s.a[k].off) k = (k + 1) % s.a.length; assert.ok(V.answer(c, k)); } const t = V.trip(c); return { t, ...V.goHome(c) }; };
test('a visit is a free weekend, costs your legs, and tells you true things', () => {
  const c = senior(11), ids = Object.keys(c.recruit.interest), f0 = c.ath.fatigue, left = c.recruit.visitsLeft;
  const { rep, t } = go(c, ids[0], (s) => (s.kind === 'run' ? 1 : 0));
  assert.equal(c.recruit.visitsLeft, left - 1); assert.ok(c.ath.fatigue > f0); assert.ok(rep.know.length >= 3); assert.equal(t.asked.length, V.QUESTIONS);
  assert.match(V.busy(c), /away this weekend/); assert.equal(V.setOff(c, ids[1]), null);
  c.wi++; assert.match(V.busy(c), /race this Saturday/); c.wi++; assert.equal(V.busy(c), null);
  const card = R.programCard(c, ids[0]); assert.ok(rep.know.every((k) => card.knows(k))); assert.equal(R.programCard(c, ids[1]).knows('team'), false);
  assert.ok(!('trip' in R.packRecruit(c.recruit)));
  // one left halfway is over when the week is
  assert.ok(V.setOff(c, ids[1])); V.answer(c, 0); const back = K.migrateCareer(copy(c)); assert.ok(V.trip(back)); R.recruitWeek(back, null); assert.equal(V.trip(back), null); assert.ok(back.recruit.visits[ids[1]]);
});
test('two visits differ, and what you do moves the coach', () => {
  const c = senior(12), ids = Object.keys(c.recruit.interest), seenAll = [];
  for (let i = 0; i < 5; i++) { c.wi = [0, 2, 4, 6][i] ?? 0; delete c.recruit.away; const { t } = go(c, ids[i], () => i); seenAll.push(...t.scenes); }
  assert.ok(new Set(seenAll).size >= 13, `${new Set(seenAll).size} different of 15`);
  let up = 0, down = 0;
  for (let s = 20; s < 50; s++) {
    const run = (best) => { const x = senior(s, 84), pid = Object.keys(x.recruit.interest).find((id) => R.programCard(x, id).p.div === 'D1' && Math.abs(R.recruitScore(x) - R.wantScore(x, R.programCard(x, id).p) - 5) <= 2); x.recruit.offers[pid] = { schol: 'partial', s: 1, year: 4 };
      const like = (a, cu) => a.like?.[cu] ?? a.like?.all ?? 0, p = R.programCard(x, pid).p, r = go(x, pid, (st) => { const src = st.kind === 'scene' ? [...HOSTS, ...SCENES].find((q) => q.a[0].t === st.a[0].t && q.a.length === st.a.length).a : st.kind === 'ask' ? ASKS : null; if (!src) return best ? 1 : 3; const l = src.map((a) => like(a, p.culture)); return l.indexOf((best ? Math.max : Math.min)(...l)); });
      return { liked: r.rep.liked, offer: x.recruit.offers[pid].schol }; };
    const a = run(true), b = run(false); assert.ok(a.liked > b.liked); up += +(a.offer === 'full'); down += +(b.offer === 'none');
  }
  assert.ok(up > 0 && down > 0, `up ${up}, down ${down}`);
});
test('every scene has four to six answers, and none is empty', () => {
  for (const s of [...HOSTS, ...SCENES]) { assert.ok(s.a.length >= 4 && s.a.length <= 6, s.k); assert.equal(new Set(s.a.map((a) => a.t)).size, s.a.length); assert.ok(s.a.every((a) => a.t && a.sub && a.say)); }
});

const runner = (id, place, o = {}) => ({ ath: { id, first: 'A', last: id, a: { end: 70, spd: 70, con: 70, hil: 70, mud: 70, kck: 70, iq: 70 } }, place, time: 1000 + place, teamId: id, team: { name: `School ${id}` }, ph: { cs: 5 - place * 0.001 }, kmPlace: [], ...o });
test('the coach who came says what happened', () => {
  const c = senior(13), pid = Object.keys(c.recruit.interest)[0], meet = { key: 'state', name: 'State' };
  const race = (place, kmPlace, tally = {}, bonks = 0) => { const all = Array.from({ length: 60 }, (_, i) => runner(`r${i}`, i + 1)); all[place - 1] = runner('me', place, { ath: c.ath, teamId: 'me', kmPlace, tally: { pack: [], box: 0, wEnd: 0.05, kickAt: null, ...tally }, bonks, ph: { cs: 5 - place * 0.001 } }); return { runners: all, splitAt: [1000, 2000, 3000, 4000], D: 5000, course: {} }; };
  const ks = (r) => seen(c, r, r.runners.find((x) => x.ath.id === 'me'), pid).map((x) => x.k);
  assert.ok(ks(race(30, [5, 9, 18, 26], {}, 1)).includes('out')); assert.ok(ks(race(10, [30, 24, 18, 14])).includes('up')); assert.ok(ks(race(10, [15, 15, 14, 14], { kickAt: 300 })).includes('kick'));
  assert.ok(ks(race(1, [2, 1, 1, 1])).includes('win')); assert.ok(!ks(race(12, [12, 12, 12, 12])).includes('up'));
  assert.deepEqual(coachSaw(c, race(10, [30, 24, 18, 14]), meet), [], 'nobody came');
  c.recruit.eyes = { pid, key: 'state', s: c.season }; const i0 = c.recruit.interest[pid];
  const [line] = coachSaw(c, race(10, [30, 24, 18, 14]), meet); assert.match(line, /^Coach .+: ".*(30th|20 people)/); assert.ok(c.recruit.interest[pid] > i0); assert.equal(c.recruit.inbox[0].kind, 'call');
  assert.deepEqual(coachSaw(c, race(10, [30, 24, 18, 14]), meet), [], 'once');
  c.recruit.eyes = { pid, key: 'state', s: c.season }; const i1 = c.recruit.interest[pid]; coachSaw(c, race(30, [5, 9, 18, 26], {}, 1), meet); assert.ok(c.recruit.interest[pid] < i1);
});

test('five straight wins bring a new rival a step faster; a loss starts the count again', () => {
  const c = make(15), rv = c.rivals[0], meet = { key: 't', name: 'Test' };
  const race = (won) => ({ runners: [{ ath: c.ath, place: won ? 1 : 2, time: 900, teamId: c.team.id }, { ath: rv.ath, place: won ? 2 : 1, time: won ? 903 : 897, teamId: rv.team.id }], teamScores: () => [], course: {}, _ratings: { by: new Map() } });
  for (const won of [true, true, true, true, false, true, true, true, true]) { RV.afterRace(c, race(won), meet); assert.deepEqual(RV.stepUp(c), []); }
  RV.afterRace(c, race(true), meet); const n = c.rivals.length, [line] = RV.stepUp(c);
  assert.match(line, /five times in a row\. Your new rival is/); assert.equal(c.rivals.length, n); assert.ok(c.exRivals.some((x) => x.ath.id === rv.ath.id));
  const next = c.rivals.at(-1), by = K.flat5k(c.ath) - K.flat5k(next.ath); assert.ok(by > 0 && by < 45, `${by} s faster`); assert.deepEqual(RV.stepUp(c), []);
  assert.deepEqual(RV.stepUp({ ...c, mp: {} }), []);
});
test('one line about one rival, however many are there', () => {
  const c = make(16), runners = [{ ath: c.ath, place: 1, time: 900, teamId: c.team.id }, ...c.rivals.map((r, i) => ({ ath: r.ath, place: i + 2, time: 905 + i, teamId: r.team.id }))];
  assert.equal(RV.afterRace(c, { runners, teamScores: () => [], course: {}, _ratings: { by: new Map() } }, { key: 't', name: 'Test' }).length, 1);
  assert.ok(c.rivals.every((r) => c.h2h[r.ath.id].w === 1), 'and the record is kept against them all');
});
test('the track plan: an easier week after four at race pace', () => {
  const c = { sched: [{ type: 'train', week: 1 }, { type: 'train', week: 2 }], wi: 0 }, a = (n) => ({ sharpRun: n });
  assert.equal(W.easeNow(c, [a(3)]), false); assert.equal(W.easeNow(c, [a(4)]), true); assert.equal(W.easeNow({ ...c, sched: [{ type: 'meet', week: 1, meet: { champ: true } }] }, [a(5)]), false);
  assert.equal(W.easeNow({ ...c, sched: [c.sched[0], { type: 'meet', week: 2, meet: { champ: true } }] }, [a(3)]), true);
});
