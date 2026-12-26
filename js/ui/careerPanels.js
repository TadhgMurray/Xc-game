// The career hub's panels (career.js): form, the body (niggles, injuries, rehab), the
// college program and the poll, recruiting, and the small helpers they share.

import { esc, clamp, ordinal, signPct } from '../util.js';
import { ovr, fullName } from '../sim/athlete.js';
import { meetDistance, eventIn, xcDist, courseFor } from '../data/courses.js';
import { freshness, formLabel, SITES, INJURIES, REHAB, CAUSES, NIGGLE_WORD, niggleLevel, siteName, topCauses, becauseOf, worstNiggle, injuryFor, injuryName } from '../game/training.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as T from '../game/track.js';
import { isRelayKey, relayLegMeters, relayLine, relayShort } from '../game/careerRelay.js';
import { programById, PHILOSOPHY, CULTURE, scholLabel, coachOf, DIVISIONS, prestigeOf, gradeLabel, facilitiesLabel, climateOf } from '../game/programs.js';
import { UPGRADE } from '../game/schools.js';
import { inboxHtml } from './recruiting.js';
import * as TR from './training.js';
import { fold } from './digest.js';
import { courseOf, DIVS } from './screenTypes.js';
import { stars, flashHtml, plural, panel } from './pageKit.js';

/** @typedef {import('./screenTypes.js').Career} Career */
/** @typedef {import('./screenTypes.js').Athlete} Athlete */
/** @typedef {import('./screenTypes.js').Meet} Meet */
/** @typedef {import('./screenTypes.js').SchedEntry} SchedEntry */
/** @typedef {import('./screenTypes.js').Line} Line */
/** @typedef {import('./screenTypes.js').Flash} Flash */
/** @typedef {{ label: string, min: number, max: number, doing?: string }} InjuryDef */

const INJ = /** @type {Partial<Record<string, InjuryDef>>} */ (INJURIES);
const REH = /** @type {Record<'rest' | 'cross' | 'physio', { label: string, fit: number, heal: number }>} */ (REHAB);
const DOING = /** @type {Partial<Record<string, { doing?: string }>>} */ (REHAB);
const CAUSE = /** @type {Record<string, string>} */ (CAUSES);
const SITE = /** @type {Partial<Record<string, { name: string }>>} */ (SITES);

export { stars, flashHtml as flashPanel };
/** @param {Athlete} a */
export const potStars = (a) => clamp(Math.round((a.pot - 70) / 6), 1, 5);
/** @param {number} v @param {number} max */
export const pct = (v, max) => Math.round(clamp(v / max, 0, 1) * 100) + '%'; // (a meter is full at max: 114% fatigue read as a bug)
/** a form change, signed @param {number} f */
export const sgn = signPct;
/** what form is worth in seconds: less time is a minus @param {number} sec */
export const secBit = (sec) => (sec ? `${sec > 0 ? '−' : '+'}${Math.abs(sec)} s` : 'under 1 s');
/** @param {string} t */
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : '');
/** @param {number} f */
const fitPct = (f) => Math.round((Math.abs(f) / 1.1) * 100);
/** @param {number} n */
export const wks = (n) => plural(n, 'week');
/** @param {string[] | null | undefined} news @returns {Line[]} */
export const newsLines = (news) => (news ?? []).map((t) => ({ t, k: /offered|committed|qualif|^You did it/i.test(t) ? 'good' : '' }));
/** ratings, rounded @param {Athlete} ath */
export const roundA = (ath) => {
  const r = { ...ath.a };
  for (const k of /** @type {(keyof typeof r)[]} */ (Object.keys(r))) r[k] = Math.round(r[k]);
  return r;
};
/** @type {Partial<Record<string, string>>} */
export const WHY_SHORT = { injured: 'Injured', resting: 'Rested', 'not-selected': 'Not picked', redshirt: 'Redshirt' };
/** a trophy's color @param {number} place */
export function trophyCls(place) { if (place === 2) return 's'; return place >= 3 ? 'b' : ''; }

/** @param {string} label @param {number} v @param {number} [max] @param {boolean} [warn] @param {string} [txt] */
export const meter = (label, v, max = 1, warn = false, txt) => `<div class="meter"><span class="label">${label}</span><div class="bar ${warn ? 'warn' : ''}"><i style="width:${clamp(v / max, 0, 1) * 100}%"></i></div><div class="v ${(txt?.length ?? 0) > 6 ? 'sm' : ''}">${txt ?? pct(v, max)}</div></div>`;

