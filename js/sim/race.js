// Race engine. Every runner carries a critical-speed / W' energy model: running
// above critical speed drains a finite anaerobic tank, below it the tank refills.
// Hills, mud, heat and drafting change the metabolic cost of a given speed (track.js).
// Narrow sections physically box runners in, so position matters.

import { chance, restSide } from './afterLine.js';
import { startOf } from './startWidth.js';
import { DIVISIONS, VENUE_WIND } from '../data/courses.js';
import { clamp, lerp, RNG, smooth, ordinal, fmtTime, goalText, hashStr } from '../util.js';
import { kickIn, kickOf, kickPhysiology, kickWord, usableKick, wholeReserve, physiology, trackPhysiology, dayFormRoll, shortName } from './athlete.js';
import { routed } from './route.js';
import { buildPlan } from './plan.js';
import { altitudeCS, altitudeReserve } from '../data/oval.js';
import { rollForecast } from './forecast.js';
import { LiveWeather, makeForecast, mireOf } from './weather.js';
import { mudAtO, chooseMudLine } from './mudLines.js';
import { eventPlan, setupEvent, steepleStep, laneGrid, laneStep, waterfallGrid, alleyStep, pace800, isShortEv,
    eventPhysiology, realAt } from './trackEvents.js';
import { Track, gradeFactor } from './track.js';
import { talkState, commentary, introText, onStretch } from './commentary.js';
import { scoreTeams } from './scoring.js';
import { tapStep } from './jumpTiming.js';
import { letGoStep } from './downhill.js';
import { setPlan, planStep, partPace, startK } from './teamPlan.js';
import { nextMoment, holdPlayerCover, tallyStep, newTally, hillPace, HILL_BURN } from './moments.js';
import { coachStep } from './coachSpot.js';
import { easyOf, easyPace, easyCall } from './easyRace.js';

export { Track, gradeFactor, VENUE_WIND, scoreTeams };

/** @typedef {import('./types.js').Course} Course */
/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {import('./types.js').Entrant} Entrant */
/** @typedef {import('./types.js').Wind} Wind */
/** @typedef {import('./types.js').Forecast} Forecast */
/** @typedef {import('./scoring.js').Scoring} Scoring */
/** @typedef {{code:string, g:number, div:string, ev?:number|string, teamId:string}} TeamMeet a team career's meet */
/**
 * @typedef {object} RaceConfig
 * @property {Course} course
 * @property {import('./types.js').DivKey} divKey
 * @property {number} distance meters, or a track event's code
 * @property {(Entrant & { legs?: import('./types.js').Athlete[] })[]} entrants
 * @property {Record<string, import('./types.js').Team>} [teams]
 * @property {number} [seed]
 * @property {Scoring} [scoring]
 * @property {string[]} [playerIds]
 * @property {string} [meetName]
 * @property {import('../data/hours.js').Hour | 'random'} [hour] the light it is run in, picked for it, or random, by its seed (else its meet's: data/hours.js)
 * @property {import('../game/ceremony.js').Award | null} [award] what the meet gives its first ones (game/ceremony.js)
 * @property {number|null} [goal] the place the player is aiming for
 * @property {boolean} [raceDay] everyone fit and rested, no good or bad days (it's down to tactics)
 * @property {string} [relay]
 * @property {import('./guillotine.js').CutRule} [cuts] a guillotine race (CutRace): its rules
 * @property {import('./easyRace.js').EasyPlan} [easy] not run flat out by everyone (easyRace.js)
 * @property {import('./teamPlan.js').TeamPlan[]} [rivalPlans] what other coaches told theirs (game/rivalCoach.js)
 * @property {import('./teamPlan.js').TeamPlan | null} [plan] a coach's plan for their runners (teamPlan.js)
 * @property {Wind|null} [wind]
 * @property {false} [weather] keep the weather fixed
 * @property {boolean} [far] on the track the pro men keep more of their speed over a long race (trackPhysiology): every new race, none from before
 * @property {Forecast|null} [forecast] a forecast made earlier (the career meet preview)
 */

// The player's dip works in the last few meters: the Surge button reads Dip only there, so a
// surge for the line a little further out stays a surge.
export const DIP_M = 8;

/**
 * A meet's forecast before the race exists (the career and team-manager previews): seeded by
 * the save and the meet, so the preview and the race agree. None indoors. `month`: the
 * meet's (schedule.js meetMonth), for the time of year's temperature.
 * @param {Course|null|undefined} course @param {number} seed @param {number|null} [month]
 * @param {boolean} [was] by the rule of before the climate table, for what began under it
 */
export function meetForecast(course, seed, key = '', month = null, was = false) {
  if (!course) return null;
  if (course.track) return course.indoor || was ? null : rollForecast(course, new RNG((seed + hashStr(String(key))) >>> 0));
  const at = (seed + hashStr(String(key))) >>> 0;
  const fc = (was ? null : rollForecast(course, new RNG(at), { month })) ?? makeForecast(course, new RNG(at),
      { typicalWind: VENUE_WIND[course.id] ?? 2, month });
  return month == null ? fc : { ...fc, month }; // (for how the course looks then: render/seasons.js)
}
// Falls. Every shoulder-to-shoulder contact and every clipped heel carries a small chance
// of going down, per second of contact. Calibrated so a big championship field loses a
// few runners, mostly in the start crush, and a quiet track race almost never does.
/** slips a second on the steepest wet ground (slipRisk), and how much of that each kind of ground gives @type {Record<string, number>} */
const GRIP = { grass: 1, woods: 1, dirt: 0.9, mud: 1.2, sand: 0.3, gravel: 0.5, paved: 0.2, track: 0.08 }, SLIP = 0.0007,
  /** and how many times that at the end of days of rain */ MIRE = 17;
/** how long someone held up leaves the inside alone, s */ const AROUND = 2;
const FALL_RATE = 0.0007, PILE_RATE = 0.9; // per second of full contact; per second right behind a runner who is down
/** @type {Record<import('./types.js').Tactic, number>} how hard each style goes out */
const START_PUSH = { front: 1.05, kick: 0.97, pack: 1, even: 1 };
/** @type {Record<import('./types.js').Tactic, number>} the part of the tank each style has left for the kick */
const KEEP = { front: 0.09, even: 0.12, pack: 0.15, kick: 0.22 };
/** @type {Record<import('./types.js').Tactic, number>} and the drive for home, of what would last: the less, the later the sprint */
const LIFT = { front: 1, even: 0.985, pack: 0.975, kick: 0.95 };
/** @param {Race} race */
function toughness(race) {
  const g = race.track.grade, T = race.forecast?.temp ?? race.course.temp ?? 12;
  let up = 0;
  for (let s = 0; s < race.D; s += 5) up += Math.max(0, g[race.track.idx(s)]) * 5;
  return 1 + 0.04 * clamp(up * 1000 / race.D - 10, 0, 15) + 0.06 * clamp(T - 16, 0, 14);
}
/** @type {Record<'push'|'settle'|'go', number>} a coach's call (go: a push until it's time to kick, then the kick) */
const ORDER_K = { push: 1.04, settle: 0.965, go: 1.04 };
/** a coach's "go" sends a runner for the line from this far out */
export const GO_M = 1200;
/** @param {Runner} r */
const iqOf = (r) => (r.ath.a.iq || 50) / 100;
/** Race-day wind: the venue's usual strength, varied, from any direction. @param {Course} course @param {RNG} rng */
function raceWind(course, rng) {
  if (course.indoor) return { speed: 0, to: 0 };
  const speed = (VENUE_WIND[course.id] ?? 2) * rng.range(0.4, 1.35);
  return { speed, to: rng.range(0, Math.PI * 2) };
}
/**
 * On their heels and closing, or a runner down right in front of you.
 * @param {Runner} r @param {Runner} q @param {number} adl how far apart sideways
 */
function heels(r, q, adl) {
  const ahead = q.s - r.s;
  if (ahead <= 0 || adl >= 0.5) return { pile: 0, contact: 0 };
  if (q.fall && ahead < 1.4) return { pile: (1 - ahead / 1.4) * (1 - adl / 0.5), contact: 0 };
  return { pile: 0, contact: ahead < 0.4 && adl < 0.3 && r.v > q.v + 0.2 ? 1.2 * (1 - adl / 0.3) : 0 };
}
/**
 * Split points: every kilometer, or on a track every time the runners cross the line (a 1500
 * starts 100 m round, so its first split is at 300 m).
 * @param {Course} course @param {Track} tr
 */
function splitPoints(course, tr) {
  const U = course.track ? course.lap : 1000;
  let first = course.track ? U - (tr.offset % U) : U;
  if (first < U * 0.25) first += U; // a mile starts 9 m behind the line: its first split is at 409 m (209 m indoors)
  const out = [];
  for (let x = first; x <= tr.D + 0.01; x += U) out.push(x);
  return out;
}

/**
 * Is the pace being run something other than the dial's: auto-pace, following, a covered move, the
 * kick, or a dial never set? @param {Runner} r @param {import('./types.js').Ctrl} c
 */
const offDial = (r, c) => c.auto || c.follow || !!c.kick || !!r.cover || !!r.hillAtk || !c.dialSet;
/**
 * Before the player moves the effort dial: if the pace on screen is not the dial's (the start
 * sprint, auto-pace or following), the dial starts from the pace being run, so the first press
 * is a small step from there and not a jump.
 * @param {Race} race @param {Runner|null|undefined} r
 */
