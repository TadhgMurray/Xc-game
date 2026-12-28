// Event rules on the track: the 800 m (a one-bend stagger in lanes, then the break), the
// mile and two mile (their odd fractions of a meter), and the steeplechase (barriers, the
// water jump and its detour off the oval, the barrier-free part-lap from the start).
//
// The race engine measures distance along lane one of the oval. A steeplechase lap is not
// the oval: the runners leave it on the second bend for the water jump, inside the bend
// (a shorter lap, about 396 m on a 400 m track) or outside it (about 419 m). The engine
// keeps its oval coordinates and its laps, and the detour is a stretch of the second bend
// where a meter of oval is worth more or less than a meter of running. So lap counts,
// splits, the bell and both cameras work unchanged, and the times are for the real course.

import { EVENTS, biggerWins, isSteeple, evMeters, barrierHeight } from '../data/events.js';
import { clamp, smooth, hashStr, RNG } from '../util.js';
import { shortName } from './athlete.js';
import { ovalOf } from '../data/oval.js';

/** @typedef {import('./race.js').Race} Race */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').Physiology} Physiology */
/** @typedef {import('./types.js').Jump} Jump */
/** @typedef {import('./types.js').Tactic} Tactic */
/**
 * Where a steeple leaves the oval for the water jump (a, b: lap positions), what the detour
 * adds per lap (delta), the real lap (L), the jumps, and the pit (pW).
 * @typedef {{ side: 'in'|'out', a: number, b: number, delta: number, L: number, barriers: number, water: number,
 *   pW: number, out: boolean }} SteeplePlan
 */
/**
 * @typedef {SteeplePlan & { jumps: Jump[], windows: [number, number][], height: number, nWater: number,
 *   nBarriers: number, firstLine: number }} Steeple
 */
/**
 * @typedef {{ ev: number, m: number, D: number, extraD: number, lanes: boolean, steeple: SteeplePlan|null }} EventPlan
 */
/** @typedef {{ B: number, st: number[], n: number, laneC: (j: number) => number }} Lanes */

// Which side of the second bend the water jump is on. Inside is the modern standard
// (Hayward Field's is inside); Franklin Field's corner pit is taken to be outside.
const WATER_OUT = new Set(['franklinfield']);

/** The second bend: the last bend before the finish (lap position 0 is the finish line). @param {Course} course */
function lastBend(course) {
  const b = course.s.filter((x) => /turn|bend/i.test(x[2])).pop();
  return b ? [b[0], b[1]] : [course.lap * 0.5, course.lap * 0.79];
}

/**
 * How the course is laid out for an event, before the Track is built: the distance in engine
 * (oval) meters, and for a steeple where its water jump and barriers are.
 * @param {Course|null|undefined} course @param {number} ev
 * @returns {EventPlan|null}
 */
export function eventPlan(course, ev, { relay = false } = {}) {
  if (course?.track && biggerWins(ev)) throw new Error(`Event ${ev} isn't a race`); // (15003 would be run as fifteen kilometers)
  const info = EVENTS[ev];
  if (!course?.track || relay || !info) return null;
  /** @type {EventPlan} */
  const plan = { ev, m: info.m, D: Math.round(info.m), extraD: info.m - Math.round(info.m), lanes: ev === 800,
      steeple: null };
  if (!info.steeple) return plan;
  const lap = course.lap, side = course.water ?? (WATER_OUT.has(course.id) ? 'out' : 'in');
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
  return plan;
}

// --- the steeplechase -------------------------------------------------------------------
/** Oval lap position to distance around the steeplechase lap. @param {SteeplePlan} S @param {number} p */
function toX(S, p) {
  if (p <= S.a) return p;
  return p >= S.b ? p + S.delta : S.a + (p - S.a) * ((S.b - S.a + S.delta) / (S.b - S.a));
}
/** @param {SteeplePlan} S @param {number} x */
function toP(S, x) {
  if (x <= S.a) return x;
  return x >= S.b + S.delta ? x - S.delta : S.a + (x - S.a) * ((S.b - S.a) / (S.b - S.a + S.delta));
}
/** the water jump's stretch of the bend and where its line leaves the curb, each side of the middle, radians */ const TURN = 1.12, OFF = 0.8384;
/** its line: the curb's radius, the arcs' and how far their middles are from the bend's, the straight from there, and to what angle it goes, m */
const WATER_LINE = (() => { const k = 0.85, R = 36.5 * k, r = 16 * k, c = R - r, x = c * Math.cos(OFF) + r; return { R, r, c, x, half: Math.atan(c * Math.sin(OFF) / x) }; })();
/**
 * Lateral offset of the path off lane one at lap position p, meters (negative: into the
 * infield). The pit sits at the deepest point.
 * @param {SteeplePlan} S @param {number} p
 */
