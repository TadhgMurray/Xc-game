// The usual winner and 8th of each real State meet, js/data/stateMarks.js: the middle one of the years in
// js/data/stateResults.js, which is ten times the size and needn't be loaded to race. Where a state runs the metric race
// or the mile (js/data/stateMeets.js, runs), its time is put as our distance's.
//   node scripts/stateMarks.mjs [stateResults.js] [stateMeets.js]        after more results are in
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (i, name) => (process.argv[i] ? pathToFileURL(path.resolve(process.argv[i])) : new URL(`../js/data/${name}`, import.meta.url)).href;
const { STATE_RESULTS } = await import(at(2, 'stateResults.js'));
const { STATE_MEETS } = await import(at(3, 'stateMeets.js'));

const mid = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y), n = s.length; return n ? Math.round((s[n >> 1] + s[(n - 1) >> 1]) * 5) / 10 : null; };
const lines = Object.entries(STATE_RESULTS).map(([st, classes]) => {
  const metric = { 1600: 1500, 3200: 3000 };
  const runs = STATE_MEETS[st]?.tf?.runs ?? (st === 'VT' ? { hsB: metric, hsG: metric } : {}); // (Vermont's track rules weren't found, its distances were)
  const by = Object.entries(classes).map(([cls, sexes]) => {
    const parts = Object.entries(sexes).map(([sex, evs]) => {
      const one = Object.entries(evs).filter(([, rows]) => rows.length).map(([ev, rows]) => {
        if (ev === 'xc') { // as over 5000 m, and where it was most often run
          const t = (r, x) => (x == null ? null : x * (5000 / (r[3] ?? rows.find((o) => o[3])?.[3] ?? 5000)) ** 1.07);
          const course = rows.find((r) => r[4])?.[4];
          return `xc: [${mid(rows.map((r) => t(r, r[1])))}, ${mid(rows.map((r) => t(r, r[2])))}${course ? `, '${course}'` : ''}]`;
        }
        const k = runs[sex]?.[ev] ? (Number(ev) / runs[sex][ev]) ** 1.07 : 1;
        return `${ev}: [${mid(rows.map((r) => r[1] * k))}, ${mid(rows.map((r) => (r[2] == null ? null : r[2] * k)))}]`;
      });
      return `${sex}: { ${one.join(', ')} }`;
    });
    return `    '${cls}': { ${parts.join(', ')} },`;
  });
  return `  ${st}: {\n${by.join('\n')}\n  },`;
});
fs.writeFileSync(fileURLToPath(new URL('../js/data/stateMarks.js', import.meta.url)),
  `// Made by scripts/stateMarks.mjs from js/data/stateResults.js, where every year is: don't change it here.
// The usual [winner, 8th] of each real State meet in seconds, by state, class (the largest first; 'MOC': all classes in one race) and event;
// cross country's as over 5000 m, and our course it was run on.
/** @typedef {[number, number | null]} Mark @typedef {{ 800?: Mark, 1600?: Mark, 3200?: Mark, xc?: [number, number | null, string?] }} Marks */
export const STATE_MARKS = /** @type {Record<string, Record<string, { hsB?: Marks, hsG?: Marks }>>} */ ({\n${lines.join('\n')}\n});\n`);
