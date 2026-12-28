// The race heard through recordings (data/sound/, all public domain: tools/sound/real/CREDITS.md): one place you're standing in. The feet
// around you are one sound that thickens and thins with the field; the crowd is as near as its people; a heart before the gun; your breath
// where it hurts; a bird now and then where there would be one. Everything goes through the same open space. In place of all of audio.js's
// own but the bell and the finish. Its music is music/band.js.
//
// The files are fetched once the race is drawing, only the grounds this course has, and played straight out of what was decoded, with
// nothing copied. If they can't be had, audio.js's own sounds are heard.
import { clamp } from './util.js';
import { hourOf } from './data/hours.js';
import { crowdBy } from './render/sceneryShared.js';
import { crowdHere } from './sim/crowd.js';
import { H1 } from './render/sideView.js';
import { Near } from './raceNear.js';
import { made } from './raceHerd.js';

/** @typedef {import('./sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */
/** @typedef {{ b: AudioBuffer, at: number, n: number }} Cut a piece of a file: from when, how long */
/** @typedef {{ to: AudioNode, ev: AudioNode, quiet: () => boolean, url: () => URL, dens: (s: number) => number, rain: () => number, music: () => boolean }} Desk to: what plays only while the
 * race's own sound does; ev: the gun, over music too; dens: a stadium's crowd, 0..1; music: whether music is playing under it */

/** whether it's on: off, the race is made in audio.js as if these files couldn't be had */
export const REAL = { on: true };

/** how loud each part is. The field around you is what a race sounds like; your own feet sit under it */
export const MIX = { all: 0.72, air: 0.17, wind: 0.13, rain: 0.42, birds: 0.08, own: 0.6, thin: 0.4, many: 0.44, near: 0.35, breath: 0.035, hard: 0.36, talk: 1.0, cheer: 2.5, claps: 1.15, bell: 2.1, horn: 2.1, gun: 1.0, heart: 1.0, wet: 0.3 };
const RATE = 32000;

// --- the files: decoded once, and kept from race to race ------------------------------------------
/** @type {Promise<Record<string, { at: Record<string, [number, number][]>, secs: number }>> | null} */ let cuts = null;
/** @type {Map<string, Record<string, Cut[]> | null>} null: on its way */ const files = new Map();
let failed = false;
const here = (/** @type {string} */ f) => new URL(`data/sound/${f}`, document.baseURI).href;
const get = (/** @type {string} */ f) => fetch(here(f)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r; });
/** a file as sound, at the rate it was made, not the speaker's (a third less to keep) @param {ArrayBuffer} b @param {number} [ch] @returns {Promise<AudioBuffer>} */
export function decode(b, ch = 1) {
  const O = globalThis.OfflineAudioContext ?? /** @type {any} */ (globalThis).webkitOfflineAudioContext; let c;
  try { c = new O(ch, 1, RATE); } catch { c = new O(ch, 1, 44100); }
  return new Promise((ok, no) => { const p = c.decodeAudioData(b, ok, no); p?.then?.(ok, no); });
}
/** @param {string} name */
async function load(name) {
  if (files.has(name)) return; files.set(name, null);
  try {
    cuts ??= get('cuts.json').then((r) => r.json());
    const [C, b] = await Promise.all([cuts, get(`${name}.mp3`).then((r) => r.arrayBuffer()).then((x) => decode(x))]), { at, secs } = C[name], late = b.duration > secs + 0.03 ? 1105 / RATE : 0; // (some browsers leave an mp3's own silence at its front)
    /** @type {Record<string, Cut[]>} */ const P = {}; for (const [k, L] of Object.entries(at)) P[k] = L.map(([t, n]) => ({ b, at: t + late, n }));
    files.set(name, P);
  } catch { cuts = null; files.delete(name); failed = true; }
}
const has = (/** @type {string} */ f) => files.get(f) ?? null;
const cutsOf = (/** @type {string} */ f, /** @type {string} */ k) => files.get(f)?.[k] ?? null;

/** the ground at s, as the picture and the pace have it: mud where it's churned @param {Race} race @param {number} s */
function under(race, s) {
  const tr = race.track, i = tr.idx(clamp(s, 0, race.D)), t = String(tr.terr[i]);
  return t !== 'paved' && t !== 'track' && t !== 'sand' && (t === 'mud' || tr.mudness[i] > 0.6) ? 'mud' : t === 'sand' ? 'dirt' : t;
}
const groundsOf = (/** @type {Race} */ race) => { const K = new Set(['grass']); for (let s = 0; s < race.D; s += 5) K.add(under(race, s)); if (K.has('mud')) K.add('dirt'); /* (nobody was recorded running in it for long) */ return [...K]; };