export function detourDepth(S, p) {
  if (p <= S.a || p >= S.b) return 0;
  const u = (p - S.a) / (S.b - S.a);
  if (S.out) return 14 * smooth(clamp(u / 0.4, 0, 1)) * smooth(clamp((1 - u) / 0.4, 0, 1));
  // inside the bend, as they are built: off lane one on an arc of 16 m, straight past the barrier and the pit for 30.2 m, back on another arc
  // (World Athletics' facilities manual; a little smaller here, as the bends drawn are)
  const t = Math.abs(u - 0.5) * 2 * TURN;
  return t >= OFF ? 0 : (t < WATER_LINE.half ? WATER_LINE.x / Math.cos(t) : WATER_LINE.c * Math.cos(OFF - t) + Math.sqrt(WATER_LINE.r ** 2 - (WATER_LINE.c * Math.sin(OFF - t)) ** 2)) - WATER_LINE.R;
}

// Time and effort over a barrier. Seconds lost by a runner with a hurdling rating of 60,
// fresh and with a clear view; the water jump costs well over twice a barrier.
// pre/post: the meters of the run-in and the landing the time is lost over; w: the tank;
// blind: the cost of seeing it late; fall: the chance of falling, relative.
const JUMP = { fall: 0.00018, wet: 0.994, wetM: 25, f: 0.85 };
const KIND = {
  barrier: { loss: 0.3, w: 0.5, pre: 4, post: 3, blind: 1.4, fall: 1, name: 'barrier' },
  water: { loss: 0.8, w: 1.25, pre: 6, post: 6, blind: 1.25, fall: 0.8, name: 'water jump' },
};
/** @param {Jump} J */
const kindOf = (J) => (J.water ? KIND.water : KIND.barrier);
/**
 * A runner's hurdling: their own rating if they have one, else one that follows their speed
 * and racecraft, varied by who they are (so a field has good and poor hurdlers).
 * @param {{ hrd?: number, id?: string, last?: string, a?: Partial<import('./types.js').Ratings> }} ath
 */
export function hurdling(ath) {
  if (typeof ath.hrd === 'number') return ath.hrd;
  const a = ath.a ?? {}, h = (hashStr(String(ath.id ?? ath.last ?? 'x')) % 1000) / 1000;
  return Math.round(clamp(30 + 0.2 * ((a.spd ?? 50) - 50) + 0.2 * ((a.iq ?? 50) - 50) + h * 34, 15, 80));
}

/** @param {Race} race @param {EventPlan} plan */
export function setupEvent(race, plan) {
  race.evt = plan;
  race.ev = plan.ev;
  race.extraD = plan.extraD || 0;
  if (plan.steeple) setupSteeple(race, plan.steeple);
  if (plan.lanes) setupLanes(race);
}

/**
 * Every barrier position in race meters, then the last ones: the part-lap from the start has
 * none (or, in a 2000 m with the water inside, only the last few of the lap).
 * @param {import('./track.js').Track} tr @param {SteeplePlan} S
 */
function placeJumps(tr, S) {
  const lap = tr.lap, D = tr.D, xW = toX(S, S.pW);
  const atLap = [];
  for (let j = 0; j < 5; j++) {
    const x = (((xW + ((j + 1) % 5) * (S.L / 5)) % S.L) + S.L) % S.L; // j = 4 is the water
    atLap.push({ p: toP(S, x), water: j === 4 });
  }
  /** @type {Jump[]} */
  const all = [];
  for (let k = -1; k <= Math.ceil(D / lap) + 1; k++) {
    for (const b of atLap) {
      const at = b.p - tr.offset + k * lap;
      if (at > 1 && at < D - 1) all.push({ at, water: b.water, n: 0 });
    }
  }
  all.sort((x, y) => x.at - y.at);
  const jumps = all.slice(-(S.barriers + S.water));
  jumps.forEach((J, i) => (J.n = i + 1));
  return jumps;
}

