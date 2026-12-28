// Each course against the real place: its ground's color against its aerial photograph (tools/lidar/photocolors.py), and the
// real fences and walls beside it (tools/lidar/around.py) against its own line. A dry, brown park drawn green, a course added
// without a look at either, or a wall that a moved line now runs through, fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COURSES } from '../js/data/courses.js';
import { FENCES_OF } from '../js/data/fences.js';
import { Track } from '../js/sim/track.js';
import { buildPlan } from '../js/sim/plan.js';

/** @type {Record<string, [number[], number[]]>} */
const PHOTO = JSON.parse(fs.readFileSync(new URL('./photoColors.json', import.meta.url), 'utf8'));
const OUTSIDE = COURSES.filter((c) => !c.track && !c.indoor);
const rgb = (/** @type {string} */ h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));

/** photographed in a dry or bare season, and raced in a green one, or watered */
const OUT_OF_SEASON = {
  polegreen: 'photo of dormant grass', belfast: 'photo before the grass came up', ashcreek: 'summer photo, raced in the rains', challans: 'summer photo, raced in winter',
  oaklawn: 'photo of dormant grass', spa: 'summer photo, raced in winter', galmier: 'summer photo, raced in winter', hyeres: 'summer photo, raced in winter',
  spokane: 'watered fields among dry ground',
};

/** the map has no fence, wall or hedge within reach of these */
const NO_FENCES = new Set([
  'albufeira', 'almodovar', 'amend', 'arcade', 'ashcreek', 'barge', 'bartlett', 'bigspring', 'blueriver', 'bostick', 'bourbon', 'bowdoin',
  'bucknell', 'casper', 'colfax', 'cottonwood', 'dannehl', 'deerfield', 'elgoibar', 'fanshawe', 'forestakers', 'fortdodge', 'fredonia', 'galway',
  'ganscreek', 'gcsu', 'genesee', 'hartranch', 'hopkinton', 'hpa', 'khp', 'killens', 'lockhaven', 'lubbock', 'mciver', 'nrc', 'oahu', 'oaklawn',
  'oakville', 'ohiontr', 'osage', 'parkhurst', 'plouay', 'principia', 'ridges', 'rimrock', 'riverside', 'rutledge', 'sandersferry', 'saukie',
  'shelby', 'silvercreek', 'slcrac', 'stlawrence', 'sunkenmeadow', 'timpanogos', 'toro', 'ungxc', 'walkingstick', 'wartburg', 'whitetail',
  'youthtowne', 'zimmer',
]);

test('ground that is brown in its aerial photograph is not drawn green', () => {
  for (const c of OUTSIDE) {
    const p = PHOTO[c.id]; if (!p) continue;
    const rough = rgb(c.theme.rough), grass = rgb(c.theme.grass), drawn = p[1].map((v, k) => v * (1 + (rough[k] / p[0][k] - 1) * 0.8)); // (as chaseGL.js colors the photograph)
    const real = p[1][1] / p[1][0], bad = real < 0.98 && (drawn[1] / drawn[0] > real + 0.06 || grass[1] / grass[0] > 1.03);
    assert.equal(bad, c.id in OUT_OF_SEASON, `${c.id}: green over red ${real.toFixed(2)} in the photograph, ${(drawn[1] / drawn[0]).toFixed(2)} drawn, its grass ${(grass[1] / grass[0]).toFixed(2)}`);
  }
});

test('every course has been looked at: its photograph measured, the fences round it read', () => {
  for (const c of OUTSIDE) {
    if (fs.existsSync(new URL(`../img/${c.id}-aerial.jpg`, import.meta.url))) assert.ok(PHOTO[c.id], `${c.id}: run tools/lidar/photocolors.py`);
    assert.notEqual(c.id in FENCES_OF, NO_FENCES.has(c.id), `${c.id}: run tools/lidar/around.py`);
  }
});

/** the shortest way from a point to a segment */
const off = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number[]} */ c, /** @type {number} */ k) => {
  const dx = c[k + 2] - c[k], dy = c[k + 3] - c[k + 1], t = Math.max(0, Math.min(1, ((x - c[k]) * dx + (y - c[k + 1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - c[k] - dx * t, y - c[k + 1] - dy * t);
};

test('no fence or wall stands across a course, and Woodward has its sound wall', async () => {
  for (const c of OUTSIDE) {
    if (!(c.id in FENCES_OF)) continue;
    const { FENCES } = await FENCES_OF[c.id](), p = buildPlan(c, new Track(c, c.lap, { startWidth: 50 })); let wall = 0;
    for (const [kind, , ...v] of FENCES) {
      if (kind === 'P' || v.length < 4) continue;
      for (let k = 0; k + 3 < v.length; k += 2) {
        if (kind === 's') wall += Math.hypot(v[k + 2] - v[k], v[k + 3] - v[k + 1]);
        const x0 = Math.min(v[k], v[k + 2]) - 1, x1 = Math.max(v[k], v[k + 2]) + 1, y0 = Math.min(v[k + 1], v[k + 3]) - 1, y1 = Math.max(v[k + 1], v[k + 3]) + 1;
        for (let s = 0; s < p.lap; s++) {
          const x = p.X[s], y = p.Y[s]; if (x < x0 || x > x1 || y < y0 || y > y1) continue;
          assert.ok(off(x, y, v, k) > 0.8, `${c.id}: a fence (${kind}) on the course at ${s} m: run tools/lidar/around.py after moving a line`);
        }
      }
    }
    if (c.id === 'woodward') assert.ok(wall > 600, `Woodward's sound wall is ${wall.toFixed(0)} m long`);
  }
});
