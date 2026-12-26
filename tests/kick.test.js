// The kick (sim/athlete.js kickPhysiology, sim/race.js keepKick): every runner keeps something for the end that nothing before it can spend, and only blowing up or running on empty takes it.
import test from 'node:test';
import assert from 'node:assert/strict';

const { RNG } = await import('../js/util.js');
const { COURSES, TRACKS } = await import('../js/data/courses.js');
const { Race } = await import('../js/sim/race.js');
const { makeField, scoringFor } = await import('../js/game/fields.js');
const { kickKind, physiology, kickPhysiology, usableKick, kickOf, kickIn, wholeReserve } = await import('../js/sim/athlete.js');
const MO = await import('../js/sim/moments.js');
const { showKick, kickMark, kickOn } = await import('../js/ui/raceStatus.js');

function field(seed, { id = 'belmont', me = false, D = 5000, relay } = {}) {
  const course = [...COURSES, ...TRACKS].find((c) => c.id === id), f = makeField(new RNG(seed), { divKey: 'hsB', nTeams: 10 });
  return new Race({ course, divKey: 'hsB', distance: D, relay, entrants: f.entrants, teams: f.teams, scoring: scoringFor('hs'), seed, playerIds: me ? [f.entrants[3].ath.id] : [], weather: false });
}

test('kick: most runners finish faster than they ran the rest, and few blow up', () => {
  let quicker = 0, blew = 0, n = 0;
  for (const seed of [1, 2, 3]) {
    const race = field(seed), at = new Map(), E = race.track.E, e = (s) => E[race.track.idx(s)];
    while (!race.done) { for (const r of race.runners) if (!at.has(r) && race.D - r.s <= 400) at.set(r, [race.t, r.s]); race.step(0.25); }
    for (const r of race.runners) {
      const [t, s] = at.get(r); n++; if (r.bonks) blew++;
      if ((e(race.D) - e(s)) / (r.time - t) > e(race.D) / r.time) quicker++; // (on like ground)
    }
  }
  assert.ok(quicker / n > 0.7, `${quicker} of ${n} quickened`); assert.ok(blew / n < 0.2, `${blew} of ${n} blew up`);
});

test('kick: nothing touches it before the last 600 m, and blowing up is what loses it', () => {
  const race = field(4, { me: true }), P = race.player;
  Object.assign(P.ctrl, { touched: true, dialSet: true, effort: 1.0 });
  while (race.D - P.s > P.ph.kickM + 5) race.step(0.25);
  assert.equal(P.kickOpen, false); assert.ok(P.kickLeft > P.ph.kick * 0.9);
  const w = P.w; while (!P.kickOpen) race.step(0.1);
  assert.ok(P.w > w + P.kickLeft * 0.8, 'it comes in on top of the tank');
  const b = field(4, { me: true }), Q = b.player;
  Object.assign(Q.ctrl, { touched: true, dialSet: true, effort: 1.25 });
  while (!b.done) b.step(0.25);
  assert.ok(Q.bonks && Q.kickLeft < Q.ph.kick * 0.2, `${Q.kickLeft} of ${Q.ph.kick}`);
  assert.match(MO.breakdown(b, Q).map((x) => x.t).join('\n'), /You had (no kick|\d+% of your kick) for the last 600 m\. Blowing up took/);
});

test('kick: the usual one leaves times where they were, and a kicker gets more from what they saved', () => {
  assert.equal(usableKick(24, 10, 26), 24); assert.equal(usableKick(40, 5, 20), 20);
  const K = kickOf(5000, false), of = (end, more, w) => {
    const a = { end, spd: end, hil: end, mud: end, kck: end - 5 + more, iq: end, con: end }, p = physiology({ a, sex: 'M' }), q = kickPhysiology(physiology({ a, sex: 'M' }), { a }, K);
    if (w != null) kickIn(q, w * q.dprime);
    return { p, q };
  };
  for (const end of [45, 65, 85]) {
    const { p, q } = of(end, 0);
    assert.ok(Math.abs(q.dprime + q.kick - p.dprime) < 1e-9); assert.equal(q.cs, p.cs);
    assert.ok(of(end, 10).q.kick > q.kick);
    assert.ok(of(end, 15, 0.3).q.kickEff < of(end, 15, 0.05).q.kickEff * 0.9, 'a kicker: save it');
    assert.ok(of(end, -15, 0.3).q.kickEff > of(end, -15, 0.05).q.kickEff * 1.1, 'a poor kick: spend it');
  }
});

