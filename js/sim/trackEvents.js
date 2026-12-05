// Event rules on the track: the 800 m (a one-bend stagger in lanes, then the break), the
// mile and two mile (their odd fractions of a metre), and the steeplechase (barriers, the
// water jump and its detour off the oval, the barrier-free part-lap from the start).
//
// The race engine measures distance along lane one of the oval. A steeplechase lap is not
// the oval: the runners leave it on the second bend for the water jump, inside the bend
// (a shorter lap, about 396 m on a 400 m track) or outside it (about 419 m). The engine
// keeps its oval coordinates and its laps, and the detour is a stretch of the second bend
// where a metre of oval is worth more or less than a metre of running. So lap counts,
// splits, the bell and both cameras work unchanged, and the times are for the real course.

import { EVENTS, isSteeple, evMetres, barrierHeight } from '../data/events.js';
import { clamp, smooth, hashStr } from '../util.js';
import { shortName } from './athlete.js';
import { ovalOf } from '../data/oval.js';

// Which side of the second bend the water jump is on. Inside is the modern standard
// (Hayward Field's is inside); Franklin Field's corner pit is taken to be outside.
export const WATER_OUT = new Set(['franklinfield']);
export const waterSide = (course) => course.water || (WATER_OUT.has(course.id) ? 'out' : 'in');

// The second bend: the last bend before the finish (lap position 0 is the finish line).
function lastBend(course) {
  const bends = (course.s || []).filter((x) => /turn|bend/i.test(x[2]));
  const b = bends[bends.length - 1];
  return b ? [b[0], b[1]] : [course.lap * 0.5, course.lap * 0.79];
}

// How the course is laid out for an event, before the Track is built: the distance in
// engine (oval) metres, and for a steeple where its water jump and barriers are.
export function eventPlan(course, ev, { relay = false } = {}) {
  const info = EVENTS[ev];
  if (!course?.track || relay || !info) return null;
  const plan = { ev, m: info.m, D: Math.round(info.m), extraD: info.m - Math.round(info.m), lanes: ev === 800, steeple: null };
  if (isSteeple(ev)) {
    const lap = course.lap, side = waterSide(course);
    const [b0, b1] = lastBend(course), len = b1 - b0;
    // where the path leaves and rejoins the oval, and how much the detour adds per lap: on a
    // standard track the lap is 396.084 m with the water inside and 419.407 m outside it
    const [a, b] = side === 'in' ? [b0 + 0.19 * len, b0 + 0.88 * len] : [b0 + 0.09 * len, b0 + 0.97 * len];
    const d0 = (side === 'in' ? -3.916 : 19.407) * (lap / 400);
    const { barriers, water } = info.steeple;
    const D = Math.round(info.m - water * d0);
    const delta = (info.m - D) / water; // exactly the event's distance once the detours are run
    plan.D = D; plan.extraD = 0;
    plan.steeple = { side, a, b, delta, L: lap + delta, barriers, water, pW: (a + b) / 2, out: side === 'out' };
  }
  return plan;
}

// --- the steeplechase -------------------------------------------------------------------
// oval lap position <-> distance round the steeplechase lap
const toX = (S, p) => (p <= S.a ? p : p >= S.b ? p + S.delta : S.a + (p - S.a) * ((S.b - S.a + S.delta) / (S.b - S.a)));
const toP = (S, x) => (x <= S.a ? x : x >= S.b + S.delta ? x - S.delta : S.a + (x - S.a) * ((S.b - S.a) / (S.b - S.a + S.delta)));
// lateral offset of the path off lane one at lap position p, metres (negative: into the
// infield). The pit sits at the deepest point.
export function detourDepth(S, p) {
  if (p <= S.a || p >= S.b) return 0;
  const u = (p - S.a) / (S.b - S.a), k = smooth(clamp(u / 0.4, 0, 1)) * smooth(clamp((1 - u) / 0.4, 0, 1));
  return (S.out ? 14 : -5.6) * k;
}

