// Race sound, synthesized with the Web Audio API: no audio files, nothing fetched.
// The AudioContext is created on the first user gesture after a race opens, and every
// entry point is a no-op when audio isn't available, so node tests can import this file.
//
// - Ambience beds (filtered noise): the crowd, rain and wind. The crowd follows how many
//   spectators are near the camera and roars on the run-in and when the player kicks.
// - Footsteps: one voice, stepping with the followed runner's stride, voiced by surface.
// - Breathing: the followed runner's, in time with their stride, harder and quicker as they tire or kick, heaving
//   after the line.
// - The field: the feet of the runners around the one we follow, the more of them the closer the pack.
// - The crowd's own sounds over the bed: claps, cowbells along a cross country course, a whistle at the finish.
// - Events: the starting gun, the bell for the last lap, the finish beep.

import { store, clamp } from './util.js';
import { music } from './music/index.js';

/** @typedef {import('./sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */
/** @typedef {{ on: boolean, vol: number }} Prefs */
/** @typedef {ReturnType<typeof buildBeds>} Beds */
/**
 * The race being voiced.
 * @typedef {object} Session
 * @property {Race} race
 * @property {Beds | null} beds
 * @property {boolean} gun  fired (or too late to)
 * @property {boolean} bell
 * @property {boolean} pDone  the player's finish beeped
 * @property {boolean} wDone  the winner's finish beeped
 * @property {boolean} paused
 * @property {Runner | null} focus  whose feet we hear
 * @property {number} half  which half-turn of their stride they are on
 * @property {number} lastPh
 * @property {number} stale  seconds since their stride last moved
 * @property {number} clock  our own cadence, when nobody animates them
 * @property {number} lastStep
 * @property {number} lastPack
 * @property {number} tick  seconds since the beds last moved
 * @property {number} cheer
 * @property {number} gust
 * @property {number} stepDt  seconds between footfalls, by their speed
 * @property {number} breathT  seconds to the next breath
 * @property {boolean} inhale  the next breath is in
 * @property {number} puff  how hard they're breathing, 0..1, smoothed
 * @property {number} doneT  seconds since they finished
 * @property {number} crowdT  seconds to the crowd's next clap, bell or whistle
 */

const PREF = 'harrier.sound';
/** @type {Prefs | null} */
let prefs = null;
function prefsNow() {
  if (!prefs) {
    const s = store.get(PREF, /** @type {{ on?: boolean, vol?: number } | null} */ (null)) ?? {};
    prefs = { on: s.on !== false, vol: clamp(s.vol != null && Number.isFinite(+s.vol) ? +s.vol : 0.35, 0, 1) };
  }
  return prefs;
}
const savePrefs = () => store.set(PREF, prefsNow());
const outLevel = () => { const p = prefsNow(); return p.on ? p.vol * p.vol * 1.6 : 0; };

/** @type {AudioContext | null} */
let ac = null;
/** @type {GainNode | null} */
let out = null;
let broken = false, listening = false;
/** @type {{ white: AudioBuffer, brown: AudioBuffer, crackle: AudioBuffer } | null} */
let bufs = null;
/** @type {{ murmur: AudioBuffer, cheer: AudioBuffer } | null} */
let voices = null, voicing = false;
/** @type {Session | null} */
let sess = null;
// a race's sound (the crowd, the wind) stops while the tab is put away: the race it went with isn't drawn then
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (!ac || !sess) return;
  try { (document.hidden ? ac.suspend() : sess.paused ? Promise.resolve() : ac.resume()).catch(() => {}); } catch { /* ignore */ }
});

/** the browser's AudioContext class, if it has one */
const AC = () => {
  /** @typedef {typeof AudioContext | undefined} Ctor */
  const g = /** @type {{ AudioContext: Ctor, webkitAudioContext: Ctor }} */ (/** @type {unknown} */ (globalThis));
  return g.AudioContext ?? g.webkitAudioContext;
};

function ctx() {
  if (ac || broken) return ac;
  try {
    const A = AC();
    if (!A) { broken = true; return null; }
    const a = new A(), comp = a.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004;
      comp.release.value = 0.2;
    out = a.createGain(); out.gain.value = outLevel();
    out.connect(comp); comp.connect(a.destination);
    bufs = makeBuffers(a);
    ac = a;
  } catch { broken = true; ac = null; }
  return ac;
}

/** two seconds of white and brown noise, and a second of grit @param {AudioContext} a */
function makeBuffers(a) {
  const sr = a.sampleRate, n = Math.floor(sr * 2), white = a.createBuffer(1, n, sr), brown = a.createBuffer(1, n, sr);
  const w = white.getChannelData(0), b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    w[i] = Math.random() * 2 - 1;
    last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5;
  }
  // grit: sparse clicks of random size, for gravel, dirt and leaf litter
  const crackle = a.createBuffer(1, Math.floor(sr * 1), sr), c = crackle.getChannelData(0);
  for (let i = 0; i < c.length; i++) {
    if (Math.random() >= 900 / sr) continue;
    const amp = (Math.random() * 2 - 1) * (0.3 + Math.random() * 0.7), len = 4 + Math.floor(Math.random() * 30);
    for (let k = 0; k < len && i + k < c.length; k++) c[i + k] += amp * Math.exp(-k / (len / 4)) * (k % 2 ? -1 : 1);
  }
  return { white, brown, crackle };
}

