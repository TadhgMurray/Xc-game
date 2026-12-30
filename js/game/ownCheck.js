// Is a player's own course (ownCourse.js) one that can be raced? What is wrong with it, in plain words, where, and what would put it right.

import { clamp } from '../util.js';
import { BUILDINGS, JUMPS, LAND, LIMITS, cutsOf, fromHouse, fromShore, heightOf, lineOf, onLap, raceOf, roomAt } from './ownCourse.js';

/** @typedef {import('./ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./ownCourse.js').Line} Line */
/** stop: it can't be raced so; at: where on the land; fix: what a press puts right, and how
 * @typedef {{ k: string, t: string, stop: boolean, at?: [number, number], fix?: { t: string, to: (doc: OwnDoc) => OwnDoc } }} Trouble */

const km = (/** @type {number} */ m) => (m >= 1000 ? `${(m / 1000).toFixed(m % 1000 ? 2 : 0)} km` : `${Math.round(m)} m`);
/** @template T @param {T[]} l @param {number} i @param {T} x @returns {T[]} */
const set = (l, i, x) => l.map((q, k) => (k === i ? x : q));

/** @param {OwnDoc} doc @returns {Trouble[]} what stops it first */
export function troubles(doc) {
  const l = lineOf(doc), race = raceOf(doc);
  if (!l || !race) return [{ k: 'few', t: doc.pts.length ? 'Tap the land again to carry the line on.' : 'Tap the land to put down the first point.', stop: true }];
  /** @type {Trouble[]} */ const out = [];
  const say = (/** @type {Trouble} */ x) => { if (out.filter((o) => o.k === x.k).length < 3) out.push(x); };
  const { lap, D } = race;
  if (doc.loop && lap < LIMITS.lap[0]) say({ k: 'short', t: `One lap is only ${km(lap)}. It has to be ${LIMITS.lap[0]} m or more.`, stop: true });
  else if (D < LIMITS.race[0]) {
    const n = Math.ceil(LIMITS.race[0] / lap);
    say({ k: 'short', t: `Too short: ${km(D)}. A race is 1 km or more.`, stop: true, ...(doc.loop && n <= LIMITS.laps ? { fix: { t: `Run ${n} laps`, to: (d) => ({ ...d, laps: n, dist: 0 }) } } : {}) });
  }
  if (lap > LIMITS.lap[1]) say({ k: 'long', t: `One lap is ${km(lap)}. ${km(LIMITS.lap[1])} is the most.`, stop: true });
  else if (D > LIMITS.race[1]) { const n = Math.floor(LIMITS.race[1] / lap); say({ k: 'long', t: `Too long: ${km(D)}. ${km(LIMITS.race[1])} is the most.`, stop: true, fix: { t: n > 1 ? `Run ${n} laps` : 'Run one lap', to: (d) => ({ ...d, laps: n, dist: 0 }) } }); }
  others(doc, l, lap, say); sharp(doc, l, say); near(l, say); onIt(doc, l, race, say); steep(doc, l, say);
  return out.sort((a, b) => Number(b.stop) - Number(a.stop));
}
/** @param {OwnDoc} doc */
export const canRace = (doc) => !troubles(doc).some((t) => t.stop);

