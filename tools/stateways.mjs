// Makes js/data/stateWays.js, just the numbers a career needs, from js/data/stateMeets.js (which keeps every state's notes and
// sources, and isn't loaded in the game). Run it after a change there: node tools/stateways.mjs. tests/stateWays.test.js
// checks the two agree.
import { writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';
import { STATE_MEETS } from '../js/data/stateMeets.js';

/** @typedef {import('../js/data/stateMeets.js').StatePart} StatePart */
const NAMES = /** @type {Record<string, string>} */ ({ 'CIF Section Finals': 'Section Finals', 'PIAA District Championship': 'District Championship',
  'Section championship / State qualifier': 'Section championship', 'Section State qualifier': 'Section qualifier', 'League/Sub-district': 'League',
  'District/Regional': 'District', 'North/South': 'North/South State', 'State qualifying meet': 'State qualifier' });
/** A round's name, short enough for the schedule. @param {string} n */
const clean = (n) => { const x = n.replace(/\s*\(.*\)$/, ''); return NAMES[x] ?? x; };
/** A time for the distance the state runs, as one for ours (New York's girls run 1500 m; ours is the 1600). @param {StatePart} p @param {'hsB' | 'hsG'} d */
function times(p, d) {
  const t = p.std?.[d];
  return t && Object.fromEntries(Object.entries(t).map(([ev, s]) => {
    const ran = p.runs?.[d]?.[ev];
    return [ev, Math.round(100 * (ran ? s * (Number(ev) / ran) ** 1.06 : s)) / 100];
  }));
}
/** @param {StatePart | null} p @param {boolean} track */
function part(p, track) {
  if (!p) return null;
  const rounds = p.rounds.filter((r) => !r.season).map((r) => (track
    ? { name: clean(r.name), top: r.places ?? r.range?.places ?? null }
    : { name: clean(r.name), teams: r.teams ?? r.range?.teams ?? null, indiv: r.indiv ?? r.range?.indiv ?? null, ...(r.kind === 'top' ? { any: 1 } : {}) }));
  const std = p.std && { use: p.std.use, ...(p.std.max ? { max: p.std.max } : {}), hsB: times(p, 'hsB'), hsG: times(p, 'hsG') };
  return { cls: p.cls, rounds, ...(std ? { std } : {}), ...(p.wild ? { wild: p.wild } : {}), ...(p.list ? { list: p.list } : {}) };
}
/** The file's text. */
export function waysText() {
  const rows = Object.entries(STATE_MEETS).map(([k, s]) => `  ${k}: ${JSON.stringify({ course: s.course, xc: part(s.xc, false), tf: part(s.tf, true) })
    .replace(/"([A-Za-z]\w*)":/g, '$1:').replace(/"(\d+)":/g, '$1:').replace(/"/g, "'")},`);
  return `// How a runner gets to State in each state, for a career: only the numbers. Made by tools/stateways.mjs from js/data/stateMeets.js,
// which has the sources and says what each number means. Don't edit it here.
// top, teams, indiv: how many go on from one meet of a round ([least, most] where it goes by section; null: not known). any: the
// first runners go on whether or not their team does. max: the time lets in this many more, the next to finish.

/** @typedef {number | number[] | null} Many */
/** @typedef {{ name: string, teams: Many, indiv: Many, any?: number }} XcRound */
/** @typedef {{ name: string, top: Many | Record<string, number> }} TrackRound */
/** @typedef {{ use: string, max?: number, hsB?: Record<string, number>, hsG?: Record<string, number> }} Std */
/** @typedef {{ course: string | null, xc: { cls: string | null, rounds: XcRound[] } | null,
 *   tf: { cls: string | null, rounds: TrackRound[], std?: Std, wild?: number, list?: number } | null }} StateWay */

export const STATE_WAYS = /** @type {Record<string, StateWay>} */ ({
${rows.join('\n')}
});
`;
}
export const OUT = new URL('../js/data/stateWays.js', import.meta.url);
if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(OUT, waysText());
