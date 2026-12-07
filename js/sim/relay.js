// Track relays: 4×400 m, 4×800 m, the distance medley (1200-400-800-1600) and, in high
// school, the 4×1600. Each team is one runner slot in the race engine; at each exchange
// the slot's athlete, physiology and tank are swapped for the next leg's runner.
//
// The rules as run: a 20 m exchange zone, 10 m either side of the line. The outgoing
// runner waits at the back of the zone, starts when the incoming runner reaches their
// mark and is caught inside the zone. The 4×400 runs its first leg and the first bend of
// the second leg in lanes (a three-turn stagger), then breaks for lane one; the 4×800
// runs the first bend in lanes; the DMR and 4×1600 start on a waterfall line. Outgoing
// runners on the later exchanges line up across the zone in the order their teams come
// through, the leaders on the inside.
//
// Indoors, on a 200 m oval with six lanes: the 4×400 is a three-turn stagger too (the
// first lap and the first bend of the second lap in lanes, then the break), and the 4×800
// and the DMR start on a waterfall line. The lane widths are the track's own.

import { Race } from './race.js';
import { physiology, trackPhysiology, dayFormRoll, makeAthlete, shortName } from './athlete.js';
import { NameBook } from './naming.js';
import { clamp, fmtTime, ordinal, RNG } from '../util.js';
// finish times rounded up to the hundredth, as photo-finish timing does
const fmtFin = (t) => fmtTime(Math.ceil(t * 100 - 1e-6) / 100, 2);
import { DIVISIONS } from '../data/courses.js';
import { makeField, BASE_LEVEL } from '../game/fields.js';
import { ovalOf } from '../data/oval.js';

export const RELAYS = {
  '4x400': { key: '4x400', name: '4×400 m', short: '4×400', legs: [400, 400, 400, 400], lanesTo: 515.6 }, // in lanes through leg 1 and the first bend of leg 2
  '4x800': { key: '4x800', name: '4×800 m', short: '4×800', legs: [800, 800, 800, 800], lanesTo: 115.6 }, // first bend in lanes
  dmr: { key: 'dmr', name: 'Distance medley relay', short: 'DMR', legs: [1200, 400, 800, 1600], lanesTo: 0 },
  '4x1600': { key: '4x1600', name: '4×1600 m', short: '4×1600', legs: [1600, 1600, 1600, 1600], lanesTo: 0 },
};
export const RELAY_EVENTS = { hs: ['4x400', '4x800', '4x1600'], college: ['4x400', '4x800', 'dmr'], pro: ['4x400', '4x800', 'dmr'] };
// indoors: high schools run the 4×800, DMR and 4×400 (as at New Balance Nationals); the
// NCAA championships hold the DMR and the 4×400, and conference meets often a 4×800 too
export const INDOOR_RELAY_EVENTS = { hs: ['4x400', '4x800', 'dmr'], college: ['4x400', '4x800', 'dmr'], pro: ['4x400', '4x800', 'dmr'] };
export const relayEventsFor = (tier, course) => (course?.indoor ? INDOOR_RELAY_EVENTS : RELAY_EVENTS)[tier];
// how far a relay runs in lanes on this track: outdoors as RELAYS says, indoors the 4×400
// alone, through three turns (a lap and a bend)
export function lanesToOn(k, course) {
  if (!course?.oval) return RELAYS[k].lanesTo;
  const g = ovalOf(course);
  return k === '4x400' ? g.lap + g.bend : 0;
}
export const isRelay = (k) => !!RELAYS[k];
export const relayName = (k) => RELAYS[k]?.name || k;
export const relayShort = (k) => RELAYS[k]?.short || k;

const ZONE = 10; // half the exchange zone
const LANE = 1.22;
const REACH = 0.3; // the baton changes hands this far ahead of the incoming runner
const BATON = ['#f2c230', '#e2231a', '#2f80ed', '#27ae60', '#f2994a', '#9b51e0', '#f4f4f0', '#ec4899', '#14b8a6', '#a3e635', '#fb7185', '#60a5fa'];