export function takeDial(race, r) {
  const c = r?.ctrl;
  if (!r || !c) return;
  if (!c.touched && race.inStartSprint(r)) {
    // in the start sprint: the press is a step from the pace you'll settle into after it
    if (c.base == null) { c.base = race.defaultEffort(r); if (!c.dialSet) c.effort = c.base; }
  } else {
    if (offDial(r, c) && !c.surge && r.target > 0) {
      const ref = race.effortRef(r);
      if (ref > 0) c.effort = clamp(Math.round((r.target / ref) * 200) / 200, 0.7, 1.4);
    }
    c.touched = true;
  }
  c.dialSet = true; c.auto = false; c.follow = false; c.kick = false; r.cover = null; r.hillAtk = null; // the dial is yours again
}

/** a runner's controls, nothing pressed: all they ever hold named at once (added one by one as keys were first pressed, they were a
 * different kind of thing to the browser each time, and code made fast for the last was thrown away) @returns {import('./types.js').Ctrl} */
export const newCtrl = () => ({ auto: false, effort: 1.0, surge: false, follow: false, touched: undefined, dialSet: undefined, base: undefined,
  steer: undefined, dip: undefined, held: undefined, kick: undefined, steerAssist: undefined, jump: undefined, letgo: undefined });

/** the share of the tank auto pace keeps for the finish */
const AUTO_KEEP = 0.07;
/** how readily each tactic covers a move, before the late-race default @type {Record<string, number>} */
const COVER_STYLE = { pack: 0.75, front: 0.85, even: 0.15 };
/** across the course from everyone: where a neighbor who has finished is put */
const FAR = 1e9;

export class Race {
  /** @param {RaceConfig} cfg */
  constructor(cfg) {
    const { divKey, distance, entrants, seed = (Math.random() * 1e9) | 0, playerIds = [] } = cfg;
    this.goal = cfg.goal ?? null;
    this.cfg = cfg;
    /** what its luck is drawn from (kept: a career's race is given none, and one drawn here) */ this.seed = seed;
    const course = this.course = routed(cfg.course, distance); // (the way this race really goes, where a map says)
    this.divKey = divKey;
    this.div = DIVISIONS[divKey];
    this.meetName = cfg.meetName ?? '';
    this.teams = cfg.teams ?? {};
    this.scoring = cfg.scoring ?? { scorers: 5, max: 7 };
    this.rng = new RNG(seed);
    const n = entrants.length;
    // the 800's lanes, the mile's fraction, the steeple
    const evPlan = eventPlan(course, distance, { relay: !!cfg.relay });
    // a track start is a waterfall across the lanes
    const startWidth = course.track ? course.s[0][4] : startOf(n);
    this.track = new Track(course, evPlan ? evPlan.D : distance, { startWidth });
    this.D = this.track.D;
    // where the course goes on the ground: bends make the inside line shorter
    this.plan = buildPlan(course, this.track);
    this.track.setBends(this.plan);
    /** @type {Wind} */
    this.wind = cfg.wind ?? raceWind(course, this.rng);
    this.track.setWind(this.plan, this.wind);
    /** @type {import('./trackEvents.js').EventPlan|null} */ this.evt = null;
    /** @type {number|null} */ this.ev = null;
    this.extraD = 0; // the mile's last 0.344 m
    /** @type {import('./trackEvents.js').Lanes|null} */ this.lanes = null;
    /** @type {{ B: number, half: number, groups: number }|null} */ this.start = null; // a waterfall start
    /** @type {import('./trackEvents.js').Steeple|null} */ this.steeple = null;
    /** how far gone the ground is from days of rain (weather.js mireOf) */ this._mire = 0;
    /** @type {number|undefined} */ this.lapReal = undefined;
    if (evPlan) setupEvent(this, evPlan);
    /** @type {Forecast|null} */ this.forecast = null;
    /** @type {LiveWeather|null} */ this.weather = null;
    // (an outdoor track only when it comes with its forecast: one from before has the still weather it had)
    if ((!course.track || (cfg.forecast && !course.indoor)) && cfg.weather !== false) this.setWeather(seed);
    this.t = 0;
    this.done = false;
    /** @type {import('./types.js').LogEvent[]} */ this.events = [];
    /** @type {Runner[]} */ this.finishers = [];
    this.playerIds = new Set(playerIds);
    /** @type {string|null} the runner this screen belongs to, in an online race */ this.localId = null;
    /** online: the other humans are other people's, not this screen's */ this.online = false;
    /** @type {(() => void)|null} */ this.onDone = null;
    /** @type {Map<Runner, { t: number, yes: Runner[], no: number }>} who went with the player's moves */
    this.moveLogs = new Map();
    /** offer the player moments (moments.js): a one-player race on this screen (ui/raceScreen.js) */
    this.moments = false;
    /** @type {import('./coachSpot.js').Coach | null} a team's coach standing on the course (coachSpot.js) */
    this.onCourse = null;
    /** @type {import('./easyRace.js').EasyRace|null|undefined} who is taking it easy (easyRace.js) */ this.easy = cfg.easy ? undefined : null;
    this.talk = talkState();
    this._pendingFin = 0;
    /** how many went down together just now, and when the last did */ this._downN = 0; this._downT = -99;
    /** how slick the ground is, 0 to 1 */ this._slick = 0;
    this._lo = 0;
    this._hi = 0;
    // (and what else a step's parts tell each other: a number given to one of them or got back was an object made, eleven of them for
    // each runner's step) how wide the course is there, critical speed, how far above it; track.js costIn's
    this._w = 0; this._wa = 0; this._cs = 0; this._ex = 0; this._at = new Float64Array(3);
    /** @type {Map<string, Runner>} */
    this._byId = new Map();
    /** the kick everyone has for the end (a relay's legs have their own) */ this.kickK = cfg.relay ? null : kickOf(this.D, !!course.track);
    /** how easy it is to go out too hard: a hot day, or hills, and more of them do */ this.tough = this.kickK ? toughness(this) : 1;
    /** who misjudges it, from its own stream so the rest of the race's randomness is unchanged */ this.judges = new RNG((seed ^ 0x2f6e2b1) >>> 0);
    this.runners = entrants.map((e, i) => this.makeRunner(e, i));
    for (let i = 0; i < this.runners.length; i++) this._byId.set(this.runners[i].ath.id, this.runners[i]);
    this.order = [...this.runners];
    const rn = this.runners.length;
    this._soaS = new Float64Array(rn); this._soaL = new Float64Array(rn); this._soaV = new Float64Array(rn);
    /** where each was as the step began: in order */ this._soa0 = new Float64Array(rn);
    /** by runner: their place in the order, and who they last drafted */ this._rank = new Int32Array(rn); this._near = new Int32Array(rn);
    /** the furthest anyone has gone this step */ this._adv = 0;
    /** who is picking up the pace (moveAhead), and how many */ this._up = new Uint8Array(rn); this._ups = 0;
    /** in the middle of a step: the arrays by place are as the runners are */ this._in = false;
    this._soaDone = new Uint8Array(rn); this._soaFall = new Uint8Array(rn);
    this._soaIdx = new Int32Array(rn);
    this.passT = new Float32Array(Math.ceil(this.D / 5) + 3).fill(-1);
    this.splitAt = splitPoints(course, this.track);
    this.bellRung = false;
    /** @type {import('./sprintRace.js').SprintRace|null} a sprint: itself (sprintRace.js) */ this.sprint = null;
    // set by the modes that run a race, after it is made
    /** @type {boolean|undefined} a quick multiplayer race (ui/quickMulti.js) */ this.multi = undefined;
    /** @type {boolean|undefined} an online race (ui/lobby.js) */ this.online = undefined;
    /** @type {string[]|undefined} whose skin shines: only seen (render/clothes.js) */ this.oil = undefined;
    /** @type {boolean|undefined} a league race (ui/leagueLive.js) */ this.league = undefined;
    /** @type {boolean|undefined} run live with others watching (league and team races) */ this.live = undefined;
    /** @type {boolean|undefined} a shared career's race (game/mpCareer.js) */ this.shared = undefined;
    /** @type {number|undefined} the career's seed, on a career race (game/careerMeet.js) */ this.cseed = undefined;
    /** @type {import('../game/rivals.js').Watch[]|undefined} rivals in the field (game/rivals.js) */
    this.watch = undefined;
    /** @type {TeamMeet|undefined} a team career's race (game/teamRace.js) */ this.teamMeet = undefined;
    /** @type {string|undefined} a team manager's race slot (game/managerTrack.js) */ this.mgrKey = undefined;
    // caches other modules keep on a finished race
    /** @type {ReturnType<typeof import('./rating.js').rateRace>|undefined} */ this._ratings = undefined;
    /** @type {import('../game/records.js').Recorded|undefined} */ this._records = undefined;
    /** @type {boolean|undefined} */ this._prof = undefined;
    /** @type {string|undefined} */ this._uid = undefined;
    /** @type {import('./teamPlan.js').PlanState | null} the coach's plan, under way */ this.teamPlan = cfg.plan ? setPlan(this, cfg.plan) : null;
    /** @type {import('./teamPlan.js').PlanState[]} the other coaches' */ this.rivalPlans = (cfg.rivalPlans ?? []).flatMap((p) => setPlan(this, p) ?? []);
    if (cfg.easy) easyOf(this); // (now, before a mode changes anyone's day: the same on every device)
    this.gridStart();
    this.log(introText(this), 'info');
  }

  /**
   * Race-day weather that can change during the race (cross country only), rolled from its own
   * stream so the rest of the race's randomness is unchanged.
   * @param {number} seed
   */
  setWeather(seed) {
    const cfg = this.cfg, course = this.course, wrng = new RNG((seed ^ 0x5bd1e995) >>> 0);
    this.forecast = cfg.forecast ?? makeForecast(course, wrng,
        { wind: this.wind, typicalWind: VENUE_WIND[course.id] ?? 2 });
    if (cfg.forecast) this.wind = { ...cfg.forecast.wind };
    this.weather = new LiveWeather(this, this.forecast, wrng);
    this._mire = this.course.track ? 0 : mireOf(this.forecast);
  }