// --- where the people are, as they're drawn along the course -----------------------------------
/** the people by the course where the camera behind has them (render/chase.js fanNew, render/chaseScenery.js crowdAt): the side and the
 * row, by the meter @param {Race} race @returns {[number, number][][]} */
export function fansOf(race) {
  const tr = race.track, D = race.D, th = race.course.theme, c = th.crowd; /** @type {[number, number][][]} */ const F = [];
  for (let m = 0; m < D + 25; m++) {
    const i = tr.idx(clamp(m, 0, D - 1)), woods = tr.terr[i] === 'woods', steep = tr.grade[i] > 0.04; const at = /** @type {[number, number][]} */ ([]); F.push(at);
    if (tr.terr[i] === 'track') continue;
    if (H1(m, 21) < c * 0.24 * crowdHere(race, m, { busy: m < 150 || D - m < 350, steep, woods }) * crowdBy(th, tr.lapPos(m))) at.push([H1(m, 31) < 0.5 ? -1 : 1, 0]);
    const fin = D - m < 320; if (woods || !(m < 140 || fin || steep)) continue;
    const here = crowdHere(race, m, { busy: false, steep: false, woods: false });
    for (let r = 1; r < (fin ? 3 + Number(D - m < 150) : 2); r++) { const k = m * 5 + r; if (H1(k, 721) <= c * (fin ? 0.45 : 0.19) * here) at.push([H1(k, 723) < 0.5 ? -1 : 1, r]); }
  }
  return F;
}

/** @typedef {{ m: number, sd: number, horn: boolean, next: number }} Noise someone with a cowbell or a bullhorn: how far along, which side, when it's heard again */
/** who has one, along the course: a cowbell at a few places, a bullhorn at one (two in a long race), each where there are people and well away
 * from the last, so never two at once; nobody in the woods, near the gun, or on the line itself @param {Race} race @param {[number, number][][]} F @param {() => number} rnd @returns {Noise[]} */
export function noisesOf(race, F, rnd) {
  const { D, track: tr } = race, L = /** @type {Noise[]} */ ([]), long = D > 6500, ok = (/** @type {number} */ m) => { for (let k = m - 30; k <= m + 30; k += 5) if (tr.terr[tr.idx(clamp(k, 0, D - 1))] === 'woods') return false; return true; };
  const put = (/** @type {number} */ from, /** @type {number} */ to, /** @type {boolean} */ horn) => {
    let best = 0, at = -1, sd = 1; for (let k = 0; k < 40; k++) { const m = Math.floor(from + rnd() * (to - from)); if (m < 250 || m > D - 40 || !ok(m) || L.some((x) => Math.abs(x.m - m) < 220)) continue; const n = [0, 0]; for (let j = m - 8; j < m + 8; j++) for (const [s] of F[j] ?? []) n[s > 0 ? 1 : 0]++; const v = Math.max(...n); if (v > best) { best = v; at = m; sd = n[1] > n[0] ? 1 : -1; } }
    if (at >= 0) L.push({ m: at, sd, horn, next: 0 });
  };
  const n = long ? 4 : 3; for (let k = 0; k < n; k++) put(D * (k / n), D * ((k + 1) / n), false); if (long) put(D * 0.15, D * 0.5, true); put(D * (long ? 0.55 : 0.3), D - 60, true); return L;
}

// --- the field's feet: made on the voices' worker, one loop after another -------------------------
/** @type {Worker | null} */ let maker = null;
/** @type {{ o: import('./raceHerd.js').Job, done: (x: Float32Array[]) => void }[]} */ const jobs = [];
let making = false;
/** nothing on its way or being made (tools/sound/rec.cjs, tests) */
export const settled = () => !jobs.length && ![...files.values()].includes(null);
/** @param {() => URL} url */
function next(url) {
  if (making) return; const j = jobs[0]; if (!j) { maker?.terminate(); maker = null; return; }
  making = true; const back = (/** @type {Float32Array[]} */ x) => { making = false; jobs.shift(); j.done(x); next(url); }, page = () => { maker = null; setTimeout(() => back(made(j.o)), 30); };
  try {
    if (!maker) { const u = url(); u.hash = 'herd'; maker = new Worker(u, { type: 'module' }); }
    maker.onmessage = (e) => back(e.data); maker.onerror = () => { maker?.terminate(); page(); }; maker.postMessage(j.o, 'what' in j.o && j.o.what === 'runs' ? j.o.runs.map((x) => x.buffer) : []);
  } catch { page(); }
}

