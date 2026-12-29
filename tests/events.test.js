// Track events beyond the 1600/1500 and 3200/5000: the 800 in lanes, the mile and two
// mile, and the steeplechase (barriers, water jumps, the detour off the oval, hurdling).
// Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const { RNG } = await import('../js/util.js');
const { TRACKS, TRACK_EVENTS, courseById, eventName } = await import('../js/data/courses.js');
const { EVENTS, MILE, TWO_MILE, SC2000, SC3000, runAs, evMeters, isSteeple } = await import('../js/data/events.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const E = await import('../js/sim/trackEvents.js');
const K = await import('../js/game/career.js');
const T = await import('../js/game/track.js');
const { HS_TEAMS } = await import('../js/data/names.js');

const LVL = { hs: 67, college: 82, pro: 87 };
function race(courseId, divKey, ev, { n = 12, seed = 3, special = true } = {}) {
  const rng = new RNG(seed), tier = divKey.startsWith('pro') ? 'pro' : divKey.startsWith('hs') ? 'hs' : 'college';
  const f = makeField(rng, { divKey, nTeams: Math.round(n * 1.5), perTeam: 1, level: LVL[tier] });
  let ent = f.entrants;
  if (special) {
    ent = ent.map((e) => ({ e, k: E.eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.e);
    for (const e of ent) E.specialize(e.ath, ev, rng, tier);
  } else ent = ent.slice(0, n);
  return new Race({ course: courseById(courseId), divKey, distance: ev, entrants: ent, teams: f.teams, scoring: scoringFor(tier), seed });
}

test('events: the event table and the lists per level', () => {
  for (const tier of ['hs', 'college', 'pro']) for (const ev of TRACK_EVENTS[tier]) assert.ok(EVENTS[ev], `${tier} ${ev}`);
  assert.ok(TRACK_EVENTS.hs.includes(800) && TRACK_EVENTS.hs.includes(MILE) && TRACK_EVENTS.hs.includes(TWO_MILE) && TRACK_EVENTS.hs.includes(SC2000));
  assert.ok(TRACK_EVENTS.college.includes(800) && TRACK_EVENTS.college.includes(SC3000));
  assert.ok(TRACK_EVENTS.pro.includes(MILE) && TRACK_EVENTS.pro.includes(3000) && TRACK_EVENTS.pro.includes(SC3000));
  assert.equal(evMeters(MILE), 1609.344);
  assert.equal(evMeters(TWO_MILE), 3218.688);
  assert.equal(eventName(SC3000), '3000 m steeplechase');
  assert.deepEqual(EVENTS[SC3000].steeple, { barriers: 28, water: 7 });
  assert.deepEqual(EVENTS[SC2000].steeple, { barriers: 18, water: 5 });
  // the nearest event a meet holds
  assert.equal(runAs(1600, [800, MILE, TWO_MILE]), MILE);
  assert.equal(runAs(SC2000, [800, 1600, 3200]), 3200);
  assert.equal(runAs(1500, null), 1500, 'an old save\'s meet holds everything');
  assert.equal(runAs(800, [1500, 5000]), null);
});

test('events: steeplechase barriers, water jumps and laps at every stadium', () => {
  for (const c of TRACKS.filter((t) => !t.indoor)) for (const ev of [SC3000, SC2000]) for (const div of ['proM', 'proW']) { // no steeple on a 200 m indoor oval
    const r = race(c.id, div, ev, { n: 2, special: false }), S = r.steeple, info = EVENTS[ev].steeple, tag = `${c.id} ${ev} ${div}`;
    assert.ok(S, tag);
    assert.equal(S.jumps.filter((j) => !j.water).length, info.barriers, `${tag}: barriers`);
    assert.equal(S.jumps.filter((j) => j.water).length, info.water, `${tag}: water jumps`);
    assert.equal(S.height, div === 'proW' ? 0.762 : 0.914);
    // none on the part-lap from the start (in a 2000 m with the water outside, the five
    // water jumps need the part-lap's), and all of them on the course
    if (ev === SC3000 || !S.out) assert.ok(S.jumps[0].at >= S.firstLine - 0.5, `${tag}: a barrier on the part-lap (${S.jumps[0].at.toFixed(0)} < ${S.firstLine.toFixed(0)})`);
    assert.ok(S.jumps.every((j, i) => j.at > 0 && j.at < r.D && (!i || j.at > S.jumps[i - 1].at + 50)), `${tag}: spacing`);
    // the run, detours included, is the event's distance, and a lap is the steeplechase lap
    assert.ok(Math.abs(E.realAt(r, r.D) - evMeters(ev)) < 0.05, `${tag}: ${E.realAt(r, r.D)} m`);
    let sum = 0; for (let i = 0; i < r.D; i++) sum += r.track.detour[i] || 1;
    assert.ok(Math.abs(sum - evMeters(ev)) < 1.5, `${tag}: detour sum ${sum}`);
    if (c.lap === 400) assert.ok(Math.abs(S.L - (S.out ? 419.4 : 396.1)) < 0.2, `${tag}: lap ${S.L}`);
    // a water jump on every full lap, the fourth jump of the five
    if (ev === SC3000) assert.equal(Math.floor(r.D / r.track.lap), info.water, `${tag}: laps`);
  }
  // Hayward's water jump is inside, the start on the back straight; Franklin Field's outside
  const h = race('hayward', 'proM', SC3000, { n: 2, special: false }), f = race('franklinfield', 'proM', SC3000, { n: 2, special: false });
  assert.equal(h.steeple.out, false); assert.equal(f.steeple.out, true);
  assert.equal(Math.round(h.steeple.firstLine), 227);
  assert.ok(E.introLine(h).includes('28 barriers and 7 water jumps'));
});

test('events: the steeplechase costs time at the barriers, more for a poor hurdler', () => {
  const r = race('hayward', 'proM', SC3000, { n: 10 });
  r.simulateToEnd(0.1);
  const res = r.results(), W = res[0].r;
  assert.equal(r.finishers.length + r.runners.filter((x) => x.dnf).length, 10);
  for (const x of res) if (!x.r.falls) assert.equal(x.r.jumps.n, 35, 'every jump taken');
  assert.ok(W.jumps.lost > 6 && W.jumps.lost < 22, `winner lost ${W.jumps.lost.toFixed(1)} s over the barriers`);
  // a good hurdler loses less than a poor one, same fitness, same race
  const lost = (hrd) => { const q = race('hayward', 'proM', SC3000, { n: 6, seed: 9 }); q.runners.forEach((x) => (x.ath.hrd = hrd)); q.simulateToEnd(0.1); return q.runners.reduce((a, x) => a + (x.jumps?.lost || 0), 0); };
  assert.ok(lost(85) < lost(40) * 0.75);
});

test('events: steeplechase and 800 m winning times by level', () => {
  const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  const med = (c, div, ev, n) => {
    const ts = [3, 4, 5].map((seed) => { const r = race(c, div, ev, { n, seed }); r.simulateToEnd(0.1); return r.results()[0].r.time; }).sort((a, b) => a - b);
    return ts[1];
  };
  const cases = [
    ['proM', SC3000, 14, 475, 505], ['proW', SC3000, 14, 525, 570], ['colM', SC3000, 14, 495, 525], ['colW', SC3000, 14, 560, 600],
    ['hsB', SC2000, 14, 330, 365], ['hsG', SC2000, 14, 375, 420],
    ['proM', 800, 8, 100, 106], ['colM', 800, 8, 103.5, 109], ['hsB', 800, 8, 110, 117], ['colW', 800, 8, 118, 126],
  ];
  for (const [div, ev, n, lo, hi] of cases) {
    const t = med('hayward', div, ev, n);
    assert.ok(t > lo && t < hi, `${div} ${eventName(ev)}: ${fmt(t)} not in ${fmt(lo)}-${fmt(hi)}`);
  }
});

test('events: the 800 in lanes to the break, and the mile\'s extra 0.344 m', () => {
  const r = race('hayward', 'colM', 800, { n: 8 });
  assert.ok(r.lanes, 'run in lanes');
  const st = r.runners.map((x) => x.s);
  assert.equal(new Set(r.runners.map((x) => x.lane)).size, 8, 'a lane each');
  assert.ok(Math.max(...st) > 5, 'a stagger');
  let ok = true, cut = false;
  while (!r.done && r.t < 40) {
    r.step(0.1);
    for (const x of r.runners) {
      if (x.s < r.lanes.B - 2 && Math.abs(x.l - r.lanes.laneC(x.lane)) > 0.35) ok = false;
      if (x.s > r.lanes.B + 60 && x.lane >= 3 && x.l < 1.5) cut = true;
    }
  }
  assert.ok(ok, 'everyone stays in lane around the first bend');
  assert.ok(cut, 'and cuts in after the break');
  const m = race('hayward', 'proM', MILE, { n: 4 });
  assert.equal(m.D, 1609);
  assert.ok(Math.abs(m.extraD - 0.344) < 1e-6);
  m.simulateToEnd(0.2);
  assert.ok(m.results()[0].r.time > 220 && m.results()[0].r.time < 240);
});

test('events: which meets hold which events, and entering by the nearest', () => {
  const mk = (o = {}) => K.newCareer({ first: 'Test', last: 'Runner', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', ...o });
  const c = mk();
  c.wi = c.sched.length;
  T.startTrack(c, [1600, SC2000]);
  assert.deepEqual(c.track.events, [1600, SC2000]);
  const nats = c.sched.find((e) => e.meet?.key === 'tnats').meet;
  const inv = c.sched.find((e) => e.meet?.key === 'tinvite').meet;
  assert.deepEqual(T.meetEvents(nats, 'M'), [800, MILE, TWO_MILE, 5000, SC2000]);
  // at an ordinary meet the steepler runs the 3200; at nationals the mile and the steeple
  const e1 = T.trackEntry(c, inv, { injured: false });
  assert.ok(e1.runs && e1.events.includes(1600) && e1.events.includes(3200), JSON.stringify(e1));
  assert.deepEqual(e1.from[3200], [SC2000]);
  c.qual = { 'tstate:1600': true, 'tstate:2001': true };
  const e2 = T.trackEntry(c, nats, { injured: false }); // both, having qualified in both
  assert.deepEqual([...e2.events].sort((a, b) => a - b), [MILE, SC2000]);
  assert.deepEqual(e2.from[MILE], [1600]);
  T.setEvents(c, [SC2000]);
  assert.deepEqual(T.trackEntry(c, nats, { injured: false }).events, [SC2000]);
  // pros: the men's 1500 runners run the Bowerman Mile at the Pre; the women the 1500
  const pre = { key: 'tpre', events: { M: [800, MILE, SC3000, 5000], F: [800, 1500, SC3000, 5000] } };
  assert.equal(runAs(1500, T.meetEvents(pre, 'M')), MILE);
  assert.equal(runAs(1500, T.meetEvents(pre, 'F')), 1500);
  // old saves: no events on a meet means all of them, and hurdling is filled in
  delete c.ath.hrd;
  T.ensureTrack(c);
  assert.ok(c.ath.hrd >= 15 && c.ath.hrd <= 80);
  assert.equal(T.meetEvents({ key: 'x' }, 'M'), null);
  assert.ok(T.eventNote(c, SC2000).includes('Hurdling'));
});

test('events: a career steeple race is built, run and recorded, and hurdling improves', () => {
  const c = K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'phenom', tactic: 'pack' });
  c.year = 4; c.wi = c.sched.length;
  T.startTrack(c, [SC2000]);
  const i = c.sched.findIndex((e) => e.meet?.key === 'tnats');
  c.wi = i; c.weekInjured = false; c.ath.injury = 0; c.qual = { 'tstate:2001': true };
  const m = c.sched[i].meet, h0 = T.ensureTrack(c) && c.ath.hrd;
  const r = T.buildTrackRace(c, m, SC2000);
  assert.ok(r.steeple && r.runners.length <= 14, `${r.runners.length} runners`);
  assert.ok(r.runners.some((x) => x.ath.id === 'me'));
  const others = r.runners.filter((x) => x.ath.id !== 'me');
  assert.ok(others.reduce((a, x) => a + E.hurdling(x.ath), 0) / others.length > 40, 'specialists who can hurdle');
  T.simMeet(c, m, 0.5);
  assert.ok(c.ath.hrd > h0, `hurdling ${h0} -> ${c.ath.hrd}`);
  assert.ok(c.track.prs[SC2000] || Object.keys(c.track.prs).length, 'a PR');
  assert.ok(isSteeple(SC2000));
});
