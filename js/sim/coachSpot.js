// On the course: a coach (team manager) on race day is one person standing at one spot by the
// tape. The race has a few real places to stand (the foot of the big climb, the top of it, the
// mud, 1K to go...), and getting from one to another is a jog across the infield that takes
// real race time, so you can't be everywhere. When one of your runners comes past, you can
// shout one thing to them, and only a runner within earshot hears it:
//   up    "Move up now"   a push for a minute (the race model's coach call, race.js ORDER_K)
//   hold  "Hold, relax"   settle for 50 s: save it for later
//   tuck  "Tuck in"       sit on the runner just ahead for a minute: their pace, in their shelter
//   go    "Go"            in the last GO_M only: kick for the line from here (race.call 'go')
// Whether they take it depends on who they are (personality) and how much they believe in you
// (buy-in); a runner who's hurting can't answer "move up". Everything goes through the race
// model, so the effect is the pace run, the reserve spent and the shelter found.
//
// The race keeps the coach in race.onCourse (null: nobody on the course), stepped by race.step.
// Rolls come from the coach's own seeded stream, so the rest of the race is the same with or
// without one. The results page gets a line per shout (shoutLines).

import { clamp, ordinal, RNG, hashStr } from '../util.js';
import { shortName } from './athlete.js';
import { climbsOf } from './climbs.js';
import { GO_M } from './race.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./race.js').Race} Race */
/** @typedef {'up' | 'hold' | 'tuck' | 'go'} ShoutKind */
/**
 * A place to stand: label (a word or two, for a button), name (in full), p its lap meter, x, y
 * where the coach stands (plan meters, beside the tape), side (-1 left of the running line, 1
 * right), passes: the race meters where the runners go by it (more than one on a lapped course).
 * @typedef {{ label: string, name: string, p: number, x: number, y: number, side: number, passes: number[] }} Spot
 */
/**
 * @typedef {{ id: string, kind: ShoutKind, spot: string, s: number, t: number, place: number, took: boolean,
 *   why: string, after: number | null, w: number, fit: boolean }} Shout (after: place a minute later; w: reserve when told;
 *   fit: the call fitted how they were running)
 * @typedef {{ teamId: string, spots: Spot[], at: number | null, move: { x0: number, y0: number, to: number, t0: number, t1: number } | null,
 *   x: number, y: number, shouts: Shout[], heard: Set<string>, queue: Map<string, ShoutKind>, rng: RNG,
 *   stood: number[], moves: number, said: { id: string, kind: ShoutKind, t: number } | null }} Coach
 * (heard: runner@pass keys already shouted at; queue: a shout picked as a runner comes up, given when they're in
 * earshot; stood: the spots stood at; said: the last shout, for the picture)
 */

/** earshot: from this far before the spot to this far past it (m) */
export const EAR_BEFORE = 35, EAR_AFTER = 12;
/** a runner this far out is coming up: the screen gets ready (m) */
export const SEE = 130;
/** the coach's jog across the infield (m/s), the way around anything in it, and getting going */
const JOG = 3.4, DETOUR = 1.15, SETOFF = 5;
/** how long a call lasts, race seconds */
const UP_T = 60, HOLD_T = 50, TUCK_T = 60;
/** a call taken is worth a little in itself: the coach's voice lifts them for this long */
const LIFT_T = 60;
/** the lift, by personality: racers love being told to race, worriers to relax */
/** @type {Record<ShoutKind, Partial<Record<string, number>>>} */
const LIFT_P = { up: { racer: 0.003, leader: 0.002 }, go: { racer: 0.004, leader: 0.002 }, hold: { worrier: 0.004 }, tuck: { steady: 0.002 } };
/**
 * Verbal encouragement is worth a little: critical speed up by about 1% for a minute (0.4% to 1.8%), more the
 * more they believe in you. @param {Runner} r @param {ShoutKind} kind @param {string} pers
 */
const liftOf = (r, kind, pers) => 0.004 + 0.01 * buyOf(r) + (LIFT_P[kind][pers] ?? 0);
/** after a shout, the place a minute later is its effect */
const AFTER_T = 60;

