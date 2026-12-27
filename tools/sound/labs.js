// Ideas for the race's sound that aren't in the game: rec.cjs --lab name plays one over the real race in place of what
// the game has, so the two can be heard side by side. Nothing here is loaded by the game.
import * as M from './make.js';
import { real } from './real.js';
import { Kit, Near } from '../../js/soundKit.js';
import { bankOf, breaths as breathsOf, footfalls, herdOf, scale, SEED } from './bank.js';
import { H1 } from '../../js/render/sideView.js';
import { lidarOf, lidarPending, lidarTrees, loadLidar } from '../../js/render/lidar.js';
import { callPack } from '../../js/sim/packCall.js';
import { courseSpots } from '../../js/sim/coachSpot.js';
import { CourseCoach } from '../../js/game/myCoach.js';

const clamp = (/** @type {number} */ x, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, x));
const TAU = Math.PI * 2;

const kindsOf = (/** @type {any} */ race) => [...new Set(/** @type {string[]} */ ([...race.track.terr].map((t) => (t in KIND ? KIND[t] : t))))];
/** what every idea shares: the samples, as buffers, and channels that place a sound @param {any} u @param {import('./bank.js').Bank} [bank] samples
 * made already */
function desk({ race, ac, B, D }, bank) {
  const rnd = M.rngOf(bank ? bank.seed : SEED), many = (/** @type {number} */ n, /** @type {() => Float32Array} */ f) => Array.from({ length: n }, () => buf([f()]));
  const buf = (/** @type {Float32Array[]} */ xs) => { const b = ac.createBuffer(xs.length, xs[0].length, M.RATE); xs.forEach((x, i) => b.getChannelData(i).set(x)); return b; };
  const kinds = kindsOf(race), bufs = (/** @type {Float32Array[]} */ xs) => xs.map((x) => buf([x]));
  const feet = Object.fromEntries(kinds.map((k) => [k, bufs(bank ? bank.feet[k] : footfalls(k, rnd))]));
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const main = gain(1, B.amb), ev = gain(1, D.ev);
  /** a channel: how loud, how dull, how far left or right; made once, used again */
  const strip = (to = main) => { const g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 16000; f.Q.value = 0.3; g.connect(f); f.connect(p); p.connect(to); g.gain.value = 0; return { g, f, p, busy: 0, who: null, half: 0 }; };
  const play = (b, to, { v = 1, rate = 1, at = 0 } = {}) => { const s = ac.createBufferSource(), g = gain(v, to); s.buffer = b; s.playbackRate.value = rate; s.connect(g); s.start(ac.currentTime + at); return s; };
  const loop = (b, to, off = 0) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, off); return s; };
  const to = (param, v, tc = 0.08) => param.setTargetAtTime(v, ac.currentTime, tc);
  const mute = (...gs) => { for (const g of gs) { if (g === 'events') { for (const x of D.evGame ?? []) x.disconnect(); } else B.mix[g].gain.value = 0; } };
  return { bank, kit: new Kit(ac), rnd, buf, bufs, many, feet, kinds, gain, main, ev, strip, play, loop, to, mute };
}
/** @type {Record<string, string>} */ const KIND = {};
/** what's underfoot at s @param {any} race @param {number} s */
const under = (race, s) => { const tr = race.track, i = tr.idx(clamp(s, 0, race.D)), t = tr.terr[i]; return t !== 'paved' && t !== 'track' && t !== 'sand' && (t === 'mud' || tr.mudness[i] > 0.6) ? 'mud' : t; };

/** the runners around you: the nearest eight each a channel of their own, stepping when their own feet land, from where they are.
 * One who comes up from behind has their breath heard too @param {any} u @param {any} K @param {{ vol?: number }} [o] */
