// People who ask something of you (js/game/asks.js): what an answer costs, and what comes back later.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), A = await import('../js/game/asks.js'), W = await import('../js/game/workouts.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed = 4) => { const c = seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed })); c.wi = 4; c.plan.auto = false; c.plan.focus = 'intervals'; return c; };
const ask = (c, id, opt) => { c.wk.ev = { key: `${c.season}:xc:${c.wi}`, id, choice: null, who: W.DECISIONS[id].who?.(c) }; assert.ok(W.choose(c, opt)); return c.wk.ev.who; };
const words = (rep) => rep.body.map((l) => l.t).join(' | ');

test('every question names someone, and says what each answer costs', () => {
  const c = make(), wk = W.buildWeek(c.plan);
  for (const [id, D] of Object.entries(W.DECISIONS)) {
    for (const o of Object.values(D.opts)) assert.ok(o.sub || id === 'altitude', `${id}: ${o.label}`);
    if (!D.who || id === 'group') continue;
    const who = D.who(c), m = A.mateOf(c, who) ?? c.rivals.find((r) => r.ath.id === who)?.ath;
    assert.ok(m, id);
    assert.ok(D.text(c, wk, who).includes(m.last), id);
  }
});
test('run Thursday with a teammate: your session goes, they race better, and it comes back', () => {
  const c = make(), who = ask(c, 'mate', 'with');
  assert.equal(K.thisWeek(c).days[3].s, 'easy');
  assert.match(words(K.advanceWeek(c)), /You ran Thursday with/);
  const run = { ath: { id: who }, teamId: 't', time: 1200 }, race = { runners: [run], results: () => [{ r: run }] };
  A.askLift(c, race);
  assert.ok(run.csPen < 0);
  assert.match(A.askRace(c, race)[0], /1st on the team, up from \dth\. She says she owes you one\./);
  assert.deepEqual(A.later(c).map((x) => x.k), ['owed']);
  const got = [], e = c.ath.a.end;
  for (let i = 0; i < 40 && !got.length; i++) { c.weeks = (c.weeks ?? 0) + 1; c.wi = i % 9; A.askWeek(c, (t) => got.push(t)); }
  assert.match(got[0], /the way you did for her/);
  assert.ok(c.ath.a.end > e);
  assert.equal(A.later(c).length, 0, 'once');
});
test('your own session: the teammate is on their own, and owes you nothing', () => {
  const c = make(), who = ask(c, 'mate', 'own'), run = { ath: { id: who }, time: 1200 };
  assert.notEqual(K.thisWeek(c).days[3].s, 'easy');
  K.advanceWeek(c);
  const race = A.askLift(c, { runners: [run], results: () => [{ r: run }] });
  assert.equal(run.csPen, undefined);
  assert.equal(A.askRace(c, race).length, 1);
  assert.equal(A.later(c).length, 0);
});
test('a freshman who races the easy days: told or not, you hear how it went', () => {
  const ends = new Set();
  for (let s = 1; s < 12; s++) {
    const c = make(s), who = ask(c, 'fresh', s % 3 ? 'leave' : 'tell'), out = [];
    if (!who) continue;
    K.advanceWeek(c);
    for (let i = 0; i < 4; i++) { c.weeks = (c.weeks ?? 0) + 1; A.askWeek(c, (t) => out.push(t)); }
    assert.equal(out.length, 1);
    ends.add(/is hurt/.test(out[0]) ? 'hurt' : /flying/.test(out[0]) ? 'flying' : 'settled');
  }
  assert.equal(ends.size, 3);
});
test('old saves: a question no longer asked, or nothing kept, is no trouble', () => {
  const c = make();
  c.wk.ev = { key: `1:xc:${c.wi}`, id: /** @type {any} */ ('partner'), choice: 'trail' };
  delete c.wk.later;
  const x = JSON.parse(JSON.stringify(c));
  K.thisWeek(x); K.advanceWeek(x); K.nextWeek(x);
  x.wk = /** @type {any} */ (null);
  K.thisWeek(x); K.advanceWeek(x);
});

test('asks: a week with something still to come back is kept in the training record', () => {
  const c = make(1), weeks = 6;
  for (let i = 0; i < weeks; i++) {
    A.remember(c, 'owed', c.mates[0].id, ''); // (always someone who owes you one)
    K.advanceWeek(c);
    const w = c.wk, shape = w.log.find((x) => x.shape && x.w === c.sched[c.wi].week)?.shape;
    assert.equal(w.hist.at(-1).w, c.sched[c.wi].week, `week ${i + 1} is in the season's chart`);
    assert.equal(w.last.w, c.sched[c.wi].week);
    if (shape) assert.equal(w.est, shape, 'and the shape you train by is the one just shown');
    K.nextWeek(c);
  }
});

test('how your legs are is only asked with a race still to come', () => {
  const c = make(1), D = W.DECISIONS.heavy, wk = W.buildWeek({ focus: 'threshold', miles: 40 });
  c.ath.fatigue = 1;
  const last = c.sched.findLastIndex((e) => e.type === 'meet' && !e.meet.needs);
  c.wi = last - 1; assert.equal(D.when(c, wk), true, 'the last race is next week');
  c.wi = last + 1; assert.equal(D.when(c, wk), false, 'not qualified for the next one');
  const next = c.sched.find((e, i) => i > last && e.type === 'meet');
  c.qual[next.meet.needs] = true; assert.equal(D.when(c, wk), true, 'qualified');
  c.wi = c.sched.length; assert.equal(D.when(c, wk), false);
});