  /** @param {Entrant} e @param {number} i @returns {Runner} */
  makeRunner(e, i) {
    const ath = e.ath, alt = this.course.alt;
    const ph = this.cfg.raceDay ? physiology(ath) : physiology(ath,
        { dayForm: e.dayForm ?? dayFormRoll(this.rng, ath), freshness: e.freshness ?? 0 });
    if (this.course.track) trackPhysiology(ph, ath, this.div, this.cfg.far && !this.steeple ? this.D : 0); // an elite miler's tank; the pro women
    // thin air: less aerobic power at altitude
    if (alt) { ph.cs *= altitudeCS(alt); ph.dprime *= altitudeReserve(alt); }
    if (this.evt) eventPhysiology(this, ph, ath);
    const K = this.kickK;
    if (K) kickPhysiology(ph, ath, K);
    const isPlayer = this.playerIds.has(ath.id);
    const J = this.judges, judge = K && K.keep && J.chance((0.05 + 0.0006 * (100 - (ath.a.iq || 50))) * this.tough * (this.course.track ? 0.4 : 1)) ? J.range(-0.75, -0.3) : 0;
    return {
      ath, teamId: e.teamId, team: this.teams[e.teamId], ph, idx: i,
      bib: e.bib ?? 100 + i, isPlayer,
      tactic: e.tactic ?? ath.tactic,
      s: 0, l: 1, lt: 1, lv: 0, v: 0, vEq: 0, w: ph.dprime, kickLeft: ph.kick, kickOpen: false, went: false, told: 0, judge,
      target: ph.cs, decideIn: (i % 5) * 0.08,
      noise: 0, laneBias: this.rng.next(), passT: 0,
      blocked: false, draft: false, bonk: false, bonkLogged: false,
      done: false, time: null, place: 0, splits: [], kmPlace: [],
      phase: this.rng.range(0, Math.PI * 2), hop: 0,
      ctrl: isPlayer ? newCtrl() : null,
      order: null, packLeader: e.packLeader ?? null,
      curPlace: i + 1, contact: 0, lean: 0,
      es: NaN, wPrev: NaN, mudO: null, cover: null, coverSeen: undefined, coverT: undefined,
      fall: null, fallT0: undefined, falls: undefined, fallAt: undefined, hurt: undefined, heldAt: undefined, stopT: undefined,
      csPen: undefined, bonks: undefined, dipAt: undefined, dipLate: undefined, dive: undefined,
      finL: undefined, photo: undefined, moveSaid: undefined, ref800: undefined, accK: undefined,
      moment: null, kickNo: undefined, tally: isPlayer ? newTally() : undefined, tuck: null, tuckOn: null, hillAtk: null, lift: null, job: null,
      // what the pictures keep on them. (Named here, not added as each was first drawn: with one or another missing they were four
      // kinds of thing to the browser, none of them the kind the race's code was made fast for before the gun, raceWarm.js)
      vl: undefined, dep: undefined, _ord: undefined, _sx: undefined, _sy: undefined, _stT: undefined,
      // your steering and your way down a hill; a guillotine race's and a steeplechase's
      steerT: undefined, roll: undefined, out: undefined, nj: undefined, tp: undefined, lane: undefined, jmp: undefined, jumps: undefined, wet: undefined, blindJump: undefined, blindLogT: undefined, jumpFalls: undefined, tap: undefined, taps: undefined,
    };
  }

  // team boxes across the start line, rows staggered behind (the 800: a one-bend stagger; other
  // track races: a waterfall, split in two for a big field)
  gridStart() {
    if (this.lanes && laneGrid(this)) return;
    if (this.course.track && waterfallGrid(this)) return; // the waterfall (and the split start)
    /** @type {Record<string, Runner[]>} */
    const groups = {};
    for (const r of this.runners) (groups[r.teamId] ??= []).push(r);
    const keys = this.rng.shuffle(Object.keys(groups));
    const w = this.track.width[0] - 1;
    const perRow = Math.max(4, Math.floor(w / 0.75));
    const list = keys.flatMap((k) => groups[k].sort((a, b) => b.ath.a.end - a.ath.a.end));
    list.forEach((r, i) => {
      const row = Math.floor(i / perRow), col = i % perRow;
      r.l = r.lt = 0.5 + col * (w / perRow) + (row % 2) * 0.3;
      r.laneBias = clamp((r.l - 0.45) / Math.max(1, w - 0.8), 0, 1);
      r.s = -row * 0.9;
    });
  }

  /** Keep the tally (moments.js) for a team's runners too: a coach's debrief. @param {string} teamId */
  tallyTeam(teamId) { for (const r of this.runners) if (r.teamId === teamId) r.tally ??= newTally(); }
  /**
   * A coach's call to one runner: push or settle for 75 s, or go (push, then kick from GO_M out).
   * @param {Runner} r @param {'push'|'settle'|'go'} type
   */
  call(r, type) {
    if (r.done) return;
    r.order = { type, until: this.t + (type === 'go' ? 1e9 : 75) };
    if (r.tally) r.tally.go = type === 'go' ? this.legEnd(r) - r.s : null; // (called off: not sent from anywhere)
  }

  /** @param {string} text @param {import('./types.js').LogType} type @param {Runner|null} who */
  log(text, type = 'info', who = null) {
    this.events.push({ t: this.t, text, type, who: who ? who.ath.id : null });
    if (this.events.length > 200) this.events.shift();
  }

  /** Seconds behind the first runner to reach this point. @param {Runner} r */
  gapAt(r) {
    const t = this.passT[Math.min(Math.floor(Math.max(0, r.s) / 5), this.passT.length - 1)];
    return t < 0 ? 0 : Math.max(0, this.t - t);
  }
  standings() {
    return this.finishers.filter((f) => f.place).sort((a, b) =>
        a.place - b.place).concat(this.order.filter((r) => !r.done));
  }

  // Several people can race at once (multiplayer: js/net, js/ui/multi.js). Every human runner
  // has isPlayer and its own ctrl. race.player is the one this screen belongs to: `localId`
  // when set (an online guest), otherwise the first human, as in a one-player race.
  get player() {
    const id = this.localId, mine = id ? this.runners.find((r) => r.ath.id === id) : undefined;
    return mine ?? this.runners.find((r) => r.isPlayer) ?? null;
  }
  get humans() { return this.runners.filter((r) => r.isPlayer); }
  get leader() { return this.order.find((r) => !r.done || r.place === 1) ?? this.order[0]; }
  /** @returns {import('./relay.js').RelayDef|null} a relay's legs (RelayRace) */
  get relay() { return null; }
  /** @returns {import('./guillotine.js').Cut[]|null} a guillotine race's cuts (CutRace) */
  get cuts() { return null; }

  // --- pacing helpers ----------------------------------------------------
  /**
   * Critical speed now: it drifts down through a race, and every time you empty the tank
   * you lose a little of it for good (that is what going into the red costs).
   * @param {Runner} r
   */
  csNow(r) {
    const lift = r.lift && this.t < r.lift.until ? 1 + r.lift.k : 1; // the coach's voice (coachSpot.js)
    return r.ph.cs * (1 - r.ph.drift * (this.t / 60)) * (1 - (r.csPen ?? 0)) * lift * (r.job === null ? 1 : 1 + r.job.lift);
  }
  // Relay hooks (RelayRace overrides these): where this runner's own race starts and ends. In
  // an individual race that is the gun and the finish line; on a relay leg it is the leg's
  // exchange zones, so pacing, the kick and blow-ups follow the leg.
  /** @param {Runner} _r */
  legStart(_r) { return 0; }
  /** @param {Runner} _r */
  legEnd(_r) { return this.D; }
  /** how far through their own race (a relay: their leg) a runner is, 0 to 1 @param {Runner} r */
  legFrac(r) { return r.s / this.D; }
  /** @param {Runner} r */
  remE(r) {
    const E = this.track.E;
    return Math.max(1, E[this.track.idx(this.legEnd(r))] - E[this.track.idx(Math.max(0, r.s))]);
  }
  /** The even pace that empties the tank at the end, or until the kick is on, that has some of it left. @param {Runner} r */
  sustainable(r) {
    const f = 1 - (r.w - this.saving(r)) / this.remE(r);
    return f <= 0.02 ? r.ph.vmax : Math.min(r.ph.vmax, this.csNow(r) / f);
  }
  /** What's kept of the tank for the last ph.kickM, meters: more by a kicker. @param {Runner} r */
  saving(r) { return r.kickOpen || !r.ph.kick ? 0 : r.ph.dprime * (KEEP[r.isPlayer && !r.ctrl?.auto ? 'pack' : r.tactic] * (this.kickK?.keep ?? 0) + (r.isPlayer ? 0 : r.judge)); }
  /** @param {Runner} r */
  kickFeasible(r) {
    if (r.ph.kick && !r.kickOpen) return false;
    const cs = this.csNow(r);
    return (r.ph.vmax - cs) * this.remE(r) / r.ph.vmax * r.ph.kickEff <= r.w;
  }

