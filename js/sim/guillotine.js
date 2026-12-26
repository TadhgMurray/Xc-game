// A guillotine race: at each cut the last runners are out, until a few race for the win. The same race engine
// (race.js) with the cuts laid over it, and four habits its runners have only here: they sprint for a cut when it's
// in reach, ease when they're safely in, move up before a narrow stretch, and know when it's hopeless. What a sprint
// costs is what it always costs. An ordinary race is a Race and never comes near this file.
//
// Everyone runs to the line of the cut and is counted over it, by the chest, timed finer than the clock. The first
// `keep` over go on; whoever comes after is out there and then, placed in the order they crossed.

import { Race } from './race.js';
import { shortName } from './athlete.js';
import { onStretch } from './commentary.js';
import { isSteeple } from '../data/events.js';
import { clamp, ordinal } from '../util.js';

/** @typedef {import('./types.js').Runner} Runner */
/** @typedef {'gentle' | 'standard' | 'brutal'} CutRule */
/**
 * keep: how many go on; from: how many come to it; s: where, in meters; narrow: where a narrow stretch before it
 * begins (0: there's none); name: the ground it's on; over: how many are over it; last: the last to go on, at lastT
 * @typedef {{ k: number, keep: number, from: number, s: number, narrow: number, name: string, laps: number, over: number, last: Runner | null, lastT: number }} Cut
 */
/** out at a cut: which one, when, and how long (s) after the last to go on @typedef {{ cut: Cut, t: number, gap: number }} Out */
/** @typedef {import('./race.js').RaceConfig & { cuts: CutRule }} CutConfig */

/** the share that goes on, and how many race for the win: in a full field, and in one of ten or fewer (by: how many a small field loses at a time)
 * @type {Record<CutRule, { label: string, part: number, left: number, few: number, by: number, mid: number, says: string }>} */
export const RULES = {
  gentle: { label: 'Gentle', part: 0.75, left: 8, few: 5, by: 1, mid: 2, says: 'last quarter' },
  standard: { label: 'Standard', part: 0.67, left: 5, few: 3, by: 1, mid: 2, says: 'last third' },
  brutal: { label: 'Brutal', part: 0.5, left: 3, few: 2, by: 2, mid: 3, says: 'last half' },
};
/** @param {unknown} x @returns {CutRule | null} */
export const cutRule = (x) => (x === 'gentle' || x === 'standard' || x === 'brutal' ? x : null);
/** the fewest that can race this way */
export const LEAST = 4;

/** How many go on from each cut. @param {number} n starters @param {CutRule} rule @param {number} [most] the most cuts there's room for @returns {number[]} */
export function cutSizes(n, rule, most = 99) {
  for (let more = 0; ; more++) { const k = sizes(n, rule, more); if (k.length <= most || more > n) return k; }
}
/** @param {number} n @param {CutRule} rule @param {number} more out at each than the rule says, where there's no room for its cuts @returns {number[]} */
function sizes(n, rule, more) {
  const R = RULES[rule], few = n <= 10, left = Math.min(few ? R.few : R.left, Math.max(2, n - 2)), out = [];
  // (a third of a small field is too few to share the danger: those go by ones and twos)
  const by = n < 20 ? Math.max(few ? R.by : R.mid, Math.ceil((n - left) / 8)) + more : 0;
  for (let k = n; k > left;) {
    k = Math.max(left, by ? k - by : Math.min(k - 1, Math.round(k * R.part)) - more);
    out.push(k);
  }
  return out;
}
/** the rules in a line: "7 cuts, the last third out at each. 5 race for the win." @param {number} n @param {CutRule} rule @param {number} [most] */
export function rulesText(n, rule, most) {
  const k = cutSizes(n, rule, most), out = n - k[0];
  const who = n < 20 ? `${out === 1 ? 'one runner' : `${out} runners`} out at each` : `the ${RULES[rule].says} out at each`;
  return `${k.length} cut${k.length === 1 ? '' : 's'}, ${who}. ${k[k.length - 1]} race for the win.`;
}