// --- the crowd's voices -----------------------------------------------------------------------------
// White noise through a few band-pass filters was meant for a crowd and sounded like static. These are voices, made
// once: each a buzz at a speaking pitch through the mouth's two lowest resonances, moving from vowel to vowel a
// syllable at a time, so many of them together are the murmur of people talking (or, louder, higher and held, people
// cheering). Every syllable wraps around the buffer's end, so it loops without a seam.
const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [500, 1500], [660, 1700], [440, 1020]];
/** made a couple of milliseconds at a time (a generator: the caller lets the page breathe between) @param {AudioContext} a
 * @param {{ n: number, f0: number[], syl: number[], gap: number[], vol: number, rise: number, held: number, seed: number
 * }} o @returns {Generator<void, AudioBuffer>} */
function* voiceBuffer(a, o) {
  const sr = 22050, len = Math.floor(sr * 4), buf = a.createBuffer(1, len, sr), out = buf.getChannelData(0);
  let seed = o.seed, t0 = performance.now();
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const between = (/** @type {number[]} */ [lo, hi]) => lo + rnd() * (hi - lo);
  for (let v = 0; v < o.n; v++) {
    const base = between(o.f0), amp = 0.25 + rnd() * 0.75, bright = 0.6 + rnd() * 0.4;
    let t = Math.floor(rnd() * len), ph = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0, c1 = 0, c2 = 0;
    const r1 = 0.965, r2 = 0.95;
    let [F1, F2] = VOWELS[Math.floor(rnd() * VOWELS.length)];
    while (t < len * 2) { // around the buffer and on a little, so its start is as busy as the rest
      if (t >= len && rnd() < 0.5) break;
      const held = rnd() < o.held, dur = Math.floor(sr * (held ? between([0.45, 1.3]) : between(o.syl)));
      const [G1, G2] = VOWELS[Math.floor(rnd() * VOWELS.length)], f0 = base * (0.9 + rnd() * 0.2);
      for (let k = 0; k < dur; k++) {
        const u = k / dur, i = (t + k) % len;
        if (!(k & 31)) { // the mouth moving to the next vowel, the resonances following
          F1 += (G1 - F1) * 0.12; F2 += (G2 - F2) * 0.12;
          c1 = 2 * r1 * Math.cos((2 * Math.PI * F1) / sr); c2 = 2 * r2 * Math.cos((2 * Math.PI * F2) / sr);
        }
        const f = f0 * (1 + o.rise * (held ? u : Math.sin(Math.PI * u) * 0.3)) * (1 + 0.01 * Math.sin(k * 0.0031 * (v + 3)));
        ph += f / sr; if (ph >= 1) ph -= 1;
        const x = (1 - 2 * ph) * bright + (rnd() - 0.5) * 0.25; // the buzz, a breath of air in it
        // the two resonances (two-pole, a fixed bandwidth each)
        const yA = x * (1 - r1) + c1 * y1 - r1 * r1 * y2; y2 = y1; y1 = yA;
        const yB = x * (1 - r2) + c2 * z1 - r2 * r2 * z2; z2 = z1; z1 = yB;
        const env = Math.sin(Math.PI * Math.min(1, u * (held ? 6 : 2.5), (1 - u) * (held ? 3 : 2.5)) / 2);
        out[i] += (yA + yB * 0.6) * env * amp;
      }
      t += dur + Math.floor(sr * between(o.gap) * (rnd() < 0.2 ? 4 : 1)); // a pause, now and then a longer one
      // a couple of milliseconds at a time (a whole voice was a dropped frame or two, mid-race)
      if (performance.now() - t0 > 2) { yield; t0 = performance.now(); }
    }
  }
  yield;
  // the crowd's a little way off: its top end softened, then brought to a set level
  let lp = 0, peak = 0;
  for (let i = 0; i < len * 2; i++) { const j = i % len; lp += (out[j] - lp) * 0.45; if (i >= len) { out[j] = lp; peak = Math.max(peak, Math.abs(lp)); } }
  for (let i = 0; i < len; i++) out[i] *= o.vol / (peak || 1);
  return buf;
}
/** the crowd's voices: made the first time a race needs them, a voice at a time between frames (all at once they held
 * up the race's first moments), then handed to `done` @param {AudioContext} a @param {() => void} done */
