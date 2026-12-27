// A competition: who has done what, who is next, what it takes to move up. Nothing drawn. The same for the long jump and the discus
// (three each, then three more for the best eight), and by heights for the high jump.
import * as R from './rules.js';

export class Series {
  constructor(ev, people, rnd) { this.ev = ev; this.rnd = rnd; this.people = people.map((p) => ({ ...p, tries: [], best: 0 })); this.me = this.people.find((p) => p.you); this.round = 0; this.order = [...this.people].sort(() => rnd() - 0.5); this.next = 0; }
  get final() { return this.round >= 3; }
  /** best mark, then the second best, and so on */
  table() { const key = (p) => p.tries.map((t) => t.mark).sort((a, b) => b - a); return [...this.people].sort((a, b) => { const A = key(a), B = key(b); for (let i = 0; i < 6; i++) { const d = (B[i] ?? 0) - (A[i] ?? 0); if (Math.abs(d) > 1e-9) return d; } return 0; }); }
  place(p = this.me) { return this.table().indexOf(p) + 1; }
  /** who goes now; null at the end */
  up() {
    if (this.next >= this.order.length) { this.round++; this.next = 0; if (this.round === 3) this.order = this.table().slice(0, 8).reverse(); else if (this.round > 3) this.order = this.table().filter((p) => this.order.includes(p)).reverse(); }
    return this.round >= 6 ? null : this.order[this.next];
  }
  put(r) { const p = this.order[this.next++]; p.tries.push(r); if (r.mark > p.best) { p.best = r.mark; p.dir = r.dir; return true; } return false; }
  /** somebody else's attempt */
  auto(p) { const T = this.table(), i = T.indexOf(p), goal = i < 3 ? 0 : this.final ? 2 : 7, push = R.rivalPush({ best: p.best, round: this.round, need: T[Math.min(goal, T.length - 1)]?.best ?? 0, M: p.M }, this.rnd), r = R.auto(this.ev, p.M, push, this.rnd); return { ...r, push, better: this.put(r) }; }
}

export class Heights {
  constructor(people, bars, rnd) { this.rnd = rnd; this.bars = bars; this.i = 0; this.go = 0; this.people = people.map((p) => ({ ...p, best: 0, log: {}, miss: 0, all: 0, out: false, from: p.you ? 0 : bars.find((b) => b >= p.M * (0.9 + rnd() * 0.05)) ?? bars[0] })); this.me = this.people.find((p) => p.you); this.order = [...this.people].sort(() => rnd() - 0.5); this.next = 0; }
  get bar() { return this.bars[this.i]; }
  marks(p, b = this.bar) { return p.log[b] ?? ''; }
  /** the highest cleared; then the fewest misses at it; then the fewest up to it */
  key(p) { const at = p.best ? (this.marks(p, p.best).match(/x/g) ?? []).length : 9; let all = 0; for (const b in p.log) if (+b <= p.best) all += (p.log[b].match(/x/g) ?? []).length; return [-p.best, at, all]; }
  cmp(a, b) { const A = this.key(a), B = this.key(b); return A[0] - B[0] || A[1] - B[1] || A[2] - B[2]; }
  table() { return [...this.people].sort((a, b) => this.cmp(a, b)); }
  /** the same place for the same record */
  place(p = this.me) { return 1 + this.people.filter((q) => this.cmp(q, p) < 0).length; }
  due(p) { const m = this.marks(p); return !p.out && !/[o-]/.test(m) && m.length <= this.go; }
  up() {
    for (;;) {
      while (this.next < this.order.length) { const p = this.order[this.next]; if (this.due(p)) { if (!p.you && this.bar < p.from) { p.log[this.bar] = '-'; } else return p; } this.next++; }
      this.next = 0; this.go++; if (this.go < 3 && this.order.some((p) => this.due(p))) continue;
      this.go = 0; this.i++; if (this.i >= this.bars.length || this.order.every((p) => p.out)) return null;
    }
  }
  put(r) { const p = this.order[this.next++]; p.log[this.bar] = this.marks(p) + (r.clear ? 'o' : 'x'); if (r.clear) { p.best = this.bar; p.miss = 0; } else { p.miss++; p.all++; if (p.miss >= 3) p.out = true; } return r.clear; }
  pass() { const p = this.order[this.next++]; p.log[this.bar] = this.marks(p) + '-'; }
  auto(p) { const push = this.bar > p.M * 0.985 ? 3 : this.bar > p.M * 0.965 ? 2 : 1, r = R.auto('high', p.M, push, this.rnd, this.bar); return { ...r, push, better: this.put(r) }; }
}
