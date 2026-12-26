// On the course (sim/coachSpot.js): a coach standing at one spot, jogging between spots, shouting
// to the runners who come past; and the climbs the race asks a player about (sim/moments.js:
// attack it or run it even).
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race, GO_M, takeDial } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const CS = await import('../js/sim/coachSpot.js');
const MO = await import('../js/sim/moments.js');
const { climbsOf } = await import('../js/sim/climbs.js');

/** a high school race on a course, nobody playing; the team of runner 3 is "ours" */
function teamRace(cid = 'vcp', seed = 1) {
  const course = COURSES.find((c) => c.id === cid);
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 12 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed });
  return { race, team: race.runners[3].teamId };
}
/** put a runner (and only them) right at the coach's spot, in earshot @param {any} race @param {any} r */
function atSpot(race, r, d = -10) {
  const c = race.onCourse, sp = c.spots[c.at];
  r.s = sp.passes[0] + d;
}

test('on the course: a few real places to stand, in the order the race reaches them', () => {
  for (const cid of ['vcp', 'mtsac', 'holmdel', 'balboa', 'parliament', 'lavern']) {
    const { race, team } = teamRace(cid);
    const c = CS.setupCoach(race, team);
    assert.ok(c, cid);
    assert.ok(c.spots.length >= 2 && c.spots.length <= 5, `${cid}: ${c.spots.length} spots`);
    for (let i = 1; i < c.spots.length; i++) assert.ok(c.spots[i].passes[0] >= c.spots[i - 1].passes[0], `${cid} in race order`);
    for (const s of c.spots) {
      assert.ok(s.label && s.name, 'named');
      assert.ok(s.passes.every((x) => x > 0 && x < race.D), 'passed during the race');
    }
    // a hilly course stands you at the foot of its biggest climb to begin with
    if (cid === 'vcp' || cid === 'holmdel') assert.equal(c.spots[c.at].label, 'Hill foot', cid);
  }
  // a lapped course goes by the same spot more than once
  const { race: b, team: bt } = teamRace('balboa');
  assert.ok(CS.setupCoach(b, bt).spots.some((s) => s.passes.length > 1));
  // no spots on a track
  const tr = COURSES.find((c) => c.track);
  if (tr) {
    const f = makeField(new RNG(2), { divKey: 'hsB', nTeams: 4 });
    const r = new Race({ course: tr, divKey: 'hsB', distance: 1600, entrants: f.entrants, teams: f.teams, seed: 2 });
    assert.equal(CS.setupCoach(r, r.runners[0].teamId), null);
  }
});

test('on the course: moving takes race time, and nobody hears you on the way', () => {
  const { race, team } = teamRace('vcp', 2);
  const c = CS.setupCoach(race, team);
  const far = c.spots.length - 1, home = c.at;
  // before the gun you're simply there
  CS.moveCoach(race, far);
  assert.equal(c.at, far); assert.equal(c.move, null);
  CS.moveCoach(race, home);
  for (let g = 0; g < 40; g++) race.step(0.25);
  const need = CS.walkTime(race, far);
  assert.ok(need > 20, `a jog across the infield: ${need.toFixed(0)} s`);
  CS.moveCoach(race, far);
  assert.equal(c.at, null);
  const r = race.runners.find((x) => x.teamId === team);
  r.s = c.spots[far].passes[0] - 5;
  assert.equal(CS.shout(race, r, 'up'), null, 'on the move: nothing heard');
  const t0 = race.t;
  while (c.move && race.t - t0 < need + 5) race.step(0.25);
  assert.equal(c.at, far);
  assert.ok(Math.abs(race.t - t0 - need) < 1, `arrived after ${(race.t - t0).toFixed(1)} s, not ${need.toFixed(1)}`);
  assert.deepEqual(c.stood, [home, far]);
});