/** the race distance at a meet: your next event on the track (a relay's key, for a relay) @param {Career} c @param {Meet} meet @returns {number | string} */
export function meetDist(c, meet) {
  if (meet.track) return T.nextEvent(c, meet) ?? T.seasonEvents(c)[0];
  return meetDistance(meet, courseFor(meet.course), K.divFor(c.tier, c.sex), c.sex);
}
/** @param {Career} c */
function nextDist(c) {
  const e = K.current(c);
  const nx = e?.type === 'meet' && !K.meetSkipped(c, e) ? e : c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x));
  const m = K.meetOf(nx);
  return m ? meetDist(c, m) : DIVS[K.divFor(c.tier, c.sex)].dist;
}

// --- form ----------------------------------------------------------------------------------
/** @type {Partial<Record<string, string>>} */
const TONE = { good: 'green', bad: 'red' };
/** @param {{ fat: number, fit: number, f: number }} pf */
function formTip(pf, stale = 0) {
  if (pf.fat > 0.9) return '<p class="muted">Your legs are heavy.</p>';
  // fresh only with the legs fresh too (it was said with fatigue at two thirds of the meter)
  return pf.fit >= 0.45 && pf.f >= 0.008 && pf.fat < 0.55 && stale < 0.25 ? "<p class=\"muted\">You're fit and fresh.</p>" : '';
}
/** What the race is over, for the form's seconds @param {Career} c @param {import('../game/career.js').Meet} meet @returns {{ over: string, meters: number }} */
function raceOver(c, meet) {
  const d = meetDist(c, meet);
  // a relay: over your leg of it (a relay's name as a distance was NaN)
  const pick = isRelayKey(d) ? T.meetInProgress(c, meet)?.relay ?? null : null;
  const meters = isRelayKey(d) ? relayLegMeters(d, pick) : Number(d);
  if (isRelayKey(d)) return { meters, over: pick ? esc(relayLine(pick)) : `your leg of the ${esc(relayShort(d))}` };
  return { meters, over: meet.track ? `the ${esc(eventIn(d))}` : xcDist(meters) };
}
/** The race-day form in a line, under the week @param {Career} c @param {SchedEntry} e */
export function formLine(c, e) {
  const meet = K.meetOf(e), pf = meet ? K.projectForm(c) : null;
  if (!pf || !meet) return '';
  const { over, meters } = raceOver(c, meet), sec = K.formSeconds(pf.f, meters, c.sex, c.tier);
  return `Race-day form <b class="${pf.tone}">${sgn(pf.f)}</b>, ${pf.label.toLowerCase()}, <b>${secBit(sec)}</b> over ${over}.`;
}
/** @param {Career} c @param {SchedEntry} e @param {boolean} raceWeek */
export function formGuide(c, e, raceWeek) {
  const meet = K.meetOf(e);
  /** @type {{ f: number, fit: number, fat: number, tone: string, label: string } | null} */
  const pf = K.projectForm(c);
  if (!pf) return `<div class="formbox bad"><div class="fb-num"><span class="label">Race-day form</span><b>—</b><span class="tag red">Injured</span></div><div class="fb-txt"><p>Losing ${fitPct(REH.rest.fit)}% fitness a week resting, ${fitPct(REH.cross.fit)}% cross-training.</p></div></div>`;
  const { over, meters } = raceWeek && meet ? raceOver(c, meet) : { over: '', meters: 0 };
  const sec = over ? K.formSeconds(pf.f, meters, c.sex, c.tier) : 0;
  const raceBit = over ? `<b>${secBit(sec)}</b> over ${over}.` : '';
  return `<div class="formbox ${pf.tone}">
    <div class="fb-num"><span class="label">${raceWeek ? 'Race-day form' : 'Form'}</span><b class="num">${sgn(pf.f)}</b><span class="tag ${TONE[pf.tone] ?? ''}">${pf.label}</span></div>
    <div class="fb-txt">${raceBit ? `<p>${raceBit}</p>` : ''}
      ${c.lastRaceForm ? `<p class="muted">It was ${sgn(c.lastRaceForm.f)} at the ${esc(c.lastRaceForm.meet)}.</p>` : ''}${formTip(pf, c.ath.stale)}
    </div></div>`;
}

