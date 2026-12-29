// Coaching a pro club (js/game/proClub.js): contracts and money that add up, signing against the other clubs, the pro calendars, the sponsor's
// goals, the messages, the call from a club and back again.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUB_MAIL, CLUB_TOO } from '../js/data/clubWords.js';
import { CLUB_UPS } from '../js/data/clubUps.js';
import { MAIL } from '../js/data/inboxWords.js';
import { PRO_CLUBS } from '../js/data/names.js';
const D = await import('../js/game/manager.js'), PC = await import('../js/game/proClub.js'), UP = await import('../js/game/upgrades.js'), IN = await import('../js/game/inbox.js'), SF = await import('../js/game/staff.js');
const DR = await import('../js/game/director.js'), BG = await import('../js/game/budget.js'), TM = await import('../js/game/managerTrack.js'), P = await import('../js/ui/program.js'), U = await import('../js/ui/proClub.js');
const { COLLEGE_ROWS } = await import('../js/game/programs.js'), { RNG } = await import('../js/util.js');
/** @param {string} [short] @param {number} [seed] @param {'M' | 'F'} [sex] @returns {any} */
function club(short = 'PDC', seed = 7, sex = 'M') {
  const team = PRO_CLUBS.find((t) => t[1] === short) ?? COLLEGE_ROWS.find((t) => t[1] === short), tier = PRO_CLUBS.some((t) => t[1] === short) ? 'pro' : 'college', k = Math.random; let r = seed; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const d = D.newDynasty(/** @type {any} */ ({ tier, sex, region: 'West', team, build: 'contender', coach: 'Coach' })); Math.random = k; UP.funds(d);
  return d;
}
/** the rest of the year without its races @param {any} d @param {(d: any) => void} [weekly] */
function year(d, weekly = () => {}) {
  for (const part of ['xc', 'indoor', 'outdoor']) {
    if (part !== 'xc') assert.ok(TM.startPart(d, /** @type {any} */ (part)), part);
    do { weekly(d); D.advanceWeek(d); } while (D.nextWeek(d) !== 'season-end');
  }
  return D.beginOffseason(d);
}
const text = (/** @type {string} */ t) => { assert.doesNotMatch(t, /[{}]|undefined|null|NaN|[–—]|\.\./, t); assert.ok(t.length < 260, t); };

