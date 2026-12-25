// A guillotine race (sim/guillotine.js) on screen: the red line on the board, the countdown to the next cut on the
// console, the warning when you're short near it, the photo of a close one, and the card and results of being out.
// Made only for a race with cuts.

import { esc, ordinal } from '../util.js';
import { shortName } from '../sim/athlete.js';
import { nth, roomFor, rulesText, whereCut } from '../sim/guillotine.js';
import { cutsLived } from '../game/cutBook.js';
import { drawPhotoFinish } from '../render/photofinish.js';
import { factsRow } from './facts.js';
import { $, $opt } from './screenTypes.js';

/** @typedef {import('./screenTypes.js').Race} Race */
/** @typedef {import('./screenTypes.js').Runner} Runner */
/** @typedef {import('../sim/guillotine.js').CutRace} CutRace */
/** @typedef {import('../sim/guillotine.js').Cut} Cut */

/** @param {number} n @param {string} [w] */
const some = (n, w = 'place') => `${n} ${w}${n === 1 ? '' : 's'}`;
/** @param {number} m to the next 10 m, and by the meter in the last 30 */
const meters = (m) => (m > 30 ? Math.round(m / 10) * 10 : Math.max(1, Math.round(m)));
/** @param {Race} race @returns {CutRace} */
const asCut = (race) => /** @type {CutRace} */ (/** @type {unknown} */ (race));

/** The warning comes up this far (m) from a cut; a photo for one closer than this (s), shown this long (ms) */
const WARN = 250, CLOSE = 0.1, PHOTO = 2200;

/** The console's lines about the next cut, first among the rest. @param {Race} race @param {Runner} P @param {string[]} st */
export function cutStatus(race, P, st) {
  const R = asCut(race), c = R.nextCut(P);
  if (!c) { if (!P.done && race.D - P.s > 400) st.push(`<span class="cut">No more cuts, ${race.cuts?.at(-1)?.keep} race for the win</span>`); return; }
  if (c.over >= c.keep) { st.unshift('<span class="warn">The cut has gone, you\'re out</span>'); return; }
  const near = c.s - P.s, spare = c.keep - P.curPlace, to = `Cut in ${meters(near)} m`;
  if (spare < 0) {
    const last = race.order[c.keep - 1];
    st.unshift(`<span class="${near < 400 ? 'warn' : 'cut'}">${to}, ${some(-spare)} short</span>`, `<span>${Math.max(1, Math.round(last.s - P.s))} m to ${ordinal(c.keep)}</span>`);
  } else st.unshift(`<span class="cut${near < 300 ? ' near' : ''}">${to}, ${spare ? `in by ${spare}` : 'the last one in'}</span>`, `<span>${c.keep} go on</span>`);
}

/** The next cut in one short line, for a panel with room for no more (a quarter of a laptop's width): near it, or short of it. @param {Race} race @param {Runner} P */
export function cutShort(race, P) {
  const c = asCut(race).nextCut(P), near = c ? c.s - P.s : 0;
  if (!c || near > 600) return '';
  if (c.over >= c.keep) return 'The cut has gone';
  const spare = c.keep - P.curPlace, m = meters(near);
  if (spare < 0) return `${-spare} short, ${m} m`;
  return near < 300 ? `${spare ? `In by ${spare}` : 'Last one in'}, ${m} m` : '';
}
/** the same when it can't wait for anything else a panel has to say: short, and close to it @param {Race} race @param {Runner} P */
export function cutPress(race, P) {
  const c = race.cuts ? asCut(race).nextCut(P) : null;
  return c && c.over < c.keep && P.curPlace > c.keep && c.s - P.s < WARN ? cutShort(race, P) : null;
}

/**
 * The board: the runners around you (or the one followed) with the line of the next cut through them, however far off it is.
 * @param {Race} race @param {Runner | null | undefined} f
 */