/** @param {Career} c */
export function formChart(c) {
  const h = c.formHist;
  if (h.length < 2) return '';
  const W = 320, H = 96, n = h.length;
  const x = (/** @type {number} */ i) => 6 + (i * (W - 12)) / (n - 1), y = (/** @type {number} */ v) => H - 8 - clamp(v, 0, 1) * (H - 16);
  const line = (/** @type {'fit' | 'fat'} */ k, /** @type {number} */ max) => h.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k] / max).toFixed(1)}`).join('');
  const races = h.flatMap((p, i) => {
    const r = c.history.find((q) => q.s === p.s && q.week === p.w && !!q.track === !!p.t && !!q.indoor === !!p.i && q.place);
    return r?.place ? [{ i, r, place: r.place }] : [];
  });
  /** @param {(typeof races)[number]} q @param {string} at */
  const formAt = (q, at) => (q.r.form != null ? `${at}${sgn(q.r.form)}` : '');
  return panel('', `<div class="fc-h"><h3>Form</h3><span class="legend"><i class="lf"></i>Fitness <i class="lg"></i>Fatigue <i class="lr"></i>Race</span></div>
    <svg class="formchart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Fitness and fatigue over the last ${n} weeks">
      <line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" class="mid"/>
      <path d="${line('fat', 1.4)}" class="fat"/><path d="${line('fit', 1.1)}" class="fit"/>
      ${races.map((q) => `<circle cx="${x(q.i)}" cy="${y(h[q.i].fit / 1.1)}" r="4" class="race"><title>${esc(q.r.meet)}: ${ordinal(q.place)}${formAt(q, ', form ')}</title></circle>`).join('')}
    </svg>
    <p class="muted fc-note">Last ${n} weeks</p>`);
}

// --- college -------------------------------------------------------------------------------
/** @typedef {import('../game/careerMeet.js').Squad} Squad */
/** @param {number[]} l */
const placesText = (l) => { const p = l.map((x) => ordinal(x)); return p.length > 1 ? `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}` : p.join(''); };
const WORD = ['', 'one', 'two', 'three'];
/** What your races did to your place in the coach's order (`rank` is this week's on rating and form alone, not where you were before). @param {Career} c */
function ranText(c) {
  if (c.trial?.s === c.season && c.trial.seven && c.part !== 'track') return ' The time trial settled it.';
  const chart = K.depthChart(c), i = chart.findIndex((x) => x.me), me = chart[i];
  if (!me || me.ran.length < 2) return '';
  const how = `Your last ${WORD[me.ran.length]} races`, on = `${placesText(me.ran)} on the team`;
  if (i + 1 === me.rank) return ` ${how} kept you there: ${on}.`;
  return ` Rating and form alone would have you #${me.rank}. ${how} moved you ${i + 1 < me.rank ? 'up' : 'down'}: ${on}.`;
}
/** The coach's order: the seven and those near it, their ratings and how they've raced. @param {Career} c */
function pickTable(c) {
  const chart = K.depthChart(c), mine = chart.findIndex((x) => x.me);
  if (!chart.some((x) => x.ran.length > 1)) return '';
  const show = chart.filter((_x, i) => i < 9 || i === mine);
  return fold('pick', 'How the coach picks', `<p class="muted">Rating and form count for half, the last ${WORD[K.RACES]} races for half.</p><table class="picks"><thead><tr><th></th><th>Runner</th><th>Rating</th><th>On the team</th></tr></thead><tbody>${show.map((x) => {
    const i = chart.indexOf(x);
    return `<tr class="${x.me ? 'me' : ''}${i === 6 ? ' cut' : ''}"><td>${i + 1}</td><td>${esc(x.me ? 'You' : fullName(x.ath))}</td><td>${ovr(x.ath.a)}</td><td>${x.ran.length ? x.ran.map((p) => ordinal(p)).join(', ') : 'Not raced'}</td></tr>`;
  }).join('')}</tbody></table>`);
}
/** @param {Career} c @param {Squad} sq @param {Meet} meet @param {number | null} spot */
function squadText(c, sq, meet, spot) {
  if (sq.runs) {
    if (sq.unattached) return 'Racing unattached.';
    if (sq.indiv) return 'In as an individual.';
    return meet.open && spot !== null && spot > 7 ? `It's an open meet, so everyone races. You're #${spot}.${ranText(c)}` : `You're in, #${spot} of 7.${ranText(c)}`;
  }
  if (sq.why === 'injured') return "You're injured, so you're watching this one.";
  if (sq.why === 'resting') return `You're resting your ${siteName(c.ath, c.ath.body.modeSite)}, so you're watching this one.`;
  return sq.why === 'redshirt' ? 'Redshirting.' : `You're out: #${spot}, and seven run.${ranText(c)}`;
}
/** @param {Career} c @param {Squad} sq @param {Meet} meet */
export const selectionLine = (c, sq, meet) => (meet.guest && sq.runs ? '<p class="selline">The countries of Europe race for the title. You run as a guest, on no team.</p>' : c.tier === 'college' ? `<p class="selline ${sq.runs ? '' : 'out'}">${esc(squadText(c, sq, meet, K.mySpot(c)))}</p>${picked(c, sq) ? pickTable(c) : ''}` : '');
/** Whether the coach's order is what decides it. @param {Career} c @param {Squad} sq */
function picked(c, sq) { return !sq.indiv && !sq.unattached && (sq.runs || sq.why === 'not-selected') && !(c.trial?.s === c.season && c.trial.seven); }

