// Followers and deals (js/game/followers.js): who follows, what a deal asks and pays, which states allow them, and what the money does.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const K = await import('../js/game/career.js'), F = await import('../js/game/followers.js'), P = await import('../js/game/proLife.js'), C = await import('../js/game/carryOn.js');
const D = await import('../js/data/dealStates.js'), { ALL_STATES, schoolsIn } = await import('../js/game/homeState.js');
/** a real school in a state, or a made-up one with none @param {string | undefined} state */
const at = (state) => { const s = state && schoolsIn(state)[0]; return s ? { state, schoolId: s.id, school: [s.name, s.short, ...s.colors] } : { school: ['Maple', 'MPL', '#111111', '#eeeeee'] }; };
const copy = (x) => JSON.parse(JSON.stringify(x));
/** a high school runner of your own, with followers @param {any} [o] */
function start({ n, seed = 5, ...o } = {}) {
  const state = 'state' in o ? o.state : 'GA';
  const c = K.newCareer({ sex: 'M', talent: 'phenom', archetype: 'balanced', region: 'Southeast', seed, ...o, ...at(state) });
  F.startFame(c);
  if (n != null) c.fame.n = n;
  return c;
}
/** a week goes by, with a result if there's one @param {any} c @param {any} [h] */
function week(c, h) {
  if (h) c.history.push({ s: c.season, tier: c.tier, year: c.year, week: c.sched[c.wi]?.week ?? 0, meet: h.key, course: 'nope', dist: 5000, of: 100, time: 990, ...h });
  return K.nextWeek(c);
}
/** put an offer on the table @param {any} c @param {string} id */
function offered(c, id) { const d = F.DEALS[id]; c.fame.offers.push({ id, pay: d[c.tier], ...(d.less ? { less: d.less } : {}), till: c.fame.w + 4 }); }
const college = (c, id = 'colorado') => { K.goToCollege(c, { pid: K.progById(id) ? id : undefined, schol: 'full' }); return c; };
/** no luck: nobody new asks */
const quietly = (f) => { const was = F.TUNE.odds; F.TUNE.odds = 0; try { return f(); } finally { F.TUNE.odds = was; } };

test('only your own career has followers, and one without them is played as before', () => {
  for (const o of [{ coached: true }, { mp: { id: 'x', slot: 0, fseed: 1 } }]) { const c = start(o); assert.equal(c.fame, undefined); assert.equal(F.fame(c), null); }
  const a = K.newCareer({ sex: 'M', talent: 'phenom', archetype: 'balanced', region: 'Southeast', seed: 5, ...at('GA') }), b = copy(a);
  F.startFame(b);
  for (let i = 0; i < 5; i++) for (const c of [a, b]) { K.advanceWeek(c); K.nextWeek(c); }
  assert.equal(a.fame, undefined);
  assert.deepEqual(b.ath, a.ath, 'the same runner with followers and without');
  assert.ok(!K.migrateCareer(copy(K.packCareer(a))).fame, 'an old save has none');
  assert.deepEqual(K.migrateCareer(copy(K.packCareer(b))).fame, b.fame, 'and it is saved');
  for (const bad of [null, 3, {}, { n: 'x', deals: 1, offers: [null, { id: 'nope' }] }]) { const c = K.migrateCareer({ ...copy(b), fame: bad }); assert.ok(c); K.advanceWeek(c); K.nextWeek(c); if (c.fame) assert.ok(Number.isFinite(c.fame.n)); }
});

test('followers: results bring them, about as many as the page says, and quiet weeks lose a few', () => quietly(() => {
  const c = start();
  assert.equal(c.fame.n, 200);
  week(c); assert.equal(c.fame.n, 199); assert.equal(c.fame.last[0].t, 'A quiet week');
  week(c, { key: 'dual', place: 1 }); week(c); week(c, { key: 'invite', place: 1 }); week(c); week(c, { key: 'big', place: 2 }); week(c, { key: 'conf', place: 1 });
  assert.ok(c.fame.n > 900 && c.fame.n < 2200, `good in your league: ${c.fame.n}`);
  week(c, { key: 'state', place: 1 });
  assert.ok(c.fame.n > 4500 && c.fame.n < 7500, `State champion: ${c.fame.n}`);
  week(c, { key: 'nationals', place: 1 });
  assert.ok(c.fame.n > 15000 && c.fame.n < 25000, `best in the country: ${c.fame.n}`);
  const n = c.fame.n, q = start({ n: 1000 });
  assert.equal(F.gainOf(q, { ...c.history[0], place: 40 }, 1000), 0, 'a bad day brings nobody');
  assert.equal(F.gainOf(q, { ...c.history[0], jv: true }, 0), 0);
  assert.ok(n > 0);
  const old = K.migrateCareer({ ...copy(c), fame: undefined }); F.startFame(old);
  assert.ok(old.fame.n > 8000, 'an older save starts with what its results would have brought');
}));

