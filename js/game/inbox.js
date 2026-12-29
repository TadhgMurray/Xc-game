// The coach's inbox (coach mode): runners, parents, recruits, the staff and the director in one place, what can't wait first
// (data/inboxWords.js). A message has a week or more to be answered in; left past that, some of them settle themselves, and
// not well. The week's other questions (coachEvents.js, chemistry.js, busHome.js) are shown in the same list by the page and keep
// their own rules. Everything here draws on luck of its own, so the training and the races are as they were without it.

import { RNG, clamp, hashStr } from '../util.js';
import { fullName, ovr } from '../sim/athlete.js';
import { MAIL as WORDS } from '../data/inboxWords.js';
import { CLUB_MAIL, CLUB_TOO } from '../data/clubWords.js';
import { RIVAL_MAIL, ALUM_MAIL } from '../data/moreMail.js';
import * as AL from './alumni.js';
import * as RC from './rivalCoach.js';
import * as SC from './scout.js';
import * as PC from './proClub.js';
import { chemOf } from './chemistry.js';
import { funds, hasBudget, money } from './upgrades.js';
import * as SF from './staff.js';
import * as DR from './director.js';

/** @typedef {import('./manager.js').Dynasty} Team @typedef {import('./manager.js').Member} Member */
/** @typedef {import('../data/inboxWords.js').Mail} Mail @typedef {import('../data/inboxWords.js').End} End @typedef {import('../data/inboxWords.js').Choice} Choice */
/** @typedef {{ id: string, k: string, open: number, left: number, a?: string, b?: string, p?: string, role?: SF.Role, m?: string, r?: string, x?: string }} Msg
 *   k: which of MAIL; open: which wording; left: weeks it can still wait (0: this one); a, b: runners; p: a recruit; r: a rival's program (its coach); x: one who used to run here */
/** @typedef {{ list: Msg[], used: string[] }} Box */
/** @typedef {{ t: string, k?: string }} Line */
/** @typedef {{ conf: number, open: number, rank: number, milesOf?: unknown }} Ctx what manager.js knows: the rank in the conference, places open next year, the rank in the country */

/** @type {Record<string, Mail>} */
const MAIL = { ...WORDS, ...CLUB_MAIL, ...RIVAL_MAIL, ...ALUM_MAIL }, OURS = new Set(Object.keys({ ...RIVAL_MAIL, ...ALUM_MAIL }));
const CHANCE = 0.5, SUMMER = 0.3, RECRUIT = 0.24, MOST = 4, USED = 46;

/** @param {Team} d @returns {Box} */
export function boxOf(d) {
  const b = d.inbox;
  if (b && typeof b === 'object' && Array.isArray(b.list)) { b.used ??= []; return b; }
  return (d.inbox = { list: [], used: [] });
}
/** @param {Team} d @param {string | undefined} id */
const runner = (d, id) => d.roster.find((a) => a.id === id);
/** @param {Team} d @param {string | undefined} id */
const recruit = (d, id) => d.prospects?.find((p) => p.id === id);
/** What a college's thousand is at this level. @param {Team} d @param {number} n */
const sized = (d, n) => (d.tier === 'hs' ? Math.sign(n) * Math.max(0.1, SF.tidy(Math.abs(n) / 8)) : d.tier === 'pro' ? n * 2 : n);

