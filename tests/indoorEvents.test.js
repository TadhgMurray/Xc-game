// The indoor 1000 m, the wider indoor event lists of the career, and relay legs at indoor
// championships. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { EVENTS, evShort } = await import('../js/data/events.js');
const { courseById, eventName } = await import('../js/data/courses.js');
const { INDOOR_EVENTS, INDOOR_QUICK, MILE, TWO_MILE } = await import('../js/data/indoor.js');
const { Race } = await import('../js/sim/race.js');
const RT = await import('../js/sim/rating.js');
const { makeField, BASE_LEVEL, scoringFor } = await import('../js/game/fields.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const I = await import('../js/game/indoor.js');
const CR = await import('../js/game/careerRelay.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const { PROGRAMS } = await import('../js/game/programs.js');

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const make = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
const boost = (c, d) => { for (const k of Object.keys(c.ath.a)) c.ath.a[k] = Math.min(99, c.ath.a[k] + d); };
// careers draw their seed from Math.random: seed it, so the tests run the same every time
const SEED = +(process.env.INDOOR_SEED || 11);
function seeded(seed, fn) {
  const g = new RNG(seed), r0 = Math.random;
  Math.random = () => g.next();
  try { return fn(); } finally { Math.random = r0; }
}
function play(c) {
  let st = 'ok';
  while (st === 'ok') {
    const e = K.current(c);
    K.advanceWeek(c);
    if (e.type === 'meet' && !K.meetSkipped(c, e)) T.simMeet(c, e.meet, 0.6);
    st = K.nextWeek(c);
  }
  return st;
}

test('indoor 1000: an event, in quick races on every indoor track', () => {
  assert.equal(EVENTS[1000].m, 1000);
  assert.equal(eventName(1000), '1000 m');
  for (const t of ['hs', 'college', 'pro']) assert.ok(INDOOR_QUICK[t].includes(1000) && INDOOR_QUICK[t].includes(800), t);
  assert.deepEqual(INDOOR_EVENTS.hs, [800, 1000, MILE, TWO_MILE]);
  assert.deepEqual(INDOOR_EVENTS.college, [800, MILE, 3000, 5000]);
  assert.deepEqual(INDOOR_EVENTS.pro, [MILE, 3000]);
  assert.equal(evShort('dmr'), 'DMR'); assert.equal(eventName('4x800'), '4×800 m relay');
});

test('indoor 1000: five laps from a waterfall; the same field rates about the same over 800, 1000 and the mile', () => {
  const C = courseById('armory');
  for (const [div, tier, lv, sex] of [['colM', 'college', 6, 'M'], ['hsG', 'hs', 8, 'F']]) {
    const win = { 800: [], 1000: [], [MILE]: [] }, pts = { 800: [], 1000: [], [MILE]: [] };
    for (const seed of [1, 2]) {
      const f = makeField(new RNG(seed), { divKey: div, nTeams: 6, perTeam: 1, level: BASE_LEVEL[tier] + lv });
      for (const ev of [800, 1000, MILE]) {
        const r = new Race({ course: C, divKey: div, distance: ev, entrants: f.entrants.slice(0, 6), teams: f.teams, scoring: scoringFor(tier), raceDay: true, seed, wind: { speed: 0, to: 0 } });
        if (ev === 1000) { assert.equal(r.track.lap, 200); assert.ok(!r.lanes, 'no lanes in the 1000'); }
        if (ev === 800) assert.equal(r.lanes?.n, 6, 'the 800 starts in six lanes indoors');
        r.simulateToEnd(0.25);
        win[ev].push(r.finishers[0].time);
        const rr = RT.rateRace(r);
        for (const x of r.finishers) pts[ev].push(rr.by.get(x.ath.id).pts);
      }
    }
    const w = (ev) => mean(win[ev]), p = (ev) => mean(pts[ev]);
    assert.ok(w(1000) / w(800) > 1.26 && w(1000) / w(800) < 1.38, `${div} 1000/800: ${(w(1000) / w(800)).toFixed(3)}`);
    assert.ok(w(MILE) / w(1000) > 1.6 && w(MILE) / w(1000) < 1.78, `${div} mile/1000: ${(w(MILE) / w(1000)).toFixed(3)}`);
    assert.ok(Math.abs(p(1000) - p(800)) < 25 && Math.abs(p(1000) - p(MILE)) < 30, `${div} points 800/1000/mile: ${[800, 1000, MILE].map((e) => p(e).toFixed(0)).join('/')}`);
    const r = RT.rate(w(1000), { course: C, D: 1000, sex });
    assert.ok(r && r.flat < w(1000), 'a banked 200 m track is a little slower than a flat 400 m track');
  }
});

test('indoor career: high school meets hold the 1600 and 3200, nationals the mile; relays at state and nationals', () => seeded(SEED, () => {
  const c = make();
  c.year = 3; boost(c, 34);
  c.wi = c.sched.length;
  assert.ok(T.startIndoor(c, [MILE, 1000]));
  const meets = c.sched.filter((e) => e.type === 'meet').map((e) => e.meet);
  const state = meets.find((m) => m.key === 'istate'), nats = meets.find((m) => m.key === 'inbni');
  assert.equal(I.offered(state, MILE), 1600); assert.equal(I.offered(state, TWO_MILE), 3200); assert.equal(I.offered(nats, 1000), 800);
  assert.deepEqual(state.relays, ['4x800']); assert.deepEqual(nats.relays, ['dmr', '4x800']);
  assert.match(T.eventNote(c, MILE, true), /1600 m at the opener, league and state/);
  assert.match(I.relaysLine(c), /4×800 at state/);
  const st = play(c);
  assert.equal(st, 'season-end');
  const rows = K.seasonSummary(c);
  const at = (key) => rows.filter((h) => h.key === key && !h.relay);
  assert.ok(at('istate').length && at('istate').every((h) => [1000, 1600].includes(h.event)), JSON.stringify(at('istate').map((h) => h.event)));
  assert.ok(at('inbni').length, 'a strong senior makes nationals from the state 1600: ' + JSON.stringify(rows.map((h) => [h.key, h.event, h.place, h.time && +h.time.toFixed(1), h.why])));
  assert.ok(at('inbni').every((h) => [800, MILE].includes(h.event)), 'nationals run the mile and the 800');
  // a top runner on the team runs a relay leg; it shows in the summary but sets no PR
  const rel = rows.filter((h) => h.relay);
  assert.ok(rel.length >= 1, 'at least one relay leg');
  for (const h of rel) {
    assert.ok(['4x800', 'dmr'].includes(h.event) && h.leg >= 0 && h.leg < 4);
    assert.ok(h.place > 0 && h.time > h.split && h.split > 100 && h.split < 300, JSON.stringify(h));
  }
  assert.ok(!c.track.prs['4x800'] && !c.track.prs.dmr, 'relays set no PRs');
}));

test('indoor career: relay legs and teams', () => seeded(SEED + 1, () => {
  const c = make();
  c.year = 3; boost(c, 22); c.wi = c.sched.length;
  T.startIndoor(c, [800]);
  const state = c.sched.find((e) => e.meet?.key === 'istate').meet;
  const pick = CR.pickRelay(c, state, 800);
  assert.ok(pick && pick.key === '4x800' && pick.mates.length === 4 && pick.mates.includes(c.ath.id));
  assert.match(CR.relayLine(pick), /leg of the 4×800/);
  const r = CR.buildCareerRelay(c, state, pick, { course: courseById(state.course) || T.venueCourse(state), divKey: 'hsB', seed: 7, form: 0 });
  assert.equal(r.relay.legs.length, 4);
  assert.ok(r.runners.some((x) => x.teamId === c.team.id), 'your school is in it');
  r.simulateToEnd(0.25);
  const out = CR.relayRecord(c, r, pick);
  assert.ok(out.place >= 1 && out.split > 100 && out.lines.length >= 1, JSON.stringify(out));
  // the college DMR: the athlete's leg follows their event
  const col = make();
  col.tier = 'college'; col.prog = PROGRAMS.find((p) => p.conf === 'sec').id; boost(col, 30);
  assert.equal(CR.relayOrder([col.ath], 'dmr'), null, 'four runners or no relay');
  const four = [[70, 60, 60], [60, 85, 80], [64, 72, 70], [58, 62, 60]].map(([end, spd, kck], i) => ({ ...JSON.parse(JSON.stringify(col.ath)), id: `x${i}`, a: { ...col.ath.a, end, spd, kck } }));
  const order = CR.relayOrder(four, 'dmr').map((a) => a.id);
  assert.equal(order[3], 'x0', 'the strongest miler anchors the DMR');
  assert.equal(order[1], 'x1', 'the quickest runs the 400');
  assert.equal(CR.pickRelay({ ...col, tier: 'pro' }, { relays: ['dmr'] }, MILE), null, 'pros run no relays');
}));