function crowdVoices(a, done) {
  if (voices) { done(); return; }
  if (voicing) return;
  voicing = true;
  const m = voiceBuffer(a, { n: 16, f0: [95, 240], syl: [0.08, 0.22], gap: [0.03, 0.18], vol: 0.8, rise: 0.15, held: 0.03, seed: 9173 });
  const c = voiceBuffer(a, { n: 26, f0: [170, 420], syl: [0.12, 0.3], gap: [0.05, 0.4], vol: 0.9, rise: 0.35, held: 0.5, seed: 4421 });
  /** @type {AudioBuffer | null} */ let murmur = null;
  const step = () => {
    try {
      if (!murmur) { const r = m.next(); if (r.done) murmur = r.value; }
      else { const r = c.next(); if (r.done) { voices = { murmur, cheer: r.value }; voicing = false; done(); return; } }
    } catch { voicing = false; return; }
    setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

// --- small builders: these run only once ctx() has made the context ------------------------
const A = () => /** @type {AudioContext} */ (ac);
const OUT = () => /** @type {GainNode} */ (out);
const BUF = () => /** @type {NonNullable<typeof bufs>} */ (bufs);
/** @param {BiquadFilterType} type @param {number} f @param {number} [q] */
const filt = (type, f, q = 0.7) => { const x = A().createBiquadFilter(); x.type = type; x.frequency.value = f;
  x.Q.value = q; return x; };
const gainNode = (v = 0) => { const g = A().createGain(); g.gain.value = v; return g; };
/** a looping source @param {AudioBuffer} buf @param {AudioNode} dest @param {number} offset */
function loop(buf, dest, offset) {
  const s = A().createBufferSource(); s.buffer = buf; s.loop = true; s.connect(dest); s.start(A().currentTime, offset);
    return s;
}
/** a node that places what goes into it left or right (straight through where the browser can't pan) @param {number}
 * pan -1..1 @param {AudioNode} dest */
function panTo(pan, dest) {
  const a = A();
  if (!a.createStereoPanner) return dest;
  const p = a.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(dest);
  return p;
}
/** a gain that rises fast from silence and dies away exponentially @param {number} at @param {number} vol @param
 * {number[]} env */
function envelope(at, vol, [attack, decay]) {
  const g = gainNode(0);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return g;
}
/**
 * @typedef {object} Burst
 * @property {AudioBuffer} [buf]
 * @property {BiquadFilterType} [type]
 * @property {number} [f]
 * @property {number} [q]
 * @property {number} at
 * @property {number} [attack]
 * @property {number} [decay]
 * @property {number} [vol]
 * @property {number} [sweep]  the filter glides here over the decay
 * @property {number} [rate]
 * @property {AudioNode} [dest]
 */
/** a one-shot noise burst through a filter, with a fast attack and an exponential tail @param {Burst} b */
function burst({ buf = BUF().white, type = 'bandpass', f = 1000, q = 0.8, at, attack = 0.003, decay = 0.08, vol = 1,
  sweep, rate = 1,
  dest = OUT() }) {
  const s = A().createBufferSource(), fl = filt(type, f, q), g = envelope(at, Math.max(0.0002, vol), [attack, decay]);
  s.buffer = buf; s.playbackRate.value = rate;
  if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, at + decay);
  s.connect(fl); fl.connect(g); g.connect(dest);
  s.onended = () => { try { s.disconnect(); fl.disconnect(); g.disconnect(); } catch { /* ignore */ } };
  s.start(at, Math.random() * (buf.duration - decay - 0.1), attack + decay + 0.05);
}
/** @typedef {{ type?: OscillatorType, f: number, at: number, attack?: number, decay?: number, vol?: number,
 *   to?: number, dest?: AudioNode }} Tone */
/** an oscillator note, optionally gliding to `to` @param {Tone} t */
function tone({ type = 'sine', f, at, attack = 0.002, decay = 0.2, vol = 0.3, to, dest = OUT() }) {
  const o = A().createOscillator(), g = envelope(at, vol, [attack, decay]);
  o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  o.connect(g); g.connect(dest); o.start(at); o.stop(at + attack + decay + 0.05);
}

// --- events -------------------------------------------------------------------------------
function gun() {
  const t = A().currentTime + 0.01;
  burst({ type: 'highpass', f: 700, q: 0.5, at: t, attack: 0.001, decay: 0.16, vol: 1.6 });
  tone({ f: 110, to: 45, at: t, attack: 0.001, decay: 0.16, vol: 0.9 });
  // the crack comes back off the stands and the trees
  burst({ type: 'lowpass', f: 2200, q: 0.5, at: t + 0.22, attack: 0.006, decay: 0.32, vol: 0.45 });
  burst({ type: 'lowpass', f: 1400, q: 0.5, at: t + 0.5, attack: 0.01, decay: 0.5, vol: 0.2 });
}
// a hand bell rung hard for a few seconds: inharmonic partials with a long ring
function bell() {
  const t0 = A().currentTime + 0.02, f0 = 1580, parts = [[1, 0.32], [2.32, 0.16], [4.25, 0.08], [6.63, 0.04]];
  for (let k = 0; k < 8; k++) {
    const at = t0 + k * 0.16 + Math.random() * 0.02, df = 1 + (k % 2 ? 0.004 : -0.004);
    for (const [m, v] of parts) tone({ f: f0 * m * df, at, attack: 0.002, decay: 0.9 / Math.sqrt(m),
      vol: v * (k === 7 ? 0.8 : 1) });
  }
}
/** two beeps and a horn for the player, one beep for anyone else @param {boolean} big */
function finishBeep(big) {
  const t = A().currentTime + 0.01, lp = filt('lowpass', 3200, 0.7);
  lp.connect(OUT());
  for (let k = 0; k < (big ? 2 : 1); k++) tone({ type: 'square', f: 1046, at: t + k * 0.2, attack: 0.004, decay: 0.14,
    vol: big ? 0.16 : 0.08, dest: lp });
  if (big) tone({ type: 'sawtooth', f: 233, at: t + 0.42, attack: 0.03, decay: 0.7, vol: 0.1, dest: lp });
}

// --- footsteps ------------------------------------------------------------------------------
/** @typedef {{ f: number, q: number, decay: number, vol: number, type?: BiquadFilterType, grit?: boolean, sweep?:
 * number, thump?: number }} Step */
/** @type {Record<string, Step | undefined>} */
const SURF = {
  grass: { f: 380, type: 'lowpass', q: 0.9, decay: 0.07, vol: 0.9, thump: 70 },
  woods: { grit: true, f: 1300, q: 0.7, decay: 0.08, vol: 0.9, thump: 75 },
  dirt: { grit: true, f: 1800, q: 0.8, decay: 0.075, vol: 1.0, thump: 85 },
  gravel: { grit: true, f: 3000, q: 0.6, decay: 0.1, vol: 1.1 },
  mud: { f: 950, q: 3.5, decay: 0.15, vol: 0.9, sweep: 240, thump: 55 },
  paved: { f: 2100, q: 1.1, decay: 0.045, vol: 0.9, thump: 110 },
  track: { f: 2800, type: 'highpass', q: 0.7, decay: 0.03, vol: 0.6 },
  sand: { f: 900, type: 'lowpass', q: 0.5, decay: 0.12, vol: 0.6 },
  water: { f: 1400, q: 1.2, decay: 0.24, vol: 1.0, sweep: 600 },
};
/** what the ground underfoot sounds like at s @param {Race} race @param {number} s */
function surfaceAt(race, s) {
  const tr = race.track, i = tr.idx(clamp(s, 0, race.D)),
    terr = /** @type {string | undefined} */ (tr.terr[i]) ?? 'grass', ob = tr.obst[i];
  if (ob > 1.15 && ob < 1.3) return 'water';
  if (terr !== 'paved' && terr !== 'track' && terr !== 'sand' && (terr === 'mud' || tr.mudness[i] > 0.6)) return 'mud';
  return SURF[terr] ? terr : 'grass';
}
/** @param {string} kind @param {number} vol @param {AudioNode} dest */
function footstep(kind, vol, dest) {
  const p = /** @type {Step} */ (SURF[kind]), t = A().currentTime + 0.005, r = 0.9 + Math.random() * 0.2;
  burst({ buf: p.grit ? BUF().crackle : BUF().white, type: p.type ?? 'bandpass', f: p.f * r, q: p.q, at: t,
    attack: 0.003, decay: p.decay,
    vol: p.vol * vol, sweep: p.sweep, rate: r, dest });
  if (p.thump) tone({ f: p.thump * r, to: p.thump * 0.6, at: t, attack: 0.002, decay: 0.06, vol: 0.5 * vol, dest });
}

// --- breathing --------------------------------------------------------------------------------
/**
 * One breath through the mouth: noise through the mouth's two lowest resonances, the way out harder and longer than
 * the way in. @param {boolean} inhale @param {number} dur seconds @param {number} vol @param {AudioNode} dest
 */
function breath(inhale, dur, vol, dest) {
  const t = A().currentTime + 0.01, r = 0.92 + Math.random() * 0.16;
  const at = inhale ? dur * 0.45 : dur * 0.18, dec = Math.max(0.06, dur - at);
  // (in: a dry hiss pulled through the teeth; out: an open "hah", lower)
  const parts = inhale ? [[1900, 2.2, 0.5], [3400, 2.5, 0.25]] : [[780, 2.4, 0.8], [1350, 3, 0.55], [2600, 2.5, 0.2]];
  for (const [f, q, v] of parts) {
    burst({ f: f * r, q, at: t, attack: at, decay: dec, vol: v * vol, sweep: f * r * (inhale ? 1.12 : 0.88), dest });
  }
}
/** how hard the runner is breathing, 0..1: how near their limit they're running and how empty the tank @param {Runner}
 * r */
function puffOf(r) {
  const cs = r.ph?.cs || 5, eff = (r.es ?? r.vEq ?? r.v) / cs, tank = r.ph?.dprime ? 1 - clamp(r.w / r.ph.dprime, 0, 1) : 0;
  return clamp((eff - 0.72) / 0.35, 0, 1) * 0.65 + tank * 0.35 + (r.ctrl?.surge || r.bonk ? 0.2 : 0);
}
/** @param {Session} S @param {Runner} focus @param {number} dt @param {number} vol @param {AudioNode} dest */
function breathe(S, focus, dt, vol, dest) {
  S.doneT = focus.done ? S.doneT + dt : 0;
  // after the line: heaving, slowing as they get it back over half a minute
  const after = focus.done ? clamp(1 - S.doneT / 30, 0, 1) : 0, want = focus.done ? 0.55 + 0.45 * after : puffOf(focus);
  S.puff += (want - S.puff) * clamp(dt / 3, 0, 1);
  if ((S.breathT -= dt) > 0) return;
  if (focus.done && after <= 0) return;
  if (!focus.done && focus.v < 0.5) { S.breathT = 0.5; return; }
  // in for two steps and out for two at an easy pace, two and one working, one and one flat out
  const p = S.puff;
  let steps = p < 0.35 ? 2 : 1.5;
  if (p >= 0.75) steps = 1;
  if (focus.done) steps = 1.6 + (1 - after) * 1.6;
  const dur = steps * clamp(S.stepDt, 0.24, 0.5) * (0.94 + Math.random() * 0.12);
  breath(S.inhale, dur, vol * (0.12 + 0.5 * p) * (S.inhale ? 0.55 : 1), dest);
  S.breathT = dur; S.inhale = !S.inhale;
}

// --- the crowd's own sounds --------------------------------------------------------------------
/** hands clapping, a few times quickly @param {number} vol @param {AudioNode} dest */
function claps(vol, dest) {
  const t0 = A().currentTime + 0.02, n = 3 + Math.floor(Math.random() * 6), gap = 0.17 + Math.random() * 0.08;
  const f = 1100 + Math.random() * 900;
  for (let k = 0; k < n; k++) burst({ f: f * (0.95 + Math.random() * 0.1), q: 1.2, at: t0 + k * gap + Math.random() * 0.02,
    attack: 0.001, decay: 0.035, vol: vol * (0.7 + Math.random() * 0.3), dest });
}
/** a cowbell shaken: two clanging partials a hit, a few hits @param {number} vol @param {AudioNode} dest */
function cowbell(vol, dest) {
  const t0 = A().currentTime + 0.02, n = 3 + Math.floor(Math.random() * 7), gap = 0.11 + Math.random() * 0.07;
  const f = 540 + Math.random() * 160, bp = filt('bandpass', f * 1.5, 1.4); bp.connect(dest);
  for (let k = 0; k < n; k++) {
    const at = t0 + k * gap, v = vol * (k % 2 ? 0.75 : 1);
    tone({ type: 'square', f, at, attack: 0.002, decay: 0.16, vol: v * 0.5, dest: bp });
    tone({ type: 'square', f: f * 1.48, at, attack: 0.002, decay: 0.12, vol: v * 0.35, dest: bp });
  }
}
/** a two-finger whistle, up and down @param {number} vol @param {AudioNode} dest */
function whistle(vol, dest) {
  const t = A().currentTime + 0.02, f = 2100 + Math.random() * 500;
  tone({ f, to: f * 1.3, at: t, attack: 0.04, decay: 0.28, vol: vol * 0.12, dest });
  if (Math.random() < 0.6) tone({ f: f * 1.25, to: f * 0.95, at: t + 0.36, attack: 0.03, decay: 0.4, vol: vol * 0.1, dest });
}
/** now and then someone in the crowd near the camera claps, rings or whistles @param {Session} S @param {number[]} how
 * the crowd's density and roar @param {number} dt @param {number} vol @param {AudioNode} dest */
function crowdBits(S, [dens, roar], dt, vol, dest) {
  if ((S.crowdT -= dt) > 0) return;
  const busy = clamp(dens * 0.8 + roar, 0.05, 1.6), xc = !S.race.course.track;
  S.crowdT = (0.25 + Math.random() * 1.4) / busy;
  if (dens < 0.08 && roar < 0.1) return;
  const at = panTo((Math.random() * 2 - 1) * 0.7, dest), v = vol * (0.35 + 0.4 * Math.random()) * clamp(dens + roar, 0.3, 1);
  const pick = Math.random();
  if (xc && pick < 0.3) cowbell(v, at);
  else if (pick < (roar > 0.3 ? 0.42 : 0.36)) whistle(v, at);
  else claps(v, at);
}

// --- the field ---------------------------------------------------------------------------------
/** the runners close around the one we follow put their feet down too: each about as often as a stride, quieter the
 * further off, a little left or right @param {Session} S @param {Runner} focus @param {number} dt @param {number} vol
 * @param {AudioNode} dest */
function packSteps(S, focus, dt, vol, dest) {
  const race = S.race, now = A().currentTime;
  if (now - (S.lastPack ?? 0) < 0.045) return;
  const maxSteps = 3;
  let n = 0, fired = 0;
  const p = Math.min(1, dt / clamp(S.stepDt, 0.24, 0.5));
  for (const r of race.runners) {
    if (r === focus || r.done || r.v < 0.5) continue;
    const ds = r.s - focus.s, dl = (r.l ?? 0) - (focus.l ?? 0), d = Math.hypot(ds, dl);
    if (d > 9 || ds < -6) continue; // the lens is a few meters behind: those well behind it go unheard
    if (n++ > 14) break;
    if (Math.random() > p) continue;
    const kind = surfaceAt(race, clamp(r.s, 0, race.D));
    footstep(kind, vol * 0.4 * (1 - d / 10) ** 1.5, panTo(clamp(dl / 6, -0.8, 0.8), dest));
    if (++fired >= maxSteps) break;
  }
  if (fired) S.lastPack = now;
}

// --- the ambience beds -----------------------------------------------------------------------
function buildBeds() {
  const { white, brown } = BUF(), bus = gainNode(0), amb = gainNode(1), crowd = gainNode(0);
  amb.connect(OUT()); bus.connect(amb);
  // the crowd: people talking, and people cheering over them; each twice, left and right, from different places in it
  const cl = filt('lowpass', 2600, 0.5); cl.connect(crowd); crowd.connect(bus);
  const murG = gainNode(0), cheerG = gainNode(0); murG.connect(cl); cheerG.connect(cl);
  /** @type {AudioBufferSourceNode[]} */
  const srcs = [];
  const B = { bus, amb, crowd, murG, cheerG, rainG: gainNode(0), windG: gainNode(0), wl: filt('bandpass', 420, 1.6), steps: gainNode(0.8), near: gainNode(0.9), srcs, gone: false };
  crowdVoices(A(), () => {
    if (B.gone || !voices) return;
    const V = voices;
    for (const [buf, g, off, pan] of /** @type {[AudioBuffer, GainNode, number, number][]} */ ([[V.murmur, murG, 0, -0.55],
      [V.murmur, murG, 1.9, 0.55], [V.cheer, cheerG, 0.4, -0.55], [V.cheer, cheerG, 2.6, 0.55]])) srcs.push(loop(buf, panTo(pan, g), off));
  });
  // the rain: drops pattering on the grass and on jackets close by (the grit's clicks, two layers at different speeds),
  // over a faint wash of the rest of it far off; a plain hiss of noise was static
  const { rainG, windG, wl, steps, near } = B, { crackle } = BUF();
  const drops = filt('bandpass', 3200, 0.6), wash = gainNode(0.18), hp = filt('highpass', 4200, 0.5), lp = filt('lowpass', 8000, 0.5);
  rainG.connect(bus); drops.connect(rainG); wash.connect(rainG); hp.connect(lp); lp.connect(wash);
  srcs.push(loop(white, hp, 0.73));
  for (const [rate, off] of [[1, 0.1], [1.37, 0.55], [0.81, 0.3]]) { const d = loop(crackle, drops, off); d.playbackRate.value = rate; srcs.push(d); }
  // the wind: a low rush that swells and falls with the gusts, a band of it moving up as they blow harder
  const wlow = filt('lowpass', 180, 0.7);
  windG.connect(bus); wl.connect(windG); wlow.connect(windG);
  srcs.push(loop(brown, wl, 0.31), loop(brown, wlow, 1.27));
  steps.connect(amb);
  near.connect(bus); // the crowd's claps and bells, the pack's feet, breathing
  return B;
}
/** @param {AudioParam} param @param {number} v @param {number} [tc] */
const glide = (param, v, tc = 0.3) => { try { param.setTargetAtTime(v, A().currentTime, tc); } catch { /* ignore */ } };

/** the gun, the bell and the finish beeps, at any speed @param {Session} S @param {Race} race @param {Runner | null |
 * undefined} P @param {number} dt */
function events(S, race, P, dt) {
  if (!S.gun && race.t > 0) { S.gun = true; if (race.t < 3) { gun(); music.duck(1); } }
  if (race.course.track && !S.bell && race.bellRung) { S.bell = true; bell(); music.duck(2); }
  if (P && !S.pDone && P.done) { S.pDone = true; finishBeep(!P.out); if (!P.out) S.cheer = 1; music.duck(1.5); } // (out at a cut: no cheer)
  if (!S.wDone && race.finishers.length) {
    S.wDone = true;
    if (P !== race.finishers[0]) { finishBeep(false); S.cheer = Math.max(S.cheer, 0.6); }
  }
  S.cheer = Math.max(0, S.cheer - dt * 0.35);
}

/** whether the camera's runner put a foot down this frame: on each half-turn of their stride, or on
  * our own cadence when nobody is animating them @param {Session} S @param {Runner} focus @param {number} dt @param
  * {number} speed */
function stepped(S, focus, dt, speed) {
  const ph = focus.phase, half = Math.floor(ph / Math.PI), was = S.half;
  if (S.focus !== focus) { S.focus = focus; S.half = half; S.lastPh = ph; S.stale = 0; return false; }
  if (ph !== S.lastPh) { S.stale = 0; S.half = half; S.lastPh = ph; return half !== was; }
  if ((S.stale += dt) > 0.3 && focus.v > 0.5) {
    S.clock += dt * speed * 2 * (0.55 + focus.v * 0.18);
    if (S.clock >= 1) { S.clock %= 1; return true; }
  }
  return false;
}

/** spectators near the camera, the way the scene places them @param {Race} race @param {number} s @param {number} crowd
 */
function density(race, s, crowd) {
  const tr = race.track, D = race.D, i = tr.idx(s);
  if (race.course.track) return clamp(crowd / 2.2, 0.3, 1) * 0.7 + (D - s < 400 ? 0.2 : 0);
  const near = (s < 150 || D - s < 350 ? 3 : 1) * (tr.grade[i] > 0.04 ? 2.2 : 1) * (tr.terr[i] === 'woods' ? 0.35 : 1);
  return clamp((crowd * near) / 2.6, 0.04, 1);
}
/** the crowd's roar: the run-in, the player kicking, a finish
  * @param {Session} S @param {Runner} focus @param {Runner | null | undefined} P @param {number} s where the camera is
  * */
function roarOf(S, focus, P, s) {
  const race = S.race, trk = race.course.track, toGo = race.D - s, zone = trk ? 140 : 320;
  let roar = !focus.done && toGo < zone ? 0.45 + 0.55 * (1 - toGo / zone) : 0;
  if (P?.ctrl?.surge && !P.done && race.D - P.s < (trk ? 450 : 900)) roar = Math.max(roar, 0.75);
  return Math.max(roar, S.cheer);
}
/** @type {Record<string, number | undefined>} */
const RAIN = { rain: 0.5, drizzle: 0.25 };
/** how loud the rain is: from the live weather, else the course's @param {Race} race */
function rainLevel(race) {
  const wx = race.weather?.state();
  if (wx) return wx.snowing && wx.kind === 'snow' ? 0 : clamp(wx.rain * 0.9, 0, 0.6);
  return RAIN[race.course.weather] ?? 0;
}
/** the beds follow the crowd, the weather and the sim speed @param {Session} S @param {Beds} B @param {Runner} focus
 *  @param {Runner | null | undefined} P @param {number} speed */
function moveBeds(S, B, focus, P, speed) {
  const race = S.race, tr = race.track, s = clamp(focus.s, 0, race.D), i = tr.idx(s), crowd = race.course.theme.crowd;
  const dens = density(race, s, crowd), roar = roarOf(S, focus, P, s) * clamp(crowd, 0.5, 1);
  glide(B.bus.gain, [1, 0.7, 0.25][Number(speed >= 4) + Number(speed >= 8)], 0.4);
  // nobody near, nobody heard: the crowd's voices only where there are people
  glide(B.crowd.gain, 1, 0.5);
  glide(B.murG.gain, dens < 0.06 ? 0 : 0.15 + 0.55 * dens, 0.8);
  glide(B.cheerG.gain, 0.9 * roar * (0.5 + 0.5 * dens), roar > 0.3 ? 0.25 : 0.8);
  // music in its place (the listener's choice): the race's own sound goes quiet, the gun and the bells still heard
  glide(B.amb.gain, music.inRaceMusic() ? 0 : 1, 0.4);
  glide(B.rainG.gain, rainLevel(race) * 1.4, 1);
  const wl = clamp((race.wind.speed - 3) / 4, 0, 1);
  if (Math.random() < 0.08) S.gust = 0.55 + Math.random() * 0.75;
  glide(B.windG.gain, wl * 0.6 * S.gust * (1 + clamp(tr.head[i], 0, 4) * 0.1), 0.9);
  glide(B.wl.frequency, 300 + 700 * S.gust * wl, 1.2);
}

/** a frame of sound @param {Session} S @param {Runner} focus @param {Runner | null | undefined} P @param {[number,
 * string, number]} how speed, view, dt */
function frame(S, focus, P, [speed, view, dt]) {
  const race = S.race;
  if (!S.beds) { S.beds = buildBeds(); glide(S.beds.bus.gain, 1, 0.8); }
  const B = S.beds;
  events(S, race, P, dt);
  const step = stepped(S, focus, dt, speed), now = A().currentTime;
  if (step && speed < 8 && race.t > 0 && focus.v > 0.5 && now - S.lastStep > 0.07) {
    S.lastStep = now;
    footstep(surfaceAt(race, clamp(focus.s, 0, race.D)),
      (view === 'chase' ? 1 : 0.6) * (speed >= 4 ? 0.5 : 1) * (focus.done ? 0.5 : 1), B.steps);
  }
  // at race speed: breathing, the pack's feet, the crowd's claps and bells (sped up they'd be a clatter)
  const near = view === 'chase' ? 1 : 0.6, sdt = Math.min(dt * speed, 0.08);
  // a stride's half (a footfall) by their speed: about three a second, quicker as they go faster
  if (focus.v > 0.5) S.stepDt = 1 / (2.55 + 0.13 * focus.v);
  if (speed < 3 && race.t > 0) {
    breathe(S, focus, sdt, near, B.near);
    packSteps(S, focus, sdt, near, B.near);
  }
  if (speed < 4) {
    const s = clamp(focus.s, 0, race.D), dens = density(race, s, race.course.theme.crowd);
    crowdBits(S, [dens, roarOf(S, focus, P, s)], sdt, 0.8, B.near);
  }
  // the beds move ten times a second
  S.tick += dt; if (S.tick < 0.1) return; S.tick = 0;
  moveBeds(S, B, focus, P, speed);
}

const STROKE = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"';
const BUTTON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">'
  + '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>'
  + `<path class="w" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" ${STROKE}/>`
  + `<path class="x" d="M16 9l6 6M22 9l-6 6" ${STROKE}/></svg>`;
/** the element an event came from, as an HTMLElement (a range input for the volume) @param {Event} e */
const from = (e) => /** @type {HTMLInputElement} */ (e.target);

// --- public API -------------------------------------------------------------------------------
export const sound = {
  get on() { return prefsNow().on; },
  get volume() { return prefsNow().vol; },
  available() { return !broken && !!AC(); },
  // Create or wake the AudioContext. Call from a user gesture.
  unlock() {
    const a = ctx(); if (!a) return;
    if (a.state === 'suspended' && !sess?.paused) a.resume().catch(() => {});
  },
  // Start listening for the first gesture (and for the sound controls) on the page.
  listen() {
    if (listening || typeof window === 'undefined') return;
    listening = true;
    const wake = () => this.unlock();
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);
    document.addEventListener('input',
      (e) => { if (from(e).dataset.sndVol != null) this.setVolume(+from(e).value / 100); });
    document.addEventListener('change', (e) => { if (from(e).dataset.sndVol != null) this.preview(); });
    document.addEventListener('click', (e) => { if (from(e).closest('[data-snd-toggle]')) this.toggle(); });
  },
  /** @param {boolean} on */
  setOn(on) { prefsNow().on = on; savePrefs(); this.apply(); },
  toggle() { this.unlock(); this.setOn(!prefsNow().on); },
  /** @param {number} v */
  setVolume(v) { const p = prefsNow(); p.vol = clamp(v, 0, 1); if (p.vol > 0) p.on = true; savePrefs(); this.apply(); },
  apply() {
    if (out) glide(out.gain, outLevel(), 0.05);
    if (typeof document === 'undefined') return;
    const { on, vol } = prefsNow();
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('[data-snd-toggle]'))) {
      b.classList.toggle('muted', !on);
      b.setAttribute('aria-pressed', String(on));
      if (b.classList.contains('chip')) b.textContent = on ? 'Mute' : 'Unmute';
      b.title = on ? 'Sound on: click or press M to mute' : 'Muted: click or press M for sound';
    }
    for (const r of /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll('[data-snd-vol]'))) {
      if (+r.value !== Math.round(vol * 100)) r.value = String(Math.round(vol * 100));
    }
  },
  preview() { if (ac?.state === 'running' && sess?.beds) footstep('grass', 1, sess.beds.steps); },
  // the race screen's speaker button and volume row
  button() {
    const on = prefsNow().on;
    return `<button class="iconbtn snd ${on ? '' : 'muted'}" id="h-snd" data-snd-toggle aria-label="Sound"`
      + ` aria-pressed="${on}" title="Sound (M)">${BUTTON}</button>`;
  },
  panel() {
    const { on, vol } = prefsNow();
    return '<div class="snd-row"><span class="lbl">Sound</span>'
      + `<button class="chip" data-snd-toggle>${on ? 'Mute' : 'Unmute'}</button>`
      + `<input type="range" min="0" max="100" step="1" value="${Math.round(vol * 100)}"`
      + ' data-snd-vol aria-label="Volume">'
      + '<small class="keyhint">M mutes</small></div>';
  },

  // A race opens: remember it and wait for update() calls.
  /** @param {Race} race */
  begin(race) {
    this.end(true);
    music.raceBegin(race);
    this.listen();
    sess = { race, beds: null, gun: false, bell: !!race.bellRung, pDone: !!race.player?.done,
      wDone: race.finishers.length > 0, paused: false,
      focus: null, half: 0, lastPh: 0, stale: 0, clock: 0, lastStep: 0, lastPack: 0, tick: 1, cheer: 0, gust: 1,
      stepDt: 0.33, breathT: 0.5, inhale: true, puff: 0.3, doneT: 0, crowdT: 1.5 };
    if (ac?.state === 'suspended') ac.resume().catch(() => {});
  },
  // Every frame. paused: the user paused the race; speed: the sim speed multiplier.
  /** @param {{ race: Race, focus?: Runner | null, P?: Runner | null, speed?: number, paused?: boolean, view?: string,
   * dt?: number }} u */
  update({ race, focus, P, speed = 1, paused = false, view = 'side', dt = 0.016 }) {
    const S = sess;
    if (focus && S?.race === race) music.raceTick({ race, focus, P, paused });
    if (S?.race !== race || !ac || !focus) return;
    if (paused !== S.paused) {
      S.paused = paused;
      try { (paused ? ac.suspend() : ac.resume()).catch(() => {}); } catch { /* ignore */ }
    }
    if (paused) return;
    try { frame(S, focus, P, [speed, view, dt]); } catch (e) { console.warn('sound', e); sess = null; }
  },
  // The race screen closes: fade the beds out and let them go.
  end(now = false) {
    if (sess) music.raceEnd();
    const B = sess?.beds, a = ac;
    sess = null;
    if (!B || !a) return;
    B.gone = true; // (the crowd's voices, if they're still being made, aren't started for it)
    const drop = () => { try { B.amb.disconnect(); B.bus.disconnect(); B.steps.disconnect(); B.near.disconnect(); } catch { /* ignore */ } };
    try {
      if (a.state === 'suspended' || now) { for (const x of B.srcs) x.stop(); drop(); return; }
      glide(B.bus.gain, 0, 0.25);
      for (const x of B.srcs) x.stop(a.currentTime + 1.5);
      setTimeout(drop, 1700);
    } catch { /* ignore */ }
  },
  // for checks in the browser: the context, the output node and what's playing
  _debug() { return { ac, out, sess }; },
};
