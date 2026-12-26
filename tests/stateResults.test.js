// Real State results (js/data/stateResults.js): made from tools/stateResults.json, every time has its source, and the times are times a runner could run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATE_RESULTS } from '../js/data/stateResults.js';
import { STATE_MEETS } from '../js/data/stateMeets.js';
import { COURSES } from '../js/data/courses.js';
import { stateResultsFile } from '../scripts/stateResults.mjs';

const RAW = JSON.parse(readFileSync(new URL('../tools/stateResults.json', import.meta.url), 'utf8'));

test('state results: the file is the one the script makes', () => {
  assert.equal(readFileSync(new URL('../js/data/stateResults.js', import.meta.url), 'utf8'), stateResultsFile());
});

test('state results: every row has a source of its year, and the qualifying class is one of them', () => {
  for (const [st, s] of Object.entries(RAW)) {
    assert.ok(STATE_MEETS[st], st);
    for (const r of s.rows) {
      const o = s.src[r[6]];
      assert.ok(o && /^https?:\/\//.test(o.url), `${st} ${r}: no source`);
      assert.equal(o.year, r[3], `${st} ${r}`);
      assert.ok(s.classes.includes(r[0]), `${st} ${r[0]}`);
      // a distance that isn't ours is one stateMeets.js knows about
      const runs = STATE_MEETS[st].tf?.runs?.[r[1]]?.[r[2]];
      if (r[7] && r[7] !== +r[2] && STATE_MEETS[st].tf) assert.ok(runs && Math.abs(runs - r[7]) < 2, `${st} ${r}: runs ${runs}`);
    }
    for (const c of [STATE_MEETS[st].xc?.cls, STATE_MEETS[st].tf?.cls]) if (c) assert.ok(s.classes.includes(c) || s.classes.length === 1, `${st}: no ${c} in ${s.classes}`);
  }
});

test('state results: winners a runner could be, 8th behind them, on courses we have', () => {
  /** @type {Record<string, number[]>} */
  const T = { hsB800: [105, 150], hsB1600: [215, 330], hsB3200: [480, 780], hsG800: [120, 190], hsG1600: [250, 430], hsG3200: [540, 960] };
  for (const [st, classes] of Object.entries(STATE_RESULTS)) for (const [c, sexes] of Object.entries(classes)) {
    for (const d of /** @type {const} */ (['hsB', 'hsG'])) for (const [e, races] of Object.entries(sexes[d] ?? {})) {
      let last = 9999;
      for (const [y, win, eighth, meters, course] of /** @type {any[]} */ (races)) {
        const at = `${st} ${c} ${d} ${e} ${y}`;
        assert.ok(y >= 2023 && y < last, at); last = y;
        if (eighth != null) assert.ok(eighth >= win && eighth < win * 1.6, `${at}: ${eighth} after ${win}`);
        if (e === 'xc') {
          const pace = win / (meters ?? 5000) * 1000;
          assert.ok(pace > (d === 'hsB' ? 165 : 185) && pace < (d === 'hsB' ? 250 : 320), `${at}: ${pace} s/km`);
          if (course) assert.ok(COURSES.some((x) => x.id === course), `${at}: ${course}`);
        } else assert.ok(win > T[d + e][0] && win < T[d + e][1], `${at}: ${win}`);
      }
    }
  }
});