/** @typedef {{ k: string, g: GainNode[], src: AudioBufferSourceNode[], want: number, still: number }} Pack one ground's feet: a few, some and many of them */

/** one race's */
export class RaceReal {
  /** the race's files, once it's drawing: before there's a context to play in, too @param {Race} race */
  static prepare(race) { if (!REAL.on) return; failed = false; for (const f of ['race', ...groundsOf(race)]) void load(f); }
  /** @param {AudioContext} ac @param {Race} race @param {Desk} D */
  static for(ac, race, D) { return REAL.on ? new RaceReal(ac, race, D) : null; }

  /** @param {AudioContext} ac @param {Race} race @param {Desk} D */
  constructor(ac, race, D) {
    this.ac = ac; this.race = race; this.D = D; this.live = 0; this.gone = false; /** whether it's playing; until then nothing is, and if the files can't be had audio.js has the race */ this.ready = false; this.waited = 0;
    this.grounds = groundsOf(race); this.stadium = !!race.course.track; this.hour = hourOf(race); this.F = this.stadium ? null : fansOf(race); this.noises = this.F ? noisesOf(race, this.F, Math.random) : [];
    /** what plays over and over, to stop at the end @type {AudioBufferSourceNode[]} */ this.loops = [];
    /** @type {AudioNode[]} */ this.outs = [];
    /** @type {Pack[]} */ this.packs = []; /** the rest of the field, further off @type {GainNode | null} */ this.rest = null;
    this.shot = race.t > 0; this.rush = 0.45; this.heat = 0.15; this.tired = 0; this.calm = 0; this.hill = 0; this.breathe = 0; this.bird = 4 + Math.random() * 8; this.pulse = 0.4; this.stood = 0; this.count = 0; this.look = 1; this.loud = 0; this.crush = 0; this.ebb = 0; this.flow = 0;
    this.half = -1; this.foot = 0; this.nth = 0; this.last = -1; this.wet = false; this.raining = false;
    // (made by build)
    const none = /** @type {any} */ (null); /** @type {GainNode} */ this.own = none; /** @type {GainNode} */ this.out = none; /** @type {GainNode} */ this.mid = none; /** @type {GainNode} */ this.far = none; /** @type {GainNode} */ this.bed = none; /** @type {GainNode} */ this.rainG = none; /** @type {BiquadFilterNode} */ this.lungs = none; /** @type {BiquadFilterNode} */ this.dip = none;
    /** @type {Near} */ this.near = none; /** @type {AudioBuffer} */ this.beat = none; /** @type {GainNode} */ this.space = none; /** @type {BiquadFilterNode} */ this.thin = none; this.echo = 0; /** @type {BiquadFilterNode[]} */ this.feet = none; /** @type {{ sd: number, f: BiquadFilterNode, t: GainNode, c: GainNode, h: GainNode }[]} */ this.sides = none;
  }
  gain(/** @type {number} */ v, /** @type {AudioNode} */ to) { const g = this.ac.createGain(); g.gain.value = v; g.connect(to); return g; }
  low(/** @type {number} */ f, /** @type {AudioNode} */ to) { const n = this.ac.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = 0.3; n.connect(to); return n; }
  pan(/** @type {number} */ p, /** @type {AudioNode} */ to) { const n = this.ac.createStereoPanner?.(); if (!n) return this.gain(1, to); n.pan.value = p; n.connect(to); return n; }
  to(/** @type {AudioParam} */ p, /** @type {number} */ v, /** @type {number} */ tc) { p.setTargetAtTime(v, this.ac.currentTime, tc); }
  /** a piece once, through a gain of its own @param {Cut} c @param {number} v @param {AudioNode} to @param {number} [rate] @param {() => void} [over] */
  once(c, v, to, rate = 1, over) {
    if (this.live >= 40 || this.D.quiet() || v < 0.0005) return; // (as many at once as a phone mixes)
    const s = this.ac.createBufferSource(), g = this.gain(v, to); s.buffer = c.b; s.playbackRate.value = rate; s.connect(g); this.live++; s.onended = () => { this.live--; g.disconnect(); over?.(); }; s.start(0, c.at, c.n);
  }
  /** over and over @param {Cut} c @param {AudioNode} to @param {number} [off] */
  loop(c, to, off = 0) { const s = this.ac.createBufferSource(); s.buffer = c.b; s.loop = true; s.loopStart = c.at; s.loopEnd = c.at + c.n; s.connect(to); s.start(0, c.at + (off % c.n)); this.loops.push(s); return s; }
  /** one of them, not the one before @template T @param {T[]} L */
  pick(L) { let i = Math.floor(Math.random() * (L.length - 1)); if (i >= this.last) i++; this.last = i = Math.min(i, L.length - 1); return L[i]; }

