// Race engine. Every runner carries a critical-speed / W' energy model: running
// above critical speed drains a finite anaerobic tank, below it the tank refills.
// Hills, mud, heat and drafting change the metabolic cost of a given speed.
// Narrow sections physically box runners in, so position matters.

import { TERRAIN, DIVISIONS, eventName, xcDist } from '../data/courses.js';
import { clamp, lerp, RNG, smooth, ordinal, fmtTime, hashStr } from '../util.js';
import { physiology, trackPhysiology, dayFormRoll, shortName } from './athlete.js';
import { buildPlan } from './plan.js';
import { ovalOf, turnCost, altitudeCS, altitudeReserve } from '../data/oval.js';
import { LiveWeather, makeForecast } from './weather.js';
import { initLines, churnStrip, mudAtO, chooseMudLine, going } from './mudLines.js';
import { eventPlan, setupEvent, steepleStep, laneGrid, laneStep, pace800, isShortEv, eventPhysiology, introLine, steepleCommentary, realAt } from './trackEvents.js';

// a place name in the middle of a sentence: "onto the Bridge", not "onto The Bridge"
const midName = (n) => n.replace(/^The /, 'the ');

export function gradeFactor(g, upK, downK) {
  if (g >= 0) return 1 + g * upK;
  const ge = g < -0.08 ? -0.08 - (g + 0.08) * 0.6 : g;
  return Math.max(0.84, 1 + ge * downK);
}

function elevAtLap(course, p) {
  const e = course.elev;
  for (let k = 0; k < e.length - 1; k++) {
    const [x0, y0] = e[k], [x1, y1] = e[k + 1];
    if (p >= x0 && p <= x1) {
      const t = (p - x0) / (x1 - x0 || 1);
      return lerp(y0, y1, lerp(t, smooth(t), 0.65));
    }
  }
  return e[e.length - 1][1];
}

function sectionAtLap(course, p) {
  for (let k = 0; k < course.s.length; k++) if (p >= course.s[k][0] && p < course.s[k][1]) return k;
  return course.s.length - 1;
}

export class Track {
  constructor(course, D, { startWidth = 40 } = {}) {
    this.course = course;
    this.D = Math.round(D);
    const lap = (this.lap = course.lap);
    this.offset = (lap - (this.D % lap)) % lap;
    const N = this.D + 2;
    const raw = new Float32Array(N);
    this.sec = new Uint8Array(N);
    const wRaw = new Float32Array(N);
    this.mudness = new Float32Array(N);
    this.churnCap = new Float32Array(N); // how much worse the ground here can get as the field cuts it up
    this.tcost = new Float32Array(N);
    this.terr = new Array(N);
    // weather.js: how much a wetter day softens each metre, how wet the ground is against an
    // ordinary day here, and the cost of rain or snow itself (all neutral until the weather says)
    this.soak = new Float32Array(N); this.wet = 0; this.wxK = 1;
    const rain = course.weather === 'rain' || course.weather === 'drizzle' ? 0.12 : 0;
    for (let i = 0; i < N; i++) {
      const p = (this.offset + i) % lap;
      raw[i] = elevAtLap(course, p);
      const k = sectionAtLap(course, p);
      this.sec[i] = k;
      const sx = course.s[k];
      const T = TERRAIN[sx[3]];
      this.terr[i] = sx[3];
      wRaw[i] = sx[4];
      this.mudness[i] = clamp(course.mud * T.mudBase + (T.mudBase > 0 ? rain : 0), 0, 1);
      this.churnCap[i] = T.mudBase > 0 && !T.track ? clamp((course.mud + rain) * 0.6, 0, 0.45) * Math.min(1, T.mudBase * 2) : 0;
      // the course is calibrated to real races, which were run on ground the field cut up:
      // start it a little firmer, so churning shifts the cost onto later laps and the back
      // of the field rather than slowing everyone
      this.mudness[i] = Math.max(0, this.mudness[i] - this.churnCap[i] * 0.45);
      this.tcost[i] = T.cost * (T.track ? 1 : XC_BASE) * (course.rough || 1); // rough: tussocks and plough
      if (course.oval) this.tcost[i] *= turnCost(ovalOf(course), p); // a 200 m oval's tight turns
      this.soak[i] = T.mudBase > 0 && !T.track ? Math.min(1, T.mudBase * 1.2) : 0;
    }
    // smooth elevation and width
    this.elev = boxBlur(raw, 14);
    const w = boxBlur(wRaw, 20); // courses funnel over ~40 m, not in a stride
    const sw = Math.max(startWidth, w[0]);
    for (let i = 0; i < Math.min(N, 520); i++) {
      const t = smooth(i / 520);
      w[i] = Math.max(w[i], lerp(sw, w[i], t));
    }
    // the finish funnels into a chute about 10 m wide over the last 200 m, like a real XC finish
    const chute = 10;
    for (let i = Math.max(0, this.D - 200); i < N; i++) {
      const t = smooth(clamp((i - (this.D - 200)) / 170, 0, 1));
      w[i] = lerp(w[i], Math.min(w[i], chute), t);
    }
    this.chute = chute;
    this.width = w;
    // narrowest point in the next 45 m: runners start funnelling in before a narrowing
    this.wAhead = new Float32Array(N);
    for (let i = 0; i < N; i++) { let m = w[i]; for (let j = 1; j <= 45 && i + j < N; j++) m = Math.min(m, w[i + j]); this.wAhead[i] = m; }
    this.grade = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = this.elev[Math.max(0, i - 6)], b = this.elev[Math.min(N - 1, i + 6)];
      this.grade[i] = clamp((b - a) / 12, -0.3, 0.3);
    }
    // obstacles + features in race coordinates
    this.obst = new Float32Array(N).fill(1);
    this.features = [];
    const nl = Math.ceil((this.offset + this.D) / lap) + 1;
    for (const f of course.features || []) {
      for (let k = 0; k < nl; k++) {
        const at = f.at - this.offset + k * lap;
        if (at < -50 || at > this.D + 50) continue;
        this.features.push({ ...f, at });
        if (f.type === 'hay') for (let i = Math.floor(at - 1.2); i <= at + 1.2; i++) if (i >= 0 && i < N) this.obst[i] = 1.45;
        if (f.type === 'water') for (let i = Math.floor(at); i <= at + (f.len || 15); i++) if (i >= 0 && i < N) this.obst[i] = 1.22;
      }
    }
    this.heat = course.temp > 18 ? 1 + (course.temp - 18) * 0.004 : 1;
    // equivalent-distance integral for a reference runner (used for AI pacing)
    this.E = new Float32Array(N);
    for (let i = 1; i < N; i++) this.E[i] = this.E[i - 1] + this.costRef(i - 1);
    // section runs in race coordinates
    this.sections = [];
    let cur = null;
    for (let i = 0; i < N; i++) {
      const k = this.sec[i];
      if (!cur || cur.k !== k) {
        if (cur) cur.end = i;
        cur = { k, start: i, end: N - 1, name: course.s[k][2], terrain: course.s[k][3] };
        this.sections.push(cur);
      }
    }
    cur.end = this.D;
    this.sections = this.sections.filter((x) => x.start < this.D);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < N; i++) { lo = Math.min(lo, this.elev[i]); hi = Math.max(hi, this.elev[i]); }
    this.minE = lo; this.maxE = hi;
    this.lines = initLines(this); // mud lines: strips across the course that churn on their own
  }
  idx(s) { return clamp(Math.floor(s), 0, this.D + 1); }
  // the going underfoot: the course's mud, what the field has churned, and today's rain
  mudAt(i) { return this.wet ? clamp(this.mudness[i] + this.soak[i] * this.wet, 0, 1.25) : this.mudness[i]; }
  // and o metres right of the middle of the course (mudLines.js): the line the field takes churns first
  mudAtO(i, o) { return mudAtO(this, i, o); }
  // for drawing: { o, rut, firm }, where the churned line runs and the going on it and beside
  // it, or null where the ground has no strips (then mudAt is the going everywhere)
  goingAt(i) { return this.lines ? going(this, i) : null; }
  costRef(i) {
    return gradeFactor(this.grade[i], 3.2, 2.2) * this.tcost[i] * (1 + this.mudAt(i) * 0.13) * this.heat * this.obst[i] * this.wxK;
  }
  cost(s, ph, o) {
    const i = this.idx(s);
    return gradeFactor(this.grade[i], ph.upK, ph.downK) * this.tcost[i] * (1 + (o == null || !this.lines ? this.mudAt(i) : mudAtO(this, i, o)) * ph.mudK) * this.heat * this.obst[i] * this.wxK;
  }
  // the pacing integral, after the weather changes the going
  refreshE() { for (let i = 1; i < this.E.length; i++) this.E[i] = this.E[i - 1] + this.costRef(i - 1); }
  elevAt(s) {
    const i = clamp(Math.floor(s), 0, this.D), f = clamp(s - i, 0, 1);
    return lerp(this.elev[i], this.elev[Math.min(i + 1, this.D + 1)], f);
  }
  widthAt(s) {
    const i = clamp(Math.floor(s), 0, this.D), f = clamp(s - i, 0, 1);
    return lerp(this.width[i], this.width[Math.min(i + 1, this.D + 1)], f);
  }
  aheadWidth(s) { return this.wAhead[this.idx(s)]; }
  // signed curvature per race metre (left bends positive), and the average over the next
  // 40 m: what a runner looking ahead for the inside line sees coming
  setBends(plan) {
    const N = this.D + 2;
    this.curv = new Float32Array(N); this.bendAhead = new Float32Array(N);
    for (let i = 0; i < N; i++) this.curv[i] = plan.K[(this.offset + i) % this.lap | 0];
    let sum = 0;
    for (let i = N - 1; i >= 0; i--) { sum += this.curv[i]; if (i + 40 < N) sum -= this.curv[i + 40]; this.bendAhead[i] = sum / 40; }
  }
  // how much ground a metre along the centre line covers for someone `off` metres to its
  // right: less on the inside of a bend, more on the outside
  // (Damped and capped: on a wide field nobody runs the very edge, and the tapes are set
  // so a tight line is worth seconds, not minutes.)
  lineFactor(s, off) { if (this.detour?.[this.idx(s)]) return this.detour[this.idx(s)]; return clamp(1 + this.curv[this.idx(s)] * clamp(off, -8, 8) * 0.6, 0.88, 1.12); }
  sectionAt(s) {
    for (const x of this.sections) if (s >= x.start && s < x.end) return x;
    return this.sections[this.sections.length - 1];
  }
  nextSection(s) {
    const cur = this.sectionAt(s);
    const i = this.sections.indexOf(cur);
    return this.sections[i + 1] || null;
  }
  lapPos(s) { return (this.offset + clamp(s, 0, this.D)) % this.lap; }
  // Evolving mud: every runner who crosses a metre of soft ground cuts it up a little more,
  // and it saturates after a few hundred pairs of spikes. On a lapped course the same ground
  // comes round again, so later laps run heavier than the first.
  churn(a, b, o) {
    if (!this.mud0) { this.mud0 = Float32Array.from(this.mudness); this.passes = new Float32Array(Math.ceil(this.lap) + 1); }
    const N = this.mudness.length, lap = Math.round(this.lap);
    for (let m = Math.max(0, Math.floor(a) + 1), e = Math.min(this.D, Math.floor(b)); m <= e; m++) {
      if (!this.churnCap[m]) continue;
      const p = (this.offset + m) % lap, n = ++this.passes[p], x = 1 - Math.exp((-n / 300) * (this.wet > 0 ? 1 + 1.5 * Math.min(1, this.wet) : 1)); // rain makes it go faster
      const cw = this.wet > 0 ? 1 + 0.8 * this.wet : 1; // and deeper
      for (let i = (((p - this.offset) % lap) + lap) % lap; i < N; i += lap) this.mudness[i] = Math.min(1, this.mud0[i] + this.churnCap[i] * x * cw);
      if (this.lines && o != null) churnStrip(this, m, o, this.wet);
    }
  }
  // Wind: a headwind costs the runner at the front more, and makes a draft worth more.
  // head[i] is the headwind (m/s, negative for a tailwind) along the course at i.
  setWind(plan, wind) {
    const N = this.D + 2;
    this.wind = wind;
    // the wind can change mid-race (weather.js): always start again from the still-air costs
    if (!this.tcost0) this.tcost0 = Float32Array.from(this.tcost); else this.tcost.set(this.tcost0);
    this.head = new Float32Array(N);
    this.draftK = new Float32Array(N).fill(1 - 0.75 * AIR);
    if (!wind || wind.speed < 0.2) { this.refreshE(); return; }
    const wx = Math.cos(wind.to), wy = Math.sin(wind.to), v = 5;
    for (let i = 0; i < N; i++) {
      const p = (this.offset + i) % this.lap | 0, tx = plan.TX[p], ty = plan.TY[p], L = Math.hypot(tx, ty) || 1;
      const expo = (EXPOSURE[this.terr[i]] ?? 0.8) * (this.width[i] > 12 ? 1 : 0.85);
      const h = clamp((-(wx * tx + wy * ty) / L) * wind.speed * expo, -v * 0.6, v);
      this.head[i] = h;
      const q = ((v + h) / v) ** 2, solo = 1 + AIR * (q - 1);
      this.tcost[i] = this.tcost0[i] * solo;
      this.draftK[i] = (solo - 0.75 * AIR * q) / solo;
    }
    this.refreshE();
  }
}

