// The view from the ground, before the land is made over (creatorLive.js): what was just put down, moved or raised is drawn plainly at once over the
// picture there is, and what is picked is marked. Everything through P, which knows where a place of the doc's is in the picture.

import { AREAS, BUILDINGS, JUMPS, PROPS, SURFACES, cornersOf, heightOf, lineOf, nearestOn, shoreOf } from '../game/ownCourse.js';
import { TOPS, blob, wayAt } from '../render/ownPicture.js';
import { calledOf, reachOf } from './creatorTools.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./creatorMap.js').Sel} Sel */
/** at: a place of the doc's in the picture, h meters over the land; null: behind the lens. ex: how much taller than it is the land is drawn
 * @typedef {{ at: (x: number, y: number, h?: number) => { x: number, y: number, d: number, k: number } | null, W: number, H: number, ex: number }} Pic */
/** what is marked: the picked one, what the tool can take hold of, and the brush; bare: only what is picked
 * @typedef {{ sel: Sel | null, tool: string, ring?: { x: number, y: number, r: number } | null, bare?: boolean }} Marks */
/** how tall each of PROPS is (m) @type {Record<string, number>} */
const TALL = { fans: 1.8, tent: 3, flag: 4, banner: 3, stand: 4, loos: 2.4, bus: 3.2, C: 1.5, stack: 2.6, tractor: 2.7, windmill: 14, silo: 12, scarecrow: 2, pumpkins: 0.6, logs: 1.4, rock: 1.6, table: 0.8, l: 4.5, Y: 3, K: 2.4, fountain: 2 };
const tallOf = (/** @type {string} */ k, /** @type {number[]} */ o) => (k === 'blds' ? BUILDINGS[o[2]].h : k === 'props' ? TALL[PROPS[o[2]].k] ?? 2 : k === 'trees' ? 13 : k === 'jumps' ? 1 : 0.4);

/** the same all through (a doc is put down afresh with every change) @param {any[]} a @param {any[]} b */
const same = (a, b) => a === b || String(a) === String(b);
/** what is in one list and not in the other @param {any[][]} l @param {any[][]} other */
export function fresh(l, other) {
  if (l === other) return [];
  const n = new Map(); for (const o of other) { const s = String(o); n.set(s, (n.get(s) ?? 0) + 1); }
  return l.filter((o) => { const s = String(o), c = n.get(s) ?? 0; if (c) n.set(s, c - 1); return !c; });
}
/** what is under the finger: the nearest thing the lens sees there @param {OwnDoc} doc @param {Pic} P @param {number} px @param {number} py @returns {(Sel & { x: number, y: number }) | null} */
export function under(doc, P, px, py) {
  /** @type {(Sel & { x: number, y: number }) | null} */ let best = null; let far = Infinity;
  const l = lineOf(doc);
  const tryAt = (/** @type {Sel} */ sel, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ r, /** @type {number} */ h) => {
    const p = P.at(x, y); if (!p || p.d > 420 || p.d >= far) return;
    const w = Math.max(14, r * p.k), t = Math.max(20, h * p.k);
    if (Math.abs(px - p.x) < w && py < p.y + 12 && py > p.y - t - 6) { best = { ...sel, x, y }; far = p.d; }
  };
  for (const k of /** @type {const} */ (['blds', 'props', 'trees'])) doc[k].forEach((o, i) => tryAt({ k, i }, o[0], o[1], reachOf(k, o[2]) * (k === 'blds' ? 0.75 : 1), tallOf(k, o)));
  if (l) doc.jumps.forEach((o, i) => { const q = nearestOn(l, o[0], o[1]).i; tryAt({ k: 'jumps', i }, l.X[q], l.Y[q], l.w[q] / 2, 1.2); });
  doc.fences.forEach((f, i) => { for (const e of [0, 2]) tryAt({ k: 'fences', i, end: e }, f[e], f[e + 1], 1, 1.5); });
  return best;
}

