// The award ceremony's picture: the podium, those called up, the crowd behind and a banner over them, put on the race's own
// course just past the finish (on a track, on the grass inside it), and the camera that looks at them. It stands in a scene
// (Scene.staged) that draws the course as it does for a race, with nobody running. Every figure is drawn once at the size it
// is seen at and kept, and the camera cuts from one view to the next and never moves, or they'd be drawn again each frame.

import { hashStr, shade } from '../util.js';
import { bake } from './pixel.js';
import { drawRunnerFront, drawTrophy, METAL } from './frontRunner.js';
import { kitFor } from './runner.js';
import { fillPath, strokePath } from './sceneryShared.js';
import { drawSpectatorFront } from './spectators.js';

/** @typedef {CanvasRenderingContext2D} Ctx */
/** @typedef {import('./chase.js').ChaseView} ChaseView */
/** @typedef {import('./scene.js').Scene} Scene */
/** @typedef {import('../game/ceremony.js').Ceremony} Ceremony */
/** @typedef {import('../sim/types.js').Runner} Runner */
/** @typedef {import('./frontRunner.js').Arms} Arms */
/** @typedef {{ up: number, in: number }} Top how much of a flat thing's top shows: art pixels up, and how much narrower its far edge */
/** One thing standing there: x m right of the middle, y m toward you, z m up; w, h and foot (under its foot) the size of its sprite, m.
 * sh: half its shadow's width, 0 for none; flat: how deep its top is; own: on its own ground, not the deck
 * @typedef {{ key: string, x: number, y: number, z?: number, w: number, h: number, foot?: number, sh?: number, flat?: number, own?: boolean, ord?: number, line?: boolean,
 *   draw: (g: Ctx, x: number, y: number, k: number, top?: Top) => void }} Thing */
/** What the camera takes in: its middle, how wide, from how high up and how high, m @typedef {{ x: number, w: number, low: number, top: number }} Shot */

/** how far apart they stand, m; how far back each step behind them is, and how much higher */
const GAP = 0.64, BACK = 0.62, RISE = 0.46;
/** the podium's three: [how far right, how high] */
const PODIUM = [[0, 0.58], [-0.86, 0.38], [0.86, 0.26]];
/** the medal of all those past third */
const REST = /** @type {[string, string, string]} */ (['#2f6fb4', '#cfe2f5', '#1b4577']);
const BLUE = '#1b3f8b', RED = '#d8232a', DECK = '#24406f';
/** no more sprites kept than this (one view of the forty is some seventy) */ const MOST = 500;

/**
 * Where each of the n honored stands: the first three on the podium, the next seven beside it, the rest on steps behind those, half
 * of them each side. On a narrow screen all past third are on steps behind the podium, seven a row.
 * @param {number} n @param {boolean} [narrow]
 */
export function stand(n, narrow = false) {
  /** @type {[number, number, number][]} */ const at = PODIUM.slice(0, n).map(([x, h]) => [x, 0.05, h + 0.06]);
  /** @type {{ x: number, y: number, w: number, h: number }[]} */ const steps = [];
  if (narrow && n > 3) {
    const rows = Math.ceil((n - 3) / 7);
    for (let r = 0, left = n - 3; r < rows; r++) {
      const m = Math.ceil(left / (rows - r)), y = -0.55 - r * BACK, h = 0.72 + r * RISE; left -= m;
      for (let i = 0; i < m; i++) at.push([(i % 2 ? 1 : -1) * ((i + 1) >> 1) * GAP + (m % 2 ? 0 : GAP / 2), y, h]);
      steps.push({ x: 0, y: y - 0.02, w: 7 * GAP + 0.12, h });
    }
    return { at, steps, w: 4.9, back: 0.6 + rows * BACK, high: 0.72 + (rows - 1) * RISE };
  }
  const front = Math.min(Math.max(n - 3, 0), 7), rest = Math.max(n - 10, 0), rows = Math.ceil(rest / 10), side = Math.max(4, Math.ceil(rest / Math.max(1, rows) / 2));
  for (let i = 0; i < front; i++) at.push([(i % 2 ? 1 : -1) * (1.72 + (i >> 1) * GAP), -0.1, 0]);
  for (let r = 1, left = rest; r <= rows; r++) {
    const m = Math.ceil(left / (rows - r + 1)), h = r * RISE; left -= m;
    for (let i = 0; i < m; i++) at.push([(i % 2 ? 1 : -1) * (1.62 + (i >> 1) * GAP), -0.1 - r * BACK, h]);
    for (const d of [-1, 1]) steps.push({ x: d * (1.62 + (side - 1) * GAP / 2), y: -0.12 - r * BACK, w: side * GAP + 0.12, h });
  }
  const out = Math.max(1.4, ...at.map(([x]) => Math.abs(x)), ...steps.map((s) => Math.abs(s.x) + s.w / 2 - 0.3));
  return { at, steps, w: 2 * out + 0.9, back: 0.4 + rows * BACK, high: rows * RISE };
}

