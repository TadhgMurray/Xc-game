// Harrier's own music: chiptune, written as it plays (Web Audio, no files), to suit the pixel art.
//
// A song is made from a seed: a key and a mode, a chord progression, a tempo, a bass line, an arpeggio, a melody built
// from a two-bar motif, and drums. It plays in layers that come in with the intensity (0..1):
//   pad and arpeggio  always
//   bass and hats      from 0.25
//   kick and snare     from 0.5
//   lead melody        from 0.7, the arpeggio doubling to sixteenths and the filters opening by 0.9
// The menu sits low; a race starts mid and builds with the distance run, a kick and the run-in; the finish resolves
// to a slow major outro. Every few minutes a new song starts on a phrase boundary.

/** @typedef {'menu' | 'race' | 'results'} Scene */

const MODES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  mixo: [0, 2, 4, 5, 7, 9, 10],
};
/** progressions as scale degrees (0 = the tonic chord), four bars each */
const PROGS = {
  minor: [[0, 5, 2, 6], [0, 3, 4, 0], [0, 6, 5, 6], [0, 5, 3, 4], [5, 6, 0, 0]],
  dorian: [[0, 3, 0, 3], [0, 6, 3, 4], [0, 2, 3, 6]],
  major: [[0, 4, 5, 3], [0, 3, 4, 3], [5, 3, 0, 4], [0, 5, 3, 4]],
  mixo: [[0, 6, 3, 0], [0, 3, 6, 3]],
};
const WORDS_A = ['Hill', 'Mud', 'Gun', 'Pack', 'Loop', 'Kick', 'Mile', 'Tape', 'Split', 'Stride', 'Frost', 'Spike', 'Ridge', 'Field'];
const WORDS_B = ['Repeats', 'Runners', 'Season', 'Surge', 'Line', 'Chase', 'Rhythm', 'Weather', 'Lap', 'Light', 'Sprint', 'Heart'];
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** a small seeded random @param {number} seed */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
/** @template T @param {() => number} R @param {T[]} a @returns {T} */
const pick = (R, a) => a[Math.floor(R() * a.length)];
const mtof = (/** @type {number} */ m) => 440 * 2 ** ((m - 69) / 12);

/**
 * @typedef {object} Song
 * @property {string} name
 * @property {number} bpm
 * @property {number} root  MIDI note of the tonic, bass octave
 * @property {number[]} scale
 * @property {number[]} prog  four chords, as scale degrees
 * @property {number[]} bass  16 steps: -1 rest, 0 root, 1 fifth, 2 octave
 * @property {number[]} hats  16 steps: 0 none, 1 closed, 2 open
 * @property {number[]} kick  16 steps
 * @property {number[]} snare 16 steps
 * @property {(number | null)[][]} motif  two bars of 16 steps: scale steps above the tonic, or null
 * @property {number} swing
 */