test('on the course: only runners in earshot hear; a call picked early is given as they arrive; one a pass', () => {
  const { race, team } = teamRace('vcp', 3);
  const c = CS.setupCoach(race, team);
  for (let g = 0; g < 8; g++) race.step(0.25);
  const mine = race.runners.filter((x) => x.teamId === team);
  const [a, b] = mine;
  a.s = 50; // nowhere near
  assert.equal(CS.shout(race, a, 'up'), null);
  // coming up: kept, and given once in earshot
  atSpot(race, b, -CS.EAR_BEFORE - 40);
  assert.equal(CS.earshot(race, b)?.k, 'coming');
  assert.equal(CS.shout(race, b, 'hold'), 'queued');
  assert.equal(c.shouts.length, 0);
  atSpot(race, b, -10);
  CS.coachStep(race);
  assert.equal(c.shouts.length, 1);
  assert.equal(c.shouts[0].kind, 'hold');
  // once a pass
  assert.equal(CS.shout(race, b, 'up'), null);
  assert.ok(!CS.nearCoach(race).some((x) => x.r === b), 'called to: off the card');
  // Go! only in the last GO_M
  assert.deepEqual(CS.shoutsFor(race, b), race.D - b.s < GO_M ? ['go', 'tuck', 'hold'] : ['up', 'tuck', 'hold']);
});

/** the share of n calls of one kind a personality takes @param {string} pers @param {any} kind */
function takeRate(pers, kind, n = 300) {
  const { race, team } = teamRace('vcp', 4);
  const c = CS.setupCoach(race, team);
  for (let g = 0; g < 8; g++) race.step(0.25);
  const r = race.runners.find((x) => x.teamId === team);
  r.ath.pers = pers; r.ath.buy = 0.5;
  let took = 0;
  for (let i = 0; i < n; i++) {
    c.heard.clear(); r.w = r.ph.dprime * 0.8; r.bonk = false;
    atSpot(race, r);
    const sh = CS.shout(race, r, kind);
    if (sh && sh !== 'queued' && sh.took) took++;
  }
  return took / n;
}

test('on the course: who takes a call depends on personality and buy-in', () => {
  assert.ok(takeRate('racer', 'up') > takeRate('free', 'up') + 0.15, 'racers move up when told; freelancers run their own race');
  assert.ok(takeRate('worrier', 'hold') > takeRate('racer', 'hold') + 0.15, 'worriers settle when told; racers hate it');
  // buy-in
  const { race, team } = teamRace('vcp', 5);
  const c = CS.setupCoach(race, team);
  for (let g = 0; g < 8; g++) race.step(0.25);
  const r = race.runners.find((x) => x.teamId === team);
  const rate = (/** @type {number} */ buy) => {
    r.ath.pers = 'steady'; r.ath.buy = buy;
    let took = 0;
    for (let i = 0; i < 300; i++) { c.heard.clear(); r.w = r.ph.dprime * 0.8; atSpot(race, r); const sh = CS.shout(race, r, 'tuck'); if (sh && sh !== 'queued' && sh.took) took++; }
    return took;
  };
  const ahead = race.runners.find((x) => x !== r);
  ahead.s = c.spots[c.at].passes[0] - 5; ahead.done = false; // someone to tuck in behind
  race.order.sort((x, y) => y.s - x.s); race.order.forEach((x, i) => { x.curPlace = i + 1; });
  assert.ok(rate(0.95) > rate(0.1), 'more buy-in, more taken');
});

