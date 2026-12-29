// What a field event is drawn on: the stadium (bake.js), what is painted onto it for the event, and the people and what moves over that, all in
// pixels of one size.
import { ART, H } from './bake.js';
import { joints, lens, paint, pixels } from './figure.js';

/** @typedef {import('./figure.js').Pt} Pt */
/** @typedef {import('./figure.js').P3} P3 */
/** @typedef {import('./figure.js').Body} Body */
/** @typedef {import('./figure.js').Hold} Hold */
/** @typedef {number[]} V a place in the field: along, across, up (0 if it's left out) */
/** @typedef {string | ((X: number, Y: number) => number[] | null)} Paint */
/** @typedef {{ look: import('./figure.js').Look, kit: import('./figure.js').Kit, h?: number }} Who */
/** @param {string} h */
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ctxOf = (/** @type {HTMLCanvasElement} */ cv, read = false) => /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: read }));
const canvas = (/** @type {number} */ w, /** @type {number} */ h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** a backdrop: its picture, painted on in whole pixels */
export class Ground {
  /** @param {import('./bake.js').View} name @param {import('./bake.js').Picture} pic */
  constructor(name, { cv, C, surf, indoor }) {
    this.name = name; this.C = C; this.pt = lens(C); this.w = cv.width; this.h = cv.height; this.surf = surf; this.indoor = indoor; this.cv = canvas(this.w, this.h); this.x = ctxOf(this.cv, true); this.x.drawImage(cv, 0, 0);
    this.I = this.x.getImageData(0, 0, this.w, this.h); this.base = this.I.data.slice(); this.dirty = false;
  }
  /** back to how it was at keep() */
  reset() { this.I.data.set(this.base); this.dirty = true; }
  keep() { this.base.set(this.I.data); }
  /** where along the field it is seen from */
  cam() { return this.C.side ? 0 : this.C.cam[0]; }
  /** @param {number} X @param {number} Y @param {number[]} c @param {number} [a] */
  dot(X, Y, c, a = 1) { X |= 0; Y |= 0; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return; const i = (Y * this.w + X) * 4, d = this.I.data; for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (1 - a) + c[j] * a; this.dirty = true; }
  /** a flat shape given by its corners @param {V[]} P @param {Paint} col @param {number} [a] */
  poly(P, col, a = 1) {
    const L = P.map((p) => this.pt(p[0], p[1], p[2] ?? 0)); if (L.some((q) => !q)) return;
    const v = /** @type {Pt[]} */ (L).map((q) => [q.x / ART, q.y / ART]), c = typeof col === 'string' ? rgb(col) : null, ys = v.map((q) => q[1]), y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      /** @type {number[]} */ const xs = [], Y = y + 0.5; v.forEach((p, i) => { const u = v[(i + 1) % v.length]; if (p[1] <= Y !== u[1] <= Y) xs.push(p[0] + ((Y - p[1]) * (u[0] - p[0])) / (u[1] - p[1])); }); xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) this.run(y, xs[i], xs[i + 1], c ?? /** @type {(X: number, Y: number) => number[] | null} */ (col), a);
    }
  }
  /** a row of it @param {number} y @param {number} x0 @param {number} x1 @param {number[] | ((X: number, Y: number) => number[] | null)} col @param {number} a */
  run(y, x0, x1, col, a) { for (let X = Math.max(0, Math.round(x0)); X < Math.min(this.w, Math.round(x1)); X++) { const k = typeof col === 'function' ? col(X, y) : col; if (k) this.dot(X, y, k, a); } }
  /** @param {[number, number, number, number]} r along from, to, across from, to @param {Paint} col @param {number} [z] @param {number} [a] */
  rect([a0, a1, c0, c1], col, z = 0, a = 1) { this.poly([[a0, c0, z], [a1, c0, z], [a1, c1, z], [a0, c1, z]], col, a); }
  /** @param {V} p @param {V} q @param {string} col @param {number} [a] @param {number} [w] */
  line(p, q, col, a = 1, w = 1) {
    const A = this.pt(p[0], p[1], p[2] ?? 0), B = this.pt(q[0], q[1], q[2] ?? 0); if (!A || !B) return; const n = Math.ceil(Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y)) / ART) + 1, c = rgb(col);
    for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) this.dot((A.x + ((B.x - A.x) * i) / n) / ART, (A.y + ((B.y - A.y) * i) / n) / ART + k, c, a);
  }
  /** rows taken over by what is above them (the side view's grass, or a hall's floor), for the event's own runway and pit @param {number} c0 across, from @param {number} c1 to */
  clear(c0, c1) {
    const A = this.pt(0, c0), B = this.pt(0, c1); if (!A || !B) return; const y0 = Math.floor(A.y / ART), y1 = Math.min(this.h, Math.ceil(B.y / ART)), n = y1 - y0, r = this.w * 4;
    for (let y = y0; y < y1; y++) { const from = this.indoor ? y0 - 2 : y - n - 1; this.I.data.copyWithin(y * r, from * r, (from + 1) * r); } this.dirty = true;
  }
  picture() { if (this.dirty) { this.x.putImageData(this.I, 0, 0); this.dirty = false; } return this.cv; }
}

