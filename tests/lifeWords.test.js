// Things three whole careers said wrong, from high school to the last pro season.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (/** @type {string} */ f) => readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8');

test('a meet\'s short name is the right meet, and reads in a sentence', async () => {
  const { shortMeet } = await import('../js/game/schedule.js');
  const is = { 'NCAA Division III Midwest Regional': 'the regional', 'NCAA Division III Championships': 'NCAAs', 'NCAA Indoor Championships': 'NCAAs', 'National trials': 'the trials',
    'US Championships': 'the US champs', 'US Indoor Championships': 'the US champs', 'World Championships': 'Worlds', 'Big Ten Championship': 'the conference',
    'American Outdoor Championships': 'the conference', 'State championship': 'State', 'Tyson Invitational': 'Tyson' };
  for (const [name, short] of Object.entries(is)) assert.equal(shortMeet(name), short, name);
});

test('the week after a race doesn\'t say Training twice', () => {
  assert.match(read('ui/career.js'), /if \(!\/\^Training\/\.test\(l\.t\)\) l\.t = `Training: /);
});

test('the race report says where you were once', async () => {
  const { yourLine } = await import('../js/ui/results.js');
  const line = (/** @type {number[]} */ kmPlace, /** @type {number} */ place) => yourLine(/** @type {any} */ ({ course: { track: null } }), /** @type {any} */ ({ time: 1900, place, kmPlace, splits: [], falls: 0 }));
  assert.doesNotMatch(line([13, 18, 20], 21), /at one point/, 'the first split has said it');
  assert.match(line([13, 5, 20], 21), /from 13th at 1K.*were 5th at one point/);
});

test('a school that ends in a period ends the sentence', () => {
  assert.match(read('game/recruiting.js'), /from \$\{stop\(rest\.join/);
});

test('a session\'s target starts with a capital', () => {
  assert.match(read('ui/training.js'), /class="tgt">\$\{esc\(t\[0\]\.toUpperCase\(\)/);
});

test('nobody is warned about losing a scholarship they don\'t have', async () => {
  assert.match(read('ui/recruiting.js'), /spot <= TF\.safeSpot\(c\) \|\| c\.schol === 'need' \|\| c\.schol === 'none'/);
  await import('../js/game/career.js');
  const { safeSpot } = await import('../js/game/tfCareer.js');
  assert.equal(safeSpot(/** @type {any} */ ({})), 5); // (a distance runner: the first five, as ever)
});

test('hurt, nobody runs a long run or goes to altitude', async () => {
  const K = await import('../js/game/career.js'), { RNG } = await import('../js/util.js'), { HS_TEAMS } = await import('../js/data/names.js');
  const ran = /session went really well|long run turned|training at altitude/, was = Math.random, r = new RNG(4); let hurt = 0, well = 0;
  Math.random = () => r.next();
  for (let s = 1; s <= 400; s++) {
    const c = K.newCareer({ first: 'Ben', last: 'Ruiz', sex: 'M', region: 'Midwest', school: HS_TEAMS.Midwest[2], archetype: 'balanced', talent: 'prospect', tactic: 'pack', seed: s });
    if (s % 2) c.ath.injury = 4;
    const said = K.advanceWeek(c).events.some((t) => ran.test(t));
    if (said) { if (s % 2) hurt++; else well++; }
  }
  Math.random = was;
  assert.equal(hurt, 0); assert.ok(well > 0, 'they still happen to a runner who is running');
});

test('the health line and the injury panel give the same weeks', async () => {
  const { healthMeter } = await import('../js/ui/careerPanels.js'), { weeksOut } = await import('../js/game/training.js');
  const ath = { injury: 5, body: { inj: { type: 'achilles', left: 4.6, plan: 'physio', chosen: true }, load: {} } };
  assert.equal(healthMeter(/** @type {any} */ ({ ath })).txt, `Out, ${weeksOut(/** @type {any} */ (ath))} wk`);
  assert.notEqual(weeksOut(/** @type {any} */ (ath)), 5, 'therapy is quicker than rest');
});

test('an injury is never 100.0% sure', async () => {
  const { riskLine } = await import('../js/ui/careerPanels.js');
  assert.equal(riskLine({ p: 1 }), 'Injury risk this week: very high (over 99%).');
  assert.equal(riskLine({ p: 0.135 }), 'Injury risk this week: very high (13.5%).');
});