test('on the course: the calls work through the race model', () => {
  const { race, team } = teamRace('vcp', 6);
  const c = CS.setupCoach(race, team);
  for (let g = 0; g < 200; g++) race.step(0.25);
  const mine = race.runners.filter((x) => x.teamId === team && !x.done);
  const force = (/** @type {any} */ r) => { r.ath.pers = 'racer'; r.ath.buy = 1; };
  // move up: a push, harder than the plain coach's call for a racer
  const a = mine[0]; force(a); atSpot(race, a);
  race.decide(a); const before = a.target / (1 + a.noise);
  let sh = CS.shout(race, a, 'up');
  if (sh && sh !== 'queued' && sh.took) {
    assert.equal(a.order?.type, 'push'); assert.ok((a.order?.k ?? 0) > 1.04);
    race.decide(a);
    assert.ok(a.target / (1 + a.noise) > before, 'running harder');
  }
  // hold: settle
  const b = mine[1]; b.ath.pers = 'worrier'; b.ath.buy = 1; atSpot(race, b, -20);
  sh = CS.shout(race, b, 'hold');
  if (sh && sh !== 'queued' && sh.took) { assert.equal(b.order?.type, 'settle'); assert.ok((b.order?.k ?? 1) < 1); }
  // a call that fits how they're running lifts them; critical speed is up by up to 2%
  const lifted = c.shouts.filter((x) => x.took && x.fit).map((x) => race.runners.find((q) => q.ath.id === x.id));
  for (const r of lifted) { assert.ok(r.lift && r.lift.k > 0.003 && r.lift.k < 0.02); }
  // Go!, late: the coach's kick call from here
  const g = mine[2]; force(g); g.s = race.D - 900; g.w = g.ph.dprime;
  c.spots[c.at].passes.push(race.D - 890); // (as if the spot were here)
  sh = CS.shout(race, g, 'go');
  if (sh && sh !== 'queued' && sh.took) { assert.equal(g.order?.type, 'go'); race.decide(g); assert.ok(g.target > g.ph.vmax * 0.95); }
  assert.ok(c.shouts.length >= 3);
});

test('on the course: tuck in sits on the runner ahead, in their shelter', () => {
  // (over a few races: in any one, someone can be in the way just then)
  const gap = (/** @type {boolean} */ tuck) => {
    /** @type {number[]} */ const off = [];
    for (let seed = 1; seed <= 12; seed++) {
      const { race, team } = teamRace('lavern', seed);
      CS.setupCoach(race, team);
      for (let g = 0; g < 400; g++) race.step(0.25);
      const r = race.order.find((x) => x.teamId === team && !x.done && race.groupAhead(x, 15));
      if (!r) continue;
      const a = race.groupAhead(r, 15);
      r.ath.pers = 'steady'; r.ath.buy = 1;
      if (tuck) r.tuck = { until: race.t + 60 };
      for (let g = 0; g < 20; g++) race.step(0.25);
      const on = tuck ? r.tuckOn : a;
      if (on) off.push(Math.abs(r.lt - on.l));
    }
    return { mid: off.sort((x, y) => x - y)[off.length >> 1], n: off.length };
  };
  const on = gap(true), free = gap(false);
  assert.ok(on.n >= 8, 'someone with a runner just ahead');
  assert.ok(on.mid < 1 && on.mid < free.mid * 0.6, `lined up behind them: ${on.mid.toFixed(2)} m off, ${free.mid.toFixed(2)} without`);
});

test('on the course: deterministic, and a coach who says nothing changes nothing', () => {
  const run = (/** @type {boolean} */ coach, /** @type {boolean} */ talk) => {
    const { race, team } = teamRace('holmdel', 8);
    if (coach) CS.setupCoach(race, team);
    for (let g = 0; !race.done && g < 20000; g++) {
      if (talk) for (const x of CS.nearCoach(race)) if (x.k === 'ear') CS.shout(race, x.r, CS.readRunner(race, x.r).fits.up ? 'up' : 'hold');
      race.step(0.25);
    }
    return race;
  };
  const base = run(false, false), quiet = run(true, false);
  assert.deepEqual(quiet.results().map((x) => x.r.time), base.results().map((x) => x.r.time), 'no shouts: the same race');
  const a = run(true, true), b = run(true, true);
  assert.deepEqual(a.results().map((x) => x.r.time), b.results().map((x) => x.r.time), 'the same shouts: the same race');
  assert.ok(a.onCourse.shouts.length >= 3, `${a.onCourse.shouts.length} shouts`);
  const L = CS.shoutLines(a);
  assert.equal(L.length, a.onCourse.shouts.length + 1, 'a line for where you stood, and one per shout');
  assert.match(L[0].t, /You stood at Hill foot/);
  assert.ok(L.slice(1).every((x) => /km, .*: told /.test(x.t)), L.map((x) => x.t).join('\n'));
});