export function cutBoard(race, f) {
  const R = asCut(race), list = race.standings(), P = f ?? list[0], at = Math.max(0, list.indexOf(P)), c = P.out?.cut ?? R.nextCut(P);
  const k = c ? c.keep : race.cuts?.at(-1)?.keep ?? 0, first = Math.max(0, Math.min(at - 4, list.length - 9)), last = Math.min(list.length, first + 9);
  const cut = `<div class="brow cut"><span>${c ? 'CUT' : 'OUT'}</span><span>${c ? `${c.from - c.keep} go out` : `${list.length - k} went out`}</span></div>`, dots = '<div class="brow gap">· · ·</div>';
  const rows = [];
  if (k < first) rows.push(cut, dots);
  for (let i = first; i < last; i++) { if (i === k) rows.push(cut); rows.push(row(race, list[i], i, P)); }
  if (k > last && k < list.length) rows.push(dots, cut); else if (k === last && k < list.length) rows.push(cut);
  return rows.join('');
}
/** @param {Race} race @param {Runner} r @param {number} i @param {Runner} P whose gaps they are */
function row(race, r, i, P) {
  const c = race.cuts ? asCut(race).nextCut(r) : null, gone = !!r.out || (c && (i >= c.keep));
  return `<div class="brow${r.isPlayer ? ' me' : ''}${gone ? ' gone' : ''}"><span class="p">${i + 1}</span><span class="sw" style="background:${r.team?.colors[0] ?? '#888'}"></span><span class="nm">${esc(r.pname ?? shortName(r.ath))}<small>${esc(r.team?.short ?? '')}</small></span><span class="g">${gapTo(r, P)}</span></div>`;
}
/** seconds ahead of you (+) or behind (−) @param {Runner} r @param {Runner} P */
function gapTo(r, P) {
  if (r.out) return `Cut ${r.out.cut.k}`;
  if (r.done && P.done && r.time != null && P.time != null) return r === P ? '' : `${r.time < P.time ? '+' : '−'}${Math.abs(r.time - P.time).toFixed(1)}`;
  if (r === P || r.done || P.done) return '';
  const g = (r.s - P.s) / Math.max(2, P.v);
  return Math.abs(g) < 0.05 ? '0.0' : `${g < 0 ? '−' : '+'}${Math.abs(g).toFixed(1)}`;
}

/** how many are in it still: not those a cut has gone without, on their way to its line @param {Race} race */
export function stillIn(race) {
  const R = asCut(race);
  let n = 0;
  for (const r of race.runners) if (!r.done && !R.beaten(r)) n++;
  return n;
}

/** what it asks of you */
const HOW = "Get up in the field before the first cut: an even pace from the start is often too far back. Auto-pace goes for the cuts for you. A pace you set yourself doesn't change for them.";
/** The start sheet's section: the rules in a line, and where. @param {Race} race */
export function cutBrief(race) {
  const C = race.cuts ?? [], rule = race.cfg.cuts, a = C[0], b = C[C.length - 1];
  if (!rule || !a) return '';
  const where = a.laps ? `The first is with ${esc(a.name)}, the last with ${esc(b.name)}, each at the line as the lap ends.`
    : `The first is at ${Math.round(a.s)} m, ${esc(whereCut(a))}. The last is at ${Math.round(b.s)} m, with ${Math.round(race.D - b.s)} m to go. Red gates mark them.`;
  return `<div class="st-sec brief"><h4>Guillotine</h4><div>${rulesText(race.runners.length, rule, roomFor(race.course, race.D))}</div>
    <p class="muted cut-where">${where}</p>${race.player ? `<p class="muted cut-where">${HOW}</p>` : ''}</div>`;
}

/** @param {number} s */
const behind = (s) => (s < 0.01 ? 'less than a hundredth' : `${s.toFixed(s < 0.1 ? 2 : 1)} s`);
/** The card when you're out. @param {Runner} P @param {{ skip?: boolean, note?: string }} [o2] skip: the results can be had now; note: a line more (online) */
export function outHtml(P, { skip = true, note = '' } = {}) {
  const o = /** @type {import('../sim/guillotine.js').Out} */ (P.out);
  return `<div class="card done"><h3><span class="lcd">${ordinal(P.place)}</span></h3><p>You're out at the ${nth(o.cut.k)} cut, ${behind(o.gap)} behind the last to go on. ${o.cut.keep} go on.</p>${note ? `<p>${note}</p>` : ''}
        <div class="btn-row"><button class="btn go" data-o="watch">Watch the rest</button>${skip ? '<button class="btn" data-o="res">See results</button>' : ''}</div></div>`;
}
/** The top of the results when you went out: the facts under it, and what to run it again for. @param {Race} race @param {Runner} P */
export function outHero(race, P) {
  const o = /** @type {import('../sim/guillotine.js').Out} */ (P.out), W = race.results()[0].r;
  return { big: `<span class="out-at">Out at cut ${o.cut.k}</span>`, facts: factsRow([['Missed by', behind(o.gap)], ['Cuts survived', `${cutsLived(race, P)} of ${race.cuts?.length}`], ['Winner', shortName(W.ath)]]),
    note: `${behind(o.gap)} from going on. ` };
}
/** your race in the report @param {Race} race @param {Runner} P */
export function outLine(race, P) {
  const o = /** @type {import('../sim/guillotine.js').Out} */ (P.out), best = Math.min(P.place, ...P.kmPlace);
  return `You went out at the ${nth(o.cut.k)} cut, ${whereCut(o.cut)}, ${ordinal(P.place)} of ${race.runners.length}${best < P.place - 3 ? `, after being ${ordinal(best)} at one point` : ''}.`;
}