  /** An AI runner picks a pace. @param {Runner} r */
  decide(r) {
    const ph = r.ph, cs = this.csNow(r), dRem = this.legEnd(r) - r.s; // relay hook: to the end of the leg
    let tgt;
    if (r.s - this.legStart(r) < 180 + ph.startBoost * 40) tgt = cs * ph.startBoost * START_PUSH[r.tactic] * (r.job === null ? 1 : startK(r));
    else if (dRem < 900 && this.kickFeasible(r)) tgt = ph.vmax;
    else if (r.order?.type === 'go' && dRem < GO_M) tgt = ph.vmax; // the coach says go: all of it, whatever's left
    else tgt = this.cruise(r, dRem);
    if (isShortEv(this.ev)) tgt = pace800(this, r, tgt);
    if (this.easy !== null) tgt = easyPace(this, r, dRem, tgt);
    if (r.kickOpen && !r.went) this.goes(r, tgt);
    if (this.track.lines) chooseMudLine(this, r); // the inside of a muddy bend or the firmer outside
    r.noise = clamp(r.noise * 0.9 + this.rng.normal(0, ph.noise * 0.35), -ph.noise, ph.noise);
    r.target = tgt * (1 + r.noise);
  }
  /**
   * Is this where they go: a fast kick as it comes in, another's when they sprint? Told to a runner it's near, a few times.
   * @param {Runner} r @param {number} tgt
   */
  goes(r, tgt) {
    if (r.bonk || r.kickLeft < 0.3 * r.ph.kick || (r.ph.kickKind !== 'fast' && tgt < r.ph.vmax * 0.99)) return;
    r.went = true;
    if (r.isPlayer || this.legEnd(r) < this.D) return;
    for (const p of this.runners) {
      const g = r.s - p.s;
      if (!p.isPlayer || p.done || g > 25 || g < -12 || p.s < this.D * 0.6 || (p.told ?? 0) > 2) continue;
      p.told = (p.told ?? 0) + 1;
      this.log(`${shortName(r.ath)} kicks, ${Math.max(1, Math.round(Math.abs(g)))} m ${g > 0 ? 'ahead' : 'back'}.`, 'player', p);
    }
  }

  /** The pace between the start and the kick, by style. @param {Runner} r @param {number} dRem */
  cruise(r, dRem) {
    const ph = r.ph, sus = this.sustainable(r);
    if (r.kickOpen) return sus * LIFT[r.tactic]; // the long drive for home, and a sprint from where it lasts
    let tgt = sus;
    switch (r.tactic) {
      // (over the country they feel the tank going and stop pressing: half of them used to run it dry by halfway)
      case 'front': if (this.legFrac(r) < 0.6) tgt = sus * (1 + 0.012 * (ph.kick ? clamp((r.w / ph.dprime - 0.07) / 0.2, 0, 1) : 1)); break;
      case 'kick': if (!ph.kick) tgt = sus * 0.975; break; // (over the country it's in what they keep)
      case 'even': break;
      case 'pack': {
        const ahead = this.groupAhead(r, 9);
        const need = ahead ? ahead.v * this.track.cost(r.s, ph) * 1.006 : Infinity;
        if (need < sus * 1.03) tgt = Math.max(need, sus * 0.97);
      }
    }
    tgt = this.packWith(r, tgt, sus);
    tgt = this.tuckIn(r, tgt, sus); // the coach said tuck in (coachSpot.js)
    // a move from just ahead: go with it, or let it go
    if (r.job === null || !r.job.on || r.s >= r.job.to) tgt = this.cover(r, tgt, dRem);
    else tgt = partPace(this, r, tgt, sus); // (or do what the coach said before the race: teamPlan.js)
    // strong climbers press on the hills, with reserve to spare
    const g = this.track.grade[this.track.idx(r.s)];
    if (g > 0.03 && ph.hill > 62 && r.w > ph.dprime * (0.3 + 0.4 * this.legFrac(r))) tgt *= 1 + (ph.hill - 62) * 0.0012;
    if (r.order && this.t < r.order.until) tgt *= r.order.k ?? ORDER_K[r.order.type];
    return tgt;
  }
  /**
   * Told to tuck in: sit on the runner just ahead, at their pace (unless that's well over what they
   * can sustain), and in their shelter (aiLine). @param {Runner} r @param {number} tgt @param {number} sus
   */
  tuckIn(r, tgt, sus) {
    r.tuckOn = null;
    if (!r.tuck) return tgt;
    if (this.t > r.tuck.until) { r.tuck = null; return tgt; }
    const a = this.groupAhead(r, 15);
    if (!a) return tgt;
    r.tuckOn = a;
    const need = a.v * this.track.cost(r.s, r.ph) * (a.s - r.s > 2.5 ? 1.02 : 1.0);
    if (need < sus * 0.97) { r.tuck = null; r.tuckOn = null; return tgt; } // they've dropped off: go by
    return need < sus * 1.03 ? need : tgt;
  }
  /** Pack running with a teammate. @param {Runner} r @param {number} tgt @param {number} sus */
  packWith(r, tgt, sus) {
    const L = r.packLeader ? (this._byId.get(r.packLeader) ?? null) : null;
    const gap = L && !L.done ? L.s - r.s : -1;
    if (!L || gap <= 0 || gap >= 25) return tgt;
    const need = L.v * this.track.cost(r.s, r.ph) * (gap > 2.5 ? 1.03 : 1.0);
    return need < sus * 1.035 ? need : tgt;
  }

  /**
   * Someone just ahead surges. Pack runners and front-runners usually go with it if they
   * have the reserve; even-pacers and kickers mostly let it go. Racecraft decides how
   * sharply they notice. Each runner decides once per move.
   * @param {Runner} r @param {number} tgt @param {number} dRem @returns {number}
   */
  cover(r, tgt, dRem) {
    const held = this.holdCover(r, tgt);
    if (held != null) return held;
    if (r.s - this.legStart(r) < 300 || dRem < 650) return tgt;
    const o = this.moveAhead(r);
    if (!o) return tgt;
    r.coverSeen = o.ath.id; r.coverT = this.t;
    const tac = r.tactic;
    const style = COVER_STYLE[tac] ?? (dRem < 1600 ? 0.6 : 0.3);
    const keen = clamp((r.w / r.ph.dprime) * 1.4, 0, 1);
    const go = this.rng.chance(style * keen * (0.55 + 0.6 * (r.ath.a.iq || 50) / 100));
    if (go) r.cover = { who: o, until: this.t + 35 };
    if (o.isPlayer) {
      const m = this.moveLogs.get(o) ?? { t: this.t, yes: [], no: 0 };
      this.moveLogs.set(o, m);
      if (go) m.yes.push(r); else m.no++;
    }
    return this.holdCover(r, tgt) ?? tgt;
  }
  /** Covering a move: stay with it, or null once it's over. @param {Runner} r @param {number} tgt */
  holdCover(r, tgt) {
    if (!r.cover) return null;
    const ph = r.ph, o = r.cover.who, gap = o.s - r.s;
    if (this.t > r.cover.until || o.done || gap < 0.6 || gap > 30 ||
        r.w < ph.dprime * 0.12) { r.cover = null; return null; }
    return Math.max(tgt, Math.min(ph.vmax, o.v * this.track.cost(r.s, ph) * (gap > 3 ? 1.035 : 1.0)));
  }
  /** The nearest runner a few meters ahead who has just surged, unless already seen. @param {Runner} r */
  moveAhead(r) {
    const ord = this.order, cp = r.curPlace - 1;
    let j = (cp >= 0 && ord[cp] === r ? cp : ord.indexOf(r)) - 1;
    const rs = r.s, rv = r.v * 1.03;
    if (this._in) { // (every decision looked at everyone within 25 m, a hundred in a big pack, and hardly ever is anyone surging)
      if (!this._ups) return null;
      const s = this._soaS, up = this._up;
      while (j >= 0 && !up[j] && s[j] - rs <= 25) j--;
    }
    for (; j >= 0; j--) {
      const o = ord[j], ds = o.s - rs;
      if (ds > 25) return null;
      if (ds < 2 || o.done || !(o.vEq > (o.es >= 0 ? o.es : o.vEq) * 1.05 && o.v > rv)) continue;
      return r.coverSeen === o.ath.id && this.t - (r.coverT ?? 0) < 40 ? null : o;
    }
    return null;
  }

  /** What a rival looks like from a few meters away. @param {Runner} r */
  condition(r) {
    if (r.done) return { label: 'Finished', k: '' };
    if (r.bonk) return { label: 'Blown up', k: 'bad' };
    if (r.went) return { label: 'Kicking', k: 'kick' };
    const f = r.w / r.ph.dprime;
    if (f > 0.65) return { label: 'Looks easy', k: 'good' };
    return f > 0.35 ? { label: 'Working', k: '' } : { label: 'Hurting', k: 'bad' };
  }

  /**
   * The effort dial is a % of critical speed; in an 800 or 1000, which are all above it, a %
   * of the even pace for the race from a full tank (as on a relay's 800 leg).
   * @param {Runner} r
   */
  effortRef(r) {
    if (!isShortEv(this.ev)) return this.csNow(r);
    return (r.ref800 ??= Math.min(r.ph.vmax, r.ph.cs / Math.max(0.02,
        1 - wholeReserve(r) / Math.max(1, this.track.E[this.track.idx(this.D)]))));
  }
  /** @param {Runner} r */
  playerTarget(r) {
    const c = /** @type {import('./types.js').Ctrl} */ (r.ctrl), cs = this.csNow(r), ref = this.effortRef(r);
    if (this.moments) nextMoment(this, r); // (before the surge: a held Space mustn't freeze the clock on a question)
    if (c.surge || c.kick) return r.ph.vmax;
    if (!c.touched) {
      // the start sprint runs itself until you take over (steering doesn't count); the dial
      // moves it by as much as it moves the pace you settle into after it
      if (this.inStartSprint(r)) {
        const sp = isShortEv(this.ev) ? pace800(this, r, cs) : cs * r.ph.startBoost;
        return c.base != null ? Math.max(cs * 0.6, sp + ref * (c.effort - c.base)) : sp;
      }
      c.touched = true;
      if (!c.dialSet) { c.dialSet = true; c.effort = this.defaultEffort(r); }
    }
    if (c.auto) { r.hillAtk = null; this.decide(r); return this.withinMeans(r, r.target); }
    const ahead = c.follow ? this.groupAhead(r, 12) : null;
    const own = hillPace(this, r, ahead ? Math.min(r.ph.vmax, ahead.v * this.track.cost(r.s, r.ph) * 1.008) : ref * c.effort); // (attacking a climb: harder)
    const cov = holdPlayerCover(this, r); // a move you went with: his pace, or yours if that's quicker
    return cov != null ? Math.max(cov, own) : own;
  }

