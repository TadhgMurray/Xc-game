// The jumps, the throws and the multis as they are played (js/field, js/game/fieldMeet.js, js/ui/fieldRuns.js): a hand that is a little off,
// like anybody's, gets the marks the ratings say; pushing harder is worth more and harder to time; and the words between tries say what's so.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/field/rules.js';
import { keyOf, PLAY } from '../js/field/base.js';
import { High, Vault } from '../js/field/over.js';
import { Ring, Spear } from '../js/field/ring.js';
import { Long, Triple } from '../js/field/runway.js';
import { ability, FieldEvent, multiResult, partsOf, quickPart } from '../js/sim/meetEvent.js';
import { makeEventAthlete } from '../js/sim/eventRatings.js';
import { points } from '../js/sim/eventPoints.js';
import { programOf } from '../js/data/eventRules.js';
import { isField, isMulti, EVENTS, DEC, HEP, HEPI, HJ, LJ, PEN, PENO, SP } from '../js/data/events.js';
import { courseById } from '../js/data/courses.js';
import { RNG, hashStr } from '../js/util.js';
import * as M from '../js/game/fieldMeet.js';
import { distanceOf, distanceRows, runnerOf, sprintAlone } from '../js/ui/fieldRuns.js';

const ACTS = { long: Long, triple: Triple, high: High, vault: Vault, shot: Ring, discus: Ring, hammer: Ring, weight: Ring, javelin: Spear };
const quiet = /** @type {any} */ (new Proxy({}, { get: () => () => {} }));
const FPS = 1 / 120;
/** one try, by a hand that presses where the strip says, `off` seconds out as often as not @param {string} key @param {any} o @param {number} off @param {() => number} rnd */
function attempt(key, o, off, rnd) {
  const act = new (/** @type {any} */ (ACTS)[key])({ ev: key, noise: quiet, form: R.formOf(/** @type {any} */ (key), rnd), tier: 'pro', ...o }); let slip = null, due = '', side = 0, next = 0;
  for (let t = 0; t < 40 && !act.result; t += FPS) {
    if (act.phase === 'run' && t >= next) { next += 1 / 7.5; act.untap(side); side ^= 1; act.tap(side); } // (and two that tap, near as fast as counts)
    const d = act.lane()?.due[0];
    if (d) { const k = `${d.k}${act.lane().due.length}`; if (due !== k || slip === null) { due = k; const aim = d.line ? -off * 0.55 : 0; slip = aim + R.bell(rnd) * off; } if (d.t + slip <= FPS) { slip = null; if (d.k === 'go') act.release(); else { act.press(); if (d.k === 'tap') act.release(); } } }
    act.step(FPS);
  }
  assert.ok(act.result, `${key} comes to something`); assert.ok(act.words().length > 5 && !/NaN|undefined/.test(act.words()), `${key}: ${act.words()}`); return act.result;
}
/** @param {string} key @param {any} o @param {number} n @param {number} off */
function many(key, o, n, off) { const rnd = R.seeded(7), L = Array.from({ length: n }, () => attempt(key, o, off, rnd)), good = L.filter((r) => !r.foul), best = []; for (let i = 0; i + 6 <= n; i += 6) best.push(Math.max(...L.slice(i, i + 6).map((r) => (r.foul ? 0 : r.mark)))); return { L, foul: 1 - good.length / n, best: best.reduce((a, b) => a + b, 0) / best.length, mean: good.reduce((a, r) => a + r.mark, 0) / good.length }; }
const HAND = 0.03; // (a practiced thumb, s)