  /** the open field, and the heart: asked for at once, so they're there when the files are */
  room() {
    const { ac } = this, buf = (/** @type {Float32Array[]} */ x) => { const b = ac.createBuffer(x.length, x[0].length, ac.sampleRate); x.forEach((c, i) => { b.getChannelData(i).set(c); }); return b; };
    /** (handed over in pieces, each after the last: a browser takes a long one in all at once, and holds the page up) */ this.space = ac.createGain(); this.echo = 0;
    const field = (/** @type {Float32Array[]} */ x, i = 0) => {
      if (this.gone) return; const n = Math.ceil(x[0].length / 5), c = ac.createConvolver(), d = ac.createDelay(1); c.normalize = false; c.buffer = buf(x.map((y) => y.slice(i * n, (i + 1) * n))); d.delayTime.value = (i * n) / ac.sampleRate;
      this.space.connect(d); d.connect(c); c.connect(this.thin); if (++i < 5) setTimeout(() => { field(x, i); }, 40); else this.echo = 1;
    };
    const thin = this.thin = ac.createBiquadFilter(); thin.type = 'highpass'; thin.frequency.value = 350; // (no bass comes back off a field)
    jobs.push({ o: { what: 'heart', rate: ac.sampleRate }, done: (x) => { this.beat = buf(x); } }, { o: { what: 'field', rate: ac.sampleRate }, done: (x) => { field(x); } }); next(this.D.url);
  }
  /** the desk, once the files are in: one place, where what is near goes mostly straight and what is far mostly by way of the field */
  build() {
    const { ac, D } = this, P = /** @type {Record<string, Cut[]>} */ (has('race'));
    const glue = ac.createDynamicsCompressor(); glue.threshold.value = -26; glue.knee.value = 18; glue.ratio.value = 2.2; glue.attack.value = 0.02; glue.release.value = 0.35;
    this.own = this.gain(0, D.to); glue.connect(this.own); this.outs.push(this.own, glue); this.to(this.own.gain, 1, 0.15);
    const out = this.out = this.gain(MIX.all, glue), space = this.space; this.thin.connect(this.gain(MIX.wet, out));
    const bus = (/** @type {number} */ dry, /** @type {number} */ wet) => { const g = this.gain(1, this.gain(dry, out)); g.connect(this.gain(wet, space)); return g; };
    const close = bus(1, 0.7), mid = this.mid = bus(1, 0.9), far = this.far = bus(0.9, 1.3); this.bed = this.gain(1, out);
    if (!this.race.course.indoor) for (const [p, o] of [[-0.75, 0], [0.75, 9.3]]) { this.loop(P.air[0], this.pan(p, this.gain(MIX.air, this.bed)), o); this.loop(P.wind[0], this.pan(p, this.gain(MIX.wind * clamp(this.race.wind.speed / 4, 0.3, 2), this.bed)), o * 0.4); }
    this.rainG = this.gain(0, this.bed);
    this.near = new Near(/** @type {any} */ ({ ac, strip: (/** @type {AudioNode} */ to) => this.strip(to), place: this.place }), this.low(5200, mid), { n: 3, reach: 9, vol: MIX.near });
    this.feet = [2600, 3300, 2900, 3700].map((f) => this.low(f, close)); this.lungs = this.low(3200, mid);
    // the crowd: each side's talk, cheering and clapping. (A dip in the middle of it, where a tune is: music comes through it, not over it)
    const dip = this.dip = ac.createBiquadFilter(); dip.type = 'peaking'; dip.frequency.value = 1100; dip.Q.value = 0.5; dip.gain.value = D.music() ? -5 : 0; dip.connect(far);
    this.sides = [-1, 1].map((sd, i) => { const f = this.low(6000, this.pan(sd * 0.7, dip)), t = this.gain(0, f), c = this.gain(0, f), h = this.gain(0, f); this.loop(P.murmur[i], t); this.loop(P.cheer[i], c, i * 3); this.loop(P.claps[0], h, i * 4.7); return { sd, f, t, c, h }; });
    this.ready = true; this.look = 0; // (the feet are for another frame)
  }
  strip(/** @type {AudioNode} */ to) { const g = this.ac.createGain(), f = this.low(16000, this.pan(0, to)); g.gain.value = 0; g.connect(f); return { g, f, who: null, half: 0, n: 0, back: false, near: false, at: [0, 0, 16000] }; }
  /** @param {import('./raceNear.js').Strip} s @param {number} v @param {number} _pan @param {number} cut @param {boolean} now */
  place(s, v, _pan, cut, now) {
    const t = /** @type {any} */ (this).ac.currentTime, L = s.at;
    if (now || Math.abs(v - L[0]) > 0.04 * L[0]) s.g.gain.setTargetAtTime(L[0] = v, t, now ? 0.01 : 0.07);
    if (now || Math.abs(cut - L[2]) > 0.05 * L[2]) s.f.frequency.setTargetAtTime(L[2] = cut, t, now ? 0.01 : 0.07);
  }