  /**
   * Auto pace runs the race for you, so it doesn't gamble as the field does: until the kick it holds back AUTO_KEEP of the tank,
   * and with little left it goes with no one and presses no hill it can't pay for. (An even pace that ends on nothing was
   * a blow-up on a hilly course as soon as anything went a little over.) @param {Runner} r @param {number} tgt
   */
  withinMeans(r, tgt) {
    const ph = r.ph, dRem = this.legEnd(r) - r.s;
    if (isShortEv(this.ev) || r.s - this.legStart(r) < 180 + ph.startBoost * 40 || (dRem < 900 && this.kickFeasible(r))) return tgt;
    if (r.kickOpen) return tgt;
    const f = 1 - (r.w - Math.max(ph.dprime * AUTO_KEEP, this.saving(r))) / this.remE(r), safe = f <= 0.02 ? ph.vmax : this.csNow(r) / f;
    return Math.min(tgt, safe * (1 + r.noise + 0.04 * clamp((r.w / ph.dprime - 0.3) / 0.5, 0, 1)));
  }
  /** @param {Runner} r */
  inStartSprint(r) { return r.s < 150; }
  /** A sensible, slightly safe default: getting the most out of the race is up to you. @param {Runner} r */
  defaultEffort(r) {
    return clamp(Math.round((this.sustainable(r) / this.effortRef(r)) * 0.975 * 200) / 200, 0.8, 1.25);
  }

  /** @param {Runner} r @param {number} within */
  groupAhead(r, within) {
    const ord = this.order, cp = r.curPlace - 1;
    let j = (cp >= 0 && ord[cp] === r ? cp : ord.indexOf(r)) - 1;
    const rs = r.s;
    for (; j >= 0; j--) {
      const o = ord[j], ds = o.s - rs;
      if (ds > within) break;
      if (ds > 0.8 && !o.done) return o;
    }
    return null;
  }

  // --- simulation step ---------------------------------------------------
  /** @param {number} dt */
  step(dt) {
    if (this.done) return;
    this.weather?.step(dt);
    { const W = this.weather, x = W ? clamp(W.rain * 0.6 + Math.max(0, this.track.wet) * 0.55, 0, 1) : 0; this._slick = x * x * (3 - 2 * x); } // (light rain on firm ground is next to nothing)
    // keep runners ordered by distance (insertion sort: nearly sorted)
    const o = this.order, n = o.length;
    for (let i = 1; i < n; i++) {
      const x = o[i], xs = x.s; let j = i - 1;
      while (j >= 0 && o[j].s < xs) { o[j + 1] = o[j]; j--; }
      o[j + 1] = x;
    }
    const soaS = this._soaS, soaL = this._soaL, soaV = this._soaV, soa0 = this._soa0;
    const soaDone = this._soaDone, soaFall = this._soaFall, soaIdx = this._soaIdx, rank = this._rank, up = this._up;
    let ups = 0;
    for (let i = 0; i < n; i++) {
      const r = o[i];
      const fast = !r.done && r.vEq > (r.es >= 0 ? r.es : r.vEq) * 1.05;
      soaS[i] = soa0[i] = r.s; soaL[i] = r.done ? FAR : r.l; soaV[i] = r.v; up[i] = fast ? 1 : 0; if (fast) ups++;
      soaDone[i] = r.done ? 1 : 0; soaFall[i] = r.fall ? 1 : 0; soaIdx[i] = r.idx; rank[r.idx] = i;
    }
    this._adv = 0; this._ups = ups; this._in = true;
    for (let i = 0; i < n; i++) {
      const r = o[i];
      if (r.done) {
        this.coast(r, dt);
        soaS[i] = r.s; soaV[i] = r.v;
      } else {
        this.stepRunner(r, i, dt);
        const fast = !r.done && r.vEq > (r.es >= 0 ? r.es : r.vEq) * 1.05 ? 1 : 0;
        soaS[i] = r.s; soaL[i] = r.done ? FAR : r.l; soaV[i] = r.v; this._ups += fast - up[i]; up[i] = fast;
        soaDone[i] = r.done ? 1 : 0; soaFall[i] = r.fall ? 1 : 0;
      }
      if (soaS[i] - soa0[i] > this._adv) this._adv = soaS[i] - soa0[i];
    }
    this._in = false;
    this.t += dt;
    if (this.onCourse) coachStep(this);
    if (this.teamPlan) planStep(this);
    for (const st of this.rivalPlans) planStep(this, st);
    // settle finish order by exact time
    if (this._pendingFin > 0) {
      const pending = this.finishers.filter((f) => !f.place).sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
      let p = this.finishers.length - pending.length;
      // (the run-out past the line is added at each runner's own speed: never ahead of someone placed a step before)
      const last = p > 0 ? Math.max(...this.finishers.filter((f) => f.place).map((f) => f.time ?? 0)) : -Infinity;
      for (const f of pending) {
        if ((f.time ?? 0) < last) f.time = last + 0.001;
        f.place = ++p; this.onFinish(f);
      }
      this._pendingFin = 0;
    }
    commentary(this);
    if (this.easy && !this.easy.told) easyCall(this);
    if (this.finishers.length === this.runners.length) { this.done = true; this.onDone?.(); }
  }

  /** One runner's step. @param {Runner} r @param {number} i place in the order @param {number} dt */
  stepRunner(r, i, dt) {
    const tr = this.track;
    const soaS = this._soaS, soaL = this._soaL, soaV = this._soaV, soaIdx = this._soaIdx;
    r.curPlace = i + 1;
    const rs = r.s, rl = r.l;
    const w = tr.widthAt(rs);
    // SoA neighbor scan: unboxed TypedArrays in L1 cache
    // In a big pack three dozen are within 3 m, so it looks no further than it must. Whoever is further on began the step no
    // nearer than this one did (soa0, in order) and nobody goes backward, so once there's a draft, and they are too far on to be
    // the nearest in the way, none of them changes anything. The draft is most often the last step's: looked at first.
    let frontV = -1, fds = 1.05, draft = false;
    const soa0 = this._soa0, near = this._near;
    const h = this._rank[near[r.idx]];
    if (h < i && soa0[h] + this._adv - rs < 3) {
      const ds = soaS[h] - rs;
      draft = Math.abs(soaL[h] - rl) < 0.9 && ds > 0.4 && ds < 2.8;
    }
    for (let j = i - 1; j >= 0; j--) {
      if (draft && soa0[j] - rs >= fds) break;
      const ds = soaS[j] - rs;
      if (ds > 3) break;
      const dl = Math.abs(soaL[j] - rl);
      if (dl >= 0.9) continue; // (nor anyone who has finished: FAR)
      if (dl < 0.58 && ds < fds) { frontV = soaV[j]; fds = ds; }
      if (!draft && ds > 0.4 && ds < 2.8) { draft = true; near[r.idx] = soaIdx[j]; }
    }
    this.accelerate(r, dt);
    const cs = this._cs;
    const sPos = rs > 0 ? rs : 0;
    const A = this._at;
    A[0] = sPos; A[1] = rl - w * 0.5; tr.costIn(A, r.ph);
    const c = A[2] * (draft ? tr.draftK[tr.idx(sPos)] : 1);
    let v = r.vEq / c;
    const v0 = v;
    r.blocked = false;
    // the player picks their own way around while they steer. With the steering assist (ctrl.steerAssist, the
    // sim's default), not steering for a few seconds hands the line to the AI: it looks for gaps as anyone would
    // (left alone they sat on a back for a mile, or ran the tape on their own, and sank). Manual steering
    // (steerAssist false) never does: the runner holds the line it's left on, boxed in or not, until steered.
    if (r.ctrl?.steer) r.steerT = this.t;
    const steering = r.isPlayer && !!r.ctrl && !r.ctrl.auto && (r.ctrl.steerAssist === false || this.t - (r.steerT ?? -9) < 3);
    if (frontV >= 0 && v > frontV) {
      // try to go around; if there's no room, you're stuck at their pace
      if (r.passT <= 0 && !steering) this.choosePass(r, i, w);
      if (fds < 0.85) { v = Math.max(Math.min(v, frontV), v * 0.86); r.blocked = true; }
    }
    if (r.fall) v = this.getUp(r, v, cs, dt);
    if (r.tally) tallyStep(this, r, dt, { draft, v0, v });
    // energy is spent on the effort actually run, not the effort intended
    this._ex = v * c - cs;
    this.spend(r, dt);
    r.draft = draft;
    // effort, smoothed over a few seconds: a jump above it is a surge (not just a downhill)
    const es0 = r.es >= 0 ? r.es : r.vEq;
    r.es = es0 + (r.vEq - es0) * (dt / 6 < 1 ? dt / 6 : 1);
    if (r.roll || r.ctrl?.letgo) v = letGoStep(this, r, v, dt); // letting go down a hill (downhill.js)
    r.v = v;
    this._w = w;
    this.chooseLine(r, dt, steering);
    this.jostle(r, i, dt);
    const leanPrev = r.lean;
    if (this.D - r.s < 9) v = this.dip(r, v);
    if (this.lanes) laneStep(this, r);
    if (this.start) alleyStep(this, r);
    if (this.steeple) v = steepleStep(this, r, v, dt); // barriers and the water jump
    if (r.tap || r.ctrl?.jump) v = tapStep(this, r, v); // a jump you timed (jumpTiming.js)
    // advance: the inside of a bend is shorter
    const prev = r.s, off = r.l - w * 0.5;
    A[0] = prev; A[1] = off; tr.lineFactorIn(A);
    r.s += (v * dt) / A[2];
    if ((prev < 0 ? -1 : Math.floor(prev)) < Math.floor(r.s)) tr.churn(prev, r.s, off); // (none of it cut up till they are on the next meter)
    this.checkpoints(r);
    if (r.splits.length < this.splitAt.length && r.s >= this.splitAt[r.splits.length]) this.splits(r, i, v, dt);
    if (r.s + r.lean >= this.nextLine(r)) this.finishLine(r, prev + leanPrev, v, dt);
  }

