// The pages at the end of something: a season, high school, and college. What you ran, how far you've come, what you've won.

import { esc, fmtTime, list, ordinal } from '../util.js';
import { fullName } from '../sim/athlete.js';
import { courseById, eventName } from '../data/courses.js';
import { isBetter, markOf, markText } from '../data/marks.js';
import * as K from '../game/career.js';
import * as R from '../game/recruiting.js';
import * as RV from '../game/rivals.js';
import * as H from '../game/howFar.js';
import * as O from '../game/offers.js';
import * as PL from '../game/proLife.js';
import { honorText, partHonors, performanceOf } from '../game/awards.js';
import { conferenceOf } from '../game/programs.js';
import { MOST, bestFinishes, counts, wonAt } from '../game/won.js';
import { act, bookPage, part, row, sec } from './logbook.js';
import { onPage, plural } from './pageKit.js';
import { bigTimes, nth, ratingsFar } from './careerBook.js';
import { bodyHist, bodySeasonPanel, WHY_SHORT } from './careerPanels.js';
import { markCell, whyTrack } from './careerTrack.js';
import { leads, rivalsList } from './rivals.js';

/** @typedef {import('./pageKit.js').App} App @typedef {import('./pageKit.js').Career} Career @typedef {Career['history'][number]} Row */
/** @typedef {import('../game/howFar.js').Part} Part */

/** @type {Record<Part, string>} */
export const PART_IS = { xc: 'Cross country', indoor: 'Indoor track', outdoor: 'Outdoor track' };

// --- a season
/** Every race of it, the wins marked. @param {Row[]} rows */
function racesHtml(rows) {
  const li = rows.map((h) => {
    const place = h.track ? h.venue ?? '' : courseById(String(h.course ?? ''))?.name ?? '', at = [h.track && h.event ? eventName(h.event) : '', place === h.meet ? '' : place, h.place ? `of\u00a0${h.of}` : ''].filter(Boolean).join(', ');
    const end = !h.place ? `<b>${h.track ? whyTrack(h.why) : (h.why ? WHY_SHORT[h.why] : undefined) ?? 'DNS'}</b>` : h.track ? `<b>${markCell(h)}</b>` : `<b>${fmtTime(h.time)}</b>${h.teamPlace ? `<small>Team ${ordinal(h.teamPlace)}</small>` : ''}`;
    return `<div class="rc${h.place === 1 ? ' k' : ''}"><span class="p">${nth(h.place)}</span><span><b>${esc(h.meet)}</b><small>${esc(at)}${h.hurt ? ', raced hurt' : ''}</small></span><span class="t">${end}</span></div>`;
  }).join('');
  return sec('Your races', li || '<p class="muted">No races this season.</p>');
}
/** What it won: the honors, then the titles they don't name. @param {Career} c @param {Part} p @param {string} none what to say when there's nothing */
function honorsHtml(c, p, none) {
  const hon = partHonors(c, c.season, p), meets = new Set(c.history.filter((h) => h.s === c.season && !!h.track === (p !== 'xc')).map((h) => h.meet));
  const t = c.trophies.filter((x) => x.s === c.season && !!x.track === (p !== 'xc') && meets.has(x.title) && (x.team || !hon.some((h) => h.meet === x.title)));
  const rows = hon.map((h) => row(esc(honorText({ ...h, place: null })), h.place ? `${ordinal(h.place)}, ${esc(h.meet ?? '')}` : '')).join('') + t.map((x) => row(esc(x.label))).join('');
  return rows ? sec('Honors', rows) : none ? sec('Honors', `<p>${none}</p>`) : '';
}
/** @param {Career} c @param {Part} p */
function bestHtml(c, p) {
  const b = performanceOf(c, c.season, p), h = b?.h;
  if (!b || !h) return '';
  const flat = h.rating && !h.track ? `, worth ${fmtTime(h.rating.t5, 0)} on a flat 5K` : '';
  return sec('Best race', row(`${esc(h.meet)}${h.track ? `, ${esc(eventName(h.event))}` : ''}`, `${ordinal(h.place ?? 0)} ${h.track ? `with ${markText(String(h.event), markOf(String(h.event), /** @type {any} */ (h)), { tier: h.tier })}` : `in ${fmtTime(h.time, 1)}`}${flat}${b.careerBest ? '. Your best ever' : ''}`, `<span title="Rating">${b.pts}</span>`), c.grp ? '' : act('data-sec="book"', 'All your best'));
}
/**
 * The season's two pages. @param {Career} c @param {Part} p @param {Row[]} rows @param {{ top: string, line: string }} o top: a contract, a goal, the last week's report; line: what to say when nothing was won
 */
