// The race out of recordings (tools/sound/real/, all public domain): one place you're standing in, not one effect after another. The air
// and far birds are always there; the feet around you are one sound that thickens and thins; everything goes through the same
// open space, and what is further is duller. Not in the game: rec.cjs --lab real.
import { Kit, Near } from '../../js/soundKit.js';
import { fansOf } from '../../js/raceSounds.js';
import { rngOf } from './make.js';

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, x));

/** the recordings, each piece cut out of the one file @param {BaseAudioContext} ac */
async function pieces(ac) {
  const [J, b] = await Promise.all([fetch('/tools/sound/real/race.json').then((r) => r.json()), fetch('/tools/sound/real/race.mp3').then((r) => r.arrayBuffer())]);
  const all = await ac.decodeAudioData(b), d = all.getChannelData(0), sr = all.sampleRate; /** @type {Record<string, AudioBuffer[]>} */ const P = {};
  for (const [k, L] of Object.entries(J.at)) P[k] = L.map(([t, n]) => { const x = ac.createBuffer(1, Math.floor(n * sr), sr); x.getChannelData(0).set(d.subarray(Math.round(t * sr), Math.round(t * sr) + x.length)); return x; });
  return P;
}
/** an open field with trees some way off: a few faint returns, then a short soft tail @param {BaseAudioContext} ac @param {() => number} rnd */
function field(ac, rnd) {
  const sr = ac.sampleRate, n = Math.floor(sr * 0.9), b = ac.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const x = b.getChannelData(c); let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / sr, a = Math.exp(-t / 0.16) * Math.min(1, t / 0.03); lp += ((rnd() * 2 - 1) - lp) * (0.5 * Math.exp(-t / 0.3) + 0.06); x[i] = lp * a * 0.09; }
    for (const [t, v] of [[0.011, 0.35], [0.019, 0.22], [0.071, 0.16], [0.118, 0.12], [0.19, 0.08]]) { const o = Math.floor(sr * t * (1 + 0.09 * c + rnd() * 0.05)); for (let i = 0; i < 90; i++) x[o + i] += (v / 22) * Math.exp(-i / 28) * (rnd() * 0.6 + 0.7); }
  }
  // (as loud in all as what goes into it: how much of it is heard is the mix's business)
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let e = 0; for (const v of x) e += v * v; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) x[i] *= e; }
  return b;
}
/** so many people running, around and round: each a real run, uncut, at their own pace and from their own place. (Cut into single
 * steps and put together again they came out as rain or firecrackers: what's between the steps is what makes them feet)
 * @param {BaseAudioContext} ac @param {AudioBuffer[]} runs @param {number} N @param {() => number} rnd @param {number} [secs] */
function herd(ac, runs, N, rnd, secs = 9) {
  const sr = runs[0].sampleRate, n = Math.floor(sr * secs), b = ac.createBuffer(2, n, sr), [L, R] = [b.getChannelData(0), b.getChannelData(1)], join = Math.floor(sr * 0.25);
  for (let k = 0; k < N; k++) {
    const x = runs[k % runs.length].getChannelData(0), m = x.length, rate = 0.93 + rnd() * 0.14, far = rnd() ** 0.7, v = 1.02 - far, pan = rnd() * 1.2 - 0.6, l = v * Math.sqrt((1 - pan) / 2), r = v * Math.sqrt((1 + pan) / 2), dull = 0.95 - 0.6 * far;
    let q = rnd() * m, lp = 0;
    for (let i = -join; i < n; i++) {
      const j = q | 0, y = x[j] + ((j + 1 < m ? x[j + 1] : x[0]) - x[j]) * (q - j); q += rate; if (q >= m) q -= m; lp += (y - lp) * dull;
      // (its end runs into its own beginning)
      const w = i < 0 ? Math.sqrt((i + join) / join) : i >= n - join ? Math.sqrt((n - i) / join) : 1, o = i < 0 ? n + i : i; L[o] += lp * l * w; R[o] += lp * r * w;
    }
  }
  let e = 0; for (let i = 0; i < n; i++) e += L[i] * L[i] + R[i] * R[i]; const g = 0.08 / Math.sqrt(e / n / 2); for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return b;
}