/** @param {Race} race @param {SteeplePlan} S */
function setupSteeple(race, S) {
  const tr = race.track, lap = tr.lap, N = tr.D + 2;
  const jumps = placeJumps(tr, S);
  // the detour is run on the laps with a water jump
  const detour = (tr.detour = new Float32Array(N));
  const k = (S.b - S.a + S.delta) / (S.b - S.a);
  /** @type {[number, number][]} */
  const windows = [];
  for (const J of jumps) {
    if (!J.water) continue;
    const s0 = J.at - (S.pW - S.a), s1 = J.at + (S.b - S.pW);
    windows.push([s0, s1]);
    for (let i = Math.max(0, Math.ceil(s0)); i < Math.min(N, s1); i++) detour[i] = k;
  }
  // pacing: the equivalent distance counts the detour and what the jumps cost
  const E = tr.E, extra = new Float32Array(N);
  for (const J of jumps) extra[tr.idx(J.at)] += kindOf(J).loss * 5.5;
  for (let i = 1; i < N; i++) E[i] = E[i - 1] + tr.costRef(i - 1) * (detour[i - 1] || 1) + extra[i - 1];
  // the first lap that counts starts where the runners first cross the finish line
  race.steeple = {
    ...S, jumps, windows, height: barrierHeight(race.div.sex), nWater: S.water, nBarriers: S.barriers,
    firstLine: (lap - tr.offset) % lap,
  };
  race.lapReal = S.L;
}

/**
 * The lateral offset the cameras add to a runner (and to anything drawn on the course) at s.
 * @param {Race} race @param {number} s
 */
export function detourAt(race, s) {
  const S = race.steeple;
  if (!S) return 0;
  for (const [s0, s1] of S.windows) if (s > s0 && s < s1) return detourDepth(S, race.track.lapPos(s));
  return 0;
}
/**
 * Distance actually run at race position s (a steeplechase's laps are not the oval's).
 * @param {Race} race @param {number} s
 */
export function realAt(race, s) {
  const S = race.steeple;
  if (!S) return s;
  let x = s;
  for (const [s0, s1] of S.windows) {
    if (s >= s1) x += S.delta;
    else x += s > s0 ? (S.delta * (s - s0)) / (s1 - s0) : 0;
  }
  return x;
}

/**
 * The jump a runner is in the air over (for the renderers): u runs 0..1 across it, h is the
 * height of the hips' lift in meters, water says it's the water jump, and wade is how deep in
 * the pit the feet are.
 * @param {Race} race @param {{ s: number, done: boolean, nj?: number }} r a runner, or a relay runner waiting
 * @returns {{ u: number, h: number, water: boolean, on?: boolean, wade?: number }|null}
 */
export function jumpPose(race, r) {
  const S = race.steeple;
  if (!S || r.done) return null;
  const H = S.height;
  for (const X of [S.jumps[r.nj ?? 0], S.jumps[Math.max(0, (r.nj ?? 0) - 1)]]) {
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- past the last jump
    if (!X) continue;
    const d = r.s - X.at;
    if (!X.water && d > -1.7 && d < 1.5) { const u = (d + 1.7) / 3.2; return { u,
        h: Math.sin(u * Math.PI) * (H * 0.55 + 0.12), water: false }; }
    if (!X.water || d <= -1.6 || d >= 4.4) continue;
    // up onto the barrier (one foot on the rail), push off, and land in the water
    if (d < 0) { const u = (d + 1.6) / 1.6; return { u: u * 0.4,
        h: smooth(u) * (H + 0.1), water: true, on: d > -0.5 }; }
    if (d < 2.6) { const u = d / 2.6; return { u: 0.4 + u * 0.4,
        h: H + 0.1 + Math.sin(u * Math.PI) * 0.35 - u * (H + 0.1 + 0.25), water: true }; }
    const u = (d - 2.6) / 1.8;
    return { u: 0.8 + u * 0.2, h: -0.25 * (1 - u), water: true, wade: 1 - u };
  }
  return null;
}

/**
 * Each step: the line into a barrier, the jump and what it cost, falls, wet shoes. Called
 * once per runner, after the effort and the lateral move, with the speed about to be run;
 * returns that speed.
 * @param {Race} race @param {Runner} r @param {number} v @param {number} _dt
 */