/** Where recruiting stands, for the row it's behind @param {Career} c */
export function recruitPeek(c) {
  const r = R.ensureRecruit(c), com = r.committed ? programById(r.committed) : null, un = R.unread(c), offers = Object.keys(r.offers).length;
  if (com) return `Committed to ${esc(com.name)}`;
  if (c.year < 2 && !r.inbox.length) return 'Starts sophomore year';
  const watching = Object.values(r.interest).filter((v) => Number(v) >= 20).length;
  return [un ? `${un} new letter${un === 1 ? '' : 's'}` : '', offers ? `${offers} offer${offers === 1 ? '' : 's'}` : '', `${watching} watching`].filter(Boolean).join(', ');
}
/** @param {Career} c */
export function recruitPanel(c) {
  const r = R.ensureRecruit(c);
  if (c.year < 2 && !r.inbox.length) return panel('Recruiting', '<p class="muted">Coaches start watching sophomore year.</p>');
  const offers = Object.keys(r.offers).length, watching = Object.values(r.interest).filter((v) => Number(v) >= 20).length, un = R.unread(c);
  const com = r.committed ? programById(r.committed) : null;
  return panel('', `<div class="fc-h"><h3>Recruiting</h3><span class="stars" title="Recruit rating">${stars(R.recruitStars(R.recruitScore(c)))}</span></div>
    <div class="rstats"><div><b class="num">${watching}</b><span>watching</span></div><div><b class="num">${offers}</b><span>offer${offers === 1 ? '' : 's'}</span></div><div><b class="num">${r.visitsLeft}</b><span>visits left</span></div></div>
    ${com ? `<p class="selline">Committed to <b>${esc(com.name)}</b>.</p>` : ''}${inboxHtml(c, 3)}
    <button class="btn dark" data-act="recruit" style="margin-top:12px;width:100%">Recruiting board${un ? ` <span class="badge">${un} new</span>` : ''}</button>`, ' class="panel recruit-panel"').replace('class="panel" class="panel recruit-panel"', 'class="panel recruit-panel"');
}

/** @param {Career} c */
function redshirtRow(c) {
  if (K.canRedshirt(c)) return `<div class="btn-row" style="margin-top:10px"><button class="btn small" data-act="redshirt">Redshirt this season</button>${(K.mySpot(c) ?? 0) > 9 ? '<span class="muted" style="font-size:14px">Coach suggests it.</span>' : ''}</div>`;
  return c.redshirt && !c.history.some((h) => h.s === c.season && h.place && !h.unattached) ? '<div class="btn-row" style="margin-top:10px"><button class="btn small ghost" data-act="unredshirt">Cancel redshirt</button></div>' : '';
}
/** @typedef {{ ath: Athlete, me?: boolean, out?: string }} DepthRow */
/**
 * The school in a line: division, prestige, academics, campus life, facilities (and the fund toward the next
 * upgrade) and climate, as they are in this career.
 * @param {Career} c @param {import('../game/programs.js').Program} p
 */
function schoolLine(c, p) {
  const bank = c.schools?.[p.id]?.bank ?? 0;
  const fund = p.facilities < 4 && bank > 0 ? `, ${Math.min(99, Math.round((bank / UPGRADE) * 100))}% funded toward an upgrade` : '';
  return `${DIVISIONS[p.div].label}. Prestige ${prestigeOf(p, c.sex)}, academics ${gradeLabel(p.acad).toLowerCase()} (${p.acad}), `
    + `campus life ${gradeLabel(p.life).toLowerCase()} (${p.life}), facilities ${facilitiesLabel(p.facilities).toLowerCase()}${fund}. ${climateOf(p)}.`;
}
/** @param {Career} c @param {import('../game/programs.js').Program} p */
export function programPanel(c, p) {
  const ph = PHILOSOPHY[p.phil], cu = CULTURE[p.culture];
  /** @type {DepthRow[]} */
  const rows = [...K.depthChart(c)];
  if (c.redshirt || c.ath.injury) rows.push({ ath: c.ath, me: true, out: c.redshirt ? 'RS' : 'Inj' });
  const show = rows.slice(0, 10), mine = rows.find((x) => x.me);
  if (!show.some((x) => x.me) && mine) show.push(mine);
  /** @param {DepthRow} x */
  const li = (x) => {
    const i = rows.indexOf(x);
    return `<li class="${x.me ? 'me' : ''} ${i === 6 ? 'cut' : ''}"><span class="dn">${x.out ?? i + 1}</span><span class="nm">${esc(fullName(x.ath))}${x.me ? ' (you)' : ` <small class="muted">${['', 'Fr', 'So', 'Jr', 'Sr'][Math.min(4, x.ath.yr ?? 1)]}</small>`}</span><span class="fd ${formLabel(freshness(x.ath)).tone}" title="Form ${sgn(freshness(x.ath))}"></span><b>${ovr(x.ath.a)}</b></li>`;
  };
  return panel('', `<div class="fc-h"><h3>${esc(p.name)}</h3><span class="tag">${ordinal(K.pollRank(c))} nationally</span></div>
    <p class="pmeta">Coach ${esc(coachOf(c, p))}, <b>${esc(ph.label)}</b>, ${esc(cu.label)} team, ${esc(scholLabel(c.schol))}${c.transfers ? ', transfer' : ''}</p>
    <p class="muted" style="font-size:14px;margin:4px 0 10px">${esc(ph.detail)}</p>
    <p class="muted" style="font-size:14px;margin:0 0 10px" data-school>${esc(schoolLine(c, p))}</p>
    <span class="label">Depth chart</span><ol class="depth">${show.map(li).join('')}</ol>${redshirtRow(c)}`);
}

