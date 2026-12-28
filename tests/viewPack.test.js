// The behind view drawn on a worker (viewWorker.js, a trial): what crosses to it (viewPack.js) is all the drawing reads, and
// arrives as it was sent; what it can't draw stays the page's; and nobody has it who didn't ask.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COURSES, TRACKS, raceDistance } from '../js/data/courses.js';
import { makeField, scoringFor } from '../js/game/fields.js';
import { facesIn } from '../js/render/standIn.js';
import { drawable, pack, pictureOf, raceFrom, roomFor, unpack } from '../js/render/viewPack.js';
import { CutRace } from '../js/sim/guillotine.js';
import { Race } from '../js/sim/race.js';
import { figuresOf, quickRelay } from '../js/sim/relay.js';
import { jumpPose } from '../js/sim/trackEvents.js';
import { viewHand } from '../js/ui/viewHand.js';
import { RNG } from '../js/util.js';

/** @param {string} id @param {any} [more] @returns {any} */
function raceAt(id, more = {}, Kind = /** @type {any} */ (Race)) {
  const course = /** @type {any} */ (COURSES).find((/** @type {any} */ c) => c.id === id), div = 'colM';
  const f = makeField(new RNG(3), { divKey: div, nTeams: 6 });
  return new Kind(/** @type {any} */ ({ course, divKey: div, distance: raceDistance(course, div), entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 9, ...more }));
}
const sets = () => /** @type {any} */ ({ timeScale: 1, zoomTarget: 1.2, insetBottom: 170, hideBottom: 160, follow: null, ghost: null, fixedS: null });

test('the race to draw is where the race is, picture after picture', () => {
  const race = raceAt('mtsac'), far = raceFrom(structuredClone(pictureOf(race))), A = new Float64Array(roomFor(race)), a = sets(), b = sets();
  a.follow = race.runners[7];
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 500; i++) race.step(0.1);
    if (k === 2) race.runners[3].fall = { t0: race.t, dur: 2.5, side: -1 };
    if (k === 4) race.runners[3].fall = null;
    a.fixedS = k > 3 ? 1200 : null; a.eyes = k % 3 === 1;
    pack(A, race, a, 0.016, { see: k % 2 > 0, high: k > 2, still: k < 2 }, k % 2 > 0);
    const look = { see: false, high: false };
    assert.equal(unpack(A, far, b, look), k % 2 ? 'side' : 'chase'); assert.equal(b.fixedS, a.fixedS); assert.equal(b.eyes, a.eyes);
    assert.equal(far.t, race.t); assert.deepEqual(look, { see: k % 2 > 0, high: k > 2, still: k < 2 });
    assert.deepEqual([b.timeScale, b.zoomTarget, b.insetBottom, b.hideBottom, b.follow?.idx], [1, 1.2, 170, 160, 7]);
    assert.deepEqual(far.order.map((r) => r.idx), race.order.map((/** @type {any} */ r) => r.idx));
    assert.equal(far.leader.idx, race.leader.idx);
    for (const r of race.runners) {
      const q = /** @type {any} */ (far.runners[r.idx]);
      for (const f of ['s', 'l', 'v', 'curPlace', 'place', 'done', 'bonk', 'teamId', 'isPlayer', 'vEq']) assert.equal(q[f], r[f], `${f} of ${r.idx}`);
      assert.deepEqual(q.fall && { t0: q.fall.t0, dur: q.fall.dur, side: q.fall.side }, r.fall && { t0: r.fall.t0, dur: r.fall.dur, side: r.fall.side });
      assert.equal(q.ath.id, r.ath.id);
    }
    // the ground as the field has cut it up, as far as it can be seen (chase.js reach)
    const s = Math.floor(a.follow.s), M = race.track.mudness;
    for (let m = Math.max(0, s - 10); m < Math.min(M.length, s + 660); m++) assert.equal(far.track.mudness[m], M[m], `ground at ${m}`);
  }
});

