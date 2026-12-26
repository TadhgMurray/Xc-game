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
// the page opens on the course last picked, raced or not; only a first visit has Van Cortlandt Park
/** @type {Map<string, string>} */ const kept = new Map(), had = globalThis.localStorage;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: (k) => { kept.delete(k); } } });
const { quickState, keepPick } = await import('../js/ui/quick.js'), { store } = await import('../js/util.js');
const opens = () => quickState(store.get('harrier.quick') ?? {}, {});
assert.equal(opens().course, 'vcp');
keepPick({ ...opens(), course: 'mtsac' });
assert.equal(opens().course, 'mtsac');
assert.equal(store.get('harrier.quick').name, undefined, 'a name nobody typed is not kept: a first profile would take it');
store.set('harrier.quick', { ...opens(), name: 'Ana Ruiz', field: 'champ' });
keepPick({ ...opens(), kind: 'track', track: 'armory' });
assert.deepEqual([opens().kind, opens().track, opens().course, opens().name, opens().field], ['track', 'armory', 'mtsac', 'Ana Ruiz', 'champ']);

// a course picked before that the game no longer has: the page opens on another
assert.equal(quickState({ kind: 'xc', course: 'gone', track: 'gone too' }, {}).course, 'vcp');
for (const div of ['zz', 'toString', 5, null]) assert.equal(quickState({ div }, {}).div, 'hsB', 'a damaged division');
assert.equal(quickState({ div: 'colW' }, {}).div, 'colW'); assert.equal(quickState({ level: 'zz' }, {}).level, 'star'); assert.deepEqual(quickState({ ev: 'x' }, {}).ev, {});
assert.equal(quickState({ kind: 'track', course: 'gone', track: 'gone too' }, {}).track, 'hayward');
assert.equal(quickState({ kind: 'xc', course: 'mtsac' }, {}).course, 'mtsac');
assert.equal(quickState({}, { course: 'shelby' }).course, 'shelby');
globalThis.localStorage = had;
console.log('courseFold: ok');