test('every club can be coached: runners on contracts the sponsor can pay, and the big clubs better than the small', () => {
  const by = [0, 0, 0, 0], n = [0, 0, 0, 0];
  for (const t of PRO_CLUBS) {
    const d = club(t[1], 11, t[4] === 2 ? 'F' : 'M'), z = PC.sizeOf(d.team.id);
    assert.ok(d.roster.length >= 8 && d.roster.length <= PC.ROOM); assert.ok(d.funds.cash > 0);
    for (const a of d.roster) { assert.ok(a.deal.pay >= 5 && a.deal.yrs >= 1 && a.age >= 22); assert.ok(a.th.length, 'has a time from last year'); }
    assert.equal(Object.keys(d.strength).length, 17); assert.ok(!d.strength[d.team.id]); assert.ok(d.goal.text.length > 10);
    by[z] += PC.offset(d); n[z]++;
  }
  assert.ok(by[3] / n[3] > by[2] / n[2] && by[2] / n[2] > by[1] / n[1]);
  assert.ok(PC.STARTERS.length >= 4 && PC.STARTERS.every((id) => PC.sizeOf(id) === 1));
});
test('the year: three club meets, the trials and Worlds, then the pro calendars, with Europe when it is booked', () => {
  const d = club(), keys = () => d.sched.flatMap((/** @type {any} */ e) => (e.type === 'meet' ? [e.meet.key] : []));
  assert.deepEqual(keys(), ['cup', 'invite', 'clubs', 'trials', 'worlds']);
  UP.funds(d).cash = 500; assert.ok(BG.book(d, 'away', d.funds));
  d.wi = d.sched.length; TM.startPart(d, 'outdoor');
  for (const k of ['tpj', 'tphilly', 'tkortrijk', 'trose', 'tusa', 'tlucerne', 'tmile']) assert.ok(keys().includes(k), k);
  const e = club('GRC', 3); e.wi = e.sched.length; TM.startPart(e, 'outdoor'); assert.ok(!e.sched.some((/** @type {any} */ x) => x.meet?.key === 'tkortrijk'));
  // booked in the middle of the track season: only what is still to come
  e.wi = 7; UP.funds(e).cash = 500; BG.book(e, 'away', e.funds); assert.ok(!e.sched.some((/** @type {any} */ x) => x.meet?.key === 'tkortrijk')); assert.ok(e.sched.some((/** @type {any} */ x) => x.meet?.key === 'tlucerne'));
});
test('the Diamond League takes those with the time and says so of the others', () => {
  const d = club('GRC', 3), m = club('OAC', 3); let got = 0;
  for (const x of [d, m]) {
    x.wi = x.sched.length; TM.startPart(x, 'outdoor');
    const meet = x.sched.find((/** @type {any} */ e) => e.meet?.key === 'tbislett').meet, en = TM.meetEntries(x, meet), ins = new Set(en.races.flatMap((/** @type {any} */ r) => r.ids));
    if (x === d) assert.ok(Object.values(en.why).includes('notinvited')); else got = ins.size;
    for (const a of x.roster) assert.ok(ins.has(a.id) || en.why[a.id] || !en.races.length);
  }
  assert.ok(got > 0, 'a big club has someone in Oslo');
});
test('the trials pick the US team, and those runners race Worlds for the country', () => {
  const d = club('OAC', 5); while (D.inSummer(d)) { D.advanceWeek(d); D.nextWeek(d); }
  let ran = false;
  for (;;) {
    const e = /** @type {any} */ (D.current(d)), go = e.type === 'meet' && !D.meetSkipped(d, e) && ['trials', 'worlds'].includes(e.meet.key);
    if (go) {
      if (!e.meet.needs) D.autoLineup(d);
      const race = /** @type {any} */ (D.buildMeet(d, e.meet));
      if (e.meet.key === 'worlds') { ran = true; const us = race.runners.filter((/** @type {any} */ r) => r.teamId === d.team.id); assert.ok(us.length >= 1 && us.length <= 6); assert.equal(race.teams[d.team.id]?.name ?? 'United States', 'United States'); assert.equal(us.length + race.runners.filter((/** @type {any} */ r) => r.teamId === 'nUSA').length, 6); }
      D.advanceWeek(d); race.simulateToEnd(1); for (const l of D.recordMeet(d, race, e.meet)) text(l.t);
    } else D.advanceWeek(d);
    if (D.nextWeek(d) === 'season-end') break;
  }
  assert.ok(ran);
});
const MORE = await import('../js/data/moreMail.js').then((m) => ({ ...m.RIVAL_MAIL, ...m.ALUM_MAIL })); // (tests/clubhouse.test.js)
test('every club message has four to six answers that all do what they say', () => {
  for (const k of CLUB_TOO) assert.ok(MAIL[k] && !MAIL[k].at, k);
  const all = [...Object.keys(CLUB_MAIL), ...CLUB_TOO], met = new Set(), base = club('PDC', 9);
  for (const k of Object.keys(CLUB_MAIL)) assert.ok(CLUB_MAIL[k].opts.length >= 4 && CLUB_MAIL[k].opts.length <= 6 && CLUB_MAIL[k].at === 'pro', k);
  for (let seed = 1; seed < 6000 && met.size < all.length; seed++) {
    const d = Object.assign(structuredClone(base), { seed }); UP.funds(d).cash = 500; for (const r of SF.ROLES) SF.hire(d, r, 0, d.funds);
    for (const h of /** @type {any[]} */ (Object.values(d.staff))) h.yrs = 1;
    d.inbox = { list: [], used: all.filter((k) => met.has(k)) }; d.roster[1].injury = 3; d.roster[2].sore = 'shin'; d.roster[3].buy = 0.2; d.roster[4].fatigue = 0.9; d.roster[5].age = 33; d.roster[6].age = 23; d.roster[5].deal.yrs = 1;
    if (seed % 3 === 0) d.part = 'outdoor'; if (seed % 7 === 0) IN.yearLetter(d);
    IN.mailWeek(d, { on: true, summer: seed % 5 === 0, busy: false, meet: seed % 4 ? 'Mayor\'s Cup' : null, mid: seed % 6 === 0 });
    for (const m of IN.mailOf(d)) {
      const k = d.inbox.list.find((/** @type {any} */ x) => x.id === m.id).k; if (k in MORE) continue; assert.ok(all.includes(k), k); if (met.has(k)) continue; met.add(k); text(m.text); assert.ok(m.from, k);
      for (const o of m.opts) { text(o.say); text(o.sub); for (let j = 0; j < 4; j++) { const e = structuredClone(d); e.seed += j; const l = IN.answerMail(e, m.id, o.i, D.officeOf(e)); assert.ok(l, k); text(l.t); assert.ok(e.funds.cash >= 0); assert.ok(e.roster.length >= d.roster.length - 1); } }
    }
  }
  assert.deepEqual(all.filter((k) => !met.has(k)), []);
});
test('a new contract can be asked for once a season in the last year, and one who has promised another club goes there', () => {
  const d = club('ARC', 5), a = d.roster[0]; a.deal = { pay: 30, yrs: 1 }; a.buy = 1;
  assert.match(P.programBody(d), /data-renew/);
  const l = PC.renew(d, a.id); assert.ok(l); text(l.t); assert.equal(PC.renew(d, a.id), null); if (l.k) { assert.equal(a.deal.yrs, 3); assert.ok(a.deal.pay > 30); }
  const b = d.roster[1]; b.deal = { pay: 20, yrs: 1, to: 'pOAC' }; assert.ok(!PC.canRenew(d, b)); b.age = 25;
  year(d); assert.ok(!d.roster.includes(b) && !d.prospects.includes(b)); assert.ok(d.log.some((/** @type {any} */ x) => /left for On Athletics/.test(x.text)));
});
test('four years with nobody watching the money: it never goes below nothing, the club is never empty and everyone is paid once', () => {
  for (const [short, seed] of /** @type {[string, number][]} */ ([['PDC', 21], ['OAC', 22]])) {
    const d = club(short, seed), rng = new RNG(seed);
    for (let y = 0; y < 4 && d.tier === 'pro'; y++) {
      const was = d.funds.cash, { rev } = year(d, (e) => { for (const m of IN.mailOf(e)) IN.answerMail(e, m.id, rng.int(0, m.opts.length - 1), D.officeOf(e)); assert.ok(e.funds.cash >= 0); });
      assert.ok(was >= 0 && d.funds.cash >= 0); assert.equal(typeof rev.met, 'boolean');
      if (d.phase === 'jobs') { if (d.jobs?.fired) break; for (const o of d.jobs.offers) if (o.tier === 'pro') assert.match(U.clubOffer(o, 0, false), /prestige/); D.stayPut(d); }
      assert.equal(d.phase, 'recruit'); assert.ok(d.prospects.length >= 14);
      const room = PC.ROOM - d.roster.length; let out = 0, cash = d.funds.cash;
      for (const p of d.prospects) { assert.ok(p.talks.ask >= 5); if (PC.deal(d, p.id, 'offer') === '') out++; }
      assert.ok(out <= room + 2); assert.ok(PC.promised(d) <= cash);
      const r = D.signingDay(d); assert.ok(d.roster.length >= 6 && d.roster.length <= PC.ROOM);
      assert.ok(Math.abs(cash - d.funds.cash - r.signed.reduce((/** @type {number} */ s, /** @type {any} */ p) => s + p.deal.pay, 0)) < 0.2);
      for (const a of d.roster) { assert.ok(a.deal && a.deal.yrs >= 1); assert.ok(!('talks' in a)); }
      for (const a of r.walk) assert.ok(D.ovr(a.a) < 82 && a.deal?.pay === 0);
      assert.equal(new Set(d.roster.map((/** @type {any} */ a) => a.id)).size, d.roster.length);
    }
  }
});
test('more money and years make a runner keener, less makes them leave, and an offer needs the money', () => {
  const d = club('ATC', 4); d.prospects = PC.market(d, new RNG(5)); const p = d.prospects.find((/** @type {any} */ x) => x.talks.senior && x.talks.ask >= 20); UP.funds(d).cash = p.talks.bid;
  const k = PC.keen(p); PC.deal(d, p.id, 'more'); assert.ok(PC.keen(p) > k); PC.deal(d, p.id, 'less'); PC.deal(d, p.id, 'less'); assert.ok(PC.keen(p) < k); PC.deal(d, p.id, 'more');
  assert.equal(PC.deal(d, p.id, 'offer'), ''); assert.notEqual(PC.deal(d, p.id, 'more'), '', 'not past what there is'); assert.equal(PC.promised(d), p.talks.bid);
  assert.ok(p.from.length > 2 && COLLEGE_ROWS.some((c) => c[0] === p.from));
});
test('the levels do something, cost money and stop at eight', () => {
  const d = club('PDC', 8), none = UP.weekMods(d, false); UP.funds(d).cash = 1e5;
  for (const k of Object.keys(CLUB_UPS)) { assert.equal(CLUB_UPS[/** @type {'lab'} */ (k)].is.length, 8); while (UP.nextLevel(d, /** @type {any} */ (k))) assert.ok(UP.buy(d, k)); }
  const M = UP.weekMods(d, false); assert.ok(M.dev > none.dev && M.rest > none.rest && M.risk < none.risk && M.mood > none.mood); assert.equal(UP.buy(d, 'dorms'), ''); assert.ok(UP.startLevel(club('OAC'), 'lab') > UP.startLevel(d, 'lab'));
});
test('two years without the main goal and the sponsor lets you go, unless they are right behind you', () => {
  for (const [trust, out] of /** @type {[number, boolean][]} */ ([[40, true], [95, false]])) {
    const d = club('PDC', 6);
    for (let y = 0; y < 2; y++) {
      d.boss.trust = trust; for (const [i, x] of d.boss.aims.entries()) Object.assign(x, i ? { k: 'well', n: 99 } : { k: 'track', key: 'never' });
      year(d); if (y) { assert.equal(!!d.jobs?.fired, out); if (out) assert.ok(d.jobs?.offers.length); } else { if (d.phase === 'jobs') D.stayPut(d); D.signingDay(d); }
    }
  }
});
test('a good college coach hears from a small club, takes it with a full season ahead, and can go back to a college', () => {
  let d = club('NAU', 5, 'F'); d.season = 4; d.hist = [2, 3, 4].map((s) => ({ s, met: true })); let o = null;
  for (let s = 1; s < 40 && !o; s++) o = PC.clubCall(Object.assign(d, { seed: s }));
  assert.ok(o); assert.equal(PC.sizeOf(o.id), 1); assert.equal(PC.clubCall({ ...d, hist: [] }), null); assert.equal(PC.clubCall({ ...d, tier: 'hs' }), null);
  d.phase = 'jobs'; d.jobs = { offers: [o], fired: false, delta: 0, was: d.rep }; assert.ok(D.takeJob(d, 0)); assert.equal(d.tier, 'pro'); assert.ok(d.funds.cash > 0 && d.roster.every((/** @type {any} */ a) => a.deal));
  assert.match(U.contractsPanel(d), /Under contract/); D.signingDay(d); assert.equal(d.phase, 'season'); assert.equal(d.boss.aims[0].text, d.goal.text);
  d = JSON.parse(JSON.stringify(d)); year(d); const back = (d.jobs?.offers ?? []).findIndex((/** @type {any} */ x) => x.tier === 'college');
  if (back >= 0) { D.takeJob(d, back); assert.equal(d.tier, 'college'); assert.ok(d.roster.every((/** @type {any} */ a) => !a.deal)); D.signingDay(d); assert.equal(d.phase, 'season'); }
});
test('the goals can be told met or missed, and an easier one is easier', () => {
  const d = club('PDC', 7), n = d.boss.aims[0].n; assert.equal(PC.goalMet(d), false);
  d.roster[0].th.push({ s: d.season, tier: 'pro', key: 'tusa', place: n + 1, track: true, event: 1500, time: 220 }); assert.equal(DR.metNow(d, d.boss.aims[0]), false);
  assert.ok(PC.easeAim(d)); assert.ok(PC.goalMet(d)); assert.equal(d.goal.text, d.boss.aims[0].text);
});