/** What comes and goes over the picture. */
export class CutHud {
  /** @param {Race} race @param {HTMLElement} root */
  constructor(race, root) {
    this.race = race; this.root = root; this.text = '';
    /** @type {HTMLElement | null} */ this.warn = null;
    /** @type {HTMLElement | null} */ this.photo = null;
    this.until = 0; this.seen = 0; // (how many are out: each one new is looked at once, for a photo)
    this.of = $opt('#c-of', root); /** several people on one screen: their panels say it */ this.many = race.humans.length > 1 && !race.online; this.ofN = 0;
  }
  /** each frame, before the console is written @param {Runner | null} P @param {Runner} f whoever the camera is on @param {boolean} watching */
  update(P, f, watching) {
    const R = asCut(this.race), me = watching || !P ? f : P, n = R.fieldOf(watching && P ? P : f); // (of the same one as the big place beside it)
    if (this.of && n !== this.ofN) { this.ofN = n; this.of.textContent = `of ${n}`; }
    this.show(!watching && P && !P.done && !this.many ? this.short(R, P) : '');
    // (on a phone the photo would lie over your own runner: there it's for when you're out, or watching)
    if (this.seen < R.outs.length) this.look(R, me, watching || (!this.many && (!!P?.done || window.innerWidth > 1000)));
    if (this.photo && performance.now() > this.until) { this.photo.remove(); this.photo = null; }
  }
  /** how much a runner is worth watching: either side of the line of a cut, close to it @param {Runner} r */
  heat(r) {
    const c = asCut(this.race).nextCut(r);
    return c && c.over < c.keep && c.s - r.s < 250 && (r.curPlace === c.keep || r.curPlace === c.keep + 1) ? 5 : 0;
  }
  /** @param {CutRace} R @param {Runner} P */
  short(R, P) {
    const c = R.nextCut(P);
    if (!c || c.over >= c.keep || P.curPlace <= c.keep || c.s - P.s > WARN) return '';
    return `${some(P.curPlace - c.keep)} short, ${meters(c.s - P.s)} m to the cut`;
  }
  /** @param {string} text */
  show(text) {
    if (text === this.text) return;
    this.text = text;
    if (!text) { this.warn?.remove(); this.warn = null; return; }
    if (!this.warn) { this.warn = document.createElement('div'); this.warn.className = 'cut-warn'; $('.hud', this.root).appendChild(this.warn); }
    this.warn.textContent = text;
  }
  /** The last one in and the first one out close enough for a photo, near you. @param {CutRace} R @param {Runner} me @param {boolean} show */
  look(R, me, show) {
    for (; this.seen < R.outs.length; this.seen++) {
      const r = R.outs[this.seen], o = /** @type {import('../sim/guillotine.js').Out} */ (r.out), L = o.cut.last;
      if (show && o.gap < CLOSE && L && r.place === o.cut.keep + 1 && Math.abs(me.s - o.cut.s) < 60) this.snap(L, r, o);
    }
  }
  /** @param {Runner} a the last in @param {Runner} b the first out @param {import('../sim/guillotine.js').Out} o */
  snap(a, b, o) {
    this.photo?.remove();
    const el = document.createElement('div'); el.className = 'cut-photo';
    el.innerHTML = `<p>Photo at the ${nth(o.cut.k)} cut: <b>${esc(shortName(a.ath))}</b> goes on by ${o.gap < 0.01 ? 'less than a hundredth' : `${o.gap.toFixed(2)}\u00a0s`}.</p><canvas></canvas>`;
    $('.hud', this.root).appendChild(el); this.photo = el; this.until = performance.now() + PHOTO;
    const as = (/** @type {Runner} */ r, /** @type {number} */ time, /** @type {number} */ place) => Object.assign(Object.create(r), { time, place, lean: 0.1 });
    drawPhotoFinish(/** @type {HTMLCanvasElement} */ ($opt('canvas', el)), this.race, [as(a, o.cut.lastT, o.cut.keep), as(b, o.t, b.place)]);
  }
}
