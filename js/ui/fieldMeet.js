// A jump, a throw or a multi played through: whose go it is, the card between them, the others going by, and the parts of a multi one after another.
import { esc, RNG, hashStr } from '../util.js';
import { evShort, EVENTS, isField } from '../data/events.js';
import { isSprint } from '../data/sprints.js';
import { markOf, windText } from '../data/marks.js';
import { FieldEvent, multiResult, partsOf, quickPart, setupRules } from '../sim/meetEvent.js';
import { divOf } from '../sim/eventRatings.js';
import { points } from '../sim/eventPoints.js';
import * as R from '../field/rules.js';
import { keyOf, PLAY, say } from '../field/base.js';
import * as M from '../game/fieldMeet.js';
import { sound } from '../audio.js';
import { FieldPlay, keepPush, pushKept } from './fieldPlay.js';

/** everybody but you @param {M.Meet} m */
const othersIn = (m) => /** @type {import('../game/fieldMeet.js').Who[]} */ (m.setup.entrants.filter((_, i) => i !== m.me));
/** the runs of a multi, fetched when there are any to be run */
const runs = () => import('./fieldRuns.js');
/** can it be run, not only decided? @param {number} ev */
const runnable = (ev) => isSprint(ev) || ev === 800 || ev === 1000 || ev === 1500;

/** @typedef {import('./screenTypes.js').App} App */
/** @typedef {import('../game/fieldMeet.js').Meet} Meet */
/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('../sim/meetEvent.js').Setup} Setup */
/** @typedef {import('../field/act.js').Act} Act */
/** @typedef {import('../field/act.js').Result} Result */
/** @typedef {{ course: import('./screenTypes.js').Course, hour?: string }} Place */
/** how a try is gone about: how hard, which height, or the game's own choice of it @typedef {{ push: number, at: number } | 'try' | 'rest' | null} Choice */

/** how much each push is worth, and how long its moment lasts, in a few words */
const WHAT = { far: ['Slowest, and easiest to time. A little shorter.', 'A full mark if you time it.', 'Fastest, and hardest to time. The most there is.'], high: ['Slowest, and easiest to time. A little lower.', 'A full height if you time it.', 'Fastest, and hardest to time. The most there is.'] };
/** @param {M.Line[]} rows @param {number} [n] */
function board(rows, n = 8) {
  const me = rows.findIndex((r) => r.you), top = rows.slice(0, me >= n ? n - 1 : n); if (me >= n) top.push(rows[me]);
  return `<ol class="fld-board">${top.map((r) => `<li class="${r.you ? 'you' : ''}${r.cut ? ' cut' : ''}"><b>${r.place ?? '–'}</b><span>${esc(r.name)}</span><i>${r.log}</i><em>${r.mark}</em></li>`).join('')}</ol>`;
}
const wait = (/** @type {number} */ ms) => new Promise((f) => { setTimeout(f, ms); });

