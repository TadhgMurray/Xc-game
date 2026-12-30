// Makes the courses Harrier itself has among everyone's (js/data/starterCourses.js): each laid out from the numbers here, dressed, checked and written down
// as a code. Run it again after a change to a wish here: node scripts/starters.mjs. One already raced by people should stay as it is: a new line, not an edited one.
import fs from 'node:fs';
import { RNG, clamp } from '../js/util.js';
import { JUMPS, PROPS, AREAS, BUILDINGS, cleanDoc, cutsOf, fromHouse, fromShore, heightOf, inWoods, lineOf, placeAt, raceOf, roomAt, alongOf, LAND } from '../js/game/ownCourse.js';
import { makeOne } from '../js/game/ownMake.js';
import { madeLong, troubles } from '../js/game/ownCheck.js';
import { encodeCourse } from '../js/game/ownCode.js';

const J = (l) => JUMPS.findIndex((j) => j.label === l), P = (l) => PROPS.findIndex((p) => p.label === l), A = (l) => AREAS.findIndex((a) => a.label === l), B = (l) => BUILDINGS.findIndex((b) => b.label === l);
/** jump: [what, how many]; by: what stands about, [what, how many, how far off (m)]; land: [ground, how many, size]; cut: laps the short way and all the way, 1 and 0; names: what its hills and turns are called */
const L = [
  { id: 'harvest', tops: ['Silo Hill'], name: 'Harvest Loop', look: 'midwest', season: 'fall', lap: 2500, D: 5000, wild: 1, jump: [['Hay bales', 3]], by: [['Pumpkins', 9, 7], ['Hay stack', 7, 10], ['Tractor', 2, 14], ['Silo', 1, 30], ['Scarecrow', 4, 9]], land: [['Plowed', 4, 60], ['Long grass', 3, 45]], blds: ['Barn', 'Barn'] },
  { id: 'windmill', tops: ['The Ridge', 'Windmill Hill', 'Last Climb'], name: 'Windmill Ridge', look: 'plains', season: 'summer', lap: 2700, D: 8000, wild: 3, by: [['Windmill', 6, 22], ['Boulder', 6, 8]], land: [['Long grass', 6, 70]] },
  { id: 'logjam', tops: ['Sawmill Hill'], name: 'Log Jam', look: 'northwest', season: 'spring', lap: 2500, D: 5000, wild: 2, wood: 5, jump: [['Log', 6]], by: [['Log pile', 7, 8], ['Boulder', 8, 7]] },
  { id: 'puddles', name: 'Puddle Jumper', look: 'england', season: 'spring', lap: 1500, D: 3000, wild: 0, jump: [['Little pond', 5]], by: [['Picnic table', 5, 10], ['Lamp', 8, 8]], land: [['Flowers', 5, 18]] },
  { id: 'mudbowl', tops: ['Slippery Slope'], name: 'The Mud Bowl', look: 'england', season: 'winter', lap: 2000, D: 6000, wild: 2, mud: 3, jump: [['Mud pit', 4], ['Creek', 1]], by: [['Hay stack', 4, 9]], land: [['Dirt', 5, 25]] },
  { id: 'switchback', tops: ['The Switchback', 'Lizard Hill'], name: 'Desert Switchback', look: 'desert', season: 'winter', lap: 5000, D: 5000, wild: 2, shape: 'point', by: [['Boulder', 26, 8]], land: [['Sand', 9, 50]] },
  { id: 'granite', tops: ['Granite Face', 'Thin Air', 'The Saddle'], name: 'Granite Mountain', look: 'rockies', season: 'summer', lap: 5000, D: 10000, wild: 3, wood: 3, by: [['Boulder', 22, 8], ['Log pile', 4, 9]], jump: [['Creek', 1]] },
  { id: 'figure8', name: 'Double Cross', look: 'newengland', season: 'fall', lap: 2500, D: 5000, wild: 1, shape: 'eight', by: [['Hay stack', 4, 8]], jump: [['Hay bales', 2]] },
  { id: 'twoloops', name: 'Long and Short', look: 'midwest', season: 'fall', lap: 2300, D: 5000, wild: 1, cut: [1, 0, 0], by: [['Picnic table', 6, 9]] },
  { id: 'steeple', tops: ['Church Hill'], name: 'Steeple Meadow', look: 'england', season: 'summer', lap: 1500, D: 3000, wild: 1, jump: [['Hay bales', 2], ['Log', 2], ['Little pond', 1]], blds: ['Church', 'House', 'House'], by: [['Fountain', 1, 14]], land: [['Flowers', 4, 16]] },
  { id: 'orchard', tops: ['Cider Hill'], name: 'Cider Mill', look: 'newengland', season: 'fall', lap: 2000, D: 4000, wild: 1, wood: 2, by: [['Pumpkins', 6, 7], ['Hay stack', 5, 8]], blds: ['Barn', 'House'], jump: [['Hay bales', 1]] },
  { id: 'beachrun', tops: ['Big Dune', 'Little Dune'], name: 'Dune Run', look: 'california', season: 'summer', lap: 2500, D: 5000, wild: 2, ground: 3, by: [['Boulder', 6, 8]], land: [['Sand', 12, 60]], ponds: 1 },
  { id: 'schoolyard', name: 'Schoolyard Mile', look: 'midwest', season: 'spring', lap: 1609, D: 1609, wild: 0, blds: ['School'], by: [['Playground', 1, 16], ['Soccer goal', 2, 16], ['Lamp', 6, 8]], land: [['Paved', 2, 26]] },
  { id: 'bluegrass', tops: ['Paddock Hill', 'The Bluff'], name: 'Bluegrass Classic', look: 'south', season: 'fall', lap: 2700, D: 8000, wild: 2, cut: [0, 0, 1], by: [['Hay stack', 4, 10]], blds: ['Barn'] },
  { id: 'snowbound', tops: ['Sledding Hill'], name: 'Snowbound', look: 'newengland', season: 'winter', lap: 2500, D: 5000, wild: 2, wood: 4, by: [['Log pile', 5, 8]], jump: [['Log', 2]] },
  { id: 'wildflower', name: 'Wildflower Mile', look: 'california', season: 'spring', lap: 1609, D: 1609, wild: 1, land: [['Flowers', 14, 24]], by: [['Picnic table', 3, 9]] },
  { id: 'tenmile', tops: ['County Line Hill'], name: 'County Line 10K', look: 'plains', season: 'fall', lap: 5000, D: 10000, wild: 1, by: [['Silo', 3, 30], ['Windmill', 3, 24], ['Tractor', 3, 12], ['Hay stack', 8, 9]], land: [['Plowed', 6, 80], ['Long grass', 5, 60]] },
  { id: 'creekside', tops: ['Creek Bank'], name: 'Three Creeks', look: 'south', season: 'spring', lap: 2500, D: 5000, wild: 1, wood: 3, jump: [['Creek', 3]], ponds: 2 },
  { id: 'gauntlet', tops: ['The Wall'], name: 'The Gauntlet', look: 'midwest', season: 'spring', lap: 2000, D: 6000, wild: 2, mud: 2, jump: [['Hay bales', 3], ['Log', 3], ['Little pond', 2], ['Mud pit', 2]], by: [['Hay stack', 5, 8]], land: [['Dirt', 4, 22]] },
  { id: 'parkrun', name: 'Fountain Park 5K', look: 'newengland', season: 'summer', lap: 2500, D: 5000, wild: 0, ground: 2, by: [['Fountain', 2, 13], ['Lamp', 18, 7], ['Picnic table', 8, 9], ['Playground', 1, 18]], land: [['Flowers', 6, 14], ['Mowed', 4, 50]], ponds: 2 },
  { id: 'quarry', tops: ["Miner's Climb", 'Rockslide', 'The Pit'], name: 'Old Quarry', look: 'midwest', season: 'fall', lap: 2700, D: 8000, wild: 3, by: [['Boulder', 24, 8]], land: [['Gravel', 7, 40]], ponds: 2 },
  { id: 'redwood', name: 'Tall Timber', look: 'northwest', season: 'summer', lap: 3000, D: 6000, wild: 1, wood: 7, by: [['Log pile', 5, 8]], jump: [['Log', 2]] },
  { id: 'championship', tops: ['Heartache Hill'], name: 'State Meet', look: 'midwest', season: 'fall', lap: 2500, D: 5000, wild: 1, big: 1, wide: 1 },
  { id: 'backtoback', name: 'Heartbreak Twins', look: 'california', season: 'fall', lap: 2500, D: 5000, wild: 1, twins: 1, by: [['Boulder', 5, 9]] },
  { id: 'sandpit', name: 'Sand and Stone', look: 'desert', season: 'spring', lap: 2000, D: 4000, wild: 1, ground: 3, by: [['Boulder', 14, 8]], land: [['Sand', 8, 60], ['Gravel', 4, 40]] },
  { id: 'threelaps', name: 'Triple Loop', look: 'south', season: 'fall', lap: 1700, D: 5000, wild: 1, cut: [1, 0, 1], jump: [['Hay bales', 2]], by: [['Hay stack', 3, 9]] },
];

