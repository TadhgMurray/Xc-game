// The sprints, hurdles, jumps, throws and multis worked out: new ratings, quick results and a jump or throw a try at a time
// (js/sim/eventRatings.js, meetEvent.js, eventPoints.js), set against real championships.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RNG } from '../js/util.js';
import { makeAthlete } from '../js/sim/athlete.js';
import { tfOf, normalMark, tfForMark, makeEventAthlete, divOf } from '../js/sim/eventRatings.js';
import { points } from '../js/sim/eventPoints.js';
import { quickEvent, quickPart, multiResult, partsOf, FieldEvent, ability, sprintAbility, misses } from '../js/sim/meetEvent.js';
import { programOf, rulesOf, partRules } from '../js/data/eventRules.js';
import { mmOf, compareMarks, markOf } from '../js/data/marks.js';
import * as E from '../js/data/events.js';

/** @param {string} d */
const sexOf = (d) => (/[GW]$/.test(d) ? 'F' : 'M');
/** @param {number|string} ev @param {string} d @param {number} n @param {number} level @param {number} spread @param {number} seed */
function field(ev, d, n, level, spread, seed) {
  const rng = new RNG(seed);
  if (E.kindOf(ev)) return Array.from({ length: n }, () => ({ ath: makeEventAthlete(rng, { ev, level, spread, sex: sexOf(d) }) }));
  return Array.from({ length: n }, (_, k) => ({ teamId: `t${k}`, legs: [0, 1, 2, 3].map(() => makeEventAthlete(rng, { ev: 200, level, spread, sex: sexOf(d) })) }));
}
/** @param {number[]} xs */
const median = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1];

test('the scoring tables', () => {
  assert.equal(points(100, 10.4, 'M'), 999); // the tables' own example
  // the first two of the 2025 NCAA heptathlon and the decathlon's winner, event by event
  assert.deepEqual([points(E.H100, 13.65, 'F'), points(E.HJ, 1810, 'F'), points(E.SP, 12500, 'F'), points(200, 24.09, 'F'), points(E.LJ, 6390, 'F'), points(E.JT, 42890, 'F'), points(800, 134.12, 'F')],
      [1028, 991, 694, 972, 972, 723, 905]);
  assert.deepEqual([points(100, 10.25, 'M'), points(E.LJ, 7280, 'M'), points(E.SP, 14220, 'M'), points(E.HJ, 2010, 'M'), points(400, 46, 'M'), points(E.H110, 14.27, 'M'), points(E.DT, 41590, 'M'), points(E.PV, 4610, 'M'), points(E.JT, 57870, 'M')],
      [1035, 881, 742, 813, 1008, 940, 697, 793, 706]);
  assert.equal(points(100, null, 'M'), 0);
});

test('a distance runner has ratings for these too, always the same, and no more than a distance runner would', () => {
  const rng = new RNG(4);
  for (let k = 0; k < 400; k++) {
    const pro = k % 2 === 1, a = makeAthlete(rng, { sex: k % 4 < 2 ? 'M' : 'F', level: pro ? 92 : 55 }), d = a.sex === 'F' ? (pro ? 'proW' : 'hsG') : (pro ? 'proM' : 'hsB');
    assert.deepEqual(tfOf(a), tfOf(JSON.parse(JSON.stringify(a))));
    const m = (/** @type {number} */ ev) => /** @type {number} */ (normalMark(a, ev, { divKey: d }));
    const f = a.sex === 'F';
    assert.ok(m(E.JT) < 30000 && m(E.DT) < 25000 && m(E.SP) < 9800, `a runner throws ${m(E.JT)} ${m(E.DT)} ${m(E.SP)}`);
    assert.ok(m(100) > (f ? 12.7 : 11.2) && m(100) < (f ? 16.5 : 14.4), `100 m in ${m(100)}`);
    assert.ok(m(400) > (f ? 55 : 47) && m(400) < (f ? 76 : 64), `400 m in ${m(400)}`);
  }
});
test('making one of these athletes, and working back from a mark', () => {
  const rng = new RNG(9);
  for (const ev of [100, 400, E.H110, E.HJ, E.PV, E.TJ, E.SP, E.JT, E.DEC]) {
    const a = makeEventAthlete(rng, { ev, level: 80, sex: 'M' }), was = JSON.stringify(a.tf);
    const mark = /** @type {number} */ (normalMark(a, ev)) * (E.biggerWins(ev) ? 1.03 : 0.98), tf = tfForMark(a, ev, mark);
    assert.ok(Math.abs(/** @type {number} */ (normalMark({ ...a, tf }, ev)) / mark - 1) < 0.003, `${ev}`);
    assert.equal(JSON.stringify(a.tf), was);
    for (const x of [tf.vel, tf.pow, tf.spr, tf.hold, ...Object.values(tf.tec)]) assert.ok(x >= 0 && x <= 99);
  }
  // a sprinter is no thrower
  const s = makeEventAthlete(rng, { ev: 100, level: 85, sex: 'M' });
  assert.ok(/** @type {number} */ (normalMark(s, E.DT)) < 40000);
});

