// The creator's map: the land from above with the line on it, moved about and zoomed with two fingers or the wheel, and what a finger or the
// mouse does there with each tool (creator.js says what comes of it).

import { clamp } from '../util.js';
import { LAND, PROPS, SURFACES, alongOf, cutsOf, lineOf, nearestOn, placeAt, raceOf } from '../game/ownCourse.js';
import { dressLand, groundOf, jumpMark, propMark, wayAt } from '../render/ownPicture.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** what is picked: one of a list of the doc's, or the finish. end: which end or point of it @typedef {{ k: 'pts' | 'hills' | 'trees' | 'ponds' | 'blds' | 'fences' | 'jumps' | 'props' | 'cuts' | 'names' | 'fin', i: number, end?: number }} Sel */
/** pt: the finger, in pixels of the page; x, y: in meters on the land
 * @typedef {{ x: number, y: number, near: number }} Spot near: how many meters a fingertip covers */
/** what the page does with it. grab: something taken hold of, or true to have the drag as painting, or null to move the map; brush: how far out it goes (m), 0: none; draft: a way being drawn
 * @typedef {{ doc: () => OwnDoc, tool: () => string, sel: () => Sel | null, brush: () => number, draft: () => number[][], bad: () => [number, number][], grab: (s: Spot) => boolean, drag: (s: Spot, from: Spot) => void, drop: () => void, tap: (s: Spot) => void, undoLive: () => void, stroke: () => boolean }} Hands */

