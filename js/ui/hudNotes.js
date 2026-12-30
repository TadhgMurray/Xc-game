// What the race's top line says for a few seconds and then puts away: the weather, at the start and as it turns, and a song when it comes on.

/** how long (ms) */
const SHOWN = 7000;

export class HudNotes {
  /** @param {HTMLElement} root */
  constructor(root) {
    this.root = root;
    /** @type {string | null} */ this.sky = null; this.wx = 0;
    /** @type {string | null} */ this.song = null; this.np = 0;
  }
  /** the sky now ('' before the race is on) @param {HTMLElement} el @param {string} sky @param {number} now */
  weather(el, sky, now) {
    if (sky && sky !== this.sky) { this.sky = sky; this.wx = now + SHOWN; }
    const off = now > this.wx;
    if (el.hidden !== off) el.hidden = off;
  }
  /** @param {number} now */
  music(now) {
    const el = /** @type {HTMLElement | null} */ (this.root.querySelector('.hud .mus-np')); if (!el) return;
    const t = el.querySelector('.mus-np-t')?.textContent ?? '';
    if (t !== this.song) { this.song = t; this.np = t ? now + SHOWN : 0; }
    const off = now > this.np;
    if (el.hidden !== off) el.hidden = off;
  }
}