  /**
   * Pick the pace and pick up (or lose) speed toward it; critical speed now is left in this._cs.
   * @param {Runner} r @param {number} dt
   */
  accelerate(r, dt) {
    if (r.isPlayer) r.target = this.playerTarget(r);
    else { r.decideIn -= dt; if (r.decideIn <= 0) { r.decideIn = 0.45; this.decide(r); } }
    const cs = this.csNow(r);
    let tgt = r.target < r.ph.vmax ? r.target : r.ph.vmax;
    // blown up: the legs go, and they only come back once the tank has refilled a third
    if (r.bonk) tgt = Math.min(tgt, cs * (0.8 + 0.14 * clamp(r.w / (r.ph.dprime * 0.35), 0, 1)));
    else if (r.w <= 0) tgt = Math.min(tgt, cs * 0.97); // on fumes in the home straight
    const acc = (r.vEq < cs * 0.8 ? 2.2 : 0.7) * (r.accK ?? 1); // relay hook: accK, a sprinter's quicker pick-up
    const diff = tgt - r.vEq, lo = -0.9 * dt, hi = acc * dt;
    r.vEq += Math.min(hi, Math.max(lo, diff));
    this._cs = cs;
  }
  /** Who is right in front (and blocking), and whether there's a draft. @param {Runner} r @param {number} i */
  neighbors(r, i) {
    const o = this.order;
    let front = null, fds = 9, draft = false;
    for (let j = i - 1; j >= 0; j--) {
      const q = o[j], ds = q.s - r.s;
      if (ds > 3) break;
      if (q.done) continue;
      const dl = Math.abs(q.l - r.l);
      if (dl < 0.58 && ds < 1.05 && ds < fds) { front = q; fds = ds; }
      if (dl < 0.9 && ds > 0.4 && ds < 2.8) draft = true;
    }
    return { front, fds, draft };
  }

  /** Down, then back up. @param {Runner} r @param {number} v @param {number} cs @param {number} dt */
  getUp(r, v, cs, dt) {
    const F = /** @type {import('./types.js').Fall} */ (r.fall), ft = this.t - F.t0, up = F.dur * 0.72;
    if (ft >= F.dur) {
      r.fall = null;
      const lost = this.t - (r.fallT0 ?? 0) + 1.5;
      if (r.tally) r.tally.fall += lost;
      if (r.isPlayer) this.log(`Back up, ${Math.round(lost)} s lost.`, 'player', r);
      return v;
    }
    r.vEq = Math.min(r.vEq, cs * 0.55);
    r.blocked = false;
    return ft < up ? Math.max(0, r.v - 10 * dt) : Math.min(v, ((ft - up) / (F.dur - up)) * cs * 0.55);
  }

  /**
   * Spend (or refill) the tank; run it dry and you blow up.
   * this._ex: how far above critical speed. @param {Runner} r @param {number} dt
   */
  spend(r, dt) {
    const ex = this._ex;
    if (r.ph.kick && !r.kickOpen) this.keepKick(r, ex, dt);
    if (ex > 0) r.w -= ex * dt * (this.legEnd(r) - r.s < 650 ? r.ph.kickEff : 1) * (r.hillAtk ? HILL_BURN : 1);
    else { const nw = r.w - ex * 0.55 * dt, cap = r.ph.dprime + (r.kickOpen ? r.kickLeft : 0); r.w = nw < cap ? nw : cap; }
    if (r.w > 0) {
      if (r.bonk && r.w > r.ph.dprime * 0.35) r.bonk = false;
      return;
    }
    r.w = 0;
    if (r.bonk || this.legEnd(r) - r.s <= 150) return;
    if (r.ph.kick && !r.kickOpen) r.kickLeft *= 0.5;
    r.bonk = true; r.csPen = Math.min(0.1, (r.csPen ?? 0) + 0.02); r.bonks = (r.bonks ?? 0) + 1;
    if (r.isPlayer) this.log(r.bonks > 1 ?
        `You've blown up again.` : `You've blown up and need to ease off.`, 'player', r);
  }

  /**
   * The kick until it's time for it: what eats it, and into the tank once there's ph.kickM to go. Blowing up takes half and the rest
   * if it lasts; so, slowly, do running on empty and hard running. @param {Runner} r @param {number} ex @param {number} dt
   */
  keepKick(r, ex, dt) {
    const k = r.ph.kick;
    if (this.legEnd(r) - r.s <= r.ph.kickM) {
      const can = usableKick(r.kickLeft, r.w, r.ph.kickBase ?? k);
      if (r.tally && can < r.kickLeft - 0.1 * k) r.tally.kickAte = 'bare';
      kickIn(r.ph, r.w);
      r.kickOpen = true; r.kickLeft = can; r.w += can;
      if (r.isPlayer) this.log(`${r.ph.kickM} m to go. ${kickWord(can / k, r.ph.kickKind)}.`, 'player', r);
      return;
    }
    let gone = 0;
    if (r.bonk) gone = 1 / 90;
    else if (r.w < r.ph.dprime * 0.02 && r.ph.kickM > 200) gone = 1 / 240;
    else if (this.kickK?.m === 600 && r.s > 400 && ex > r.ph.cs * 0.1) gone = 1 / 300;
    if (!gone) return;
    r.kickLeft = Math.max(0, r.kickLeft - k * gone * dt);
    if (r.tally && r.tally.kickAte !== 'blew') r.tally.kickAte = r.bonk ? 'blew' : 'hard';
  }

  /**
   * Where across the course the runner is heading. Lanes are measured from the left tape, but
   * when the course widens or narrows both tapes move: shift everyone by half the change so
   * they keep their place relative to the middle. (this._w: the width there.)
   * @param {Runner} r @param {number} dt @param {boolean} steering
   */
  chooseLine(r, dt, steering) {
    const w = this._w;
    if (w !== r.wPrev && r.wPrev >= 0) { const sh = (w - r.wPrev) * 0.5; r.l += sh; r.lt += sh; }
    r.wPrev = w;
    const wa0 = this.track.aheadWidth(r.s);
    const wa = w < wa0 ? w : wa0;
    const lo = (w - wa) * 0.5 + 0.35, hi0 = (w + wa) * 0.5 - 0.35, hi = hi0 > lo ? hi0 : lo;
    this._lo = lo; this._hi = hi; this._wa = wa;
    r.passT -= dt;
    const steer = r.ctrl?.steer;
    if (steering && steer) r.lt = r.l + steer * 1.4;
    // drift in to the curb (the assist; manual steering holds the line)
    else if (steering) { if (this.course.track && r.s > 60 && r.ctrl?.steerAssist !== false) r.lt = Math.max(lo + 0.4, r.lt - 0.35 * dt); }
    else if (r.passT <= 0) this.aiLine(r);
    r.lt = Math.min(hi, Math.max(lo, r.lt));
  }
  /**
   * An AI runner's line: a lane of their own in the field, the inside of a bend coming up.
   * (this._w and this._wa: the width there and the least of it just ahead.) @param {Runner} r
   */
  aiLine(r) {
    const w = this._w, wa = this._wa, lo = this._lo, hi = this._hi;
    r.laneBias = clamp(r.laneBias + this.rng.normal(0, 0.02), 0, 1);
    // on the track everyone cuts in to lane one after the break and stays within a lane
    // or so of the curb: running wide on the bends costs meters
    const span = this.course.track ? Math.min(wa - 0.8, lerp(wa - 0.8, 1.5, smooth(clamp((r.s - 20) / 110, 0, 1))))
      // (the field spread over the course on the straights: held to one side it was one long blob down the near edge)
      : Math.min(wa - 0.8, lerp(wa - 0.8, 3 + wa * 0.4, smooth(clamp(r.s / 700, 0, 1))));
    r.lt = lo + 0.1 + r.laneBias * (span > 0 ? span : 0);
    // the inside line: a bend coming up pulls runners toward its inside, the sharper the
    // bend and the better their racecraft, the more
    if (r.tuckOn && !r.tuckOn.done) { r.lt = lerp(r.lt, r.tuckOn.l, 0.8); return; } // tucked in: right behind them
    const oval = !!this.course.track, bend = this.track.bendAhead[this.track.idx(r.s)], ab = bend < 0 ? -bend : bend;
    // how much they want it: on the track all the time once the field has broken for the curb, else as a bend comes up
    const want = oval ? smooth(clamp((r.s - 20) / 110, 0, 1))
      : r.s > 200 ? smooth(clamp((r.s - 200) / 400, 0, 1)) * clamp((ab - 0.003) * 170, 0, 1) * (0.72 + 0.28 * (r.ath.a.iq || 50) / 100) : 0;
    if (r.blocked) r.heldAt = this.t; // (on the way around someone: not back in behind them)
    if (want > 0 && !(this.t - (r.heldAt ?? -9) < AROUND)) r.lt = lerp(r.lt, clamp(this.insideOf(r, oval || bend > 0 ? 1 : -1), lo, hi), want);
    if (r.mudO != null) r.lt = lerp(r.lt, w * 0.5 + r.mudO, 0.85); // mud lines: the firmer outside
  }

