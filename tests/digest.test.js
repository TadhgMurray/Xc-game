// Last week's report cut short (js/ui/digest.js): the few lines that matter, and what needs you never put away.
globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 });
import assert from 'node:assert/strict';
const { digest, digestHtml, weight, weekBar, MUST } = await import('../js/ui/digest.js');
const { gainLines, newsLines } = await import('../js/ui/careerPanels.js');
let n = 0;
const test = (name, f) => { f(); n++; console.log('ok', name); };
const texts = (L) => L.map((l) => l.t);

const race = [{ t: '6th of 21 in 17:34.0.', w: 2.6 }, { t: 'Course PR at Belmont Plateau, 17:34.0.' }, { t: 'Rating 505: worth 16:53 for 5000 m on a flat track.' },
  { t: 'Race-day form +1.2%, sharp.', k: 'good' }, { t: 'You beat Devin Sun for the first time, by 4.2 s. 1–2 against him now.', k: 'good' }, { t: 'You beat your rival Al Poe (9th) by 9.0 s. 2–2 against him now.', k: 'good' }];
const gains = gainLines({ gains: { end: 0.41, spd: 0.2 }, injured: 0, events: [], workouts: [{ shape: 1018, trend: 6 }] });

test('a race week is three lines: the place, the rival and the training', () => {
  const { top, rest } = digest([...race, ...gains]);
  assert.deepEqual(texts(top).slice(0, 2), [race[0].t, race[4].t]);
  assert.equal(top.length, 3);
  assert.match(top[2].t, /\+0\.4.*In 16:58 5K shape, 6 s quicker\.$/);
  assert.ok(rest.some((l) => /^Training gains/.test(l.t)), 'the full line is still there to read');
  assert.equal(rest.length, 5, 'nothing is lost');
});
test('what needs you is never put away, however much there is of it', () => {
  const must = ['Your left shin is sore, 3 of 5, from hills.', 'Stress reaction has healed.', 'Injured for 3 weeks.', 'Oregon sent you a recruiting letter.', 'Letters from 4 more programs.',
    'Colorado offered you a full scholarship.', 'Qualified for the State championship.', 'Not enough to qualify for the State championship.', 'You fell and sprained your ankle. Out 2 weeks.',
    'Ana Ruiz is hurt, out 4 weeks.', 'Ana Ruiz is fed up with the training. Ease off or they may quit.', 'Stanford will watch you at the State championship.', 'Your left shin got worse, 4 of 5 now.'];
  for (const t of must) assert.ok(weight({ t }) >= MUST, t);
  const { top } = digest([...race, ...must.map((t) => ({ t }))]);
  for (const t of must) assert.ok(texts(top).includes(t), t);
  assert.ok(texts(top).includes(race[0].t), 'and the place is with them');
  assert.ok(weight({ t: 'Something nobody thought of.', k: 'bad' }) >= MUST, 'bad news nobody weighed is shown');
});
test('the body and the letters come through from a real report', () => {
  const L = [...gainLines({ gains: {}, injured: 0, events: ['Exams this week, and not much sleep.'], body: [{ t: 'Your calf is tight.', k: 'bad' }] }), ...newsLines(['Oregon sent you a recruiting letter.'])];
  assert.equal(digest(L).top.length, 3);
});
test('one line over is shown, not folded; an empty report has no button', () => {
  assert.ok(!digestHtml({ title: 'Week', lines: [{ t: 'A.' }, { t: 'B.' }, { t: 'C.' }, { t: 'D.' }] }).includes('<details'));
  assert.ok(!digestHtml({ title: 'Week', lines: [] }).includes('<details'));
  assert.ok(digestHtml({ title: 'Week', lines: [...race, ...gains] }).includes('Everything from last week'));
});
test('the bar says what waits, or what is next', () => {
  assert.match(weekBar('Training week', '', 'Next meet: week 4.', ''), /wk-note">Next meet/);
  assert.match(weekBar('Training week', '<button>1 new letter</button>', 'x', ''), /wk-note ask"><button>/);
});
console.log(`${n} digest tests passed`);