function make(w, seed) {
  let d = makeOne(seed, { name: w.name, look: w.look, season: w.season, lap: w.lap, D: w.D, wild: w.wild, shape: w.shape ?? 'loop', wood: w.wood, ponds: w.ponds });
  if (!d) return null;
  const g = new RNG(seed * 13 + 5), upd = (x) => { d = cleanDoc({ ...d, ...x }); };
  if (w.mud != null) upd({ mud: w.mud });
  if (w.ground != null) upd({ pts: d.pts.map((p, i) => (i % 3 ? [p[0], p[1], w.ground, p[3]] : p)) });
  if (w.wide) upd({ pts: d.pts.map((p) => [p[0], p[1], p[2], 2]) });
  let l = lineOf(d), R = raceOf(d);
  const at = (p) => { const k = d.loop ? alongOf(l, d.fin) + (p / R.lap) * l.len : (p / R.lap) * l.len, a = placeAt(l, k), b = placeAt(l, k + 3), q = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: a[0], y: a[1], nx: -(b[1] - a[1]) / q, ny: (b[0] - a[0]) / q, deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI }; };
  if (w.twins) { const h = [0.3, 0.62].map((f) => at(f * R.lap)); upd({ hills: [...d.hills, ...h.map((q) => [q.x, q.y, 190, 17])], names: h.map((q, i) => [q.x, q.y, ['First Heartbreak', 'Second Heartbreak'][i]]) }); }
  if (w.cut) {
    let best = null;
    for (let i = 0; i < 90; i++) {
      const a = g.range(0.12, 0.45), b = a + g.range(0.2, 0.42); if (b > 0.88) continue;
      const u = at(a * R.lap), v = at(b * R.lap), m = [(u.x + v.x) / 2 + g.range(-40, 40), (u.y + v.y) / 2 + g.range(-40, 40)], t = cleanDoc({ ...d, cuts: [[0, 1, u.x, u.y, ...m, v.x, v.y]], order: w.cut }), c = cutsOf(t)[0]; if (!c) continue;
      const saved = c.b - c.a - c.len, off = Math.abs(saved - R.lap * 0.28) + (troubles(t).length ? 999 : 0); let near = 0; for (let j = 12; j < c.X.length - 12; j++) for (let k = 0; k < l.n; k += 4) if (Math.hypot(l.X[k] - c.X[j], l.Y[k] - c.Y[j]) < 18) near++;
      if (!best || off + near * 20 < best.s) best = { s: off + near * 20, t };
    }
    if (!best || best.s > 500) return null;
    const lap = raceOf({ ...best.t, dist: 0 }), t = Math.abs(lap.D - w.D) < 1 ? best.t : madeLong(best.t, w.D); if (!t) return null; d = t; l = lineOf(d); R = raceOf(d);
  }
  const cuts = cutsOf(d).filter(Boolean), clearOf = (x, y, r) => {
    for (let i = 0; i < l.n; i += 2) if (Math.hypot(l.X[i] - x, l.Y[i] - y) < roomAt(l, i, R, R.lap) + r) return false;
    return !cuts.some((c) => c.X.some((v, i) => Math.hypot(v - x, c.Y[i] - y) < c.w / 2 + r)) && !d.ponds.some((p) => fromShore(p, x, y) < r) && !d.blds.some((b) => fromHouse(b, x, y) < r) && !d.props.some((p) => Math.hypot(p[0] - x, p[1] - y) < PROPS[p[2]].r + r) && x > 10 && y > 10 && x < LAND - 10 && y < LAND - 10;
  };
  /** something put beside the line, as near off it as it can be, facing it */
  const beside = (label, p, off, side, o = {}) => {
    const k = P(label), q = at(p);
    for (const s of [side, -side]) for (let f = off; f < off + 46; f += 3) { const x = q.x + q.nx * s * f, y = q.y + q.ny * s * f; if (!clearOf(x, y, PROPS[k].r + 0.8) || (o.open && inWoods(d, x, y))) continue; upd({ props: [...d.props, [x, y, k, (q.deg + (s > 0 ? 180 : 0) + 720) % 360]] }); return true; }
    return false;
  };
  // the houses first, well off it
  for (const b of w.blds ?? []) for (let i = 0; i < 60; i++) { const q = at(g.range(0.1, 0.95) * R.lap), s = g.pick([-1, 1]), f = g.range(26, 60), h = [q.x + q.nx * s * f, q.y + q.ny * s * f, B(b), (Math.round(q.deg) + 360) % 180]; if (!clearOf(h[0], h[1], 20)) continue; const t = cleanDoc({ ...d, blds: [...d.blds, h] }); if (!troubles(t).length) { d = t; break; } }
  // jumps: spread out, away from the start and the finish
  const all = (w.jump ?? []).flatMap(([k, n]) => Array(n).fill(k)), order = all.map((k, i) => [k, i]).sort((a, b) => ((a[1] * 7) % 5) - ((b[1] * 7) % 5));
  order.forEach(([k], i) => { const p = R.lap * (0.14 + (0.7 * (i + 0.5)) / all.length + g.range(-0.02, 0.02)), q = at(p); upd({ jumps: [...d.jumps, [q.x, q.y, J(k)]] }); for (const s of [-1, 1]) if (g.next() < 0.7) beside('Fans', p + g.range(-4, 6), 9, s); });
  // the day of the race: tents and flags by the start and the finish, a stand, a bus or two
  const big = w.big ? 2 : 1, E = R.lap - 5;
  for (let i = 0; i < 7 * big; i++) beside('Team tent', E - 40 - i * 13, 16, i % 2 ? 1 : -1, { open: 1 });
  for (let i = 0; i < 5 * big; i++) beside('Flag', E - 12 - i * 9, 7, i % 2 ? 1 : -1);
  for (let i = 0; i < 6 * big; i++) beside('Fans', E - 8 - i * 14, 8, i % 2 ? 1 : -1);
  beside('Stand', E - 22, 14, 1); if (w.big) { beside('Stand', E - 22, 14, -1); beside('Stand', E - 50, 14, 1); }
  beside('Banner', E - 60, 9, -1); beside('Banner', R.lap * 0.5, 8, 1); beside('Toilets', E - 120, 24, 1); beside('Bus', E - 150, 26, 1); beside('Bus', E - 170, 26, 1); for (let i = 0; i < 4 * big; i++) beside('Car', E - 190 - i * 7, 26, 1);
  // a crowd at the top of the hills
  const z = heightOf(d), H = Array.from({ length: 40 }, (_, i) => { const p = ((i + 1) / 42) * R.lap, a = at(p), b = at(Math.min(R.lap, p + 60)); return { p: p + 50, up: z(b.x, b.y) - z(a.x, a.y) }; }).sort((a, b) => b.up - a.up), tops = [];
  for (const h of H) if (h.up > 3 && tops.length < 3 && tops.every((t) => Math.abs(t - h.p) > R.lap * 0.15)) { tops.push(h.p); const nm = w.tops?.[tops.length - 1]; if (nm) { const q = at(Math.max(0, h.p - 25)); upd({ names: [...d.names, [q.x, q.y, nm]] }); } beside('Fans', h.p, 8, 1); beside('Fans', h.p - 8, 8, -1); }
  // what makes it itself
  for (const [k, n, off] of w.by ?? []) for (let i = 0; i < (n > 2 ? n * 2.5 : n); i++) beside(k, g.range(0.05, 0.97) * R.lap, off + g.range(0, 6), g.pick([-1, 1]), { open: k !== 'Log pile' && k !== 'Boulder' });
  for (const [k, n, r] of w.land ?? []) for (let i = 0; i < n; i++) { const q = at(g.range(0.02, 0.98) * R.lap), s = g.pick([-1, 1]), R1 = Math.round(r * g.range(0.7, 1.3)), f = R1 + g.range(8, 30), x = q.x + q.nx * s * f, y = q.y + q.ny * s * f; if (!d.areas.some((a) => Math.hypot(a[0] - x, a[1] - y) < (a[2] + R1) * 0.8) && !d.ponds.some((p) => fromShore(p, x, y) < R1 + 4) && x > 0 && y > 0 && x < LAND && y < LAND) upd({ areas: [...d.areas, [x, y, clamp(R1, 8, 160), A(k)]] }); }
  const bad = troubles(d); return bad.length || raceOf(d).D !== w.D ? null : d;
}
const out = [];
for (const [i, w] of L.entries()) {
  let d = null, s = 0; for (; s < 60 && !d; s++) d = make(w, 1000 + i * 97 + s * 7);
  if (!d) { console.log('none for', w.name); continue; }
  const code = encodeCourse(d); out.push([w.id, code]); console.log(w.name, raceOf(d).D, 'm', d.props.length, 'things', d.jumps.length, 'jumps', code.length, 'letters', `try ${s}`);
}
const at = new URL('../js/data/starterCourses.js', import.meta.url), mine = new Set(L.map((w) => w.id)), old = fs.readFileSync(at, 'utf8').split('\n').filter((l) => !mine.has(l.match(/^  \{ id: '([^']+)'/)?.[1] ?? '')); // (those laid out by hand are left as they are)
old.splice(old.findIndex((l) => l.includes('STARTERS = [')) + 1, 0, ...out.map(([id, code]) => `  { id: '${id}', maker: 'Harrier', code: '${code}' },`));
fs.writeFileSync(at, old.join('\n'));