/** how loud each part is. The field around you is what a race sounds like; your own feet and breath sit under it */
export const MIX = { all: 0.72, air: 0.3, wind: 0.2, rain: 0.5, birds: 0.05, own: 0.6, thin: 0.4, many: 0.44, near: 0.35, breath: 0.07, tired: 0.5, talk: 1.1, cheer: 3.2, claps: 1.5, bell: 0.09, gun: 1.0, wet: 0.3, music: 0.36 };

/** @param {any} u */
export async function real({ race, ac, B, opts }) {
  const P = await pieces(ac), rnd = rngOf(77), kit = new Kit(ac), tr = race.track, M = { ...MIX, ...(opts.mix ?? {}) };
  const gain = (/** @type {number} */ v, /** @type {AudioNode} */ to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  for (const g of Object.keys(B.mix)) B.mix[g].gain.value = 0;
  // one place: what is near goes mostly straight, what is far mostly by way of the field; and all of it held together a little at the end
  const glue = ac.createDynamicsCompressor(); glue.threshold.value = -26; glue.knee.value = 18; glue.ratio.value = 2.2; glue.attack.value = 0.02; glue.release.value = 0.35; glue.connect(B.bus);
  const out = gain(M.all, glue), space = ac.createConvolver(); space.normalize = false; space.buffer = field(ac, rnd); const thin = ac.createBiquadFilter(); thin.type = 'highpass'; thin.frequency.value = 350; space.connect(thin); thin.connect(gain(M.wet, out)); // (no bass comes back off a field)
  const bus = (/** @type {number} */ dry, /** @type {number} */ wet) => { const g = gain(1, gain(dry, out)); g.connect(gain(wet, space)); return g; };
  const close = bus(1, 0.7), mid = bus(1, 0.9), far = bus(0.9, 1.3), bed = gain(1, out);
  const pan = (/** @type {number} */ p, /** @type {AudioNode} */ to) => { const n = ac.createStereoPanner(); n.pan.value = p; n.connect(to); return n; };
  const low = (/** @type {number} */ f, /** @type {AudioNode} */ to) => { const n = ac.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.Q.value = 0.3; n.connect(to); return n; };
  const loop = (/** @type {AudioBuffer} */ b, /** @type {AudioNode} */ to, off = 0) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, off % b.duration); return s; };
  const to = (/** @type {AudioParam} */ p, /** @type {number} */ v, /** @type {number} */ tc) => p.setTargetAtTime(v, ac.currentTime, tc);
  const pick = (/** @type {any} */ L, /** @type {{ i: number }} */ w) => { let i = Math.floor(rnd() * (L.length - 1)); if (i >= w.i) i++; w.i = i; return L[i]; };
  // the air: twice, left and right, from different moments of it; rain the same way
  const wet = { rain: 1, drizzle: 0.45 }[/** @type {'rain'} */ (race.course.weather)] ?? 0;
  for (const [p, o] of [[-0.75, 0], [0.75, 9.3]]) {
    loop(P.air[0], pan(p, gain(M.air, bed)), o); loop(P.wind[0], pan(p, gain(M.wind * clamp(race.wind.speed / 4, 0.3, 2), bed)), o * 0.4);
    if (wet) { loop(P.rain[0], pan(p, gain(M.rain * wet, bed)), o); loop(P.rain[1], pan(-p * 0.6, gain(M.rain * wet * 0.35, bed)), o + 2); }
  }

  const under = (/** @type {number} */ s) => { const i = tr.idx(clamp(s, 0, race.D)), t = String(tr.terr[i]); const k = t !== 'paved' && t !== 'track' && t !== 'sand' && (t === 'mud' || tr.mudness[i] > 0.6) ? 'mud' : t; return P[`feet:${k}`] ? k : k === 'sand' ? 'dirt' : 'grass'; };
  const kinds = [...new Set(Array.from({ length: Math.ceil(race.D) }, (_, s) => under(s)))];
  // the field's feet: a few, some and a crowd of them, one running into the next as the field closes up, and under those the rest of it
  // further off. (Thirty of them close to came out as a train going by: it takes a few you can nearly tell apart)
  const drift = /** @type {AudioBufferSourceNode[]} */ ([]);
  const H = kinds.map((k) => { const T = [...(P[`run:${k}`] ?? P['run:dirt']), ...(k === 'grass' ? [] : P['run:grass'])], g = [[2, 5000], [4, 4500], [6, 4200], [28, 1800]].map(([N, f], i) => { const q = gain(0, low(k === 'paved' ? Math.min(f, 3400) : f, mid)); const h = gain(0.71, q); /* (half of them in a loop of one length, half in another, at a pace that drifts: together they don't come round again) */ for (const n of [9.7 + i, 13.3 + i * 1.7]) drift.push(loop(herd(ac, T.map((_, j) => T[(j + drift.length) % T.length]), Math.ceil(N / 2), rnd, n), h, i * 3)); return q; }); return { k, g }; });
  const near = new Near(kit, low(5200, mid), { n: 3, reach: 9, vol: M.near }), last = { i: -1 }, bw = { i: -1 };
  // (each step's own top is a little different, so no two of the same take are the same)
  const own = gain(1, close), feet = [2600, 3300, 2900, 3700].map((f) => { const g = gain(0, low(f, own)); return g; }), lungs = low(3200, gain(1, mid));
  // the crowd: each side's talk, cheering and clapping, as near as the people there are
  const F = fansOf(race), sides = [-1, 1].map((sd, i) => { const f = low(6000, pan(sd * 0.7, far)), t = gain(0, f), c = gain(0, f), h = gain(0, f); loop(P.murmur[i], t); loop(P.cheer[i], c, i * 3); loop(P.claps[0], h, i * 4.7); return { sd, f, t, c, h, bell: 2 + i * 4 }; });
  const song = opts.song ? await underneath(ac, race, M.music) : null;
  let at = Math.floor(rnd() * 20), half = -1, n = 0, look = 1, heat = 0.15, breathe = 0, bird = 1.5, tired = 0, shot = race.t > 0, loud = 0, ebb = 0, flow = 0;
  return (/** @type {any} */ u) => {
    const { focus: f, dt, speed } = u, s = f.s, going = race.t > 0;
    if (!shot && going) { shot = true; const g = gain(M.gun, far); kit.play(P.gun[0], g, 1); heat = 1; song?.dip(1.5); }
    // your own feet: soft, low, enough to know the ground, and on a border sometimes one side of it, sometimes the other
    const h = Math.floor(f.phase / Math.PI); if (half < 0) half = h;
    if (h !== half && going && speed < 3) { half = h; const g = feet[n = (n + 1) & 3]; g.gain.value = M.own * (0.6 + 0.07 * f.v) * (0.82 + rnd() * 0.36) * (h & 1 ? 1 : 0.9); const T = P[`feet:${under(s + rnd() * 8 - 4)}`]; kit.play(T[at = (at + 1) % T.length], g, 0.94 + rnd() * 0.1); if (at === 0) at = Math.floor(rnd() * 6); } else half = h;
    if (going) near.frame(race, f, dt, speed, (r, c) => { kit.play(pick(P[`feet:${under(r.s)}`], last), c.g, 0.9 + rnd() * 0.18); if (c.back && c.near && c.n % 5 === 0) kit.play(pick(P.pant, bw), gain(M.breath / 0.3, c.g), 0.95 + ((r.idx * 13) % 11) / 100); });
    // your breath: not there at all until the reserve is low, and easing off once you're in
    tired += (clamp((0.42 - f.w / f.ph.dprime) / 0.42, 0, 1) - tired) * Math.min(1, dt);
    const gasp = f.done ? 0.8 * Math.exp(-(race.t - f.time) / 14) : tired;
    if (going && gasp > 0.05 && (breathe -= dt) <= 0 && speed < 3) { const b = pick(gasp > 0.6 ? P.pant : P.breath, bw); breathe = b.duration * 0.98; kit.play(b, gain(M.tired * gasp ** 1.3 * (0.85 + rnd() * 0.3), lungs), 0.98 + rnd() * 0.05); }
    if ((bird -= dt) <= 0) { const b = P.birds[Math.floor(rnd() * 3)]; bird = 5 + rnd() * 9; kit.play(b, gain(M.birds * (0.4 + rnd() * 0.6), pan(rnd() * 1.6 - 0.8, far)), 0.96 + rnd() * 0.08); }
    if ((look += dt) < 0.1) return; const el = look; look = 0;
    // the feet around you: how many, how near
    if (rnd() < 0.05) flow = rnd() * 2 - 1; ebb += (flow - ebb) * 0.07; if (rnd() < 0.12) to(drift[Math.floor(rnd() * drift.length)].playbackRate, 0.95 + rnd() * 0.1, 1.2); // (it comes and goes, as they bunch and string out)
    for (const x of H) {
      let e = 0; if (going) for (const r of race.runners) { if (r === f || r.v < 0.4) continue; const ds = r.s - s; if (ds > 60 || ds < -40 || under(r.s) !== x.k) continue; const q = ds / (ds > 0 ? 11 : 8); e += Math.min(1.2, r.v / 5) / (1 + q * q); }
      const v = (Math.min(e, 60) / 30) ** 0.35 * u.speed ** -0.25 * 10 ** (ebb * 0.15), a = clamp((e - 1.5) / 6, 0, 1), b = clamp((e - 9) / 16, 0, 1);
      [M.thin * 1.5 * (1 - a), M.many * Math.sqrt(a) * (1 - b), M.many * Math.sqrt(b), M.many * 0.4 * b].forEach((w, i) => to(x.g[i].gain, w * v, 0.45));
    }
    const toGo = race.D - s; let duel = false; for (const r of race.runners) if (r !== f && !r.done && Math.abs(r.s - s) < 1.5) { duel = true; break; }
    heat += (clamp(0.2 + (toGo < 400 ? 0.55 * (1 - toGo / 400) + 0.15 : 0) + (duel ? 0.1 : 0) + (f.done ? 0.4 * Math.exp(-(race.t - f.time) / 30) - 0.1 : 0), 0, 1) - heat) * clamp(el / (race.t < 25 ? 6 : 0.8), 0, 1);
    loud = 0;
    for (const q of sides) {
      let e = 0; for (let m = Math.max(0, Math.floor(s) - 40); m < s + 90 && m < F.length; m++) for (const [sd, row] of F[m]) if (sd === q.sd) e += 1 / (1 + ((m - s) ** 2 + (3 + row) ** 2) / 60) ** 1.5;
      let v = (e / 6) ** 1.1; v /= 1 + 0.45 * v; // (three deep on the run-in is a wall of it, not three times as loud)
      q.f.frequency.setTargetAtTime(2200 + 5000 * clamp(e / 6, 0, 1), ac.currentTime, 0.5); loud += v * heat;
      const wait = going ? 1 : 0.35; // (a hush for the gun)
      to(q.t.gain, M.talk * (0.03 + v) * wait, 0.5); to(q.c.gain, going ? M.cheer * v * (0.1 + heat) : 0, 0.45); to(q.h.gain, going ? M.claps * v * (0.25 + heat) : 0, 0.5);
      if ((q.bell -= el) <= 0) { q.bell = 6 + rnd() * 9; if (e > 1.5 && going) kit.play(P.bell[rnd() < 0.5 ? 0 : 1], gain(M.bell * Math.min(1, v), pan(q.sd * 0.8, far)), 0.94 + rnd() * 0.12); }
    }
    song?.frame(f, clamp(loud, 0, 1));
  };
}

