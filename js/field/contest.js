// A competition: who has done what, who is next, what it takes to move up. Nothing drawn. By distance (three each, then three more for the
// best of them), by height (three misses and out), and the multis, which are made of both and of runs.
import { FIELD, goodPart, isField, markFor, MULTI, pointsFor } from './base.js';
import * as R from './rules.js';

/** @typedef {import('./base.js').FieldKey} FieldKey */
/** @typedef {import('./base.js').PartKey} PartKey */
/** @typedef {import('./base.js').Sex} Sex */
/** @typedef {import('./base.js').Tier} Tier */
/** @typedef {R.Result} Result */
/** @typedef {{ name: string, M: number, you?: boolean, team?: string, id?: string, tired?: number }} Person M: a good mark for them */
/** @typedef {Person & { tries: Result[], best: number, dir: number }} Thrower */
/** @typedef {Person & { best: number, log: Record<string, string>, miss: number, out: boolean, from: number, stopped?: boolean }} Leaper log: by height, 'xxo' */
/** @typedef {{ place: number, name: string, you: boolean, mark: number, wind?: number, tries?: { k: 'o' | 'x' | '-', mark?: number, wind?: number }[], heights?: [number, string][] }} Row marks in whole millimeters */

const mm = (/** @type {number} */ m) => Math.round(m * 1000);
/** @template T @param {T[]} L @param {R.Rnd} rnd @returns {T[]} */
export function shuffled(L, rnd) { const o = L.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

/** the jumps and throws measured by distance */
export class Series {
  /** @param {FieldKey} ev @param {Person[]} people @param {R.Rnd} rnd @param {{ cut?: number, tries?: number, wind?: number | null }} [o] cut: how many go on after three; tries: three and no final in a multi; wind: today's (null: none is measured) */
  constructor(ev, people, rnd, { cut = 8, tries = 6, wind = null } = {}) {
    this.ev = ev; this.rnd = rnd; this.cut = cut; this.tries = tries; this.day = wind;
    this.people = people.map((p) => /** @type {Thrower} */ ({ ...p, tries: [], best: 0, dir: 0 }));
    this.me = /** @type {Thrower} */ (this.people.find((p) => p.you) ?? this.people[0]);
    this.round = 0; this.order = shuffled(this.people, rnd); this.next = 0;
    /** the wind in the next attempt */ this.wind = 0; this.blow();
  }
  blow() { this.wind = this.day === null ? 0 : R.windOf(this.rnd, this.day); }
  get final() { return this.tries > 3 && this.round >= 3; }
  /** how many of yours are left before the cut, or the end */
  get left() { return (this.final || this.tries <= 3 ? this.tries : 3) - this.round; }
  /** best mark, then the second best, and so on @param {Thrower} a @param {Thrower} b */
  cmp(a, b) {
    const key = (/** @type {Thrower} */ p) => p.tries.map((t) => t.mark).sort((m, n) => n - m), A = key(a), B = key(b);
    for (let i = 0; i < 6; i++) { const d = (B[i] ?? 0) - (A[i] ?? 0); if (Math.abs(d) > 1e-9) return d; } return 0;
  }
  table() { return [...this.people].sort((a, b) => this.cmp(a, b)); }
  place(p = this.me) { return this.table().indexOf(p) + 1; }
  /** who goes now; null at the end */
  up() {
    if (this.next >= this.order.length) {
      this.round++; this.next = 0;
      if (this.round >= 3 && this.tries > 3) { const on = this.round === 3 ? this.table().slice(0, this.cut) : this.table().filter((p) => this.order.includes(p)); this.order = on.reverse(); }
    }
    return this.round >= this.tries ? null : this.order[this.next];
  }
  /** what the one who is up did; whether it's their best @param {Result} r */
  put(r) { const p = this.order[this.next++]; p.tries.push(r); this.blow(); if (r.mark <= p.best) return false; p.best = r.mark; p.dir = r.dir ?? 0; return true; }
  /** how hard somebody ought to go now @param {Thrower} p */
  pushFor(p) { const T = this.table(), i = T.indexOf(p); let goal = 0; if (i >= 3) goal = this.final ? 2 : this.cut - 1; return R.pushFor({ best: p.best, round: this.round, need: T[Math.min(goal, T.length - 1)]?.best ?? 0, M: p.M }, this.rnd); }
  /** an attempt nobody plays @param {Thrower} p */
  auto(p) { const push = this.pushFor(p), r = R.auto(this.ev, { M: p.M, push, wind: this.wind, tired: p.tired }, this.rnd); return { ...r, push, better: this.put(r) }; }
  /** @returns {Row[]} */
  rows() {
    return this.table().map((p, i) => ({ place: p.best ? i + 1 : 0, name: p.name, you: !!p.you, mark: mm(p.best), ...(this.day === null || !p.best ? {} : { wind: p.tries.find((t) => t.mark === p.best)?.wind }),
      tries: p.tries.map((t) => (t.foul ? { k: 'x' } : { k: 'o', mark: mm(t.mark), ...(this.day === null ? {} : { wind: t.wind }) })) }));
  }
}

/** the bars, for people who clear about this: far apart at first, then closer as it gets hard @param {'high' | 'vault'} ev @param {number} M @param {number} [down] how far below it starts, a share */
export function barsFor(ev, M, down = 0.885) {
  const [big, mid, small] = ev === 'vault' ? [0.2, 0.1, 0.05] : [0.05, 0.03, 0.02], out = []; let h = Math.round((M * (ev === 'vault' ? down - 0.05 : down)) * 20) / 20;
  while (h < M * 1.12) { out.push(Math.round(h * 100) / 100); if (h < M * 0.93) h += big; else h += h < M * 0.985 ? mid : small; }
  return out;
}

/** the high jump and the vault */
export class Heights {
  /** @param {'high' | 'vault'} ev @param {Person[]} people @param {number[]} bars @param {R.Rnd} rnd */
  constructor(ev, people, bars, rnd) {
    this.ev = ev; this.rnd = rnd; this.bars = bars; this.i = 0; this.go = 0; this.next = 0;
    this.people = people.map((p) => /** @type {Leaper} */ ({ ...p, best: 0, log: {}, miss: 0, out: false, from: p.you ? 0 : bars.find((b) => b >= p.M * (0.9 + rnd() * 0.05)) ?? bars[0] }));
    this.me = /** @type {Leaper} */ (this.people.find((p) => p.you) ?? this.people[0]); this.order = shuffled(this.people, rnd);
  }
  get bar() { return this.bars[Math.min(this.i, this.bars.length - 1)]; }
  /** @param {Leaper} p */
  marks(p, b = this.bar) { return p.log[b] ?? ''; }
  /** the highest cleared; then the fewest misses at it; then the fewest up to it @param {Leaper} p */
  key(p) { const n = (/** @type {number | string} */ b) => (p.log[b]?.match(/x/g) ?? []).length; let all = 0; for (const b in p.log) if (+b <= p.best) all += n(b); return [-p.best, p.best ? n(p.best) : 9, all]; }
  /** @param {Leaper} a @param {Leaper} b */
  cmp(a, b) { const A = this.key(a), B = this.key(b); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2]; }
  table() { return [...this.people].sort((a, b) => this.cmp(a, b)); }
  /** the same place for the same record @param {Leaper} p */
  place(p = this.me) { return 1 + this.people.filter((q) => this.cmp(q, p) < 0).length; }
  /** @param {Leaper} p */
  due(p) { const m = this.marks(p); return !p.out && !/[o-]/.test(m) && m.length <= this.go; }
  up() {
    for (;;) {
      while (this.next < this.order.length) { const p = this.order[this.next]; if (this.due(p)) { if (p.you || this.bar >= p.from) return p; p.log[this.bar] = '-'; } this.next++; }
      this.next = 0; this.go++; if (this.go < 3 && this.order.some((p) => this.due(p))) continue;
      this.go = 0; this.i++; if (this.i >= this.bars.length || this.order.every((p) => p.out)) return null;
    }
  }
  /** @param {Result} r */
  put(r) { const p = this.order[this.next++]; p.log[this.bar] = this.marks(p) + (r.clear ? 'o' : 'x'); if (r.clear) { p.best = this.bar; p.miss = 0; } else { p.miss++; if (p.miss >= 3) p.out = true; } return !!r.clear; }
  pass() { const p = this.order[this.next++]; p.log[this.bar] = `${this.marks(p)}-`; }
  /** you have had enough */
  stop() { this.me.out = this.me.stopped = true; }
  /** @param {Leaper} p */
  pushFor(p) { return R.pushAt(this.bar, p.M); }
  /** @param {Leaper} p */
  auto(p) { const push = this.pushFor(p), r = R.auto(this.ev, { M: p.M, push, bar: this.bar, tired: p.tired }, this.rnd); return { ...r, push, better: this.put(r) }; }
  /** @returns {Row[]} */
  rows() { return this.table().map((p) => ({ place: p.best ? this.place(p) : 0, name: p.name, you: !!p.you, mark: mm(p.best), heights: Object.entries(p.log).sort((a, b) => +a[0] - +b[0]).map(([b, m]) => [mm(+b), m]) })); }
}

