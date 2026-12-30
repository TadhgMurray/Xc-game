// A finished sprint, jump, throw or multi (js/sim/meetEvent.js) in the records book and in a person's profile, the same books races go in
// (records.js, profiles.js). A row there keeps the mark in `t`: seconds, whole millimeters or points, told apart by the event it is under.
//
// A mark with too much wind behind it counts for the place and is no record or PR: each athlete's best legal one is what is kept.

import { DIVISIONS, eventIn } from '../data/courses.js';
import { EVENTS, biggerWins, evShort, isField, isMulti, kindOf } from '../data/events.js';
import { compareMarks, isBetter, isWindy, markOf, markText } from '../data/marks.js';
import { fullName } from '../sim/athlete.js';
import { bookRow, contextOf, loadBook, saveBook, venueOf } from './records.js';
import { noteMark } from './profiles.js';

/** @typedef {import('../sim/meetEvent.js').Finished} Finished */
/** @typedef {import('../sim/meetEvent.js').Row} Row */
/** @typedef {import('../sim/types.js').Athlete} Athlete */
/**
 * course: where; entrants: who `i` is, as the event was given them; me: which of them is this screen's person; myTeam: a coach's team
 * @typedef {import('./records.js').RecordOpts & { course: { id: string, name: string, place?: string }, meetName?: string,
 *   entrants: { ath?: any, teamId?: string | null, team?: { name?: string } | null }[], me?: number | null }} EventOpts
 */

const TOP = 10;

/** A multi's wind, as the rule has it: the mean of its events that measure it. @param {Row} r */
function multiWind(r) {
  const w = (r.parts ?? []).flatMap((p) => (p.wind == null ? [] : [p.wind]));
  return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null;
}
/** Everything in a row that may count: a jump's every try, else its mark. @param {number} ev @param {Row} r @returns {(number | null | undefined)[]} */
function legal(ev, r) {
  if (r.tries) return r.tries.map((t) => (t.k === 'o' && !isWindy(t.wind) ? t.mark : null));
  return [isWindy(isMulti(ev) ? multiWind(r) : r.wind) ? null : markOf(ev, r)];
}
/** An athlete's best legal mark in an event, in any round of it, or null. @param {Finished} f @param {number} i @returns {number | null} */
export function legalBest(f, i) {
  const ev = Number(f.ev), all = f.rounds.flatMap((R) => R.groups.flatMap((g) => g.rows)).concat(f.rows).filter((r) => r.i === i).flatMap((r) => legal(ev, r));
  return all.reduce((/** @type {number | null} */ a, b) => (b != null && isBetter(ev, b, a) ? b : a), null);
}
/** How much better, in words: 0.12 s, 0.15 m, 6", 210 points. @param {number} ev @param {number} a @param {number} b @param {string} tier */
export function gapText(ev, a, b, tier) {
  const d = Math.abs(a - b);
  if (isMulti(ev)) return `${d} point${d === 1 ? '' : 's'}`;
  if (!isField(ev)) return `${d.toFixed(2)} s`;
  if (tier !== 'hs') return `${(d / 1000).toFixed(2)} m`;
  const q = Math.round(d / 6.35), ft = Math.floor(q / 48), part = ['', '¼', '½', '¾'][q % 4], inch = Math.floor((q % 48) / 4);
  return `${ft ? `${ft}' ` : ''}${inch || (!part && !ft) ? inch : ''}${part}${inch || part || !ft ? '"' : ''}`.trim();
}

/**
 * Put a finished event in the records book. Gives the lines for the results screen, as recordRace does. Once an event: it doesn't
 * know one it has had. A relay has no book.
 * @param {Finished} f @param {EventOpts} o @returns {import('./records.js').Recorded}
 */