/** @type {Record<ShoutKind, { say: string, label: string, past: string }>} */
export const SHOUTS = {
  up: { say: 'Move up now!', label: 'Move up', past: 'move up' },
  hold: { say: 'Hold it, relax.', label: 'Hold', past: 'hold and relax' },
  tuck: { say: 'Tuck in!', label: 'Tuck in', past: 'tuck in' },
  go: { say: 'Go now, all the way in', label: 'Go', past: 'go for the line' },
};
// How readily each personality (game/coaching.js PERS) takes each call, on top of buy-in
/** @type {Record<ShoutKind, Partial<Record<string, number>>>} */
const HEED = {
  up: { racer: 0.15, leader: 0.1, grinder: 0.05, worrier: -0.1, free: -0.15 },
  hold: { worrier: 0.15, steady: 0.05, leader: 0.05, racer: -0.15, free: -0.2 },
  tuck: { steady: 0.1, grinder: 0.05, worrier: 0.05, leader: -0.05, free: -0.15 },
  go: { racer: 0.2, leader: 0.1, worrier: -0.05 },
};
/** how hard a push is, by personality: racers go hardest, worriers least */
/** @type {Partial<Record<string, number>>} */
const UP_K = { racer: 1.045, worrier: 1.03 };

/** @param {Runner} r */
const persOf = (r) => /** @type {{ pers?: string }} */ (r.ath).pers ?? 'steady';
/** @param {Runner} r */
const buyOf = (r) => { const b = /** @type {{ buy?: number }} */ (r.ath).buy; return typeof b === 'number' ? clamp(b, 0, 1) : 0.6; };

// --- where to stand ---------------------------------------------------------------------------
/**
 * The places to stand on this course, in the order the race comes to them: the foot and top of
 * the biggest climb, 1K to go, the mud, the woods, halfway, the last 400. Five at most, none on
 * top of another. A track race has none.
 * @param {Race} race @returns {Spot[]}
 */
export function courseSpots(race) {
  const tr = race.track, D = race.D, plan = race.plan, lap = tr.lap;
  if (race.course.track || !plan || D < 1500) return [];
  /** @type {{ label: string, name: string, s: number }[]} */
  const want = [];
  const cl = [...climbsOf(tr)].filter((c) => c.foot > 150 && c.crest < D - 100).sort((a, b) => b.rise - a.rise);
  const big = cl[0];
  if (big) want.push({ label: 'Hill foot', name: `Foot of the climb, ${big.name}`, s: big.foot - 15 });
  if (D > 2500) want.push({ label: '1K to go', name: `1K to go, ${tr.sectionAt(D - 1000).name}`, s: D - 1000 });
  if (big) want.push({ label: 'Hilltop', name: `Top of the climb, ${big.name}`, s: big.crest + 10 });
  const sec = (/** @type {string} */ t) => tr.sections.find((x) => x.terrain === t && x.start > 300 && x.start < D - 300);
  const mud = sec('mud'), woods = sec('woods');
  if (mud) want.push({ label: 'Mud', name: mud.name, s: mud.start + 10 });
  if (woods) want.push({ label: 'Woods', name: `Into the woods, ${woods.name}`, s: woods.start });
  want.push({ label: 'Halfway', name: `Halfway, ${tr.sectionAt(D / 2).name}`, s: D / 2 });
  want.push({ label: 'Last 400', name: `400 m to go, ${tr.sectionAt(D - 400).name}`, s: D - 400 });
  if (cl[1]) want.push({ label: 'Hill 2', name: `Foot of the climb, ${cl[1].name}`, s: cl[1].foot - 15 });
  /** @type {Spot[]} */
  const out = [];
  const loop = !plan.open || !!plan.link;
  for (const w of want) {
    const p = Math.round(tr.lapPos(clamp(w.s, 0, D)));
    const at = stand(race, p);
    const far = out.every((o) => {
      let dp = Math.abs(o.p - p);
      if (loop) dp = Math.min(dp, lap - dp);
      return dp >= 150 && Math.hypot(o.x - at.x, o.y - at.y) >= 50;
    });
    if (!far) continue;
    out.push({ label: w.label, name: w.name, p, ...at, passes: passesAt(race, p) });
    if (out.length >= 5) break;
  }
  return out.filter((x) => x.passes.length).sort((a, b) => a.passes[0] - b.passes[0]);
}
/**
 * Where the coach stands for lap meter p: beside the tape on the inside of the loop (the infield
 * they cross to get anywhere), a couple of meters back.
 * @param {Race} race @param {number} p
 */