/** @param {Career} c */
export function pollPanel(c) {
  const poll = /** @type {{ me?: boolean, rank: number, name: string, colors: string[] }[]} */ (/** @type {unknown} */ (K.collegePoll(c)));
  const top = poll.slice(0, 10), me = poll.find((x) => x.me);
  if (me && !top.includes(me)) top.push(me);
  return panel('National poll', `<ol class="depth poll">${top.map((x) => `<li class="${x.me ? 'me' : ''}"><span class="dn">${x.rank}</span><span class="nm"><span class="swatch" style="background:${x.colors[0]}"></span>${esc(x.name)}</span><span></span><b></b></li>`).join('')}</ol>`);
}

// --- the week ------------------------------------------------------------------------------
/** @param {number} r */
function riskLevel(r) {
  if (r < 0.02) return 'low';
  if (r < 0.06) return 'moderate';
  return r < 0.12 ? 'high' : 'very high';
}
/** @param {{ p: number, up?: { to: number, name: string } | null, most?: { load: number, name: string } | null, ahead?: number } | null} wr */
export function riskLine(wr) {
  if (!wr) return 'Injured.';
  const up = wr.up && wr.up.to >= 1.5 ? ` ${cap(wr.up.name)} goes to ${niggleLevel(wr.up.to)} of 5.` : '';
  if (wr.p > 0) return `Injury risk this week: ${riskLevel(wr.p)} (${(wr.p * 100).toFixed(1)}%).${up}`;
  // nothing can give way this week: an injury always comes after a niggle flares (3 of 5)
  const ahead = wr.ahead ?? 0;
  const next = ahead >= 0.9 ? ' Keep this plan and an injury is likely within four weeks.'
    : ahead >= 0.005 ? ` Keep this plan and it's about ${(ahead * 100).toFixed(0)}% over the next four weeks.` : '';
  const most = wr.most && wr.most.load >= 1 && !up ? ` Most loaded: ${wr.most.name}, ${niggleLevel(wr.most.load)} of 5.` : '';
  return `Injury risk this week: none.${up}${most}${next}`;
}
/** @param {Career} c */
export function nextMeetLine(c) {
  const nx = c.sched.slice(c.wi + 1).find((x) => x.type === 'meet' && !K.meetSkipped(c, x)), m = K.meetOf(nx);
  if (!nx || !m) return 'No more meets.';
  const at = (m.track ? T.venueName(m) : courseOf(m.course)?.name) ?? '';
  return `Next meet: ${m.name}${m.name.includes(at) ? '' : ` at ${at}`}, week ${nx.week}.`; // (not "Cinque Mulini at Cinque Mulini")
}
/**
 * What a week (or weeks) did: a week's report, or the sum of several.
 * @typedef {{ gains: Record<string, number>, injured: number, events: string[], injury?: unknown, body?: Line[],
 *   src?: import('../game/careerWeek.js').WeekReport['src'], workouts?: import('../game/workouts.js').Workout[] }} WeekReport
 * @param {WeekReport} rep @returns {Line[]}
 */
export function gainLines(rep) {
  /** @type {Line[]} */
  const lines = [];
  const gt = TR.gainText(rep);
  const brief = TR.gainBrief(rep);
  if (gt || brief) lines.push({ t: gt ?? brief, k: 'good', brief, w: 2.2 });
  if (rep.injured && !rep.injury) lines.push({ t: `Injured for ${wks(rep.injured)}.`, k: 'bad' });
  for (const l of rep.body ?? []) lines.push({ ...l, w: 3 });
  for (const t of rep.events) lines.push({ t, w: 2 });
  return lines;
}