  /**
   * The nearest place to the inside with nobody in it: the curb or the rope, or the shoulder of whoever is there. (Everyone had a place of
   * their own and kept to it, with the inside empty beside them.) @param {Runner} r @param {1 | -1} d which way is out from the inside @returns {number}
   */
  insideOf(r, d) {
    const S = this._soaS, L = this._soaL, n = S.length, rs = r.s, rl = r.l;
    let at = d > 0 ? this._lo + 0.08 + 0.1 * r.laneBias : this._hi - 0.08 - 0.1 * r.laneBias, i0 = 0, i1 = n;
    while (i0 < i1) { const m = (i0 + i1) >> 1; if (S[m] > rs + 1) i0 = m + 1; else i1 = m; } // (the first of those near them: they are in order, the leader first)
    for (let t = 0; t < 4; t++) {
      let by = NaN;
      for (let j = i0; j < n && S[j] > rs - 0.8; j++) if ((L[j] - rl) * d < 0 && Math.abs(L[j] - at) < 0.55) by = L[j];
      if (Number.isNaN(by)) break;
      at = by + d * 0.6;
    }
    return at;
  }

  /**
   * Shoulders and heels. Lateral motion has momentum: steering toward the chosen line and
   * shoulder-to-shoulder pushes both set a wanted sideways speed, and the runner eases into
   * it, so a crowded pack drifts instead of shaking. Contact can bring a runner down.
   * The lane's limits are this._lo and this._hi, the course's width this._w.
   * @param {Runner} r @param {number} i @param {number} dt
   */
  jostle(r, i, dt) {
    const lo = this._lo, hi = this._hi, w = this._w;
    const soaS = this._soaS, soaL = this._soaL, soaV = this._soaV;
    const soaFall = this._soaFall, soaIdx = this._soaIdx;
    soaL[i] = FAR; // (not a neighbor of their own; put back once they've moved)
    const n = soaS.length, steer = r.ctrl?.steer ?? 0;
    const rs = r.s, rl = r.l, rv = r.v, ridx = r.idx;
    let push = 0, contact = 0, pile = 0;
    const j0 = i > 4 ? i - 4 : 0, j1 = i + 5 < n ? i + 5 : n;
    for (let j = j0; j < j1; j++) {
      const dl = rl - soaL[j], adl = Math.abs(dl), ahead = soaS[j] - rs;
      // out of reach of all below, to a side, ahead or behind: asked at once, for as three questions the processor guessed
      // wrong at one of them for most neighbors, and that was most of what this cost
      if (Math.max(adl - 0.6, ahead - 1.4, -0.75 - ahead) >= 0) continue;
      const ds = Math.abs(ahead);
      if (ds < 0.75) {
        const sgn = dl !== 0 ? Math.sign(dl) : Math.sign(ridx - soaIdx[j]);
        push += sgn * (0.6 - adl) * 2.2;
        const into = steer && Math.sign(steer) === -Math.sign(dl) ? 2.5 : 1;
        if (ds < 0.45 && adl < 0.42) contact += ((0.42 - adl) / 0.42) * (1 - ds / 0.45) * into;
      }
      if (ahead > 0 && adl < 0.5) {
        if (soaFall[j] && ahead < 1.4) pile += (1 - ahead / 1.4) * (1 - adl / 0.5);
        else if (ahead < 0.4 && adl < 0.3 && rv > soaV[j] + 0.2) contact += 1.2 * (1 - adl / 0.3);
      }
    }
    r.contact = contact;
    if (r.fall) { push = 0; r.lv = 0; r.lt = r.l; }
    else if ((contact > 0 || pile > 0) && rs > 3 && this.D - rs > 2) {
      if (this.rng.next() < this.fallRisk(r, contact, pile, w) * dt) this.fallDown(r);
    }
    if (this._slick > 0 && !r.fall && rs > 3 && this.D - rs > 2 && this.rng.next() < this.slipRisk(r, w) * dt) this.fallDown(r, 'slip');
    const latV = rl < lo || rl > hi ? 2.2 : 1.0; // hurry in when the course is closing
    let w1 = (r.lt - rl) * 1.5;
    if (w1 < -latV) w1 = -latV; else if (w1 > latV) w1 = latV;
    if (push < -1.2) push = -1.2; else if (push > 1.2) push = 1.2;
    const want = w1 + push;
    const dv = want - r.lv, maxDv = 3.5 * dt;
    r.lv += Math.min(maxDv, Math.max(-maxDv, dv));
    r.l = rl + r.lv * dt;
    const maxL = w - 0.35 > 0.36 ? w - 0.35 : 0.36;
    const lc = Math.min(maxL, Math.max(0.35, r.l));
    if (lc !== r.l) { r.l = lc; r.lv = 0; }
  }
  /** Who's touching this runner, and who's down right in front. @param {Runner} r @param {number} i */
  contacts(r, i) {
    const o = this.order, steer = r.ctrl?.steer ?? 0;
    let push = 0, contact = 0, pile = 0;
    for (let j = Math.max(0, i - 4); j < Math.min(o.length, i + 5); j++) {
      const q = o[j];
      if (j === i || q.done) continue;
      const ds = Math.abs(q.s - r.s), dl = r.l - q.l, adl = Math.abs(dl);
      if (ds < 0.75 && adl < 0.6) {
        push += Math.sign(dl || (r.idx - q.idx)) * (0.6 - adl) * 2.2;
        const into = steer && Math.sign(steer) === -Math.sign(dl) ? 2.5 : 1; // elbows: worse when you steer into them
        if (ds < 0.45 && adl < 0.42) contact += ((0.42 - adl) / 0.42) * (1 - ds / 0.45) * into; // actually touching
      }
      const h = heels(r, q, adl);
      if (h.pile) pile += h.pile;
      else if (h.contact) contact += h.contact;
    }
    return { push, contact, pile };
  }
  /**
   * The chance per second of going down.
   * @param {Runner} r @param {number} contact @param {number} pile @param {number} w
   */
  fallRisk(r, contact, pile, w) {
    const tr = this.track, ix = tr.idx(Math.max(0, r.s));
    // (the start crush: four times the trips. Over someone who is down it is no worse there, and the more are down the more see it and go around)
    let k = FALL_RATE * contact * (r.s < 300 ? 4 : 1) + (pile > 0 ? PILE_RATE * pile / (1 + 0.3 * (this.t - this._downT < 4 ? this._downN : 0)) : 0);
    k *= 1 + 1.6 * mudAtO(tr, ix, r.l - w / 2);
    if (tr.grade[ix] < -0.04) k *= 1.6; // downhill, feet everywhere
    if (tr.obst[ix] > 1.05) k *= 2.2; // hay bales, water
    if (this.course.track) k *= 0.6;
    k *= clamp(1.45 - (r.ath.a.iq || 50) / 100, 0.5, 1.2); // racecraft: knowing where your feet go
    if (r.bonk) k *= 1.5;
    return k;
  }

  /**
   * The chance per second of the feet going from under them on wet ground, with nobody near: most of it on the way down a steep hill, then in a
   * sharp bend, worse in the mud and the faster they take it. (Hayward High's hill in the rain takes several.) @param {Runner} r @param {number} w
   */
  slipRisk(r, w) {
    const tr = this.track, ix = tr.idx(r.s), g = tr.grade[ix], c = tr.curv[ix], grip = GRIP[tr.terr[ix]] ?? 1;
    const down = clamp((-g - 0.03) / 0.09, 0, 1.5) ** 1.5, turn = clamp(((c < 0 ? -c : c) - 0.02) / 0.08, 0, 1), hard = r.v / Math.max(1, r.ph.cs);
    const feet = r.isPlayer ? 1 : 0.35 + 2.1 * chance({ idx: r.idx }, 12) ** 2; // (some have the wrong spikes for it, or no feel for it)
    const wary = 1 / (1 + 0.3 * (r.falls ?? 0) ** 1.3); // (each time down they pick their way more)
    return SLIP * (1 + MIRE * this._mire) * feet * wary * this._slick * grip * (0.025 + down * (1 + turn) + 0.25 * turn) * (1 + 1.2 * mudAtO(tr, ix, r.l - w / 2)) * clamp(hard * hard * hard, 0.3, 2.5)
      * clamp(1.45 - (r.ath.a.iq || 50) / 100, 0.6, 1.2) * (r.bonk ? 1.5 : 1);
  }

  /**
   * The dip: in a close finish, throw the chest at the line. Too early and you run the last
   * meters off balance; too late and you're still upright when the torso crosses.
   * @param {Runner} r @param {number} v
   */
  dip(r, v) {
    this.dipCheck(r);
    if (r.dipAt == null || r.s < r.dipAt) return v;
    const u = clamp((r.s - r.dipAt) / 0.7, 0, 1);
    r.lean = (r.dive ? 0.75 : 0.3 + 0.12 * iqOf(r)) * smooth(u);
    return r.s - r.dipAt > 1.6 ? v * 0.86 : v;
  }