// Time and effort over a barrier. Seconds lost by a runner with a hurdling rating of 60,
// fresh and with a clear view; the water jump costs well over twice a barrier.
export const JUMP = { barrier: 0.3, water: 0.8, wBarrier: 0.5, wWater: 1.25, fall: 0.00018, wet: 0.994, wetM: 25, f: 0.85 };
// a runner's hurdling: their own rating if they have one, else one that follows their
// speed and racecraft, varied by who they are (so a field has good and poor hurdlers)
export function hurdling(ath) {
  if (typeof ath.hrd === 'number') return ath.hrd;
  const a = ath.a || {}, h = (hashStr(String(ath.id || ath.last || 'x')) % 1000) / 1000;
  return Math.round(clamp(30 + 0.2 * ((a.spd ?? 50) - 50) + 0.2 * ((a.iq ?? 50) - 50) + h * 34, 15, 80));
}

export function setupEvent(race, plan) {
  race.evt = plan;
  race.ev = plan.ev;
  race.extraD = plan.extraD || 0;
  if (plan.steeple) setupSteeple(race, plan.steeple);
  if (plan.lanes) setupLanes(race);
}

function setupSteeple(race, S) {
  const tr = race.track, lap = tr.lap, D = tr.D, N = D + 2;
  // every barrier position in race metres, then keep the last ones: the part-lap from the
  // start has none (or, in a 2000 m with the water inside, only the last few of the lap)
  const atLap = [];
  const xW = toX(S, S.pW);
  for (let j = 0; j < 5; j++) {
    const x = (((xW + ((j + 1) % 5) * (S.L / 5)) % S.L) + S.L) % S.L; // j = 4 is the water
    atLap.push({ p: toP(S, x), water: j === 4 });
  }
  const all = [];
  for (let k = -1; k <= Math.ceil(D / lap) + 1; k++) for (const b of atLap) {
    const at = b.p - tr.offset + k * lap;
    if (at > 1 && at < D - 1) all.push({ at, water: b.water });
  }
  all.sort((x, y) => x.at - y.at);
  const jumps = all.slice(-(S.barriers + S.water));
  jumps.forEach((J, i) => (J.n = i + 1));
  // the detour is run on the laps with a water jump
  tr.detour = new Float32Array(N);
  const k = (S.b - S.a + S.delta) / (S.b - S.a);
  const windows = [];
  for (const J of jumps) if (J.water) {
    const s0 = J.at - (S.pW - S.a), s1 = J.at + (S.b - S.pW);
    windows.push([s0, s1]);
    for (let i = Math.max(0, Math.ceil(s0)); i < Math.min(N, s1); i++) tr.detour[i] = k;
  }
  // pacing: the equivalent distance counts the detour and what the jumps cost
  const E = tr.E;
  const extra = new Float32Array(N);
  for (const J of jumps) { const i = tr.idx(J.at); extra[i] += (J.water ? JUMP.water : JUMP.barrier) * 5.5; }
  for (let i = 1; i < N; i++) E[i] = E[i - 1] + tr.costRef(i - 1) * (tr.detour[i - 1] || 1) + extra[i - 1];
  race.steeple = { ...S, jumps, windows, height: barrierHeight(race.div.sex), nWater: S.water, nBarriers: S.barriers };
  race.lapReal = S.L;
  // the first lap that counts starts where the runners first cross the finish line
  race.steeple.firstLine = (lap - tr.offset) % lap;
}

// the lateral offset the cameras add to a runner (and to anything drawn on the course) at s
export function detourAt(race, s) {
  const S = race.steeple; if (!S) return 0;
  for (const [s0, s1] of S.windows) if (s > s0 && s < s1) return detourDepth(S, race.track.lapPos(s));
  return 0;
}
// distance actually run at race position s (a steeplechase's laps are not the oval's)
export function realAt(race, s) {
  const S = race.steeple; if (!S) return s;
  let x = s;
  for (const [s0, s1] of S.windows) x += s >= s1 ? S.delta : s > s0 ? (S.delta * (s - s0)) / (s1 - s0) : 0;
  return x;
}
export const nextJump = (race, r) => race.steeple?.jumps[r.nj ?? 0] || null;

