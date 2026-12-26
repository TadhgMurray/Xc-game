// Carry on to the next race (js/game/carryOn.js): the same weeks as pressed one at a time, and it stops when something needs you.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import assert from 'node:assert/strict';
const { RNG } = await import('../js/util.js');
const K = await import('../js/game/career.js'), M = await import('../js/game/manager.js'), CA = await import('../js/game/carryOn.js');
const W = await import('../js/game/workouts.js');
const { shortMeet } = await import('../js/game/schedule.js');
const { HS_TEAMS } = await import('../js/data/names.js');
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok', name); };
const seeded = (s, f) => { const r = new RNG(s), k = Math.random; Math.random = () => r.next(); try { return f(); } finally { Math.random = k; } };
const make = (seed) => seeded(seed, () => K.newCareer({ first: 'Jo', last: 'Reyes', sex: 'F', region: 'Midwest', school: HS_TEAMS.Midwest[0], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed }));
const team = (seed) => seeded(seed, () => M.newDynasty({ tier: 'hs', sex: 'M', region: 'Midwest', team: HS_TEAMS.Midwest[0], build: 'contender', coach: 'Coach Reyes' }));
const bare = (s) => JSON.stringify({ ...s, slot: 0 }), copy = (s) => JSON.parse(JSON.stringify(s)); // (new ones get new ids)
/** a season with no race before week `w` @param {any} s @param {number} w */
const clear = (s, w) => { s.sched = s.sched.map((e) => (e.week < w ? { week: e.week, type: 'train' } : e)); return s; };

test('the weeks are the same weeks', () => {
  for (let s = 1; s <= 8; s++) {
    const a = clear(make(s), 6), b = copy(a);
    K.autoPlan(a); K.autoPlan(b);
    let k = 0;
    const { why } = CA.carryOn(a, () => k++);
    for (let i = 0; i < k; i++) { K.advanceWeek(b); K.nextWeek(b); if (i < k - 1) K.thisWeek(b); }
    CA.stopAt(b, /** @type {any} */ ({ body: [] }), 'ok'); // (looks for a question, as the page does)
    for (const key of Object.keys(a)) assert.equal(JSON.stringify(a[key]), JSON.stringify(b[key]), `seed ${s}, ${k} weeks: ${key}`);
    assert.ok(why === 'race' ? K.weekNow(a).type === 'meet' : k >= 1, why);
  }
});
test('it stops for a sore leg, an injury, a question, an offer and a first letter, and at the race', () => {
  const c = make(3), quiet = /** @type {any} */ ({ body: [], events: [], gains: {}, injured: 0 });
  c.news = []; c.wi = 0;
  assert.equal(CA.stopAt(c, { ...quiet, injured: 3 }, 'ok'), 'injury');
  assert.equal(CA.stopAt(c, { ...quiet, body: [{ t: 'Your calf is tight, 3 of 5.', k: 'bad' }] }, 'ok'), 'sore');
  assert.equal(CA.stopAt(c, { ...quiet, body: [{ t: '5 race-pace weeks in a row. Your legs feel flat.', k: 'bad' }] }, 'ok'), 'worn', 'flat legs are not sore ones');
  assert.equal(CA.stopAt(c, { ...quiet, healed: true }, 'ok'), 'healed');
  assert.equal(CA.stopAt(c, quiet, 'season-end'), 'over');
  c.news = ['Oregon offered you a spot, half scholarship.'];
  assert.equal(CA.stopAt(c, quiet, 'ok'), 'letter');
  c.news = ['Oregon sent you a recruiting letter.']; c.recruit = /** @type {any} */ ({ letters: { a: true } });
  assert.equal(CA.stopAt(c, quiet, 'ok'), 'letter');
  c.recruit = /** @type {any} */ ({ letters: { a: true, b: true, d: true } });
  assert.notEqual(CA.stopAt(c, quiet, 'ok'), 'letter', 'one more letter among many is only in the report');
  c.news = []; c.wi = c.sched.findIndex((e) => e.type === 'meet');
  assert.equal(CA.stopAt(c, quiet, 'ok'), 'race');
  let asked = false;
  for (let s = 1; s < 40 && !asked; s++) { const x = clear(make(s), 9); K.autoPlan(x); asked = CA.carryOn(x, () => {}).why === 'question' && !!x.wk?.ev?.id; }
  assert.ok(asked, 'a question stops it, unanswered');
});
test('a team: stops for one of the seven, a question or a race', () => {
  const quiet = { injuries: [], sore: [], fedUp: [], quit: [] }, d = team(5);
  while (M.inSummer(d)) { M.advanceWeek(d); M.nextWeek(d); }
  const seven = M.byId(d, d.lineup[0]), jv = d.roster.find((a) => !d.lineup.includes(a.id));
  assert.equal(CA.stopCoach(d, /** @type {any} */ ({ ...quiet, sore: [seven] }), 'ok'), 'team');
  assert.notEqual(CA.stopCoach(d, /** @type {any} */ ({ ...quiet, sore: [jv] }), 'ok'), 'team');
  assert.equal(CA.stopCoach(d, /** @type {any} */ ({ ...quiet, quit: [jv] }), 'ok'), 'team');
  const a = clear(team(9), 8), b = copy(a);
  let k = 0; CA.carryTeam(a, () => k++);
  for (let i = 0; i < k; i++) { M.advanceWeek(b); M.nextWeek(b); }
  assert.equal(bare(a), bare(b));
});
test('a question answered on the results: straight on from there', () => {
  let asked = 0;
  for (let s = 1; s < 40 && asked < 4; s++) {
    const c = clear(make(s), 9), quiet = /** @type {any} */ ({ body: [], events: [], gains: {}, injured: 0 });
    K.autoPlan(c);
    if (CA.carryOn(c, () => {}).why !== 'question' || !c.wk.ev?.id) continue;
    asked++; c.news = []; c.ath.body.flare = null;
    assert.equal(CA.stopAt(c, quiet, 'ok'), 'question');
    assert.ok(W.choose(c, Object.keys(W.DECISIONS[c.wk.ev.id].opts)[asked % 2]));
    assert.equal(CA.stopAt(c, quiet, 'ok'), null, 'nothing left to stop for');
    assert.ok(CA.offer(CA.nextRace(c), null, 'Hills, 30 miles.')?.label);
  }
  assert.equal(asked, 4);
});
test('what the results offer', () => {
  assert.equal(shortMeet('Van Cortlandt Invitational'), 'Van Cortlandt');
  assert.equal(shortMeet('State championship'), 'State');
  assert.equal(shortMeet('NCAA Northeast First Round'), 'the First Round');
  const nx = { name: 'State championship', week: 9, gap: 1 };
  assert.deepEqual(CA.offer(nx, null, 'Threshold, 35 miles.')?.label, 'Train, and on to State');
  assert.equal(CA.offer(nx, 'question', '')?.label, undefined, 'back to the team first');
  assert.equal(CA.offer({ ...nx, gap: 0 }, 'race', '')?.line, 'Next week.');
  assert.equal(CA.offer(null, null, ''), null);
});
console.log(`${n} carry on tests passed`);