/** the game's own music under the race: well below it, its top off, and lower still while the crowd is loud
 * @param {BaseAudioContext} ac @param {any} race @param {number} vol */
async function underneath(ac, race, vol) {
  const { Soundtrack } = await import('../../js/music/soundtrack.js'), d = Date.now; Date.now = () => 4242;
  const g = ac.createGain(), lp = ac.createBiquadFilter(), dip = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = 0.3; g.gain.value = vol; const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120; hp.Q.value = 0.5; g.connect(hp); hp.connect(dip); dip.connect(lp); lp.connect(ac.destination);
  const st = new Soundtrack(/** @type {AudioContext} */ (ac), g); st.setScene('race', 0.45); Date.now = d; st.playing = true; st.vol = 1; st.next = 0.05; st.out.gain.value = 0.55;
  let till = 0;
  return {
    dip: (/** @type {number} */ s) => { till = ac.currentTime + s; dip.gain.setTargetAtTime(0.2, ac.currentTime, 0.05); },
    frame: (/** @type {any} */ f, /** @type {number} */ crowd) => {
      if (ac.currentTime > till) dip.gain.setTargetAtTime(1 - 0.55 * crowd, ac.currentTime, 0.7);
      const toGo = race.D - f.s; let v = 0.4 + 0.25 * clamp(f.s / race.D, 0, 1); if (toGo < 600) v = Math.max(v, 0.75); st.intensity(f.done ? 0.3 : v);
      while (st.next < ac.currentTime + 0.2) { st.tick(st.next); st.next += 15 / st.song.bpm; }
    },
  };
}
