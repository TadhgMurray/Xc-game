// Guillotine races (js/sim/guillotine.js): the cuts, who goes out and in what order, the runners' habits, the list of their
// own, and an ordinary race left exactly as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
const OWN = /** @type {any} */ ({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } });
globalThis.localStorage ??= OWN;
/** this file's own store for one test, whatever another file run with it has set (sim.test.js) @param {any} t */
const ownStore = (t) => { const was = globalThis.localStorage; globalThis.localStorage = OWN; mem.clear(); t.after(() => { globalThis.localStorage = was; }); };
const { CutRace, cutSizes, roomFor, rulesText, placeCuts } = await import('../js/sim/guillotine.js');
const { RNG, hashStr } = await import('../js/util.js');
const { COURSES } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { recordRace } = await import('../js/game/records.js');
const { noteRace } = await import('../js/game/profiles.js');
const { offersGhost, sameRace } = await import('../js/game/ghost.js');
const { cutBook, cutsLived, keepCuts, cutReport } = await import('../js/game/cutBook.js');

/** @param {any} K @param {number} seed @param {any} [o] */
function make(K, seed, { id = 'mtsac', nTeams = 12, cap = 999, D = 5000, div = 'hsB', me = 12, ...cfg } = {}) {
  const f = makeField(new RNG(seed), { divKey: div, nTeams }), entrants = f.entrants.slice(0, cap);
  const race = new K({ course: COURSES.find((c) => c.id === id), divKey: div, distance: D, entrants, teams: f.teams, scoring: scoringFor('hs'), seed,
    playerIds: me == null ? [] : [entrants[me].ath.id], raceDay: true, ...cfg });
  if (race.player) race.player.ctrl.auto = true;
  return race;
}
const cutRace = (seed, o = {}) => make(CutRace, seed, { cuts: 'standard', ...o });
const table = (race) => race.results().map((x) => `${x.place} ${x.r.idx} ${x.r.time} ${x.r.w} ${x.r.out?.t ?? ''}`).join('\n');

test('guillotine: how many go on at each cut', () => {
  assert.deepEqual(cutSizes(84, 'standard'), [56, 38, 25, 17, 11, 7, 5]);
  assert.deepEqual(cutSizes(84, 'gentle'), [63, 47, 35, 26, 20, 15, 11, 8]);
  assert.deepEqual(cutSizes(84, 'brutal'), [42, 21, 11, 6, 3]);
  assert.equal(cutSizes(210, 'standard').length, 10);
  assert.deepEqual(cutSizes(8, 'standard'), [7, 6, 5, 4, 3]);
  assert.deepEqual(cutSizes(8, 'gentle'), [7, 6, 5]);
  assert.deepEqual(cutSizes(8, 'brutal'), [6, 4, 2]);
  for (let n = 4; n < 260; n++) for (const r of /** @type {const} */ (['gentle', 'standard', 'brutal'])) {
    const k = cutSizes(n, r);
    assert.ok(k.length > 0 && k.length <= 13 && k.every((x, i) => x < (i ? k[i - 1] : n)) && k[k.length - 1] >= 2, `${n} ${r}: ${k}`);
  }
  assert.equal(rulesText(84, 'standard'), '7 cuts, the last third out at each. 5 race for the win.');
});

test('guillotine: the cuts are in order, a quarter in to 800 m out, on every course', () => {
  for (const course of COURSES) for (const D of [course.lap > 3000 ? 5000 : 4000, 8000]) {
    const race = new Race({ course, divKey: 'colM', distance: D, entrants: make(Race, 1, { nTeams: 6 }).cfg.entrants, seed: 1 });
    const C = placeCuts(race, 'standard');
    C.forEach((c, i) => assert.ok(c.s > (i ? C[i - 1].s + 60 : D * 0.2) && c.s < D - Math.min(600, D * 0.1) && c.name, `${course.id} ${D}: ${C.map((x) => x.s)}`));
  }
});