// --- physiology on a leg ---------------------------------------------------------------
// The race engine's model is built for 1500 m and up. A 400 m leg is mostly anaerobic, so
// a quarter-miler gets their own speed and tank from speed and kick; 800 m and longer legs
// use the normal model with a small per-distance calibration (see the README's relay table).
const TRACK_COST = 1.05; // the track surface's cost in the engine (TERRAIN.track)
// a fresh 400 m runner's average speed over a flying 400, m/s, from the sprint rating
export function quarterSpeed(R, sex) {
  const v = (7.77 + 0.039 * clamp(R - 50, -30, 26) + 0.0125 * Math.max(0, R - 76)) * 0.967;
  return v * (sex === 'F' ? 0.875 : 1);
}
// per-distance calibration for 800 m and longer legs: an 800 leans on the tank less than the
// model's 1500 m calibration gives it (relay winning times: README; open events are unchanged)
export const LEG_CAL = { w800: 0.01, v800: 1.0, w1200: 0.006, v1200: 1.02, w1600: 0.006, v1600: 1.05, wTop: 0.02 };
function legK(dist, end) { // [tank, speed]
  const C = LEG_CAL, d = dist <= 800 ? 800 : dist <= 1200 ? 1200 : 1600;
  const top = d > 800 ? C.wTop * Math.max(0, end - 82) : 0; // the very best milers' edge is aerobic
  return [clamp(1 - C['w' + d] * (end - 62) - top, 0.6, 1.1), C['v' + d]];
}
export function legPhysiology(ath, dist, { dayForm = 0, freshness = 0 } = {}, div = null) {
  const ph = physiology(ath, { dayForm, freshness });
  const a = ath.a;
  if (dist <= 400) {
    const v = quarterSpeed((a.spd + a.kck) / 2, ath.sex) * (1 + dayForm + freshness) * TRACK_COST;
    ph.vmax = v;
    ph.dprime = Math.max(60, (v - ph.cs) * (400 / v) * 1.02);
    ph.kickEff = 1;
    ph.drift = 0;
    return ph;
  }
  // as in an open track race: the anaerobic reserve buys an elite runner less (race.js makeRunner)
  trackPhysiology(ph, ath, div);
  const [kw, kv] = legK(dist, a.end);
  ph.dprime *= kw; ph.cs *= kv; ph.vmax *= kv;
  return ph;
}

// Make a runner into a specialist for their leg: a 400 m runner trades endurance for
// speed and kick; an 800 m runner leans a little that way.
export function specialize(ath, dist, rng) {
  const a = ath.a, L = a.end;
  if (dist <= 400) {
    a.spd = clamp(Math.round(L + rng.normal(1, 3)), 20, 99);
    a.kck = clamp(Math.round(L + rng.normal(1, 3)), 20, 99);
    a.end = clamp(Math.round(L - 10 + rng.normal(0, 3)), 20, 99);
    ath.tactic = 'front';
  } else if (dist <= 800) {
    a.spd = clamp(a.spd + 3, 20, 99); a.kck = clamp(a.kck + 3, 20, 99);
  }
  ath.relayLeg = dist;
  return ath;
}

// Teams for a relay section: four runners each, picked and ordered the way coaches do it
// (second-best leads off, the best anchors).
const LEG_ORDER = [1, 3, 2, 0];
export function relayField(rng, { divKey, relay, nTeams, level, include = [] }) {
  const R = RELAYS[relay];
  const f = makeField(rng, { divKey, nTeams, perTeam: 4, level, avoid: include.flatMap((inc) => inc.legs), stars: false });
  const byTeam = {};
  for (const e of f.entrants) (byTeam[e.teamId] ||= []).push(e.ath);
  const teams = { ...f.teams }, entrants = [];
  for (const inc of include) { teams[inc.team.id] = inc.team; entrants.push({ ath: inc.legs[0], teamId: inc.team.id, legs: inc.legs }); }
  for (const [id, aths] of Object.entries(byTeam)) {
    aths.sort((a, b) => b.a.end - a.a.end);
    const legs = R.legs.map((d, k) => specialize(aths[LEG_ORDER[k]], d, rng));
    entrants.push({ ath: legs[0], teamId: id, legs });
  }
  return { teams, entrants };
}

