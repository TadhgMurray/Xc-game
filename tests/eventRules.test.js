// Who holds the sprints, hurdles, jumps, throws and multis, and by which rules (js/data/eventRules.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { programOf, rulesOf, isHeld, programSource, SOURCES, firstHeight, nextHeight, partRules } from '../js/data/eventRules.js';
import * as E from '../js/data/events.js';
import { mmOf, feetText } from '../js/data/marks.js';
import { REGION_STATES } from '../js/game/regions.js';

const states = Object.values(REGION_STATES).flat().map((s) => s[0]);

test('every state of the game has an outdoor program, with the page it was read on', () => {
  for (const state of states) for (const sex of ['M', 'F']) {
    const w = { tier: 'hs', state, sex }, p = programOf(w);
    assert.ok(p.length >= 9, `${state}: ${p}`);
    const src = programSource(w);
    assert.ok(src && SOURCES[src], `${state} has no source`);
    assert.equal(new Set(p.map(String)).size, p.length);
  }
});
test('the states differ as their pages do', () => {
  /** @param {string} state @param {number|string} ev @param {string} [sex] */
  const has = (state, ev, sex = 'M') => isHeld(ev, { tier: 'hs', state, sex });
  assert.ok(has('OR', E.JT) && !has('CA', E.JT) && !has('TX', E.JT));
  assert.ok(has('NJ', E.H400) && !has('NJ', E.H300) && has('OH', E.H300));
  assert.ok(!has('IA', E.PV) && !has('IA', E.TJ) && !has('AK', E.PV));
  assert.ok(has('WA', '4x200', 'F') && !has('WA', '4x200'));
  assert.ok(has('TN', E.DEC) && has('TN', E.PENO, 'F') && !has('TN', E.PENO));
  assert.ok(!has('MA', E.HT) && has('IA', 'smr') && !has('OR', 'smr'));
});
test('an indoor meet whose page was not read holds none of these', () => {
  assert.deepEqual(programOf({ tier: 'hs', state: 'PA', indoor: true, sex: 'M' }), []);
  assert.equal(programSource({ tier: 'hs', state: 'PA', indoor: true, sex: 'M' }), null);
  assert.ok(isHeld(E.WT, { tier: 'hs', state: 'MI', indoor: true, sex: 'F' }));
});
test('every event held has its rules in full', () => {
  for (const tier of ['hs', 'college', 'pro']) for (const indoor of [false, true]) for (const sex of ['M', 'F']) {
    for (const state of tier === 'hs' ? [null, ...states] : [null]) for (const ev of programOf({ tier, state, indoor, sex })) {
      const w = { tier, state, indoor, sex }, r = rulesOf(ev, w), k = E.kindOf(ev), at = `${tier} ${state} ${sex} ${ev}`;
      assert.ok(r, at);
      assert.ok(r.src.every((x) => SOURCES[x]), at);
      if (k === 'hurdles') {
        assert.ok(r.hurdles && r.hurdles.height > 700, at);
        const h = r.hurdles, m = h.first + h.gap * (h.n - 1) + h.last;
        assert.ok(Math.abs(m - E.evMeters(ev)) < 0.011, `${at}: the hurdles add up to ${m} m`);
      }
      if (k === 'throw') assert.ok((r.grams ?? 0) > 0, at);
      if (k === 'multi') for (const p of (r.parts ?? []).flat()) assert.ok(partRules(p, w), at);
      if (k === 'multi') assert.equal((r.parts ?? []).flat().length, { [E.DEC]: 10, [E.HEP]: 7, [E.HEPI]: 7, [E.PEN]: 5, [E.PENO]: 5 }[Number(ev)]);
    }
  }
});
test('the bar starts under the sixth entry and goes up as it should', () => {
  const hs = { tier: 'hs', state: 'KS', sex: 'M' };
  const marks = [mmOf(6, 8), mmOf(6, 6), mmOf(6, 6), mmOf(6, 4), mmOf(6, 4), mmOf(6, 4), mmOf(6, 2), mmOf(6)];
  let h = firstHeight(E.HJ, hs, marks);
  assert.equal(feetText(h), '6\' 0"');
  h = nextHeight(E.HJ, hs, h, 8); assert.equal(feetText(h), '6\' 2"');
  h = nextHeight(E.HJ, hs, h, 3); assert.equal(feetText(h), '6\' 3"');
  assert.equal(nextHeight(E.PV, { tier: 'pro', sex: 'M' }, 5800, 3), 5850);
});
test('events by group', () => {
  assert.deepEqual([800, '4x400', 100, E.H300, '4x100', E.PV, E.TJ, E.JT, E.DEC].map(E.groupOf),
      ['dist', 'dist', 'spr', 'spr', 'spr', 'jmp', 'jmp', 'thr', 'mul']);
});