// 1st and 8th, really: the NCHSAA 6A and 8A state meets of 2026 (their mean; the javelin New Hampshire's Meet of Champions, 2026),
// the NCAA championships of 2025, the world championships of 2025 and the 2025 world indoors. Seconds, meters, points.
/** @type {Record<string, { level: number, spread: number, n: number, marks: Record<number, [number, number]>, indoor?: Record<number, [number, number]> }>} */
const REAL = {
  hsB: { level: 69.5, spread: 6, n: 16, marks: { 100: [10.7, 11.39], 200: [21.28, 22.33], 400: [47.09, 49.42], [E.H110]: [14.3, 15.29], [E.H300]: [37.14, 40.32],
    [E.HJ]: [2.01, 1.85], [E.PV]: [4.5, 3.73], [E.LJ]: [7.27, 6.48], [E.TJ]: [14.86, 13.35], [E.SP]: [17.38, 14.52], [E.DT]: [52.15, 42.37], [E.JT]: [55.04, 44.48] } },
  hsG: { level: 69.5, spread: 6, n: 16, marks: { 100: [11.93, 12.66], 200: [24, 25.52], 400: [54.13, 58.7], [E.H100]: [14.56, 16.51], [E.H300]: [43.68, 46.97],
    [E.HJ]: [1.7, 1.52], [E.PV]: [3.53, 2.59], [E.LJ]: [5.66, 5.19], [E.TJ]: [12.18, 10.83], [E.SP]: [13.01, 10.24], [E.DT]: [45.67, 31.95], [E.JT]: [37.85, 30.73] } },
  colM: { level: 86.8, spread: 2.3, n: 24, marks: { 100: [10.07, 10.24], 200: [19.84, 20.55], 400: [44.84, 46.17], [E.H110]: [13.05, 13.65], [E.H400]: [47.49, 50.83],
    [E.HJ]: [2.27, 2.15], [E.PV]: [5.78, 5.53], [E.LJ]: [8.04, 7.8], [E.TJ]: [16.81, 15.99], [E.SP]: [21.23, 19.44], [E.DT]: [69.31, 59.87], [E.HT]: [78.08, 68.94],
    [E.JT]: [81.75, 75.18], [E.DEC]: [8323, 7725] },
  indoor: { 60: [6.52, 6.59], [E.H60]: [7.45, 7.64], [E.WT]: [25.08, 22.71], [E.HEPI]: [6013, 5799] } },
  colW: { level: 86.8, spread: 2.3, n: 24, marks: { 100: [11.14, 11.25], 200: [22.21, 22.84], 400: [49.26, 51.69], [E.H100]: [12.81, 13.25], [E.H400]: [52.46, 56.2],
    [E.HJ]: [1.96, 1.84], [E.PV]: [4.79, 4.39], [E.LJ]: [6.72, 6.41], [E.TJ]: [13.96, 13.22], [E.SP]: [19.01, 17.7], [E.DT]: [65.82, 59.67], [E.HT]: [71.37, 67.82],
    [E.JT]: [62, 56.37], [E.HEP]: [6285, 5834] },
  indoor: { 60: [7.09, 7.27], [E.H60]: [7.9, 8.15], [E.WT]: [23.5, 22.31], [E.PEN]: [4596, 4233] } },
  proM: { level: 95, spread: 2, n: 24, marks: { 100: [9.77, 10.04], 200: [19.52, 20.23], 400: [43.53, 44.77], [E.H110]: [12.99, 13.42], [E.H400]: [46.52, 49.82], [E.HJ]: [2.36, 2.24],
    [E.LJ]: [8.33, 7.85], [E.TJ]: [17.91, 16.82], [E.SP]: [22.34, 21], [E.DT]: [70.47, 63.07], [E.HT]: [84.7, 77.15], [E.JT]: [88.16, 84.03] } },
  proW: { level: 95, spread: 2, n: 24, marks: { 200: [21.68, 22.78], 400: [47.78, 49.97], [E.H100]: [12.24, 12.56], [E.H400]: [51.54, 56.27], [E.HJ]: [2, 1.93], [E.LJ]: [7.08, 6.49],
    [E.SP]: [20.29, 19.01], [E.DT]: [69.48, 65.21], [E.JT]: [65.12, 61.29], [E.HEP]: [6888, 6434] } },
};
test('the spread of a state meet, an NCAA championships and a world final, men and women', () => {
  /** @type {string[]} */
  const off = [];
  for (const [d, R] of Object.entries(REAL)) for (const indoor of [false, true]) for (const [e, real] of Object.entries((indoor ? R.indoor : R.marks) ?? {})) {
    const ev = Number(e), div = /** @type {'proM'} */ (d), first = [], eighth = [];
    for (let k = 0; k < 40; k++) {
      const rows = quickEvent({ ev, divKey: div, indoor, seed: k, entrants: field(ev, d, R.n, R.level, R.spread, k * 77 + 3) }).rows;
      const v = rows.map((r) => markOf(ev, r)).filter((x) => x != null).map((x) => (E.isField(ev) ? x / 1000 : x));
      first.push(v[0]); eighth.push(v[7]);
    }
    const a = median(first) / real[0] - 1, b = median(eighth) / real[1] - 1, run = !E.biggerWins(ev);
    // one real winner is one person, on one day, so 1st has more room than 8th; the discus the most
    if (Math.abs(a) > (ev === E.DT ? 0.1 : run ? 0.05 : 0.085) || Math.abs(b) > (run ? 0.03 : 0.045)) off.push(`${d} ${E.EVENTS[ev]?.name}: 1st ${median(first)} (${real[0]}), 8th ${median(eighth)} (${real[1]})`);
  }
  assert.deepEqual(off, []);
});

