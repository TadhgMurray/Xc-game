// The time of year of a race with no date of its own (sim/timeOfYear.js): picked, random, or the day's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COURSES, courseById } from '../js/data/courses.js';
import { dayFor, wxChoices } from '../js/sim/forecast.js';
import { QUARTERS, cleanTime, hasTimes, monthFor, monthOfDay, wxThen } from '../js/sim/timeOfYear.js';
import { seasonOf, seasonTheme } from '../js/render/seasons.js';
import { SEASON } from '../js/sim/weather.js';

const XC = COURSES.filter(hasTimes);
test('time of year: a course looks as the season picked, on both sides of the equator', () => {
  const want = { spring: ['spring', 'rains', 'gold'], summer: ['green', 'gold', 'turn'], fall: ['turn', 'peak', 'late', 'gold', 'dusk', 'bare'], winter: ['bare', 'dusk', 'first', 'rains', 'late'] };
  assert.ok(XC.length > 150);
  for (const c of XC) for (const q of Object.keys(QUARTERS)) for (let i = 0; i < 6; i++) {
    const m = monthFor(c, i * 7919 + 3, q); assert.ok(m >= 1 && m < 13.01, `${c.id} ${q} ${m}`);
    const s = seasonOf(c, m); assert.ok(s === null || want[q].includes(s), `${c.id} ${q} ${m} ${s}`);
  }
});
test('time of year: random is its own meet\'s often, and all the rest too; one seed, one month', () => {
  const c = courseById('vcp'), ms = Array.from({ length: 400 }, (_, i) => monthFor(c, i, 'random')), own = ms.filter((m) => m === SEASON.vcp[1]).length;
  assert.ok(own > 110 && own < 210, String(own)); assert.equal(new Set(ms.map((m) => seasonOf(c, m))).size, 6);
  assert.equal(monthFor(c, 5, 'random'), monthFor(c, 5, 'random'));
  assert.equal(monthFor(c, 5, undefined), null); assert.equal(monthFor(courseById('hayward'), 5, 'fall'), null); assert.equal(cleanTime('constructor'), null);
});
test('time of year: the day has its month, is colder in winter, and picked snow doesn\'t fall in summer', () => {
  const c = courseById('griak'), mean = (q) => { let t = 0; for (let i = 0; i < 60; i++) { const { forecast: f } = dayFor(c, i, 'random', 'day', q); assert.ok(f.month); t += f.temp; } return t / 60; };
  const [w, s] = [mean('winter'), mean('summer')]; assert.ok(s - w > 18, `${w} ${s}`);
  for (const k of XC) for (const [wx] of wxChoices(k)) {
    if (wx === 'snow') { assert.ok(!wxThen(k, 'summer', wx), k.id); for (let i = 0; i < 4; i++) assert.ok(!['green'].includes(seasonOf(k, monthFor(k, i, 'random', wx))), k.id); }
    assert.ok(wxThen(k, 'random', wx));
  }
  assert.equal('month' in dayFor(c, 1, 'random', 'day').forecast, false, 'one with nothing picked is as it was');
});
test('time of year: the race of the day has the day\'s own', () => {
  assert.equal(monthOfDay(20819), 1); assert.ok(Math.abs(monthOfDay(20819 + 200) - 7.6) < 0.1);
});
test('time of year: straw grass is green in the summer, but not in dry country', () => {
  const th = courseById('osu').theme, g = (h) => parseInt(h.slice(3, 5), 16) - parseInt(h.slice(1, 3), 16);
  assert.ok(g(seasonTheme(th, 'green').grass) > 20); assert.ok(g(seasonTheme(th, 'green', false, true).grass) < 10); assert.ok(g(seasonTheme(th, 'bare').grass) < 4);
});
