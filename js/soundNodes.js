// The nodes a short sound goes through on its way out (a filter, a gain, a panner), kept when it's over and used for the next.
//
// Made new for every footstep, breath and clap they were soon thousands, and the browser deletes the used ones many at a time on the
// page: with a big field that was the longest wait between two pictures of a race. (What makes the sound, a buffer's source or an
// oscillator, can only be started once: that one is still new each time.)
//
// Each node counts what goes into it, a sound that's playing or another of these. When the last of them has ended it's taken off what
// it went to and kept. A sound that hasn't ended keeps its nodes, however late the browser says so (it doesn't while the sound is
// suspended): there are more of them then, and no tail is cut.

/** @typedef {'filter' | 'gain' | 'pan'} Kind */
/** @typedef {{ kind: Kind, node: AudioNode, to: AudioNode, n: number }} Used */
/** no more than so many kept of a kind */
const MOST = 128;
/** how long a filter is left to ring out, seconds: what's inside it stays there when it's taken off, and would be heard at the start
 * of its next sound (the longest ring here is over in a third of this) */
const RING = 0.1;

export class SoundNodes {
  /** @param {BaseAudioContext} ac */
  constructor(ac) {
    this.ac = ac;
    /** @type {Record<Kind, AudioNode[]>} */
    this.kept = { filter: [], gain: [], pan: [] };
    /** those in use: where each goes, and how many go into it @type {Map<AudioNode, Used>} */
    this.used = new Map();
    /** filters ringing out, and until when: the first to end first @type {{ u: Used, until: number }[]} */
    this.ringing = [];
  }
  /** @template {AudioNode} T @param {Kind} kind @param {() => T} make @param {AudioNode} to @returns {T} */
  take(kind, make, to) {
    while (this.ringing.length && this.ringing[0].until <= this.ac.currentTime) this.keep(/** @type {{ u: Used }} */ (this.ringing.shift()).u);
    const node = /** @type {T} */ (this.kept[kind].pop() ?? make());
    node.connect(to); this.hold(to);
    this.used.set(node, { kind, node, to, n: 0 });
    return node;
  }
  /** a filter into `to` @param {BiquadFilterType} type @param {number} f @param {number} q @param {AudioNode} to */
  filter(type, f, q, to) {
    const x = this.take('filter', () => this.ac.createBiquadFilter(), to);
    x.type = type; from(x.frequency, f); from(x.Q, q);
    return x;
  }
  /** a gain into `to`, silent until it's told otherwise @param {AudioNode} to */
  gain(to) { const g = this.take('gain', () => this.ac.createGain(), to); from(g.gain, 0); return g; }
  /** left or right: straight to `to` where the browser can't pan @param {number} pan -1..1 @param {AudioNode} to */
  pan(pan, to) {
    if (!this.ac.createStereoPanner) return to;
    const p = this.take('pan', () => this.ac.createStereoPanner(), to); from(p.pan, pan);
    return p;
  }
  /** a sound goes into `to`, one of these or any other: start it after this @param {AudioScheduledSourceNode} s @param {AudioNode} to */
  play(s, to) {
    s.connect(to); this.hold(to);
    s.onended = () => { s.onended = null; s.disconnect(); this.drop(to); };
  }
  /** @param {AudioNode} node */
  hold(node) { const u = this.used.get(node); if (u) u.n++; }
  /** @param {AudioNode} node */
  drop(node) {
    const u = this.used.get(node); if (!u || --u.n > 0) return;
    if (u.kind === 'filter') this.ringing.push({ u, until: this.ac.currentTime + RING }); else this.keep(u);
  }
  /** @param {Used} u */
  keep({ kind, node, to }) {
    this.used.delete(node); node.disconnect();
    if (this.kept[kind].length < MOST) this.kept[kind].push(node);
    this.drop(to);
  }
}
/** a level from now on, with nothing left of what the last sound had planned @param {AudioParam} p @param {number} v */
function from(p, v) { p.cancelScheduledValues(0); p.value = v; }