  /** a ground's feet, asked for when it's coming: two loops of different lengths to each, so together they are long in repeating @param {string} k */
  pack(k) {
    const runs = (/** @type {string} */ f) => (cutsOf(f, 'run') ?? []).map((c) => c.b.getChannelData(0).slice(Math.round(c.at * c.b.sampleRate), Math.round((c.at + c.n) * c.b.sampleRate))), T = [...(cutsOf(k, 'run') ? runs(k) : runs('dirt')), ...(k === 'grass' ? [] : runs('grass'))];
    /** @type {Pack} */ const p = { k, g: [], src: [], want: 0, still: 0 }; this.packs.push(p); if (!T.length) return p;
    const from = /** @type {Cut[]} */ (cutsOf('grass', 'run'))[0].b.sampleRate, L = [[2, 5000], [4, 4500], [6, 4200]]; if (!this.rest) L.push([28, 1800]);
    jobs.push({ o: { what: 'runs', runs: T, rate: from }, done: () => {} });
    L.forEach(([N, f], i) => {
      const g = this.gain(0, this.low(k === 'paved' ? Math.min(f, 3400) : f, this.mid)), h = this.gain(0.71, g); if (i < 3) p.g[i] = g; else this.rest = g;
      [9.7 + i, 13.3 + i * 1.7].forEach((secs, j) => {
        jobs.push({ o: { runs: T.map((_, q) => (q + i * 2 + j) % T.length), from, rate: i < 3 ? 22050 : 16000, n: N / 2, secs, seed: Math.floor(Math.random() * 1e9) }, done: (x) => {
          if (this.gone || p.still < 0) return; const b = this.ac.createBuffer(2, x[0].length, i < 3 ? 22050 : 16000); b.getChannelData(0).set(x[0]); b.getChannelData(1).set(x[1]);
          const s = this.loop({ b, at: 0, n: b.duration }, h, i * 3); if (i < 3) p.src.push(s);
        } });
      });
    });
    next(this.D.url); return p;
  }

  /** the gun, if it's this one's to play */
  gun() { const c = cutsOf('race', 'gun')?.[0]; if (!this.ready || !c) return false; this.once(c, MIX.gun * 0.9, this.D.ev); return true; }