/** @param {Runner} r @param {import('./frontRunner.js').FrontOpts} o @param {[number, number, number]} at @returns {Thing} */
const runner = (r, o, [x, y, z]) => ({ key: `${r.ath.id}|${o.arms}|${o.bib}|${o.medal?.[0]}|${o.smile ? 1 : 0}`, x, y, z, w: 1.6, h: 2.2, sh: z ? 0 : 0.3,
  draw: (g, X, Y, k) => drawRunnerFront(g, X, Y, k, r.ath.look, kitFor(r.team), o) });
/** one box of the podium, from in front and a little over it @param {Ctx} g @param {number} k @param {number[]} at its middle, its foot and height @param {number} n */
function box(g, k, [x, y, h], n) {
  const w = 0.86 * k, x0 = x - w / 2, col = n === 1 ? BLUE : shade(BLUE, -0.18), t = y - h * k;
  fillPath(g, '#ffffff', [x0, t, x0 + w, t, x + w * 0.4775, t - 0.12 * k, x - w * 0.4775, t - 0.12 * k]);
  g.fillStyle = '#dfe3e8'; g.fillRect(x0, t, w, 0.03 * k);
  g.fillStyle = col; g.fillRect(x0, t + 0.03 * k, w, (h - 0.03) * k);
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x0, t + 0.03 * k, 0.04 * k, (h - 0.03) * k);
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + w - 0.04 * k, t + 0.03 * k, 0.04 * k, (h - 0.03) * k); g.fillRect(x0, y - 0.04 * k, w, 0.04 * k);
  g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${Math.round(Math.min(h * 0.78, 0.4) * k)}px Archivo, Arial, sans-serif`;
  g.fillText(String(n), x, y - (h - 0.06) * 0.5 * k);
}
/** @returns {Thing} */
const podium = () => ({ key: 'podium', x: 0, y: 0, w: 3, h: 1.2, foot: 0.1, sh: 1.38,
  draw: (g, x, y, k) => { for (const i of [1, 2, 0]) box(g, k, [x + PODIUM[i][0] * k, y, PODIUM[i][1]], i + 1); } });
/** a banner between two posts, z m up, w m wide @param {string} text @param {number} z @param {number} y @param {number} w @returns {Thing} */
const banner = (text, z, y, w) => ({ key: `banner ${text} ${z} ${w}`, x: 0, y, w: w + 0.4, h: z + 1.02, draw: (g, x, Y, k) => {
  const h = 0.72, x0 = x - w / 2 * k;
  for (const d of [-1, 1]) { g.fillStyle = '#e9e9e4'; g.fillRect(x + d * (w / 2 + 0.03) * k - 0.04 * k, Y - (z + h + 0.12) * k, 0.08 * k, (z + h + 0.12) * k); }
  g.fillStyle = BLUE; g.fillRect(x0, Y - (z + h) * k, w * k, h * k); g.fillStyle = RED; g.fillRect(x0, Y - (z + 0.09) * k, w * k, 0.09 * k);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = `900 ${Math.round(0.4 * k)}px Archivo, Arial, sans-serif`;
  g.fillText(text, x, Y - (z + h / 2 + 0.02) * k, (w - 0.2) * k);
} });
/** a tall flag in two colors @param {number} x @param {number} y @param {string[]} c @returns {Thing} */
const feather = (x, y, [c1, c2]) => ({ key: `flag ${c1} ${c2}`, x, y, w: 1.6, h: 3.6, sh: 0.3, own: true, draw: (g, X, Y, k) => {
  const P = (/** @type {number[]} */ a) => a.map((v, i) => (i % 2 ? Y - v * k : X + v * k));
  strokePath(g, '#e6e4de', 0.05 * k, P([0, 0, 0, 3.3]));
  const p = P([0, 3.35, 0.68, 3.3, 0.62, 2.4, 0.52, 1, 0, 1.05]);
  g.fillStyle = c1; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.lineTo(p[6], p[7]); g.lineTo(p[8], p[9]); g.fill();
  fillPath(g, c2, P([0, 2.5, 0.62, 2.3, 0.59, 1.95, 0, 2.15]));
} });
/** the rope the crowd stands behind @param {number} w @param {number} y @returns {Thing} */
const rope = (w, y) => ({ key: `rope ${w}`, x: 0, y, w: w + 0.4, h: 1.2, line: false, own: true, draw: (g, x, Y, k) => {
  const n = Math.round(w / 2);
  g.fillStyle = '#d9d6cc'; for (let i = 0; i <= n; i++) g.fillRect(Math.round(x + (i / n - 0.5) * w * k), Y - 1.02 * k, Math.max(1, Math.round(0.05 * k)), 1.02 * k);
  for (const [z, c] of /** @type {[number, string][]} */ ([[0.95, RED], [0.55, '#f1eee6']])) {
    g.fillStyle = c;
    for (let j = 0; j < n * 12; j++) g.fillRect(x + (j / (n * 12) - 0.5) * w * k, Y - z * k + Math.sin(((j % 12) + 0.5) / 12 * Math.PI) * 0.06 * k, (w / n / 12) * k + 1, Math.max(1, 0.035 * k));
  }
} });
/** a step of the stand @param {{ x: number, y: number, w: number, h: number }} s @returns {Thing} */
const step = ({ x, y, w, h }) => ({ key: `step ${w} ${h}`, x, y, w: w + 0.2, h: h + 0.4, foot: 0.1, draw: (g, X, Y, k) => {
  const x0 = X - w / 2 * k, t = Y - h * k;
  g.fillStyle = '#e9ebee'; g.fillRect(x0, t - 0.16 * k, w * k, 0.16 * k); g.fillStyle = DECK; g.fillRect(x0, t, w * k, h * k);
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x0, t, w * k, 0.03 * k); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0 + (w - 0.05) * k, t, 0.05 * k, h * k);
} });
/** the low deck they all stand on: w by d m, its front `down` m high @param {number} w @param {number} d @param {number} down @returns {Thing} */
const deck = (w, d, down) => ({ key: `deck ${w} ${d} ${down.toFixed(2)}`, x: 0, y: 0.45, w: w + 0.4, h: d + 1, foot: down + 0.4, flat: d, ord: -d, draw: (g, x, y, k, top = { up: 0, in: 0 }) => {
  const h = w / 2 * k, i = h * top.in;
  fillPath(g, '#b9bdc6', [x - h, y, x + h, y, x + h - i, y - top.up, x - h + i, y - top.up]);
  g.fillStyle = '#d6d9df'; g.fillRect(x - h, y - 0.03 * k, h * 2, 0.03 * k); g.fillStyle = DECK; g.fillRect(x - h, y, h * 2, down * k);
} });
/** @param {number} x @param {number} y @param {number} place @returns {Thing} */
const trophy = (x, y, place) => ({ key: `trophy ${place}`, x, y, z: 0.86, w: 1, h: 1.3, draw: (g, X, Y, k) => drawTrophy(g, X, Y, k, place === 1 ? 0.6 : 0.5, METAL[place] ?? METAL[3]) });

/** the arms of those standing there while nothing else is happening */
const IDLE = /** @type {Arms[]} */ (['clap', 'down', 'back', 'one', 'down', 'clap', 'back', 'up', 'down', 'back', 'clap']);
/** and of those there while another is called up */
const WAITING = /** @type {Arms[]} */ (['clap', 'down', 'clap', 'back', 'clap']);
/** on a team's picture: who stands where, from its left */
const TEAM = [5, 3, 1, 0, 2, 4, 6];

export class Stage {
  /** @param {Scene} scene @param {Ceremony} C @param {string} name the banner's words @param {import('../game/ceremony.js').Yours} yours @param {string[] | null} [colors] the flags' colors */
  constructor(scene, C, name, yours, colors = null) {
    this.sc = scene; this.C = C; this.name = name; this.colors = colors;
    /** the place of the one the camera goes close to: you, or the first of your team */ this.you = yourPlace(C, yours);
    this.track = !!scene.course.track; this.now = 0;
    /** @type {ChaseView | null} */ this.ch = null;
    /** the middle of the podium: where on the map, how high, and which way the camera looks */ this.at = { x: 0, y: 0, z: 0, yaw: 0, cs: 0, down: 0.2 };
    /** the sprites, by what they are and their size @type {Map<string, HTMLCanvasElement>} */ this.made = new Map();
    /** each call's things @type {Map<string, Thing[]>} */ this.lists = new Map();
    this.sized = '';
  }
  get narrow() { return this.sc.W < 640 && this.sc.W < this.sc.H; }
  /** the call on show @param {number} i */
  show(i) { this.now = i; }

  // ---------------------------------------------------------------- where
  /** The spot: on a track the infield before the finish, over the country the flattest near the line. @param {ChaseView} ch */
  seat(ch) {
    this.ch = ch;
    const D = this.sc.track.D;
    if (this.track) {
      const a = ch.at(D - 26), [x, y] = ch.side(a, -11);
      this.at = { x, y, z: ch.z(D - 26), yaw: Math.atan2(a.ty, a.tx) - 0.6, cs: D - 48, down: 0 };
      return;
    }
    const z = (/** @type {number} */ X, /** @type {number} */ Y) => { const v = ch.landZ(X, Y); return Number.isFinite(v) ? v : ch.z(D); };
    let best = Infinity;
    for (let s = 12; s < 62; s += 4) for (let o = -12; o <= 12; o += 3) {
      const a = ch.at(D + s), [x, y] = ch.side(a, o), z0 = z(x, y);
      let fall = Math.abs(o) * 0.004 + Math.abs(s - 26) * 0.002 + (ch.builtAt(x, y) ? 9 : 0);
      if (fall >= best) continue;
      let most = 0;
      for (const u of [-6, -3, 0, 3, 6]) for (const v of [-3, 0, 2.5]) most = Math.max(most, Math.abs(z(x + a.ty * u + a.tx * v, y - a.tx * u + a.ty * v) - z0));
      fall += most;
      if (fall < best) { best = fall; this.at = { x, y, z: z0 + 0.14, yaw: Math.atan2(a.ty, a.tx) + Math.PI, cs: D - 140, down: 0.2 }; }
    }
    // (as high as the lowest ground along its front needs)
    const { x, y, yaw } = this.at, c = Math.cos(yaw), s = Math.sin(yaw), w = this.deckW() / 2;
    for (let u = -w; u <= w; u += 0.5) this.at.down = Math.max(this.at.down, this.at.z + 0.06 - z(x + s * u - c * 0.45, y - c * u - s * 0.45));
  }
  deckW() { return Math.max(this.set().w + 1.4, 6.4); }
  /** where they stand on this screen */
  set() { return stand(this.C.n, this.narrow && this.C.n > 10); }
  /** the banner: how high its foot, how far back and how wide */
  hang() {
    const S = this.set(), z = this.narrow && this.C.n > 10 ? S.high + 2.3 : Math.max(3.05, S.high + 2.35);
    return { z, y: -S.back - 1.5, w: this.C.n > 10 && !this.narrow ? 6.4 : 5.2 };
  }
  /** the ground under a spot right and toward you of the middle @param {number} X @param {number} Y @param {boolean} [own] */
  spot(X, Y, own) {
    const { x, y, z, yaw } = this.at, c = Math.cos(yaw), s = Math.sin(yaw), wx = x + s * X - c * Y, wy = y - c * X - s * Y;
    const g = own && !this.track ? this.ch?.landZ(wx, wy) ?? z : z;
    return { x: wx, y: wy, z: Number.isFinite(g) ? g : z };
  }

  // ---------------------------------------------------------------- the camera
  /** what a call is seen in @param {number} i @returns {Shot} */
  shot(i) {
    const c = this.C.calls[i], B = this.hang(), all = { x: 0, low: 0, w: Math.max(this.set().w, B.w) + 0.5, top: B.z + 0.95 };
    if (c.k === 'team') return { x: 0.4, low: 0, w: this.narrow ? 6.2 : 6.8, top: this.narrow ? 2.6 : B.z + 0.95 };
    // (close enough for a face and a medal: one called alone, and your own group about you)
    const p = c.k === 'one' ? c.from : this.you, close = c.k === 'one' || (c.k === 'group' && p >= c.from && p <= c.to);
    if (!close) return all;
    const [x, , z] = this.set().at[p - 1], low = Math.max(0, z - 0.75);
    const w = this.narrow ? 3.2 : 4.6, tall = this.narrow ? 2.9 : 3.1;
    return { x: x * (p > 3 ? 1 : 0.8), w: Math.min(all.w, w), low, top: low + (z > 0.7 ? 2.75 : tall) };
  }
  /** where on the screen their feet are, and how near its top the picture may come: between the buttons and the card @param {boolean} group (its card is taller) */
  room(group) {
    const { H } = this.sc;
    if (this.narrow) return { base: H * (group ? 0.55 : 0.64), head: 84 };
    return H < 500 ? { base: H * 0.82, head: 8 } : { base: H * 0.75, head: 14 };
  }
  /** set to look at one: ChaseView.setCamera's place @param {ChaseView} ch @param {number} [i] */
  aim(ch, i = this.now) {
    if (this.ch !== ch) this.seat(ch);
    const { W, H } = this.sc, { x, w, low: foot, top } = this.shot(i), F = Math.max(W * 0.62, H * 0.95);
    const { base, head } = this.room(this.C.calls[i].k === 'group');
    const d = Math.max((w * F) / W, ((top - foot) * F) / (base - head), 3.2), up = 1.5 + Math.max(0, d - 6) * 0.06;
    const { yaw, cs } = this.at, p = this.spot(x, d);
    ch.cam = { x: p.x, y: p.y, z: this.at.z + foot + up }; ch.yaw = yaw; ch.roll = 0; ch.lat = 0; ch.cs = cs;
    ch.pitch = Math.atan(up / d) - Math.atan((base - H * 0.44) / F); // (their feet at `base`)
    const r = this.sc.race.leader; ch.lastF = r;
    return { ...r, s: cs + 9, l: 0, vl: 0 };
  }

  // ---------------------------------------------------------------- who and what is there
  /** @param {number} i @returns {Thing[]} */
  things(i) {
    const size = `${this.sc.W}x${this.sc.H}`;
    if (this.sized !== size) { this.sized = size; this.lists.clear(); }
    const c = this.C.calls[i], beat = c.k === 'one' ? Math.floor(this.t * 2.5) % 2 : 0, key = `${i} ${beat}`;
    let L = this.lists.get(key);
    if (!L) { L = this.list(i, beat); L.sort((a, b) => (a.ord ?? a.y) - (b.ord ?? b.y)); this.lists.set(key, L); }
    return L;
  }
  /** seconds since the call */ t = 0;
  /** @param {number} i @param {number} beat */
  list(i, beat) {
    const { C } = this, c = C.calls[i], S = this.set(), B = this.hang(), first = C.who[0], kit = this.colors ?? first.team?.colors ?? [BLUE, '#ffffff'];
    /** @type {Thing[]} */ const L = [banner(this.name.toUpperCase(), B.z, B.y, B.w)];
    if (!this.track) {
      const w = this.deckW();
      L.push(deck(w, S.back + 1.6, this.at.down), rope(w + 5, B.y - 0.15), feather(-w / 2 - 0.35, -1.2, [kit[0], kit[1] ?? '#ffffff']), feather(w / 2 + 0.35, -1.2, [BLUE, RED]));
    }
    if (c.k === 'team') { this.team(L, c.place); return L; }
    L.push(podium(), ...S.steps.map(step));
    const from = c.k === 'all' ? 0 : c.from, to = c.k === 'all' ? 0 : c.to;
    C.who.forEach((r, j) => {
      const p = j + 1; if (p < from) return;
      const h = hashStr(r.ath.id), called = p <= to && c.k === 'one';
      /** @type {Arms} */ let arms = (from ? WAITING : IDLE)[h % (from ? WAITING : IDLE).length];
      if (called) arms = beat || p > 3 ? 'one' : 'up'; else if (!from && p < 4) arms = /** @type {Arms[]} */ (['up', 'one', 'down'])[j]; else if (p <= to) arms = IDLE[h % IDLE.length];
      L.push(runner(r, { arms, medal: METAL[p] ?? REST, bib: C.n > 10 && p > (this.narrow ? 3 : 10) ? '' : bibOf(r), smile: called || h % 4 !== 1 }, S.at[j]));
    });
    return L;
  }
  /** a team with its trophy, its coach beside them @param {Thing[]} L @param {number} place */
  team(L, place) {
    const t = this.C.teams.find((x) => x.place === place), gap = 0.66;
    if (!t) return;
    const n = t.runners.length, order = TEAM.filter((k) => k < n), mid = order.indexOf(0);
    order.forEach((k, j) => {
      const x = (j - mid) * gap, r = t.runners[k];
      /** @type {Arms} */ let arms = j === 0 || j === n - 1 ? 'one' : 'round';
      if (k === 0) arms = 'hold';
      L.push(runner(r, { arms, medal: METAL[place] ?? REST, bib: k ? bibOf(r) : null, smile: true }, [x, k ? 0 : 0.12, 0]));
    });
    L.push(trophy(0, 0.2, place));
    const who = { ...this.sc.fan(5), coat: t.runners[0]?.team?.colors[0] ?? BLUE, hat: null, umbrella: null, cheer: 0.5, flag: null, sign: false };
    L.push({ key: `coach ${t.id}`, x: (n - mid) * gap + 0.2, y: -0.1, w: 1.7, h: 2.6, sh: 0.3, draw: (g, x, y, k) => drawSpectatorFront(g, x, y, k, who, 2, {}) });
  }

  // ---------------------------------------------------------------- drawing
  /** its sprite, made if it isn't yet @param {Thing} it @param {number} k art pixels a meter @param {Top} [top] */
  sprite(it, k, top) {
    const kq = Math.round(k * 4) / 4, key = `${it.key}@${kq}${top ? `/${Math.round(top.up)}` : ''}`;
    let c = this.made.get(key);
    if (!c) {
      const W = Math.ceil((it.w * kq) / 2) * 2, h = Math.round(it.h * kq), q = this.sc.quant;
      c = bake(W, Math.ceil(h + (it.foot ?? 0.25) * kq), (g) => it.draw(g, W / 2, h, kq, top), { ss: 3, cover: 3, line: it.line, onColors: (C) => { for (const v of C) q?.keep(v); } });
      if (this.made.size > MOST) this.made.clear();
      this.made.set(key, c);
    }
    return c;
  }
  /** where a thing is on the picture, and its sprite's size @param {ChaseView} ch @param {Thing} it */
  put(ch, it) {
    const g = this.spot(it.x, it.y, it.own), p = ch.proj(g.x, g.y, g.z + (it.z ?? 0));
    if (!p || !it.flat) return p && { ...p, top: undefined };
    const f = this.spot(it.x, it.y - it.flat), far = ch.proj(f.x, f.y, f.z);
    return { ...p, top: far ? { up: (p.y - far.y) * this.sc.dpr, in: 1 - far.k / p.k } : undefined };
  }
  /** on the race's picture, once the course is drawn @param {Ctx} ctx @param {number} dt */
  draw(ctx, dt) {
    const { ch, sc } = this, { dpr } = sc; if (!ch) return;
    this.t += dt;
    if (!this.track) this.crowd(ctx, ch);
    for (const it of this.things(this.now)) {
      const p = this.put(ch, it); if (!p) continue;
      if (it.sh) { ctx.fillStyle = 'rgba(20,24,30,0.28)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, it.sh * p.k, 0.07 * p.k, 0, 0, Math.PI * 2); ctx.fill(); }
      const c = this.sprite(it, p.k * dpr, p.top), h = Math.round(it.h * (Math.round(p.k * dpr * 4) / 4));
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(c, Math.round(p.x * dpr) - c.width / 2, Math.round(p.y * dpr) - h); ctx.restore();
    }
    this.mark(ctx, ch);
  }
  /** you, in a group: an arrow over your head @param {Ctx} ctx @param {ChaseView} ch */
  mark(ctx, ch) {
    const c = this.C.calls[this.now], p = this.you;
    if (c.k !== 'group' || p < c.from || p > c.to) return;
    const [x, y, z] = this.set().at[p - 1], g = this.spot(x, y), q = ch.proj(g.x, g.y, g.z + z + 2);
    if (!q) return;
    const w = Math.max(5, 0.13 * q.k);
    for (const [d, col] of /** @type {[number, string][]} */ ([[2, '#10131f'], [0, '#ffd23a']])) fillPath(ctx, col, [q.x - w - d, q.y - w - d, q.x + w + d, q.y - w - d, q.x, q.y + d * 1.5]);
  }
  /** those watching, behind the rope: the course's own @param {Ctx} ctx @param {ChaseView} ch */
  crowd(ctx, ch) {
    const { sc } = this, y0 = this.hang().y - 0.75, busy = sc.course.theme.crowd ?? 1, o = { cold: sc.cold };
    for (let r = 2, m = 100; r >= 0; r--) for (let i = 0, n = 19 - r * 2 + (this.C.n > 10 ? 4 : 0); i < n; i++) {
      const who = sc.fan(m++); if (who.sign || (m * 29) % 100 > 45 + busy * 40) continue;
      const g = this.spot((i - (n - 1) / 2) * 0.8 + (((m * 37) % 10) - 5) * 0.03, y0 - r * 0.95, true), p = ch.proj(g.x, g.y, g.z);
      if (p && !sc.pp?.fan(ctx, p.x, p.y, p.k, who, sc.time, o)) drawSpectatorFront(ctx, p.x, p.y, p.k, who, sc.time, o);
    }
  }
  /** Some of a call's figures, the next's unless told, made before it is shown. @param {number} ms no longer than this @param {number} [i] @returns {boolean} whether all of them are */
  ahead(ms, i = this.now + 1) {
    const { ch, C } = this, t0 = performance.now(); if (!ch || !C.calls[i]) return true;
    const was = { cam: ch.cam, yaw: ch.yaw, pitch: ch.pitch, lastF: ch.lastF }, t = this.t;
    let done = true;
    this.aim(ch, i); ch.lens(this.sc.W, this.sc.H); this.t = 0;
    for (const it of this.things(i)) {
      if (performance.now() - t0 > ms) { done = false; break; }
      const p = this.put(ch, it); if (p) this.sprite(it, p.k * this.sc.dpr, p.top);
    }
    Object.assign(ch, was); ch.lens(this.sc.W, this.sc.H); this.t = t;
    return done;
  }
}
/** @param {Ceremony} C @param {import('../game/ceremony.js').Yours} y */
function yourPlace(C, { me, team }) {
  const i = C.who.findIndex((r) => r.ath.id === me);
  return (i < 0 && team ? C.who.findIndex((r) => r.teamId === team) : i) + 1;
}
/** @param {Runner} r */
const bibOf = (r) => /** @type {{ bib?: number }} */ (r).bib ?? null;
