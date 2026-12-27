// What the three events are drawn on: the stadium as the game drew it (img/, in its own art pixels, three across), what is painted onto it,
// and a finer layer for the people and what moves, as the game has it.
import { CAMS } from './cams.js';
import { joints, lens, paint, pixels } from './figure.js';

export const ART = 3, FINE = 1.5, H = 690;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** a backdrop: its picture at art size, painted on in whole pixels */
export class Ground {
  constructor(name, im) {
    this.name = name; this.C = CAMS[name]; this.pt = lens(this.C); this.w = im.width; this.h = im.height;
    this.cv = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }); this.x = this.cv.getContext('2d', { willReadFrequently: true });
    this.x.drawImage(im, 0, 0); this.base = this.x.getImageData(0, 0, this.w, this.h); this.I = this.x.getImageData(0, 0, this.w, this.h); this.dirty = false;
  }
  /** back to how it was at keep() */
  reset() { this.I.data.set(this.base.data); this.dirty = true; }
  keep() { this.base.data.set(this.I.data); }
  dot(X, Y, c, a = 1) { X |= 0; Y |= 0; if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return; const i = (Y * this.w + X) * 4, d = this.I.data; for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * (1 - a) + c[j] * a; this.dirty = true; }
  /** a flat shape given by its corners in the field @param {number[][]} P @param {string | ((X: number, Y: number) => number[] | null)} col */
  poly(P, col, a = 1) {
    const Q = P.map((p) => this.pt(p[0], p[1], p[2] ?? 0)); if (Q.some((q) => !q)) return;
    const V = Q.map((q) => [q.x / ART, q.y / ART]), c = typeof col === 'string' ? rgb(col) : null, y0 = Math.max(0, Math.floor(Math.min(...V.map((v) => v[1])))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...V.map((v) => v[1]))));
    for (let y = y0; y <= y1; y++) {
      const xs = [], Y = y + 0.5; V.forEach((v, i) => { const u = V[(i + 1) % V.length]; if (v[1] <= Y !== u[1] <= Y) xs.push(v[0] + ((Y - v[1]) * (u[0] - v[0])) / (u[1] - v[1])); }); xs.sort((m, n) => m - n);
      for (let i = 0; i + 1 < xs.length; i += 2) for (let X = Math.max(0, Math.round(xs[i])); X < Math.min(this.w, Math.round(xs[i + 1])); X++) { const k = c ?? col(X, y); if (k) this.dot(X, y, k, a); }
    }
  }
  rect([a0, a1, c0, c1], col, z = 0, a = 1) { this.poly([[a0, c0, z], [a1, c0, z], [a1, c1, z], [a0, c1, z]], col, a); }
  line(p, q, col, a = 1, w = 1) { const A = this.pt(p[0], p[1], p[2] ?? 0), B = this.pt(q[0], q[1], q[2] ?? 0); if (!A || !B) return; const n = Math.ceil(Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y)) / ART) + 1, c = rgb(col); for (let i = 0; i <= n; i++) for (let k = 0; k < w; k++) this.dot((A.x + ((B.x - A.x) * i) / n) / ART, (A.y + ((B.y - A.y) * i) / n) / ART + k, c, a); }
  picture() { if (this.dirty) { this.x.putImageData(this.I, 0, 0); this.dirty = false; } return this.cv; }
}

