// The FPS counter's 1% low (js/ui/lows.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Lows } from '../js/ui/lows.js';

/** @param {number[]} ms each frame's length */
const of = (ms) => { const L = new Lows(); let t = 1000; L.add(t); for (const d of ms) L.add((t += d)); return L; };

test('1% low: the slowest hundredth, of the last frames only', () => {
  assert.equal(of(Array(99).fill(16)).low(), null);
  assert.equal(of(Array(300).fill(10)).low(), 100);
  assert.equal(of([...Array(297).fill(10), 50, 50, 50]).low(), 20);
  assert.equal(of([...Array(3).fill(50), ...Array(600).fill(10)]).low(), 100, 'old hitches pass');
  assert.equal(of([...Array(200).fill(10), 5000]).low(), 100, 'a tab come back to is no frame');
  assert.equal(of(Array(200).fill(20)).text(), ' · 1% low 50');
});
