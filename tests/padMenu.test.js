// Which button the stick goes to from the one it's on (js/ui/padMenu.js).
import test from 'node:test';
import assert from 'node:assert/strict';

const { nearest } = await import('../js/ui/padMenu.js');
const box = (left, top, w = 80, h = 40) => ({ left, right: left + w, top, bottom: top + h });

test('pad: along a row, then down to the one below', () => {
  const row = [box(0, 0), box(100, 0), box(200, 0)], under = [box(0, 60, 280), box(100, 120)];
  const all = [...row, ...under];
  assert.equal(nearest(row[0], all, 'right'), 1);
  assert.equal(nearest(row[2], all, 'left'), 1);
  assert.equal(nearest(row[1], all, 'down'), 3);
  assert.equal(nearest(under[0], all, 'down'), 4);
  assert.equal(nearest(under[1], all, 'up'), 3);
});

test('pad: left and right keep to the row first, then to whatever is off it', () => {
  const all = [box(0, 0), box(100, 200), box(600, 0)];
  assert.equal(nearest(all[0], all, 'right'), 2);
  assert.equal(nearest(all[0], all.slice(0, 2), 'right'), 1);
  assert.equal(nearest(all[0], all, 'left'), -1);
  assert.equal(nearest(all[0], all, 'up'), -1);
  assert.equal(nearest(all[0], all, 'down'), 1);
});

test('pad: straight below beats nearer but well to the side', () => {
  const from = box(0, 0), all = [box(400, 60), box(0, 110)];
  assert.equal(nearest(from, all, 'down'), 1);
});

const { Seat, padState } = await import('../js/ui/padRace.js');
const pad = (/** @type {number[]} */ down, x = 0) => padState([/** @type {any} */ ({ buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i) })), axes: [x, 0] })]);

test('pad: in the race a button is one press, and one held as a card goes away is none', () => {
  /** @type {string[]} */ const did = [];
  const say = (/** @type {string} */ k) => (/** @type {any} */ v) => { did.push(v === undefined ? k : `${k} ${v}`); };
  const c = { effort: say('effort'), steer: say('steer'), surge: say('surge'), follow: say('follow'), auto: say('auto'), jump: say('jump'), call: say('call') };
  globalThis.document ??= /** @type {any} */ ({ documentElement: { classList: { add() {} } } });
  const s = new Seat(), go = (/** @type {number[]} */ down, on = true, x = 0) => { did.length = 0; s.step(c, pad(down, x), 0.02, on); return did.join(', '); };
  assert.equal(go([0], false), '');
  assert.equal(go([0]), '');
  assert.equal(go([]), 'surge false');
  assert.equal(go([0]), 'surge true');
  assert.equal(go([0, 2]), 'follow');
  assert.equal(go([2]), 'surge false');
  assert.equal(go([], true, 1), 'steer 1');
  assert.equal(go([], true, 1), '');
  assert.equal(go([], false, 1), 'steer 0');
  assert.equal(go([]), '');
});
