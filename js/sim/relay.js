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

import { Race, newCtrl } from './race.js';
import { kickOf, kickPhysiology, physiology, trackPhysiology, dayFormRoll, makeAthlete, shortName } from './athlete.js';
import { tank800 } from './trackEvents.js';
import { NameBook } from './naming.js';
import { clamp, fmtTime, goalText, ordinal, RNG } from '../util.js';
import { DIVISIONS } from '../data/courses.js';
import { makeField, BASE_LEVEL } from '../game/fields.js';
import { ovalOf, altitudeCS, altitudeReserve } from '../data/oval.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./types.js').Athlete} Athlete */
/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Physiology} Physiology */
/** @typedef {import('./types.js').Team} Team */
/** @typedef {import('./types.js').Entrant} Entrant */
/** @typedef {import('./types.js').Tier} Tier */
/** @typedef {import('./types.js').LogType} LogType */
/** @typedef {import('./types.js').DivKey} DivKey */
/** @typedef {{ key: string, name: string, short: string, legs: number[], lanesTo: number }} RelayDef */
/** @typedef {{ ath: Athlete, dist: number, start: number, end: number, ph: Physiology }} Leg */
/**
 * An exchange as it was run: the speeds in and out, the mark the outgoing runner went on and
 * the ideal one, how crowded the zone was, and what it cost against a flying baton.
 * @typedef {{ k: number, vIn: number, vOut: number, ideal?: number, gap: number|null, crowd?: number,
 *   tEntry?: number, vEntry?: number|null, X: number, cost: number|null }} Exchange
 */
/**
 * A relay team's slot: its legs, whose leg it is, the exchanges, the baton.
 * @typedef {{ lane: number|null, k: number, t0: number, lineT: number[], xc: Exchange[],
 *   fumble: { until: number, col: string|null|undefined }|null, next: Outgoing|null, legs: Leg[], ref: number,
 *   accK0: number, settle?: number, drops?: number }} RelayState
 */
/**
 * Someone on the track who isn't in the race: the next leg's runner waiting in the zone (and
 * going), or the last leg's runner easing off after the handoff.
 * @typedef {{ fig: true, ath: Athlete, ph: Physiology, team: Team|undefined, teamId: string, s: number, l: number,
 *   vl: number, v: number, vEq: number, phase: number, done: boolean, isPlayer: false, bonk: false,
 *   idx: number, baton?: undefined, fall?: undefined, lean?: undefined, time?: undefined, tag?: undefined, nj?: undefined,
 *   _sx?: number | null, _sy?: number, dep?: number, _stT?: number }} FigureBase (the `_` fields and
 *   `dep`: where the renderers last drew them)
 */
/**
 * @typedef {FigureBase & { state: 'wait'|'go', slot: Runner, k: number, X: number, inLane: boolean, lt: number,
 * goGap: number|null, ideal?: number, crowd?: number, vEntry?: number|null, tEntry?: number, sBack?: number }} Outgoing
 */
/** @typedef {FigureBase & { state: 'spent', ttl: number }} Spent */
/** @typedef {Outgoing|Spent} Figure */
/**
 * The lanes for a staggered start: how many, each lane's start and first exchange, the draw.
 * @typedef {{ lanes: number, st: number[], ex1: number[], laneOf: number[], B: number,
 *   laneC: (j: number) => number }} Geo
 */

// finish times to the hundredth, as the results and the records give them
/** @param {number} t */
const fmtFin = (t) => fmtTime(t, 2);

/** @type {Record<string, RelayDef>} */
export const RELAYS = {
  // in lanes through leg 1 and the first bend of leg 2
  '4x400': { key: '4x400', name: '4×400 m', short: '4×400', legs: [400, 400, 400, 400], lanesTo: 515.6 },
  // first bend in lanes
  '4x800': { key: '4x800', name: '4×800 m', short: '4×800', legs: [800, 800, 800, 800], lanesTo: 115.6 },
  dmr: { key: 'dmr', name: 'Distance medley relay', short: 'DMR', legs: [1200, 400, 800, 1600], lanesTo: 0 },
  '4x1600': { key: '4x1600', name: '4×1600 m', short: '4×1600', legs: [1600, 1600, 1600, 1600], lanesTo: 0 },
};
/** @type {Record<Tier, string[]>} */
export const RELAY_EVENTS = { hs: ['4x400', '4x800', '4x1600'], college: ['4x400', '4x800', 'dmr'],
    pro: ['4x400', '4x800', 'dmr'] };
// indoors: high schools run the 4×800, DMR and 4×400 (as at New Balance Nationals); the
// NCAA championships hold the DMR and the 4×400, and conference meets often a 4×800 too
const INDOOR_EVENTS = ['4x400', '4x800', 'dmr'];
/** @param {Tier} tier @param {Course|null|undefined} course */
export const relayEventsFor = (tier, course) => (course?.indoor ? INDOOR_EVENTS : RELAY_EVENTS[tier]);
/**
 * How far a relay runs in lanes on this track: outdoors as RELAYS says, indoors the 4×400
 * alone, through three turns (a lap and a bend).
 * @param {string} k @param {Course|null|undefined} course
 */
