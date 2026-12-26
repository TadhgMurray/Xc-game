// The race's sounds played from samples (raceSamples.js), in place of what audio.js makes on the spot. Each is on or off by itself, and
// with one off, or its samples not made yet, audio.js's own is heard. They follow what's on the screen: who is near and on which
// side, where the people by the course stand, the count to the gun.
import { clamp } from './util.js';
import { H1 } from './render/sideView.js';
import { crowdBy } from './render/sceneryShared.js';
import { Kit, Near } from './soundKit.js';
import { RATE, samplesOf } from './raceSamples.js';

/** @typedef {import('./sim/race.js').Race} Race */
/** @typedef {Race['runners'][number]} Runner */
/** @typedef {{ race: Race, focus: Runner, P: Runner | null | undefined, speed: number, dt: number, side: boolean, far: number }} Now this
 * frame; side: seen from the side; far: how much quieter for it */
/** @typedef {{ bus: AudioNode, amb: AudioNode, ev: AudioNode, srcs: AudioBufferSourceNode[], murmur: () => AudioBuffer | null, quiet: () => boolean, url: () => URL }} Desk */

/** which are on */
export const ON = {
  // the gun as it is in the open, a hush before it, the whole field's feet and the crowd after it
  start: false,

  // the runners around you, each where they are, their breath too when they come up from behind
  pack: false,

  // the people by the course, each heard from where they stand
  crowd: false,

  // your own feet, each surface told from the next on a phone's speaker too
  ground: false,
};
/** the starter's whistle at the count of three */
const WHISTLE = true;

// --- the samples: made once, on a worker, and kept from race to race -----------------------------
/** as they come from the worker, before there's a context to play them in (a first race has none until it's tapped); null: on its way
 * @type {Map<string, Float32Array[][] | null>} */
const raw = new Map();
/** @type {Map<string, AudioBuffer[]>} */
const made = new Map();
/** have these made, in this order @param {string[]} names @param {() => URL} url */
function ask(names, url) {
  const L = names.filter((n) => !made.has(n) && !raw.has(n)); if (!L.length) return;
  for (const n of L) raw.set(n, null);
  // (with no worker, on the page, one at a time between frames)
  const here = () => { const n = L.find((x) => raw.get(x) === null); if (!n) return; try { raw.set(n, samplesOf(n)); } catch { return; } setTimeout(here, 50); };
  try {
    const u = url(); u.hash = L.join(',');
    const w = new Worker(u, { type: 'module' });
    w.onmessage = (e) => { if (e.data) raw.set(e.data[0], e.data[1]); else w.terminate(); };
    w.onerror = () => { w.terminate(); here(); };
  } catch { setTimeout(here, 50); }
}
/** put the next one that's come where it can be played: one a frame, a few megabytes in all @param {AudioContext} ac */
function unpack(ac) {
  for (const [n, xs] of raw) if (xs) {
    raw.delete(n); made.set(n, xs.map((x) => { const b = ac.createBuffer(x.length, x[0].length, RATE); x.forEach((c, i) => b.getChannelData(i).set(c)); return b; })); return;
  }
}
/** nothing on its way or waiting (tools/sound/rec.cjs, tests) */
export const settled = () => raw.size === 0;
const has = (/** @type {string} */ n) => made.get(n) ?? null;
const one = (/** @type {AudioBuffer[]} */ L) => L[Math.floor(Math.random() * L.length)];

/** the surface at s, as the picture and the pace have it: mud where it's churned @param {Race} race @param {number} s */
function under(race, s) {
  const tr = race.track, i = tr.idx(clamp(s, 0, race.D)), t = String(tr.terr[i] ?? 'grass');
  return t !== 'paved' && t !== 'track' && t !== 'sand' && (t === 'mud' || tr.mudness[i] > 0.6) ? 'mud' : t;
}
/** the people by the course where the camera behind has them (render/chase.js fanNew, render/chaseScenery.js crowdAt): the side and the
 * row, by the meter @param {Race} race @returns {[number, number][][]} */
