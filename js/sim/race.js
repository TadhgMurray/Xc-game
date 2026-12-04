// Race engine. Every runner carries a critical-speed / W' energy model: running
// above critical speed drains a finite anaerobic tank, below it the tank refills.
// Hills, mud, heat and drafting change the metabolic cost of a given speed.
// Narrow sections physically box runners in, so position matters.

import { TERRAIN, DIVISIONS } from '../data/courses.js';
import { clamp, lerp, RNG, smooth, ordinal, fmtTime } from '../util.js';
import { physiology, dayFormRoll, shortName } from './athlete.js';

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
    this.tcost = new Float32Array(N);
    this.terr = new Array(N);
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
      this.tcost[i] = T.cost;
    }
    // smooth elevation and width
    this.elev = boxBlur(raw, 14);
    const w = boxBlur(wRaw, 8);
    const sw = Math.max(startWidth, w[0]);
    for (let i = 0; i < Math.min(N, 520); i++) {
      const t = smooth(i / 520);
      w[i] = Math.max(w[i], lerp(sw, w[i], t));
    }
    this.width = w;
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
  }
  idx(s) { return clamp(Math.floor(s), 0, this.D + 1); }
  costRef(i) {
    return gradeFactor(this.grade[i], 3.2, 2.2) * this.tcost[i] * (1 + this.mudness[i] * 0.13) * this.heat * this.obst[i];
  }
  cost(s, ph) {
    const i = this.idx(s);
    return gradeFactor(this.grade[i], ph.upK, ph.downK) * this.tcost[i] * (1 + this.mudness[i] * ph.mudK) * this.heat * this.obst[i];
  }
  elevAt(s) {
    const i = clamp(Math.floor(s), 0, this.D), f = clamp(s - i, 0, 1);
    return lerp(this.elev[i], this.elev[Math.min(i + 1, this.D + 1)], f);
  }
  widthAt(s) { return this.width[this.idx(s)]; }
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
}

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

export class Race {
  constructor(cfg) {
    const { course, divKey, distance, entrants, teams, seed = (Math.random() * 1e9) | 0, scoring, playerIds = [], meetName = '' } = cfg;
    this.cfg = cfg;
    this.course = course;
    this.divKey = divKey;
    this.div = DIVISIONS[divKey];
    this.meetName = meetName;
    this.teams = teams || {};
    this.scoring = scoring || { scorers: 5, max: 7 };
    this.rng = new RNG(seed);
    const n = entrants.length;
    this.track = new Track(course, distance, { startWidth: clamp(16 + n * 0.32, 24, 90) });
    this.D = this.track.D;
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
    this.nextKm = 1000;
    this.kmPlaces = {};
    this.placeStamp = 0;
    this.gridStart();
    this.log(`${course.name}. ${this.div.label}, ${(this.D / 1000).toFixed(this.D % 1000 ? 2 : 0)}K. ${n} starters.`, 'info');
  }

