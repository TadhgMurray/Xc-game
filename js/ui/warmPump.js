// A race made ready between the frames. A frame's own share of it (raceScreen.js draw) left the page idle till the next one,
// a third of the time, and a worker's answer lay unread till then, a job of a millisecond or two after another. This goes on from
// one piece to the next, the browser drawing and hearing clicks in between, and when it waits on a worker it is woken by the answer.

import { onAnswer, waitedSince } from '../render/buildPool.js';

/** ms at a time, at least (a piece may be longer: scene.js warmUp) */ const SLICE = 8;

export class WarmPump {
  /** whether it is all made */ done = false;
  /** @type {MessageChannel | null} */ ch = null;
  /** a turn is on its way */ asked = false;
  /** @type {() => boolean} */ step = () => true;
  /**
   * Going, from this frame on: false where it can't (then the frames do it). @param {() => boolean} step more of it made: true once it all is
   */
  on(step) {
    if (typeof MessageChannel === 'undefined' || typeof document === 'undefined' || document.hidden) return false;
    this.step = step;
    if (this.done) return true;
    if (!this.ch) {
      this.ch = new MessageChannel();
      this.ch.port1.onmessage = this.turn;
      onAnswer(this.ask);
    }
    this.ask(); // (each frame as well: what waits on the GPU has no answer to wake it)
    return true;
  }
  ask = () => { if (!this.asked && this.ch) { this.asked = true; this.ch.port2.postMessage(0); } };
  turn = () => {
    this.asked = false;
    if (!this.ch || document.hidden) return;
    const t0 = performance.now();
    try { while (!(this.done = this.step()) && performance.now() - t0 < SLICE && !waitedSince(t0)); } catch (e) { console.error(e); return; } // (tried again next frame)
    if (this.done) this.off(); else if (!waitedSince(t0)) this.ask();
  };
  /** no more of it */
  off() { if (this.ch) { this.ch.port1.close(); this.ch = null; onAnswer(null); } }
}
