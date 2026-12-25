// Small targets (js/game/targets.js): one at a time, never with a question, always in reach, and the race none the wiser.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, raceDistance } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { Targets, offersTargets, quickest, TOUCH } = await import('../js/game/targets.js');
const { pickRival } = await import('../js/game/raceRival.js');

/** @param {string} id @param {number} seed @param {number} k which of the field you are */
export function makeRace(id, seed, k = 5) {
  const course = COURSES.find((c) => c.id === id), f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 9 });
  const race = new Race({ course, divKey: 'hsB', distance: raceDistance(course, 'hsB'), entrants: f.entrants, teams: f.teams,
    scoring: scoringFor('hs'), seed, playerIds: [f.entrants[k].ath.id], raceDay: true });
  race.moments = true;
  return race;
}
/** The race run at an even effort, or trying for each target as a player would. */
export function run(race, { watch = true, tries = false } = {}) {
  const P = race.player, c = P.ctrl, T = watch ? new Targets(race, { rival: pickRival(race) }) : null, seen = [];
  let last = null;
  while (!race.done && race.t < 4000) {
    c.touched = true;
    if (P.s > 200) c.effort = race.autoDial ? c.effort : 1;
    if (P.moment && tries && P.moment.k !== 'kick') P.moment = null; // (no to all of them)
    const g = tries && T?.cur && !T.cur.res ? T.cur : null, ref = race.effortRef(P);
    let v = race.sustainable(P) * 0.99;
    if (g) {
      let L = 0; for (let s = P.s; s < g.to; s += 5) L += 5 * race.track.cost(s, P.ph);
      // (flat out for the target: the reserve it may ask for; at a pace, only when behind it)
      const need = g.k !== 'pace' || T.pace(P) < g.v * 1.005 || P.s - g.from < 30;
      if (L > 5 && need) v = Math.max(v, L / quickest(race, P, L, 0.4));
    }
    c.effort = Math.min(1.4, Math.max(0.7, v / ref));
    // out from behind anyone in the way
    if (tries && P.blocked) { c.steer = race.track.widthAt(P.s) - P.l > P.l ? 1 : -1; } else c.steer = 0;
        race.step(0.1);
    T?.note();
    if (T?.cur && T.cur !== last) { last = T.cur; seen.push({ g: last, t: race.t }); assert.equal(P.moment ?? null, null, 'not offered with a question up'); }
  }
  return { race, T, seen, table: race.results().map((x) => `${x.r.idx} ${x.r.time}`).join('\n') };
}

if (process.argv.includes('--table')) {
  const by = {};
  for (const id of (process.argv[process.argv.indexOf('--table') + 1] ?? 'vcp').split(',')) for (let seed = 1; seed <= 12; seed++) for (const k of (process.argv.includes('--top') ? [0, 1] : [2, 9, 20, 33])) {
    const { T, seen } = run(makeRace(id, seed, k), { tries: !process.argv.includes('--even') });
    for (const g of T.done) { const b = (by[g.k] ??= { made: 0, missed: 0 }); b[g.res]++; }
    by.off = (by.off ?? 0) + seen.length - T.done.length; by.races = (by.races ?? 0) + 1;
  }
  console.log(JSON.stringify(by));
  process.exit(0);
}

test('targets change nothing in the race: the same seed, the same results', () => {
  const a = run(makeRace('vcp', 5), { watch: false }), b = run(makeRace('vcp', 5));
  assert.equal(b.table, a.table);
  assert.ok(b.seen.length > 0, 'there were some');
});
test('one at a time, in the middle of the race, and nearly always made by a player who goes for them', () => {
  let made = 0, n = 0;
  for (const [id, seed, k] of [['vcp', 1, 2], ['vcp', 2, 20], ['mtsac', 3, 9], ['lavern', 4, 5], ['lavern', 5, 25]]) {
    const { race, T, seen } = run(makeRace(id, seed, k), { tries: true });
    assert.ok(seen.length >= 1 && seen.length <= 8, `${id}: ${seen.length} targets`);
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i].t - seen[i - 1].t > 40, 'time between them');
    for (const { g } of seen) { assert.ok(g.from >= 500 && g.to <= race.D - 300); assert.ok(g.to - g.from < 640); }
    n += T.done.length; made += T.done.filter((g) => g.res === 'made').length;
  }
  assert.ok(made / n > 0.85, `${made} of ${n} made`);
});
test('none on auto pace, with the assists off, in a sprint, or with someone else playing', () => {
  const race = makeRace('vcp', 1), P = race.player, T = new Targets(race);
  while (P.s < 1500) { P.ctrl.touched = true; P.ctrl.auto = true; race.step(0.1); T.note(); }
  assert.equal(T.cur, null);
  P.ctrl.auto = false; T.note(false);
  assert.equal(T.cur, null);
  assert.equal(offersTargets(race), true);
  assert.equal(offersTargets({ player: P, humans: [P], D: 1600 }), false);
  assert.equal(offersTargets({ player: P, humans: [P], D: 5000, online: true }), false);
  assert.equal(offersTargets({ player: P, humans: [P, P], D: 5000 }), false);
  assert.ok(TOUCH > 5);
});

test('going with a move calls off a pace or a place, for nothing; staying with the leaders goes on', () => {
  const race = makeRace('vcp', 1), P = race.player, who = race.runners.find((r) => r !== P);
  while (P.s < 700) { P.ctrl.touched = true; race.step(0.1); }
  const g = { from: P.s, to: P.s + 400, t0: race.t, place: P.curPlace, n: 1, v: 5, who: null, res: null, at: 0 };
  for (const k of ['pace', 'up', 'hold', 'rival', 'lead']) {
    const T = new Targets(race);
    T.cur = { ...g, k, who: k === 'rival' ? race.order.find((q) => q.s > P.s + 2) ?? who : null };
    if (k === 'lead') P.s = race.order[0].s; // (up with them)
    P.cover = { who, until: race.t + 40 };
    T.judge(T.cur, P);
    P.cover = null;
    assert.equal(!!T.cur, k === 'lead', k);
    assert.equal(T.done.length, 0, 'neither made nor missed');
  }
});
test('none that is as good as made: the last to pass is not alongside, and holding your pace is no way to make most of them', () => {
  let n = 0, made = 0;
  // (enough races that it is how it goes and not the luck of a few: under half are made so, on either course)
  const RUNS = ['vcp', 'mtsac'].flatMap((id) => [1, 2, 3, 4].flatMap((seed) => [2, 9, 20].map((k) => /** @type {const} */ ([id, seed, k]))));
  for (const [id, seed, k] of RUNS) {
    const race = makeRace(id, seed, k), P = race.player, T = new Targets(race);
    let last = null;
    while (!race.done && race.t < 4000) {
      P.ctrl.touched = true; if (P.s > 200) P.ctrl.effort = (race.sustainable(P) * 0.99) / race.effortRef(P);
      race.step(0.1); T.note();
      if (T.cur && T.cur !== last && !T.cur.res) {
        last = T.cur;
        if (last.k === 'up') assert.ok(race.order[P.curPlace - 1 - last.n].s - P.s > 4.5, 'not alongside');
      }
    }
    for (const g of T.done.filter((x) => x.k === 'up')) { n++; if (g.res === 'made') made++; assert.ok(g.at - g.t0 > 5, `made in ${g.at - g.t0} s`); }
  }
  assert.ok(n >= 4 && made / n < 0.6, `${made} of ${n} made by doing nothing`);
});