  /**
   * The gaps behind the leader and the obstacles underfoot.
   * @param {Runner} r
   */
  checkpoints(r) {
    const pk = Math.floor(Math.max(0, r.s) / 5);
    if (pk < this.passT.length && this.passT[pk] < 0) this.passT[pk] = this.t;
    r.hop = this.track.obst[this.track.idx(r.s)] > 1.3 ? 1 : 0; // obstacles: hop
  }
  /** The splits passed in this step. @param {Runner} r @param {number} i @param {number} v @param {number} dt */
  splits(r, i, v, dt) {
    while (r.splits.length < this.splitAt.length && r.s >= this.splitAt[r.splits.length]) {
      const at = this.splitAt[r.splits.length];
      // this step has moved r.s on but the clock moves after every runner has: it's t + dt now
      r.splits.push(this.t + dt - (r.s - at) / Math.max(0.1, v));
      r.kmPlace.push(i + 1);
    }
  }
  /** where the next line to be over is (guillotine.js: a cut's) @param {Runner} _r */
  nextLine(_r) { return this.D; }
  /**
   * Across the line (their chest is over nextLine). The torso decides it: the time is when the chest (feet plus lean) reaches it.
   * @param {Runner} r @param {number} a0 the chest a step ago @param {number} v @param {number} dt
   */
  finishLine(r, a0, v, dt) {
    const D = this.D, a1 = r.s + r.lean;
    r.done = true;
    r.time = this.t + clamp((D - a0) / Math.max(0.01, a1 - a0), 0, 1) * dt + this.extraD / Math.max(1, v);
    r.finL = r.l;
    r.moment = null;
    if (r.tally) r.tally.wEnd = r.w / r.ph.dprime;
    if (r.dive) r.fall = { t0: r.time, dur: 2.6, side: this.rng.next() < 0.5 ? -1 : 1 };
    r.s = D + 0.01;
    r.lt = 0.7 + restSide(r, this.rng.next()) * Math.max(0, this.track.widthAt(D) - 1.4); // (spread over the ground past the line, those who go down at its sides)
    this.finishers.push(r);
    this._pendingFin++;
  }

  /** Go around the runner in front, if there's room. @param {Runner} r @param {number} i @param {number} w */
  choosePass(r, i, w) {
    // on a 200 m oval's tight turn, going around costs meters and the bank pushes you back in: most
    // wait for the straight
    if (this.course.oval && Math.abs(this.track.curv[this.track.idx(r.s)]) > 0.03 &&
        this.rng.chance(0.75)) { r.passT = 0.5; return; }
    const o = this.order;
    /** @param {number} cand */
    const free = (cand) => {
      if (cand < 0.35 || cand > w - 0.35) return false;
      for (let j = Math.max(0, i - 6); j < Math.min(o.length, i + 4); j++) {
        const q = o[j], ds = q.s - r.s;
        if (q !== r && !q.done && ds > -0.9 && ds < 1.6 && Math.abs(q.l - cand) < 0.55) return false;
      }
      return true;
    };
    const left = r.l - 0.7, right = r.l + 0.7;
    const fl = free(left), fr = free(right);
    r.passT = 0.4;
    if (!fl && !fr) return;
    r.lt = fl ? left : right;
    if (fl && fr && !this.rng.chance(0.5)) r.lt = right;
    r.passT = 1.4;
  }

  /**
   * Down: a spill in the pack, or (why) a steeplechase barrier or the water jump.
   * @param {Runner} r @param {'water'|'barrier'|'slip'|null} why
   */
  fallDown(r, why = null) {
    const hard = this.rng.next();
    r.fall = { t0: this.t, dur: 1.6 + hard * 2.2, side: this.rng.next() < 0.5 ? -1 : 1 };
    r.fallT0 = this.t;
    this._downN = this.t - this._downT < 4 ? this._downN + 1 : 1; this._downT = this.t;
    r.falls = (r.falls ?? 0) + 1;
    (r.fallAt ??= []).push(Math.round(realAt(this, r.s)));
    if (hard > (why === 'slip' ? 0.975 : 0.88)) r.hurt = (r.hurt ?? 0) + 1; // a bad one: a twisted ankle, a spiked shin
    r.w = Math.max(0, r.w - r.ph.dprime * 0.04); // the scramble to get back costs something
    r.lv = 0; r.lt = r.l;
    this.fallLog(r, why);
  }
  /** @param {Runner} r @param {'water'|'barrier'|'slip'|null} why */
  fallLog(r, why) {
    const where = onStretch(this.track.sectionAt(Math.max(0, r.s)).name), P = this.player, name = shortName(r.ath);
    if (r.isPlayer) {
      if (why === 'slip') this.log(`${name} slips ${where}.`, 'move', r);
      else if (why) this.log(why === 'water' ? `You're down in the water.` : `You clip a barrier and go down.`, 'player', r);
      else this.log(`You're down${r.s < 300 ? ' in the start scrum' : ` ${where}`}.`, 'player', r);
      return;
    }
    if (r.curPlace > (why === 'slip' ? 3 : 12) && !(P && !P.done && Math.abs(r.s - P.s) < 30)) return;
    if (why) this.log(why === 'water' ? `${name} down in the water.` : `${name} clips a barrier, down.`, 'move', r);
    else this.log(r.s % 2 < 1 ? `${name} goes down ${where}.` : `${name} is down.`, 'move', r);
  }

  /** Past the line: slow down and drift aside. @param {Runner} r @param {number} dt */
  coast(r, dt) {
    if (r.v <= 0.6) { r.v = 0; r.stopT ??= this.t; return; }
    r.v = Math.max(0, r.v - (0.65 + 0.6 * chance(r, 9)) * dt); // (not all of them stopping in one heap)
    r.s += r.v * dt;
    r.l += clamp(r.lt - r.l, -0.6 * dt, 0.6 * dt);
  }

  /**
   * Decide whether, and where, to dip. AI runners dip only when someone is close enough to
   * matter, and how well they time it is racecraft. The player dips with the surge button.
   * @param {Runner} r
   */
  dipCheck(r) {
    if (r.dipAt != null || r.done) return;
    const D = this.D;
    // (a player's runner on auto, or raced for them, leans at the line as the others do)
    if (r.isPlayer && !r.ctrl?.auto) {
      if (r.ctrl?.dip) { r.dipAt = r.s; r.ctrl.dip = false; r.dipLate = D - r.s; }
      return;
    }
    if (D - r.s <= 4) this.aiDip(r);
  }
  /** @param {Runner} r */
  aiDip(r) {
    const D = this.D;
    let best = 9;
    for (const q of this.runners) if (q !== r && (!q.done || this.t - (q.time ?? 0) < 0.4)) best = Math.min(best,
        Math.abs((q.done ? D : q.s) - r.s));
    if (best > 1.6) return;
    r.dipAt = Math.max(r.s, D - clamp(1.3 + this.rng.normal(0, 1.1 * (1.1 - iqOf(r))), 0.2, 4));
    if (best < 0.5 && this.rng.next() < 0.05 + (r.tactic === 'kick' ? 0.04 : 0)) {
      r.dive = true;
      if (r.curPlace <= 8 || (this.player &&
          Math.abs(this.player.s - r.s) < 5)) this.log(`${shortName(r.ath)} dives at the line.`, 'move', r);
    }
  }

  /** @param {Runner} r */
  onFinish(r) {
    const time = r.time ?? 0;
    if (r.place === 1) this.log(`${shortName(r.ath)} wins in ${fmtTime(time)}.`, 'win', r);
    // not one placed later in this same step
    const ahead = this.finishers.find((f) => f.place && f.place === r.place - 1);
    if (ahead && time - (ahead.time ?? 0) < 0.1 && (r.place <= 3 || r.isPlayer || ahead.isPlayer)) {
      r.photo = ahead.photo = true;
      const by = Math.max(0.01, time - (ahead.time ?? 0)).toFixed(2);
      const text = `Photo for ${ordinal(ahead.place)}. ${shortName(ahead.ath)} by ${by} over ${shortName(r.ath)}.`;
      this.log(text, 'split', ahead);
    } else if (r.isPlayer) this.log(`You're ${ordinal(r.place)}, ${fmtTime(time)}.`, 'player', r);
    if (r.isPlayer) this.playerFinish(r);
  }
  /** The player's dip and goal. @param {Runner} r */
  playerFinish(r) {
    const late = r.dipLate;
    if (late != null) this.log(late > 3 ?
        'Dipped too early.' : `${late < 0.6 ? 'Dipped late.' : 'Good dip.'}`, 'player', r);
    if (this.goal) this.log(r.place <= this.goal ?
        `Goal made, ${goalText(this.goal)}.` : `Goal missed, ${goalText(this.goal)}.`, 'player', r);
  }

  // --- results -----------------------------------------------------------
  simulateToEnd(dt = 0.4) { for (const g = this.endSteps(dt); !g.next().done;); }
  /** the same a step at a time, for a page that has other things to do meanwhile (ui/runOut.js) @param {number} dt */
  *endSteps(dt) {
    for (let guard = 0; !this.done && guard < 40000; guard++) { this.step(dt); yield; }
  }

  results() {
    return [...this.finishers].sort((a, b) => (a.time ?? 0) - (b.time ?? 0)).map((r, i) => ({ place: i + 1, r }));
  }

  teamScores(fromLive = false) {
    // live: the finishers by place (they keep moving past the line, so `order` isn't finish order), then the rest
    return scoreTeams(fromLive ? this.standings() : this.results().map((x) => x.r), this.scoring);
  }
}