/** no gate this near (m) hay, water or a bridge, or where the course is under ROOM wide, if it can move this far (m) to miss it */
const CLEAR = 25, ROOM = 6, SHIFT = 100;
/** a narrow stretch is under this (m) wide; looked for this far back from a cut */
const TIGHT = 4.6, BACK = 400;

/** On a track the cuts are at the line as a lap ends, a lap or so (at least 300 m) apart, the last with one to go: how far apart. @param {{ lap: number }} course */
const apart = ({ lap }) => lap * Math.max(1, Math.round(400 / lap));
/** how early the first can be, as a part of the race: on a track of few laps sooner */
const FIRST = 0.24, SOONEST = 0.15;
/** The most cuts a race has room for: on the track the laps decide, and one under 3000 m or with barriers has none.
 * @param {{ track?: unknown, lap: number }} course @param {number} D */
export function roomFor(course, D) {
  if (!course.track) return 99;
  return D < 3000 || isSteeple(D) ? 0 : Math.floor((D * (1 - SOONEST)) / apart(course));
}
/** where a cut is, for a sentence: "on Back Hills", "with 3 laps to go" @param {Cut} c */
export const whereCut = (c) => (c.laps ? `with ${c.name}` : onStretch(c.name));

/** @param {Race} race @param {number[]} keep @returns {Cut[]} */
function lapCuts({ D, course, runners }, keep) {
  const u = apart(course), m = keep.length, step = Math.max(1, m > 1 ? Math.floor((Math.floor((D * (1 - FIRST)) / u) - 1) / (m - 1)) : 1);
  return keep.map((k, i) => {
    const back = u * (1 + step * (m - 1 - i)), laps = Math.round(back / course.lap);
    return { k: i + 1, keep: k, from: i ? keep[i - 1] : runners.length, s: D - back, narrow: 0, name: `${laps} lap${laps === 1 ? '' : 's'} to go`, laps, over: 0, last: null, lastT: 0 };
  });
}

/** Where the cuts fall: the first about a quarter in, the last with some 800 m to go, the rest evenly between.
 * @param {Race} race @param {CutRule} rule @returns {Cut[]} */
export function placeCuts(race, rule) {
  const { D, track } = race, n = race.runners.length, keep = cutSizes(n, rule, roomFor(race.course, D)), m = keep.length;
  if (race.course.track) return lapCuts(race, keep);
  const a = FIRST * D, b = D - Math.min(800, 0.16 * D), step = m > 1 ? (b - a) / (m - 1) : 0, most = Math.min(SHIFT, m > 1 ? step / 4 : SHIFT);
  return keep.map((k, i) => {
    const s = clearSpot(race, m > 1 ? a + step * i : (a + b) / 2, most);
    return { k: i + 1, keep: k, from: i ? keep[i - 1] : n, s, narrow: narrowBefore(race, s), name: track.sectionAt(s).name, laps: 0, over: 0, last: null, lastT: 0 };
  });
}
/** @param {Race} race @param {number} at @param {number} most */
function clearSpot({ track }, at, most) {
  const s0 = Math.round(at / 5) * 5;
  let best = s0, width = 0;
  for (let d = 0; d <= most; d += 5) {
    for (const s of d ? [s0 - d, s0 + d] : [s0]) {
      if (track.features.some((f) => Math.abs(f.at - s) < CLEAR)) continue;
      const w = Math.min(track.widthAt(s - 15), track.widthAt(s), track.widthAt(s + 10));
      if (w >= ROOM) return s;
      if (w > width) { width = w; best = s; }
    }
  }
  return best;
}
/** @param {Race} race @param {number} s */
function narrowBefore({ track }, s) {
  let at = 0;
  for (let x = s - 20; x > Math.max(20, s - BACK); x -= 5) if (track.widthAt(x) < TIGHT && track.widthAt(x - 20) >= TIGHT + 1) at = x;
  return at;
}

/** how far out (m) a runner goes for a cut, by how they race: the cautious sooner @type {Record<string, number>} */
const GO_AT = { front: 240, even: 230, pack: 200, kick: 160 };
/** in reach of the line of the cut from behind (m), in a big field and once a dozen or so are left; and how little in hand (m)
 * is pressed: more, and they leave it. (With all within REACH of it sprinting, either side, the pack strung out and the cuts were
 * settled early: a crowd of 5 within 5 m of the last to go on, where this has 20.) */