for (const key of Object.keys(PLAY)) {
  test(`${key}: a usual hand gets the marks its ratings say, and pushing harder is worth more and harder`, () => {
    const { ev } = PLAY[/** @type {keyof typeof PLAY} */ (key)];
    for (const [divKey, sex, level] of /** @type {[string, string, number][]} */ ([['hsG', 'F', 62], ['proM', 'M', 93]])) {
      const A = ability(makeEventAthlete(new RNG(5), { ev, level, spread: 0.01, sex }), ev, /** @type {any} */ (divKey)), me = { look: { skin: '#000', shoe: '#000' }, kit: {}, h: 1.8, M: A.normal / 1000, tired: 0 };
      if (ev < 15003) {
        const over = (/** @type {number} */ push, /** @type {number} */ q) => many(key, { me, push, bar: me.M * q }, 120, HAND).L.filter((r) => r.clear).length / 120, usual = over(1, 1);
        assert.ok(usual > 0.35 && usual < 0.85, `${key} ${divKey} clears its usual ${usual}`); assert.ok(over(1, 0.93) > 0.8, 'and most things under it'); assert.ok(over(1, 1.06) < 0.3, 'and little over it'); continue;
      }
      const hard = many(key, { me, push: 1 }, 240, HAND), easy = many(key, { me, push: 0 }, 120, HAND), all = many(key, { me, push: 2 }, 240, HAND);
      assert.ok(Math.abs(hard.best / me.M - 1) < 0.035, `${key} ${divKey}: best of six ${(hard.best / me.M).toFixed(3)} of its usual`); assert.ok(hard.foul < 0.4, `fouls ${hard.foul}`); assert.ok(easy.foul <= hard.foul + 0.03 && all.foul >= easy.foul, 'easier is safer');
      const perfect = (/** @type {number} */ p) => attempt(key, { me, push: p, form: 1 }, 0, R.seeded(1)).mark; assert.ok(perfect(2) > perfect(1) && perfect(1) > perfect(0), 'and timed right, harder goes further');
    }
  });
}
test('a try nobody presses for comes to something too, and never to a mark', () => {
  for (const key of Object.keys(ACTS)) { const act = new (/** @type {any} */ (ACTS)[key])({ ev: key, me: { look: {}, kit: {}, h: 1.8, M: 6 }, push: 1, form: 1, noise: quiet, bar: 1.8 }); for (let t = 0; t < 40 && !act.over; t += FPS) act.step(FPS); assert.ok(act.over, `${key} ends`); assert.ok(act.result.foul || act.result.clear === false || act.result.mark < 6, `${key} ${JSON.stringify(act.result)}`); }
});

test('the tapping counts: none of it is slow and short, one button alone is worth little, and a jumper who keeps still in the air loses by it', () => {
  const far = (/** @type {(act: any, t: number, n: number) => void} */ hand, legs = true) => {
    const act = new Long(/** @type {any} */ ({ ev: 'long', me: { look: {}, kit: {}, h: 1.8, M: 7 }, push: 1, form: 1, noise: quiet }));
    for (let t = 0, n = 0; t < 40 && !act.result; t += FPS, n++) { hand(act, t, n); const d = act.lane()?.due[0]; if (d && d.t <= FPS && (legs || d.text !== 'Legs')) { if (d.k === 'go') act.release(); else act.press(); } act.step(FPS); }
    return { act, mark: /** @type {any} */ (act.result).full };
  };
  const both = far((a, _, n) => { if (n % 15 === 0) a.tap((n / 15) & 1); }), one = far((a, _, n) => { if (n % 15 === 0) { a.untap(0); a.tap(0); } if (n % 15 === 8) a.untap(0); }), none = far(() => {}), still = far((a, _, n) => { if (n % 15 === 0) a.tap((n / 15) & 1); }, false);
  assert.ok(both.act.build > 0.9 && one.act.build < 0.5 && none.act.build === 0); assert.ok(both.mark > one.mark * 1.03 && one.mark > none.mark); assert.match(none.act.report(), /tap faster/);
  assert.ok(Math.abs(1 - still.mark / both.mark - R.DRAG) < 0.012); assert.match(still.act.words(), /press in the air/);
});

test('what a level can play is what it holds', () => {
  const own = (/** @type {{ tier: any, sex: any, indoor: boolean }} */ o) => programOf(o).filter((e) => isField(e) || isMulti(e)).map(Number).sort();
  for (const [divKey, tier, sex] of [['colM', 'college', 'M'], ['colW', 'college', 'F'], ['proM', 'pro', 'M'], ['proW', 'pro', 'F']]) for (const indoor of [false, true]) { const e = M.eventsFor(/** @type {any} */ (divKey), indoor); assert.deepEqual([...e.jumps, ...e.throws, ...e.multis].sort(), own({ tier, sex, indoor })); }
  for (const divKey of ['hsB', 'hsG']) { const e = M.eventsFor(/** @type {any} */ (divKey), false), has = [...e.jumps, ...e.throws, ...e.multis]; for (const x of own({ tier: 'hs', sex: divKey === 'hsG' ? 'F' : 'M', indoor: false })) assert.ok(has.includes(x)); }
});

