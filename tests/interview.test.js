// The interview at the finish (js/game/interview.js): after which races, how often, questions about what happened, and only words.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const K = await import('../js/game/career.js'), I = await import('../js/game/interview.js'), F = await import('../js/game/followers.js');
const { REAL_RECORDS } = await import('../js/game/records.js');

const copy = (x) => JSON.parse(JSON.stringify(x));
const start = (o = {}) => K.newCareer({ sex: 'M', talent: 'phenom', archetype: 'balanced', region: 'Midwest', school: ['Maple', 'MPL', '#111111', '#eeeeee'], seed: 5, ...o });
/** a race as it ended: you, a rival and eight more, and the row it left @param {any} c @param {string} key @param {any} [o] */
function ran(c, key, { place = 1, gap = 5, me = {}, race: more = {}, ...h } = {}) {
  c.wi = Math.min(c.wi + 1, c.sched.length - 1);
  const rival = c.rivals[0].ath, others = [rival, ...c.mates.slice(0, 8)];
  const P = { ath: c.ath, time: 930, place, kmPlace: [place], falls: 0, ...me };
  const runners = [...others.map((ath, i) => ({ ath, place: i + 1 < place ? i + 1 : i + 2, time: 930 + (i + 1 < place ? i + 1 - place : i + 2 - place) * gap, kmPlace: [] })), P].sort((a, b) => a.place - b.place);
  const row = { s: c.season, tier: c.tier, year: c.year, week: 100 + c.history.length, meet: key, key, course: 'nope', dist: 5000, of: 10, place, time: 930, ...h };
  c.history.push(row);
  return { race: { runners, results: () => runners.map((r) => ({ r, place: r.place })), course: {}, wind: { speed: 1 }, forecast: { temp: 12, rain0: 0 }, D: 5000, ...more }, meet: { key, name: key } };
}
const ask = (c, key, o) => { const { race, meet } = ran(c, key, o); return I.interviewAfter(c, race, meet); };
const plainRace = (c) => ran(c, 'dual', { place: 4 });

test('interviews: after a State win and not after any other race; the same one when asked again; gone once answered', () => {
  const c = start();
  assert.equal(ask(c, 'invite'), null, 'an invitational is not news');
  assert.equal(ask(c, 'state', { place: 2 }), null, 'nor is second');
  const { race, meet } = ran(c, 'state'), x = I.interviewAfter(c, race, meet);
  assert.ok(x); assert.equal(x.why, 'state'); assert.ok(x.qs.length >= 2 && x.qs.length <= 3);
  assert.deepEqual(I.interviewAfter(c, race, meet), x);
  for (const q of x.qs) assert.deepEqual(q.say.map((s) => s.k), I.TONES);
  const { press: _p, log: _l, ...before } = copy(c), was = c.ath.morale;
  I.answered(c, x, ['humble', 'funny']);
  const { press: _q, log, ...after } = copy(c);
  assert.ok(after.ath.morale > was && after.ath.morale < was + 0.05, 'morale moves a little'); after.ath.morale = was;
  assert.deepEqual(after, before, 'and nothing else');
  assert.ok(log[0].text.includes(x.qs[1].say[2].t));
  assert.equal(I.interviewAfter(c, race, meet), null);
  const n = c.log.length; I.answered(c, x, ['honest']); assert.equal(c.log.length, n, 'once');
  assert.ok(K.migrateCareer(copy(K.packCareer(c))));
  for (const o of [{ coached: true }, { mp: { id: 'x', slot: 0, fseed: 1 } }]) assert.equal(ask(start(o), 'state'), null);
});

test('interviews: three a season at most, never after two races in a row, and the big ones have room', () => {
  const c = start();
  assert.ok(ask(c, 'istate')); assert.equal(ask(c, 'state'), null, 'two in a row');
  plainRace(c); assert.ok(ask(c, 'tstate'));
  plainRace(c); assert.ok(ask(c, 'nationals'));
  plainRace(c); assert.equal(ask(c, 'tnats'), null, 'that is enough for one season');
  c.season++; plainRace(c); assert.ok(ask(c, 'state'));
  const left = start(), { race, meet } = ran(left, 'state');
  I.answered(left, I.interviewAfter(left, race, meet), []); assert.ok(!left.log.some((l) => /^Asked/.test(l.text)), 'left without a word');
});