// The player's team: you on the leg you picked, three teammates around your level.
export function playerRelayTeam(rng, { divKey, relay, me, leg, level, nation = null }) {
  const R = RELAYS[relay], div = DIVISIONS[divKey];
  const book = new NameBook([me]);
  const legs = R.legs.map((d, k) => {
    if (k === leg) {
      if (d <= 400) { me.a.end = clamp(me.a.end - 10, 20, 99); me.a.spd = clamp(me.a.spd + 3, 20, 99); me.a.kck = clamp(me.a.kck + 3, 20, 99); me.relayLeg = d; }
      else specialize(me, d, rng);
      return me;
    }
    return specialize(makeAthlete(rng, { sex: div.sex, level: level + 1 - k * 1.2, nation, tier: div.tier, book }), d, rng);
  });
  return legs;
}

// Build a relay race. `player`/`team`/`leg`: you and your team, or none to watch.
export function makeRelayRace({ course, divKey, relay, nTeams, level, mates = level, seed, player = null, team = null, leg = 0, meetName = '', raceDay = true, goal = null, nation = null }) {
  const rng = new RNG(seed);
  const include = [];
  if (player) include.push({ team, legs: playerRelayTeam(rng, { divKey, relay, me: player, leg, level: mates, nation }) });
  const f = relayField(rng, { divKey, relay, nTeams: Math.max(2, nTeams - include.length), level, include });
  return new RelayRace({ course, divKey, distance: RELAYS[relay].legs.reduce((a, b) => a + b, 0), entrants: f.entrants, teams: f.teams, relay, playerIds: player ? [player.id] : [], meetName, raceDay, goal, seed });
}

// Quick race: the field's strength over the level's base (the relay times in the README are
// for the championship field), and how many teams run in the section.
export const RELAY_FIELDS = { dual: { lvl: 0, lanes: 4, open: 4 }, inv: { lvl: 3, lanes: 8, open: 10 }, champ: { lvl: 6, lanes: 8, open: 12 } };
export const relayTeamCount = (k, field, course = null) => {
  const n = (lanesToOn(k, course) ? RELAY_FIELDS[field]?.lanes : RELAY_FIELDS[field]?.open) || 8;
  return course?.oval ? Math.min(n, lanesToOn(k, course) ? ovalOf(course).lanes : 8) : n; // six lanes indoors
};
const GOAL_BY = { varsity: (n) => Math.ceil(n / 2), star: () => 3, phenom: () => 1 };
export function quickRelay({ course, divKey, relay, field = 'inv', me = null, team = null, leg = 0, goalBy = 'star', meetName = '', seed = (Math.random() * 1e9) | 0 }) {
  const tier = DIVISIONS[divKey].tier, n = relayTeamCount(relay, field, course);
  const level = BASE_LEVEL[tier] + (RELAY_FIELDS[field]?.lvl ?? 3);
  // your teammates are a team at your level: halfway between you and the field, a little better
  const mates = me ? level + 1 + 0.5 * (me.a.end - level) : level;
  return makeRelayRace({ course, divKey, relay, nTeams: n, level, mates, seed, player: me, team, leg, meetName, goal: me ? Math.min(n, (GOAL_BY[goalBy] || GOAL_BY.star)(n)) : null, nation: tier === 'pro' ? 'USA' : null });
}

// ---------------------------------------------------------------------------------------
export class RelayRace extends Race {
  constructor(cfg) {
    super(cfg);
    const R = this.relay, n = this.runners.length;
    this.events[0].text = `${this.course.name}. ${this.div.label}, ${R.name}: legs of ${R.legs.join(', ')} m. ${n} teams.`;
    for (const r of this.runners) this.waitNext(r);
  }
  get relay() { return RELAYS[this.cfg.relay]; }
  get figures() { return (this._figs ||= []); }