// How exposed each surface is to the wind: open grass takes all of it, a wooded trail
// almost none. (Wide courses are more exposed than narrow lanes between hedges.)
const EXPOSURE = { grass: 1, paved: 1, sand: 1, gravel: 0.85, mud: 0.9, dirt: 0.7, woods: 0.25, track: 0.6 }; // stands shelter a track
// typical race-day wind at each venue, m/s
export const VENUE_WIND = { vcp: 3, mtsac: 2, franklin: 3, holmdel: 2, balboa: 3, glendoveer: 2, lavern: 5, zimmer: 4, parliament: 5, holyrood: 6, moesgaard: 5, bathurst: 3, cinque: 0.8, apalachee: 2.5, osu: 6, khp: 3.5, belgrade: 2.5, crystal: 3, lehigh: 3, ganscreek: 4, abbotstown: 5, italica: 2, elgoibar: 1.5, panorama: 3, tomsawyer: 3.5, woodward: 1.5, detweiller: 4.5, kololo: 2.5, fukuoka: 4, bydgoszcz: 4, mandria: 1.5, hayward: 2, drake: 5, hilmer: 2, franklinfield: 3, myers: 3.5, stanford: 2, arcadia: 1.5, icahn: 4, bislett: 2, louis2: 1.5, letzigrund: 1.5 };
// The player's dip works in the last few metres: the Surge button reads Dip only there, so a
// surge for the line a little further out stays a surge.
export const DIP_M = 8;

// A meet's forecast before the race exists (the career and team-manager previews): seeded by
// the save and the meet, so the preview and the race agree. Cross country only.
export function meetForecast(course, seed, key = '') {
  if (!course || course.track) return null;
  return makeForecast(course, new RNG((seed + hashStr(String(key))) >>> 0), { typicalWind: VENUE_WIND[course.id] ?? 2 });
}
const AIR = 0.035; // share of running cost that is air resistance at race pace, still air
// cross country is slower than the track before any hill or mud: uneven grass, footing,
// turns. Calibrated so championship winners land near real winning times.
const XC_BASE = 1.015;
// Falls. Every shoulder-to-shoulder contact and every clipped heel carries a small chance
// of going down, per second of contact. Calibrated so a big championship field loses a
// few runners, mostly in the start crush, and a quiet track race almost never does.
const FALL_RATE = 0.0004, PILE_RATE = 0.9; // per second of full contact; per second right behind a runner who is down

function boxBlur(a, r) {
  const n = a.length, out = new Float32Array(n);
  let sum = 0, cnt = 0;
  for (let i = -r; i < n; i++) {
    const add = i + r;
    if (add < n) { sum += a[add]; cnt++; }
    const rem = i - r - 1;
    if (rem >= 0) { sum -= a[rem]; cnt--; }
    if (i >= 0) out[i] = sum / cnt;
  }
  return out;
}

