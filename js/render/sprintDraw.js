// What a sprint adds to the picture of a track: the runners' poses, the starting blocks, the hurdles, and the patches in your lane that say
// when the button is wanted. The pictures of the track call it by sprintArt.js, where it is put by whoever races one (ui/sprintScreen.js).
import { drawSide, drawBack, nameOf, plainOf, kitFor } from './sprintPoses.js';
import { fillPath } from './sceneryShared.js';
import { headband } from './pixelPeople.js';
import { sprintArt } from './sprintArt.js';
import { shade } from '../util.js';

/* eslint-disable max-params -- drawing: a place, a size and what is there */
/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./sceneryShared.js').DrawnRunner & { idx: number, tp: Doing, team: any }} Drawn */
/** @typedef {import('../sim/sprintRace.js').Doing} Doing */
/** @typedef {import('../sim/sprintRace.js').SprintRace} SprintRace */
/** @typedef {{ race: SprintRace, W: number, ppm: number, sx: (s: number) => number, ly: (s: number, d: number) => number, vd: (s: number, d: number) => number, depthScale: (d: number) => number }} Side sideView.js's scene */
/** @typedef {{ x: number, y: number, k: number, d: number }} Spot */
/** @typedef {{ sc: { race: SprintRace }, hw: (s: number) => number, at: (s: number) => any, side: (p: any, d: number) => [number, number], proj: (x: number, y: number, z: number) => Spot | null, z: (s: number) => number }} Behind chase.js's */
/** @typedef {{ left: number, on: boolean, lane: number, m: number }} Closing */
/** what stands there: s where it is sorted, s0 its near end, j the lane
 * @typedef {{ s: number, s0: number, j: number } & ({ k: 'blocks' } | { k: 'hurdle', down: number, H: number } | { k: 'patch', p: import('../sim/sprintRace.js').Patch } | { k: 'ring', c: Closing })} Thing */

const box = (/** @type {number} */ k, /** @type {number} */ half, /** @type {number} */ up, low = 0.3) => { const w = Math.ceil(k * half), h = Math.ceil(k * up), d = Math.ceil(k * low) + 2; return /** @type {[number, number, number, number]} */ ([w * 2 + 2, h + d, w + 1, h]); };
/** pixelPeople.js side() and back() of a runner with a pose of ours: baked once for each, as the game's own are
 * @param {any} pp @param {Drawn} r @param {'s' | 'b'} view @param {number} kpx @param {(k: number) => [number, number, number, number]} boxOf
 * @param {(x: Ctx, X: number, Y: number, k: number, tp: Doing, ph: number) => void} draw */
function spriteOf(pp, r, view, kpx, boxOf, draw) {
  const f = pp.f, kTrue = kpx * pp.sc.dpr * f, big = Math.min(kTrue / f, pp.art.height * 0.78), k = Math.max(1, Math.round(big * 2) / 2) * f;
  const key = `T${view}${r.ath.id}|${k}|${nameOf(r.tp, r.phase)}${r.baton ?? ''}`, [tp, ph] = plainOf(r.tp, r.phase);
  const s = pp.get(key, () => pp.sprite(boxOf(k / f), (/** @type {Ctx} */ x, /** @type {number} */ X, /** @type {number} */ Y) => draw(x, X, Y, k, tp, ph), pp.ss(k), key), true);
  s.k = k;
  return [s, kTrue];
}
/** @param {any} pp @param {Ctx} ctx @param {Drawn} r @param {number} x @param {number} y @param {number} kpx */
function sideFigure(pp, ctx, r, x, y, kpx) {
  const [s, kTrue] = spriteOf(pp, r, 's', kpx, (k) => box(k, 1.45, 2.75), (c, X, Y, k, tp, ph) => {
    c.translate(X, Y); c.scale(k, -k); drawSide(c, tp, ph, r.ath.look, kitFor(r.team), { px: 1 / k, noBib: k < 14, head: k < 34 ? 1.12 : 1.05, headband: headband(r), baton: r.baton });
  });
  const was = ctx.globalAlpha; if (!r.isPlayer) ctx.globalAlpha = was * 0.72; // the rest a little fainter: which one is you is plain
  pp.put(ctx, s, x, y, kTrue); ctx.globalAlpha = was;
}
/** @param {any} pp @param {Ctx} ctx @param {Drawn} r @param {number} x @param {number} y @param {number} kpx */
function backFigure(pp, ctx, r, x, y, kpx) {
  const [s, kTrue] = spriteOf(pp, r, 'b', kpx, (k) => box(k, 0.95, 2.75, 0.35), (c, X, Y, k, tp, ph) =>
    drawBack(c, X, Y, k, tp, ph, r.ath.look, kitFor(r.team), { px: 1 / k, head: 1.1, headband: headband(r), bib: r.isPlayer, baton: r.baton }));
  pp.put(ctx, s, x, y, kTrue);
}