export class Stage {
  /** @param {HTMLCanvasElement} cv */
  constructor(cv) { this.cv = cv; this.x = cv.getContext('2d'); this.f = document.createElement('canvas'); this.fx = this.f.getContext('2d', { willReadFrequently: true }); this.ox = 0; this.t = 0; this.zoom = 1; this.low = 0.55; this.shake = 0; this.flash = []; this.fit(); }
  fit() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), w = Math.max(200, Math.round(r.width * d)), h = Math.max(150, Math.round(r.height * d));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.u = Math.max(h / H, w / 1600); this.s = this.u * this.zoom; this.Wu = w / this.u; this.Hu = h / this.u; this.tall = h > w * 1.15; if (this.tall) { this.u = this.s = w / 560; this.Wu = 560; this.Hu = h / this.u; } this.W = w / this.s; this.top = Math.max(0, (H - h / this.s) * this.low); this.Hv = Math.min(H, h / this.s);
    const fw = Math.ceil(this.W / FINE) + 2, fh = Math.ceil(H / FINE); if (this.f.width !== fw || this.f.height !== fh) { this.f.width = fw; this.f.height = fh; }
  }
  /** a new picture of a backdrop, x0 (its own pixels) at the middle */
  begin(g, mid) {
    this.g = g; const most = g.w * ART - this.W; this.ox = Math.round(Math.max(0, Math.min(most, mid - this.W / 2)) / ART * 3) ; if (most < 0) this.ox = Math.round(most / 2);
    this.fx.clearRect(0, 0, this.f.width, this.f.height); this.late = [];
    this.pt = (a, c, z) => { const p = g.pt(a, c, z); return p && { x: (p.x - this.ox) / FINE, y: p.y / FINE, d: p.d, k: p.k / FINE }; };
  }
  /** somebody @param {any} P @param {any} at @param {{ look: any, kit: any, h?: number }} who */
  person(P, at, who, o = {}) {
    const J = joints(P, at, who.h ?? 1.78), S = this.pt(at.al, at.ac, 0); if (!S) return J;
    if (o.shadow !== false) { const x = this.fx, z = Math.max(0, J.hip[2] - 0.95 - (o.floor ?? 0)), q = this.pt(J.hip[0] + 0.1, J.hip[1] + 0.05, o.floor ?? 0); if (q) { x.fillStyle = 'rgba(12,20,16,.38)'; const rx = q.k * (0.42 - Math.min(0.16, z * 0.1)), ry = rx * (o.flat ?? 0.2); for (let y = -Math.round(ry); y <= Math.round(ry); y++) { const h = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2))); x.fillRect(Math.round(q.x) - h, Math.round(q.y) + y, h * 2, 1); } } }
    const t = (this.tmp ??= document.createElement('canvas')); if (t.width !== this.f.width || t.height !== this.f.height) { t.width = this.f.width; t.height = this.f.height; this.tx = t.getContext('2d', { willReadFrequently: true }); }
    const r = S.k * 1.75, c = this.pt(...J.hip); if (!c || c.x < -r || c.x > t.width + r) return J;
    const box = [c.x - r, c.y - r * 1.05, r * 2, r * 2.1].map(Math.round), x = this.tx; box[0] = Math.max(0, box[0]); box[1] = Math.max(0, box[1]);
    x.clearRect(box[0] - 2, box[1] - 2, box[2] + 4, box[3] + 4); paint(x, this.pt, J, who.look, who.kit, o); pixels(x, box); this.fx.drawImage(t, ...box, ...box);
    return J;
  }
  /** hard-edged pixels between two points of the field */
  bar(p, q, w, col, col2, every = 6, edge = false) { const A = this.pt(...p), B = this.pt(...q); if (!A || !B) return; const x = this.fx, n = Math.max(1, Math.ceil(Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y)))); for (let e = edge ? 0 : 1; e < 2; e++) for (let i = 0; i <= n; i++) { const u = i / n, W = Math.max(1, Math.round((A.k + (B.k - A.k) * u) * w)); x.fillStyle = !e ? '#14182a' : col2 && Math.floor(u * every * 2) % 2 ? col2 : col; const o = e ? 0 : 1; x.fillRect(Math.round(A.x + (B.x - A.x) * u - W / 2) - o, Math.round(A.y + (B.y - A.y) * u - W / 2) - o, W + o * 2, W + o * 2); } }
  shape(P, col) { const x = this.fx, Q = P.map((p) => this.pt(...p)); if (Q.some((q) => !q)) return; x.fillStyle = col; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y))); x.fill(); }
  /** a pennant stuck in the ground */
  flag(al, ac, col, h = 0.9, label) { const a = this.pt(al, ac, 0), b = this.pt(al, ac, h); if (!a || !b) return; const x = this.fx, w = Math.max(4, Math.round(a.k * 0.34)), u = Math.max(3, Math.round(a.k * 0.24)); x.fillStyle = '#14182a'; x.fillRect(Math.round(a.x) - 1, Math.round(b.y) - 1, 3, Math.round(a.y - b.y) + 1); x.fillStyle = '#e8e6dc'; x.fillRect(Math.round(a.x), Math.round(b.y), 1, Math.round(a.y - b.y)); x.fillStyle = '#14182a'; x.fillRect(Math.round(a.x), Math.round(b.y) - 1, w + 2, u + 2); x.fillStyle = col; x.fillRect(Math.round(a.x) + 1, Math.round(b.y), w, u); if (label) this.late.push([a.x + w / 2, b.y - 5, label, col]); }
  /** onto the screen */
  end() {
    const { x, s, g } = this, sh = this.shake > 0 ? Math.round(Math.sin(this.t * 90) * this.shake * 5) : 0; x.imageSmoothingEnabled = false; x.setTransform(s, 0, 0, s, 0, 0); x.fillStyle = '#151b2e'; x.fillRect(0, 0, this.W, this.cv.height / s);
    x.translate(0, -this.top + sh); x.drawImage(g.picture(), 0, 0, g.w, g.h, -this.ox, 0, g.w * ART, g.h * ART);
    for (const f of this.flash) { x.fillStyle = f.a > 0.5 ? '#fff' : '#cfd8ff'; x.fillRect(f.x - this.ox, f.y, 6, 6); }
    x.drawImage(this.f, 0, 0, this.f.width * FINE, this.f.height * FINE);
    x.textAlign = 'center'; for (const [X, Y, t, c] of this.late) this.text(t, X * FINE, Y * FINE, 26, c);
    x.setTransform(s, 0, 0, s, 0, 0);
  }
  text(t, X, Y, size, col, edge = '#10152a') { const { x } = this; x.font = `${size}px "Jersey 15", Archivo, sans-serif`; x.lineJoin = 'round'; x.strokeStyle = edge; x.lineWidth = size * 0.2; x.strokeText(t, X, Y); x.fillStyle = col; x.fillText(t, X, Y); }
  tick(dt) { this.t += dt; this.shake = Math.max(0, this.shake - dt * 3); for (const f of this.flash) f.a -= dt * 5; this.flash = this.flash.filter((f) => f.a > 0); }
  /** cameras go off in the stands */
  flashes(n) { for (let i = 0; i < n; i++) this.flash.push({ x: this.ox + Math.floor((Math.random() * this.W) / 6) * 6, y: Math.floor((20 + Math.random() * 270) / 6) * 6, a: 0.4 + Math.random() * 1.4 }); }
}
