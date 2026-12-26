// Every course's rating at every distance raced there, worked out ahead: js/data/ratings.js (what it's for: js/sim/courseRated.js).
//   node scripts/ratings.mjs        after a course, or how a rating is worked out, has changed
// The build makes it afresh itself, so what is put up is never behind.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function ratingsFile() {
  globalThis.localStorage ??= /** @type {any} */ ({ getItem: () => null, setItem() {}, removeItem() {} });
  const { COURSES, DIVISIONS, raceDistance } = await import('../js/data/courses.js'), { ratedLine } = await import('../js/sim/courseRated.js');
  const lines = COURSES.flatMap((c) => [...new Set(Object.keys(DIVISIONS).map((d) => raceDistance(c, /** @type {any} */ (d))))].sort((a, b) => a - b).map((D) => ratedLine(c, D)));
  return `// Made by scripts/ratings.mjs: a course and a distance, the course's own number, then seconds per 5K against a flat track (15:00
// runner): all told, hills, mud, obstacles, bends, surface. Read by js/sim/courseRated.js.
export const RATED = \`
${lines.join('\n')}
\`;
`;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const f = path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/data/ratings.js'), text = await ratingsFile();
  fs.writeFileSync(f, text); console.log(`${path.relative(process.cwd(), f)}: ${text.split('\n').length - 5} ratings, ${(text.length / 1024).toFixed(1)} KB`);
}