/** one jump or throw, for everybody in it */
class Competition {
  /** @param {FieldPlay} P @param {Meet} meet @param {Place} place @param {{ tired?: number, onSpent?: () => void }} o */
  constructor(P, meet, place, { tired = 0, onSpent = () => {} }) {
    this.P = P; this.meet = meet; this.place = place; this.tired = tired; this.onSpent = onSpent; this.F = new FieldEvent(meet.setup); this.key = /** @type {import('../field/base.js').FieldKey} */ (keyOf(meet.setup.ev)); this.tier = divOf(meet.setup.divKey).tier; this.high = this.F.vertical;
    this.play = PLAY[this.key]; this.push = pushKept(); /** the height you're waiting for */ this.from = 0; /** your last try and what it did, shown while the others go */ this.news = ''; this.jumpoff = false; /** the bar offered first */ this.first = 0; this.rnd = R.seeded(hashStr(`${meet.setup.seed}:tries`)); this.said = ''; this.warm = false; /** everything left is decided for you */ this.auto = false;
    const can = this.F.can[meet.me]; this.me = P.doer(meet.setup.entrants[meet.me], can.normal / 1000, tired);
  }
  /** @returns {import('../field/act.js').Try} */
  try1() {
    const { F, meet, high } = this, f = F.result(), first = f.rows[0], mine = f.rows.find((r) => r.i === meet.me), at = F.next(), wind = this.wind(at?.wind);
    /** @type {import('../field/act.js').Mark[]} */
    const marks = [];
    const mark = (/** @type {Row | undefined} */ r, /** @type {string} */ col) => { if (r?.mark && !high) marks.push({ v: r.mark / 1000, col, dir: ((r.i * 7) % 9) - 4, text: say(F.ev, r.mark, this.tier) }); }; if (first.i !== meet.me) mark(first, '#ffd23f'); mark(mine, '#ff6a4d');
    return { ev: this.key, me: this.me, push: this.push, form: R.formOf(this.key, this.rnd), noise: this.P.noise, marks, bar: (at?.height ?? 0) / 1000, wind, tier: this.tier };
  }
  /** the wind, m/s; a javelin has it too, though nobody writes it down @param {number | undefined} given */
  wind(given) { if (this.meet.setup.indoor || this.high) return 0; return given ?? (this.key === 'javelin' ? R.windOf(this.rnd, this.meet.setup.wind ?? 0) : 0); }
  /** through to the end; null: they left @returns {Promise<Finished | null>} */
  async run() {
    if (!await this.P.ready(this.key, { ...this.place, M: this.me.M })) return null; const { entrants } = this.meet.setup; if (!await this.P.settle(this.place, entrants[this.meet.me], othersIn(this.meet))) return null; if (!await this.practice()) return null;
    for (;;) {
      const more = await this.others(); if (this.P.gone) return null; if (!more) break; const at = this.F.next(); if (!at) break;
      if (this.auto || (this.high && !at.jumpoff && (at.height ?? 0) < this.from)) { if (this.auto) this.F.work(); else this.F.put('-'); continue; }
      const o = this.try1(); this.jumpoff = !!at.jumpoff; this.P.idle('up'); const c = await this.choose(o); this.news = ''; if (c === null || this.P.gone) return null; if (c === 'rest') { this.auto = true; continue; } if (c === 'try') { this.decided(); continue; }
      if (c.at > (at.height ?? 0)) { this.from = c.at; this.said = ''; continue; } this.go(await this.P.attempt({ ...o, push: c.push })); if (c.push === 2) this.onSpent();
    }
    return this.F.result();
  }
  /** your try, as it was played @param {Act | null} act */
  go(act) { if (!act?.result) return; const was = this.F.result(), r = act.result; this.F.put(this.outcome(r)); const now = this.F.result(); this.tell(`${headOf(r, this.F.ev, this.tier)} ${act.report()}`, was, now); }
  /** @param {Result} r @returns {import('../sim/meetEvent.js').Try | 'o' | 'x'} */
  outcome(r) { if (this.high) return r.clear ? 'o' : 'x'; if (r.foul) return { k: 'x' }; return { k: 'o', mark: Math.round(r.mark * 1000) }; }
  /** your try, decided */
  decided() { const was = this.F.result(), t = this.F.work(), o = t?.outcome; let text = ''; if (typeof o === 'string') text = { o: 'Clear.', x: 'Miss.', '-': 'Passed.', r: 'Retired.' }[o]; else if (o) text = o.k === 'o' ? `${say(this.F.ev, o.mark, this.tier)}.` : 'Foul.'; this.tell(text, was, this.F.result()); }
  /** @param {string} t @param {Finished} was @param {Finished} now */
  tell(t, was, now) { const more = this.high ? '' : M.moved(this.meet, was, now), out = this.high && !this.jumpoff && this.F.word(this.meet.me).endsWith('xxx') ? 'That’s three misses.' : ''; this.said = [t, out].filter(Boolean).join(' '); this.news = [this.said, more].filter(Boolean).join(' '); this.P.say(this.news); }
  /** goes that don't count, for as long as they want one. false: they left */
  async practice() {
    if (this.meet.setup.multi && this.practiced()) return true;
    for (let said = ''; ;) {
      const c = await this.card({ title: 'Warm-up', lines: [this.play.how, 'This one doesn’t count.'], said, act: said ? 'Again' : 'Try one', alt: ['start', 'Start the competition'], warm: true }); if (c === null) return false; if (c === 'start') { KNOWN.add(this.key); return true; }
      const o = this.try1(), act = await this.P.attempt({ ...o, bar: this.high ? this.warmBar() : 0, marks: [] }); if (!act?.result) return false; said = `${headOf(act.result, this.F.ev, this.tier)} ${act.report()}`; this.P.say(said); this.P.idle('back');
    }
  }
  /** a bar a little under their usual, at a height one would be put @returns {number} */
  warmBar() { const step = this.tier === 'hs' ? 0.0254 : 0.01; return Math.ceil(Math.round((this.me.M * 0.95) / step) * step * 1000 - 1e-6) / 1000; }
  practiced() { return KNOWN.has(this.key); }
  /** @param {import('../field/act.js').Try} o @returns {Promise<Choice>} */
  async choose(o) {
    const [head, more] = M.needOf(this.meet, this.F), lines = [more]; if (!this.high && o.wind && this.key !== 'shot') lines.push(windLine(o.wind, this.key)); if (this.tired >= 0.12) lines.push(M.tiredWord(this.tired));
    const heights = this.high && !this.F.next()?.jumpoff ? this.barsNow() : [], c = await this.card({ title: head, lines, said: this.said, act: this.play.act, alt: ['try', 'Decide it for me'], rest: true, heights }); if (c === 'try' || c === 'rest') return c; return typeof c === 'number' ? { push: this.push, at: c } : null;
  }
  /** the bars to pick from, the one to come in at first: the bar now, and near what you usually jump if you haven't come in yet */
  barsNow() { const all = M.heightsAhead(this.meet, this.F, 24), me = this.meet.me; if (this.F.heights[me].some(([, w]) => w && w !== '-')) { this.first = all[0]; return all.slice(0, 4); } this.first = M.comeIn(this.F, me, all); const k = all.indexOf(this.first); return k < 2 ? all.slice(0, 4) : [all[0], ...all.slice(k - 1, k + 2)]; }
  /** @param {{ title: string, lines: string[], said: string, act: string, alt: [string, string], rest?: boolean, warm?: boolean, heights?: number[] }} o @returns {Promise<string | number | null>} */
  card({ title, lines, said, act, alt, rest = false, warm = false, heights = [] }) {
    const { P, F, tier } = this, what = this.high ? WHAT.high : WHAT.far; let bar = heights.length ? this.first : 0; const label = () => (heights.length && bar > heights[0] ? `Wait for ${say(F.ev, bar, tier)}` : act), press = (/** @type {boolean} */ on) => `aria-pressed="${on}"`;
    const f = F.result(), rows = warm ? '' : board(M.tableOf(this.meet, f, { cut: M.cutOf(this.meet, F) }));
    return new Promise((ok) => {
      const shut = P.onLeave, done = (/** @type {string | number | null} */ v) => { P.onLeave = shut; ok(v); }; P.onLeave = () => { done(null); shut(); };
      P.show(`<div class="fld-l">${said ? `<p class="said">${esc(said)}</p>` : ''}<h2>${esc(whole(title))}</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}
        ${heights.length ? `<h3>Jump at</h3><div class="fld-seg" data-k="bar" role="group" aria-label="Height">${heights.map((h) => `<button data-bar="${h}" ${press(h === bar)}>${say(F.ev, h, tier)}</button>`).join('')}</div>` : ''}
        <h3>How hard?</h3><div class="fld-seg push" data-k="push" role="group" aria-label="How hard to push">${R.PUSH.map((n, i) => `<button data-push="${i}" ${press(i === this.push)}>${n}<i style="--win:${[100, 62, 38][i]}%"></i></button>`).join('')}</div><p class="what">${what[this.push]}</p>
        <div class="btn-row"><button class="btn go" data-go="1">${label()}</button><button class="btn dark" data-alt="${alt[0]}">${alt[1]}</button>${rest ? '<button class="btn dark" data-alt="rest">Decide the rest</button>' : ''}</div></div>${rows}`, (b) => {
        const d = b.dataset; if (d.push) { this.push = Number(d.push); keepPush(this.push); mark(b); const w = P.card.querySelector('.what'); if (w) w.textContent = what[this.push]; P.noise.wake(); P.noise.tick(); }
        else if (d.bar) { bar = Number(d.bar); mark(b); const g = P.card.querySelector('[data-go]'); if (g) g.textContent = label(); } else if (d.go) { sound.unlock(); P.noise.wake(); done(bar); } else if (d.alt) done(d.alt);
      });
    });
  }
  /** everybody else until it's your go: quickly, and a press goes straight past them. false: it's over */
  async others() {
    const { P, F, meet, high, tier } = this; let fast = this.auto, shown = false; P.skip = () => { fast = true; }; const title = (/** @type {{ round: number, height?: number }} */ at) => (high ? `At ${say(F.ev, at.height, tier)}` : `Round ${at.round}`);
    for (let at = F.next(); at; at = F.next()) {
      if (at.i === meet.me) { P.skip = null; return true; } P.idle('wait'); const was = F.result(), o = F.work()?.outcome, now = F.result(); if (fast || !o || o === '-' || P.gone) { if (P.gone) return false; continue; }
      const name = nameShort(meet, at.i), text = lineFor({ name, o, ev: F.ev, height: at.height, tier, out: F.done[at.i] }), a = was.rows.find((r) => r.i === at.i), b = now.rows.find((r) => r.i === at.i), up = !high && b?.mark !== a?.mark; let mood = up ? 'good' : ''; if (o === 'x' || (typeof o !== 'string' && o.k === 'x')) mood = 'bad';
      P.show(`<div class="fld-l">${this.news ? `<p class="said">${esc(this.news)}</p>` : ''}<h2>${title(at)}</h2><p class="news ${mood}">${esc(text)}${up && b?.place ? `, ${place(b.place)}` : ''}</p><p class="hint">Press to skip</p></div>${board(M.tableOf(meet, now, { cut: M.cutOf(meet, F) }))}`, undefined, { still: true }); shown = true;
      if (up) P.noise.tick(); for (let i = 0; i < 9 && !fast; i++) await wait(50); if (P.gone) return false; while (P.paused) await wait(100);
    }
    P.skip = null; if (shown) P.card.hidden = true; return false;
  }
}
/** the events warmed up for already, since the game was opened @type {Set<string>} */
const KNOWN = new Set();
/** feet and inches kept on one line @param {string} t */
const whole = (t) => t.replace(/' (?=\d)/g, '\'\u00a0');
/** @param {HTMLElement} b */
function mark(b) { for (const x of b.parentElement?.children ?? []) x.setAttribute('aria-pressed', String(x === b)); }
/** @param {number} n */
const place = (n) => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;
/** @param {Meet} m @param {number} i */
const nameShort = (m, i) => { const a = m.setup.entrants[i].ath; return a.mono ? a.first : `${a.first[0]}. ${a.last}`; };
/** @param {{ name: string, o: import('../sim/meetEvent.js').Try | string, ev: number, height?: number, tier: string, out: boolean }} x */
function lineFor({ name, o, ev, height, tier, out }) {
  if (typeof o === 'string') { const h = say(ev, height, tier); if (o === 'o') return `${name} clears ${h}`; return out ? `${name} goes out at ${h}` : `${name} misses ${h}`; } return o.k === 'o' ? `${name} ${say(ev, o.mark, tier)}` : `${name}: foul`;
}
/** @param {Result} r @param {number} ev @param {string} tier */
function headOf(r, ev, tier) { if (r.foul) return `${r.foul}.`; if (r.clear === undefined) return `${say(ev, Math.round(r.mark * 1000), tier)}.`; return r.clear ? 'Clear.' : 'Miss.'; }
/** @param {number} w @param {string} key */
function windLine(w, key) { const how = `Wind ${windText(w)} m/s`; if (key !== 'javelin') return `${how}${w > 2 ? ': too much for a record' : ''}.`; if (Math.abs(w) < 0.8) return `${how}.`; return w > 0 ? `${how}, behind you: throw it higher.` : `${how}, in your face: keep it low.`; }

