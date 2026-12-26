// The view changed by a press in a race: the behind view is shown once its pictures are ready, the side view up meanwhile
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../js/render/scene.js';

/** @param {object} o what the scene has @param {number} needs frames the behind view takes to be ready */
const scene = (o, needs) => {
  const s = Object.create(Scene.prototype), did = { coming: 0, again: 0 };
  Object.assign(s, { view: 'side', turning: 0, race: { t: 60 }, opts: {}, pp: { fresher() {} },
    chase: { ready: true, coming: () => ++did.coming >= needs, notComing: () => { did.again++; } } }, o);
  return { s, did };
};

test('the behind view waits for its pictures, and no longer than it may', () => {
  const { s } = scene({}, 3);
  s.turnTo('chase');
  assert.equal(s.view, 'side'); assert.equal(s.viewNext, 'chase');
  s.turn(); s.turn(); assert.equal(s.view, 'side');
  s.turn(); assert.equal(s.view, 'chase'); assert.equal(s.turning, 0);
  const b = scene({}, Infinity).s; let n = 0;
  b.turnTo('chase');
  while (b.view === 'side' && n < 100) { b.turn(); n++; }
  assert.ok(n <= 12, `${n} frames`);
});

test('pressed again before it is shown, the side view stays', () => {
  const { s } = scene({}, 5);
  s.turnTo('chase'); s.turn();
  s.turnTo(s.viewNext === 'chase' ? 'side' : 'chase');
  assert.equal(s.view, 'side'); assert.equal(s.viewNext, 'side'); assert.equal(s.turning, 0);
});

test('at once before the gun, in a split screen, and to the side view', () => {
  for (const o of [{ race: { t: 0 } }, { opts: { shared: {} } }, { chase: null }]) { const { s } = scene(o, 5); s.turnTo('chase'); assert.equal(s.view, 'chase'); }
  const { s } = scene({ view: 'chase' }, 5); s.turnTo('side'); assert.equal(s.view, 'side');
});
