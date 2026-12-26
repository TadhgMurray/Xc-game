// A word in the finish chute (js/game/chute.js): only close finishes with a rival, only now and then, and remembered.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= /** @type {any} */ ({ s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } });
const K = await import('../js/game/career.js');
const RV = await import('../js/game/rivals.js');
const C = await import('../js/game/chute.js');
const { HS_TEAMS } = await import('../js/data/names.js');
const make = () => K.newCareer({ first: 'Test', last: 'Runner', sex: 'F', region: 'Northeast', school: HS_TEAMS.Northeast[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: 4 });
/** a race with you and rival i, d seconds apart @param {any} c @param {number} d @param {number} [i] */
const race = (c, d, i = 0) => /** @type {any} */ ({ course: {}, teamScores: () => [], runners: [{ ath: { ...c.ath, id: 'me' }, time: 1100, place: d > 0 ? 4 : 5 },
  { ath: c.rivals[i].ath, time: 1100 + d, place: d > 0 ? 5 : 4 }, { ath: { id: 'x', first: 'A', last: 'B' }, time: 1100.1, place: 9 }] });
const meet = (/** @type {number} */ k) => /** @type {any} */ ({ key: 'm' + k, name: 'Meet ' + k });

test('chute: only beside a rival, and then only now and then', () => {
  const c = make();
  let n = 0;
  for (let k = 0; k < 200; k++) {
    assert.equal(C.chuteOf(c, race(c, 3), meet(k), k), null, 'not close');
    const far = race(c, 1); far.runners.splice(1, 1); assert.equal(C.chuteOf(c, far, meet(k), k), null, 'not a rival');
    const x = C.chuteOf(c, race(c, k % 2 ? 1 : -1), meet(k), k);
    if (!x) continue;
    n++; assert.equal(x.won, !!(k % 2)); assert.deepEqual(x.say.map((o) => o.k), ['kind', 'bold', 'none']);
    assert.deepEqual(C.chuteOf(c, race(c, k % 2 ? 1 : -1), meet(k), k), x, 'the same if asked again');
  }
  assert.ok(n > 60 && n < 140, `${n} of 200`);
});

test('chute: nothing said twice in a season, and never two weeks running', () => {
  const c = make(), said = [];
  for (let k = 0; k < 200 && said.length < 9; k++) {
    const x = C.chuteOf(c, race(c, 1), meet(k), k);
    if (!x) continue;
    assert.ok(C.speak(c, x, said.length % 2 ? 'bold' : 'kind')); said.push(c.h2h[x.id].said.t);
    assert.equal(C.chuteOf(c, race(c, 1), meet(k + 1), k + 1), null);
  }
  assert.equal(said.length, 9); assert.equal(new Set(said).size, 9);
});

test('chute: it comes back on the start sheet once, survives a save, and old saves have none', () => {
  const c = make(), r = race(c, 1);
  assert.equal(RV.tagRace(c, race(c, 1)).watch[0].said, '');
  let k = 0, x = null; while (!(x = C.chuteOf(c, r, meet(k), k))) k++;
  C.speak(c, x, 'bold');
  K.saveCareer(c); const back = K.loadCareer(), h = back.h2h[x.id];
  assert.deepEqual(h.said, c.h2h[x.id].said); assert.deepEqual(back.chute, c.chute);
  const t = RV.tagRace(back, race(back, 1)).watch[0].said;
  assert.ok(t.includes(h.said.t), t); assert.ok(!/HE|NAME|undefined/.test(t), t);
  RV.afterRace(back, race(back, 1), meet(99));
  assert.equal(back.h2h[x.id].said, undefined, 'answered');
  for (const tone of ['kind', 'bold', 'none']) for (let s = 0; s < 9; s++) assert.ok(!/HE|NAME|undefined/.test(C.saidText({ sex: 'M' }, 'r', { k: tone, t: 'Hi.', s })));
});