test('interviews: a record, a rival beaten at last, a first race on a contract, and a bad day as the favorite', () => {
  const r = REAL_RECORDS.find((x) => x.div === 'hsB'), at = { course: r.venue, dist: r.D };
  assert.equal(ask(start(), 'invite', { ...at, time: r.t + 1 }), null);
  assert.equal(ask(start(), 'invite', { ...at, time: r.t - 1 })?.why, 'record');
  for (const [w, l, yes] of [[1, 3, true], [2, 3, false], [1, 1, false]]) {
    const c = start(); c.h2h[c.rivals[0].ath.id] = { w, l };
    const x = ask(c, 'invite'); assert.equal(x?.why, yes ? 'rival' : undefined);
    if (x) assert.ok(x.qs[0].ask.includes(c.rivals[0].ath.last), x.qs[0].ask);
  }
  const p = start(); p.tier = 'pro'; p.pro = { lvl: 2 };
  assert.equal(ask(p, 'clubs', { place: 9 })?.why, 'pro'); plainRace(p); assert.equal(ask(p, 'clubs', { place: 9 }), null, 'the first only');
  for (const good of [true, false]) {
    const c = start(); for (const k of Object.keys(c.ath.a)) c.ath.a[k] = good ? 95 : 20;
    assert.equal(ask(c, 'state', { place: 8 })?.why, good ? 'lost' : undefined);
  }
});

test('interviews: the questions are about what happened', () => {
  const said = (o) => ask(start(), 'state', o).qs.map((q) => q.ask).join(' | ');
  const tally = { go: null, moves: [], hills: [], pack: [], asked: [] };
  assert.match(said({ me: { falls: 1 } }), /went down/);
  assert.match(said({ gap: 0.3 }), /0\.3 s at the line/);
  assert.match(said({ me: { tally: { ...tally, go: 612 } } }), /with 600 m to go/);
  assert.match(said({ me: { tally: { ...tally, hills: [{ name: 'Snake Hill', att: true, p0: 6, p1: 2 }] } } }), /Snake Hill/);
  assert.match(said({ me: { kmPlace: [9, 8] } }), /passed 7 people/);
  assert.match(said({ race: { forecast: { temp: 30, rain0: 0 } } }), /86°F/);
  assert.match(said({ race: { forecast: { temp: 12, rain0: 0.4 } } }), /rain/);
  const c = start(), m = ran(c, 'state', { me: { tally: { ...tally, moves: [{ id: c.rivals[0].ath.id, went: true, s: 3000 }] } } });
  assert.ok(I.interviewAfter(c, m.race, m.meet).qs[1].ask.includes(c.rivals[0].ath.last));
});

