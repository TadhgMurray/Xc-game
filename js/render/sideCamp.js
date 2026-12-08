// The far edge of a cross country field in the side view: team tents, parked buses and cars,
// people. Built once into sprites, then slid past at a parallax between the far tree line and
// the course, near the start and the finish.

import { mix, shade, RNG } from '../util.js';
import { TAU, roundRect, boxes } from './sceneryShared.js';

/** @typedef {import('./sideScenery.js').XcScene} XcScene */
/** @typedef {import('./sideScenery.js').SideState} SideState */
/** @typedef {{ p: number, spr: HTMLCanvasElement, w: number, h: number }} Cluster */

const CARS = ['#b8bcc2', '#2b2d31', '#8c1c22', '#1f3b63', '#e8e6e1', '#5a6168', '#2f4f3a', '#9a9da2'];
const SKINS = ['#f1c9a5', '#d19a6e', '#8d5a3b', '#5a3624'];
const TEAMS = [{ colors: ['#1f3b63', '#ffffff'] }, { colors: ['#8c1c22', '#ffffff'] },
    { colors: ['#1d6b3c', '#f2c230'] }];

/** @param {XcScene} sc @param {SideState} S @returns {Cluster[]} */
export function makeClusters(sc, S) {
  const tr = sc.track, lap = tr.lap, off = tr.offset || 0;
  const terrAtLap = (/** @type {number} */ p) => tr.terr[tr.idx(Math.min((((p - off) % lap) + lap) % lap, tr.D))];
  const fs = sc.basePpm * 0.3; // px per metre out there
  /** @type {Cluster[]} */
  const out = [];
  /** @param {number} p @param {(R: RNG, f: number) => HTMLCanvasElement} make @param {number} salt */
  const place = (p, make, salt) => {
    if (terrAtLap(p) === 'woods') return;
    const spr = make(new RNG(sc.seed + salt * 101), fs);
    out.push({ p: ((p % lap) + lap) % lap, spr, w: spr.width / sc.dpr, h: spr.height / sc.dpr });
  };
  // the team camp beside the finish field, and by today's start if that's somewhere else
  [-270, -175, -85, 30, 115].forEach((d, i) => place(lap + d, (R, f) => tentRow(sc, S, R, f), 10 + i));
  if (off > 400 && lap - off > 400) [20, 110].forEach((d, i) => place(off + d, (R, f) => tentRow(sc, S, R, f), 20 + i));
  // buses and cars parked at the edge of a field, away from the finish
  place(off > 400 ? off - 140 : lap * 0.5, (R, f) => vehicleRow(sc, S, R, f, true), 30);
  place(lap - 380, (R, f) => vehicleRow(sc, S, R, f, false), 31);
  return out;
}

/**
 * Someone standing at the far edge, f px a metre.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number]} at px, ground y, f @param {RNG} R
 * @param {string} coat
 */
function farPerson(x, [px, gy, f], R, coat) {
  const h = R.range(1.55, 1.85) * f;
  boxes(x, '#2a2d33', [px - 0.12 * f, gy - h * 0.48, 0.24 * f, h * 0.48]);
  boxes(x, coat, [px - 0.2 * f, gy - h * 0.84, 0.4 * f, h * 0.4]);
  x.fillStyle = R.pick(SKINS); x.beginPath(); x.arc(px, gy - h * 0.92, 0.12 * f, 0, TAU); x.fill();
}

/**
 * A row of team tents, with gear and people under them and a few flags.
 * @param {XcScene} sc @param {SideState} S @param {RNG} R @param {number} f
 */