export function steepleStep(race, r, v, _dt) {
  const J0 = /** @type {Steeple} */ (race.steeple).jumps, nj = cleared(race, r, J0);
  // a stride of wet spikes after the water
  if (r.wet != null && r.s - r.wet < JUMP.wetM + 4) v *= JUMP.wet;
  if (r.jmp && r.s > r.jmp.to) r.jmp = null;
  if (r.jmp) v *= r.jmp.f;
  if (nj >= J0.length || r.fall) return v;
  const J = J0[nj], d = J.at - r.s;
  if (d < 40) runIn(race, r, d);
  if (!r.jmp && d <= kindOf(J).pre && d > -0.1) v *= jump(race, r, J, v).f;
  return v;
}
/** Over these ones: the cost was set on the run-in. @param {Race} race @param {Runner} r @param {Jump[]} J0 */
function cleared(race, r, J0) {
  let nj = r.nj ?? 0;
  while (nj < J0.length && r.s > J0[nj].at + 0.2) {
    const J = J0[nj++];
    r.nj = nj;
    if (r.jmp?.J === J && r.jmp.fall) race.fallDown(r, J.water ? 'water' : 'barrier');
    if (J.water) r.wet = J.at;
  }
  r.nj = nj;
  return nj;
}

/**
 * The run-in: barriers span lanes one to three, so everyone funnels in; a runner whose view
 * of the barrier is blocked by the back in front moves to see it.
 * @param {Race} race @param {Runner} r @param {number} d meters to the barrier
 */
function runIn(race, r, d) {
  const view = race.runners.some((q) => q !== r && !q.done && q.s - r.s > 0.3 && q.s - r.s < 2.0 &&
      Math.abs(q.l - r.l) < 0.55);
  r.blindJump = view;
  if (d > 3 && d < 22 && view && !(r.isPlayer && !r.ctrl?.auto)) {
    const left = r.l - 0.75, right = r.l + 0.75;
    /** @param {number} l */
    const ok = (l) => l > 0.4 && l < 3.35 && !race.runners.some((q) => q !== r && !q.done &&
        Math.abs(q.s - r.s) < 2.5 && Math.abs(q.l - l) < 0.5);
    if (race.rng.next() < 0.25 + 0.6 * (r.ath.a.iq || 50) / 100) {
      if (ok(right)) r.lt = right;
      else if (ok(left)) r.lt = left;
      r.passT = Math.max(r.passT, 0.9);
    }
  }
  r.lt = Math.min(r.lt, 3.3);
  if (d < 6) r.l = Math.min(r.l, 3.45);
}

/**
 * Over the jump: what it costs in time and in the tank, and whether it brings the runner down.
 * @param {Race} race @param {Runner} r @param {Jump} J @param {number} v
 */
function jump(race, r, J, v) {
  const K = kindOf(J), hrd = hurdling(r.ath), tired = clamp(1 - r.w / r.ph.dprime, 0, 1), Z = K.pre + K.post;
  // a woman's barrier is 762 mm to a man's 914: lower for her height, so a little cheaper
  // (not for the pro women, whose own track calibration says what it costs: DIVISIONS)
  const skill = clamp(1 + (60 - hrd) * 0.012, 0.55, 1.6) * (r.ath.sex === 'F' ? race.div.track?.jump ?? JUMP.f : 1);
  let loss = K.loss * skill * (1 + 0.55 * tired * tired + (r.bonk ? 0.25 : 0)) * (r.blindJump ? K.blind : 1);
  loss *= clamp(1 + race.rng.normal(0, 0.12), 0.75, 1.5);
  /** @type {NonNullable<Runner['jmp']>} */
  const jmp = { J, to: J.at + K.post, f: Z / (Z + loss * Math.max(2, r.v || v)), loss };
  r.jmp = jmp;
  r.w = Math.max(0, r.w - K.w * skill * (1 + tired));
  // falls: rare, likelier tired, late, in a pack, with a blocked view and for a poor hurdler
  let pf = JUMP.fall * K.fall * (1 + 2.5 * tired) * (1 + r.s / race.D) * clamp(1 + (60 - hrd) / 40, 0.4, 2.2);
  pf *= r.blindJump ? 3.5 : 1;
  const pack = race.runners.filter((q) => q !== r && !q.done && Math.abs(q.s - r.s) < 2.5).length;
  pf *= 1 + 0.25 * Math.min(6, pack);
  if (race.rng.next() < pf) { jmp.fall = true; r.jumpFalls = (r.jumpFalls ?? 0) + 1; }
  r.jumps ??= { n: 0, lost: 0 };
  r.jumps.n++; r.jumps.lost += loss;
  if (r.isPlayer) jumpLog(race, r, J, loss);
  return jmp;
}
/** How the jump went, for the player. @param {Race} race @param {Runner} r @param {Jump} J @param {number} loss */
function jumpLog(race, r, J, loss) {
  if (r.blindJump && race.t - (r.blindLogT ?? -99) > 45) {
    r.blindLogT = race.t;
    race.log(`Saw the ${kindOf(J).name} late, ${loss.toFixed(1)} s lost.`, 'player', r);
  } else if (J.water && J.n === /** @type {Steeple} */ (race.steeple).jumps.length - 1) {
    const how = loss < 1 ? 'Clean over the last water.' : `Heavy landing in the last water, ${loss.toFixed(1)} s lost.`;
    race.log(how, 'player', r);
  }
}