  makeRunner(e, i) {
    const ath = e.ath;
    const ph = physiology(ath, { dayForm: e.dayForm ?? dayFormRoll(this.rng, ath), freshness: e.freshness || 0 });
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

  get player() { return this.runners.find((r) => r.isPlayer) || null; }
  get leader() { return this.order.find((r) => !r.done || r.place === 1) || this.order[0]; }

  // --- pacing helpers ----------------------------------------------------
  csNow(r) { return r.ph.cs * (1 - r.ph.drift * (this.t / 60)); }
  remE(r) {
    const i = this.track.idx(Math.max(0, r.s));
    return Math.max(1, this.track.E[this.D] - this.track.E[i]);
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
    const dRem = this.D - r.s;
    const ph = r.ph;
    let tgt;
    if (r.s < 180 + ph.startBoost * 40) {
      const t = r.tactic === 'front' ? 1.05 : r.tactic === 'kick' ? 0.97 : 1;
      tgt = cs * ph.startBoost * t;
    } else if (this.kickFeasible(r) && dRem < 900) {
      tgt = ph.vmax;
    } else {
      switch (r.tactic) {
        case 'front': tgt = sus * (r.s < this.D * 0.6 ? 1.03 : 1.0); break;
        case 'kick': tgt = sus * 0.975; break;
        case 'even': tgt = sus; break;
        default: {
          tgt = sus;
          const ahead = this.groupAhead(r, 9);
          if (ahead) {
            const need = ahead.v * this.track.cost(r.s, ph) * 1.006;
            if (need < sus * 1.055) tgt = Math.max(need, sus * 0.97);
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
            if (need < sus * 1.06) tgt = need;
          }
        }
      }
      // strong climbers press on the hills
      const g = this.track.grade[this.track.idx(r.s)];
      if (g > 0.03 && ph.hill > 62) tgt *= 1 + (ph.hill - 62) * 0.0012;
      if (r.order && this.t < r.order.until) tgt *= r.order.type === 'push' ? 1.04 : r.order.type === 'settle' ? 0.965 : 1;
    }
    r.noise = clamp(r.noise * 0.9 + this.rng.normal(0, ph.noise * 0.35), -ph.noise, ph.noise);
    r.target = tgt * (1 + r.noise);
  }

  playerTarget(r) {
    const c = r.ctrl, cs = this.csNow(r);
    if (!c.touched) {
      if (r.s < 150) return cs * r.ph.startBoost;
      c.touched = true;
      c.effort = clamp(Math.round((this.sustainable(r) / cs) * 0.995 * 200) / 200, 0.85, 1.25);
    }
    if (c.surge) return r.ph.vmax;
    if (c.auto) { this.decide(r); return r.target; }
    if (c.follow) {
      const ahead = this.groupAhead(r, 12);
      if (ahead) return Math.min(r.ph.vmax, ahead.v * this.track.cost(r.s, r.ph) * 1.008);
    }
    return cs * c.effort;
  }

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
      if (r.w <= 0) tgt = Math.min(tgt, cs * 0.97);
      const acc = r.vEq < cs * 0.8 ? 2.2 : 0.7;
      r.vEq += clamp(tgt - r.vEq, -0.9 * dt, acc * dt);
      const c = tr.cost(Math.max(0, r.s), r.ph) * (draft ? 0.972 : 1);
      let v = r.vEq / c;
      r.blocked = false;
      if (front && v > front.v) {
        // try to go round; if there's no room, you're stuck at their pace
        if (r.passT <= 0) this.choosePass(r, o, i, w);
        if (fds < 0.85) { v = Math.max(Math.min(v, front.v), v * 0.86); r.blocked = true; }
      }
      // energy is spent on the effort actually run, not the effort intended
      const ex = v * c - cs;
      if (ex > 0) r.w -= ex * dt * (D - r.s < 650 ? r.ph.kickEff : 1);
      else r.w = Math.min(r.ph.dprime, r.w - ex * 0.55 * dt);
      if (r.w <= 0) { r.w = 0; r.bonk = true; }
      else if (r.bonk && r.w > r.ph.dprime * 0.2) r.bonk = false;
      r.draft = draft;
      r.v = v;
      // lateral
      r.passT -= dt;
      if (r.passT <= 0) {
        r.laneBias = clamp(r.laneBias + this.rng.normal(0, 0.02), 0, 1);
        const span = Math.min(w - 0.8, lerp(w - 0.8, 2.5 + w * 0.22, smooth(clamp(r.s / 700, 0, 1))));
        r.lt = 0.45 + r.laneBias * Math.max(0, span);
        if (D - r.s < 120) r.lt = clamp(r.lt, 0.5, Math.min(w - 0.5, 6));
      }
      // separation
      for (let j = Math.max(0, i - 4); j < Math.min(o.length, i + 5); j++) {
        if (j === i) continue;
        const q = o[j];
        if (q.done) continue;
        const ds = Math.abs(q.s - r.s), dl = r.l - q.l;
        if (ds < 0.7 && Math.abs(dl) < 0.55) r.l += Math.sign(dl || (r.idx - q.idx)) * (0.55 - Math.abs(dl)) * Math.min(1, dt * 2.5);
      }
      const dl = r.lt - r.l;
      r.l += clamp(dl, -1.0 * dt, 1.0 * dt);
      r.l = clamp(r.l, 0.35, Math.max(0.36, w - 0.35));
      // advance
      const prev = r.s;
      r.s += v * dt;
      const pk = Math.floor(Math.max(0, r.s) / 5);
      if (pk < this.passT.length && this.passT[pk] < 0) this.passT[pk] = this.t;
      // obstacles: hop
      r.hop = tr.obst[tr.idx(r.s)] > 1.3 ? 1 : 0;
      // splits
      const k = Math.floor(r.s / 1000);
      if (k >= 1 && r.splits.length < k && k * 1000 <= D) {
        const tk = this.t + ((k * 1000 - prev) / Math.max(0.1, v));
        r.splits.push(tk);
        r.kmPlace.push(i + 1);
      }
      if (r.s >= D) {
        r.done = true;
        r.time = this.t + (D - prev) / Math.max(0.1, v);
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

  coast(r, dt) {
    if (r.v > 0.6) {
      r.v = Math.max(0, r.v - 0.9 * dt);
      r.s += r.v * dt;
      r.l += clamp(r.lt - r.l, -0.6 * dt, 0.6 * dt);
    } else r.v = 0;
  }

  onFinish(r) {
    if (r.place === 1) this.log(`${shortName(r.ath)} wins in ${fmtTime(r.time)}.`, 'win', r);
    else if (r.isPlayer) this.log(`You cross the line ${ordinal(r.place)} in ${fmtTime(r.time)}.`, 'player', r);
  }

  // --- broadcast commentary ---------------------------------------------
  commentary() {
    const L = this.order.find((r) => !r.done) || null;
    const first = this.finishers[0];
    if (!L || first) return;
    if (this.t > 20) {
      if (this.leaderId !== L.ath.id) {
        // only call a change that sticks, and never the same runner twice running (leaders flicker in a pack)
        if (this.leaderId && L.ath.id !== this._saidLead && this.t - (this._leadT || 0) > 6 && this.t - (this._saidT || -99) > 15) {
          this.log(`${shortName(L.ath)} takes the lead on ${this.track.sectionAt(L.s).name}.`, 'lead', L);
          this._saidLead = L.ath.id; this._saidT = this.t;
        }
        if (!this.leaderId) this._saidLead = L.ath.id;
        this.leaderId = L.ath.id; this._leadT = this.t;
      }
    }
    const sec = this.track.sectionAt(L.s);
    if (sec.start !== this.lastLeaderSection && L.s > 50) {
      this.lastLeaderSection = sec.start;
      if (sec.end - sec.start > 150) this.log(`Leaders into ${sec.name}.`, 'section');
    }
    if (L.s >= this.nextKm && this.nextKm < this.D) {
      const k = this.nextKm / 1000;
      const st = L.splits[k - 1];
      const prev = k > 1 ? L.splits[k - 2] : 0;
      if (st) this.log(`${k}K: ${shortName(L.ath)} leads in ${fmtTime(st, 0)} (${fmtTime(st - prev, 0)} split).`, 'split', L);
      // movers
      for (const r of this.runners) {
        const kp = r.kmPlace;
        if (kp.length >= 2 && kp[kp.length - 1] <= 12 && kp[kp.length - 2] - kp[kp.length - 1] >= 6)
          this.log(`${shortName(r.ath)} is on the move: up ${kp[kp.length - 2] - kp[kp.length - 1]} places to ${ordinal(kp[kp.length - 1])}.`, 'move', r);
      }
      const P = this.player;
      if (P && !P.done && P.splits[k - 1]) {
        const gap = P.splits[k - 1] - st;
        this.log(`You: ${ordinal(P.curPlace)} at ${k}K, ${gap < 0.5 ? 'with the leaders' : '+' + gap.toFixed(1) + 's'}.`, 'player', P);
      }
      this.nextKm += 1000;
    }
    for (let i = 0; i < Math.min(8, this.order.length); i++) {
      const r = this.order[i];
      if (r.bonk && !r.bonkLogged && r.s > 600 && this.D - r.s > 800 && !r.done) { r.bonkLogged = true; this.log(`${shortName(r.ath)} is paying for the early pace.`, 'bonk', r); }
    }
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
