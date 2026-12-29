// The team as people and what a college coach builds (js/game/chemistry.js, js/game/upgrades.js): every scene can be told and answered,
// promises are kept or broken, money comes with winning, and each level does what it says.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES } from '../js/data/teamWords.js';
import { UPGRADES } from '../js/data/upgrades.js';
const D = await import('../js/game/manager.js'), CH = await import('../js/game/chemistry.js'), UP = await import('../js/game/upgrades.js'), P = await import('../js/ui/program.js');
const { COLLEGE_ROWS } = await import('../js/game/programs.js'), { HS_TEAMS } = await import('../js/data/names.js');
/** @param {'college' | 'hs'} tier @param {number} [seed] @returns {any} */
function fresh(tier = 'college', seed = 7) {
  const team = tier === 'hs' ? HS_TEAMS.Midwest[0] : COLLEGE_ROWS.find((x) => x[1] === 'NAU'), k = Math.random; let r = seed; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const d = D.newDynasty(/** @type {any} */ ({ tier, sex: 'F', region: 'Midwest', team, build: 'contender', coach: 'Coach' })); Math.random = k;
  d.seed = seed; for (const a of d.roster) a.wks = 30;
  while (D.inSummer(d)) D.nextWeek(d);
  return d;
}
const text = (/** @type {string} */ t) => { assert.doesNotMatch(t, /[{}]|undefined|null|NaN|[\u2013\u2014]/, t); assert.ok(t.length < 210, t); };

const COL = fresh(), HS = fresh('hs');
const D0 = (/** @type {number} */ seed) => Object.assign(structuredClone(COL), { seed }), H0 = (/** @type {number} */ seed) => Object.assign(structuredClone(HS), { seed });

