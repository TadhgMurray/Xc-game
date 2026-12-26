// Split screen for players on one screen (js/ui/splitScreen.js): which screens start on it, how
// the views are laid out, who each view follows, and that several views of one race share what
// they can without moving the runners faster. Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';

const { splitGrid, viewTarget } = await import('../js/ui/splitScreen.js'), { splitFits } = await import('../js/ui/screenFit.js');
const { buildMpRace, splitOn } = await import('../js/ui/quickMulti.js');
const { localHooks } = await import('../js/ui/multi.js');
const { Scene } = await import('../js/render/scene.js');
const { PixelPeople } = await import('../js/render/pixelPeople.js');

const humans = (n) => [0, 1, 2, 3].slice(0, n).map((i) => ({ pid: 'local' + i, name: ['Jordan Reyes', 'Casey Morgan', 'Riley Shaw', 'Jamie Park'][i], kit: ['red', 'blue', 'gold', 'green'][i], level: 'star', str: 'allround' }));
const race = (n, seed = 77) => buildMpRace({ kind: 'xc', place: 'vcp', div: 'hsB', ev: 0, field: 'dual', weather: 'settled', seed }, humans(n));

test('split screen: on by default on a laptop, a TV or a sideways tablet; not on a phone', () => {
  for (const [w, h] of [[1280, 720], [1366, 650], [1920, 1080], [1024, 700]]) assert.ok(splitFits(w, h), `${w}x${h}`);
  for (const [w, h] of [[390, 664], [664, 390], [844, 390], [932, 430]]) assert.ok(!splitFits(w, h), `${w}x${h}`);
  // a choice once made is kept, whatever the screen
  assert.equal(splitOn({ screen: 'split' }), true);
  assert.equal(splitOn({ screen: 'shared' }), false);
});

test('split screen: two side by side on a wide screen, one above the other in a narrow strip, four in quarters', () => {
  assert.deepEqual(splitGrid(2, 1280, 668), { cols: 2, rows: 1 });
  assert.deepEqual(splitGrid(2, 1920, 1030), { cols: 2, rows: 1 });
  assert.deepEqual(splitGrid(2, 320, 300), { cols: 1, rows: 2 }); // between a sideways phone's two sets of buttons
  assert.deepEqual(splitGrid(2, 1200, 300), { cols: 2, rows: 1 });
  for (const n of [3, 4]) assert.deepEqual(splitGrid(n, 1280, 668), { cols: 2, rows: 2 });
});

test('split screen: a view follows its player, then a friend still running once they are home', () => {
  const R = race(3), L = R.humans.slice().sort((a, b) => a.ath.id.localeCompare(b.ath.id));
  const [A, B, C] = L;
  assert.equal(viewTarget(R, L, A), A);
  A.done = true; A.time = R.t; // just finished: still on them
  assert.equal(viewTarget(R, L, A), A);
  R.t += 5; B.s = 100; C.s = 200;
  assert.equal(viewTarget(R, L, A), C); // the one furthest on
  B.done = C.done = true; B.time = C.time = R.t - 10;
  assert.equal(viewTarget(R, L, A), A); // nobody left running
});

test('split screen: several views of one race move each runner\'s stride once a frame', () => {
  const shared = { tick: 1 }, r = { phase: 0 };
  const views = [{ opts: { shared } }, { opts: { shared } }, { opts: { shared } }];
  for (const v of views) Scene.prototype.stride.call(v, r, 0.5);
  assert.equal(r.phase, 0.5);
  shared.tick++;
  for (const v of views) Scene.prototype.stride.call(v, r, 0.5);
  assert.equal(r.phase, 1);
  // one view on its own (no split screen) moves it every time it's drawn
  Scene.prototype.stride.call({ opts: {} }, r, 0.5);
  assert.equal(r.phase, 1.5);
});

test('split screen: views share the people they bake (at the same fine grid)', () => {
  const shared = { tick: 0 }, art = { width: 200, height: 100 };
  const a = new PixelPeople({ opts: { shared }, fine: 1, art }), b = new PixelPeople({ opts: { shared }, fine: 1, art });
  assert.equal(a.cache, b.cache);
  a.get('k', () => ({ size: 10 }), true);
  assert.ok(b.cache.has('k'));
  assert.equal(a.mem.px, 10);
  const c = new PixelPeople({ opts: { shared }, fine: 2, art }), d = new PixelPeople({ opts: {}, fine: 1, art });
  assert.notEqual(c.cache, a.cache); // another grid: its own
  assert.notEqual(d.cache, a.cache); // not a split screen: its own
});

test('split screen: the hooks draw the views, and the console has no panels of its own', () => {
  const R = race(2), H = localHooks(R, humans(2), { split: true });
  for (const k of ['draw', 'warmUp', 'onView', 'resize']) assert.equal(typeof H[k], 'function', k);
  assert.ok(!/mp-pl/.test(H.consoleHtml()));
  assert.match(H.keysHtml(), /Each view/);
  const S = localHooks(race(2, 78), humans(2));
  assert.equal(S.draw, undefined); // the shared view: runRace draws its one picture
  assert.match(S.consoleHtml(), /mp-pl/);
});