/** its short ways and what is jumped @param {OwnDoc} doc @param {Line} l @param {number} lap @param {(t: Trouble) => void} say */
function others(doc, l, lap, say) {
  const used = new Set(doc.order);
  cutsOf(doc).forEach((c, i) => {
    const [x, y] = doc.cuts[i].slice(2, 4);
    if (!c) { say({ k: 'cut', t: 'A short way has to leave the line, come back to it further on, and stay clear of the finish.', stop: used.has(i + 1), at: [x, y], fix: { t: 'Take it away', to: (d) => without(d, i) } }); return; }
    for (let j = 0; j < c.X.length; j++) {
      const wet = doc.ponds.some((p) => fromShore(p, c.X[j], c.Y[j]) < c.w / 2 + 1), bld = doc.blds.some((b) => fromHouse(b, c.X[j], c.Y[j]) < c.w / 2 + 2);
      if (wet || bld) { say({ k: 'cut', t: wet ? 'A short way goes into the water here.' : 'A short way runs into a building here.', stop: used.has(i + 1), at: [c.X[j], c.Y[j]], fix: { t: 'Take it away', to: (d) => without(d, i) } }); return; }
    }
  });
  const J = doc.jumps.map((j) => onLap(doc, l, lap, j)), off = (/** @type {number} */ i) => ({ t: 'Take it away', to: (/** @type {OwnDoc} */ d) => ({ ...d, jumps: d.jumps.filter((_, k) => k !== i) }) });
  J.forEach((p, i) => {
    const [x, y, k] = doc.jumps[i], what = JUMPS[k].label;
    if (p === Infinity || p < 15 || p > lap - 30) say({ k: 'jump', t: `${what}: ${p === Infinity ? 'not on the line' : 'too near the start or finish'}, so it isn't used.`, stop: false, at: [x, y], fix: off(i) });
    else if (J.some((q, n) => n < i && Math.abs(q - p) < 8)) say({ k: 'jump', t: 'Two jumps are on top of each other here.', stop: false, at: [x, y], fix: off(i) });
  });
}
/** one of its short ways gone, and the laps that went that way back on the whole line @param {OwnDoc} d @param {number} i @returns {OwnDoc} */
export const without = (d, i) => { const order = d.order.map((k) => (k === i + 1 ? 0 : k > i + 1 ? k - 1 : k)); return { ...d, cuts: d.cuts.filter((_, k) => k !== i), order: order.some((k) => k) ? order : [], laps: order.length || d.laps }; };

