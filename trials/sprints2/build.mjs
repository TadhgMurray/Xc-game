// The trial as a page of its own: node trials/sprints2/build.mjs <out>. The game's own files it needs are copied as they are.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..'), out = path.resolve(process.argv[2]);
/** cross country's own land and maps, megabytes no track asks for: the names kept, with nothing in them */
const EMPTY = ['js/data/xcCourses2.js', 'js/data/aerials.js', 'js/data/routes.js', 'js/data/horizons.js'];

const seen = new Set();
/** @param {string} f from the root */
function take(f) {
  if (seen.has(f)) return;
  seen.add(f);
  let t = fs.readFileSync(path.join(root, f), 'utf8');
  if (EMPTY.includes(f)) t = emptied(f, t);
  for (const m of t.matchAll(/(?:import|export)[^'"`;]*?from\s*'(\.[^']+)'|import\s*'(\.[^']+)'/g)) { const q = path.join(path.dirname(f), m[1] ?? m[2]); if (q.startsWith('js/')) take(q); }
  put(f, t);
}
function put(f, t) { const p = path.join(out, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); }
function emptied(f, t) {
  if (process.env.WHOLE) return t;
  const names = [...t.matchAll(/^export (const|let|function) (\w+)\s*(=\s*(\[|\{|new Map|Object))?/gm)];
  return names.map(([, kind, n, , v]) => (kind === 'function' ? `export function ${n}() { return null; }` : `export const ${n} = ${v === '[' ? '[]' : v === 'new Map' ? 'new Map()' : '{}'};`)).join('\n');
}
for (const f of ['js/spriteWorker.js', 'js/render/chase.js']) take(f); // (fetched as they are wanted)
for (const f of ['ways.js', 'game.js']) { const t = fs.readFileSync(path.join(here, f), 'utf8'); put(`trials/sprints2/${f}`, t); for (const m of t.matchAll(/from '\.\.\/\.\.\/(js\/[^']+)'/g)) take(m[1]); }
put('index.html', fs.readFileSync(path.join(here, 'index.html'), 'utf8'));
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const f of ['jersey15-latin', 'archivo-latin', 'barlow-condensed-800-latin']) fs.copyFileSync(path.join(root, `fonts/${f}.woff2`), path.join(out, `fonts/${f}.woff2`));
let n = 0; for (const f of seen) n += fs.statSync(path.join(out, f)).size;
console.log(`${seen.size} of the game's files, ${(n / 1e6).toFixed(1)} MB`);