  /** @param {{ race: Race, focus: Runner, speed: number, dt: number }} u @returns {boolean} whether the race's sound is this one's: false, and audio.js plays its own */
  frame({ race, focus: f, speed, dt }) {
    if (!this.ready) {
      if (this.D.quiet()) return true; // (muted: nothing fetched, till it's wanted)
      if (!this.space) { this.room(); return !failed; }
      if (this.echo && has('race') && this.grounds.every(has)) this.build();
      else { if (failed) return false; if (!files.size) RaceReal.prepare(race); this.waited += dt; return this.waited < 12; } // (quiet till they're in, rather than one sound and then another)
    }
    const s = f.s, going = race.t > 0, M = MIX, P = /** @type {Record<string, Cut[]>} */ (has('race')), rnd = Math.random, tr = race.track, i = tr.idx(clamp(s, 0, race.D)), slow = speed < 3; this.rush = speed >= 4 ? 0.16 : 0.45; // (sped up, a crowd is by you before a slow change of loudness has got anywhere)
    if (!this.shot && going) { this.shot = true; this.heat = 1; }
    // before the gun: a heart, slow and low while they wait on the line, faster and harder at the count, and the crowd sinking away under
    // it. The gun cuts it off
    let tense = 0;
    if (!this.shot) {
      const sheet = !!document.querySelector('.sheetc'); if (!sheet) this.stood += dt; // (reading the start sheet isn't standing on the line)
      if (this.count || document.querySelector('.countdown')) this.count += dt; tense = clamp(0.5 * clamp(this.stood / 12, 0, 1) + this.count * 0.35, 0, 1);
      const v = this.count ? 1 : sheet ? 0 : clamp((50 - this.stood) / 10, 0, 1); // (not for as long as someone leaves it there)
      if ((this.pulse -= dt) <= 0) { this.pulse = 1.02 - 0.42 * tense; if (v > 0) this.once({ b: this.beat, at: 0, n: this.beat.duration }, M.heart * (0.45 + 0.75 * tense) * v, this.out, 1 + 0.06 * tense); }
    }
    // your own feet: soft, low, enough to know the ground, and on a border sometimes one side of it, sometimes the other
    const h = Math.floor(f.phase / Math.PI);
    if (h !== this.half && this.half >= 0 && going && slow && f.v > 0.5) { const T = cutsOf(under(race, s + rnd() * 8 - 4), 'feet') ?? cutsOf('grass', 'feet'); if (T) this.once(T[this.foot = (this.foot + 1 + Number(rnd() < 0.06)) % T.length], M.own * (0.6 + 0.07 * f.v) * (0.82 + rnd() * 0.36) * (h & 1 ? 1 : 0.9), this.feet[this.nth = (this.nth + 1) & 3], 0.94 + rnd() * 0.1); }
    this.half = h;
    // a cowbell for a few seconds as you come by it, or a bullhorn, once: from where they're standing
    for (const q of this.noises) { const ds = q.m - s; if (ds > 28 || ds < -5 || (q.next -= dt) > 0 || !going || !slow || f.done || (q.horn && ds > 16)) continue; const c = q.horn ? P.horn[Math.floor(rnd() * P.horn.length)] : this.pick(P.bell); q.next = q.horn ? 1e9 : c.n * 0.93; this.noise(q, c, s, f.v * speed); }
    if (going) this.near.frame(race, f, dt, speed, (r, c) => { const T = cutsOf(under(race, r.s), 'feet'); if (T) this.once(this.pick(T), 1, c.g, 0.9 + rnd() * 0.18); if (c.back && c.near && c.n % 5 === 0) this.once(this.pick(P.pant), M.breath / 0.3, c.g, 0.95 + ((r.idx * 13) % 11) / 100); });
    // your breath: where it hurts (nearly out of reserve, over the top of a big climb, the last 400), and once you're into the race wherever
    // there's nobody much to hear over it: in the woods, out at the back of the course. There it comes forward, a spell of it and then a
    // rest; the crowd takes it back
    this.calm += (clamp(1.2 - this.loud / 0.5, 0, 1) - this.calm) * Math.min(1, dt / 1.5); const out = clamp((s / race.D - 0.12) / 0.15, 0, 1) * this.calm * clamp(0.45 + Math.sin(s / 28), 0, 1);
    const sdt = dt * speed, gr = tr.grade[i], toGo = race.D - s; this.hill = Math.max(0, this.hill + (gr > 0.025 ? f.v * gr * sdt : -this.hill * Math.min(1, sdt / 9)));
    const want = !going ? 0 : f.done ? 0.9 * Math.exp(-(race.t - (f.time ?? race.t)) / 9) : Math.max(clamp((0.2 - f.w / f.ph.dprime) / 0.15, 0, 1), clamp((this.hill - 7) / 8, 0, 1), 0.75 * out, 0.85 * clamp((400 - toGo) / 160, 0, 1));
    this.tired += (want - this.tired) * Math.min(1, sdt / 2.2);
    if (going && this.tired > 0.12 && (this.breathe -= dt) <= 0 && slow) { const b = this.pick(P.hard), q = 1.06 + rnd() * 0.06; this.breathe = (b.n / q) * (0.86 + 0.25 * (1 - this.tired)); this.once(b, M.hard * this.tired ** 1.2 * (0.8 + 2 * this.calm) * (0.85 + rnd() * 0.3), this.lungs, q); }
    // a bird now and then: in the woods or out where it's quiet, most of all early; none at night, in the rain, on a track or by a crowd
    if (going && (this.bird -= dt) <= 0) {
      const t = under(race, s), woods = t === 'woods', fits = slow && this.hour !== 'night' && !this.wet && !this.stadium && t !== 'track' && !race.course.indoor && this.loud < 0.04 && (woods || this.crush < 6), often = this.hour === 'morning' ? 1 : this.hour === 'evening' ? 1.6 : 2.2;
      if (!fits) this.bird = 4; else { this.bird = (woods ? 14 + rnd() * 18 : 24 + rnd() * 30) * often; this.once(P.birds[Math.floor(rnd() * 3)], M.birds * (0.5 + rnd() * 0.5), this.pan(rnd() * 1.6 - 0.8, this.far), 0.96 + rnd() * 0.08); }
    }
    if ((this.look += dt) >= 0.1) { const el = this.look; this.look = 0; this.slow(race, f, speed, el, tense); }
    return true;
  }
  /** one of those, going by as it plays: near it's loud and over to its side, off it's soft and ahead or behind @param {Noise} q @param {Cut} c @param {number} s where it's heard from @param {number} v and how fast that goes by */
  noise(q, c, s, v) {
    const t = this.ac.currentTime, g = this.gain(0, this.far), n = this.pan(0, g), p = /** @type {StereoPannerNode} */ (n).pan;
    for (let k = 0; k <= 6; k++) {
      const d = q.m - s - (v * c.n * k) / 6, l = (q.horn ? MIX.horn : MIX.bell) / (1 + (Math.hypot(d, 4) / 16) ** 1.4), x = (q.sd * 4.5) / Math.hypot(5, d * 0.6), at = t + (c.n * k) / 6;
      if (k) { g.gain.linearRampToValueAtTime(l, at); p?.linearRampToValueAtTime(x, at); } else { g.gain.setValueAtTime(l, t); p?.setValueAtTime(x, t); }
    }
    this.once(c, 1, n, 1, () => { n.disconnect(); g.disconnect(); });
  }
  /** ten times a second: the field's feet, the crowd, the rain @param {Race} race @param {Runner} f @param {number} speed @param {number} el @param {number} tense */
  slow(race, f, speed, el, tense) {
    const s = f.s, going = race.t > 0, M = MIX, rnd = Math.random, toGo = race.D - s;
    // whose feet are wanted: the ground here and the one coming; one long past is let go
    for (const k of new Set([under(race, s), under(race, s + 40), under(race, s + 40 + 8 * speed), under(race, Math.max(0, s - 25))])) if (!this.packs.some((p) => p.k === k)) { this.pack(k); break; } // (one a time)
    // (it comes and goes, as they bunch and string out)
    if (rnd() < 0.05) this.flow = rnd() * 2 - 1; this.ebb += (this.flow - this.ebb) * 0.07;
    let all = 0, rest = 0; for (const p of this.packs) p.want = 0;
    if (going) for (const r of race.runners) { if (r === f || r.v < 0.4) continue; const ds = r.s - s; if (ds > 60 || ds < -40) continue; const k = under(race, r.s), q = ds / (ds > 0 ? 11 : 8), e = Math.min(1.2, r.v / 5) / (1 + q * q); all += e; for (const p of this.packs) if (p.k === k) { p.want += e; break; } }
    // (sped up, your own steps aren't played one by one: they're among these)
    if (going && speed >= 3 && !f.done && f.v > 0.5) { const p = this.packs.find((x) => x.k === under(race, s)); if (p) p.want += 1.4; }
    for (const p of this.packs) {
      const e = p.want, v = (Math.min(e, 60) / 30) ** 0.35 * Math.max(0.8, speed ** -0.08) * 10 ** (this.ebb * 0.15), a = clamp((e - 1.5) / 6, 0, 1), b = clamp((e - 9) / 16, 0, 1); rest = Math.max(rest, 0.4 * b * v);
      if (p.g.length) { this.to(p.g[0].gain, M.thin * 1.5 * (1 - a) * v, this.rush); this.to(p.g[1].gain, M.many * Math.sqrt(a) * (1 - b) * v, this.rush); this.to(p.g[2].gain, M.many * Math.sqrt(b) * v, this.rush); }
      p.still = e > 0 || !going ? 0 : p.still + el; if (p.src.length && rnd() < 0.08) this.to(p.src[Math.floor(rnd() * p.src.length)].playbackRate, 0.95 + rnd() * 0.1, 1.2);
      if (p.still > 20 && this.packs.length > 2 && under(race, s) !== p.k) { p.still = -1; for (const x of p.src) { x.stop(); this.loops.splice(this.loops.indexOf(x), 1); } for (const g of p.g) g.disconnect(); }
    }
    this.packs = this.packs.filter((p) => p.still >= 0); if (this.rest) this.to(this.rest.gain, M.many * rest, this.rush); this.crush = all;
    // the crowd, as near as the people there are: a few are nearly nothing, three deep on the run-in is a wall of it, not three times as loud
    let duel = false; for (const r of race.runners) if (r !== f && !r.done && Math.abs(r.s - s) < 1.5) { duel = true; break; }
    this.heat += (clamp(0.2 + (toGo < 400 ? 0.55 * (1 - toGo / 400) + 0.15 : 0) + (duel ? 0.1 : 0) + (f.done ? 0.4 * Math.exp(-(race.t - (f.time ?? race.t)) / 30) - 0.1 : 0), 0, 1) - this.heat) * clamp(el / (race.t < 25 ? 6 : 0.8), 0, 1);
    const t = this.ac.currentTime, hush = going ? 1 : 0.55 * (1 - tense) ** 1.5 + 0.02, heat = this.heat, sit = this.F ? 0 : 5 * this.D.dens(s); this.loud = 0; // (it sinks away for the gun)
    const wide = Math.max(1, speed / 3); // (sped up, people are heard from farther off, or they'd be a blip as you go by)
    for (const q of this.sides) {
      let e = sit; const F = this.F; if (F) for (let m = Math.max(0, Math.floor(s - 40 * wide)); m < s + 90 * wide && m < F.length; m++) for (const [sd, row] of F[m]) if (sd === q.sd) e += 1 / (1 + ((m - s) ** 2 / wide ** 2 + (3 + row) ** 2) / 60) ** 1.5 / wide ** 0.8;
      let v = (e / 6) ** 1.35; v /= 1 + 0.7 * v; q.f.frequency.setTargetAtTime(2200 + 5000 * clamp(e / 6, 0, 1), t, 0.5); this.loud += v * heat;
      this.to(q.t.gain, M.talk * (0.012 + v) * hush, this.rush); this.to(q.c.gain, going ? M.cheer * v * (0.1 + 0.78 * heat) : 0, this.rush); this.to(q.h.gain, going ? M.claps * v * (0.25 + heat) : 0, this.rush);
    }
    this.to(this.dip.gain, this.D.music() ? -5 : 0, 1);
    const wet = this.D.rain() * 2; // (0.5: rain, a quarter: drizzle)
    if (wet > 0.05 && !this.wet) { this.wet = true; void load('rain'); }
    const R = this.wet && cutsOf('rain', 'rain'); if (R && !this.raining) { this.raining = true; for (const [p, o] of [[-0.75, 0], [0.75, 9.3]]) { this.loop(R[0], this.pan(p, this.rainG), o); this.loop(R[1], this.pan(-p * 0.6, this.gain(0.35, this.rainG)), o + 2); } }
    if (this.raining) this.to(this.rainG.gain, M.rain * Math.min(1.2, wet), 1); if (wet <= 0.05) this.wet = false;
  }
  /** the race is over: fade it, and let it all go @param {boolean} now */
  end(now) {
    this.gone = true; for (const j of jobs.splice(making ? 1 : 0)) void j; const t = this.ac.currentTime, off = () => { for (const n of this.outs) try { n.disconnect(); } catch { /* ignore */ } };
    if (!this.ready || now || this.ac.state === 'suspended') { for (const x of this.loops) try { x.stop(); } catch { /* ignore */ } off(); return; }
    this.to(this.own.gain, 0, 0.25); for (const x of this.loops) x.stop(t + 1.5); setTimeout(off, 1700);
  }
}
