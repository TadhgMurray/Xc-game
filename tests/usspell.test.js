// American spelling and usage in what the player reads, the comments and the README: no British
// spellings or -isms (tools/usspell.mjs has the rules and the proper names kept). Imported by sim.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { check, hits } = await import('../tools/usspell.mjs');

// Not yet checked: courses and README paragraphs being rewritten elsewhere. Empty these once they're in.
const PENDING_COURSES = ['rimrock', 'watts', 'westwindsor', 'obetz', 'dannehl', 'mcalpine'];
const PENDING_README = ['Three US high school 5K courses were added after that', 'Five more US courses were added after that'];

/** the lines of a file that are pending: [from, to] line numbers @param {string} f */
function pendingLines(f) {
  const lines = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').split('\n');
  const out = [];
  if (f === 'README.md') lines.forEach((l, i) => { if (PENDING_README.some((p) => l.startsWith(p))) out.push([i + 1, i + 1]); });
  if (f === 'js/data/xcCourses2.js') {
    lines.forEach((l, i) => {
      if (!PENDING_COURSES.some((id) => l.includes(`id: '${id}'`))) return;
      let a = i, b = i;
      while (a > 0 && lines[a] !== '  {') a--;
      while (b < lines.length - 1 && !/^ {2}\},?$/.test(lines[b])) b++;
      out.push([a + 1, b + 1]);
    });
  }
  return out;
}

test('usspell: the rules', () => {
  const words = (s, ext = 'js') => hits(s, ext).map((h) => `${h.word}>${h.to ?? h.hint}`);
  assert.deepEqual(words("const a = 'The colour of the centre, 400 metres round the bend.';"), ['colour>color', 'centre>center', 'metres>meters', 'round>around']);
  assert.deepEqual(words('// realised, travelled, programmes, honours, towards the kerb'), ['realised>realized', 'travelled>traveled', 'programmes>programs', 'honours>honors', 'towards>toward', 'kerb>curb']);
  assert.deepEqual(words("d.honours.push(x); const k = 'autumn'; hashStr('programme:' + s); // kept in d.honours"), [], 'code, ids and keys are not prose');
  assert.deepEqual(words("const s = 'National Aquatic Centre, Parliament Hill, World Athletics, NCAA First Round';"), [], 'proper names');
  assert.deepEqual(words('Math.round(x); // round to the nearest metre'), ['metre>meter'], 'rounding is not around');
  assert.deepEqual(words('The **Honours** are in `managerHonours.js`.', 'md'), ['Honours>Honors']);
});

test('usspell: no British spellings or usages in js/, css/, index.html or README.md', () => {
  const pend = new Map();
  const left = check().filter((l) => {
    const [, f, n] = /^([^:]+):(\d+):/.exec(l) ?? [];
    if (!pend.has(f)) pend.set(f, pendingLines(f));
    return !pend.get(f).some(([a, b]) => +n >= a && +n <= b);
  });
  assert.deepEqual(left, []);
});