export function recordEvent(f, o) {
  /** @type {import('./records.js').Recorded} */
  const out = { lines: [] };
  const ev = Number(f.ev);
  if (!kindOf(ev)) return out;
  const book = loadBook(), venue = venueOf(o.course), tier = DIVISIONS[f.divKey].tier, ctx = contextOf({ cfg: { raceDay: !o.career && !o.mode } }, o) /* (with no career and no mode given, it's a quick one: nobody's career has it) */, mt = o.meetName ?? '';
  if (venue.startsWith('v:')) book.venues[venue] = { name: o.course.name, place: o.course.place ?? '', track: true };
  const text = (/** @type {number} */ v) => markText(ev, v, { tier });
  const name = (/** @type {number} */ i) => fullName(o.entrants[i].ath), who = (/** @type {number} */ i) => (i === o.me ? 'You' : name(i));
  const mine = (/** @type {number} */ i) => i === o.me || (ctx.m === 'manager' && !!o.myTeam && o.entrants[i].teamId === o.myTeam);
  const got = f.rows.flatMap((r) => { const t = legalBest(f, r.i); return t == null ? [] : [{ i: r.i, t, place: r.place ?? 0 }]; })
    .sort((a, b) => compareMarks(ev, a.t, b.t) || a.place - b.place);
  if (!got.length) return out;
  const date = o.now ?? new Date();
  const entry = (/** @type {typeof got[0]} */ g) => bookRow({ t: g.t, n: name(g.i), tm: o.entrants[g.i].team?.name ?? '', now: date, m: ctx.m, mt, y: ctx.season, pl: g.place, me: mine(g.i) ? 1 : 0 });
  const W = got[0], key = `${venue}|${f.divKey}|${ev}`, list = book.marks[key] ?? [], was = list.at(0);
  book.marks[key] = [...list, ...got.slice(0, TOP).map(entry)].sort((a, b) => compareMarks(ev, a.t, b.t)).slice(0, TOP);
  if (!was) { out.lines.push({ k: '', t: `Stadium record. ${who(W.i)}, ${text(W.t)}, the first one in the book.` }); out.record = true; }
  else if (isBetter(ev, W.t, was.t)) { out.lines.push({ k: 'good', t: `Stadium record. ${who(W.i)}, ${text(W.t)}, beating ${was.n}'s ${text(was.t)}.`, s: `${who(W.i)} set the stadium record.` }); out.record = true; }
  if (mt) {
    const mk = `${mt}|${venue}|${f.divKey}|${ev}`, pm = book.meets[mk];
    if (!pm || isBetter(ev, W.t, pm.t)) {
      book.meets[mk] = { ...entry(W), venue, div: f.divKey, D: ev, meet: mt };
      if (pm) { out.lines.push({ k: 'good', t: `Meet record. ${who(W.i)}, ${text(W.t)}, beating ${pm.n}'s ${text(pm.t)}.`, s: `${who(W.i)} set the meet record.` }); out.meetRecord = true; }
    }
  }
  const P = got.find((g) => g.i === o.me);
  if (P) personal(P);
  saveBook(book);
  return out;

  /** @param {typeof got[0]} g */
  function personal(g) {
    const sex = DIVISIONS[f.divKey].sex, n = name(g.i), owner = ctx.m === 'career' ? `c:${ctx.career?.seed ?? 'career'}` : `q:${n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}:${sex}`;
    const own = (book.pbs[owner] ??= { name: n, kind: ctx.m === 'career' ? 'career' : 'quick', sex, rows: {} });
    own.name = n;
    // (an implement's weight and a hurdle's height are the level's: a PR with the lighter shot isn't one with the heavier, so each level has its own)
    const pk = `trk|${f.divKey}|${ev}`, had = own.rows[pk];
    if (had && !isBetter(ev, g.t, had.t)) { out.best = had.t; out.lines.push({ k: '', t: `PR still ${text(had.t)}.`, s: '' }); return; }
    const { d, y } = entry(g);
    out.best = g.t;
    own.rows[pk] = { t: g.t, d, mt, y, venue, vn: o.course.name, pl: g.place, div: f.divKey, D: ev };
    out.pb = true;
    out.lines.push({ k: 'good', t: `PR. ${text(g.t)} ${biggerWins(ev) ? 'in' : 'for'} the ${eventIn(ev)}, ${had ? `by ${gapText(ev, g.t, had.t, tier)}` : 'your first'}.`, s: had ? `Your PR by ${gapText(ev, g.t, had.t, tier)}.` : `Your first ${eventIn(ev)}, so it sets your PR.` });
  }
}

/**
 * Count a finished event for a person whose profile is on this device, as noteRace does a race.
 * @param {Finished} f @param {{ i: number, id: string, course: { name: string }, meetName?: string, profile?: string | null, mode?: string, at?: number }} o
 * i: which entrant they were; id: this event's own, the same however often its results are shown
 * @returns {boolean} whether it was counted
 */
export function noteEvent(f, o) {
  const ev = Number(f.ev), row = f.rows.find((r) => r.i === o.i), t = row && markOf(ev, row);
  if (!kindOf(ev) || !row?.place || t == null) return false;
  return noteMark({ ev, id: o.id, t, best: legalBest(f, o.i), pl: row.place, of: f.rows.length, where: o.course.name,
    what: (o.meetName ?? '') || `${DIVISIONS[f.divKey].short} ${EVENTS[ev]?.name ?? evShort(ev)}`, mode: o.mode ?? 'quick', at: o.at, profile: o.profile });
}