// --- the body: niggles and injuries ----------------------------------------------------------
/** @param {Career} c */
export function healthMeter(c) {
  const a = c.ath;
  if (a.injury > 0) return { v: 0.12, warn: true, txt: `Out, ${a.injury} wk` };
  /** @type {{ level: number, load: number } | null} */
  const w = worstNiggle(a);
  if (w && w.level >= 2) return { v: clamp(1 - w.load / 6, 0.15, 1), warn: w.level >= 3, txt: `Sore, ${w.level}/5` };
  return { v: 1, warn: false, txt: w?.level === 1 ? 'Tight' : 'Healthy' };
}

/** @param {Career} c @param {Meet} meet */
export function hurtLine(c, meet) {
  /** @type {{ why: string[], pen: number } | null} */
  const h = K.hurtPenalty(c);
  if (!h) return '';
  return `<p class="selline out">Racing on ${esc(h.why.join(' and '))} costs about ${K.formSeconds(h.pen, Number(meetDist(c, meet)), c.sex, c.tier)} s and makes it worse.</p>`;
}

/** @param {Career} c */
export function niggleCard(c) {
  const a = c.ath, b = a.body;
  if (!b.flare || a.injury > 0) return '';
  const s = b.flare.site, L = niggleLevel(b.load[s]), nm = siteName(a, s);
  const why = topCauses(a, s, 2).map((k) => CAUSE[k]);
  const I = /** @type {InjuryDef} */ (INJ[injuryFor(s) ?? '']);
  const ch = Math.round((K.weekRisk(c, c.plan, { mode: 'train' })?.p ?? 0) * 100);
  const raceSec = K.formSeconds(0.003 * Math.max(1, L - 1), Number(nextDist(c)), c.sex, c.tier);
  return `<div class="formbox bad" id="niggle"><div class="fb-num"><span class="label">Niggle</span><b class="num">${L}/5</b><span class="tag red">${esc(cap(NIGGLE_WORD[L]))}</span></div><div class="fb-txt">
    <p><b>${esc(cap(nm))} is ${esc(NIGGLE_WORD[L])}, ${L} of 5.</b> ${why.length ? `From ${esc(becauseOf(why))}. ` : ''}It could turn into ${esc(injuryName(injuryFor(s) ?? ''))} and put you out for ${I.min}–${I.max} weeks.</p>
    <div class="plan-grid">
      <button class="plan" data-niggle="rest"><b>Rest it</b><span>About ${wks(K.settleWeeks(c, 'rest', s))} with no racing. The quickest fix.</span></button>
      <button class="plan" data-niggle="cross"><b>Cross-train</b><span>About ${wks(K.settleWeeks(c, 'cross', s))}, and you can race.</span></button>
      <button class="plan" data-niggle="train"><b>Train through it</b><span>${ch ? `${ch}% chance` : 'Little chance'} of an injury this week, and it costs about ${raceSec} s a race.</span></button>
    </div></div></div>`;
}

/** @param {Career} c */
export function rehabCard(c) {
  const a = c.ath, inj = a.body.inj;
  if (!inj || !(a.injury > 0)) return '';
  const I = /** @type {InjuryDef} */ (INJ[inj.type] ?? INJ.knock);
  const back = (/** @type {keyof typeof REH} */ p) => Math.max(1, Math.ceil(inj.left / REH[p].heal - 1e-6));
  const cost = /** @type {{ text: string }} */ (K.physioCost(c));
  const where = inj.site ? siteName(a, inj.site) : '';
  const opt = (/** @type {keyof typeof REH} */ p, /** @type {string} */ extra = '') => `<button class="plan ${inj.chosen && inj.plan === p ? 'on' : ''}" data-rehab="${p}"><b>${esc(REH[p].label)}</b><span>Back in ${wks(back(p))}. −${fitPct(REH[p].fit)}% fitness a week.${extra}</span></button>`;
  return `<div class="formbox bad" id="rehab"><div class="fb-num"><span class="label">Injured</span><b class="num">${a.injury} wk</b><span class="tag red">${esc(I.label)}</span></div><div class="fb-txt">
    <p><b>${esc(I.label)}${where ? ` (${esc(where)})` : ''}${inj.re ? ', again' : ''}.</b> ${inj.cause ? `From ${esc(CAUSE[inj.cause] || inj.cause)}. ` : ''}${wks(a.injury)} to go.${inj.chosen ? '' : ' <b>Pick a rehab plan.</b>'}</p>
    <div class="plan-grid">${opt('rest')}${opt('cross')}${opt('physio', ` ${esc(cap(cost.text))}.`)}</div>
    <p class="muted" style="font-size:14px;margin:10px 0 0"><button class="btn small ghost" data-act="back-early" style="min-height:30px;padding:2px 10px">Come back now</button></p>
  </div></div>`;
}