test('every event of every program, at once: whole, in order, repeatable and quick', () => {
  const t0 = performance.now();
  let n = 0;
  for (const d of /** @type {const} */ (['hsB', 'hsG', 'colM', 'colW', 'proM', 'proW'])) for (const indoor of [false, true]) for (const state of d[0] === 'h' ? ['TN', 'MA', 'MI', 'UT'] : [null]) {
    for (const ev of programOf({ ...divOf(d), indoor, state })) {
      const o = { ev, divKey: d, indoor, state, seed: 7, entrants: field(ev, d, 24, 70, 6, 11) }, f = quickEvent(o);
      n++;
      assert.deepEqual(f, quickEvent(o));
      assert.deepEqual(JSON.parse(JSON.stringify(f)), f);
      assert.equal(new Set(f.rows.map((r) => r.i)).size, 24);
      assert.equal(f.who.length, 24);
      let last = 0;
      for (const r of f.rows) {
        assert.equal(r.place == null, !!r.out, `${ev}`);
        if (r.place != null) { assert.ok(r.place >= last); last = r.place; assert.ok(/** @type {number} */ (markOf(ev, r)) > 0); }
        assert.ok(!('time' in r && 'mark' in r));
        if (E.isField(ev) && r.mark != null) assert.equal(r.mark, Math.round(r.mark));
        if (!E.hasWind(ev) || indoor) assert.equal(r.wind, undefined);
      }
      const final = /** @type {NonNullable<typeof f.rounds[0]>} */ (f.rounds.at(-1));
      const rules = rulesOf(ev, { ...divOf(d), indoor, state });
      if (f.rounds.length > 1) assert.ok(final.groups.length === 1 && final.groups[0].rows.length <= (rules?.lanes ?? 0));
      for (const r of f.rounds.slice(0, -1)) assert.ok(r.through && r.through.length > 0);
    }
  }
  assert.ok(n > 150);
  // (a championship is asked to take well under a tenth of a second)
  const each = (performance.now() - t0) / (n * 2);
  assert.ok(each < 25, `${each.toFixed(1)} ms an event`);
});
test('seven in Louisiana, nine elsewhere, eight for a professional get the last three tries, and level ones too', () => {
  for (const [d, state, want] of /** @type {const} */ ([['hsB', 'LA', 7], ['hsB', 'OR', 9], ['proM', null, 8], ['hsB', 'NV', 16]])) {
    const f = quickEvent({ ev: E.SP, divKey: d, state, seed: 3, entrants: field(E.SP, d, 16, 70, 5, 5) });
    const six = f.rows.filter((r) => r.tries?.length === 6).length, some = f.rows.filter((r) => (r.tries ?? []).slice(0, 3).some((t) => t.k === 'o')).length;
    assert.ok(six >= Math.min(want, some) && six <= want + 2, `${d} ${state}: ${six}`);
    assert.ok(f.rows.slice(0, 3).every((r) => r.tries?.length === 6));
  }
});

