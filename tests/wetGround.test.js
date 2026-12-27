import test from 'node:test';
import assert from 'node:assert/strict';
import { poolMap, seenBelow, wetness, wetShader } from '../js/render/wetGround.js';
import { FS } from '../js/render/chaseGL.js';
import { scenePalette } from '../js/render/pixel.js';
import { COURSES } from '../js/data/courses.js';

const day = (o) => { const w = { rain: 0, snow: 0, snowing: false, wet: 0, ...o }; return { w, state: () => w }; };

test('wet ground: none on a dry day, however soft the grass is, and it stays when the rain stops', () => {
  assert.equal(wetness(day({ wet: 0.45 }), 'clear'), 0);
  assert.equal(wetness(day({ rain: 0.5, snowing: true }), 'clear'), 0);
  const light = wetness(day({ rain: 0.15 }), 'clear');
  assert.ok(light > 0.35 && light < 0.6, String(light)); // (a drizzle's road is plainly wet)
  const d = day({ rain: 0.5 }), k = wetness(d, 'clear');
  assert.ok(k > 0.6 && k <= 1, String(k));
  d.w.rain = 0;
  assert.ok(wetness(d, 'clear') > k * 0.6);
  assert.ok(wetness(null, 'rain') > 0 && !wetness(null, 'clear'));
});
test('wet ground: runners are seen in roads and tracks only, near by', () => {
  assert.ok(seenBelow(0.9, 'paved', 10) > 0.3 && seenBelow(0.9, 'track', 10) > 0.3);
  for (const [wet, t, d] of [[0.9, 'grass', 10], [0.9, 'gravel', 10], [0.9, 'paved', 29], [0, 'paved', 10]]) assert.equal(seenBelow(wet, t, d), 0);
});
test('wet ground: water stands in some places, and the map of them meets itself', () => {
  const N = 256, M = poolMap(N), at = (x, y) => M[(y * N + x) * 2] / 255;
  let on = 0, jump = 0;
  for (let y = 0; y < N; y++) { jump = Math.max(jump, Math.abs(at(0, y) - at(N - 1, y)), Math.abs(at(y, 0) - at(y, N - 1))); for (let x = 0; x < N; x++) on += Number(at(x, y) > 0.62); }
  assert.ok(on > N * N * 0.05 && on < N * N * 0.5, `${on / N / N}`);
  assert.ok(jump < 0.2, String(jump));
});
test('wet ground: its shader is the dry one with the wet added', () => {
  const wet = wetShader(FS), at = wet.indexOf('  c = wetOf(c, gW, gN);\n');
  assert.ok(at > wet.indexOf('void main() {') && at < wet.lastIndexOf('#ifdef SNOW'), 'on every day, snow or none');
  assert.ok(wet.indexOf('vec3 wetOf(') > 0 && wet.indexOf('vec3 wetOf(') < wet.indexOf('void main() {'));
});
test('wet ground: a track has shades of its own in the rain, and a dry gray day is as it was', () => {
  const c = COURSES.find((q) => q.id === 'mtsac');
  assert.ok(scenePalette(c.theme, c, 'wet').length > scenePalette(c.theme, c, true).length);
});
