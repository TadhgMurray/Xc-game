// Mt. SAC course-specific 3D scenery and track-finish rendering for the behind view (chase.js):
// Hilmer Lodge Stadium track lanes, kerb, infield turf and grandstands; Airstrip & Lot L road
// markings; wooden split-rail fences, chain-link fences, Goff's Gauntlet stadium wall, the Lot L
// overhead steel truss pedestrian bridge, Gateway Parking Structure, Reservoir Hill radio tower,
// and video-accurate tree groves.

import { shade, rgba } from '../util.js';

/** @typedef {import('./chase.js').ChaseView} View */
/** @typedef {import('./chase.js').Frame} Frame */
/** @typedef {import('./chase.js').Sample} Sample */
/** @typedef {import('./chase.js').Item} Item */
/** @typedef {import('./chase.js').Fog} Fog */
/** @typedef {CanvasRenderingContext2D} Ctx */

/** @param {number} s @param {[number, number][]} spans */
const inSpans = (s, spans) => spans.some(([a, b]) => s >= a && s <= b);

// Video-accurate Mt. SAC zones (metres along the 4,828 m 2024+ 3-mile layout)
const WOOD_L = /** @type {[number, number][]} */ ([[180, 340], [760, 900], [1460, 1620], [2810, 2970], [4290, 4470]]);
const WOOD_R = /** @type {[number, number][]} */ ([[0, 180], [180, 300], [1480, 1620], [2810, 2970], [3290, 3370]]);
const CHAIN_L = /** @type {[number, number][]} */ ([[3400, 3560]]);
const CHAIN_R = /** @type {[number, number][]} */ ([[2320, 2650]]);
const ROAD_LINES = /** @type {[number, number][]} */ ([[0, 180], [2730, 2810], [4510, 4720]]);
const GAUNTLET_WALL = /** @type {[number, number][]} */ ([[4730, 4820]]);
const GREEN_LAWN_L = /** @type {[number, number][]} */ ([[4600, 4828]]);
const TREE_GROVES = /** @type {[number, number][]} */ ([[0, 180], [1330, 1800], [2450, 2700], [3150, 3290], [3560, 3850]]);

/** Video-accurate tree density for Mt. SAC: lush groves in shaded cuts, open chaparral on hills, none in stadium.
 * @param {number} p @returns {number[][]} */
export function mtsacTreeTries(p) {
  if (p >= 4720) return []; // the Gauntlet, beside the practice field
  if (inSpans(p, TREE_GROVES)) return [[0.65, 1.5, 8], [0.45, 9, 26]];
  if (p >= 180 && p <= 1330) return [[0.06, 16, 40]]; // Valley Loop perimeter
  return []; // exposed Switchbacks ridge, Reservoir Hill, Return Airstrip, Gauntlet
}

/** Whether Mt. SAC has a permanent fence/wall at metre mm (suppresses generic XC ropes/stakes).
 * @param {number} mm */
export function mtsacFenced(mm) {
  return inSpans(mm, WOOD_L) || inSpans(mm, WOOD_R) || inSpans(mm, CHAIN_L) || inSpans(mm, CHAIN_R)
    || inSpans(mm, GAUNTLET_WALL);
}