// ---------------------------------------------------------------------------

// Before the player moves the effort dial: if the pace on screen is not the dial's (the start
// sprint, auto-pace or following), the dial starts from the pace being run, so the first press
// is a small step from there and not a jump.
export function takeDial(race, r) {
  const c = r?.ctrl; if (!c) return;
  if (!c.touched && race.inStartSprint(r)) {
    // in the start sprint: the press is a step from the pace you'll settle into after it
    if (c.base == null) { c.base = race.defaultEffort(r); if (!c.dialSet) c.effort = c.base; }
    c.dialSet = true; c.auto = false; c.follow = false;
    return;
  }
  if ((c.auto || c.follow || !c.dialSet) && !c.surge && r.target > 0) {
    const ref = race.effortRef(r);
    if (ref > 0) c.effort = clamp(Math.round((r.target / ref) * 200) / 200, 0.7, 1.4);
  }
  c.touched = true; c.dialSet = true; c.auto = false; c.follow = false;
}

export class Race {
  constructor(cfg) {
    const { course, divKey, distance, entrants, teams, seed = (Math.random() * 1e9) | 0, scoring, playerIds = [], meetName = '' } = cfg;
    // cfg.raceDay: everyone fit and rested, no good or bad days (quick race: it's down to tactics)
    // cfg.goal: the place the player is aiming for
    this.goal = cfg.goal || null;
    this.cfg = cfg;
    this.course = course;
    this.divKey = divKey;
    this.div = DIVISIONS[divKey];
    this.meetName = meetName;
    this.teams = teams || {};
    this.scoring = scoring || { scorers: 5, max: 7 };
    this.rng = new RNG(seed);
    const n = entrants.length;
    const evPlan = eventPlan(course, distance, { relay: !!cfg.relay }); // the 800's lanes, the mile's fraction, the steeple
    this.track = new Track(course, evPlan ? evPlan.D : distance, { startWidth: course.track ? course.s[0][4] : clamp(16 + n * 0.32, 24, 90) }); // a track start is a waterfall across the lanes
    this.D = this.track.D;
    // where the course goes on the ground: bends make the inside line shorter
    this.plan = buildPlan(course, this.track);
    this.track.setBends(this.plan);
    // race-day wind: the venue's usual strength, varied, from any direction
    this.wind = cfg.wind || (course.indoor ? { speed: 0, to: 0 } : null) || { speed: (VENUE_WIND[course.id] ?? 2) * this.rng.range(0.4, 1.35), to: this.rng.range(0, Math.PI * 2) };
    this.track.setWind(this.plan, this.wind);
    if (evPlan) setupEvent(this, evPlan);
    // race-day weather that can change during the race (cross country only). cfg.forecast: a
    // forecast made earlier (the career meet preview); cfg.weather === false keeps it fixed.
    // It rolls from its own stream, so the rest of the race's randomness is unchanged.
    if (!course.track && cfg.weather !== false) {
      const wrng = new RNG((seed ^ 0x5bd1e995) >>> 0);
      this.forecast = cfg.forecast || makeForecast(course, wrng, { wind: this.wind, typicalWind: VENUE_WIND[course.id] ?? 2 });
      if (cfg.forecast) this.wind = { ...cfg.forecast.wind };
      this.weather = new LiveWeather(this, this.forecast, wrng);
    }
    this.t = 0;
    this.done = false;
    this.events = [];
    this.finishers = [];
    this.playerIds = new Set(playerIds);
    this.runners = entrants.map((e, i) => this.makeRunner(e, i));
    this.order = [...this.runners];
    this.passT = new Float32Array(Math.ceil(this.D / 5) + 3).fill(-1);
    this.leaderId = null;
    this.lastLeaderSection = -1;
    // split points: every kilometre, or on a track every time the runners cross the line
    // (a 1500 starts 100 m round, so its first split is at 300 m)
    const U = course.track ? course.lap : 1000;
    let first = course.track ? U - (this.track.offset % U) : U;
    if (first < U * 0.25) first += U; // a mile starts 9 m behind the line: its first split is at 409 m (209 m indoors)
    this.splitAt = []; for (let x = first; x <= this.D + 0.01; x += U) this.splitAt.push(x);
    this.nextSplit = 0;
    this.bellRung = false;
    this.kmPlaces = {};
    this.placeStamp = 0;
    this.gridStart();
    this.log(introLine(this) || (course.track ? `${course.name}. ${this.div.label}, ${eventName(this.D)}, ${((q) => `${Math.floor(q)}${['', '¼', '½', '¾'][Math.round((q % 1) * 4) % 4]}`)(this.D / course.lap)} laps. ${n} starter${n === 1 ? '' : 's'}.` : `${course.name}. ${this.div.label}, ${xcDist(this.D)}. ${n} starter${n === 1 ? '' : 's'}.`), 'info');
  }

  makeRunner(e, i) {
    const ath = e.ath;
    const ph = this.cfg.raceDay ? physiology(ath) : physiology(ath, { dayForm: e.dayForm ?? dayFormRoll(this.rng, ath), freshness: e.freshness || 0 });
    if (this.course.track) trackPhysiology(ph, ath, this.div); // an elite miler's tank; the pro women
    if (this.course.alt) { ph.cs *= altitudeCS(this.course.alt); ph.dprime *= altitudeReserve(this.course.alt); } // thin air: less aerobic power at altitude
    if (this.evt) eventPhysiology(this, ph, ath);
    const isPlayer = this.playerIds.has(ath.id);
    return {
      ath, teamId: e.teamId, team: this.teams[e.teamId], ph, idx: i,
      bib: e.bib || 100 + i, isPlayer,
      tactic: e.tactic || ath.tactic,
      s: 0, l: 1, lt: 1, v: 0, vEq: 0, w: ph.dprime,
      target: ph.cs, decideIn: (i % 5) * 0.08,
      noise: 0, laneBias: this.rng.next(), passT: 0,
      blocked: false, draft: false, bonk: false, bonkLogged: false,
      done: false, time: null, place: 0, splits: [], kmPlace: [],
      phase: this.rng.range(0, Math.PI * 2), hop: 0,
      ctrl: isPlayer ? { auto: false, effort: 1.0, surge: false, follow: false } : null,
      order: null, packLeader: e.packLeader || null,
      curPlace: i + 1,
    };
  }

  gridStart() {
    if (this.lanes && laneGrid(this)) return; // the 800: a one-bend stagger
    // team boxes across the start line, rows staggered behind
    const groups = {};
    for (const r of this.runners) (groups[r.teamId] ||= []).push(r);
    const keys = this.rng.shuffle(Object.keys(groups));
    const w = this.track.width[0] - 1;
    const perRow = Math.max(4, Math.floor(w / 0.75));
    const list = [];
    for (const k of keys) {
      const g = groups[k].sort((a, b) => b.ath.a.end - a.ath.a.end);
      for (const r of g) list.push(r);
    }
    list.forEach((r, i) => {
      const row = Math.floor(i / perRow), col = i % perRow;
      r.l = r.lt = 0.5 + col * (w / perRow) + (row % 2) * 0.3;
      r.laneBias = clamp((r.l - 0.45) / Math.max(1, w - 0.8), 0, 1);
      r.s = -row * 0.9;
    });
  }

  log(text, type = 'info', who = null) {
    this.events.push({ t: this.t, text, type, who: who ? who.ath.id : null });
    if (this.events.length > 200) this.events.shift();
  }

  // seconds behind the first runner to reach this point
  gapAt(r) {
    const k = Math.floor(Math.max(0, r.s) / 5);
    const t = this.passT[Math.min(k, this.passT.length - 1)];
    return t < 0 ? 0 : Math.max(0, this.t - t);
  }
  standings() {
    const done = this.finishers.filter((f) => f.place).sort((a, b) => a.place - b.place);
    return done.concat(this.order.filter((r) => !r.done));
  }