// The jump a runner is in the air over (for the renderers): u runs 0..1 across it, h is
// the height of the hips' lift in metres, water says it's the water jump, and wade is how
// deep in the pit the feet are.
export function jumpPose(race, r) {
  const S = race.steeple; if (!S || r.done) return null;
  const J = S.jumps[Math.max(0, (r.nj ?? 0) - 1)], K = S.jumps[r.nj ?? 0];
  for (const X of [K, J]) {
    if (!X) continue;
    const d = r.s - X.at;
    if (!X.water && d > -1.7 && d < 1.5) { const u = (d + 1.7) / 3.2; return { u, h: Math.sin(u * Math.PI) * (S.height * 0.55 + 0.12), water: false }; }
    if (X.water && d > -1.6 && d < 4.4) {
      // up onto the barrier (one foot on the rail), push off, and land in the water
      if (d < 0) { const u = (d + 1.6) / 1.6; return { u: u * 0.4, h: smooth(u) * (S.height + 0.1), water: true, on: d > -0.5 }; }
      if (d < 2.6) { const u = d / 2.6; return { u: 0.4 + u * 0.4, h: S.height + 0.1 + Math.sin(u * Math.PI) * 0.35 - u * (S.height + 0.1 + 0.25), water: true }; }
      const u = (d - 2.6) / 1.8; return { u: 0.8 + u * 0.2, h: -0.25 * (1 - u), water: true, wade: 1 - u };
    }
  }
  return null;
}

// Each step: the line into a barrier, the jump and what it cost, falls, wet shoes.
// Called once per runner, after the effort and the lateral move, with the speed about to
// be run; returns that speed.
export function steepleStep(race, r, v, dt) {
  const S = race.steeple, J0 = S.jumps;
  if (r.nj == null) r.nj = 0;
  while (r.nj < J0.length && r.s > J0[r.nj].at + 0.2) {
    // over this one: the cost was set on the run-in
    const J = J0[r.nj++];
    if (r.jmp && r.jmp.J === J && r.jmp.fall) race.fallDown(r, J.water ? 'water' : 'barrier');
    if (J.water) r.wet = J.at;
  }
  const J = J0[r.nj];
  // a stride of wet spikes after the water
  if (r.wet != null && r.s - r.wet < JUMP.wetM + 4) v *= JUMP.wet;
  if (r.jmp && r.s > r.jmp.to) r.jmp = null;
  if (r.jmp) v *= r.jmp.f;
  if (!J || r.fall) return v;
  const d = J.at - r.s;
  const pre = J.water ? 6 : 4, post = J.water ? 6 : 3;
  // the run-in: barriers span lanes one to three, so everyone funnels in; a runner whose
  // view of the barrier is blocked by the back in front moves to see it
  if (d < 40) {
    const view = blockedView(race, r);
    r.blindJump = view;
    if (d > 3 && d < 22 && view && !(r.isPlayer && !r.ctrl?.auto)) {
      const left = r.l - 0.75, right = r.l + 0.75;
      const ok = (l) => l > 0.4 && l < 3.35 && !race.runners.some((q) => q !== r && !q.done && Math.abs(q.s - r.s) < 2.5 && Math.abs(q.l - l) < 0.5);
      const iq = (r.ath.a.iq || 50) / 100;
      if (race.rng.next() < 0.25 + 0.6 * iq) { r.lt = ok(right) ? right : ok(left) ? left : r.lt; r.passT = Math.max(r.passT, 0.9); }
    }
    r.lt = Math.min(r.lt, 3.3);
    if (d < 6) r.l = Math.min(r.l, 3.45);
  }
  if (!r.jmp && d <= pre && d > -0.1) {
    const hrd = hurdling(r.ath), tired = clamp(1 - r.w / r.ph.dprime, 0, 1);
    // a woman's barrier is 762 mm to a man's 914: lower for her height, so a little cheaper
    // (not for the pro women, whose own track calibration says what it costs: DIVISIONS)
    const skill = clamp(1 + (60 - hrd) * 0.012, 0.55, 1.6) * (r.ath.sex === 'F' ? race.div.track?.jump ?? JUMP.f : 1);
    const blind = r.blindJump ? (J.water ? 1.25 : 1.4) : 1;
    let loss = (J.water ? JUMP.water : JUMP.barrier) * skill * (1 + 0.55 * tired * tired + (r.bonk ? 0.25 : 0)) * blind;
    loss *= clamp(1 + race.rng.normal(0, 0.12), 0.75, 1.5);
    const Z = pre + post, vv = Math.max(2, r.v || v);
    r.jmp = { J, to: J.at + post, f: Z / (Z + loss * vv), loss };
    r.w = Math.max(0, r.w - (J.water ? JUMP.wWater : JUMP.wBarrier) * skill * (1 + tired));
    // falls: rare, likelier tired, late, in a pack, with a blocked view and for a poor hurdler
    let pf = JUMP.fall * (J.water ? 0.8 : 1) * (1 + 2.5 * tired) * (1 + r.s / race.D) * clamp(1 + (60 - hrd) / 40, 0.4, 2.2);
    pf *= r.blindJump ? 3.5 : 1;
    let pack = 0; for (const q of race.runners) if (q !== r && !q.done && Math.abs(q.s - r.s) < 2.5) pack++;
    pf *= 1 + 0.25 * Math.min(6, pack);
    if (race.rng.next() < pf) { r.jmp.fall = true; r.jumpFalls = (r.jumpFalls || 0) + 1; }
    (r.jumps ||= { n: 0, lost: 0 }); r.jumps.n++; r.jumps.lost += loss;
    if (r.isPlayer) {
      if (r.blindJump && race.t - (r.blindLogT ?? -99) > 45) { r.blindLogT = race.t; race.log(`${J.water ? 'Water jump' : 'Barrier'} in traffic: you saw it late and stuttered (about ${loss.toFixed(1)} s). Move out to see the next one.`, 'player', r); }
      else if (J.water && J.n === J0.length - 1) race.log(`Last water jump: ${loss < 1 ? 'clean, straight back into stride' : `heavy landing, about ${loss.toFixed(1)} s`}.`, 'player', r);
    }
    v *= r.jmp.f;
  }
  return v;
}

