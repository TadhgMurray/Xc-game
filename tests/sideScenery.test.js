// The cross country side view's scenery: what the sky is doing, where the race-day furniture
// and the crowd go along the course, and that none of it changes from frame to frame.
// Imported by sim.test.js. Only the parts that don't need a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { skyKind, sideFurniture, sideCrowd } = await import('../js/render/sideScenery.js');

// just enough of a Scene for the placement code: a flat 5 km course 8 m wide
function fakeScene({ D = 5000, us = false, crowd = 3, runners = [] } = {}) {
  const grade = new Float32Array(D + 1);
  return {
    course: { name: 'Test Park', weather: 'overcast' },
    theme: { crowd },
    topDepth: 11.6,
    track: { D, grade, terr: new Array(D + 1).fill('grass'), idx: (s) => Math.round(s), lapPos: (s) => s, ownPos: (s) => s, placeOf: (m) => m, widthAt: () => 8 },
    race: { runners },
    side: { us, teams: [{ colors: ['#123456', '#ffffff'] }] },
    inWoods: () => false,
    onBridge: () => false,
    vd: (s, l) => l,
  };
}

test('side view: the sky follows the forecast, else the course', () => {
  const sc = (fc, weather = 'clear') => ({ race: { weather: fc ? { fc } : null }, course: { weather } });
  assert.equal(skyKind(sc({ sky: 'fog', rain0: 0 })), 'fog');
  assert.equal(skyKind(sc({ sky: 'overcast', rain0: 0.4 })), 'rain');
  assert.equal(skyKind(sc({ sky: 'clear', rain0: 0 })), 'clear');
  assert.equal(skyKind(sc({ sky: 'overcast', rain0: 0 })), 'overcast');
  assert.equal(skyKind(sc(null, 'drizzle')), 'rain');
  assert.equal(skyKind(sc(null, 'clear')), 'clear');
  assert.equal(skyKind(sc(null, 'cloudy')), 'overcast');
});

test('side view: distance boards in miles in the US, kilometers elsewhere; banners only near the start and finish', () => {
  const items = (sc, s0, s1) => { const a = []; sideFurniture(sc, s0, s1, a); return a; };
  const km = items(fakeScene(), 990, 1010).filter((i) => i.type === 'board');
  assert.deepEqual(km.map((i) => i.label), ['1 KM']);
  const mi = items(fakeScene({ us: true }), 1600, 1620).filter((i) => i.type === 'board');
  assert.deepEqual(mi.map((i) => i.label), ['1 MI']);
  assert.equal(items(fakeScene({ us: true }), 990, 1010).filter((i) => i.type === 'board').length, 0);
  const sc = fakeScene();
  assert.ok(items(sc, 4850, 4990).some((i) => i.type === 'banner'), 'banners in the finish straight');
  assert.ok(items(sc, 0, 60).some((i) => i.type === 'starter' || i.type === 'banner'));
  assert.equal(items(sc, 2000, 2400).filter((i) => i.type === 'banner').length, 0, 'no banners mid-course');
  for (const b of items(sc, 4700, 5000).filter((i) => i.type === 'banner')) assert.ok(['TEST PARK', 'CROSS COUNTRY'].includes(b.text));
});

test('side view: the crowd is deeper at the finish than mid-course, and the same every frame', () => {
  const crowd = (sc, s0, s1) => { const a = []; sideCrowd(sc, s0, s1, a); return a; };
  const sc = fakeScene();
  const mid = crowd(sc, 2400, 2500), fin = crowd(sc, 4880, 4980);
  assert.ok(fin.length > mid.length * 2, `finish ${fin.length} vs mid ${mid.length}`);
  assert.ok(Math.max(...fin.map((f) => f.d)) > Math.max(...mid.map((f) => f.d)), 'more rows deep at the finish');
  // all behind the far tape
  for (const f of [...mid, ...fin]) assert.ok(f.d > 8);
  // seeded from the position: the same people in the same places each frame
  const again = crowd(sc, 4880, 4980);
  assert.deepEqual(again.map((f) => [f.s, f.d, f.pi, f.mode]), fin.map((f) => [f.s, f.d, f.pi, f.mode]));
  // and they cheer when the runners come past
  const near = crowd(fakeScene({ runners: [{ s: 4930, done: false }] }), 4880, 4980);
  const cheering = (a) => a.filter((f) => f.mode === 'cheer' || f.mode === 'clap').length;
  assert.ok(cheering(near) > cheering(fin));
});

test('side view: no randomness that changes from frame to frame', () => {
  for (const f of ['sideScenery', 'sideSky', 'sideCamp', 'sideCourse', 'sideCrowd']) {
    const src = readFileSync(new URL(`../js/render/${f}.js`, import.meta.url), 'utf8');
    assert.ok(!/Math\.random/.test(src), f);
  }
});