/** Who it's about, or null when there's nobody. @param {Team} d @param {RNG} rng @param {Mail} M @returns {Partial<Msg> | null} */
function cast(d, rng, M) {
  const one = (/** @type {Member[]} */ R) => (R.length ? { a: rng.pick(R).id } : null), well = d.roster.filter((a) => !a.injury), has = new Set(boxOf(d).list.flatMap((m) => [m.a, m.p]));
  const free = (/** @type {Member} */ a) => !has.has(a.id), live = (d.prospects ?? []).filter((p) => !p.committed && !p.gone && free(p));
  const by = (/** @type {Member[]} */ P) => { const x = P.length ? rng.pick(P) : null; return x && { p: x.id }; };
  switch (M.who) {
    case undefined: return {};
    case 'one': { const a = one(well.filter(free)), b = a && one(well.filter((x) => x.id !== a.a)); return a && { ...a, b: b?.a }; }
    case 'two': { const a = one(well.filter((x) => free(x) && d.lineup.includes(x.id))), b = a && one(well.filter((x) => x.id !== a.a && d.lineup.includes(x.id))); return a && b && { ...a, b: b.a }; }
    case 'low': return one(well.filter((a) => a.buy < 0.45 && free(a)));
    case 'tired': return one(well.filter((a) => a.fatigue > 0.55 && free(a)));
    case 'hurt': return one(d.roster.filter((a) => a.injury > 1 && free(a)));
    case 'sore': return one(well.filter((a) => a.sore && a.load !== 'easy' && free(a)));
    case 'jv': return one(well.filter((a) => !d.lineup.includes(a.id) && free(a)));
    case 'star': return one([...well].filter(free).sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, 2));
    case 'offered': return by(live.filter((p) => p.offered && (p.interest ?? 0) > 0.3));
    case 'hot': return by([...live].sort((x, y) => ovr(y.a) - ovr(x.a)).slice(0, 7));
    case 'cold': return by([...live].sort((x, y) => ovr(x.a) - ovr(y.a)).slice(0, 6));
    case 'committed': return by((d.prospects ?? []).filter((p) => p.committed && !p.gone));
    case 'staff': { const R = SF.ROLES.filter((r) => (SF.staffOf(d)[r]?.lvl ?? 0) >= 2 || (SF.staffOf(d)[r]?.yrs ?? 0) >= 1); return R.length ? { role: rng.pick(R) } : null; }
    case 'assistant': case 'trainer': return SF.staffOf(d)[M.who] ? { role: M.who } : null;
    case 'recruiter': { const p = SF.staffOf(d).recruiter && by([...live].sort((x, y) => y.pot - x.pot).slice(0, 5)); return p ? { ...p, role: 'recruiter' } : null; }
    case 'chased': { const P = live.filter((p) => RC.chaser(d, p)), x = by(P); return x && { ...x, r: P.find((p) => p.id === x.p)?.rv }; }
    case 'coach': { const L = RC.coaches(d); return L.length ? { r: rng.pick(L).id } : null; }
    case 'alum': { const x = AL.pick(d, rng); return x && { x: x.id, ...one(well.filter(free)) }; }
    case 'alumrec': { const x = AL.pick(d, rng), p = by(live.filter((q) => !q.sct && !q.tr)); return x && p && { x: x.id, ...p }; }
    default: return one(PC.about(d, M.who).filter(free));
  }
}
/** @param {Team} d @param {string} k @param {Partial<Msg>} who @param {RNG} rng @param {string | null} meet @returns {Msg} */
function add(d, k, who, rng, meet) {
  const b = boxOf(d), M = MAIL[k], can = M.open.map((_, i) => i).filter((i) => (meet || !M.open[i].includes('{m}')) && !b.used.includes(`${k}${i}`));
  const m = { id: `${d.season}${(d.part ?? 'xc')[0]}${d.wi}${k}`, k, open: can.length ? rng.pick(can) : M.open.findIndex((t) => meet || !t.includes('{m}')), left: M.left, ...who, ...(meet ? { m: meet } : {}) };
  b.list = [...b.list, m]; b.used = [...b.used, k, `${k}${m.open}`].slice(-USED);
  return m;
}
/** Is there a message like this waiting already? @param {Team} d @param {string} k */
const waiting = (d, k) => boxOf(d).list.some((m) => m.k === k);
/** The director's word at the start of a year. @param {Team} d */
export function yearLetter(d) {
  if (d.within || waiting(d, 'year')) return;
  add(d, d.tier === 'pro' ? 'syear' : 'year', {}, new RNG(hashStr(`${d.seed}:${d.season}:year`)), null);
}

/**
 * A new week: what waited too long settles itself, and something new may come in.
 * @param {Team} d @param {{ on: boolean, summer: boolean, busy: boolean, meet: string | null, mid: boolean }} o busy: another question is up already;
 *   mid: the middle of the year
 * @returns {Line[]}
 */