// someone right in front, in your line, close enough to hide the barrier
function blockedView(race, r) {
  for (const q of race.runners) {
    if (q === r || q.done) continue;
    const ds = q.s - r.s;
    if (ds > 0.3 && ds < 2.0 && Math.abs(q.l - r.l) < 0.55) return true;
  }
  return false;
}

// The player's line on the HUD for the next barrier: how far, and whether they can see it.
export function steepleCue(race, r, assist = 'some') {
  const S = race.steeple;
  if (!S || r.done || r.fall) return null;
  if (r.wet != null && r.s > r.wet + 3 && r.s - r.wet < JUMP.wetM) return { text: 'Wet spikes: a few strides to get going again', cls: 'jump' };
  const J = S.jumps[r.nj ?? 0];
  if (!J) return null;
  const d = J.at - r.s;
  if (d > 60 || d < 0) return null;
  const what = J.water ? 'Water jump' : 'Barrier', m = Math.max(1, Math.round(d));
  if (d < 40 && r.blindJump) return { text: `${what} in ${m} m: your view is blocked, move out`, cls: 'warn' };
  let text = `${what} in ${m} m${d < 40 ? ': clear view' : ''}`;
  if (assist === 'full' && d < 40) text += J.water ? '. One foot on the barrier, push off, land in the shallow end' : '. Hold your stride and attack it';
  return { text, cls: 'jump' };
}

// commentary at the water: the leaders through the last water jump, and how many are down
export function steepleCommentary(race) {
  const S = race.steeple, L = race.order.find((r) => !r.done);
  if (!S || !L) return;
  const last = S.jumps.filter((j) => j.water).pop();
  if (last && !race._saidWater && L.s > last.at + 4) {
    race._saidWater = true;
    const sec = race.order[1], gap = sec ? (L.s - sec.s) / Math.max(1, L.v) : 9;
    race.log(`Over the last water jump: ${shortName(L.ath)} ${gap < 0.4 ? `side by side with ${shortName(sec.ath)}` : gap < 1.5 ? `leads ${shortName(sec.ath)} by a stride` : `${Math.round(gap)} s clear`}, ${Math.round(race.D - L.s)} m to go.`, 'split', L);
  }
}