/** @param {Record<string, number>} load @param {string[]} sites @param {boolean} inj */
function bodyTag(load, sites, inj) {
  if (inj) return '<span class="tag red">Injured</span>';
  if (sites.some((s) => load[s] >= 3)) return '<span class="tag red">Niggle</span>';
  return sites.some((s) => load[s] >= 2) ? '<span class="tag">Sore</span>' : '';
}
/** @param {import('./screenTypes.js').Body} b @param {string} s */
function siteMode(b, s) {
  if (s !== b.modeSite) return '';
  if (b.mode === 'train') return ', training through it';
  return `, ${b.mode === 'rest' ? 'resting it' : 'cross-training'}`;
}
/** @param {Career['ath']} a @param {{ type: string, site?: string | null } | null | undefined} inj */
const injLine = (a, inj) => (inj ? `<p class="selline out" style="margin:0 0 8px"><b>${esc(INJ[inj.type]?.label ?? '')}</b>${inj.site ? ` (${esc(siteName(a, inj.site))})` : ''}, ${wks(a.injury)} to go.</p>` : '');
/** @param {Career['ath']} a @param {import('./screenTypes.js').Body} b @param {boolean} hasInj */
function modeLine(a, b, hasInj) {
  if (hasInj || b.mode === 'train' || !b.modeSite) return '';
  const alt = b.mode === 'rest' ? ['cross', 'Cross-train instead'] : ['rest', 'Rest instead'];
  return `<p class="selline" style="margin:10px 0 0">${b.mode === 'rest' ? 'Resting' : 'Cross-training'} until your ${esc(siteName(a, b.modeSite))} settles. <button class="btn small ghost" data-niggle="train" style="min-height:30px;padding:2px 10px">Back to full training</button> <button class="btn small ghost" data-niggle="${alt[0]}" style="min-height:30px;padding:2px 10px">${alt[1]}</button></p>`;
}
/** What's sore, for the row the body is behind @param {Career} c @returns {{ peek: string, warn: boolean }} */
export function bodyPeek(c) {
  const a = c.ath, b = a.body, inj = a.injury > 0 ? b.inj : null;
  const sites = Object.keys(SITES).filter((s) => b.load[s] >= 1).sort((x, y) => b.load[y] - b.load[x]);
  if (inj) return { peek: `${esc(INJ[inj.type]?.label ?? 'Injured')}, ${wks(a.injury)} to go`, warn: true };
  return { peek: sites.map((s) => `${esc(cap(siteName(a, s)))} ${niggleLevel(b.load[s])} of 5`).join(', ') || 'Nothing sore', warn: sites.some((s) => niggleLevel(b.load[s]) >= 3) };
}
/** @param {Career} c */
export function bodyPanel(c) {
  const a = c.ath, b = a.body;
  const sites = Object.keys(SITES).filter((s) => b.load[s] >= 1).sort((x, y) => b.load[y] - b.load[x]);
  const m = /** @type {{ mul: number }} */ (K.bodyMods(c)), prog = K.program(c), inj = a.injury > 0 ? b.inj : null;
  const rows = sites.map((s) => {
    const L = niggleLevel(b.load[s]), why = topCauses(a, s, 2).map((k) => CAUSE[k]);
    return `<div class="niggle-row" style="padding:7px 0;border-bottom:1px solid var(--line)"><div style="display:grid;grid-template-columns:minmax(0,8.5em) minmax(0,1fr) auto;gap:10px;align-items:center"><b style="font-size:15px">${esc(cap(siteName(a, s)))}</b><span class="meter"><span class="bar ${L >= 3 ? 'warn' : ''}" style="display:block"><i style="width:${clamp(b.load[s] / 5, 0, 1) * 100}%"></i></span></span><b class="num" style="font:700 17px var(--cond);white-space:nowrap">${L} of 5</b></div><small class="muted" style="display:block;font-size:13px;margin-top:2px">${esc(cap(NIGGLE_WORD[L]))}${why.length ? `, from ${esc(becauseOf(why))}` : ''}${siteMode(b, s)}</small></div>`;
  }).join('');
  const season = bodyHist(c, { s: c.season, part: c.part }).filter((h) => h.kind === 'injury');
  const modNote = prog && (m.mul < 0.95 || m.mul > 1.05) ? `<p class="muted" style="font-size:13px;margin:8px 0 0">Niggles build ${m.mul < 0.95 ? 'slower' : 'faster'} here.</p>` : '';
  const foot = `${b.spent ? `<p class="muted" style="font-size:13px;margin:6px 0 0">Physical therapy: $${b.spent.toLocaleString('en-US')}</p>` : ''}${season.length ? `<p class="muted" style="font-size:13px;margin:6px 0 0">This season: ${season.map((h) => `${esc(injuryName(h.type))} (W${h.w})`).join(', ')}.</p>` : ''}`;
  return `<div class="panel body-panel"><div class="fc-h"><h3>Body</h3>${bodyTag(b.load, sites, !!inj)}</div>
    ${injLine(a, inj)}${rows || (inj ? '' : '<p class="muted" style="margin:0">Nothing sore.</p>')}${modeLine(a, b, !!inj)}${modNote}${foot}
    <details class="roster-peek" style="margin-top:8px"><summary>How niggles work</summary><p class="muted" style="font-size:13px;margin:6px 0 0">Hard, fast or sudden training adds to a niggle and easy weeks take it away. When one gets to 3 you decide what to do about it, and at 5 it's an injury.</p></details>
  </div>`;
}