/** Verge overrides for track-finish sections (any XC course) and Mt. SAC's viewing lawn & stadium stands.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ d: number, vw: number }} o */
export function xcSpecialVerge(v, F, a, b, { d, vw }) {
  const ctx = F.ctx, mtsac = v.sc.course.id === 'mtsac';
  if (a.terr === 'track') {
    // Hilmer Lodge Stadium: bright green turf infield on the left (-1), concrete concourse + stands on the right (+1)
    const infield = [v.edge(a, -(a.hw + vw), 0), v.edge(b, -(b.hw + vw), 0), v.edge(b, -b.hw, 0), v.edge(a, -a.hw, 0)];
    v.poly(ctx, infield, F.fog('#4a7c34', d), true);
    const apron = [v.edge(a, a.hw, 0), v.edge(b, b.hw, 0), v.edge(b, b.hw + vw, 0), v.edge(a, a.hw + vw, 0)];
    v.poly(ctx, apron, F.fog('#989a96', d), true);
    drawStadiumStands(v, F, a, b, d);
    return true;
  }
  if (mtsac && inSpans(a.s, GREEN_LAWN_L)) {
    const lawn = [v.edge(a, -(a.hw + 24), 0.02), v.edge(b, -(b.hw + 24), 0.02), v.edge(b, -b.hw, 0.02), v.edge(a, -a.hw, 0.02)];
    v.poly(ctx, lawn, F.fog('#4d8532', d), true);
  }
  if (mtsac && a.s >= 3780 && a.s <= 3880) drawParkingGarage(v, F, a, b, d); // the Gateway structure, by Reservoir Hill's top
  return false;
}

/** Course-surface overlays: 8-lane track markings & inner kerb on track-finish sections, plus Mt. SAC roads & fences.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
export function xcSpecialSurface(v, F, a, b, d) {
  const ctx = F.ctx;
  if (a.terr === 'track') {
    const lineCol = F.fog('#f4f1e8', d);
    ctx.strokeStyle = lineCol;
    for (let k = 0; k <= 8; k++) {
      const f = -1 + (k / 4);
      v.line(ctx, v.pt(a, a.hw * f, 0.03), v.pt(b, b.hw * f, 0.03), k === 0 || k === 8 ? 0.08 : 0.05);
    }
    const kerb = [v.edge(a, -a.hw, 0.02), v.edge(b, -b.hw, 0.02), v.edge(b, -b.hw, 0.14), v.edge(a, -a.hw, 0.14)];
    v.poly(ctx, kerb, lineCol);
    return;
  }
  if (v.sc.course.id !== 'mtsac') return;
  if (a.terr === 'dirt' && a.hw > 1.6) { // the fire roads carry a maintenance truck's two wheel ruts
    const th = v.sc.theme, rut = F.fog(shade(th.dirt, -0.09), d), lip = F.fog(shade(th.dirt, 0.06), d);
    const wob = (/** @type {Sample} */ q) => Math.sin(q.s / 23) * 0.35;
    for (const o of [-0.8, 0.8]) {
      const ca = o + wob(a), cb = o + wob(b);
      v.poly(ctx, [v.edge(a, ca - 0.17, 0.021), v.edge(b, cb - 0.17, 0.021), v.edge(b, cb + 0.17, 0.021), v.edge(a, ca + 0.17, 0.021)], rut);
      v.poly(ctx, [v.edge(a, ca + 0.17, 0.021), v.edge(b, cb + 0.17, 0.021), v.edge(b, cb + 0.26, 0.021), v.edge(a, ca + 0.26, 0.021)], lip);
    }
  }
  if (inSpans(a.s, ROAD_LINES)) {
    ctx.strokeStyle = F.fog('#e5b832', d);
    for (const o of [-0.14, 0.14]) v.line(ctx, v.pt(a, o, 0.03), v.pt(b, o, 0.03), 0.1);
    ctx.strokeStyle = F.fog('#b83a32', d);
    v.line(ctx, v.pt(a, a.hw - 0.1, 0.04), v.pt(b, b.hw - 0.1, 0.04), 0.14);
  }
  if (inSpans(a.s, WOOD_L)) drawWoodFence(v, F, a, b, { side: -1, d });
  if (inSpans(a.s, WOOD_R)) drawWoodFence(v, F, a, b, { side: 1, d });
  if (inSpans(a.s, CHAIN_L)) drawChainFence(v, F, a, b, { side: -1, d });
  if (inSpans(a.s, CHAIN_R)) drawChainFence(v, F, a, b, { side: 1, d });
  if (inSpans(a.s, GAUNTLET_WALL)) drawGauntletWall(v, F, a, b, d);
}