test('guillotine: each cut takes who it says, in the order they cross, and the rest race for the win', () => {
  for (const [seed, dt] of [[3, 0.1], [4, 0.25], [5, 0.037]]) {
    const race = cutRace(seed), n = race.runners.length;
    race.simulateToEnd(dt);
    const res = race.results();
    assert.equal(res.length, n); assert.deepEqual(res.map((x) => x.r.place), res.map((_, i) => i + 1));
    for (const c of race.cuts) {
      const out = res.filter((x) => x.r.out?.cut === c).map((x) => x.r);
      assert.equal(out.length, c.from - c.keep); assert.equal(c.over, c.from);
      assert.deepEqual(out.map((r) => r.place), out.map((_, i) => c.keep + 1 + i));
      out.forEach((r, i) => { assert.ok(r.time === null && r.out.gap >= 0 && r.out.t >= (i ? out[i - 1].out.t : c.lastT)); });
    }
    assert.equal(race.finishers.length, 5); assert.ok(race.finishers.every((r) => r.time > 0 && !r.out));
    assert.equal(race.teamScores().length, 0);
  }
});

test('guillotine: level at the line, both go on and the next cut takes one more', () => {
  const race = cutRace(6), c = race.cuts[0], live = race.runners;
  const at = (i, t) => { race.crossed.push({ r: live[i], t }); };
  for (let i = 0; i < c.keep - 1; i++) at(i, 100 + i / 100);
  at(c.keep - 1, 200); at(c.keep, 200); at(c.keep + 1, 200.0001); race.count();
  assert.equal(live[c.keep].out, undefined); assert.ok(live[c.keep + 1].out);
  assert.equal(race.nextCut(live[c.keep]), race.cuts[1]); assert.equal(race.cuts[1].keep, 38);
});

test('guillotine: the same race again is the same to the last bit', () => {
  const a = cutRace(8), b = sameRace(a); b.player.ctrl.auto = true;
  a.simulateToEnd(0.1); b.simulateToEnd(0.1);
  assert.ok(b instanceof CutRace); assert.equal(table(a), table(b));
});

test('guillotine: an ordinary race is what it was before there were any', () => {
  // (taken from the game as it stood without this mode, commit f01692f; Mt. SAC again once its track was moved onto the real one and its line onto the road by Lot L, and onto the mapped trails, LaVern Gibson on its real route;
  // nobody's on auto pace, which has changed since: the same before that change and after; taken again when every runner got a kick)
  const hash = [1, 2, 3].map((s) => { const r = make(Race, s, { id: ['mtsac', 'vcp', 'lavern'][s - 1], me: null }); r.simulateToEnd(0.1); return hashStr(table(r) + r.events.map((e) => e.t + e.text).join('\n')); });
  assert.deepEqual(hash, ORDINARY);
});
const ORDINARY = [2847165534, 1639316958, 718767465];

test('guillotine: close at the cut, more so for the runners\' habits, and the best still win', () => {
  const near = (plain) => {
    let sum = 0, n = 0, same = 0;
    for (const seed of [1, 2, 3, 4]) {
      const race = cutRace(seed, { me: null }), ord = make(Race, seed, { me: null });
      if (plain) race.forTheCut = (_r, _c, t) => t;
      const seen = new Set();
      while (!race.done) { race.step(0.1); for (const c of race.cuts) if (c.last && !seen.has(c)) { seen.add(c); n++; sum += race.runners.filter((r) => Math.abs(r.s - c.last.s) < 5).length; } }
      ord.simulateToEnd(0.1);
      if (race.finishers.some((r) => r.idx === ord.results()[0].r.idx)) same++;
    }
    return { near: sum / n, same };
  };
  const a = near(true), b = near(false);
  // (fewer than it was, with or without the cuts: they go round the bends in file now)
  assert.ok(b.near > a.near * 1.25 && b.near > 12, `${a.near} ${b.near}`); assert.equal(b.same, 4);
});