test('kick: by the distance, and on a relay by the leg', async () => {
  const at = (D, track = true) => kickOf(D, track)?.m;
  assert.deepEqual([400, 800, 1000, 1200, 1500, 1609, 3000, 5000, 10000].map((D) => at(D)), [undefined, 200, 200, 400, 400, 400, 600, 600, 600]);
  assert.deepEqual([at(5000, false), at(1000, false)], [600, undefined]);
  const t = field(5, { id: TRACKS[0].id, D: 3200 });
  assert.ok(t.runners.every((r) => r.ph.kick > 0 && r.kickLeft === r.ph.kick));
});

test('kick: the reserve bar shows what is left of it, and nothing once it is in', () => {
  const b = { hidden: true, style: { set: {}, setProperty(k, v) { this.set[k] = v; } } }, tank = { dataset: {}, querySelector: () => b };
  showKick(tank, '6 12'); assert.equal(b.hidden, false); assert.equal(b.style.width, '12%'); assert.equal(b.style.set['--has'], '50%');
  showKick(tank, ''); assert.equal(b.hidden, true);
});

test('kick: as it comes in, the bar gains just what the green showed', () => {
  const race = field(4, { me: true }), P = race.player;
  Object.assign(P.ctrl, { touched: true, dialSet: true, effort: 1.0 });
  while (race.D - P.s > P.ph.kickM + 2) race.step(0.05);
  let was = 0, green = 0;
  while (!P.kickOpen) { was = P.w / wholeReserve(P); green = Number(kickMark(P).split(' ')[0]) / 100; race.step(0.02); }
  assert.ok(green > 0.05); assert.ok(Math.abs(P.w / wholeReserve(P) - was - green) < 0.015, `${was} and ${green} made ${P.w / wholeReserve(P)}`);
  assert.equal(kickMark(P), '');
});

test('kick: three kinds, a kicker short and fast, a strength runner little of one, and the same reserve in all', () => {
  const K = kickOf(5000, false), of = (kck) => { const ath = { a: { end: 60, spd: 58, hil: 58, mud: 58, kck, iq: 58, con: 58 }, sex: 'M' }; return { kind: kickKind(ath), q: kickPhysiology(physiology(ath), ath, K), was: physiology(ath).dprime }; };
  const [f, u, s] = [of(70), of(55), of(45)];
  assert.deepEqual([f.kind, u.kind, s.kind], ['fast', 'usual', 'small']);
  assert.deepEqual([f.q.kickM, u.q.kickM, s.q.kickM], [400, 600, 600]);
  assert.ok(f.q.kick > u.q.kick * 1.2 && s.q.kick < u.q.kick * 0.6);
  for (const x of [f, u, s]) assert.ok(Math.abs(x.q.dprime + x.q.kick - x.was) < 1.5, x.kind);
  const all = [1, 2, 3, 4].flatMap((n) => field(n).runners.map((r) => kickKind(r.ath))), part = (k) => all.filter((x) => x === k).length / all.length;
  assert.ok(part('fast') > 0.08 && part('fast') < 0.28 && part('small') > 0.1 && part('small') < 0.38 && part('usual') > 0.45);
});

test('kick: a fast one is the quickest finish, and a small one still a finish', () => {
  const by = { fast: [], usual: [], small: [] };
  for (const seed of [1, 2, 3, 4]) {
    const race = field(seed), at = new Map(), E = race.track.E, e = (s) => E[race.track.idx(s)];
    while (!race.done) { for (const r of race.runners) if (!at.has(r) && race.D - r.s <= 400) at.set(r, [race.t, r.s]); race.step(0.25); }
    for (const r of race.runners) { const [t, s] = at.get(r); if (!r.bonks) by[r.ph.kickKind].push((e(race.D) - e(s)) / (r.time - t) / (e(race.D) / r.time)); }
  }
  const m = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]));
  assert.ok(m.fast > m.usual + 0.03 && m.usual > m.small + 0.01 && m.small > 0.99, JSON.stringify(m));
});

test('kick: you are told when someone near you goes, three times at most, and the bar says when yours is in', () => {
  let told = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const race = field(seed, { me: true }), P = race.player; P.ctrl.auto = true;
    assert.equal(kickOn(P), false);
    while (!P.kickOpen) race.step(0.1);
    assert.equal(kickOn(P), P.kickLeft > 0.15 * P.ph.kick && !P.bonk);
    while (!race.done) race.step(0.1);
    const said = race.events.filter((e) => /^\S.* kicks, \d+ m (ahead|back)\.$/.test(e.text));
    assert.ok(said.length <= 3 && said.every((e) => e.who === P.ath.id)); told += said.length;
  }
  assert.ok(told > 0);
});
