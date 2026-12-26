// Real State results by class, js/data/stateResults.js, from tools/stateResults.json (every time with its source: the associations' results,
// their timers' or MileSplit's pages).
//   node scripts/stateResults.mjs        after a change in tools/stateResults.json
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function stateResultsFile() {
  const all = JSON.parse(fs.readFileSync(new URL('../tools/stateResults.json', import.meta.url), 'utf8'));
  const js = (/** @type {any} */ v) => JSON.stringify(v).replace(/"/g, "'").replace(/,/g, ', ');
  const lines = Object.entries(all).map(([st, s]) => {
    const by = s.classes.map((/** @type {any} */ c) => {
      const sexes = ['hsB', 'hsG'].map((d) => {
        const evs = ['800', '1600', '3200', 'xc'].map((e) => {
          const r = s.rows.filter((/** @type {any} */ x) => x[0] === c && x[1] === d && x[2] === e).sort((/** @type {any} */ a, /** @type {any} */ b) => b[3] - a[3]);
          return r.length ? `${e}: ${js(r.map((/** @type {any} */ x) => { const o = s.src[x[6]]; return e === 'xc' ? [x[3], x[4], x[5], o.meters ?? null, o.course ?? null] : x.slice(3, 6); }))}` : '';
        }).filter(Boolean);
        return evs.length ? `${d}: { ${evs.join(', ')} }` : '';
      }).filter(Boolean);
      return `    ${js(c ?? 'all')}: { ${sexes.join(',\n      ')} },`;
    });
    return `  ${st}: {\n${by.join('\n')}\n  },`;
  });
  return `// Made by scripts/stateResults.mjs from tools/stateResults.json, which has the source of every time: don't change it here.
// Real State meets, state by state and class by class, the largest class first ('all': one class; 'MOC': the meet of champions, or a race all classes run together).
// Each race: [year, winner, 8th place], the newest year first, in seconds; 8th is null where fewer finished. 1600 and 3200 are 1500 and 3000 m, or the mile
// and two miles, where the state runs those (stateMeets.js, runs; Vermont too). xc: [year, winner, 8th place, meters (null: not said), our course or null].
// What isn't there was not found.

/** @typedef {[number, number, number | null]} StateRace */
/** @typedef {[number, number, number | null, number | null, string | null]} StateXc */
/** @typedef {{ 800?: StateRace[], 1600?: StateRace[], 3200?: StateRace[], xc?: StateXc[] }} StateRaces */

export const STATE_RESULTS = /** @type {Record<string, Record<string, { hsB?: StateRaces, hsG?: StateRaces }>>} */ ({
${lines.join('\n')}
});
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) fs.writeFileSync(fileURLToPath(new URL('../js/data/stateResults.js', import.meta.url)), stateResultsFile());