export class CreatorMap {
  /** @param {HTMLCanvasElement} cv @param {Hands} hands */
  constructor(cv, hands) {
    this.cv = cv; this.hands = hands; this.x = LAND / 2; this.y = LAND / 2; /** pixels to the meter */ this.k = 0.3; this.W = 0; this.H = 0;
    this.fine = true; this.asked = 0;
    /** @type {number | null} a place on the line shown from the profile, m along it */ this.mark = null;
    /** @type {Spot | null} where the mouse is */ this.over = null;
    /** @type {{ ground: HTMLCanvasElement | null, gk: any[], dress: HTMLCanvasElement | null, dk: any[] }} */ this.kept = { ground: null, gk: [], dress: null, dk: [] };
    this.wire();
    this.sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (this.cv.isConnected) this.size(); }) : null;
    this.sizes?.observe(cv);
  }
  size() {
    const r = this.cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1), first = !this.W;
    if (!r.width || !r.height) return;
    this.W = r.width; this.H = r.height; this.dpr = dpr; this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr);
    if (first) this.fit(); else this.hold();
    this.paint();
  }
  /** the whole line in sight, or all of the land where there is none */
  fit() {
    const l = lineOf(this.hands.doc()); let [a, b, c, d] = [0, 0, LAND, LAND];
    if (l) { a = b = Infinity; c = d = -Infinity; for (let i = 0; i < l.n; i += 4) { a = Math.min(a, l.X[i]); c = Math.max(c, l.X[i]); b = Math.min(b, l.Y[i]); d = Math.max(d, l.Y[i]); } const m = 110; a -= m; b -= m; c += m; d += m; }
    this.k = clamp(Math.min(this.W / (c - a), (this.H - 44) / (d - b)), this.least(), 4); this.x = (a + c) / 2; this.y = (b + d) / 2 - 22 / this.k; // (clear of the buttons along the top)
    this.hold(); this.draw();
  }
  least() { return Math.min(this.W, this.H) / LAND * 0.96; }
  hold() {
    this.k = clamp(this.k, this.least(), 5);
    const w = this.W / this.k / 2, h = this.H / this.k / 2;
    this.x = w * 2 > LAND ? LAND / 2 : clamp(this.x, w, LAND - w); this.y = h * 2 > LAND ? LAND / 2 : clamp(this.y, h, LAND - h);
  }
  /** @param {number} f @param {number} [px] @param {number} [py] the place that stays where it is */
  zoom(f, px = this.W / 2, py = this.H / 2) {
    const [mx, my] = this.land(px, py); this.k = clamp(this.k * f, this.least(), 5);
    this.x = mx - (px - this.W / 2) / this.k; this.y = my - (py - this.H / 2) / this.k; this.hold(); this.draw();
  }
  /** @param {number} x @param {number} y */
  show(x, y) { this.k = Math.max(this.k, 0.9); this.x = x; this.y = y; this.hold(); this.draw(); }
  /** moved over only if it isn't in sight @param {number} x @param {number} y */
  see(x, y) { const X = this.W / 2 + (x - this.x) * this.k, Y = this.H / 2 + (y - this.y) * this.k; if (X < 20 || Y < 60 || X > this.W - 20 || Y > this.H - 20) { this.x = x; this.y = y; this.hold(); this.draw(); } }
  /** @param {number} px @param {number} py @returns {[number, number]} */
  land(px, py) { return [this.x + (px - this.W / 2) / this.k, this.y + (py - this.H / 2) / this.k]; }
  /** @param {{ clientX: number, clientY: number, pointerType?: string }} e @returns {Spot & { px: number, py: number }} */
  spot(e) { const r = this.cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, [x, y] = this.land(px, py); return { x, y, px, py, near: (e.pointerType === 'touch' ? 24 : 13) / this.k }; }

  wire() {
    const cv = this.cv, H = this.hands;
    /** @type {Map<number, ReturnType<CreatorMap['spot']>>} */ const down = new Map();
    /** @type {{ from: ReturnType<CreatorMap['spot']>, how: 'wait' | 'pan' | 'drag' | 'two' | 'none', holds: boolean, x: number, y: number } | null} */ let g = null;
    cv.onpointerdown = (e) => {
      cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true });
      const s = this.spot(e); down.set(e.pointerId, s);
      if (down.size === 2) { if (g?.holds) { H.undoLive(); H.drop(); } this.over = null; g = { from: s, how: 'two', holds: false, x: this.x, y: this.y }; this.fine = true; return; }
      if (down.size > 2) return;
      const pan = e.button === 1 || e.button === 2;
      g = { from: s, how: pan ? 'pan' : 'wait', holds: !pan && H.grab(s), x: this.x, y: this.y };
      if (pan) e.preventDefault(); this.over = s;
      this.draw();
    };
    cv.onpointermove = (e) => {
      const s = this.spot(e), was = down.get(e.pointerId);
      if (e.pointerType !== 'touch' || was) this.over = s;
      if (!was) { this.draw(); return; }
      if (!g) return;
      if (g.how === 'two') {
        const [a, b] = [...down.values()], d0 = Math.hypot(a.px - b.px, a.py - b.py), m0 = [(a.px + b.px) / 2, (a.py + b.py) / 2];
        down.set(e.pointerId, s);
        const [c, d] = [...down.values()], d1 = Math.hypot(c.px - d.px, c.py - d.py), m1 = [(c.px + d.px) / 2, (c.py + d.py) / 2];
        this.x -= (m1[0] - m0[0]) / this.k; this.y -= (m1[1] - m0[1]) / this.k; this.zoom(d1 / Math.max(10, d0), m1[0], m1[1]);
        return;
      }
      down.set(e.pointerId, s);
      if (g.how === 'wait' && Math.hypot(s.px - g.from.px, s.py - g.from.py) > (e.pointerType === 'touch' ? 7 : 3)) g.how = g.holds ? 'drag' : 'pan';
      if (g.how === 'pan') { this.x = g.x - (s.px - g.from.px) / this.k; this.y = g.y - (s.py - g.from.py) / this.k; this.hold(); this.draw(); }
      if (g.how === 'drag') { this.fine = false; H.drag(s, g.from); }
    };
    const up = (/** @type {PointerEvent} */ e) => {
      const s = down.get(e.pointerId); if (!s) return;
      down.delete(e.pointerId); if (e.pointerType === 'touch') this.over = null;
      if (!g) return;
      if (g.how === 'two') { g = down.size ? { ...g, how: 'none' } : null; return; }
      const { how } = g; g = null; this.fine = true;
      if (e.type === 'pointercancel') { H.undoLive(); H.drop(); } else if (how === 'wait') H.tap(s); else if (how === 'drag') H.drop();
      this.draw();
    };
    cv.onpointerup = up; cv.onpointercancel = up;
    cv.onpointerleave = () => { this.over = null; this.draw(); };
    cv.oncontextmenu = (e) => e.preventDefault();
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const s = this.spot(e); this.zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), s.px, s.py); }, { passive: false });
  }

  /** drawn at the next frame, once however often it's asked */
  draw() { if (!this.asked) this.asked = requestAnimationFrame(() => { this.asked = 0; if (this.cv.isConnected) this.paint(); }); }
  paint() {
    if (!this.W) return;
    const doc = this.hands.doc(), x = /** @type {CanvasRenderingContext2D} */ (this.cv.getContext('2d')), dpr = this.dpr ?? 1, k = this.k, K = this.kept;
    // the ground, and what stands on it: each kept till something of its own changes; coarse while a hill is on the move
    const gk = [doc.hills, doc.ponds, doc.roll, doc.seed, doc.look, doc.season, this.fine], same = (/** @type {any[]} */ a, /** @type {any[]} */ b) => a.length === b.length && a.every((v, i) => v === b[i]);
    if (!K.ground || !same(K.gk, gk)) { if (!(same(K.gk.slice(0, 6), gk.slice(0, 6)) && K.gk[6])) K.ground = groundOf(doc, this.fine ? 320 : 128); K.gk = gk; }
    const dk = [doc.woods, doc.trees, doc.ponds, doc.blds, doc.fences, doc.areas, doc.look, doc.season];
    if (!K.dress || !same(K.dk, dk)) { const c = K.dress ?? document.createElement('canvas'); c.width = c.height = 1600; dressLand(/** @type {CanvasRenderingContext2D} */ (c.getContext('2d')), { ...doc, props: [], jumps: [] }, 1); K.dress = c; K.dk = dk; }
    const ox = this.W / 2 - this.x * k, oy = this.H / 2 - this.y * k, X = (/** @type {number} */ v) => ox + v * k, Y = (/** @type {number} */ v) => oy + v * k;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = '#2b3350'; x.fillRect(0, 0, this.W, this.H);
    x.imageSmoothingEnabled = false;
    x.drawImage(/** @type {HTMLCanvasElement} */ (K.ground), ox, oy, LAND * k, LAND * k); x.drawImage(/** @type {HTMLCanvasElement} */ (K.dress), ox, oy, LAND * k, LAND * k);
    x.lineCap = 'round'; x.lineJoin = 'round';
    const tool = this.hands.tool(), sel = this.hands.sel(), l = lineOf(doc), race = raceOf(doc);
    if (tool === 'hills') this.rings(x, doc, sel, X, Y);
    if (l) {
      const wide = (/** @type {number} */ w) => Math.max(5, w * k), step = Math.max(1, Math.floor(3 / (k * 2)));
      const path = (/** @type {number} */ a, /** @type {number} */ b) => { x.beginPath(); for (let i = a; ; i = Math.min(b, i + step)) { const q = l.loop ? i % l.n : Math.min(l.n - 1, i); x.lineTo(X(l.X[q]), Y(l.Y[q])); if (i >= b) break; } x.stroke(); };
      /** @type {[number, number][]} stretches of one ground and width */ const runs = [];
      for (let i = 0, a = 0; i <= l.n; i++) if (i === l.n || l.terr[i] !== l.terr[a] || l.w[i] !== l.w[a]) { runs.push([a, i === l.n ? (l.loop ? l.n : l.n - 1) : i]); a = i; }
      for (const [w, c] of /** @type {[number, string][]} */ ([[5, 'rgba(21,27,46,.8)'], [2.6, '#fffbef']])) { x.strokeStyle = c; for (const [a, b] of runs) { x.lineWidth = wide(l.w[a]) + w; path(a, b); } }
      for (const [a, b] of runs) { x.lineWidth = wide(l.w[a]); x.strokeStyle = SURFACES[l.terr[a]].col; path(a, b); }
      // which way it goes
      const gap = Math.max(70, 90 / k); x.fillStyle = '#151b2e';
      for (let d = gap * 0.5; d < l.len; d += gap) { const [a, b] = placeAt(l, d), [c, e] = placeAt(l, d + 4), t = Math.atan2(e - b, c - a), r = 5; x.save(); x.translate(X(a), Y(b)); x.rotate(t); x.beginPath(); x.moveTo(r, 0); x.lineTo(-r * 0.7, -r * 0.8); x.lineTo(-r * 0.7, r * 0.8); x.closePath(); x.fill(); x.restore(); }
    }
    this.others(x, doc, sel, X, Y);
    for (const p of doc.props) propMark(x, p, X(p[0]), Y(p[1]), k, tool === 'things' ? 7 : 4);
    if (l) for (const j of doc.jumps) { const { i, off } = nearestOn(l, j[0], j[1]); if (off < 25) jumpMark(x, j[2], { x: X(l.X[i]), y: Y(l.Y[i]), a: wayAt(l, i), w: Math.max(l.w[i], 9 / k), k, least: 7 }); }
    if (l && race) this.gates(x, l, race, X, Y, sel);
    if (tool === 'route' || tool === 'ground') doc.pts.forEach((p, i) => {
      const on = sel?.k === 'pts' && sel.i === i, first = !i && !doc.loop && doc.pts.length > 2, r = tool === 'ground' ? 4 : on ? 9 : first ? 9 : 6.5;
      x.beginPath(); x.arc(X(p[0]), Y(p[1]), r, 0, 7); x.fillStyle = on ? '#c4361f' : first ? '#ffd23f' : '#fffbef'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#151b2e'; x.stroke();
    });
    this.named(x, doc, sel, X, Y);
    if (tool === 'things' && sel) this.boxed(x, doc, sel, X, Y);
    const draft = this.hands.draft();
    if (draft.length) {
      const P = this.over && draft.length < 400 && !this.hands.stroke() ? [...draft, [this.over.x, this.over.y]] : draft;
      for (const [w, c, dash] of /** @type {[number, string, number[]][]} */ ([[8, '#151b2e', []], [4, '#ffd23f', [9, 7]]])) { x.beginPath(); for (const p of P) x.lineTo(X(p[0]), Y(p[1])); x.lineWidth = w; x.strokeStyle = c; x.setLineDash(dash); x.stroke(); } x.setLineDash([]);
    }
    if (this.hands.brush() && this.over) { x.beginPath(); x.arc(X(this.over.x), Y(this.over.y), this.hands.brush() * k, 0, 7); x.lineWidth = 2; x.strokeStyle = '#fffbef'; x.stroke(); }
    if (this.mark != null && l) { const [a, b] = placeAt(l, this.mark); x.beginPath(); x.arc(X(a), Y(b), 8, 0, 7); x.fillStyle = '#ffd23f'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#151b2e'; x.stroke(); }
    for (const [a, b] of this.hands.bad()) { x.beginPath(); x.arc(X(a), Y(b), 17, 0, 7); x.lineWidth = 6; x.strokeStyle = '#fffbef'; x.stroke(); x.lineWidth = 3; x.strokeStyle = '#c4361f'; x.stroke(); }
    // how far a hundred meters is
    const m = [50, 100, 200, 400].find((q) => q * k > 46) ?? 400; x.fillStyle = 'rgba(21,27,46,.8)'; x.fillRect(8, this.H - 26, m * k + 12, 18); x.fillStyle = '#fffbef'; x.fillRect(14, this.H - 13, m * k, 2); x.font = '700 11px Archivo, sans-serif'; x.textBaseline = 'alphabetic'; x.fillText(`${m} m`, 14, this.H - 16);
  }
  /** the other ways around a lap, and the picked one's points @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {Sel | null} sel @param {(v: number) => number} X @param {(v: number) => number} Y */
  others(x, doc, sel, X, Y) {
    const route = this.hands.tool() === 'route';
    cutsOf(doc).forEach((c, i) => {
      const raw = doc.cuts[i], on = sel?.k === 'cuts' && sel.i === i, w = Math.max(5, (c?.w ?? 6) * this.k), go = () => { x.beginPath(); if (c) for (let q = 0; q < c.X.length; q += 2) x.lineTo(X(c.X[q]), Y(c.Y[q])); else for (let q = 2; q < raw.length; q += 2) x.lineTo(X(raw[q]), Y(raw[q + 1])); };
      for (const [m, col] of /** @type {[number, string][]} */ ([[5, on ? '#c4361f' : 'rgba(21,27,46,.8)'], [2.6, '#fffbef'], [0, SURFACES[raw[0]].col]])) { go(); x.lineWidth = w + m; x.strokeStyle = col; x.stroke(); }
      go(); x.setLineDash([2, 12]); x.lineWidth = 2.5; x.strokeStyle = '#151b2e'; x.stroke(); x.setLineDash([]);
      if (route) for (let q = 2; q < raw.length; q += 2) { const it = on && sel?.end === (q - 2) / 2; x.beginPath(); x.arc(X(raw[q]), Y(raw[q + 1]), it ? 8 : on ? 6.5 : 4.5, 0, 7); x.fillStyle = it ? '#c4361f' : '#fffbef'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#151b2e'; x.stroke(); }
    });
  }
  /** what the maker calls places on the line @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {Sel | null} sel @param {(v: number) => number} X @param {(v: number) => number} Y */
  named(x, doc, sel, X, Y) {
    x.font = '700 12px Archivo, sans-serif'; x.textBaseline = 'middle';
    doc.names.forEach(([a, b, t], i) => {
      const on = sel?.k === 'names' && sel.i === i, w = x.measureText(t).width + 12, px = X(a), py = Y(b);
      x.beginPath(); x.moveTo(px, py); x.lineTo(px - 5, py - 9); x.lineTo(px + 5, py - 9); x.closePath(); x.fillStyle = on ? '#c4361f' : '#fffbef'; x.fill();
      x.fillRect(px - w / 2, py - 27, w, 19); x.fillStyle = on ? '#fff' : '#151b2e'; x.fillText(t, px - w / 2 + 6, py - 17);
    });
  }
  /** the hills' rings, and the picked one's handles @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {Sel | null} sel @param {(v: number) => number} X @param {(v: number) => number} Y */
  rings(x, doc, sel, X, Y) {
    doc.hills.forEach((h, i) => {
      const on = sel?.k === 'hills' && sel.i === i, r = h[2] * this.k;
      x.beginPath(); x.arc(X(h[0]), Y(h[1]), r, 0, 7); x.setLineDash(on ? [] : [5, 6]); x.lineWidth = on ? 3 : 2; x.strokeStyle = on ? '#c4361f' : 'rgba(255,251,239,.75)'; x.stroke(); x.setLineDash([]);
      x.font = '700 13px Archivo, sans-serif'; const t = `${h[3] > 0 ? '+' : ''}${h[3]} m`, w = x.measureText(t).width + 12;
      x.fillStyle = on ? '#c4361f' : '#151b2e'; x.fillRect(X(h[0]) - w / 2, Y(h[1]) - 11, w, 22); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, X(h[0]) - w / 2 + 6, Y(h[1]) + 1);
      if (on) { x.beginPath(); x.arc(X(h[0]) + r, Y(h[1]), 8, 0, 7); x.fillStyle = '#fffbef'; x.fill(); x.lineWidth = 2.5; x.strokeStyle = '#c4361f'; x.stroke(); }
    });
  }
  /** the start and the finish across the line @param {CanvasRenderingContext2D} x @param {import('../game/ownCourse.js').Line} l @param {{ start: number, finish: number }} race @param {(v: number) => number} X @param {(v: number) => number} Y @param {Sel | null} sel */
  gates(x, l, race, X, Y, sel) {
    const one = Math.abs(race.start - race.finish) < 6 && l.loop;
    for (const [d, t] of /** @type {[number, string][]} */ (one ? [[race.finish, 'Start and finish']] : [[race.start, 'Start'], [race.finish, 'Finish']])) {
      const q = clamp(d, 1, l.len - 1), [a, b] = placeAt(l, q), [c, e] = placeAt(l, q + 3), L = Math.hypot(c - a, e - b) || 1, nx = -(e - b) / L, ny = (c - a) / L, r = Math.max(11, 9 * this.k), fin = t !== 'Start', px = X(a), py = Y(b);
      x.lineWidth = 7; x.strokeStyle = '#151b2e'; x.beginPath(); x.moveTo(px - nx * r, py - ny * r); x.lineTo(px + nx * r, py + ny * r); x.stroke();
      x.lineWidth = 3.5; x.strokeStyle = fin ? '#ff5a3c' : '#7bdc6a'; x.stroke();
      x.font = '700 12px Archivo, sans-serif'; const w = x.measureText(t).width + 12, up = ny > 0 ? -1 : 1, on = sel?.k === 'fin';
      const tx = clamp(px + nx * up * (r + 8) - (nx * up < -0.3 ? w : nx * up > 0.3 ? 0 : w / 2), 4, this.W - w - 4), ty = clamp(py + ny * up * (r + 8) - (ny * up < -0.3 ? 18 : ny * up > 0.3 ? 0 : 9), 4, this.H - 24);
      x.fillStyle = fin && on ? '#c4361f' : '#151b2e'; x.fillRect(tx, ty, w, 19); x.fillStyle = '#fffbef'; x.textBaseline = 'middle'; x.fillText(t, tx + 6, ty + 10.5);
    }
  }
  /** a ring around what's picked @param {CanvasRenderingContext2D} x @param {OwnDoc} doc @param {Sel} sel @param {(v: number) => number} X @param {(v: number) => number} Y */
  boxed(x, doc, sel, X, Y) {
    if (sel.k === 'fin' || sel.k === 'pts' || sel.k === 'hills' || sel.k === 'cuts' || sel.k === 'names') return;
    const o = doc[sel.k][sel.i]; if (!o) return;
    x.lineWidth = 3; x.strokeStyle = '#c4361f';
    if (sel.k === 'fences') { for (const [a, b] of [[o[0], o[1]], [o[2], o[3]]]) { x.beginPath(); x.arc(X(a), Y(b), 8, 0, 7); x.fillStyle = '#fffbef'; x.fill(); x.stroke(); } return; }
    const r = sel.k === 'ponds' ? o[2] * Math.sqrt(o[3]) * 1.2 : sel.k === 'blds' ? [16, 10, 33, 16, 7][o[2]] : sel.k === 'props' ? PROPS[o[2]].r : 8;
    x.beginPath(); x.arc(X(o[0]), Y(o[1]), Math.max(12, r * this.k + 5), 0, 7); x.stroke();
  }
  gone() { this.sizes?.disconnect(); cancelAnimationFrame(this.asked); }
}
/** how far along the line a place near it is, or null @param {OwnDoc} doc @param {Spot} s */
export function onLine(doc, s) {
  const l = lineOf(doc); if (!l) return null;
  const { i, off } = nearestOn(l, s.x, s.y);
  return off < Math.max(s.near, l.w[i] / 2) ? { d: l.d[i], u: l.u[i] } : null;
}
/** the finish's place on the land @param {OwnDoc} doc */
export const finishAt = (doc) => { const l = lineOf(doc); return l && doc.loop ? placeAt(l, alongOf(l, doc.fin)) : null; };