export function seasonPages(c, p, rows, { top, line }) {
  const f = H.seasonFar(c), far = f ? sec('How far you\'ve come', `<div class="wk1"><span>Week 1</span><span>Now</span></div>${bigTimes(f.from, f.to, 'on a flat 5K')}${ratingsFar(c, f.a)}`) : '';
  return {
    left: part('races', racesHtml(rows)),
    right: part('prog', top + far) + part('honors', honorsHtml(c, p, line)) + part('prog', bestHtml(c, p) + (c.grp ? '' : `<div class="ph">${act('data-sec="more"', 'The rest of your book')}</div>`)) + part('body', bodySeasonPanel(c, bodyHist(c, { s: c.season, part: c.part }), 'Injuries')),
    tabs: /** @type {[string, string][]} */ ([['prog', 'Progress'], ['races', 'Races'], ['honors', 'Honors'], ['body', 'Body']]),
  };
}

// --- high school and college
const NUM = ['', 'one year', 'two years', 'three years', 'four years', 'five years', 'six years'];
const CLASS = ['Freshman', 'Sophomore', 'Junior', 'Senior'], SHORT = ['Fr', 'So', 'Jr', 'Sr'];
const cap = (/** @type {string} */ t) => t[0].toUpperCase() + t.slice(1);
const by = (/** @type {number} */ d) => (d < 60 ? `${Math.round(d)} s` : fmtTime(d, 0));