test('every scene, however it is told, reads right and every answer to it does something you can read', () => {
  const met = new Set();
  for (let seed = 1; seed < 3000 && met.size < Object.keys(SCENES).length; seed++) {
    const d = seed % 3 ? D0(seed) : H0(seed);
    if (seed % 4) CH.nameCaptain(d, d.roster[seed % d.roster.length].id);
    const ids = d.roster.map((/** @type {any} */ a) => a.id);
    CH.chemOf(d).moved = { [[ids[0], ids[1]].sort().join('|')]: -0.9, [[ids[2], ids[3]].sort().join('|')]: 0.9 };
    d.roster[4].fatigue = 1; d.wi += seed % 5;
    const now = CH.rollScene(d, { on: true, meet: seed % 2 ? 'The Harvest Classic' : null, milesOf: D.milesOf(d) }); if (!now) continue;
    met.add(now.k);
    const x = CH.sceneOf(d); assert.ok(x && x.opts.length >= 4, now.k); text(x.text); text(x.label); assert.match(P.sceneCard(d), /data-scene/);
    for (const o of x.opts) {
      text(o.say); text(o.sub);
      const e = structuredClone(d), l = CH.answerScene(e, o.i, D.milesOf(e)); assert.ok(l, `${now.k} ${o.i}`); text(l.t);
      assert.equal(CH.sceneOf(e), null, 'once');
    }
  }
  assert.deepEqual(Object.keys(SCENES).filter((k) => !met.has(k)), []);
});
test('a promise kept is worth something, and one broken costs more', () => {
  const give = (/** @type {any} */ p) => { const d = D0(3), a = d.roster[8]; a.buy = 0.6; a.injury = 0; CH.chemOf(d).proms = [{ id: a.id, s: d.season, wi: d.wi, ...p }]; return { d, a }; };
  let { d, a } = give({ k: 'race' }); assert.deepEqual(CH.promisesAfter(d, 'X', ['nobody']), []);
  assert.match(CH.promisesAfter(d, 'X', [a.id])[0].t, /^You kept/); assert.ok(a.buy > 0.6);
  ({ d, a } = give({ k: 'race' })); assert.match(CH.promisesNow(d, D.milesOf(d), { races: false })[0].t, /^You broke/); assert.ok(a.buy < 0.45); assert.ok(CH.chemOf(d).trust < 0);
  ({ d, a } = give({ k: 'race' })); a.injury = 3; assert.deepEqual(CH.promisesNow(d, D.milesOf(d), { last: true }), []);
  ({ d, a } = give({ k: 'miles', n: 20 })); d.auto = true; delete a.plan; assert.equal(D.milesOf(d)(a), 20, 'the plan keeps it by itself'); assert.deepEqual(CH.promisesNow(d, D.milesOf(d)), []);
  d.auto = false; assert.match(CH.promisesNow(d, D.milesOf(d))[0].t, /^You broke/);
  ({ d, a } = give({ k: 'lead', meet: 'X' })); d.packLeader = a.id; assert.match(CH.promisesAfter(d, 'X', [])[0].t, /^You kept/);
});
test('a close team races a little better than a split one, and never by much', () => {
  const at = (/** @type {number} */ v) => { const d = D0(5); for (const x of d.roster) { x.buy = 0.6 + v * 0.3; for (const y of d.roster) if (x.id < y.id) CH.chemOf(d).moved[`${x.id}|${y.id}`] = v; } return CH.chemFx(d); };
  assert.ok(at(0.8) > 0.0015 && at(0.8) <= 0.003); assert.ok(at(-0.8) < -0.0015 && at(-0.8) >= -0.003);
});
test('each level costs its money and does what it says', () => {
  const d = D0(9), f = UP.funds(d); f.cash = 1e5; const s0 = D.schoolNow(d), v0 = d.visits ?? 0, m0 = UP.weekMods(d, true);
  for (const k of Object.keys(UPGRADES)) { const n = UP.levelOf(d, /** @type {any} */ (k)), was = f.cash, x = UP.nextLevel(d, /** @type {any} */ (k)); assert.equal(UP.buy(d, k), x?.is); assert.equal(f.cash, was - (x?.cost ?? 0)); assert.equal(UP.levelOf(d, /** @type {any} */ (k)), n + 1); }
  const s1 = D.schoolNow(d), m1 = UP.weekMods(d, true);
  assert.equal(s1.acad, Math.min(99, s0.acad + 3)); assert.equal(s1.life, Math.min(99, s0.life + 3)); assert.equal(d.visits, v0 + 1);
  assert.ok(m1.dev > m0.dev && m1.risk < m0.risk && m1.rest > 0 && m1.mood > 0); assert.ok(UP.scoutMiss(d) < 6 && UP.lockerPull(d) > 0 && UP.houseLift(d) > 0);
  while (UP.buy(d, 'track')); assert.equal(UP.levelOf(d, 'track'), UP.TOP); assert.equal(UP.nextLevel(d, 'track'), null);
  f.cash = 3; assert.equal(UP.buy(d, 'dorms'), ''); assert.equal(f.cash, 3);
  for (const u of Object.values(UPGRADES)) { assert.equal(u.is.length, UP.TOP); assert.equal(new Set(u.is).size, UP.TOP); }
  assert.doesNotMatch(P.programBody(d) + P.teamTab(d), /undefined|null|NaN/);
});
test('winning brings the money, a high school has none of it, and NIL that nobody takes comes back', () => {
  const sum = (/** @type {number} */ pts) => UP.yearMoney(D0(2), { pts, goal: pts > 0 }).sum;
  assert.ok(sum(0) > 20 && sum(0) < 80); assert.ok(sum(5.5) > sum(0) * 3); assert.equal(UP.hasFunds(HS), false); assert.equal(UP.buy(H0(1), 'track'), '');
  const d = D0(4), f = UP.funds(d); f.cash = 50; const p = d.prospects[0], was = p.interest;
  assert.ok(UP.payRecruit(d, p.id)); assert.ok(p.interest > was && f.cash === 45); p.gone = 'Elsewhere'; UP.backFrom(d); assert.equal(f.cash, 50);
  const a = d.roster[0]; assert.ok(UP.pay(d, a.id)); assert.equal(UP.nilOf(d, a.id), 5); assert.ok(UP.staying(d, a) < 1);
});
test('three seasons go by with all of it in, and a save from before it loads', () => {
  const d = D0(11); delete d.chem; delete d.funds; d.school = { bank: 3 };
  for (let y = 0; y < 3; y++) {
    for (let n = 0; n < 80; n++) { const x = CH.sceneOf(d); if (x) CH.answerScene(d, x.opts[n % x.opts.length].i, D.milesOf(d)); D.advanceWeek(d); if (D.nextWeek(d) === 'season-end') break; }
    D.beginOffseason(d); assert.ok(d.funds.cash > 0 && Number.isFinite(d.funds.cash)); for (const k of Object.keys(UPGRADES)) UP.buy(d, k);
    if (d.phase === 'jobs') D.stayPut(d); D.signingDay(d); assert.ok(CH.teamChem(d) >= 3 && CH.teamChem(d) <= 98);
  }
  assert.ok(JSON.stringify([d.chem, d.funds]).length < 6000, 'small in the save');
});