export function fansOf(race) {
  const tr = race.track, D = race.D, th = race.course.theme, c = th.crowd; /** @type {[number, number][][]} */ const F = [];
  for (let m = 0; m < D + 25; m++) {
    const i = tr.idx(clamp(m, 0, D - 1)), woods = tr.terr[i] === 'woods', steep = tr.grade[i] > 0.04; const at = /** @type {[number, number][]} */ ([]); F.push(at);
    if (tr.terr[i] === 'track') continue;
    if (H1(m, 21) < c * 0.24 * (m < 150 || D - m < 350 ? 3 : 1) * (steep ? 2.2 : 1) * (woods ? 0.35 : 1) * crowdBy(th, tr.lapPos(m))) at.push([H1(m, 31) < 0.5 ? -1 : 1, 0]);
    const fin = D - m < 320; if (woods || !(m < 140 || fin || steep)) continue;
    for (let r = 1; r < (fin ? 3 + Number(D - m < 150) : 2); r++) { const k = m * 5 + r; if (H1(k, 721) <= c * (fin ? 0.45 : 0.19)) at.push([H1(k, 723) < 0.5 ? -1 : 1, r]); }
  }
  return F;
}

const kindsOf = (/** @type {Race} */ race) => { const K = new Set(Array.from(race.track.terr, String)); if (race.track.mudness.some((/** @type {number} */ m) => m > 0.6)) K.add('mud'); return [...K]; };

/** one race's */
export class RaceSounds {
  /** what's on for this race, or null if nothing is @param {AudioContext} ac @param {Race} race @param {Desk} D */
  static for(ac, race, D) { return ON.start || ON.pack || ON.crowd || ON.ground ? new RaceSounds(ac, race, D) : null; }
  /** have the samples made for a race, what's wanted soonest first: before there's a context too, while the start sheet's up
   * @param {Race} race @param {() => URL} url */
  static prepare(race, url) {
    const feet = kindsOf(race).map((k) => `feet:${k}`), herds = kindsOf(race).map((k) => `herd:${k}`), crowd = ON.crowd && !race.course.track;
    ask([...(ON.start ? ['shot', ...(WHISTLE ? ['blast'] : [])] : []), ...(ON.start || ON.pack || ON.ground ? feet : []), ...(ON.start || ON.pack ? [...herds, 'breaths'] : []),
      ...(ON.start || crowd ? ['cheers', 'hands', 'bells'] : []), ...(crowd ? ['shouts', 'claps'] : [])], url);
  }
  /** @param {AudioContext} ac @param {Race} race @param {Desk} D */
  constructor(ac, race, D) {
    this.ac = ac; this.race = race; this.D = D; this.kit = new Kit(ac, { quiet: D.quiet });
    // (the crowd's people are by a cross country course: a stadium's are in its stands, and audio.js has those)
    this.on = { ...ON, crowd: ON.crowd && !race.course.track };
    this.kinds = kindsOf(race); this.asked = false;
    const feet = this.kinds.map((k) => `feet:${k}`), herds = this.kinds.map((k) => `herd:${k}`);
    /** what each needs @type {Record<string, string[]>} */
    this.need = { start: ['shot', 'cheers', 'hands', 'bells', ...feet, ...herds, 'breaths'], pack: [...feet, 'breaths', ...herds], crowd: ['shouts', 'claps', 'bells', 'cheers', 'hands'], ground: feet };
    this.main = this.gain(1, D.bus); this.own = this.gain(0.45, D.amb); this.near = new Near(this.kit, this.main, { vol: 0.5 });
    /** how much of audio.js's own crowd is heard, and how hushed all of it is */ this.crowd = 1; this.hush = 1;
    /** whether the runners round you are played here this frame */ this.pack = false;
    this.look = 0; this.counted = 0; this.blown = false; this.gone = race.t > 0; this.t = 9; this.foot = 0; this.nth = 0;
    this.steps = [0, 1, 2, 3].map(() => this.gain(0, this.own)); this.by = new Float64Array(this.kinds.length);
    /** @type {{ k: string, g: GainNode, v: number }[] | null} */ this.herds = null;
    /** @type {ReturnType<RaceSounds['stand']> | null} */ this.people = null;
  }
  gain(/** @type {number} */ v, /** @type {AudioNode} */ to) { const g = this.ac.createGain(); g.gain.value = v; g.connect(to); return g; }
  ready(/** @type {string} */ what) { return this.need[what].every(has); }
  /** a sample around and round, stopped with the race's own @param {AudioBuffer} b @param {AudioNode} to @param {number} [off] */
  loop(b, to, off = 0) { const s = this.ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(this.ac.currentTime, off); this.D.srcs.push(s); return s; }
  /** @param {AudioParam} p @param {number} v @param {number} tc @param {number} [at] */
  to(p, v, tc, at = 0) { p.setTargetAtTime(v, this.ac.currentTime + at, tc); }