/**
 * The player's line on the HUD for the next barrier: how far, and whether they can see it.
 * @param {Race} race @param {Runner} r @param {'full'|'hints'|'none'} assist the HUD's assist level
 * @returns {{ text: string, cls: string }|null}
 */
export function steepleCue(race, r, assist = 'hints') {
  const S = race.steeple;
  if (!S || r.done || r.fall) return null;
  if (r.wet != null && r.s > r.wet + 3 && r.s - r.wet < JUMP.wetM) return { text: 'Wet spikes', cls: 'jump' };
  return barrierCue(S, r, assist);
}
/** @param {Steeple} S @param {Runner} r @param {'full'|'hints'|'none'} assist */
function barrierCue(S, r, assist) {
  const J = S.jumps.at(r.nj ?? 0), d = J ? J.at - r.s : -1;
  if (!J || d > 60 || d < 0) return null;
  const text = `${J.water ? 'Water jump' : 'Barrier'} in ${Math.max(1, Math.round(d))} m`;
  if (d >= 40) return { text, cls: 'jump' };
  if (r.blindJump) return { text: `${text}, move out`, cls: 'warn' };
  if (assist !== 'full') return { text, cls: 'jump' };
  return { text: text + (J.water ? ', foot on top' : ', hold your stride'), cls: 'jump' };
}

/** Commentary at the water: the leaders through the last water jump. @param {Race} race */
export function steepleCommentary(race) {
  const S = race.steeple, L = race.order.find((r) => !r.done);
  if (!S || !L) return;
  const last = S.jumps.filter((j) => j.water).pop();
  if (!last || race.talk.water || L.s <= last.at + 4) return;
  race.talk.water = true;
  const sec = race.order.at(1), gap = sec ? (L.s - sec.s) / Math.max(1, L.v) : 9;
  let how = `${Math.round(gap)} s clear`;
  if (sec && gap < 0.4) how = `side by side with ${shortName(sec.ath)}`;
  else if (sec && gap < 1.5) how = `a stride up on ${shortName(sec.ath)}`;
  race.log(`${shortName(L.ath)} over the last water jump ${how}. ${Math.round(race.D - L.s)} m to go.`, 'split', L);
}

/** The race's opening line for these events. @param {Race} race */
export function introLine(race) {
  const S = race.steeple, lap = race.track.lap, n = race.runners.length;
  const head = `${race.course.name}. ${race.div.label}`, starters = `${n} starter${n === 1 ? '' : 's'}.`;
  if (S) {
    // the part-lap from the start
    const laps = Math.floor(race.track.D / lap), part = Math.round(realAt(race, race.track.D - laps * lap));
    const jumps = `${S.barriers} barriers and ${S.water} water jumps`;
    return `${head}, ${EVENTS[race.ev ?? 0]?.name}, ${laps} laps and ${part} m. ${jumps}. ${starters}`;
  }
  const two = lap === 400 ? 'Two' : Math.round(800 / lap);
  if (race.evt?.lanes) return `${head}, 800 m. ${two} laps, lanes to the break. ${starters}`;
  if (race.ev === 1000) return `${head}, 1000 m, ${Math.round(1000 / lap)} laps from a waterfall start. ${starters}`;
  if (race.start?.groups === 2) return `${head}, ${EVENTS[race.ev ?? 0]?.name ?? ''}. A big field: two groups on the start, the outer one holding the outside lanes to the break. ${starters}`;
  return null;
}

// --- the 800 m ---------------------------------------------------------------------------
/**
 * One bend in lanes (indoors, on a 200 m oval, that is the first 65 m). Each lane starts far
 * enough ahead to make up the extra ground it covers on the bend (the engine's own bend
 * geometry), and everyone may cut in at the break line at the end of the bend.
 * @param {Race} race
 */
