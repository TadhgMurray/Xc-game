// Save slots: up to five careers and five coaching saves side by side (js/game/slots.js). An old single save becomes
// the first slot as it is; a new career never writes over another; Continue goes to the one played last; deleting one
// leaves the rest. Imported by sim.test.js; also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const M = await import('../js/game/manager.js');
const SL = await import('../js/game/slots.js');
const { store } = await import('../js/util.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

const mine = (k) => /^harrier\.(career|dynasty)(\.|$)/.test(k);
/** a storage of its own for each test (other tests swap theirs in and out) */
const fresh = () => ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
let LS = fresh();
/** run `fn` with an empty storage of its own, and put the one that was there back after */
async function clean(fn) {
  const was = globalThis.localStorage;
  globalThis.localStorage = LS = fresh();
  try { await fn(); } finally { globalThis.localStorage = was; }
}
const career = (first, seed) => K.newCareer({ first, last: 'Slot', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed });
const dynasty = (coach, tier = 'hs') => M.newDynasty({ tier, sex: 'M', region: 'Northeast', team: tier === 'hs' ? HS_TEAMS.Northeast[0] : COLLEGES[0], build: 'contender', coach });
const raw = (k) => LS.getItem(k);
const waiting = (key) => Object.keys(LS.s).filter((k) => k.startsWith(`${key}.slot.`));

test('slots: an old single career becomes slot 1, as it was', () => clean(() => {
  const c = career('Old', 11);
  // as the version before slots left it: the career under its key, no slot in it, no index
  const old = JSON.parse(raw('harrier.career')); delete old.slot;
  for (const k of Object.keys(LS.s).filter(mine)) LS.removeItem(k);
  const text = JSON.stringify(old);
  LS.setItem('harrier.career', text);
  const list = K.careerSlots.list();
  assert.equal(list.length, 1, 'one slot');
  assert.equal(list[0].name, 'Old Slot');
  assert.match(list[0].line, /\S/, 'its school');
  assert.match(list[0].more ?? '', /Freshman, season 1/);
  assert.equal(K.careerSlots.activeId(), list[0].id, 'and it is the one being played');
  assert.equal(raw('harrier.career'), text, 'the save itself untouched');
  const back = K.loadCareer();
  assert.equal(back.seed, c.seed); assert.equal(back.slot, list[0].id);
  assert.equal(back.history.length, c.history.length);
  // played on: saved back into the same slot, no second one
  assert.ok(K.saveCareer(back));
  assert.equal(K.careerSlots.list().length, 1);
  assert.deepEqual(waiting('harrier.career'), []);
}));

test('slots: an old single coaching save becomes slot 1, as it was', () => clean(() => {
  dynasty('Coach Old');
  const old = JSON.parse(raw('harrier.dynasty')); delete old.slot;
  for (const k of Object.keys(LS.s).filter(mine)) LS.removeItem(k);
  LS.setItem('harrier.dynasty', JSON.stringify(old));
  assert.ok(SL.hasSave('harrier.dynasty'), 'the menu sees it before anything has read it');
  const d = M.loadDynasty();
  assert.equal(d.coach, 'Coach Old');
  const list = M.dynastySlots.list();
  assert.equal(list.length, 1); assert.equal(d.slot, list[0].id);
  assert.match(list[0].line, /High school boys/); assert.match(list[0].more ?? '', /Coach Old, season 1/);
  M.saveDynasty(d);
  assert.equal(M.dynastySlots.list().length, 1, 'saving it again adds no slot');
}));

test('slots: a new career never writes over another; each saves to its own slot', () => clean(() => {
  const a = career('Ann', 21);
  const aText = raw('harrier.career');
  const b = career('Bo', 22);
  assert.notEqual(a.slot, b.slot);
  assert.equal(K.careerSlots.activeId(), b.slot, 'the new one is being played');
  assert.equal(raw(SL.slotKey('harrier.career', a.slot)), aText, 'the first waits, as it was');
  assert.equal(K.loadCareer().ath.first, 'Bo');
  // three, then switch about
  const c = career('Cy', 23);
  assert.deepEqual(K.careerSlots.list().map((s) => s.name), ['Cy Slot', 'Bo Slot', 'Ann Slot']);
  assert.ok(K.careerSlots.activate(a.slot));
  const a2 = K.loadCareer();
  assert.equal(a2.ath.first, 'Ann'); assert.equal(a2.slot, a.slot);
  assert.equal(JSON.parse(raw(SL.slotKey('harrier.career', c.slot))).ath.first, 'Cy', 'Cy moved aside to wait');
  assert.equal(raw(SL.slotKey('harrier.career', a.slot)), null, 'no second copy of Ann');
  a2.ath.first = 'Anna'; K.saveCareer(a2);
  assert.equal(K.loadCareer().ath.first, 'Anna');
  assert.equal(K.careerSlots.list().find((s) => s.id === a.slot)?.name, 'Anna Slot', 'the card follows the save');
  // a career loaded before another was picked saves where it now waits, not over the one being played
  b.ath.first = 'Bob'; K.saveCareer(b);
  assert.equal(K.loadCareer().ath.first, 'Anna');
  assert.equal(JSON.parse(raw(SL.slotKey('harrier.career', b.slot))).ath.first, 'Bob');
  assert.equal(K.careerSlots.list().length, 3);
}));

test('slots: Continue goes to the one played last', () => clean(() => {
  const a = career('Ann', 31), b = career('Bo', 32);
  const t = Date.now;
  try {
    let now = 1e12; Date.now = () => (now += 1000);
    assert.equal(K.careerSlots.latest()?.id, b.slot);
    assert.ok(K.careerSlots.activate(a.slot)); K.saveCareer(K.loadCareer());
    assert.equal(K.careerSlots.latest()?.id, a.slot, 'played Ann: Ann is last');
    assert.ok(K.careerSlots.activate(b.slot));
    assert.equal(K.careerSlots.latest()?.id, b.slot, 'picking Bo counts as playing him');
    // with the one being played deleted, Continue brings the other in
    K.deleteCareer();
    assert.equal(raw('harrier.career'), null);
    const last = K.careerSlots.latest();
    assert.equal(last?.id, a.slot);
    assert.ok(K.careerSlots.activate(last.id));
    assert.equal(K.loadCareer().ath.first, 'Ann');
  } finally { Date.now = t; }
}));

test('slots: deleting one slot leaves the others', () => clean(() => {
  const a = career('Ann', 41), b = career('Bo', 42), c = career('Cy', 43);
  K.deleteCareer(a.slot); // (waiting)
  assert.deepEqual(K.careerSlots.list().map((s) => s.name).sort(), ['Bo Slot', 'Cy Slot']);
  assert.equal(raw(SL.slotKey('harrier.career', a.slot)), null);
  assert.equal(K.loadCareer().ath.first, 'Cy', 'the one being played is still there');
  K.deleteCareer(c.slot); // (being played: Abandon career)
  assert.equal(raw('harrier.career'), null);
  assert.deepEqual(K.careerSlots.list().map((s) => s.id), [b.slot]);
  assert.equal(JSON.parse(raw(SL.slotKey('harrier.career', b.slot))).ath.first, 'Bo', 'Bo untouched');
  // a career over and deleted (the summary), then "Start a new career": a new slot, Bo still there
  const d = career('Di', 44);
  assert.deepEqual(K.careerSlots.list().map((s) => s.name).sort(), ['Bo Slot', 'Di Slot']);
  assert.notEqual(d.slot, b.slot);
}));

test('slots: coaching saves the same way', () => clean(() => {
  const a = dynasty('Coach A'), b = dynasty('Coach B', 'college');
  assert.equal(M.dynastySlots.list().length, 2);
  assert.equal(M.loadDynasty().coach, 'Coach B');
  assert.ok(M.dynastySlots.activate(a.slot));
  assert.equal(M.loadDynasty().coach, 'Coach A');
  assert.equal(M.dynastySlots.latest()?.id, a.slot);
  M.deleteDynasty(); // Retire from coaching: this programme only
  assert.deepEqual(M.dynastySlots.list().map((s) => s.id), [b.slot]);
  assert.ok(M.dynastySlots.activate(b.slot));
  assert.equal(M.loadDynasty().coach, 'Coach B');
  // and careers are their own: none of this touched them
  assert.deepEqual(K.careerSlots.list(), []);
}));

test('slots: a browser out of room keeps both saves where they were', () => clean(() => {
  const a = career('Ann', 51), b = career('Bo', 52);
  const before = { main: raw('harrier.career'), a: raw(SL.slotKey('harrier.career', a.slot)) };
  const set = LS.setItem;
  let fails = 0;
  try {
    // the browser refuses any write to the key being played
    LS.setItem = function (k, v) { if (k === 'harrier.career') { fails++; const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return set.call(this, k, v); };
    assert.equal(K.careerSlots.activate(a.slot), false);
    assert.ok(fails > 0);
    assert.equal(raw('harrier.career'), before.main, 'Bo still being played');
    assert.equal(raw(SL.slotKey('harrier.career', a.slot)), before.a, 'Ann still waiting');
    assert.equal(raw(SL.slotKey('harrier.career', b.slot)), null, 'no stray copy of Bo');
    assert.equal(K.careerSlots.activeId(), b.slot);
    // a new career that won't fit: nothing lost, no empty slot
    assert.equal(K.saveCareer(career('Cy', 53)), false);
    assert.deepEqual(K.careerSlots.list().map((s) => s.name).sort(), ['Ann Slot', 'Bo Slot']);
  } finally { LS.setItem = set; }
  // (Bo moved aside for Cy, who didn't fit: Continue brings him back)
  const last = K.careerSlots.latest();
  assert.ok(K.careerSlots.activate(last.id));
  assert.ok(['Ann', 'Bo'].includes(K.loadCareer().ath.first));
  assert.equal(K.careerSlots.list().length, 2);
}));

test('slots: another tab holding the key: nothing moves', () => clean(() => {
  const a = career('Ann', 61); career('Bo', 62);
  store.frozen.add('harrier.career');
  try {
    assert.equal(K.careerSlots.activate(a.slot), false);
    assert.equal(K.saveCareer(career('Cy', 63)), false);
    assert.equal(K.loadCareer().ath.first, 'Bo');
    assert.equal(K.careerSlots.list().length, 2);
  } finally { store.frozen.delete('harrier.career'); }
}));

test('slots: a waiting save the index lost is found again; a damaged one still gets a card', () => clean(() => {
  const a = career('Ann', 71); career('Bo', 72);
  LS.removeItem(SL.indexKey('harrier.career'));
  // (the test storage can't list its keys, as a browser's can: the lost slot is listed by hand)
  const k = SL.slotKey('harrier.career', a.slot), text = raw(k);
  const keys = Object.keys(LS.s);
  Object.defineProperty(LS, 'length', { configurable: true, get: () => Object.keys(LS.s).length });
  LS.key = (i) => Object.keys(LS.s)[i] ?? null;
  try {
    const list = K.careerSlots.list();
    assert.deepEqual(list.map((s) => s.name).sort(), ['Ann Slot', 'Bo Slot']);
    assert.equal(raw(k), text);
    LS.setItem(SL.slotKey('harrier.career', 'zz9'), '{not json');
    const bad = K.careerSlots.list().find((s) => s.id === 'zz9');
    assert.match(bad?.name ?? '', /won't open/);
    K.deleteCareer('zz9');
    assert.equal(raw(SL.slotKey('harrier.career', 'zz9')), null);
  } finally { delete LS.length; delete LS.key; }
  assert.ok(keys.length);
}));

test('slots: the cross-tab check covers the slot keys', () => {
  for (const k of ['harrier.career.slots', 'harrier.career.slot.abc12', 'harrier.dynasty.slots', 'harrier.dynasty.slot.x1']) assert.ok(SL.isSlotKey(k), k);
  for (const k of ['harrier.career', 'harrier.careerx', 'harrier.records', 'harrier.coach']) assert.ok(!SL.isSlotKey(k), k);
});

test('slots: a typical save is small enough for five of each', () => clean(() => {
  const c = career('Size', 81);
  // a season of a career is about 40 KB saved (measured: 39 KB after one, 52 after two, 67 after three); a new one is less
  assert.ok(raw('harrier.career').length < 60e3, `new career ${raw('harrier.career').length}`);
  assert.equal(SL.MAX_SLOTS, 5);
  assert.ok(c.slot);
}));
