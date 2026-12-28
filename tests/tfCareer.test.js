// Careers in the sprints, jumps, throws and multis (js/game/tfCareer.js): four years of high school, college and a pro career played
// by the coach's plan, saved and read back on the way, and the distance careers beside them left as they were.
import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); }, key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };

const K = await import('../js/game/career.js');
const T = await import('../js/game/tfCareer.js');
const M = await import('../js/game/tfMeets.js');
const R = await import('../js/game/recruiting.js');
const { TYPES, GRPS, START_KEYS, STARTS, linesOf, groupEvents, fallsFor, BODY4, TECS } = await import('../js/game/tfGroups.js');
const { markOf, isBetter, markText } = await import('../js/data/marks.js');
const { biggerWins } = await import('../js/data/events.js');
const { schoolsIn } = await import('../js/game/homeState.js');

const s0 = schoolsIn('PA')[0];
const make = (grp, { sex = 'M', seed = 11, talent = 'prospect', type, events } = {}) => {
  const c = K.newCareer({ sex, talent, archetype: 'balanced', first: 'A', last: 'B', region: s0.region, state: 'PA', school: [s0.name, s0.short, ...s0.colors], schoolId: s0.id, seed });
  return grp === 'dist' ? c : T.begin(c, { grp, type: type ?? Object.keys(TYPES[grp])[0], events: events ?? groupEvents(grp, 'hs', sex).slice(0, 2) });
};
const again = (c) => { const x = K.migrateCareer(JSON.parse(JSON.stringify(c))); assert.ok(T.isTf(x)); return x; };
/** One year, to the decision after it. */
function year(c) {
  if (c.tier === 'hs') T.playFall(c, fallsFor(c.grp, c.sex)[1]);
  else while (c.wi < c.sched.length) T.fallBlock(c);
  while (T.startPart(c)) {
    let n = 0;
    while (c.wi < c.sched.length) {
      assert.ok(++n < 40, 'the part ends');
      const m = T.thisMeet(c);
      T.trainWeekTf(c);
      if (m) { T.beginMeet(c); for (let ev = T.nextEvent(c); ev != null; ev = T.nextEvent(c)) T.doEvent(c, ev); T.finishMeet(c); }
      T.nextWeek(c);
    }
  }
  return T.endYear(c);
}
const best = (c, ev, tier) => c.history.filter((h) => h.event === ev && h.tier === tier).reduce((b, h) => { const v = markOf(ev, h); return v != null && isBetter(ev, v, b) ? v : b; }, null);

test('a whole career in every group: high school, college, pro', () => {
  for (const grp of GRPS) for (const sex of ['M', 'F']) {
    let c = make(grp, { sex });
    const first = T.tfOvr(c);
    for (let y = 1; y <= 4; y++) { const st = year(c); assert.equal(st, y < 4 ? 'next' : 'recruit'); c = again(c); }
    const hs = T.tfOvr(c);
    assert.ok(hs > first + 6, `${grp} ${sex}: ${first} to ${hs}`);
    const offers = R.signingOptions(c);
    assert.ok(offers.length, 'somewhere to go');
    K.goToCollege(c, { progId: offers[0].pid, schol: offers[0].schol });
    assert.equal(c.tf.part, 'fall'); assert.equal(c.tier, 'college');
    let st;
    for (let y = 1; y <= 4; y++) { st = year(c); c = again(c); if (st === 'offseason') assert.ok(K.stayInSchool(c)); }
    assert.equal(st, 'pro-decision');
    const col = T.tfOvr(c);
    K.turnPro(c);
    for (let y = 0; y < 4; y++) { st = year(c); assert.equal(st, 'next'); }
    const ev = c.tf.events[0];
    for (const h of c.history) { const v = markOf(h.event, h); assert.ok(v == null || (Number.isFinite(v) && v > 0), JSON.stringify(h)); assert.ok(!(h.time && h.mark)); }
    for (const k of BODY4) assert.ok(c.ath.tf[k] > 0 && c.ath.tf[k] < 100);
    for (const k of TECS) assert.ok(c.ath.tf.tec[k] > 0 && c.ath.tf.tec[k] < 100);
    if (process.env.SHOW) console.log(grp, sex, markText(ev, best(c, groupEvents(grp, 'hs', sex)[0], 'hs')), markText(ev, best(c, ev, 'college')), markText(ev, best(c, ev, 'pro')), 'ovr', first, hs, col, T.tfOvr(c), 'offers', offers.length, offers[0].pid, 'pay', c.tf.pay, c.tf.cash, 'trophies', c.trophies.length, 'team', c.trophies.filter((t) => t.team).length);
  }
});

test('a distance career has none of it', () => {
  const c = make('dist');
  assert.ok(!c.grp && !c.tf && !c.ath.tf && !T.isTf(c));
  assert.equal(c.part, 'xc');
  assert.ok(K.migrateCareer(JSON.parse(JSON.stringify(c))));
});