export class Stage {
  /** @param {HTMLCanvasElement} cv */
  constructor(cv) {
    this.cv = cv; this.x = ctxOf(cv); this.f = canvas(8, 8); this.fx = ctxOf(this.f, true); this.tmp = canvas(8, 8); this.tx = ctxOf(this.tmp, true); this.ox = 0; this.t = 0; this.shake = 0; this.u = 1; this.W = this.Wu = this.Hu = 0; this.top = 0; this.tall = false; /** how far down the screen the two to tap begin, px */ this.pads = 0;
    /** @type {{ x: number, y: number, a: number }[]} cameras going off in the stands */ this.flash = [];
    /** words to go over the picture @type {[number, number, string, string][]} */ this.late = [];
    /** the backdrops, by view @type {Partial<Record<import('./bake.js').View, Ground>>} */ this.gs = {};
    /** @type {Ground | null} */ this.g = null;
    /** @type {import('./figure.js').Lens} */ this.pt = () => null;
    this.fit();
  }
  /** @param {import('./bake.js').View} name @returns {Ground} */
  ground(name) { return /** @type {Ground} */ (this.gs[name]); }
  /** to the size it's shown at. A tall screen has the picture on top, and the strip and the thumb under it */
  fit() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.max(200, Math.round(r.width * d)), h = Math.max(150, Math.round(r.height * d));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.tall = h > w * 1.15; this.u = this.tall ? w / 560 : Math.max(h / H, w / 1600); this.Wu = this.W = w / this.u; this.Hu = h / this.u; this.top = Math.max(0, (H - this.Hu) * 0.55);
    const fw = Math.ceil(this.W / ART) + 2, fh = Math.ceil(H / ART); if (this.f.width !== fw || this.f.height !== fh) { this.f.width = this.tmp.width = fw; this.f.height = this.tmp.height = fh; }
  }
  /** a new picture of a backdrop, `mid` (its own units) in the middle @param {Ground} g @param {number} mid */
  begin(g, mid) {
    this.g = g; const most = g.w * ART - this.W; this.ox = most < 0 ? Math.round(most / 2) : Math.round(Math.max(0, Math.min(most, mid - this.W / 2)) / ART) * ART; this.fx.clearRect(0, 0, this.f.width, this.f.height); this.late = [];
    this.pt = (a, c, z) => { const p = g.pt(a, c, z); return p && { x: (p.x - this.ox) / ART, y: p.y / ART, d: p.d, k: p.k / ART }; };
  }
  /** the shadow under somebody or something @param {Pt} q @param {number} rx @param {number} ry */
  shadow(q, rx, ry) { const x = this.fx; x.fillStyle = 'rgba(12,20,16,.38)'; for (let y = -Math.round(ry); y <= Math.round(ry); y++) { const h = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))); x.fillRect(Math.round(q.x) - h, Math.round(q.y) + y, h * 2, 1); } }
  /** somebody @param {import('./figure.js').Pose} P @param {import('./figure.js').At} at @param {Who} who @param {{ hold?: Hold, floor?: number, flat?: number }} [o] floor: what's under them, m; flat: how wide their shadow is */
  person(P, at, who, { hold, floor = 0, flat = 0.2 } = {}) {
    const J = joints(P, at, who.h), S = this.pt(at.al, at.ac, 0), c = this.pt(...J.hip), q = this.pt(J.hip[0] + 0.1, J.hip[1] + 0.05, floor); if (!S || !c) return J;
    if (q) { const rx = q.k * (0.42 - Math.min(0.16, Math.max(0, J.hip[2] - 0.95 - floor) * 0.1)); this.shadow(q, rx, rx * flat); }
    const r = S.k * 1.75, t = this.tmp, x = this.tx; if (c.x < -r || c.x > t.width + r) return J;
    const box = [Math.max(0, Math.round(c.x - r)), Math.max(0, Math.round(c.y - r * 1.05)), Math.round(r * 2), Math.round(r * 2.1)], [X, Y, W, Hh] = box;
    x.clearRect(X - 2, Y - 2, W + 4, Hh + 4); paint(x, this.pt, J, who, hold); pixels(x, box); this.fx.drawImage(t, X, Y, W, Hh, X, Y, W, Hh); return J;
  }
  /** hard-edged pixels between two points of the field @param {V} p @param {V} q @param {number} w how thick, m @param {string} col @param {{ col2?: string, every?: number, edge?: boolean }} [o] col2: striped with it; edge: with a dark one */
  bar(p, q, w, col, { col2, every = 6, edge = false } = {}) {
    const A = this.pt(p[0], p[1], p[2]), B = this.pt(q[0], q[1], q[2]), x = this.fx; if (!A || !B) return; const n = Math.max(1, Math.ceil(Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y))));
    for (let e = edge ? 0 : 1; e < 2; e++) for (let i = 0; i <= n; i++) {
      const u = i / n, W = Math.max(1, Math.round((A.k + (B.k - A.k) * u) * w)), o = e ? 0 : 1; x.fillStyle = col; if (!e) x.fillStyle = '#14182a'; else if (col2 && Math.floor(u * every * 2) % 2) x.fillStyle = col2;
      x.fillRect(Math.round(A.x + (B.x - A.x) * u - W / 2) - o, Math.round(A.y + (B.y - A.y) * u - W / 2) - o, W + o * 2, W + o * 2);
    }
  }
  /** a pennant stuck in the ground @param {number} al @param {number} ac @param {string} col @param {number} h @param {string} [label] */
  flag(al, ac, col, h, label) {
    const a = this.pt(al, ac, 0), b = this.pt(al, ac, h), x = this.fx; if (!a || !b) return; const w = Math.max(4, Math.round(a.k * 0.34)), u = Math.max(3, Math.round(a.k * 0.24)), X = Math.round(a.x), Y = Math.round(b.y), l = Math.round(a.y - b.y);
    x.fillStyle = '#14182a'; x.fillRect(X - 1, Y - 1, 3, l + 1); x.fillStyle = '#e8e6dc'; x.fillRect(X, Y, 1, l); x.fillStyle = '#14182a'; x.fillRect(X, Y - 1, w + 2, u + 2); x.fillStyle = col; x.fillRect(X + 1, Y, w, u); if (!label) return;
    let y = b.y - 5; const lx = a.x + w / 2; for (const [X2, Y2] of this.late) if (Math.abs(X2 - lx) < 30 && Math.abs(Y2 - y) < 9) y = Y2 - 10; this.late.push([lx, y, label, col]); // (two marks about the same: one over the other)
  }
  /** a round thing: a disc flat to the ground, or a ball (flat 1) @param {Pt} q @param {number} r @param {number} flat @param {string} col @param {string} lit */
  round(q, r, flat, col, lit) {
    const x = this.fx, el = (/** @type {number} */ R, /** @type {string} */ c, dy = 0, k = flat) => { const n = Math.round(R * k); x.fillStyle = c; for (let y = -n; y <= n; y++) { const w = Math.round(R * Math.sqrt(Math.max(0, 1 - (y / (n + 0.6)) ** 2))); x.fillRect(Math.round(q.x) - w, Math.round(q.y) + y + dy, w * 2, 1); } };
    el(r + 1.5, '#10152a'); el(r, col); el(r * 0.55, lit, -1, flat * 0.6);
  }
  /** onto the screen */
  end() {
    const { x, u, g } = this, sh = this.shake > 0 ? Math.round(Math.sin(this.t * 90) * this.shake * 5) : 0; if (!g) return; x.imageSmoothingEnabled = false; x.setTransform(u, 0, 0, u, 0, 0); x.fillStyle = '#151b2e'; x.fillRect(0, 0, this.W, this.Hu);
    x.translate(0, -this.top + sh); x.drawImage(g.picture(), 0, 0, g.w, g.h, -this.ox, 0, g.w * ART, g.h * ART);
    for (const f of this.flash) { x.fillStyle = f.a > 0.5 ? '#fff' : '#cfd8ff'; x.fillRect(f.x - this.ox, f.y, 6, 6); }
    x.drawImage(this.f, 0, 0, this.f.width * ART, this.f.height * ART); x.textAlign = 'center'; for (const [X, Y, t, c] of this.late) this.text(t, X * ART, Y * ART, 26, c); x.setTransform(u, 0, 0, u, 0, 0);
  }
  /** @param {string} t @param {number} X @param {number} Y @param {number} size @param {string} col */
  text(t, X, Y, size, col) { const { x } = this; x.font = `${size}px "Jersey 15", Archivo, sans-serif`; x.lineJoin = 'round'; x.strokeStyle = '#10152a'; x.lineWidth = size * 0.2; x.strokeText(t, X, Y); x.fillStyle = col; x.fillText(t, X, Y); }
  /** @param {number} dt */
  tick(dt) { this.t += dt; this.shake = Math.max(0, this.shake - dt * 3); for (const f of this.flash) f.a -= dt * 5; this.flash = this.flash.filter((f) => f.a > 0); }
  /** cameras go off in the stands @param {number} n */
  flashes(n) { for (let i = 0; i < n; i++) this.flash.push({ x: this.ox + Math.floor((Math.random() * this.W) / 6) * 6, y: Math.floor((this.g?.C.side ? 190 + Math.random() * 60 : 20 + Math.random() * 270) / 6) * 6, a: 0.4 + Math.random() * 1.4 }); }
}
