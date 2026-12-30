// The course being made, walked on: the whole page is the view from the ground, looked around in all the way, forward and back along the line, or
// ridden from start to finish. Whatever the map's tools do is done here on the ground itself, where it is pressed (creatorEdit.js).

import { clamp } from '../util.js';
import { LAND, lineOf } from '../game/ownCourse.js';
import { drawProfile } from '../render/overview.js';
import { pictureOf } from '../render/ownPicture.js';
import { lapLengths } from './creatorTools.js';
import { $, $canvas } from './screenTypes.js';

/** @typedef {import('../game/ownCourse.js').OwnDoc} OwnDoc */
/** @typedef {import('./creatorMap.js').Sel} Sel */
/** @typedef {import('./creatorMap.js').Spot} Spot */
/** what the page does with a hand on the ground: as on the map (creatorMap.js), and take: this one is taken hold of; draws: the drag draws something
 * @typedef {{ doc: () => OwnDoc, tool: () => string, sel: () => Sel | null, brush: () => number, grab: (s: Spot) => boolean, drag: (s: Spot, from: Spot) => void, drop: () => void, tap: (s: Spot) => void, undoLive: () => void, take: (q: Sel) => void, draws: () => boolean }} Hands */

/** how fast you walk (m/s), sooner or later, and how fast the ride is at 1 */ const WALK = 7, RUN = 26, RIDE = 20;
const SPEEDS = [0.5, 1, 2, 4, 8]; let speed = 2;
/** how fast a key turns the head (radians a second), and how far up and down it goes */ const TURN = 1.5, UP = -0.55, DOWN = 0.75;
/** a finger held still this long (ms) with a brush begins to paint */ const HOLD = 260;
const KEYS = /** @type {Record<string, string>} */ ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'on', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', KeyW: 'on', KeyS: 'back', PageUp: 'up', PageDown: 'down' });

