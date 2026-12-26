// The training tour: who gets it, and how its state lives on the save.
// Imported by sim.test.js (so `npm test` runs it); also runs on its own with node.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage ??= { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };

const K = await import('../js/game/career.js');
const M = await import('../js/game/manager.js');
const G = await import('../js/game/tutorial.js');
const { STEP_COUNT } = await import('../js/ui/tutorial.js');
const { HS_TEAMS, COLLEGES } = await import('../js/data/names.js');

const newCareer = () => K.newCareer({ first: 'Tour', last: 'Runner', sex: 'F', region: 'Southwest', school: HS_TEAMS.Southwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack' });
const reload = (key, load, x) => { localStorage.setItem(key, JSON.stringify(x)); return load(); };

test('training tour: a brand new career starts it, and it survives a reload', () => {
  const c = newCareer();
  assert.ok(G.active(c), 'a new career starts the tour');
  assert.equal(G.stepOf(c, STEP_COUNT.career), 0);
  G.setStep(c, 3);
  const b = reload('harrier.career', K.loadCareer, c);
  assert.ok(G.active(b));
  assert.equal(G.stepOf(b, STEP_COUNT.career), 3, 'picks up at the same step');
  // playing weeks doesn't touch it
  K.advanceWeek(b); K.nextWeek(b);
  assert.equal(G.stepOf(b, STEP_COUNT.career), 3);
  // finished or skipped: it never starts again by itself, until replayed
  G.finish(b, 'skipped');
  const f = reload('harrier.career', K.loadCareer, b);
  assert.ok(!G.active(f));
  assert.equal(f.tut.done, 'skipped');
  G.replay(f);
  assert.ok(G.active(f));
  assert.equal(G.stepOf(f, STEP_COUNT.career), 0);
});

test('training tour: old saves do not get it', () => {
  const c = newCareer();
  delete c.tut; // a save from before the tour
  const b = reload('harrier.career', K.loadCareer, c);
  assert.ok(!G.active(b), 'an old career does not start the tour');
  assert.equal(b.tut, undefined, 'migration leaves it alone');
  // odd values never start it
  for (const t of ['yes', 1, null, [], { on: 'true' }, { step: 2 }]) assert.ok(!G.active({ tut: t }), JSON.stringify(t));
  assert.equal(G.stepOf({ tut: { on: true, step: 99 } }, 8), 7, 'a step past the end is clamped');
  assert.equal(G.stepOf({ tut: { on: true, step: 'x' } }, 8), 0);
  assert.equal(G.stepOf({}, 8), -1);
  assert.ok(!G.active(null) && !G.active(undefined));
});

test('training tour: new programs get it, old ones do not; the manager tour is shorter', () => {
  const d = M.newDynasty({ tier: 'college', sex: 'M', region: 'Northeast', team: COLLEGES.find((x) => x[0] === 'Michigan'), build: 'contender', coach: 'Coach Tour' });
  assert.ok(G.active(d), 'a new program starts the tour');
  const b = reload('harrier.dynasty', M.loadDynasty, d);
  assert.ok(G.active(b));
  delete b.tut;
  const o = reload('harrier.dynasty', M.loadDynasty, b);
  assert.ok(!G.active(o), 'an old program does not start the tour');
  assert.ok(STEP_COUNT.career >= 5 && STEP_COUNT.career <= 8, `career tour: ${STEP_COUNT.career} steps`);
  assert.ok(STEP_COUNT.manager < STEP_COUNT.career, `manager tour: ${STEP_COUNT.manager} steps`);
});

test('training tour: the focus the coach picked, pressed, leaves the plan the coach\'s; another makes it yours', async () => {
  const { onClick } = await import('../js/ui/training.js');
  const c = newCareer(), mine = c.plan.focus, before = JSON.stringify(c.plan);
  const ctx = { owner: c, career: c, plan: c.plan, get auto() { return !!c.plan.auto; }, setAuto: (v) => { c.plan.auto = v; } };
  let saved = 0;
  const press = (k) => onClick(/** @type {any} */ ({}), /** @type {any} */ (ctx), /** @type {any} */ ({ dataset: { trPreset: k } }), () => {}, { save: () => { saved++; } });
  assert.ok(ctx.auto, 'a new career is on the coach\'s plan');
  assert.ok(press(mine)); assert.equal(JSON.stringify(c.plan), before); assert.ok(ctx.auto);
  assert.ok(press(mine === 'hills' ? 'speed' : 'hills')); assert.ok(!ctx.auto);
  assert.ok(press(mine)); assert.ok(!ctx.auto, 'and yours it stays'); assert.equal(saved, 3);
});