/** @param {CanvasRenderingContext2D} x @param {OwnDoc} doc as it is now @param {OwnDoc} built as the picture under it has it @param {Pic} P @param {Marks} o */
export function drawStand(x, doc, built, P, o) {
  const moved = !same(doc.hills, built.hills) || !same(doc.ponds, built.ponds) || doc.roll !== built.roll || doc.seed !== built.seed, was = moved ? heightOf(built) : null, is = was && heightOf(doc);
  const rise = (/** @type {number} */ a, /** @type {number} */ b) => (was && is ? (is(a, b) - was(a, b)) * P.ex : 0), at = (/** @type {number} */ a, /** @type {number} */ b, h = 0) => P.at(a, b, h + rise(a, b));
  const poly = (/** @type {({ x: number, y: number } | null)[]} */ L, /** @type {string} */ fill, line = '') => { if (L.length < 3 || L.some((p) => !p)) return; x.beginPath(); for (const p of L) if (p) x.lineTo(p.x, p.y); x.closePath(); x.fillStyle = fill; x.fill(); if (line) { x.strokeStyle = line; x.lineWidth = 1.5; x.stroke(); } };
  const way = (/** @type {number[][]} */ L, /** @type {string} */ c, /** @type {number} */ w, h = 0.05) => { x.beginPath(); let on = false; for (const [a, b] of L) { const p = at(a, b, h); if (!p || p.d > 500) { on = false; continue; } if (on) x.lineTo(p.x, p.y); else x.moveTo(p.x, p.y); on = true; } x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
  x.lineJoin = 'round'; x.lineCap = 'round';
  // the land
  if (moved) for (const h of [...fresh(doc.hills, built.hills), ...fresh(built.hills, doc.hills)].slice(0, 12)) mound(x, h, at, rise);
  for (const a of fresh(doc.areas, built.areas)) poly(blob(a[0], a[1], a[2]).map(([u, v]) => at(u, v, 0.05)), `${AREAS[a[3]].col}d9`);
  for (const p of fresh(doc.ponds, built.ponds)) poly(shoreOf(p, 1, 28).map(([u, v]) => at(u, v, 0.05)), '#3f78a8e0', '#76b3d6');
  if (!same(doc.pts, built.pts) || doc.loop !== built.loop) { const l = lineOf(doc); if (l) for (const e of [-1, 1]) way(Array.from({ length: Math.floor(l.n / 3) }, (_, i) => { const q = i * 3, a = wayAt(l, q) + Math.PI / 2; return [l.X[q] + Math.cos(a) * e * l.w[q] / 2, l.Y[q] + Math.sin(a) * e * l.w[q] / 2]; }), '#fffbef', 3); }
  for (const c of fresh(doc.cuts, built.cuts)) way(Array.from({ length: (c.length - 2) / 2 }, (_, i) => [c[2 + 2 * i], c[3 + 2 * i]]), SURFACES[c[0]].col, 5);
  // what is no longer there
  for (const k of /** @type {const} */ (['blds', 'props', 'trees', 'jumps', 'ponds'])) for (const o of fresh(built[k], doc[k])) { const p = at(o[0], o[1], tallOf(k, o) / 2); if (p && p.d < 300) { const r = Math.max(7, Math.min(18, p.k * 1.2)); x.lineWidth = 3; for (const c of ['#151b2e', '#fffbef']) { x.strokeStyle = c; x.beginPath(); x.moveTo(p.x - r, p.y - r); x.lineTo(p.x + r, p.y + r); x.moveTo(p.x + r, p.y - r); x.lineTo(p.x - r, p.y + r); x.stroke(); x.lineWidth = 1.5; } } }
  // what stands, far to near
  /** @type {{ d: number, go: () => void }[]} */ const L = [];
  const stand = (/** @type {number} */ a, /** @type {number} */ b, /** @type {() => void} */ go) => { const p = at(a, b); if (p && p.d < 500) L.push({ d: p.d, go }); };
  const box = (/** @type {number[][]} */ C, /** @type {number} */ h, /** @type {string} */ wall, /** @type {string} */ top) => {
    const lo = C.map(([a, b]) => at(a, b)), hi = C.map(([a, b]) => at(a, b, h)), far = (/** @type {number} */ i) => (lo[i]?.d ?? 0) + (lo[(i + 1) % 4]?.d ?? 0);
    [0, 1, 2, 3].sort((i, j) => far(j) - far(i)).slice(2).forEach((i, n) => poly([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]], wall, n ? '#0003' : '#0005'));
    poly(hi, top, '#0003');
  };
  const rect = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ w, /** @type {number} */ d, /** @type {number} */ deg) => { const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [a + (u * c - v * s) / 2, b + (u * s + v * c) / 2]); };
  for (const o of fresh(doc.blds, built.blds)) stand(o[0], o[1], () => box(cornersOf(o), BUILDINGS[o[2]].h * 0.8, ['#8a3f35', '#c9b48e', '#b5623f', '#e4dfd2', '#8d8f86'][o[2]], '#5b4a42'));
  for (const o of fresh(doc.props, built.props)) stand(o[0], o[1], () => { const { k } = PROPS[o[2]], [w, d, col, top] = TOPS[k] ?? [3, 3, '#8d6236', '#c1935c']; box(rect(o[0], o[1], Math.max(0.4, k === 'l' || k === 'flag' ? 0.3 : w), Math.max(0.4, k === 'l' || k === 'flag' ? 0.3 : d), o[3]), TALL[k] ?? 2, col, top); });
  for (const o of [...fresh(doc.trees, built.trees), ...woodsOf(fresh(doc.woods, built.woods))]) stand(o[0], o[1], () => { const p = at(o[0], o[1]), q = at(o[0], o[1], 13); if (!p || !q) return; x.strokeStyle = '#5b4330'; x.lineWidth = Math.max(1.5, 0.5 * p.k); x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(q.x, q.y + 4 * p.k); x.stroke(); x.fillStyle = '#4a7a3a'; x.beginPath(); x.ellipse(p.x, (q.y + p.y) / 2 - 2.4 * p.k, 3 * p.k, 4.6 * p.k, 0, 0, 7); x.fill(); });
  for (const f of fresh(doc.fences, built.fences)) stand((f[0] + f[2]) / 2, (f[1] + f[3]) / 2, () => { const n = Math.min(80, Math.ceil(Math.hypot(f[2] - f[0], f[3] - f[1]) / 3)), P2 = Array.from({ length: n + 1 }, (_, i) => [f[0] + ((f[2] - f[0]) * i) / n, f[1] + ((f[3] - f[1]) * i) / n]); for (const h of [0.5, 1.1]) way(P2, ['#efe6d2', '#2f5a2c', '#8b8a86', '#55606a'][f[4]], 2.5, h); for (const p of P2) { const a = at(p[0], p[1]), b = at(p[0], p[1], 1.3); if (a && b) { x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke(); } } });
  const l = same(doc.jumps, built.jumps) ? null : lineOf(doc);
  if (l) for (const j of fresh(doc.jumps, built.jumps)) {
    const { i } = nearestOn(l, j[0], j[1]), J = JUMPS[j[2]], flat = J.k !== 'hay' && J.k !== 'log', deg = (wayAt(l, i) * 180) / Math.PI;
    stand(l.X[i], l.Y[i], () => { const C = rect(l.X[i], l.Y[i], J.w, l.w[i], deg); if (flat) poly(C.map(([a, b]) => at(a, b, 0.06)), J.k === 'pit' ? '#4c3626e6' : '#3f78a8e6', '#fffbef88'); else box(C, J.k === 'log' ? 0.6 : 0.8, J.k === 'log' ? '#6d4526' : '#c9a23c', J.k === 'log' ? '#a87a4c' : '#ecd07b'); });
  }
  L.sort((a, b) => b.d - a.d); for (const o of L) o.go();
  marks(x, doc, at, o);
}
/** a hill as it will be, where it stands over the land there is; a hollow by its rings @param {CanvasRenderingContext2D} x @param {number[]} h @param {(x: number, y: number, h?: number) => { x: number, y: number, d: number } | null} at @param {(x: number, y: number) => number} rise */
function mound(x, h, at, rise) {
  const R = 7, N = 28, spot = (/** @type {number} */ i, /** @type {number} */ j) => { const a = (j / N) * Math.PI * 2, r = (i / R) * h[2] * 0.96; return [h[0] + Math.cos(a) * r, h[1] + Math.sin(a) * r]; };
  if (rise(h[0], h[1]) > 0) {
    /** @type {{ d: number, p: { x: number, y: number }[], c: string }[]} */ const Q = [];
    for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) {
      const c = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)], p = c.map(([a, b]) => at(a, b, 0.1));
      if (p.some((q) => !q)) continue;
      const P = /** @type {{ x: number, y: number, d: number }[]} */ (p), lit = 96 + Math.round(26 * Math.cos((j / N) * Math.PI * 2 + 2.4));
      Q.push({ d: P[0].d + P[2].d, p: P, c: `rgb(${lit + 12},${lit + 34},${lit - 34})` });
    }
    Q.sort((a, b) => b.d - a.d);
    x.globalAlpha = 0.62; // (what is behind it still shows)
    for (const q of Q) { x.beginPath(); for (const p of q.p) x.lineTo(p.x, p.y); x.closePath(); x.fillStyle = q.c; x.fill(); x.strokeStyle = 'rgba(255,255,240,.18)'; x.lineWidth = 1; x.stroke(); }
    x.globalAlpha = 1; return;
  }
  x.strokeStyle = '#fffbef'; x.lineWidth = 2; x.setLineDash([6, 6]);
  for (const i of [R, 4, 2]) { x.beginPath(); let on = false; for (let j = 0; j <= N; j++) { const [a, b] = spot(i, j), p = at(a, b, -rise(a, b)); if (!p) { on = false; continue; } if (on) x.lineTo(p.x, p.y); else x.moveTo(p.x, p.y); on = true; } x.stroke(); }
  x.setLineDash([]);
}
/** a few trees to stand for a wood @param {number[][]} W */
const woodsOf = (W) => W.slice(0, 40).flatMap(([a, b, r]) => Array.from({ length: Math.min(9, Math.round(r / 8)) }, (_, i) => [a + Math.cos(i * 2.4) * r * Math.sqrt((i + 0.5) / 9), b + Math.sin(i * 2.4) * r * Math.sqrt((i + 0.5) / 9)]));