  // --- geometry: lanes, the stagger and the exchange lines -------------------------------
  // In lanes the stagger makes every lane the same distance: each lane starts far enough
  // ahead to make up the extra ground it covers on the bends (the engine's bend geometry).
  geo() {
    if (this._geo) return this._geo;
    const R = this.relay, tr = this.track, w = tr.widthAt(0), B = lanesToOn(R.key, this.course);
    const g = ovalOf(this.course), LANE = g.laneW;
    const off = (j) => LANE * (j + 0.5) - w / 2;
    const ground = (a, b, o) => { let g = 0; for (let s = a; s < b; s += 0.25) g += 0.25 * tr.lineFactor(s, o); return g; };
    const march = (from, o, need) => { let s = from, g = 0; while (g < need) { g += 0.25 * tr.lineFactor(s, o); s += 0.25; } return s; };
    const lanes = B ? g.lanes : 0, st = [], ex1 = [];
    const ref = B ? ground(0, B, off(0)) : 0, ref1 = B ? ground(0, Math.min(B, R.legs[0]), off(0)) : 0;
    for (let j = 0; j < lanes; j++) {
      const total = ground(0, B, off(j));
      st[j] = j ? march(0, off(j), total - ref) : 0;
      ex1[j] = B > R.legs[0] ? (j ? march(st[j], off(j), ref1) : R.legs[0]) : R.legs[0];
    }
    // lane draw: the middle lanes first (seeded lanes 4, 5, 3, 6, then the outside)
    const pref = [3, 4, 2, 5, 1, 6, 0, 7].filter((j) => j < (lanes || 8)); // six lanes indoors: 4, 5, 3, 6, 2, 1
    const order = this.rng.shuffle([...Array(this.cfg.entrants.length).keys()]);
    const laneOf = [];
    order.forEach((i, k) => (laneOf[i] = pref[k % pref.length]));
    return (this._geo = { lanes, st, ex1, laneOf, off, B, laneC: (j) => LANE * (j + 0.5) });
  }

  // --- runners ------------------------------------------------------------------------------
  makeRunner(e, i) {
    const r = super.makeRunner(e, i);
    const R = RELAYS[this.cfg.relay], G = this.geo();
    const legs = e.legs || [e.ath, e.ath, e.ath, e.ath];
    const lane = G.lanes ? G.laneOf[i] : null;
    let start = lane != null ? G.st[lane] : 0;
    r.relay = {
      lane, k: 0, t0: 0, lineT: [], xc: [], fumble: null, next: null,
      legs: legs.map((ath, k) => {
        const dist = R.legs[k];
        const end = k === R.legs.length - 1 ? this.D : k === 0 && lane != null ? G.ex1[lane] : R.legs.slice(0, k + 1).reduce((a, b) => a + b, 0);
        const ph = legPhysiology(ath, dist, this.cfg.raceDay ? {} : { dayForm: e.dayForm ?? dayFormRoll(this.rng, ath), freshness: e.freshness || 0 }, this.div);
        const L = { ath, dist, start, end, ph };
        start = end;
        return L;
      }),
    };
    r.isPlayer = legs.some((a) => this.playerIds.has(a.id));
    r.ctrl = r.isPlayer ? { auto: false, effort: 1.0, surge: false, follow: false } : null;
    r.baton = BATON[(lane ?? i) % BATON.length];
    this.takeLeg(r, 0);
    return r;
  }
  // put leg k's runner in the slot: their physiology, a full tank, their own pacing
  takeLeg(r, k) {
    const L = r.relay.legs[k];
    r.relay.k = k;
    r.ath = L.ath; r.ph = L.ph; r.w = L.ph.dprime;
    r.tactic = L.ath.tactic;
    r.bonk = false; r.bonkLogged = false; r.csPen = 0; r.bonks = 0; r.cover = null; r.coverSeen = null; r.order = null;
    r.target = L.ph.cs; r.decideIn = 0;
    r.relay.t0 = this.t;
    r.accK = r.relay.accK0 = L.dist <= 400 ? 3 : L.dist <= 800 ? 1.6 : 1.2;
    // the even pace for the leg from a full tank: 100% on the effort dial for a 400 or 800 leg
    const re = Math.max(1, this.track.E[this.track.idx(L.end)] - this.track.E[this.track.idx(Math.max(0, L.start))]);
    r.relay.ref = Math.min(L.ph.vmax, L.ph.cs / Math.max(0.02, 1 - L.ph.dprime / re));
  }
  gridStart() {
    const G = this.geo();
    if (!G.lanes) return super.gridStart();
    for (const r of this.runners) {
      const j = r.relay.lane;
      r.s = G.st[j]; r.l = r.lt = G.laneC(j);
      r.laneBias = j / 7;
    }
  }
  leg(r) { return r.relay.legs[r.relay.k]; }
  // relay hooks (see race.js): legs 2-4 start on the run, and so does a 400 or 800 leg
  // out of the blocks: no opening rush for position, the leg is the race
  legStart(r) { const L = this.leg(r); return r.relay.k > 0 || L.dist <= 800 ? -1e9 : L.start; }
  legEnd(r) { const R = r.relay; return R.legs[R.k].end + (R.k < R.legs.length - 1 ? ZONE / 2 : 0); } // keep running to the handoff
  // critical speed drifts over the leg, not the whole relay
  csNow(r) { return r.ph.cs * (1 - r.ph.drift * ((this.t - r.relay.t0) / 60)) * (1 - (r.csPen || 0)); }
  isMine(r) { return this.playerIds.has(r.ath.id); }
  // the effort dial: % of critical speed on a long leg, % of the leg's even pace on a 400 or 800
  effortRef(r) { return this.leg(r).dist <= 800 ? r.relay.ref : this.csNow(r); }