  // Several people can race at once (multiplayer: js/net, js/ui/multi.js). Every human runner
  // has isPlayer and its own ctrl. race.player is the one this screen belongs to: `localId`
  // when set (an online guest), otherwise the first human, as in a one-player race.
  get player() { return (this.localId && this.runners.find((r) => r.ath.id === this.localId)) || this.runners.find((r) => r.isPlayer) || null; }
  get humans() { return this.runners.filter((r) => r.isPlayer); }
  get leader() { return this.order.find((r) => !r.done || r.place === 1) || this.order[0]; }

  // --- pacing helpers ----------------------------------------------------
  // critical speed now: it drifts down through a race, and every time you empty the tank
  // you lose a little of it for good (that is what going into the red costs)
  csNow(r) { return r.ph.cs * (1 - r.ph.drift * (this.t / 60)) * (1 - (r.csPen || 0)); }
  // Relay hooks (RelayRace in relay.js overrides these): where this runner's own race
  // starts and ends. In an individual race that is the gun and the finish line; on a
  // relay leg it is the leg's exchange zones, so pacing, the kick and blow-ups follow the leg.
  legStart(r) { return 0; }
  legEnd(r) { return this.D; }
  remE(r) {
    const i = this.track.idx(Math.max(0, r.s));
    return Math.max(1, this.track.E[this.track.idx(this.legEnd(r))] - this.track.E[i]);
  }
  sustainable(r) {
    const cs = this.csNow(r), re = this.remE(r);
    const f = 1 - r.w / re;
    return f <= 0.02 ? r.ph.vmax : Math.min(r.ph.vmax, cs / f);
  }
  kickFeasible(r) {
    const cs = this.csNow(r), re = this.remE(r);
    return (r.ph.vmax - cs) * re / r.ph.vmax * r.ph.kickEff <= r.w;
  }

  decide(r) {
    const cs = this.csNow(r);
    const sus = this.sustainable(r);
    const dRem = this.legEnd(r) - r.s; // relay hook: to the end of the leg
    const ph = r.ph;
    let tgt;
    if (r.s - this.legStart(r) < 180 + ph.startBoost * 40) {
      const t = r.tactic === 'front' ? 1.05 : r.tactic === 'kick' ? 0.97 : 1;
      tgt = cs * ph.startBoost * t;
    } else if (this.kickFeasible(r) && dRem < 900) {
      tgt = ph.vmax;
    } else {
      switch (r.tactic) {
        case 'front': tgt = sus * (r.s < this.D * 0.6 ? 1.012 : 1.0); break;
        case 'kick': tgt = sus * 0.975; break;
        case 'even': tgt = sus; break;
        default: {
          tgt = sus;
          const ahead = this.groupAhead(r, 9);
          if (ahead) {
            const need = ahead.v * this.track.cost(r.s, ph) * 1.006;
            if (need < sus * 1.03) tgt = Math.max(need, sus * 0.97);
          }
        }
      }
      // pack running with a teammate
      if (r.packLeader) {
        const L = this.runners.find((x) => x.ath.id === r.packLeader);
        if (L && !L.done) {
          const gap = L.s - r.s;
          if (gap > 0 && gap < 25) {
            const need = L.v * this.track.cost(r.s, ph) * (gap > 2.5 ? 1.03 : 1.0);
            if (need < sus * 1.035) tgt = need;
          }
        }
      }
      // a move from just ahead: go with it, or let it go
      tgt = this.cover(r, tgt, dRem);
      // strong climbers press on the hills
      const g = this.track.grade[this.track.idx(r.s)];
      if (g > 0.03 && ph.hill > 62 && r.w > ph.dprime * (0.3 + 0.4 * (r.s / this.D))) tgt *= 1 + (ph.hill - 62) * 0.0012; // only with reserve to spare
      if (r.order && this.t < r.order.until) tgt *= r.order.type === 'push' ? 1.04 : r.order.type === 'settle' ? 0.965 : 1;
    }
    if (isShortEv(this.ev)) tgt = pace800(this, r, tgt);
    if (this.track.lines) chooseMudLine(this, r); // the inside of a muddy bend or the firmer outside
    r.noise = clamp(r.noise * 0.9 + this.rng.normal(0, ph.noise * 0.35), -ph.noise, ph.noise);
    r.target = tgt * (1 + r.noise);
  }

  // Someone just ahead surges. Pack runners and front-runners usually go with it if they
  // have the reserve; even-pacers and kickers mostly let it go. Racecraft decides how
  // sharply they notice. Each runner decides once per move.
  cover(r, tgt, dRem) {
    const ph = r.ph;
    if (r.cover) {
      const o = r.cover.who, gap = o.s - r.s;
      if (this.t > r.cover.until || o.done || gap < 0.6 || gap > 30 || r.w < ph.dprime * 0.12) r.cover = null;
      else return Math.max(tgt, Math.min(ph.vmax, o.v * this.track.cost(r.s, ph) * (gap > 3 ? 1.035 : 1.0)));
    }
    if (r.s - this.legStart(r) < 300 || dRem < 650) return tgt;
    const i = this.order.indexOf(r);
    for (let j = i - 1; j >= 0; j--) {
      const o = this.order[j], ds = o.s - r.s;
      if (ds > 25) break;
      if (ds < 2 || o.done || !(o.vEq > (o.es || o.vEq) * 1.05 && o.v > r.v * 1.03)) continue;
      if (r.coverSeen === o.ath.id && this.t - r.coverT < 40) break;
      r.coverSeen = o.ath.id; r.coverT = this.t;
      const style = { pack: 0.75, front: 0.85, even: 0.15, kick: dRem < 1600 ? 0.6 : 0.3 }[r.tactic] ?? 0.5;
      const p = style * clamp((r.w / ph.dprime) * 1.4, 0, 1) * (0.55 + 0.6 * (r.ath.a.iq || 50) / 100);
      const go = this.rng.chance(p);
      if (go) r.cover = { who: o, until: this.t + 35 };
      if (o.isPlayer) { const m = ((this.moveLogs ||= new Map()).get(o) || this.moveLogs.set(o, { t: this.t, yes: [], no: 0 }).get(o)); go ? m.yes.push(r) : m.no++; }
      break;
    }
    return r.cover ? this.cover(r, tgt, dRem) : tgt;
  }

  // what a rival looks like from a few metres away
  condition(r) {
    if (r.done) return { label: 'Finished', k: '' };
    if (r.bonk) return { label: 'Blown up', k: 'bad' };
    const f = r.w / r.ph.dprime;
    return f > 0.65 ? { label: 'Looks easy', k: 'good' } : f > 0.35 ? { label: 'Working', k: '' } : { label: 'Hurting', k: 'bad' };
  }

  // the effort dial is a % of critical speed; in an 800 or 1000, which are all above it, a %
  // of the even pace for the race from a full tank (as on a relay's 800 leg)
  effortRef(r) {
    if (!isShortEv(this.ev)) return this.csNow(r);
    return (r.ref800 ||= Math.min(r.ph.vmax, r.ph.cs / Math.max(0.02, 1 - r.ph.dprime / Math.max(1, this.track.E[this.track.idx(this.D)]))));
  }
  playerTarget(r) {
    const c = r.ctrl, cs = this.csNow(r), ref = this.effortRef(r);
    if (c.surge) return r.ph.vmax;
    if (!c.touched) {
      // the start sprint runs itself until you take over (steering doesn't count); the dial
      // moves it by as much as it moves the pace you settle into after it
      if (this.inStartSprint(r)) { const sp = isShortEv(this.ev) ? pace800(this, r, cs) : cs * r.ph.startBoost; return c.base != null ? Math.max(cs * 0.6, sp + ref * (c.effort - c.base)) : sp; }
      c.touched = true;
      if (!c.dialSet) { c.dialSet = true; c.effort = this.defaultEffort(r); }
    }
    if (c.auto) { this.decide(r); return r.target; }
    if (c.follow) {
      const ahead = this.groupAhead(r, 12);
      if (ahead) return Math.min(r.ph.vmax, ahead.v * this.track.cost(r.s, r.ph) * 1.008);
    }
    return ref * c.effort;
  }

  inStartSprint(r) { return r.s < 150; }
  // a sensible, slightly safe default: getting the most out of the race is up to you
  defaultEffort(r) { return clamp(Math.round((this.sustainable(r) / this.effortRef(r)) * 0.975 * 200) / 200, 0.8, 1.25); }