function stand(race, p) {
  const P = race.plan, n = P.X.length, i = clamp(p | 0, 0, n - 1);
  let cx = 0, cy = 0;
  for (let k = 0; k < n; k += 10) { cx += P.X[k]; cy += P.Y[k]; }
  const m = Math.ceil(n / 10); cx /= m; cy /= m;
  // the normal to the line, and which way the middle of the course is
  const nx = -P.TY[i], ny = P.TX[i], into = (cx - P.X[i]) * nx + (cy - P.Y[i]) * ny >= 0 ? 1 : -1;
  const off = (P.hwL[i] ?? 3) + 2.5;
  return { x: P.X[i] + nx * into * off, y: P.Y[i] + ny * into * off, side: into };
}
/** The race meters where the field passes lap meter p. @param {Race} race @param {number} p */
function passesAt(race, p) {
  const tr = race.track, lap = tr.lap, R = race.course.route, /** @type {number[]} */ out = [];
  if (R) { // (each time a real route comes by there)
    for (let s = R.same[clamp(p, 0, tr.D)]; s >= 0; s = R.again[s]) if (s >= 60 && s <= race.D - 30) out.push(s);
    return out;
  }
  for (let s = p - tr.offset; s <= race.D - 30; s += lap) if (s >= 60 && tr.linkAt(s) < 0) out.push(s);
  return out;
}

// --- the coach ------------------------------------------------------------------------------------
/**
 * Put a coach on the course for a team: at spot `at` (default: the first climb's foot, or the first
 * spot). Null when the course has nowhere to stand.
 * @param {Race} race @param {string} teamId @param {number} [at] @returns {Coach | null}
 */
export function setupCoach(race, teamId, at) {
  const spots = courseSpots(race);
  if (!spots.length) { race.onCourse = null; return null; }
  const def = Math.max(0, spots.findIndex((x) => x.label === 'Hill foot'));
  const i = at != null && at >= 0 && at < spots.length ? at : def;
  /** @type {Coach} */
  const c = { teamId, spots, at: i, move: null, x: spots[i].x, y: spots[i].y, shouts: [], heard: new Set(), queue: new Map(),
    rng: new RNG(hashStr(`${race.cfg.seed ?? 0}:${teamId}:coach`)), stood: [i], moves: 0, said: null };
  race.onCourse = c;
  return c;
}
/** Seconds to jog from where the coach is to spot i. @param {Race} race @param {number} i */
export function walkTime(race, i) {
  const c = race.onCourse;
  if (!c) return 0;
  const s = c.spots[i];
  if (c.at === i && !c.move) return 0;
  return SETOFF + (Math.hypot(s.x - c.x, s.y - c.y) * DETOUR) / JOG;
}
/**
 * Go and stand somewhere else: before the gun you're simply there; in the race it's a jog, and
 * nobody hears you on the way.
 * @param {Race} race @param {number} i
 */
export function moveCoach(race, i) {
  const c = race.onCourse;
  if (!c || i < 0 || i >= c.spots.length || (c.at === i && !c.move) || c.move?.to === i) return;
  if (race.t <= 0) { c.at = i; c.x = c.spots[i].x; c.y = c.spots[i].y; c.stood = [i]; c.queue.clear(); return; }
  const dt = walkTime(race, i);
  c.move = { x0: c.x, y0: c.y, to: i, t0: race.t, t1: race.t + dt };
  c.at = null; c.moves++; c.queue.clear();
}
/**
 * The coach's step (race.step): the jog, a shout picked earlier given once its runner is in
 * earshot, and each shout's place a minute later.
 * @param {Race} race
 */
export function coachStep(race) {
  const c = race.onCourse;
  if (!c) return;
  const m = c.move;
  if (m) {
    const s = c.spots[m.to], u = clamp((race.t - m.t0) / Math.max(0.1, m.t1 - m.t0), 0, 1);
    c.x = m.x0 + (s.x - m.x0) * u; c.y = m.y0 + (s.y - m.y0) * u;
    if (u >= 1) { c.move = null; c.at = m.to; c.stood.push(m.to); }
  }
  if (c.queue.size) {
    for (const [id, kind] of c.queue) {
      const r = race.runners.find((x) => x.ath.id === id);
      if (!r || r.done) { c.queue.delete(id); continue; }
      const e = earshot(race, r);
      if (e?.k === 'ear') { c.queue.delete(id); shout(race, r, kind); }
      else if (!e) c.queue.delete(id); // (gone by)
    }
  }
  for (const sh of c.shouts) {
    if (sh.after != null || race.t < sh.t + AFTER_T) continue;
    const r = race.runners.find((x) => x.ath.id === sh.id);
    if (r) sh.after = r.done ? r.place : r.curPlace;
  }
}

