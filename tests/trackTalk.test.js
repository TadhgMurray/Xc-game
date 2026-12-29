// A track meet race by race (js/game/trackTalk.js): the order of the clock, and a word after each with one who ran it.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { OFF, BACK, TOLD } from '../js/data/trackWords.js';
const M = await import('../js/game/manager.js'), TM = await import('../js/game/managerTrack.js'), TK = await import('../js/game/trackTalk.js'), UI = await import('../js/ui/managerTrack.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { RNG } = await import('../js/util.js');
/** a high school team at its first outdoor meet with races @param {number} seed @returns {any} */
function atMeet(seed) {
  const r = new RNG(seed), keep = Math.random; Math.random = () => r.next();
  const d = /** @type {any} */ (M.newDynasty(/** @type {any} */ ({ tier: 'hs', sex: 'F', region: 'Midwest', team: HS_TEAMS.Midwest[0], build: 'contender', coach: 'C' }))); Math.random = keep;
  while (d.phase !== 'season') M.nextWeek(d); d.wi = d.sched.length; assert.ok(TM.startPart(d, 'outdoor'));
  for (let i = 0; i < 20; i++) { const e = M.current(d); M.advanceWeek(d); if (e?.type === 'meet' && e.meet.track && TM.hasEntries(d, /** @type {any} */ (e.meet))) return { d, meet: e.meet }; M.nextWeek(d); }
  throw new Error('no meet');
}
const plain = (/** @type {string} */ t) => assert.doesNotMatch(t, /undefined|NaN|null|[\u2013\u2014{}]/, t);

test('the races are run by the clock, and after each somebody who ran it has something to say', () => {
  const { d, meet } = atMeet(5), tm = TM.beginMeet(d, meet), L = TK.inOrder(d, meet, tm);
  assert.ok(L.length > 1); for (let i = 1; i < L.length; i++) assert.ok(L[i].at >= L[i - 1].at);
  let talks = 0, kinds = new Set();
  for (const { r } of L) {
    const race = /** @type {any} */ (TM.buildRace(d, meet, r.k)); race.simulateToEnd(0.6); TM.recordRace(d, meet, race);
    const T = TK.afterRace(d, meet, race); if (r.relay) { assert.equal(T, null); continue; } if (!T) continue;
    const x = /** @type {any} */ (TK.talkNow(d)); assert.ok(r.ids.includes(x.a.id)); assert.ok(x.says.length >= 5); assert.ok(!tm.spoke?.includes(x.a.id), 'nobody twice');
    plain(UI.talkCard(d)); for (const s of x.says) { plain(s.say); plain(s.sub); kinds.add(s.k); }
    TK.turnTo(d, T.list.length - 1); const a = /** @type {any} */ (TK.talkNow(d)).a;
    const l = TK.say(d, x.says[talks++ % 5].k); assert.ok(l); plain(l.t); assert.ok(tm.spoke?.includes(a.id)); assert.equal(TK.talkNow(d), null, 'one word a race');
  }
  assert.ok(talks > 0 && kinds.has('none'));
});
test('a race close by wants legs kept moving, one later wants them up', () => {
  const { d, meet } = atMeet(6), tm = TM.beginMeet(d, meet), a = d.roster[0];
  for (const [gap, k, sign] of /** @type {[number, string, number][]} */ ([[30, 'jog', 1], [30, 'sit', -1], [120, 'sit', 1], [120, 'jog', -1]])) {
    tm.form[a.id] = 0; tm.talk = { k: 'x', i: 0, list: [{ id: a.id, how: 'ok', q: 'q', place: 2, time: 300, says: [{ k: 'jog', say: 'a' }, { k: 'sit', say: 'b' }], next: { ev: 800, gap } }] };
    TK.say(d, k); assert.equal(Math.sign(/** @type {number} */ (tm.form[a.id])), sign, `${k} ${gap}`); assert.ok(Math.abs(/** @type {number} */ (tm.form[a.id])) < 0.003);
  }
});
test('there are words for every way a race can go', () => {
  for (const k of /** @type {(keyof typeof OFF)[]} */ (Object.keys(OFF))) { assert.ok(OFF[k].length >= 5 && TOLD[k].length >= 2); [...OFF[k], ...TOLD[k]].forEach(plain); }
  for (const W of [BACK.good, BACK.ok, BACK.bad]) for (const L of Object.values(W)) assert.ok(new Set(L).size >= 4);
});