  groupAhead(r, within) {
    const i = this.order.indexOf(r);
    for (let j = i - 1; j >= 0; j--) {
      const o = this.order[j];
      const ds = o.s - r.s;
      if (ds > within) break;
      if (ds > 0.8 && !o.done) return o;
    }
    return null;
  }

  // --- simulation step ---------------------------------------------------
  step(dt) {
    if (this.done) return;
    this.weather?.step(dt);
    const tr = this.track, D = this.D;
    // keep runners ordered by distance (insertion sort: nearly sorted)
    const o = this.order;
    for (let i = 1; i < o.length; i++) {
      const x = o[i]; let j = i - 1;
      while (j >= 0 && o[j].s < x.s) { o[j + 1] = o[j]; j--; }
      o[j + 1] = x;
    }
    for (let i = 0; i < o.length; i++) {
      const r = o[i];
      if (r.done) { this.coast(r, dt); continue; }
      r.curPlace = i + 1;
      const w = tr.widthAt(r.s);
      // neighbours
      let front = null, fds = 9, draft = false;
      for (let j = i - 1; j >= 0; j--) {
        const q = o[j], ds = q.s - r.s;
        if (ds > 3) break;
        if (q.done) continue;
        const dl = Math.abs(q.l - r.l);
        if (dl < 0.58 && ds < 1.05 && ds < fds) { front = q; fds = ds; }
        if (dl < 0.9 && ds > 0.4 && ds < 2.8) draft = true;
      }
      // effort target
      if (r.isPlayer) r.target = this.playerTarget(r);
      else { r.decideIn -= dt; if (r.decideIn <= 0) { r.decideIn = 0.45; this.decide(r); } }
      const cs = this.csNow(r);
      let tgt = Math.min(r.target, r.ph.vmax);
      // blown up: the legs go, and they only come back once the tank has refilled a third
      if (r.bonk) tgt = Math.min(tgt, cs * (0.8 + 0.14 * clamp(r.w / (r.ph.dprime * 0.35), 0, 1)));
      else if (r.w <= 0) tgt = Math.min(tgt, cs * 0.97); // on fumes in the home straight
      const acc = (r.vEq < cs * 0.8 ? 2.2 : 0.7) * (r.accK || 1); // relay hook: accK, a sprinter's quicker pick-up
      r.vEq += clamp(tgt - r.vEq, -0.9 * dt, acc * dt);
      const c = tr.cost(Math.max(0, r.s), r.ph, r.l - w / 2) * (draft ? tr.draftK[tr.idx(Math.max(0, r.s))] : 1);
      let v = r.vEq / c;
      r.blocked = false;
      const steering = r.isPlayer && !r.ctrl.auto; // the player picks their own way round
      if (front && v > front.v) {
        // try to go round; if there's no room, you're stuck at their pace
        if (r.passT <= 0 && !steering) this.choosePass(r, o, i, w);
        if (fds < 0.85) { v = Math.max(Math.min(v, front.v), v * 0.86); r.blocked = true; }
      }
      if (r.fall) {
        const ft = this.t - r.fall.t0, up = r.fall.dur * 0.72;
        if (ft < r.fall.dur) {
          v = ft < up ? Math.max(0, (r.v || 0) - 10 * dt) : Math.min(v, ((ft - up) / (r.fall.dur - up)) * cs * 0.55);
          r.vEq = Math.min(r.vEq, cs * 0.55);
          r.blocked = false;
        } else {
          r.fall = null;
          if (r.isPlayer) this.log(`Back up, ${Math.round(this.t - r.fallT0 + 1.5)} s lost.`, 'player', r);
        }
      }
      // energy is spent on the effort actually run, not the effort intended
      const ex = v * c - cs;
      if (ex > 0) r.w -= ex * dt * (this.legEnd(r) - r.s < 650 ? r.ph.kickEff : 1);
      else r.w = Math.min(r.ph.dprime, r.w - ex * 0.55 * dt);
      if (r.w <= 0) {
        r.w = 0;
        if (!r.bonk && this.legEnd(r) - r.s > 150) {
          r.bonk = true; r.csPen = Math.min(0.1, (r.csPen || 0) + 0.02); r.bonks = (r.bonks || 0) + 1;
          if (r.isPlayer) this.log(r.bonks > 1 ? `You've blown up again.` : `You've blown up and need to ease off.`, 'player', r);
        }
      } else if (r.bonk && r.w > r.ph.dprime * 0.35) r.bonk = false;
      r.draft = draft;
      // effort, smoothed over a few seconds: a jump above it is a surge (not just a downhill)
      r.es = (r.es ?? r.vEq) + (r.vEq - (r.es ?? r.vEq)) * Math.min(1, dt / 6);
      r.v = v;
      // lateral. Lanes are measured from the left tape, but when the course widens or
      // narrows both tapes move: shift everyone by half the change so they keep their
      // place relative to the middle instead of being dragged with the left tape.
      if (r.wPrev != null && w !== r.wPrev) { const sh = (w - r.wPrev) / 2; r.l += sh; r.lt += sh; }
      r.wPrev = w;
      const wa = Math.min(w, tr.aheadWidth(r.s));
      const lo = (w - wa) / 2 + 0.35, hi = Math.max(lo, (w + wa) / 2 - 0.35);
      r.passT -= dt;
      if (steering) {
        if (r.ctrl.steer) r.lt = r.l + r.ctrl.steer * 1.4;
        else if (this.course.track && r.s > 60) r.lt = Math.max(lo + 0.4, r.lt - 0.35 * dt); // drift in to the kerb
      } else if (r.passT <= 0) {
        r.laneBias = clamp(r.laneBias + this.rng.normal(0, 0.02), 0, 1);
        // on the track everyone cuts in to lane one after the break and stays within a lane
        // or so of the kerb: running wide on the bends costs metres
        const span = this.course.track ? Math.min(wa - 0.8, lerp(wa - 0.8, 1.5, smooth(clamp((r.s - 20) / 110, 0, 1))))
          : Math.min(wa - 0.8, lerp(wa - 0.8, 2.5 + wa * 0.22, smooth(clamp(r.s / 700, 0, 1))));
        r.lt = lo + 0.1 + r.laneBias * Math.max(0, span);
        // the inside line: a bend coming up pulls runners towards its inside, the sharper
        // the bend and the better their racecraft, the more
        const bend = tr.bendAhead[tr.idx(r.s)];
        if (Math.abs(bend) > 0.003 && r.s > 200) {
          const inside = bend > 0 ? lo + 0.3 : hi - 0.3;
          r.lt = lerp(r.lt, inside, clamp((Math.abs(bend) - 0.003) * 90, 0, 1) * (0.25 + 0.55 * (r.ath.a.iq || 50) / 100));
          if (r.mudO != null) r.lt = lerp(r.lt, w / 2 + r.mudO, 0.85); // mud lines: the firmer outside
        }
      }
      r.lt = clamp(r.lt, lo, hi);
      // lateral motion has momentum: steering toward the chosen line and shoulder-to-shoulder
      // pushes both set a wanted sideways speed, and the runner eases into it, so a crowded
      // pack drifts instead of shaking
      let push = 0, contact = 0, pile = 0;
      for (let j = Math.max(0, i - 4); j < Math.min(o.length, i + 5); j++) {
        if (j === i) continue;
        const q = o[j];
        if (q.done) continue;
        const ds = Math.abs(q.s - r.s), dl = r.l - q.l, adl = Math.abs(dl);
        if (ds < 0.75 && adl < 0.6) {
          push += Math.sign(dl || (r.idx - q.idx)) * (0.6 - adl) * 2.2;
          // elbows: worse when you steer into them
          const into = r.ctrl?.steer && Math.sign(r.ctrl.steer) === -Math.sign(dl) ? 2.5 : 1;
          if (ds < 0.45 && adl < 0.42) contact += ((0.42 - adl) / 0.42) * (1 - ds / 0.45) * into; // actually touching
        }
        // on their heels and closing, or a runner down right in front of you
        if (q.s > r.s && adl < 0.5) {
          if (q.fall && q.s - r.s < 1.4) pile += (1 - (q.s - r.s) / 1.4) * (1 - adl / 0.5);
          else if (q.s - r.s < 0.4 && adl < 0.3 && r.v > (q.v || 0) + 0.2) contact += 1.2 * (1 - adl / 0.3);
        }
      }
      r.contact = contact;
      if (r.fall) { push = 0; r.lv = 0; r.lt = r.l; }
      else if ((contact > 0 || pile > 0) && r.s > 3 && D - r.s > 2) {
        const ix = tr.idx(Math.max(0, r.s));
        let k = FALL_RATE * contact + PILE_RATE * pile;
        if (r.s < 300) k *= 4; // the start crush
        k *= 1 + 1.6 * tr.mudAtO(ix, r.l - w / 2);
        if (tr.grade[ix] < -0.04) k *= 1.6; // downhill, feet everywhere
        if (tr.obst[ix] > 1.05) k *= 2.2; // hay bales, water
        if (this.course.track) k *= 0.6;
        k *= clamp(1.45 - (r.ath.a.iq || 50) / 100, 0.5, 1.2); // racecraft: knowing where your feet go
        if (r.bonk) k *= 1.5;
        if (this.rng.next() < k * dt) this.fallDown(r);
      }
      const latV = r.l < lo || r.l > hi ? 2.2 : 1.0; // hurry in when the course is closing
      const want = clamp((r.lt - r.l) * 1.5, -latV, latV) + clamp(push, -1.2, 1.2);
      r.lv = (r.lv || 0) + clamp(want - (r.lv || 0), -3.5 * dt, 3.5 * dt);
      r.l += r.lv * dt;
      const lc = clamp(r.l, 0.35, Math.max(0.36, w - 0.35));
      if (lc !== r.l) { r.l = lc; r.lv = 0; }
      // the dip: in a close finish, throw the chest at the line. Too early and you run the
      // last metres off balance; too late and you're still upright when the torso crosses.
      const leanPrev = r.lean || 0;
      if (D - r.s < 9) {
        this.dipCheck(r);
        if (r.dipAt != null && r.s >= r.dipAt) {
          const u = clamp((r.s - r.dipAt) / 0.7, 0, 1), skill = (r.ath.a.iq || 50) / 100;
          r.lean = (r.dive ? 0.75 : 0.3 + 0.12 * skill) * smooth(u);
          if (r.s - r.dipAt > 1.6) v *= 0.86;
        }
      }
      if (this.lanes) laneStep(this, r);
      if (this.steeple) v = steepleStep(this, r, v, dt); // barriers and the water jump
      // advance
      const prev = r.s;
      r.s += (v * dt) / tr.lineFactor(r.s, r.l - w / 2); // the inside of a bend is shorter
      tr.churn(prev, r.s, r.l - w / 2);
      const pk = Math.floor(Math.max(0, r.s) / 5);
      if (pk < this.passT.length && this.passT[pk] < 0) this.passT[pk] = this.t;
      // obstacles: hop
      r.hop = tr.obst[tr.idx(r.s)] > 1.3 ? 1 : 0;
      // splits
      while (r.splits.length < this.splitAt.length && r.s >= this.splitAt[r.splits.length]) {
        const at = this.splitAt[r.splits.length];
        r.splits.push(this.t - (r.s - at) / Math.max(0.1, v));
        r.kmPlace.push(i + 1);
      }
      if (r.s + (r.lean || 0) >= D) {
        // the torso decides it: time when chest (feet plus lean) reaches the line
        r.done = true;
        const a0 = prev + leanPrev, a1 = r.s + (r.lean || 0);
        r.time = this.t + clamp((D - a0) / Math.max(0.01, a1 - a0), 0, 1) * dt + (this.extraD || 0) / Math.max(1, v); // the mile's last 0.344 m
        r.finL = r.l;
        if (r.dive) r.fall = { t0: r.time, dur: 2.6, side: this.rng.next() < 0.5 ? -1 : 1 };
        r.s = D + 0.01;
        r.lt = 2 + this.rng.next() * 3;
        this.finishers.push(r);
      }
    }
    this.t += dt;
    // settle finish order by exact time
    if (this.finishers.some((f) => !f.place)) {
      const pending = this.finishers.filter((f) => !f.place).sort((a, b) => a.time - b.time);
      let p = this.finishers.length - pending.length;
      for (const f of pending) { f.place = ++p; this.onFinish(f); }
    }
    this.commentary();
    if (this.finishers.length === this.runners.length) { this.done = true; this.onDone && this.onDone(); }
  }

