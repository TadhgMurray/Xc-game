// The effort gauge's two marks and the reserve tank's fill, moved only once they'd stand on another pixel of the screen. They
// changed every frame by a hundredth of a pixel, each change starting its transition over and having the page laid out
// again: most of what the race's screen cost beside its picture. (Not by a transform: that saves nothing more, as they
// move so seldom, and a browser rounds a moved box to other pixels than one put there.)
import { $ } from './screenTypes.js';

/** a step this long (css px) glides there, as all did; a shorter one can't be seen to */
const LONG = 3;
/** how long a glide goes on (ms): the steps in that time join it */
const GLIDE = 300;

/** @typedef {{ e: HTMLElement, x: number, a: number, b: number, end: number }} Mark x: where it was put, px, and that rounded to
 * the screen's pixels (a) and to the page's (b); end: its glide's */

export class Bars {
  /** @param {ParentNode} root a console: one gauge and one tank */
  constructor(root) {
    this.gauge = $('.gauge', root); this.tank = $('.tank', root);
    /** @param {string} s @returns {Mark} */
    const mark = (s) => ({ e: $(s, root), x: NaN, a: NaN, b: NaN, end: 0 });
    this.mk = mark('.gauge .mk'); this.sus = mark('.gauge .sus'); this.fill = mark('.tank i');
    this.eff = 0; this.can = 0; this.gas = 1;
    // where the two boxes stand (measured just after the page is laid out, so nothing waits on it)
    this.d = 1; this.gx = 0; this.gw = 0; this.tx = 0; this.tw = 0;
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => { this.measure(); this.place(); });
      this.ro.observe(this.gauge); this.ro.observe(this.tank);
    }
  }
  measure() {
    const g = this.gauge.getBoundingClientRect(), t = this.tank.getBoundingClientRect();
    this.d = globalThis.devicePixelRatio || 1; this.gx = g.left; this.gw = g.width; this.tx = t.left; this.tw = t.width;
  }
  /** @param {number} eff the effort @param {number} sus and the one that can be held, 0 to 1 along the gauge
   * @param {number} gas how full the tank is, 0 to 1 */
  set(eff, sus, gas) {
    this.eff = eff; this.can = sus; this.gas = gas;
    if (!this.ro && !this.gw) this.measure();
    this.place();
  }
  place() {
    const { gx, gw, tx, tw } = this;
    // (the marks hang 2 and 6 px left of their place: style.css)
    this.move(this.mk, 'left', this.eff, gx - 2, gw);
    this.move(this.sus, 'left', this.can, gx - 6, gw);
    this.move(this.fill, 'width', this.gas, tx, tw);
  }
  /** @param {Mark} m @param {'left' | 'width'} how @param {number} to its place, 0 to 1 @param {number} x0 where 0 is, px
   * @param {number} w and how far off 1 */
  // eslint-disable-next-line max-params -- a mark, and the line it is on
  move(m, how, to, x0, w) {
    // (as the browser puts a box down: to a 64th of a px, then to a whole one, the screen's own or the page's, by browser)
    const x = x0 + Math.floor(to * w * 64) / 64, a = Math.round(x * this.d), b = Math.round(x);
    if (w && m.a === a && m.b === b) return;
    const now = performance.now();
    if (Math.abs(x - m.x) > LONG) m.end = now + GLIDE;
    if (w) { m.x = x; m.a = a; m.b = b; }
    m.e.classList.toggle('glide', now < m.end);
    m.e.style[how] = `${to * 100}%`;
  }
}
/** @type {WeakMap<Element, Bars>} */
const known = new WeakMap();
/** a console's bars, made the first time @param {HTMLElement} console */
export function barsOf(console) {
  let b = known.get(console);
  if (!b) known.set(console, (b = new Bars(console)));
  return b;
}
