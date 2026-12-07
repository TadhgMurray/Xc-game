// The menus' look (js/ui/look.js): a course's colours for its header strip, and the stylesheet's
// pixel frames and contrast where text sits on the new colours.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { courseLook } = await import('../js/ui/look.js');
const { COURSES, TRACKS } = await import('../js/data/courses.js');

test('every course and stadium gives its strip four colours', () => {
  for (const c of [...COURSES, ...TRACKS]) {
    const s = courseLook(c);
    for (const k of ['--c-hills', '--c-trees', '--c-grass', '--c-lane']) assert.match(s, new RegExp(`${k}:(#[0-9a-f]{6}|transparent)`), `${c.id} ${k}`);
    assert.doesNotMatch(s, /["<>]/, 'safe inside a style attribute');
  }
  assert.match(courseLook(TRACKS[0]), /--c-lane:#/, 'a track shows its lane colour');
  assert.equal(courseLook(null), '');
});

// WCAG contrast of the stylesheet's text pairs
const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => p - q); return (y + 0.05) / (x + 0.05); };
test('text colours on the new backgrounds pass AA', () => {
  const css = fs.readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const v = (n) => css.match(new RegExp(`--${n}: (#[0-9a-f]{6})`))[1];
  const pairs = [['ink', 'paper'], ['mute', 'paper'], ['mute', 'chalk'], ['mute', 'field2'], ['ink', 'field'], ['dim', 'board'], ['dim', 'board2'], ['ink', 'hi'], ['led', 'board']];
  for (const [a, b] of pairs) assert.ok(ratio(v(a), v(b)) >= 4.5, `${a} on ${b}: ${ratio(v(a), v(b)).toFixed(2)}`);
  for (const b of ['flag', 'sel', 'good']) assert.ok(ratio('#ffffff', v(b)) >= 4.5, `white on ${b}`);
});
