// The race's HUD writes its words ten times a second and draws a panel a frame (raceScreen.js hudTurn). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pressed } from '../js/ui/raceStatus.js';

const { RaceView } = await import('../js/ui/raceScreen.js');
const turn = /** @type {any} */ (RaceView).prototype.hudTurn;

function screen() {
  const P = { ctrl: { follow: false, auto: false, surge: false }, done: false };
  /** @type {number[]} */ const drawn = [];
  const S = { P, state: { boardT: 0, panel: 0, wordT: 0, pressed: -1 }, wordsOf: null, drawn, panels: (/** @type {any} */ _f, /** @type {number} */ k) => { drawn.push(k); } };
  return { S, P, frame: (dt = 1 / 60) => { const n = drawn.length, words = turn.call(S, dt, P); return { words, panels: drawn.length - n }; } };
}

test('the words come ten times a second, every panel four, and no frame has two panels', () => {
  const { S, frame } = screen();
  let words = 0, both = 0, n = 0;
  frame();
  for (; n < 240; n++) { const f = frame(); if (f.words) words++; assert.ok(f.panels <= 1); if (f.words && f.panels) both++; }
  assert.ok(words >= 28 && words <= 41, `${words} in 4 s`);
  assert.equal(both, 0);
  for (const k of [0, 1, 2, 3]) assert.ok(S.drawn.filter((x) => x === k).length >= 14, `panel ${k}`);
});

test('at 20 frames a second none waits long for its turn', () => {
  const { frame } = screen();
  let gap = 0, most = 0;
  for (let i = 0; i < 200; i++) { gap = frame(0.05).words ? 0 : gap + 1; most = Math.max(most, gap); }
  assert.ok(most <= 4, `${most} frames without`);
});

test('a press is written in the same frame', () => {
  const { P, frame } = screen();
  frame();
  assert.equal(frame().words, false);
  P.ctrl.surge = true;
  assert.equal(frame().words, true);
  assert.equal(frame().words, false);
  const a = pressed(/** @type {any} */ (P)); P.ctrl.follow = true;
  assert.notEqual(pressed(/** @type {any} */ (P)), a);
});