// ---------------------------------------------------------------- what stands on the track
const WHITE = '#f6f4ee', BAR = '#1d1d22', LEG = '#d9d6cd', GO = '#f2c230', DONE = '#2f9e4a', MISS = '#5a2418';
/** the lane's edges at race place s, from the curb @param {SprintRace} T @param {number} j @returns {[number, number]} */
const laneAt = (T, j) => [j * T.laneW, (j + 1) * T.laneW];
/** all there is between s0 and s1 @param {SprintRace} T @param {number} s0 @param {number} s1 */
function things(T, s0, s1) {
  /** @type {Thing[]} */ const L = [];
  for (const r of T.runners) {
    const j = r.lane ?? 0, S = T.place(j);
    if (S(-0.5) > s0 - 2 && S(-0.5) < s1) L.push({ s: S(-0.25), s0: S(-1.0), j, k: 'blocks' });
    if (T.hurdlesAt) for (let i = 0; i < T.hurdlesAt.length; i++) { const s = S(T.hurdlesAt[i]); if (s > s0 && s < s1) L.push({ s, s0: s, j, k: 'hurdle', down: T.downAt(r.idx, i), H: T.H }); }
  }
  for (const p of T.patches()) { const S = T.place(p.lane), a = S(p.a), b = S(p.b); if (b > s0 && a < s1) L.push({ s: b, s0: Math.max(a, s0), j: p.lane, k: 'patch', p }); }
  const c = T.closing();
  if (c) { const s = T.place(c.lane)(c.m); L.push({ s: s + 0.02, s0: s, j: c.lane, k: 'ring', c }); }
  return L;
}
const colOf = (/** @type {{ hit?: number }} */ p) => { if (p.hit === undefined) return GO; return p.hit > 0 ? DONE : MISS; };

/** from behind: items the runners are sorted among (chase.js) @param {Behind} v @param {number} cs @param {number} sMax */
function chaseThings(v, cs, sMax) {
  return things(v.sc.race, cs + 0.9, Math.min(sMax, cs + 130)).map((it) => ({ ...it, s: it.k === 'patch' ? it.s + 0.01 : it.s, k: 'sprint', it }));
}
/** @param {Behind} v @param {Ctx} ctx @param {{ it: Thing }} i @param {import('./chase.js').Fog} fog */
function chaseThing(v, ctx, { it }, fog) {
  const T = v.sc.race, [l0, l1] = laneAt(T, it.j), hw = v.hw(it.s);
  const at = (/** @type {number} */ s, /** @type {number} */ l, /** @type {number} */ h) => { const [x, y] = v.side(v.at(s), l - hw); return v.proj(x, y, v.z(s) + h); };
  const quad = (/** @type {(Spot | null)[]} */ P, /** @type {string} */ col) => { if (P.every((p) => !!p)) fillPath(ctx, col, P.flatMap((p) => [p.x, p.y])); };
  const g = at(it.s, (l0 + l1) / 2, 0);
  if (!g) return;
  const F = (/** @type {string} */ c) => fog(c, g.d);
  if (it.k === 'ring') { ring(ctx, g.x, g.y, g.k, 0.42, 0.24, it.c); return; }
  if (it.k === 'patch') {
    const a = it.s0, b = it.s, m = 0.1;
    quad([at(a, l0 + m, 0.03), at(b, l0 + m, 0.03), at(b, l1 - m, 0.03), at(a, l1 - m, 0.03)], colOf(it.p));
    const c = (a + b) / 2, q = (b - a) * 0.22; // the middle of it, spot on
    quad([at(c - q, l0 + m, 0.035), at(c + q, l0 + m, 0.035), at(c + q, l1 - m, 0.035), at(c - q, l1 - m, 0.035)], it.p.hit === undefined ? '#ffffff' : colOf(it.p));
    return;
  }
  if (it.k === 'blocks') {
    const c = (l0 + l1) / 2, s = it.s0;
    quad([at(s, c - 0.03, 0.05), at(s + 0.72, c - 0.03, 0.05), at(s + 0.72, c + 0.03, 0.05), at(s, c + 0.03, 0.05)], F('#5c6068'));
    for (const [d, sd] of [[0.42, 1], [0.12, -1]]) quad([at(s + d, c + sd * 0.03, 0.04), at(s + d, c + sd * 0.17, 0.04), at(s + d - 0.12, c + sd * 0.17, 0.2), at(s + d - 0.12, c + sd * 0.03, 0.2)], F('#2a2d33'));
    return;
  }
  const H = it.H, dn = it.down, up = (/** @type {number} */ h) => (dn ? [h * dn, Math.max(0.05, h * (1 - dn * 0.94))] : [0, h]);
  const P = (/** @type {number} */ l, /** @type {number} */ h) => { const [ds, z] = up(h); return at(it.s + ds, l, z); };
  const a = l0 + 0.06, b = l1 - 0.06, w = 0.03;
  for (const l of [a + 0.03, b - 0.03]) { quad([P(l - w, 0), P(l + w, 0), P(l + w, H - 0.05), P(l - w, H - 0.05)], F(LEG));
    const f0 = at(it.s, l, 0.02), f1 = at(it.s - 0.6, l, 0.02); if (f0 && f1) { ctx.strokeStyle = F('#a9a69d'); ctx.lineWidth = Math.max(1, 0.05 * f0.k); ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke(); } }
  const top = (/** @type {number} */ u0, /** @type {number} */ u1, /** @type {string} */ c) => quad([P(a + (b - a) * u0, H), P(a + (b - a) * u1, H), P(a + (b - a) * u1, H - 0.075), P(a + (b - a) * u0, H - 0.075)], F(c));
  top(0, 1, WHITE); top(0, 0.18, BAR); top(0.41, 0.59, BAR); top(0.82, 1, BAR);
}