/**
 * A line of the body's history: an injury or a niggle that flared.
 * @typedef {{ kind: string, s: number, w: number, type: string, site?: string, side?: string, re?: boolean, cause?: string,
 *   out?: number, early?: number, plans?: Record<string, number>, weeks?: number, tier: string, part?: string, level: number,
 *   why?: string[], choice?: string }} BodyEvent
 */
export const bodyHist = /** @type {(c: Career, o?: { s?: number | null, part?: string | null }) => BodyEvent[]} */ (/** @type {unknown} */ (K.bodyHistory));
/** @type {Partial<Record<string, string>>} */
const CHOICE = { rest: 'rested it', cross: 'cross-trained', train: 'trained through it' };
/** @type {Partial<Record<string, string>>} */
const LVL = { hs: 'HS', college: 'College', pro: 'Pro' };
/** @param {Record<string, number> | undefined} p */
const plans = (p) => (p ? Object.entries(p).map(([k, n]) => `${DOING[k]?.doing ?? k} ${n} wk`).join(', ') : '');
/** @param {BodyEvent} h */
const where = (h) => `${h.side ?? 'left'} ${(h.site ? SITE[h.site]?.name : undefined) ?? h.site}`;
/** @param {BodyEvent} h @param {boolean} career */
function injuryLi(h, career) {
  const outFor = h.out != null ? `Out ${wks(h.out)}${h.early ? `, back ${wks(h.early)} early` : ''}${h.plans ? ` (${esc(plans(h.plans))})` : ''}.` : `Out about ${wks(h.weeks ?? 0)}.`;
  const out = h.out === 0 && h.early ? `Back at once, ${wks(h.early)} early.` : outFor;
  const cause = h.cause ? `From ${esc(CAUSE[h.cause] ?? h.cause)}. ` : '';
  const ctx = career ? ` ${LVL[h.tier] ?? ''}${h.part === 'track' ? ' track' : ''}, week ${h.w}.` : '';
  return `<li><span class="wk">${career ? `S${h.s}` : `W${h.w}`}</span><span class="t"><b>${esc(INJ[h.type]?.label ?? 'Injury')}</b>${h.site ? ` (${esc(where(h))})` : ''}${h.re ? ', again' : ''}<small>${cause}${out}${ctx}</small></span><span class="rs"><span class="tag red">${h.out ?? h.weeks} wk</span></span></li>`;
}
/** @param {BodyEvent} h */
const niggleLi = (h) => `<li><span class="wk">W${h.w}</span><span class="t">${esc(cap(where(h)))} ${esc(NIGGLE_WORD[h.level] || 'sore')} (${h.level} of 5)<small>${h.why?.length ? `From ${esc(becauseOf(h.why))}. ` : ''}${h.choice ? `You ${CHOICE[h.choice]}.` : 'No decision recorded.'}</small></span><span class="rs"><span class="tag">Niggle</span></span></li>`;
/** @param {Career} c @param {BodyEvent[]} list @param {string} title @param {{ career?: boolean }} [o] */
export function bodySeasonPanel(c, list, title, { career = false } = {}) {
  if (!list.length) return career ? '' : panel(esc(title), '<p class="muted" style="margin:0">No injuries, and nothing worse than a sore spot.</p>');
  const out = list.filter((h) => h.kind === 'injury').reduce((s, h) => s + (h.out ?? h.weeks ?? 0), 0);
  return panel('', `<div class="fc-h"><h3>${esc(title)}</h3>${out ? `<span class="tag red">${wks(out)} out</span>` : ''}</div><ul class="sched">${list.map((h) => (h.kind === 'injury' ? injuryLi(h, career) : niggleLi(h))).join('')}</ul>${career && c.ath.body.spent ? `<p class="muted" style="font-size:13px;margin:6px 0 0">Physical therapy bills: $${c.ath.body.spent.toLocaleString('en-US')}.</p>` : ''}`);
}