/** the picked one, and what the tool in hand can take hold of @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {(x: number, y: number, h?: number) => { x: number, y: number, d: number, k: number } | null} at @param {Marks} o */
function marks(x, doc, at, { sel, tool, ring, bare = false }) {
  const tag = (/** @type {{ x: number, y: number }} */ p, /** @type {string} */ t, on = false) => { x.font = '700 13px Archivo, sans-serif'; x.textBaseline = 'middle'; const w = x.measureText(t).width + 12; x.fillStyle = on ? '#c4361f' : '#151b2e'; x.fillRect(p.x - w / 2, p.y - 11, w, 22); x.fillStyle = '#fff'; x.fillText(t, p.x - w / 2 + 6, p.y + 1); };
  const round = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ r, /** @type {[number, string][]} */ L) => { x.beginPath(); let up = false, n = 0; for (let i = 0; i <= 40; i++) { const p = at(a + Math.cos((i / 40) * 6.2832) * r, b + Math.sin((i / 40) * 6.2832) * r, 0.1); if (!p) { up = false; continue; } if (up) x.lineTo(p.x, p.y); else x.moveTo(p.x, p.y); up = true; n++; } if (n > 4) for (const [w, c] of L) { x.lineWidth = w; x.strokeStyle = c; x.stroke(); } };
  if (ring) round(ring.x, ring.y, ring.r, [[5, '#151b2e'], [2.5, '#fffbef']]);
  const dot = (/** @type {{ x: number, y: number } | null} */ p, on = false) => { if (!p) return; x.beginPath(); x.arc(p.x, p.y, on ? 9 : 7, 0, 7); x.fillStyle = on ? '#c4361f' : '#fffbef'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#151b2e'; x.stroke(); };
  if (tool === 'route' && !bare) doc.pts.forEach((p, i) => { const q = at(p[0], p[1], 0.2); if (q && q.d < 400) dot(q, sel?.k === 'pts' && sel.i === i); });
  if (tool === 'route' && !bare) for (const n of doc.names) { const q = at(n[0], n[1], 5); if (q && q.d < 400) tag(q, n[2]); }
  if (tool === 'hills' && !bare) doc.hills.forEach((h, i) => { const q = at(h[0], h[1], 3); if (q && q.d < 700) tag(q, `${h[3] > 0 ? '+' : ''}${h[3]} m`, sel?.k === 'hills' && sel.i === i); });
  if (!sel || sel.k === 'fin' || sel.k === 'pts' || sel.k === 'hills' || sel.k === 'cuts' || sel.k === 'names') return;
  const o = doc[sel.k][sel.i]; if (!o) return;
  if (sel.k === 'fences') { dot(at(o[0], o[1], 0.6)); dot(at(o[2], o[3], 0.6)); return; }
  round(o[0], o[1], sel.k === 'ponds' ? o[2] * Math.sqrt(o[3]) : reachOf(sel.k, o[2]) + 1, [[6, '#fffbef'], [3, '#c4361f']]);
  const p = at(o[0], o[1], tallOf(sel.k, o) + 1); if (p && !bare) tag({ x: Math.max(60, p.x), y: Math.max(20, p.y - 12) }, calledOf(doc, sel.k, sel.i), true);
}
