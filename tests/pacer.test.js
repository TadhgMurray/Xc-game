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

/** A machine as well as a screen: every frame takes the page `page` ms and the graphics card `card` ms, and the browser calls
 * again at the first refresh after the page is done and the card at most one frame behind. Each frame's number of refreshes
 * on the screen, when each was drawn, and where the pacer stood.
 * @param {InstanceType<typeof Pacer>} P @param {number} hz @param {number} secs
 * @param {{ page: (t: number) => number, card?: (t: number) => number, jit?: number, from?: number, seed?: number }} o */
function machine(P, hz, secs, { page, card = () => 1, jit = 0.3, from = 5000, seed = 7 }) {
  const rnd = dice(seed), T = 1000 / hz, n = Math.round(secs * hz), at = [], holds = [];
  let free = 0, gpu = 0;
  for (let k = 1; k <= n; k++) {
    if (k * T < free) continue;
    const t = k * T;
    if (!P.due(from + t + (rnd() - 0.5) * 2 * jit)) continue;
    const ms = page(t / 1000); at.push(k); holds.push(P.hold);
    const had = gpu; gpu = Math.max(gpu, t + ms) + card(t / 1000);
    free = Math.max(t + ms, had); // (the one before must be off the card)
    P.done(ms);
  }
  return { at, held: at.slice(1).map((k, i) => k - at[i]), holds, T, end: from + n * T, changes: holds.filter((h, i) => i > 0 && h !== holds[i - 1]).length };
}
/** the frames from second a to second b @param {ReturnType<typeof machine>} m @param {number} a @param {number} b */
const between = (m, a, b) => m.held.filter((_, i) => m.at[i] * m.T >= a * 1000 && m.at[i] * m.T < b * 1000);

for (const name of Object.keys(HOLD)) {
  const hz = +name, h = HOLD[/** @type {keyof typeof HOLD} */ (hz)], T = 1000 / hz;
  test(`a ${hz} Hz screen, a fast machine: every refresh is drawn within 8 s, and it stays so`, () => {
    for (const jit of [0, 0.5, 1]) {
      const m = machine(new Pacer(), hz, 90, { page: () => 0.4 * T, card: () => 0.5 * T, jit });
      assert.ok(odd(between(m, 8, 90), 1) < 0.002, `${(100 * odd(between(m, 8, 90), 1)).toFixed(2)}%`);
      const known = m.holds.slice(40); // (its refresh known by then)
      assert.equal(known.filter((x, i) => i > 0 && x !== known[i - 1]).length, h - 1, 'one step at a time, and no step back');
    }
  });
  test(`a ${hz} Hz screen, a page too slow for every refresh: held for ${h}, and never tried`, () => {
    const m = machine(new Pacer(), hz, 90, { page: () => (h > 1 ? 0.75 * (h - 1) * T : 0.75 * T) });
    assert.ok(odd(between(m, 1, 90), h) < 0.002); assert.equal(m.held.length > 100, true);
    assert.equal(new Set(m.holds.slice(40)).size, 1);
  });
  if (h > 1) test(`a ${hz} Hz screen, a slow graphics card: tried, seen at once, tried again ever more seldom`, () => {
    const m = machine(new Pacer(), hz, 600, { page: () => 0.2 * T, card: () => (h - 0.7) * T });
    const tries = m.holds.filter((x, i) => i > 40 && x < h && m.holds[i - 1] === h).length, up = m.holds.filter((x) => x < h).length / tries;
    assert.ok(tries >= 2 && tries <= 7, `${tries} tries in ten minutes`);
    assert.ok(up < 40, `${up} frames a try`);
    assert.ok(odd(between(m, 60, 600), h) < 0.005, `${(100 * odd(between(m, 60, 600), h)).toFixed(2)}% held for another time`);
  });
}

test('one long frame now and then (rubbish collected) does not stop every refresh being drawn', () => {
  let k = 0;
  const m = machine(new Pacer(), 120, 120, { page: () => (++k % 150 ? 3 : 12) });
  assert.ok(odd(between(m, 10, 120), 1) < 0.02); assert.ok(m.changes <= 2, `${m.changes}`);
});

test('a crowd that comes and goes: down within a fifth of a second, up again after a wait, never to and fro', () => {
  // eight seconds in each half minute the page needs 7 of its 8.3 ms, or the card 12
  for (const what of ['page', 'card']) {
    const crowd = (/** @type {number} */ t) => t % 30 > 20 && t % 30 < 28;
    const m = machine(new Pacer(), 120, 300, { page: (t) => (what === 'page' && crowd(t) ? 7 : 3), card: (t) => (what === 'card' && crowd(t) ? 12 : 2) });
    assert.ok(odd(between(m, 20.2, 28), 2) < 0.01, `${what}: ${(100 * odd(between(m, 20.2, 28), 2)).toFixed(1)}% in the crowd`);
    assert.ok(m.changes <= 20, `${what}: ${m.changes} changes in five minutes`);
    const one = between(m, 0, 300).filter((x) => x === 1).length; assert.ok(one > 300 * 120 * 0.2, `${what}: drawn at every refresh for some of it`);
  }
});

test('motion stays even through a change: no frame is held for more than the slower of the two', () => {
  const m = machine(new Pacer(), 120, 60, { page: (t) => (t > 20 && t < 30 ? 6.9 : 3), jit: 0 });
  assert.ok(m.changes >= 3); assert.ok(Math.max(...m.held.slice(20)) <= 2);
  // 1s and 2s in long runs, never mixed: as many borders between them as there were changes
  const late = m.held.slice(20); assert.ok(late.filter((x, i) => i > 0 && x !== late[i - 1]).length <= m.changes);
});

test('a screen that changes its rate while every refresh is drawn is followed', () => {
  const P = new Pacer(); let from = 5000;
  for (const hz of [120, 60, 144, 90, 240, 120, 30, 165]) {
    const m = machine(P, hz, 40, { page: () => 1.2, card: () => 1, from }); from = m.end;
    const h = HOLD[/** @type {keyof typeof HOLD} */ (hz)], late = between(m, 0.6, 40);
    assert.ok(late.every((x) => x <= h), `${hz} Hz: held ${Math.max(...late)}`); assert.equal(P.hold <= h && P.most === h, true, `${hz} Hz`);
    assert.ok(odd(between(m, 30, 40), 1) < 0.01, `${hz} Hz: every one by the end`);
  }
});

test('the middle one of the last 31 is what sorting them gives', () => {
  const P = new Pacer(), rnd = dice(11), all = [];
  for (let i = 0; i < 400; i++) {
    const g = Math.round(4 + 30 * rnd()); all.push(g); P.add(g); // (whole ms: many the same)
    if (i >= 4) { const v = all.slice(-31).sort((a, b) => a - b); assert.equal(P.T, v[v.length >> 1]); }
  }
});
