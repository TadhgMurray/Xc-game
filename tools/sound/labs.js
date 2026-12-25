// Ideas for the race's sound that aren't in the game: rec.cjs --lab name plays one over the real race in place of what
// the game has, so the two can be heard side by side. Nothing here is loaded by the game.
import * as M from './make.js';
import { H1 } from '../../js/render/sideView.js';

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, x));
const TAU = Math.PI * 2;

/** what every idea shares: the samples, as buffers, and channels that place a sound @param {any} u */
function desk({ race, ac, B, D }) {
  const rnd = M.rngOf(77), many = (/** @type {number} */ n, /** @type {() => Float32Array} */ f) => Array.from({ length: n }, () => buf([f()]));
  const buf = (/** @type {Float32Array[]} */ xs) => { const b = ac.createBuffer(xs.length, xs[0].length, M.RATE); xs.forEach((x, i) => b.getChannelData(i).set(x)); return b; };
  const kinds = [...new Set(/** @type {string[]} */ ([...race.track.terr].map((t) => (t in KIND ? KIND[t] : t))))];
  const feet = Object.fromEntries(kinds.map((k) => [k, many(8, () => M.footfall(k, rnd))]));
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const main = gain(1, B.amb), ev = gain(1, D.ev);
  /** a channel: how loud, how dull, how far left or right; made once, used again */
  const strip = (to = main) => { const g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 16000; f.Q.value = 0.3; g.connect(f); f.connect(p); p.connect(to); g.gain.value = 0; return { g, f, p, busy: 0, who: null, half: 0 }; };
  const play = (b, to, { v = 1, rate = 1, at = 0 } = {}) => { const s = ac.createBufferSource(), g = gain(v, to); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(ac.currentTime + at); return s; };
  const loop = (b, to, off = 0) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, off); return s; };
  const to = (param, v, tc = 0.08) => param.setTargetAtTime(v, ac.currentTime, tc);
  const mute = (...gs) => { for (const g of gs) { if (g === 'events') { for (const x of D.evGame ?? []) x.disconnect(); } else B.mix[g].gain.value = 0; } };
  return { rnd, buf, many, feet, kinds, gain, main, ev, strip, play, loop, to, mute };
}
/** @type {Record<string, string>} */ const KIND = {};
/** what's underfoot at s @param {any} race @param {number} s */
const under = (race, s) => { const tr = race.track, i = tr.idx(clamp(s, 0, race.D)), t = tr.terr[i]; return t !== 'paved' && t !== 'track' && t !== 'sand' && (t === 'mud' || tr.mudness[i] > 0.6) ? 'mud' : t; };

/** the runners around you: the nearest eight each a channel of their own, stepping when their own feet land, from where they are.
 * One who comes up from behind has their breath heard too @param {any} u @param {any} K @param {{ vol?: number }} [o] */