  inStartSprint(r) { const L = this.leg(r); return r.relay.k === 0 && L.dist >= 1200 && r.s - L.start < 150; }

  playerTarget(r) {
    const c = r.ctrl;
    if (!this.isMine(r) || c.auto) { this.decide(r); return r.target; }
    const L = this.leg(r), cs = this.csNow(r), ref = this.effortRef(r);
    if (c.surge) return r.ph.vmax;
    if (!c.touched) {
      if (this.inStartSprint(r)) { const sp = cs * r.ph.startBoost; return c.base != null ? Math.max(cs * 0.6, sp + ref * (c.effort - c.base)) : sp; }
      c.touched = true;
      if (!c.dialSet) { c.dialSet = true; c.effort = this.defaultEffort(r); }
    }
    if (c.follow) {
      const ahead = this.groupAhead(r, 12);
      if (ahead) return Math.min(r.ph.vmax, ahead.v * this.track.cost(r.s, r.ph) * 1.008);
    }
    return ref * c.effort;
  }

  // --- the step: lanes, the exchange, the runners waiting in the zone ---------------------------
  step(dt) {
    if (this.done) return;
    const G = this.geo();
    for (const r of this.runners) {
      r._s0 = r.s;
      if (r.done) continue;
      // in lanes until the break line
      if (G.lanes && r.s < G.B) {
        r.lt = G.laneC(r.relay.lane); r.passT = Math.max(r.passT, 0.3);
        if (r.ctrl) r.ctrl.steer = 0;
      }
      // a teammate's leg runs itself; your leg is yours
      if (r.ctrl) {
        const c = r.ctrl;
        if (!this.isMine(r)) { c.auto = true; c.surge = false; c.follow = false; c.steer = 0; c.held = true; c.touched = true; }
        else if (c.held) { c.held = false; c.auto = false; c.touched = false; }
      }
      // a couple of strides to get the baton settled and switch hands before driving on
      r.accK = r.relay.settle > this.t ? 0.5 : r.relay.accK0;
      const fb = r.relay.fumble;
      if (fb) {
        if (this.t < fb.until) { r.vEq = Math.min(r.vEq, 0.5); r.baton = null; }
        else { r.relay.fumble = null; r.baton = fb.col; }
      }
    }
    super.step(dt);
    for (const r of this.runners) this.exchange(r, dt);
    this.moveFigures(dt);
  }

  // the next leg's runner walks out to the back of the zone
  waitNext(r) {
    const k = r.relay.k;
    if (k >= r.relay.legs.length - 1) { r.relay.next = null; return; }
    const X = r.relay.legs[k].end, nx = r.relay.legs[k + 1], inLane = this.geo().lanes && X < this.geo().B;
    const l = inLane ? this.geo().laneC(r.relay.lane) : 0.6;
    const F = {
      fig: true, state: 'wait', slot: r, k: k + 1, X, inLane, ath: nx.ath, ph: nx.ph, team: r.team, teamId: r.teamId,
      s: X - ZONE + 0.4, l, vl: l, lt: l, v: 0, vEq: 0, phase: this.rng.range(0, 6.28), done: true, isPlayer: false, bonk: false,
      idx: r.idx, goGap: null,
    };
    r.relay.next = F;
    this.figures.push(F);
  }