function pack({ race }, K, { vol = 1 } = {}) {
  const near = new Near(K.kit, K.main, { vol: 0.5 * vol }), breaths = K.bufs(K.bank ? K.bank.breaths : breathsOf(K.rnd));
  return (u) => near.frame(race, u.focus, u.dt, u.speed, (r, s) => {
    const bank = K.feet[under(race, r.s)] ?? Object.values(K.feet)[0];
    K.kit.play(bank[Math.floor(K.rnd() * bank.length)], s.g, 0.92 + ((r.idx * 37) % 17) / 100);
    if (s.near && s.back && s.n % 4 === 0) K.kit.play(breaths[r.idx % 6], s.g, 0.95 + ((r.idx * 13) % 11) / 100);
  });
}
/** all the feet you can't pick out: as many as are near, as fast as they're going @param {any} u @param {any} K @param {number} vol */
function herds({ race }, K, vol) {
  const H = {}; for (const k of K.kinds) { const g = K.gain(0, K.main); K.loop(K.buf(K.bank ? K.bank.herd[k] : herdOf(k, K.rnd)), g); H[k] = g; }
  let t = 1; const by = new Float64Array(K.kinds.length), was = new Float64Array(K.kinds.length);
  return (u) => {
    if ((t += u.dt) < (u.speed < 3 ? 0.2 : 0.5)) return; t = 0; by.fill(0);
    const f = u.focus;
    for (const r of race.runners) { if (r.v < 0.4 || r.done) continue; const ds = r.s - f.s; if (ds > 90 || ds < -60) continue; const q = ds / (ds > 0 ? 16 : 11), i = K.kinds.indexOf(under(race, r.s)); if (i >= 0) by[i] += Math.min(1.2, r.v / 5) / (1 + q * q); }
    // (as loud as the square root of how many: twice the feet is 3 dB)
    K.kinds.forEach((k, i) => { const v = vol * Math.sqrt(Math.max(0, by[i] - 5) / 140); if (Math.abs(v - was[i]) > 0.03 * was[i]) K.to(H[k].gain, was[i] = v, 0.25); });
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
/** how close it is, 0..1: the nearest runner ahead or behind, a stride away or ten meters @param {any} race @param {any} f */
const tight = (race, f) => { let d = 99; for (const r of race.runners) if (r !== f && !r.done) d = Math.min(d, Math.abs(r.s - f.s)); return Math.exp(-d / 3.5); };
/** the crowd where it stands: the talk and the cheering on each side as loud as the people there are near, and one here and
 * there who shouts, claps or rings as you go by @param {any} u @param {any} K */
function fans({ race, ac, B }, K, { close = 0 } = {}) {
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
    const want = f.done ? 0.7 * clamp(1 - (race.t - f.time) / 14, 0, 1) + 0.2 : clamp(0.16 + (toGo < 400 ? 0.55 * (1 - toGo / 400) + 0.15 : 0) + (duel ? 0.12 : 0) + (u.P?.ctrl?.surge && toGo < 900 ? 0.15 : 0) + close * tight(race, f) * clamp((420 - toGo) / 300, 0, 1), 0, 1);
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

/** the trees and the running water by the course, left and right of it every 5 m, as loud as they'd be there: every tree where it was
 * measured, water only where it's long and narrow (a pond makes no sound), and where the course goes through some @param {any} race */
async function besideOf(race) {
  const id = race.course.id, { X, Y, TX, TY } = race.plan, tr = race.track, N = Math.ceil(race.D / 5) + 1, trees = new Float32Array(N * 2), water = new Float32Array(N * 2);
  loadLidar(id); for (let k = 0; k < 400 && !lidarOf(id) && lidarPending(id); k++) await new Promise((r) => setTimeout(r, 50));
  const L = lidarOf(id), G = new Map(), cell = (x, y) => Math.floor(x / 20) * 100003 + Math.floor(y / 20), put = (x, y, v, w) => { const k = cell(x, y), l = G.get(k); if (l) l.push([x, y, v, w]); else G.set(k, [[x, y, v, w]]); };
  if (L) for (const t of lidarTrees(L)) if (t.h > 3) put(t.x, t.y, t.h / 12, 0);
  for (const w of L?.osm?.water ?? []) {
    const n = w[1]; let a = 0, p = 0; const at = (i) => [w[2 + 2 * (i % n)], w[3 + 2 * (i % n)]];
    for (let i = 0; i < n; i++) { const [x, y] = at(i), [x2, y2] = at(i + 1); a += x * y2 - x2 * y; p += Math.hypot(x2 - x, y2 - y); } if (Math.abs(a) / p > 10 || p / 2 < 60) continue;
    for (let i = 0; i < n; i++) { const [x, y] = at(i), [x2, y2] = at(i + 1), d = Math.hypot(x2 - x, y2 - y); for (let q = 0; q < d; q += 4) put(x + (x2 - x) * q / d, y + (y2 - y) * q / d, 0, 1); }
  }
  for (let k = 0; k < N; k++) {
    const p = Math.min(X.length - 1, Math.round(tr.lapPos(Math.min(race.D, k * 5)))), x = X[p], y = Y[p];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [tx, ty, v, w] of G.get(cell(x + i * 20, y + j * 20)) ?? []) { const dx = tx - x, dy = ty - y, right = dx * TY[p] - dy * TX[p] > 0 ? 1 : 0, d2 = dx * dx + dy * dy; trees[k * 2 + right] += v / (1 + d2 / 80); water[k * 2 + right] += w / (1 + d2 / 60); }
  }
  for (const f of race.course.features ?? []) if (f.type === 'water') for (let k = 0; k < N; k++) { const d = Math.abs(tr.lapPos(k * 5) - f.at - f.len / 2); for (const s of [0, 1]) water[k * 2 + s] += 6 / (1 + (d / 7) ** 2); }
  return { trees, water, any: !!L };
}

/** @type {Record<string, (u: any) => any>} */
export const labs = {
  real,
  /** the weather and the ground by the course: rain on your jacket, on the grass and off the trees, wind in the trees that are there, a stream */
  async nature(u) {
    const K = desk(u), { race, ac } = u, by = await besideOf(race), bare = race.course.theme.trees === 'bare'; K.mute('rain', 'wind');
    const lp = (b, to, off) => { const g = K.gain(0, to); K.loop(K.buf(b), g, off); return g.gain; }, sides = [0, 1].map((k) => { const p = ac.createStereoPanner(); p.pan.value = k ? 0.75 : -0.75; p.connect(K.main); return p; });
    const jacket = lp(M.rainOn(K.rnd, 'jacket', 5), K.main), grass = lp(M.rainOn(K.rnd, 'grass', 5), K.main), drips = lp(M.rainOn(K.rnd, 'trees', 5), K.main), leaf = M.leaves(K.rnd, 9, bare), brook = M.stream(K.rnd, 6);
    const L = sides.map((s, k) => lp([leaf[k]], s, k * 3)), S = sides.map((s, k) => lp([brook[k]], s, k * 2)), ear = lp(M.air(K.rnd, 7), K.main); let t = 1, gust = 0.6, to = 0.6, hold = 0;
    return (x) => {
      if ((t += x.dt) < 0.1) return; const dt = Math.min(t, 0.2); t = 0; const f = x.focus, k = Math.round(clamp(f.s, 0, race.D) / 5), wx = race.weather?.state(), rain = wx ? (wx.snowing && wx.kind === 'snow' ? 0 : wx.rain) : { rain: 0.55, drizzle: 0.3 }[race.course.weather] ?? 0;
      const wood = clamp((by.trees[k * 2] + by.trees[k * 2 + 1]) / 14, 0, 1), W = clamp((race.wind.speed - 1) / 7, 0, 1);
      if ((hold -= dt) < 0) { hold = 1.2 + K.rnd() * 3; to = 0.35 + K.rnd() * 0.75; } gust += (to - gust) * dt / 0.9;
      K.to(jacket, 1.3 * Math.min(1, rain * 1.5) * (1 - 0.6 * wood), 0.4); K.to(grass, 1.0 * rain * (1 - 0.55 * wood), 0.4); K.to(drips, 1.6 * Math.min(1, rain * 1.6) * wood, 0.6);
      for (const s of [0, 1]) { K.to(L[s], 3.6 * W ** 0.8 * gust ** 1.4 * clamp(by.trees[k * 2 + s] / 7, 0, 1.2) ** 0.7 * (bare ? 0.6 : 1), 0.5); K.to(S[s], 1.5 * clamp(by.water[k * 2 + s] / 6, 0, 1) ** 0.8, 0.5); }
      K.to(ear, 1.5 * W * gust ** 1.5 * (1 - 0.55 * wood), 0.4);
    };
  },
  /** the coach by the tape and your team answering, when it's on the screen that they have */
  shouts(u) {
    const K = desk(u), { race } = u, say = u.opts.lab === 'shouts', S = Array.from({ length: 6 }, () => ({ q: K.kit.strip(K.main), until: 0 })), P = race.player;
    const coach = [['hey', 'yeh', 'aah'], ['yeh', 'yeh', 'aah'], ['hey', 'aah'], ['yeh', 'hey', 'yeh', 'aah']].map((k) => K.buf([M.call(K.rnd, k, false, 0.27)])), mates = Array.from({ length: 8 }, (_, i) => K.buf([M.call(K.rnd, i % 2 ? ['yeh'] : ['hey', 'yeh'], i % 4 > 1, 0.22)])), you = [K.buf([M.call(K.rnd, ['hey', 'aah'], false, 0.24)])];
    const cc = new CourseCoach(race, courseSpots(race)[Math.min(+(u.opts.spot ?? 0), courseSpots(race).length - 1)].label); let calls = 0, said = null; const wait = [];
    const place = (s, l, vol, now, x, q) => { const f = x.focus, ds = s - f.s, dl = l - f.l, d = Math.hypot(ds, dl); K.kit.place(q, vol / (1 + (d / 9) ** 1.4), clamp(dl / Math.hypot(dl, ds * 0.7, 1), -1, 1) * 0.92, ds < -1 ? 5200 / (1 - ds / 25) : 13000 / (1 + d / 35), now); };
    return (x, t) => {
      cc.note(x.speed); if (u.opts.call && t >= +u.opts.call && !calls) { const { auto } = P.ctrl; P.ctrl.auto = false; callPack(race, P, 'up'); P.ctrl.auto = auto; } // (the recorder's runner runs itself: a call is a player's)
      const now = u.ac.currentTime; if (!say) return;
      const go = (b, at, vol) => { const c = S.find((s) => s.until < now); if (!c) return; c.until = now + b.duration; c.at = at; c.vol = vol; const [s, l] = at(); place(s, l, vol, true, x, c.q); K.kit.play(b, c.q.g, 0.96 + K.rnd() * 0.08); };
      const C = race.onCourse; if (C?.said && C.said !== said && race.t - C.said.t < 1) { const sp = C.spots[C.at ?? 0], near = sp.passes.reduce((a, b) => (Math.abs(b - x.focus.s) < Math.abs(a - x.focus.s) ? b : a)), i = Math.min(race.plan.X.length - 1, Math.round(sp.p)), right = (sp.x - race.plan.X[i]) * race.plan.TY[i] - (sp.y - race.plan.Y[i]) * race.plan.TX[i] > 0 ? 1 : -1; const at = () => [near, right * (race.track.widthAt(near) / 2 + 2.5)]; go(coach[Math.floor(K.rnd() * 4)], at, 1.7); wait.push({ t: t + 2.1, f: () => go(coach[Math.floor(K.rnd() * 4)], at, 1.5) }); } said = C?.said ?? said;
      if ((P.calls?.length ?? 0) > calls) { calls = P.calls.length; go(you[0], () => [P.s, P.l], 0.9); race.runners.filter((r) => r.teamId === P.teamId && r !== P && r.lift && r.lift.until > race.t + 60 && Math.abs(r.s - P.s) < 120).sort((a, b) => Math.abs(a.s - P.s) - Math.abs(b.s - P.s)).slice(0, 4).forEach((r, i) => wait.push({ t: t + 0.7 + i * 0.28 + K.rnd() * 0.15, f: () => go(mates[(r.idx + i) % 8], () => [r.s, r.l], 1.5) })); }
      for (let i = wait.length; i--;) if (t >= wait[i].t) wait.splice(i, 1)[0].f();
      for (const c of S) if (c.until > now) { const [s, l] = c.at(); place(s, l, c.vol, false, x, c.q); }
    };
  },
  /** (the same race with the same calls and no voices: to hear shouts against) */
  shoutless(u) { return labs.shouts(u); },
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
  async start(u) {
    const S = await bankOf(kindsOf(u.race)), K = desk(u, S), { ac, race, B } = u; K.mute('pack', 'bits'); u.D.ev.gain.value = 0; const out = K.gain(1, u.D.out);
    const shot = K.buf(S.shot), blast = K.buf([S.blast]), roar = K.gain(0, K.main), clap = K.gain(0, K.main); K.loop(K.buf(S.roar), roar); K.loop(K.buf(S.clap), clap);
    const bells = K.bufs(S.bells), side = [K.strip(), K.strip()];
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
  /** the last 400: the crowd as loud as the race is close */
  last400(u) { const K = desk(u); K.main.gain.value = 0.72; K.mute('crowd', 'bits'); return fans(u, K, { close: 0.5 }); },
  /** over the line: everyone near you gets their breath back, and the rest come in */
  chute(u) {
    const K = desk(u), { race } = u; K.mute('crowd', 'bits', 'breath', 'pack', 'feet');
    const crowd = fans(u, K), near = pack(u, K, { vol: 0.9 }), H = [0.5, 1].map((h) => ({ i: K.many(4, () => M.breath(K.rnd, true, h)), o: K.many(5, () => M.breath(K.rnd, false, h)) }));
    const mine = K.kit.strip(K.main), S = Array.from({ length: 6 }, () => Object.assign(K.kit.strip(K.main), { next: 0, inward: false })), feet = K.many(4, () => scale(M.footfall('grass', K.rnd), 0.42)); mine.g.gain.value = 1;
    let half = 0, tick = 1; const me = { next: 0.2, inward: false };
    /** someone bent over with their hands on their knees: quick and hoarse at first, slowing over half a minute */
    const gasp = (r, o, to, dt, race) => { if ((o.next -= dt) > 0) return; const c = r.done ? clamp((race.t - r.time) / 32, 0, 1) : 0; const b = H[c < 0.3 ? 1 : 0][o.inward ? 'i' : 'o']; K.kit.play(b[Math.floor(K.rnd() * b.length)], to, (0.92 + ((r.idx * 29) % 19) / 110) * (1 - 0.06 * c)); o.next = (0.36 + 0.55 * c) * (0.92 + K.rnd() * 0.16); o.inward = !o.inward; };
    return (x) => {
      crowd(x); near(x); const f = x.focus, h = Math.floor(f.phase / Math.PI); if (h !== half) { half = h; if (f.v > 0.4) K.kit.play(feet[h & 3], K.main); }
      mine.g.gain.value = f.done ? 0.55 * (1 - 0.6 * clamp((race.t - f.time) / 32, 0, 1)) : 0.4; gasp(f, me, mine.g, x.dt, race);
      if ((tick += x.dt) > 0.1) {
        tick = 0; const L = race.runners.filter((r) => r !== f && r.done && Math.abs(r.s - f.s) < 9 && race.t - r.time < 40).sort((a, b) => b.time - a.time).slice(0, S.length);
        S.forEach((s, i) => { const r = L[i], was = s.who; s.who = r ?? null; if (!r) { s.g.gain.setTargetAtTime(0, u.ac.currentTime, 0.1); return; } const ds = r.s - f.s, dl = r.l - f.l, d = Math.hypot(ds, dl); K.kit.place(s, 0.42 / (1 + (d / 3) ** 1.5), clamp(dl / Math.hypot(dl, ds * 0.6, 0.8), -1, 1) * 0.9, 9000 / (1 + d / 5), was !== s.who); });
      }
      for (const s of S) if (s.who) gasp(s.who, s, s.g, x.dt, race);
    };
  },
  /** the announcer over the finish field, no words in it: nearer as you are */
  announcer(u) {
    const K = desk(u), f = u.ac.createBiquadFilter(), g = K.gain(0, K.main); f.type = 'lowpass'; f.connect(g); K.loop(K.buf(M.announcer(K.rnd, 11)), f); let t = 1;
    return (x) => { if ((t += x.dt) < 0.2) return; t = 0; const d = Math.max(0, u.race.D - x.focus.s); K.to(g.gain, 2.2 / (1 + (d / 170) ** 1.5), 0.4); K.to(f.frequency, 700 + 2600 / (1 + d / 160), 0.4); };
  },
  /** music under the race: the game's own, turned down, and out of the way of the gun, the bell and the line */
  async music(u) {
    const { Soundtrack } = await import('../../js/music/soundtrack.js'), { ac, race } = u, d = Date.now; Date.now = () => 4242; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(ac.destination);
    const low = ac.createGain(); low.gain.value = u.opts.alone ? 1 : 0.42; low.connect(comp); const st = new Soundtrack(ac, low); st.setScene('race', 0.45); Date.now = d; st.playing = true; st.vol = 0.5; st.next = 0.05; st.out.gain.setTargetAtTime(0.5 * 0.55, 0, 0.4); let fin = false;
    return (x) => { const f = x.focus, toGo = race.D - f.s; let v = 0.45 + 0.3 * clamp(f.s / race.D, 0, 1); if (toGo < 600) v = Math.max(v, 0.85); if (toGo < 250) v = 1; st.intensity(v); if (f.done && !fin) { fin = true; st.duck(2); } while (st.next < ac.currentTime + 0.14) { st.tick(st.next); st.next += 15 / st.song.bpm; } };
  },
};