/** how much more tired each event of a multi leaves them (0 to 1 over a day), and what a night gives back */
const DAY = 0.7, NIGHT = 0.6;
/** @typedef {{ name: string, you: boolean, good: Partial<Record<PartKey, number>>, team?: string }} Allrounder good: a good mark or time for them in each */
/** @typedef {{ key: PartKey, v: number, pts: number, wind?: number }} Part */
/** @typedef {Allrounder & { parts: Part[], pts: number }} Entrant */

/** a decathlon, or one of the shorter ones */
export class Multi {
  /** @param {string} id @param {Allrounder[]} people @param {R.Rnd} rnd */
  constructor(id, people, rnd) {
    this.id = id; this.info = MULTI[id]; this.rnd = rnd; this.i = 0; this.people = people.map((p) => /** @type {Entrant} */ ({ ...p, parts: [], pts: 0 }));
    this.me = /** @type {Entrant} */ (this.people.find((p) => p.you) ?? this.people[0]);
  }
  /** the event now; null when they're done @returns {PartKey | null} */
  get key() { return this.info.parts[this.i] ?? null; }
  /** how tired everybody is by now, 0 to 1 */
  get tired() { const { parts, day2 } = this.info, n = parts.length, d = day2 || n, i = this.i; return i < d ? (DAY * i) / d : DAY * (1 - NIGHT) + (DAY * (i - d)) / (n - d); }
  table() { return [...this.people].sort((a, b) => b.pts - a.pts); }
  place(p = this.me) { return this.table().indexOf(p) + 1; }
  /** a good mark (or time) for them in an event, as tired as they are @param {Entrant} p @param {PartKey} k */
  good(p, k) { const g = p.good[k] ?? 0; return isField(k) ? g * (1 - 0.018 * this.tired) : g * (1 + 0.012 * this.tired); }
  /** the people for the event now */
  entries() { const k = /** @type {PartKey} */ (this.key); return this.people.map((p) => ({ name: p.name, you: p.you, M: this.good(p, k), tired: this.tired })); }
  /** the event now as a competition @param {number | null} wind */
  contest(wind) {
    const k = /** @type {FieldKey} */ (this.key), E = this.entries(); if (FIELD[k].kind !== 'height') return new Series(k, E, this.rnd, { tries: 3, wind });
    const h = /** @type {'high' | 'vault'} */ (k); return new Heights(h, E, barsFor(h, E.reduce((s, p) => s + p.M, 0) / E.length, 0.86), this.rnd);
  }
  /** a run nobody watches: a time each @returns {number[]} */
  times() { const k = /** @type {PartKey} */ (this.key); return this.people.map((p) => Math.round(this.good(p, k) * (1 + R.bell(this.rnd) * 0.006 + 0.002) * 100) / 100); }
  /** the event is done @param {(p: Entrant, i: number) => { v: number, wind?: number }} of what each of them did */
  score(of) {
    const k = /** @type {PartKey} */ (this.key); this.people.forEach((p, i) => { const { v, wind } = of(p, i), pts = pointsFor(k, this.info.sex, v); p.parts.push({ key: k, v, pts, ...(wind === undefined ? {} : { wind }) }); p.pts += pts; }); this.i++;
  }
  /** what a competition's marks come to @param {Series | Heights} C */
  take(C) { const by = new Map(C.rows().map((r) => [r.name, r])); this.score((p) => { const r = by.get(p.name); return { v: (r?.mark ?? 0) / 1000, wind: r?.wind }; }); }
  /** who to look at (the one ahead of you; behind you if you lead), how far off they are, and the mark you need next to be past them, or not to be passed */
  need() {
    const k = this.key, T = this.table(), i = T.indexOf(this.me), them = T[i ? i - 1 : 1], gap = them ? them.pts - this.me.pts : 0; if (!k || !them) return null;
    const sex = this.info.sex, theirs = pointsFor(k, sex, this.good(them, k)), pts = theirs + gap + (i ? 1 : 0);
    return { them, gap, mark: pts > 0 ? markFor(k, sex, pts) : 0, theirs: this.good(them, k), mine: this.good(this.me, k) };
  }
  rows() { return this.table().map((p, i) => ({ place: i + 1, name: p.name, you: p.you, mark: p.pts, parts: p.parts.map((q) => ({ key: q.key, ...(isField(q.key) ? { mark: mm(q.v) } : { time: q.v }), pts: q.pts, ...(q.wind === undefined ? {} : { wind: q.wind }) })) })); }
}