function setupLanes(race) {
  const tr = race.track, g = ovalOf(race.course), LANE = g.laneW;
  const bend = tr.sections.find((x) => /turn|bend/i.test(x.name) && x.end > 5);
  const B = bend ? bend.end : 115.6;
  /** @param {number} j */
  const off = (j) => LANE * (j + 0.5) - tr.widthAt(0) / 2;
  /** @param {number} o */
  const ground = (o) => { let m = 0; for (let s = 0; s < B; s += 0.25) m += 0.25 * tr.lineFactor(s, o); return m; };
  /** @param {number} o @param {number} need */
  const march = (o, need) =>
      { let s = 0, m = 0; while (m < need) { m += 0.25 * tr.lineFactor(s, o); s += 0.25; } return s; };
  const nl = Math.max(1, Math.min(g.lanes, Math.floor(tr.widthAt(0) / LANE + 0.01)));
  const ref = ground(off(0)), st = [0];
  for (let j = 1; j < nl; j++) st[j] = march(off(j), ground(off(j)) - ref);
  race.lanes = { B, st, n: nl, laneC: (j) => LANE * (j + 0.5) };
}
// --- the waterfall start ------------------------------------------------------------------
/**
 * Every track race not run in lanes starts on a waterfall: one curved line across the track,
 * each spot far enough ahead of the one inside it to make up the ground it gives away cutting
 * in to the curb (the engine's own bend geometry, run to the end of the first bend). A big
 * field (more than 12) is split as the rules allow for distance races: about two thirds on the
 * main line, the rest on a second waterfall across the outer half of the track, set forward by
 * the stagger for the outer half over that first bend; that group keeps to the outer half
 * until the break line at the end of the bend. More runners than fit across a line stand in a
 * second row behind it.
 * @param {Race} race @returns {boolean} whether the field was placed
 */
export function waterfallGrid(race) {
  const tr = race.track, w = tr.widthAt(0), n = race.runners.length;
  if (!race.course.track || n < 2 || w < 2) return false;
  // the first bend run properly (a 1500 starts with the last few meters of one)
  const bend = tr.sections.find((x) => /turn|bend/i.test(x.name) && x.end - Math.max(0, x.start) > 40);
  const B = Math.min(bend ? bend.end : 115.6, tr.D * 0.5), C = Math.max(30, B);
  const lo = 0.45, half = w * 0.5;
  /** ground covered from offset l0 (from the inside edge), running straight in to `to` by C meters, then on around the bend there
   * @param {number} l0 @param {number} to */
  const ground = (l0, to) => {
    let m = 0;
    for (let s = 0; s < C; s += 0.5) m += 0.5 * tr.lineFactor(s, to + (l0 - to) * (1 - s / C) - half);
    return m + Math.hypot(C, l0 - to) - C;
  };
  /** how far ahead a spot at l0 starts, against the curb's spot on the same line @param {number} l0 @param {number} to */
  const ahead = (l0, to) => Math.max(0, ground(l0, to) - ground(to, to));
  // the outer group's line: set forward by the ground the outer half gives away over the bend
  /** @param {number} o */
  const bendGround = (o) => { let m = 0; for (let s = 0; s < B; s += 0.25) m += 0.25 * tr.lineFactor(s, o - half); return m; };
  // (the rules allow it from 1000 m up, not for the 1500; US meets use it for the 1600 and 3200)
  const nOut = n > 12 && w >= 5 && race.ev !== 1500 ? Math.round(n * 0.35) : 0;
  const order = race.rng.shuffle([...race.runners]);
  const outer = order.slice(0, nOut), main = order.slice(nOut);
  /** @param {import('./types.js').Runner[]} grp @param {number} a @param {number} b @param {number} s0 @param {number} to */
  const place = (grp, a, b, s0, to) => {
    const per = Math.max(1, Math.floor((b - a) / 0.62) + 1), rows = Math.ceil(grp.length / per);
    grp.forEach((r, k) => {
      const row = Math.floor(k / per), inRow = Math.min(per, grp.length - row * per), col = k % per;
      const l = inRow > 1 ? a + ((b - a) * col) / (inRow - 1) : a + (b - a) * 0.5;
      r.l = r.lt = l + (row % 2) * 0.3;
      r.s = s0 + ahead(l, to) - row * 1.1;
      r.laneBias = clamp((l - lo) / Math.max(1, w - 0.9), 0, 1);
      r.alley = nOut ? grp === outer : undefined;
    });
    return rows;
  };
  place(main, lo, nOut ? w * 0.62 : w - 0.45, 0, lo);
  if (nOut) place(outer, half + 0.35, w - 0.45, bendGround(half + 0.35) - bendGround(lo), half + 0.35);
  race.start = { B, half: nOut ? half + 0.35 : 0, groups: nOut ? 2 : 1 };
  return true;
}
/** The outer group of a split start keeps to the outer half until the break. @param {Race} race @param {Runner} r */
export function alleyStep(race, r) {
  const G = race.start;
  if (!G?.half || !r.alley || r.s >= G.B) return;
  if (r.lt < G.half) r.lt = G.half;
  if (r.l < G.half - 0.2) r.l = G.half - 0.2;
}