// --- a try at a time ---------------------------------------------------------------------------------------------
/** @param {import('../js/sim/meetEvent.js').FieldEvent} F @param {Record<number, string>} plan what each does, in order, as one word */
function play(F, plan) {
  const at = /** @type {Record<string, number>} */ ({});
  for (let k = 0; k < 500; k++) {
    const n = F.next();
    if (!n) return F.result();
    const c = plan[n.i][at[n.i] ??= 0] ?? 'x';
    at[n.i]++;
    F.put(/** @type {'o'} */ (c));
  }
  throw new Error('it never ends');
}
test('the high jump: three misses end it, and the countback places level heights', () => {
  const entrants = field(E.HJ, 'colM', 4, 80, 1, 3);
  const F = new FieldEvent({ ev: E.HJ, divKey: 'colM', seed: 1, entrants });
  const f = play(F, { 0: 'oxoxxx', 1: 'xooxxx', 2: 'ooxxx', 3: 'xxx' });
  // (0 and 1 both clear the second height; 0 misses once at it, 1 never does; 2 clears both with none missed)
  const by = Object.fromEntries(f.rows.map((r) => [r.i, r]));
  assert.equal(by[3].out, 'nh');
  assert.equal(by[3].place, null);
  assert.equal(by[0].mark, by[2].mark);
  assert.ok(/** @type {number} */ (by[2].place) < /** @type {number} */ (by[0].place));
  assert.deepEqual(misses(by[0]), [1, 1]);
  assert.ok(by[0].heights?.every(([, w]) => /^(o|xo|xxo|xxx|-|x-|xx-|r|x|xx)$/.test(w)));
});
test('level for first after the countback: a jump-off', () => {
  const entrants = field(E.PV, 'proM', 2, 90, 1, 3), F = new FieldEvent({ ev: E.PV, divKey: 'proM', seed: 1, entrants });
  const f = play(F, { 0: 'oxxxxo', 1: 'oxxxxx' });
  assert.deepEqual(f.rows.map((r) => [r.i, r.place]), [[0, 1], [1, 2]]);
  assert.equal(f.rows[0].jumpoff?.length, 2);
  // the second bar was lower, after both missed the first
  assert.ok(/** @type {[number, string][]} */ (f.rows[0].jumpoff)[1][0] < /** @type {[number, string][]} */ (f.rows[0].jumpoff)[0][0]);
});
test('the long jump: level bests go to the next best try; a played try keeps its wind', () => {
  const entrants = field(E.LJ, 'proM', 2, 90, 1, 3), F = new FieldEvent({ ev: E.LJ, divKey: 'proM', seed: 1, entrants });
  const marks = /** @type {Record<number, number[]>} */ ({ 0: [8000, 7900, 0, 0, 0, 0], 1: [8000, 7910, 0, 0, 0, 0] });
  for (let n = F.next(); n; n = F.next()) { const m = marks[n.i][n.try - 1]; F.put(m ? { k: 'o', mark: m } : 'x'); }
  const f = F.result();
  assert.deepEqual(f.rows.map((r) => [r.i, r.place, r.mark]), [[1, 1, 8000], [0, 2, 8000]]);
  assert.equal(typeof f.rows[0].tries?.[0].wind, 'number');
  assert.equal(f.rows[0].tries?.length, 6);
});
test('a played try and the rest worked out: one athlete’s tries don’t change another’s', () => {
  const o = { ev: E.JT, divKey: /** @type {const} */ ('colW'), seed: 5, entrants: field(E.JT, 'colW', 9, 80, 3, 8) }, a = quickEvent(o), F = new FieldEvent(o);
  for (let n = F.next(); n; n = F.next()) if (n.i === 4) F.put('x'); else F.work();
  const b = F.result();
  assert.equal(b.rows.find((r) => r.i === 4)?.out, 'nm');
  for (const r of a.rows) if (r.i !== 4) assert.deepEqual(b.rows.find((x) => x.i === r.i)?.tries?.slice(0, 3), r.tries?.slice(0, 3));
});
test('a row already done is kept, and the rest are placed around it', () => {
  for (const [ev, row] of /** @type {[number, any][]} */ ([[100, { i: 3, place: 1, time: 9.7 }], [E.LJ, { i: 3, place: 1, mark: 9000, tries: [{ k: 'o', mark: 9000, wind: 1 }] }],
    [E.HJ, { i: 3, place: 1, mark: 2500, heights: [[2500, 'o']] }], [E.DEC, { i: 3, place: 1, mark: 9900, parts: [] }]])) {
    const f = quickEvent({ ev, divKey: 'colM', seed: 2, entrants: field(ev, 'colM', 24, 80, 4, 6), given: { 3: row } });
    assert.equal(f.rows[0].i, 3, `${ev}`);
    assert.equal(f.rows[0].place, 1);
    assert.equal(markOf(ev, f.rows[0]), markOf(ev, row));
    assert.equal(f.rows.length, 24);
  }
});
test('a multi is its parts, one after another', () => {
  const o = { ev: E.HEP, divKey: /** @type {const} */ ('colW'), seed: 12, entrants: field(E.HEP, 'colW', 16, 82, 3, 2) };
  assert.deepEqual(partsOf(o), [E.H100, E.HJ, E.SP, 200, E.LJ, E.JT, 800]);
  const parts = partsOf(o).map((_, p) => quickPart(o, p)), f = multiResult(o, parts);
  assert.deepEqual(f, quickEvent(o));
  for (const r of f.rows) assert.equal(r.mark, r.parts?.reduce((s, p) => s + p.pts, 0));
  assert.ok(parts[4].rows.every((r) => (r.tries?.length ?? 0) <= 3));
});
test('wind, height and what a played race starts from', () => {
  const entrants = field(100, 'proM', 8, 92, 2, 4), base = { ev: 100, divKey: /** @type {const} */ ('proM'), entrants };
  const mean = (/** @type {number} */ wind, alt = 0) => { let s = 0, n = 0; for (let k = 0; k < 60; k++) for (const r of quickEvent({ ...base, seed: k, wind, alt }).rows) if (r.time) { s += r.time; n++; } return s / n; };
  const calm = mean(0), behind = mean(2), against = mean(-2);
  assert.ok(calm - behind > 0.06 && calm - behind < 0.14 && against - calm > calm - behind, `${behind} ${calm} ${against}`);
  assert.ok(calm - mean(0, 1600) > 0.02);
  const A = sprintAbility(entrants[0].ath, 100, 'proM');
  assert.ok(A.time > 9.6 && A.time < 10.4 && A.vmax > 11 && A.vmax < 12.7);
  const J = ability(field(E.HJ, 'proM', 1, 95, 0, 1)[0].ath, E.HJ, 'proM');
  assert.ok(J.half > J.normal && J.width > 0);
});
test('a race isn’t one of these, and a run isn’t a jump', () => {
  assert.throws(() => quickEvent({ ev: 1500, divKey: 'colM', seed: 1, entrants: [] }));
  assert.throws(() => new FieldEvent({ ev: 100, divKey: 'colM', seed: 1, entrants: [] }));
  assert.ok(partRules(1500, { tier: 'college', sex: 'M' }));
  assert.ok(compareMarks(E.LJ, mmOf(20), mmOf(19)) < 0);
});