function tentRow(sc, S, R, f) {
  const n = R.int(3, 6), gap = () => R.range(-0.4, 1.2);
  /** @type {[number, number][]} */
  const slots = [];
  let len = 1;
  for (let i = 0; i < n; i++) {
    const tw = R.chance(0.25) ? 4.5 : 3, g = gap();
    slots.push([tw, g]); len += tw + g + 0.4;
  }
  const Wm = len + 2, Hm = 4.2, [c, x] = sc.canvas(Wm * f, Hm * f);
  const gy = Hm * f - 1, air = (/** @type {string} */ col) => mix(col, S.cool, 0.22);
  const teams = S.teams.length ? S.teams : TEAMS;
  /** @type {[number, string][]} */
  const people = [];
  let px = 1 * f;
  for (const [wm, g] of slots) {
    const tm = R.pick(teams);
    tent(x, [px, gy, f, wm], [tm.colors[0], tm.colors[1] ?? '#ffffff'], { R, air, people, sun: sc.sunDir });
    px += wm * f + g * f + 0.4 * f;
  }
  for (const [pp, coat] of people) farPerson(x, [pp, gy, f], R, coat);
  for (let k = 0; k < R.int(2, 6); k++) {
    const at = R.range(0.5, Wm - 0.5) * f, y = gy + R.range(0, 0.6) * f;
    farPerson(x, [at, y, f], R, air(R.pick(['#1f3a5f', '#8b1e2d', '#2f5d3a', '#3a3a3a', '#d4a017', '#e8e4da'])));
  }
  return c;
}
/**
 * One tent, wm metres wide at px: shade inside, the back legs, gear and people under the canopy,
 * then the front legs, the valance and the peaked roof (lit on the sun side), and maybe a flag.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number, number]} at px, ground y, f, width in metres
 * @param {[string, string]} cols the team's colours
 * @param {{ R: RNG, air: (col: string) => string, people: [number, string][], sun: number }} o
 */
function tent(x, [px, gy, f, wm], [c1, c2], { R, air, people, sun }) {
  const tw = wm * f, legH = 2.05 * f, val = 0.3 * f, roofH = (wm > 3 ? 0.75 : 0.55) * f;
  const plain = R.chance(0.15), roof = air(plain ? '#e8e6e0' : c1), trim = air(plain ? '#2f5c9e' : c2);
  boxes(x, 'rgba(20,22,26,0.28)', [px, gy - legH, tw, legH]);
  boxes(x, air('#6d7178'), [px + 0.25 * f, gy - legH, Math.max(1, 0.07 * f), legH - 0.15 * f],
    [px + tw - 0.2 * f, gy - legH, Math.max(1, 0.07 * f), legH - 0.15 * f]);
  for (let k = 0; k < R.int(1, 3); k++) {
    const col = air(R.pick(['#2b2d31', '#3e4f6a', shade(c1, -0.2), '#6b4c3a']));
    boxes(x, col, [px + R.range(0.3, wm - 1) * f, gy - 0.45 * f, R.range(0.4, 0.9) * f, 0.45 * f]);
  }
  for (let k = 0; k < R.int(1, 4); k++) {
    const at = px + R.range(0.3, wm - 0.3) * f;
    people.push([at, R.chance(0.6) ? air(c1) : air(R.pick(['#2b2d31', '#e8e6e1', '#3a3a3a']))]);
  }
  boxes(x, air('#9aa0a8'), [px, gy - legH, Math.max(1, 0.08 * f), legH],
      [px + tw - 0.08 * f, gy - legH, Math.max(1, 0.08 * f), legH]);
  boxes(x, roof, [px - 0.05 * f, gy - legH - val, tw + 0.1 * f, val]);
  boxes(x, trim, [px - 0.05 * f, gy - legH - val * 0.55, tw + 0.1 * f, val * 0.22]);
  const eave = gy - legH - val, peak = eave - roofH;
  x.fillStyle = roof;
  x.beginPath();
  x.moveTo(px - 0.12 * f, eave);
  x.lineTo(px + tw * 0.5, peak);
  x.lineTo(px + tw + 0.12 * f, eave);
  x.fill();
  x.fillStyle = sun > 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
  x.beginPath();
  x.moveTo(px + tw * 0.5, peak);
  x.lineTo(px + tw + 0.12 * f, eave);
  x.lineTo(px + tw * 0.5, eave);
  x.fill();
  if (R.chance(0.35)) { // a flag on a pole beside the tent
    const fx = px + tw + 0.4 * f;
    boxes(x, air('#c9ccd0'), [fx, gy - 3.6 * f, Math.max(1, 0.05 * f), 3.6 * f]);
    x.fillStyle = air(c1); x.beginPath(); x.moveTo(fx, gy - 3.6 * f);
    x.quadraticCurveTo(fx + 0.5 * f, gy - 3.4 * f, fx + 0.35 * f, gy - 2.2 * f); x.lineTo(fx, gy - 2.4 * f); x.fill();
  }
}