/** corners the line couldn't be rounded off at @param {OwnDoc} doc @param {Line} l @param {(t: Trouble) => void} say */
function sharp(doc, l, say) {
  for (let i = 0, last = -99; i < l.n; i++) {
    if (l.r[i] > 3.5 + l.w[i] * 0.3 || i - last < 30) { if (l.r[i] <= 3.5 + l.w[i] * 0.3) last = i; continue; }
    last = i;
    const n = doc.pts.length, p = Math.round(l.u[i]) % n, a = doc.pts[doc.loop ? (p - 1 + n) % n : Math.max(0, p - 1)], b = doc.pts[doc.loop ? (p + 1) % n : Math.min(n - 1, p + 1)], q = doc.pts[p];
    // (eased toward the way straight past it, or, where that comes to nothing, left out)
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far = Math.hypot(q[0] - mx, q[1] - my);
    say({ k: 'sharp', t: 'Too sharp a turn. Move the points apart to open it up.', stop: true, at: [l.X[i], l.Y[i]], ...(n > 4 ? { fix: { t: 'Open it up', to: (d) => ({ ...d, pts: far > 60 ? set(d.pts, p, [q[0] + (mx - q[0]) * 0.4, q[1] + (my - q[1]) * 0.4, q[2], q[3]]) : d.pts.filter((_, k) => k !== p), fin: far > 60 || d.fin <= p ? d.fin : Math.max(0, d.fin - 1) }) } } : {}) });
  }
}
/** two stretches side by side, one on the other (crossing is fine) @param {Line} l @param {(t: Trouble) => void} say */
function near(l, say) {
  const Q = 24, /** @type {Map<number, number[]>} */ grid = new Map(), key = (/** @type {number} */ x, /** @type {number} */ y) => Math.floor(x / Q) * 4096 + Math.floor(y / Q), way = (/** @type {number} */ i) => { const a = Math.max(0, i - 2), b = Math.min(l.n - 1, i + 2), x = l.X[b] - l.X[a], y = l.Y[b] - l.Y[a], h = Math.hypot(x, y) || 1; return [x / h, y / h]; };
  let run = 0, last = -99;
  for (let i = 0; i < l.n; i += 2) {
    let hit = false;
    const x = l.X[i], y = l.Y[i], cx = Math.floor(x / Q), cy = Math.floor(y / Q), t = way(i);
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const j of grid.get((cx + a) * 4096 + cy + b) ?? []) {
      const apart = Math.abs(l.d[i] - l.d[j]), gap = l.loop ? Math.min(apart, l.len - apart) : apart;
      if (gap < 60 || Math.hypot(l.X[j] - x, l.Y[j] - y) > (l.w[i] + l.w[j]) / 2 + 1) continue;
      const u = way(j);
      if (Math.abs(t[0] * u[0] + t[1] * u[1]) > 0.86) { hit = true; break; }
    }
    const k = key(x, y), c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]);
    if (hit) { run++; if (run === 5 && i - last > 60) { last = i; say({ k: 'near', t: 'Two stretches run on top of each other here. Move one over, or let them cross squarely.', stop: true, at: [x, y] }); } } else run = Math.max(0, run - 1);
  }
}
/** water and buildings in the way @param {OwnDoc} doc @param {Line} l @param {{ lap: number, start: number }} race @param {(t: Trouble) => void} say */
function onIt(doc, l, race, say) {
  /** @param {number[]} o @param {(x: number, y: number) => number} off @param {number} room */
  const hits = (o, off, room) => { let worst = Infinity, at = -1; for (let i = 0; i < l.n; i += 2) { if (Math.abs(l.X[i] - o[0]) > 420 || Math.abs(l.Y[i] - o[1]) > 420) continue; const d = off(l.X[i], l.Y[i]) - roomAt(l, i, race, race.lap) - room; if (d < worst) { worst = d; at = i; } } return worst < 0 ? { at, by: -worst } : null; };
  /** pushed off the line, to where it is clear @param {(o: number[]) => { at: number, by: number } | null} hit @param {number[]} o @returns {number[] | null} */
  const aside = (hit, o) => {
    for (let far = 10; far < 500; far += 10) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = Math.round(o[0] + Math.cos(a) * far), y = Math.round(o[1] + Math.sin(a) * far), q = [x, y, ...o.slice(2)];
      if (x > 20 && y > 20 && x < LAND - 20 && y < LAND - 20 && !hit(q)) return q;
    }
    return null;
  };
  doc.ponds.forEach((p, i) => {
    const hit = (/** @type {number[]} */ o) => hits(o, (x, y) => fromShore(o, x, y), 2), h = hit(p);
    if (!h) return;
    const wet = fromShore(p, l.X[h.at], l.Y[h.at]) < l.w[h.at] / 2;
    say({ k: 'pond', t: wet ? 'The line goes into the water here.' : 'The water is too near the line. The start needs 60 m of open ground across.', stop: true, at: [l.X[h.at], l.Y[h.at]],
      fix: { t: 'Move the water', to: (d) => { const q = aside(hit, p); return { ...d, ponds: q ? set(d.ponds, i, q) : d.ponds.filter((_, k) => k !== i) }; } } });
  });
  doc.blds.forEach((b, i) => {
    const hit = (/** @type {number[]} */ o) => hits(o, (x, y) => fromHouse(o, x, y), 3), h = hit(b);
    if (h) say({ k: 'bld', t: `The line runs into the ${BUILDINGS[b[2]].label.toLowerCase()} here.`, stop: true, at: [l.X[h.at], l.Y[h.at]],
      fix: { t: 'Move it', to: (d) => { const q = aside(hit, b); return { ...d, blds: q ? set(d.blds, i, q) : d.blds.filter((_, k) => k !== i) }; } } });
  });
}
/** @param {OwnDoc} doc @param {Line} l @param {(t: Trouble) => void} say */
function steep(doc, l, say) {
  const z = heightOf(doc);
  let most = 0, at = 0;
  const S = 10; // (over 20 m: what a runner feels)
  /** @type {number[]} */ const Z = []; for (let i = 0; i < l.n; i += S / 2) Z.push(z(l.X[i], l.Y[i]));
  for (let i = 2; i < Z.length; i++) { const g = Math.abs(Z[i] - Z[i - 2]) / (2 * S); if (g > most) { most = g; at = (i - 1) * (S / 2); } }
  if (most > 0.2) say({ k: 'steep', t: `Very steep here: ${Math.round(most * 100)}%.`, stop: false, at: [l.X[at], l.Y[at]] });
}

/**
 * The race made this long. A loop is run around as often as it takes, stretched or shrunk a little where that makes it whole laps; else it starts
 * part of the way around. A line from one place to another is stretched or shrunk to it. @param {OwnDoc} doc @param {number} D @returns {OwnDoc | null} null: it's too far off to be
 */