test('followers: a finish within a second brings more', () => quietly(() => {
  const race = (gap) => ({ results: () => [{ r: { ath: { id: 'me' }, time: 990 } }, { r: { ath: { id: 'b' }, time: 990 + gap } }] });
  const [near, far] = [0.3, 4].map((gap) => { const c = start(); F.noteFinish(c, race(gap), 'conf'); week(c, { key: 'conf', place: 1 }); return c; });
  assert.ok(near.fame.n > far.fame.n); assert.match(near.fame.last[0].t, /by 0\.3 s/);
}));

test('an afternoon for someone else: brings some, less if you were there lately, tires you a little, and never in a race week', () => quietly(() => {
  const c = start({ n: 6000 }), b = start({ n: 6000 }); c.wi = b.wi = c.sched.findIndex((e) => e.type === 'train');
  assert.ok(F.setHelp(c, 'food')); assert.equal(F.setHelp(c, 'nope'), false);
  for (const x of [c, b]) { K.advanceWeek(x); K.nextWeek(x); }
  assert.equal(c.fame.last[0].t, 'An afternoon at the food bank'); assert.equal(c.fame.n, 6180);
  assert.ok(c.ath.fatigue > b.ath.fatigue && c.ath.fatigue < b.ath.fatigue + 0.05); assert.deepEqual(c.ath.a, b.ath.a);
  assert.equal(c.fame.help, ''); assert.equal(F.helpBrings(c), Math.round(6180 * F.TUNE.helpAgain));
  c.wi = c.sched.findIndex((e) => e.type === 'meet'); assert.equal(F.setHelp(c, 'kids'), false);
}));

test('aura: from how you win and lose, back toward the start in quiet weeks, and a result reaches further with it', () => quietly(() => {
  const c = start(), a = F.TUNE.aura; assert.equal(c.fame.aura, a);
  const run = (gap, place, kmPlace) => ({ results: () => Array.from({ length: 30 }, (_, i) => ({ r: { ath: { id: i === place - 1 ? 'me' : `x${i}` }, time: 900 + i * gap, kmPlace: i === place - 1 ? kmPlace : [] } })) });
  F.noteFinish(c, run(12, 1, [3, 1]), 'dual'); week(c, { key: 'dual', place: 1 });
  assert.ok(c.fame.aura > a); assert.match(c.fame.aur[0].t, /^Won by 12 s$/);
  const up = c.fame.aura; week(c); assert.ok(c.fame.aura < up && c.fame.aura > a); assert.deepEqual(c.fame.aur, []);
  F.noteFinish(c, run(1, 9, [20, 18]), 'conf'); week(c, { key: 'conf', place: 9 }); assert.match(c.fame.aur[0].t, /^Passed 9 late on$/);
  const was = c.fame.aura; F.noteFinish(c, run(1, 25, [9]), 'big'); week(c, { key: 'big', place: 25 }); assert.match(c.fame.aur[0].t, /^Passed by 16 late on$/); assert.ok(c.fame.aura < was);
  const [lo, hi] = [0, 100].map((x) => { const r = start({ n: 1000 }); r.fame.aura = x; week(r, { key: 'state', place: 1 }); return r.fame.n - 1000; });
  assert.equal(Math.round((hi / lo) * 100), 150);
}));

test('a post: one a week if you want, and it is gone after', () => quietly(() => {
  const c = start({ n: 6000 });
  assert.deepEqual(F.posts(c).map((p) => p.k), ['team', 'work', 'none']);
  assert.ok(F.setPost(c, 'team')); assert.equal(F.setPost(c, 'shoes'), false);
  week(c); assert.equal(c.fame.n, 6090); assert.equal(c.fame.post, 'none');
}));

test('states: all 51, once each, and where it is not allowed offers wait until college', () => {
  const all = [...D.DEALS_YES, ...D.DEALS_NO, ...D.DEALS_UNSURE];
  assert.deepEqual([...all].sort(), ALL_STATES.map((s) => s[0]).sort());
  for (const [state, ok] of [['GA', true], ['TX', false], ['VT', false], [undefined, false]]) assert.equal(F.allowed(start({ state })), ok, String(state));
  const was = F.TUNE.odds; F.TUNE.odds = 1;
  const c = start({ state: 'TX', n: 900 });
  week(c); F.TUNE.odds = was;
  assert.equal(c.fame.offers[0].id, 'shop'); assert.equal(c.fame.offers[0].wait, 1);
  assert.match(c.news.join(' '), /has to wait/); assert.equal(F.newDeal(c), false);
  assert.equal(F.sign(c, 'shop'), false);
  for (let i = 0; i < 7; i++) week(c);
  assert.ok(c.fame.offers.some((o) => o.id === 'shop'), 'it waits as long as it takes');
  c.year = 4; college(c); F.fameWeek(c, null);
  assert.equal(c.fame.offers.length, 1); assert.ok(F.sign(c, 'shop'));
  F.TUNE.odds = 1; week(c); F.TUNE.odds = was; assert.ok(!c.fame.offers.some((o) => o.id === 'shop'), 'and is this year\'s');
});