function pack({ race, ac, B }, K, { vol = 1 } = {}) {
  const N = 8, S = Array.from({ length: N }, () => K.strip()), breaths = K.many(6, () => breathOut(K.rnd));
  return (u) => {
    const f = u.focus, near = [];
    for (const r of race.runners) {
      if (r === f || r.done || r.v < 0.5) continue;
      const ds = r.s - f.s; if (ds > 14 || ds < -14) continue;
      const dl = r.l - f.l, d = Math.hypot(ds, dl), closing = ds < 0 ? clamp((r.v - f.v) / 0.4, 0, 1) : 0;
      near.push({ r, ds, dl, d, closing, key: d - closing * 4 - (ds < 0 ? 1 : 0) });
    }
    near.sort((a, b) => a.key - b.key); near.length = Math.min(near.length, N);
    const want = new Map(near.map((n) => [n.r, n]));
    for (const s of S) if (s.who && !want.has(s.who)) { s.who = null; K.to(s.g.gain, 0, 0.05); }
    for (const n of near) {
      let s = S.find((x) => x.who === n.r); const fresh = !s;
      if (!s) { s = S.find((x) => !x.who); if (!s) continue; s.who = n.r; s.half = Math.floor(n.r.phase / Math.PI); s.n = 0; }
      // someone level with you is right at your shoulder: hard over; far ahead or behind they come in to the middle
      const pan = clamp(n.dl / Math.hypot(n.dl, n.ds * 0.45, 0.7), -1, 1) * 0.92, back = n.ds < -0.5;
      const v = vol * 0.5 * (1 + 0.5 * n.closing) / (1 + (n.d / 2.6) ** 1.6), cut = back ? 5200 / (1 + -n.ds / 5) : 15000 / (1 + n.ds / 9);
      if (fresh) { s.g.gain.setValueAtTime(v, ac.currentTime); s.p.pan.setValueAtTime(pan, ac.currentTime); s.f.frequency.setValueAtTime(cut, ac.currentTime); } else { K.to(s.g.gain, v); K.to(s.p.pan, pan); K.to(s.f.frequency, cut); }
      const half = Math.floor(n.r.phase / Math.PI);
      if (half === s.half) continue;
      s.half = half; s.n++;
      const bank = K.feet[under(race, n.r.s)] ?? Object.values(K.feet)[0];
      K.play(bank[Math.floor(K.rnd() * bank.length)], s.g, { v: 0.8 + K.rnd() * 0.4, rate: 0.92 + ((n.r.idx * 37) % 17) / 100 });
      if (n.d < 5 && back && s.n % 4 === 0) K.play(breaths[n.r.idx % 6], s.g, { v: 0.55, rate: 0.95 + ((n.r.idx * 13) % 11) / 100 });
    }
  };
}
/** a runner's breath out, heard from close by @param {M.Rnd} rnd */
function breathOut(rnd) {
  const n = Math.floor(M.RATE * 0.5), mk = (f, q, v) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / n; x[i] = (rnd() * 2 - 1) * v * Math.min(1, t / 0.12) * (1 - t) ** 1.8; } return M.filter(x, 'bp', f, q); };
  const a = mk(720 + rnd() * 160, 2.2, 1.6), b = mk(1350, 3, 1.1), c = mk(2700, 2.4, 0.6), o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = (a[i] + b[i] + c[i]) * 0.55;
  return o;
}
/** all the feet you can't pick out: as many as are near, as fast as they're going @param {any} u @param {any} K @param {number} vol */
function herds({ race }, K, vol) {
  const H = {}; for (const k of K.kinds) { const g = K.gain(0, K.main); K.loop(K.buf(M.herd(k, K.rnd, { secs: 5, perSec: 420 })), g); H[k] = g; }
  let t = 0;
  return (u) => {
    if ((t += u.dt) < 0.1) return; t = 0;
    const f = u.focus, by = {};
    for (const r of race.runners) { if (r.v < 0.4 || r.done) continue; const ds = r.s - f.s, w = clamp(r.v / 5, 0, 1.2) / (1 + (ds / (ds > 0 ? 16 : 11)) ** 2), k = under(race, r.s); by[k] = (by[k] ?? 0) + w; }
    // (as loud as the square root of how many: twice the feet is 3 dB)
    for (const k of K.kinds) K.to(H[k].gain, vol * Math.sqrt(Math.max(0, (by[k] ?? 0) - 5) / 140), 0.25);
  };
}

/** the people by the course where the picture has them (js/render/chase.js fanNew, chaseScenery.js crowdAt): [side, rows back] by the meter @param {any} race */
export function fansOf(race) {
  const tr = race.track, D = race.D, c = race.course.theme.crowd, F = [];
  for (let m = 0; m < D + 25; m++) {
    const i = tr.idx(clamp(m, 0, D - 1)), woods = tr.terr[i] === 'woods', at = []; F.push(at);
    if (tr.terr[i] === 'track') continue;
    if (H1(m, 21) < c * 0.24 * (m < 150 || D - m < 350 ? 3 : 1) * (tr.grade[i] > 0.04 ? 2.2 : 1) * (woods ? 0.35 : 1)) at.push([H1(m, 31) < 0.5 ? -1 : 1, 0]);
    const fin = D - m < 320; if (woods || !(m < 140 || fin || tr.grade[i] > 0.04)) continue;
    for (let r = 1; r < (fin ? 3 + Number(D - m < 150) : 2); r++) { const salt = m * 5 + r; if (H1(salt, 721) <= c * (fin ? 0.45 : 0.19)) at.push([H1(salt, 723) < 0.5 ? -1 : 1, r]); }
  }
  return F;
}
/** the crowd where it stands: the talk and the cheering on each side as loud as the people there are near, and one here and
 * there who shouts, claps or rings as you go by @param {any} u @param {any} K */