export function lanesToOn(k, course) {
  if (!course?.oval) return RELAYS[k].lanesTo;
  const g = ovalOf(course);
  return k === '4x400' ? g.lap + g.bend : 0;
}
/** a relay's key (an event may be a distance) @param {unknown} k @returns {k is string} */
export const isRelay = (k) => typeof k === 'string' && Object.hasOwn(RELAYS, k);
/** @param {string} k */
export const relayName = (k) => (isRelay(k) ? RELAYS[k].name : k);
/** @param {string} k */
export const relayShort = (k) => (isRelay(k) ? RELAYS[k].short : k);

const ZONE = 10; // half the exchange zone
const REACH = 0.3; // the baton changes hands this far ahead of the incoming runner
const BATON = ['#f2c230', '#e2231a', '#2f80ed', '#27ae60', '#f2994a', '#9b51e0', '#f4f4f0', '#ec4899', '#14b8a6',
  '#a3e635', '#fb7185', '#60a5fa'];

// --- physiology on a leg ---------------------------------------------------------------
// The race engine's model is built for 1500 m and up. A 400 m leg is mostly anaerobic, so
// a quarter-miler gets their own speed and tank from speed and kick; 800 m and longer legs
// use the open race's.
const TRACK_COST = 1.05; // the track surface's cost in the engine (TERRAIN.track)
/**
 * A fresh 400 m runner's average speed over a flying 400, m/s, from the sprint rating.
 * @param {number} R @param {string} sex
 */
function quarterSpeed(R, sex) {
  const v = (7.77 + 0.039 * clamp(R - 50, -30, 26) + 0.0125 * Math.max(0, R - 76)) * 0.967;
  return v * (sex === 'F' ? 0.875 : 1);
}
// 800 m and longer legs are the open race's own model (the 800's smaller tank too, trackEvents.js), so a leg is what the
// same runner would run alone, and a second or two quicker: a running start, and the race strung out. The share of speed
// each leg gets for that.
/** @type {Record<number, number>} */
const LEG_V = { 800: 1.012, 1200: 1.018, 1600: 1.01 };
/**
 * @param {Athlete} ath @param {number} dist @param {{ dayForm?: number, freshness?: number }} o
 * @param {import('./types.js').Division} div
 */
function legPhysiology(ath, dist, { dayForm = 0, freshness = 0 }, div) {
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
  if (dist <= 800) tank800(ph, ath);
  const kv = LEG_V[dist] ?? 1;
  ph.cs *= kv; ph.vmax *= kv;
  return ph;
}

/**
 * Make a runner into a specialist for their leg: a 400 m runner trades endurance for speed and
 * kick; an 800 m runner leans a little that way. (`deep`: points that are for the longer legs only.)
 * @param {Athlete} ath @param {number} dist @param {RNG} rng
 */