test('offers: by followers, once a year, and carrying on stops for one', () => {
  const was = F.TUNE.odds; F.TUNE.odds = 1;
  try {
    const few = start({ n: 300 }); week(few); assert.equal(few.fame.offers.length, 0);
    const c = start({ n: 9000 });
    c.wi = 2; week(c); assert.equal(F.newDeal(c), true);
    assert.equal(C.stopAt(c, { gains: {}, injured: 0, events: [], body: [] }, 'ok'), 'deal');
    for (let i = 0; i < 3; i++) week(c);
    assert.ok(!c.fame.offers.some((o) => o.id === 'shoes'), 'a shoe brand wants a top ten in the country');
    assert.ok(F.refuse(c, 'shop')); week(c); assert.ok(!c.fame.offers.some((o) => o.id === 'shop'), 'no is no, for this year');
    c.fame.n = 20000; week(c, { key: 'nationals', place: 8 });
    assert.ok(c.fame.offers.some((o) => o.id === 'shoes'));
  } finally { F.TUNE.odds = was; }
});

test('the shop: a Saturday without the run, never on a race, and paid as it is done', () => quietly(() => {
  const c = start({ n: 1000 });
  offered(c, 'shop'); assert.ok(F.sign(c, 'shop'));
  const store = c.fame.deals[0].asks[0]; assert.equal(store.k, 'store');
  for (let i = 0; i < 6 && c.fame.deals[0].asks[0] === store; i++) {
    if (store.by === c.fame.w) {
      assert.equal(c.sched[c.wi].type, 'train');
      const wk = K.thisWeek(c), d = c.fame.deals; c.fame.deals = []; const full = K.thisWeek(c); c.fame.deals = d;
      assert.equal(wk.days[5].s, 'rest'); assert.equal(wk.miles, full.miles - full.days[5].mi); assert.equal(wk.days.reduce((s, x) => s + x.mi, 0), wk.miles);
    }
    week(c);
  }
  assert.equal(c.fame.cash, 100);
  assert.ok(F.setPost(c, 'shop')); week(c);
  assert.equal(c.fame.cash, 150); assert.equal(c.fame.deals.length, 0);
}));

test('the bars: three posts before the meet, more if you say you\'ll win it, and it costs you if you\'re well beaten', () => quietly(() => {
  for (const [plain, place] of [[false, 1], [false, 9], [true, 9]]) {
    const c = start({ n: 6000 }); offered(c, 'bars'); assert.ok(F.sign(c, 'bars', { plain }));
    let n = 0;
    for (; c.sched[c.wi].meet?.key !== 'state' && n < 20; n++) { if (c.fame.deals.length) F.setPost(c, 'bars'); week(c); }
    assert.equal(c.fame.cash, plain ? 250 : 400); assert.equal(c.fame.deals.length, 0);
    assert.equal(!!c.fame.said, !plain);
    c.fame.n = 9000; week(c, { key: 'state', place });
    const said = c.fame.last.find((x) => /You said/.test(x.t));
    if (plain) assert.ok(!said); else assert.equal(Math.sign(said.d), place === 1 ? 1 : -1);
    assert.equal(c.fame.said ?? null, null);
  }
}));

test('a post not made: the deal is over, unpaid, and some leave', () => quietly(() => {
  const c = start({ n: 20000 }); offered(c, 'shoes'); F.sign(c, 'shoes');
  let stopped = 0;
  while (c.fame.deals.length) { if (F.postDue(c)) stopped++; week(c); }
  assert.equal(stopped, 1, 'the week it was due you were told'); assert.equal(c.fame.cash, 0);
  assert.ok(c.fame.last.some((x) => x.d < -900)); assert.ok(c.log.some((l) => /ended your deal/.test(l.text)));
}));

