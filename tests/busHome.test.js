// The bus home (js/game/busHome.js): after a race that hurt, one runner has a word with the coach. Imported by sim.test.js;
// also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

const OWN = { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
globalThis.localStorage ??= OWN;
const M = await import('../js/game/manager.js'), B = await import('../js/game/busHome.js'), W = await import('../js/data/busWords.js');
const { HS_TEAMS } = await import('../js/data/names.js'), { RNG } = await import('../js/util.js'), { busCard } = await import('../js/ui/busHome.js');
const CE = await import('../js/game/coachEvents.js'), CA = await import('../js/game/carryOn.js');

const k = Math.random, r = new RNG(77); Math.random = () => r.next();
const base = M.newDynasty({ tier: 'hs', sex: 'M', region: 'Northeast', team: HS_TEAMS.Northeast[0], build: 'contender', coach: 'T' }); Math.random = k;

/** a meet as it comes out of the race, without running one: ten teams of seven, ours falling back in the places given */
function meet(d, { slide = 20, bonk = -1, fall = -1 } = {}) {
  const ours = d.lineup.map((id) => M.byId(d, id)), N = 70, runners = [];
  for (let i = 0; i < N; i++) { const a = i % 10 === 4 ? ours[(i - 4) / 10] : null; runners.push({ ath: a ?? { id: `x${i}`, a: ours[3].a }, teamId: a ? d.team.id : `t${i % 10}`, time: 1000 + i, kmPlace: [Math.max(1, i + 1 - (a ? slide : 0))], bonks: a && (i - 4) / 10 === bonk ? 1 : 0, falls: a && (i - 4) / 10 === fall ? 1 : 0 }); }
  const race = { runners, scoring: { scorers: 5, max: 7 }, teamScores: () => [{ teamId: 't1', score: 90 }, { teamId: d.team.id, score: 92 }] };
  return B.busHome(d, race, { name: 'Harvest Classic' }, runners.map((x, i) => ({ place: i + 1, r: x })).filter((x) => x.r.teamId === d.team.id));
}
const fresh = () => { const d = structuredClone(base); d.wi = 12; return d; };
/** weeks tried until somebody talks */
function talk(d, o) { for (let i = 0; i < 40; i++) { d.seed++; const x = meet(d, o); if (x) { d.wi++; return x; } } return null; }

test('the bus home: only after a race that hurt, one runner, and not every time', () => {
  const d = fresh(); let n = 0;
  for (let i = 0; i < 60; i++) { d.seed++; d.bus = {}; if (meet(d, { slide: 20 })) n++; }
  assert.ok(n > 20 && n < 50, `${n} of 60`);
  // a team that ran up through the field and up to its level: nobody comes over
  for (let i = 0; i < 20; i++) { d.seed++; d.bus = {}; const x = meet(d, { slide: -5 }); assert.ok(!x || x.why === 'flat'); }
  assert.equal(talk(fresh(), { slide: 3, fall: 2, bonk: 2 }).why === 'flat', false);
});
test('the bus home: each answer does what its line says, by who hears it', () => {
  for (const pers of ['worrier', 'racer', 'grinder', 'free', 'leader', 'steady']) for (const kind of ['lift', 'push', 'rest', 'ask']) {
    const d = fresh(); talk(d); const { a } = B.rideOf(d); a.pers = pers; a.morale = 0.6; a.buy = 0.5; a.fatigue = 0.8; a.fitness = 0.9;
    const fx = B.EFFECT[kind][pers] ?? B.EFFECT[kind].steady, said = B.answers(a, B.rideOf(d).ride);
    assert.equal(said.length, 4); assert.equal(said.find((x) => x.k === kind).sub, fx.t);
    const line = B.answerRide(d, kind); assert.match(line.t, kind === 'ask' ? /^On the bus home .+ told you: / : /^On the bus home you told /);
    assert.ok(Math.abs(a.morale - 0.6 - (fx.mo ?? 0)) < 1e-9 && Math.abs(a.buy - 0.5 - (fx.buy ?? 0)) < 1e-9);
    assert.equal(a.fatigue < 0.8, kind === 'rest');
    if (/(Morale|Buy-in) up/.test(fx.t)) assert.ok((fx.mo ?? 0) > 0 || (fx.buy ?? 0) > 0);
    assert.equal(B.rideOf(d), null, 'once'); assert.equal(B.answerRide(d, kind), null);
  }
});
test('the bus home: how it turned out comes the week after their next race, and goes', () => {
  const d = fresh(), x = talk(d); B.answerRide(d, 'lift'); assert.equal(B.turnedOut(d), null);
  const id = d.bus.told.id; assert.equal(id, x.id);
  meet(d, { slide: -6 }); assert.equal(B.turnedOut(d), null); d.wi++;
  const t = B.turnedOut(d); assert.equal(t.good, true); assert.match(t.t, /up from \d+\w\w at the first split\. It was \d+\w\w at the Harvest Classic\.$/);
  assert.match(busCard(d), /after what you said/); d.wi++; assert.equal(B.turnedOut(d), null);
});
test('the bus home: nothing is said twice in years, and a card is fit to print', () => {
  const d = fresh(), seen = []; let turns = [];
  for (let i = 0; i < 24; i++) {
    d.season++; d.wi = 12;
    const x = talk(d, { slide: 12 + (i % 3) * 8, bonk: i % 4, fall: i % 5 }); if (!x) continue;
    assert.ok(!seen.slice(-14).includes(x.q), x.q); seen.push(x.q);
    assert.ok(!turns.slice(-3).includes(x.id), 'the same runner is not back at once'); turns = [...turns, x.id];
    const h = busCard(d); assert.match(h, /The bus home from the Harvest Classic\./); assert.doesNotMatch(h, /undefined|null|NaN/);
    B.answerRide(d, 'push');
  }
  assert.ok(seen.length > 15);
  const all = [...Object.values(W.QUOTES), ...Object.values(W.FROM_THEM), ...Object.values(W.SAY.lift), ...Object.values(W.SAY.push), W.SAY.rest, W.SAY.ask].flat();
  assert.equal(new Set(all).size, all.length); assert.ok(all.length > 110); assert.ok(all.every((t) => t.length < 90 && !/[\u2013\u2014"]/.test(t)));
});
test('the bus home: no coach question the same week, and a save without any of it loads', (t) => {
  // (a store that keeps things: in sim.test.js an earlier file's may keep nothing)
  const was = globalThis.localStorage; globalThis.localStorage = OWN; t.after(() => { globalThis.localStorage = was; });
  const d = fresh(); talk(d); d.wi--; M.nextWeek(d); assert.equal(CE.eventOf(d), null); assert.ok(B.rideOf(d));
  assert.equal(CA.stopCoach(d, { fedUp: [], quit: [], injuries: [], sore: [] }, 'ok'), 'bus', 'carrying on to the next race stops for them');
  M.saveDynasty(d); assert.ok(B.rideOf(M.loadDynasty()));
  delete d.bus; M.saveDynasty(d); const back = M.loadDynasty(); assert.equal(B.rideOf(back), null); assert.equal(B.turnedOut(back), null); assert.equal(busCard(back), '');
});
