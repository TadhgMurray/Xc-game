// The running of a program (js/game/office.js): the staff and what each strength does, one budget, the director's goals and what comes
// of them, and an inbox where every message can be told, answered and left.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAIL } from '../js/data/inboxWords.js';
const D = await import('../js/game/manager.js'), IN = await import('../js/game/inbox.js'), SF = await import('../js/game/staff.js'), UP = await import('../js/game/upgrades.js');
const BG = await import('../js/game/budget.js'), DR = await import('../js/game/director.js'), CE = await import('../js/game/coachEvents.js'), O = await import('../js/ui/office.js'), P = await import('../js/ui/program.js');
const { COLLEGE_ROWS } = await import('../js/game/programs.js'), { HS_TEAMS } = await import('../js/data/names.js');
/** @param {'college' | 'hs'} tier @param {number} [seed] @returns {any} */
function fresh(tier = 'college', seed = 7, summer = false) {
  const team = tier === 'hs' ? HS_TEAMS.Midwest[0] : COLLEGE_ROWS.find((x) => x[1] === 'NAU'), k = Math.random; let r = seed; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const d = D.newDynasty(/** @type {any} */ ({ tier, sex: 'F', region: 'Midwest', team, build: 'contender', coach: 'Coach' })); Math.random = k;
  while (!summer && D.inSummer(d)) { D.advanceWeek(d); D.nextWeek(d); }
  return d;
}
const text = (/** @type {string} */ t) => { assert.doesNotMatch(t, /[{}]|undefined|null|NaN|[–—]|\.\./, t); assert.ok(t.length < 260, t); };
const COL = fresh(), HS = fresh('hs');
const D0 = (/** @type {number} */ seed) => Object.assign(structuredClone(COL), { seed }), H0 = (/** @type {number} */ seed) => Object.assign(structuredClone(HS), { seed });
/** hire whoever is first @param {any} d */
const staffUp = (d) => { UP.funds(d).cash = 500; for (const r of SF.ROLES) assert.ok(SF.hire(d, r, 0, d.funds), r); };

