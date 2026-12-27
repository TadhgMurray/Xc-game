// A State meet as fast as that state's real one (js/game/stateField.js), its track races run and compared with the results.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { STATE_MARKS } = await import('../js/data/stateMarks.js');
const { stateField, realFront } = await import('../js/game/stateField.js');
const { courseById } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const T = await import('../js/game/track.js');

const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
function run(div, ev, meet) {
  const home = { id: 'zz', name: 'zz', short: 'zz', colors: ['#000', '#fff'] }, won = [], eighth = [];
  for (let s = 1; s <= 7; s++) {
    const f = T.trackEntrants(new RNG(s * 31), { tier: 'hs', sex: div === 'hsB' ? 'M' : 'F', meet: { key: 'tstate', n: 14, teams: 11, lvl: 9, depth: 3, ...meet }, ev, include: [], myTeam: home, region: 'South' });
    const r = new Race({ course: courseById('drake'), divKey: div, distance: ev, entrants: f.entrants, teams: f.teams, scoring: { scorers: 5, max: 7 }, seed: s, raceDay: true, weather: false });
    r.simulateToEnd(0.2);
    const t = r.results().map((x) => x.r.time);
    won.push(t[0]); eighth.push(t[7]);
  }
  return [mid(won), mid(eighth)];
}

test('State: a big class and a small one are won in their own real times, with a real 8th', () => {
  for (const [state, cls] of [['PA', '3A'], ['TX', '1A']]) for (const div of ['hsB', 'hsG']) for (const ev of [1600, 3200]) {
    const [win, eighth] = STATE_MARKS[state][cls][div][ev], [w, e] = run(div, ev, { st: state, cls });
    assert.ok(Math.abs(w / win - 1) < 0.025, `${state} ${cls} ${div} ${ev}: won in ${w}, really ${win}`);
    assert.ok(Math.abs(e / eighth - 1) < 0.035, `${state} ${cls} ${div} ${ev}: 8th ${e}, really ${eighth}`);
  }
});

test('State: every state, class and event with results gives a field that can be raced', () => {
  for (const [state, classes] of Object.entries(STATE_MARKS)) for (const cls of [...Object.keys(classes), null, 'no such class']) for (const div of ['hsB', 'hsG']) for (const ev of [800, 1600, 3200, 5000, null]) {
    const f = stateField(state, { div, ev, cls });
    if (!f) continue;
    assert.ok(f.win > 90 && f.win < f.eighth && f.eighth < 2100, `${state} ${cls} ${div} ${ev}: ${JSON.stringify(f)}`);
    assert.ok(f.lvl > -51 && f.lvl < 25 && f.wide >= 0.6 && f.wide <= 2, `${state} ${cls} ${div} ${ev}: ${JSON.stringify(f)}`);
  }
});

test('State: with no class asked for it is the largest, also where classes are plain numbers', () => {
  for (const [st, big] of [['VA', '6'], ['MO', '5'], ['TX', '6A'], ['PA', '3A']]) for (const ev of [800, 1600, 3200, null]) {
    assert.deepEqual(stateField(st, { div: 'hsB', ev }), stateField(st, { div: 'hsB', ev, cls: big }), `${st} ${ev}`);
  }
});

test('State: no state, or one with no results, is told so and races the usual field', () => {
  assert.equal(stateField(null, { div: 'hsB', ev: 1600 }), null);
  assert.equal(stateField('ZZ', { div: 'hsB', ev: null }), null);
  assert.equal(realFront({ key: 'tstate' }, 'hsB', 1600), null);
  assert.equal(realFront({ key: 'tconf', st: 'TX' }, 'hsB', 1600), null, 'its league meet is not its State');
  assert.equal(realFront({ key: 'tstate', st: 'constructor' }, 'hsB', 1600), null);
  assert.deepEqual(run('hsB', 1600, { st: 'ZZ' }), run('hsB', 1600, {}));
});

test('State: California\'s divisions run one 1600, and a slower division is behind on the track as it is over the country', () => {
  const at = (cls) => realFront({ key: 'tstate', st: 'CA', cls }, 'hsB', 1600), all = at('MOC');
  for (const cls of Object.keys(STATE_MARKS.CA)) assert.ok(at(cls).win <= all.win && at(cls).win > all.win - 12, cls);
});