  // where the outgoing runner should start: the incoming runner's distance out at which,
  // accelerating, they're caught at about 90% of the incoming speed
  idealGap(F, vIn) {
    const vC = this.outSpeed(F), a0 = this.outAcc(F);
    let s = 0, v = 0, g = 0, t = 0;
    const want = 0.9 * Math.min(vIn, vC);
    while (v < want && t < 6) { v += a0 * Math.max(0, 1 - (v / vC) ** 2) * 0.05; s += v * 0.05; g += vIn * 0.05; t += 0.05; }
    return clamp(g - s + REACH, 3, 22);
  }
  outSpeed(F) { const L = F.slot.relay.legs[F.k]; return L.dist <= 400 ? L.ph.vmax / TRACK_COST : Math.min(L.ph.vmax, F.slot.relay.ref || L.ph.vmax) / TRACK_COST; }
  outAcc(F) { const d = F.slot.relay.legs[F.k].dist; return d <= 400 ? 5 : d <= 800 ? 4.2 : 3.6; }

  exchange(r, dt) {
    const F = r.relay.next, R = r.relay;
    r._vs = dt > 0 ? (r.s - r._s0) / dt : r.v; // ground speed along the race line (the inside of a bend is shorter)
    this.lineTimes(r);
    this.exchangeCost(r);
    if (!F || r.done) return;
    const gap = F.s - r.s;
    if (F.state === 'wait') {
      if (F.goGap == null && gap < 45) {
        // judging the mark: racecraft, and a crowded zone, make it a guess
        const iq = F.ath.a.iq || 50;
        const crowd = this.crowdAt(F, r);
        const sd = 0.04 + 0.2 * (1 - iq / 100) + 0.1 * crowd;
        F.ideal = this.idealGap(F, Math.max(3, r.v));
        F.goGap = F.ideal * clamp(1 + this.rng.normal(0, sd), 0.45, 1.8);
        F.crowd = crowd; F.vEntry = null;
      }
      if (F.goGap != null && gap <= F.goGap) { F.state = 'go'; F.done = false; }
    }
    if (F.vEntry == null && r.s >= F.X - ZONE) { F.vEntry = Math.max(0.5, r._vs); F.tEntry = this.t - (r.s - (F.X - ZONE)) / F.vEntry; }
    if (r.s + REACH < F.s) return;
    // the handoff
    const iq = ((r.ath.a.iq || 50) + (F.ath.a.iq || 50)) / 2;
    const crowd = this.crowdAt(F, r);
    const mismatch = Math.max(0, Math.abs(r.v - F.v) / Math.max(1, r.v) - 0.35);
    const pDrop = 0.0004 + 0.002 * (1 - iq / 100) + 0.0015 * crowd + 0.006 * mismatch;
    const spent = { fig: true, state: 'spent', ath: r.ath, ph: r.ph, team: r.team, teamId: r.teamId, s: r.s, l: r.l, vl: r.l, v: r.v, vEq: r.vEq, phase: r.phase, done: true, isPlayer: false, bonk: false, idx: r.idx, ttl: 3.5 };
    // the first team through an exchange leads there, unless the exchange is still staggered in lanes
    const cum = R.legs.slice(0, F.k).reduce((x, l) => x + l.dist, 0), said = (this._exSaid ||= new Set());
    const leader = !said.has(F.k) && cum >= (this.geo().B || 0); said.add(F.k);
    const wasMine = this.isMine(r);
    const out = F.ath, vOut = F.v * (crowd > 1 ? 0.92 : 1);
    this.takeLeg(r, F.k);
    r.s = Math.max(r.s, F.s); r.l = r.lt = F.l; r.lv = 0;
    r.v = vOut; r.vEq = vOut * this.track.cost(r.s, r.ph); r.es = r.vEq;
    r.passT = 0.6;
    r.relay.settle = this.t + 1.4 + 1.4 * (1 - iq / 100) + 0.6 * crowd;
    r.phase = F.phase;
    this.figures.splice(this.figures.indexOf(F), 1);
    this.figures.push(spent);
    R.xc.push({ k: F.k, vIn: spent.v, vOut, ideal: F.ideal, gap: F.goGap, crowd, tEntry: F.tEntry, vEntry: F.vEntry, X: F.X, cost: null });
    if (this.rng.next() < pDrop) {
      const col = r.baton;
      R.fumble = { until: this.t + 1.6 + this.rng.next() * 1.8, col };
      R.drops = (R.drops || 0) + 1;
      this.log(`${r.team?.name || shortName(out)} drop the baton at the ${ordinal(F.k)} exchange.`, 'bonk', r);
    } else if (wasMine) this.log(`You hand off to ${shortName(out)} in ${ordinal(r.curPlace)}.`, 'player', r);
    else if (this.isMine(r)) this.log(`You have the baton in ${ordinal(r.curPlace)}. Leg ${F.k + 1}: ${R.legs[F.k].dist} m.`, 'player', r);
    else if (leader) this.log(`${r.team?.name || r.team?.short || ''} lead at the ${ordinal(F.k)} exchange. ${shortName(out)} takes over.`, 'split', r);
    this.waitNext(r);
    this.lineTimes(r);
  }
  // What an exchange cost, against a flying baton: the time from the back of the zone to
  // 40 m past the line, less that distance at the incoming runner's speed up to the line
  // and the new runner's speed 40 m on.
  exchangeCost(r) {
    const x = r.relay.xc[r.relay.xc.length - 1];
    if (!x || x.cost != null || x.tEntry == null || r.s < x.X + 40) return;
    const v = Math.max(0.5, r._vs), t40 = this.t - (r.s - (x.X + 40)) / v;
    x.cost = t40 - x.tEntry - (ZONE / x.vEntry + 40 / v);
  }
  // the team's time at each exchange line, wherever the baton is when it crosses
  lineTimes(r) {
    const R = r.relay;
    while (R.lineT.length < R.legs.length - 1 && r.s >= R.legs[R.lineT.length].end) {
      const X = R.legs[R.lineT.length].end;
      R.lineT.push(r._s0 < X ? this.t - (r.s - X) / Math.max(0.5, r.v) : this.t);
    }
  }

