// Track relays (4x400, 4x800, DMR, 4x1600): winning times against real championship
// marks, the exchanges, leg splits and the player's leg. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { courseById } = await import('../js/data/courses.js');
const { makeRelayRace, RELAYS, RELAY_EVENTS, isRelay } = await import('../js/sim/relay.js');
const { BASE_LEVEL } = await import('../js/game/fields.js');
const { makeAthlete } = await import('../js/sim/athlete.js');
const { RNG } = await import('../js/util.js');

const tierOf = (div) => (div.startsWith('hs') ? 'hs' : div.startsWith('col') ? 'college' : 'pro');
// a championship-level field: 8 teams in lanes, 12 for waterfall-start relays
function run(div, rel, seed, o = {}) {
  const r = makeRelayRace({ course: courseById('hayward'), divKey: div, relay: rel, nTeams: RELAYS[rel].lanesTo ? 8 : 12, level: BASE_LEVEL[tierOf(div)] + 6, seed, ...o });
  r.simulateToEnd(0.15);
  return r;
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
function winAvg(div, rel, n = 4) {
  const t = [];
  for (let seed = 1; seed <= n; seed++) t.push(run(div, rel, seed).results()[0].r.time);
  return avg(t);
}

test('relay: events by level', () => {
  assert.deepEqual(RELAY_EVENTS.hs, ['4x400', '4x800', '4x1600']);
  assert.deepEqual(RELAY_EVENTS.college, ['4x400', '4x800', 'dmr']);
  assert.deepEqual(RELAYS.dmr.legs, [1200, 400, 800, 1600]);
  assert.ok(isRelay('4x400') && !isRelay(1500) && !isRelay('1500'));
});

// [division, relay, min, max] winning times in seconds; the ranges bracket real
// NCAA / state-meet / world-level winning marks
const MARKS = [
  ['colM', '4x400', 180, 185],   // NCAA men ~3:01-3:04
  ['colW', '4x400', 205, 211],   // NCAA women ~3:26-3:30
  ['colM', 'dmr', 562, 578],     // NCAA indoor men's DMR ~9:25-9:35
  ['colW', 'dmr', 652, 668],     // women ~10:55-11:05
  ['hsB', '4x800', 462, 478],    // HS boys state/national ~7:45-7:55
  ['proM', '4x400', 174, 181],   // world-level men ~2:56-2:59
];
for (const [div, rel, lo, hi] of MARKS) {
  test(`relay: ${div} ${rel} winning time in ${lo}-${hi} s`, () => {
    const t = winAvg(div, rel);
    assert.ok(t >= lo && t <= hi, `${div} ${rel} won in ${t.toFixed(1)} s on average`);
  });
}

test('relay: every team finishes; leg splits add up to the team time', () => {
  for (const [div, rel] of [['colM', 'dmr'], ['hsG', '4x1600'], ['proW', '4x800'], ['hsB', '4x400']]) {
    const r = run(div, rel, 3);
    const res = r.results();
    assert.equal(res.length, r.runners.length, `${div} ${rel}: all teams finish`);
    for (const { r: q } of res) {
      const sp = r.legSplits(q);
      assert.equal(sp.length, RELAYS[rel].legs.length);
      assert.ok(sp.every((x) => x > 0), `${div} ${rel}: every leg has a split`);
      assert.ok(Math.abs(sp.reduce((a, b) => a + b, 0) - q.time) < 0.05, `${div} ${rel}: splits sum to ${q.time}`);
    }
  }
});

test('relay: flying legs are faster than the standing-start leg; exchanges cost a few tenths', () => {
  const costs = [], first = [], flying = [];
  for (let seed = 1; seed <= 4; seed++) {
    const r = run('colM', '4x400', seed);
    for (const q of r.runners) {
      for (const x of q.relay.xc) if (x.cost != null) costs.push(x.cost);
      const sp = r.legSplits(q);
      first.push(sp[0]); flying.push(avg(sp.slice(1)));
    }
  }
  assert.ok(avg(first) > avg(flying), `leg 1 ${avg(first).toFixed(2)} vs flying ${avg(flying).toFixed(2)}`);
  costs.sort((a, b) => a - b);
  const med = costs[costs.length >> 1];
  assert.ok(costs.length > 50, 'exchanges were measured');
  assert.ok(med > 0.15 && med < 0.7, `median exchange cost ${med.toFixed(2)} s`);
});

test('relay: the player runs the chosen leg; the others are AI teammates', () => {
  const me = makeAthlete(new RNG(4), { sex: 'M', level: BASE_LEVEL.college + 4 });
  const team = { name: 'Test University', short: 'TEST', colors: ['#c22', '#fff'] };
  const r = makeRelayRace({ course: courseById('hayward'), divKey: 'colM', relay: '4x800', nTeams: 8, level: BASE_LEVEL.college, seed: 9, player: me, team, leg: 2 });
  const P = r.player;
  assert.ok(P, 'the player team exists');
  const k = P.relay.legs.findIndex((L) => r.playerIds.has(L.ath.id));
  assert.equal(k, 2, 'player on leg 3');
  r.simulateToEnd(0.15);
  assert.ok(P.time > 0 && r.legSplits(P)[2] > 0);
});

test('relay: a leg of 800 m or more is the runner\'s own open race and a second or two, at every level', async () => {
  const { Race } = await import('../js/sim/race.js'), { RelayRace } = await import('../js/sim/relay.js');
  const course = courseById('hayward'), copy = (x) => JSON.parse(JSON.stringify(x));
  const teams = Object.fromEntries(['A', 'B'].map((id) => [id, { id, name: id, short: id, colors: ['#c22', '#fff'] }]));
  for (const level of [35, 50, 65, 80]) for (const [rel, D] of [['4x800', 800], ['4x1600', 1600]]) {
    const gain = [];
    for (let n = 0; n < 3; n++) {
      const aths = [...Array(8)].map((_, i) => Object.assign(makeAthlete(new RNG(i * 97 + n * 13 + level), { sex: 'M', level }), { id: `a${i}` }));
      const o = { course, divKey: 'hsB', teams, playerIds: [], raceDay: true, seed: 5 };
      const open = new Race({ ...o, distance: D, event: D, entrants: aths.map((ath, i) => ({ ath: copy(ath), teamId: i < 4 ? 'A' : 'B' })) });
      const relay = new RelayRace({ ...o, relay: rel, distance: 4 * D, entrants: ['A', 'B'].map((teamId, k) => { const legs = copy(aths.slice(k * 4, k * 4 + 4)); return { teamId, ath: legs[0], legs }; }) });
      open.simulateToEnd(0.15); relay.simulateToEnd(0.15);
      const alone = Object.fromEntries(open.runners.map((r) => [r.ath.id, r.time]));
      for (const r of relay.runners) relay.legSplits(r).forEach((t, i) => gain.push(alone[r.relay.legs[i].ath.id] - t));
    }
    const g = avg(gain);
    assert.ok(g > 0 && g < 3.5, `level ${level}, ${D} m: a leg is ${g.toFixed(1)} s quicker than the open race`);
  }
});