test('a relay is as it is at every exchange: who has the baton, who waits and who eases off, each with the stride they had', () => {
  const course = /** @type {any} */ (TRACKS).find((/** @type {any} */ c) => c.id === 'hayward');
  for (const relay of ['4x400', 'dmr']) {
    const race = /** @type {any} */ (quickRelay({ course, divKey: 'colM', relay, seed: 5 })), far = /** @type {any} */ (raceFrom(structuredClone(pictureOf(race)))), A = new Float64Array(roomFor(race)), a = sets();
    const legs = far.legs.map((/** @type {any} */ t) => t.by.map((/** @type {any} */ l) => l.ath)); let spent = 0, passed = 0;
    a.follow = race.runners[2]; far.runners[4].phase = 77; // (strides are the drawing's own)
    while (!race.done) {
      for (let i = 0; i < 6; i++) race.step(0.1);
      const old = far.runners.map((/** @type {any} */ r) => ({ ath: r.ath, phase: r.phase })), was = [...far.figures];
      pack(A, race, a, 0.1, { see: false, high: false }); unpack(A, far, sets(), { see: false, high: false });
      const F = figuresOf(race), G = far.figures;
      assert.equal(G.length, F.length);
      for (const [i, f] of F.entries()) {
        for (const k of ['idx', 's', 'l', 'v', 'vEq', 'done', 'teamId', 'isPlayer', 'bonk']) assert.equal(G[i][k], /** @type {any} */ (f)[k], `${k} of figure ${i} at ${race.t}`);
        assert.equal(G[i].ath.id, f.ath.id); assert.ok(legs[f.idx].includes(G[i].ath)); assert.equal(G[i].team, far.runners[f.idx].team);
        if (f.state === 'spent') { spent++; if (!was.includes(G[i])) assert.equal(G[i].phase, old[f.idx].phase); } else assert.ok(was.includes(G[i]) || !was.some((/** @type {any} */ x) => x.ath === G[i].ath));
      }
      for (const r of race.runners) {
        const q = far.runners[r.idx];
        assert.equal(q.ath.id, r.ath.id); assert.equal(q.ph.cs, r.ph.cs); assert.equal(q.baton ?? null, r.baton ?? null);
        if (q.ath !== old[r.idx].ath) { passed++; assert.equal(q.phase, was.find((/** @type {any} */ x) => x.ath === q.ath)?.phase); }
      }
      for (const x of [...far.runners, ...G]) x.phase += 0.37;
    }
    assert.equal(passed, race.runners.length * 3, relay); assert.ok(spent > 0);
  }
});

test('a race gone into in the middle: everyone is in their lane from the first picture, not on the way there from the start', () => {
  const race = raceAt('shelby'), far = /** @type {any} */ (raceFrom(structuredClone(pictureOf(race))));
  assert.ok(far.runners.every((/** @type {any} */ r) => r.vl === null)); // (scene.js easeLanes puts them where they are)
  race.runners[0].vl = 2.5; // (one the page has drawn goes on from there)
  assert.equal(/** @type {any} */ (raceFrom(structuredClone(pictureOf(race)))).runners[0].vl, 2.5);
});

test('a steeplechase: where the barriers are, and the next one for each runner, by which they are seen to jump', () => {
  const course = /** @type {any} */ (TRACKS).find((/** @type {any} */ c) => c.id === 'hayward'), f = makeField(new RNG(3), { divKey: 'colM', nTeams: 4 });
  const race = /** @type {any} */ (new Race(/** @type {any} */ ({ course, divKey: 'colM', distance: 3001, entrants: f.entrants, teams: f.teams, scoring: scoringFor('college'), seed: 9 })));
  const far = /** @type {any} */ (raceFrom(structuredClone(pictureOf(race)))), A = new Float64Array(roomFor(race)); let up = 0, wet = 0;
  while (!race.done) {
    for (let i = 0; i < 3; i++) race.step(0.1);
    pack(A, race, sets(), 0.1, { see: false, high: false }); unpack(A, far, sets(), { see: false, high: false });
    for (const r of race.runners) { const p = jumpPose(race, r); assert.deepEqual(jumpPose(far, far.runners[r.idx]), p); if (p) up++; if (p?.water) wet++; }
  }
  assert.ok(up > 1000 && wet > 100, `${up} ${wet}`); assert.deepEqual(far.steeple, race.steeple);
});

test('the day\'s forecast goes with it: the palette and the side view are made by it', () => {
  const race = raceAt('mtsac', { weather: true }), wx = race.weather;
  assert.ok(wx, 'a race with live weather');
  const far = /** @type {any} */ (raceFrom(structuredClone(pictureOf(race)))).weather;
  assert.deepEqual(far.fc, wx.fc); assert.deepEqual(far.events, wx.events);
});