/** a song from a seed, its feel by scene @param {number} seed @param {Scene} scene @returns {Song} */
export function compose(seed, scene) {
  const R = rng(seed);
  const modeK = /** @type {keyof typeof MODES} */ (scene === 'results' ? pick(R, ['major', 'mixo']) : scene === 'menu' ? pick(R, ['dorian', 'major', 'minor']) : pick(R, ['minor', 'minor', 'dorian', 'mixo', 'major']));
  const scale = MODES[modeK], prog = pick(R, PROGS[modeK]);
  const root = 40 + Math.floor(R() * 8); // E2 to B2
  let bpm = 120;
  if (scene === 'race') bpm = 136 + Math.floor(R() * 14);
  else if (scene === 'menu') bpm = 96 + Math.floor(R() * 14);
  else bpm = 88 + Math.floor(R() * 10);
  const bass = pick(R, [
    [0, -1, 0, -1, 0, -1, 0, 2, 0, -1, 0, -1, 0, -1, 1, 2],
    [0, -1, -1, 0, -1, -1, 0, -1, 0, -1, -1, 0, -1, 1, 2, -1],
    [0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 1, 1, 2, 1],
    [0, -1, 2, -1, 0, -1, 2, -1, 0, -1, 2, -1, 1, -1, 2, -1],
  ]);
  const hats = pick(R, [
    [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    [0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0],
    [1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 2, 1],
  ]);
  const kick = pick(R, [
    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  ]);
  const snare = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, R() < 0.4 ? 1 : 0];
  // the motif: a rhythm, then notes that walk the scale and land on chord tones on the beat
  const rhythm = pick(R, [
    [1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    [1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 1],
    [1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0],
  ]);
  /** @type {(number | null)[][]} */
  const motif = [[], []];
  let at = 7 + Math.floor(R() * 3);
  for (let b = 0; b < 2; b++) for (let i = 0; i < 16; i++) {
    const r = b === 1 && i >= 12 ? (i === 12 ? 1 : 0) : rhythm[i];
    if (!r) { motif[b].push(null); continue; }
    at += pick(R, [-2, -1, -1, 1, 1, 2, 0, 3, -3]);
    at = Math.max(4, Math.min(13, at));
    if (i % 4 === 0) at -= (at % 7) % 2; // on the beat, a chord tone (an even step from the chord's root)
    motif[b].push(at);
  }
  const name = `${pick(R, WORDS_A)} ${pick(R, WORDS_B)} in ${NOTE[root % 12]} ${modeK === 'major' || modeK === 'mixo' ? 'major' : 'minor'}`;
  return { name, bpm, root, scale, prog, bass, hats, kick, snare, motif, swing: scene === 'race' ? 0 : 0.08 };
}

/** the MIDI note of scale step k above the root @param {Song} s @param {number} k */
const stepNote = (s, k) => s.root + 12 * Math.floor(k / 7) + s.scale[((k % 7) + 7) % 7];

/** The player. */
export class Soundtrack {
  /** @param {AudioContext} ac @param {AudioNode} dest */
  constructor(ac, dest) {
    this.ac = ac;
    this.out = ac.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // the layers, each its own gain so it can come in and out smoothly
    /** @type {Record<'pad' | 'arp' | 'bass' | 'hats' | 'drums' | 'lead', GainNode>} */
    this.L = /** @type {any} */ ({});
    for (const k of ['pad', 'arp', 'bass', 'hats', 'drums', 'lead']) { const g = ac.createGain(); g.gain.value = 0; g.connect(this.out); /** @type {any} */ (this.L)[k] = g; }
    // a low-pass over the tonal layers, opening with the intensity
    this.tone = ac.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 2400; this.tone.Q.value = 0.4;
    for (const k of ['pad', 'arp', 'lead']) { this.L[/** @type {'pad'} */ (k)].disconnect(); this.L[/** @type {'pad'} */ (k)].connect(this.tone); }
    this.tone.connect(this.out);
    // a short echo on the lead and arpeggio
    this.dly = ac.createDelay(1); this.fb = ac.createGain(); this.fb.gain.value = 0.28; this.wet = ac.createGain(); this.wet.gain.value = 0.22;
    this.dly.connect(this.fb); this.fb.connect(this.dly); this.dly.connect(this.wet); this.wet.connect(this.out);
    this.L.lead.connect(this.dly); this.L.arp.connect(this.dly);
    const n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    /** @type {Scene} */ this.scene = 'menu';
    this.song = compose(Date.now() & 0xffff, 'menu');
    this.seed = 1; this.step = 0; this.next = 0; this.bars = 0; this.playing = false; this.level = 0.3; this.want = 0.3;
    /** @type {ReturnType<typeof setInterval> | 0} */ this.timer = 0;
    this.vol = 0.6;
    /** @type {(() => void) | null} */ this.onSong = null;
  }
  get name() { return this.song.name; }
  /** @param {number} v 0..1 */
  setVolume(v) { this.vol = v; if (this.playing) this.out.gain.setTargetAtTime(v * 0.55, this.ac.currentTime, 0.1); }
  play() {
    if (this.playing) return;
    this.playing = true;
    this.next = this.ac.currentTime + 0.08;
    this.out.gain.setTargetAtTime(this.vol * 0.55, this.ac.currentTime, 0.4);
    this.timer = setInterval(() => this.pump(), 25);
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.15);
    if (this.timer) clearInterval(this.timer); this.timer = 0;
  }
  /** a new song now @param {Scene} [scene] */
  newSong(scene = this.scene) {
    this.scene = scene;
    this.seed = (this.seed * 1103515245 + 12345 + Date.now()) & 0x7fffffff;
    this.song = compose(this.seed, scene);
    this.step = 0; this.bars = 0;
    this.onSong?.();
  }
  /** change scene: a new song in its feel, at once @param {Scene} scene @param {number} level */
  setScene(scene, level) {
    if (scene === this.scene) { this.want = level; return; }
    this.newSong(scene);
    this.want = level; this.level = Math.min(this.level, level);
  }
  /** how much is going on, 0..1, eased toward @param {number} v */
  intensity(v) { this.want = Math.max(0, Math.min(1, v)); }
  /** dip under an event for a moment (the gun, the bell, the finish) @param {number} [s] */
  duck(s = 1.2) {
    if (!this.playing) return;
    const g = this.out.gain, t = this.ac.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(this.vol * 0.12, t, 0.03); g.setTargetAtTime(this.vol * 0.55, t + s, 0.5);
  }

  // --- the scheduler: a little ahead of the clock, a sixteenth at a time
  pump() {
    const ac = this.ac;
    if (ac.state !== 'running') { this.next = Math.max(this.next, ac.currentTime + 0.05); return; }
    if (this.next < ac.currentTime - 0.2) this.next = ac.currentTime + 0.05; // fell behind (a hidden tab): skip ahead
    while (this.next < ac.currentTime + 0.14) {
      this.tick(this.next);
      const sixteenth = 15 / this.song.bpm;
      this.next += sixteenth;
    }
  }
  /** the layers' levels by the intensity @param {number} t */
  mix(t) {
    this.level += (this.want - this.level) * 0.04; // eased over a bar or two
    const v = this.level, on = (/** @type {number} */ a, /** @type {number} */ b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
    const set = (/** @type {GainNode} */ g, /** @type {number} */ x) => g.gain.setTargetAtTime(x, t, 0.25);
    set(this.L.pad, 0.5 - 0.25 * on(0.6, 1)); set(this.L.arp, 0.55); set(this.L.bass, 0.8 * on(0.2, 0.35));
    set(this.L.hats, 0.5 * on(0.25, 0.4)); set(this.L.drums, 0.9 * on(0.45, 0.6)); set(this.L.lead, 0.6 * on(0.65, 0.8));
    this.tone.frequency.setTargetAtTime(1400 + 5000 * v * v, t, 0.4);
  }
  /** one sixteenth @param {number} t */
  tick(t) {
    const s = this.song, i = this.step % 16, bar = Math.floor(this.step / 16), sx = 15 / s.bpm;
    const tt = t + (i % 2 ? s.swing * sx : 0);
    if (i === 0) {
      this.mix(t);
      // a new song every 48 bars or so, on a phrase
      if (bar > 0 && bar % 16 === 0) { this.bars += 16; if (this.bars >= 48 + (this.seed % 3) * 16) { this.newSong(); this.tick(t); return; } }
    }
    const chordDeg = s.prog[bar % 4], chordRoot = stepNote(s, chordDeg);
    const third = stepNote(s, chordDeg + 2), fifth = stepNote(s, chordDeg + 4);
    const v = this.level;
    // pad: the chord, held the bar
    if (i === 0) for (const m of [chordRoot + 12, third + 12, fifth + 12]) this.voice('sawtooth', mtof(m), tt, sx * 16, 0.035, this.L.pad, [0.25, 0.4]);
    // arpeggio: eighths, sixteenths when it's busy
    const arpN = v > 0.85 ? 1 : 2;
    if (i % arpN === 0) {
      const tones = [chordRoot + 24, third + 24, fifth + 24, chordRoot + 36], k = Math.floor(i / arpN) % (bar % 2 ? 3 : 4);
      this.voice('square', mtof(tones[k]), tt, sx * arpN * 0.8, 0.05, this.L.arp, [0.003, 0.08]);
    }
    // bass
    const b = s.bass[i];
    if (b >= 0) {
      const m = b === 0 ? chordRoot : b === 1 ? fifth - 12 : chordRoot + 12;
      this.voice('triangle', mtof(m), tt, sx * 1.6, 0.32, this.L.bass, [0.004, 0.1]);
      this.voice('square', mtof(m), tt, sx * 1.2, 0.05, this.L.bass, [0.004, 0.06]);
    }
    // drums
    if (s.kick[i] || (v > 0.9 && i % 4 === 0)) this.kick(tt);
    if (s.snare[i] || (v > 0.95 && bar % 4 === 3 && i >= 12)) this.snare(tt);
    if (s.hats[i]) this.hat(tt, s.hats[i] === 2);
    else if (v > 0.8 && i % 2) this.hat(tt, false);
    // lead: the motif, A A' B A over eight bars (A' a step up at its end, B the motif upside down)
    const phrase = Math.floor(bar / 2) % 4, mb = s.motif[bar % 2][i];
    if (mb != null) {
      let k = mb;
      if (phrase === 2) k = 16 - mb;
      if (phrase === 1 && bar % 2 === 1 && i >= 8) k += 1;
      this.voice('square', mtof(stepNote(s, k) + 12), tt, sx * 1.7, 0.07, this.L.lead, [0.005, 0.12]);
    }
    this.step++;
  }
  /**
   * a note @param {OscillatorType} type @param {number} f @param {number} t @param {number} dur @param {number} vol
   * @param {AudioNode} dest @param {number[]} env attack, release
   */
  voice(type, f, t, dur, vol, dest, [att, rel]) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = f;
    if (type === 'sawtooth') o.detune.value = (Math.random() - 0.5) * 14;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att);
    g.gain.setValueAtTime(vol, t + Math.max(att, dur - rel)); g.gain.linearRampToValueAtTime(0, t + dur + rel);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + rel + 0.02);
  }
  /** @param {number} t */
  kick(t) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(g); g.connect(this.L.drums); o.start(t); o.stop(t + 0.22);
  }
  /** @param {number} t */
  snare(t) {
    const ac = this.ac, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    n.connect(f); f.connect(g); g.connect(this.L.drums); n.start(t, Math.random() * 0.5, 0.2);
    this.voice('triangle', 190, t, 0.04, 0.25, this.L.drums, [0.001, 0.05]);
  }
  /** @param {number} t @param {boolean} open */
  hat(t, open) {
    const ac = this.ac, n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), d = open ? 0.13 : 0.035;
    n.buffer = this.noise; f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(open ? 0.16 : 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    n.connect(f); f.connect(g); g.connect(this.L.hats); n.start(t, Math.random() * 0.5, d + 0.02);
  }
}