/** Play a jump or a throw. Null: they left it. @param {App} app @param {Meet} meet @param {Place} place1 @returns {Promise<Finished | null>} */
export async function playEvent(app, meet, place1) {
  const P = new FieldPlay(app, { title: titleOf(meet), onLeave: () => {} }); try { return await new Competition(P, meet, place1, {}).run(); } finally { P.close(); }
}
/** @param {Meet} m */
const titleOf = (m) => `${EVENTS[Number(m.setup.ev)]?.name ?? ''}, ${m.meetName}`;

// ------------------------------------------------------------------ a multi
/** the parts of a multi, one after another */
class Multi {
  /** @param {App} app @param {Meet} meet @param {Place} place */
  constructor(app, meet, place) {
    this.app = app; this.meet = meet; this.place = place; this.evs = partsOf(meet.setup); this.days = setupRules({ ...meet.setup }).parts ?? [this.evs]; this.spent = 0; this.auto = false; /** @type {FieldPlay | null} */ this.P = null; this.said = '';
    /** @type {Finished[]} */
    this.done = [];
  }
  screen() { if (!this.P || this.P.gone) this.P = new FieldPlay(this.app, { title: titleOf(this.meet), onLeave: () => {} }); return this.P; }
  /** @param {number} p */
  tired(p) { return M.tiredAt(this.days, p, this.spent); }
  /** @returns {Promise<Finished | null>} */
  async run() {
    for (let p = 0; p < this.evs.length; p++) {
      const c = this.auto ? 'try' : await this.card(p); if (c === null) return null; if (c === 'rest') this.auto = true;
      const f = c === 'play' ? await this.play(p) : quickPart(this.meet.setup, p); if (!f) return null; this.done.push(f); this.said = this.auto ? '' : this.after(p, f);
    }
    if (!this.auto && !await this.last()) return null; this.P?.close(); return multiResult(this.meet.setup, this.done);
  }
  /** @param {number} p @param {Finished} f what it came to, in a line */
  after(p, f) { const r = f.rows.find((x) => x.i === this.meet.me), ev = this.evs[p], v = r && markOf(ev, r), { tier, sex } = divOf(this.meet.setup.divKey); return v == null ? `${EVENTS[ev]?.name ?? ev}: no mark, no points.` : `${EVENTS[ev]?.name ?? ev}: ${textOf(ev, v, tier)}, ${points(ev, v, sex)} points.`; }
  /** @param {number} p */
  async play(p) {
    const { meet } = this, ev = this.evs[p], o = /** @type {Meet['setup']} */ ({ ...meet.setup, ev, multi: true, rounds: 1, seed: hashStr(`${meet.setup.seed}:${meet.setup.ev}:${p}`), entrants: meet.setup.entrants.map((e) => ({ ...e, seedMark: null })) });
    if (isField(ev)) { const P = this.screen(), name = EVENTS[ev]?.name ?? ''; P.name(`${name}, event ${p + 1} of ${this.evs.length}`); return new Competition(P, { ...meet, setup: o }, this.place, { tired: this.tired(p), onSpent: () => { this.spent++; } }).run(); }
    const { runPart } = await runs(); this.P?.close(); const base = M.tiredAt(this.days, p, 0), slow = 0.02 * (this.tired(p) - base), rows = await runPart(this.app, { meet, ev, seed: o.seed, slow, ...this.place, name: `${EVENTS[Number(meet.setup.ev)]?.name ?? ''}, event ${p + 1} of ${this.evs.length}` });
    return quickPart(meet.setup, p, rows ?? {});
  }
  table() { const so = multiResult(this.meet.setup, this.done); return { so, html: this.done.length ? board(M.tableOf(this.meet, so)) : '' }; }
  /** @param {number} p @returns {Promise<string | null>} */
  async card(p) {
    const P = this.screen(), ev = this.evs[p], { so, html } = this.table(), [head, more] = M.multiNeed(this.meet, so, ev), can = isField(ev) || runnable(ev), day = this.days.length > 1 && p === this.days[0].length ? 'Day two. ' : ''; P.name(titleOf(this.meet)); await this.backdrop(P);
    return this.ask(P, `<div class="fld-l">${this.said ? `<p class="said">${esc(this.said)}</p>` : ''}<p class="label">${day}Event ${p + 1} of ${this.evs.length}</p><h2 class="big">${esc(EVENTS[ev]?.name ?? '')}</h2><p><b>${esc(head)}</b> ${esc(more)}</p><p>${esc(M.tiredWord(this.tired(p)))}</p>${this.strip(p)}
      <div class="btn-row"><button class="btn go" data-c="${can ? 'play' : 'try'}">${this.verb(ev, can)}</button>${can ? '<button class="btn dark" data-c="try">Decide it for me</button>' : ''}<button class="btn dark" data-c="rest">Decide the rest</button></div></div>${html}`);
  }
  /** @param {number} ev @param {boolean} can */
  verb(ev, can) { if (!can) return 'See how it goes'; return isField(ev) ? PLAY[/** @type {import('../field/base.js').FieldKey} */ (keyOf(ev))].act : 'Run it'; }
  /** the end of it, before the results */
  async last() { const P = this.screen(), { so, html } = this.table(), r = so.rows.find((x) => x.i === this.meet.me); await this.backdrop(P); P.name(titleOf(this.meet)); return this.ask(P, `<div class="fld-l">${this.said ? `<p class="said">${esc(this.said)}</p>` : ''}<h2 class="big">${r?.place ? `${place(r.place)}, ` : ''}${(r?.mark ?? 0).toLocaleString('en-US')} points</h2>${this.strip(this.evs.length)}<div class="btn-row"><button class="btn go" data-c="end">Results</button></div></div>${html}`); }
  /** the camp behind the card between the parts @param {FieldPlay} P */
  async backdrop(P) { if (P.camp) { P.idle('wait'); return; } const { entrants } = this.meet.setup, { me } = this.meet; P.show('<div class="fld-l"><p>One moment…</p></div>', undefined, { still: true }); await P.settle(this.place, entrants[me], othersIn(this.meet)); P.idle('wait'); }
  /** every part, with what you have for it so far @param {number} p */
  strip(p) { const { tier, sex } = divOf(this.meet.setup.divKey); return `<ol class="fld-parts">${this.evs.map((ev, i) => { const r = this.done[i]?.rows.find((x) => x.i === this.meet.me), v = r && markOf(ev, r); return `<li class="${i === p ? 'on' : ''}"><b>${esc(evShort(ev))}</b><span>${v == null ? '' : textOf(ev, v, tier)}</span><em>${this.done[i] ? points(ev, v, sex) : ''}</em></li>`; }).join('')}</ol>`; }
  /** @param {FieldPlay} P @param {string} html @returns {Promise<string | null>} */
  ask(P, html) { return new Promise((ok) => { const done = (/** @type {string | null} */ v) => { P.onLeave = () => {}; ok(v); }; P.onLeave = () => done(null); P.show(html, (b) => { if (b.dataset.c) { sound.unlock(); P.noise.wake(); P.card.hidden = true; done(b.dataset.c); } }); }); }
}
/** a mark of any part @param {number} ev @param {number} v @param {string} tier */
export function textOf(ev, v, tier) { if (isField(ev)) return say(ev, v, tier); const m = Math.floor(v / 60); return m ? `${m}:${(v - m * 60).toFixed(2).padStart(5, '0')}` : v.toFixed(2); }
/** Play a multi. Null: they left it. @param {App} app @param {Meet} meet @param {Place} place2 @returns {Promise<Finished | null>} */
export async function playMulti(app, meet, place2) { const m = new Multi(app, meet, place2); try { return await m.run(); } finally { m.P?.close(); } }
/** a fresh seed */
export const freshSeed = () => new RNG().int(1, 1e9);