test('a guillotine race: where its gates stand, and who is out at them', () => {
  const race = /** @type {any} */ (raceAt('shelby', { cuts: 'standard' }, CutRace)), far = raceFrom(structuredClone(pictureOf(race))), A = new Float64Array(roomFor(race));
  assert.ok(race.cuts.length > 2); assert.deepEqual(far.cuts, race.cuts.map((/** @type {any} */ c) => ({ k: c.k, s: c.s })));
  let most = 0;
  while (!race.done) {
    for (let i = 0; i < 100; i++) race.step(0.1);
    pack(A, race, sets(), 0.016, { see: false, high: false }); unpack(A, far, sets(), { see: false, high: false });
    assert.deepEqual(far.runners.map((r) => !!r.out), race.runners.map((/** @type {any} */ r) => !!r.out));
    most = race.outs.length;
  }
  assert.ok(most > 20);
});

test('one array serves every picture: nothing is made for it', () => {
  const race = raceAt('shelby'), far = raceFrom(structuredClone(pictureOf(race))), A = new Float64Array(roomFor(race)), order = far.order, first = far.runners[0];
  for (let k = 0; k < 3; k++) { race.step(0.1); pack(A, race, sets(), 0.016, { see: false, high: false }); unpack(A, far, sets(), { see: false, high: false }); }
  assert.equal(far.order, order); assert.equal(far.runners[0], first);
});

test('a race it has no way to draw stays the page\'s, and so does every race nobody asked it for', () => {
  const race = raceAt('shelby');
  assert.ok(drawable(race));
  for (const k of ['onCourse']) assert.ok(!drawable(Object.create(race, { [k]: { value: {} } })), k);
  assert.ok(drawable(Object.create(race, { course: { value: { ...race.course, track: true } } })), 'a flat race on a track');
  assert.ok(drawable(Object.create(race, { online: { value: true } })), 'online, it is as any other');
  assert.equal(viewHand(/** @type {any} */ ({ race }), true), null);
});

test('the fonts of a stylesheet the page may not read are found in its text', () => {
  const css = `/* latin */ @font-face { font-family: 'Barlow Condensed'; font-style: normal; font-weight: 700; font-display: swap;
    src: url(https://f.example/a.woff2) format('woff2'); unicode-range: U+0000-00FF, U+0131; }\n@font-face{font-family:Own;src:url("../b.woff2")}`;
  assert.deepEqual(facesIn(css, 'https://x.example/css/s.css'), [
    { family: 'Barlow Condensed', src: 'url("https://f.example/a.woff2") format(\'woff2\')', d: { style: 'normal', weight: '700', stretch: undefined, unicodeRange: 'U+0000-00FF, U+0131' } },
    { family: 'Own', src: 'url("https://x.example/b.woff2")', d: { style: undefined, weight: undefined, stretch: undefined, unicodeRange: undefined } }]);
});

test('the built game has it as a program of its own, found by the page\'s link', () => {
  const at = (/** @type {string} */ f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(at('index.html'), /id="view-worker" href="js\/viewWorker\.js"/); assert.match(at('scripts/build.mjs'), /js\/viewWorker\.js/);
});

test('a picture drawn late elsewhere holds the race back as a late frame does, and what is owed is made up after', async () => {
  const { paced } = await import('../js/ui/raceScreen.js'), s = { acc: 0 };
  let got = 0;
  for (let i = 0; i < 8; i++) got += paced(s, 1 / 60, Math.max(0, 0.05 - got)); // (a picture eight frames long)
  assert.ok(Math.abs(got - 0.05) < 1e-9, `${got}`);
  assert.equal(paced(s, 1 / 60, 0), 0); assert.ok(s.acc > 0.08 && s.acc <= 0.25);
  let after = 0; for (let i = 0; i < 60; i++) after += paced(s, 1 / 60, Infinity);
  assert.ok(after > 1.08 && s.acc < 1e-9, `${after}`);
});

test('the fonts of plain letters are waited for, wherever the range of one begins', async () => {
  const { facesIn, hasLetters } = await import('../js/render/standIn.js'), { readFileSync } = await import('node:fs');
  assert.ok(hasLetters() && hasLetters('U+0000-00FF, U+0131') && hasLetters('U+20-7E, U+A0-FF')); assert.ok(!hasLetters('U+100-2BA, U+2BD-2C5'));
  // (each font of the game's own has a file with them: one not waited for left the names over the runners in another)
  const all = facesIn(readFileSync(new URL('../css/style.css', import.meta.url), 'utf8'), 'http://x/css/style.css'), key = (/** @type {any} */ f) => `${f.family} ${f.d.weight}`;
  assert.ok(all.length > 5);
  for (const k of new Set(all.map(key))) assert.ok(all.some((f) => key(f) === k && hasLetters(f.d.unicodeRange)), k);
});
