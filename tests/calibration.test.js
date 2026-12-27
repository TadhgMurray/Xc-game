// The pro women's track calibration (DIVISIONS.proW.track): Diamond League winning times,
// the steeplechase, that their ratings agree on the track and over the country, and that no
// other division is touched. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { DIVISIONS, courseById } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor, BASE_LEVEL } = await import('../js/game/fields.js');
const { physiology, trackPhysiology, makeAthlete } = await import('../js/sim/athlete.js');
const { SC3000 } = await import('../js/data/events.js');
const E = await import('../js/sim/trackEvents.js');
const RT = await import('../js/sim/rating.js');

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
// a Diamond League field, as quick race draws it: the pros two levels up, one per nation,
// the event's specialists
function dl(divKey, ev, seed, n = ev === 800 ? 8 : 14) {
  const rng = new RNG(seed);
  const f = makeField(rng, { divKey, nTeams: Math.ceil(n * 1.5), perTeam: 1, level: BASE_LEVEL.pro + 2 });
  const ent = f.entrants.map((e) => ({ e, k: E.eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.e);
  for (const e of ent) E.specialize(e.ath, ev, rng, 'pro');
  const r = new Race({ course: courseById('hayward'), divKey, distance: ev, entrants: ent, teams: f.teams, scoring: scoringFor('pro'), seed, weather: false });
  r.simulateToEnd(0.1);
  return r.results()[0].r.time;
}
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

test('calibration: Diamond League women win in real Diamond League times', () => {
  // real winning times: 800 1:56-1:59, 1500 3:53-4:00, 3000 8:25-8:35, 5000 14:20-14:40,
  // 10,000 about 30:00-30:30, steeplechase 8:55-9:15. Medians of five races, loose bounds.
  const cases = [[800, 113, 121], [1500, 231, 244], [3000, 503, 521], [5000, 855, 895], [10000, 1775, 1845], [SC3000, 530, 557]];
  for (const [ev, lo, hi] of cases) {
    const t = median([1, 2, 3, 4, 5].map((s) => dl('proW', ev, s)));
    assert.ok(t > lo && t < hi, `women's ${ev}: ${fmt(t)} not in ${fmt(lo)}-${fmt(hi)}`);
  }
});

test('calibration: only the pro women carry a track calibration, and only on the track', () => {
  for (const [k, d] of Object.entries(DIVISIONS)) assert.equal(!!d.track, k === 'proW', k);
  const w = makeAthlete(new RNG(1), { sex: 'F', level: 90 });
  const base = physiology(w), col = trackPhysiology(physiology(w), w, DIVISIONS.colW), pro = trackPhysiology(physiology(w), w, DIVISIONS.proW);
  assert.equal(col.cs, base.cs, 'a college woman is unchanged');
  assert.ok(Math.abs(pro.cs / base.cs - DIVISIONS.proW.track.cs) < 1e-9 && pro.dprime < col.dprime);
  // over the country the pro women are as they were
  const r = new Race({ course: courseById('belgrade'), divKey: 'proW', distance: 10000, entrants: [{ ath: w, teamId: 'x' }], teams: { x: { id: 'x', name: 'x', short: 'x', colors: ['#000', '#fff'] } }, seed: 1, raceDay: true });
  assert.equal(r.runners[0].ph.cs, base.cs);
});

test('calibration: a pro woman rates as a man of the same ability, on the track and over the country', () => {
  const fm = makeField(new RNG(4), { divKey: 'proM', nTeams: 8, perTeam: 2, level: BASE_LEVEL.pro });
  // the same runners as women: identical ratings, so the same ability
  const fw = { teams: fm.teams, entrants: fm.entrants.map((e) => ({ ...e, ath: { ...e.ath, id: e.ath.id + 'w', sex: 'F' } })) };
  const avg = (divKey, f, course, D) => {
    const r = new Race({ course: courseById(course), divKey, distance: D, entrants: f.entrants, teams: f.teams, scoring: scoringFor('pro'), seed: 2, raceDay: true, weather: false });
    r.simulateToEnd(0.3);
    const rr = RT.rateRace(r);
    return r.finishers.reduce((a, x) => a + rr.by.get(x.ath.id).pts, 0) / r.finishers.length;
  };
  for (const [course, D] of [['belgrade', 10000], ['hayward', 5000], ['hayward', 1500], ['hayward', 10000]]) {
    const m = avg('proM', fm, course, D), w = avg('proW', fw, course, D);
    assert.ok(Math.abs(m - w) < 15, `${course} ${D}: men ${m.toFixed(0)}, women ${w.toFixed(0)}`);
  }
  // a 14:30 5000 is world class
  const r = RT.rate(870, { course: 'hayward', D: 5000, sex: 'F', div: 'proW' });
  assert.ok(r.pts > 1100 && r.pts < 1400, `${r.pts}`);
});

test('calibration: the front of a high school field is lifted, its middle and back and every other level are not', async () => {
  const pick = (seed) => Array.from({ length: 14 }, (_, i) => ({ ath: { ...makeAthlete(new RNG(seed * 100 + i), { sex: 'M', level: 72 - i }), last: `R${seed}x${i}` }, teamId: 'x' }));
  const ends = (f) => f.map((e) => ({ ...e.ath.a }));
  for (const [tier, lvl, up] of [['hs', 9, true], ['hs', 16, true], ['hs', 1, false], ['hs', -2, false], ['college', 9, false], ['pro', 2, false]]) {
    const f = pick(3), was = ends(f);
    E.liftFront(f, tier, lvl);
    const now = ends(f);
    assert.equal(now[0].end > was[0].end, up, `${tier} ${lvl}: the first`);
    assert.deepEqual(now.slice(7), was.slice(7), `${tier} ${lvl}: from the middle back`);
    assert.ok(now.every((a, i) => a.end >= was[i].end && a.end <= 99 && a.hil === was[i].hil), `${tier} ${lvl}`);
  }
});

test('calibration: a State 1600 is won in real times, boys and girls', async () => {
  const T = await import('../js/game/track.js');
  const meet = { n: 14, teams: 11, lvl: 9, depth: 3 }, home = { id: 'zz', name: 'zz', short: 'zz', colors: ['#000', '#fff'] };
  const won = (sex, seed) => {
    const f = T.trackEntrants(new RNG(seed), { tier: 'hs', sex, meet, ev: 1600, include: [], myTeam: home, region: 'Midwest' });
    const r = new Race({ course: courseById('drake'), divKey: sex === 'M' ? 'hsB' : 'hsG', distance: 1600, entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed, raceDay: true, weather: false });
    r.simulateToEnd(0.2);
    return r.results()[0].r.time;
  };
  for (const [sex, lo, hi] of [['M', 243, 257], ['F', 281, 297]]) {
    const t = median([1, 2, 3, 4, 5, 6, 7].map((s) => won(sex, s)));
    assert.ok(t > lo && t < hi, `${sex}: ${fmt(t)} not in ${fmt(lo)}-${fmt(hi)}`);
  }
});

test('calibration: a phenom\'s ceiling is neared sooner in high school, and nobody else\'s, nor after it', async () => {
  const Tr = await import('../js/game/training.js');
  const after = (pot, age, life = true) => {
    const a = { a: { end: 60, spd: 60, hil: 60, mud: 60, kck: 60, iq: 60, con: 60 }, pot, age, fitness: 0.6, fatigue: 0.2, injury: 0, miHist: [35, 35, 35], morale: 0.6 };
    for (let i = 0; i < 20; i++) Tr.trainWeek(a, { focus: 'threshold', miles: 40, tier: 'hs', rng: new RNG(i), life });
    return a.a.end - 60;
  };
  // the same room to the ceiling: 4 points of ceiling apart make a small difference, a phenom's more
  const step = after(88, 16) - after(84, 16), top = after(92, 16) - after(88, 16);
  assert.ok(top > step * 2.5, `${step} ${top}`);
  assert.ok(after(92, 20) - after(88, 20) < step * 1.5, 'in college as everyone');
  assert.ok(after(92, 16, false) < after(92, 16) * 1.05 + 2, 'a coach\'s runner by their own rule');
  assert.equal(Tr.reachAt(96, 17), 89);
});
