// The courses folded by region (ui/courseFold.js) and the bar at the foot of a page (ui/pageKit.js).
import assert from 'node:assert/strict';
import { COURSES, TRACKS } from '../js/data/courses.js';
import { foldsOf, foldsHtml } from '../js/ui/courseFold.js';
import { footBar } from '../js/ui/pageKit.js';
import { findCourses } from '../js/ui/courseFind.js';

// every course and every track is under one row, and one only
for (const [trk, all] of [[false, COURSES], [true, TRACKS]]) {
  const folds = foldsOf(trk), ids = folds.flatMap((f) => f.list.map((c) => c.id));
  assert.deepEqual([...ids].sort(), all.map((c) => c.id).sort());
  assert.equal(new Set(folds.map((f) => f.k)).size, folds.length);
  assert.ok(folds.every((f) => f.list.length && f.label && !/undefined/.test(f.label)));
}
assert.ok(foldsOf(false).length <= 7, 'few enough rows to take in at a glance');
// what a search finds has a card to show, whichever row it's under
const listed = new Set(foldsOf(false).flatMap((f) => f.list.map((c) => c.id)));
for (const q of ['mtsac', 'north carolina', 'ita', 'nxn']) for (const id of findCourses(q) ?? []) assert.ok(listed.has(id), id);
// the rows come up shut and with no cards made, which is what keeps the page quick
const html = foldsHtml(foldsOf(false), 'course');
assert.ok(!html.includes('<canvas') && !html.includes('aria-expanded="true"'));
assert.ok(html.includes(`>${foldsOf(false)[0].list.length} courses<`));
assert.ok(footBar('Mt. SAC', 'High school boys', '<button id="x">Go</button>').includes('<b>Mt. SAC</b><span>High school boys</span>'));
console.log('courseFold: ok');