const REACH = 14, FAR = 40, DOZEN = 12, PRESSED = 2;
/** how many the path holds in 2 m, for each meter of its width, and the most of the width that counts (an open field soon comes down to a path) */
const HOLDS = 2.2, WIDE = 9;
/** all out this near (m) to the cut, this near level */
const LAST = 40, LEVEL = 2;
/** a dozen or fewer going on, all race long: with more than EASY m in hand they ease, by up to IDLE, so a small field stays together
 * to the cut (in a dual meet the gap at a cut came down from 2.5 s to 1.3 s) */
const EASY = 10, IDLE = 0.05, OVER = 400;
/** how much harder a sprint for a cut is, easing when safe, beaten, and running in once the cut has gone */
const SPRINT = 1.12, SAFE = 0.985, BEATEN = 0.98, GONE = 0.9;

export class CutRace extends Race {
  /** @param {CutConfig} cfg */
  constructor(cfg) {
    super(cfg);
    this.rule = cfg.cuts;
    this._cuts = placeCuts(this, cfg.cuts);
    /** @type {Runner[]} out at a cut, in the order they went */ this.outs = [];
    /** @type {Uint8Array} each runner's next cut */ this.at = new Uint8Array(this.runners.length);
    /** @type {{ r: Runner, t: number }[]} over a cut in this step */ this.crossed = [];
    this.log(rulesText(this.runners.length, cfg.cuts, roomFor(this.course, this.D)), 'info');
  }
  get cuts() { return this._cuts; }
  /** The next cut for a runner, or null after the last. @param {Runner} r */
  nextCut(r) { return r.done ? null : this._cuts[this.at[r.idx]] ?? null; }
  /** how many are in it still, as this runner sees it: those who came through their last cut @param {Runner} r */
  fieldOf(r) { const c = r.out?.cut ?? this._cuts[this.at[r.idx]]; return c ? c.from : this._cuts[this._cuts.length - 1].keep; }
  /** meters in hand over the first one out (in), or behind the last one in (minus) @param {Runner} r @param {Cut} c */
  margin(r, c) {
    const p = r.curPlace, o = this.order;
    if (p > c.keep) return r.s - o[c.keep - 1].s;
    const q = o[c.keep];
    return q ? r.s - q.s : 99;
  }

  /** @param {number} dt */
  step(dt) {
    if (this.done) return;
    super.step(dt);
    if (this.crossed.length) this.count();
    if (this.finishers.length + this.outs.length === this.runners.length) { this.done = true; this.onDone?.(); }
  }
  /** The line of a cut comes before the finish. @param {Runner} r */
  nextLine(r) { return this._cuts[this.at[r.idx]]?.s ?? this.D; }
  /** @param {Runner} r @param {number} a0 @param {number} v @param {number} dt */
  finishLine(r, a0, v, dt) {
    const c = this._cuts[this.at[r.idx]];
    if (!c) { super.finishLine(r, a0, v, dt); return; }
    const a1 = r.s + r.lean;
    this.crossed.push({ r, t: this.t + clamp((c.s - a0) / Math.max(0.01, a1 - a0), 0, 1) * dt });
  }
  /** Those over a cut in this step, in the order their chests crossed: through, or out. */
  count() {
    const X = this.crossed.sort((a, b) => a.t - b.t || a.r.idx - b.r.idx);
    for (const { r, t } of X) {
      const c = this._cuts[this.at[r.idx]];
      c.over++;
      // (level with the last to go on: both do, and the next cut takes one more)
      if (c.over <= c.keep || t === c.lastT) { this.at[r.idx]++; this.through(r, c, t); }
      else this.goOut(r, c, t);
    }
    this.crossed.length = 0;
  }
  /** @param {Runner} r @param {Cut} c @param {number} t */
  through(r, c, t) {
    if (r.isPlayer) this.log(`You're through the ${nth(c.k)} cut, ${ordinal(c.over)} of ${c.keep}.`, 'player', r);
    if (c.over < c.keep) return;
    if (c.over === c.keep) this.log(`Cut ${c.k}, ${c.name}: ${c.from - c.keep} out. ${shortName(r.ath)} is the last to go on.`, 'split', r);
    c.last = r; c.lastT = t;
  }
  /** Out: off to the side, with a place and no time. @param {Runner} r @param {Cut} c @param {number} t */
  goOut(r, c, t) {
    r.done = true; r.place = c.over; r.moment = null; r.cover = null;
    r.out = { cut: c, t, gap: t - c.lastT };
    if (r.tally) r.tally.wEnd = r.w / r.ph.dprime;
    const w = this.track.widthAt(c.s); // (to the nearer side, out of the way of the rest)
    r.lt = r.l < w / 2 ? -0.6 - r.laneBias * 1.4 : w + 0.6 + r.laneBias * 1.4;
    this.outs.push(r);
    if (r.isPlayer) this.log(`You're out at the ${nth(c.k)} cut, ${ordinal(r.place)}.`, 'player', r);
  }