/** @param {number} ev @param {string} divKey @param {number} [seed] */
const meetOf = (ev, divKey, seed = 3) => M.quickMeet({ ev, divKey: /** @type {any} */ (divKey), indoor: ev === PEN || ev === HEPI, field: 'inv', level: 1, name: 'Jordan Reyes', seed, meetName: 'A meet' });
test('between tries: who leads, what you need, how many go on, and no tie called a lead', () => {
  for (const ev of [LJ, SP, HJ]) for (let seed = 1; seed < 9; seed++) {
    const meet = meetOf(ev, 'hsB', seed), F = new FieldEvent(meet.setup);
    for (let at = F.next(); at; at = F.next()) {
      const [head, more] = M.needOf(meet, F), f = F.result(), mine = f.rows.find((r) => r.i === meet.me), firsts = f.rows.filter((r) => r.place === 1).length; assert.ok(head && more && !/undefined|NaN|null|–/.test(head + more), `${head} ${more}`);
      if (/^You lead/.test(more)) assert.ok(mine?.place === 1 && firsts === 1, more);
      const T = M.tableOf(meet, f, { cut: M.cutOf(meet, F) }); assert.equal(T.length, F.n); assert.equal(T.filter((r) => r.you).length, 1); F.work();
    }
    const hs = ev === HJ ? M.heightsAhead(meet, new FieldEvent(meet.setup), 12) : []; for (let i = 1; i < hs.length; i++) assert.ok(hs[i] > hs[i - 1]); if (hs.length) { const F2 = new FieldEvent(meet.setup), c = M.comeIn(F2, meet.me, hs); assert.ok(hs.includes(c) && c < F2.can[meet.me].normal); }
  }
});

test('a multi: what the next event is worth, tiredness that grows and sleeps, and points that add up', () => {
  for (const [ev, divKey] of /** @type {[number, string][]} */ ([[DEC, 'colM'], [HEP, 'proW'], [HEPI, 'proM'], [PEN, 'colW'], [PENO, 'hsG'], [DEC, 'hsB']])) {
    const meet = meetOf(ev, divKey), evs = partsOf(meet.setup), days = evs.length === 10 ? [evs.slice(0, 5), evs.slice(5)] : [evs], done = [];
    for (let p = 0; p < evs.length; p++) { const [a, b] = M.multiNeed(meet, multiResult(meet.setup, done), evs[p]); assert.ok(a && b && !/undefined|NaN/.test(a + b), a + b); const t = M.tiredAt(days, p, 3); assert.ok(t >= 0 && t <= 1 && M.tiredWord(t)); done.push(quickPart(meet.setup, p)); }
    const f = multiResult(meet.setup, done), r = f.rows[0]; assert.equal(r.mark, r.parts?.reduce((s, x) => s + x.pts, 0));
    const sex = divKey.endsWith('B') || divKey.endsWith('M') ? 'M' : 'F'; for (const e of evs) { const u = M.usualOf(meet, meet.me, e), w = M.markWorth(e, sex, points(e, u, sex) + 40, u); assert.ok(Math.abs(points(e, w, sex) - points(e, u, sex) - 40) <= (e === HJ || EVENTS[e]?.kind === 'height' ? 12 : 2), `${EVENTS[e]?.name} ${w} ${points(e, w, sex) - points(e, u, sex)}`); }
  }
  assert.ok(M.tiredAt([[1, 2, 3, 4, 5], [6]], 5, 0) < M.tiredAt([[1, 2, 3, 4, 5], [6]], 4, 0));
});

test('the runs of a multi, run on the track, come to what the ratings say', () => {
  for (const [ev, divKey, at] of /** @type {[number, string, string][]} */ ([[DEC, 'proM', 'hayward'], [HEP, 'hsG', 'hayward'], [HEPI, 'colM', 'armory'], [PEN, 'proW', 'armory']])) {
    const meet = meetOf(ev, divKey), course = /** @type {any} */ (courseById(at));
    for (const [p, e] of partsOf(meet.setup).entries()) {
      if (isField(e)) continue; const o = { meet, ev: e, seed: hashStr(`${p}:${ev}`), slow: 0, course, name: 'Event' }, name = `${EVENTS[e]?.name} ${divKey}`; let rows; if (e < 800) rows = sprintAlone(o); else { const { race, who } = distanceOf(o); race.simulateToEnd(0.1); rows = distanceRows(race, who); assert.equal(runnerOf(o, meet.me).id, meet.setup.entrants[meet.me].ath.id); }
      const off = Object.values(rows).flatMap((r) => (r.time ? [r.time / M.usualOf(meet, r.i, e)] : [])), mean = off.reduce((a, b) => a + b, 0) / off.length; assert.ok(rows[meet.me], `${name}: you are in it`); assert.ok(off.length >= 6 && Math.abs(mean - 1) < 0.03, `${name}: ${mean.toFixed(3)} of their usual, ${off.length} home`);
      const f = quickPart(meet.setup, p, rows); assert.equal(f.rows.find((r) => r.i === meet.me)?.time, rows[meet.me].time); assert.equal(f.rows.length, meet.setup.entrants.length);
    }
  }
});
test('every event is one the pictures and the rules both know', () => { for (const [k, { ev, noun, act, how }] of Object.entries(PLAY)) { assert.equal(keyOf(ev), k); assert.ok(noun && act && how.length > 20); } });
