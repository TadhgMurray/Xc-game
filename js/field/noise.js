// A field event's sounds, made here: nothing to load. As loud as the game's own are set, and quiet until the first press.
import { sound } from '../audio.js';

export class Noise {
  constructor() { /** @type {AudioContext | null} */ this.c = null; /** @type {GainNode | null} */ this.out = null; /** @type {AudioBuffer | null} */ this.wash = null; }
  /** from a press or a key */
  wake() {
    if (!this.c) {
      const A = window.AudioContext ?? /** @type {any} */ (window).webkitAudioContext; if (!A) return; try { this.c = new A(); } catch { return; } const c = /** @type {AudioContext} */ (this.c);
      this.out = c.createGain(); this.out.connect(c.destination); this.wash = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.wash.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.c.state === 'suspended') this.c.resume().catch(() => {}); this.level();
  }
  level() { if (this.out) this.out.gain.value = sound.on ? sound.volume * 0.6 : 0; }
  end() { this.c?.close().catch(() => {}); this.c = null; }
  /** @param {number} len @param {number} freq @param {number} q @param {number} vol @param {{ to?: number, rise?: number, at?: number }} [o] */
  hiss(len, freq, q, vol, { to = freq, rise = 0.004, at = 0 } = {}) {
    const { c, out } = this; if (!c || !out) return; const t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.wash; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.05);
  }
  /** @param {number} f @param {number} len @param {number} vol @param {{ to?: number, type?: OscillatorType }} [o] */
  tone(f, len, vol, { to = f, type = 'sine' } = {}) {
    const { c, out } = this; if (!c || !out) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  /** a foot down @param {number} near how close to the board, 0 to 1 @param {boolean} last one of the last few */
  step(near, last) { this.tone(120 + near * 50, 0.07, 0.35 + near * 0.3, { to: 60 }); this.hiss(0.05, 900, 0.7, 0.12 + near * 0.12); if (last) this.hiss(0.09, 1700, 0.8, 0.22); }
  plant() { this.tone(190, 0.16, 0.8, { to: 60 }); this.hiss(0.08, 1200, 0.6, 0.4); }
  whoosh() { this.hiss(0.6, 400, 1.2, 0.35, { to: 1500, rise: 0.15 }); }
  sand() { this.hiss(0.5, 2600, 0.5, 0.7, { to: 500 }); this.tone(90, 0.2, 0.7, { to: 45 }); }
  thud() { this.tone(110, 0.25, 0.8, { to: 45 }); this.hiss(0.2, 400, 0.6, 0.35); }
  clang(v = 1) { for (const f of [523, 1290, 2210]) this.tone(f, 0.5, 0.16 * v, { type: 'triangle' }); }
  net() { this.hiss(0.5, 900, 2, 0.6, { to: 300 }); for (const f of [180, 402]) this.tone(f, 0.6, 0.25, { type: 'triangle', to: f * 0.9 }); }
  /** @param {number} i @param {number} q how well it was hit */
  beat(i, q) { this.tone(q > 0.8 ? [440, 523, 659, 784][Math.min(i, 3)] : 233, 0.14, 0.35, { type: 'triangle' }); this.tone(130, 0.08, 0.5, { to: 60 }); }
  miss() { this.tone(180, 0.18, 0.25, { type: 'triangle', to: 130 }); }
  tick() { this.tone(660, 0.05, 0.12, { type: 'triangle' }); }
  /** @param {number} v */
  cheer(v) { this.hiss(2.2, 900, 0.5, 0.32 * v + 0.12, { to: 1300, rise: 0.25 }); for (let i = 0; i < 26 * v + 8; i++) this.hiss(0.03, 1500 + Math.random() * 1200, 1, 0.12, { at: 0.2 + Math.random() * 1.6 }); }
  boo() { this.hiss(1.1, 500, 0.7, 0.2, { to: 260, rise: 0.2 }); }
}