  /** @param {Runner} r @param {number} dRem */
  cruise(r, dRem) {
    const tgt = super.cruise(r, dRem), c = this._cuts[this.at[r.idx]];
    return c ? this.forTheCut(r, c, tgt) : tgt;
  }
  /** On auto pace too the cuts are raced for: with a little kept back the player went out ten places sooner, and it never blew up
   * here. @param {Runner} _r @param {number} tgt */
  withinMeans(_r, tgt) { return tgt; }
  /** no room to go: the path in the 2 m ahead has all it holds. (Without this the first cut had 53 in 2 m of path, a ball of
   * them, where an ordinary race has 21; with it 22, and the cuts are closer.) @param {Runner} r */
  full(r) {
    const q = this.order[r.curPlace - 1 - Math.max(4, Math.round(Math.min(WIDE, this.track.widthAt(r.s)) * HOLDS))];
    return !!q && q.s - r.s < 2;
  }
  /** The habits. @param {Runner} r @param {Cut} c @param {number} tgt @returns {number} */
  forTheCut(r, c, tgt) {
    if (c.over >= c.keep) return Math.min(tgt, r.ph.cs * GONE); // it's gone: in to the line
    const m = this.margin(r, c);
    if (c.keep <= DOZEN && m > EASY) return tgt * (1 - Math.min(IDLE, (m - EASY) / OVER));
    const near = c.s - r.s, early = GO_AT[r.tactic] ?? 250;
    // (single file before the cut: the cautious are up before it, the bold only just)
    const go = c.narrow > r.s ? Math.max(early, c.s - c.narrow + early * 0.3) : early;
    if (near > go) return tgt;
    const w = r.w / r.ph.dprime;
    if (m > PRESSED) return m > REACH && r.curPlace < c.keep * 0.65 ? tgt * SAFE : tgt;
    if (-m > (c.keep > DOZEN ? REACH : FAR)) return tgt * BEATEN;
    if (this.full(r)) return tgt;
    if (near < LAST && -m < LEVEL && w > 0.2) return r.ph.vmax;
    return w > 0.12 ? tgt * SPRINT : tgt;
  }

  /** a cut has gone without them, and they are on their way to its line @param {Runner} r */
  beaten(r) { const c = this.nextCut(r); return !r.done && !!c && c.over >= c.keep; }
  /** (a runner a cut has gone without comes behind those already out at it) */
  standings() {
    const at = (/** @type {Runner} */ r) => (r.out ? r.place : r.curPlace), live = this.order.filter((r) => !r.done);
    return this.finishers.filter((f) => f.place).sort((a, b) => a.place - b.place)
      .concat(live.filter((r) => !this.beaten(r)), [...live.filter((r) => this.beaten(r)), ...this.outs].sort((a, b) => at(a) - at(b)));
  }
  results() {
    return [...super.results().map((x) => x.r), ...[...this.outs].sort((a, b) => a.place - b.place)].map((r, i) => ({ place: i + 1, r }));
  }
  /** Individuals only. */
  teamScores() { return []; }
}
const NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
/** @param {number} n */
export const nth = (n) => NTH[n] ?? ordinal(n);