/** What someone in the sprints, jumps, throws or multis had for marks in the first year and the last. @param {Career} c @param {'hs' | 'college'} tier @param {H.Year[]} years */
function marksFar(c, tier, years) {
  const a = years[0]?.s, b = years.at(-1)?.s, evs = [...new Set(c.history.filter((h) => h.tier === tier && h.event && !h.relay).map((h) => String(h.event)))];
  const best = (/** @type {number | undefined} */ s, /** @type {string} */ ev) => c.history.filter((h) => h.tier === tier && h.s === s && String(h.event) === ev && h.place).flatMap((h) => markOf(ev, /** @type {any} */ (h)) ?? []).reduce((/** @type {number | null} */ m, v) => (m === null || isBetter(ev, v, m) ? v : m), null);
  return a === b ? [] : evs.flatMap((ev) => { const x = best(a, ev), y = best(b, ev); return x !== null && y !== null ? [{ t: eventName(ev), x: markText(ev, x, { tier }), y: markText(ev, y, { tier }), d: '', guess: false }] : []; });
}
/** @param {Career} c @param {'hs' | 'college'} tier @param {H.Year[]} years @param {string[]} names */
function farHtml(c, tier, years, names) {
  const L = c.grp ? marksFar(c, tier, years) : H.timesOf(c, tier).map((x) => { const n = x.flat ? 0 : 1, d = x.flat ? Math.floor(x.from) - Math.floor(x.to) : x.from - x.to; return { t: x.flat ? '5K<span class="pc"> on a flat course</span>' : eventName(x.ev), x: fmtTime(x.from, n), y: fmtTime(x.to, n), d: d > 0.05 ? by(d) : '–', guess: !x.raced }; });
  if (!L.length) return '';
  return sec('How far you\'ve come', `<div class="im h${c.grp ? ' im3' : ''}"><span>Best ${c.grp ? 'marks' : 'times'}</span><span>${names[0]}</span><span>${names.at(-1)}</span>${c.grp ? '' : '<span>Faster by</span>'}</div>${L.map((x) => `<div class="im${c.grp ? ' im3' : ''}"><b>${x.t}</b><span>${x.x}</span><b class="bg">${x.y}</b>${c.grp ? '' : `<em>${x.d}</em>`}</div>`).join('')}${L.some((x) => x.guess) ? `<p class="muted">${L.filter((x) => x.guess).map((x) => x.t).join(', ')}: not raced both years, so what you'd run in a time trial.</p>` : ''}`);
}
/** @param {Career} c @param {'hs' | 'college'} tier @param {H.Year[]} years @param {string[]} names */
function yearsHtml(c, tier, years, names) {
  const top = H.bestYear(years), hs = tier === 'hs', p = K.program(c), conf = p ? conferenceOf(p).short : 'Conference', t5 = hs && !c.grp;
  const cols = hs ? ['State', 'Wins', t5 ? 'Best flat 5K' : 'Races'] : [p?.div === 'NAIA' ? 'NAIA' : 'NCAA', conf, 'Wins'];
  const cells = (/** @type {H.Year} */ y) => (hs ? [nth(y.big), y.wins, `<b>${t5 ? (y.t5 ? fmtTime(y.t5, 0) : '–') : y.races}</b>`] : [nth(y.big), nth(y.conf), `<b>${y.wins}</b>`]);
  return sec('Year by year', `<div class="yr h"><span>Year</span>${cols.map((x) => `<span>${esc(x)}</span>`).join('')}</div>${years.map((y, i) => `<div class="yr${y === top && years.length > 1 ? ' k' : ''}"><b>${names[i]}</b>${cells(y).map((x) => `<span>${x}</span>`).join('')}</div>`).join('')}`);
}
/** What you've won, repeats once with the years. @param {Career} c @param {'hs' | 'college'} tier @param {H.Year[]} years @param {string[]} names @param {boolean} all */
export function wonHtml(c, tier, years, names, all) {
  const w = wonAt(c, tier), n = counts(w), at = new Map(years.map((y, i) => [y.s, i]));
  const when = (/** @type {number[]} */ ss, /** @type {readonly string[]} */ N, /** @type {string} */ sep) => { const l = ss.flatMap((s) => { const i = at.get(s); return i === undefined ? [] : [N[i] ?? names[i]]; }); return l.length === years.length && l.length > 2 ? `All ${NUM[l.length] ?? 'years'}` : l.map((x, i) => (i && sep === 'full' ? x.toLowerCase() : x)).join(', '); };
  const short = names[0] === CLASS[0] ? SHORT : names;
  const li = (/** @type {import('../game/won.js').Won} */ x) => `<div class="wn"><b>${esc(x.t)}</b><span class="pc">${when(x.years, names, 'full')}</span><span class="ph">${x.years.length > 1 ? when(x.years, short, '') : when(x.years, names, '')}</span></div>`;
  const group = (/** @type {string} */ t, /** @type {import('../game/won.js').Won[]} */ l, /** @type {number} */ most) => (l.length ? `<div class="gh">${t}</div>${l.slice(0, all ? undefined : most).map(li).join('')}` : '');
  if (!n.all) {
    const best = bestFinishes(c, tier);
    return best.length ? sec('Your best finishes', best.map(({ t, h }) => `<div class="wn"><b>${esc(t)}</b><span>${ordinal(h.place ?? 0)} of ${h.of}</span></div>`).join('')) : '';
  }
  return sec('What you\'ve won', group('Races', w.races, MOST.races) + group('With the team', w.team, MOST.team) + group('Honors', w.honors, MOST.honors), n.all > n.shown ? act('data-x="won"', all ? 'Show fewer' : `Show all ${n.all}`) : '');
}
/** What comes next, in a line. @param {Career} c @param {'hs' | 'college'} tier */
function nextHtml(c, tier) {
  if (tier === 'hs') {
    const l = R.signingOptions(c).filter((o) => !o.walkOn), full = l.filter((o) => o.schol === 'full').length;
    return sec('Next', l.length ? row(`${plural(l.length, 'college')} want${l.length === 1 ? 's' : ''} you`, `${full ? `${plural(full, 'full scholarship')}. ` : ''}Junior college is open too.`) : row('No college has offered a scholarship', 'You can walk on, or start at a junior college.'));
  }
  const l = O.own(c) ? O.offers(c) : null;
  if (!l) return sec('Next', row(esc(K.proOffer(c).club.name), K.proOffer(c).sponsored ? 'They want you to turn pro.' : 'You can run for them unsponsored.'));
  const best = Math.max(...l.map((d) => d.pay));
  return sec('Next', l.length ? row(`${plural(l.length, 'club')} want${l.length === 1 ? 's' : ''} you`, `${esc(list(l.map((d) => O.clubOf(d).name)))}. ${l.length > 1 ? 'The best pays' : 'It pays'} ${PL.usd(best)}`) : row('No club has called', c.grp ? '' : 'You can keep running and earn a contract.'));
}

/**
 * High school or college is over. @param {App} app @param {Career} c @param {'hs' | 'college'} tier
 * @param {{ go: () => void, retire?: () => void, section: (k: string) => { left: string, right?: string, tabs?: [string, string][] }, after?: () => void }} o section: the record book's and the seasons' pages
 * @param {{ at?: string, all?: boolean, open?: string }} [s]
 */
export function overPage(app, c, tier, o, s = {}) {
  const years = H.yearsOf(c, tier), hs = tier === 'hs', at = s.at ?? 'four', again = (/** @type {typeof s} */ n) => overPage(app, c, tier, o, { ...s, ...n });
  const names = years.map((y, i) => (years.length <= 4 && (hs ? CLASS[y.year - 1] : CLASS[i])) || `Year ${i + 1}`), n = NUM[years.length] ?? plural(years.length, 'year');
  const races = years.reduce((t, y) => t + y.races, 0), wins = years.reduce((t, y) => t + y.wins, 0), sum = `${plural(races, 'race')}, ${plural(wins, 'win')}`, moved = !hs && (c.transfers ?? 0) > 0;
  const near = [...RV.active(c)].sort((a, b) => { const g = (/** @type {typeof a} */ r) => { const h = c.h2h[r.ath.id]; return h ? h.w + h.l : 0; }; return g(b) - g(a); });
  const two = near.length ? sec('Rivals', near.slice(0, 2).map((rv) => row(`${esc(fullName(rv.ath))}, ${esc(rv.team.name)}`, esc(leads(c, rv)))).join(''), act('data-x="rivals"', hs ? 'Where they signed' : 'All your rivals')) : '';
  const L = rivalsList(c, s.open, { signed: hs }), rest = `<div class="ph acts">${act('data-x="book"', 'Record book')} ${act('data-x="seasons"', 'Seasons')}</div>`;
  const rivals = at === 'rivals' ? { left: part('rivals', `<div class="lst">${L.list}</div>`), right: part('rivals', `<div class="det on">${act('class="lk back-lst" data-x="list"', '← All rivals')}${L.page}</div>`), tabs: undefined } : null;
  const pages = rivals ?? (at === 'four' ? {
    left: part('four', farHtml(c, tier, years, names) + yearsHtml(c, tier, years, names)) + part('rivals', two),
    right: part('won', wonHtml(c, tier, years, names, !!s.all) + rest) + part('four', nextHtml(c, tier)),
    tabs: /** @type {(readonly [string, string] | false)[]} */ ([['four', years.length === 4 ? 'Four years' : 'Your years'], ['won', 'Honors'], !!two && ['rivals', 'Rivals']]),
  } : o.section(at));
  bookPage(app, {
    ...pages, title: hs ? 'High school is over' : 'College is over', phone: { title: hs ? 'High school is over' : 'College is over', lines: `${moved ? `${cap(n)} in college` : `${cap(n)} at ${esc(c.team.name)}`}<br>${sum}` },
    lines: `${esc(fullName(c.ath))}<br>${moved ? `College, ${n}` : `${esc(c.team.name)}, ${n}`}<br>${sum}`, screen: `over-${tier}:${at}`, open: !!s.open, crumbs: at === 'four' ? '' : `<span class="ph">${act('data-x="four"', '← Back')}</span>`,
    nav: [{ k: 'four', t: years.length === 4 ? 'Four years' : 'Your years' }, { k: 'book', t: 'Record book' }, { k: 'seasons', t: 'Seasons' }, ...(near.length ? [{ k: 'rivals', t: 'Rivals' }] : [])], at, onNav: (k) => again({ at: k, open: undefined }),
    foot: `<button class="btn go" data-x="go">${hs ? 'Go to signing day' : 'See your offers'}</button>${o.retire ? '<button class="btn" data-x="retire">Retire</button>' : ''}`,
  });
  o.after?.();
  onPage({ click: (b) => {
    const x = b.dataset.x;
    if (x === 'go') { c.ended = tier; K.saveCareer(c); o.go(); } else if (x === 'retire') o.retire?.();
    else if (x === 'won') again({ all: !s.all });
    else if (x === 'list') again({ open: undefined });
    else if (x) again({ at: x, open: undefined });
    else if (b.dataset.rv) { again({ open: b.dataset.rv }); document.querySelector('#scr-page')?.scrollTo(0, 0); }
  } });
}
