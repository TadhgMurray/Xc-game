// Which refreshes are drawn (js/ui/pacer.js), on every screen there is. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { Pacer } = await import('../js/ui/pacer.js');

/** the same chances every time @param {number} a */
const dice = (a) => () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
/** the refreshes a second drawn on each screen, held for */
const HOLD = { 30: 1, 60: 1, 75: 1, 90: 1, 100: 1, 120: 2, 144: 2, 165: 2, 240: 3 };

/** A screen, on the pacer's clock: seconds of it, and which refreshes were drawn. work: ms a drawn frame keeps the page.
 * @param {InstanceType<typeof Pacer>} P @param {number} from ms @param {number} hz @param {number} secs
 * @param {{ jit?: number, miss?: number, work?: () => number, seed?: number }} [o] */
function screen(P, from, hz, secs, { jit = 0, miss = 0, work = () => 0, seed = 7 } = {}) {
  const rnd = dice(seed), T = 1000 / hz, n = Math.round(secs * hz), drawn = [];
  let calls = 0, free = 0;
  for (let k = 1; k <= n; k++) {
    if (k * T < free || rnd() < miss) continue;
    calls++;
    if (P.due(from + k * T + (rnd() - 0.5) * 2 * jit)) { drawn.push(k); free = k * T + work(); }
  }
  const held = drawn.slice(1).map((k, i) => k - drawn[i]);
  return { drawn, held, calls, end: from + n * T, rate: drawn.length / secs };
}
/** the share of frames held for another time than the usual @param {number[]} held @param {number} h */
const odd = (held, h) => held.filter((x) => x !== h).length / held.length;

for (const [name, h] of Object.entries(HOLD)) {
  const hz = +name;
  test(`a ${hz} Hz screen: a frame is held for ${h === 1 ? 'one refresh' : `${h} refreshes`}, jitter or not`, () => {
    for (const jit of [0, 0.5, 1]) for (const seed of [7, 8, 9]) {
      const P = new Pacer(), s = screen(P, 5000, hz, 60, { jit, seed }), late = s.held.slice(20);
      assert.ok(odd(late, h) < 0.002, `jitter ${jit}: ${(100 * odd(late, h)).toFixed(2)}% held for another time`);
      assert.equal(P.hold, h); assert.ok(Math.abs(1000 / P.T - hz) < hz * 0.1, `${1000 / P.T} Hz seen`);
      assert.equal(P.passed, s.calls - s.drawn.length);
    }
  });
  test(`2% of refreshes missed on a ${hz} Hz screen: no more upset than they make themselves`, () => {
    const P = new Pacer(), s = screen(P, 5000, hz, 60, { jit: 0.5, miss: 0.02 });
    assert.ok(odd(s.held.slice(20), h) < 0.045, `${(100 * odd(s.held, h)).toFixed(1)}%`); assert.equal(P.hold, h);
  });
}

test('30 Hz (a phone saving power): nothing is passed over, from the first call on', () => {
  for (const jit of [0, 1, 4]) { const P = new Pacer(); screen(P, 0, 30, 60, { jit }); assert.equal(P.passed, 0); }
});

test('before the refresh is known, frames are 10 ms apart at least, as they were', () => {
  const P = new Pacer(), s = screen(P, 5000, 120, 0.1);
  assert.equal(P.due(9000), true); assert.deepEqual([...new Set(s.held)], [2]);
});

test('a screen that changes its rate is followed within half a second', () => {
  const rates = [60, 120, 100, 240, 90, 144, 30, 165, 75, 120, 60, 240, 100];
  const P = new Pacer(); let t = 5000;
  for (const hz of rates) {
    const s = screen(P, t, hz, 4, { jit: 0.5 }), h = HOLD[/** @type {keyof typeof HOLD} */ (hz)], late = s.drawn.findIndex((k) => k > hz / 2);
    assert.ok(odd(s.held.slice(late), h) < 0.01, `to ${hz} Hz: ${(100 * odd(s.held.slice(late), h)).toFixed(1)}% held for another time`);
    assert.ok(Math.max(...s.held) <= Math.max(h, 2) + 1, `to ${hz} Hz: never held long`);
    t = s.end;
  }
});

test('a rate that keeps moving (variable refresh) never stops the picture', () => {
  const P = new Pacer(), rnd = dice(3); let t = 0, last = 0;
  for (let k = 0; k < 20000; k++) {
    const T = 1000 / (94 + 50 * Math.sin(k / 300)) + (rnd() - 0.5); // 44 to 144 a second
    t += T;
    if (P.due(t)) { assert.ok(t - last < Math.max(22, 2.1 * T), `${t - last} ms at ${1000 / T} Hz`); last = t; }
  }
});

test('a tab come back to draws at once and keeps what it knew', () => {
  const P = new Pacer(), s = screen(P, 0, 120, 5, { jit: 0.5 }), T = P.T;
  assert.equal(P.due(s.end + 60000), true); assert.equal(P.T, T); assert.equal(P.hold, 2);
  assert.ok(odd(screen(P, s.end + 60000, 120, 5, { jit: 0.5 }).held, 2) < 0.01);
});

test('frames near the time of a refresh are not taken for a slower screen', () => {
  // 5 to 11 ms of drawing on faster screens: a drawn frame that ends late must not make the next come early
  for (const hz of [120, 144, 165]) {
    const rnd = dice(5), P = new Pacer(), s = screen(P, 5000, hz, 60, { jit: 0.3, work: () => 5 + 6 * rnd() });
    assert.ok(odd(s.held.slice(20), 2) < 0.01, `${hz} Hz: ${(100 * odd(s.held.slice(20), 2)).toFixed(1)}%`);
  }
  const rnd = dice(5), P = new Pacer(), s = screen(P, 5000, 240, 60, { jit: 0.3, work: () => 3 + 6 * rnd() });
  assert.ok(odd(s.held.slice(20), 3) < 0.01, '240 Hz');
});

test('the middle one of the last 31 is what sorting them gives', () => {
  const P = new Pacer(), rnd = dice(11), all = [];
  for (let i = 0; i < 400; i++) {
    const g = Math.round(4 + 30 * rnd()); all.push(g); P.add(g); // (whole ms: many the same)
    if (i >= 4) { const v = all.slice(-31).sort((a, b) => a - b); assert.equal(P.T, v[v.length >> 1]); }
  }
});