/** the ring that closes on your feet as the moment comes: on the red one under you it is there left in s
 * @param {Ctx} ctx @param {number} x @param {number} y @param {number} k @param {number} r0 @param {number} flat @param {Closing} c */
function ring(ctx, x, y, k, r0, flat, c) {
  const r = (r0 + 0.04 + Math.max(0, c.left) * 1.9) * k;
  ctx.strokeStyle = c.on ? '#ffffff' : GO; ctx.lineWidth = Math.max(2, (c.on ? 0.11 : 0.075) * k);
  ctx.beginPath(); ctx.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2); ctx.stroke();
}

/** from the side: sorted by how far off they are (sideView.js) @param {Side} sc @param {number} s0 @param {number} s1 */
function sideThings(sc, s0, s1) {
  const T = sc.race;
  return things(T, s0 - 2, s1 + 2).map((it) => {
    const [l0, l1] = laneAt(T, it.j), w = T.widthM, dA = w - l0, dB = w - l1; // (dA the far edge of the lane, dB the near one)
    const dep = { patch: 99, ring: 98, hurdle: dA - 0.02, blocks: (dA + dB) / 2 + 0.01 }[it.k];
    return { s: it.s, dep, draw: (/** @type {Ctx} */ ctx) => sideThing(sc, ctx, it, dA, dB) };
  });
}
/** @param {Side} sc @param {Ctx} ctx @param {Thing} it @param {number} dA @param {number} dB */
function sideThing(sc, ctx, it, dA, dB) {
  const ppm = sc.ppm, X = (/** @type {number} */ s) => sc.sx(s), Y = (/** @type {number} */ d) => sc.ly(it.s, d), k = sc.depthScale(sc.vd(it.s, (dA + dB) / 2)) * ppm;
  if (it.k === 'ring') { ring(ctx, X(it.s), Y((dA + dB) / 2), k, 0.5, 0.26, it.c); return; }
  if (it.k === 'patch') {
    const x0 = X(it.s0), x1 = X(it.s), y0 = Y(dA - 0.1), y1 = Y(dB + 0.1), c = (x0 + x1) / 2, q = (x1 - x0) * 0.22;
    fillPath(ctx, colOf(it.p), [x0, y0, x1, y0, x1, y1, x0, y1]);
    fillPath(ctx, it.p.hit === undefined ? '#ffffff' : colOf(it.p), [c - q, y0, c + q, y0, c + q, y1, c - q, y1]);
    return;
  }
  if (it.k === 'blocks') {
    const x = X(it.s0), y = Y((dA + dB) / 2);
    ctx.fillStyle = '#5c6068'; ctx.fillRect(x, y - 0.06 * k, 0.75 * k, Math.max(1, 0.06 * k));
    for (const d of [0.44, 0.1]) fillPath(ctx, '#2a2d33', [x + d * k, y, x + (d - 0.16) * k, y - 0.24 * k, x + (d - 0.22) * k, y - 0.24 * k, x + (d - 0.1) * k, y]);
    return;
  }
  // across the lane, its far end leaning a little to the middle as a lens would have it
  const dir = Math.sign(sc.W / 2 - X(it.s)) || 1, SK = 0.16 * ppm * dir * 0.5, x = X(it.s), H = it.H * k, dn = it.down ?? 0, lay = dn * H, h = H * (1 - dn * 0.94);
  const yf = Y(dA - 0.08), yn = Y(dB + 0.08), tk = Math.max(2, 0.09 * k), wd = Math.max(1.5, 0.05 * k);
  for (const [y, sh] of [[yf, SK], [yn, -SK]]) {
    ctx.strokeStyle = y === yf ? shade(LEG, -0.15) : LEG; ctx.lineWidth = wd;
    ctx.beginPath(); ctx.moveTo(x + sh - 0.62 * k, y - 1); ctx.lineTo(x + sh, y - 1); ctx.lineTo(x + sh + lay, y - h); ctx.stroke();
  }
  const n = 5;
  for (let i = 0; i < n; i++) {
    const u = i / n, v = (i + 1) / n, xa = x + lay + SK * (1 - 2 * u), xb = x + lay + SK * (1 - 2 * v), ya = yf + (yn - yf) * u - h, yb = yf + (yn - yf) * v - h;
    fillPath(ctx, i % 2 ? WHITE : BAR, [xa - wd, ya, xa + wd, ya, xb + wd, yb, xb + wd, yb + tk, xb - wd, yb + tk, xb - wd, yb]);
  }
}

/** the pictures of a track know a sprint from here on */
export function sprintPictures() { Object.assign(sprintArt, { side: sideFigure, back: backFigure, ahead: chaseThings, thing: chaseThing, beside: sideThings }); }