/** Add Mt. SAC 3D landmarks/structures along the course (Lot L overpass, Reservoir tower, Stadium lights & scoreboard).
 * @param {View} v @param {Item[]} items @param {number} cs @param {number} sMax */
export function mtsacItems(v, items, cs, sMax) {
  if (v.sc.course.id !== 'mtsac') return;
  if (2770 > cs + 1 && 2770 < sMax) items.push({ s: 2770, k: 'scn', draw: (ctx, fog) => drawOverpass(v, ctx, 2770, fog) });
  if (4100 > cs + 1 && 4100 < sMax) items.push({ s: 4100, k: 'scn', draw: (ctx, fog) => drawSummitTower(v, ctx, 4100, fog) });
  // the stadium's lights and scoreboard stand over the finish, beyond the Gauntlet
  if (4800 > cs + 1 && 4800 < sMax) items.push({ s: 4800, k: 'scn', draw: (ctx, fog) => drawScoreboard(v, ctx, 4800, fog) });
  for (let s = 4740; s <= 4820; s += 40) {
    if (s > cs + 2 && s < sMax) items.push({ s, k: 'scn', draw: (ctx, fog) => drawLightTower(v, ctx, s, fog) });
  }
}

/** Two-rail wooden split-rail fence (Airstrip, Valley Loop, Saddle, Return).
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ side: number, d: number }} o */
function drawWoodFence(v, F, a, b, { side, d }) {
  const ctx = F.ctx, col = F.fog('#9c7146', d), dark = F.fog('#6d4d2e', d);
  ctx.strokeStyle = col;
  for (const h of [0.55, 1.02]) v.line(ctx, v.pt(a, side * (a.hw + 0.35), h), v.pt(b, side * (b.hw + 0.35), h), 0.11);
  if (Math.floor(a.s / 4) !== Math.floor(b.s / 4)) {
    ctx.strokeStyle = dark;
    v.line(ctx, v.pt(a, side * (a.hw + 0.35), 0), v.pt(a, side * (a.hw + 0.35), 1.15), 0.13);
  }
}

/** Tall chain-link fence (Corridor & Saddle straight).
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {{ side: number, d: number }} o */
function drawChainFence(v, F, a, b, { side, d }) {
  const ctx = F.ctx, offA = side * (a.hw + 0.4), offB = side * (b.hw + 0.4);
  const mesh = [v.edge(a, offA, 0), v.edge(b, offB, 0), v.edge(b, offB, 2.2), v.edge(a, offA, 2.2)];
  v.poly(ctx, mesh, rgba('#8b9398', 0.24));
  ctx.strokeStyle = F.fog('#aeb5b8', d);
  v.line(ctx, v.pt(a, offA, 2.2), v.pt(b, offB, 2.2), 0.08);
  if (Math.floor(a.s / 5) !== Math.floor(b.s / 5)) v.line(ctx, v.pt(a, offA, 0), v.pt(a, offA, 2.25), 0.08);
}

