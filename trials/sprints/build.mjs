// The trial as a page of its own: node trials/sprints/build.mjs <out>. The game's drawing files it needs are copied, a few of them with a line
// or two changed (PATCH); nothing of the game itself is touched.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..'), out = path.resolve(process.argv[2]);
const HOOK = "from '../../trial/draw.js';\n";
/** @type {Record<string, [string, string][]>} what is changed: [was, now], each found once */
const PATCH = {
  'js/data/oval.js': [['bank: o.bank ?? 0, indoor: true };', 'bank: o.bank ?? 0, indoor: !o.outdoor };']],
  'js/render/trackPaint.js': [["    : [\n      [0, 7.04, '#ffffff', 'line', 2], // 400 m start", "    : course.painted ? course.painted : [\n      [0, 7.04, '#ffffff', 'line', 2], // 400 m start"]],
  'js/render/scene.js': [['    r.phase += d;\n', '    if (!r.tp) r.phase += d;\n'],
    ['ppm * (this.course.track ? 0.3 : 0.42)', 'ppm * (this.race.trial ? 0.54 : this.course.track ? 0.3 : 0.42)'],
    ['  drawLabels(ctx, s0, s1, dt = 0.016) {\n', '  drawLabels(ctx, s0, s1, dt = 0.016) {\n    if (this.race.trial) return;\n']],
  'js/render/pixelPeople.js': [
    ['  side(ctx, r, x, y, kpx, o, poseFn) {\n', '  side(ctx, r, x, y, kpx, o, poseFn) {\n    if (r.tp) return sideFigure(this, ctx, r, x, y, kpx);\n'],
    ['  back(ctx, r, x, y, s, o, ang = 0) {\n', '  back(ctx, r, x, y, s, o, ang = 0) {\n    if (r.tp) return backFigure(this, ctx, r, x, y, s);\n']],
  'js/render/chase.js': [['    if (race.steeple) items.push(...chaseItems(this, cs, sMax));\n', '    if (race.trial) items.push(...chaseThings(this, cs, sMax));\n    if (race.steeple) items.push(...chaseItems(this, cs, sMax));\n'],
    ["      case 'mast': case 'board':", "      case 'trial': return chaseThing(this, ctx, it, F.fog);\n      case 'mast': case 'board':"]],
  'js/render/sideView.js': [['  vis.sort((a, b) => (b.dep ?? 0) - (a.dep ?? 0));\n', '  const near = (r) => (race.trial && r.isPlayer ? -1 : r.dep ?? 0); // (in the trial you are on top of the rest)\n  vis.sort((a, b) => near(b) - near(a));\n'],
    ['  if (race.steeple) bales.push(...sideItems(sc, s0, s1));', '  if (race.trial) bales.push(...sideThings(sc, s0, s1));\n  if (race.steeple) bales.push(...sideItems(sc, s0, s1));']],
};
const NEED = { 'js/render/pixelPeople.js': 'sideFigure, backFigure', 'js/render/chase.js': 'chaseThings, chaseThing', 'js/render/sideView.js': 'sideThings' };
/** cross country's own land and maps, megabytes no track asks for: the names kept, with nothing in them */
const EMPTY = ['js/data/xcCourses2.js', 'js/data/aerials.js', 'js/data/routes.js', 'js/data/horizons.js'];

const seen = new Set();
/** @param {string} f from the root */
function take(f) {
  if (seen.has(f)) return;
  seen.add(f);
  let t = fs.readFileSync(path.join(root, f), 'utf8');
  for (const [a, b] of PATCH[f] ?? []) { if (t.split(a).length !== 2) throw new Error(`${f}: not found once: ${a}`); t = t.replace(a, () => b); }
  if (NEED[f]) t = `import { ${NEED[f]} } ${HOOK}${t}`;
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
for (const f of ['js/render/scene.js', 'js/render/chase.js', 'js/render/runner.js', 'js/render/sceneryShared.js', 'js/sim/race.js', 'js/game/fields.js', 'js/data/courses.js', 'js/util.js', 'js/spriteWorker.js']) take(f);
for (const f of ['sim.js', 'poses.js', 'draw.js', 'game.js']) put(`trial/${f}`, fs.readFileSync(path.join(here, f), 'utf8'));
put('index.html', fs.readFileSync(path.join(here, 'index.html'), 'utf8'));
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const f of ['jersey15-latin', 'archivo-latin', 'barlow-condensed-800-latin']) fs.copyFileSync(path.join(root, `fonts/${f}.woff2`), path.join(out, `fonts/${f}.woff2`));
let n = 0; for (const f of seen) n += fs.statSync(path.join(out, f)).size;
console.log(`${seen.size} of the game's files, ${(n / 1e6).toFixed(1)} MB`);
