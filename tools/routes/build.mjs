// The real race routes (tools/routes/<course>.json) as the game reads them: js/data/routes.js.   node tools/routes/build.mjs
//
// A course's JSON: "pieces" { name: { terrain, width, from, to, map: [[x, y], ...] in the course's map units, elev: [[m along, m], ...] } },
// ground the traced lap doesn't have; and "races" { meters: { run: [["lap", from, to], ["piece"], ["piece", "back"], ...], source, note, ours } } (the note is for whoever reads the file: the game doesn't take it;
// ours: true where no race of that length is run there, so the route is the game's own, and source then says in a few words how it goes; or why, where one is run but the map can't tell its way),
// the stretches a race of that length runs, in order: ["lap", from, to, "back"] is run backwards, and without "back" from more than to goes on past the lap's end.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TERRAIN, courseById } from '../../js/data/courses.js';

/** what a map calls ground the game knows by another name @type {Record<string, string>} */
const GROUND = { trail: 'dirt', path: 'dirt', road: 'paved' };
const dir = fileURLToPath(new URL('.', import.meta.url)), out = [], num = (/** @type {number} */ v, k = 100) => Math.round(v * k) / k;
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(dir + f, 'utf8')), c = courseById(d.id);
  for (const p of Object.values(d.pieces)) if (!TERRAIN[GROUND[p.terrain] ?? p.terrain]) throw new Error(`${d.id}: ground "${p.terrain}"`);
  if (!c) { console.log(`${d.id}: no such course`); continue; }
  if (Math.round(c.lap) !== Math.round(d.lap)) throw new Error(`${d.id}: traced on a lap of ${d.lap} m, the course's is ${c.lap}`);
  // (a second piece of the same ground is "Name 2" in the file and "Name" in the race)
  const names = Object.keys(d.pieces), P = names.map((n) => { const p = d.pieces[n]; return [n.replace(/ \d+$/, ''), GROUND[p.terrain] ?? p.terrain, p.width, p.map.flat().map((v) => num(v)), p.elev.map((e) => e.map((v) => num(v, 10)))]; });
  const R = Object.entries(d.races).map(([D, r]) => {
    const run = r.run.map(([n, a, b, way]) => {
      if (n === 'lap') return way === 'back' || b > a ? [a, b] : [a, b + c.lap];
      const i = names.indexOf(n);
      if (i < 0) throw new Error(`${d.id} ${D}: no piece "${n}"`);
      return a === 'back' ? -1 - i : i;
    });
    // on past the lap's end written as two: one stretch
    for (let i = run.length - 1; i > 0; i--) { const u = run[i - 1], v = run[i]; if (Array.isArray(u) && Array.isArray(v) && u[1] === c.lap && u[0] < c.lap && v[0] === 0 && v[1] > 0 && v[1] <= c.lap) run.splice(i - 1, 2, [u[0], c.lap + v[1]]); }
    return `${D}: ${JSON.stringify({ run, by: r.source, ...(r.ours && { ours: typeof r.ours === 'string' ? r.ours : 1 }) })}`;
  });
  out.push(`  ${d.id}: { pieces: ${JSON.stringify(P)},\n    races: { ${R.join(',\n      ')} } },`);
}
fs.writeFileSync(new URL('../../js/data/routes.js', import.meta.url), `// The ground each race really covers, by its length (made by tools/routes/build.mjs from tools/routes/*.json: change those).
// pieces: ground the traced lap doesn't have: name, terrain, width, its line (map units: x, y, x, y ...), heights ([m along, m]).
// races: run: stretches of the lap [from, to] (from more than to: backwards; to past the lap's end: on from its start) and pieces by number (-1 - number: backwards),
// in the order they're run; by: the map it's from; ours: 1: nobody's map, a route of the game's own (by: how it goes), or why it is, where there is such a race.

/** @typedef {[string, import('../sim/types.js').Terrain, number, number[], [number, number][]]} Piece */
/** @typedef {{ run: (number | [number, number])[], by: string, ours?: 1 | string }} RealRace */
/** @type {Record<string, { pieces: Piece[], races: Record<number, RealRace> }>} */
export const ROUTES = /** @type {any} */ ({
${out.join('\n')}
});
`);
console.log(out.length, 'courses');