function fans({ race, ac, B }, K) {
  const F = fansOf(race), tr = race.track, S = Array.from({ length: 7 }, () => K.strip()), V = B.srcs.map((s) => s.buffer).filter((b) => b.sampleRate === 22050), murmur = V[0];
  const shouts = M.SHOUT_KINDS.flatMap((k) => [0, 1, 0, 1].map((h) => M.shout(k, K.rnd, !!h))), roarB = K.buf(M.roar(K.rnd, shouts, { secs: 7, voices: 60 })), clapB = K.buf(M.applause(K.rnd, 45, 6));
  const bank = { shout: shouts.map((x) => K.buf([x])), clap: K.many(6, () => M.clapper(K.rnd)), bell: K.many(5, () => M.cowbell(K.rnd)) };
  const mono = (b, ch) => { const o = ac.createBuffer(1, b.length, b.sampleRate); o.getChannelData(0).set(b.getChannelData(ch)); return o; };
  const sides = [-1, 1].map((sd, k) => { const p = ac.createStereoPanner(); p.pan.value = sd * 0.8; p.connect(K.main); const m = K.gain(0, p), r = K.gain(0, p), c = K.gain(0, p); K.loop(murmur, m, k * 1.9); K.loop(mono(roarB, k), r); K.loop(mono(clapB, k), c); return { sd, m, r, c }; });
  let tick = 0, wait = 0, seen = new Set(), heat = 0;
  const spot = (x) => { const f = x.f, ds = x.at - f.s, dl = x.side * (tr.width[tr.idx(clamp(x.at, 0, race.D))] / 2 + 1.5 + x.row * 0.8) - f.l, d = Math.hypot(ds, dl); return { ds, d, pan: clamp(dl / Math.hypot(dl, ds * 0.8), -1, 1) * 0.95, v: 1.5 / (1 + (d / 5.5) ** 1.5), cut: ds < -1 ? 5500 / (1 - ds / 14) : 14000 / (1 + d / 20) }; };
  return (u) => {
    const f = u.focus, s = f.s, toGo = race.D - s, now = ac.currentTime;
    // how worked up they are: the run-in, a kick, a runner right beside you
    const duel = race.runners.some((r) => r !== f && !r.done && Math.abs(r.s - s) < 1.5);
    const want = f.done ? 0.7 * clamp(1 - (race.t - f.time) / 14, 0, 1) + 0.2 : clamp(0.16 + (toGo < 400 ? 0.55 * (1 - toGo / 400) + 0.15 : 0) + (duel ? 0.12 : 0) + (u.P?.ctrl?.surge && toGo < 900 ? 0.15 : 0), 0, 1);
    heat += (want - heat) * clamp(u.dt / 0.8, 0, 1);
    for (const x of S) if (x.busy > now) { const p = spot(x.fan); K.to(x.g.gain, p.v * x.vol, 0.05); K.to(x.p.pan, p.pan, 0.05); K.to(x.f.frequency, p.cut, 0.05); }
    if ((wait -= u.dt) <= 0 && u.speed < 4) for (let m = Math.floor(s) + 4; m < s + 13; m++) {
      const pick = (F[m] ?? []).findIndex((_, k) => !seen.has(m * 8 + k)); if (pick < 0) continue;
      seen.add(m * 8 + pick); const h = H1(m * 8 + pick, 905), loud = 0.32 + heat * 0.5; if (h > loud) continue;
      const x = S.find((c) => c.busy <= now); if (!x) break;
      const kind = h < loud * 0.5 ? 'shout' : h < loud * 0.8 ? 'clap' : 'bell', b = bank[kind][Math.floor(H1(m, 906) * bank[kind].length)], rate = 0.93 + H1(m, 907) * 0.16, [side, row] = F[m][pick];
      x.fan = { at: m + 0.5, side, row, f }; x.vol = { shout: 1.9, clap: 1.3, bell: 1 }[kind]; x.busy = now + b.duration / rate;
      const p = spot(x.fan); x.g.gain.cancelScheduledValues(now); x.p.pan.cancelScheduledValues(now); x.f.frequency.cancelScheduledValues(now); x.g.gain.setValueAtTime(p.v * x.vol, now); x.p.pan.setValueAtTime(p.pan, now); x.f.frequency.setValueAtTime(p.cut, now);
      K.play(b, x.g, { rate }); wait = 0.16; break;
    }
    if ((tick += u.dt) < 0.1) return; tick = 0;
    for (const q of sides) {
      let e = 0; for (let m = Math.max(0, Math.floor(s) - 30); m < s + 70 && m < F.length; m++) for (const [side, row] of F[m]) if (side === q.sd) e += 1 / (1 + ((m - s) ** 2 + (3 + row) ** 2) / 90);
      const v = (e / 12) ** 0.75;
      K.to(q.m.gain, 0.34 * v, 0.35); K.to(q.r.gain, v * (0.07 + 0.8 * heat ** 1.3), 0.3); K.to(q.c.gain, v * (0.08 + 0.5 * heat), 0.35);
    }
  };
}

