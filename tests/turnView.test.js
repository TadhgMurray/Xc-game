// The view changed by a press in a race: the behind view is shown once its pictures are ready, the side view up meanwhile
import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from '../js/render/scene.js';

/** @param {object} o what the scene has @param {number} needs frames the behind view takes to be ready */
const scene = (o, needs) => {
  const s = Object.create(Scene.prototype), did = { coming: 0, again: 0 };
  Object.assign(s, { view: 'side', turning: 0, building: 0, hasRace: true, sideShown: false, sideDone: true, race: { t: 60 }, opts: {}, pp: { fresher() {} },
    chase: { glWarm: true, coming: () => ++did.coming >= needs, notComing: () => { did.again++; } } }, o);
  return { s, did };
};

test('the behind view waits for its pictures, and no longer than it may', () => {
  const { s } = scene({}, 3);
  s.turnTo('chase');
  assert.equal(s.view, 'side'); assert.equal(s.viewNext, 'chase');
  s.turn(); s.turn(); s.turn(); assert.equal(s.view, 'side'); // (all ready: shown the next frame, with nothing more made in it)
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

test('a behind view not made yet is made in pieces first, before the gun or after', () => {
  for (const t of [0, 60]) {
    const { s } = scene({ race: { t } }, 1); let made = 0;
    s.chase.glWarm = false; s.chase.warmUp = () => { if (++made === 20) s.chase.glWarm = true; };
    s.turnTo('chase');
    for (let i = 0; i < 20; i++) { s.turn(); assert.equal(s.view, 'side'); }
    s.turn(); s.turn(); assert.equal(s.view, 'chase');
  }
});

test('the side view is drawn unseen the first time only', () => {
  const { s } = scene({ view: 'chase' }, 1); let n = 0;
  s.sideUnseen = () => ++n >= 4;
  s.turnTo('side'); assert.equal(s.viewNext, 'side');
  for (let i = 0; i < 4; i++) { s.turn(); assert.equal(s.view, 'chase'); }
  s.turn(); assert.equal(s.view, 'side');
  s.view = 'chase'; s.sideShown = true; s.turnTo('side'); assert.equal(s.view, 'side');
});

test('at once in a split screen', () => {
  const { s } = scene({ opts: { shared: {} } }, 5); s.turnTo('chase'); assert.equal(s.view, 'chase');
});