export function mailWeek(d, o) {
  const b = boxOf(d);
  /** @type {Line[]} */
  const out = [];
  for (const m of [...b.list]) {
    m.left--;
    if (m.left >= 0 && whole(d, m)) continue;
    const late = whole(d, m) ? MAIL[m.k].late : null;
    b.list = b.list.filter((x) => x !== m);
    if (late) out.push(act(d, m, late));
  }
  if (!o.on) return out;
  const rng = new RNG(hashStr(`${d.seed}:${d.season}:${d.part ?? 'xc'}:${d.wi}:mail`)), boss = DR.bossOf(d);
  if (o.mid && boss && boss.s === d.season && !boss.asked) { boss.asked = true; const k = d.tier === 'pro' ? 'smid' : 'mid'; if (!waiting(d, k)) add(d, k, {}, rng, o.meet); }
  roll(d, rng, (M) => M.from !== 'recruit', (o.summer ? SUMMER : CHANCE) * (o.busy ? 0.4 : 1), o);
  if (d.tier === 'college' && !d.within) roll(d, rng, (M) => M.from === 'recruit', RECRUIT, o);
  return out;
}
/** @param {Team} d @param {RNG} rng @param {(M: Mail) => boolean} kind @param {number} p @param {{ summer: boolean, meet: string | null }} o */
function roll(d, rng, kind, p, o) {
  const b = boxOf(d), hit = rng.chance(p), picks = Object.keys(MAIL).filter((k) => { const M = MAIL[k]; return kind(M) && (M.w ?? 1) > 0 && !b.used.includes(k) && !waiting(d, k)
    && (d.tier === 'pro' && !M.at ? CLUB_TOO.includes(k) || OURS.has(k) : (M.at ?? 'hs college').split(' ').includes(d.tier)) && (!M.race || !!o.meet) && (!M.when || M.when === (o.summer ? 'summer' : (d.part ?? 'xc') === 'xc' ? 'season' : 'track'))
    && !(d.within && (M.from === 'boss' || M.from === 'staff' || M.opts.some((x) => x.cost || x.ok.cash))); });
  if (!hit || b.list.length >= MOST) return;
  // (the likelier ones first, by luck)
  for (const k of picks.map((x) => ({ k: x, r: rng.next() ** (1 / (MAIL[x].w ?? 1)) })).sort((x, y) => y.r - x.r).map((x) => x.k)) {
    const who = cast(d, rng, MAIL[k]);
    if (who) { add(d, k, who, rng, o.meet); return; }
  }
}
/** Everyone in it is still around. @param {Team} d @param {Msg} m */
const whole = (d, m) => !!MAIL[m.k] && (!m.a || !!runner(d, m.a)) && (!m.b || !!runner(d, m.b)) && (!m.p || !!recruit(d, m.p) && !recruit(d, m.p)?.gone && (!!recruit(d, m.p)?.committed === (MAIL[m.k].who === 'committed'))) && (!m.role || !!SF.staffOf(d)[m.role])
  && (!m.r || d.rivals.some((r) => r.id === m.r)) && (!m.x || AL.ours(d).some((x) => x.id === m.x));