  choosePass(r, o, i, w) {
    // on a 200 m oval's tight turn, going round costs metres and the bank pushes you back in: most wait for the straight
    if (this.course.oval && Math.abs(this.track.curv[this.track.idx(r.s)]) > 0.03 && this.rng.chance(0.75)) { r.passT = 0.5; return; }
    const free = (cand) => {
      if (cand < 0.35 || cand > w - 0.35) return false;
      for (let j = Math.max(0, i - 6); j < Math.min(o.length, i + 4); j++) {
        const q = o[j]; if (q === r || q.done) continue;
        const ds = q.s - r.s;
        if (ds > -0.9 && ds < 1.6 && Math.abs(q.l - cand) < 0.55) return false;
      }
      return true;
    };
    const left = r.l - 0.7, right = r.l + 0.7;
    const fl = free(left), fr = free(right);
    if (fl || fr) {
      r.lt = fl && fr ? (this.rng.chance(0.5) ? left : right) : fl ? left : right;
      r.passT = 1.4;
    } else r.passT = 0.4;
  }

  fallDown(r, why = null) {
    const hard = this.rng.next();
    r.fall = { t0: this.t, dur: 1.6 + hard * 2.2, side: this.rng.next() < 0.5 ? -1 : 1 };
    r.fallT0 = this.t;
    r.falls = (r.falls || 0) + 1;
    (r.fallAt ||= []).push(Math.round(realAt(this, r.s)));
    if (hard > 0.88) r.hurt = (r.hurt || 0) + 1; // a bad one: a twisted ankle, a spiked shin
    r.w = Math.max(0, r.w - r.ph.dprime * 0.04); // the scramble to get back costs something
    r.lv = 0; r.lt = r.l;
    const where = this.track.sectionAt(Math.max(0, r.s)).name;
    if (why) { // a steeplechase barrier or the water jump
      if (r.isPlayer) this.log(why === 'water' ? `You're down in the water.` : `You clip a barrier and go down.`, 'player', r);
      else if (r.curPlace <= 12 || (this.player && !this.player.done && Math.abs(r.s - this.player.s) < 30)) this.log(why === 'water' ? `${shortName(r.ath)} down in the water.` : `${shortName(r.ath)} clips a barrier, down.`, 'move', r);
    } else if (r.isPlayer) this.log(`You're down${r.s < 300 ? ' in the start scrum' : ` on ${where}`}.`, 'player', r);
    else if (r.curPlace <= 12 || (this.player && !this.player.done && Math.abs(r.s - this.player.s) < 30)) this.log(r.s % 2 < 1 ? `${shortName(r.ath)} goes down on ${where}.` : `${shortName(r.ath)} is down.`, 'move', r);
  }

  coast(r, dt) {
    if (r.v > 0.6) {
      r.v = Math.max(0, r.v - 0.9 * dt);
      r.s += r.v * dt;
      r.l += clamp(r.lt - r.l, -0.6 * dt, 0.6 * dt);
    } else r.v = 0;
  }

  // Decide whether, and where, to dip. AI runners dip only when someone is close enough to
  // matter, and how well they time it is racecraft. The player dips with the surge button.
  dipCheck(r) {
    if (r.dipAt != null || r.done) return;
    const D = this.D;
    if (r.isPlayer) {
      if (r.ctrl?.dip) { r.dipAt = r.s; r.ctrl.dip = false; r.dipLate = D - r.s; }
      return;
    }
    if (D - r.s > 4) return;
    let best = 9;
    for (const q of this.runners) if (q !== r && (!q.done || this.t - q.time < 0.4)) best = Math.min(best, Math.abs((q.done ? D : q.s) - r.s));
    if (best > 1.6) return;
    const skill = (r.ath.a.iq || 50) / 100;
    r.dipAt = Math.max(r.s, D - clamp(1.3 + this.rng.normal(0, 1.1 * (1.1 - skill)), 0.2, 4));
    if (best < 0.5 && this.rng.next() < 0.05 + (r.tactic === 'kick' ? 0.04 : 0)) {
      r.dive = true;
      if (r.curPlace <= 8 || (this.player && Math.abs(this.player.s - r.s) < 5)) this.log(`${shortName(r.ath)} dives at the line.`, 'move', r);
    }
  }