// the race's opening line for these events
export function introLine(race) {
  const S = race.steeple, lap = race.track.lap;
  const laps = Math.floor(race.track.D / lap), part = Math.round(realAt(race, race.track.D - laps * lap)); // the part-lap from the start
  if (S) return `${race.course.name}. ${race.div.label}, ${EVENTS[race.ev].name}: ${S.barriers} barriers and ${S.water} water jumps over ${laps} laps and ${part} m. The water jump is ${S.out ? 'outside' : 'inside'} the second bend, so a lap is ${S.L.toFixed(0)} m. ${race.runners.length} starters.`;
  if (race.evt?.lanes) return `${race.course.name}. ${race.div.label}, 800 m: ${lap === 400 ? 'two' : Math.round(800 / lap)} laps, in lanes round the first bend, then break. ${race.runners.length} starters.`;
  if (race.ev === 1000) return `${race.course.name}. ${race.div.label}, 1000 m: ${Math.round(1000 / lap)} laps from a waterfall start. ${race.runners.length} starters.`;
  return null;
}

// --- the 800 m ---------------------------------------------------------------------------
// One bend in lanes (indoors, on a 200 m oval, that is the first 65 m). Each lane starts far enough ahead to make up the extra ground it
// covers on the bend (the engine's own bend geometry), and everyone may cut in at the
// break line at the end of the bend.
function setupLanes(race) {
  const tr = race.track, g = ovalOf(race.course), LANE = g.laneW;
  const bend = tr.sections.find((x) => /turn|bend/i.test(x.name) && x.end > 5);
  const B = bend ? bend.end : 115.6;
  const off = (j) => LANE * (j + 0.5) - tr.widthAt(0) / 2;
  const ground = (a, b, o) => { let g = 0; for (let s = a; s < b; s += 0.25) g += 0.25 * tr.lineFactor(s, o); return g; };
  const march = (o, need) => { let s = 0, g = 0; while (g < need) { g += 0.25 * tr.lineFactor(s, o); s += 0.25; } return s; };
  const nl = Math.max(1, Math.min(g.lanes, Math.floor(tr.widthAt(0) / LANE + 0.01)));
  const ref = ground(0, B, off(0)), st = [];
  for (let j = 0; j < nl; j++) st[j] = j ? march(off(j), ground(0, B, off(j)) - ref) : 0;
  race.lanes = { B, st, n: nl, laneC: (j) => LANE * (j + 0.5) };
}
// the draw: seeded runners in the middle lanes (4, 5, 3, 6, then outward); two to a lane
// in the outer lanes once there are more runners than lanes
export function laneGrid(race) {
  const G = race.lanes; if (!G) return false;
  const pref = [3, 4, 2, 5, 1, 6, 0, 7].filter((j) => j < G.n);
  const seeded = [...race.runners].sort((a, b) => (b.ath.a.end + b.ath.a.spd) - (a.ath.a.end + a.ath.a.spd));
  seeded.forEach((r, k) => {
    const j = pref[k % pref.length], row = Math.floor(k / pref.length);
    r.lane = j;
    r.s = G.st[j] - row * 1.2;
    r.l = r.lt = G.laneC(j) + (row ? 0.3 : 0);
    r.laneBias = j / 7; r.passT = 0.5;
    r.accK = 2.4; // up to speed in a few strides, as off the relay's 800 leg
  });
  return true;
}
// keep runners in their lanes until the break line
export function laneStep(race, r) {
  const G = race.lanes;
  if (!G || r.lane == null || r.s >= G.B) return;
  r.lt = G.laneC(r.lane); r.passT = Math.max(r.passT, 0.3);
  if (r.ctrl) r.ctrl.steer = 0;
}