// --- the climbs ---------------------------------------------------------------------------------
/** a 5K with the player in the field @param {string} cid @param {number} seed */
function playerRace(cid, seed) {
  const course = COURSES.find((c) => c.id === cid);
  const f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 12 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[5].ath.id], raceDay: true });
  race.moments = true;
  return race;
}

test('climbs: the course read for its hills', () => {
  const { race } = teamRace('vcp');
  const cl = climbsOf(race.track);
  assert.ok(cl.length >= 2);
  assert.ok(cl.some((c) => /Back Hills/.test(c.name)), cl.map((c) => c.name).join(', '));
  for (const c of cl) assert.ok(c.rise >= 5 && c.len >= 60 && c.crest > c.foot);
  const { race: flat } = teamRace('cinque');
  assert.ok(climbsOf(flat.track).length <= 1);
});

test('climbs: asked now and then, attacking runs harder up it for a real price, and the breakdown says what it did', () => {
  const race = playerRace('vcp', 1), P = race.player;
  /** @type {any[]} */
  const asks = [];
  let checked = false;
  for (let g = 0; !race.done && g < 20000; g++) {
    const m = P.moment;
    if (m?.k === 'hill' && !asks.includes(m)) {
      asks.push(m);
      assert.ok(m.est.saved > 0 && m.est.cost > 0 && m.est.cost < 0.6, JSON.stringify(m.est));
      MO.answerMoment(race, P, true);
      assert.ok(P.hillAtk && P.hillAtk.to > m.hill.crest);
    } else if (m && m.k !== 'hill') MO.answerMoment(race, P, m.k === 'kick');
    if (P.hillAtk && !checked && P.s > P.hillAtk.to - 200) {
      const dial = race.effortRef(P) * P.ctrl.effort, t = race.playerTarget(P);
      if (P.hillAtk) { assert.ok(t >= dial * MO.HILL_K - 1e-6, `attacking: ${t} against ${dial}`); checked = true; }
    }
    race.step(0.25);
  }
  assert.ok(asks.length >= 2 && asks.length <= 4, `${asks.length} climbs asked about`);
  for (let i = 1; i < asks.length; i++) assert.ok(asks[i].t - asks[i - 1].t >= 120, 'two minutes apart at least');
  assert.ok(checked, 'ran it harder');
  const L = MO.breakdown(race, P).map((x) => x.t);
  assert.ok(L.some((t) => /You attacked .* at .* km: .*places?\b/.test(t)), L.join('\n'));
});

test('climbs: touching the dial ends an attack; run even, nothing changes', () => {
  const race = playerRace('holmdel', 2), P = race.player;
  let ended = false;
  for (let g = 0; !race.done && g < 20000 && !ended; g++) {
    const m = P.moment;
    if (m?.k === 'hill') MO.answerMoment(race, P, true);
    else if (m) MO.answerMoment(race, P, false);
    if (P.hillAtk && P.s > 0) { takeDial(race, P); assert.equal(P.hillAtk, null); ended = true; }
    race.step(0.25);
  }
  assert.ok(ended);
  // run even: the same race as leaving it
  const a = playerRace('holmdel', 3), b = playerRace('holmdel', 3);
  for (const [r, ans] of [[a, false], [b, null]]) {
    for (let g = 0; !r.done && g < 20000; g++) { const m = r.player.moment; if (m?.k === 'hill' && ans != null) MO.answerMoment(r, r.player, ans); r.step(0.25); }
  }
  assert.equal(a.player.time, b.player.time);
  assert.equal(a.player.tally.hills.filter((h) => h.att).length, 0);
});