test('guillotine: they don\'t run through each other to make a cut', () => {
  const most = (race) => {
    let m = 0;
    for (let k = 0; !race.done; k++) {
      race.step(0.1); if (k % 10) continue;
      const L = race.order.filter((r) => !r.done && r.s > 300);
      for (let i = 0, j = 0; i < L.length; i++) { while (L[j].s - L[i].s > 2) j++; m = Math.max(m, i - j + 1); }
    }
    return m;
  };
  // (over several races: one race's thickest moment is a matter of luck, and as thick before the kick as with it)
  let a = 0, b = 0;
  for (const id of ['vcp', 'mtsac']) for (const seed of [1, 2, 3, 4]) { a += most(make(Race, seed, { id, me: null })); b += most(cutRace(seed, { id, me: null })); }
  assert.ok(b <= a * 1.4, `${b / 8} in 2 m, ${a / 8} in an ordinary race`);
});

test('guillotine: on a track, at the line as a lap ends, and only where there are laps for it', async () => {
  const { courseById } = await import('../js/data/courses.js'), { trackField } = await import('../js/ui/quick.js');
  assert.deepEqual([800, 1600, 3200, 5000, 10000, 3001, 2001].map((D) => roomFor(courseById('hayward'), D)), [0, 0, 6, 10, 21, 0, 0]);
  for (const id of ['hayward', 'armory']) for (const D of [3000, 3200, 5000, 10000]) for (const n of [8, 12, 16, 24]) for (const cuts of /** @type {const} */ (['gentle', 'standard', 'brutal'])) {
    const course = courseById(id), f = trackField(new RNG(n), D, 'college', { divKey: 'colM', nTeams: n, perTeam: 1, level: 60, include: [] });
    const race = new CutRace({ course, divKey: 'colM', distance: D, entrants: f.entrants, teams: f.teams, seed: 1, playerIds: [], cuts }), C = race.cuts;
    assert.ok(C.length >= 2, `${id} ${D} ${n} ${cuts}`);
    C.forEach((c, i) => {
      const laps = (D - c.s) / course.lap;
      assert.equal(laps, Math.round(laps)); assert.equal(c.name, `${laps} lap${laps === 1 ? '' : 's'} to go`);
      assert.ok(c.s >= (i ? C[i - 1].s + 299 : D * 0.14) && c.keep < c.from, `${id} ${D} ${n} ${cuts}: ${C.map((x) => x.s)}`);
    });
    if (D === 3200 && id === 'hayward') {
      if (n === 8 && cuts === 'standard') assert.deepEqual(C.map((c) => c.s), [1200, 1600, 2000, 2400, 2800]);
      race.simulateToEnd(0.1);
      assert.equal(race.finishers.length, C[C.length - 1].keep); assert.equal(race.results().length, race.runners.length);
    }
  }
});

test('guillotine: several people on one screen, and the last one in', async () => {
  const { buildMpRace } = await import('../js/ui/quickMulti.js'), { lastIn, viewTarget } = await import('../js/ui/splitScreen.js');
  const setup = { kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'inv', weather: 'live', seed: 7 };
  const who = ['red', 'blue', 'gold'].map((kit, i) => ({ pid: `local${i}`, name: `P ${i}`, kit, level: 'star', str: 'allround' }));
  assert.equal(buildMpRace(setup, who).cuts, null);
  const race = buildMpRace({ ...setup, cuts: 'brutal' }, who), L = race.humans;
  assert.equal(race.cuts.length, 5); assert.equal(L.length, 3);
  L.forEach((P, i) => { P.ctrl.touched = true; P.ctrl.auto = i === 0; P.ctrl.effort = 0.8; });
  assert.equal(lastIn(race, L), null);
  while (!(L[1].out && L[2].out)) race.step(0.1);
  assert.equal(lastIn(race, L), null); // (they see where they came first)
  const t = race.t; while (race.t < t + 4.2) race.step(0.1);
  assert.equal(lastIn(race, L), L[0]); assert.equal(viewTarget(race, L, L[1]), L[0]);
});