  onFinish(r) {
    if (r.place === 1) this.log(`${shortName(r.ath)} wins in ${fmtTime(r.time)}.`, 'win', r);
    const ahead = this.finishers.find((f) => f.place && f.place === r.place - 1); // not one placed later in this same step
    if (ahead && r.time - ahead.time < 0.1 && (r.place <= 3 || r.isPlayer || ahead.isPlayer)) {
      r.photo = ahead.photo = true;
      this.log(`Photo for ${ordinal(ahead.place)}. ${shortName(ahead.ath)} by ${Math.max(0.01, r.time - ahead.time).toFixed(2)} over ${shortName(r.ath)}.`, 'split', ahead);
    }
    else if (r.isPlayer) this.log(`You're ${ordinal(r.place)}, ${fmtTime(r.time)}.`, 'player', r);
    if (r.isPlayer && r.dipLate != null) this.log(r.dipLate > 3 ? 'Dipped too early.' : r.dipLate < 0.6 ? 'Dipped late.' : 'Good dip.', 'player', r);
    if (r.isPlayer && this.goal) this.log(r.place <= this.goal ? `Goal made, top ${this.goal}.` : `Goal missed, top ${this.goal}.`, 'player', r);
  }

  // What a section asks of the runners, in a line, or null when there's nothing to say.
  sectionLine(sec, L) {
    const tr = this.track, a = Math.max(0, sec.start), b = Math.min(this.D, sec.end), len = b - a;
    if (len < 120) return null;
    this._secSeen = this._secSeen || new Set(); // describe each stretch once; laps two and on are quieter
    if (this._secSeen.has(sec.name)) return null;
    this._secSeen.add(sec.name);
    let up = 0, down = 0, wMin = Infinity;
    for (let i = a + 1; i <= b; i++) { const d = tr.elev[i] - tr.elev[i - 1]; if (d > 0) up += d; else down -= d; wMin = Math.min(wMin, tr.width[i]); }
    const wPrev = tr.width[Math.max(0, a - 30)];
    const obst = tr.features.filter((f) => f.at >= a && f.at < b).map((f) => f.type);
    const name = sec.name, len100 = Math.round(len / 50) * 50;
    const bits = [];
    const named = /descent|down|hill|climb/i.test(sec.name); // the name already says it
    if (up >= 12 && up > down * 1.5) bits.push(`${Math.round(up)} m of climb`);
    else if (named) { /* nothing to add */ } else if (down >= 12 && down > up * 1.5) bits.push('downhill');
    else if (up >= 12) bits.push('up and down');
    if (sec.terrain === 'mud') bits.push(`${len100} m of mud`);
    else if (sec.terrain === 'woods') bits.push('in the trees');
    else if (sec.terrain === 'paved') bits.push('on the road');
    if (wMin <= 4.5 && wPrev > wMin + 3) bits.push('single file');
    if (obst.includes('hay') && !/hay/i.test(name)) bits.push('hay bales');
    if (obst.includes('water')) bits.push('a water crossing');
    if (obst.includes('roof') && !/roof/i.test(name)) bits.push('the museum roof');
    if (obst.includes('mill') && !/mill/i.test(name)) bits.push('the mill');
    if (!bits.length) return null;
    const said = bits.slice(0, 2).join(', ');
    // one shape after another, so a lap of the course doesn't read as the same sentence four times
    const v = (this._secN = (this._secN || 0) + 1) % 4;
    const bare = /^(into|down|up|across|over|through|along|around|to|onto|back|under|off|past|round)\b/i.test(name); // names that already say where
    const verb = /^(into|down|up|across|over|through|along|around|onto|under|off|past|round) /i.test(name); // "Down the Heath": reads after "leads them"
    const mid = midName(name), into = /hill|top|road|bridge|straight|ridge|knowe|bank|roof|climb/i.test(name) ? 'Onto' : 'Into';
    const the = /^The /.test(name); // "Into the Wilderness", but "Switchbacks now", not "Into Switchbacks"
    if (!L) return bare ? `${name} now, ${said}.` : `${into} ${mid}, ${said}.`;
    const who = shortName(L.ath);
    if (verb) return [`${name}, ${said}. ${who} in front.`, `${who} leads them ${name[0].toLowerCase() + name.slice(1)}, ${said}.`, `${name} now, ${said}, and ${who} leads.`, `${who} takes them ${name[0].toLowerCase() + name.slice(1)}. ${said[0].toUpperCase() + said.slice(1)}.`][v];
    if (bare) return [`${name}, ${said}. ${who} in front.`, `${name} now, ${said}.`, `${name}, ${said}, and ${who} leads.`, `${name} next, ${said}, with ${who} in front.`][v];
    if (!the) return [`${who} onto ${name}, ${said}.`, `${name} now, ${said}.`, `${who} leads on ${name}, ${said}.`, `${name} next, ${said}, with ${who} in front.`][v];
    return [`${who} onto ${mid}, ${said}.`, `${into} ${mid} now, ${said}.`, `${who} leads them ${into.toLowerCase()} ${mid}, ${said}.`, `${name} next, ${said}, with ${who} in front.`][v];
  }