/**
 * The draw: seeded runners in the middle lanes (4, 5, 3, 6, then outward); two to a lane in
 * the outer lanes once there are more runners than lanes.
 * @param {Race} race
 */
export function laneGrid(race) {
  const G = race.lanes;
  if (!G) return false;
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
/** Keep runners in their lanes until the break line. @param {Race} race @param {Runner} r */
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
/** @param {number|null|undefined} ev */
export const isShortEv = (ev) => ev === 800 || ev === 1000;
/** @type {Record<number, { out: Record<Tactic, number>, kick: Record<Tactic, number> }>} */
const SHORT = {
  800: { out: { front: 1.17, kick: 1.1, pack: 1.14, even: 1.14 },
    kick: { front: 200, kick: 280, pack: 240, even: 240 } },
  1000: { out: { front: 1.12, kick: 1.05, pack: 1.08, even: 1.08 },
    kick: { front: 230, kick: 320, pack: 270, even: 270 } },
};
/** @type {Record<Tactic, number>} */
const MID = { front: 1.01, kick: 0.985, pack: 1, even: 1 };
/** @param {Race} race @param {Runner} r @param {number} _tgt */
export function pace800(race, r, _tgt) {
  const ph = r.ph, dRem = race.D - r.s, cs = race.csNow(r), P = SHORT[race.ev ?? 800] ?? SHORT[800];
  // the even pace that empties the tank at the line
  const sus = Math.min(ph.vmax, cs / Math.max(0.02, 1 - r.w / race.remE(r)));
  // the last 200-300 m: everything that's left. Nobody really speeds up at the end of an
  // 800; whoever slows down least wins it, unless they've saved enough for a true kick.
  if (dRem < P.kick[r.tactic]) return Math.min(ph.vmax, sus * 1.01,
      race.effortRef(r) * ((r.tactic === 'kick' ? 1.02 : 0.99) + (r.kickOpen ? 0.015 : 0)));
  // out hard for position and the break, then the back straight, then the second lap
  if (r.s < 200) return Math.min(ph.vmax, sus * P.out[r.tactic]);
  const base = sus * (r.s < race.D / 2 ? 1 : 0.99) * MID[r.tactic];
  // hang on to the group ahead: an 800 is a race of position
  const ahead = race.groupAhead(r, 6);
  if (!ahead || r.tactic === 'front') return base;
  return Math.min(ph.vmax, Math.max(base * 0.98, Math.min(base * 1.03, ahead.v * race.track.cost(r.s, ph) * 1.002)));
}

// The 800's tank. The model's track calibration is built for the 1500 and up; over two laps
// it gives everyone below world class a little too much reserve (calibrated so 800 m winners
// land near real times at every level). The 1000 sits between: calibrated so the same field
// runs it about 1.31 times its 800 time, as the world's best do (2:11.96 and 1:40.91 outdoors).
/** @type {Record<number, { base: number, f: number, vmax: number }>} */
const TANK = { 800: { base: 0.77, f: 1.09, vmax: 1.08 }, 1000: { base: 0.85, f: 1.09, vmax: 1.04 } };
/** @param {Race} race @param {Physiology} ph @param {Athlete} ath */
export function eventPhysiology(race, ph, ath) {
  if (race.ev === 800 || race.ev === 1000) shortTank(ph, ath, TANK[race.ev]);
}
/** The 800's tank, for a relay's 800 m leg. @param {Physiology} ph @param {Athlete} ath */
export const tank800 = (ph, ath) => shortTank(ph, ath, TANK[800]);
/** @param {Physiology} ph @param {Athlete} ath @param {{ base: number, f: number, vmax: number }} E */
function shortTank(ph, ath, E) {
  ph.dprime *= E.base * (ath.sex === 'F' ? E.f : 1);
  ph.vmax *= E.vmax; // the first 200 of an 800 is close to a sprint
}

// --- fields: specialists ---------------------------------------------------------------
/**
 * How well suited a runner is to an event, from their ratings: 800 runners need speed and a
 * kick, 10,000 runners the engine, steeplers can hurdle.
 * @param {Athlete} ath @param {number|string} ev
 */
export function eventFit(ath, ev) {
  const a = ath.a, m = evMeters(ev);
  const short = (a.spd + a.kck) / 2 - a.end;
  let k = a.end;
  if (m <= 800) k += 0.6 * short;
  else if (m <= 1700) k += 0.25 * short;
  else if (m >= 9000) k -= 0.2 * short;
  if (isSteeple(ev)) k += 0.25 * (hurdling(ath) - 50);
  return k;
}
/**
 * The runners of a field best suited to an event, made specialists of it. Generated ones with no hurdling of their own yet get theirs
 * here from their name: by their id, new at every making, a steeplechase had other runners on every machine, and nobody could join one online.
 * @template {{ ath: Athlete }} E @param {E[]} entrants @param {number} ev @param {RNG} rng @param {number} need @param {string} tier @returns {E[]}
 */
export function pickSpecialists(entrants, ev, rng, need, tier) {
  if (isSteeple(ev)) for (const { ath } of entrants) ath.hrd ??= hurdling({ a: ath.a, last: `${ath.first} ${ath.last}` });
  const picked = entrants.map((e) => ({ e, k: eventFit(e.ath, ev) + rng.normal(0, 1.5) })).sort((a, b) => b.k - a.k).slice(0, need).map((x) => x.e);
  for (const e of picked) specialize(e.ath, ev, rng, tier);
  return picked;
}
// How far the front of a high school field is ahead of what its level draws, by the meet's level: a sectional, a State
// or the big invitationals, the nationals. A league meet's is as it's drawn.
const FRONT = /** @type {[number, number][]} */ ([[3, 0], [5, 5], [12, 9], [99, 7.5]]);
/**
 * High school's best are a long way ahead of the rest (a State's 1600 is won in 4:05 to 4:18, its middle runs 4:34):
 * the front of a picked field, best first, is faster by an amount that fades to nothing at its middle. Some years
 * have a better front than others. It draws nothing from the race's own luck.
 * @param {import('./types.js').Entrant[]} picked @param {string} tier @param {number} lvl
 */
export function liftFront(picked, tier, lvl) {
  const most = tier === 'hs' ? FRONT.find(([lim]) => lvl <= lim)?.[1] ?? 0 : 0, half = picked.length / 2;
  if (!most) return;
  const year = new RNG(hashStr(picked.map((e) => e.ath.last).join(','))).range(0.6, 1.3);
  for (let i = 0; i < half; i++) {
    const a = picked[i].ath.a, d = most * year * (1 - i / half);
    for (const k of /** @type {const} */ (['end', 'spd', 'kck'])) a[k] = Math.max(a[k], Math.min(k === 'end' ? 89 : 93, Math.round(a[k] + d)));
  }
}
/**
 * A picked field, best first, made as fast as a real one: its first runner's fit for the event is about `win` and its
 * eighth's about `eighth`, the rest on the same line, each a little off it, and the whole front better some years.
 * @param {import('./types.js').Entrant[]} picked @param {number} ev @param {number} win @param {number} eighth @param {RNG} rng
 * @param {number} [top] no rating over this
 */
// eslint-disable-next-line max-params -- the race, its two marks and its luck
export function setFront(picked, ev, win, eighth, rng, top = 95) {
  const year = rng.normal(0, 0.8), step = (win - eighth) / 7;
  for (const [i, { ath }] of picked.entries()) {
    const d = win - step * i + year * Math.max(0, 1 - i / 7) + rng.normal(0, 1) - eventFit(ath, ev);
    for (const k of /** @type {const} */ (['end', 'spd', 'kck'])) ath.a[k] = clamp(Math.round(ath.a[k] + d), 15, top);
  }
}
/** @type {Record<string, number>} a steepler's hurdling, by level */
const HRD = { hs: 48, college: 64, pro: 72 };
/**
 * Make a generated runner into a specialist for the event they've entered: an 800 runner
 * trades a little engine for speed, a miler a little, a steepler has learned to hurdle.
 * @param {Athlete} ath @param {number|string} ev @param {RNG} rng
 */
export function specialize(ath, ev, rng, tier = 'college') {
  const a = ath.a, m = evMeters(ev);
  /** @param {number} x */
  const c = (x) => clamp(Math.round(x), 20, 99);
  if (m <= 800) { a.spd = c(a.spd + 4 + rng.normal(0, 2)); a.kck = c(a.kck + 4 + rng.normal(0, 2)); }
  else if (m <= 1700) a.kck = c(a.kck + 2);
  if (isSteeple(ev)) {
    const h = Math.round(clamp(rng.normal(HRD[tier] ?? 64, 9), 30, 95));
    if (!ath.star) ath.hrd = h; // a star's hurdling is their own
  }
  ath.spec = ev;
  return ath;
}