test('guillotine: no records, ratings, bests or ghosts, only a list of its own', (t) => {
  ownStore(t);
  const race = cutRace(9); race.simulateToEnd(0.25);
  const P = race.player;
  assert.equal(offersGhost(race), false); assert.deepEqual(recordRace(race).lines, []); assert.deepEqual(noteRace(race), []);
  assert.equal(race._ratings, undefined); assert.equal(mem.size, 0);
  const says = keepCuts(race);
  assert.deepEqual([...mem.keys()], ['harrier.cuts']); assert.ok(says.length); assert.equal(keepCuts(race), says);
  const b = cutBook().standard;
  assert.deepEqual([b.n, b.best, b.of, b.cuts], [1, P.place, 84, cutsLived(race, P)]);
  assert.match(cutReport(race).join(' '), /^79 went out over 7 cuts, and 5 raced for the win\. The closest was the \w+ cut/);
  mem.set('harrier.cuts', JSON.stringify({ standard: { n: 'x' }, odd: 3 })); assert.deepEqual(cutBook(), {});
});

test('guillotine on a track: a gate is up only on the lap that ends with its cut, one at a time', async () => {
  const { gateItems } = await import('../js/render/cutGate.js');
  const cuts = [{ s: 1200 }, { s: 2000 }, { s: 2400 }], v = /** @type {any} */ ({ sc: { race: { cuts, course: { track: {}, lap: 400 } } } });
  const up = (/** @type {number} */ cs) => { const L = /** @type {any[]} */ ([]); gateItems(v, L, cs, cs + 1500); return L.map((it) => it.s); };
  assert.deepEqual([395, 790, 801, 1195, 1590, 1990, 2005].map(up), [[], [], [1200], [1200], [], [2000], [2400]]);
});

test('guillotine: those a cut has gone without are not counted as in it still', async () => {
  const { stillIn } = await import('../js/ui/cutHud.js'), race = cutRace(11);
  let late = 0;
  while (!race.outs.length) race.step(0.25);
  const c = race.cuts[0];
  for (let i = 0; i < 40 && c.over < 84; i++) { race.step(0.25); if (race.runners.filter((r) => !r.done).length > c.keep) { late++; assert.equal(stillIn(race), c.keep); } }
  assert.ok(late, 'some were still on their way to the line');
});

test('guillotine: several on one screen: a line that fits a narrow panel, first when it matters, and the winner is who won', async (t) => {
  const { cutShort, cutPress } = await import('../js/ui/cutHud.js'), { buildMpRace, fieldSize } = await import('../js/ui/quickMulti.js');
  const setup = /** @type {any} */ ({ kind: 'xc', place: 'mtsac', div: 'hsB', ev: 0, field: 'dual', weather: 'live', seed: 3, cuts: 'standard' });
  const people = ['red', 'blue'].map((kit, i) => ({ pid: `local${i}`, name: `Person ${i ? 'B' : 'A'}`, kit, level: 'star', str: 'allround' }));
  const race = /** @type {any} */ (buildMpRace(setup, people));
  assert.equal(fieldSize(setup, people), race.runners.length);
  const said = new Set();
  while (!race.done) {
    race.step(0.25);
    const list = race.standings(); // (a runner a cut has gone without has the place on the board that the panel says)
    assert.equal(new Set(list).size, race.runners.length);
    for (const r of race.runners) {
      if (race.beaten(r)) assert.ok(Math.abs(list.indexOf(r) + 1 - r.curPlace) <= 1);
      const c = race.nextCut(r), short = cutShort(race, r), press = cutPress(race, r);
      if (short) said.add(short);
      if (press) assert.ok(r.curPlace > c.keep && c.s - r.s < 250 && press === short);
    }
  }
  assert.ok([...said].some((s) => /^\d+ short, \d+ m$/.test(s)) && [...said].some((s) => /^In by \d+, \d+ m$/.test(s)));
  assert.ok([...said].every((s) => s.length <= 18), [...said].find((s) => s.length > 18));
  ownStore(t);
  assert.match(keepCuts(race)[0].t, /^P\. A, your first guillotine /);
});