test('every message has four to six answers, reads right, and every answer to it leaves a line', () => {
  for (const [k, M] of Object.entries(MAIL)) assert.ok(M.opts.length >= 4 && M.opts.length <= 6, k);
  const met = new Set(), here = Object.keys(MAIL).filter((k) => /hs|college/.test(MAIL[k].at ?? 'hs'));
  for (let seed = 1; seed < 6000 && met.size < here.length; seed++) {
    const d = seed % 2 ? D0(seed) : H0(seed); staffUp(d);
    d.inbox = { list: [], used: here.filter((k) => met.has(k)) };
    d.roster[1].injury = 3; d.roster[2].sore = 'shin'; d.roster[3].buy = 0.2; d.roster[4].fatigue = 0.9;
    if (d.prospects) { d.prospects[0].offered = true; d.prospects[0].interest = 0.5; d.prospects[1].committed = true; delete d.prospects[1].gone; }
    for (const h of Object.values(d.staff)) h.yrs = 1;
    if (seed % 5 === 0) d.part = 'outdoor';
    d.wi += seed % 4; if (seed % 7 === 0) IN.yearLetter(d);
    IN.mailWeek(d, { on: true, summer: seed % 3 === 0, busy: false, meet: seed % 4 ? 'The Harvest Classic' : null, mid: seed % 6 === 0 });
    const ctx = D.officeOf(d);
    for (const m of IN.mailOf(d)) {
      const key = d.inbox.list.find((/** @type {any} */ x) => x.id === m.id).k; if (met.has(key) || !here.includes(key)) continue; met.add(key);
      text(m.text); text(m.label); text(m.from); assert.ok(m.from, key); assert.match(O.inbox(d), /data-mail/);
      for (const o of m.opts) { text(o.say); text(o.sub); for (let j = 0; j < 4; j++) { const e = structuredClone(d); e.seed += j; const l = IN.answerMail(e, m.id, o.i, ctx); assert.ok(l, `${key} ${o.i}`); text(l.t); assert.ok(e.funds.cash >= 0); assert.equal(IN.answerMail(e, m.id, o.i, ctx), null, 'once'); } }
    }
  }
  assert.deepEqual(here.filter((k) => !met.has(k)), []);
});
test('a message waits as long as it says, what can\'t wait comes first, and one left alone settles itself', () => {
  const d = H0(3); d.inbox = { list: [{ id: 'x', k: 'booster', open: 0, left: 3 }, { id: 'y', k: 'quit', open: 0, left: 0, a: d.roster[3].id }], used: [] };
  assert.equal(IN.mailOf(d)[0].id, 'y'); assert.ok(IN.urgent(d)); const was = d.roster[3].buy;
  const out = IN.mailWeek(d, { on: false, summer: false, busy: false, meet: null, mid: false });
  assert.match(out[0].t, /never answered/); assert.ok(d.roster[3].buy < was); assert.equal(IN.mailOf(d).length, 1); assert.ok(!IN.urgent(d));
});
test('the week\'s questions are in the inbox too, with four answers each that do something', () => {
  const seen = new Set();
  for (let s = 1; s < 400 && seen.size < 4; s++) {
    const d = D0(s); for (const a of d.roster) a.fatigue = s % 3 ? 0.3 : 0.95;
    const ev = CE.rollEvent(d, { season: true, meet: s % 2 ? { name: 'Big One' } : null, jv: d.roster.filter((/** @type {any} */ a) => !d.lineup.includes(a.id)) });
    if (!ev || seen.has(ev.k)) continue; seen.add(ev.k);
    const c = CE.eventCard(d, ev); assert.equal(c?.more.length, 2); assert.match(O.inbox(d), /data-ev/);
    for (const [how, say, sub] of c?.more ?? []) { text(say); text(sub); const e = structuredClone(d), l = CE.answerEvent(e, false, how); assert.ok(l); text(l.t); assert.notDeepEqual(e.roster, d.roster); }
  }
  assert.equal(seen.size, 4);
});
test('each strength on the staff does what it says', () => {
  const as = (/** @type {any} */ d, /** @type {any} */ role, /** @type {any} */ k) => { d.staff = { [role]: { name: 'A B', role, lvl: 3, str: [k], wage: 1, yrs: 0 } }; return d; };
  const m0 = UP.weekMods(D0(1), false), m = (/** @type {any} */ r, /** @type {any} */ k) => UP.weekMods(as(D0(1), r, k), false);
  assert.ok(m('assistant', 'work').dev > m0.dev); assert.ok(m('assistant', 'ear').mood > m0.mood); assert.ok(m('assistant', 'watch').rest > m0.rest); assert.ok(m('trainer', 'fit').risk < m0.risk); assert.ok(m('trainer', 'fresh').rest > m0.rest);
  const d = as(D0(1), 'assistant', 'top'), top = d.roster.find((/** @type {any} */ a) => a.id === d.lineup[0]), jv = d.roster.find((/** @type {any} */ a) => !d.lineup.includes(a.id)); assert.ok(SF.devFor(d, top, 1) > SF.devFor(d, jv, 1));
  as(d, 'assistant', 'young'); assert.ok(SF.devFor(d, { yr: 1, id: 'z' }, 1) > SF.devFor(d, { yr: 4, id: 'z' }, 1));
  assert.ok(UP.scoutMiss(as(D0(1), 'recruiter', 'eye')) < UP.scoutMiss(D0(1))); assert.ok(UP.lockerPull(as(D0(1), 'recruiter', 'home')) > 0); assert.ok(UP.moreVisits(as(D0(1), 'recruiter', 'trips')) >= 1);
  let back = 0, sore = 0; for (let s = 1; s < 60; s++) { const e = as(D0(s), 'trainer', 'back'); e.roster[0].injury = 4; SF.trainerWeek(e); back += +(e.roster[0].injury === 3); const g = as(D0(s), 'trainer', 'sore'); g.roster[0].sore = 'shin'; SF.trainerWeek(g); sore += +!g.roster[0].sore; }
  assert.ok(back > 12 && sore > 18, `${back} ${sore}`);
});
test('hiring costs a year\'s pay, comes round again at the end of it, and those you can\'t pay go', () => {
  for (const d of [D0(5), H0(5)]) {
    const L = SF.shortList(d, 'assistant'); assert.equal(L.length, 3); assert.deepEqual(L, SF.shortList(d, 'assistant'));
    UP.funds(d).cash = L[0].wage; assert.ok(SF.hire(d, 'assistant', 0, d.funds)); assert.equal(d.funds.cash, 0); assert.equal(SF.hire(d, 'assistant', 0, d.funds), null);
    d.funds.cash = 100; SF.newYear(d, d.funds); assert.equal(d.funds.cash, SF.tidy(100 - SF.wages(d))); d.funds.cash = 0; assert.match(SF.newYear(d, d.funds).at(-1)?.t ?? '', /no money to keep/); assert.deepEqual(d.staff, {});
    assert.ok(!SF.shortList(d, 'assistant').some((h) => h.name === L[0].name), 'not back the same year');
  }
});
test('two of the year\'s three choices, from the one budget; the trip is a real race', () => {
  for (const d of [fresh('college', 8, true), fresh('hs', 8, true)]) {
    UP.funds(d).cash = 200; const n = d.sched.filter((/** @type {any} */ e) => e.type === 'meet').length;
    assert.ok(BG.book(d, 'away', d.funds)); assert.ok(d.funds.cash < 200); assert.equal(d.sched.filter((/** @type {any} */ e) => e.type === 'meet').length, n + 1);
    const m0 = UP.weekMods(d, true).dev; assert.ok(BG.book(d, 'camp', d.funds)); assert.ok(UP.weekMods(d, true).dev > m0); assert.equal(BG.book(d, 'physio', d.funds), '');
    for (let i = 0; i < 4; i++) BG.campWeek(d); assert.equal(UP.weekMods(d, true).dev, m0);
    const at = d.sched.findIndex((/** @type {any} */ e) => e.meet?.key === 'away'); d.wi = at; const set = D.meetSetup(d, d.sched[at].meet); assert.ok(set.entrants.length > 80, `${set.entrants.length} runners`);
  }
  const d = H0(2); UP.funds(d).cash = 9; assert.doesNotMatch(P.programBody(d), /undefined|null|NaN/); assert.match(P.programBody(d), /data-year="camp"/);
});
test('the director sets goals that suit the program, and meeting or missing them counts', () => {
  const run = (/** @type {boolean} */ met) => { const d = D0(4), b = DR.bossOf(d); assert.ok(b && b.aims.length === 2); for (const x of DR.standing(d)) { text(x.text); text(x.now); } b.aims = [{ k: 'save', n: met ? 1 : 1e6, text: 'x' }]; UP.funds(d).cash = 20; const L = DR.settle(d, met, d.funds); assert.ok(L.length > 1); assert.deepEqual(DR.settle(d, met, d.funds), [], 'once'); return { cash: d.funds.cash, trust: b.trust }; };
  const good = run(true), bad = run(false); assert.ok(good.cash > 20 && good.trust > DR.FIRST); assert.equal(bad.cash, 20); assert.ok(bad.trust < DR.FIRST);
  const d = D0(6), b = DR.bossOf(d); if (b) { b.trust = 90; assert.ok(DR.shielded(d)); b.trust = 5; assert.ok(DR.fedUp(d, false) && !DR.fedUp(d, true)); }
  d.goal = { key: 'nationals', place: 1, text: 'Win the NCAA Championships.' }; assert.ok(DR.ease(d)); assert.equal(d.goal.text, 'Top three at the NCAA Championships.'); assert.ok(DR.ease(d)); assert.equal(d.goal.place, 5);
});
test('years go by with all of it: money stays sensible, the save stays small, and an old save loads', () => {
  for (const tier of /** @type {const} */ (['hs', 'college'])) {
    const d = tier === 'hs' ? H0(21) : D0(21); let mail = 0; for (const k of ['staff', 'boss', 'inbox', 'year', 'funds']) delete d[k];
    const back = D.migrateDynasty(structuredClone(d)); assert.ok(back); assert.doesNotMatch(P.programBody(back), /undefined|null|NaN/); assert.equal(O.inbox(back).includes('data-mail'), false);
    for (let y = 0; y < 4; y++) {
      for (let n = 0; n < 60; n++) {
        for (const m of IN.mailOf(d)) { const o = m.opts.filter((x) => !x.off); if (n % 3) { IN.answerMail(d, m.id, o[(n + y) % o.length].i, D.officeOf(d)); mail++; } }
        for (const r of SF.ROLES) if (!SF.staffOf(d)[r]) SF.hire(d, r, 0, UP.funds(d));
        BG.book(d, BG.PICKS[(n + y) % 3], UP.funds(d));
        D.advanceWeek(d); assert.ok(d.funds.cash >= 0); if (D.nextWeek(d) === 'season-end') break;
      }
      D.beginOffseason(d); assert.ok(d.funds.cash >= 0 && d.funds.cash < (d.tier === 'hs' ? 25 : 400), `${tier} ${d.funds.cash}`);
      if (d.phase === 'jobs' && !D.stayPut(d)) D.takeJob(d, 0); D.signingDay(d); assert.equal(DR.bossOf(d)?.s, d.season);
    }
    assert.ok(mail > 15, `${mail} messages`); assert.ok(JSON.stringify([d.staff, d.boss, d.inbox, d.year]).length < 5000);
  }
});