/** how far apart people are, by event @type {Record<FieldKey, number>} */
const WIDE = { long: 0.75, triple: 0.75, high: 0.5, vault: 0.7, shot: 0.9, discus: 1, hammer: 1, weight: 1, javelin: 1.1 };
const GAPS = [0.028, 0.016, 0.008, 0, -0.008, -0.018, -0.028, -0.04, -0.052, -0.066, -0.08, -0.095, -0.11, -0.12, -0.13];
/** somebody's good mark: k the how-manieth best of a field that good @param {FieldKey} ev @param {number} M @param {number} k @param {R.Rnd} rnd */
export const rivalMark = (ev, M, k, rnd) => M * (1 + ((GAPS[k] ?? -0.14) + (rnd() - 0.5) * 0.012) * WIDE[ev]);
/** and somebody's good marks in all of a multi: about as good overall, better at some and worse at others
 * @param {string} id @param {{ sex: Sex, tier: Tier, f: number, up: number }} o up: how much better than that field, a share @param {R.Rnd} rnd @returns {Partial<Record<PartKey, number>>} */
export function rounder(id, { sex, tier, f, up }, rnd) {
  /** @type {Partial<Record<PartKey, number>>} */ const good = {};
  for (const k of MULTI[id].parts) { const field = isField(k), wide = field ? 0.03 : 0.013, d = up * (field ? 1 : 0.4) + R.bell(rnd) * wide; good[k] = goodPart(k, sex, tier, f) * (field ? 1 + d : 1 - d); }
  return good;
}