  // --- broadcast commentary ---------------------------------------------
  commentary() {
    const L = this.order.find((r) => !r.done) || null;
    const first = this.finishers[0];
    if (!L || first) return;
    if (this.t > 20) {
      if (this.leaderId !== L.ath.id) {
        if (!this.leaderId) this._saidLead = L.ath.id;
        this.leaderId = L.ath.id; this._leadT = this.t;
      }
      // call a new leader only once it sticks: 8 s in front with daylight behind (leaders flicker in a pack)
      const margin = this.order[1] ? (L.s - this.order[1].s) / Math.max(1, L.v) : 9;
      if (L.ath.id !== this._saidLead && this.t - this._leadT > 8 && margin > 1 && this.t - (this._saidT || -99) > 30) {
        const where = this.track.sectionAt(L.s).name;
        const nL = (this._leadN = (this._leadN || 0) + 1), on = midName(where);
        this.log(margin >= 2 ? (nL % 2 ? `${shortName(L.ath)} takes the lead on ${on}. ${Math.round(margin)} s up.` : `${shortName(L.ath)} goes to the front on ${on} and opens ${Math.round(margin)} s.`)
          : nL % 2 ? `${shortName(L.ath)} takes it up on ${on}.` : `A change at the front on ${on}: ${shortName(L.ath)} leads.`, 'lead', L);
        this.events[this.events.length - 1].where = where; // for the race report
        this._saidLead = L.ath.id; this._saidT = this.t;
      }
    }
    const sec = this.track.sectionAt(L.s);
    if (sec.start !== this.lastLeaderSection && L.s > 50) {
      this.lastLeaderSection = sec.start;
      const line = this.course.track ? null : this.sectionLine(sec, L);
      if (line) this.log(line, 'section');
      // the second time round, say if the field has cut this stretch up
      const i0 = this.track.idx(L.s + 5), tr = this.track;
      if (tr.mud0 && tr.mudness[i0] - tr.mud0[i0] > 0.1 && (this._cutUp ||= new Set()).size < 2 && !this._cutUp.has(sec.name)) {
        this._cutUp.add(sec.name);
        const verbName = /^(into|down|up|across|over|through|along|around|onto|under|off|past|round) /i.test(sec.name);
        const deep = tr.mudness[i0] > 0.5;
        this.log(this._cutUp.size === 1 ? `${sec.name} is churned up now${deep ? ', ankle-deep' : ''}.` : verbName ? `${sec.name} is cutting up badly${deep ? ', ankle-deep in places' : ''}.` : `The field has cut up ${midName(sec.name)}${deep ? ' and it\'s ankle-deep in places' : ''}.`, 'section');
      }
    }
    const trk = this.course.track;
    if (trk && !this.bellRung && L.s >= this.D - this.course.lap * 0.95) { this.bellRung = true; this.log(`Bell. ${shortName(L.ath)} leads with a lap to go.`, 'split', L); }
    if (this.nextSplit < this.splitAt.length && L.s >= this.splitAt[this.nextSplit] && this.splitAt[this.nextSplit] < this.D) {
      // a 1500 or 5000 starts part-way round, so its splits are called by distance, not lap number
      const k = this.nextSplit + 1, nLaps = this.splitAt.length, at = Math.round(realAt(this, this.splitAt[this.nextSplit])), partial = Math.abs(this.splitAt[0] - (trk ? this.course.lap : 1000)) > 1;
      let lab = trk ? (partial ? `${at} m` : `Lap ${k} of ${nLaps}`) : `${k} km`;
      if (this.relay) {
        // a relay is called by leg: "Leg 2 done", or "Leg 3, 400 m" part-way through a long leg
        let c = 0, li = 0; while (li < this.relay.legs.length - 1 && at > c + this.relay.legs[li]) c += this.relay.legs[li++];
        const within = at - c;
        lab = within >= this.relay.legs[li] ? `Leg ${li + 1} done` : `Leg ${li + 1}, ${within} m`;
      }
      const lapWord = trk && partial && k === 1 ? `the first ${at} m` : 'the lap';
      const st = L.splits[k - 1];
      const prev = k > 1 ? L.splits[k - 2] : 0;
      // on the track, call every lap of a mile; in longer races about six times, plus the last laps
      const callLap = !trk || nLaps <= 5 || k % Math.ceil(nLaps / 6) === 0 || k >= nLaps - 2;
      if (st && callLap) {
        const v = Math.max(1, L.v), sec = this.order[1], lead = sec ? (L.s - sec.s) / v : 0;
        const pack = this.order.filter((r) => !r.done && (L.s - r.s) / v < 2).length;
        const how = lead >= 2 ? `leads by ${Math.round(lead)} s` : pack >= 4 ? `leads a pack of ${pack}` : pack === 3 ? `leads, three together` : sec ? `leads, ${shortName(sec.ath)} on ${L.ath.sex === 'F' ? 'her' : 'his'} shoulder` : 'runs alone';
        const how2 = lead >= 2 ? `${Math.round(lead)} s clear` : pack >= 4 ? `${pack} still together at the front` : pack === 3 ? 'Three in it' : sec ? `${shortName(sec.ath)} right there` : 'Nobody with them';
        const bell = trk && k === nLaps - 1;
        if (bell) this.bellRung = true;
        this.log(trk ? `${bell ? 'Bell' : lab}, ${fmtTime(st, 0)}. ${shortName(L.ath)} ${how}, ${(st - prev).toFixed(1)} for ${lapWord}.` : k % 2 ? `${lab}, ${fmtTime(st, 0)}. ${shortName(L.ath)} ${how}.` : `${shortName(L.ath)} through ${lab} in ${fmtTime(st, 0)}${k > 1 ? `, ${fmtTime(st - prev, 0)} for the last km` : ''}. ${how2}.`, 'split', L);
      }
      // movers over the previous split, which the front of the race has all passed: places
      // alone mean little in a pack, so they must have gained real time on the lead as well
      const j = k - 2;
      if (j >= 1) {
        const best = (q) => Math.min(...this.runners.filter((x) => x.splits.length > q).map((x) => x.splits[q]));
        const b0 = best(j - 1), b1 = best(j);
        const movers = [];
        for (const r of this.runners) {
          const kp = r.kmPlace;
          if (kp.length <= j || r.splits.length <= j) continue;
          const up = kp[j - 1] - kp[j], gain = r.splits[j - 1] - b0 - (r.splits[j] - b1);
          if (kp[j] <= 12 && up >= 5 && gain >= 2.5) movers.push({ r, up, gain, at: kp[j] });
        }
        movers.sort((a, b) => b.gain - a.gain);
        for (const m of movers.slice(0, 2))
          this.log(j % 2 ? `${shortName(m.r.ath)} up ${m.up} places to ${ordinal(m.at)}.` : `${shortName(m.r.ath)} is moving, ${ordinal(m.at)} now.`, 'move', m.r);
      }
      for (const P of this.humans) if (!P.done && P.splits[k - 1]) {
        const gap = P.splits[k - 1] - st;
        this.log(`${trk && !partial && !this.relay ? `Lap ${k}` : lab}: you're ${ordinal(P.curPlace)}, ${gap < 0.5 ? 'with the leaders' : `${gap < 10 ? gap.toFixed(1) : Math.round(gap)} s down`}${trk ? `, ${(P.splits[k - 1] - (k > 1 ? P.splits[k - 2] : 0)).toFixed(1)} lap` : ''}.`, 'player', P);
      }
      this.nextSplit++;
    }
    if (this.moveLogs) for (const [P, m] of this.moveLogs) {
      if (this.t - m.t <= 2.5) continue;
      this.moveLogs.delete(P);
      // one call per move: stragglers deciding later don't get their own line
      if (!P.done && this.t - (P.moveSaid ?? -99) > 30) {
        P.moveSaid = this.t;
        if (m.yes.length) this.log(`${m.yes.slice(0, 2).map((x) => shortName(x.ath)).join(' and ')}${m.yes.length > 2 ? ` and ${m.yes.length - 2} more` : ''} ${m.yes.length > 1 ? 'go' : 'goes'} with you.`, 'player', P);
        else if (m.no) this.log('Nobody goes with you, so you have a gap.', 'player', P);
      }
    }
    for (let i = 0; i < Math.min(8, this.order.length); i++) {
      const r = this.order[i];
      if (r.bonk && !r.isPlayer && !r.bonkLogged && r.s > 600 && this.D - r.s > 800 && !r.done) {
        r.bonkLogged = true;
        const nB = (this._bonkN = (this._bonkN ?? -1) + 1) % 3;
        this.log(`${shortName(r.ath)} ${['is paying for the early pace', 'is going backwards now', 'has gone, dropping through the field'][nB]}.`, 'bonk', r);
      }
    }
    if (this.steeple) steepleCommentary(this);
  }

  // --- results -----------------------------------------------------------
  simulateToEnd(dt = 0.4) {
    let guard = 0;
    while (!this.done && guard++ < 40000) this.step(dt);
  }

  results() {
    const list = [...this.finishers].sort((a, b) => a.time - b.time);
    return list.map((r, i) => ({ place: i + 1, r }));
  }

  teamScores(fromLive = false) {
    const list = fromLive ? this.order : this.results().map((x) => x.r);
    return scoreTeams(list, this.scoring);
  }
}

// Cross country team scoring: a team needs `scorers` finishers to score. Only
// runners from scoring teams earn places; the top `scorers` count, the next
// ones (up to `max`) displace. Ties break on the next runner.
export function scoreTeams(ordered, { scorers = 5, max = 7 } = {}) {
  const counts = {};
  for (const r of ordered) counts[r.teamId] = (counts[r.teamId] || 0) + 1;
  const teamIds = Object.keys(counts).filter((t) => counts[t] >= scorers && t !== 'open');
  const seen = {}, pts = {};
  let place = 0;
  for (const r of ordered) {
    if (!teamIds.includes(r.teamId)) continue;
    seen[r.teamId] = (seen[r.teamId] || 0) + 1;
    if (seen[r.teamId] > max) continue;
    place++;
    (pts[r.teamId] ||= []).push({ place, r });
  }
  const out = teamIds.map((id) => {
    const p = pts[id] || [];
    const score = p.slice(0, scorers).reduce((s, x) => s + x.place, 0);
    const tieb = p[scorers] ? p[scorers].place : 9999;
    return { teamId: id, score, tieb, runners: p, spread: p.length >= scorers ? p[scorers - 1].r.time != null ? p[scorers - 1].r.time - p[0].r.time : null : null };
  });
  out.sort((a, b) => a.score - b.score || a.tieb - b.tieb);
  out.forEach((x, i) => (x.place = i + 1));
  return out;
}