/**
 * Buses (school buses in the US) or cars parked in a row.
 * @param {XcScene} sc @param {SideState} S @param {RNG} R @param {number} f @param {boolean} buses
 */
function vehicleRow(sc, S, R, f, buses) {
  const n = buses ? R.int(3, 5) : R.int(4, 8);
  const Wm = n * (buses ? 13.8 : 5.4) + 2, Hm = 3.6, [c, x] = sc.canvas(Wm * f, Hm * f);
  const gy = Hm * f - 1, air = (/** @type {string} */ col) => mix(col, S.cool, 0.25);
  let px = 1 * f;
  for (let i = 0; i < n; i++) px += buses ? bus(x, [px, gy, f], R, air, S.us) : car(x, [px, gy, f], R, air);
  if (R.chance(0.7)) {
    for (let k = 0; k < R.int(1, 4); k++) {
      farPerson(x, [R.range(0.5, Wm - 0.5) * f, gy + 0.4 * f, f], R,
          air(R.pick(['#1f3a5f', '#8b1e2d', '#3a3a3a', '#d4a017'])));
    }
  }
  return c;
}
/**
 * A bus at px; returns how far along the next one goes.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number]} at @param {RNG} R
 * @param {(col: string) => string} air @param {boolean} us
 */
function bus(x, [px, gy, f], R, air, us) {
  const L = 11 * f, Hb = 2.9 * f, school = us && R.chance(0.85);
  x.fillStyle = air(school ? '#f2b705' : R.pick(['#eceae4', '#d9dde2', '#e8e6e1']));
  roundRect(x, px, gy - Hb, L, Hb - 0.35 * f, 0.25 * f); x.fill();
  if (school) x.fillRect(px + L - 0.2 * f, gy - 1.6 * f, 1.4 * f, 1.25 * f); // the hood
  x.fillStyle = air('#2a3038');
  for (let k = 0; k < 8; k++) x.fillRect(px + (0.5 + k * 1.25) * f, gy - Hb + 0.4 * f, 1.0 * f, 0.75 * f);
  x.fillStyle = air(school ? '#1a1a1a' : R.pick(['#c8102e', '#1f3b63', '#2f5d3a']));
  x.fillRect(px, gy - 1.35 * f, L, Math.max(1, 0.12 * f));
  if (!school) x.fillRect(px, gy - 1.1 * f, L, Math.max(1, 0.25 * f));
  x.fillStyle = air('#16171a');
  for (const wx of [1.8, L / f - 2.2]) { x.beginPath(); x.arc(px + wx * f, gy - 0.4 * f, 0.48 * f, 0, TAU); x.fill(); }
  return L + (school ? 1.2 : 0) * f + R.range(0.8, 1.6) * f;
}
/**
 * A car at px; returns how far along the next one goes.
 * @param {CanvasRenderingContext2D} x @param {[number, number, number]} at @param {RNG} R @param {(col: string) =>
 *   string} air
 */
function car(x, [px, gy, f], R, air) {
  const L = R.range(4.2, 4.9) * f, Hc = R.range(1.4, 1.8) * f;
  x.fillStyle = air(R.pick(CARS)); roundRect(x, px, gy - Hc * 0.62, L, Hc * 0.42, 0.2 * f); x.fill();
  x.beginPath();
  x.moveTo(px + L * 0.2, gy - Hc * 0.6);
  x.lineTo(px + L * 0.32, gy - Hc);
  x.lineTo(px + L * 0.72, gy - Hc);
  x.lineTo(px + L * 0.86, gy - Hc * 0.6); x.fill();
  x.fillStyle = air('#3a4550');
  x.beginPath();
  x.moveTo(px + L * 0.27, gy - Hc * 0.63);
  x.lineTo(px + L * 0.35, gy - Hc * 0.93);
  x.lineTo(px + L * 0.69, gy - Hc * 0.93); x.lineTo(px + L * 0.8, gy - Hc * 0.63); x.fill();
  x.fillStyle = air('#16171a');
  for (const wx of [0.2, 0.8]) { x.beginPath(); x.arc(px + L * wx, gy - 0.3 * f, 0.33 * f, 0, TAU); x.fill(); }
  return L + R.range(0.5, 1.4) * f;
}