  // other teams (running, or waiting to go) right on top of this exchange
  crowdAt(F, r) {
    let c = 0;
    for (const q of this.runners) {
      if (q === r || q.done) continue;
      const ds = Math.abs(q.s - r.s), dl = Math.abs(q.l - F.l);
      if (ds < 3 && dl < 1.3) c += (1 - ds / 3) * (1 - dl / 1.3) * 2;
    }
    for (const G of this.figures) {
      if (G === F || G.state === 'spent' || G.X !== F.X) continue;
      const ds = Math.abs(G.s - F.s), dl = Math.abs(G.l - F.l);
      if (ds < 2 && dl < 1) c += (1 - ds / 2) * (1 - dl / 1);
    }
    return clamp(c, 0, 2);
  }

  moveFigures(dt) {
    const figs = this.figures, w = this.track.widthAt(0);
    // runners waiting on a shared zone line up across it, the leading team on the inside
    const lines = {};
    for (const F of figs) if (F.state === 'wait' && !F.inLane) (lines[F.X] ||= []).push(F);
    for (const list of Object.values(lines)) {
      list.sort((a, b) => b.slot.s - a.slot.s);
      list.forEach((F, i) => { F.lt = Math.min(w - 0.5, 0.6 + (i % 8) * 1.1); F.sBack = F.X - ZONE + 0.4 - Math.floor(i / 8) * 1.4; });
    }
    for (let i = figs.length - 1; i >= 0; i--) {
      const F = figs[i];
      if (F.state === 'wait') {
        F.l += clamp(F.lt - F.l, -1.4 * dt, 1.4 * dt);
        if (F.sBack != null) F.s += clamp(F.sBack - F.s, -1.4 * dt, 1.4 * dt);
      } else if (F.state === 'go') {
        const r = F.slot, vC = this.outSpeed(F);
        // run to be caught: an outgoing runner who went early looks back and eases
        const early = F.s - r.s > (F.ideal || 8) * 0.5 && F.v > r.v * 0.6;
        let cap = Math.min(vC, Math.max(r.v * (early ? 0.85 : 0.95), 3));
        if (F.s > F.X + ZONE - 2.5) cap = Math.min(cap, r.v * 0.6); // the end of the zone: wait for the baton
        const a = F.v < cap ? this.outAcc(F) * Math.max(0.05, 1 - (F.v / Math.max(vC, 0.1)) ** 2) * (F.crowd > 1 ? 0.85 : 1) : -3.5;
        F.v = clamp(F.v + a * dt, 0, Math.max(cap, F.v - 3.5 * dt));
        F.s = Math.min(F.s + F.v * dt, F.X + ZONE - 0.3);
        F.vEq = F.v * TRACK_COST;
      } else {
        F.v = Math.max(0, F.v - 3 * dt);
        F.vEq = F.v * TRACK_COST;
        F.s += F.v * dt;
        F.l += clamp(0.25 - F.l, -0.8 * dt, 0.8 * dt); // easing in to the kerb, out of the way
        F.ttl -= dt;
        if (F.ttl <= 0) { figs.splice(i, 1); continue; }
      }
      F.vl = F.l;
    }
  }