test('college: small deals come to $1,000 a year, and past $600 in Division I one takes a week to clear', () => quietly(() => {
  assert.equal(F.DEALS.shop.college + F.DEALS.bars.college + F.DEALS.camp.college, 1000);
  const c = start(); c.year = 4; college(c); c.fame.n = 8000; F.fameWeek(c, null);
  for (const id of ['shop', 'bars', 'camp']) { offered(c, id); assert.ok(F.sign(c, id)); }
  const d1 = K.program(c).div == null || K.program(c).div === 'D1';
  assert.deepEqual(c.fame.deals.map((d) => d.from - c.fame.w), [0, 0, d1 ? 1 : 0]);
  offered(c, 'shoes'); F.sign(c, 'shoes');
  if (d1) { assert.equal(F.setPost(c, 'shoes'), false, 'not before it clears'); week(c); assert.ok(F.setPost(c, 'shoes')); week(c); assert.equal(c.fame.cash, 2000); }
}));

test('the camp: fewer miles in the first week of the next season', () => quietly(() => {
  const c = start({ n: 6000 }); offered(c, 'camp'); F.sign(c, 'camp');
  c.wi = c.sched.length; K.endSeason(c);
  assert.equal(c.season, 2); assert.equal(c.wi, 0);
  const wk = K.thisWeek(c); assert.ok(wk.miles < c.plan.miles * 0.7); week(c);
  assert.equal(c.fame.cash, 800); assert.ok(K.thisWeek(c).miles > c.plan.miles * 0.75);
}));

test('the money: therapy, your family, the team camp and a flight, and no rating moves', () => quietly(() => {
  const c = start({ n: 6000 }), a0 = copy(c.ath.a);
  assert.equal(F.buy(c, 'therapy'), false, 'not without the money');
  c.fame.cash = 1400;
  for (const k of ['therapy', 'family', 'teamcamp', 'flight']) { assert.ok(F.buy(c, k), k); assert.equal(F.buy(c, k), false, 'once'); }
  assert.equal(c.fame.cash, 0); assert.deepEqual(c.ath.a, a0);
  const far = c.sched.find((e) => e.meet?.guest).meet;
  assert.ok(far.big); assert.notEqual(far.region, c.region);
  c.wi = c.sched.findIndex((e) => e.meet === far);
  assert.ok(K.buildMeet(c, far).runners.length > 80, 'and it has a field');
  c.ath.body.load.shin = 2; F.fameWeek(c, null); assert.ok(c.ath.body.load.shin < 2);
  const m = c.ath.morale = 0.5; F.fameWeek(c, { key: 'state' }); assert.ok(c.ath.morale > m); assert.equal(c.fame.buys.family, undefined);
  c.wi = c.sched.length; K.endSeason(c); c.ath.morale = 0.5; F.fameWeek(c, null); assert.ok(c.ath.morale > 0.5);
  const b = start(); b.fame.cash = 250; F.buy(b, 'family');
  while (b.part === 'xc' && b.wi < b.sched.length) week(b);
  assert.equal(b.fame.cash, 250, 'paid back when you never got there');
}));

test('turning pro: $7,500 at most, once, $2,000 more with 25,000, and the contracts are as they were', () => {
  const pro = (cash, n, good = 90) => {
    const c = start(); c.year = 4; college(c);
    for (const k of ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con']) c.ath.a[k] = good;
    Object.assign(c.fame, { cash, n, tier: 'college' }); offered(c, 'shoes'); F.sign(c, 'shoes');
    K.turnPro(c); P.newWinter(c); return c;
  };
  for (const [cash, n, saved] of [[0, 100, 0], [600, 24999, 600], [40000, 100, 7500], [40000, 25000, 9500], [0, 90000, 2000]]) {
    const c = pro(cash, n);
    assert.ok(c.pro.lvl > 0); assert.equal(c.pro.saved, saved); assert.equal(c.fame.cash, 0);
    assert.equal(c.fame.deals.length, 0, 'the shoe deal is over');
    assert.equal(P.toSpend(c), saved + P.CONTRACTS[c.pro.lvl].pay - P.LIVING);
    P.newWinter(c); assert.equal(c.pro.saved, saved);
    c.season++; P.newWinter(c); assert.equal(c.pro.saved, saved, 'not again the winter after');
    const f = c.fame; f.cash = 5000; assert.equal(F.toPro(c, 2, true), 0);
  }
  const none = pro(0, 30000, 40); assert.equal(none.pro.lvl, 0); assert.equal(none.pro.saved, 0);
  none.season++; none.pro.lvl = 1; P.newWinter(none); assert.equal(none.pro.saved, 2000, 'with the first contract, when it comes');
  const old = K.migrateCareer({ ...copy(none), fame: undefined, pro: undefined }); F.startFame(old); old.fame.cash = 9000; old.fame.n = 99999;
  P.newWinter(old); assert.equal(old.pro.saved, 0, 'a pro from before has their first contract behind them');
});