export class OnFoot {
  /** @param {{ live: import('./creatorLive.js').LiveLand, hands: Hands, side: HTMLElement, closed: () => void }} o side: the tools, taken along */
  constructor({ live, hands, side, closed }) {
    this.live = live; this.hands = hands; this.side = side; this.home = side.parentElement; this.closed = closed; this.riding = false; /** how far along (m), the head's turn from the way it goes, and down */ this.s = 0; this.turn = 0; this.tip = 0.08;
    /** keys and buttons held @type {Set<string>} */ this.held = new Set(); this.going = 0; /** @type {{ x: number, y: number } | null} */ this.over = null;
    const root = (this.root = document.createElement('div')), page = $('#scr-page'), was = live.where();
    root.className = 'cr-walk'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'On the ground');
    const hold = (/** @type {string} */ k, /** @type {string} */ t, /** @type {string} */ say) => `<button data-hold="${k}" aria-label="${say}" title="${say}">${t}</button>`;
    root.innerHTML = `<div class="cr-pic2" tabindex="0" aria-label="The course from the ground"><div class="cr-in"></div>
        <div class="cr-do"><button class="cr-out" data-g="close">← The map</button><button data-a="undo" aria-label="Undo" title="Undo">↶</button><button data-a="redo" aria-label="Redo" title="Redo">↷</button></div>
        <canvas class="cr-corner" title="Press to go there"></canvas><p class="cr-hint"></p><p class="cr-at"></p></div>
      <div class="cr-ride"><div class="cr-strip" title="Press to go there"><canvas></canvas><i></i></div>
        <div class="cr-go2"><span class="cr-steps">${hold('left', '◀', 'Look left')}${hold('on', '▲', 'Walk forward')}${hold('back', '▼', 'Walk back')}${hold('right', '▶', 'Look right')}</span>
          <button class="btn" data-g="ride">Ride the whole race</button><span class="seg" role="group" aria-label="Speed">${SPEEDS.map((v) => `<button data-g="v" data-v2="${v}">${v === 0.5 ? '½' : v}×</button>`).join('')}</span></div></div>`;
    page.prepend(root); root.append(side);
    /** @type {HTMLElement[]} */ this.under = /** @type {HTMLElement[]} */ ([...page.children]).filter((c) => c !== root); for (const c of this.under) c.inert = true;
    this.pic = $('.cr-pic2', root); this.corner = $canvas('.cr-corner', root); this.strip = $canvas('.cr-strip canvas', root); this.mark = $('.cr-strip i', root); this.at = $('.cr-at', root);
    // from where the box was looking
    if (was) { this.s = live.sNear(was.x, was.y); this.turn = turnOf(-(was.a - live.wayAt(this.s))); if (Math.abs(this.turn) > 2.6) this.turn = 0; }
    live.put($('.cr-in', root)); live.step = (dt) => this.step(dt);
    root.addEventListener('click', this.onClick); this.wire();
    document.addEventListener('keydown', this.onKey, true); document.addEventListener('keyup', this.onKey, true); window.addEventListener('blur', this.letAll); window.addEventListener('resize', this.onSize);
    this.pace(speed); this.made(); this.pic.focus({ preventScroll: true }); live.draw();
  }
  /** the brush where the mouse is */
  ring() { const r = this.hands.brush(), p = this.over && r ? this.live.ray(this.over.x, this.over.y) : null; return p ? { x: p.x, y: p.y, r } : null; }
  /** the land has been made over: how long the race is may be new */
  made() { this.s = clamp(this.s, 0, this.live.D); this.onSize(); }
  onSize = () => { const m = this.live.now; if (m && this.strip.clientWidth) drawProfile(this.strip, { track: m.race.track, labels: this.strip.clientWidth > 620, surface: true, bg: '#141a2c' }); this.drawCorner(true); };
  /** something was changed */
  told() { this.drawCorner(true); this.live.draw(); }

  // --- where you are
  /** @param {number} dt */
  step(dt) {
    const H = this.held, D = this.live.D; if (!D) return;
    const go = Number(H.has('on')) - Number(H.has('back')), look = Number(H.has('right')) - Number(H.has('left')), nod = Number(H.has('down')) - Number(H.has('up'));
    this.going = go ? Math.min(1, this.going + dt / 3) : 0;
    if (go) { this.ride(false); this.s += go * dt * (WALK + (RUN - WALK) * this.going) * (Math.cos(this.turn) < -0.3 ? -1 : 1); } // (forward is the way you look)
    if (look) this.turn = turnOf(this.turn - look * TURN * dt);
    if (nod) this.tip = clamp(this.tip + nod * dt * 0.7, UP, DOWN);
    if (this.riding) { this.s += dt * RIDE * speed; if (this.s >= D) { this.s = D; this.ride(false); } }
    this.s = clamp(this.s, 0, D);
    this.live.place = { s: this.s, turn: this.turn, tip: this.tip, up: this.riding ? 3.2 : 2.4 };
    this.say(); this.drawCorner(false);
  }
  /** @param {boolean} on */
  ride(on) {
    if (on === this.riding && this.told2) return;
    this.told2 = true;
    if (on && this.s >= this.live.D - 1) this.s = 0;
    this.riding = on; const b = $('[data-g=ride]', this.root), t = on ? 'Pause' : this.s >= this.live.D - 1 ? 'Ride it again' : this.s > 5 && this.rode ? 'Ride on' : 'Ride the whole race';
    if (on) this.rode = true;
    b.textContent = t;
  }
  /** a ride has been begun */ rode = false; told2 = false;
  /** @param {number} v */
  pace(v) { speed = v; for (const b of this.root.querySelectorAll('[data-v2]')) { const on = Number(b.getAttribute('data-v2')) === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  say() {
    const m = this.live.now; if (!m) return;
    const tr = m.race.track, D = tr.D, at = clamp(this.s, 0, D - 1), sec = tr.sectionAt(at).name, n = m.doc.order.length && !m.doc.dist ? lapOf(m, at) : D > tr.lap * 1.05 ? Math.floor((tr.offset + at) / tr.lap) + 1 : 0, t = `${n ? `Lap ${n}. ` : ''}${sec}, ${Math.round(at / 10) * 10} m`;
    if (this.at.textContent !== t) this.at.textContent = t;
    this.mark.style.left = `${(at / D) * 100}%`;
  }
  /** to a place on the land: the nearest there is to it on the line, looking at it @param {number} x @param {number} y */
  go(x, y) {
    this.ride(false); this.s = this.live.sNear(x, y);
    this.turn = 0; this.live.draw();
  }
  /** the map in the corner @param {boolean} afresh the land or the line may have changed */
  drawCorner(afresh) {
    const cv = this.corner, W = cv.clientWidth, dpr = Math.min(2, window.devicePixelRatio || 1), w = this.live.where(); if (!W) return;
    const x = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')), doc = this.hands.doc();
    if (afresh || !this.base) {
      if (this.busy) return; // (once a finger is lifted, not with every move)
      const b = (this.base ??= document.createElement('canvas')), c = /** @type {CanvasRenderingContext2D} */ (b.getContext('2d')), k = (W * dpr) / LAND, l = lineOf(doc); b.width = b.height = Math.round(W * dpr);
      c.imageSmoothingEnabled = false; c.drawImage(pictureOf(doc, 'on foot', true), 0, 0, b.width, b.height);
      if (l) for (const [q, col] of /** @type {[number, string][]} */ ([[4.4, '#151b2e'], [2.2, '#fffbef']])) { c.beginPath(); for (let i = 0; i < l.n; i += 4) c.lineTo(l.X[i] * k, l.Y[i] * k); if (l.loop) c.closePath(); c.lineWidth = q * dpr; c.strokeStyle = col; c.stroke(); }
    }
    const key = w ? `${Math.round(w.x)},${Math.round(w.y)},${w.a.toFixed(2)}` : ''; if (!afresh && key === this.cornerAt) return; this.cornerAt = key;
    cv.width = cv.height = Math.round(W * dpr); x.drawImage(this.base, 0, 0);
    if (!w) return;
    const k = (W * dpr) / LAND, X = w.x * k, Y = w.y * k; x.translate(X, Y); x.rotate(w.a);
    x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 30 * dpr, -0.5, 0.5); x.closePath(); x.fillStyle = 'rgba(255,210,63,.55)'; x.fill();
    x.beginPath(); x.arc(0, 0, 5 * dpr, 0, 7); x.fillStyle = '#c4361f'; x.fill(); x.lineWidth = 2 * dpr; x.strokeStyle = '#fffbef'; x.stroke();
  }

  // --- hands
  /** @param {MouseEvent} e */
  onClick = (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-g]'), k = b?.getAttribute('data-g'), to = /** @type {HTMLElement} */ (e.target);
    if (k === 'close') { e.stopPropagation(); this.gone(); this.closed(); } else if (k === 'ride') this.ride(!this.riding); else if (k === 'v') this.pace(Number(b?.getAttribute('data-v2')));
    else if (to === this.corner) { const r = to.getBoundingClientRect(); this.go(((e.clientX - r.left) / r.width) * LAND, ((e.clientY - r.top) / r.height) * LAND); } else if (to.closest('.cr-strip')) { const r = this.strip.getBoundingClientRect(); this.s = clamp((e.clientX - r.left) / r.width, 0, 1) * this.live.D; if (!this.riding) this.ride(false); }
  };
  letAll = () => { this.held.clear(); };
  /** @param {KeyboardEvent} e */
  onKey = (e) => {
    const to = /** @type {HTMLElement} */ (e.target), k = KEYS[e.code];
    if (e.type === 'keyup') { if (k) this.held.delete(k); return; }
    if (to.matches?.('input, textarea') || e.ctrlKey || e.metaKey || e.altKey || !$('#modal').hidden) return;
    if (k) { e.preventDefault(); e.stopPropagation(); this.held.add(e.shiftKey && k === 'on' ? 'up' : e.shiftKey && k === 'back' ? 'down' : k); if (!e.shiftKey) return; } else if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); this.gone(); this.closed(); } else if (e.code === 'Space' && !to.matches('button')) { e.preventDefault(); this.ride(!this.riding); }
    if (e.type === 'keydown' && e.shiftKey && k) setTimeout(() => { this.held.delete('up'); this.held.delete('down'); }, 90);
  };
  wire() {
    for (const b of this.root.querySelectorAll('[data-hold]')) {
      const k = String(b.getAttribute('data-hold')), el = /** @type {HTMLElement} */ (b);
      el.onpointerdown = (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.held.add(k); }; el.onpointerup = el.onpointercancel = () => { this.held.delete(k); }; el.oncontextmenu = (e) => e.preventDefault();
    }
    const el = $('.cr-in', this.root), H = this.hands, at = (/** @type {PointerEvent} */ e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    /** a place on the ground under the finger, and how much of it that covers @param {{ x: number, y: number }} p @param {boolean} touch @returns {Spot | null} */
    const spot = (p, touch) => { const g = this.live.ray(p.x, p.y); return g && { x: g.x, y: g.y, near: clamp((g.d * (touch ? 26 : 15)) / Math.max(300, el.clientWidth * 0.7), 1.5, 40) }; };
    /** how: a press so far, looking around, or a thing or a brush on the move; off: from the finger to the foot of what it holds
     * @type {{ id: number, x: number, y: number, how: 'wait' | 'look' | 'hold', off: [number, number], from: Spot | null, last: Spot | null, turn: number, tip: number, timer: number, touch: boolean } | null} */ let g = null;
    el.onpointerdown = (e) => {
      if (g) { if (g.how === 'hold') { H.undoLive(); H.drop(); } clearTimeout(g.timer); g = { ...g, how: 'look', id: -1 }; return; }
      el.setPointerCapture(e.pointerId); this.pic.focus({ preventScroll: true });
      const p = at(e), touch = e.pointerType === 'touch', s = spot(p, touch), hit = H.tool() === 'things' && !H.draws() && !H.brush() ? this.live.hit(p.x, p.y) : null; this.over = p; this.busy = true;
      g = { id: e.pointerId, x: p.x, y: p.y, how: 'wait', off: [0, 0], from: s, last: s, turn: this.turn, tip: this.tip, timer: 0, touch };
      if (e.button === 1 || e.button === 2) { g.how = 'look'; e.preventDefault(); return; }
      if (hit) { const P = this.live.pic()?.at(hit.x, hit.y); H.take({ k: hit.k, i: hit.i, ...(hit.end == null ? {} : { end: hit.end }) }); g.how = 'hold'; g.off = P ? [P.x - p.x, P.y - p.y] : [0, 0]; g.from = g.last = { x: hit.x, y: hit.y, near: 1 }; return; }
      if (!s) return;
      if (H.draws()) { if (H.grab(s)) g.how = 'hold'; return; }
      if (H.brush()) { g.timer = window.setTimeout(() => { if (g?.how === 'wait' && g.last && H.grab(g.last)) { g.how = 'hold'; H.drag(g.last, g.last); } }, HOLD); return; }
      if (H.grab(s)) g.how = 'hold';
    };
    el.onpointermove = (e) => {
      const p = at(e); if (e.pointerType !== 'touch' || g) this.over = p;
      if (g?.id !== e.pointerId) return;
      const far = Math.hypot(p.x - g.x, p.y - g.y) > (g.touch ? 7 : 3);
      if (g.how === 'wait' && far) { g.how = 'look'; clearTimeout(g.timer); }
      if (g.how === 'look') { const k = 1.25 / Math.max(el.clientWidth * 0.62, el.clientHeight * 0.95); this.turn = turnOf(g.turn + (p.x - g.x) * k); this.tip = clamp(g.tip - (p.y - g.y) * k, UP, DOWN); return; }
      if (g.how === 'hold' && (far || g.last !== g.from)) { const s = spot({ x: p.x + g.off[0], y: p.y + g.off[1] }, g.touch); if (s && g.from) { g.last = s; H.drag(s, g.from); } }
    };
    const up = (/** @type {PointerEvent} */ e) => {
      if (!g) return;
      const q = g; g = null; clearTimeout(q.timer); this.busy = false; if (e.pointerType === 'touch') this.over = null;
      if (q.how === 'look') return;
      if (e.type === 'pointercancel') { if (q.how === 'hold') { H.undoLive(); H.drop(); } return; }
      if (q.how === 'hold') { if (q.last === q.from && q.from && !H.brush()) H.tap(q.from); else H.drop(); } else if (q.last) { if (H.brush()) H.grab(q.last); H.tap(q.last); }
    };
    el.onpointerup = up; el.onpointercancel = up; el.onpointerleave = () => { if (!g) this.over = null; }; el.oncontextmenu = (e) => e.preventDefault();
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.ride(false); this.s = clamp(this.s - clamp(e.deltaY, -120, 120) * 0.12 * (Math.cos(this.turn) < -0.3 ? -1 : 1), 0, this.live.D); }, { passive: false });
  }
  gone() {
    if (!this.root.isConnected && !this.side.isConnected) return;
    document.removeEventListener('keydown', this.onKey, true); document.removeEventListener('keyup', this.onKey, true); window.removeEventListener('blur', this.letAll); window.removeEventListener('resize', this.onSize);
    this.live.step = null; this.home?.append(this.side); this.root.remove(); for (const c of this.under) c.inert = false;
  }
  /** a finger is down */ busy = false;
  /** @type {HTMLCanvasElement | undefined} */ base; cornerAt = '';
}
/** an angle between half a turn left and half a turn right @param {number} a */
const turnOf = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** which lap that is, where they aren't all as long @param {import('./creatorLive.js').Made} m @param {number} s */
function lapOf({ doc }, s) { const L = lapLengths(doc); let left = s; for (let i = 0; i < doc.order.length; i++) { left -= L[doc.order[i]]; if (left < 0) return i + 1; } return doc.order.length; }