  // the race engine talks to the player's runner; on a teammate's leg, talk about the team
  log(text, type = 'info', who = null) {
    if (type === 'player' && who?.relay && !who.done && !this.isMine(who)) {
      if (/^Lap \d+: you're/.test(text)) text = text.replace("you're", 'your team is');
      else if (/^You've blown up/.test(text)) text = `${shortName(who.ath)} has blown up on leg ${who.relay.k + 1}.`;
      else if (/^You're down/.test(text)) text = `${shortName(who.ath)} is down.`;
      else if (/\byou\b|^You/i.test(text) && !/^You (hand off|have the baton)/.test(text)) return;
    }
    super.log(text, type, who);
  }

  onFinish(r) {
    const T = r.team?.name || shortName(r.ath);
    if (r.place === 1) this.log(`${T} win in ${fmtFin(r.time)}. ${shortName(r.ath)} brings it home.`, 'win', r);
    else if (r.isPlayer) this.log(`Your team finishes ${ordinal(r.place)} in ${fmtFin(r.time)}.`, 'player', r);
    if (r.isPlayer && this.goal) this.log(r.place <= this.goal ? `Goal made, top ${this.goal}.` : `Goal missed, top ${this.goal}.`, 'player', r);
  }

  // --- for the HUD and results -------------------------------------------------------
  // a team's leg splits, line to line (the first from the gun, the last to the finish)
  legSplits(r) {
    const R = r.relay, out = [];
    let prev = 0;
    for (let k = 0; k < R.legs.length; k++) {
      const t = k < R.legs.length - 1 ? R.lineT[k] : r.done ? r.time : null;
      out.push(t != null ? t - prev : null);
      if (t == null) break;
      prev = t;
    }
    while (out.length < R.legs.length) out.push(null);
    return out;
  }
  // the time on the current leg so far
  legClock(r) { const R = r.relay; return this.t - (R.k ? R.lineT[R.k - 1] ?? R.t0 : 0); }
  relayHud(f) {
    if (!f?.relay) return null;
    const R = f.relay, n = R.legs.length, L = R.legs[R.k];
    if (f.done) return { sec: 'Finished', next: `${f.team?.name || ''} · ${fmtFin(f.time)}` };
    const lp = this.course.lap || 400, laps = Math.round(L.dist / lp);
    const lapIn = Math.min(laps, Math.floor(Math.max(0, f.s - L.start) / lp) + 1);
    const sec = `Leg ${R.k + 1} of ${n} · ${L.dist} m${laps > 1 ? ` · lap ${lapIn} of ${laps}` : ''}`;
    // running clocks are cut to the tenth (so 119.96 shows as 1:59.9, not 1:60.0)
    const clk = (x) => { x = Math.floor(x * 10) / 10; return x < 60 ? x.toFixed(1) : fmtTime(x, 1); };
    const prev = this.legSplits(f).slice(0, R.k).filter((x) => x != null).map(clk).join(' + ');
    const next = `${shortName(f.ath)} (${f.team?.short || ''}) has the baton · team ${fmtTime(Math.floor(this.t * 10) / 10, 1)} · leg ${clk(this.legClock(f))}${prev ? ` · splits ${prev}` : ''}`;
    return { sec, next };
  }
  // the player's console line
  relayStatus(P) {
    if (!P?.relay || P.done) return null;
    const R = P.relay;
    if (R.fumble) return { cls: 'warn', text: 'Dropped baton', teammate: !this.isMine(P) };
    if (this.isMine(P)) return { cls: '', text: `Your leg: ${R.legs[R.k].dist} m, leg ${R.k + 1} of ${R.legs.length}` };
    const mine = R.legs.findIndex((L) => this.playerIds.has(L.ath.id));
    if (mine < R.k) return { cls: '', teammate: true, text: `Teammate ${shortName(P.ath)} on leg ${R.k + 1}. You ran leg ${mine + 1}.` };
    return { cls: '', teammate: true, text: `Teammate ${shortName(P.ath)} on leg ${R.k + 1}. You run leg ${mine + 1}, ${R.legs[mine].dist} m.` };
  }
}