/**
 * Where a runner is against the coach: coming up ('coming'), within earshot ('ear'), or null
 * (nowhere near, or the coach is on the move). key: the runner at this pass, one shout a pass.
 * @param {Race} race @param {Runner} r @returns {{ k: 'coming' | 'ear', d: number, key: string, done: boolean } | null}
 */
export function earshot(race, r) {
  const c = race.onCourse;
  if (c?.at == null || c.move || r.done || r.teamId !== c.teamId) return null;
  const sp = c.spots[c.at];
  for (let j = 0; j < sp.passes.length; j++) {
    const d = r.s - sp.passes[j];
    if (d < -SEE || d > EAR_AFTER) continue;
    const key = `${r.ath.id}@${c.at}:${j}`;
    return { k: d < -EAR_BEFORE ? 'coming' : 'ear', d, key, done: c.heard.has(key) };
  }
  return null;
}
/**
 * The team's runners near the coach now, nearest the spot first; those already shouted at this
 * pass are left out.
 * @param {Race} race @returns {{ r: Runner, k: 'coming' | 'ear', d: number, key: string }[]}
 */
export function nearCoach(race) {
  const c = race.onCourse;
  if (c?.at == null || c.move) return [];
  /** @type {{ r: Runner, k: 'coming' | 'ear', d: number, key: string }[]} */
  const out = [];
  for (const r of race.runners) {
    if (r.teamId !== c.teamId || r.done) continue;
    const e = earshot(race, r);
    if (e && !e.done) out.push({ r, k: e.k, d: e.d, key: e.key });
  }
  return out.sort((a, b) => b.d - a.d);
}
/** Which calls make sense for this runner here: Go only in the last GO_M. @param {Race} race @param {Runner} r @returns {ShoutKind[]} */
export function shoutsFor(race, r) {
  return race.legEnd(r) - r.s < GO_M ? ['go', 'tuck', 'hold'] : ['up', 'tuck', 'hold'];
}

/**
 * How a runner looks from the side: their effort against the even pace that would empty the tank
 * at the line (q), their reserve (f), in a word, and which calls fit them now. A call that fits
 * lifts them; one that doesn't is only the pace change (pushing a runner over their limit costs).
 * @param {Race} race @param {Runner} r
 */
export function readRunner(race, r) {
  const f = r.w / r.ph.dprime, q = r.vEq / Math.max(0.1, race.sustainable(r)), dRem = race.legEnd(r) - r.s;
  let word = 'on their limit';
  if (r.bonk) word = 'blown up';
  else if (q < 0.985) word = 'running within themselves';
  else if (q > 1.02) word = 'over their limit';
  const ahead = race.groupAhead(r, 15);
  /** @type {Record<ShoutKind, boolean>} */
  const fits = { up: !r.bonk && q < 0.995 && f > 0.3, go: dRem < GO_M && !r.bonk && (race.kickFeasible(r) || dRem < 400),
    hold: r.bonk || q > 1.01 || f < 0.25, tuck: !!ahead && !r.draft };
  return { f, q, word, fits, sheltered: r.draft, ahead };
}

/**
 * Shout to one runner. Coming up: kept and given once they're in earshot. In earshot: they hear
 * it, and take it or not by personality and buy-in. One a pass. Returns the shout made (null
 * if nothing was said, 'queued' if kept for later).
 * @param {Race} race @param {Runner} r @param {ShoutKind} kind @returns {Shout | 'queued' | null}
 */