/** Goff's Gauntlet white retaining wall + black wrought-iron stadium fence on the right.
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
function drawGauntletWall(v, F, a, b, d) {
  const ctx = F.ctx, oa = a.hw + 0.35, ob = b.hw + 0.35;
  v.poly(ctx, [v.edge(a, oa, 0), v.edge(b, ob, 0), v.edge(b, ob, 1.15), v.edge(a, oa, 1.15)], F.fog('#dcd8ce', d));
  ctx.strokeStyle = F.fog('#1f2328', d);
  v.line(ctx, v.pt(a, oa, 2.55), v.pt(b, ob, 2.55), 0.09);
  v.line(ctx, v.pt(a, oa, 1.85), v.pt(b, ob, 1.85), 0.06);
  if (Math.floor(a.s / 3) !== Math.floor(b.s / 3)) v.line(ctx, v.pt(a, oa, 1.15), v.pt(a, oa, 2.6), 0.08);
}

/** Tiered Hilmer Lodge Stadium grandstands outside the track (+1 side).
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
function drawStadiumStands(v, F, a, b, d) {
  const ctx = F.ctx, o0 = a.hw + 3.5, o1 = b.hw + 3.5;
  // lower concrete wall, blue-red tiered seating, upper concourse
  v.poly(ctx, [v.edge(a, o0, 0), v.edge(b, o1, 0), v.edge(b, o1, 1.8), v.edge(a, o0, 1.8)], F.fog('#c8c6be', d));
  v.poly(ctx, [v.edge(a, o0, 1.8), v.edge(b, o1, 1.8), v.edge(b, o1 + 14, 11.5), v.edge(a, o0 + 14, 11.5)], F.fog('#445b78', d));
  v.poly(ctx, [v.edge(a, o0 + 14, 11.5), v.edge(b, o1 + 14, 11.5), v.edge(b, o1 + 16, 13.5), v.edge(a, o0 + 16, 13.5)], F.fog('#e4e2dc', d));
  ctx.strokeStyle = F.fog('#c84438', d);
  for (const t of [0.25, 0.5, 0.75]) {
    v.line(ctx, v.pt(a, o0 + 14 * t, 1.8 + 9.7 * t), v.pt(b, o1 + 14 * t, 1.8 + 9.7 * t), 0.16);
  }
}

/** Gateway Parking Structure on the left of the Reservoir Hill climb (frames 8:10–8:20).
 * @param {View} v @param {Frame} F @param {Sample} a @param {Sample} b @param {number} d */
function drawParkingGarage(v, F, a, b, d) {
  const ctx = F.ctx, oa = -(a.hw + 9), ob = -(b.hw + 9);
  v.poly(ctx, [v.edge(a, oa, 0), v.edge(b, ob, 0), v.edge(b, ob, 14), v.edge(a, oa, 14)], F.fog('#c9ccd0', d));
  for (const h of [2.5, 6, 9.5]) {
    v.poly(ctx, [v.edge(a, oa, h), v.edge(b, ob, h), v.edge(b, ob, h + 1.5), v.edge(a, oa, h + 1.5)], F.fog('#2b3138', d));
  }
}

