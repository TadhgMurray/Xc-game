// The records book, a profile, the boards and the ratings, with a sprint, a jump or a throw in them (js/game/eventBook.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = /** @type {Record<string, string>} */ ({});
globalThis.localStorage = /** @type {any} */ ({ getItem: (/** @type {string} */ k) => kept[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { kept[k] = String(v); }, removeItem: (/** @type {string} */ k) => { delete kept[k]; } });

const { recordEvent, noteEvent, legalBest, gapText } = await import('../js/game/eventBook.js');
const R = await import('../js/game/records.js');
const P = await import('../js/game/profiles.js');
const { okKey, trackKey } = await import('../js/game/boards.js');
const { okShared } = await import('../js/game/shareCard.js');
const { rate } = await import('../js/sim/rating.js');
const { starFits } = await import('../js/sim/stars.js');
const { eventPlan } = await import('../js/sim/trackEvents.js');
const { courseById } = await import('../js/data/courses.js');
const { RNG } = await import('../js/util.js');
const { makeEventAthlete } = await import('../js/sim/eventRatings.js');
const { quickEvent } = await import('../js/sim/meetEvent.js');
const E = await import('../js/data/events.js');

const course = /** @type {import('../js/sim/types.js').Course} */ (courseById('hayward')), D = /** @type {const} */ ('colM');
/** a finished event with these rows @param {number} ev @param {any[]} rows @returns {any} */
const done = (ev, rows) => ({ ev, divKey: D, indoor: false, seed: 1, who: rows.map((r) => r.i), rounds: [{ name: 'Final', groups: [{ rows }] }], rows });
/** @param {string} n */
const one = (n) => ({ ath: { first: n, last: 'Test', name: `${n} Test`, sex: 'M' }, team: { name: 'Lakeside' } });
const entrants = [one('Al'), one('Bo'), one('Cy')], base = { course, entrants, career: null, mode: 'quick', meetName: 'Test Relays' };
/** @param {number} mark @param {number} [wind] */
const o = (mark, wind = 0) => ({ k: 'o', mark, wind });

test('the longest jump is the record, and one with too much wind isn’t', () => {
  R.clearBook();
  const f = done(E.LJ, [{ i: 0, place: 1, mark: 7900, wind: 3.1, tries: [o(7900, 3.1), o(7300, 1), { k: 'x' }] }, { i: 1, place: 2, mark: 7500, wind: 0.2, tries: [o(7500, 0.2)] }, { i: 2, place: null, mark: null, out: 'nm', tries: [{ k: 'x' }] }]);
  assert.equal(legalBest(f, 0), 7300);
  assert.equal(legalBest(f, 2), null);
  const a = recordEvent(f, { ...base, me: 0 });
  assert.deepEqual(a.lines.map((l) => l.t), ['Stadium record. Bo Test, 7.50 m, the first one in the book.', 'PR. 7.30 m in the long jump, your first.']);
  const b = recordEvent(done(E.LJ, [{ i: 0, place: 1, mark: 7650, wind: 1, tries: [o(7650, 1)] }]), { ...base, me: 0 });
  assert.deepEqual(b.lines.map((l) => l.t), ['Stadium record. You, 7.65 m, beating Bo Test\'s 7.50 m.', 'Meet record. You, 7.65 m, beating Bo Test\'s 7.50 m.', 'PR. 7.65 m in the long jump, by 0.35 m.']);
  const c = recordEvent(done(E.LJ, [{ i: 0, place: 1, mark: 7000, wind: 1, tries: [o(7000, 1)] }]), { ...base, me: 0 });
  assert.deepEqual(c.lines.map((l) => l.t), ['PR still 7.65 m.']);
  assert.deepEqual(R.topList('hayward', D, E.LJ).map((r) => r.t), [7650, 7500, 7300, 7000]);
  assert.equal(R.meetRecords('hayward', D, E.LJ)[0].t, 7650);
  assert.equal(R.pbsFor('hayward', D, E.LJ, { track: true, career: null })[0].t, 7650);
  assert.equal(R.fmtRow(7650, true, E.LJ, D), '7.65 m');
  assert.equal(R.fmtRow(7650, true, E.LJ, 'hsB').slice(0, 5), '25\' 1');
  assert.equal(R.fmtRow(845.2, true, 5000, D), R.fmtMark(845.2, true));
});
test('a sprint’s lowest time, from any round; the 100’s with two meters behind it', () => {
  R.clearBook();
  const heat = [{ i: 1, place: 1, time: 10.31, wind: 1.9 }, { i: 0, place: 2, time: 10.4, wind: 1.9 }], final = [{ i: 0, place: 1, time: 10.1, wind: 2.4 }, { i: 1, place: 2, time: 10.2, wind: 2.4 }];
  const f = { ...done(100, final), rounds: [{ name: 'Heats', groups: [{ wind: 1.9, rows: heat }], through: [0, 1] }, { name: 'Final', groups: [{ wind: 2.4, rows: final }] }] };
  assert.deepEqual([legalBest(f, 0), legalBest(f, 1)], [10.4, 10.31]);
  recordEvent(f, base);
  assert.deepEqual(R.topList('hayward', D, 100).map((r) => r.t), [10.31, 10.4]);
});
test('every event worked out goes in the book, and a relay is left out', () => {
  R.clearBook();
  const rng = new RNG(3);
  for (const ev of [100, 400, E.H110, E.H400, E.HJ, E.PV, E.LJ, E.TJ, E.SP, E.DT, E.HT, E.JT, E.DEC]) {
    const who = Array.from({ length: 12 }, () => ({ ath: makeEventAthlete(rng, { ev, level: 80, sex: 'M' }), team: { name: 'Lakeside' } }));
    const out = recordEvent(quickEvent({ ev, divKey: D, seed: 4, entrants: who }), { ...base, entrants: who, me: 5 });
    assert.ok(out.record, `${ev}`);
    const top = R.topList('hayward', D, ev).map((r) => r.t);
    assert.deepEqual(top, [...top].sort((a, b) => (E.biggerWins(ev) ? b - a : a - b)));
    for (const l of out.lines) assert.doesNotMatch(l.t, /NaN|undefined|null/);
  }
  assert.deepEqual(recordEvent(/** @type {any} */ ({ ...done(100, []), ev: '4x100' }), base).lines, []);
});
test('how much better, in words', () => {
  assert.equal(gapText(E.LJ, 7650, 7300, 'pro'), '0.35 m');
  assert.equal(gapText(E.HJ, 1880, 1829, 'hs'), '2"');
  assert.equal(gapText(E.SP, 15240, 14783, 'hs'), '1\' 6"');
  assert.equal(gapText(E.LJ, 6096, 5791, 'hs'), '1\'');
  assert.equal(gapText(E.LJ, 6096, 6083, 'hs'), '½"');
  assert.equal(gapText(100, 10.4, 10.52, 'pro'), '0.12 s');
  assert.equal(gapText(E.DEC, 8001, 8000, 'pro'), '1 point');
});
test('a profile: the best jump is the longest, on one device and after two are joined', () => {
  const st = P.loadProfiles();
  const id = st.active, at = { course: { name: 'Hayward Field' }, profile: id };
  const jump = (/** @type {number} */ m, w = 0) => done(E.LJ, [{ i: 0, place: 1, mark: m, wind: w, tries: [o(m, w)] }]);
  assert.ok(noteEvent(jump(7100), { ...at, i: 0, id: 'e1' }));
  assert.ok(!noteEvent(jump(7100), { ...at, i: 0, id: 'e1' })); // (shown again)
  assert.ok(noteEvent(jump(7300), { ...at, i: 0, id: 'e2' }));
  assert.ok(noteEvent(jump(7200), { ...at, i: 0, id: 'e3' }));
  assert.ok(noteEvent(jump(7900, 4), { ...at, i: 0, id: 'e4' })); // (counted, no PR)
  const s = /** @type {any} */ (P.loadProfiles().list.find((x) => x.id === id)).stats, key = `t|${E.LJ}`;
  assert.equal(s.pb[key].t, 7300);
  assert.equal(P.pbLabel(key), 'Long jump');
  assert.equal(P.pbEvent(key), E.LJ);
  assert.equal(P.pbEvent('x|vcp|5000'), 0);
  assert.equal(s.recent[0].ev, E.LJ);
  const other = JSON.parse(JSON.stringify(s));
  other.pb[key].t = 7500; other.pb['t|100'] = { t: 11, where: '', at: 0 }; s.pb['t|100'] = { t: 10.9, where: '', at: 0 };
  for (const m of [P.mergeStats(s, other), P.mergeStats(other, s)]) assert.deepEqual([m.pb[key].t, m.pb['t|100'].t], [7500, 10.9]);
});
test('boards, links, ratings, stars and a race, given one of these', () => {
  assert.ok(okKey('t|o|hsB|60') && okKey('t|o|hsB|100') && okKey('t|i|colW|1609'));
  assert.ok(!okKey(`t|o|hsB|${E.LJ}`) && !okKey(`s|t|o|hsB|${E.DEC}`));
  assert.equal(typeof trackKey, 'function');
  const row = { k: 'run', c: 'hayward', div: 'colM', D: 100, ev: '', place: 1, n: 8, t: 10.1, name: 'A', what: '', win: null, mark: '', day: null };
  assert.ok(okShared(row) && okShared({ ...row, D: 60, t: 6.6 }));
  assert.ok(!okShared({ ...row, D: E.LJ, t: 7100 }));
  for (const ev of [100, 400, E.H110, E.LJ, E.DEC]) {
    assert.equal(rate(48, { course: 'hayward', D: ev, sex: 'M' }), null);
    assert.ok(!starFits('800', ev));
  }
  assert.ok(rate(840, { course: 'hayward', D: 5000, sex: 'M' }));
  assert.throws(() => eventPlan(course, E.LJ));
  assert.throws(() => eventPlan(course, E.DEC));
  assert.ok(eventPlan(course, 800));
});