/** @type {Record<string, (u: any) => any>} */
export const labs = {
  /** the runners around you, each from where they are */
  pack(u) { const K = desk(u); K.mute('pack'); const a = pack(u, K, {}), b = herds(u, K, 0.4); return (x) => { a(x); b(x); }; },
  /** the people by the course, from where they stand */
  fans(u) { const K = desk(u); K.mute('crowd', 'bits'); return fans(u, K); },
  /** your own feet, each surface told from the next on a phone's speaker too */
  feet(u) {
    const K = desk(u); K.mute('feet'); const g = K.gain(0.45, K.main), trim = { gravel: 0.72, woods: 0.85, track: 0.9 }; let half = null, foot = 0;
    return (x) => {
      const f = x.focus, h = Math.floor(f.phase / Math.PI), was = half; half = h;
      if (was == null || h === was || f.v < 0.5) return;
      const bank = K.feet[under(u.race, f.s)] ?? Object.values(K.feet)[0]; foot ^= 1;
      // (left and right a hair apart, no two the same; harder the faster they go)
      K.play(bank[(foot ? 4 : 0) + Math.floor(K.rnd() * 4)], g, { v: (0.75 + 0.06 * f.v) * (0.88 + K.rnd() * 0.24) * 0.9 * (trim[under(u.race, f.s)] ?? 1), rate: 0.95 + K.rnd() * 0.1 });
    };
  },
  /** your breath and your heart as the reserve runs out: the bar on the screen, felt */
  limit(u) {
    const K = desk(u), { B } = u; K.mute('breath');
    const lv = [0, 0.5, 1], B2 = lv.map((h) => ({ i: K.many(4, () => M.breath(K.rnd, true, h)), o: K.many(4, () => M.breath(K.rnd, false, h)) })), beat = K.many(2, () => M.heartbeat(K.rnd));
    const g = K.gain(1, K.main), heart = K.gain(0, K.main); let puff = null, next = 0, inward = true, hb = 0, done = 0;
    return (x) => {
      const f = x.focus, dt = x.dt, left = clamp(f.w / f.ph.dprime, 0, 1), eff = clamp(((f.es ?? f.v) / f.ph.cs - 0.72) / 0.35, 0, 1); if (f.done) done += dt;
      const want = f.done ? clamp(1 - done / 25, 0.15, 1) : clamp(0.05 + 0.25 * eff + 0.2 * (1 - left) + 0.45 * clamp((0.14 - left) / 0.12, 0, 1) + (f.ctrl?.surge ? 0.1 : 0), 0, 1);
      puff = puff == null ? want : puff + (want - puff) * clamp(dt / 2, 0, 1);
      if ((next -= dt) <= 0) {
        // in and out with their steps: two steps each way easy, then one and a half, then one
        const step = 1 / (2.55 + 0.13 * f.v), k = f.done ? 1.3 + done / 20 : puff < 0.4 ? 2 : puff < 0.75 ? 1.5 : 1.15, bank = B2[puff < 0.45 ? 0 : puff < 0.78 ? 1 : 2][inward ? 'i' : 'o'];
        K.play(bank[Math.floor(K.rnd() * 4)], g, { v: 0.08 + 0.5 * puff ** 1.7, rate: 0.96 + K.rnd() * 0.08 }); next = clamp(step * k, 0.3, 0.9); inward = !inward;
      }
      // the heart: only over the last eighth of the reserve (it sits at a sixth for half a race: heard then, it would say
      // nothing), louder to the end, about 3 a second as it is at the limit
      const h = clamp((0.12 - left) / 0.1, 0, 1) * (f.done ? clamp(1 - done / 12, 0, 1) : 1); K.to(heart.gain, 0.6 * h, 0.3);
      if ((hb -= dt) <= 0) { if (h > 0.02) K.play(beat[0], heart, { v: 0.9 + K.rnd() * 0.2 }); hb = 60 / (f.done ? 188 - done * 2.2 : 168 + 22 * (1 - left)); }
      // and the rest of the world a little further off
      for (const k of ['crowd', 'bits']) K.to(B.mix[k].gain, (k === 'bits' ? 0.9 : 1) * (1 - 0.4 * h), 0.5);
    };
  },
  /** the start: a whistle, quiet, the gun and its echo, everyone's feet, the crowd letting go */
  start(u) {
    const K = desk(u), { ac, race, B } = u; K.mute('pack', 'bits'); u.D.ev.gain.value = 0; const out = K.gain(1, u.D.out);
    const shot = K.buf(M.gunshot(K.rnd)), blast = K.buf([M.whistle(K.rnd)]), shouts = M.SHOUT_KINDS.flatMap((k) => [0, 1, 0, 1].map((h) => M.shout(k, K.rnd, !!h)));
    const roar = K.gain(0, K.main), clap = K.gain(0, K.main); K.loop(K.buf(M.roar(K.rnd, shouts, { secs: 7, voices: 90 })), roar); K.loop(K.buf(M.applause(K.rnd, 60, 6)), clap);
    const bells = K.many(4, () => M.cowbell(K.rnd)), side = [K.strip(), K.strip()];
    const a = pack(u, K, { vol: 0.8 }), b = herds(u, K, 1.15), lead = u.opts.lead; let set = false, gone = false;
    K.play(blast, K.gain(0.35, K.main), { at: Math.max(0, lead - 3.2) });
    return (x, t) => {
      if (!set && t > lead - 3) { set = true; K.to(B.mix.crowd.gain, 0.12, 0.35); }
      if (!gone && race.t > 0) {
        gone = true; const now = ac.currentTime; K.play(shot, out, { v: 3 });
        K.to(B.mix.crowd.gain, 0.6, 0.9); roar.gain.setTargetAtTime(0.75, now + 0.55, 0.45); roar.gain.setTargetAtTime(0.1, now + 4.5, 1.8); clap.gain.setTargetAtTime(0.35, now + 0.9, 0.5); clap.gain.setTargetAtTime(0.06, now + 5, 2);
        side.forEach((s, k) => { s.g.gain.value = 0.35; s.p.pan.value = k ? 0.75 : -0.7; s.f.frequency.value = 7000; for (let j = 0; j < 3; j++) K.play(bells[(k * 2 + j) % 4], s.g, { at: 0.5 + k * 0.6 + j * 2.1, rate: 1 + k * 0.08 }); });
      }
      a(x); b(x);
    };
  },
};
