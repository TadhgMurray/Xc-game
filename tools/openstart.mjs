// How wide the ground is open at each start: no tree, water or building inside. A trial, for a start no wider than that (js/data/openStart.js).
//   node tools/openstart.mjs [course[@meters] ...] [--out FILE]
import { writeFileSync } from 'node:fs';
import { raceDistance } from '../js/data/courses.js';
import { inWater } from '../js/render/chaseRoads.js';
import { ROUTES } from '../js/data/routes.js';
import { lidarOf, lidarTrees } from '../js/render/lidar.js';
import { Track } from '../js/sim/track.js';
import { OPEN, viewOf } from './structures.mjs';

const REACH = 520, STEP = 5, KEEP = 1.2, BEND = 0.5, ROOM = 40; // (m from a trunk or a wall; how fast the ropes may come in, m a meter; a start with room)
/** how wide it is open at each 5 m from `from` to `to` of the race, by itself @param {any} v @param {Track} B @param {number} from @param {number} to */
function openAt(v, B, from, to) {
  const L = lidarOf(v.sc.course.id), W = L.osm?.water ?? [], P = lidarTrees(L).map((t) => [t.x, t.y]), out = [];
  for (const b of L.osm?.blds ?? []) for (let i = 1; i < b.length; i += 2) {
    const j = i + 2 < b.length ? i + 2 : 1, m = Math.ceil(Math.hypot(b[j] - b[i], b[j + 1] - b[i + 1]));
    for (let k = 0; k < m; k++) P.push([b[i] + (b[j] - b[i]) * k / m, b[i + 1] + (b[j + 1] - b[i + 1]) * k / m]);
  }
  for (let s = from; s <= to; s += STEP) {
    const a = v.at(s), c = v.at(s + 1), u = [c.x - a.x, c.y - a.y], g = Math.hypot(u[0], u[1]) || 1, base = B.width[Math.max(0, s)] / 2;
    let o = 60;
    for (const [x, y] of P) {
      const dx = x - a.x, dy = y - a.y; if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
      const al = (dx * u[0] + dy * u[1]) / g, l = Math.abs(dx * u[1] - dy * u[0]) / g;
      if (Math.abs(al) <= STEP * 0.7 && l > base - 0.5) o = Math.min(o, l - KEEP);
    }
    for (let l = base; l < Math.min(o, 45); l += 1) for (const k of [-1, 1]) if (W.length && inWater(W, a.x + k * l * u[1] / g, a.y - k * l * u[0] / g)) o = Math.min(o, l - KEEP);
    out.push(Math.max(2 * base, 2 * o));
  }
  return out;
}
/** with the ropes coming in no faster than people can @param {number[]} O */
const eased = (O) => O.map((_, i) => +Math.min(...O.map((w, j) => (j < i ? 1e9 : w + BEND * STEP * (j - i)))).toFixed(1));
const A = process.argv.slice(2), of = A.includes('--out') ? A[A.indexOf('--out') + 1] : null, ids = A.filter((a, i) => !a.startsWith('--') && A[i - 1] !== '--out');
/** @type {Record<string, Record<number, number[]>>} */ const R = {};
for (const a of ids.length ? ids : OPEN.map((c) => c.id)) {
  const [id, m] = a.split('@'), c = OPEN.find((q) => q.id === id); if (!c) continue;
  const seen = new Set();
  for (const div of ['colM', 'colW', 'hsB', 'proM', 'proW']) {
    const D = raceDistance(c, /** @type {any} */ (div)); if (seen.has(D) || (m && +m !== D)) continue; seen.add(D);
    try {
      const v = await viewOf(c, { div, meters: D, teams: 30 }); if (!lidarOf(id)) continue;
      const tr = v.sc.track, B = new Track(v.sc.race.course, D, { startWidth: 0 }), m = Math.floor(D * 0.08 / STEP) * STEP, own = !!ROUTES[id]?.races?.[D] || !(tr.offset > 0);
      const back = own ? 0 : Math.min(m, Math.floor(tr.offset / STEP) * STEP), all = openAt(v, B, -back, Math.max(m, REACH) + 160), E = eased(all), at = (/** @type {number} */ s) => E[(s + back) / STEP];
      const o = E.slice(back / STEP, (back + REACH) / STEP + 1), w = Array.from({ length: 41 }, (_, i) => v.hw(i * 5) * 2), cut = Math.max(...w.map((x, i) => x - (o[i] ?? 99)));
      let mv = null; for (let k = 0; k <= m && mv === null; k += STEP) { if (at(k) >= ROOM) mv = k; else if (k <= back && at(-k) >= ROOM) mv = -k; }
      console.log(id, D, 'start', (v.hw(1) * 2).toFixed(0), 'open', o[0].toFixed(0), 'narrowest of 200 m', Math.min(...o.slice(0, 41)).toFixed(0), 'cut', cut.toFixed(0), 'map', own ? 'y' : 'n', 'move', mv);
      if (cut > 1) (R[id] ??= {})[D] = o;
    } catch (e) { console.log(id, D, 'ERR', /** @type {Error} */ (e).message.slice(0, 80)); }
  }
}
if (of) writeFileSync(of, `// Made by tools/openstart.mjs: how wide (m) the ground is open around each start, each 5 m of it. A trial.\n/** @type {Record<string, Record<number, number[]>>} */\nexport const OPEN_START = ${JSON.stringify(R).replace(/"(\w+)":/g, '$1: ')};\n`);