export function shout(race, r, kind) {
  const c = race.onCourse, e = earshot(race, r);
  if (!c || !e || e.done) return null;
  if (e.k === 'coming') { c.queue.set(r.ath.id, kind); return 'queued'; }
  if (kind === 'go' && race.legEnd(r) - r.s >= GO_M) kind = 'up';
  c.heard.add(e.key); c.queue.delete(r.ath.id);
  const pers = persOf(r), f = r.w / r.ph.dprime;
  let heed = 0.45 + 0.5 * buyOf(r) + (HEED[kind][pers] ?? 0);
  let why = '';
  if ((kind === 'up' || kind === 'go') && (r.bonk || f < 0.15)) { heed *= 0.3; why = 'nothing left to give'; }
  const ahead = kind === 'tuck' ? race.groupAhead(r, 15) : null;
  if (kind === 'tuck' && !ahead) { heed = 0; why = 'nobody to tuck in behind'; }
  const took = c.rng.next() < clamp(heed, 0, 0.97);
  if (!took && !why) why = pers === 'free' ? 'a freelancer, running their own race' : 'not having it';
  const sp = c.at != null ? c.spots[c.at] : null;
  /** @type {Shout} */
  const sh = { id: r.ath.id, kind, spot: sp?.label ?? '', s: r.s, t: race.t, place: r.curPlace, took, why, after: null, w: f, fit: false };
  c.shouts.push(sh);
  c.said = { id: r.ath.id, kind, t: race.t };
  const fit = (sh.fit = readRunner(race, r).fits[kind]);
  if (took) { apply(race, r, kind, pers, ahead); if (fit) r.lift = { k: liftOf(r, kind, pers), until: race.t + LIFT_T }; }
  race.log(`${shortName(r.ath)}: "${SHOUTS[kind].say}"${took ? '' : ` (${why})`}`, 'player', r);
  return sh;
}
/**
 * What a call taken does to the runner, through the race model.
 * @param {Race} race @param {Runner} r @param {ShoutKind} kind @param {string} pers @param {Runner | null} ahead
 */
function apply(race, r, kind, pers, ahead) {
  if (kind === 'go') { race.call(r, 'go'); return; }
  if (kind === 'up') r.order = { type: 'push', until: race.t + UP_T, k: UP_K[pers] ?? 1.035 };
  else if (kind === 'hold') r.order = { type: 'settle', until: race.t + HOLD_T, k: pers === 'worrier' ? 0.975 : 0.968 };
  else if (kind === 'tuck' && ahead) { r.tuck = { until: race.t + TUCK_T }; r.order = null; }
}

// --- afterward -------------------------------------------------------------------------------------
/** @param {number} s */
const km = (s) => `${(Math.max(0, s) / 1000).toFixed(1)} km`;

/** @param {number} d places made @param {ShoutKind} kind */
function shoutTone(d, kind) {
  if (d > 0) return 'good';
  return d < 0 && kind !== 'hold' ? 'bad' : '';
}

/**
 * The results page: where the coach stood, then a line per shout and what came of it (the
 * place a minute later, and at the line).
 * @param {Race} race @returns {{ t: string, k: string }[]}
 */
export function shoutLines(race) {
  const c = race.onCourse;
  if (!c) return [];
  const sh = c.shouts, took = sh.filter((x) => x.took).length;
  const where = [...new Set(c.stood.map((i) => c.spots[i].label))].join(', ');
  /** @type {{ t: string, k: string }[]} */
  const out = [{ t: sh.length ? `You stood at ${where}${c.moves ? ` (moved ${c.moves === 1 ? 'once' : `${c.moves} times`})` : ''} and shouted ${sh.length} time${sh.length === 1 ? '' : 's'}: ${took} taken.`
    : `You stood at ${where} and said nothing.`, k: '' }];
  for (const x of sh) {
    const r = race.runners.find((q) => q.ath.id === x.id);
    if (!r) continue;
    const nm = shortName(r.ath), what = `${km(x.s)}, ${x.spot}: told ${nm} to ${SHOUTS[x.kind].past}`;
    if (!x.took) { out.push({ t: `${what}. ${x.why[0].toUpperCase()}${x.why.slice(1)}.`, k: 'bad' }); continue; }
    const after = x.after ?? (r.done ? r.place : r.curPlace), d = x.place - after;
    let fx = `${ordinal(x.place)}, then ${ordinal(after)} a minute on`;
    if (r.done && x.kind === 'go') fx = `${ordinal(x.place)} when sent, ${ordinal(r.place)} at the line${(r.bonks ?? 0) > 0 ? ', and blew up' : ''}`;
    else if (r.done) fx += `, ${ordinal(r.place)} at the line`;
    out.push({ t: `${what}. ${fx}.`, k: shoutTone(d, x.kind) });
  }
  return out;
}