test('interviews: every line reads right for anyone, short, with nothing left to fill in', () => {
  for (const L of [...Object.values(I.FIRST), ...Object.values(I.FACTS), I.NEXT].flat()) {
    assert.equal(L.length, 5);
    for (const t of L) { assert.ok(t.length <= 90, t); assert.doesNotMatch(t, /—|–/); assert.match(t, /[.?!]"?$/, t); }
  }
  for (let seed = 1; seed <= 12; seed++) {
    const c = start({ seed, sex: seed % 2 ? 'F' : 'M' }); c.h2h[c.rivals[0].ath.id] = { w: 1, l: 3 };
    const x = ask(c, 'invite', { me: { tally: { go: 500, hills: [], moves: [{ id: c.rivals[0].ath.id, went: true, s: 1 }] } } });
    const all = x.qs.flatMap((q) => [q.ask, ...q.say.map((s) => s.t)]);
    for (const t of all) { assert.doesNotMatch(t, /\b(NAME|HE|HIS|HIM|X)\b/); if (seed % 2) assert.doesNotMatch(t, /\b(he|him|his)\b/i, t); assert.match(t, /^["A-Z0-9]/, t); }
  }
});

test('interviews: a race really run gives one too', () => {
  const c = start(); c.wi = c.sched.findIndex((e) => e.meet?.key === 'state');
  for (const k of ['end', 'spd', 'hil', 'mud', 'kck', 'iq', 'con']) c.ath.a[k] = 97;
  const meet = c.sched[c.wi].meet; K.advanceWeek(c);
  const race = K.buildMeet(c, meet); if (race.player?.ctrl) race.player.ctrl.auto = true;
  for (let i = 0; i < 60000 && !race.finished; i++) race.step(0.1);
  K.recordMeet(c, race, meet); K.nextWeek(c);
  const P = race.runners.find((r) => r.ath.id === 'me'), x = I.interviewAfter(c, race, meet);
  if (P.place === 1 || P.place > 5) assert.ok(x); else assert.equal(x, null);
  assert.match(I.headline(race, meet).line, /State championship/);
});

test('interviews: with followers, what you say brings some the week after, a joke the most', () => {
  const got = I.TONES.map((k) => {
    const c = start(); F.startFame(c); c.fame.n = 6000;
    const { race, meet } = ran(c, 'state'); c.fame.seen = c.history.length;
    I.answered(c, I.interviewAfter(c, race, meet), [k]); assert.equal(c.fame.n, 6000, 'not at once');
    K.nextWeek(c); assert.match(c.fame.last[0].t, /^"/);
    return c.fame.n - 6000;
  });
  assert.ok(got.every((n) => n > 0)); assert.equal(Math.max(...got), got[I.TONES.indexOf('funny')]);
});

test('interviews: off in the game until the look is chosen', () => { assert.equal(I.INTERVIEWS, false); });

test('interviews: the picture is in whole pixels, one size for all, with both of them in it, on any screen', async () => {
  const { frameFor } = await import('../js/render/interviewStage.js');
  for (const [W, H, dpr, panel] of [[1280, 800, 1, 200], [390, 844, 2, 330], [390, 844, 3, 330], [360, 640, 3, 330], [844, 390, 3, 230], [2560, 1440, 1, 220], [768, 1024, 2, 240]]) for (const look of /** @type {const} */ (['wide', 'close'])) {
    const f = frameFor(look, { W, H, dpr, panel });
    for (const k of ['z', 'w', 'h', 'low']) assert.ok(Number.isInteger(f[k]) && f[k] > 0, `${look} ${W}: ${k} ${f[k]}`);
    assert.ok(f.w * f.z >= W * dpr && f.h * f.z >= H * dpr, 'it covers the screen');
    const half = f.w / f.ppm / 2, you = look === 'wide' ? 6.1 : 5.8;
    assert.ok(you - 0.5 > f.at - half && you + 1.13 + 0.5 < f.at + half, `${look} ${W}x${H}: you and the reporter`);
    assert.ok((f.h - f.low) * (1 - f.foot) > f.ppm * 1.9, `${look} ${W}x${H}: heads and all`);
  }
});
test('interviews: feet on the ground, hands on the end of arms, the microphone at the mouth it is held to', async () => {
  const { standing, handOf, mouthOf } = await import('../js/render/pressPeople.js');
  for (const h of [1.55, 1.75, 1.98]) for (const st of /** @type {const} */ (['hips', 'knees', 'tall', 'talk', 'hold', 'ask', 'film'])) for (const breath of [0, 1]) {
    const p = standing(st, h, { breath }), k = h / 1.75;
    for (const L of p.legs) {
      assert.ok(Math.abs(p.hipY + L.ay - 0.07 * k) < 0.012, `${st} ${h}: an ankle ${p.hipY + L.ay}`);
      assert.ok(Math.abs(Math.hypot(L.kx, L.ky) - 0.45 * k) < 1e-6 && Math.abs(Math.hypot(L.ax - L.kx, L.ay - L.ky) - 0.46 * k) < 0.01, `${st}: a leg as long as it is`);
    }
    for (const A of p.arms) assert.ok(Math.hypot(A.hx, A.hy) <= 0.561 * k, `${st}: an arm as long as it is`);
  }
  for (const [a, b] of [[1.6, 1.85], [1.85, 1.62]]) {
    const [, y] = handOf(standing('hold', a), 1), [, m] = mouthOf(standing('hips', b));
    assert.ok(Math.abs(y + 0.07 - m) < 0.3, `${a} to ${b}: ${y} ${m}`);
  }
});