export function specialize(ath, dist, rng, deep = 0) {
  const a = ath.a, L = a.end - (dist <= 400 ? deep : 0);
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

/** @typedef {{ team: Team, legs: Athlete[] }} Included a team that runs whatever the field */
/** @typedef {Entrant & { legs: Athlete[] }} RelayEntrant */
// Teams for a relay section: four runners each, picked and ordered the way coaches do it
// (second-best leads off, the best anchors).
const LEG_ORDER = [1, 3, 2, 0];
/**
 * How much better than its level a field's 800 m and longer legs are run. A school that gets this far has four good runners,
 * not one: 9 points at a high school, a few in college. No country has four of the world's best: fewer for the pros. (With
 * this the winning times are the real ones, see docs/track.md.)
 * @param {number} level
 */
const deepBy = (level) => clamp((78 - level) * (level > 78 ? 0.75 : 0.45), -9, 9);
/**
 * @param {RNG} rng
 * @param {{ divKey: DivKey, relay: string, nTeams: number, level: number, pool?: Partial<import('../game/fields.js').FieldOpts>, include?: Included[] }} o
 */
export function relayField(rng, { divKey, relay, nTeams, level, pool = {}, include = [] }) {
  const R = RELAYS[relay];
  const avoid = /** @type {never[]} */ (include.flatMap((inc) => inc.legs));
  const deep = relay === '4x400' ? 0 : deepBy(level);
  const f = makeField(rng, { divKey, nTeams, perTeam: 4, level: level + deep, region: undefined, avoid, stars: false, ...pool });
  /** @type {Record<string, Athlete[]>} */
  const byTeam = {};
  for (const e of f.entrants) {
    if (!(e.teamId in byTeam)) byTeam[e.teamId] = [];
    byTeam[e.teamId].push(e.ath);
  }
  /** @type {Record<string, Team>} */
  const teams = { ...f.teams };
  /** @type {RelayEntrant[]} */
  const entrants = [];
  for (const inc of include) { teams[inc.team.id] = inc.team; entrants.push({ ath: inc.legs[0], teamId: inc.team.id,
      legs: inc.legs }); }
  for (const [id, aths] of Object.entries(byTeam)) {
    aths.sort((a, b) => b.a.end - a.a.end);
    const legs = R.legs.map((d, k) => specialize(aths[LEG_ORDER[k]], d, rng, deep));
    entrants.push({ ath: legs[0], teamId: id, legs });
  }
  return { teams, entrants };
}

/**
 * The player's team: you on the leg you picked, three teammates around your level.
 * @param {RNG} rng
 * @param {{ divKey: DivKey, relay: string, me: Athlete, leg: number, level: number, nation?: string|null }} o
 */
function playerRelayTeam(rng, { divKey, relay, me, leg, level, nation = null }) {
  const div = DIVISIONS[divKey], book = new NameBook([me]);
  const deep = relay === '4x400' ? 0 : deepBy(level);
  return RELAYS[relay].legs.map((d, k) => {
    if (k !== leg) return specialize(makeAthlete(rng, { sex: div.sex, level: level + deep + 1 - k * 1.2, nation,
        tier: div.tier, book }), d, rng, deep);
    const copy = { ...me, a: { ...me.a } };
    if (d > 400) return specialize(copy, d, rng);
    copy.a.end = clamp(copy.a.end - 10, 20, 99); copy.a.spd = clamp(copy.a.spd + 3, 20, 99); copy.a.kck =
        clamp(copy.a.kck + 3, 20, 99);
    copy.relayLeg = d;
    return copy;
  });
}

/**
 * @typedef {object} RelayOpts
 * @property {Course} course
 * @property {DivKey} divKey
 * @property {string} relay
 * @property {number} nTeams
 * @property {number} level
 * @property {number} [mates] your teammates' level
 * @property {number} seed
 * @property {Athlete|null} [player]
 * @property {Team|null} [team]
 * @property {number} [leg]
 * @property {string} [meetName]
 * @property {import('../data/hours.js').Hour | 'random'} [hour]
 * @property {boolean} [raceDay]
 * @property {number|null} [goal]
 * @property {string|null} [nation]
 */
/** Build a relay race. `player`/`team`/`leg`: you and your team, or none to watch. @param {RelayOpts} o */
export function makeRelayRace(o) {
  const { course, divKey, relay, nTeams, level, seed, player = null, team = null, leg = 0 } = o;
  const rng = new RNG(seed);
  /** @type {Included[]} */
  const include = [];
  if (player && team) include.push({ team, legs: playerRelayTeam(rng,
      { divKey, relay, me: player, leg, level: o.mates ?? level, nation: o.nation }) });
  const f = relayField(rng, { divKey, relay, nTeams: Math.max(2, nTeams - include.length), level, include });
  return new RelayRace({
    course, divKey, distance: RELAYS[relay].legs.reduce((a, b) => a + b, 0), entrants: f.entrants, teams: f.teams,
    relay, playerIds: player ? [player.id] : [], meetName: o.meetName ?? '', raceDay: o.raceDay ?? true,
    goal: o.goal ?? null, seed, ...(o.hour ? { hour: o.hour } : {}),
  });
}

// Quick race: the field's strength over the level's base (the relay times in docs/track.md are
// for the championship field), and how many teams run in the section.
/** @type {Record<string, { lvl: number, lanes: number, open: number }|undefined>} */
export const RELAY_FIELDS = { dual: { lvl: 0, lanes: 4, open: 4 }, inv: { lvl: 3, lanes: 8, open: 10 },
    champ: { lvl: 6, lanes: 8, open: 12 } };
/** @param {string} k @param {string} field @param {Course|null} [course] */
export function relayTeamCount(k, field, course = null) {
  const F = RELAY_FIELDS[field], lanes = lanesToOn(k, course);
  const n = (lanes ? F?.lanes : F?.open) ?? 8;
  if (!course?.oval) return n;
  return Math.min(n, lanes ? ovalOf(course).lanes : 8); // six lanes indoors
}
/** @type {Record<string, ((n: number) => number)|undefined>} */
const GOAL_BY = { varsity: (n) => Math.ceil(n / 2), star: () => 3, phenom: () => 1 };
/**
 * @param {{ course: Course, divKey: DivKey, relay: string, field?: string, me?: Athlete|null, team?: Team|null,
 *   leg?: number, goalBy?: string, meetName?: string, seed?: number, hour?: import('../data/hours.js').Hour | 'random' }} o
 */
export function quickRelay({ course, divKey, relay, field = 'inv', me = null, team = null, leg = 0,
    goalBy = 'star', meetName = '', seed, hour }) {
  const tier = DIVISIONS[divKey].tier, n = relayTeamCount(relay, field, course);
  const level = BASE_LEVEL[tier] + (RELAY_FIELDS[field]?.lvl ?? 3);
  // your teammates are a team at your level: halfway between you and the field, a little better
  const mates = me ? level + 1 + 0.5 * (me.a.end - level) : level;
  const goal = me ? Math.min(n, (GOAL_BY[goalBy] ?? (() => 3))(n)) : null;
  return makeRelayRace({
    course, divKey, relay, nTeams: n, level, mates, seed: seed ??
        (Math.random() * 1e9) | 0, player: me, team, leg, meetName, goal, hour,
    nation: tier === 'pro' ? 'USA' : null,
  });
}

/** A runner's relay slot: every runner in a RelayRace has one. @param {Runner} r */
const st = (r) => /** @type {RelayState} */ (r.relay);
export { st as relaySlot };

// ---------------------------------------------------------------------------------------
/** @type {Figure[]} */ const NOBODY = [];
/** relays: the runners waiting in the exchange zone (a race as a worker has it, to draw, too: render/viewPack.js) @param {Race} race */
export const figuresOf = (race) => /** @type {{ figures?: Figure[] }} */ (race).figures ?? NOBODY;
export class RelayRace extends Race {
  /** @param {import('./race.js').RaceConfig} cfg */
  constructor(cfg) {
    super(cfg);
    // set while the engine built the runners (makeRunner, gridStart): declared here, kept
    /** @type {Geo|undefined} */ this.geoCache = this.geoCache; // eslint-disable-line no-self-assign
    /** @type {Figure[]|undefined} */ this.figs = this.figs; // eslint-disable-line no-self-assign
    /** @type {Set<number>|undefined} */ this.exSaid = undefined;
    const R = this.relay, n = this.runners.length;
    const legs = `${R.name}: legs of ${R.legs.join(', ')} m`;
    this.events[0].text = `${this.course.name}. ${this.div.label}, ${legs}. ${n} teams.`;
    for (const r of this.runners) this.waitNext(r);
  }
  get relay() { return RELAYS[/** @type {string} */ (this.cfg.relay)]; }
  /** @returns {Figure[]} */
  get figures() { return (this.figs ??= []); }

  // --- geometry: lanes, the stagger and the exchange lines -------------------------------
  // In lanes the stagger makes every lane the same distance: each lane starts far enough
  // ahead to make up the extra ground it covers on the bends (the engine's bend geometry).
  /** @returns {Geo} */
  geo() {
    return (this.geoCache ??= this.makeGeo());
  }
  /** @returns {Geo} */
  makeGeo() {
    const R = this.relay, tr = this.track, w = tr.widthAt(0), B = lanesToOn(R.key, this.course);
    const g = ovalOf(this.course), LANE = g.laneW;
    /** @param {number} j */
    const off = (j) => LANE * (j + 0.5) - w / 2;
    /** @param {number} b @param {number} o */
    const ground = (b, o) =>
        { let m = 0; for (let s = 0; s < b; s += 0.25) m += 0.25 * tr.lineFactor(s, o); return m; };
    /** @param {number} from @param {number} o @param {number} need */
    const march = (from, o, need) =>
        { let s = from, m = 0; while (m < need) { m += 0.25 * tr.lineFactor(s, o); s += 0.25; } return s; };
    const lanes = B ? g.lanes : 0, st0 = [], ex1 = [], leg0 = R.legs[0];
    const ref = B ? ground(B, off(0)) : 0, ref1 = B ? ground(Math.min(B, leg0), off(0)) : 0;
    for (let j = 0; j < lanes; j++) {
      const total = ground(B, off(j));
      st0[j] = j ? march(0, off(j), total - ref) : 0;
      ex1[j] = B > leg0 && j ? march(st0[j], off(j), ref1) : leg0;
    }
    // lane draw: the middle lanes first (seeded lanes 4, 5, 3, 6, then the outside)
    const pref = [3, 4, 2, 5, 1, 6, 0, 7].filter((j) => j < (lanes || 8)); // six lanes indoors: 4, 5, 3, 6, 2, 1
    const order = this.rng.shuffle([...Array(this.cfg.entrants.length).keys()]);
    /** @type {number[]} */
    const laneOf = [];
    order.forEach((i, k) => (laneOf[i] = pref[k % pref.length]));
    return { lanes, st: st0, ex1, laneOf, B, laneC: (j) => LANE * (j + 0.5) };
  }

  // --- runners ------------------------------------------------------------------------------
  /** @param {import('./race.js').RaceConfig['entrants'][number]} e @param {number} i */
  makeRunner(e, i) {
    const r = super.makeRunner(e, i);
    const R = this.relay, G = this.geo(), D = this.D;
    const legs = e.legs ?? [e.ath, e.ath, e.ath, e.ath];
    const lane = G.lanes ? G.laneOf[i] : null;
    let start = lane != null ? G.st[lane] : 0;
    /** @param {number} k */
    const endOf = (k) => {
      if (k === R.legs.length - 1) return D;
      if (k === 0 && lane != null) return G.ex1[lane];
      return R.legs.slice(0, k + 1).reduce((a, b) => a + b, 0);
    };
    r.relay = {
      lane, k: 0, t0: 0, lineT: [], xc: [], fumble: null, next: null, ref: 0, accK0: 1,
      legs: legs.map((ath, k) => {
        const dist = R.legs[k], end = endOf(k);
        const form = this.cfg.raceDay ? {} : { dayForm: e.dayForm ?? dayFormRoll(this.rng, ath),
            freshness: e.freshness ?? 0 };
        const ph = legPhysiology(ath, dist, form, this.div);
        if (this.course.alt) { ph.cs *= altitudeCS(this.course.alt); ph.dprime *= altitudeReserve(this.course.alt); }
        const K = kickOf(dist, true);
        if (K) kickPhysiology(ph, ath, K);
        const L = { ath, dist, start, end, ph };
        start = end;
        return L;
      }),
    };
    r.isPlayer = legs.some((a) => this.playerIds.has(a.id));
    r.ctrl = r.isPlayer ? newCtrl() : null;
    r.baton = BATON[(lane ?? i) % BATON.length];
    this.takeLeg(r, 0);
    return r;
  }
  /**
   * Put leg k's runner in the slot: their physiology, a full tank, their own pacing.
   * @param {Runner} r @param {number} k
   */
  takeLeg(r, k) {
    const R = st(r), L = R.legs[k], E = this.track.E;
    R.k = k;
    r.ath = L.ath; r.ph = L.ph; r.w = L.ph.dprime;
    r.kickLeft = L.ph.kick; r.kickOpen = false; r.went = false;
    r.tactic = L.ath.tactic;
    r.bonk = false; r.bonkLogged = false; r.csPen = 0; r.bonks = 0; r.cover = null; r.coverSeen =
        undefined; r.order = null;
    r.target = L.ph.cs; r.decideIn = 0;
    R.t0 = this.t;
    let accK = 1.2;
    if (L.dist <= 400) accK = 3;
    else if (L.dist <= 800) accK = 1.6;
    r.accK = R.accK0 = accK;
    // the even pace for the leg from a full tank: 100% on the effort dial for a 400 or 800 leg
    const re = Math.max(1, E[this.track.idx(L.end)] - E[this.track.idx(Math.max(0, L.start))]);
    R.ref = Math.min(L.ph.vmax, L.ph.cs / Math.max(0.02, 1 - (L.ph.dprime + L.ph.kick) / re));
  }
  gridStart() {
    const G = this.geo();
    if (!G.lanes) { super.gridStart(); return; }
    for (const r of this.runners) {
      const j = /** @type {number} */ (st(r).lane);
      r.s = G.st[j]; r.l = r.lt = G.laneC(j);
      r.laneBias = j / 7;
    }
  }
  /** @param {Runner} r */
  leg(r) { const R = st(r); return R.legs[R.k]; }
  // relay hooks (see race.js): legs 2-4 start on the run, and so does a 400 or 800 leg
  // out of the blocks: no opening rush for position, the leg is the race
  /** @param {Runner} r */
  legStart(r) { const L = this.leg(r); return st(r).k > 0 || L.dist <= 800 ? -1e9 : L.start; }
  /** Keep running to the handoff. @param {Runner} r */
  legEnd(r) { const R = st(r); return R.legs[R.k].end + (R.k < R.legs.length - 1 ? ZONE / 2 : 0); }
  /** How far through their own leg. @param {Runner} r */
  legFrac(r) { const L = this.leg(r); return Math.min(1, Math.max(0, (r.s - L.start) / Math.max(1, L.end - L.start))); }
  /** Critical speed drifts over the leg, not the whole relay. @param {Runner} r */
  csNow(r) { return r.ph.cs * (1 - r.ph.drift * ((this.t - st(r).t0) / 60)) * (1 - (r.csPen ?? 0)); }
  /** @param {Runner} r */
  isMine(r) { return this.playerIds.has(r.ath.id); }
  /** The effort dial: % of critical speed on a long leg, % of the leg's even pace on a 400 or 800. @param {Runner} r */
  effortRef(r) { return this.leg(r).dist <= 800 ? st(r).ref : this.csNow(r); }
  /** @param {Runner} r */
  inStartSprint(r) { const L = this.leg(r); return st(r).k === 0 && L.dist >= 1200 && r.s - L.start < 150; }

  /** @param {Runner} r */
  playerTarget(r) {
    const c = /** @type {import('./types.js').Ctrl} */ (r.ctrl);
    if (!this.isMine(r) || c.auto) { this.decide(r); return r.target; }
    const cs = this.csNow(r), ref = this.effortRef(r);
    if (c.surge) return r.ph.vmax;
    if (!c.touched) {
      if (this.inStartSprint(r)) { const sp = cs * r.ph.startBoost; return c.base != null ?
          Math.max(cs * 0.6, sp + ref * (c.effort - c.base)) : sp; }
      c.touched = true;
      if (!c.dialSet) { c.dialSet = true; c.effort = this.defaultEffort(r); }
    }
    const ahead = c.follow ? this.groupAhead(r, 12) : null;
    if (ahead) return Math.min(r.ph.vmax, ahead.v * this.track.cost(r.s, r.ph) * 1.008);
    return ref * c.effort;
  }

  // --- the step: lanes, the exchange, the runners waiting in the zone ---------------------------
  /** @param {number} dt */
  step(dt) {
    if (this.done) return;
    const G = this.geo();
    for (const r of this.runners) {
      r.s0 = r.s;
      if (!r.done) this.prepare(r, G);
    }
    super.step(dt);
    for (const r of this.runners) this.exchange(r, dt);
    this.moveFigures(dt);
  }
  /** Before the engine's step: lanes, whose leg it is, the baton settling. @param {Runner} r @param {Geo} G */
  prepare(r, G) {
    const R = st(r);
    // in lanes until the break line
    if (G.lanes && r.s < G.B) {
      r.lt = G.laneC(/** @type {number} */ (R.lane)); r.passT = Math.max(r.passT, 0.3);
      if (r.ctrl) r.ctrl.steer = 0;
    }
    // a teammate's leg runs itself; your leg is yours
    const c = r.ctrl;
    if (c && !this.isMine(r)) { c.auto = true; c.surge = false; c.follow = false; c.steer = 0; c.held =
        true; c.touched = true; }
    else if (c?.held) { c.held = false; c.auto = false; c.touched = false; }
    // a couple of strides to get the baton settled and switch hands before driving on
    r.accK = (R.settle ?? -Infinity) > this.t ? 0.5 : R.accK0;
    const fb = R.fumble;
    if (!fb) return;
    if (this.t < fb.until) { r.vEq = Math.min(r.vEq, 0.5); r.baton = null; }
    else { R.fumble = null; r.baton = fb.col; }
  }

  /** The next leg's runner walks out to the back of the zone. @param {Runner} r */
  waitNext(r) {
    const R = st(r), k = R.k, G = this.geo();
    if (k >= R.legs.length - 1) { R.next = null; return; }
    const X = R.legs[k].end, nx = R.legs[k + 1], inLane = !!G.lanes && X < G.B;
    const l = inLane ? G.laneC(/** @type {number} */ (R.lane)) : 0.6;
    /** @type {Outgoing} */
    const F = {
      fig: true, state: 'wait', slot: r, k: k + 1, X, inLane, ath: nx.ath, ph: nx.ph, team: r.team, teamId: r.teamId,
      s: X - ZONE + 0.4, l, vl: l, lt: l, v: 0, vEq: 0, phase: this.rng.range(0, 6.28), done: true, isPlayer: false,
      bonk: false,
      idx: r.idx, goGap: null,
    };
    R.next = F;
    this.figures.push(F);
  }

  /**
   * Where the outgoing runner should start: the incoming runner's distance out at which,
   * accelerating, they're caught at about 90% of the incoming speed.
   * @param {Outgoing} F @param {number} vIn
   */
  idealGap(F, vIn) {
    const vC = this.outSpeed(F), a0 = this.outAcc(F);
    let s = 0, v = 0, g = 0, t = 0;
    const want = 0.9 * Math.min(vIn, vC);
    while (v < want && t < 6) { v += a0 * Math.max(0,
        1 - (v / vC) ** 2) * 0.05; s += v * 0.05; g += vIn * 0.05; t += 0.05; }
    return clamp(g - s + REACH, 3, 22);
  }
  /** @param {Outgoing} F */
  outSpeed(F) {
    const L = st(F.slot).legs[F.k];
    if (L.dist <= 400) return L.ph.vmax / TRACK_COST;
    const E = this.track.E, re = Math.max(1, E[this.track.idx(L.end)] - E[this.track.idx(Math.max(0, L.start))]);
    const ref = Math.min(L.ph.vmax, L.ph.cs / Math.max(0.02, 1 - (L.ph.dprime + L.ph.kick) / re));
    return ref / TRACK_COST;
  }
  /** @param {Outgoing} F */
  outAcc(F) {
    const d = st(F.slot).legs[F.k].dist;
    if (d <= 400) return 5;
    return d <= 800 ? 4.2 : 3.6;
  }

  /** @param {Runner} r @param {number} dt */
  exchange(r, dt) {
    const F = st(r).next;
    // ground speed along the race line (the inside of a bend is shorter)
    r.vs = dt > 0 ? (r.s - (r.s0 ?? r.s)) / dt : r.v;
    this.lineTimes(r);
    this.exchangeCost(r);
    if (!F || r.done) return;
    const gap = F.s - r.s;
    if (F.state === 'wait') {
      if (F.goGap == null && gap < 45) {
        // judging the mark: racecraft, and a crowded zone, make it a guess
        const iq = F.ath.a.iq || 50, crowd = this.crowdAt(F, r);
        const sd = 0.04 + 0.2 * (1 - iq / 100) + 0.1 * crowd;
        F.ideal = this.idealGap(F, Math.max(3, r.v));
        F.goGap = F.ideal * clamp(1 + this.rng.normal(0, sd), 0.45, 1.8);
        F.crowd = crowd; F.vEntry = null;
      }
      if (F.goGap != null && gap <= F.goGap) { F.state = 'go'; F.done = false; }
    }
    if (F.vEntry == null && r.s >= F.X - ZONE) { F.vEntry = Math.max(0.5, r.vs); F.tEntry =
        this.t - (r.s - (F.X - ZONE)) / F.vEntry; }
    if (r.s + REACH >= F.s) this.handoff(r, F);
  }
  /** The baton changes hands. @param {Runner} r @param {Outgoing} F */
  handoff(r, F) {
    const R = st(r), G = this.geo();
    const iq = ((r.ath.a.iq || 50) + (F.ath.a.iq || 50)) / 2;
    const crowd = this.crowdAt(F, r);
    const mismatch = Math.max(0, Math.abs(r.v - F.v) / Math.max(1, r.v) - 0.35);
    const pDrop = 0.0004 + 0.002 * (1 - iq / 100) + 0.0015 * crowd + 0.006 * mismatch;
    /** @type {Spent} */
    const spent = {
      fig: true, state: 'spent', ath: r.ath, ph: r.ph, team: r.team, teamId: r.teamId, s: r.s, l: r.l, vl: r.l, v: r.v,
      vEq: r.vEq,
      phase: r.phase, done: true, isPlayer: false, bonk: false, idx: r.idx, ttl: 3.5,
    };
    // the first team through an exchange leads there, unless the exchange is still staggered in lanes
    const cum = R.legs.slice(0, F.k).reduce((x, l) => x + l.dist, 0), said = (this.exSaid ??= new Set());
    const leader = !said.has(F.k) && cum >= G.B;
    said.add(F.k);
    const wasMine = this.isMine(r);
    const out = F.ath, vOut = F.v * (crowd > 1 ? 0.92 : 1);
    this.takeLeg(r, F.k);
    r.s = Math.max(r.s, F.s); r.l = r.lt = F.l; r.lv = 0;
    r.v = vOut; r.vEq = vOut * this.track.cost(r.s, r.ph); r.es = r.vEq;
    r.passT = 0.6;
    R.settle = this.t + 1.4 + 1.4 * (1 - iq / 100) + 0.6 * crowd;
    r.phase = F.phase;
    this.figures.splice(this.figures.indexOf(F), 1);
    this.figures.push(spent);
    R.xc.push({ k: F.k, vIn: spent.v, vOut, ideal: F.ideal, gap: F.goGap, crowd, tEntry: F.tEntry,
        vEntry: F.vEntry, X: F.X, cost: null });
    if (this.rng.next() < pDrop) {
      R.fumble = { until: this.t + 1.6 + this.rng.next() * 1.8, col: r.baton };
      R.drops = (R.drops ?? 0) + 1;
      this.log(`${r.team?.name ?? shortName(out)} drops the baton at the ${ordinal(F.k)} exchange.`, 'bonk', r);
    } else if (wasMine) this.log(`You hand off to ${shortName(out)} in ${ordinal(r.curPlace)}.`, 'player', r);
    else if (this.isMine(r)) {
      this.log(`You have the baton in ${ordinal(r.curPlace)}. Leg ${F.k + 1}: ${R.legs[F.k].dist} m.`, 'player', r);
    } else if (leader) {
      this.log(`${r.team?.name ?? ''} leads at the ${ordinal(F.k)} exchange. ${shortName(out)} takes over.`, 'split', r);
    }
    this.waitNext(r);
    this.lineTimes(r);
  }
  /**
   * What an exchange cost, against a flying baton: the time from the back of the zone to 40 m
   * past the line, less that distance at the incoming runner's speed up to the line and the new
   * runner's speed 40 m on.
   * @param {Runner} r
   */
  exchangeCost(r) {
    const x = st(r).xc.at(-1);
    if (!x || x.cost != null || x.tEntry == null || x.vEntry == null || r.s < x.X + 40) return;
    const v = Math.max(0.5, r.vs ?? 0), t40 = this.t - (r.s - (x.X + 40)) / v;
    x.cost = t40 - x.tEntry - (ZONE / x.vEntry + 40 / v);
  }
  /** The team's time at each exchange line, wherever the baton is when it crosses. @param {Runner} r */
  lineTimes(r) {
    const R = st(r);
    while (R.lineT.length < R.legs.length - 1 && r.s >= R.legs[R.lineT.length].end) {
      const X = R.legs[R.lineT.length].end;
      R.lineT.push((r.s0 ?? r.s) < X ? this.t - (r.s - X) / Math.max(0.5, r.v) : this.t);
    }
  }

  /** Other teams (running, or waiting to go) right on top of this exchange. @param {Outgoing} F @param {Runner} r */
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

  /** @param {number} dt */
  moveFigures(dt) {
    const figs = this.figures, w = this.track.widthAt(0);
    // runners waiting on a shared zone line up across it, the leading team on the inside
    /** @type {Record<number, Outgoing[]>} */
    const lines = {};
    for (const F of figs) if (F.state === 'wait' && !F.inLane) (lines[F.X] ??= []).push(F);
    for (const list of Object.values(lines)) {
      list.sort((a, b) => b.slot.s - a.slot.s);
      list.forEach((F, i) => { F.lt = Math.min(w - 0.5, 0.6 + (i % 8) * 1.1); F.sBack =
          F.X - ZONE + 0.4 - Math.floor(i / 8) * 1.4; });
    }
    for (let i = figs.length - 1; i >= 0; i--) {
      const F = figs[i];
      if (F.state === 'spent') {
        F.v = Math.max(0, F.v - 3 * dt);
        F.vEq = F.v * TRACK_COST;
        F.s += F.v * dt;
        F.l += clamp(0.25 - F.l, -0.8 * dt, 0.8 * dt); // easing in to the curb, out of the way
        F.ttl -= dt;
        if (F.ttl <= 0) { figs.splice(i, 1); continue; }
      } else if (F.state === 'go') this.runToBeCaught(F, dt);
      else {
        F.l += clamp(F.lt - F.l, -1.4 * dt, 1.4 * dt);
        if (F.sBack != null) F.s += clamp(F.sBack - F.s, -1.4 * dt, 1.4 * dt);
      }
      F.vl = F.l;
    }
  }
  /**
   * Run to be caught: an outgoing runner who went early looks back and eases.
   * @param {Outgoing} F @param {number} dt
   */
  runToBeCaught(F, dt) {
    const r = F.slot, vC = this.outSpeed(F);
    const early = F.s - r.s > (F.ideal ?? 8) * 0.5 && F.v > r.v * 0.6;
    let cap = Math.min(vC, Math.max(r.v * (early ? 0.85 : 0.95), 3));
    if (F.s > F.X + ZONE - 2.5) cap = Math.min(cap, r.v * 0.6); // the end of the zone: wait for the baton
    const a = F.v < cap ? this.outAcc(F) * Math.max(0.05,
        1 - (F.v / Math.max(vC, 0.1)) ** 2) * ((F.crowd ?? 0) > 1 ? 0.85 : 1) : -3.5;
    F.v = clamp(F.v + a * dt, 0, Math.max(cap, F.v - 3.5 * dt));
    F.s = Math.min(F.s + F.v * dt, F.X + ZONE - 0.3);
    F.vEq = F.v * TRACK_COST;
  }

  /**
   * The race engine talks to the player's runner; on a teammate's leg, talk about the team.
   * @param {string} text @param {LogType} type @param {Runner|null} who
   */
  log(text, type = 'info', who = null) {
    const R = who?.relay;
    if (type === 'player' && who && R && !who.done && !this.isMine(who)) {
      if (/^Lap \d+: you're/.test(text)) text = text.replace("you're", 'your team is');
      else if (/^You've blown up/.test(text)) text = `${shortName(who.ath)} has blown up on leg ${R.k + 1}.`;
      else if (/^You're down/.test(text)) text = `${shortName(who.ath)} is down.`;
      else if (/\byou\b|^You/i.test(text) && !/^You (hand off|have the baton)/.test(text)) return;
    }
    super.log(text, type, who);
  }

  /** @param {Runner} r */
  onFinish(r) {
    const T = r.team?.name ?? shortName(r.ath), time = r.time ?? 0;
    if (r.place === 1) this.log(`${T} win in ${fmtFin(time)}. ${shortName(r.ath)} brings it home.`, 'win', r);
    else if (r.isPlayer) this.log(`Your team finishes ${ordinal(r.place)} in ${fmtFin(time)}.`, 'player', r);
    if (r.isPlayer && this.goal) this.log(r.place <= this.goal ?
        `Goal made, ${goalText(this.goal)}.` : `Goal missed, ${goalText(this.goal)}.`, 'player', r);
  }

  // --- for the HUD and results -------------------------------------------------------
  /** A team's leg splits, line to line (the first from the gun, the last to the finish). @param {Runner} r */
  legSplits(r) {
    const R = st(r), n = R.legs.length;
    /** @type {(number|null)[]} */
    const out = [];
    let prev = 0;
    for (let k = 0; k < n; k++) {
      const t = k < n - 1 ? R.lineT.at(k) : r.time;
      if (t == null) break;
      out.push(t - prev);
      prev = t;
    }
    while (out.length < n) out.push(null);
    return out;
  }
  /** The time on the current leg so far. @param {Runner} r */
  legClock(r) { const R = st(r); return this.t - (R.k ? R.lineT.at(R.k - 1) ?? R.t0 : 0); }
  /** @param {Runner|null|undefined} f */
  relayHud(f) {
    const R = f?.relay;
    if (!f || !R) return null;
    const n = R.legs.length, L = R.legs[R.k];
    if (f.done) return { sec: 'Finished', next: `${f.team?.name ?? ''} · ${fmtFin(f.time ?? 0)}` };
    const lp = this.course.lap || 400, laps = Math.round(L.dist / lp);
    const lapIn = Math.min(laps, Math.floor(Math.max(0, f.s - L.start) / lp) + 1);
    const sec = `Leg ${R.k + 1} of ${n} · ${L.dist} m${laps > 1 ? ` · lap ${lapIn} of ${laps}` : ''}`;
    // running clocks are cut to the tenth (so 119.96 shows as 1:59.9, not 1:60.0)
    /** @param {number} x */
    const clk = (x) => { x = Math.floor(x * 10) / 10; return x < 60 ? x.toFixed(1) : fmtTime(x, 1); };
    const prev = this.legSplits(f).slice(0, R.k).filter((x) => x != null).map(clk).join(' + ');
    const leg = `leg ${clk(this.legClock(f))}`; // (the team's time is the race clock, beside it)
    const splits = prev ? ` · splits ${prev}` : '';
    return { sec, next: `${shortName(f.ath)} (${f.team?.short ?? ''}) has the baton · ${leg}${splits}` };
  }
  /** The player's console line. @param {Runner|null|undefined} P */
  relayStatus(P) {
    const R = P?.relay;
    if (!P || !R || P.done) return null;
    if (R.fumble) return { cls: 'warn', text: 'Dropped baton', teammate: !this.isMine(P) };
    if (this.isMine(P)) return { cls: '', text: `Your leg: ${R.legs[R.k].dist} m, leg ${R.k + 1} of ${R.legs.length}` };
    const mine = R.legs.findIndex((L) => this.playerIds.has(L.ath.id)), them =
        `Teammate ${shortName(P.ath)} on leg ${R.k + 1}.`;
    if (mine < R.k) return { cls: '', teammate: true, text: `${them} You ran leg ${mine + 1}.` };
    return { cls: '', teammate: true, text: `${them} You run leg ${mine + 1}, ${R.legs[mine].dist} m.` };
  }
}