// An 800 is run well above critical speed from the gun: out hard for position and the
// break, a little easier down the back straight, settle on the second lap, and the kick
// from 200-300 m out. Front-runners go harder early and fade; kickers wait. The indoor
// 1000 m is raced the same way from a waterfall start, a little less hard over the first
// 200 (there is no break to get to) and with a longer run for home.
export const isShortEv = (ev) => ev === 800 || ev === 1000;
const SHORT = {
  800: { out: { front: 1.17, kick: 1.1, x: 1.14 }, kick: { front: 200, kick: 280, x: 240 } },
  1000: { out: { front: 1.12, kick: 1.05, x: 1.08 }, kick: { front: 230, kick: 320, x: 270 } },
};
export function pace800(race, r, tgt) {
  const ph = r.ph, dRem = race.D - r.s, cs = race.csNow(r), P = SHORT[race.ev] || SHORT[800];
  // the even pace that empties the tank at the line
  const sus = Math.min(ph.vmax, cs / Math.max(0.02, 1 - r.w / race.remE(r)));
  const kickAt = P.kick[r.tactic] ?? P.kick.x;
  // the last 200-300 m: everything that's left. Nobody really speeds up at the end of an
  // 800; whoever slows down least wins it, unless they've saved enough for a true kick.
  if (dRem < kickAt) return Math.min(ph.vmax, sus * 1.01, race.effortRef(r) * (r.tactic === 'kick' ? 1.02 : 0.99));
  // out hard for position and the break, then the back straight, then the second lap
  if (r.s < 200) return Math.min(ph.vmax, sus * (P.out[r.tactic] ?? P.out.x));
  const k = r.s < race.D / 2 ? 1 : 0.99;
  // hang on to the group ahead: an 800 is a race of position
  const ahead = race.groupAhead(r, 6);
  const base = sus * k * (r.tactic === 'front' ? 1.01 : r.tactic === 'kick' ? 0.985 : 1);
  if (ahead && r.tactic !== 'front') return Math.min(ph.vmax, Math.max(base * 0.98, Math.min(base * 1.03, ahead.v * race.track.cost(r.s, ph) * 1.002)));
  return base;
}

// the 800's tank. The model's track calibration is built for the 1500 and up; over two
// laps it gives everyone below world class a little too much reserve (calibrated so 800 m
// winners land near real times at every level). The 1000 sits between: calibrated so the
// same field runs it about 1.31 times its 800 time, as the world's best do (2:11.96 and
// 1:40.91 outdoors).
export function eventPhysiology(race, ph, ath) {
  const E = race.ev === 800 ? EV800 : race.ev === 1000 ? EV1000 : null;
  if (E) {
    ph.dprime *= E.base * (ath.sex === 'F' ? E.f : 1);
    ph.vmax *= E.vmax; // the first 200 of an 800 is close to a sprint
  }
}
export const EV800 = { base: 0.77, f: 1.09, vmax: 1.08 };
export const EV1000 = { base: 0.85, f: 1.09, vmax: 1.04 };

// --- fields: specialists ---------------------------------------------------------------
// How well suited a runner is to an event, from their ratings: 800 runners need speed and
// a kick, 10,000 runners the engine, steeplers can hurdle.
export function eventFit(ath, ev) {
  const a = ath.a, m = evMetres(ev);
  const short = (a.spd + a.kck) / 2 - a.end;
  let k = a.end;
  if (m <= 800) k += 0.6 * short;
  else if (m <= 1700) k += 0.25 * short;
  else if (m >= 9000) k -= 0.2 * short;
  if (isSteeple(ev)) k += 0.25 * (hurdling(ath) - 50);
  return k;
}
// Make a generated runner into a specialist for the event they've entered: an 800 runner
// trades a little engine for speed, a miler a little, a steepler has learned to hurdle.
const HRD = { hs: 48, college: 64, pro: 72 }; // a steepler's hurdling, by level
export function specialize(ath, ev, rng, tier = 'college') {
  const a = ath.a, m = evMetres(ev);
  const c = (x) => clamp(Math.round(x), 20, 99);
  if (m <= 800) { a.spd = c(a.spd + 4 + rng.normal(0, 2)); a.kck = c(a.kck + 4 + rng.normal(0, 2)); }
  else if (m <= 1700) { a.kck = c(a.kck + 2); }
  if (isSteeple(ev)) ath.hrd = Math.round(clamp(rng.normal(HRD[tier] ?? 64, 9), 30, 95));
  ath.spec = ev;
  return ath;
}