export function madeLong(doc, D) {
  const l = lineOf(doc);
  if (!l) return null;
  if (doc.order.length) { const R = raceOf(doc); return R && D > 0.55 * R.D && D < 1.6 * R.D ? { ...doc, dist: D } : null; }
  const laps = doc.loop ? Math.max(1, Math.round(D / l.len)) : 1, f = D / (laps * l.len), all = { ...doc, laps: clamp(laps, 1, LIMITS.laps), dist: doc.loop ? D : 0 };
  if (doc.loop && (Math.abs(f - 1) > 0.13 || laps > LIMITS.laps)) return D / l.len <= LIMITS.laps ? all : null;
  if (Math.abs(f - 1) < 1e-9) return all;
  if (f > 2.2 || f < 0.4) return null;
  // (as near as the points can be set down: a few sizes tried, the nearest to it taken)
  let best = /** @type {OwnDoc | null} */ (null), off = Infinity, near = f;
  for (let i = 0, k = f; i < 90 && off > 0.3; i++) {
    const d = sized(all, k), m = d && lineOf(d);
    if (!d || !m) break;
    const e = D / laps - m.len;
    if (Math.abs(e) < off) { off = Math.abs(e); best = d; near = k; }
    if (i > 22) k = near * (1 + (i % 2 ? 1 : -1) * (i - 22) * 3e-5); // (around the nearest so far, a hair at a time)
    else k *= 1 + (e / m.len) * (i % 5 ? 0.9 : 0.6);
  }
  if (!best) return doc.loop ? all : null;
  const m = /** @type {Line} */ (lineOf(best));
  if (doc.loop) return { ...best, laps, dist: D };
  return Math.round(m.len) === D ? best : null;
}
/** everything on the land, further from the line's middle or nearer to it; null: off the land @param {OwnDoc} doc @param {number} k @returns {OwnDoc | null} */
function sized(doc, k) {
  const xs = doc.pts.map((p) => p[0]), ys = doc.pts.map((p) => p[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2], half = [(Math.max(...xs) - Math.min(...xs)) / 2 * k, (Math.max(...ys) - Math.min(...ys)) / 2 * k];
  if (Math.max(...half) > LAND / 2 - 42) return null;
  const to = half.map((h, i) => clamp(mid[i], h + 41, LAND - h - 41)), x = (/** @type {number} */ v) => to[0] + (v - mid[0]) * k, y = (/** @type {number} */ v) => to[1] + (v - mid[1]) * k, q = (/** @type {number} */ v) => Math.round(v * 4) / 4, r = Math.round;
  const on = (/** @type {number[]} */ o) => o[0] >= 0 && o[1] >= 0 && o[0] <= LAND && o[1] <= LAND;
  return { ...doc, pts: doc.pts.map((p) => [q(x(p[0])), q(y(p[1])), p[2], p[3]]), hills: doc.hills.map((h) => [r(x(h[0])), r(y(h[1])), r(clamp(h[2] * k, 40, 450)), h[3]]).filter(on), woods: doc.woods.map((w) => [r(x(w[0])), r(y(w[1])), r(clamp(w[2] * k, 15, 160))]).filter(on),
    trees: doc.trees.map((t) => [r(x(t[0])), r(y(t[1]))]).filter(on), ponds: doc.ponds.map((p) => [r(x(p[0])), r(y(p[1])), ...p.slice(2)]).filter(on), blds: doc.blds.map((b) => [r(x(b[0])), r(y(b[1])), ...b.slice(2)]).filter(on),
    jumps: doc.jumps.map((b) => [r(x(b[0])), r(y(b[1])), b[2]]).filter(on), props: doc.props.map((b) => [r(x(b[0])), r(y(b[1])), ...b.slice(2)]).filter(on), areas: doc.areas.map((b) => [r(x(b[0])), r(y(b[1])), r(clamp(b[2] * k, 8, 160)), b[3]]).filter(on),
    cuts: doc.cuts.map(([g, w, ...P]) => [g, w, ...P.map((v, i) => q(clamp(i % 2 ? y(v) : x(v), 40, LAND - 40)))]), names: doc.names.map((n) => /** @type {[number, number, string]} */ ([r(x(n[0])), r(y(n[1])), n[2]])).filter((n) => n[0] >= 0 && n[1] >= 0 && n[0] <= LAND && n[1] <= LAND),
    fences: doc.fences.map((f) => [r(x(f[0])), r(y(f[1])), r(x(f[2])), r(y(f[3])), f[4]]).filter((f) => on(f) && on(f.slice(2))) };
}
