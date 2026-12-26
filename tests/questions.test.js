// The week's questions (js/game/workouts.js, DECISIONS): how often they come, and that neither answer wins every way.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const { freshness } = await import('../js/game/training.js');
const K = await import('../js/game/career.js'), W = await import('../js/game/workouts.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed, region = 'Midwest') => seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region, school: HS_TEAMS[region][0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));
const NEW = { rain: ['mud', 'track'], exams: ['run', 'sleep'], late: ['run', 'sleep'], kids: ['own', 'help'], town: ['race', 'long'], heat: ['hot', 'early'] };

test('no question comes more than twice in a season', () => {
  const kinds = new Set(); let asked = 0, seasons = 0;
  for (let s = 1; s <= 12; s++) {
    const c = make(s, s % 2 ? 'Midwest' : 'South'); // (the South has the hot weeks)
    for (let y = 0; y < 3; y++) {
      const n = {}; seasons++;
      while (c.wi < c.sched.length) {
        c.plan.focus = ['hills', 'threshold', 'intervals'][c.wi % 3];
        K.thisWeek(c); K.thisWeek(c); // (looking twice asks once)
        const id = c.wk.ev?.id; if (id) { n[id] = (n[id] ?? 0) + 1; kinds.add(id); asked++; }
        K.advanceWeek(c); if (K.nextWeek(c) === 'season-end') break;
      }
      assert.ok(Math.max(0, ...Object.values(n)) <= W.ASK_MOST, JSON.stringify(n));
      K.endSeason(c);
    }
  }
  assert.ok(asked / seasons > 1.5 && asked / seasons < 5, `${asked / seasons} a season`);
  assert.ok(Object.keys(NEW).every((id) => kinds.has(id)), [...kinds].join());
});
test('the new ones: one answer gains more, the other is fresher for it', () => {
  for (const [id, [work, rest]] of Object.entries(NEW)) {
    let gain = 0, form = 0, n = 0;
    for (let s = 1; s <= 10; s++) {
      const c = make(s, id === 'heat' ? 'South' : 'Midwest'); c.ath.injury = 0; c.plan.focus = id === 'rain' ? 'hills' : 'threshold';
      c.wi = c.sched.findIndex((e, i) => (e.type === 'meet') === (id === 'late') && i > 0 && (id !== 'late' || !/^(dual|conf)$/.test(e.meet.key))); // (the late bus is from a trip)
      K.thisWeek(c); c.wk.ev = { key: c.wk.ev.key, id: null, choice: null };
      const wk = K.thisWeek(c), D = W.DECISIONS[id]; assert.ok(D.when(c, wk), id);
      const [a, b] = [work, rest].map((opt) => {
        const x = structuredClone(c); x.wk.ev = { key: c.wk.ev.key, id, choice: null, who: D.who?.(x) };
        assert.ok(W.choose(x, opt)); assert.ok(D.text(x, wk, x.wk.ev.who).length > 20); K.advanceWeek(x);
        return { end: ['end', 'spd', 'hil', 'mud', 'kck'].reduce((t, k) => t + x.ath.a[k], 0), f: freshness(x.ath) };
      });
      gain += a.end - b.end; form += b.f - a.f; n++;
    }
    assert.ok(gain / n > 0.03, `${id}: ${work} gains ${(gain / n).toFixed(2)}`);
    assert.ok(form / n > 0.0003, `${id}: ${rest} is fresher by ${(form / n).toFixed(4)}`);
  }
});
test('a save from before the count, or an odd one, is asked as before', () => {
  for (const odd of [undefined, null, 3, { s: 1 }, { s: 1, n: 'x' }]) { const c = make(3); K.thisWeek(c); c.wk.asked = odd; c.wk.ev = undefined; K.thisWeek(c); assert.equal(typeof c.wk.asked.n, 'object'); }
});
test('a teammate who needs company on Thursday is in the next race', () => {
  let n = 0;
  for (let s = 1; s <= 25; s++) {
    const c = make(s);
    while (c.wi < c.sched.length) {
      K.thisWeek(c); const ev = c.wk.ev;
      if (ev?.id === 'mate') {
        const e = [c.sched[c.wi], c.sched[c.wi + 1]].find((x) => x?.type === 'meet' && !K.meetSkipped(c, x)); n++;
        assert.ok(e, `asked in week ${c.wi} with no race to come`);
        assert.ok(K.squadFor(c, e.meet, { injured: false }).athletes.some((a) => a.id === ev.who), 'they race it');
      }
      K.advanceWeek(c); if (K.nextWeek(c) === 'season-end') break;
    }
  }
  assert.ok(n > 3, `asked ${n} times`);
});
test('nothing about running while you cross-train, or that you\'d never hear the end of', () => {
  const seen = new Set();
  for (let s = 1; s <= 40; s++) {
    const c = make(s); let last = '';
    while (c.wi < c.sched.length) {
      c.ath.body.mode = 'cross'; K.thisWeek(c);
      if (c.wk.ev?.id) { seen.add(c.wk.ev.id); last = `${c.wk.ev.id} ${c.wi}`; if (c.wk.ev.id === 'fresh') assert.ok(c.wi + 2 < c.sched.length, last); }
      c.wi++;
    }
  }
  assert.deepEqual([...seen].sort(), ['dance', 'fresh']);
});
test('the top group asks a runner who could stay with it', () => {
  const c = make(4), wk = { ...K.thisWeek(c) }, day = { ...wk.days[1], s: 'vo2' }, w = { ...wk, days: wk.days.map((d, i) => (i === 1 ? day : d)) };
  c.mates.forEach((m) => { m.a = { ...c.ath.a }; }); c.mates[0].a.end += 5;
  assert.ok(W.DECISIONS.group.when(c, w));
  c.ath.a.end = 9; assert.ok(!W.DECISIONS.group.when(c, w));
});