test('moving to another group and back', () => {
  const c = make('spr', { events: [400] });
  year(c);
  const spr = T.tfOvr(c);
  assert.ok(T.canMove(c));
  const list = T.moves(c);
  assert.deepEqual(list.map((m) => m.g).sort(), ['dist', 'jmp', 'mul', 'thr']);
  assert.ok(list.find((m) => m.g === 'thr').level < spr - 5, 'a new event starts low');
  assert.ok(T.moveTo(c, 'jmp'));
  assert.equal(c.grp, 'jmp');
  T.playFall(c, 'lift');
  assert.ok(!T.canMove(c));
  year(c);
  assert.ok(T.moveTo(c, 'dist'));
  assert.ok(!c.grp && c.part === 'xc' && c.sched.length > 5 && c.rivals.length);
  assert.ok(K.migrateCareer(JSON.parse(JSON.stringify(c))));
});

test('a damaged save opens', () => {
  const c = make('thr');
  for (const cut of [{ tf: null }, { tf: {} }, { tf: { events: ['x'], plan: 3, foes: 'no' } }, { sched: [] }, { wi: 99 }]) {
    const x = K.migrateCareer({ ...JSON.parse(JSON.stringify(c)), ...cut });
    assert.ok(T.isTf(x) && x.tf.events.length && x.sched.length);
  }
});

test('a meet is quick: your events and the whole team score', () => {
  const c = make('spr');
  T.playFall(c, 'lift'); T.startPart(c); if (c.tf.part === 'indoor') { c.wi = c.sched.length; T.startPart(c); }
  c.wi = c.sched.findIndex((e) => e.type === 'meet' && e.meet.key === 'tconf');
  const t0 = performance.now();
  T.beginMeet(c); for (let ev = T.nextEvent(c); ev != null; ev = T.nextEvent(c)) T.doEvent(c, ev); T.finishMeet(c);
  assert.ok(performance.now() - t0 < 1500, `${performance.now() - t0} ms`);
  void M; void biggerWins;
});

test('every start there is, alone and with a second group: a year of it, and it reads back the same', () => {
  for (const sex of ['M', 'F']) for (const k of START_KEYS) for (const l of linesOf(k, sex, 'PA')) for (const k2 of [null, ...START_KEYS]) {
    if (k2 && STARTS[k2].grp === STARTS[k].grp) continue;
    const also = k2 ? STARTS[k2].grp : null, evs = [...l.evs, ...(k2 ? linesOf(k2, sex, 'PA')[0].evs : [])].slice(0, 4), base = make('dist', { sex });
    let c = T.begin(base, { grp: STARTS[k].grp, type: l.type, events: evs, also });
    assert.deepEqual(c.tf.events, evs, `${k} ${l.label} and ${k2}`);
    assert.equal(c.tf.also ?? null, also);
    const plans = new Set(), was = T.tfOvr(c);
    T.playFall(c, fallsFor(c.grp, c.sex)[1]); T.startPart(c);
    for (; c.wi < c.sched.length; T.nextWeek(c)) { plans.add(T.weekOf(c)); const m = T.thisMeet(c); T.trainWeekTf(c); if (m) { T.beginMeet(c); for (let ev = T.nextEvent(c); ev != null; ev = T.nextEvent(c)) T.doEvent(c, ev); T.finishMeet(c); } }
    assert.equal(plans.has(also ?? 'none'), !!also, 'some weeks are the second group\'s');
    assert.ok(T.tfOvr(c) >= was);
    c = again(c); assert.equal(c.tf.also ?? null, also); assert.deepEqual(c.tf.events, evs);
    for (const e of evs) assert.match(T.coachWord(c, e), /^About .+ today\. /);
  }
});

test('a second group taken up and dropped, and an event the state does not have', () => {
  const c = make('jmp', { events: [15003, 15004] });
  assert.ok(T.setAlso(c, 'spr')); assert.ok(c.tf.events.some((e) => groupEvents('spr', 'hs', 'M').includes(e)));
  assert.ok(T.setAlso(c, null)); assert.ok(!c.tf.also); assert.deepEqual(c.tf.events, [15003, 15004]);
  assert.ok(!linesOf('thr', 'M', 'TX').some((l) => l.label === 'Javelin'));
  while (!T.thisMeet(c) && T.startPart(c)); c.wi = 1; c.tf.part = 'outdoor';
  assert.ok(!T.setAlso(c, 'spr'), 'not in the season');
});
test('a junior college: two years, then a four-year school, never a year too many', async () => {
  const { programsFor, isJuco, programById } = await import('../js/game/programs.js');
  for (const grp of ['spr', 'thr']) {
    const c = make(grp);
    for (let y = 0; y < 4; y++) year(c);
    assert.equal(c.phase, 'recruit');
    K.goToCollege(c, { progId: programsFor('M', 'juco')[3].id, schol: 'none' });
    assert.equal(year(c), 'offseason');
    K.stayInSchool(c);
    assert.equal(year(c), 'portal');
    assert.ok(c.portal.offers.length >= 3 && c.portal.offers.every((o) => !isJuco(programById(o.pid))));
    K.transferTo(c, c.portal.offers[0].pid);
    assert.ok(!c.phase && c.tier === 'college' && !K.inJuco(c));
    assert.equal(year(c), 'offseason');
    K.stayInSchool(c);
    assert.equal(year(c), 'pro-decision');
  }
});