  /** the gun: whether it's been fired here */
  gun() {
    const shot = this.on.start && has('shot'), crowd = clamp(this.race.course.theme.crowd / 1.2, 0.3, 1); if (!shot) return false;
    const g = this.gain(3, this.D.ev), s = this.kit.play(shot[0], g); if (s) s.addEventListener('ended', () => g.disconnect());
    const roar = has('cheers'), hands = has('hands'), bells = has('bells'); if (!roar || !hands || !bells) return true;
    // the crowd lets go: half a second behind it, up for a few seconds, then back to what it was
    const r = this.gain(0, this.main), c = this.gain(0, this.main); for (const s of [this.loop(roar[0], r), this.loop(hands[0], c)]) s.stop(this.ac.currentTime + 16);
    this.to(r.gain, 0.75 * crowd, 0.45, 0.55); this.to(r.gain, 0, 1.8, 4.5); this.to(c.gain, 0.35 * crowd, 0.5, 0.9); this.to(c.gain, 0, 2, 5);
    if (!this.race.course.track) for (const k of [0, 1]) { const q = this.kit.strip(this.main); this.kit.place(q, 0.35 * crowd, k ? 0.75 : -0.7, 7000, true); for (let j = 0; j < 3; j++) this.kit.play(bells[(k * 2 + j) % bells.length], q.g, 1 + k * 0.08, this.ac.currentTime + 0.5 + k * 0.6 + j * 2.1); }
    return true;
  }
  /** a foot of the runner we follow: whether it's been played here @param {number} vol */
  step(vol, /** @type {Runner} */ f) {
    const k = under(this.race, f.s), i = this.race.track.idx(clamp(f.s, 0, this.race.D)), ob = this.race.track.obst[i], L = this.on.ground && !(ob > 1.15 && ob < 1.3) && has(`feet:${k}`); if (!L) return false;
    // (left and right a hair apart, no two the same; harder the faster they go)
    this.foot ^= 1; const g = this.kit, b = L[(this.foot ? 4 : 0) + Math.floor(Math.random() * 4)], v = vol * (0.75 + 0.06 * f.v) * (0.88 + Math.random() * 0.24) * 0.9 * (TRIM[k] ?? 1);
    const q = this.steps[this.nth = (this.nth + 1) & 3]; q.gain.value = v; g.play(b, q, 0.95 + Math.random() * 0.1);
    return true;
  }
  /** @param {Now} u */
  frame(u) {
    const { race, on } = this, { focus: f, dt, speed } = u;
    this.t += dt; if (!this.asked && !this.D.quiet()) { this.asked = true; RaceSounds.prepare(race, this.D.url); } // (not for someone with the sound off)
    unpack(this.ac);
    if (!this.gone) this.before(dt);
    // the runners near you; at the start the draft of it alone has them too, while they're all in one bunch
    const early = on.start && race.t > 0 && race.t < 35 && this.ready('start');
    this.pack = race.t > 0 && (early || (on.pack && this.ready('pack')));
    this.near.side = u.side; this.near.vol = 0.5 * u.far * (on.pack ? 1 : 0.8);
    if (this.pack) this.near.frame(race, f, dt, speed, (r, s) => {
      const L = has(`feet:${under(race, r.s)}`) ?? has(`feet:${this.kinds[0]}`), h = has('breaths'); if (L) this.kit.play(one(L), s.g, 0.92 + ((r.idx * 37) % 17) / 100);
      if (h && s.near && s.back && s.n % 4 === 0) this.kit.play(h[r.idx % h.length], s.g, 0.95 + ((r.idx * 13) % 11) / 100);
    }); else this.near.hush();
    if (on.crowd && this.ready('crowd') && this.D.murmur()) (this.people ??= this.stand()).frame(u);
    if (this.t < (speed < 3 ? 0.2 : 0.5)) return; this.t = 0;
    // (loud off the line, down over fifteen seconds to what it is for the rest of the race)
    const rest = on.pack ? 0.4 : 0; if (this.pack || this.herds) this.roll(f, (this.pack ? u.far : 0) * (rest + (early ? (1.15 - rest) * (1 - clamp((race.t - 20) / 15, 0, 1)) : 0)));
  }
  /** before the gun: at the count on the screen (the race's own or the online one) the whistle, and the crowd goes quiet @param {number} dt */
  before(dt) {
    if (this.race.t > 0) { this.gone = true; this.hush = 1; return; }
    if (!this.on.start || (this.look += dt) < 0.1 || typeof document === 'undefined') return;
    this.look = 0; const on = !!document.querySelector('.countdown'), b = has('blast'); this.hush = on ? 0.12 : 1; this.counted = on ? this.counted + 0.1 : 0;
    // (not once the count's half gone: it would run into the gun)
    if (!on) this.blown = false; else if (WHISTLE && b && !this.blown && this.counted < 0.9) { this.blown = true; const g = this.gain(0.35, this.main), s = this.kit.play(b[0], g); if (s) s.addEventListener('ended', () => g.disconnect()); }
  }
  /** all the feet you can't pick out: as many as are near, as fast as they're going @param {Runner} f @param {number} vol */
  roll(f, vol) {
    const { race, kinds } = this, H = (this.herds ??= kinds.map((k) => { const g = this.gain(0, this.main); this.loop(/** @type {AudioBuffer[]} */ (has(`herd:${k}`))[0], g); return { k, g, v: 0 }; })), { by } = this; by.fill(0);
    if (vol > 0) for (const r of race.runners) { const ds = r.s - f.s; if (r.v < 0.4 || r.done || ds > 90 || ds < -60) continue; const q = ds / (ds > 0 ? 16 : 11), i = kinds.indexOf(under(race, r.s)); by[i < 0 ? 0 : i] += Math.min(1.2, r.v / 5) / (1 + q * q); }
    // (as loud as the square root of how many: twice the feet is 3 dB)
    H.forEach((h, i) => { const v = vol * Math.sqrt(Math.max(0, by[i] - 5) / 140); if (Math.abs(v - h.v) > 0.03 * h.v) this.to(h.g.gain, h.v = v, 0.25); });
  }
  /** the crowd where it stands: the talk and the cheering on each side as loud as the people there are near, and one here and there who
   * shouts, claps or rings as you go by */
  stand() {
    const { ac, kit, race } = this, tr = race.track, F = fansOf(race), all = this.gain(0, this.main), S = Array.from({ length: 7 }, () => ({ strip: kit.strip(all), busy: 0, vol: 0, m: 0, side: 0, row: 0 }));
    const get = (/** @type {string} */ n) => /** @type {AudioBuffer[]} */ (has(n)), bank = { shout: get('shouts'), clap: get('claps'), bell: get('bells') }, LOUD = { shout: 1.9, clap: 1.3, bell: 1 };
    // (one half of the cheering to each side: split as it plays, not copied)
    const [cheers, hands] = ['cheers', 'hands'].map((n) => { const x = ac.createChannelSplitter(2); this.loop(get(n)[0], x); return x; });
    const sides = [-1, 1].map((sd, k) => {
      const p = ac.createStereoPanner?.(), at = p ?? all; if (p) { p.pan.value = sd * 0.8; p.connect(all); }
      const m = this.gain(0, at), r = this.gain(0, at), c = this.gain(0, at); this.loop(/** @type {AudioBuffer} */ (this.D.murmur()), m, k * 1.9); cheers.connect(r, k); hands.connect(c, k); return { sd, m, r, c };
    });
    let tick = 1, wait = 0, heat = 0, share = -1, quiet = 0, from = -1;
    const put = (/** @type {typeof S[number]} */ x, /** @type {Now} */ u, /** @type {boolean} */ now) => {
      const { focus: f } = u, ds = x.m + 0.5 - f.s, dl = x.side * (tr.width[tr.idx(clamp(x.m, 0, race.D))] / 2 + 1.5 + x.row * 0.8) - f.l, d = Math.hypot(ds, dl);
      kit.place(x.strip, (x.vol * 1.5) / (1 + (d / 5.5) ** 1.5), u.side ? (ds / Math.hypot(ds, 6)) * 0.9 : clamp(dl / Math.hypot(dl, ds * 0.8), -1, 1) * 0.95, ds < -1 && !u.side ? 5500 / (1 - ds / 14) : 14000 / (1 + d / 20), now);
    };
    const frame = (/** @type {Now} */ u) => {
      const { focus: f, dt, speed } = u, s = f.s, toGo = race.D - s, now = ac.currentTime;
      if ((wait -= dt) <= 0 && speed < 3) for (let m = Math.max(from, Math.floor(s) + 4); m < s + 13; m++) {
        from = m; const L = F[m]; if (!L?.length) continue; const pick = Math.floor(H1(m, 908) * L.length), h = H1(m * 8 + pick, 905), loud = 0.32 + heat * 0.5; from = m + 1; if (h > loud) continue;
        const x = S.find((c) => c.busy <= now); if (!x) break;
        const kind = /** @type {const} */ (['shout', 'clap', 'bell'])[Number(h >= loud * 0.5) + Number(h >= loud * 0.8)], b = bank[kind][Math.floor(H1(m, 906) * bank[kind].length)], rate = 0.93 + H1(m, 907) * 0.16;
        [x.side, x.row] = L[pick]; x.m = m; x.vol = LOUD[kind]; x.busy = now + b.duration / rate; put(x, u, true); kit.play(b, x.strip.g, rate); wait = 0.16; break;
      }
      if ((tick += dt) < (speed < 3 ? 0.1 : 0.4)) return; const el = Math.min(tick, 0.5); tick = 0;
      if (from > s + 40) from = -1; // (whoever we follow has changed)
      for (const x of S) if (x.busy > now) put(x, u, false);
      // how worked up they are: the run-in, a kick, a runner right beside you
      let duel = false; for (const r of race.runners) if (r !== f && !r.done && Math.abs(r.s - s) < 1.5) { duel = true; break; }
      const want = f.done ? 0.7 * clamp(1 - (race.t - (f.time ?? race.t)) / 14, 0, 1) + 0.2 : clamp(0.16 + (toGo < 400 ? 0.55 * (1 - toGo / 400) + 0.15 : 0) + (duel ? 0.12 : 0) + (u.P?.ctrl?.surge && toGo < 900 ? 0.15 : 0), 0, 1);
      heat += (want - heat) * clamp(el / 0.8, 0, 1);
      // (where a cross country race is on a running track its people aren't placed one by one: audio.js's crowd there,
      // and past the line as it is at the line)
      const mine = tr.terr[tr.idx(clamp(s, 0, race.D - 5))] === 'track' ? 0 : 1; if (mine !== share || quiet !== this.hush) { this.to(all.gain, mine * this.hush, share < 0 ? 0.1 : 0.35); share = mine; quiet = this.hush; } this.crowd = 1 - mine;
      for (const q of sides) {
        let e = 0; for (let m = Math.max(0, Math.floor(s) - 30); m < s + 70 && m < F.length; m++) for (const [side, row] of F[m]) if (side === q.sd) e += 1 / (1 + ((m - s) ** 2 + (3 + row) ** 2) / 90);
        const v = (e / 12) ** 0.75; this.to(q.m.gain, 0.34 * v, 0.35); this.to(q.r.gain, v * (0.07 + 0.8 * heat ** 1.3), 0.3); this.to(q.c.gain, v * (0.08 + 0.5 * heat), 0.35);
      }
    };
    return { frame };
  }
}
/** a surface whose steps come out louder than the rest, brought down @type {Record<string, number | undefined>} */
const TRIM = { gravel: 0.72, woods: 0.85, track: 0.9 };