/** Steel truss pedestrian overpass spanning OVER the Lot L asphalt road (frame 5:40).
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawOverpass(v, ctx, s, fog) {
  const q = v.spot(s), hw = v.hw(s) + 1.5, p = v.pt(q, 0, 0);
  if (!p) return;
  const d = p.d, steel = fog('#4f6473', d), deck = fog('#7a8791', d), abut = fog('#b8b4aa', d);
  for (const side of [-1, 1]) {
    const a0 = v.pt(q, side * hw, 0), a1 = v.pt(q, side * (hw + 2.5), 0);
    const t0 = v.pt(q, side * hw, 5.2), t1 = v.pt(q, side * (hw + 2.5), 5.2);
    if (a0 && a1 && t0 && t1) {
      ctx.fillStyle = abut;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.lineTo(t1.x, t1.y); ctx.lineTo(t0.x, t0.y); ctx.fill();
    }
  }
  const lB = v.pt(q, -hw - 1, 5.0), rB = v.pt(q, hw + 1, 5.0), lT = v.pt(q, -hw - 1, 7.6), rT = v.pt(q, hw + 1, 7.6);
  if (!lB || !rB || !lT || !rT) return;
  ctx.fillStyle = deck;
  ctx.beginPath(); ctx.moveTo(lB.x, lB.y); ctx.lineTo(rB.x, rB.y); ctx.lineTo(rB.x, rB.y - Math.max(2, 0.45 * p.k));
  ctx.lineTo(lB.x, lB.y - Math.max(2, 0.45 * p.k)); ctx.fill();
  ctx.strokeStyle = steel; ctx.lineWidth = Math.max(1.5, 0.16 * p.k);
  ctx.beginPath(); ctx.moveTo(lB.x, lB.y); ctx.lineTo(rB.x, rB.y); ctx.moveTo(lT.x, lT.y); ctx.lineTo(rT.x, rT.y);
  for (let i = 0; i <= 6; i++) {
    const u = i / 6, bx = lB.x + (rB.x - lB.x) * u, by = lB.y + (rB.y - lB.y) * u;
    const tx = lT.x + (rT.x - lT.x) * u, ty = lT.y + (rT.y - lT.y) * u;
    ctx.moveTo(bx, by); ctx.lineTo(tx, ty);
    if (i < 6) {
      const u2 = (i + 1) / 6;
      ctx.moveTo(bx, by); ctx.lineTo(lT.x + (rT.x - lT.x) * u2, lT.y + (rT.y - lT.y) * u2);
    }
  }
  ctx.stroke();
}

/** Reservoir Hill summit radio/cell lattice tower and shade canopy (frames 8:50–9:30).
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawSummitTower(v, ctx, s, fog) {
  const q = v.spot(s), hw = v.hw(s), b0 = v.pt(q, hw + 4, 0), t0 = v.pt(q, hw + 4, 24);
  if (!b0 || !t0) return;
  const k = b0.k, d = b0.d;
  ctx.strokeStyle = fog('#c2c8ce', d); ctx.lineWidth = Math.max(1, 0.14 * k);
  ctx.beginPath();
  ctx.moveTo(b0.x - 0.9 * k, b0.y); ctx.lineTo(t0.x - 0.25 * k, t0.y);
  ctx.moveTo(b0.x + 0.9 * k, b0.y); ctx.lineTo(t0.x + 0.25 * k, t0.y);
  for (let i = 1; i <= 5; i++) {
    const u = i / 6, y = b0.y + (t0.y - b0.y) * u, hwT = (0.9 - 0.65 * u) * k;
    ctx.moveTo(b0.x - hwT, y); ctx.lineTo(b0.x + hwT, y);
  }
  ctx.stroke();
}

/** Hilmer Lodge Stadium white architectural scoreboard arch beside the Return Airstrip (frame 11:10).
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawScoreboard(v, ctx, s, fog) {
  const q = v.spot(s), hw = v.hw(s), b = v.pt(q, hw + 8, 0), t = v.pt(q, hw + 8, 16);
  if (!b || !t) return;
  const k = b.k, d = b.d, w = 12 * k, h = b.y - t.y;
  ctx.fillStyle = fog('#eceae4', d); ctx.fillRect(b.x - w / 2, t.y, w, h * 0.55);
  ctx.fillStyle = fog('#1a2230', d); ctx.fillRect(b.x - w * 0.42, t.y + h * 0.08, w * 0.84, h * 0.36);
  ctx.fillStyle = fog('#d0cec6', d);
  ctx.fillRect(b.x - w * 0.48, t.y + h * 0.55, w * 0.14, h * 0.45);
  ctx.fillRect(b.x + w * 0.34, t.y + h * 0.55, w * 0.14, h * 0.45);
}

/** Stadium light tower along Hilmer Lodge Stadium.
 * @param {View} v @param {Ctx} ctx @param {number} s @param {Fog} fog */
function drawLightTower(v, ctx, s, fog) {
  const q = v.spot(s), hw = v.hw(s), b = v.pt(q, hw + 17, 11), t = v.pt(q, hw + 17, 36);
  if (!b || !t) return;
  const k = b.k, d = b.d;
  ctx.strokeStyle = fog('#8a9298', d); ctx.lineWidth = Math.max(1.2, 0.25 * k);
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(t.x, t.y); ctx.stroke();
  ctx.fillStyle = fog(shade('#eef2f6', 0.1), d);
  ctx.fillRect(t.x - 2.6 * k, t.y - 1.2 * k, 5.2 * k, 2.2 * k);
}