/** The names put in. @param {Team} d @param {Msg} m @param {string} t @param {boolean} [full] */
function fill(d, m, t, full = false) {
  const nm = (/** @type {Member | undefined} */ a) => (a ? (full ? fullName(a) : a.first) : 'someone');
  if (m.r && /\{[rv]\}/.test(t)) { const c = RC.coachOf(d, m.r); t = t.replace(/\{r\}/g, c.name).replace(/\{v\}/g, c.team); }
  if (m.x) { const x = AL.ours(d).find((y) => y.id === m.x); t = t.replace(/\{x\}/g, x ? (full ? AL.nameOf(x) : x.first) : 'They'); }
  return t.replace(/\{([abpmgsc])\}/g, (_, k) => (k === 'm' ? `the ${(m.m ?? 'next race').replace(/^the /i, '')}` : k === 'g' ? d.goal.text : k === 'c' ? PC.wooerName(d, m.a) : k === 's' ? SF.staffOf(d)[/** @type {SF.Role} */ (m.role)]?.name ?? 'They'
    : nm(k === 'p' ? recruit(d, m.p) : runner(d, m[/** @type {'a' | 'b'} */ (k)]))));
}
const FROM = { runner: 'Runner', parent: 'Parent', recruit: 'Recruit', boss: 'Director', staff: 'Staff', other: '' };
/** Who a message is from. @param {Team} d @param {Msg} m @returns {{ name: string, tag: string }} */
function sender(d, m) {
  const M = MAIL[m.k], a = runner(d, m.a), p = recruit(d, m.p), s = m.role && SF.staffOf(d)[m.role];
  const tag = M.from === 'boss' && d.tier === 'pro' ? 'Sponsor' : FROM[M.from];
  if (M.by) return { name: M.by, tag };
  const old = m.x && AL.ours(d).find((x) => x.id === m.x);
  if (old) return { name: AL.nameOf(old), tag: old.hof ? 'Hall of fame' : 'Ran for you' };
  if (M.who === 'coach' && m.r) { const c = RC.coachOf(d, m.r); return { name: c.name, tag: `Coach, ${c.team}` }; }
  if (M.from === 'boss') return { name: DR.bossName(d), tag: '' };
  if (M.from === 'staff') return { name: M.who === 'recruiter' || M.who === 'assistant' || M.who === 'trainer' ? s?.name ?? '' : 'Your staff', tag: '' };
  if (M.from === 'parent') return { name: a ? `${fullName(a)}'s parents` : 'A parent', tag: '' };
  return { name: p ? fullName(p) : a ? fullName(a) : '', tag };
}
/** The goal can't be made easier, or there's nobody to swap, or nothing to spend. @param {Team} d @param {Choice} o */
const shut = (d, o) => !!o.cost && (!hasBudget(d) || funds(d).cash < sized(d, o.cost));
/** What's waiting, what can't wait first. @param {Team} d @returns {{ id: string, from: string, tag: string, label: string, text: string, left: number, opts: { i: number, say: string, sub: string, off: boolean }[] }[]} */
export function mailOf(d) {
  if (!d.inbox) return [];
  return boxOf(d).list.filter((m) => whole(d, m)).sort((x, y) => x.left - y.left).map((m) => {
    const M = MAIL[m.k], s = sender(d, m), said = fill(d, m, M.open[m.open] ?? M.open[0], M.from === 'staff');
    const opts = M.opts.map((o, i) => ({ i, say: fill(d, m, o.say), sub: `${fill(d, m, o.sub)}${o.cost ? `. ${money(sized(d, o.cost))}` : ''}`, off: shut(d, o) }));
    return { id: m.id, from: s.name, tag: s.tag, label: fill(d, m, M.label), text: said, left: m.left, opts };
  });
}
/** Something that has to be answered this week. @param {Team} d */
export const urgent = (d) => mailOf(d).some((m) => m.left <= 0);
/** What you did about it. @param {Team} d @param {string} id @param {number} i @param {Ctx} ctx @returns {Line | null} the notebook's line */
export function answerMail(d, id, i, ctx) {
  const b = boxOf(d), m = b.list.find((x) => x.id === id), o = m && MAIL[m.k]?.opts[i];
  if (!m || !o || !whole(d, m) || shut(d, o)) return null;
  const rng = new RNG(hashStr(`${d.seed}:${m.id}:${i}`));
  // (the director gives more to a coach they believe in)
  const lean = MAIL[m.k].from === 'boss' && o.no ? ((DR.bossOf(d)?.trust ?? 60) - 60) * 0.006 : 0;
  const ok = !o.no || rng.chance(clamp((o.p ?? 1) + lean, 0.05, 0.95));
  if (o.cost) { const f = funds(d); f.cash = SF.tidy(f.cash - sized(d, o.cost)); }
  b.list = b.list.filter((x) => x !== m);
  return act(d, m, ok || !o.no ? o.ok : o.no, ctx);
}
/** @param {Team} d @param {Msg} m @param {End} E @param {Ctx} [ctx] @returns {Line} */
function act(d, m, E, ctx) {
  let t = fill(d, m, E.t, true);
  const a = runner(d, m.a), p = recruit(d, m.p), buy = (/** @type {Member} */ r, /** @type {number} */ v) => { r.buy = +clamp(r.buy + v, 0.05, 1).toFixed(3); };
  if (a) {
    if (E.a) buy(a, E.a);
    if (E.am) a.morale = clamp(a.morale + E.am, 0.1, 1);
    if (E.heal) a.injury = E.heal > 0 ? Math.max(Math.min(1, a.injury), a.injury - E.heal) : a.injury - E.heal;
    if (E.heal && a.injury) a.sore = null;
    if (E.clear) a.sore = null;
  }
  for (const r of a && !E.all && !E.mood ? [a] : d.roster) {
    if (E.tired) r.fatigue = clamp(r.fatigue + E.tired, 0, 1.6);
    if (E.fit) r.fitness = clamp(r.fitness + E.fit, 0, 1.3);
  }
  for (const r of d.roster) { if (E.all) buy(r, E.all); if (E.mood) r.morale = clamp(r.morale + E.mood, 0.1, 1); }
  if (E.trust) { const c = chemOf(d); c.trust = clamp(c.trust + E.trust, -15, 12); }
  if (E.boss) DR.trust(d, E.boss);
  if (E.cash && hasBudget(d)) { const f = funds(d), sum = sized(d, E.cash * (m.x ? AL.gives(AL.ours(d).find((x) => x.id === m.x)) : 1)); f.cash = Math.max(0, SF.tidy(f.cash + sum)); t += ` ${money(Math.abs(sum))} ${E.cash > 0 ? 'more to spend' : 'less to spend'}.`; }
  if (p && E.want) p.interest = clamp((p.interest ?? 0) + E.want, 0.02, 0.97);
  if (E.every) for (const r of d.prospects ?? []) if (!r.committed && !r.gone) r.interest = clamp((r.interest ?? 0) + E.every, 0.02, 0.97);
  if (E.do) t += did(d, m, E.do, ctx);
  const good = (E.a ?? 0) + (E.am ?? 0) + (E.all ?? 0) * 3 + (E.mood ?? 0) + (E.boss ?? 0) * 0.02 + (E.want ?? 0) + (E.cash ?? 0) * 0.02 + (E.heal ?? 0) * 0.1 + (E.fit ?? 0) + (E.every ?? 0) - (E.tired ?? 0) * 0.3;
  return { t, k: good > 0.02 ? 'good' : good < -0.02 ? 'bad' : '' };
}
/** The things an answer does that aren't a number. @param {Team} d @param {Msg} m @param {string} what @param {Ctx} [ctx] @returns {string} what to add to the line */
function did(d, m, what, ctx) {
  const b = DR.bossOf(d), p = recruit(d, m.p), h = m.role && SF.staffOf(d)[m.role];
  switch (what) {
    case 'lost': if (p) { p.gone = 'another program'; p.offered = false; if (p.nil) { funds(d).cash += p.nil; p.nil = 0; } } return '';
    case 'open': if (p) { p.committed = false; p.interest = 0.5; } return '';
    case 'seen': case 'watch': if (p) { SC.see(d, p); return ` ${SC.roomText(d, p)}.`; } return '';
    case 'trip': SC.scoutOf(d).left++; return ' One more scouting trip.';
    case 'bet': if (m.r) RC.bookOf(d, m.r).bet = true; return '';
    case 'off': if (p) delete p.rv; return '';
    case 'take': if (p) { p.gone = (m.r && RC.coachOf(d, m.r).team) || 'another program'; p.offered = false; if (m.r) RC.bookOf(d, m.r).lost++; if (p.nil) { funds(d).cash += p.nil; p.nil = 0; } } return '';
    case 'raise': if (h) h.wage = SF.tidy(h.wage + sized(d, 4)); return '';
    case 'leave': if (m.role) SF.letGo(d, m.role); return '';
    case 'stake': if (b) b.stake = 1.6; return ' This year counts for more.';
    case 'swap': { const x = ctx && DR.swapAim(d, ctx); return x ? ` The new one: ${x.text}` : ''; }
    case 'ease': return DR.ease(d) ? ` The goal is now: ${d.goal.text}` : ' There was no easier goal to give.';
    case 'on': { const fine = DR.onTrack(d, ctx?.rank ?? 0); if (b) b.said = fine ? 'on' : 'bluff'; if (!fine) DR.trust(d, -2); return fine ? '' : ' You both know the results, though.'; }
    case 'behind': if (b) { if (!DR.onTrack(d, ctx?.rank ?? 0)) DR.trust(d, 3); b.said = 'behind'; } return '';
    default: return PC.did(d, runner(d, m.a), what);
  }
}
/** A new job: nothing carries over. @param {Team} d */
export function clearMail(d) { d.inbox = { list: [], used: boxOf(d).used }; }
